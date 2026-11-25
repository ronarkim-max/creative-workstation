'use strict';
/**
 * CODE-MODE-HYBRID-01 CM-07 — 벤치 한 회(run)의 환경: 시험 장면 사본 + 진짜 앱 모듈 + 비교군(arm)별 도구 노출.
 * 정본 설계: docs/working/CODE_MODE_HYBRID_ARCHITECTURE_20261125.md 10절 · 이 파일 설명: docs/working/CODE_MODE_CM07_BENCH_20261125.md
 *
 * 같은 것(세 arm 공통): 같은 시험 장면 사본(사용자 작품 아님) · 같은 Blender 사이드카(desktop/blender-sidecar.cjs) · 같은 Pd 엔진 서버 코드
 *   (desktop/pd-mcp-server.cjs) · 같은 MCP 프록시(desktop/ai-mcp-proxy.cjs — 앱이 구독 CLI에 붙이는 것) · 같은 CLI 인자(ai-mcp-cli.cjs claudeArgs).
 * 다른 것(arm마다 도구 노출만):
 *   A = 기존 직접 MCP: blender_get_scene_info·get_object_info·execute_code(ai-mcp.cjs의 같은 call() — 공통 정책 checkCall)
 *       + pd_*(따로 도는 Pd MCP 서버 — 자식 프로세스, MCP JSON-RPC stdio)
 *   B = Code Mode + 같은 MCP: cm_search·cm_describe·cm_execute·cm_inspect·cm_rollback(격리 worker · broker · run 상태 기계 cm-run-tx)
 *       — worker 안 tools.call은 **A와 같은 길**(blender = 같은 call(), pd = 같은 MCP 자식 프로세스)
 *   C = Code Mode + 검증된 Native/MCP 혼합: 같은 cm_* 도구 · blender 읽기·set_transform = native(사이드카 바로) · blender.code.execute = mcp(만들기는 MCP에만)
 *       · pd.engine.* = native(같은 서버 코드를 이 프로세스 안에서 callTool)
 * 기록(계측): 모델이 부른 MCP 도구(브리지에서) · 내부 capability 호출(사이드카 명령·Pd 도구 — 실제로 프로그램에 닿은 수) · 부기(log·revert 등).
 * 실패 주입(B09): Blender 쓰기 N번째 = 실행은 되고 답만 잃음(응답 유실 — CM-03 시험 10과 같은 꼴). 세 arm 같은 자리(사이드카 앞)에서.
 * 디스크: 임시 폴더(run 폴더)에만. 원본 시험 장면 파일은 읽기만(sha256 앞뒤 비교).
 */
const fs = require('node:fs');
const os = require('node:os');
const net = require('node:net');
const path = require('node:path');
const crypto = require('node:crypto');
const cp = require('node:child_process');

const ROOT = path.join(__dirname, '..');
const D = (f) => path.join(ROOT, 'desktop', f);
const PROXY = D('ai-mcp-proxy.cjs');
const PD_TOOLS = ['pd_get_graph', 'pd_get_state', 'pd_save_patch', 'pd_read_array', 'pd_probe_object', 'pd_log', 'pd_render_check', 'pd_apply', 'pd_run_code'];
const GEN = Object.freeze({ work: 'cm-bench', seq: 0 });
const sha256 = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');

/** 최소 MCP stdio 손님(JSON-RPC 한 줄씩) — Pd MCP 서버 자식 프로세스와 말함 */
function mcpStdioClient({ command, args, env, cwd }) {
  const ch = cp.spawn(command, args, { env, cwd, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
  let buf = '', next = 1, dead = null, err = '';
  const waiting = new Map();
  ch.stdout.setEncoding('utf8');
  ch.stdout.on('data', (d) => {
    buf += d; let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i); buf = buf.slice(i + 1);
      let m; try { m = JSON.parse(line); } catch { continue; }
      const w = waiting.get(m.id); if (w) { waiting.delete(m.id); w(m); }
    }
  });
  ch.stderr.on('data', (d) => { err = (err + d).slice(-4000); });
  ch.on('exit', (c) => { dead = `Pd MCP 서버 끝남(${c}) ${err.slice(-300)}`; for (const [id, w] of waiting) { waiting.delete(id); w({ error: { message: dead } }); } });
  const rpc = (method, params) => new Promise((res) => { if (dead) return res({ error: { message: dead } }); const id = next++; waiting.set(id, res); ch.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n'); });
  return {
    async init() { const r = await rpc('initialize', { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'cm-bench', version: '1' } }); if (r.error) throw new Error(r.error.message); ch.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n'); const l = await rpc('tools/list', {}); if (l.error) throw new Error(l.error.message); this.tools = l.result.tools; return this.tools; },
    async callTool(name, a) { const r = await rpc('tools/call', { name, arguments: a || {} }); if (r.error) return { isError: true, text: String(r.error.message) }; return { isError: !!r.result.isError, text: (r.result.content || []).map((c) => c.text).join('') }; },
    tools: [],
    close() { try { ch.stdin.end(); } catch { /* */ } setTimeout(() => { try { ch.kill(); } catch { /* */ } }, 1500).unref(); },
  };
}

/** 앱 'cw' 다리와 같은 꼴(ai-mcp.cjs onConn · 일회용 토큰 · 127.0.0.1) — 프록시가 여기로 list·call */
async function openBridge({ tools, call }) {
  const token = crypto.randomBytes(24).toString('hex');
  const server = net.createServer((sock) => {
    let buf = '';
    sock.setEncoding('utf8');
    sock.on('data', async (d) => {
      buf += d;
      if (buf.length > 1 << 20) { sock.destroy(); return; }
      let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i); buf = buf.slice(i + 1);
        let msg; try { msg = JSON.parse(line); } catch { sock.destroy(); return; }
        if (!msg || msg.token !== token) { sock.write(JSON.stringify({ id: msg && msg.id, error: '허락되지 않은 연결' }) + '\n'); sock.destroy(); return; }
        let reply;
        try {
          if (msg.op === 'list') reply = { tools };
          else if (msg.op === 'call') reply = await call(String(msg.name), msg.args && typeof msg.args === 'object' ? msg.args : {});
          else reply = { error: 'op은 list·call' };
        } catch (e) { reply = { isError: true, text: String(e && e.message || e) }; }
        sock.write(JSON.stringify({ id: msg.id, ...reply, text: String(reply.text ?? '').slice(0, 100000) }) + '\n');
      }
    });
    sock.on('error', () => {});
  });
  await new Promise((res, rej) => { server.once('error', rej); server.listen(0, '127.0.0.1', res); });
  return { port: server.address().port, token, close: () => new Promise((r) => server.close(() => r())) };
}

/** Blender 사이드카 찾기: --bpy-python(bpy 모듈 Python) 또는 --blender(blender.exe) 또는 설치 앱 resources/blender */
function makeCar({ blender, dir }) {
  const { createBlenderSidecar } = require(D('blender-sidecar.cjs'));
  const integrations = path.join(ROOT, 'integrations');
  const makeProfile = () => fs.mkdtempSync(path.join(dir, 'p-'));
  if (blender.kind === 'bpy-python') return createBlenderSidecar({ env: { ...process.env, CW_BLENDER_SIDECAR: blender.path }, integrations, exists: fs.existsSync, spawn: cp.spawn, makeProfile });
  // blender.exe: 사이드카는 resources/blender/blender.exe 꼴만 찾으므로 가짜 resources 자리 → 실제 exe로 바꿔 띄움(설치 없음)
  const fakeRes = path.join(dir, 'res'), fakeExe = path.join(fakeRes, 'blender', process.platform === 'win32' ? 'blender.exe' : 'blender');
  const exists = (p) => (p === fakeExe ? true : fs.existsSync(p));
  const spawn = (cmd, args, o) => cp.spawn(cmd === fakeExe ? blender.path : cmd, args, { ...o, windowsHide: true });
  return createBlenderSidecar({ env: { ...process.env }, platform: process.platform, resources: fakeRes, integrations, exists, spawn, makeProfile });
}

/** 파이썬 repr(사전·목록·튜플·글·수·True/False/None) → JSON(이 벤치가 쓴 읽기 코드의 출력만) */
function pyRepr(s) {
  const j = String(s).trim().replace(/\(/g, '[').replace(/\)/g, ']').replace(/'/g, '"').replace(/\bTrue\b/g, 'true').replace(/\bFalse\b/g, 'false').replace(/\bNone\b/g, 'null').replace(/,\s*\]/g, ']');
  return JSON.parse(j);
}

/**
 * 한 회의 환경을 연다.
 * @param {object} o
 * @param {'A'|'B'|'C'} o.arm
 * @param {{needs: string[], scene?: string, setupBlender?: string, inject?: {blenderWrite: number}}} o.task
 * @param {{kind: 'bpy-python'|'blender-exe', path: string}|null} o.blender
 * @param {string|null} o.pdServe  pd-serve 실행 파일(없으면 Pd 과제는 열지 않음)
 */
async function openEnv({ arm, task, blender, pdServe, runDir, now = Date.now }) {
  fs.mkdirSync(runDir, { recursive: true });
  const env = { arm, runDir, counts: { modelTools: 0, internal: 0, internalByKind: {}, bookkeeping: 0, injected: 0 }, modelCalls: [], closers: [], phase: 'setup' };
  const count = (k) => { if (env.phase !== 'run') return; env.counts.internal++; env.counts.internalByKind[k] = (env.counts.internalByKind[k] || 0) + 1; };

  // ── Blender(시험 장면 사본) ──
  let car = null, rid = 1000;
  if (task.needs.includes('blender')) {
    if (!blender) throw Object.assign(new Error('Blender(bpy 또는 blender.exe)를 못 찾음'), { blocked: true });
    const original = task.scene;
    const managed = path.join(runDir, 'scene-copy.blend');
    fs.copyFileSync(original, managed);
    env.original = { path: original, sha: sha256(original) };
    const raw = makeCar({ blender, dir: runDir });
    env.closers.push(() => raw.dispose());
    let writes = 0;
    // 계측·실패 주입 자리: 사이드카 앞(세 arm 모두 여기를 지남)
    const wrap = (fn) => async (req) => {
      const c = req && req.type === 'mcp' && req.action === 'command' ? req.command : null;
      if (!c) { if (env.phase === 'run') env.counts.bookkeeping++; return fn(req); }
      count(`blender.${c.type}`);
      const r = await fn(req);
      if (c.type === 'execute_code' && env.phase === 'run') {
        writes++;
        if (task.inject && task.inject.blenderWrite === writes) { env.counts.injected++; env.injectedAt = { write: writes, ok: !!(r && r.ok && r.answer && r.answer.status === 'success') }; return { ok: false, error: '주입된 고장(벤치 B09): 보낸 뒤 연결이 끊겨 답을 잃음 — 적용됐는지 모름' }; }
      }
      return r;
    };
    car = { status: () => raw.status(), onStatus: (f) => raw.onStatus(f), internal: wrap((r) => raw.internal(r)), request: (r) => raw.request(r) };
    const opened = await raw.request({ id: ++rid, gen: GEN, type: 'open', path: managed });
    if (!opened || !opened.ok) throw new Error(`시험 장면을 못 엶: ${(opened && opened.error) || '답 없음'}`);
    env.blenderRead = async (code) => {
      const r = await raw.internal({ type: 'mcp', action: 'command', command: { type: 'execute_code', params: { code } }, gen: GEN });
      if (!r || !r.ok || r.answer.status !== 'success') throw new Error(`판정 읽기 실패: ${(r && (r.error || (r.answer && r.answer.message))) || ''}`);
      return pyRepr(r.answer.result.result);
    };
    env.sceneHash = async () => (await raw.internal({ type: 'mcp', action: 'log', gen: GEN })).hash;
    if (task.setupBlender) await env.blenderRead(task.setupBlender); // 시작 상태(모든 arm 같음) — 판정 읽기와 같은 길, 계측 밖
  }

  // ── Pd 엔진 ──
  let pdChild = null, pdLocal = null;
  if (task.needs.includes('pd')) {
    if (!pdServe || !fs.existsSync(pdServe)) throw Object.assign(new Error(`pd-serve 없음(${pdServe || '지정 안 됨'}) — Windows는 아직 pd-serve.exe가 없음(PD_ENGINE_RUN 문서)`), { blocked: true });
    if (arm === 'C') {
      const { PdServe } = require(D('patch-control-pd.cjs'));
      const { createServer } = require(D('pd-mcp-server.cjs'));
      pdLocal = createServer({ pd: new PdServe(pdServe) });
      await pdLocal.pd.ready;
      env.closers.push(() => pdLocal.close());
    } else {
      pdChild = mcpStdioClient({ command: process.execPath, args: [D('pd-mcp-server.cjs')], env: { PATH: process.env.PATH || '', SystemRoot: process.env.SystemRoot || '', PD_SERVE: pdServe }, cwd: runDir });
      await pdChild.init();
      env.closers.push(() => pdChild.close());
    }
    const base = pdLocal || pdChild;
    env.pd = { callTool: (n, a) => base.callTool(n, a) }; // 판정용(계측 밖)
    env.renderLog = [];
    env.pdCall = async (n, a) => {
      count(`pd.${n}`);
      if (!(task.watchRender && n === 'pd_render_check' && env.phase === 'run')) return base.callTool(n, a);
      // B06 판정: render_check마다 그때 그린 패치의 osc~ 목록과 판정을 남김(계측 밖 읽기)
      let osc = [];
      if (a && typeof a.patch === 'string') osc = [...a.patch.matchAll(/osc~\s+(-?[\d.]+)/g)].map((m) => Number(m[1]));
      else { const g = await base.callTool('pd_get_graph', {}); try { osc = JSON.parse(g.text).objects.filter((o) => /^osc~(\s|$)/.test(o.text || '')).map((o) => Number(String(o.text).split(/\s+/)[1])); } catch { /* */ } }
      const r = await base.callTool(n, a);
      let pass = false; try { pass = JSON.parse(r.text).pass === true; } catch { /* */ }
      env.renderLog.push({ osc, pass });
      return r;
    };
  }

  // ── 앱의 직접 MCP 길(ai-mcp.cjs) — A의 Blender 도구 · B·C의 mcp route가 같은 call() ──
  const { createAiMcp } = require(D('ai-mcp.cjs'));
  const aiMcp = createAiMcp({ car, node: () => ({ command: process.execPath }), codeMode: false, codeModeWrite: false });
  const prep = await aiMcp.prepare({ apps: task.needs.includes('blender') ? ['blender'] : [] });
  env.closers.push(() => prep.finish && prep.finish());
  const session = () => aiMcp.session();

  // ── arm별 도구 ──
  let tools = [], call;
  if (arm === 'A') {
    const blenderTools = prep.used ? prep.tools.map((n) => ({ name: n })) : [];
    const full = [];
    if (task.needs.includes('blender')) {
      const { toolList } = require(D('cm-policy.cjs'));
      full.push(...toolList({ blender: { ok: true, route: 'direct' } }).filter((t) => blenderTools.some((b) => b.name === t.name)));
    }
    if (pdChild) full.push(...pdChild.tools.filter((t) => PD_TOOLS.includes(t.name)));
    tools = full;
    call = async (name, args) => {
      if (name.startsWith('pd_')) { if (!PD_TOOLS.includes(name) || !env.pdCall) return { isError: true, text: `쓸 수 없는 도구: ${name}` }; const r = await env.pdCall(name, args); return r; }
      const s = session(); if (!s) return { isError: true, text: 'MCP 부름이 끝났어요' };
      return s.call(name, args);
    };
  } else {
    const fx = await codeModeArm({ arm, car, session, env, task, pdChild, pdLocal, now });
    tools = fx.tools; call = fx.call; env.codeMode = fx;
  }
  const counted = async (name, args) => {
    env.counts.modelTools++;
    const t0 = now();
    let r; try { r = await call(name, args); } catch (e) { r = { isError: true, text: String(e && e.message || e) }; }
    env.modelCalls.push({ name, ms: now() - t0, isError: !!r.isError, argBytes: Buffer.byteLength(JSON.stringify(args || {})), answerBytes: Buffer.byteLength(String(r.text ?? '')) });
    return r;
  };
  const br = await openBridge({ tools, call: counted });
  env.closers.push(() => br.close());
  const cfg = path.join(runDir, 'mcp.json');
  fs.writeFileSync(cfg, JSON.stringify({ mcpServers: { cw: { command: process.execPath, args: [PROXY], env: { CW_AI_MCP_PORT: String(br.port), CW_AI_MCP_TOKEN: br.token } } } }), { mode: 0o600 });
  env.mcp = { config: cfg, allowed: tools.map((t) => `mcp__cw__${t.name}`), tools: tools.map((t) => t.name) };
  env.close = async () => { for (const c of env.closers.reverse()) { try { await c(); } catch { /* 닫기 */ } } };
  return env;
}

/** B·C: Code Mode 쓰기 façade(createWriteFacade + 같은 run 상태 기계) — 노출 도구는 두 arm 같음, route만 다름 */
async function codeModeArm({ arm, car, session, env, task, pdChild, pdLocal, now }) {
  const C = require(D('cm-contract.cjs'));
  const { createRegistry, BUILTIN } = require(D('cm-registry.cjs'));
  const { createJournal } = require(D('cm-journal.cjs'));
  const { createSandbox } = require(D('cm-sandbox.cjs'));
  const { createRunTx } = require(D('cm-run-tx.cjs'));
  const { createWriteFacade, WRITE_TOOLS } = require(D('cm-write-facade.cjs'));
  const { mcpRoute } = require(D('cm-broker.cjs'));
  const { PD_ENGINE_CAPS } = require(D('cm-adapters.cjs'));
  const { FACADE_TOOLS } = require(D('cm-facade.cjs'));
  const registry = createRegistry({ builtin: BUILTIN.filter((c) => c.app !== 'pd') });
  const hasPd = !!(pdChild || pdLocal);
  const pdTools = hasPd ? PD_TOOLS : [];
  if (hasPd) for (const c of PD_ENGINE_CAPS) { const r = registry.register(arm === 'B' ? { ...c, routes: ['mcp'] } : c); if (!r.ok) throw new Error(`pd.engine 등록 실패 ${c.id}: ${r.errors.join(' · ')}`); }
  const pdRoute = { available: (cap) => (cap.via === 'pdEngine' ? (hasPd ? true : 'Pd 엔진 없음') : 'Pd 엔진 길이 아님'), exec: async (cap, a) => C.fromLegacy(null, arm === 'B' ? 'mcp' : 'native', await env.pdCall(cap.tool, a)) };
  const std = mcpRoute();
  // B: pd = 같은 MCP 자식(stdio) · blender = 같은 call() · C: pd = 이 프로세스 안 같은 서버(native) · blender.code.execute만 mcp
  const routes = arm === 'B'
    ? { mcp: { available: (cap, e) => (cap.via ? pdRoute.available(cap) : std.available(cap, e)), exec: (cap, a, e) => (cap.via ? pdRoute.exec(cap, a) : std.exec(cap, a, e)) } }
    : { mcp: std, ...(hasPd ? { native: pdRoute } : {}) };
  const av = () => ({ blender: { ok: !!car }, ...(hasPd ? { pdEngine: { ok: true, tools: pdTools } } : {}) });
  // broker는 세션이 있으면 세션의 av를 씀 → 따로 도는 Pd 엔진 연결(pdEngine)을 그 av에 더해 줌(정책 판정은 같은 checkCall)
  const sess = () => { const s = session(); return s ? { ...s, av: { ...s.av, ...av() , blender: s.av.blender } } : null; };
  const makeTx = (o) => createRunTx({ ...o, av, routes, session: sess, now });
  const sandbox = createSandbox({ node: { command: process.execPath } });
  const journal = createJournal();
  const f = createWriteFacade({ sandbox, registry, journal, car, app: null, av, now, makeTx });
  // B: native 쓰기(set_transform)를 run 허락에서 뺌(같은 MCP만) · C: native 먼저(broker가 cap.routes 차례 — 읽기는 widen으로 mcp·native, C는 아래에서 native만 남김)
  const blenderCaps = arm === 'B' ? ['blender.scene.inspect', 'blender.object.inspect', 'blender.code.execute'] : ['blender.scene.inspect', 'blender.object.inspect', 'blender.object.set_transform', 'blender.code.execute'];
  const caps = [...(car ? blenderCaps : []), ...(hasPd ? ['pd.engine.*'] : [])];
  const apps = [...(car ? ['blender'] : []), ...(hasPd ? ['pd'] : [])];
  if (arm === 'C') { // 읽기 route 차례를 native 먼저로(검증된 native — CM-03): broker는 cap.routes 앞에서부터 고름
    const reg = f.tx.registry, get0 = reg.get, conn0 = reg.connected;
    const nativeFirst = (c) => (c && c.app === 'blender' && c.effect === 'read' && c.routes.includes('native') ? Object.freeze({ ...c, routes: ['native', ...c.routes.filter((r) => r !== 'native')] }) : c);
    reg.get = (id) => nativeFirst(get0(id)); reg.connected = (a) => conn0(a).map(nativeFirst);
  }
  const search = { ...FACADE_TOOLS.find((t) => t.name === 'cm_search'), description: 'Code Mode: find capabilities (read AND write) by words. Returns short {id, app, effect, description}.' };
  const describe = FACADE_TOOLS.find((t) => t.name === 'cm_describe');
  const inspect = { name: 'cm_inspect', description: 'Code Mode: status, journal and diff of a run started by cm_execute in this session.', inputSchema: { type: 'object', properties: { runId: { type: 'string' } }, required: ['runId'] } };
  const tools = [search, describe, ...WRITE_TOOLS, inspect];
  const call = async (name, args) => {
    if (name === 'cm_search') return { text: JSON.stringify(f.tx.broker.search(String(args.query || ''), { app: args.app, limit: Math.min(50, Number(args.limit) || 20) }).filter((c) => caps.some((p) => (p.endsWith('*') ? c.id.startsWith(p.slice(0, -1)) : c.id === p)))) };
    if (name === 'cm_describe') return { text: JSON.stringify(f.tx.broker.describe(Array.isArray(args.ids) ? args.ids.slice(0, 20) : []).filter((c) => caps.some((p) => (p.endsWith('*') ? c.id.startsWith(p.slice(0, -1)) : c.id === p)))) };
    if (name === 'cm_execute') { const r = await f.execute({ code: args.code, intent: args.intent, capabilities: caps, apps }); env.cmRuns = (env.cmRuns || 0) + 1; (env.cmOutcomes = env.cmOutcomes || []).push({ state: r.state || r.status, worker: r.worker && r.worker.status, blender: r.blender && r.blender.status, reason: String(r.reason || (r.error && r.error.detail) || '').slice(0, 200) }); const { code: _c, ...rr } = r; return { isError: r.status === 'rejected' || r.state === 'blocked', text: JSON.stringify(rr).slice(0, 100000) }; }
    return f.call(name, args);
  };
  return { tools, call, facade: f, journal, caps };
}

module.exports = { openEnv, mcpStdioClient, openBridge, pyRepr, PD_TOOLS, ROOT, GEN, sha256 };
