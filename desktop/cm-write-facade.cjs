'use strict';
const { clipText } = require('./cm-clip.cjs'); // 검토2 FX-03④: 정직한 줄임(JSON 안 깨짐)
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
  { name: 'cm_execute', description: 'Code Mode (write preview): run a short async JS program in an isolated sandbox. Inside: await tools.call(id, args) → {status, callId, data, error} for read AND narrow write capabilities (blender.object.set_transform, app.graph.add_node/set_value/connect, app.work.apply, app.recipe.apply, app.music.apply, pd.patch.apply/code — find them with capabilities.search). Loops over many objects belong INSIDE the program that does the work: one blender.batch.set_transform {items} or blender.batch.exec {code: bpy} call instead of many single calls (same checks, one snapshot, one undo step). A large result comes back as an artifact handle; pass it on as { $artifact: handle } instead of copying it. Writes become a CANDIDATE only: Blender writes go to the app-managed scene copy with a snapshot, Renat graph, recipe, sequencer and in-app Pd writes stay staged outside the work (one undo step when adopted). The answer has runId, state (preview | rolled-back | blocked) and a real diff. A person adopts or discards the candidate; if your program throws or times out, everything is rolled back and checked by reading the scene again.', inputSchema: { type: 'object', properties: { code: { type: 'string' }, intent: { type: 'string' } }, required: ['code'] } },
  { name: 'cm_rollback', description: 'Code Mode: discard the candidate of a run (Blender back to the snapshot, staged graph steps dropped) and report the readback.', inputSchema: { type: 'object', properties: { runId: { type: 'string' } }, required: ['runId'] } },
];

/** @param {{ sandbox: object, registry: object, journal: object, car?: object, app?: object, av: () => object, now?: () => number }} o */
function createWriteFacade({ sandbox, registry, journal, car = null, app = null, pd = null, av, now = Date.now, makeTx = null, locks, lockWaitMs, onStart = null, routes, session, ext, pdTx, pdVerify }) {
  // CM-06: makeTx = run 상태 기계를 감싸 다른 앱(따로 도는 Pd 엔진 등)의 baseline·되돌리기를 더하는 곳(cm-create.cjs) — 없으면 예전 그대로
  // CM-05: locks·lockWaitMs는 어느 쪽이든 같은 run 상태 기계(broker)로 — lock 먼저 → baseline
  // CMO-CAPS: routes.mcp·session = 그 AI 부름의 같은 call(직접 길과 같은 정책·소유권·호출 상한) · ext = Max·TD run 되돌리기(ai-mcp undoOne)
  // CMO-CAND: pd = 앱 안 Pd 화면 질문(Pd 쓰기를 후보 글로 — 같은 거래 함수) · pdTx·pdVerify = 시험 주입(없으면 pd-app-tx 그대로)
  const o = { registry, journal, car, app, pd, av, now, locks, lockWaitMs, ...(pdTx ? { pdTx } : {}), ...(pdVerify !== undefined ? { pdVerify } : {}), ...(routes ? { routes } : {}), ...(session ? { session } : {}), ...(ext ? { ext } : {}) };
  const tx = makeTx ? makeTx(o) : createRunTx(o);
  const recs = new Map();
  const sdk = (runId, allowed, seed) => async (method, p, ctx) => {
    if (ctx.runId !== runId) throw Object.assign(new Error('다른 실행의 부름'), { code: C.CODES.RUN_UNKNOWN });
    if (method === 'capabilities.search') return tx.broker.search(String((p && p.query) || ''), { app: p && p.app, limit: Math.min(50, Number(p && p.limit) || 20), runId });
    if (method === 'capabilities.describe') return tx.broker.describe(Array.isArray(p && p.ids) ? p.ids.slice(0, 20) : [], { runId });
    if (method === 'project.inspect') return { runId, seed, state: (tx.state(runId) || {}).state, capabilities: allowed.size }; // seed = 서버가 정한 이 run의 seed(CM-06 실험 — 프로그램이 읽어 변형에 씀)
    if (method === 'artifacts.read') { const a = tx.broker.readArtifact(runId, String(p && p.handle), (p && p.range) || {}); if (!a.ok) throw Object.assign(new Error(a.detail), { code: a.code }); return a; } // CM-05: broker handle(이 run 것만)
    if (method === 'tools.call') {
      const id = String(p && p.id);
      const r = await tx.broker.call(runId, id, p.args && typeof p.args === 'object' && !Array.isArray(p.args) ? p.args : {});
      const { text: _t, ...rest } = r; return rest;
    }
    throw Object.assign(new Error('모르는 SDK'), { code: 'unknown-method' });
  };
  async function execute({ code, intent, capabilities, apps, seed } = {}) {
    if (typeof code !== 'string') return { status: 'rejected', error: { code: C.CODES.SCHEMA, detail: 'code(글)가 필요해요' } };
    const ctx = await tx.begin({ intent: String(intent || '').slice(0, 300), capabilities, ...(Array.isArray(apps) ? { apps } : {}), ...(Number.isInteger(seed) ? { seed } : {}) });
    if (!ctx || !ctx.runId) return ctx;
    if (onStart) onStart(ctx.runId); // CM-05: 달리는 동안에도 취소할 수 있게(누가 이 run을 가졌는지)
    const t0 = now();
    const w = await sandbox.run({ runId: ctx.runId, code, handle: sdk(ctx.runId, new Set(ctx.allowedCapabilities), ctx.seed) });
    const f = await tx.finish(ctx.runId, w);
    // CM-05 + CMO 4절: 고른 길·맞았던 길·이유 + 실제 결과(RouteRecord — 상태·시간·부름 수)를 journal에
    require('./cm-route.cjs').noteRunRoute(journal, ctx.runId, 'code-mode', { status: f.state === 'preview' ? 'ok' : f.state === 'blocked' ? 'unknown' : f.status === 'rejected' ? 'rejected' : 'failed', ms: now() - t0 });
    const out = { runId: ctx.runId, intent: String(intent || '').slice(0, 300), seed: ctx.seed, code, ...f, worker: { status: w.status, value: w.value ?? null, error: w.error || null, logs: (w.logs || []).slice(-20) } };
    recs.set(ctx.runId, out); while (recs.size > 50) recs.delete(recs.keys().next().value);
    return out;
  }
  const inspect = (runId) => (recs.has(runId) ? { ...recs.get(runId), tx: tx.state(runId), journal: tx.broker.inspect(runId) } : null);
  const top = (o) => ({ runId: o.runId, status: o.status, state: o.state, reason: o.reason, error: o.error, ...(o.worker ? { worker: { status: o.worker.status, error: o.worker.error } } : {}) });
  async function call(name, args = {}) {
    try {
      // 검토3 P1: 줄인 답에도 runId·status·state·reason·error를 맨 위에 따로 · runId는 글이 아니라 객체에서 넘김(후보 알림이 head 글에 기대지 않게)
      if (name === 'cm_execute') { const r = await execute(args); const { code: _c, ...rr } = r; return { isError: r.status === 'rejected' || r.state === 'blocked', text: clipText(JSON.stringify(rr), undefined, top(rr)), ...(r.runId ? { runId: r.runId } : {}) }; }
      if (name === 'cm_rollback') { if (!recs.has(String(args.runId))) return { isError: true, text: `${C.CODES.RUN_UNKNOWN}: 이 세션의 cm_execute가 만든 runId가 아니에요` }; const r = await tx.rollback(String(args.runId), 'AI가 취소'); return { isError: r.status !== 'ok', text: JSON.stringify(r) }; }
      if (name === 'cm_inspect') { const r = inspect(String(args.runId)); return r ? { text: clipText(JSON.stringify(r), undefined, top(r)) } : { isError: true, text: `${C.CODES.RUN_UNKNOWN}: 이 세션의 cm_execute가 만든 runId가 아니에요` }; }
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
  return { call, execute, commit, cancel, rollback: (id) => tx.rollback(id, '사람이 버림'), undoExt: (id) => tx.undoExt(id), inspect, tx };
}

const codeModeWriteOn = (env = process.env) => require('./cm-setting.cjs').writeOn(env); // CM-08: 환경변수 둘 또는 화면 설정

module.exports = { WRITE_TOOLS, createWriteFacade, codeModeWriteOn };

/**
 * ai-mcp.cjs(직접 MCP 길)에 붙이는 작은 고리 — 플래그 켜졌을 때만. ai-mcp는 세 줄만 부른다(tools·handles·call) — 그 파일 크기를 늘리지 않으려고 여기.
 * 앱 작품 연결(av.app)은 화면 질문(work.ask)이 있으면 켜짐 — 화면이 cm-work 작품을 안 넣었으면 begin이 baseline을 못 잡아 정직하게 거절.
 * 채택(commit)은 사람만: ai-mcp가 돌려주는 codeModeWrite.commit(runId, {parts}) — 화면 승인 단추 연결은 다음 작업(CM-03 문서 5절).
 */
function aiMcpWriteHook({ on: on0 = () => codeModeWriteOn(), mode = null, car, work, pd = null, sandbox, registry = () => require('./cm-registry.cjs').createRegistry(), journal = () => require('./cm-journal.cjs').createJournal(), now = Date.now, locks = require('./cm-lock.cjs').shared }) {
  // CM-05(세션 오염): ai-mcp 부름(key)마다 façade 하나(그 부름의 연결 상태 av로) · 채택·취소·카드는 runId → 그 façade(byRun). lock은 앱 본체 하나(shared)라 부름이 달라도 같은 Blender는 직렬.
  // CM-06: façade마다 창작(실험·재현·절차) 하나 — 절차 후보·등록은 모든 부름이 함께 봄(procs 하나) · 실험 job은 그 job을 만든 façade로(jobOwner)
  const on = () => (typeof on0 === 'function' ? !!on0() : !!on0);
  /** 검토 CM-08③: 모드는 AI 부름(prepare) 시작 때 한 번 정해 그 부름 끝까지 그대로 — 도는 중 설정이 바뀌어도 도구 목록·설명과 실행 권한이 같음 */
  const freeze = () => Object.freeze({ cm: mode ? !!mode.cm() : on(), write: on() });
  const byKey = new WeakMap(), byRun = new Map(), crOf = new WeakMap(), jobOwner = new Map(), procs = new Map();
  const cm = work && work.cm; // CM-06: 사람 채택 자리(cm-adopt-main.cjs — 기존 AI 카드로 미리 보기를 보내고 채택·되돌리기를 받음)
  let lastAv = {}; // ctx 없이 부른 곳(시험·직접 host)만 — ai-mcp 부름은 늘 ctx.av(그 부름 것)
  const unknown = () => Promise.resolve(C.rejected(null, 'native', C.CODES.RUN_UNKNOWN, '모르는 runId'));
  const owner = (runId) => byRun.get(runId) || null;
  const viewOf = (runId) => { const f = owner(runId); return f ? crOf.get(f).view(f.inspect(runId)) : null; };
  const host = {
    commit: (runId, opts) => (owner(runId) ? owner(runId).commit(runId, opts) : unknown()),
    rollback: (runId) => (owner(runId) ? owner(runId).rollback(runId) : unknown()),
    cancel: (runId) => (owner(runId) ? owner(runId).cancel(runId) : unknown()),
    undoExt: (runId) => (owner(runId) ? owner(runId).undoExt(runId) : unknown()), // CMO-CAPS: 화면 Ctrl+Z(cm-ext 걸음)
    view: viewOf,
    reproduce: (jobId, cand) => (jobOwner.has(jobId) ? jobOwner.get(jobId).reproduce(jobId, cand) : Promise.resolve({ status: 'rejected', error: { code: C.CODES.RUN_UNKNOWN, detail: '모르는 실험 후보' } })),
    saveProcedure: (runId, o) => (owner(runId) ? crOf.get(owner(runId)).saveProcedure(runId, o) : { status: 'rejected', error: { code: C.CODES.RUN_UNKNOWN, detail: '모르는 runId' } }),
    registerProcedure: (id) => cr0.registerProcedure(id), // procs 하나(모든 façade 같음) — host는 첫 façade 뒤에만 열림
  };
  let hosted = false, cr0 = null;
  const facadeFor = (ctx = {}) => {
    const key = ctx.key || facadeFor; let f = byKey.get(key);
    if (f) return f;
    const avOf = ctx.av ? () => ctx.av : () => lastAv;
    const j = journal();
    // CMO-CAPS(사용자 11-25 18:18 결정 3): 그 부름의 실제 연결 전부(Max·TD·Pd 포함 — 등록 ∩ 연결로만 보임) + mcp 길 = 그 부름의 같은 call(ctx.session)
    f = createWriteFacade({ sandbox: sandbox(), registry: registry(), journal: j, car, app: work ? { ask: work.ask } : null, pd: pd && pd.ask ? { ask: (q) => pd.ask(q) } : null,
      av: () => { const av = avOf() || {}; return { ...av, blender: { ok: !!(car && av.blender && av.blender.ok) }, app: { ok: !!work } }; }, now, locks,
      // 세션 연결 상태에도 이 façade와 같은 Blender·작품 칸(작품은 화면 연결이라 세션 av에 없음 — broker가 세션 av를 씀)
      ...(ctx.session ? { routes: { mcp: require('./cm-broker.cjs').mcpRoute() }, session: () => { const s = ctx.session(); if (!s) return null; const av = s.av || {}; return { ...s, av: { ...av, blender: { ...(av.blender || {}), ok: !!(car && av.blender && av.blender.ok) }, app: { ok: !!work } } }; } } : {}), ...(ctx.ext ? { ext: ctx.ext } : {}),
      onStart: (id) => { byRun.set(id, f); while (byRun.size > 200) byRun.delete(byRun.keys().next().value); } });
    const { createCreative } = require('./cm-create.cjs');
    const cr = createCreative({ facade: f, journal: j, registry: f.tx.registry, now, procs });
    crOf.set(f, cr); cr0 = cr0 || cr; byKey.set(key, f);
    if (cm && !hosted) { hosted = true; cm.host(host); } // 켜진 뒤 첫 부름에서(꺼져 있으면 host 없음 = 화면 요청 off 거절 그대로)
    return f;
  };
  const push = (x) => { try { if (cm && x) cm.notify(x); } catch { /* 화면 없음 — 후보는 host에 남음 */ } };
  return {
    get on() { return on() },
    freeze,
    /** 그 부름의 도구 목록에 쓰기 façade(읽기 façade의 cm_execute를 쓰기 쪽으로 바꿈) + CM-06 실험·절차 목록 */
    tools(tools, av, m = freeze()) {
      if (!m.write || !tools.length) return tools; // 쓸 MCP 도구가 하나도 없으면 안 붙임(→ 지금 방식 · CM-08 기본 켬 12-02)
      if (av) lastAv = av;
      const inspect = { name: 'cm_inspect', description: 'Code Mode: status, journal and diff of a run started by cm_execute in this session.', inputSchema: { type: 'object', properties: { runId: { type: 'string' } }, required: ['runId'] } };
      const { CREATE_TOOLS } = require('./cm-create.cjs');
      return [...tools.filter((t) => t.name !== 'cm_execute' && t.name !== 'cm_inspect'), ...WRITE_TOOLS, inspect, ...CREATE_TOOLS];
    },
    /** CM-06: 창작 경로(첫 짓기·대화 수정·실험·구조 분석)에 Code Mode를 기본 후보로 — 켜졌을 때만 MCP 안내에 한 단락 */
    note: (text, tools, m = freeze()) => (m.write && Array.isArray(tools) && tools.some((t) => t.name === 'cm_execute') ? `${text}\n\n${require('./cm-create.cjs').CODE_MODE_NOTE}` : text),
    handles: (name, m = freeze()) => m.write && /^cm_(execute|rollback|inspect|explore|procedures)$/.test(name),
    async call(name, args, ctx) {
      const fa = facadeFor(ctx), cr = crOf.get(fa);
      if (name === 'cm_explore') {
        const job = await cr.explore({ code: args.code, intent: args.intent, seeds: args.seeds });
        if (job.jobId) { jobOwner.set(job.jobId, cr); while (jobOwner.size > 50) jobOwner.delete(jobOwner.keys().next().value); }
        push({ kind: 'job', job });
        return { isError: job.status === 'rejected', text: clipText(JSON.stringify(job), undefined, { jobId: job.jobId, status: job.status, error: job.error }) };
      }
      if (name === 'cm_procedures') return { text: clipText(JSON.stringify(cr.registered())) };
      const r = await fa.call(name, args);
      if (name === 'cm_execute') { let id = r.runId; if (!id) { try { id = JSON.parse(r.text).runId; } catch { /* 답 글 그대로 */ } } if (id) push({ kind: 'run', run: cr.view(fa.inspect(id)) }); } // 검토3 P1: runId는 객체에서
      if (name === 'cm_rollback' && args && args.runId && owner(String(args.runId)) === fa) push({ kind: 'run', run: cr.view(fa.inspect(String(args.runId))) });
      return r;
    },
    commit: host.commit,
    rollback: host.rollback,
    cancel: host.cancel,
    undoExt: host.undoExt,
  };
}

module.exports.aiMcpWriteHook = aiMcpWriteHook;
