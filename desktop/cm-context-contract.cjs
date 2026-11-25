'use strict';
/**
 * CODE-MODE-OPTIMIZATION-01 — **CMO 공통 계약**(고정점 · CONTEXT_VERSION).
 * 정본: docs/working/CODE_MODE_OPTIMIZATION_20261125.md(사용자 원문) 3절(Adaptive Capability Context)·4절(Router)·9절(기록·수용 기준).
 * 세 작업이 이 이름·모양만 믿는다:
 *   claude/cmo-context  3절 — buildContext(…) → CapabilityContext   (desktop/cm-context.cjs)
 *   claude/cmo-router   4·5절 — recommendRoute(TaskShape, CapabilityContext?) → RouteRecommendation
 *   claude/cmo-bench    7·8·9절 — RouteRecord를 runs.jsonl에 · 추천 0건 위반(unavailableRecommended) 집계
 * 바꿀 때: 칸 **더하기만**(지우기·뜻 바꾸기 = 버전 올림 + 상태표 'CMO 계약' 절에 적음).
 *
 * 원칙(사용자 원문 3·4절): 추천은 안내일 뿐 접근 제한이 아니다 — 추천 안 한 capability도 capabilities.search/describe·tools.call로 그대로 쓸 수 있고
 * 권한 판정은 여전히 broker(createRun 허락 ∩ 등록 ∩ 연결 + cm-policy checkCall)가 한다. 이 계약은 권한을 넓히지도 좁히지도 않는다.
 * 모든 값은 로컬에서 만든다(모델 호출 0). 토큰 수는 **근사**(estimateTokens — 아래 방법) — 실측 토큰이라고 쓰지 않는다.
 */

const CONTEXT_VERSION = '1.0.0';

/** 작업 종류(TaskShape.kind) — 4절 라우팅 표의 줄과 1:1 */
const TASK_KINDS = Object.freeze([
  'single-read',     // 단일 조회
  'single-write',    // 단일 수정
  'in-app-batch',    // 한 프로그램 안에서 코드 한 번·배치 한 번으로 끝나는 복잡한 작업(예: bpy로 물체 100개)
  'cross-app',       // 여러 프로그램 사이 데이터 교환·의존
  'conditional',     // 실행 결과를 보고 다음을 정하는 복합 절차
  'experiment',      // 독립 후보 여럿 생성·측정·검증·분기
  'realtime',        // 실시간 DSP·프레임 단위
  'unknown',         // 아직 모름
]);
/** 추천 경로 — direct(직접 MCP·검증된 native 한 번) · app-code(그 프로그램의 기존 코드 실행: blender_execute_code·TD 검증 템플릿·Max JS·pd_apply/pd_run_code) · code-mode(cm_execute 상위 계층) · engine(기존 실시간 엔진) */
const ROUTE_KINDS = Object.freeze(['direct', 'app-code', 'code-mode', 'engine']);
/** 이 부름에서 실제로 열린 실행 길 — 'mcp-only'면 native 전용 capability는 추천 0 */
const PATH_MODES = Object.freeze(['mcp-only', 'native-only', 'mixed', 'none']);
/** 추천하지 못한 이유 코드 */
const UNAVAILABLE = Object.freeze({
  NOT_CONNECTED: 'not-connected',     // 그 앱이 지금 안 붙음(등록 ∩ 연결 밖)
  NOT_ALLOWED: 'not-allowed',         // 이 run(createRun capabilities/apps)에 허락 안 됨
  ROUTE: 'route-unavailable',         // capability의 routes가 이 부름에 열린 길에 없음(예: MCP 전용 길의 native 전용)
  EXCLUDED: 'excluded',               // 사람이 뺀 앱
});
/** 기본 예산(근사 토큰) — 보통 이 안. 필요한 정보(필수 인자·예시·부작용)는 깎지 않고 넘으면 overBudget:true로 정직하게 */
const DEFAULT_BUDGET = 1500;

/**
 * @typedef {'single-read'|'single-write'|'in-app-batch'|'cross-app'|'conditional'|'experiment'|'realtime'|'unknown'} TaskKind
 * @typedef {'direct'|'app-code'|'code-mode'|'engine'} RouteKind
 *
 * @typedef {object} TaskShape            요청 글에서 로컬로 뽑은 작업 꼴(Context → Router 입력)
 * @property {TaskKind} kind
 * @property {string[]} apps              필요해 보이는 앱(C.APPS 이름)
 * @property {string[]} terms             정규화된 검색어(동의어 펼친 뒤 · 디버그·기록용)
 * @property {boolean} [loop]
 * @property {boolean} [conditional]
 * @property {boolean} [crossApp]
 * @property {boolean} [experiment]
 * @property {boolean} [realtime]
 * @property {boolean} [write]            쓰기가 필요해 보임
 * @property {number}  [bulk]             대량 개수(있으면) — **개수만으로 code-mode를 고르지 않는다**(4절)
 *
 * @typedef {object} CapabilityHint       추천 하나
 * @property {string} id                  capability id(tools.call 첫 인자)
 * @property {string} tool                기존 직접 MCP 도구 이름(direct/app-code 길에서 부를 이름)
 * @property {string} app
 * @property {'read'|'write-owned'|'external-side-effect'} effect
 * @property {'mcp'|'native'|'cli'} route  이 부름에서 실제로 탈 길(broker가 cap.routes 앞에서 고를 것과 같음)
 * @property {string[]} required          필수 인자 이름
 * @property {Object<string,string>} args 인자 이름 → 짧은 꼴('string≤63' · 'enum location|rotation_euler|scale' · 'number[3]')
 * @property {string} returns             반환 꼴 한 줄
 * @property {string} [example]           tools.call 예시 한 줄
 * @property {string} sideEffects         부작용·되돌리기(rollback·ownership) 한 줄
 * @property {string[]} constraints       제약(소유권·한도·사람 채택 전 후보만 등)
 * @property {string} why                 왜 추천(맞은 낱말·작업 종류)
 *
 * @typedef {object} UnavailableHint      요청과 맞지만 이 부름에서 못 쓰는 것 — 추천 목록에는 **넣지 않음**
 * @property {string} id
 * @property {'not-connected'|'not-allowed'|'route-unavailable'|'excluded'} code
 * @property {string} reason              사람이 읽는 이유
 * @property {Alternative|null} alternative
 *
 * @typedef {object} Alternative          대체 경로(실제로 이 부름에서 쓸 수 있는 것만)
 * @property {string} use                 capability id 또는 도구 이름
 * @property {'capability'|'tool'} kind   capability = cm_execute 안 tools.call · tool = 직접 MCP 도구
 * @property {string} how                 한 줄(예: 'cm_execute 안에서 tools.call("blender.code.execute", {code}) — bpy 한 번')
 *
 * @typedef {object} Connection           앱 하나의 실제 상태
 * @property {boolean} connected
 * @property {string[]} routes            이 부름에서 열린 길(mcp|native|cli)
 * @property {number} capabilities        등록 ∩ 연결 ∩ 허락 개수
 * @property {string} [why]               안 붙은 이유(av[app].why)
 *
 * @typedef {object} TokenEstimate
 * @property {number} estimate            근사 토큰(아래 방법)
 * @property {number} budget
 * @property {boolean} overBudget
 * @property {'approx:ascii/4+nonascii*1'} method   **근사** — 실측 아님
 *
 * @typedef {object} CapabilityContext
 * @property {string} version             CONTEXT_VERSION
 * @property {TaskShape} task
 * @property {'mcp-only'|'native-only'|'mixed'|'none'} mode
 * @property {Object<string, Connection>} connection
 * @property {CapabilityHint[]} recommended   **이 부름·이 run에서 실제로 쓸 수 있는 것만**
 * @property {UnavailableHint[]} unavailable
 * @property {Alternative[]} alternatives     빈 검색·못 쓰는 것에 대한 대체 경로(중복 없음)
 * @property {RouteRecommendation|null} route Router가 채움(없으면 null — Context는 경로를 강제하지 않음)
 * @property {TokenEstimate} tokens
 * @property {string} text                    모델에게 줄 글(cm_execute 설명/안내 note에 붙는 것) — tokens.estimate는 이 글의 값
 * @property {boolean} searchStillOpen        항상 true — capabilities.search/describe·전체 capability 접근은 그대로
 *
 * @typedef {object} RouteRecommendation  Router(4절) 답
 * @property {RouteKind} route
 * @property {string[]} why
 * @property {{ modelTurns: number, toolCalls: number, approxTokens: number, note?: string }} cost   **추정**(로컬 규칙 — 실측 아님)
 * @property {{ route: RouteKind, why: string }[]} alternatives   AI가 더 맞는 길을 고를 수 있게(추천 ≠ 강제)
 * @property {boolean} escapeHatch        항상 true — 추천 안 한 길·capability도 막지 않음
 * @property {string} [tool]              direct/app-code면 그 도구 이름(예 'blender_execute_code')
 *
 * @typedef {object} RouteRecord          선택 이유·실제 결과(4절 "기록하여 이후 성능 개선") — journal note(kind:'route-record') · 벤치 runs.jsonl 칸 routeRecord
 * @property {'route-record'} kind
 * @property {string} contextVersion
 * @property {TaskKind} taskKind
 * @property {RouteKind|null} recommended
 * @property {RouteKind|null} chosen      실제로 탄 길(모델 도구 부름으로 판정 — 모델 말 아님)
 * @property {boolean|null} agree
 * @property {string[]} why               추천 이유(Router why 그대로, 8개까지)
 * @property {string} [chosenWhy]         다르게 골랐으면 그 이유(모르면 없음)
 * @property {string[]} recommendedIds    Context가 추천한 capability id
 * @property {string[]} usedIds           실제로 부른 capability id(journal)
 * @property {number} unavailableRecommended   추천했는데 거절(capability-not-allowed·unknown·route) 된 수 — 수용 기준 "0건"
 * @property {number} contextTokens       근사
 * @property {{ status: 'ok'|'failed'|'rejected'|'unknown'|'not-run', pass?: boolean, modelTurns?: number, toolCalls?: number, searchDescribeCalls?: number, ms?: number, inputTokens?: number }} result
 * @property {number} at
 */

/** 근사 토큰: ASCII 4자 = 1, ASCII 밖(한글 등) 1자 = 1(보수적으로 크게). **실측 아님** — 기록에 method를 같이 적는다 */
function estimateTokens(text) {
  const s = String(text ?? '');
  let ascii = 0, other = 0;
  for (const ch of s) { if (ch.charCodeAt(0) < 128) ascii++; else other++; }
  return Math.ceil(ascii / 4) + other;
}
const TOKEN_METHOD = 'approx:ascii/4+nonascii*1';
const tokenEstimate = (text, budget = DEFAULT_BUDGET) => { const estimate = estimateTokens(text); return Object.freeze({ estimate, budget, overBudget: estimate > budget, method: TOKEN_METHOD }); };

const isStrArr = (v) => Array.isArray(v) && v.every((x) => typeof x === 'string');
/** CapabilityContext 모양 검사 — 틀린 칸 글 목록(빈 배열 = 맞음) */
function contextErrors(c) {
  const e = [];
  if (!c || typeof c !== 'object') return ['context: 객체'];
  if (c.version !== CONTEXT_VERSION) e.push(`version: ${CONTEXT_VERSION}`);
  if (!c.task || !TASK_KINDS.includes(c.task.kind)) e.push(`task.kind: ${TASK_KINDS.join('|')}`);
  if (c.task && !isStrArr(c.task.apps)) e.push('task.apps: 글 배열');
  if (!PATH_MODES.includes(c.mode)) e.push(`mode: ${PATH_MODES.join('|')}`);
  if (!c.connection || typeof c.connection !== 'object') e.push('connection: 객체');
  if (!Array.isArray(c.recommended)) e.push('recommended: 배열');
  else c.recommended.forEach((h, i) => {
    for (const k of ['id', 'tool', 'app', 'effect', 'route', 'returns', 'sideEffects', 'why']) if (typeof (h && h[k]) !== 'string') e.push(`recommended[${i}].${k}: 글`);
    if (!isStrArr(h && h.required)) e.push(`recommended[${i}].required: 글 배열`);
    if (!isStrArr(h && h.constraints)) e.push(`recommended[${i}].constraints: 글 배열`);
    if (!h || typeof h.args !== 'object') e.push(`recommended[${i}].args: 객체`);
  });
  if (!Array.isArray(c.unavailable)) e.push('unavailable: 배열');
  else c.unavailable.forEach((u, i) => { if (!Object.values(UNAVAILABLE).includes(u && u.code)) e.push(`unavailable[${i}].code`); });
  if (!Array.isArray(c.alternatives)) e.push('alternatives: 배열');
  if (c.route !== null && routeErrors(c.route).length) e.push(...routeErrors(c.route).map((x) => `route.${x}`));
  if (!c.tokens || typeof c.tokens.estimate !== 'number' || c.tokens.method !== TOKEN_METHOD) e.push('tokens: {estimate, budget, overBudget, method}');
  if (typeof c.text !== 'string') e.push('text: 글');
  if (c.searchStillOpen !== true) e.push('searchStillOpen: true(접근 제한 없음)');
  return e;
}
/** RouteRecommendation 모양 검사 */
function routeErrors(r) {
  const e = [];
  if (!r || typeof r !== 'object') return ['객체'];
  if (!ROUTE_KINDS.includes(r.route)) e.push(`route: ${ROUTE_KINDS.join('|')}`);
  if (!isStrArr(r.why)) e.push('why: 글 배열');
  if (!r.cost || !['modelTurns', 'toolCalls', 'approxTokens'].every((k) => typeof r.cost[k] === 'number')) e.push('cost: {modelTurns, toolCalls, approxTokens}');
  if (!Array.isArray(r.alternatives)) e.push('alternatives: 배열');
  if (r.escapeHatch !== true) e.push('escapeHatch: true(추천 ≠ 강제)');
  return e;
}
/** RouteRecord 만들기(빠진 칸은 null/0 — 모르는 값을 지어내지 않음) */
function routeRecord({ context = null, recommendation = null, chosen = null, chosenWhy, usedIds = [], unavailableRecommended = 0, result = { status: 'not-run' }, at = Date.now() } = {}) {
  const rec = recommendation || (context && context.route) || null;
  return Object.freeze({
    kind: 'route-record', contextVersion: CONTEXT_VERSION,
    taskKind: (context && context.task && context.task.kind) || 'unknown',
    recommended: rec ? rec.route : null, chosen: chosen || null, agree: rec && chosen ? rec.route === chosen : null,
    why: rec ? rec.why.slice(0, 8) : [], ...(chosenWhy ? { chosenWhy: String(chosenWhy).slice(0, 300) } : {}),
    recommendedIds: context ? context.recommended.map((h) => h.id) : [], usedIds: usedIds.slice(0, 200),
    unavailableRecommended: unavailableRecommended | 0,
    contextTokens: context ? context.tokens.estimate : 0,
    result: Object.freeze({ ...result }), at,
  });
}

module.exports = { CONTEXT_VERSION, TASK_KINDS, ROUTE_KINDS, PATH_MODES, UNAVAILABLE, DEFAULT_BUDGET, TOKEN_METHOD, estimateTokens, tokenEstimate, contextErrors, routeErrors, routeRecord };
