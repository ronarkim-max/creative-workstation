'use strict';
/**
 * CODE-MODE-OPTIMIZATION-01 3절 — **Adaptive Capability Context**(로컬 · 모델 호출 0).
 * 정본(사용자 원문): docs/working/CODE_MODE_OPTIMIZATION_20261125.md 3절 · 계약: desktop/cm-context-contract.cjs(CONTEXT_VERSION).
 *
 * 무엇: 사용자 요청 글 + 프로젝트 상태 + 고른 앱 + **실제 연결 상태(av)·이 run 허락·이 부름에 열린 실행 길**을 보고
 *       이 작업에 필요한 capability만 골라(id·필수 인자·반환 꼴·예시·부작용·제약·탈 길·왜) 짧은 안내 글로 만든다 — AI가 cm_search/cm_describe를
 *       먼저 여러 번 부르지 않아도 되게(첫 실모델 판 원인 1: 발견 비용). 보통 1,500 근사 토큰 안, 필요한 정보는 깎지 않음(넘으면 overBudget).
 * 지키는 것:
 *   - 추천 = 등록 ∩ 연결 ∩ 이 run 허락 ∩ 열린 길. MCP 전용 길에서 native 전용 capability 추천 0 · 허락 밖 추천 0(B01-B 원인: 고정 설명이
 *     native 전용 blender.object.set_transform을 권해 broker가 capability-not-allowed로 거절) → 못 쓰는 것은 이유 + 실제로 쓸 수 있는 대체 경로.
 *   - 추천 ≠ 권한: 판정은 broker 그대로. 추천 안 한 것도 capabilities.search/describe·tools.call로 그대로(전체 접근 제한 없음).
 *   - 검색(searchCaps · matchCaps): 한국어·영어·전문용어·동의어 사전 · 빈 결과면 실제로 쓸 수 있는 관련 기능 + 대체 경로.
 *     cm-registry·cm-write의 search가 같은 matchCaps를 써서 cm_search·Code Mode 안 capabilities.search 결과가 좋아짐(표면·범위 그대로).
 * 디스크·네트워크·모델 없음. 순수 함수(같은 입력이면 같은 답).
 */
const CC = require('./cm-context-contract.cjs');

// ── 동의어 사전(개념 무리) — 한 낱말이 무리 하나를 부르면 그 무리의 모든 낱말로 capability를 찾음 ──
// 늘릴 때 여기만. 1글자 한글 어간은 넣지 않음(오탐). ASCII 3자 이하는 낱말 경계로만 맞춤.
const CONCEPTS = Object.freeze({
  transform: ['위치', '이동', '옮기', '옮겨', '움직', '좌표', '올려', '올리', '내려', '높이', '회전', '돌려', '크기', '스케일', 'location', 'position', 'move', 'translate', 'transform', 'set_transform', 'rotation', 'rotate', 'rotation_euler', 'scale', 'offset'],
  material: ['재질', '머티리얼', '매터리얼', '질감', '셰이더', '쉐이더', '텍스처', 'material', 'materials', 'shader', 'texture', 'bsdf'],
  node: ['노드', '그래프', '네트워크', '연산자', 'node', 'nodes', 'graph', 'network', 'operator'],
  audio: ['소리', '음향', '오디오', '사운드', '합성', '신스', '음색', '퓨어데이터', 'audio', 'sound', 'synth', 'synthesis', 'dsp', 'pd', 'puredata', 'max', 'msp', 'osc~', 'dac~'],
  patch: ['패치', '패처', '상자', 'patch', 'patcher', 'canvas', 'box'],
  object: ['물체', '오브젝트', '객체', '메쉬', '큐브', 'object', 'objects', 'mesh', 'cube'],
  scene: ['장면', '씬', 'scene'],
  read: ['읽기', '읽어', '조회', '확인', '보기', '봐줘', '상태', '정보', '알려', '얼마', 'read', 'get', 'inspect', 'info', 'state', 'show', 'list', 'query', 'what'],
  measure: ['측정', '치수', '부피', '길이', '거리', 'measure', 'measurement', 'dimension', 'dimensions', 'bounds', 'volume'],
  code: ['코드', '스크립트', '파이썬', '배치', '일괄', '한번에', 'code', 'script', 'python', 'bpy', 'execute', 'batch', 'run_code'],
  create: ['만들', '만들어', '생성', '추가', '더해', '짓기', '지어', '빌드', '새로', 'create', 'add', 'new', 'build', 'make', 'generate', 'spawn'],
  connect: ['연결', '이어', '잇기', '잇고', '배선', 'connect', 'link', 'wire', 'route'],
  value: ['값', '파라미터', '매개변수', '설정', '바꿔', '바꾸', '변경', 'value', 'param', 'parameter', 'set', 'change', 'number', 'set_number', 'set_value'],
  remove: ['지워', '지우', '삭제', '없애', 'remove', 'delete', 'clear'],
  signal: ['신호', '레벨', '안전', 'signal', 'level', 'safety', 'clip'],
  visual: ['영상', '비주얼', '화면', '시각', '시각화', '터치디자이너', 'visual', 'video', 'touchdesigner', 'td', 'top', 'chop', 'glsl', 'render'],
  music: ['음악', '시퀀서', '멜로디', '박자', '노트', 'music', 'sequencer', 'melody', 'beat', 'notes'],
  work: ['작품', '레나트', 'renat', 'work', 'timeline', '타임라인'],
  check: ['검사', '검증', 'check', 'verify', 'render_check', 'validate'],
  recipe: ['레시피', '조각', 'recipe', 'starter'],
  port: ['이식', '옮기', '옮겨', '변환', '포팅', 'maxpat', 'port', 'porting', 'convert', 'translate'], // AI-EXT-01: Max 패치 → Pd(pd.engine.port_preview·port_apply)
});
/** 앱 알아보기(요청 글 → 앱). 여러 낱말은 원문 포함으로 */
const APP_WORDS = Object.freeze({
  blender: ['블렌더', 'blender', 'bpy', '3d', '메쉬', 'mesh'],
  td: ['터치디자이너', '터치 디자이너', 'touchdesigner', 'td', 'tdmcp', 'chop', 'glsl'],
  max: ['맥스', 'max', 'msp', 'maxmsp', '패처', 'patcher'],
  pd: ['퓨어데이터', '퓨어 데이터', 'pure data', 'puredata', 'pd'],
  app: ['작품', '그래프', '타임라인', 'timeline', '시퀀서', 'sequencer'], // 'Renat Table'(제품 이름)은 앱 고르기가 아님
});
const STOP = new Set(['please', 'the', 'a', 'an', 'to', 'of', 'and', 'in', 'on', 'for', 'by', 'it', 'its', 'with', 'from', 'then', 'that', 'this', 'is', 'be', 'me', 'my', 'all',
  '해줘', '해', '주세요', '줘', '좀', '그리고', '하고', '만큼', '다음', '해서', '하기', '하는', '거', '것']);
const PARTICLE = /(으로|에서|에게|까지|부터|을|를|이|가|은|는|에|의|로|와|과|도|만)$/;

const lower = (s) => String(s ?? '').toLowerCase();
/** 글 → 낱말(소문자 · 조사 떼기 · 군말 빼기) */
function tokenize(text) {
  const out = [];
  for (let w of lower(text).split(/[^\p{L}\p{N}_~.]+/u)) {
    w = w.replace(/^\.+|\.+$/g, '');
    if (!w || STOP.has(w)) continue;
    if (/[가-힣]/.test(w) && w.length > 2) { const s = w.replace(PARTICLE, ''); if (s.length >= 2) w = s; }
    if (!STOP.has(w)) out.push(w);
  }
  return out;
}
const asciiShort = (w) => /^[a-z0-9_~.]{1,3}$/.test(w);
const has = (hay, w) => (asciiShort(w) ? new RegExp(`(^|[^a-z0-9])${w.replace(/[.~]/g, '\\$&')}([^a-z0-9]|$)`).test(hay) : hay.includes(w));
/** 낱말 하나가 부르는 개념 무리 이름들 */
function conceptsOf(term) {
  const out = [];
  for (const [k, ws] of Object.entries(CONCEPTS)) if (ws.some((w) => term === w || (w.length >= 2 && !asciiShort(w) && term.includes(w)))) out.push(k);
  return out;
}
/** 질의 → [{ term, words: 그 낱말로 찾을 모든 글(동의어 펼침) }] */
function expandQuery(query) {
  return tokenize(query).map((term) => { const cs = conceptsOf(term); return { term, concepts: cs, words: [...new Set([term, ...cs.flatMap((c) => CONCEPTS[c])])] }; });
}
const hayOf = (c) => lower(`${c.id} ${c.tool || ''} ${c.description || ''} ${c.app}`);
/** capability가 질의 낱말 하나를 맞추나 */
const hits = (hay, q) => q.words.some((w) => has(hay, w));

/**
 * 순위 매긴 검색(동의어 펼친 AND → 없으면 부분 일치 OR). 빈 질의 = 전부(예전과 같음).
 * @returns {{ caps: object[], mode: 'all'|'exact'|'partial'|'none', terms: string[] }}
 */
function matchCaps(caps, query) {
  const qs = expandQuery(query);
  if (!qs.length) return { caps: caps.slice(), mode: 'all', terms: [] };
  const scored = caps.map((c, i) => { const h = hayOf(c); const n = qs.filter((q) => hits(h, q)).length; const lit = qs.filter((q) => h.includes(q.term)).length; return { c, i, n, lit }; });
  const all = scored.filter((s) => s.n === qs.length).sort((a, b) => b.lit - a.lit || a.i - b.i);
  if (all.length) return { caps: all.map((s) => s.c), mode: 'exact', terms: qs.map((q) => q.term) };
  const part = scored.filter((s) => s.n > 0).sort((a, b) => b.n - a.n || b.lit - a.lit || a.i - b.i);
  return { caps: part.map((s) => s.c), mode: part.length ? 'partial' : 'none', terms: qs.map((q) => q.term) };
}

// ── 대체 경로 표(정본 — 못 쓰는 capability → 같은 일을 하는 다른 길). 실제로 이 부름에서 쓸 수 있을 때만 내보냄 ──
const ALT = Object.freeze({
  'blender.object.set_transform': [{ use: 'blender.batch.set_transform', how: 'tools.call("blender.batch.set_transform", { items: [{ object: "Cube", channel: "location", value: [0, 0, 1.5] }] }) — typed, one or many objects in one bpy run' }, { use: 'blender.batch.exec', how: 'tools.call("blender.batch.exec", { code: "o = bpy.context.scene.objects[\'Cube\']\no.location.z = 1.5\nprint(tuple(o.location))" }) — one bpy run inside Blender' }, { use: 'blender.code.execute', how: 'tools.call("blender.code.execute", { code: "o = bpy.data.objects[\'Cube\']\\no.location.z = 1.5\\nprint(tuple(o.location))" }) — one bpy run (sidecar code check · snapshot)' }, { use: 'blender_execute_code', tool: true, how: 'direct MCP tool blender_execute_code with the same bpy code' }],
  'blender.code.execute': [{ use: 'blender.object.set_transform', how: 'tools.call("blender.object.set_transform", { object, channel: "location"|"rotation_euler"|"scale", value: [x, y, z] }) — typed write, one object' }, { use: 'blender_execute_code', tool: true, how: 'direct MCP tool blender_execute_code' }],
  'app.graph.add_node': [{ use: 'app.work.apply', how: 'tools.call("app.work.apply", { steps: [{ add: kind, as }] })' }, { use: 'app_apply_steps', tool: true, how: 'direct MCP tool app_apply_steps' }],
  'app.graph.set_value': [{ use: 'app.work.apply', how: 'tools.call("app.work.apply", { steps: [{ set: { node, param, value } }] })' }, { use: 'app_apply_steps', tool: true, how: 'direct MCP tool app_apply_steps' }],
  'app.graph.connect': [{ use: 'app.work.apply', how: 'tools.call("app.work.apply", { steps: [{ connect: { from, to } }] })' }, { use: 'app_apply_steps', tool: true, how: 'direct MCP tool app_apply_steps' }],
  'app.graph.read': [{ use: 'app.work.read', how: 'tools.call("app.work.read", {})' }, { use: 'app_read_work', tool: true, how: 'direct MCP tool app_read_work' }],
  'app.work.apply': [{ use: 'app.graph.add_node', how: 'typed candidate writes app.graph.add_node / set_value / connect' }],
  'pd.patch.apply': [{ use: 'pd.engine.apply', how: 'the separate Pd engine transaction' }, { use: 'pd_apply', tool: true, how: 'direct MCP tool pd_apply' }],
  'pd.patch.code': [{ use: 'pd.patch.apply', how: 'ops list as one checked transaction' }, { use: 'pd_run_code', tool: true, how: 'direct MCP tool pd_run_code' }],
});
/** 앱마다 "한 프로그램 안에서 한 번에" 길(in-app-batch에 꼭 넣음) — 5절: 반복은 그 프로그램 안에서 */
const BATCH = Object.freeze({ blender: ['blender.batch.exec', 'blender.batch.set_transform', 'blender.code.execute'], pd: ['pd.patch.apply', 'pd.patch.code', 'pd.engine.apply'], td: ['td.network.build'], app: ['app.work.apply', 'app.graph.add_node'] });
/** 알려진 반환 꼴(모르면 effect로 일반 글 — 지어내지 않음) */
const RETURNS = Object.freeze({
  'blender.scene.inspect': 'data = Blender scene info JSON (objects[] with name …); big answers come back as an artifact handle → artifacts.read',
  'blender.object.inspect': 'data = one object JSON (name, type, location …)',
  'blender.object.set_transform': 'data/text = {object, channel, before[3], after[3]} · run state preview (a person adopts)',
  'blender.code.execute': 'data/text = what your bpy code printed (print(repr(...)) to return values)',
  'blender.batch.exec': 'data/text = what your bpy code printed · part of this run\'s rollback (candidate)',
  'blender.batch.set_transform': 'data = counts only (no object list) · nothing changes if any object is missing · one record = one undo',
  'app.graph.read': 'data = work graph (nodes, ports, links, values) + this run\'s staged steps',
  'app.work.read': 'text = work graph summary (nodes, ports, links, values, sequencer)',
});

/** 인자 꼴 한 줄 */
function argBrief(s) {
  if (!s || typeof s !== 'object') return 'any';
  if (Array.isArray(s.enum)) return `enum ${s.enum.join('|')}`;
  const t = Array.isArray(s.type) ? s.type.join('|') : s.type || 'any';
  if (t === 'string') return `string${s.maxLength ? `≤${s.maxLength}` : ''}${s.pattern ? ` /${s.pattern}/` : ''}`;
  if (t === 'array') { const n = s.minItems === s.maxItems && s.minItems ? `[${s.minItems}]` : s.maxItems ? `[≤${s.maxItems}]` : '[]'; return `${s.items && s.items.type ? s.items.type : 'any'}${n}`; }
  if (t === 'number' || t === 'integer') return t;
  return t;
}
const PH = { string: '"…"', number: '0', integer: '0', boolean: 'false', array: '[]', object: '{}' };
function exampleOf(c) {
  if (c.example) return String(c.example);
  const p = (c.inputSchema && c.inputSchema.properties) || {};
  const req = (c.inputSchema && c.inputSchema.required) || [];
  const a = req.map((k) => `${k}: ${Array.isArray(p[k] && p[k].enum) ? JSON.stringify(p[k].enum[0]) : PH[p[k] && p[k].type] || 'null'}`).join(', ');
  return `await tools.call(${JSON.stringify(c.id)}, {${a ? ` ${a} ` : ''}})`;
}
function sideOf(c) {
  if (c.effect === 'read') return 'none (read)';
  const rb = { snapshot: 'undo = snapshot taken before the write', inverse: 'undo = inverse ops', 'copy-only': 'staged copy only (discard = gone)', none: 'no rollback' }[c.rollback] || c.rollback;
  return `${c.effect === 'external-side-effect' ? 'external side effect' : 'writes only'} ${c.ownership} · ${rb}`;
}
function constraintsOf(c, codeMode) {
  const k = [];
  if (c.effect !== 'read' && codeMode) k.push('inside cm_execute writes are a CANDIDATE until a person adopts (you cannot adopt)');
  if (c.app === 'td') k.push('no arbitrary Python in TouchDesigner — declarative td_build inside /cw_ai only (its last TOP, or show, is wired to the app result screen)');
  if (/^max\./.test(c.id) && c.effect !== 'read') k.push('only objects added in this run (varname cwai_)');
  if (c.id === 'blender.batch.set_transform') k.push('≤1000 items · generated bpy ≤60KB');
  if (c.id === 'blender.code.execute' || c.id === 'blender.batch.exec') k.push('sidecar code check (restricted builtins, no os/files/network); app-managed scene copy');
  if (c.limits && c.limits.timeoutMs) k.push(`timeout ${Math.round(c.limits.timeoutMs / 1000)}s`);
  return k;
}

// ── 요청 글 → 작업 꼴(TaskShape) ──
const RX = {
  realtime: /실시간|프레임마다|매\s*프레임|샘플마다|real[- ]?time|per[- ]frame|every frame|per[- ]sample|audio callback/i,
  experiment: /후보|변형|변주|실험|시드|분기|variations?\b|variants?\b|candidates?\b|experiments?\b|\bseeds?\b|\bbranch(es)?\b|\bexplore/i,
  conditional: /만약|이면|라면|에 따라|결과를 보고|될 때까지|확인하고|측정해서|\bif\b|unless|until|depending|based on|when .* then/i,
  loop: /모든|모두|각각|각 |반복|여러|every|each|all\b|loop|repeat|for each/i,
  cross: /→|->|보내|전달|넘겨|연결해서|매핑|map(ping)? (to|into)|send .* to|feed .* into|drive/i,
};
function appsIn(text) {
  const t = lower(text); const toks = new Set(tokenize(text));
  return Object.entries(APP_WORDS).filter(([, ws]) => ws.some((w) => (w.includes(' ') ? t.includes(w) : asciiShort(w) ? toks.has(w) : t.includes(w)))).map(([a]) => a);
}
/** @returns {import('./cm-context-contract.cjs').TaskShape} */
function analyzeTask(request, { apps: picked } = {}) {
  const text = String(request || '');
  const bare = text.replace(/"[^"\n]{0,80}"|'[^'\n]{0,80}'|“[^”\n]{0,80}”/g, ' '); // 이름(“Branches” 같은)은 작업 꼴 판단에서 뺌
  const qs = expandQuery(text);
  const cs = new Set(qs.flatMap((q) => q.concepts));
  const named = appsIn(text);
  const apps = [...new Set([...named, ...(Array.isArray(picked) && picked.length && !named.length ? picked : [])])];
  const n = /(\d{2,6})\s*(?:[\p{L}_-]+\s+){0,2}?(개|objects?|cubes?|meshes|nodes?|boxes|items|copies|variants?|번|회)/iu.exec(bare);
  const bulk = n ? Number(n[1]) : 0;
  const write = ['create', 'connect', 'remove'].some((k) => cs.has(k)) || /바꿔|바꾸|고쳐|올려|올리|내려|옮기|옮겨|움직|돌려|넣어|설정|변경|지정|\b(set|make|change|raise|lower|move|rotate|scale|assign|apply|update|rename|give)\b/i.test(bare);
  const shape = { apps, terms: qs.map((q) => q.term).slice(0, 40), realtime: RX.realtime.test(bare), experiment: RX.experiment.test(bare), conditional: RX.conditional.test(bare), loop: RX.loop.test(bare) || bulk > 1, crossApp: named.length > 1 || (named.length >= 1 && RX.cross.test(bare) && cs.has('audio') && (cs.has('visual') || named.includes('blender'))), write, ...(bulk ? { bulk } : {}) };
  const kind = !text.trim() ? 'unknown' : shape.realtime ? 'realtime' : shape.experiment ? 'experiment' : shape.crossApp ? 'cross-app' : shape.conditional ? 'conditional'
    : shape.loop ? 'in-app-batch' : write ? 'single-write' : qs.length ? 'single-read' : 'unknown';
  return Object.freeze({ kind, ...shape });
}

// ── 실제 쓸 수 있나(연결 ∩ 허락 ∩ 열린 길) ──
const patMatch = (pats, id) => !pats || pats.some((p) => (p.endsWith('.*') ? id.startsWith(p.slice(0, -1)) : p.endsWith('*') ? id.startsWith(p.slice(0, -1)) : id === p));
function routesFn(routes, av) {
  if (typeof routes === 'function') return routes;
  const open = routes && typeof routes === 'object' ? routes : { mcp: true, native: !!(av && (av.blender || av.app)) };
  return (cap) => { const r = (cap.routes || []).find((n) => open[n]); return r || null; };
}
function modeOf(routes, conn, routeOf) {
  if (routes && typeof routes === 'object' && typeof routes !== 'function') {
    const m = !!routes.mcp, n = !!routes.native; return m && n ? 'mixed' : m ? 'mcp-only' : n ? 'native-only' : 'none';
  }
  const used = new Set(conn.map(routeOf).filter(Boolean)); return used.has('mcp') && used.has('native') ? 'mixed' : used.has('mcp') ? 'mcp-only' : used.has('native') ? 'native-only' : 'none';
}

/**
 * 계약 서명(고정): buildContext({ request, project?, apps?, av, registry, allowed?, routes?, excluded?, budget?, recommend?, directTools?, codeMode? }) → CapabilityContext
 *  - allowed: 이 run capability 무늬(createRun capabilities와 같은 꼴) · routes: { mcp, native, cli } 또는 (cap) => 탈 길|null
 *  - directTools: 모델이 직접 부를 수 있는 MCP 도구 이름(대체 경로 'tool'을 내보낼지)
 *  - codeMode: 이 부름에 cm_execute가 열려 있나(기본 true) — 안내의 '쓰기 = 후보' 제약에 쓰고 recommend(task, ctx, { codeMode })로 Router에 넘김
 */
function buildContext({ request = '', project = null, apps, av = {}, registry, allowed, routes, excluded = [], budget = CC.DEFAULT_BUDGET, recommend = null, directTools = [], codeMode = true, maxRecommend: maxIn = 6 } = {}) {
  let maxRecommend = maxIn;
  if (!registry || typeof registry.connected !== 'function') throw new TypeError('registry(connected·get)가 필요해요');
  const task = analyzeTask(request, { apps });
  const ex = new Set((excluded || []).map(String));
  const pats = Array.isArray(allowed) ? allowed.map(String) : allowed instanceof Set ? [...allowed] : null;
  const routeOf = routesFn(routes, av);
  const direct = new Set(directTools || []);
  const conn = registry.connected(av).filter((c) => !ex.has(c.app));
  const ok = (c) => patMatch(pats, c.id) && !!routeOf(c);
  const usable = conn.filter(ok);
  const usableIds = new Set(usable.map((c) => c.id));
  // 연결 상태
  const connection = {};
  for (const a of ['blender', 'td', 'max', 'pd', 'app']) {
    const v = av[a] || {}; const mine = conn.filter((c) => c.app === a);
    const isOn = !!v.ok || mine.some((c) => c.via);
    if (!isOn && !mine.length && !v.why && !(task.apps.includes(a))) continue;
    connection[a] = { connected: ex.has(a) ? false : isOn || mine.length > 0, routes: [...new Set(mine.map(routeOf).filter(Boolean))], capabilities: usable.filter((c) => c.app === a).length, ...(v.why && !v.ok ? { why: String(v.why).slice(0, 120) } : ex.has(a) ? { why: '사람이 뺀 앱' } : {}) };
  }
  // 고르기: 요청 낱말 ∩ capability(동의어) → 점수 · 작업 종류에 맞는 길 더하기
  const q = expandQuery(request);
  const score = (c) => { const h = hayOf(c); let s = q.filter((x) => hits(h, x)).length; if (task.apps.includes(c.app)) s += 1; return s; };
  if (['cross-app', 'experiment'].includes(task.kind) && maxRecommend === 6) maxRecommend = 8; // 앱마다 읽기 + 한 번에 길
  const pick = [];
  const seen = new Set();
  // 같은 일을 하는 겹치는 길은 하나만(토큰 절약 — 빠진 것도 search/describe로 그대로): batch.exec가 되면 code.execute(같은 bpy · mcp 거울)는 빼고,
  // 단일 작업에서 set_transform이 되면 batch.*는 뺌
  const redundant = (id) => (id === 'blender.code.execute' && usableIds.has('blender.batch.exec')) || (/^blender\.batch\./.test(id) && ['single-write', 'single-read'].includes(task.kind) && usableIds.has('blender.object.set_transform'));
  const add = (c, why) => { if (!c || seen.has(c.id) || pick.length >= maxRecommend || redundant(c.id)) return; seen.add(c.id); pick.push({ c, why }); };
  const ranked = usable.map((c) => ({ c, s: score(c) })).filter((x) => x.s > 0 && (!task.apps.length || task.apps.includes(x.c.app) || task.kind === 'cross-app')).sort((a, b) => b.s - a.s || (a.c.effect === 'read') - (b.c.effect === 'read'));
  const wantsWrite = task.write || ['in-app-batch', 'cross-app', 'experiment'].includes(task.kind);
  if (!wantsWrite) ranked.sort((a, b) => (a.c.effect !== 'read') - (b.c.effect !== 'read')); // 읽기 작업 = 읽기 먼저
  if (['in-app-batch', 'cross-app', 'experiment', 'conditional'].includes(task.kind)) for (const a of task.apps.length ? task.apps : [...new Set(ranked.map((x) => x.c.app))]) {
    for (const id of BATCH[a] || []) if (usableIds.has(id)) { add(usable.find((c) => c.id === id), `${task.kind}: one batch run inside ${a} (loops stay in the program)`); break; }
    if (task.kind === 'cross-app') { const r = ranked.find((x) => x.c.app === a && x.c.effect === 'read'); if (r) add(r.c, `cross-app: read ${a} (data to pass on)`); }
  }
  for (const x of ranked) { if (!wantsWrite && x.c.effect !== 'read' && pick.length) continue; add(x.c, `matches: ${q.filter((y) => hits(hayOf(x.c), y)).map((y) => y.term).slice(0, 4).join(', ') || x.c.app}`); }
  // 쓰기면 readback 읽기 하나(같은 앱) — unknown/검증용
  for (const p of pick.slice()) if (p.c.effect !== 'read') { const r = usable.find((c) => c.app === p.c.app && c.effect === 'read' && score(c) > 0) || usable.find((c) => c.app === p.c.app && c.effect === 'read'); if (r) add(r, `read back ${p.c.app} after writing`); }
  // 못 쓰는 것(요청과 맞는데) — 추천에 안 넣고 이유 + 대체
  const unavailable = [];
  const alternatives = [];
  const altFor = (id) => {
    for (const a of ALT[id] || []) {
      if (a.tool) { if (direct.has(a.use)) return { use: a.use, kind: 'tool', how: a.how }; continue; }
      if (usableIds.has(a.use)) return { use: a.use, kind: 'capability', how: a.how };
    }
    return null;
  };
  const matchedIds = new Set();
  const candidates = [];
  const known = typeof registry.ids === 'function' ? registry.ids().map((id) => registry.get(id)).filter(Boolean) : [];
  for (const c of [...conn, ...known]) if (!matchedIds.has(c.id) && !usableIds.has(c.id) && (q.length ? score(c) > (task.apps.includes(c.app) ? 1 : 0) : false) && (!task.apps.length || task.apps.includes(c.app))) { matchedIds.add(c.id); candidates.push(c); }
  const connIds = new Set(conn.map((c) => c.id));
  for (const c of candidates.slice(0, 6)) {
    const code = ex.has(c.app) ? CC.UNAVAILABLE.EXCLUDED : !connIds.has(c.id) ? CC.UNAVAILABLE.NOT_CONNECTED : !patMatch(pats, c.id) ? CC.UNAVAILABLE.NOT_ALLOWED : CC.UNAVAILABLE.ROUTE;
    const reason = code === 'not-connected' ? `${c.app} not connected now${av[c.app] && av[c.app].why ? ` (${String(av[c.app].why).slice(0, 80)})` : ''}`
      : code === 'not-allowed' ? 'not allowed in this run' : code === 'excluded' ? 'the person excluded this app'
        : `needs route ${(c.routes || []).join('|')}; this call has ${modeOf(routes, conn, routeOf)}`;
    const alternative = code === 'excluded' ? null : altFor(c.id);
    unavailable.push({ id: c.id, code, reason, alternative });
    if (alternative && !alternatives.some((a) => a.use === alternative.use)) alternatives.push(alternative);
  }
  // 못 쓰는 쓰기의 대체 capability는 추천에도(이유 = 무엇 대신) — B01-B: set_transform 대신 blender.code.execute
  for (const u of unavailable) if (u.alternative && u.alternative.kind === 'capability' && !seen.has(u.alternative.use)) { const c = usable.find((x) => x.id === u.alternative.use); if (c && pick.length >= maxRecommend) seen.delete(pick.pop().c.id); add(c, `instead of ${u.id} (${u.code})`); }
  const recommended = pick.map(({ c, why }) => hint(c, routeOf(c), why, codeMode));
  const mode = modeOf(routes, conn, routeOf);
  const base = { version: CC.CONTEXT_VERSION, task, mode, connection, recommended, unavailable, alternatives, route: null, searchStillOpen: true };
  if (typeof recommend === 'function') { try { const r = recommend(task, base, { codeMode }); if (r && !CC.routeErrors(r).length) base.route = r; } catch { /* Router 실패 = 추천 없음(경로 강제 안 함) */ } }
  let text = render(base, project);
  // 예산: 덜 맞는 뒤쪽 추천부터 예시를 줄이고, 그래도 넘으면 뒤쪽 추천을 '이름만'으로(앞 2개는 전부 유지 — 필요한 정보 희생 금지)
  for (let i = recommended.length - 1; CC.estimateTokens(text) > budget && i >= 2; i--) { recommended[i] = { ...recommended[i], example: undefined, brief: true }; text = render(base, project); }
  return Object.freeze({ ...base, tokens: CC.tokenEstimate(text, budget), text });
}

function hint(c, route, why, codeMode) {
  const s = c.inputSchema || {}; const p = s.properties || {};
  const args = {}; for (const k of Object.keys(p).slice(0, 12)) args[k] = argBrief(p[k]);
  return {
    id: c.id, tool: c.tool, app: c.app, effect: c.effect, route,
    required: Array.isArray(s.required) ? s.required.slice() : [], args,
    returns: RETURNS[c.id] || (c.effect === 'read' ? 'data = program answer (JSON or text)' : 'status ok|rejected|failed|unknown (unknown = do not resend; read back)'),
    example: exampleOf(c), sideEffects: sideOf(c), constraints: constraintsOf(c, codeMode), why,
  };
}

function render(ctx, project) {
  const L = [];
  L.push(`CAPABILITY CONTEXT (prepared locally for this request · task ${ctx.task.kind} · path ${ctx.mode}). Use these directly in cm_execute with tools.call — no cm_search/cm_describe needed for them. Everything else stays reachable with capabilities.search/describe.`);
  const conn = Object.entries(ctx.connection).map(([a, v]) => `${a} ${v.connected ? `on(${v.routes.join('+') || '-'}, ${v.capabilities})` : `off${v.why ? `: ${v.why}` : ''}`}`);
  if (conn.length) L.push(`Connected: ${conn.join(' · ')}`);
  if (project && typeof project === 'object') { const pj = JSON.stringify(project); L.push(`Project: ${pj.length > 300 ? `${pj.slice(0, 300)}…` : pj}`); }
  for (const h of ctx.recommended) {
    const args = Object.entries(h.args).map(([k, v]) => `${k}${h.required.includes(k) ? '*' : ''}: ${v}`).join(', ');
    if (h.brief) { L.push(`- ${h.id} [${h.effect}, ${h.route}] {${args}} — ${h.why}`); continue; }
    L.push(`- ${h.id} [${h.effect}, route ${h.route}${h.tool ? `, tool ${h.tool}` : ''}] args {${args}} → ${h.returns}. Side effects: ${h.sideEffects}.${h.constraints.length ? ` Limits: ${h.constraints.join('; ')}.` : ''} Why: ${h.why}.${h.example ? `\n  e.g. ${h.example}` : ''}`);
  }
  if (!ctx.recommended.length) L.push('- (nothing matched the request among usable capabilities — search with capabilities.search, or see alternatives)');
  for (const u of ctx.unavailable) L.push(`Not usable here: ${u.id} — ${u.reason}.${u.alternative ? ` Instead: ${u.alternative.how}` : ' No equivalent path in this call.'}`);
  if (ctx.route) {
    const inner = Array.isArray(ctx.route.inner) ? ctx.route.inner.filter((x) => x && x.use && x.use.length).map((x) => `${x.app}: ${x.use.join(' | ')}`) : [];
    L.push(`Route hint: ${ctx.route.route}${ctx.route.tool ? ` (${ctx.route.tool})` : ''} — ${ctx.route.why.slice(0, 3).join('; ')}.${inner.length ? ` Inside the program use: ${inner.join(' · ')}.` : ''} A hint only; pick another path if it fits better.`);
  }
  return L.join('\n');
}

/**
 * 검색(계약): searchCaps(av, registry, query, { allowed, routes, limit, app, effect, directTools }) → { results[], alternatives[], terms[], mode }
 * results = 쓸 수 있는 것만 짧게({id, app, effect, description}) · 빈 결과면 같은 앱(또는 전체) 쓸 수 있는 관련 기능을 related:true로 + 대체 경로.
 */
function searchCaps(av, registry, query, { allowed, routes, limit = 20, app, effect, directTools = [] } = {}) {
  const pats = Array.isArray(allowed) ? allowed : allowed instanceof Set ? [...allowed] : null;
  const routeOf = routesFn(routes, av);
  const usable = registry.connected(av).filter((c) => patMatch(pats, c.id) && routeOf(c) && (!app || c.app === app) && (!effect || c.effect === effect));
  const lim = Math.max(1, Math.min(200, limit | 0 || 20));
  const m = matchCaps(usable, query);
  const brief = (c, extra) => ({ id: c.id, app: c.app, effect: c.effect, description: c.description, ...extra });
  // 요청과 맞는데 이 부름에서 못 쓰는 것(허락 밖·길 없음) → 대체 경로(실제로 쓸 수 있는 것만)
  const all = registry.connected(av).filter((c) => (!app || c.app === app) && (!effect || c.effect === effect));
  const usableSet = new Set(usable.map((c) => c.id));
  const best = m.mode === 'exact' ? Infinity : m.caps.length ? 1 : 0;
  const missing = matchCaps(all.filter((c) => !usableSet.has(c.id)), query);
  const alternatives = [];
  if (missing.caps.length && (missing.mode === 'exact' || best < Infinity)) {
    for (const c of missing.caps.slice(0, 4)) for (const a of ALT[c.id] || []) {
      const okAlt = a.tool ? directTools.includes(a.use) : usableSet.has(a.use);
      if (okAlt && !alternatives.some((x) => x.use === a.use)) { alternatives.push({ for: c.id, use: a.use, kind: a.tool ? 'tool' : 'capability', how: a.how, why: `${c.id} is not usable in this call (${patMatch(pats, c.id) ? 'route' : 'not allowed'})` }); break; }
    }
  }
  const altCaps = alternatives.filter((a) => a.kind === 'capability').map((a) => brief(usable.find((c) => c.id === a.use), { alternativeFor: a.for, how: a.how }));
  const merge = (list) => mergeAlt(list, altCaps).slice(0, lim);
  if (m.caps.length) return { results: merge(m.caps.map((c) => brief(c, m.mode === 'partial' ? { match: 'partial' } : {}))), alternatives, terms: m.terms, mode: m.mode };
  // 빈 결과: 요청 앱(낱말로 알아본 앱)의 쓸 수 있는 것 — 그 앱의 '한 번에' 길(코드·배치) 먼저 · 아니면 전부(짧게)
  const apps = appsIn(query);
  const pool = usable.filter((c) => !apps.length || apps.includes(c.app));
  const batch = new Set(Object.values(BATCH).flat());
  pool.sort((x, y) => batch.has(y.id) - batch.has(x.id));
  const related = pool.slice(0, Math.min(lim, 8)).map((c) => brief(c, { related: true, why: batch.has(c.id) ? 'no exact match — this program\'s own code/batch path can do it' : 'no exact match — usable in this call' }));
  return { results: merge(related), alternatives, terms: m.terms, mode: 'none' };
}

/** 대체 항목을 결과에 합침 — 이미 있는 id면 그 항목에 alternativeFor·how를 더함(관련 결과에 묻히지 않게 앞으로) */
function mergeAlt(list, alt) {
  const byId = new Map(list.map((x) => [x.id, x]));
  const front = [];
  for (const a of alt) { if (byId.has(a.id)) { Object.assign(byId.get(a.id), { alternativeFor: a.alternativeFor, how: a.how }); } else front.push(a); }
  const out = [...list.filter((x) => x.alternativeFor), ...front, ...list.filter((x) => !x.alternativeFor)];
  return out;
}

/**
 * registry.search 꼴(배열) — cm-registry·cm-write가 씀. 예전 표면 그대로: 등록 ∩ 연결(∩ only) 짧은 설명 배열.
 * 나아진 것: 동의어·한/영 · 순위 · 빈 결과면 쓸 수 있는 관련 기능(related:true, 그 앱의 코드·배치 길 먼저) ·
 * only(이 run 허락)가 뺀 것과 맞으면 그 대체 capability(alternativeFor). 빈 질의 = 전부(예전과 같음).
 */
function searchList(conn, query, { app, effect, limit = 20, only } = {}) {
  const lim = Math.max(1, Math.min(200, limit | 0 || 20));
  const pool = conn.filter((c) => (!app || c.app === app) && (!effect || c.effect === effect));
  const usable = pool.filter((c) => !only || only.has(c.id));
  const brief = (c, extra) => ({ id: c.id, app: c.app, effect: c.effect, description: c.description, ...extra });
  const m = matchCaps(usable, query);
  const ids = new Set(usable.map((c) => c.id));
  const alt = [];
  if (only && m.mode !== 'all' && m.mode !== 'exact') {
    for (const c of matchCaps(pool.filter((x) => !ids.has(x.id)), query).caps.slice(0, 4)) for (const a of ALT[c.id] || []) if (!a.tool && ids.has(a.use) && !alt.some((x) => x.id === a.use)) { alt.push(brief(usable.find((u) => u.id === a.use), { alternativeFor: c.id, how: a.how })); break; }
  }
  let list = m.caps.map((c) => brief(c, m.mode === 'partial' ? { match: 'partial' } : {}));
  if (!list.length && m.mode === 'none') {
    const apps = appsIn(query); const batch = new Set(Object.values(BATCH).flat());
    list = usable.filter((c) => !apps.length || apps.includes(c.app)).sort((x, y) => batch.has(y.id) - batch.has(x.id)).slice(0, 8)
      .map((c) => brief(c, { related: true, why: batch.has(c.id) ? "no exact match — this program's own code/batch path" : 'no exact match — usable now' }));
  }
  return mergeAlt(list, alt).slice(0, lim);
}

/**
 * cm_execute 도구 설명을 작업 적응형으로(고정 목록 대신). base 설명에서 특정 capability 이름 목록을 빼고 ctx.text를 붙임.
 * (B01-B: 고정 설명이 이 run에 허락 안 된 blender.object.set_transform을 권함)
 */
function adaptExecuteTool(tool, ctx, { append = true } = {}) {
  if (!tool || tool.name !== 'cm_execute' || !ctx) return tool;
  const d = String(tool.description).replace(/\s*\((?:blender\.object\.set_transform|[a-z]+\.[a-z_.]+)[^)]*capabilities\.search\)/, append ? ' (the usable ones for this request are listed below; capabilities.search finds the rest)' : ' (the usable ones for this request are in the CAPABILITY CONTEXT; capabilities.search finds the rest)');
  return { ...tool, description: append ? `${d}\n\n${ctx.text}` : d };
}

/**
 * ai-mcp prepare 이음새(그 부름의 cm_execute 길 그대로): 쓰기 façade가 켜졌으면 그 길(native · Blender 사본·작품 후보, cm-write-facade와 같은 av),
 * 아니면 읽기 façade(mcp). cm_execute가 없으면 null. Router가 있으면(cm-route recommendRoute — claude/cmo-router) 끼움.
 */
function contextFor({ request = '', av = {}, tools = [], write = false, car = null, work = null, project = null, apps } = {}) {
  if (!tools.some((t) => t && t.name === 'cm_execute')) return null;
  let registry = require('./cm-registry.cjs').createRegistry(), routes = { mcp: true }, cav = av, allowed;
  if (!write) allowed = registry.connected(av).filter((c) => c.effect === 'read').map((c) => c.id); // 읽기 façade(CM-02): run 허락 = 읽기만(cm-facade brokerFacade와 같음)
  else { registry = require('./cm-write.cjs').withWrites(registry); routes = { native: true }; cav = { blender: { ok: !!(car && av.blender && av.blender.ok) }, app: { ok: !!work } }; }
  let recommend = null; try { const r = require('./cm-route.cjs').recommendRoute; if (typeof r === 'function') recommend = r; } catch { /* Router 없음 */ }
  return buildContext({ request: String(request).slice(0, 4000), av: cav, registry, routes, allowed, directTools: tools.map((t) => t.name), recommend, project, codeMode: true, apps: Array.isArray(apps) ? apps : undefined });
}

module.exports = { CONCEPTS, APP_WORDS, ALT, BATCH, tokenize, expandQuery, matchCaps, analyzeTask, buildContext, searchCaps, searchList, adaptExecuteTool, contextFor, appsIn };
