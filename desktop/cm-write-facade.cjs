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
function createWriteFacade({ sandbox, registry, journal, car = null, app = null, av, now = Date.now }) {
  const tx = createRunTx({ registry, journal, car, app, av, now });
  const recs = new Map();
  const sdk = (runId, allowed) => async (method, p, ctx) => {
    if (ctx.runId !== runId) throw Object.assign(new Error('다른 실행의 부름'), { code: C.CODES.RUN_UNKNOWN });
    if (method === 'capabilities.search') return tx.broker.search(String((p && p.query) || ''), { app: p && p.app, limit: Math.min(50, Number(p && p.limit) || 20), runId });
    if (method === 'capabilities.describe') return tx.broker.describe(Array.isArray(p && p.ids) ? p.ids.slice(0, 20) : [], { runId });
    if (method === 'project.inspect') return { runId, state: (tx.state(runId) || {}).state, capabilities: allowed.size };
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
    const w = await sandbox.run({ runId: ctx.runId, code, handle: sdk(ctx.runId, new Set(ctx.allowedCapabilities)) });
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
  return { call, execute, commit, rollback: (id) => tx.rollback(id, '사람이 버림'), inspect, tx };
}

const codeModeWriteOn = (env = process.env) => env.CW_CODE_MODE === 'hybrid-preview' && env.CW_CODE_MODE_WRITE === '1';

module.exports = { WRITE_TOOLS, createWriteFacade, codeModeWriteOn };

/**
 * ai-mcp.cjs(직접 MCP 길)에 붙이는 작은 고리 — 플래그 켜졌을 때만. ai-mcp는 세 줄만 부른다(tools·handles·call) — 그 파일 크기를 늘리지 않으려고 여기.
 * 앱 작품 연결(av.app)은 화면 질문(work.ask)이 있으면 켜짐 — 화면이 cm-work 작품을 안 넣었으면 begin이 baseline을 못 잡아 정직하게 거절.
 * 채택(commit)은 사람만: ai-mcp가 돌려주는 codeModeWrite.commit(runId, {parts}) — 화면 승인 단추 연결은 다음 작업(CM-03 문서 5절).
 */
function aiMcpWriteHook({ on = codeModeWriteOn(), car, work, sandbox, registry = () => require('./cm-registry.cjs').createRegistry(), journal = () => require('./cm-journal.cjs').createJournal(), now = Date.now }) {
  let f = null; let blenderOk = false;
  const facade = () => (f = f || createWriteFacade({ sandbox: sandbox(), registry: registry(), journal: journal(), car, app: work ? { ask: work.ask } : null, av: () => ({ blender: { ok: blenderOk && !!car }, app: { ok: !!work } }), now }));
  return {
    on,
    /** 그 부름의 도구 목록에 쓰기 façade(읽기 façade의 cm_execute를 쓰기 쪽으로 바꿈) */
    tools(tools, av) {
      if (!on) return tools;
      blenderOk = !!(av && av.blender && av.blender.ok);
      const inspect = { name: 'cm_inspect', description: 'Code Mode: status, journal and diff of a run started by cm_execute in this session.', inputSchema: { type: 'object', properties: { runId: { type: 'string' } }, required: ['runId'] } };
      return [...tools.filter((t) => t.name !== 'cm_execute' && t.name !== 'cm_inspect'), ...WRITE_TOOLS, inspect];
    },
    handles: (name) => on && /^cm_(execute|rollback|inspect)$/.test(name),
    call: (name, args) => facade().call(name, args),
    commit: (runId, opts) => facade().commit(runId, opts),
    rollback: (runId) => facade().rollback(runId),
  };
}

module.exports.aiMcpWriteHook = aiMcpWriteHook;
