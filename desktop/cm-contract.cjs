'use strict';
/**
 * CODE-MODE-HYBRID-01 CM-01 — 실행 계약(설계 3절 docs/working/CODE_MODE_HYBRID_ARCHITECTURE_20261125.md를 실제 코드로).
 * 이 파일은 **계약 고정점**이다: CM-02 worker(브랜치 claude/cm-worker)·façade·어댑터가 이 이름·모양만 믿는다. 바꿀 때는 VERSION을 올리고 상태표에 적는다.
 *
 * 파일 자리(ASSUMPTION CM-FLAT, Claude): 지시는 desktop/cm/ 새 폴더였지만 포장 스크립트(desktop-package.ps1 — desktop/*.cjs, 하위 폴더 안 봄)와
 * 바깥 시험(npm run check:outside — desktop/*.test.cjs)이 한 층만 보므로 저장소 관례(patch-control-*.cjs · ai-mcp-*.cjs)대로 desktop/cm-*.cjs로 둔다.
 *   cm-contract.cjs  자료형(JSDoc)·상수·결과 만들기·작은 JSON Schema 검사
 *   cm-policy.cjs    ai-mcp.cjs에서 뽑은 공통 정책(도구 노출·인자·권한·소유권·호출 상한) — 직접 MCP 길과 broker가 같은 함수를 부름
 *   cm-registry.cjs  Capability 등록부(등록 정책 ∩ 실제 연결만 허용)
 *   cm-journal.cjs   runId/callId 기록(동시 실행 덮어쓰기 없음 · legacy last() 뷰) — 메모리만(디스크에 안 씀)
 *   cm-broker.cjs    모든 call의 유일한 관문(run 확인·앱/기능 허락·schema·revision·한도·정책·기록) + route(mcp = 기존 ai-mcp 부름, native = patch-control runTx)
 *
 * worker(CM-02)가 쓰는 표면(이것만): broker.createRun · broker.call · broker.search · broker.describe · broker.inspect · broker.endRun.
 * worker는 runId·권한·한도를 정하지 않는다(서버가 만든 RunContext만). 반환값·도구 설명 글은 믿지 않는 데이터다.
 */

const VERSION = '1.0.0';
const EFFECTS = Object.freeze(['read', 'write-owned', 'external-side-effect']);
const ROUTES = Object.freeze(['native', 'mcp', 'cli']);
const APPS = Object.freeze(['blender', 'td', 'max', 'pd', 'app']);
const ROLLBACKS = Object.freeze(['snapshot', 'inverse', 'copy-only', 'none']);
const THREADS = Object.freeze(['app-main', 'worker', 'audio-control']);
const STATUSES = Object.freeze(['ok', 'rejected', 'failed', 'unknown']);
const RUN_STATES = Object.freeze(['running', 'ended', 'expired']);

/** 설계 6절 후보값(실측 전 · 모델이 올릴 수 없음). maxCalls는 세션 상한(cm-policy MAX_CALLS=120)을 넘지 못한다. */
const DEFAULT_RUN_LIMITS = Object.freeze({ deadlineMs: 60000, maxCalls: 120, maxOutputBytes: 65536, maxArgBytes: 262144 });

/** 거절·실패 코드(CallResult.error.code) — worker·화면이 이 이름으로 가른다 */
const CODES = Object.freeze({
  RUN_UNKNOWN: 'run-unknown',          // 위조·남의·끝난 runId
  RUN_ENDED: 'run-ended',
  DEADLINE: 'deadline',
  CALL_LIMIT: 'call-limit',            // run 한도 또는 세션 MAX_CALLS
  APP_NOT_ALLOWED: 'app-not-allowed',  // 사람이 뺀 앱·run에 허락 안 된 앱
  CAP_UNKNOWN: 'capability-unknown',   // 등록 안 됨 또는 지금 연결 안 됨(등록 ∩ 연결 밖)
  CAP_NOT_ALLOWED: 'capability-not-allowed',
  SCHEMA: 'schema',                    // 입력 schema 위반
  ARGS_TOO_BIG: 'args-too-big',
  POLICY: 'policy',                    // cm-policy 거절(직접 MCP 길과 같은 글)
  STALE_REVISION: 'stale-revision',    // 사람이 그새 고침 — 덮지 않음
  ROUTE: 'route-unavailable',
  TOOL_ERROR: 'tool-error',            // 프로그램이 실패라고 답함
  EXCEPTION: 'exception',
  OUTPUT_TOO_BIG: 'output-too-big',
  // CM-05(더하기만 — 1.0.0 모양 그대로)
  LOCKED: 'locked',                    // 같은 앱·대상을 다른 실행이 쓰는 중 — 기다림 한도 넘음(섞지 않음)
  TIMEOUT: 'timeout',                  // call 시간 넘음(쓰기면 status unknown — 다시 보내지 말고 readback)
  CANCELLED: 'cancelled',              // run 취소 뒤
  REVISION_UNKNOWN: 'revision-unknown', // 그 앱의 지금 상태를 읽을 수 없어 stale 검사를 못 함 — 막음(block 정책)
});

/**
 * @typedef {'read'|'write-owned'|'external-side-effect'} Effect
 * @typedef {'native'|'mcp'|'cli'} Route
 * @typedef {{ timeoutMs: number, maxBytes: number }} CapLimits
 * @typedef {object} Capability
 * @property {string} id            안정 id(예 'blender.scene.inspect') — 점으로 나눈 소문자
 * @property {string} version
 * @property {'blender'|'td'|'max'|'pd'|'app'} app
 * @property {object} inputSchema   JSON Schema(아래 validate가 보는 부분집합) — 서버가 광고한 schema는 권한 근거가 아님
 * @property {object} outputSchema
 * @property {Effect} effect
 * @property {Route[]} routes       먼저 쓰는 순
 * @property {string} ownership     어디에만 쓰나(예 'blender:own-scene-copy', 'max:cwai_ varname', 'td:/cw_ai', 'pd:track-tx', 'app:work-tx')
 * @property {'snapshot'|'inverse'|'copy-only'|'none'} rollback
 * @property {'app-main'|'worker'|'audio-control'} thread
 * @property {CapLimits} limits
 * @property {string} description
 * @property {string} tool          기존 직접 MCP 도구 이름(mcp route가 부르는 이름 — 직접 길과 같은 함수)
 * @property {string} [provenance]  누가 등록했나(앱 정본 · 'builtin' / 'server:<이름>')
 *
 * @typedef {object} RunContext     서버(broker.createRun)만 만든다
 * @property {string} runId
 * @property {string} projectId
 * @property {string} branchId
 * @property {string} baseRevision
 * @property {string[]} allowedApps
 * @property {string[]} allowedCapabilities
 * @property {number} deadlineMs    절대 시각(ms, now() 기준)
 * @property {number} maxCalls
 * @property {number} maxOutputBytes
 * @property {number} seed
 *
 * @typedef {object} CallResult
 * @property {'ok'|'rejected'|'failed'|'unknown'} status   unknown = 쓰기를 보냈는데 됐는지 모름(타임아웃 등) — 다시 보내지 말고 readback
 * @property {string} callId
 * @property {Route} route
 * @property {*} [data]
 * @property {string[]} [artifactIds]
 * @property {{ code: string, detail: string, retryable: boolean }} [error]
 * @property {string} [revision]
 * @property {string} [text]        기존 MCP 답 글(호환 — 직접 길이 모델에게 주던 것과 같음)
 */

const ID_RE = /^[a-z][a-z0-9_]*(\.[a-z0-9_]+){1,5}$/;

/** Capability 모양 검사 — 틀린 이유 목록(빈 배열 = 통과) */
function capabilityErrors(c) {
  const e = [];
  if (!c || typeof c !== 'object') return ['capability가 객체가 아님'];
  if (typeof c.id !== 'string' || !ID_RE.test(c.id)) e.push(`id: 점으로 나눈 소문자(${c.id})`);
  if (typeof c.version !== 'string' || !/^\d+\.\d+\.\d+$/.test(c.version)) e.push('version: x.y.z');
  if (!APPS.includes(c.app)) e.push(`app: ${APPS.join('|')}`);
  if (!EFFECTS.includes(c.effect)) e.push(`effect: ${EFFECTS.join('|')}`);
  if (!Array.isArray(c.routes) || !c.routes.length || !c.routes.every((r) => ROUTES.includes(r))) e.push(`routes: ${ROUTES.join('|')} 하나 이상`);
  if (typeof c.ownership !== 'string' || !c.ownership) e.push('ownership');
  if (!ROLLBACKS.includes(c.rollback)) e.push(`rollback: ${ROLLBACKS.join('|')}`);
  if (!THREADS.includes(c.thread)) e.push(`thread: ${THREADS.join('|')}`);
  if (!c.limits || !(c.limits.timeoutMs > 0) || !(c.limits.maxBytes > 0)) e.push('limits.timeoutMs·maxBytes');
  if (!c.inputSchema || typeof c.inputSchema !== 'object') e.push('inputSchema');
  if (!c.outputSchema || typeof c.outputSchema !== 'object') e.push('outputSchema');
  if (typeof c.tool !== 'string' || !c.tool) e.push('tool(기존 도구 이름)');
  if (c.effect === 'write-owned' && c.rollback === 'none') e.push('write-owned는 rollback none 불가(되돌릴 길이 없으면 등록하지 않음)');
  return e;
}

/**
 * 작은 JSON Schema 검사(부분집합: type·properties·required·enum·items·minItems·maxItems·minLength·maxLength·pattern·minimum·maximum·additionalProperties:false).
 * 모르는 키워드는 무시(느슨) — 정책 판정은 cm-policy가 따로 한다(schema는 첫 그물).
 * @returns {string[]} 틀린 곳
 */
function validate(schema, value, at = '$', out = [], depth = 0) {
  if (!schema || typeof schema !== 'object' || depth > 32) return out;
  const t = schema.type;
  const typeOk = (k) => (k === 'object' ? value !== null && typeof value === 'object' && !Array.isArray(value)
    : k === 'array' ? Array.isArray(value) : k === 'integer' ? Number.isInteger(value)
      : k === 'number' ? typeof value === 'number' && Number.isFinite(value) : k === 'null' ? value === null : typeof value === k);
  if (t && !(Array.isArray(t) ? t.some(typeOk) : typeOk(t))) { out.push(`${at}: ${Array.isArray(t) ? t.join('|') : t}이어야 함`); return out; }
  if (schema.enum && !schema.enum.some((x) => x === value)) out.push(`${at}: ${schema.enum.join('|')} 중 하나`);
  if (typeof value === 'string') {
    if (schema.minLength !== undefined && value.length < schema.minLength) out.push(`${at}: ${schema.minLength}자 이상`);
    if (schema.maxLength !== undefined && value.length > schema.maxLength) out.push(`${at}: ${schema.maxLength}자까지`);
    if (schema.pattern && !new RegExp(schema.pattern).test(value)) out.push(`${at}: 꼴 ${schema.pattern}`);
  }
  if (typeof value === 'number') {
    if (schema.minimum !== undefined && value < schema.minimum) out.push(`${at}: ${schema.minimum} 이상`);
    if (schema.maximum !== undefined && value > schema.maximum) out.push(`${at}: ${schema.maximum} 이하`);
  }
  if (Array.isArray(value)) {
    if (schema.minItems !== undefined && value.length < schema.minItems) out.push(`${at}: ${schema.minItems}개 이상`);
    if (schema.maxItems !== undefined && value.length > schema.maxItems) out.push(`${at}: ${schema.maxItems}개까지`);
    if (schema.items && typeof schema.items === 'object') for (let i = 0; i < value.length && out.length < 20; i++) validate(schema.items, value[i], `${at}[${i}]`, out, depth + 1);
  }
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    for (const k of schema.required || []) if (!Object.prototype.hasOwnProperty.call(value, k)) out.push(`${at}.${k}: 필요`);
    const props = schema.properties || {};
    for (const [k, v] of Object.entries(value)) {
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') { out.push(`${at}.${k}: 허락 안 된 이름`); continue; }
      if (props[k]) validate(props[k], v, `${at}.${k}`, out, depth + 1);
      else if (schema.additionalProperties === false) out.push(`${at}.${k}: 모르는 칸`);
    }
  }
  return out;
}

/** CallResult 만들기 */
const ok = (callId, route, data, extra = {}) => ({ status: 'ok', callId, route, ...(data !== undefined ? { data } : {}), ...extra });
const rejected = (callId, route, code, detail, extra = {}) => ({ status: 'rejected', callId, route, error: { code, detail: String(detail).slice(0, 2000), retryable: false }, ...extra });
const failed = (callId, route, code, detail, retryable = false, extra = {}) => ({ status: 'failed', callId, route, error: { code, detail: String(detail).slice(0, 2000), retryable }, ...extra });
const unknown = (callId, route, detail, extra = {}) => ({ status: 'unknown', callId, route, error: { code: CODES.TOOL_ERROR, detail: String(detail).slice(0, 2000), retryable: false }, ...extra });

/** 기존 MCP 답({text,isError})을 구조화 결과로(글이 JSON이면 data에 · 글은 text에 그대로 — 호환) */
function fromLegacy(callId, route, r) {
  const text = String((r && r.text) ?? '');
  let data; try { data = JSON.parse(text); } catch { data = undefined; }
  if (r && r.isError && r.unknown) return unknown(callId, route, text, { text }); // CM-04: 쓰기를 보냈는데 답이 없음(허브 시간 넘음) — 실패가 아니라 모름(readback)
  if (r && r.isError) return failed(callId, route, CODES.TOOL_ERROR, text, false, { text, ...(data !== undefined ? { data } : {}) });
  return ok(callId, route, data, { text });
}

/** 입력 요약·해시(기록용 — 인자 전문·비밀은 기록에 안 남김) */
function argDigest(args) {
  const s = JSON.stringify(args ?? null) ?? 'null';
  return { bytes: Buffer.byteLength(s), sha256: require('node:crypto').createHash('sha256').update(s).digest('hex').slice(0, 16), keys: args && typeof args === 'object' ? Object.keys(args).slice(0, 12) : [] };
}

module.exports = { VERSION, EFFECTS, ROUTES, APPS, ROLLBACKS, THREADS, STATUSES, RUN_STATES, DEFAULT_RUN_LIMITS, CODES, ID_RE, capabilityErrors, validate, ok, rejected, failed, unknown, fromLegacy, argDigest };
