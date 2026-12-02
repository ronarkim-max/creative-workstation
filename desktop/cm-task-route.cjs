'use strict';
/**
 * D5 / FC-10 — Code Mode 과제별 라우터(사용자 2026-12-02 승인 '과제별 라우터' · 정본 docs/working/spec/D1-D9_APPROVED_20261202.html D5).
 * 규칙 + 기존 AI + 실측 피드백 · 기본 Auto · **라우터 LLM 부름 0**(이 파일은 글 규칙과 숫자만 — 부름 하나에 ≈1 ms).
 *
 * 왜 새 파일인가(CM-08 재벤치 2026-12-02): H(직접 도구 + cm_* 같이 · Router 추천 글만)는 B09에서 code-mode를 추천했고(요청 글의 "if" 때문에 '조건'),
 * M01에서는 모델이 추천을 3/3 따르지 않았다. 그래서 여기서는 **추천이 아니라 그 부름에 보일 도구 묶음을 고른다**:
 *   Direct    = 직접 MCP 도구만(재벤치 A — 그 프로그램 배치 도구 blender_execute_code·pd_apply·td_build·app_apply_steps 포함)
 *   Code Mode = cm_* 도구만(재벤치 C+ — 앱 안 일은 그 프로그램 배치를 cm 안에서)
 * 판단 근거(사양: 의존적 도구 왕복·중간 데이터·후보 반복 — **글 길이·물체 수만으로 고르지 않음**):
 *   후보 반복(독립 후보 여럿 생성·측정·보관)                  → Code Mode
 *   여러 엔진 사이 중간 값 의존(한 앱에서 잰 값으로 다른 앱을 지음) → Code Mode
 *   한 앱의 결과를 보고 다음을 정하는데 그 앱에 논리 배치가 없음(Max) → Code Mode
 *   단일 변경·기존 일괄 도구·단일 앱 복구·나머지                  → Direct
 * 지원 능력·권한이 먼저(D5-T04): 고른 길이 이 부름에 없으면 Auto는 다른 길, 사람이 고른 길이면 **막음**(몰래 바꾸지 않음).
 * 결과 불명 쓰기(D5-T05): 앞 부름에서 '보냈는데 답 없음'이 남은 앱은 다음 부름이 읽기로 확인하기 전까지 그 앱 쓰기를 거절(다시 보내지 않음).
 * 전환(D5-T06): 다음 부름 한 번만 다른 길 — 앞 부름의 미채택 후보·원본은 건드리지 않음(취소·되돌리기를 부르지 않고 목록만 넘김).
 * TaskRoute는 실행 기록이다 — 작품 Undo가 아님(작품을 바꾸지 않음).
 *
 * ASSUMPTION D5-SWITCH-BOUNDARY: 한 부름 안에서 도구 목록을 바꾸지 않는다(MCP 프록시에 list_changed가 없고 CLI --allowedTools는 시작 때 고정).
 *   전환은 부름 경계에서(AI 카드 단추 → 다음 부름 한 번). 부름 안 전환이 필요하면 프록시·CLI 확인 뒤 다음 작업.
 * ASSUMPTION D5-FEEDBACK-MEM: 실측 피드백은 이 데스크톱 실행 동안 메모리(재벤치 n=3 기준값 + 이번 실행의 부름). 디스크 보관은 다음 작업.
 */
const { analyzeTask } = require('./cm-context.cjs');

const POLICY = 'd5-route-1';
const MODES = Object.freeze(['auto', 'direct', 'code-mode']);
const ENGINES = Object.freeze(['blender', 'td', 'max', 'pd', 'app']);
/** 그 프로그램 안 논리(조건·반복·읽기)를 코드 하나로 끝내는 기존 직접 도구가 있나 — cm-route APP_CODE와 같은 판단 */
const LOGIC_BATCH = Object.freeze({ blender: 'blender_execute_code', pd: 'pd_run_code', td: null, max: null, app: null });
const PREFIX = Object.freeze({ blender: 'blender_', td: 'td_', max: 'max_', pd: 'pd_', app: 'app_' });

const RX = {
  // 한 앱에서 읽은·잰 값을 이름 붙여 다른 곳에 씀
  intermediate: /\blet\s+[a-z]\w*\s*=|\bmeasure[sd]?\b|\bmeasured\b|read (?:the |its )?(?:real |current )?[\w\s-]{0,30}?\b(?:then|and (?:use|set|build))|잰 값|측정한|읽은 값|그 값으로|값을 받아|값으로 지어/i,
  cross: /→|->|보내|전달|넘겨|매핑|map(?:ping)? (?:to|into)|send .* to|feed .* into|\bdrive[sn]?\b/i,
  recovery: /unreliable|may fail|might fail|fails? even if|recover|rollback|roll back|fully (?:done|unchanged)|never half|복구|롤백|반쯤|전부 아니면|원래대로/i,
  verify: /verify|check (?:the )?(?:real|rendered)|read (?:the scene|it) back|readback|확인|검사/i,
  work: /renat table work|\bthe work\b|expression node|작품|그래프|타임라인|timeline|시퀀서|sequencer|식 노드/i, // 'Renat Table'(제품 이름)만으로는 작품 엔진 아님(cm-context와 같음)
};

/** 재벤치 실측(2026-12-02 PC · Opus 5.5 Medium · n=3/칸 · 성공 3/3 모두) — 과제 꼴별 기준값. 학습된 예측기가 아님(사양 3절). */
const PRIORS = Object.freeze({
  single: { task: 'B01', direct: { tokensK: 81.6, turns: 3.0, s: 10.6, ok: 1 }, 'code-mode': { tokensK: 133.7, turns: 4.7, s: 17.2, ok: 1 } },
  batch: { task: 'B02', direct: { tokensK: 82.2, turns: 3.0, s: 15.1, ok: 1 }, 'code-mode': { tokensK: 87.3, turns: 3.0, s: 14.7, ok: 1 } },
  recovery: { task: 'B09', direct: { tokensK: 138.4, turns: 5.0, s: 16.1, ok: 1 }, 'code-mode': { tokensK: 213.9, turns: 7.0, s: 36.7, ok: 1 } },
  'cross-dep': { task: 'M01', direct: { tokensK: 570.9, turns: 20.0, s: 176.9, ok: 1 }, 'code-mode': { tokensK: 199.3, turns: 7.7, s: 28.6, ok: 1 } },
  candidates: { task: 'M03', direct: { tokensK: 608.3, turns: 17.0, s: 64.1, ok: 1 }, 'code-mode': { tokensK: 213.5, turns: 7.0, s: 32.0, ok: 1 } },
});
const PRIOR_N = 3;
/** 비용 정규화(D5 3절: 토큰·시간·왕복·실패복구) — 1 = 모델 왕복 하나쯤(cm-route EST: 왕복≈25.5k 토큰·4.6 s). 창작 품질·취향 점수는 넣지 않음. */
const NORM = Object.freeze({ tokensK: 1 / 25.5, turns: 1, s: 1 / 4.6, recoveries: 2 });
function normCost(m, dims) {
  let c = 0, used = [];
  for (const d of dims) if (Number.isFinite(m[d])) { c += m[d] * NORM[d]; used.push(d); }
  return { cost: Math.round(c * 100) / 100, dims: used };
}

const toolApp = (name) => ENGINES.find((a) => String(name).startsWith(PREFIX[a])) || null;
const isCm = (name) => String(name).startsWith('cm_');
/** 읽기 도구(이름 꼴 — 등록부가 없어도) · 결과 불명 쓰기를 확인하는 데 씀 */
const READ_RX = /_(?:get|read|list|info|inspect|status|search|describe|find|query)(?:_|$)|_get$|^td_(?!build)|^pd_read|^pd_init$|^max_get|^max_check/;
const isRead = (name) => READ_RX.test(String(name)) && !/execute|build|apply|create|connect|set|add|remove|delete|send|run_code/.test(String(name).replace(/^td_get.*$/, 'td_get'));

/**
 * 요청 글 + 연결 → 과제 꼴(signals). 순수.
 * @param {string} request
 * @param {{ apps?: string[]|null, av?: object }} o
 */
function signalsOf(request, { apps = null, av = {} } = {}) {
  const text = String(request || '');
  const shape = analyzeTask(text, { apps: apps || undefined });
  const bare = text.replace(/"[^"\n]{0,80}"|“[^”\n]{0,80}”/g, ' ');
  const named = new Set(shape.apps);
  if (RX.work.test(bare)) named.add('app');
  const engines = [...named].filter((a) => ENGINES.includes(a)).sort();
  const live = engines.filter((a) => !av || !av[a] || av[a].ok !== false);
  const s = {
    engines, live,
    candidates: !!shape.experiment,
    intermediate: RX.intermediate.test(bare) || (engines.length > 1 && RX.cross.test(bare)),
    recovery: RX.recovery.test(bare),
    verify: RX.verify.test(bare),
    conditional: !!shape.conditional,
    loop: !!shape.loop,
    write: !!shape.write,
    bulk: shape.bulk || 0,
    empty: !text.trim(),
  };
  s.dependent = s.intermediate && engines.length > 1;
  s.class = s.candidates ? 'candidates' : s.dependent ? 'cross-dep' : s.recovery ? 'recovery' : s.loop || s.bulk > 1 ? 'batch' : 'single';
  return Object.freeze(s);
}

/** 규칙 → 길 + 이유(사람이 읽는 글). 순수. */
function ruleRoute(s) {
  const why = [];
  if (s.empty) { why.push('요청 글이 없음 → Direct(기본 · 필요하면 다음 부름에 전환)'); return { route: 'direct', why }; }
  if (s.candidates) { why.push('후보 반복: 독립 후보 여럿을 만들고 재고 보관 → Code Mode(후보마다 그 프로그램 배치 · 실패도 보관)'); return { route: 'code-mode', why }; }
  if (s.dependent) { why.push(`여러 엔진(${s.engines.join('·')}) 사이 중간 값 의존: 한 곳에서 읽은 값으로 다른 곳을 지음 → Code Mode(값을 모델이 옮기지 않음)`); return { route: 'code-mode', why }; }
  const one = s.live.length === 1 ? s.live[0] : null;
  if (s.conditional && one && !LOGIC_BATCH[one] && !s.recovery) { why.push(`${one}: 결과를 보고 다음을 정하는데 그 프로그램에 논리 배치 도구가 없음 → Code Mode(단계마다 모델 왕복 대신)`); return { route: 'code-mode', why }; }
  if (s.engines.length > 1) why.push(`여러 엔진(${s.engines.join('·')})이지만 서로 값을 주고받는 단서 없음 → Direct(앱마다 나란히)`);
  else if (s.recovery) why.push(`단일 앱 복구(${one || '?'}): 읽어 확인하고 전부 아니면 원래대로 → Direct(그 앱 도구 · 결과 불명 쓰기는 다시 보내지 않음)`);
  else if (s.loop || s.bulk > 1) why.push(`한 앱 안 일괄 일(${one || '?'}${s.bulk ? ` · ${s.bulk}개` : ''}) → Direct(기존 일괄 도구 한 번 — 개수만으로 Code Mode 아님)`);
  else if (s.conditional && one) why.push(`${one}: 조건 판단까지 그 프로그램 코드 하나(${LOGIC_BATCH[one]}) 안에서 → Direct`);
  else why.push(`단일 ${s.write ? '변경' : '조회'}(${one || '앱 모름'}) → Direct`);
  return { route: 'direct', why };
}

/** 고른 길이 이 부름에 실제로 있나(D5-T04). tools = 그 부름에 만들 수 있었던 전체 목록(직접 + cm_*). */
function capabilitiesOf({ tools = [], av = {}, s, m = { cm: true, write: true }, caps = null }) {
  const names = tools.map((t) => t.name);
  const directApps = ENGINES.filter((a) => av[a] && av[a].ok && names.some((n) => toolApp(n) === a));
  const cmTools = names.filter(isCm);
  const cmApps = caps ? ENGINES.filter((a) => caps.some((c) => c.app === a)) : directApps;
  const need = s.live.length ? s.live : directApps;
  const missing = { direct: [], 'code-mode': [] };
  for (const a of need) { if (!directApps.includes(a)) missing.direct.push(a); if (!cmApps.includes(a)) missing['code-mode'].push(a); }
  const why = { direct: [], 'code-mode': [] };
  if (!names.some((n) => !isCm(n))) why.direct.push('직접 도구가 없음');
  if (!m.cm || !cmTools.includes('cm_execute')) why['code-mode'].push('Code Mode(cm_execute)가 이 부름에 없음');
  else if (s.write && !m.write) why['code-mode'].push('Code Mode 쓰기가 꺼져 있음(읽기만)');
  if (missing.direct.length) why.direct.push(`직접 도구가 없는 앱: ${missing.direct.join(', ')}`);
  if (missing['code-mode'].length) why['code-mode'].push(`Code Mode capability가 없는 앱: ${missing['code-mode'].join(', ')}`);
  return { directApps, cmApps, cmTools: cmTools.length, need, ok: { direct: !why.direct.length, 'code-mode': !why['code-mode'].length }, why };
}

/** 실측 피드백(이번 실행) + 재벤치 기준값 → 같은 차원끼리 정규화 비용 비교. 기준을 뒤집으려면 양쪽 n ≥ 3 · 성공률이 낮지 않아야. */
function createFeedback() {
  const rows = new Map(); // class → route → [{toolCalls, s, ok, recoveries}]
  return {
    add(cls, route, m) { if (!rows.has(cls)) rows.set(cls, { direct: [], 'code-mode': [] }); const r = rows.get(cls)[route]; if (!r) return; r.push(m); if (r.length > 50) r.shift(); },
    stats(cls) {
      const out = {};
      for (const route of ['direct', 'code-mode']) {
        const live = (rows.get(cls) || {})[route] || [];
        const avg = (k) => (live.length && live.every((x) => Number.isFinite(x[k])) ? live.reduce((a, x) => a + x[k], 0) / live.length : undefined);
        out[route] = { n: live.length, live: live.length ? { turns: avg('turns'), s: avg('s'), recoveries: avg('recoveries'), ok: avg('ok') } : null, prior: PRIORS[cls] ? { ...PRIORS[cls][route], n: PRIOR_N, from: `재벤치 ${PRIORS[cls].task}` } : null };
      }
      return out;
    },
    /** 규칙이 고른 길을 실측이 뒤집나 — 근거 글과 함께 */
    verdict(cls, ruled) {
      const st = this.stats(cls), other = ruled === 'direct' ? 'code-mode' : 'direct';
      const a = st[ruled], b = st[other];
      if (a.n >= 3 && b.n >= 3 && a.live && b.live) {
        const dims = ['turns', 's', 'recoveries'];
        const ca = normCost(a.live, dims), cb = normCost(b.live, dims);
        if ((b.live.ok ?? 0) >= (a.live.ok ?? 0) && cb.cost < ca.cost * 0.8) return { flip: other, why: `실측 피드백(이 실행 n=${a.n}/${b.n}): ${other} 비용 ${cb.cost} < ${ruled} ${ca.cost}(${ca.dims.join('·')}) · 성공률 같거나 높음 → ${other}` };
        return { flip: null, why: `실측 피드백(이 실행 n=${a.n}/${b.n}): 규칙 길 유지(${ruled} ${ca.cost} · ${other} ${cb.cost})` };
      }
      if (a.prior && b.prior) {
        const dims = ['tokensK', 'turns', 's'];
        const ca = normCost(a.prior, dims), cb = normCost(b.prior, dims);
        return { flip: null, why: `재벤치 기준(${a.prior.from} n=${PRIOR_N}): ${ruled} ≈${ca.cost} · ${other} ≈${cb.cost}(정규화 — 토큰·왕복·시간)` };
      }
      return { flip: null, why: '이 꼴의 실측 없음 — 규칙대로' };
    },
  };
}

/** 그 부름의 비용 추정(재벤치 같은 꼴 평균 — 추정 · 실측 아님) */
function estimateOf(cls, route) {
  const p = PRIORS[cls] && PRIORS[cls][route];
  return p ? { tokensK: p.tokensK, turns: p.turns, s: p.s, from: `재벤치 ${PRIORS[cls].task} 평균(n=${PRIOR_N}) — 추정`, norm: normCost(p, ['tokensK', 'turns', 's']).cost } : { from: '같은 꼴 실측 없음' };
}

/**
 * 라우터 하나(ai-mcp createAiMcp마다) — 결과 불명 쓰기·피드백·전환 기록을 부름 사이에 들고 있음.
 * @param {{ now?: () => number, explicit?: boolean, setting?: { mode: () => {mode: string, next: object|null}, take: () => object|null }, registry?: object }} o
 *   explicit = 시험·벤치가 createAiMcp에 codeMode를 직접 줌 → 라우팅 안 함('explicit' · 도구 그대로)
 */
function createTaskRouter({ now = Date.now, explicit = false, setting = null, registry = null } = {}) {
  const S = setting || require('./cm-setting.cjs').routeSetting;
  const feedback = createFeedback();
  const pending = new Map(); // app → { at, run, n } 결과 불명 쓰기
  const hist = []; // TaskRoute 기록(최근 50)
  let lastRun = null;

  function begin({ request = '', apps = null, av = {}, tools = [], m = { cm: true, write: true }, id = null } = {}) {
    const t0 = process.hrtime.bigint();
    if (explicit) {
      const r = { requestedMode: 'explicit', selectedRoute: 'hybrid', reasons: ['시험·벤치가 Code Mode 켬/끔을 직접 줌 → 라우팅 안 함(도구 그대로)'], policyVersion: POLICY, transactionId: id, status: 'selected', capabilities: null, held: [], candidates: [], metrics: { routerMs: 0, routerTokens: 0, toolCalls: 0, rejected: 0, unknown: 0, reads: 0 } };
      return { tools, route: r, cm: !!m.cm, blocked: false };
    }
    if (!tools.length) { // 쓸 MCP 도구가 하나도 없음 = 고를 길 없음(이유는 연결 쪽 그대로 — 막음으로 덮지 않음)
      return { tools, route: { requestedMode: S.peek().mode, selectedRoute: 'none', reasons: ['쓸 MCP 도구가 없음 — 길을 고르지 않음'], policyVersion: POLICY, transactionId: id, status: 'no-tools', held: [], candidates: [], capabilities: null, metrics: { routerMs: 0, routerTokens: 0, toolCalls: 0, rejected: 0, unknown: 0, reads: 0 } }, cm: false, blocked: false };
    }
    const set = S.take();
    const requested = MODES.includes(set.mode) ? set.mode : 'auto';
    const s = signalsOf(request, { apps, av });
    let caps = null;
    try { caps = (registry || require('./cm-registry.cjs').createRegistry()).connected(av); } catch { caps = null; }
    const cap = capabilitiesOf({ tools, av, s, m, caps });
    const reasons = [];
    const rule = ruleRoute(s);
    let route = rule.route, status = 'selected';
    if (requested === 'auto') {
      reasons.push(...rule.why);
      const v = feedback.verdict(s.class, route);
      reasons.push(v.why);
      if (v.flip) route = v.flip;
    } else { route = requested; reasons.push(`사람이 고름: ${requested === 'direct' ? 'Direct' : 'Code Mode'}${set.once ? '(이번 부름 한 번 — AI 카드 전환)' : ''}`); if (rule.route !== route) reasons.push(`참고 — 규칙이라면 ${rule.route === 'direct' ? 'Direct' : 'Code Mode'}: ${rule.why[0]}`); }
    // 결과 불명 쓰기(D5-T05): 그 앱을 쓰는 부름은 읽기로 확인 먼저 — Code Mode 안에서는 '읽고 확인'을 막을 자리가 없어 Direct로
    const held = [...pending.entries()].filter(([a]) => !s.live.length || s.live.includes(a) || cap.directApps.includes(a)).map(([a, p]) => ({ app: a, ...p }));
    if (held.length) {
      if (route === 'code-mode' && requested === 'code-mode') { status = 'blocked'; reasons.push(`앞 부름의 결과 불명 쓰기(${held.map((h) => h.app).join(', ')})를 먼저 읽어 확인해야 함 — Code Mode로 다시 보내지 않음 · Direct나 Auto로 확인`); }
      else { if (route === 'code-mode') reasons.push('결과 불명 쓰기 확인이 먼저 → 이번 부름은 Direct(읽기로 확인 · 다시 보내지 않음)'); route = 'direct'; reasons.push(`복구 먼저: ${held.map((h) => h.app).join(', ')} — 읽기 도구로 확인하기 전 그 앱 쓰기는 거절`); }
    }
    // 지원 능력·권한(D5-T04)
    if (status !== 'blocked' && !cap.ok[route]) {
      const other = route === 'direct' ? 'code-mode' : 'direct';
      if (requested === 'auto' && cap.ok[other] && !(other === 'code-mode' && held.length)) { reasons.push(`${route === 'direct' ? 'Direct' : 'Code Mode'}는 이 부름에 못 씀(${cap.why[route].join(' · ')}) → ${other === 'direct' ? 'Direct' : 'Code Mode'}`); route = other; status = 'switched'; }
      else { status = 'blocked'; reasons.push(`${route === 'direct' ? 'Direct' : 'Code Mode'}는 이 부름에 못 씀: ${cap.why[route].join(' · ')} — 다른 길로 몰래 바꾸지 않음`); }
    }
    const keepTools = status === 'blocked' ? [] : tools.filter((t) => (route === 'code-mode' ? isCm(t.name) : !isCm(t.name)));
    const sw = set.once ? { from: set.once.from || null, fromRoute: set.once.fromRoute || null, to: route, kept: (lastRun && lastRun.candidates ? lastRun.candidates.slice() : []), note: '앞 부름의 미채택 후보·원본은 그대로(취소·되돌리기 안 부름)' } : null;
    const r = {
      requestedMode: requested, selectedRoute: status === 'blocked' ? 'blocked' : route, wanted: route, reasons: reasons.slice(0, 10), class: s.class,
      signals: { engines: s.engines, candidates: s.candidates, intermediate: s.intermediate, dependent: s.dependent, recovery: s.recovery, conditional: s.conditional, loop: s.loop, bulk: s.bulk },
      capabilities: { direct: cap.directApps, codeMode: cap.cmApps, need: cap.need, cmTools: cap.cmTools, why: cap.why },
      policyVersion: POLICY, transactionId: id, status, held: held.map((h) => ({ app: h.app, n: h.n, from: h.run })), ...(sw ? { switch: sw } : {}),
      estimate: estimateOf(s.class, route), candidates: [],
      metrics: { routerMs: Number(process.hrtime.bigint() - t0) / 1e6, routerTokens: 0, toolCalls: 0, rejected: 0, unknown: 0, reads: 0 },
    };
    return { tools: keepTools, route: r, cm: route === 'code-mode' && status !== 'blocked', blocked: status === 'blocked', why: status === 'blocked' ? reasons[reasons.length - 1] : '' };
  }

  /** onConn의 부름 하나를 감쌈: 이 부름 길에 없는 도구 거절 · 결과 불명 쓰기 확인 전 그 앱 쓰기 거절 · 결과 기록 */
  async function call(run, name, args, exec) {
    const r = run && run.route;
    if (!r || r.selectedRoute === 'hybrid' || r.selectedRoute === 'none') return exec(name, args);
    const m = r.metrics;
    if (!run.routeTools || !run.routeTools.has(name)) { m.rejected++; return { isError: true, text: `route: ${name}은(는) 이 부름의 길(${r.selectedRoute})에 없는 도구예요 — 다른 길은 AI 카드에서 다음 부름으로 전환` }; }
    const app = toolApp(name);
    const read = isRead(name);
    if (app && !read && r.held.some((h) => h.app === app && !h.checked)) { m.rejected++; return { isError: true, text: `readback-first: 앞 부름에서 ${app} 쓰기의 결과를 모름(답 없음) — 먼저 읽기 도구로 지금 상태를 확인하세요. 같은 쓰기를 다시 보내지 않습니다.` }; }
    m.toolCalls++;
    const res = await exec(name, args);
    if (res && res.unknown) { m.unknown++; if (app) pending.set(app, { at: now(), run: run.id, n: ((pending.get(app) || {}).n || 0) + 1 }); }
    if (read && app && res && !res.isError) { m.reads++; for (const h of r.held) if (h.app === app) h.checked = true; if (pending.has(app) && pending.get(app).run !== run.id) pending.delete(app); }
    if (name === 'cm_execute' && res && !res.isError) { try { const j = JSON.parse(res.text); if (j && j.runId && (j.state === 'preview' || j.status === 'preview')) r.candidates.push(j.runId); } catch { /* 글 답 */ } }
    if (res && res.isError) m.errors = (m.errors || 0) + 1;
    return res;
  }

  /** 부름 끝: 실측(왕복 대신 도구 부름 수·시간) → 피드백 · 기록 */
  function end(run, rec = {}) {
    const r = run && run.route; if (!r || r.done) return r || null;
    r.done = true;
    const m = r.metrics; m.ms = now() - run.started;
    if (r.selectedRoute === 'blocked') r.status = 'blocked';
    else if (r.selectedRoute !== 'hybrid' && r.selectedRoute !== 'none') {
      r.status = m.unknown ? 'unknown-write' : m.errors && !m.toolCalls ? 'failed' : 'done';
      feedback.add(r.class, r.selectedRoute, { turns: m.toolCalls + 1, s: m.ms / 1000, recoveries: m.unknown, ok: m.unknown ? 0 : 1 });
    }
    if (rec && rec.lost) for (const a of Object.keys(rec.lost)) if (rec.lost[a]) pending.set(a, { at: now(), run: run.id, n: rec.lost[a] });
    lastRun = { id: run.id, route: r.selectedRoute, candidates: r.candidates.slice() };
    hist.push(view(run)); if (hist.length > 50) hist.shift();
    return r;
  }

  /** 화면(AI 카드)이 보는 꼴 — 이유·실제 길·비용(추정/실측 구분)·전환/복구 상태 */
  function view(run) {
    const r = run && run.route; if (!r) return null;
    return { ...r, reasons: r.reasons.slice(), held: r.held.map((h) => ({ ...h })), candidates: r.candidates.slice(), metrics: { ...r.metrics }, pending: [...pending.keys()] };
  }

  return { begin, call, end, view, history: () => hist.slice(), feedback, pending: () => new Map(pending), arm: (run, tools) => { run.routeTools = new Set(tools.map((t) => t.name)); } };
}

module.exports = { POLICY, MODES, PRIORS, NORM, signalsOf, ruleRoute, capabilitiesOf, createFeedback, createTaskRouter, estimateOf, normCost, isRead, toolApp };
