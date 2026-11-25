'use strict';
/**
 * PD-MCP-PORT-01 Code Mode(가이드 7절): AI가 작은 JS 스크립트를 보내면 격리된 곳에서 돌려 **연산 목록**을 만들고,
 * 그 목록을 MCP 도구와 같은 백엔드(patch-control.cjs runTx)에 한 번에 넘긴다. 객체 100개·연결 100개 = 도구 부름 1번. 결과는 요약만.
 * 스크립트가 쓰는 것(엔진 중립): obj(text, x?, y?, {canvas,id}) · msg(text, …) · floatatom(x?, y?) · comment(text, …) → id(글)
 *   connect(a, outlet, b, inlet) · disconnect(…) · del(ref) · move(ref, x, y) · edit(ref, text) · send(receiver, ...atoms) · dsp(on)
 *   graph(읽기 전용 지금 구조 사본) · range(n) · Math.
 *
 * 격리(CM-T04 "코드로" 사용자 결정 11-25 15:45 — CODE-MODE-HYBRID-01 CM-04): `opsFromCodeIsolated`는 **CM-02 격리 worker(cm-sandbox.cjs)를 그대로** 쓴다 —
 *   (1) QuickJS(wasm) 엔진 안에서만 돎: require·import·process·fs·net·env·타이머가 처음부터 없음 · CPU 2s · 메모리 64MiB · 스택 상한
 *   (2) 그 Node 프로세스: `--permission`(파일 쓰기·자식 프로세스·worker 막힘, 읽기는 worker·QuickJS 파일만) · **빈 env**(ELECTRON_RUN_AS_NODE만) ·
 *       net/http/dgram/dns/tls/fs… 모듈 로드 막힘 · `process.binding` 막힘
 *   (3) Linux에서 되면 `unshare -rn`(네트워크 없는 이름공간). Windows에는 이 겹이 없음(CM-02 문서 7절).
 *   스크립트는 SDK(broker·앱 도구)에 닿지 않는다 — 이 실행의 호스트 답은 graph 조각 읽기·연산 조각 받기 두 가지뿐(그 밖 SDK 부름은 거절).
 *   QuickJS 파일이 없는 설치본(포장본 — CM-02 문서 7절)에서는 **옛 vm 길을 같은 바깥 겹으로**(빈 env · 모듈 막기 · --permission · unshare) 돌린다.
 *   예전(CM-00 T-04 실측)에는 바깥 프로세스가 앱 env 전부(228개)를 받고 네트워크 모듈을 쓸 수 있었다 — 이제 env 0 · 네트워크 모듈 throw · (Linux) 네트워크 없음.
 * 결과는 연산 목록(데이터)뿐이고 엔진에 닿는 것은 사전 검사를 거친 연산뿐(이건 예전과 같음).
 */
const vm = require('node:vm');

const MAX_OPS = 20000;
const MAX_CODE = 200000;
const CHUNK_BYTES = 48000; // 연산 조각 크기(cm-sandbox 안쪽 RPC 인자 상한 64KiB 밑으로)
const GRAPH_PART = 150000; // graph JSON 조각(글자 — 호스트 답 한 줄 512KiB 밑으로)

/** 스크립트 API(두 길이 **같은 글**을 씀 — QuickJS 안·옛 vm 안). 바깥에서 __graph·__limit를 줌 → __ops에 쌓임 */
const API_SRC = `
const __ops = []; let __n = 0;
const __push = (op) => { if (__ops.length >= __limit) throw new Error('연산 ' + __limit + '개 넘음'); __ops.push(op); };
const __int = (v) => typeof v === 'number' && Number.isInteger(v);
const __mk = (kind) => (text, x, y, o) => {
  o = o || {};
  const id = o.id !== undefined && o.id !== null ? o.id : 'c' + (__n++);
  const op = { op: 'create', kind };
  if (kind !== 'floatatom') op.text = String(text);
  if (__int(x)) op.x = x; if (__int(y)) op.y = y; if (o.canvas) op.canvas = o.canvas; op.id = id;
  __push(op); return id;
};
const __opt = (o) => (o && o.canvas ? { canvas: o.canvas } : {});
const obj = __mk('obj'), msg = __mk('msg'), comment = __mk('text');
const floatatom = (x, y, o) => __mk('floatatom')('', x, y, o || {});
const connect = (a, outlet, b, inlet, o) => __push(Object.assign({ op: 'connect', from: a, outlet: outlet === undefined || outlet === null ? 0 : outlet, to: b, inlet: inlet === undefined || inlet === null ? 0 : inlet }, __opt(o)));
const disconnect = (a, outlet, b, inlet, o) => __push(Object.assign({ op: 'disconnect', from: a, outlet: outlet === undefined || outlet === null ? 0 : outlet, to: b, inlet: inlet === undefined || inlet === null ? 0 : inlet }, __opt(o)));
const del = (ref, o) => __push(Object.assign({ op: 'delete', ref }, __opt(o)));
const move = (ref, x, y, o) => __push(Object.assign({ op: 'move', ref, x, y }, __opt(o)));
const edit = (ref, text, o) => __push(Object.assign({ op: 'edit', ref, text: String(text) }, __opt(o)));
const send = (receiver, ...atoms) => __push({ op: 'send', receiver, atoms });
const dsp = (on) => __push({ op: 'dsp', on: !!on });
const range = (k) => Array.from({ length: Math.max(0, Math.min(100000, k | 0)) }, (_, i) => i);
const graph = __graph;
`;

function codeProblem(code) { return typeof code !== 'string' || code.length > MAX_CODE ? 'code(글, 20만 자까지)' : ''; }

/** 같은 프로세스 vm(보안 경계 아님 — 시험·옛 길의 안쪽에서만). 돌려줌 {ops}|{error, ops?} */
function opsFromCode(code, ctx = {}) {
  const bad = codeProblem(code); if (bad) return { error: bad };
  const sandbox = vm.createContext({ __graph: JSON.parse(JSON.stringify(ctx.graph ?? null)), __limit: ctx.maxOps ?? MAX_OPS }, { codeGeneration: { strings: false, wasm: false } });
  const src = `"use strict";${API_SRC}\nglobalThis.__out = __ops;\n(function(){${code}\n})();`;
  try {
    new vm.Script(src, { filename: 'pd-code-mode.js' }).runInContext(sandbox, { timeout: ctx.timeoutMs ?? 2000 });
  } catch (e) { return { error: `스크립트: ${String(e && e.message || e).slice(0, 300)}`, ops: Array.isArray(sandbox.__out) ? sandbox.__out.length : 0 }; }
  return { ops: JSON.parse(JSON.stringify(sandbox.__out)) };
}

/** QuickJS 안에서 돌릴 프로그램(cm-sandbox 프로그램 = async 함수 본문). graph는 조각으로 읽고, 연산은 조각으로 보낸다 */
function sandboxProgram(code, maxOps) {
  return `
const __P = project, __T = tools;
delete globalThis.project; delete globalThis.tools; delete globalThis.capabilities; delete globalThis.artifacts;
let __gs = ''; for (let __i = 0; ; __i++) { const __p = await __P.inspect({ pdGraphPart: __i }); __gs += __p.s; if (__p.last) break; }
const __graph = JSON.parse(__gs); const __limit = ${Number(maxOps) | 0};
${API_SRC}
let __err = null;
try { (function(){ "use strict"; ${code}\n})(); } catch (e) { __err = String((e && e.message) || e).slice(0, 300); }
let __b = [], __bl = 0;
for (const __op of __ops) {
  const __s = JSON.stringify(__op).length;
  if (__s > ${CHUNK_BYTES}) throw new Error('연산 하나가 너무 커요(' + __s + '자)');
  if (__bl + __s > ${CHUNK_BYTES} && __b.length) { await __T.call('pd.code.emit', { ops: __b }); __b = []; __bl = 0; }
  __b.push(__op); __bl += __s + 1;
}
if (__b.length) await __T.call('pd.code.emit', { ops: __b });
return { n: __ops.length, err: __err };`;
}

let shared = null;
/** cm-sandbox 하나(동시 2·줄 8 — CM-02 한도 그대로). 시험이 바꿀 수 있게 */
function sandboxFor(opts = {}) {
  if (opts.sandbox) return opts.sandbox;
  if (!shared) shared = require('./cm-sandbox.cjs').createSandbox({ limits: { maxCalls: 1000, maxCodeChars: MAX_CODE + 8000 } }) // 스크립트 20만 자(예전 그대로) + 감싸는 글;
  return shared;
}

/**
 * 격리 실행(위 머리말). 돌려줌 Promise<{ops, isolation}|{error, isolation}>
 * @param {string} code @param {{graph?: any, timeoutMs?: number, maxOps?: number, sandbox?: object, legacy?: boolean}} [ctx]
 */
async function opsFromCodeIsolated(code, ctx = {}) {
  const bad = codeProblem(code); if (bad) return { error: bad };
  const maxOps = Math.min(MAX_OPS, ctx.maxOps ?? MAX_OPS);
  const sb = ctx.legacy ? null : sandboxFor(ctx);
  if (!sb || !sb.status().ok) return legacyIsolated(code, { ...ctx, maxOps });
  const gs = JSON.stringify(ctx.graph ?? null);
  const parts = Math.max(1, Math.ceil(gs.length / GRAPH_PART));
  const ops = [];
  const handle = async (method, p) => {
    if (method === 'project.inspect' && p && Number.isInteger(p.pdGraphPart) && p.pdGraphPart >= 0 && p.pdGraphPart < parts) {
      const i = p.pdGraphPart; return { s: gs.slice(i * GRAPH_PART, (i + 1) * GRAPH_PART), last: i === parts - 1 };
    }
    if (method === 'tools.call' && p && p.id === 'pd.code.emit' && p.args && Array.isArray(p.args.ops)) {
      if (ops.length + p.args.ops.length > maxOps) throw Object.assign(new Error(`연산 ${maxOps}개 넘음`), { code: 'too-many-ops' });
      for (const op of p.args.ops) ops.push(op);
      return { ok: true };
    }
    throw Object.assign(new Error('Pd Code Mode 스크립트는 SDK·앱 도구를 못 불러요(연산 목록만 만듦)'), { code: 'not-allowed' });
  };
  const runId = `pdcode_${process.pid}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  // CPU 한도: 기본 2s(예전 vm 시간 제한과 같음) · 요청은 낮추기만 — run마다 한도를 못 바꾸는 cm-sandbox 대신 timeoutMs가 작으면 cancel로
  const t = Number.isFinite(ctx.timeoutMs) && ctx.timeoutMs > 0 && ctx.timeoutMs < 2000 ? setTimeout(() => sb.cancel(runId), ctx.timeoutMs + 1500) : null;
  const r = await sb.run({ runId, code: sandboxProgram(code, maxOps), handle });
  if (t) clearTimeout(t);
  const isolation = { engine: 'quickjs', netns: !!(r.stats && r.stats.netns), wallMs: r.stats && r.stats.wallMs };
  if (r.status !== 'ok') return { error: `스크립트: ${r.error ? `${r.error.code}: ${r.error.detail}` : '실패'}`.slice(0, 400), isolation };
  if (r.value && r.value.err) return { error: `스크립트: ${r.value.err}`, ops: ops.length, isolation };
  if (!r.value || r.value.n !== ops.length) return { error: '스크립트: 연산 수가 맞지 않음(격리 실행 중 잘림)', isolation };
  return { ops, isolation };
}

/** 옛 길(QuickJS 없을 때): vm을 따로 프로세스에서 — CM-02와 같은 바깥 겹(빈 env · --permission · 모듈 막기 · unshare) */
function legacyIsolated(code, ctx = {}) {
  const { spawn } = require('node:child_process');
  const { childSpawn, netnsAvailable } = require('./cm-sandbox.cjs');
  const netns = typeof ctx.netns === 'boolean' ? ctx.netns && netnsAvailable() : netnsAvailable(); // 시험만 끔(겹 하나씩 확인)
  const s = childSpawn({ heapMb: 128, quickjs: null, netns, entry: __filename });
  s.argv.push('--run');
  const isolation = { engine: 'vm-legacy', netns };
  return new Promise((resolve) => {
    let child;
    try { child = spawn(s.cmd, s.argv.filter((a) => a !== '--disallow-code-generation-from-strings'), { stdio: ['pipe', 'pipe', 'pipe'], env: s.env, windowsHide: true }); } catch (e) { resolve({ error: `격리 실행 실패 ${e.message}`, isolation }); return; }
    let out = ''; let err = '';
    const kill = setTimeout(() => { child.kill('SIGKILL'); }, (ctx.timeoutMs ?? 2000) + 3000);
    child.stdout.on('data', (d) => { out += d; if (out.length > 64e6) child.kill('SIGKILL'); });
    child.stderr.on('data', (d) => { if (err.length < 4000) err += d; });
    child.stdin.on('error', () => {});
    child.on('error', (e) => { clearTimeout(kill); resolve({ error: `격리 실행 실패 ${e.message}`, isolation }); });
    child.on('close', (codeNo) => { clearTimeout(kill); try { resolve({ ...JSON.parse(out), isolation }); } catch { resolve({ error: `격리 실행 실패(${codeNo}) ${err.slice(0, 200)}`, isolation }); } });
    child.stdin.end(JSON.stringify({ code, graph: ctx.graph ?? null, timeoutMs: ctx.timeoutMs, maxOps: ctx.maxOps }));
  });
}

/** 옛 길의 안쪽: vm 문맥을 만들기 전에 네트워크·파일·프로세스 모듈과 process.binding을 막고 env를 비움(vm 탈출해도 못 얻게) */
function lockDown() {
  const Module = require('node:module');
  const BLOCK = new Set(['net', 'http', 'https', 'http2', 'dgram', 'dns', 'dns/promises', 'tls', 'child_process', 'worker_threads', 'cluster', 'inspector', 'fs', 'fs/promises', 'module', 'repl', 'wasi', 'v8']);
  const load0 = Module._load;
  Module._load = function (req, ...rest) { const name = String(req).replace(/^node:/, ''); if (BLOCK.has(name)) throw new Error(`blocked module: ${name}`); return load0.call(this, req, ...rest); };
  for (const k of ['binding', '_linkedBinding', 'dlopen', '_getActiveHandles', '_getActiveRequests', 'openStdin']) if (typeof process[k] === 'function') process[k] = () => { throw new Error(`blocked: process.${k}`); };
  for (const k of Object.keys(process.env)) delete process.env[k];
}

if (require.main === module && process.argv[2] === '--run') {
  // 표준 입출력은 fd로만(net.Socket인 process.stdin/stdout를 만들지 않음 — vm을 빠져나온 코드가 그 constructor로 소켓을 만들 수 있어서: 실측)
  const fs = require('node:fs');
  let inp = ''; try { inp = fs.readFileSync(0, 'utf8'); } catch (e) { inp = ''; }
  const writeOut = (s) => { let b = Buffer.from(s); let off = 0; while (off < b.length) off += fs.writeSync(1, b, off); };
  lockDown();
  for (const k of ['stdin', 'stdout', 'stderr']) Object.defineProperty(process, k, { configurable: false, get() { throw new Error(`blocked: process.${k}`); } });
  let r; try { const q = JSON.parse(inp); r = opsFromCode(q.code, q); } catch (e) { r = { error: String(e.message || e) }; }
  writeOut(JSON.stringify(r));
}

module.exports = { opsFromCode, opsFromCodeIsolated, legacyIsolated, API_SRC, MAX_OPS };
