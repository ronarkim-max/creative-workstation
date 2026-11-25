'use strict';
/**
 * CODE-MODE-OPTIMIZATION-01 4절 — Adaptive Execution Router(CM-05 chooseRoute 확장) · **순수 함수**(부작용 없음 — 같은 입력이면 같은 답).
 * 정본: docs/working/CODE_MODE_OPTIMIZATION_20261125.md 4절(사용자 원문) · 계약: cm-context-contract.cjs(RouteRecommendation·RouteRecord · CONTEXT_VERSION 1.0.0).
 *
 * 4절 기본 원칙(그 차례대로 본다):
 *  | 상황                                                        | 경로        |
 *  | 실시간 DSP·프레임 단위                                       | engine(기존 실시간 엔진 — 모델/worker를 sample callback에 넣지 않음) |
 *  | 독립 후보 생성·실험·측정·검증·분기                            | code-mode   |
 *  | 여러 프로그램 사이 데이터 교환·의존                            | code-mode(앱 단위 lock) |
 *  | 실행 결과로 조건을 판단해 다음을 정하는 복합 절차               | code-mode(단, 그 판단까지 한 프로그램 코드 안에서 끝나면 app-code — inApp:true) |
 *  | 한 프로그램 안에서 코드 하나·배치 한 번으로 끝나는 복잡한 작업   | app-code(그 프로그램의 기존 코드 실행: blender_execute_code · pd_apply/pd_run_code · td_build · …) |
 *  | 단일 조회·수정                                               | direct(직접 MCP 또는 검증된 native) |
 * **오브젝트·노드 수(bulk)만으로 code-mode를 고르지 않는다** — 개수는 그 프로그램 안 배치(app-code)로 간다. 그 프로그램에 배치 길이 없을 때만
 * (예: 지금 Max 도구는 물체 하나씩) 비용 추정으로 direct(부름 N번) vs code-mode(프로그램 하나 · 안에서 N번)를 비교한다.
 * 추천일 뿐 차단하지 않는다(escapeHatch 항상 true · alternatives로 다른 길과 이유) — 권한 판정은 broker 그대로.
 * 비용(cost)은 **추정**: CM-07 첫 실모델 판(PC 11-25, opus/medium)의 A 비교군 평균(왕복 1번 ≈ 입력 25.5k 토큰 · ≈ 4.6 s)과
 * 이 VM 실측(worker 띄우기 ≈ 0.2 s · broker→사이드카 부름 1번 ≈ IPC_MS — CODE_MODE_OPT_ROUTER 문서 3절 표) — 실측 토큰이라고 쓰지 않는다.
 */
const K = require('./cm-context-contract.cjs');

/** 비용 추정 상수(근거: 머리말) — 바꾸면 문서 3절도 */
const EST = Object.freeze({ TURN_TOKENS: 25500, TURN_MS: 4600, WORKER_MS: 200, IPC_MS: 25, DISCOVERY_TURNS: 2 });

/**
 * 프로그램마다 "그 안에서 한 번에 끝내는" 기존 길(새 길 아님 — 이미 있는 도구·capability). logic = 그 코드 안에서 조건·반복·읽기가 되는가.
 *  blender: bpy 글 하나(사이드카 check_code·제한 builtins·실행 전 장면 사본) — 읽기·조건·반복 모두 bpy 안에서
 *  pd:      pd_apply(연산 목록 한 거래) · pd_run_code(격리 JS → 연산 목록 — 구조 그래프는 읽음, 소리 판정은 못 함)
 *  td:      td_build(검토된 틀 + 선언형 데이터만 — 조건·반복 없음, 임의 Python 금지 정책 그대로)
 *  max:     지금 도구는 물체 하나씩(add·connect·set) — 배치·JS 실행 도구 없음(기존 패처 도구만)
 *  app:     app_apply_steps(단계 64개까지 한 칸) — 선언형
 */
const APP_CODE = Object.freeze({
  blender: Object.freeze({ tool: 'blender_execute_code', inner: ['blender.batch.exec', 'blender.batch.set_transform'], logic: true, max: Infinity }),
  pd: Object.freeze({ tool: 'pd_apply', codeTool: 'pd_run_code', inner: ['pd.engine.apply', 'pd.patch.apply', 'pd.engine.code', 'pd.patch.code'], logic: 'graph', max: 20000 }),
  td: Object.freeze({ tool: 'td_build', inner: ['td.network.build'], logic: false, max: Infinity }),
  max: null,
  app: Object.freeze({ tool: 'app_apply_steps', inner: ['app.work.apply'], logic: false, max: 64 }),
});

const KIND = new Set(K.TASK_KINDS);
const bool = (v) => v === true;

/** 컨텍스트(있으면)로 그 앱이 이 부름에서 실제로 붙었는지 · 배치 도구가 보이는지 — 없으면 null(모름 → 표대로) */
function connectedIn(ctx, app) {
  if (!ctx || !ctx.connection) return null;
  const c = ctx.connection[app];
  return c ? !!c.connected : false;
}

/**
 * @param {import('./cm-context-contract.cjs').TaskShape & { n?: number, inApp?: boolean, excluded?: string[], independent?: boolean }} task
 * @param {import('./cm-context-contract.cjs').CapabilityContext|null} [ctx]
 * @param {{ codeMode?: boolean }} [opts]  codeMode = 이 부름에 cm_execute가 열려 있나(기본 꺼짐 플래그 — 모르면 true로 보고 why에 적지 않음)
 * @returns {import('./cm-context-contract.cjs').RouteRecommendation & { inner: {app: string, use: string[], why: string}[], perApp?: object[], searchFirst: boolean, apps: string[], estimate: object }}
 */
function recommendRoute(task = {}, ctx = null, opts = {}) {
  const t = task && typeof task === 'object' ? task : {};
  const excluded = new Set([...(Array.isArray(t.excluded) ? t.excluded : []), ...((ctx && ctx.task && ctx.task.excluded) || [])].map(String));
  const apps = [...new Set((Array.isArray(t.apps) ? t.apps : []).map(String))].filter((a) => !excluded.has(a)).sort();
  const kind = KIND.has(t.kind) ? t.kind : 'unknown';
  const n = Math.max(1, Number.isFinite(t.n) ? t.n : Number.isFinite(t.bulk) && t.bulk > 0 ? t.bulk : 1);
  const disc = ctx ? 0 : EST.DISCOVERY_TURNS; // 컨텍스트가 미리 오면 모델 쪽 search·describe 왕복 0이 목표(3절)
  const codeModeOn = opts.codeMode !== false;
  const why = [];
  if (excluded.size) why.push(`사람이 뺀 앱은 안 건드림: ${[...excluded].sort().join(', ')}`);
  const notConnected = apps.filter((a) => connectedIn(ctx, a) === false);
  if (notConnected.length) why.push(`지금 안 붙은 앱: ${notConnected.join(', ')} — 그 앱 길은 추천하지 않음`);
  const live = apps.filter((a) => !notConnected.includes(a));

  // 비용 추정(머리말 — 추정)
  const cost = {
    direct: (calls) => ({ modelTurns: 1 + calls, toolCalls: calls, ipc: calls }),
    'app-code': (reads = 0) => ({ modelTurns: 2 + reads, toolCalls: 1 + reads, ipc: 1 + reads }),
    'code-mode': (ipc) => ({ modelTurns: 2 + disc, toolCalls: 1 + (disc ? disc : 0), ipc }),
    engine: () => ({ modelTurns: 1, toolCalls: 0, ipc: 0 }),
  };
  const money = (c, workers = 0) => ({ modelTurns: c.modelTurns, toolCalls: c.toolCalls, approxTokens: c.modelTurns * EST.TURN_TOKENS, ipc: c.ipc, ms: c.modelTurns * EST.TURN_MS + c.ipc * EST.IPC_MS + workers * EST.WORKER_MS });
  const batchOf = (a) => (live.includes(a) || connectedIn(ctx, a) === null ? APP_CODE[a] || null : null);
  const inner = live.map((a) => (APP_CODE[a] ? { app: a, use: APP_CODE[a].inner.slice(), why: `${a} 안 반복·대량은 그 프로그램 배치 한 번으로(QuickJS에서 개별 부름 N번 대신)` } : { app: a, use: [], why: `${a}: 지금 배치 도구 없음 — 개별 부름` }));
  const alts = [];
  const done = (route, tool, c, workers, extra = {}) => {
    const est = money(c, workers);
    if (route === 'code-mode' && !codeModeOn) {
      // 열린 길만 추천(사용할 수 없는 것 추천 0) — Code Mode가 꺼진 부름이면 다음으로 나은 길
      why.push('Code Mode(cm_execute)가 이 부름에 꺼져 있음 → 열린 길 중 다음');
      alts.unshift({ route: 'code-mode', why: '꺼져 있음(플래그) — 켜면 이 작업의 추천 길' });
      const single = live.length === 1 && batchOf(live[0]);
      return done(single ? 'app-code' : 'direct', single ? APP_CODE[live[0]].tool : undefined, single ? cost['app-code']() : cost.direct(n * Math.max(1, live.length)), 0, extra);
    }
    return Object.freeze({
      route, why: Object.freeze(why.slice(0, 12)),
      cost: Object.freeze({ modelTurns: est.modelTurns, toolCalls: est.toolCalls, approxTokens: est.approxTokens, note: `추정(실측 아님): 왕복≈${EST.TURN_TOKENS}토큰·${EST.TURN_MS}ms(CM-07 A 평균) · IPC ${est.ipc}번≈${est.ipc * EST.IPC_MS}ms · worker ${workers}개≈${workers * EST.WORKER_MS}ms` }),
      estimate: Object.freeze({ ...est }), alternatives: Object.freeze(alts.slice(0, 6)), escapeHatch: true, ...(tool ? { tool } : {}),
      inner: Object.freeze(route === 'code-mode' ? inner : []), apps: Object.freeze(live.slice()), searchFirst: route === 'code-mode' && kind === 'unknown', ...extra,
    });
  };

  // ⓪ 요청한 앱이 하나도 안 붙음 — 그 앱 길은 추천 안 함(사용할 수 없는 것 추천 0) · 연결 먼저
  if (apps.length && !live.length && kind !== 'realtime' && !bool(t.realtime)) { why.push('필요한 앱이 이 부름에 안 붙어 있음 → 추천할 길 없음(연결을 먼저 · 다른 길은 막지 않음)'); return done('direct', undefined, { modelTurns: 1, toolCalls: 0, ipc: 0 }, 0, { blocked: true }); }
  // ① 실시간
  if (kind === 'realtime' || bool(t.realtime)) { why.push('실시간 DSP·프레임 단위 → 기존 엔진(AI worker는 실시간 callback 밖)'); alts.push({ route: 'code-mode', why: '엔진 밖 제어(파라미터 예약)만 — 샘플 계산은 엔진' }); return done('engine', undefined, cost.engine(), 0); }
  // ② 실험·후보 여럿
  if (kind === 'experiment' || bool(t.experiment)) {
    why.push('독립 후보 생성·측정·검증·분기 → Code Mode(후보마다 그 프로그램 배치 한 번 · 실패도 보관)');
    alts.push({ route: 'direct', why: `후보 ${n}개 × 직접 부름 — 모델 왕복 ≈${1 + n * 2}` });
    return done('code-mode', undefined, cost['code-mode'](live.length * n * 2 || 2), 1);
  }
  // ③ 여러 프로그램(교환·의존을 모르면 의존으로 봄 — crossApp:false로 독립을 말해 주면 앱마다)
  if (live.length > 1 && (kind === 'cross-app' || bool(t.crossApp) || (t.crossApp !== false && t.independent !== true))) {
    why.push(`여러 프로그램(${live.join('·')}) 사이 데이터 교환·의존 → Code Mode(앱 단위 lock · 앱 안 일은 그 프로그램 배치)`);
    alts.push({ route: 'direct', why: '앱마다 직접 — 중간 값을 모델이 옮겨야 해 왕복이 늘어남' });
    return done('code-mode', undefined, cost['code-mode'](live.length * 2), 1);
  }
  if (live.length > 1) { // 서로 독립인 앱 일 — 앱마다 제 길(한 왕복에 나란히 부름)
    const perApp = live.map((a) => recommendRoute({ ...t, apps: [a], crossApp: false, independent: false }, ctx, opts));
    why.push(`서로 독립인 앱 일(${live.join('·')}) → 앱마다 제 길을 나란히: ${perApp.map((p, i) => `${live[i]}=${p.route}`).join(' · ')}`);
    alts.push({ route: 'code-mode', why: '한 프로그램으로 묶을 수도 있음(worker 띄우기 비용)' });
    const top = perApp.some((p) => p.route === 'code-mode') ? 'code-mode' : perApp.some((p) => p.route === 'app-code') ? 'app-code' : 'direct';
    return done(top, undefined, { modelTurns: 2, toolCalls: perApp.length, ipc: perApp.reduce((s, p) => s + p.estimate.ipc, 0) }, top === 'code-mode' ? 1 : 0, { perApp: Object.freeze(perApp.map((p, i) => ({ app: live[i], route: p.route, tool: p.tool || null }))) });
  }
  const app = live[0] || null;
  const b = app ? batchOf(app) : null;
  const loopy = n > 1 || bool(t.loop) || kind === 'in-app-batch';
  // ④ 결과 보고 조건 판단
  if (kind === 'conditional' || bool(t.conditional)) {
    if (b && b.logic && t.inApp === true) { why.push(`조건 판단까지 ${app} 코드 하나 안에서 끝남(inApp) → 그 프로그램 코드 실행`); alts.push({ route: 'code-mode', why: '판단을 프로그램 밖에서 하려면' }); return done('app-code', b.logic === 'graph' ? b.codeTool : b.tool, cost['app-code'](), 0); }
    why.push(`실행 결과를 보고 다음을 정하는 절차 → Code Mode${b ? `(앱 안 일은 ${b.tool} 배치)` : ''}`);
    if (b && b.logic) alts.push({ route: 'app-code', why: `판단까지 ${app} 코드 하나에 들어가면 ${b.logic === 'graph' ? b.codeTool : b.tool} 한 번` });
    else alts.push({ route: 'direct', why: '단계마다 직접 부르고 모델이 판단 — 왕복이 늘어남' });
    return done('code-mode', undefined, cost['code-mode'](3), 1);
  }
  // ⑤ 모름
  if (kind === 'unknown' && !loopy && !bool(t.write) && !app) {
    why.push('무엇을 부를지 아직 모름 → Code Mode 안에서 capabilities.search·describe(모델 왕복 없이) 먼저');
    alts.push({ route: 'direct', why: '부를 도구를 알면 직접' });
    return done('code-mode', undefined, cost['code-mode'](2), 1);
  }
  // ⑥ 한 프로그램 안 복잡·대량(개수만으로 code-mode 아님)
  if (loopy || bool(t.transform)) {
    if (b && n <= b.max) {
      why.push(`${app} 안에서 ${n > 1 ? `${n}개 ` : ''}${bool(t.loop) ? '반복 ' : ''}작업 → 그 프로그램 기존 ${b.tool} 한 번(반복은 프로그램 안에서)`);
      alts.push({ route: 'code-mode', why: `Code Mode 안에서도 ${b.inner[0]} 배치 한 번으로 — 개별 부름 ${n}번은 피함` });
      alts.push({ route: 'direct', why: `개별 도구 ${n}번 — 모델 왕복 ≈${1 + n}` });
      return done('app-code', b.tool, cost['app-code'](), 0);
    }
    // 배치 길이 없음(지금 Max 등) — 비용 비교
    const d = money(cost.direct(n)), c = money(cost['code-mode'](n), 1);
    const pick = c.ms < d.ms ? 'code-mode' : 'direct';
    why.push(`${app || '?'}에 그 프로그램 안 배치 길이 없음(${b ? `한 번 한도 ${b.max} 넘음` : '기존 도구는 하나씩'}) → 비용 추정 비교: direct ≈${d.modelTurns}왕복·${d.ms}ms vs code-mode ≈${c.modelTurns}왕복·${c.ms}ms → ${pick}`);
    alts.push({ route: pick === 'code-mode' ? 'direct' : 'code-mode', why: '추정 차이가 작으면 어느 쪽도 됨' });
    return pick === 'code-mode' ? done('code-mode', undefined, cost['code-mode'](n), 1) : done('direct', undefined, cost.direct(n), 0);
  }
  // ⑦ 단일
  const tool = (ctx && ctx.recommended && (ctx.recommended.find((h) => h.app === app && (bool(t.write) ? h.effect !== 'read' : h.effect === 'read')) || {}).tool) || undefined;
  why.push(`단일 ${bool(t.write) || kind === 'single-write' ? '수정' : '조회'}(앱 ${app || '?'}) → 직접 MCP/검증된 native 한 번`);
  alts.push({ route: 'code-mode', why: '이어서 여러 단계가 붙으면' });
  return done('direct', tool, cost.direct(1), 0);
}

/**
 * CM-05 호환(옛 칸 → TaskShape) — 옛 호출자·시험을 위해. 옛 칸: calls[{app,effect}]·apps·loop·branches(=conditional)·transform·bulk·realtime·unknown·prefer·excluded.
 * prefer = 사람·AI가 고른 길(escape hatch) — route는 그것, recommended는 추천 그대로(막지 않음 · 다르면 경고).
 * @returns {{ route: string, recommended: string, why: string[], apps: string[], escapeHatch: boolean, searchFirst: boolean, recommendation: object }}
 */
function chooseRoute(task = {}, ctx = null, opts = {}) {
  const t = task && typeof task === 'object' ? task : {};
  const excluded = (Array.isArray(t.excluded) ? t.excluded : []).map(String);
  const calls = (Array.isArray(t.calls) ? t.calls : []).filter((c) => c && typeof c === 'object' && !excluded.includes(String(c.app || '')));
  const apps = [...new Set([...(Array.isArray(t.apps) ? t.apps.map(String) : []), ...calls.map((c) => String(c.app || '')).filter(Boolean)])];
  const writes = calls.filter((c) => c.effect && c.effect !== 'read').length;
  const n = Math.max(calls.length, Number.isFinite(t.bulk) ? t.bulk : 0, Number.isFinite(t.n) ? t.n : 0);
  const shape = KIND.has(t.kind) ? { ...t, apps, excluded } : {
    kind: t.realtime ? 'realtime' : t.experiment ? 'experiment' : t.branches || t.conditional ? 'conditional' : (!calls.length && !n) || t.unknown ? 'unknown' : n > 1 || t.loop || t.transform ? 'in-app-batch' : writes ? 'single-write' : 'single-read',
    apps, excluded, loop: !!t.loop, transform: !!t.transform, write: writes > 0, n: n || 1, crossApp: t.crossApp, inApp: t.inApp, terms: [],
  };
  const rec = recommendRoute(shape, ctx, opts);
  const why = rec.why.slice();
  let route = rec.route, escapeHatch = false;
  if ((t.prefer === 'direct' || t.prefer === 'code-mode' || t.prefer === 'app-code') && rec.route !== 'engine') {
    route = t.prefer; escapeHatch = t.prefer !== rec.route;
    why.push(escapeHatch ? `${t.prefer}을(를) 골랐어요(escape hatch) — 경고: 추천은 ${rec.route}(막지 않음)` : `${t.prefer}을(를) 골랐어요(추천과 같음)`);
  }
  return Object.freeze({ route, recommended: rec.route, why: Object.freeze(why), apps: rec.apps, escapeHatch, searchFirst: rec.searchFirst, recommendation: rec });
}

/** 고른 경로를 journal(cm-journal)의 그 run 칸에 남김 — run이 없으면(직접 호출) 기록만 돌려줌 */
function noteRoute(journal, runId, decision, task = {}, chosen = decision.route) {
  const recommended = decision.recommended || decision.route;
  const entry = { kind: 'route', chosen, recommended, agree: chosen === recommended, route: recommended, why: decision.why.slice(0, 8), apps: decision.apps.slice(), escapeHatch: !!decision.escapeHatch, planned: Array.isArray(task.calls) ? task.calls.length : 0,
    ...(decision.recommendation ? { cost: decision.recommendation.cost } : {}) };
  if (journal && runId && typeof journal.note === 'function') journal.note(runId, entry);
  return entry;
}

/**
 * 끝난 run의 실제 부름(journal)으로 "이 작업에 맞았던 길"을 다시 봄 → 고른 길과 함께 기록(route) + 계약 꼴 RouteRecord(route-record — 실제 결과 포함).
 * 같은 앱 개별 쓰기를 여러 번 했으면 추천은 app-code(그 프로그램 배치)로 나와 agree=false — 다음 개선 근거(4절 "기록하여 이후 성능 개선").
 * @param {{ status?: string, ms?: number, context?: object }} [outcome]
 */
function noteRunRoute(journal, runId, chosen = 'code-mode', outcome = {}) {
  const j = journal && journal.get ? journal.get(runId) : null; if (!j) return null;
  const calls = j.calls.filter((c) => c.status !== 'rejected').map((c) => ({ capability: c.capability, app: c.app, effect: c.effect }));
  const BATCH = new Set(Object.values(APP_CODE).filter(Boolean).flatMap((b) => b.inner).concat(['blender.code.execute']));
  const batchCalls = calls.filter((c) => BATCH.has(c.capability)).length;
  const apps = [...new Set(calls.map((c) => c.app).filter(Boolean))];
  // 이미 그 프로그램 배치 한 번으로 한 앱 일이면 그 일의 크기는 1(개수는 프로그램 안)
  // 한 앱 일을 그 프로그램 배치로 했으면(쓰기가 모두 배치) = 한 프로그램 안에서 끝난 일(in-app-batch) — 맞는 길은 app-code(Code Mode 없이 그 도구 한 번)
  const inApp = apps.length === 1 && batchCalls > 0 && calls.filter((c) => c.effect !== 'read').length === batchCalls;
  const d = inApp ? chooseRoute({ kind: 'in-app-batch', apps, n: batchCalls, write: true }) : chooseRoute({ calls, apps, bulk: calls.length });
  const entry = noteRoute(journal, runId, d, { calls }, chosen);
  const rejectedRec = j.calls.filter((c) => c.status === 'rejected' && /capability-not-allowed|capability-unknown|route/.test(String(c.error && c.error.code))).length;
  const rec = K.routeRecord({ context: outcome.context || null, recommendation: d.recommendation, chosen, usedIds: [...new Set(calls.map((c) => c.capability))], unavailableRecommended: outcome.context ? rejectedRec : 0,
    result: { status: outcome.status || 'not-run', toolCalls: j.calls.length, ...(Number.isFinite(outcome.ms) ? { ms: outcome.ms } : {}) } });
  if (journal && typeof journal.note === 'function') journal.note(runId, { ...rec });
  return { ...entry, record: rec };
}

module.exports = { recommendRoute, chooseRoute, noteRoute, noteRunRoute, APP_CODE, EST };
