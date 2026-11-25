'use strict';
/**
 * CODE-MODE-HYBRID-01 CM-03 — 쓰기 Code Mode façade(기본 꺼짐: CW_CODE_MODE=hybrid-preview **그리고** CW_CODE_MODE_WRITE=1).
 * AI가 보는 도구: cm_execute(code, intent) · cm_rollback(runId) · cm_inspect(runId) (+ 읽기 façade의 cm_search·cm_describe는 그대로).
 * 채택(commit)은 **AI 도구가 아니다** — 사람이 기존 승인 자리에서 고르는 일(host `commit(runId, {parts})`). AI는 후보(preview)까지만 만든다.
 * cm_execute 차례: runTx.begin(baseline 캡처 · broker.createRun — 서버가 runId·한도) → 격리 worker(cm-sandbox, QuickJS) 안 프로그램 →
 *   tools.call마다 broker(등록 ∩ 연결 · run 허락 · schema · lower → 공통 정책 · 앱별 stale revision · journal 먼저) → runTx.finish
 *   (worker 실패·시간·crash·한도 → rollback + readback / ok → preview diff).
 */
const C = require('./cm-contract.cjs');
const { createRunTx } = require('./cm-run-tx.cjs');

const WRITE_TOOLS = [
  { name: 'cm_execute', description: 'Code Mode (write preview): run a short async JS program in an isolated sandbox. Inside: await tools.call(id, args) → {status, callId, data, error} for read AND narrow write capabilities (blender.object.set_transform, app.graph.add_node/set_value/connect — find them with capabilities.search). Writes become a CANDIDATE only: Blender writes go to the app-managed scene copy with a snapshot, Renat graph writes stay staged outside the work. The answer has runId, state (preview | rolled-back | blocked) and a real diff. A person adopts or discards the candidate; if your program throws or times out, everything is rolled back and checked by reading the scene again.', inputSchema: { type: 'object', properties: { code: { type: 'string' }, intent: { type: 'string' } }, required: ['code'] } },
  { name: 'cm_rollback', description: 'Code Mode: discard the candidate of a run (Blender back to the snapshot, staged graph steps dropped) and report the readback.', inputSchema: { type: 'object', properties: { runId: { type: 'string' } }, required: ['runId'] } },
];

/** @param {{ sandbox: object, registry: object, journal: object, car?: object, app?: object, av: () => object, now?: () => number }} o */
function createWriteFacade({ sandbox, registry, journal, car = null, app = null, av, now = Date.now, locks, lockWaitMs, onStart = null }) {
  const tx = createRunTx({ registry, journal, car, app, av, now, locks, lockWaitMs });
  const recs = new Map();
  const sdk = (runId, allowed) => async (method, p, ctx) => {
    if (ctx.runId !== runId) throw Object.assign(new Error('다른 실행의 부름'), { code: C.CODES.RUN_UNKNOWN });
    if (method === 'capabilities.search') return tx.broker.search(String((p && p.query) || ''), { app: p && p.app, limit: Math.min(50, Number(p && p.limit) || 20), runId });
    if (method === 'capabilities.describe') return tx.broker.describe(Array.isArray(p && p.ids) ? p.ids.slice(0, 20) : [], { runId });
    if (method === 'project.inspect') return { runId, state: (tx.state(runId) || {}).state, capabilities: allowed.size };
    if (method === 'artifacts.read') { const a = tx.broker.readArtifact(runId, String(p && p.handle), (p && p.range) || {}); if (!a.ok) throw Object.assign(new Error(a.detail), { code: a.code }); return a; } // CM-05: broker handle(이 run 것만)
    if (method === 'tools.call') {
      const id = String(p && p.id);
      const r = await tx.broker.call(runId, id, p.args && typeof p.args === 'object' && !Array.isArray(p.args) ? p.args : {});
      const { text: _t, ...rest } = r; return rest;
    }
    throw Object.assign(new Error('모르는 SDK'), { code: 'unknown-method' });
  };
  async function execute({ code, intent, capabilities } = {}) {
    if (typeof code !== 'string') return { status: 'rejected', error: { code: C.CODES.SCHEMA, detail: 'code(글)가 필요해요' } };
    const ctx = await tx.begin({ intent: String(intent || '').slice(0, 300), capabilities });
    if (!ctx || !ctx.runId) return ctx;
    if (onStart) onStart(ctx.runId); // CM-05: 달리는 동안에도 취소할 수 있게(누가 이 run을 가졌는지)
    const w = await sandbox.run({ runId: ctx.runId, code, handle: sdk(ctx.runId, new Set(ctx.allowedCapabilities)) });
    require('./cm-route.cjs').noteRunRoute(journal, ctx.runId, 'code-mode'); // CM-05: 고른 길·맞는 길·이유(journal)
    const f = await tx.finish(ctx.runId, w);
    const out = { runId: ctx.runId, ...f, worker: { status: w.status, value: w.value ?? null, error: w.error || null, logs: (w.logs || []).slice(-20) } };
    recs.set(ctx.runId, out); while (recs.size > 50) recs.delete(recs.keys().next().value);
    return out;
  }
  const inspect = (runId) => (recs.has(runId) ? { ...recs.get(runId), tx: tx.state(runId), journal: tx.broker.inspect(runId) } : null);
  async function call(name, args = {}) {
    try {
      if (name === 'cm_execute') { const r = await execute(args); return { isError: r.status === 'rejected' || r.state === 'blocked', text: JSON.stringify(r).slice(0, 100000) }; }
      if (name === 'cm_rollback') { if (!recs.has(String(args.runId))) return { isError: true, text: `${C.CODES.RUN_UNKNOWN}: 이 세션의 cm_execute가 만든 runId가 아니에요` }; const r = await tx.rollback(String(args.runId), 'AI가 취소'); return { isError: r.status !== 'ok', text: JSON.stringify(r) }; }
      if (name === 'cm_inspect') { const r = inspect(String(args.runId)); return r ? { text: JSON.stringify(r).slice(0, 100000) } : { isError: true, text: `${C.CODES.RUN_UNKNOWN}: 이 세션의 cm_execute가 만든 runId가 아니에요` }; }
    } catch (e) { return { isError: true, text: `${(e && e.code) || 'error'}: ${String((e && e.message) || e).slice(0, 300)}` }; }
    return { isError: true, text: `모르는 쓰기 façade 도구: ${name}` };
  }
  /** 사람(화면 승인)만: 부분 채택 → 화면 실행 취소 한 칸 */
  const commit = (runId, opts) => tx.commit(runId, opts);
  /** CM-05 취소(사람·호스트): worker 강제 종료 + broker 그 뒤 call 거절 → execute의 finish가 rollback·readback(이미 미리 보기면 바로 rollback) */
  async function cancel(runId) {
    const st = tx.state(runId); if (!st) return C.rejected(null, 'native', C.CODES.RUN_UNKNOWN, '모르는 runId');
    tx.broker.cancel(runId, '취소');
    if (st.state === 'running') { sandbox.cancel(runId); return { status: 'ok', state: 'cancelling' }; }
    return tx.rollback(runId, '취소');
  }
  return { call, execute, commit, cancel, rollback: (id) => tx.rollback(id, '사람이 버림'), inspect, tx };
}

const codeModeWriteOn = (env = process.env) => env.CW_CODE_MODE === 'hybrid-preview' && env.CW_CODE_MODE_WRITE === '1';

module.exports = { WRITE_TOOLS, createWriteFacade, codeModeWriteOn };

/**
 * ai-mcp.cjs(직접 MCP 길)에 붙이는 작은 고리 — 플래그 켜졌을 때만. ai-mcp는 세 줄만 부른다(tools·handles·call) — 그 파일 크기를 늘리지 않으려고 여기.
 * 앱 작품 연결(av.app)은 화면 질문(work.ask)이 있으면 켜짐 — 화면이 cm-work 작품을 안 넣었으면 begin이 baseline을 못 잡아 정직하게 거절.
 * 채택(commit)은 사람만: ai-mcp가 돌려주는 codeModeWrite.commit(runId, {parts}) — 화면 승인 단추 연결은 다음 작업(CM-03 문서 5절).
 */
function aiMcpWriteHook({ on = codeModeWriteOn(), car, work, sandbox, registry = () => require('./cm-registry.cjs').createRegistry(), journal = () => require('./cm-journal.cjs').createJournal(), now = Date.now, locks = require('./cm-lock.cjs').shared }) {
  // CM-05(세션 오염): 예전엔 façade 하나 + 마지막 tools()가 정한 blenderOk 하나 → 동시 부름(parts)이 서로의 연결 상태를 덮었음.
  // 이제 ai-mcp 부름(key)마다 façade 하나(그 부름의 연결 상태 av로) · 채택·취소는 runId → 그 façade. lock은 앱 본체 하나(shared)라 부름이 달라도 같은 Blender는 직렬.
  const byKey = new WeakMap(); const byRun = new Map();
  const facadeFor = (ctx = {}) => {
    const key = ctx.key || facadeFor; let f = byKey.get(key);
    if (!f) { const av = ctx.av || {}; f = createWriteFacade({ sandbox: sandbox(), registry: registry(), journal: journal(), car, app: work ? { ask: work.ask } : null, av: () => ({ blender: { ok: !!(car && av.blender && av.blender.ok) }, app: { ok: !!work } }), now, locks, onStart: (id) => { byRun.set(id, f); while (byRun.size > 200) byRun.delete(byRun.keys().next().value); } }); byKey.set(key, f); }
    return f;
  };
  return {
    on,
    /** 그 부름의 도구 목록에 쓰기 façade(읽기 façade의 cm_execute를 쓰기 쪽으로 바꿈) */
    tools(tools) {
      if (!on) return tools;
      const inspect = { name: 'cm_inspect', description: 'Code Mode: status, journal and diff of a run started by cm_execute in this session.', inputSchema: { type: 'object', properties: { runId: { type: 'string' } }, required: ['runId'] } };
      return [...tools.filter((t) => t.name !== 'cm_execute' && t.name !== 'cm_inspect'), ...WRITE_TOOLS, inspect];
    },
    handles: (name) => on && /^cm_(execute|rollback|inspect)$/.test(name),
    async call(name, args, ctx) {
      return facadeFor(ctx).call(name, args);
    },
    commit: (runId, opts) => (byRun.get(runId) ? byRun.get(runId).commit(runId, opts) : Promise.resolve(C.rejected(null, 'native', C.CODES.RUN_UNKNOWN, '모르는 runId'))),
    rollback: (runId) => (byRun.get(runId) ? byRun.get(runId).rollback(runId) : Promise.resolve(C.rejected(null, 'native', C.CODES.RUN_UNKNOWN, '모르는 runId'))),
    cancel: (runId) => (byRun.get(runId) ? byRun.get(runId).cancel(runId) : Promise.resolve(C.rejected(null, 'native', C.CODES.RUN_UNKNOWN, '모르는 runId'))),
  };
}

module.exports.aiMcpWriteHook = aiMcpWriteHook;
