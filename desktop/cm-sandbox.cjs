'use strict';
/**
 * CODE-MODE-HYBRID-01 CM-02 — 제한 worker의 **호스트 쪽**: AI가 쓴 짧은 JS 프로그램 하나를 격리 프로세스(cm-sandbox-child.cjs, 안에서 QuickJS)에서 돌리고,
 * 그 프로그램이 부르는 SDK(capabilities.search/describe · tools.call · artifacts.read · project.inspect)를 **호스트의 handlers**로만 답한다.
 * 권한·한도는 여기와 호출자(façade·broker)가 정한다 — AI 코드가 runId·한도·허락 목록을 정하지 못함.
 * 한도(후보, 실측은 문서): CPU 2s(엔진이 도는 시간) · 메모리 64MiB(QuickJS) + 바깥 Node 힙 상한 · 반환 64KiB · 동시 2(넘치면 줄 서기, 줄도 차면 거절) ·
 *   벽시계 상한(기본 15s, 호스트 답 기다림 포함) 넘으면 SIGKILL · cancel(runId) = SIGKILL.
 * Linux에서 `unshare -rn`이 되면 네트워크 없는 이름공간으로 띄운다(못 하면 그렇다고 결과에 적음 — Windows는 이 겹이 없음: 한계 문서).
 * 이 파일은 디스크에 쓰지 않는다.
 */
const { spawn, spawnSync } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');

const CHILD = path.join(__dirname, 'cm-sandbox-child.cjs');
const DEFAULTS = Object.freeze({ cpuMs: 2000, memBytes: 64 << 20, maxOutBytes: 64 << 10, maxCalls: 120, wallMs: 15000, cpuGraceMs: 1000, heapMb: 64, maxParallel: 2, maxQueue: 8, maxCodeChars: 100000 });
const SDK_METHODS = new Set(['capabilities.search', 'capabilities.describe', 'tools.call', 'artifacts.read', 'project.inspect']);
const MAX_LINE = 1 << 20;

/** QuickJS 파일 자리(개발: app/node_modules). 없으면 null → 자유 코드를 열지 않음(설계 6절) */
function findQuickJs(base = path.join(__dirname, '..', 'app', 'node_modules')) {
  const core = path.join(base, 'quickjs-emscripten-core', 'dist', 'index.mjs');
  const v = path.join(base, '@jitl', 'quickjs-singlefile-browser-release-sync', 'dist');
  const ffi = path.join(v, 'ffi.mjs'), loader = path.join(v, 'emscripten-module.browser.mjs');
  const types = path.join(base, '@jitl', 'quickjs-ffi-types');
  try { for (const f of [core, ffi, loader]) fs.accessSync(f); } catch { return null; }
  let real = (p) => p; try { real = fs.realpathSync; } catch { /* 그대로 */ }
  return { core: real(core), ffi: real(ffi), loader: real(loader), read: [path.dirname(real(core)), real(v), real(types)].map((d) => path.dirname(d)) };
}

let netnsProbe = null;
/** Linux: 권한 없는 사용자 이름공간 + 네트워크 없는 이름공간을 쓸 수 있나(한 번만 봄) */
function netnsAvailable(platform = process.platform) {
  if (platform !== 'linux') return false;
  if (netnsProbe === null) { try { netnsProbe = spawnSync('unshare', ['-rn', 'true'], { timeout: 3000, stdio: 'ignore' }).status === 0; } catch { netnsProbe = false; } }
  return netnsProbe;
}

/** 격리 프로세스를 띄울 명령(시험이 바깥 겹만 따로 확인할 때도 씀 — entry를 바꿔) */
function childSpawn({ heapMb = DEFAULTS.heapMb, quickjs, node = null, netns = false, entry = CHILD, extraRead = [] }) {
  const nodeCmd = node ? node.command : process.execPath;
  const args = ['--permission', ...[entry, ...extraRead].map((f) => `--allow-fs-read=${f}`), ...(quickjs ? quickjs.read.map((d) => `--allow-fs-read=${d}`) : []), `--max-old-space-size=${heapMb}`, '--disallow-code-generation-from-strings', entry];
  const env = { ...(node && node.env ? node.env : {}), ELECTRON_RUN_AS_NODE: '1' }; // 깨끗한 env(비밀·PATH 없음) — Electron이면 Node로 돌게
  if (process.platform === 'win32' && process.env.SystemRoot) env.SystemRoot = process.env.SystemRoot;
  return netns ? { cmd: 'unshare', argv: ['-rn', nodeCmd, ...args], env } : { cmd: nodeCmd, argv: args, env };
}

const toFileUrl = (p) => require('node:url').pathToFileURL(p).href;

/**
 * @param {object} o
 * @param {(method: string, params: any, ctx: {runId: string}) => Promise<any>} [o.handle]  SDK 부름 하나에 답(권한 검사 포함 — 던지면 거절로 감) · run마다 handle을 따로 줄 수 있음
 * @param {{command: string, env?: object}} [o.node]  돌릴 node(Electron이면 process.execPath + ELECTRON_RUN_AS_NODE)
 */
function createSandbox({ handle = null, node = null, limits = {}, quickjs = findQuickJs(), netns = 'auto', now = Date.now } = {}) {
  const L = { ...DEFAULTS, ...limits };
  const runs = new Map(); // runId → { child, done, cancel }
  const queue = [];
  let active = 0;
  const useNetns = netns === 'auto' ? netnsAvailable() : !!netns;

  function status() { return { ok: !!quickjs, why: quickjs ? '' : 'QuickJS 파일이 없어요(자유 코드 실행을 열지 않음)', active, queued: queue.length, netns: useNetns, limits: { ...L } }; }

  /** 한 프로그램 실행. runId는 호출자(façade/broker)가 만든 것. 답: { status: 'ok'|'rejected'|'failed', value?, error?, stats, logs } */
  function run({ runId, code, handle: perRun = null }) {
    if (typeof runId !== 'string' || !runId) return Promise.resolve({ status: 'rejected', error: { code: 'bad-run', detail: 'runId 없음' } });
    if (runs.has(runId)) return Promise.resolve({ status: 'rejected', error: { code: 'bad-run', detail: '같은 runId가 이미 돌아요' } });
    if (!quickjs) return Promise.resolve({ status: 'rejected', error: { code: 'runtime-unavailable', detail: status().why } });
    if (typeof code !== 'string' || !code.trim() || code.length > L.maxCodeChars) return Promise.resolve({ status: 'rejected', error: { code: 'bad-code', detail: `code(글, ${L.maxCodeChars}자까지)` } });
    if (active >= L.maxParallel && queue.length >= L.maxQueue) return Promise.resolve({ status: 'rejected', error: { code: 'busy', detail: `동시 ${L.maxParallel}개 · 줄 ${L.maxQueue}개가 다 찼어요` } });
    return new Promise((resolve) => {
      const job = { runId, code, resolve, cancelled: false, handle: perRun || handle };
      runs.set(runId, job);
      if (active < L.maxParallel) start(job); else queue.push(job);
    });
  }

  function next() { while (active < L.maxParallel && queue.length) { const j = queue.shift(); if (!j.cancelled) start(j); } }

  function start(job) {
    active++;
    const t0 = now();
    const { cmd, argv, env } = childSpawn({ heapMb: L.heapMb, quickjs, node, netns: useNetns });
    let child;
    try { child = spawn(cmd, argv, { stdio: ['pipe', 'pipe', 'pipe'], env, windowsHide: true }); } catch (e) { return end({ status: 'failed', error: { code: 'spawn-failed', detail: e.message } }); }
    job.child = child;
    let buf = '', err = '', finished = false, out = null;
    const logs = [];
    const inflight = new Set();
    const kill = (why) => { if (!finished) { out = out || { status: 'failed', error: why }; } try { child.kill('SIGKILL'); } catch { /* 이미 죽음 */ } };
    job.kill = kill;
    const wall = setTimeout(() => kill({ code: 'wall-timeout', detail: `${L.wallMs}ms 넘음(강제 종료)` }), L.wallMs);
    // 호스트 CPU 감시: 안쪽이 호스트 답을 기다리지 않는 동안(= 엔진이 도는 중)이 cpuMs + 여유를 넘으면 죽임 — 엔진의 중단 검사가 못 도는 경우(큰 GC 등)도 막음(실측: 메모리 폭증에서 엔진 CPU 8s)
    let sliceAt = null;
    const watch = setInterval(() => { if (sliceAt !== null && now() - sliceAt > L.cpuMs + L.cpuGraceMs) kill({ code: 'cpu-limit', detail: `호스트 감시: 엔진이 ${L.cpuMs}ms(+${L.cpuGraceMs}) 넘게 돎(강제 종료)` }); }, 50);
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (d) => {
      buf += d;
      if (buf.length > 2 * MAX_LINE) return kill({ code: 'protocol', detail: '줄이 너무 길어요(강제 종료)' });
      let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i); buf = buf.slice(i + 1);
        let m; try { m = JSON.parse(line); } catch { return kill({ code: 'protocol', detail: 'JSON이 아닌 줄(강제 종료)' }); }
        if (!m || typeof m !== 'object') return kill({ code: 'protocol', detail: '모양이 틀린 줄' });
        if (m.t === 'ready') { sliceAt = now(); child.stdin.write(JSON.stringify({ t: 'start', code: job.code, limits: { cpuMs: L.cpuMs, memBytes: L.memBytes, maxOutBytes: L.maxOutBytes, maxCalls: L.maxCalls }, quickjs: { core: toFileUrl(quickjs.core), ffi: toFileUrl(quickjs.ffi), loader: toFileUrl(quickjs.loader) } }) + '\n'); }
        else if (m.t === 'log') { if (logs.join('').length < 8192) logs.push(String(m.text).slice(0, 2000)); }
        else if (m.t === 'rpc') { sliceAt = null; onRpc(m); }
        else if (m.t === 'done') {
          const value = typeof m.value === 'string' ? m.value : null;
          if (m.ok && value !== null && Buffer.byteLength(value) > L.maxOutBytes) out = { status: 'failed', error: { code: 'output-too-big', detail: '호스트 재검사' } };
          else if (m.ok) { let v; try { v = JSON.parse(value); out = { status: 'ok', value: v }; } catch { out = { status: 'failed', error: { code: 'protocol', detail: '값이 JSON이 아님' } }; } }
          else out = { status: 'failed', error: sanitizeErr(m.error) };
          out.stats = { cpuMs: Number(m.stats && m.stats.cpuMs) || 0, calls: Number(m.stats && m.stats.calls) || 0 };
        } else return kill({ code: 'protocol', detail: `모르는 줄 종류` });
      }
    });
    child.stderr.setEncoding('utf8');
    child.stderr.on('data', (d) => { if (err.length < 4000) err += d; });
    child.stdin.on('error', () => {});
    let calls = 0;
    async function onRpc(m) {
      const id = Number(m.id);
      const reply = (o) => { inflight.delete(id); if (!inflight.size) sliceAt = now(); if (!finished) try { child.stdin.write(JSON.stringify({ t: 'res', id, ...o }) + '\n'); } catch { /* 죽음 */ } };
      if (!Number.isInteger(id) || inflight.has(id)) return kill({ code: 'protocol', detail: 'rpc id가 틀림' });
      if (++calls > L.maxCalls) return reply({ ok: false, error: { code: 'call-limit', detail: `${L.maxCalls}번 넘음` } });
      const method = String(m.method);
      if (!SDK_METHODS.has(method)) return reply({ ok: false, error: { code: 'unknown-method', detail: method.slice(0, 60) } });
      inflight.add(id);
      try {
        if (typeof job.handle !== 'function') throw Object.assign(new Error('호스트 SDK 없음'), { code: 'no-host' });
        const data = await job.handle(method, safeJson(m.params), { runId: job.runId });
        const s = JSON.stringify(data === undefined ? null : data);
        if (s.length > MAX_LINE / 2) reply({ ok: false, error: { code: 'result-too-large', detail: '답이 너무 커요 — artifacts.read로 나눠 읽기' } });
        else reply({ ok: true, data: JSON.parse(s) });
      } catch (e) { reply({ ok: false, error: { code: (e && e.code) || 'rejected', detail: String((e && e.message) || e).slice(0, 300) } }); }
    }
    child.on('error', (e) => { if (!out) out = { status: 'failed', error: { code: 'spawn-failed', detail: e.message } }; });
    child.on('close', (codeNo, sig) => {
      clearTimeout(wall); clearInterval(watch); finished = true;
      if (!out) out = { status: 'failed', error: { code: sig ? 'killed' : 'worker-crashed', detail: `종료 ${codeNo ?? sig} ${err.replace(/\s+/g, ' ').slice(0, 200)}` } };
      end({ ...out, stats: { ...(out.stats || {}), wallMs: now() - t0, netns: useNetns }, logs });
    });
    function end(r) { runs.delete(job.runId); active--; job.resolve(r); next(); }
  }

  function cancel(runId) {
    const j = runs.get(runId);
    if (!j) return { ok: false, detail: '그런 실행이 없어요' };
    if (j.kill) j.kill({ code: 'cancelled', detail: '사람·호스트가 취소(강제 종료)' });
    else { j.cancelled = true; runs.delete(runId); j.resolve({ status: 'failed', error: { code: 'cancelled', detail: '시작 전 취소' }, stats: {} }); }
    return { ok: true };
  }

  return { run, cancel, status };
}

function sanitizeErr(e) { return { code: String((e && e.code) || 'failed').slice(0, 40), detail: String((e && e.detail) || '').slice(0, 400) }; }
/** 안쪽에서 온 값: 다시 JSON으로 왕복 + 위험 열쇠 버림(prototype pollution) */
function safeJson(v) { return JSON.parse(JSON.stringify(v === undefined ? null : v), (k, x) => (k === '__proto__' || k === 'constructor' || k === 'prototype' ? undefined : x)); }

module.exports = { createSandbox, childSpawn, CHILD, findQuickJs, netnsAvailable, safeJson, DEFAULTS, SDK_METHODS };
