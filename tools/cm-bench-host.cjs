'use strict';
/**
 * CODE-MODE-HYBRID-01 CM-07 · CODE-MODE-OPTIMIZATION-01(2차 CMO) — 벤치 한 회(run)의 환경: 시험 사본 + 진짜 앱 모듈 + 비교군(arm)별 도구 노출.
 * 정본 설계: docs/working/CODE_MODE_OPTIMIZATION_20261125.md 7~9절(사용자 원문) · 하네스 설명: docs/working/CODE_MODE_CM07_BENCH_20261125.md(1차 + '2차(CMO)' 절)
 *
 * 같은 것(모든 arm): 같은 시험 장면 사본(사용자 작품 아님) · 같은 Blender 사이드카 · 같은 Renat 시험 작품(seed) · 같은 Pd 엔진 서버 코드 · 같은 Max 허브(PC 실앱일 때만)
 *   · 같은 MCP 프록시(desktop/ai-mcp-proxy.cjs) · 같은 CLI 인자(ai-mcp-cli.cjs claudeArgs) · 같은 lock 묶음(회마다 새로 — 앞 회의 미리 보기 lock이 넘어오지 않게).
 * arm(도구 노출·길만 다름):
 *   A  = 기존 직접 MCP: 앱 ai-mcp.cjs의 같은 toolList·call()(blender_*·app_*·max_* — 배치·코드 실행 능력 모두) + pd_*(따로 도는 Pd MCP 서버)
 *   B·C = 1차(CM-07) 그대로 — 다시 재현용(B: run 허락을 손으로 고른 목록·MCP만 / C: native 먼저)
 *   B+ = 개선 Code Mode + MCP: run 허락 = **이 길(mcp)로 실제로 부를 수 있는 capability 전부를 계산**(손 목록 아님 — B01-B 원인 고침) · cm_explore 포함
 *        · 제품 Capability Context(desktop/cm-context.cjs buildContext — claude/cmo-context)가 있으면 그 글을 cm_execute 설명에 붙임(없으면 기록에 'absent')
 *   C+ = 개선 Code Mode + Native/MCP: 같은 계산(두 길) · 읽기 native 먼저 · app.graph.* 후보(작품 밖) · 나머지 B+와 같음
 *   H  = Adaptive Hybrid: A의 직접 도구 + C+의 Code Mode 도구를 같이 두고 Router 추천(recommendRoute — claude/cmo-router)을 Context 글에 실음. 추천 ≠ 강제(둘 다 열림).
 *        Router가 없으면 blocked(가짜 추천을 만들지 않음).
 * 실패 주입(B09 · 2차): **장면을 실제로 바꾼 첫 Blender 쓰기**(사이드카 execute_code 답 changed:true)의 답만 잃음 — 모든 arm이 지나는 같은 자리(사이드카 앞).
 *   1차는 "첫 execute_code"라 A에서는 읽기 코드의 답이 유실됐었다(기록 runs.jsonl i=8) → 고침. 주입 지점(몇 번째 execute_code·바뀐 물체 수)을 기록.
 * 공통 journal(B09): 사이드카 기록(`mcp log` — MCP 길·native 길 모든 execute_code의 전후 지문·code_sha)을 회 끝에 읽어 복구·중복 판정에 씀.
 * 채택: 하네스는 **채택하지 않는다**(facade.commit·cm-commit을 부르지 않음 — 부르면 세어 기록). 후보 판정은 시험 사본의 readback. 제품 채택은 기존 시험(문서 표).
 * 디스크: run 폴더(임시)에만. 원본 시험 장면은 읽기만(sha256 앞뒤 비교).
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

/** arm 이름 → 설정. legacy = 1차 CM-07 그대로(재현용) */
const ARMS = Object.freeze({
  A: { codeMode: false, direct: true },
  B: { codeMode: true, legacy: 'B', mode: 'mcp' },
  C: { codeMode: true, legacy: 'C', mode: 'mixed', nativeFirst: true },
  'B+': { codeMode: true, mode: 'mcp', explore: true, context: true },
  'C+': { codeMode: true, mode: 'mixed', nativeFirst: true, explore: true, context: true },
  H: { codeMode: true, direct: true, mode: 'mixed', nativeFirst: true, explore: true, context: true, router: true },
  // D5(FC-10): 과제별 라우터(desktop/cm-task-route.cjs — LLM 0)가 프롬프트·needs로 A(Direct) 또는 C+(Code Mode)를 골라 그 arm 그대로 · 라우터 비용(ms·토큰 0)을 기록
  R: { taskRouter: true, codeMode: true },
});

/** 제품 쪽 개선(다른 브랜치가 만듦)을 있으면 씀 — 없으면 null(지어내지 않음). 계약: desktop/cm-context-contract.cjs(CONTEXT_VERSION 1.0.0) */
function productParts() {
  const tryReq = (f) => { try { return require(D(f)); } catch { return null; } };
  const ctx = tryReq('cm-context.cjs');
  const route = tryReq('cm-route.cjs');
  const contract = tryReq('cm-context-contract.cjs');
  // 시험 전용: 배선 시험이 가짜 Router/Context를 끼울 자리(기록에 'stub' — 제품 성능이 아님). 실 벤치(run-bench.ps1)는 이 env를 넣지 않음
  const stub = process.env.CW_BENCH_PRODUCT_STUB ? require(path.resolve(process.env.CW_BENCH_PRODUCT_STUB)) : null;
  const pick = (k, m) => (stub && typeof stub[k] === 'function' ? stub[k] : m && typeof m[k] === 'function' ? m[k] : null);
  return {
    buildContext: pick('buildContext', ctx), searchCaps: pick('searchCaps', ctx), adaptExecuteTool: pick('adaptExecuteTool', ctx), recommendRoute: pick('recommendRoute', route), contract,
    source: stub ? 'stub(시험용 — 제품 아님)' : 'product',
  };
}

/** 글 속 capability id(모델에게 보인 설명·안내에서 '추천'으로 셈) — 앱 이름으로 시작하는 a.b.c 꼴 */
const CAP_ID_RE = /\b(?:blender|app|pd|max|td)\.[a-z_]+(?:\.[a-z_]+)+\b/g;
const mentionedIds = (text) => [...new Set(String(text || '').match(CAP_ID_RE) || [])];

/**
 * 한 회의 환경을 연다.
 * @param {object} o
 * @param {'A'|'B'|'C'|'B+'|'C+'|'H'|'R'} o.arm
 * @param {{needs: string[], scene?: string, setupBlender?: string, inject?: {firstChange?: boolean}, kind?: string}} o.task
 */
async function openEnv({ arm, task, blender, pdServe, runDir, now = Date.now, product = productParts(), prompt = '' }) {
  let spec = ARMS[arm];
  if (!spec) throw new Error(`모르는 arm ${arm}`);
  let taskRoute = null;
  if (spec.taskRouter) { // D5: 제품 규칙 그대로(연결 확인 전 — 능력 판정은 제품 부름에서)
    const R = require(D('cm-task-route.cjs')); const t0 = process.hrtime.bigint();
    const s = R.signalsOf(prompt, { apps: task.needs }); const rr = R.ruleRoute(s);
    taskRoute = { route: rr.route, class: s.class, why: rr.why, policyVersion: R.POLICY, routerMs: Number(process.hrtime.bigint() - t0) / 1e6, routerTokens: 0, as: rr.route === 'code-mode' ? 'C+' : 'A' };
    spec = ARMS[taskRoute.as];
  }
  fs.mkdirSync(runDir, { recursive: true });
  const env = { arm, taskRoute, runDir, counts: { modelTools: 0, internal: 0, internalByKind: {}, bookkeeping: 0, injected: 0, execCode: 0, execChanged: 0 }, modelCalls: [], closers: [], phase: 'setup', commits: 0 };
  const count = (k) => { if (env.phase !== 'run') return; env.counts.internal++; env.counts.internalByKind[k] = (env.counts.internalByKind[k] || 0) + 1; };
  const locks = require(D('cm-lock.cjs')).createLocks(); // 회마다 새 lock 묶음(앱 본체 하나 = shared와 같은 꼴 — 직접 길·Code Mode가 같은 것을 씀)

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
    // 계측·실패 주입 자리: 사이드카 앞(모든 arm이 여기를 지남 — A의 직접 도구·B/C의 mcp route·native route 모두)
    const wrap = (fn) => async (req) => {
      const c = req && req.type === 'mcp' && req.action === 'command' ? req.command : null;
      if (!c) { if (env.phase === 'run') env.counts.bookkeeping++; return fn(req); }
      count(`blender.${c.type}`);
      const r = await fn(req);
      if (c.type === 'execute_code' && env.phase === 'run') {
        env.counts.execCode++;
        const changed = !!(r && r.ok && r.answer && r.answer.status === 'success' && r.answer.result && r.answer.result.changed);
        if (changed) env.counts.execChanged++;
        // 2차(CMO): 장면을 실제로 바꾼 첫 쓰기의 답만 잃음(적용은 됨). 읽기 코드(changed:false)는 그대로 지나감 — 모든 arm 같은 규칙
        if (task.inject && task.inject.firstChange && changed && !env.injectedAt) {
          env.counts.injected++;
          env.injectedAt = { execIndex: env.counts.execCode, applied: true, entry: r.answer.result.entry ?? null, codeBytes: Buffer.byteLength(String((c.params && c.params.code) || '')) };
          return { ok: false, error: '주입된 고장(벤치 B09): 보낸 뒤 연결이 끊겨 답을 잃음 — 적용됐는지 모름' };
        }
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
    // 기록이 남지 않는 읽기(사이드카 get_scene_info·get_object_info — execute_code가 아니라 사이드카 journal에 안 들어감):
    // run 도중(실험 변형 되돌리기 직전) 후보를 읽을 때 씀 — execute_code로 읽으면 그 기록이 run 뒤에 끼어 되돌리기가 'foreign'으로 멈춤(하네스가 결과를 바꿈)
    env.blenderInfo = async (name) => { const r = await raw.internal({ type: 'mcp', action: 'command', command: name ? { type: 'get_object_info', params: { name } } : { type: 'get_scene_info', params: {} }, gen: GEN }); return r && r.ok && r.answer && r.answer.status === 'success' ? r.answer.result : null; };
    env.sidecarLog = async () => { const l = await raw.internal({ type: 'mcp', action: 'log', gen: GEN }); return { hash: l && l.hash, entries: (l && l.entries) || [] }; };
    env.sceneHash = async () => (await env.sidecarLog()).hash;
    if (task.setupBlender) await env.blenderRead(task.setupBlender); // 시작 상태(모든 arm 같음) — 판정 읽기와 같은 길, 계측 밖
    const l0 = await env.sidecarLog(); env.baseLog = { hash: l0.hash, lastEntry: l0.entries.reduce((m, e) => Math.max(m, e.id), 0) };
  }

  // ── Renat 시험 작품 · Max 실앱 ──
  if (task.needs.includes('app')) env.app = await require('./cm-bench-app.cjs').openWork();
  if (task.needs.includes('max')) {
    const m = await require('./cm-bench-app.cjs').openMax();
    if (!m.ok) throw Object.assign(new Error(m.why), { blocked: true });
    env.max = m; env.closers.push(() => m.close());
  }
  if (task.needs.includes('td')) throw Object.assign(new Error('TouchDesigner 실앱 연결은 이 하네스에 아직 없음(TDMCP 허브 붙이기 미구현 — 1차 실모델 범위 밖) — 가짜 TD로 바꾸지 않음'), { blocked: true });

  // ── Pd 엔진 ──
  let pdChild = null, pdLocal = null;
  if (task.needs.includes('pd')) {
    if (!pdServe || !fs.existsSync(pdServe)) throw Object.assign(new Error(`pd-serve 없음(${pdServe || '지정 안 됨'}) — Windows는 아직 pd-serve.exe가 없음(PD_ENGINE_RUN 문서)`), { blocked: true });
    if (spec.codeMode && spec.mode === 'mixed') {
      const { PdServe } = require(D('patch-control-pd.cjs'));
      const { createServer } = require(D('pd-mcp-server.cjs'));
      pdLocal = createServer({ pd: new PdServe(pdServe) });
      await pdLocal.pd.ready;
      env.closers.push(() => pdLocal.close());
    }
    if (!pdLocal || spec.direct) { // A·B·B+ = 자식 프로세스(MCP stdio) · H = 직접 도구도 있어 자식도(같은 엔진이 아님 → H의 Pd는 native 하나만 씀: 아래)
      if (!pdLocal) {
        pdChild = mcpStdioClient({ command: process.execPath, args: [D('pd-mcp-server.cjs')], env: { PATH: process.env.PATH || '', SystemRoot: process.env.SystemRoot || '', PD_SERVE: pdServe }, cwd: runDir });
        await pdChild.init();
        env.closers.push(() => pdChild.close());
      }
    }
    const base = pdLocal || pdChild;
    env.pd = { callTool: (n, a) => base.callTool(n, a) }; // 판정용(계측 밖)
    env.pdTools = pdChild ? pdChild.tools.filter((t) => PD_TOOLS.includes(t.name)) : (pdLocal.tools || []).filter((t) => PD_TOOLS.includes(t.name));
    env.renderLog = [];
    env.pdCall = async (n, a) => {
      count(`pd.${n}`);
      if (!(task.watchRender && n === 'pd_render_check' && env.phase === 'run')) return base.callTool(n, a);
      let osc = [];
      if (a && typeof a.patch === 'string') osc = [...a.patch.matchAll(/osc~\s+(-?[\d.]+)/g)].map((m) => Number(m[1]));
      else { const g = await base.callTool('pd_get_graph', {}); try { osc = JSON.parse(g.text).objects.filter((o) => /^osc~(\s|$)/.test(o.text || '')).map((o) => Number(String(o.text).split(/\s+/)[1])); } catch { /* */ } }
      const r = await base.callTool(n, a);
      let pass = false; try { pass = JSON.parse(r.text).pass === true; } catch { /* */ }
      env.renderLog.push({ osc, pass });
      return r;
    };
  }

  // ── 앱의 직접 MCP 길(ai-mcp.cjs) — A의 도구 · Code Mode mcp route가 같은 call() ──
  const { createAiMcp } = require(D('ai-mcp.cjs'));
  const aiMcp = createAiMcp({ car, work: env.app ? env.app.work : null, hub: env.max ? env.max.hub : null, ensure: env.max ? env.max.ensure : null, node: () => ({ command: process.execPath }), codeMode: false, codeModeWrite: false, locks });
  const prep = await aiMcp.prepare({ apps: task.needs.filter((x) => ['blender', 'max', 'td'].includes(x)) });
  env.closers.push(async () => {
    const rec = prep.finish ? await prep.finish() : null;
    // Max: 이번 회에 더한 cwai_ 물체만 지움(우리 패치 안 · 앱의 실행 취소와 같은 허브 remove) — 사람 패치·물체는 안 건드림
    const mx = rec && rec.undo && Array.isArray(rec.undo.max) ? rec.undo.max : [];
    if (mx.length && env.max) { const r = await env.max.hub({ server: 'max', remove: mx, timeout: 30 }, 120000).catch((e) => ({ ok: false, error: e.message })); env.maxCleanup = { removed: mx.length, ok: !!(r && r.ok) }; }
  });
  const session = () => aiMcp.session();
  const sav = session() ? session().av : {};
  env.av = sav;

  // ── arm별 도구 ──
  let tools = [], call = async (name) => ({ isError: true, text: `쓸 수 없는 도구: ${name}` });
  const { toolList } = require(D('cm-policy.cjs'));
  const direct = spec.direct ? [...toolList(sav).filter((t) => (prep.tools || []).includes(t.name)), ...(env.pdTools || [])] : [];
  const directCall = async (name, args) => {
    if (name.startsWith('pd_')) { if (!PD_TOOLS.includes(name) || !env.pdCall) return { isError: true, text: `쓸 수 없는 도구: ${name}` }; return env.pdCall(name, args); }
    const s = session(); if (!s) return { isError: true, text: 'MCP 부름이 끝났어요' };
    return s.call(name, args);
  };
  let fx = null;
  if (spec.codeMode) {
    if (spec.router && !product.recommendRoute) throw Object.assign(new Error('H: Router(recommendRoute — claude/cmo-router desktop/cm-route.cjs)가 이 사본에 없음 → H는 blocked(가짜 추천을 만들지 않음)'), { blocked: true });
    fx = await codeModeArm({ arm, spec, car, session, ext: aiMcp.cmExt(), env, task, pdChild, pdLocal, now, locks, product, prompt, directTools: direct.map((t) => t.name) });
    env.codeMode = fx;
  }
  tools = [...direct, ...(fx ? fx.tools : [])];
  const directNames = new Set(direct.map((t) => t.name));
  call = async (name, args) => (directNames.has(name) ? directCall(name, args) : fx ? fx.call(name, args) : { isError: true, text: `쓸 수 없는 도구: ${name}` });
  env.shownText = tools.map((t) => `${t.name}: ${t.description || ''}`).join('\n'); // 모델에게 보인 도구 설명(추천 감사용)
  const counted = async (name, args) => {
    env.counts.modelTools++;
    const t0 = now();
    let r; try { r = await call(name, args); } catch (e) { r = { isError: true, text: String(e && e.message || e) }; }
    env.modelCalls.push({ name, ms: now() - t0, isError: !!r.isError, argBytes: Buffer.byteLength(JSON.stringify(args || {})), answerBytes: Buffer.byteLength(String(r.text ?? '')) });
    if (name === 'cm_search' || name === 'cm_describe') (env.discoveryAnswers = env.discoveryAnswers || []).push(String(r.text || '').slice(0, 20000));
    return r;
  };
  const br = await openBridge({ tools, call: counted });
  env.closers.push(() => br.close());
  const cfg = path.join(runDir, 'mcp.json');
  fs.writeFileSync(cfg, JSON.stringify({ mcpServers: { cw: { command: process.execPath, args: [PROXY], env: { CW_AI_MCP_PORT: String(br.port), CW_AI_MCP_TOKEN: br.token } } } }), { mode: 0o600 });
  env.mcp = { config: cfg, allowed: tools.map((t) => `mcp__cw__${t.name}`), tools: tools.map((t) => t.name) };
  env.close = async () => {
    if (fx) for (const r of fx.journal.list()) { try { fx.facade.tx.release(r.runId); } catch { /* */ } } // 미리 보기 lock 놓기(채택은 안 함)
    for (const c of env.closers.reverse()) { try { await c(); } catch { /* 닫기 */ } }
  };
  return env;
}

/** Code Mode arm(B·C·B+·C+·H): 같은 쓰기 façade(createWriteFacade + run 상태 기계) — 노출 도구 같음, route·허락 계산만 다름 */
async function codeModeArm({ arm, spec, car, session, ext = null, env, task, pdChild, pdLocal, now, locks, product, prompt, directTools = [] }) {
  const C = require(D('cm-contract.cjs'));
  const { createRegistry, BUILTIN } = require(D('cm-registry.cjs'));
  const { createJournal } = require(D('cm-journal.cjs'));
  const { createSandbox } = require(D('cm-sandbox.cjs'));
  const { createRunTx } = require(D('cm-run-tx.cjs'));
  const { createWriteFacade, WRITE_TOOLS } = require(D('cm-write-facade.cjs'));
  const { mcpRoute } = require(D('cm-broker.cjs'));
  const { PD_ENGINE_CAPS } = require(D('cm-adapters.cjs'));
  const { FACADE_TOOLS } = require(D('cm-facade.cjs'));
  const mixed = spec.mode === 'mixed';
  const registry = createRegistry({ builtin: BUILTIN.filter((c) => c.app !== 'pd') });
  const hasPd = !!(pdChild || pdLocal);
  if (hasPd) for (const c of PD_ENGINE_CAPS) { const r = registry.register(mixed ? c : { ...c, routes: ['mcp'] }); if (!r.ok) throw new Error(`pd.engine 등록 실패 ${c.id}: ${r.errors.join(' · ')}`); }
  const pdRoute = { available: (cap) => (cap.via === 'pdEngine' ? (hasPd ? true : 'Pd 엔진 없음') : 'Pd 엔진 길이 아님'), exec: async (cap, a) => C.fromLegacy(null, mixed ? 'native' : 'mcp', await env.pdCall(cap.tool, a)) };
  const std = mcpRoute();
  const routes = !mixed
    ? { mcp: { available: (cap, e) => (cap.via ? pdRoute.available(cap) : std.available(cap, e)), exec: (cap, a, e) => (cap.via ? pdRoute.exec(cap, a, e) : std.exec(cap, a, e)) } }
    : { mcp: std, ...(hasPd ? { native: pdRoute } : {}) };
  const appCm = mixed && env.app ? env.app.cm : null; // app.graph.*(native · 후보는 작품 밖) — MCP만인 arm에는 없음(그 arm의 작품 쓰기는 app.work.apply = 직접 길)
  const av = () => ({ ...(session() ? session().av : {}), blender: { ok: !!car }, ...(appCm || (env.app && session() && session().av.app && session().av.app.ok) ? { app: { ok: true } } : {}), ...(hasPd ? { pdEngine: { ok: true, tools: PD_TOOLS } } : {}) });
  const sess = () => { const s = session(); return s ? { ...s, av: { ...s.av, ...(hasPd ? { pdEngine: { ok: true, tools: PD_TOOLS } } : {}), blender: s.av.blender } } : null; };
  const makeTx = (o) => createRunTx({ ...o, av, routes, session: sess, now, ...(ext ? { ext } : {}) }); // CMO-CAPS: 제품과 같은 Max·TD run 되돌리기
  const sandbox = createSandbox({ node: { command: process.execPath } });
  const journal = createJournal();
  const f = createWriteFacade({ sandbox, registry, journal, car, app: appCm, av, now, makeTx, locks });
  // 채택 감시: 하네스는 채택하지 않음 — 불리면 세고 거절(후보 생성 성능 판정은 사본 readback)
  const commit0 = f.commit; f.commit = async () => { env.commits++; return { status: 'rejected', error: { code: 'bench-no-adopt', detail: '벤치 하네스는 채택하지 않아요(사람 몫)' } }; }; void commit0;
  const reg = f.tx.registry;
  if (spec.nativeFirst) { // 읽기 route 차례를 native 먼저로(검증된 native — CM-03): broker는 cap.routes 앞에서부터 고름
    const get0 = reg.get, conn0 = reg.connected;
    const nativeFirst = (c) => (c && c.app === 'blender' && c.effect === 'read' && c.routes.includes('native') ? Object.freeze({ ...c, routes: ['native', ...c.routes.filter((r) => r !== 'native')] }) : c);
    reg.get = (id) => nativeFirst(get0(id)); reg.connected = (a) => conn0(a).map(nativeFirst);
  }
  const apps = [...(car ? ['blender'] : []), ...(env.app ? ['app'] : []), ...(env.max ? ['max'] : []), ...(hasPd ? ['pd'] : [])];
  // run 허락(capabilities)
  let caps;
  if (spec.legacy === 'B') caps = [...(car ? ['blender.scene.inspect', 'blender.object.inspect', 'blender.code.execute'] : []), ...(hasPd ? ['pd.engine.*'] : [])];
  else if (spec.legacy === 'C') caps = [...(car ? ['blender.scene.inspect', 'blender.object.inspect', 'blender.object.set_transform', 'blender.code.execute'] : []), ...(hasPd ? ['pd.engine.*'] : [])];
  else { // B+·C+·H: **제품 기본 허락 규칙 그대로**(cm-run-tx begin: 읽기 + 좁은 쓰기 WRITE_CAPS) ∩ 이 arm의 길로 실제로 부를 수 있는 것 — 손 목록 아님(B01-B 고침) ·
    // 하네스가 제품보다 넓히지 않음(raw blender.code.execute·app.work.apply·max 쓰기 등 제품 Code Mode 기본 허락 밖은 빼고 기록 — 직접 길(A·H의 직접 도구)에는 그대로 있음)
    // 따로 도는 Pd 엔진(pd.engine.*)은 CM-06 cm-create와 같이 run에 넣음(제품 앱 부름 배선은 아직 — CM04-ENGINE-WIRE)
    const NARROW = new Set([...require(D('cm-write.cjs')).WRITE_CAPS.map((c) => c.id), ...(require(D('cm-write.cjs')).DEFAULT_EXTRA || [])]); // CMO-CAPS: 제품 기본 허락(11-25 18:18 결정 1·3)과 같게
    const nativeOk = (c) => (c.via === 'pdEngine' ? hasPd : c.app === 'blender' ? !!car : c.app === 'app' ? !!appCm : false);
    const routeOk = (c) => c.routes.some((r) => (r === 'mcp' && !!routes.mcp && (!c.via || hasPd)) || (r === 'native' && mixed && nativeOk(c)));
    const conn = reg.connected(av());
    caps = conn.filter((c) => (c.effect === 'read' || NARROW.has(c.id) || c.via === 'pdEngine') && routeOk(c)).map((c) => c.id);
    env.outsideDefault = conn.filter((c) => c.effect !== 'read' && !NARROW.has(c.id) && c.via !== 'pdEngine').map((c) => c.id); // 기록: 제품 Code Mode 기본 허락 밖 쓰기
  }
  const allowedIds = (list) => { const all = reg.connected(av()).map((c) => c.id); return [...new Set(all.filter((id) => list.some((p) => (p.endsWith('*') ? id.startsWith(p.slice(0, -1)) : id === p))))]; };
  const callable = allowedIds(caps);
  const inCaps = (id) => caps.some((p) => (p.endsWith('*') ? id.startsWith(p.slice(0, -1)) : id === p));

  // 제품 Capability Context(있으면) — 모델 호출 0 · 로컬
  let context = null, contextError = null, recommendation = null;
  if (spec.context && product.buildContext) {
    try {
      // CODE_MODE_OPT_CONTEXT 4절 방법 그대로: 이 run의 허락·열린 길·실제 연결 + Router 끼움(제품 ai-mcp contextFor도 Router가 있으면 늘 끼움 → B+/C+도 같음) ·
      // H만 직접 도구 이름을 넘김(대체 경로로 직접 MCP 도구를 안내할 수 있게 — 그 arm에 실제로 보이는 도구만)
      context = product.buildContext({ request: String(prompt).slice(0, 4000), apps, av: av(), registry: reg, allowed: caps, routes: { mcp: true, native: mixed }, directTools, codeMode: true, ...(product.recommendRoute ? { recommend: product.recommendRoute } : {}) });
      const errs = product.contract && product.contract.contextErrors ? product.contract.contextErrors(context) : [];
      if (errs.length) { contextError = `계약 모양 틀림: ${errs.slice(0, 5).join(' · ')}`; }
      recommendation = context && context.route ? context.route : null;
    } catch (e) { contextError = String(e && e.message || e).slice(0, 300); context = null; }
  }
  if (spec.router && !recommendation && product.recommendRoute && context && context.task) { try { recommendation = product.recommendRoute(context.task, context); } catch (e) { contextError = `${contextError || ''} router: ${e.message}`.trim(); } }

  const sdkSearch = (q, o) => f.tx.broker.search(q, o); // 제품 cm_search와 같은 길(broker → registry.search — claude/cmo-context가 동의어·대체 개선을 여기 넣음)
  const search = { ...FACADE_TOOLS.find((t) => t.name === 'cm_search'), description: 'Code Mode: find capabilities (read AND write) by words. Returns short {id, app, effect, description}.' };
  const describe = FACADE_TOOLS.find((t) => t.name === 'cm_describe');
  const inspect = { name: 'cm_inspect', description: 'Code Mode: status, journal and diff of a run started by cm_execute in this session.', inputSchema: { type: 'object', properties: { runId: { type: 'string' } }, required: ['runId'] } };
  const exec = WRITE_TOOLS.find((t) => t.name === 'cm_execute');
  const ctxText = context && typeof context.text === 'string' ? context.text : '';
  const recText = spec.router && recommendation && !(context && context.route) ? `\nROUTE ADVICE (local router — advice only, every tool stays open): ${recommendation.route}${recommendation.tool ? ` (${recommendation.tool})` : ''} — ${(recommendation.why || []).slice(0, 3).join('; ')}` : '';
  // 제품 adaptExecuteTool(고정 capability 이름 목록을 빼고 Context 글을 붙임)이 있으면 그것 — 없으면(시험 stub 등) 설명 끝에 붙임
  const adapted = context && product.adaptExecuteTool ? product.adaptExecuteTool(exec, context) : ctxText ? { ...exec, description: `${exec.description}\n\n${ctxText}` } : exec;
  const execTool = recText ? { ...adapted, description: `${adapted.description}${recText}` } : adapted;
  const tools = [search, describe, execTool, ...WRITE_TOOLS.filter((t) => t.name !== 'cm_execute'), inspect];
  let creative = null;
  if (spec.explore) {
    const { createCreative, CREATE_TOOLS } = require(D('cm-create.cjs'));
    creative = createCreative({ facade: f, journal, registry: reg });
    tools.push(CREATE_TOOLS.find((t) => t.name === 'cm_explore'));
  }
  // 후보 판정용 readback: run 하나가 되돌려지기 직전(실험 변형마다 · 실패 rollback 포함)에 그 순간 후보 상태를 하네스가 읽음(계측 밖)
  env.candidateSnaps = [];
  const rb0 = f.tx.rollback;
  f.tx.rollback = async (runId, ...rest) => {
    if (task.snapshotCandidates) { try { env.candidateSnaps.push(await task.snapshotCandidates(env, f.tx.state(runId))); } catch (e) { env.candidateSnaps.push({ error: String(e.message).slice(0, 200) }); } }
    return rb0(runId, ...rest);
  };
  const record = (r) => { env.cmRuns = (env.cmRuns || 0) + 1; (env.cmOutcomes = env.cmOutcomes || []).push({ state: r.state || r.status, worker: r.worker && r.worker.status, blender: r.blender && r.blender.status, reason: String(r.reason || (r.error && r.error.detail) || '').slice(0, 200) }); };
  const call = async (name, args) => {
    if (name === 'cm_search') return { text: JSON.stringify(sdkSearch(String(args.query || ''), { app: args.app, limit: Math.min(50, Number(args.limit) || 20) }).filter((c) => c && inCaps(c.id))) };
    if (name === 'cm_describe') return { text: JSON.stringify(f.tx.broker.describe(Array.isArray(args.ids) ? args.ids.slice(0, 20) : []).filter((c) => inCaps(c.id))) };
    if (name === 'cm_execute') { const r = await f.execute({ code: args.code, intent: args.intent, capabilities: caps, apps }); record(r); const { code: _c, ...rr } = r; return { isError: r.status === 'rejected' || r.state === 'blocked', text: JSON.stringify(rr).slice(0, 100000) }; }
    if (name === 'cm_explore' && creative) { const j = await creative.explore({ code: args.code, intent: args.intent, seeds: args.seeds, apps, capabilities: caps }); (env.exploreJobs = env.exploreJobs || []).push(j); for (const c of (j.candidates || [])) record({ state: c.status, reason: c.reason }); return { isError: j.status === 'rejected', text: JSON.stringify(j).slice(0, 100000) }; }
    return f.call(name, args);
  };
  return { tools, call, facade: f, journal, caps, callable, inCaps, context, contextError, recommendation, contextSource: spec.context ? (product.buildContext ? product.source : 'absent') : 'none', creative, outsideDefault: env.outsideDefault || [] };
}

module.exports = { openEnv, mcpStdioClient, openBridge, pyRepr, mentionedIds, productParts, ARMS, PD_TOOLS, ROOT, GEN, sha256 };
