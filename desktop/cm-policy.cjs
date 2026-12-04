'use strict';
/**
 * CODE-MODE-HYBRID-01 CM-01 — 공통 정책(ai-mcp.cjs에서 **뽑음**, 동작 그대로). 직접 MCP 길(ai-mcp.cjs call)과 Capability Broker(cm-broker.cjs)가
 * 같은 함수를 부른다 — 두 길이 서로 다른 검사를 갖지 않게(설계 2절 "공통 Broker가 권한 판정의 유일한 권위 · 중복 정책 금지").
 *
 *  - toolList(av): 지금 붙은 프로그램(av = ai-mcp servers()의 답)에서 AI에게 보일 도구 — 등록 정책(읽기 접두·허락 쓰기) ∩ 실제 연결.
 *  - checkCall(name, args, ctx): 도구 하나를 진짜 프로그램에 보내기 **전** 판정(인자 모양·권한·소유권·세션 호출 상한).
 *      ctx = { av, calls: 이번 세션에서 이미 한 호출 수, mineMax: 이번 세션에 AI가 더한 Max varname(Set) }
 *      답: { ok:true, app, target, kind?, tool?, args(바로잡은 인자) } | { ok:false, target, detail, limit? }
 *    detail 글은 예전 ai-mcp.cjs가 모델에게 주던 글과 한 글자도 다르지 않다(회귀 시험 ai-mcp.test.cjs · cm-broker.test.cjs).
 *  - 실행(허브·사이드카·FUDI·거래)과 되돌리기 기록은 ai-mcp.cjs에 그대로(정책만 여기).
 */
const { maxArgs } = require('./mcp-ai-build.cjs');
const { APP_TOOLS, appArgsProblem } = require('./ai-mcp-app.cjs'); // 앱 안 작품 도구 인자 검사는 그 파일 하나에(callApp도 같은 함수)
const { PD_TOOLS } = require('./ai-mcp-pd.cjs');
const { APP_TX_TOOLS, APP_TX_NAMES } = require('./pd-app-tx.cjs');

const READ_PREFIX = /^(get|list|read|describe|find|search|inspect)_/;
const MAX_WRITE = new Set(['add_max_object', 'connect_max_objects', 'set_number', 'set_message_text', 'set_object_attribute', 'remove_max_object']);
const MAX_CALLS = 120;
const MAX_VARNAME = /^cwai_[A-Za-z0-9_]{1,40}$/;
const BLENDER_KIND = Object.freeze({ blender_get_scene_info: 'get_scene_info', blender_get_object_info: 'get_object_info', blender_execute_code: 'execute_code' });

function toolList(av) {
  const tools = [];
  if (av.blender?.ok) {
    tools.push({ name: 'blender_get_scene_info', description: "Renat Table 앱 안 Blender(사용자가 연 3D 장면의 앱 관리 사본) 전체 정보", inputSchema: { type: 'object', properties: {} } });
    tools.push({ name: 'blender_get_object_info', description: '앱 안 Blender 물체 하나의 자세한 정보', inputSchema: { type: 'object', properties: { name: { type: 'string' } }, required: ['name'] } });
    tools.push({ name: 'blender_execute_code', description: '앱 안 Blender에서 Python(bpy) 실행 — 장면을 짓고 고침. 쓸 수 있는 모듈: bpy·mathutils·bmesh·math·random. 파일·프로그램·추가 기능·설정은 막힘. 실행 전 장면이 남아 사람이 한 번에 되돌릴 수 있음. print()한 것이 답으로 옴', inputSchema: { type: 'object', properties: { code: { type: 'string' } }, required: ['code'] } });
  }
  if (av.app?.ok) tools.push(...APP_TOOLS); // ai-mcp-app.cjs
  if (av.max?.ok) for (const t of av.max.tools) {
    if (!READ_PREFIX.test(t) && !MAX_WRITE.has(t) && t !== 'check_signal_safety') continue;
    tools.push({ name: `max_${t}`, description: `Max(우리 패치 안) ${t}${t === 'add_max_object' ? ' — varname은 cwai_로 시작' : ''}${MAX_WRITE.has(t) && t !== 'add_max_object' ? ' — 이번에 AI가 더한 물체에만' : ''}`, inputSchema: av.max.schemas[t] || { type: 'object' } });
  }
  if (av.pd?.ok) {
    tools.push({ name: 'pd_read_canvas', description: 'Renat Table 앱 안 Pure Data의 지금 캔버스(Pd가 정말로 가진 상자·연결·못 만든 상자)를 다시 읽음 — 번호는 Pd의 상자 번호', inputSchema: { type: 'object', properties: {} } });
    tools.push(...APP_TX_TOOLS); // 두 길(설치한 MCP·직접) 모두 — 거래는 작품 글에 한 번에(실행 취소 한 칸)
    for (const t of av.pd.tools) tools.push({ name: t, description: `앱 안 Pure Data ${t}${t === 'pd_create_object' ? ' — 앱 안 Pd(libpd wasm)에는 [netsend]·[netreceive]·[pd~]가 없음 · 소리는 [dac~]로' : ''}`, inputSchema: av.pd.schemas[t] || { type: 'object' } });
  }
  if (av.td?.ok) {
    for (const t of av.td.tools) if (READ_PREFIX.test(t)) tools.push({ name: `td_${t}`, description: `TouchDesigner 읽기 ${t}`, inputSchema: av.td.schemas[t] || { type: 'object' } });
    // DESIGN-VERIFY-01: 보이는 그림 재기(앱이 /cw_probe 신호를 잠시 0→1로 놓고 out_picture 통계를 읽은 뒤 되돌림 · td-measure.cjs)
    tools.push({ name: 'td_measure', description: 'Measure the SHOWN picture (/cw_probe/out_picture) for each design check: the app sets every app signal to 0, then the check signal to 1, and reads red/green/blue (that color leads the others), bright, area (bright area). checks:[{part, signal, measure, expect:"up"|"down"}]. Signals are restored afterwards. Use it before answering; fix with td_build until all pass.', inputSchema: { type: 'object', properties: { checks: { type: 'array' } }, required: ['checks'] } });
    tools.push({ name: 'td_build', description: 'TouchDesigner /cw_ai 안에 연산자를 짓고 잇기(선언형). nodes:[{type:"noiseTOP", name:"n1", params:{period:2}}], connect:[{from:"n1", to:"out1", input:0}], show?:"out1" (the TOP the app result screen shows — default: the last TOP that feeds nothing; the app wires it to /cw_probe/out_picture and restores the old picture on undo). 짓기는 /cw_ai 안만 · 보이기는 /cw_probe의 out_picture 입력 0과 앱의 ai_in_live만', inputSchema: { type: 'object', properties: { nodes: { type: 'array' }, connect: { type: 'array' }, show: { type: 'string' } }, required: ['nodes'] } });
  }
  return tools;
}

/** 도구 하나를 보내기 전 판정 — 위 머리말 */
function checkCall(name, args, { av = {}, calls = 0, mineMax = new Set() } = {}) {
  if (calls >= MAX_CALLS) return { ok: false, limit: true, target: '', detail: `이번 부름의 도구 호출 상한(${MAX_CALLS})을 넘었어요` };
  name = String(name);
  args = args && typeof args === 'object' ? args : {};
  const no = (target, detail) => ({ ok: false, target, detail });
  if (name.startsWith('blender_') && av.blender?.ok) {
    const kind = BLENDER_KIND[name];
    if (!kind) return no('', `모르는 도구: ${name}`);
    if (kind === 'get_object_info' && typeof args.name !== 'string') return no('', 'name이 필요해요');
    if (kind === 'execute_code' && typeof args.code !== 'string') return no('', 'code가 필요해요');
    return { ok: true, app: 'blender', target: 'blender', kind, args };
  }
  if (name.startsWith('app_') && av.app?.ok) {
    const why = appArgsProblem(name, args);
    return why ? no('app', why) : { ok: true, app: 'app', target: 'app', args };
  }
  if (name.startsWith('max_') && av.max?.ok) {
    const tool = name.slice(4);
    if (!av.max.tools.includes(tool)) return no('max', `Max MCP에 없는 도구: ${tool}`);
    if (tool === 'add_max_object') {
      if (typeof args.varname !== 'string' || !MAX_VARNAME.test(args.varname)) return no('max', 'varname은 cwai_로 시작해야 해요(이번에 AI가 더한 것만 되돌리려고)');
      if (mineMax.has(args.varname)) return no('max', '이미 더한 varname이에요');
      if (Array.isArray(args.args) && typeof args.obj_type === 'string') args = { ...args, args: maxArgs(args.obj_type, args.args) };
    } else if (tool === 'connect_max_objects') {
      const ends = [args.src_varname, args.dst_varname, args.src, args.dst].filter((v) => typeof v === 'string');
      if (!ends.some((v) => mineMax.has(v))) return no('max', '잇기는 한쪽이라도 이번에 AI가 더한 물체여야 해요(사람이 만든 것끼리는 안 건드림)');
    } else if (MAX_WRITE.has(tool)) {
      if (!mineMax.has(args.varname)) return no('max', `${tool}은 이번에 AI가 더한 물체(cwai_)에만 해요`);
    } else if (!READ_PREFIX.test(tool) && tool !== 'check_signal_safety') return no('max', `쓰기 도구는 허락된 것만: ${tool}`);
    return { ok: true, app: 'max', target: 'max', tool, kind: MAX_WRITE.has(tool) ? 'write' : 'read', args };
  }
  if (name.startsWith('pd_') && av.pd?.ok) {
    if (name === 'pd_read_canvas') return { ok: true, app: 'pd', target: 'pd', kind: 'read-canvas', args };
    if (name === 'pd_struct_explore' || name === 'pd_struct_intervene') return { ok: true, app: 'pd', target: 'pd', kind: 'struct-read', args }; // W2-AI: 오프라인 그리기만(사본 · 작품 안 바뀜) — Code Mode capability pd.struct.*(cm-struct.cjs)
    if (APP_TX_NAMES.has(name)) return { ok: true, app: 'pd', target: 'pd', kind: 'tx', args };
    if (!PD_TOOLS.has(name) || !av.pd.tools.includes(name)) return no('pd', `허락되지 않은 Pd 도구: ${name}`);
    const a0 = name === 'pd_init' ? {} : args; // project_dir(폴더 만들기)는 뺌
    const a = a0 && typeof a0 === 'object' && Object.keys(a0).length === 1 && a0.params && typeof a0.params === 'object' ? a0.params : a0; // 설치한 MCP 모양({ params })으로 와도 같은 납작한 인자로
    if (name.startsWith('pd_create_') && (Number(a.x) > 10000 || Number(a.y) > 10000)) return no('pd', 'x·y는 0~10000');
    return { ok: true, app: 'pd', target: 'pd', kind: 'tool', args: a };
  }
  if (name.startsWith('td_') && av.td?.ok) {
    if (name === 'td_build') return { ok: true, app: 'td', target: 'td', kind: 'build', args };
    if (name === 'td_measure') return { ok: true, app: 'td', target: 'td', kind: 'measure', args };
    const tool = name.slice(3);
    if (!READ_PREFIX.test(tool) || !av.td.tools.includes(tool)) return no('td', `TD는 읽기 도구와 td_build만: ${tool}`);
    return { ok: true, app: 'td', target: 'td', tool, kind: 'read', args };
  }
  return no('', `쓸 수 없는 도구: ${name}`);
}

module.exports = { READ_PREFIX, MAX_WRITE, MAX_CALLS, MAX_VARNAME, BLENDER_KIND, toolList, checkCall, appArgsProblem };
