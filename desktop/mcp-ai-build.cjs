'use strict';
/**
 * AI-XBUILD-01 (사용자 2026-11-18 22:57 "맥스랑 블렌더랑 터디랑 다 연결이 된 작품" · 23:02 "MCP … 아무것도 안 쓰고 있는 것 같거든 … 쓸 수 있게"):
 * AI 짓기의 TD·Max 부분을 사용자가 깐 MCP(TDMCP · maxmsp-mcp)로 짓는 **고정 틀**.
 *
 * 안전 경계(바꾸지 않음 — MCP-BUILD 원칙 "렌더러는 코드를 못 보냄"):
 *  - 렌더러(앱 화면)·AI는 **선언형 목록**(단계 종류·이름·연결·값)만 보낸다. 여기서 다시 검사한다(렌더러를 믿지 않음).
 *  - TD: 검사한 목록을 사람이 검토한 이 파일의 파이썬 틀에 **JSON 데이터로만** 넣어 TD MCP execute_code로 보낸다. 틀은 우리 전용 /cw_ai_<표시> 안에만 만들고
 *    /cw_probe/out_picture 입력 하나만 바꾼다(전 입력은 저장 → 되돌리기 틀이 다시 잇고 우리 COMP만 지움). 식은 아래 좁은 문법만(앱 신호 읽기·시간·사칙·math 몇 개).
 *  - Max: 검사한 목록을 Max MCP 구조 도구 순서(add_max_object · connect_max_objects · check_signal_safety)로 바꾼다. 물체 이름은 모두 ai_<표시>_로 시작 —
 *    되돌리기 = 그 이름 물체만 지우기(MCP-UNDO-01, 허브 remove). 물체 종류는 정해진 목록.
 *  - 짓는 곳은 'own'(우리 컨테이너·우리 이름 물체)만. 사람이 만든 노드·물체는 건드리지 않는다.
 */

const TAG = /^[a-z0-9]{4,16}$/;
const NAME = /^[A-Za-z][A-Za-z0-9_]{0,40}$/;
const SIGNALS = Object.freeze(['motion', 'wind', 'particles', 'fm', 'hesitate', 'sound', 'swarm', 'surface']);
const MAX_SIGNAL_PORT = 7405;
const { TD_SEQ_ENSURE_PY } = require('./td-seq-link.cjs');
const MAX_OBJ_TYPES = Object.freeze(['flonum', 'number', 'expr', 'scale', '*', '+', '-', '/', '%', 'abs', 'mtof', 'line~', 'cycle~', 'saw~', 'rect~', 'tri~', 'noise~', 'pink~', '*~', '+~', 'lores~', 'svf~', 'onepole~', 'clip~', 'tapin~', 'tapout~', 'dac~', 'peakamp~', 'change', 't', 'i', 'f', 'comment', 'message', 'slide', 'snapshot~', 'sig~']);
const MAX_ARG = /^[\w.$*+\-/<>=!&|()%~]{1,40}$/;
const isObj = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
const fin = (v) => typeof v === 'number' && Number.isFinite(v);
// Max MCP는 숫자 인수를 정수로 받아 실수를 잘라요(PC 10판: scale 'FLOAT REQUIRED … Use STRING args with "." to preserve float').
// 그래서 실수(소수 있는 수)는 늘 '.'이 든 글자로, 실수 계산 물체(scale·산술·slide)의 정수도 'N.'으로 넘겨 실수 모드로 만들어요.
const MAX_FLOAT_TYPES = new Set(['scale', '*', '+', '-', '/', '%', 'slide']);
function floatText(n) { const t = String(n); return /[.e]/i.test(t) ? (/e/i.test(t) ? n.toFixed(12).replace(/0+$/, '') : t) : `${t}.`; }
function maxArgs(type, args) {
  return args.map((a) => (fin(a) && (!Number.isInteger(a) || MAX_FLOAT_TYPES.has(type)) ? floatText(a) : a));
}

/** TD 식: 앱 신호 읽기 op('/cw_probe/<신호>')['<신호>'] · absTime.seconds|frame · 숫자 · + - * / ( ) , · math.sin|cos|tan|sqrt|fabs|exp|log|pow · min|max|abs — 그 밖은 거절 */
function tdExprOk(expr) {
  if (typeof expr !== 'string' || expr.length < 1 || expr.length > 300) return false;
  const tok = /\s+|\d+(?:\.\d+)?|absTime\.(?:seconds|frame)|math\.(?:sin|cos|tan|sqrt|fabs|exp|log|pow)|op\('\/cw_probe\/(\w+)'\)\['(\w+)'\]|[-+*/(),]|\b(?:min|max|abs)\b/y;
  let i = 0, depth = 0;
  while (i < expr.length) {
    tok.lastIndex = i;
    const m = tok.exec(expr);
    if (!m || m.index !== i || !m[0].length) return false;
    if (m[1] !== undefined && (m[1] !== m[2] || !SIGNALS.includes(m[1]))) return false;
    if (m[0] === '(') depth++;
    if (m[0] === ')' && --depth < 0) return false;
    i += m[0].length;
  }
  return depth === 0;
}

/** TD 짓기 목록 검사 → 깨끗한 사본(이상하면 TypeError — 아무것도 보내지 않음) */
function validTdBuild(input) {
  if (!isObj(input) || !Array.isArray(input.ops) || input.ops.length < 1 || input.ops.length > 24) throw new TypeError('TD build: ops 1~24');
  const names = new Set(), ops = [];
  for (const o of input.ops) {
    if (!isObj(o) || typeof o.name !== 'string' || !NAME.test(o.name) || names.has(o.name)) throw new TypeError('TD build: step name');
    if (typeof o.type !== 'string' || !/^[a-z][A-Za-z0-9]{1,40}(TOP|CHOP|SOP)$/.test(o.type)) throw new TypeError(`TD build: ${o.name} type must be a TOP/CHOP/SOP name`);
    const inputs = Array.isArray(o.inputs) ? o.inputs : [];
    if (inputs.length > 4 || !inputs.every((x) => typeof x === 'string' && names.has(x))) throw new TypeError(`TD build: ${o.name} inputs must name earlier steps`);
    const pars = [];
    for (const p of (Array.isArray(o.pars) ? o.pars : []).slice(0, 24)) {
      if (!isObj(p) || typeof p.name !== 'string' || !/^\w{1,40}$/.test(p.name)) throw new TypeError(`TD build: ${o.name} par name`);
      if (typeof p.expr === 'string') { if (!tdExprOk(p.expr)) throw new TypeError(`TD build: ${o.name}.${p.name} expression is not allowed`); pars.push({ name: p.name, expr: p.expr }); continue; }
      if (!(fin(p.value) || typeof p.value === 'boolean' || (typeof p.value === 'string' && p.value.length <= 120 && !/[\\'"\n]/.test(p.value)))) throw new TypeError(`TD build: ${o.name}.${p.name} value`);
      pars.push({ name: p.name, value: p.value });
    }
    names.add(o.name); ops.push({ name: o.name, type: o.type, inputs: [...inputs], pars });
  }
  const root = typeof input.root === 'string' ? input.root : ops[ops.length - 1].name;
  const r = ops.find((o) => o.name === root);
  if (!r || !/TOP$/.test(r.type)) throw new TypeError('TD build: root must be a TOP step');
  return { ops, root };
}

/** 사람이 검토한 TD 틀 — 데이터는 JSON 글로만 들어간다(파이썬 코드로 섞이지 않음) */
function tdBuildCode(tag, spec) {
  if (!TAG.test(tag)) throw new TypeError('tag');
  const data = JSON.stringify({ tag, ...spec });
  return [
    'import json',
    `SPEC = json.loads(${JSON.stringify(data)})`,
    TD_SEQ_ENSURE_PY, // SEQ-LINK-01: 시퀀서 beat·note 받는 칸(이미 있으면 그대로)
    "name = 'cw_ai_' + SPEC['tag']",
    "out = op('/cw_probe/out_picture')",
    "assert out is not None, '/cw_probe/out_picture가 없어요(앱 다리 예제를 먼저)'",
    "assert op('/' + name) is None, '이미 지은 ' + name + '이 있어요 — 덮지 않아요'",
    "comp = op('/').create(baseCOMP, name)",
    "made, skipped = {}, []",
    'try:',
    "    for i, o in enumerate(SPEC['ops']):",
    "        n = comp.create(o['type'], o['name'])",
    '        n.nodeX, n.nodeY = 200 * i, 0',
    "        made[o['name']] = n",
    "    for o in SPEC['ops']:",
    "        n = made[o['name']]",
    "        for k, src in enumerate(o['inputs']):",
    '            if k < len(n.inputConnectors):',
    '                n.inputConnectors[k].connect(made[src])',
    "        for p in o['pars']:",
    "            par = getattr(n.par, p['name'], None)",
    '            if par is None:',
    "                skipped.append(o['name'] + '.' + p['name'])",
    '                continue',
    '            try:',
    "                if 'expr' in p:",
    "                    par.expr = p['expr']",
    '                else:',
    "                    par.val = p['value']",
    '            except Exception as e:',
    "                skipped.append(o['name'] + '.' + p['name'] + ' (' + str(e)[:60] + ')')",
    "    comp.store('prev', out.inputs[0].path if out.inputs else '')",
    // FAKE-TD-NET-01: 진짜 TD(PC 11-22)는 다른 망(/cw_ai_<표시> → /cw_probe) 사이 선을 오류 없이 안 이음 → 앱 결과가 비었음.
    // /cw_probe 안 Select TOP 'ai_in_<표시>'(top = 지은 끝 단계)을 같은 망 안에서 out_picture에 잇는다(조수정 tidewell_in과 같음).
    "    reader = out.parent().op('ai_in_' + SPEC['tag']) or out.parent().create(selectTOP, 'ai_in_' + SPEC['tag'])",
    "    reader.par.top = made[SPEC['root']].path",
    '    out.inputConnectors[0].connect(reader)',
    'except Exception:',
    "    if out.parent().op('ai_in_' + SPEC['tag']) is not None:",
    "        out.parent().op('ai_in_' + SPEC['tag']).destroy()",
    '    comp.destroy()',
    '    raise',
    "print('CW AI build TD: ' + name + ' ' + str(len(made)) + ' steps' + (' · skipped ' + ', '.join(skipped) if skipped else ''))",
  ].join('\n');
}
function tdUndoCode(tag) {
  if (!TAG.test(tag)) throw new TypeError('tag');
  return [
    `name = 'cw_ai_' + ${JSON.stringify(tag)}`,
    "comp, out = op('/' + name), op('/cw_probe/out_picture')",
    'if comp is not None:',
    "    prev = comp.fetch('prev', '')",
    "    reader = op('/cw_probe/ai_in_' + " + JSON.stringify(tag) + ')',
    '    shows = out is not None and reader is not None and [i.path for i in out.inputs] == [reader.path]',  // 더 새로 지은 것이 보이면 그대로 둠
    "    if out is not None and prev and op(prev) is not None and (shows or reader is None):",
    '        out.inputConnectors[0].connect(op(prev))',
    '    for later in op(\'/\').children:',  // 이것 위에 지은 것은 이것 앞 입력으로 돌아가게(지우는 차례가 섞여도 원래 그림으로)
    "        if later.name.startswith('cw_ai_') and later is not comp and reader is not None and later.fetch('prev', '') == reader.path:",
    "            later.store('prev', prev)",
    // TD-SHOW-01 검토 D: td_build(ai_in_live)가 이 reader를 돌아갈 곳으로 기억했으면 이것 앞 입력으로 바꿔 줌
    "    if out is not None and reader is not None and out.fetch('cw_ai_prev', '', search=False) == reader.path:",
    "        out.store('cw_ai_prev', prev)",
    '    if reader is not None:',
    '        reader.destroy()',
    '    comp.destroy()',
    "print('CW AI build TD: removed ' + name)",
  ].join('\n');
}

/** Max 짓기 목록 검사 → MCP 구조 도구 순서(물체 이름은 모두 ai_<표시>_) */
function maxBuildPlan(tag, input) {
  if (!TAG.test(tag)) throw new TypeError('tag');
  if (!isObj(input) || !Array.isArray(input.objects) || input.objects.length < 1 || input.objects.length > 40) throw new TypeError('Max build: objects 1~40');
  if (!SIGNALS.includes(input.listen)) throw new TypeError('Max build: listen');
  const names = new Set(), v = (n) => `ai_${tag}_${n}`, steps = [{ tool: 'get_avoid_rect_position', args: {} }], varnames = [];
  input.objects.forEach((o, i) => {
    if (!isObj(o) || typeof o.name !== 'string' || !NAME.test(o.name) || names.has(o.name)) throw new TypeError('Max build: object name');
    if (!MAX_OBJ_TYPES.includes(o.type)) throw new TypeError(`Max build: ${o.name} type not allowed`);
    const args = Array.isArray(o.args) ? o.args : [];
    if (args.length > 12 || !args.every((a) => fin(a) || (typeof a === 'string' && MAX_ARG.test(a)))) throw new TypeError(`Max build: ${o.name} args`);
    names.add(o.name); varnames.push(v(o.name));
    steps.push({ tool: 'add_max_object', args: { position: [48 + 150 * (i % 6), 260 + 60 * Math.floor(i / 6)], obj_type: o.type, varname: v(o.name), args: maxArgs(o.type, args) } });
  });
  const input0 = typeof input.input === 'string' && names.has(input.input) ? input.input : input.objects[0].name;
  // 앱 → Max 신호 받기(우리가 붙임): [udpreceive 7405] → [route /cw/<신호>] → input 물체
  varnames.unshift(v('rx'), v('route'));
  steps.splice(1, 0,
    { tool: 'add_max_object', args: { position: [48, 160], obj_type: 'udpreceive', varname: v('rx'), args: [MAX_SIGNAL_PORT] } },
    { tool: 'add_max_object', args: { position: [48, 200], obj_type: 'route', varname: v('route'), args: [`/cw/${input.listen}`] } });
  steps.push({ tool: 'connect_max_objects', args: { src_varname: v('rx'), outlet_idx: 0, dst_varname: v('route'), inlet_idx: 0 } });
  steps.push({ tool: 'connect_max_objects', args: { src_varname: v('route'), outlet_idx: 0, dst_varname: v(input0), inlet_idx: 0 } });
  for (const l of (Array.isArray(input.links) ? input.links : []).slice(0, 80)) {
    if (!isObj(l) || !names.has(l.from) || !names.has(l.to)) throw new TypeError('Max build: link names');
    const out = l.outlet ?? 0, inn = l.inlet ?? 0;
    if (![out, inn].every((x) => Number.isInteger(x) && x >= 0 && x <= 8)) throw new TypeError('Max build: link index');
    steps.push({ tool: 'connect_max_objects', args: { src_varname: v(l.from), outlet_idx: out, dst_varname: v(l.to), inlet_idx: inn } });
  }
  steps.push({ tool: 'check_signal_safety', args: {} });
  return { steps, varnames };
}

/**
 * AI-MAX-LINK-01(PC 11-22 13:25 — 대화로 지은 Max 잔향이 [metro 2000]으로 '같은 주기일 뿐 위상은 안 맞음'): Max MCP를 쓰는 부름(대화·첫 짓기·Max 몫)에 알리는 줄.
 * 앱의 월드 시계는 Max 다리가 이어져 있으면 늘 OSC로 이 포트에 감(app/src/app/world-clock-run.ts — 움직일 때 약 20번/초) — 받는 상자는 진짜 Max 물체 이름 그대로.
 */
const MAX_MCP_NOTE = `- Max: max_* tools (our own patch; new objects need varname starting cwai_). The app's world timeline reaches Max as OSC on UDP ${MAX_SIGNAL_PORT} (about 20 times/s while it moves): /cw/world/beat (float, quarter notes), /cw/world/playing (1|0), /cw/world/bpm, /cw/world/seconds. Receive with [udpreceive ${MAX_SIGNAL_PORT}] -> [route /cw/world/beat /cw/world/playing] (if the patch already has a [udpreceive ${MAX_SIGNAL_PORT}], connect to it instead of making another). For rhythm locked to the work's clock use beat, not a free [metro]: e.g. beat -> [/ 4.] -> [i] -> [change] -> [t b] fires on every bar; gate with playing. It is control rate (up to ~50 ms late), not sample-exact — say so if the request needs tighter. The work's own music sequencer also arrives on the same port as /cw/seq/beat (1 on each rhythm hit, 0 between) and /cw/seq/note (melody pitch 0..1) — [route /cw/seq/beat /cw/seq/note] (SEQ-LINK-01). Loudness and frequency bands of the app's sound (0..1) arrive as /cw/band/level, /cw/band/low (20-250 Hz), /cw/band/mid, /cw/band/high (BAND-LINK-01).`;

module.exports = { MAX_MCP_NOTE, maxArgs, tdExprOk, validTdBuild, tdBuildCode, tdUndoCode, maxBuildPlan, MAX_SIGNAL_PORT, MAX_OBJ_TYPES, SIGNALS, TAG };
