'use strict';
/**
 * CODE-MODE-HYBRID-01 CM-01 — Capability 등록부(설계 3절 Registry). 안정 id·버전·앱·schema·effect·route·소유권·rollback·thread·한도·출처.
 *
 * 허락 = **등록 정책 ∩ 실제 연결**: `connected(av)`는 cm-policy `toolList(av)`(지금 붙은 프로그램에서 직접 MCP 길이 AI에게 보이는 도구 — 같은 함수)의
 * 도구 중 여기 등록된 것만 돌려준다. 서버가 광고한 schema·설명은 **데이터**일 뿐 권한 근거가 아니다(권한은 cm-policy checkCall).
 * 등록: 앱 정본(BUILTIN · FAMILIES)과 `register(cap)`(앱이 검토한 것만 — 모양 검사 capabilityErrors 통과).
 * 직접 MCP 도구 이름(tool)과 capability id는 1:1 — broker의 mcp route는 그 이름으로 직접 길과 같은 함수를 부른다.
 */
const { VERSION, capabilityErrors, ID_RE } = require('./cm-contract.cjs');
const { toolList, READ_PREFIX } = require('./cm-policy.cjs');
const { PD_TOOLS } = require('./ai-mcp-pd.cjs');

const ANY = Object.freeze({ type: 'object' });
const TEXT_OUT = Object.freeze({ type: ['object', 'array', 'string', 'number', 'null'] });
const L = (timeoutMs, maxBytes = 100000) => ({ timeoutMs, maxBytes });
const cap = (o) => Object.freeze({ version: '1.0.0', inputSchema: ANY, outputSchema: TEXT_OUT, routes: ['mcp'], thread: 'app-main', limits: L(60000), provenance: 'builtin', ...o });

/** 고정 capability(도구 이름이 정해진 것). inputSchema는 직접 길 도구와 같은 모양 — 첫 그물(권한은 정책) */
const BUILTIN = Object.freeze([
  cap({ id: 'blender.scene.inspect', tool: 'blender_get_scene_info', app: 'blender', effect: 'read', ownership: 'blender:own-scene-copy', rollback: 'none', limits: L(140000), inputSchema: { type: 'object', properties: {} }, description: '앱 안 Blender 장면(앱 관리 사본) 전체 정보' }),
  cap({ id: 'blender.object.inspect', tool: 'blender_get_object_info', app: 'blender', effect: 'read', ownership: 'blender:own-scene-copy', rollback: 'none', limits: L(140000), inputSchema: { type: 'object', properties: { name: { type: 'string', maxLength: 256 } }, required: ['name'] }, description: '앱 안 Blender 물체 하나' }),
  cap({ id: 'blender.code.execute', tool: 'blender_execute_code', app: 'blender', effect: 'write-owned', ownership: 'blender:own-scene-copy', rollback: 'snapshot', limits: L(140000), inputSchema: { type: 'object', properties: { code: { type: 'string', maxLength: 200000 } }, required: ['code'] }, description: '앱 안 Blender bpy 실행(사이드카 코드 검사·제한 builtins · 실행 전 장면 기록)' }),
  cap({ id: 'app.work.read', tool: 'app_read_work', app: 'app', effect: 'read', ownership: 'app:work', rollback: 'none', inputSchema: { type: 'object', properties: {} }, description: '앱 안 작품(노드·포트·연결·값·시퀀서) 읽기' }),
  cap({ id: 'app.work.apply', tool: 'app_apply_steps', app: 'app', effect: 'write-owned', ownership: 'app:work-tx', rollback: 'inverse', inputSchema: { type: 'object', properties: { steps: { type: 'array', minItems: 1, maxItems: 64, items: { type: 'object' } } }, required: ['steps'] }, description: '작품에 단계 넣기(화면 같은 검사 · 실행 취소 한 칸)' }),
  cap({ id: 'app.recipe.apply', tool: 'app_recipe', app: 'app', effect: 'write-owned', ownership: 'app:work-tx', rollback: 'inverse', inputSchema: { type: 'object', properties: { name: { type: 'string' }, law: { type: 'string', maxLength: 2000 }, voice: { type: 'string', maxLength: 2000 }, picture: { type: 'string', maxLength: 2000 } }, required: ['name'] }, description: '검사된 시작 조각 하나(실행 취소 한 칸)' }),
  cap({ id: 'app.music.apply', tool: 'app_music', app: 'app', effect: 'write-owned', ownership: 'app:work-tx', rollback: 'inverse', inputSchema: { type: 'object', properties: { ops: { type: 'array', minItems: 1, maxItems: 64, items: { type: 'object' } } }, required: ['ops'] }, description: '시퀀서 연산 묶음(실행 취소 한 칸)' }),
  cap({ id: 'max.object.add', tool: 'max_add_max_object', app: 'max', effect: 'write-owned', ownership: 'max:cwai_-varname', rollback: 'inverse', description: 'Max 물체 더하기(varname cwai_ · float 인자 보존)' }),
  cap({ id: 'max.object.connect', tool: 'max_connect_max_objects', app: 'max', effect: 'write-owned', ownership: 'max:cwai_-varname', rollback: 'inverse', description: 'Max 잇기(한쪽은 이번에 더한 것)' }),
  cap({ id: 'max.object.set_number', tool: 'max_set_number', app: 'max', effect: 'write-owned', ownership: 'max:cwai_-varname', rollback: 'inverse', description: 'Max 값(이번에 더한 물체만 · 되돌리기 = 물체째 지움)' }),
  cap({ id: 'max.object.set_message_text', tool: 'max_set_message_text', app: 'max', effect: 'write-owned', ownership: 'max:cwai_-varname', rollback: 'inverse', description: 'Max 메시지 글(이번에 더한 물체만)' }),
  cap({ id: 'max.object.set_attribute', tool: 'max_set_object_attribute', app: 'max', effect: 'write-owned', ownership: 'max:cwai_-varname', rollback: 'inverse', description: 'Max 속성(이번에 더한 물체만)' }),
  cap({ id: 'max.object.remove', tool: 'max_remove_max_object', app: 'max', effect: 'write-owned', ownership: 'max:cwai_-varname', rollback: 'inverse', description: 'Max 지우기(이번에 더한 것만)' }),
  cap({ id: 'max.signal.check', tool: 'max_check_signal_safety', app: 'max', effect: 'read', ownership: 'max:patch', rollback: 'none', description: 'Max 신호 안전 검사' }),
  cap({ id: 'td.network.build', tool: 'td_build', app: 'td', effect: 'write-owned', ownership: 'td:/cw_ai', rollback: 'inverse', limits: L(120000), inputSchema: { type: 'object', properties: { nodes: { type: 'array' }, connect: { type: 'array' } }, required: ['nodes'] }, description: 'TD /cw_ai 안 선언형 짓기(앱이 검토한 틀 코드)' }),
  cap({ id: 'pd.canvas.read', tool: 'pd_read_canvas', app: 'pd', effect: 'read', ownership: 'pd:track', rollback: 'none', inputSchema: { type: 'object', properties: {} }, description: '앱 안 Pd 캔버스 다시 읽기' }),
  cap({ id: 'pd.patch.apply', tool: 'pd_apply', app: 'pd', effect: 'write-owned', ownership: 'pd:track-tx', rollback: 'snapshot', routes: ['mcp', 'native'], inputSchema: { type: 'object', properties: { ops: { type: 'array', minItems: 1, maxItems: 20000 }, dryRun: { type: 'boolean' }, spec: { type: 'object' } }, required: ['ops'] }, description: 'patch-control 거래(사전 검사 → 적용 → 전후 비교 → 실패 시 안 넣음/복원)' }),
  cap({ id: 'pd.patch.code', tool: 'pd_run_code', app: 'pd', effect: 'write-owned', ownership: 'pd:track-tx', rollback: 'snapshot', routes: ['mcp', 'native'], inputSchema: { type: 'object', properties: { code: { type: 'string', maxLength: 200000 }, dryRun: { type: 'boolean' }, spec: { type: 'object' } }, required: ['code'] }, description: 'Pd Code Mode(격리 프로세스 → 연산 목록 → 같은 거래)' }),
]);

const PD_READ = new Set(['pd_init', 'pd_get_state', 'pd_resync_index']);
const PD_SIDE = new Set(['pd_send_message', 'pd_set_dsp']);
/** 이름 무리(서버마다 도구가 다른 것) — 도구 이름 → capability(없으면 null). 읽기만 자동, 쓰기는 BUILTIN에 이름으로만 */
function familyCap(tool, def = {}) {
  let m;
  if ((m = /^max_(.+)$/.exec(tool)) && READ_PREFIX.test(m[1])) return mk(`max.mcp.${m[1]}`, tool, 'max', 'read', 'max:patch', 'none', def, '설치 maxmsp-mcp 읽기');
  if ((m = /^td_(.+)$/.exec(tool)) && READ_PREFIX.test(m[1])) return mk(`td.mcp.${m[1]}`, tool, 'td', 'read', 'td:project', 'none', def, '설치 TDMCP 읽기');
  if (PD_TOOLS.has(tool)) {
    const eff = PD_READ.has(tool) ? 'read' : PD_SIDE.has(tool) ? 'external-side-effect' : 'write-owned';
    return mk(`pd.mcp.${tool.slice(3)}`, tool, 'pd', eff, 'pd:track', eff === 'write-owned' ? 'snapshot' : 'none', def, '앱 안 Pd(jfboisvenue 이름)');
  }
  return null;
}
function mk(id, tool, app, effect, ownership, rollback, def, what) {
  id = id.toLowerCase();
  if (!ID_RE.test(id)) return null;
  // 서버가 광고한 schema는 모양 안내로만(권한 아님) — 객체가 아니면 버림
  const s = def.inputSchema && typeof def.inputSchema === 'object' && !Array.isArray(def.inputSchema) ? def.inputSchema : ANY;
  return Object.freeze({ id, version: '1.0.0', tool, app, effect, ownership, rollback, routes: ['mcp'], thread: 'app-main', limits: L(60000), inputSchema: s, outputSchema: TEXT_OUT, description: `${what}: ${tool}`, provenance: 'family' });
}

/** CM-04: 앱 'cw' 밖 연결 이름(정본 — 늘릴 때 여기). policy 'server'(그 서버 자신의 검사)는 via가 있을 때만 — 'cw' 도구가 공통 정책을 건너뛰지 못하게 */
const VIAS = new Set(['pdEngine']);
function viaErrors(c) {
  const e = [];
  if (c && c.via !== undefined && !VIAS.has(c.via)) e.push(`via: ${[...VIAS].join('|')}`);
  if (c && c.policy !== undefined && !(c.policy === 'server' && c.via !== undefined)) e.push("policy 'server'는 via(앱 'cw' 밖 연결)가 있을 때만");
  return e;
}

function createRegistry({ builtin = BUILTIN } = {}) {
  const byId = new Map(); const byTool = new Map();
  const add = (c) => { byId.set(c.id, c); byTool.set(c.tool, c); };
  for (const c of builtin) { const e = [...capabilityErrors(c), ...viaErrors(c)]; if (e.length) throw new Error(`BUILTIN ${c.id}: ${e.join(' · ')}`); add(c); }
  /** 앱이 검토한 capability 하나 더함(동적 등록은 앱 정본만 — 설계 3절). 답 { ok } | { ok:false, errors } */
  function register(c) {
    const errors = [...capabilityErrors(c), ...viaErrors(c)];
    if (byId.has(c && c.id)) errors.push(`이미 있는 id: ${c.id}`);
    if (c && byTool.has(c.tool)) errors.push(`이미 다른 capability가 쓰는 도구: ${c.tool}`);
    if (errors.length) return { ok: false, errors };
    add(Object.freeze({ provenance: 'app', ...c })); return { ok: true };
  }
  /** 도구 이름 → capability(등록 · 무리) */
  const forTool = (tool, def) => byTool.get(tool) || familyCap(tool, def);
  /** 지금 쓸 수 있는 것 = 등록 ∩ 실제 연결(toolList(av)) */
  function connected(av) {
    const out = [];
    for (const t of toolList(av || {})) { const c = forTool(t.name, t); if (c) out.push(c); }
    // CM-04: 앱 'cw' 길이 아닌 연결(c.via — 예: 따로 도는 Pd 엔진 pdEngine)은 등록 ∩ 그 연결이 실제로 가진 도구 목록
    for (const c of byId.values()) if (c.via && av && av[c.via] && av[c.via].ok && Array.isArray(av[c.via].tools) && av[c.via].tools.includes(c.tool)) out.push(c);
    return out;
  }
  /** 등록된(연결 무관) id → capability · 무리 이름은 id에서 도구 이름을 되짚음 */
  function get(id) {
    if (byId.has(id)) return byId.get(id);
    let m;
    if ((m = /^max\.mcp\.(.+)$/.exec(id))) return familyCap(`max_${m[1]}`);
    if ((m = /^td\.mcp\.(.+)$/.exec(id))) return familyCap(`td_${m[1]}`);
    if ((m = /^pd\.mcp\.(.+)$/.exec(id))) return familyCap(`pd_${m[1]}`);
    return null;
  }
  const brief = (c) => ({ id: c.id, app: c.app, effect: c.effect, description: c.description });
  /** search(query, {app, effect, limit}) — 등록 ∩ 연결만, 짧은 설명만 */
  function search(av, query = '', { app, effect, limit = 20, only } = {}) {
    const q = String(query || '').toLowerCase().split(/\s+/).filter(Boolean);
    return connected(av).filter((c) => (!app || c.app === app) && (!effect || c.effect === effect) && (!only || only.has(c.id))
      && q.every((w) => `${c.id} ${c.description} ${c.tool}`.toLowerCase().includes(w))).slice(0, Math.max(1, Math.min(200, limit | 0 || 20))).map(brief);
  }
  /** describe(ids) — 공개 칸(도구 이름·출처 포함, 비밀 없음) · 연결 안 된 것은 빠짐 */
  function describe(av, ids = [], only) {
    const now = new Map(connected(av).map((c) => [c.id, c]));
    return (Array.isArray(ids) ? ids : [ids]).slice(0, 50).map((id) => now.get(id)).filter((c) => c && (!only || only.has(c.id)))
      .map((c) => ({ ...c, contractVersion: VERSION }));
  }
  return { register, get, forTool, connected, search, describe, ids: () => [...byId.keys()] };
}

module.exports = { createRegistry, BUILTIN, familyCap, VIAS };
