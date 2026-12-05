'use strict';
/**
 * CODE-MODE-HYBRID-01 CM-02 — 격리 worker의 **안쪽**(따로 된 프로세스). 호스트(cm-sandbox.cjs)만 이 파일을 띄운다.
 * 경계 세 겹(ADR: docs/working/CODE_MODE_CM02_WORKER_20261125.md):
 *  (1) AI 코드는 Node가 아니라 QuickJS(WebAssembly 안의 따로 된 JS 엔진, MIT)에서 돈다 — 그 안에는 require·import·process·fs·net·env·타이머가 처음부터 없다.
 *      바깥 기능은 아래 SDK(줄 JSON RPC로 호스트에 묻기)뿐. 메모리 상한(QuickJS 런타임) · 스택 상한 · CPU(엔진이 도는 시간) 상한 · 반환 크기 상한.
 *  (2) 이 Node 프로세스는 `--permission`(파일 쓰기·자식 프로세스·worker·addon·WASI 막힘, 읽기는 이 파일과 QuickJS 파일뿐) + 깨끗한 env로 뜬다.
 *      Node 22 권한 모델은 네트워크를 못 막는다 → 여기서 net·http·dgram·dns 등 모듈 로드를 막고(심층 방어), Linux에서 되면 호스트가 `unshare -rn`(네트워크 없는 이름공간)으로 띄운다.
 *  (3) 호스트가 시간 넘으면 SIGKILL · 줄 크기·호출 수를 다시 센다. 호스트로 가는 값은 JSON 글뿐(QuickJS 객체가 바깥에 안 나감) — 호스트가 다시 검사.
 * CM-05(CM-04 7절 남은 틈): RPC는 **fd 0·1을 직접**(fs.readSync/writeSync — 모듈 막기 전에 함수 둘만 쥠) 읽고 쓴다. `process.stdin/stdout/stderr`는
 * 한 번도 만들지 않고 막는다 — 예전엔 stdout 스트림(net.Socket)이 있어 QuickJS가 뚫리면 `process.stdout.constructor`로 소켓을 새로 만들 길이 이론상 남았음.
 * 호스트 답을 기다리는 동안은 블록 읽기(이 프로세스에는 할 일이 그것뿐 — 시간 상한은 호스트 SIGKILL).
 * 프로토콜(fd 0·1, 한 줄 JSON): 호스트→ {t:'start', code, limits, quickjs:{core,ffi,loader}} · {t:'res', id, ok, data|error}
 *   안쪽→ {t:'ready'} · {t:'rpc', id, method, params} · {t:'log', text} · {t:'done', ok, value?, error?, stats}
 */
const { readSync, writeSync } = require('node:fs'); // 막기 전에 함수 둘만(모듈 객체는 들고 있지 않음)
const { StringDecoder } = require('node:string_decoder');
const Module = require('node:module');
const BLOCK = new Set(['net', 'http', 'https', 'http2', 'dgram', 'dns', 'tls', 'child_process', 'worker_threads', 'cluster', 'inspector', 'vm', 'fs', 'fs/promises', 'module', 'repl', 'wasi', 'v8']);
const load0 = Module._load;
Module._load = function (req, ...rest) { // 심층 방어: QuickJS가 뚫려도 이 프로세스에서 네트워크·파일 모듈을 새로 못 얻게(이미 가진 것은 아래 RPC용 stdio뿐)
  const name = String(req).replace(/^node:/, '');
  if (BLOCK.has(name)) throw new Error(`blocked module: ${name}`);
  return load0.call(this, req, ...rest);
};
if (typeof process.binding === 'function') process.binding = () => { throw new Error('blocked: process.binding'); };
for (const k of Object.keys(process.env)) delete process.env[k];
for (const k of ['stdout', 'stdin', 'stderr', '_getActiveHandles', '_getActiveRequests', 'dlopen', '_linkedBinding']) { // 스트림·핸들 길 막기(한 번도 만들지 않음)
  try { Object.defineProperty(process, k, { get() { throw new Error(`blocked: process.${k}`); }, configurable: false }); } catch { /* 이미 고정된 것 */ }
}

const nap = new Int32Array(new SharedArrayBuffer(4));
/** fd에 전부 쓰기(부분 쓰기·EAGAIN이면 이어서) */
function writeAll(fd, s) {
  const b = Buffer.from(s, 'utf8'); let off = 0;
  while (off < b.length) { try { off += writeSync(fd, b, off, b.length - off); } catch (e) { if (e && e.code === 'EAGAIN') { Atomics.wait(nap, 0, 0, 2); continue; } process.exit(4); } }
}
const send = (o) => { writeAll(1, JSON.stringify(o) + '\n'); };
const MAX_LINE = 1 << 20;
/** 호스트로 가는 값의 JSON 해석: __proto__·constructor·prototype 열쇠는 버림(prototype pollution) */
const clean = (s) => JSON.parse(s, (k, v) => (k === '__proto__' || k === 'constructor' || k === 'prototype' ? undefined : v));

let inbuf = '';
const pending = new Map(); // rpc id → deferred(QuickJS)
let onRes = null;
const dec = new StringDecoder('utf8'); const chunk = Buffer.alloc(1 << 16);
/** fd 0에서 한 줄(블록) — 끝이면 종료 */
function readMsg() {
  for (;;) {
    const i = inbuf.indexOf('\n');
    if (i >= 0) { const line = inbuf.slice(0, i); inbuf = inbuf.slice(i + 1); try { return JSON.parse(line); } catch { process.exit(3); } }
    let n; try { n = readSync(0, chunk, 0, chunk.length, null); } catch (e) { if (e && e.code === 'EAGAIN') { Atomics.wait(nap, 0, 0, 2); continue; } process.exit(3); }
    if (n === 0) process.exit(0);
    inbuf += dec.write(chunk.subarray(0, n));
    if (inbuf.length > 8 * MAX_LINE) process.exit(3);
  }
}

async function run({ code, limits, quickjs }) {
  const L = { cpuMs: 2000, memBytes: 64 << 20, stackBytes: 256 << 10, maxOutBytes: 64 << 10, maxCalls: 120, maxLogBytes: 8 << 10, ...limits };
  const core = await import(quickjs.core);
  const ffi = await import(quickjs.ffi);
  const loader = (await import(quickjs.loader)).default;
  const Q = await core.newQuickJSWASMModuleFromVariant({ type: 'sync', importFFI: async () => ffi.QuickJSFFI, importModuleLoader: async () => loader });
  const rt = Q.newRuntime();
  rt.setMemoryLimit(L.memBytes); rt.setMaxStackSize(L.stackBytes);
  // CPU 상한 = 엔진이 실제로 도는 시간의 합(호스트 답을 기다리는 동안은 안 셈). 넘으면 엔진이 중단.
  let used = 0, sliceStart = 0, inGuest = false, calls = 0, logBytes = 0;
  const cpuNow = () => used + (inGuest ? performance.now() - sliceStart : 0);
  rt.setInterruptHandler(() => cpuNow() > L.cpuMs);
  const enter = () => { inGuest = true; sliceStart = performance.now(); };
  const leave = () => { if (inGuest) used += performance.now() - sliceStart; inGuest = false; };
  const vm = rt.newContext();
  let nextId = 1;
  const rpc = vm.newFunction('__rpc', (mH, pH) => {
    const method = vm.getString(mH), params = vm.getString(pH);
    const d = vm.newPromise();
    if (++calls > L.maxCalls) { d.reject(vm.newString(`call-limit: ${L.maxCalls}`)); return d.handle; }
    if (params.length > L.maxOutBytes) { d.reject(vm.newString('args-too-big')); return d.handle; }
    let p; try { p = clean(params); } catch { d.reject(vm.newString('args-not-json')); return d.handle; }
    const id = nextId++;
    pending.set(id, d);
    send({ t: 'rpc', id, method, params: p });
    return d.handle;
  });
  vm.setProp(vm.global, '__rpc', rpc); rpc.dispose();
  const logFn = vm.newFunction('__log', (sH) => { const s = vm.getString(sH); if (logBytes < L.maxLogBytes) { const t = s.slice(0, L.maxLogBytes - logBytes); logBytes += t.length; send({ t: 'log', text: t }); } });
  vm.setProp(vm.global, '__log', logFn); logFn.dispose();
  // SDK — 호스트에 묻는 좁은 함수들(글로 주고받음). 사용자 코드가 바꿔도 호스트 검사는 그대로.
  const prelude = `"use strict";
  const __r = globalThis.__rpc, __l = globalThis.__log; delete globalThis.__rpc; delete globalThis.__log;
  const __call = async (m, p) => JSON.parse(await __r(m, JSON.stringify(p === undefined ? null : p)));
  globalThis.capabilities = Object.freeze({ search: (q) => __call('capabilities.search', q ?? {}), describe: (ids) => __call('capabilities.describe', { ids }) });
  globalThis.tools = Object.freeze({ call: (id, args) => __call('tools.call', { id, args: args ?? {} }) });
  globalThis.artifacts = Object.freeze({ read: (handle, range) => __call('artifacts.read', { handle, range: range ?? {} }) });
  globalThis.project = Object.freeze({ inspect: (q) => __call('project.inspect', q ?? {}) });
  globalThis.console = Object.freeze({ log: (...a) => __l(a.map((x) => typeof x === 'string' ? x : JSON.stringify(x)).join(' ')) });`;
  enter();
  const pr = vm.evalCode(prelude, 'cm-prelude.js', { type: 'global' });
  leave();
  if (pr.error) { pr.error.dispose(); throw new Error('prelude failed'); }
  pr.value.dispose();
  const wrapped = `(async () => { ${code}\n})().then((v) => { const s = JSON.stringify(v === undefined ? null : v); return s === undefined ? 'null' : s; })`;
  enter();
  const r = vm.evalCode(wrapped, 'cm-run.js', { type: 'global', strict: true });
  leave();
  const finish = (o) => { send({ t: 'done', ...o, stats: { cpuMs: Math.round(cpuNow()), calls, memLimit: L.memBytes } }); process.exit(0); };
  const errText = (h) => { let s; try { const e = vm.dump(h); s = typeof e === 'string' ? e : (e && e.message) ? String(e.message) : JSON.stringify(e); } catch { s = 'error'; } h.dispose(); return String(s).slice(0, 400); };
  const classify = (msg) => (/out of memory/i.test(msg) ? 'memory-limit' : /stack overflow/i.test(msg) ? 'stack-limit' : cpuNow() > L.cpuMs || /interrupted/i.test(msg) ? 'cpu-limit' : 'script-error');
  if (r.error) { const msg = errText(r.error); return finish({ ok: false, error: { code: classify(msg), detail: msg } }); }
  const promise = r.value;
  const pump = () => {
    enter();
    const j = rt.executePendingJobs();
    leave();
    if (j.error) { const msg = errText(j.error); return finish({ ok: false, error: { code: classify(msg), detail: msg } }); }
    const st = vm.getPromiseState(promise);
    if (st.type === 'fulfilled') {
      const s = vm.getString(st.value); st.value.dispose();
      if (Buffer.byteLength(s) > L.maxOutBytes) return finish({ ok: false, error: { code: 'output-too-big', detail: `${Buffer.byteLength(s)} > ${L.maxOutBytes} bytes` } });
      return finish({ ok: true, value: s });
    }
    if (st.type === 'rejected') { const msg = errText(st.error); return finish({ ok: false, error: { code: classify(msg), detail: msg } }); }
    if (!pending.size) return finish({ ok: false, error: { code: 'script-error', detail: '끝나지 않는 Promise(기다릴 호스트 답 없음)' } });
    return undefined; // 호스트 답을 기다림
  };
  onRes = (m) => {
    const d = pending.get(m.id); if (!d) return; pending.delete(m.id);
    if (m.ok) { const h = vm.newString(JSON.stringify(m.data === undefined ? null : m.data)); d.resolve(h); h.dispose(); }
    else { const h = vm.newString(String((m.error && (m.error.code + ': ' + m.error.detail)) || 'rejected').slice(0, 400)); d.reject(h); h.dispose(); }
    d.dispose();
    pump();
  };
  pump();
  for (;;) { const m = readMsg(); if (m && m.t === 'res' && onRes) onRes(m); } // 호스트 답을 기다림(pump가 끝나면 finish가 종료)
}
if (require.main === module) { // (시험 탐침이 require하면 막기만 켜고 RPC는 안 돎)
  send({ t: 'ready' });
  let m; do { m = readMsg(); } while (!m || m.t !== 'start');
  run(m).catch((e) => { send({ t: 'done', ok: false, error: { code: 'worker-failed', detail: String(e && e.message || e).slice(0, 300) } }); process.exit(0); });
}
