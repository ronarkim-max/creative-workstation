'use strict';
/**
 * AI-MCP-01 — AI 부름은 항상 MCP로(사용자 2026-11-18 23:06 원문: "가능하면은 내가 항상 AI한테 요청을 할 때 항상 MCP를 사용하게 해. 항상 MCP를 사용하게 해.").
 * 23:05 원문: "블렌더 MCP로 내 앱 안에서 실행하고 있는 MCP를 조작하지 못한다고? 어차피 똑같은 블렌더인데? 똑같은 블렌더를 똑같은 클로드가 조작하는데 안 된다고?"
 *
 * 하는 일: 앱이 Claude Code(구독 CLI)를 부를 때마다 그 한 번을 위한 MCP 서버 하나('cw', desktop/ai-mcp-proxy.cjs — 표준 입출력)를 붙인다.
 * 그 서버의 도구는 이 파일의 다리를 거쳐서만 진짜 프로그램에 닿는다 — 정책(무엇을 읽고 어디에 쓸 수 있나)은 **여기서**(AI를 믿지 않음):
 *  - blender(앱 안 Blender, 사용자 결정 22:07): 읽기 get_scene_info·get_object_info, 쓰기 execute_code. 길은 **사용자가 설치한 Blender MCP**
 *    (blender-lab-server, 앱의 MCP 허브가 띄움) → 127.0.0.1:9876 → 앱 안 Blender 사이드카(blender_mcp_socket.py). 허브를 못 띄우면 같은 명령을
 *    사이드카에 바로(그렇다고 기록). 쓰는 곳 = 앱이 관리하는 장면 사본(own). 코드는 사이드카가 검사·제한된 builtins로 돌리고 실행 전 장면을 남김.
 *  - max(설치한 maxmsp-mcp, 우리 패치 creative_workstation_max_mcp.maxpat 안): 읽기 get_* 도구, 쓰기 add_max_object(varname은 cwai_로 시작)·
 *    connect_max_objects(한쪽이라도 이번에 AI가 더한 물체)·set_*·remove_max_object(이번에 더한 것만).
 *  - td(설치한 TDMCP): 읽기 get_/list_/read_/describe_/find_/search_ 도구, 쓰기는 td_build 하나(선언형 목록 → 앱이 검토한 틀 코드로 /cw_ai 안에만).
 *    AI가 쓴 코드를 TD execute_code에 그대로 넣지 않는다(기존 경계 '렌더러·AI는 코드를 못 보냄'을 TD에서 유지 — 앱 안 Blender는 사이드카가 검사).
 *  - pd(앱 안 Pure Data — PD-LITE-01, 사용자 11-19 22:13): 길은 **설치한 Pd MCP**(jfboisvenue/pd-mcp-server, 허브가 띄움) → FUDI TCP 127.0.0.1:3000
 *    → 앱의 pd-bridge(부름 동안만 엶) → 화면의 Pd 트랙(작품 문서 · 실행 취소) → 앱 안 Pd. 허브가 그 서버를 못 띄우면 같은 도구를 앱이 FUDI로 바로(그렇다고 기록).
 *    허락 도구: pd_init(project_dir 빼고)·pd_create_*(python 상자 빼고)·pd_connect·pd_disconnect·pd_set_dsp·pd_send_message·pd_clear_canvas·pd_resync_index·pd_get_state
 *    + 앱의 pd_read_canvas(앱 안 Pd를 정말로 다시 읽음). 파일을 쓰는 도구(python 상자·체크포인트(git)·프리셋·틀·내보내기)는 막음.
 *    부름 시작에 그 서버의 번호 세기를 지금 캔버스 상자 수에 맞춤(pd_resync_index) — 서버는 Pd를 다시 읽지 않고 제가 만든 수만 세기 때문.
 *    되돌리기 = 부름 시작 때 표시해 둔 Pd 트랙 패치로(화면이 작품 명령으로).
 * 끝나면 이번 부름의 기록(도구·대상·성공·되돌릴 것)을 남기고, undoLast()가 거꾸로 되돌린다(Blender = 실행 전 장면, Max = 더한 물체 지움, TD = 만든 것 지움).
 * 쓸 수 있는 MCP가 하나도 없으면 그 이유를 남기고 지금 방식(도구 없이 계획만)으로.
 */
const net = require('node:net');
const crypto = require('node:crypto');
const path = require('node:path');
const { maxArgs, MAX_MCP_NOTE } = require('./mcp-ai-build.cjs');
const { OFF_WHY, normalizeApps, chosen, checkApps, appsNote } = require('./ai-apps.cjs');
const { APP_TOOLS, callApp, appNote } = require('./ai-mcp-app.cjs');

const PROXY = path.join(__dirname, 'ai-mcp-proxy.cjs');
const BLENDER_MCP_PORT = 9876;
const READ_PREFIX = /^(get|list|read|describe|find|search|inspect)_/;
const MAX_WRITE = new Set(['add_max_object', 'connect_max_objects', 'set_number', 'set_message_text', 'set_object_attribute', 'remove_max_object']);
const TD_TYPE = /^[a-z][A-Za-z0-9]{1,40}(TOP|CHOP|SOP|DAT|COMP|MAT|POP)$/;
const NAME = /^[A-Za-z][A-Za-z0-9_]{0,40}$/;
const PAR = /^[a-z][a-z0-9]{0,30}$/;
const MAX_CALLS = 120;
const PD_TOOLS = new Set(['pd_init', 'pd_create_object', 'pd_create_message', 'pd_create_comment', 'pd_create_floatatom', 'pd_create_bang', 'pd_create_toggle', 'pd_create_number_box', 'pd_create_slider', 'pd_connect', 'pd_disconnect', 'pd_set_dsp', 'pd_send_message', 'pd_clear_canvas', 'pd_resync_index', 'pd_get_state']);
const PD_ATOM = /^[A-Za-z0-9_.~+*\/<>=!&|%^#@:,-]{1,200}$|^\$\d$/; // 상자 이름·인자 낱말(빈칸·;·\ 없음)
const pdAtoms = (a) => Array.isArray(a) && a.length <= 64 && a.every((x) => typeof x === 'string' && PD_ATOM.test(x));
const pdXY = (v, d) => (Number.isInteger(v) && v >= 0 && v <= 10000 ? v : d);

/**
 * 설치한 Pd MCP(jfboisvenue/pd-mcp-server)의 도구는 인자를 `params` 하나로 받는다(pydantic 모델 · PC 12판: pd_resync_index 'params Field required').
 * 앱과 AI는 납작한 인자를 쓰고(직접 길과 같은 모양), 보낼 때만 감싼다. 이미 { params: {...} }면 그대로. 상자 인수는 글 목록(List[str]).
 */
function pdMcpArgs(tool, a) {
  if (a && typeof a === 'object' && Object.keys(a).length === 1 && a.params && typeof a.params === 'object') return a;
  if (tool === 'pd_init') return {};
  const p = { ...(a || {}) };
  if (Array.isArray(p.args)) p.args = p.args.map(String);
  if (Array.isArray(p.atoms)) p.atoms = p.atoms.map(String);
  return { params: p };
}

/** 직접 길(설치한 Pd MCP 없음): 같은 이름·같은 인자의 도구를 앱이 FUDI 글로 바꿈. 안 되면 { error } */
function pdDirectFudi(tool, a) {
  const xy = `${pdXY(a.x, 50)} ${pdXY(a.y, 50)}`;
  switch (tool) {
    case 'pd_create_object': if (typeof a.type !== 'string' || !PD_ATOM.test(a.type) || (a.args !== undefined && !pdAtoms(a.args))) return { error: 'type(상자 이름)과 args(낱말 목록)' }; return { fudi: `obj ${xy} ${[a.type, ...(a.args ?? [])].join(' ')};`, creates: 1 };
    case 'pd_create_message': if (!pdAtoms(a.atoms)) return { error: 'atoms(낱말 목록)' }; return { fudi: `msg ${xy} ${a.atoms.join(' ')};`, creates: 1 };
    case 'pd_create_floatatom': return { fudi: `floatatom ${xy} 5 0 0 0 - - - 0;`, creates: 1 };
    case 'pd_create_bang': return { fudi: `obj ${xy} bng;`, creates: 1 };
    case 'pd_create_toggle': return { fudi: `obj ${xy} tgl;`, creates: 1 };
    case 'pd_create_number_box': return { fudi: `obj ${xy} nbx;`, creates: 1 };
    case 'pd_create_slider': return { fudi: `obj ${xy} hsl;`, creates: 1 };
    case 'pd_create_comment': if (!pdAtoms(a.atoms ?? (typeof a.text === 'string' ? a.text.split(/\s+/) : null))) return { error: 'text(낱말들)' }; return { fudi: `text ${xy} ${(a.atoms ?? a.text.split(/\s+/)).join(' ')};`, creates: 1 };
    case 'pd_connect': case 'pd_disconnect': {
      const n = [a.source_id, a.source_outlet ?? 0, a.target_id, a.target_inlet ?? 0];
      if (!n.every((v) => Number.isInteger(v) && v >= 0 && v <= 99999)) return { error: 'source_id·source_outlet·target_id·target_inlet' };
      return { fudi: `${tool === 'pd_connect' ? 'connect' : 'disconnect'} ${n.join(' ')};` };
    }
    case 'pd_set_dsp': return { fudi: `__dsp ${a.on ? 1 : 0};` };
    case 'pd_send_message': if (typeof a.receiver !== 'string' || !/^[A-Za-z0-9_.~-]{1,64}$/.test(a.receiver) || !pdAtoms(a.atoms)) return { error: 'receiver·atoms' }; return { fudi: `__send ${a.receiver} ${a.atoms.join(' ')};` };
    case 'pd_clear_canvas': return { fudi: 'clear;', clears: true };
    case 'pd_init': case 'pd_resync_index': case 'pd_get_state': return { fudi: '' };
    default: return { error: `모르는 Pd 도구: ${tool}` };
  }
}

/** td_build 목록 검사 → 틀 코드(앱이 검토한 것). 안 되면 { error } */
function tdBuildCode(spec) {
  if (!spec || typeof spec !== 'object' || !Array.isArray(spec.nodes) || !spec.nodes.length || spec.nodes.length > 40) return { error: 'nodes(1~40개) 목록이 필요해요' };
  const names = new Set();
  for (const n of spec.nodes) {
    if (!n || typeof n.type !== 'string' || !TD_TYPE.test(n.type)) return { error: `type은 TD 연산자 이름(예: noiseTOP·lfoCHOP): ${n && n.type}` };
    if (typeof n.name !== 'string' || !NAME.test(n.name) || names.has(n.name)) return { error: `name(영문·숫자·_, 겹치지 않게): ${n && n.name}` };
    names.add(n.name);
    for (const [k, v] of Object.entries(n.params ?? {})) {
      if (!PAR.test(k)) return { error: `파라미터 이름: ${k}` };
      if (!(typeof v === 'number' && Number.isFinite(v)) && typeof v !== 'boolean' && !(typeof v === 'string' && v.length <= 200 && !/[\r\n]/.test(v))) return { error: `파라미터 값(숫자·참거짓·한 줄 글): ${k}` };
    }
  }
  const connect = spec.connect ?? [];
  if (!Array.isArray(connect) || connect.length > 80) return { error: 'connect는 80개까지' };
  for (const c of connect) {
    if (!c || !NAME.test(c.from ?? '') || !NAME.test(c.to ?? '') || !(c.input === undefined || (Number.isInteger(c.input) && c.input >= 0 && c.input < 16))) return { error: 'connect 항목은 {from, to, input?}' };
  }
  const clean = { nodes: spec.nodes.map((n) => ({ type: n.type, name: n.name, params: n.params ?? {} })), connect: connect.map((c) => ({ from: c.from, to: c.to, input: c.input ?? 0 })) };
  const literal = JSON.stringify(JSON.stringify(clean)); // JSON 문자열 = 그대로 Python 문자열 글자
  const code = `import json
spec = json.loads(${literal})
root = op('/cw_ai')
if root is None:
    root = op('/').create(baseCOMP, 'cw_ai')
made = []
try:
    for n in spec['nodes']:
        if root.op(n['name']) is not None:
            raise Exception('already exists: ' + n['name'])
        t = globals().get(n['type'])
        if t is None:
            import td
            t = getattr(td, n['type'], None)
        if t is None:
            raise Exception('unknown operator type: ' + n['type'])
        o = root.create(t, n['name'])
        made.append(o.path)
        for k, v in n['params'].items():
            p = getattr(o.par, k, None)
            if p is None:
                raise Exception('no parameter %s on %s' % (k, n['name']))
            p.val = v
    for c in spec['connect']:
        a, b = root.op(c['from']), root.op(c['to'])
        if a is None or b is None:
            raise Exception('connect: no %s or %s in /cw_ai' % (c['from'], c['to']))
        b.inputConnectors[c['input']].connect(a)
except Exception:
    for p in reversed(made):
        o = op(p)
        if o is not None:
            o.destroy()
    raise
print(json.dumps({'made': made}))
`;
  return { code, paths: clean.nodes.map((n) => `/cw_ai/${n.name}`) };
}
function tdUndoCode(paths) {
  const literal = JSON.stringify(JSON.stringify(paths.filter((p) => /^\/cw_ai\/[A-Za-z][A-Za-z0-9_]{0,40}$/.test(p))));
  return `import json
n = 0
for p in json.loads(${literal}):
    o = op(p)
    if o is not None and o.parent() is not None and o.parent().path == '/cw_ai':
        o.destroy()
        n += 1
print(json.dumps({'removed': n}))
`;
}

/**
 * @param {object} o
 * @param {(body: object, ms: number) => Promise<any>} [o.hub]  앱 MCP 허브 요청(connections-mcp hubRequest) — 없으면 바깥 MCP 없음
 * @param {(target: 'td'|'max') => Promise<{ok: boolean, detail?: string}>} [o.ensure]  그 프로그램 안의 MCP 서버 켜기(다리가 켬)
 * @param {{ internal: (req: object) => Promise<any>, status: () => any }} [o.car]  앱 안 Blender 사이드카 관리자
 * @param {() => {command: string, env?: object} | null} o.node  프록시를 돌릴 node
 * @param {(target: 'td'|'max') => Promise<{ok: boolean, detail?: string, woke?: boolean}>} [o.wake]  AUTO-OPEN-01: 안 붙은 TD·Max를 켜고 붙기를 기다림(app-autoopen.cjs)
 * @param {{ bridge: ReturnType<typeof import('./pd-bridge.cjs').createPdBridge>, ask: (q: object) => Promise<any> }} [o.pd]  앱 안 Pd(FUDI 다리 + 화면에 묻기)
 */
function createAiMcp({ hub = null, ensure = null, car = null, pd = null, work = null, wake = null, node, fs = require('node:fs'), os = require('node:os'), now = Date.now } = {}) {
  let last = null; // 마지막 본래 부름의 기록(화면·되돌리기)
  // PC-CARD-01(PC 11-22 09:55): 동시 짓기의 프로그램별 부름(withApp:false · 앱 하나)은 자기 칸에 — 예전엔 같은 last를 덮어 늦게 끝난 Pd 부름의 기록
  // ('Blender·TD·Max는 사람이 뺌 · app 한 프로그램만')이 카드에 나왔음. 화면이 보는 기록 = 본래 부름 + 그와 겹쳐 돈 프로그램별 부름(합침).
  const parts = {}; // app → { rec, started, ended }
  let current = null; // 지금(또는 마지막) 부름 — 시험이 도구를 바로 부를 때(_run)

  async function servers(apps, withApp = true) {
    const out = {};
    // blender — 앱 안 Blender: 열린 장면이 있어야 · PICK-APPS-01: 사람이 뺀 앱은 묻지도 켜지도 않음
    if (!chosen(apps, 'blender')) out.blender = { ok: false, why: OFF_WHY, off: true };
    else if (car) {
      const st = car.status();
      if (st.kind === 'none' || st.state === 'missing') out.blender = { ok: false, why: '앱 안 Blender가 없어요' };
      else if (!st.opened) out.blender = { ok: false, why: '앱 안 Blender에 열린 3D 장면이 없어요(3D 장면을 먼저 열면 AI가 그 장면을 읽고 고쳐요)' };
      else {
        const on = await car.internal({ type: 'mcp', action: 'start', port: BLENDER_MCP_PORT, gen: { work: 'ai-mcp', seq: 0 } });
        let route = 'direct', why = '';
        if (on.ok && on.listening && hub) {
          const l = await hub({ server: 'blender', list: true }, 60000).catch((e) => ({ ok: false, error: e.message }));
          if (l && l.ok) route = 'installed-mcp'; else why = `설치한 Blender MCP를 못 띄웠어요(${String((l && l.error) || '').slice(0, 160)}) — 같은 명령을 앱이 바로 보내요`;
        } else if (!on.ok || !on.listening) why = `${(on && (on.note || on.error)) || '9876을 못 열었어요'} — 같은 명령을 앱이 바로 보내요`;
        else why = 'MCP 허브가 없어요 — 같은 명령을 앱이 바로 보내요';
        out.blender = { ok: true, route, why, scene: st.opened };
      }
    } else out.blender = { ok: false, why: '앱 안 Blender 관리자가 없어요' };
    // pd — 앱 안 Pure Data: 화면이 Pd 트랙을 정함(없으면 AI용 Pd 트랙을 하나 만듦 — 실행 취소 한 칸)
    if (!chosen(apps, 'pd')) out.pd = { ok: false, why: OFF_WHY, off: true };
    else if (pd) {
      const m = await pd.ask({ op: 'mark' }).catch((e) => ({ ok: false, error: e.message }));
      if (!m || !m.ok) out.pd = { ok: false, why: `앱 안 Pd를 못 정했어요(${String((m && m.error) || '화면 답 없음').slice(0, 120)})` };
      else {
        const b = await pd.bridge.open();
        let route = 'direct', why = '', tools = [], schemas = {};
        if (b.ok && hub) {
          const l = await hub({ server: 'pd', list: true, schema: true }, 60000).catch((e) => ({ ok: false, error: e.message }));
          if (l && l.ok) {
            route = 'installed-mcp'; tools = l.tools.filter((t) => PD_TOOLS.has(t)); schemas = l.schemas || {};
            await hub({ server: 'pd', tool: 'pd_init', args: {}, timeout: 20 }, 30000).catch(() => null);
            const rs = await hub({ server: 'pd', tool: 'pd_resync_index', args: pdMcpArgs('pd_resync_index', { next_index: m.objects }), timeout: 20 }, 30000).catch((e) => ({ ok: false, error: e.message }));
            if (!rs || !rs.ok || rs.isError) { route = 'direct'; why = `설치한 Pd MCP의 번호를 못 맞췄어요(${String((rs && (rs.error || rs.text)) || '').slice(0, 120)}) — 같은 도구를 앱이 바로 보내요`; }
          } else why = `설치한 Pd MCP를 못 띄웠어요(${String((l && l.error) || '').slice(0, 160)}) — 같은 도구를 앱이 바로 보내요`;
        } else if (!b.ok) why = `${b.detail} — 같은 도구를 앱이 바로 보내요`;
        else why = 'MCP 허브가 없어요 — 같은 도구를 앱이 바로 보내요';
        if (route === 'direct') tools = [...PD_TOOLS];
        out.pd = { ok: true, route, why, tools, schemas, track: m.track, objects: m.objects, mark: m.mark };
      }
    } else out.pd = { ok: false, why: '앱 안 Pd가 없어요' };
    // LIVE-BUILD-01: 앱 안 작품(노드·연결) — 화면이 지금 짓는 중일 때만(첫 짓기·대화) · 하나 넣을 때마다 구조 화면·결과 화면에 바로
    if (work && withApp) { // SPEED-PAR-01: 프로그램별 부름에는 앱 안 작품 도구를 안 붙임
      const r = await work.ask({ op: 'ready' }).catch((e) => ({ ok: false, error: e.message }));
      out.app = r && r.ok ? { ok: true, text: r.text } : { ok: false, why: String((r && r.error) || '앱이 지금 짓는 중이 아니에요').slice(0, 200) };
    } else out.app = withApp ? { ok: false, why: '앱 작품 다리가 없어요' } : { ok: false, why: '이 부름은 한 프로그램만', off: true }; // PC-CARD-01: 프로그램별 부름의 앱 안 작품은 본래 부름 몫(못 씀 아님)
    for (const t of ['td', 'max']) {
      if (!chosen(apps, t)) { out[t] = { ok: false, why: OFF_WHY, off: true }; continue; }
      if (!hub || !ensure) { out[t] = { ok: false, why: 'MCP 허브가 없어요' }; continue; }
      let e = await ensure(t).catch((x) => ({ ok: false, detail: x.message }));
      // AUTO-OPEN-01: 안 붙어 있으면 그 앱을 켜고 잠깐 기다린 뒤 다시(설치 안 됨·설정 꺼짐이면 이유만)
      if (!e.ok && wake) { const w = await wake(t).catch((x) => ({ ok: false, detail: x.message })); e = w.ok ? await ensure(t).catch((x) => ({ ok: false, detail: x.message })) : { ok: false, detail: w.detail || e.detail }; }
      if (!e.ok) { out[t] = { ok: false, why: e.detail || '이어져 있지 않아요' }; continue; }
      const l = await hub({ server: t, list: true, schema: true }, t === 'td' ? 900000 : 60000).catch((x) => ({ ok: false, error: x.message }));
      if (!l || !l.ok) { out[t] = { ok: false, why: String((l && l.error) || '도구 목록을 못 받았어요').slice(0, 200) }; continue; }
      out[t] = { ok: true, tools: l.tools, schemas: l.schemas || {} };
    }
    return out;
  }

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
      for (const t of av.pd.tools) tools.push({ name: t, description: `앱 안 Pure Data ${t}${t === 'pd_create_object' ? ' — 앱 안 Pd(libpd wasm)에는 [netsend]·[netreceive]·[pd~]가 없음 · 소리는 [dac~]로' : ''}`, inputSchema: av.pd.schemas[t] || { type: 'object' } });
    }
    if (av.td?.ok) {
      for (const t of av.td.tools) if (READ_PREFIX.test(t)) tools.push({ name: `td_${t}`, description: `TouchDesigner 읽기 ${t}`, inputSchema: av.td.schemas[t] || { type: 'object' } });
      tools.push({ name: 'td_build', description: 'TouchDesigner /cw_ai 안에 연산자를 짓고 잇기(선언형). nodes:[{type:"noiseTOP", name:"n1", params:{period:2}}], connect:[{from:"n1", to:"out1", input:0}]. /cw_ai 밖은 못 건드림', inputSchema: { type: 'object', properties: { nodes: { type: 'array' }, connect: { type: 'array' } }, required: ['nodes'] } });
    }
    return tools;
  }

  /** 한 부름 시작: 다리 서버 + MCP 설정 파일. 쓸 MCP가 없으면 { used: false, why } */
  async function prepare({ apps, withApp = true } = {}) {
    const started = now();
    apps = normalizeApps(apps);
    const av = await servers(apps, withApp);
    const tools = toolList(av);
    const run = { started, servers: av, calls: [], writes: { blender: [], max: [], td: [], pd: [], app: [] }, done: false, part: !withApp && apps && apps.length === 1 ? apps[0] : null, blenderDown: null, offCar: null };
    current = run;
    // PK-18(짓는 도중 끊김): 앱 안 Blender 실행기가 이 부름 중에 멈추면(사람이 끔·죽음·시간 초과) 다시 켠 실행기는 작품의 사본을 다시 연다 —
    // 그 전에 MCP로 고친 것은 사라짐. 마지막으로 멈춘 때를 적어 두고 그보다 먼저 끝난 쓰기는 '지은 것'이 아니라 '사라진 것'으로 센다(finish).
    if (car && av.blender?.ok && typeof car.onStatus === 'function') run.offCar = car.onStatus((st) => { if (!run.done && st && (st.state === 'crashed' || st.state === 'failed')) run.blenderDown = { at: now(), why: String(st.detail || st.state).slice(0, 200) }; });
    const rec0 = { ...summarize(run), used: false };
    if (run.part) parts[run.part] = { rec: rec0, started, ended: null }; else last = rec0;
    if (!tools.length) {
      if (pd && !run.part) await pd.bridge.close();
      rec0.why = Object.entries(av).map(([k, v]) => `${k}: ${v.why}`).join(' · ');
      if (run.part) parts[run.part].ended = now();
      return { used: false, why: rec0.why, finish: async () => rec0 };
    }
    const n = node();
    if (!n) {
      if (car && av.blender?.ok) await car.internal({ type: 'mcp', action: 'stop', gen: { work: 'ai-mcp', seq: 0 } }).catch(() => null);
      if (pd && !run.part) await pd.bridge.close();
      rec0.why = 'MCP 프록시를 돌릴 node가 없어요'; if (run.part) parts[run.part].ended = now();
      return { used: false, why: rec0.why, finish: async () => rec0 };
    }
    const token = crypto.randomBytes(24).toString('hex');
    const server = net.createServer((sock) => onConn(sock, token, tools, run, av));
    await new Promise((res, rej) => { server.once('error', rej); server.listen(0, '127.0.0.1', res); });
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cw-ai-mcp-'));
    const cfg = path.join(dir, 'mcp.json');
    fs.writeFileSync(cfg, JSON.stringify({ mcpServers: { cw: { command: n.command, args: [PROXY], env: { ...(n.env || {}), CW_AI_MCP_PORT: String(server.address().port), CW_AI_MCP_TOKEN: token } } } }), { mode: 0o600 });
    run.server = server; run.dir = dir;
    const names = tools.map((t) => `mcp__cw__${t.name}`);
    return {
      used: true, config: cfg, allowed: names, tools: tools.map((t) => t.name),
      note: noteFor(av, apps),
      finish: () => finish(run),
    };
  }

  function noteFor(av, picked) {
    const l = [];
    if (av.app?.ok) l.push(appNote()); // ai-mcp-app.cjs (SPEED-SLIM-01: app_recipe 먼저)
    if (av.blender?.ok) l.push(`- Blender (the app's own Blender, scene ${av.blender.scene}): blender_get_scene_info, blender_get_object_info, blender_execute_code`);
    if (av.td?.ok) l.push('- TouchDesigner: td_* read tools, td_build (inside /cw_ai only)');
    if (av.max?.ok) l.push(MAX_MCP_NOTE); // AI-MAX-LINK-01: 월드 시계 받기(mcp-ai-build.cjs)
    if (av.pd?.ok) l.push(`- Pure Data (inside the app, a Pd track's canvas with ${av.pd.objects} object(s) now — new objects get ids from ${av.pd.objects}): call pd_init first, pd_read_canvas to see it, pd_create_object/pd_connect/pd_send_message … to build. Sound goes out through [dac~]; the sequencer sends [r cw_pitch] [r cw_vel] [r cw_gate]; values for other programs go out through [s cw_out_<name>]`);
    // AUTO-OPEN-01(사용자 11-21 09:24 "명령하지 않아도 … 알아서 블렌더, 터치 디자이너, 맥스, 퓨어 데이터 등등을 알아서 사용해서"): 고르기는 Claude 몫 · 지금 못 쓰는 앱은 이유와 함께 정직하게
    const off = [['blender', 'Blender'], ['td', 'TouchDesigner'], ['max', 'Max'], ['pd', 'Pure Data']].filter(([k]) => av[k] && !av[k].ok && !av[k].off).map(([k, n]) => `${n} (${String(av[k].why || '').slice(0, 100)})`);
    if (picked) l.push(appsNote(picked)); else l.push('Choose the programs yourself from what the request needs — the person does not have to name them: 3D scenes/objects/geometry → Blender; realtime or generative visuals → TouchDesigner; sound, synthesis, patching → Max or Pure Data; use several together when the piece spans media.');
    if (off.length) l.push(`Not available right now (do not pretend to build there; say so in summary if the request needed it): ${off.join(' · ')}`);
    return `You have MCP tools (server "cw") that reach the user's real programs. ALWAYS use them: first read what is there, then build what the request asks in those programs, then answer with the JSON. A program the request names must get something built in it (MCP tools or its build step in graph.build) — a send step alone builds nothing.\n${l.join('\n')}\nThe person can undo everything you build there in one step.`;
  }

  function onConn(sock, token, tools, run, av) {
    let buf = '';
    sock.setEncoding('utf8');
    sock.on('data', async (d) => {
      buf += d;
      if (buf.length > 1 << 20) { sock.destroy(); return; }
      let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i); buf = buf.slice(i + 1);
        let msg; try { msg = JSON.parse(line); } catch { sock.destroy(); return; }
        if (!msg || msg.token !== token || run.done) { sock.write(JSON.stringify({ id: msg && msg.id, error: '허락되지 않은 연결' }) + '\n'); sock.destroy(); return; }
        let reply;
        try {
          if (msg.op === 'list') reply = { tools };
          else if (msg.op === 'call') reply = await call(run, av, String(msg.name), msg.args && typeof msg.args === 'object' ? msg.args : {});
          else reply = { error: 'op은 list·call' };
        } catch (e) { reply = { isError: true, text: `${e.message}` }; }
        sock.write(JSON.stringify({ id: msg.id, ...reply }) + '\n');
      }
    });
    sock.on('error', () => {});
  }

  /** 도구 하나 — 정책 검사 뒤 진짜 프로그램으로. 답: { text, isError } */
  async function call(run, av, name, args) {
    if (run.calls.length >= MAX_CALLS) return { isError: true, text: `이번 부름의 도구 호출 상한(${MAX_CALLS})을 넘었어요` };
    const rec = { at: now(), name, ok: false, target: '' };
    run.calls.push(rec);
    const done = (text, isError = false) => { rec.ok = !isError; return { text: String(text).slice(0, 100000), isError }; };
    if (name.startsWith('blender_') && av.blender?.ok) {
      const kind = { blender_get_scene_info: 'get_scene_info', blender_get_object_info: 'get_object_info', blender_execute_code: 'execute_code' }[name];
      if (!kind) return done(`모르는 도구: ${name}`, true);
      if (kind === 'get_object_info' && typeof args.name !== 'string') return done('name이 필요해요', true);
      if (kind === 'execute_code' && typeof args.code !== 'string') return done('code가 필요해요', true);
      rec.target = 'blender';
      if (av.blender.route === 'installed-mcp') {
        const tool = { get_scene_info: 'get_scene_info', get_object_info: 'get_object_info', execute_code: 'execute_blender_code' }[kind];
        const r = await hub({ server: 'blender', tool, args: kind === 'get_scene_info' ? {} : kind === 'get_object_info' ? { object_name: args.name } : { code: args.code }, timeout: 120 }, 140000).catch((e) => ({ ok: false, error: e.message }));
        rec.route = 'installed-mcp';
        if (r && r.ok) { if (kind === 'execute_code') run.writes.blender.push({ via: 'installed-mcp', at: rec.at, t: now() }); return done(r.text, !!r.isError); }
        rec.route = 'direct'; rec.fallback = String((r && r.error) || '').slice(0, 200); // 설치한 MCP가 이번에 실패 → 같은 명령을 바로
      }
      const r = await car.internal({ type: 'mcp', action: 'command', command: { type: kind, params: kind === 'execute_code' ? { code: args.code } : kind === 'get_object_info' ? { name: args.name } : {} }, gen: { work: 'ai-mcp', seq: 0 } });
      rec.route = rec.route || 'direct';
      if (!r.ok) return done(r.error, true);
      const a = r.answer;
      if (kind === 'execute_code' && a.result && Number.isInteger(a.result.entry)) run.writes.blender.push({ entry: a.result.entry, at: rec.at, t: now() });
      if (kind === 'execute_code' && Number.isInteger(a.entry)) run.writes.blender.push({ entry: a.entry, at: rec.at, failed: true, t: now() });
      return a.status === 'success' ? done(JSON.stringify(a.result)) : done(a.message, true);
    }
    if (name.startsWith('app_') && av.app?.ok) { rec.target = 'app'; return callApp(name, args, work, run, rec, done); } // ai-mcp-app.cjs
    if (name.startsWith('max_') && av.max?.ok) {
      const tool = name.slice(4);
      rec.target = 'max';
      if (!av.max.tools.includes(tool)) return done(`Max MCP에 없는 도구: ${tool}`, true);
      const mine = new Set(run.writes.max.map((w) => w.varname));
      if (tool === 'add_max_object') {
        if (typeof args.varname !== 'string' || !/^cwai_[A-Za-z0-9_]{1,40}$/.test(args.varname)) return done('varname은 cwai_로 시작해야 해요(이번에 AI가 더한 것만 되돌리려고)', true);
        if (mine.has(args.varname)) return done('이미 더한 varname이에요', true);
        if (Array.isArray(args.args) && typeof args.obj_type === 'string') args = { ...args, args: maxArgs(args.obj_type, args.args) };
      } else if (tool === 'connect_max_objects') {
        const ends = [args.src_varname, args.dst_varname, args.src, args.dst].filter((v) => typeof v === 'string');
        if (!ends.some((v) => mine.has(v))) return done('잇기는 한쪽이라도 이번에 AI가 더한 물체여야 해요(사람이 만든 것끼리는 안 건드림)', true);
      } else if (MAX_WRITE.has(tool)) {
        if (!mine.has(args.varname)) return done(`${tool}은 이번에 AI가 더한 물체(cwai_)에만 해요`, true);
      } else if (!READ_PREFIX.test(tool) && tool !== 'check_signal_safety') return done(`쓰기 도구는 허락된 것만: ${tool}`, true);
      const r = await hub({ server: 'max', tool, args, timeout: 30 }, 60000).catch((e) => ({ ok: false, error: e.message }));
      if (!r || !r.ok) return done((r && r.error) || 'Max 답 없음', true);
      const failed = !!r.isError || /"success":\s*false/.test(r.text || '');
      if (!failed && tool === 'add_max_object') run.writes.max.push({ varname: args.varname, at: rec.at });
      if (!failed && tool === 'remove_max_object') run.writes.max = run.writes.max.filter((w) => w.varname !== args.varname);
      return done(r.text, failed);
    }
    if (name.startsWith('pd_') && av.pd?.ok) {
      rec.target = 'pd';
      if (name === 'pd_read_canvas') { const g = await pd.ask({ op: 'graph' }).catch((e) => ({ ok: false, error: e.message })); return g && g.ok ? done(g.graph) : done((g && g.error) || 'Pd 답 없음', true); }
      if (!PD_TOOLS.has(name) || !av.pd.tools.includes(name)) return done(`허락되지 않은 Pd 도구: ${name}`, true);
      const a0 = name === 'pd_init' ? {} : args; // project_dir(폴더 만들기)는 뺌
      const a = a0 && typeof a0 === 'object' && Object.keys(a0).length === 1 && a0.params && typeof a0.params === 'object' ? a0.params : a0; // 설치한 MCP 모양({ params })으로 와도 같은 납작한 인자로
      if (name.startsWith('pd_create_') && (Number(a.x) > 10000 || Number(a.y) > 10000)) return done('x·y는 0~10000', true);
      if (av.pd.route === 'installed-mcp') {
        const r = await hub({ server: 'pd', tool: name, args: pdMcpArgs(name, a), timeout: 30 }, 60000).catch((e) => ({ ok: false, error: e.message }));
        rec.route = 'installed-mcp';
        if (r && r.ok) { if (!r.isError && name !== 'pd_get_state' && name !== 'pd_init') run.writes.pd.push({ tool: name, at: rec.at }); return done(r.text, !!r.isError); }
        rec.route = 'direct'; rec.fallback = String((r && r.error) || '').slice(0, 200);
      }
      rec.route = rec.route || 'direct';
      if (name === 'pd_init') return done('앱 안 Pd: 준비됨. pd_read_canvas로 지금 캔버스를 읽고, 새 상자 번호는 지금 상자 수부터예요.');
      if (name === 'pd_get_state' || name === 'pd_resync_index') { const g = await pd.ask({ op: 'graph' }).catch((e) => ({ ok: false, error: e.message })); return g && g.ok ? done(g.graph) : done((g && g.error) || 'Pd 답 없음', true); }
      const f = pdDirectFudi(name, a);
      if (f.error) return done(f.error, true);
      const n = pd.bridge.inject(f.fudi, 'ai-direct');
      if (!n) return done(`앱이 이 글을 받지 않았어요: ${pd.bridge.stats().lastReject}`, true);
      run.writes.pd.push({ tool: name, at: rec.at });
      return done(JSON.stringify({ ok: true, sent: f.fudi }));
    }
    if (name.startsWith('td_') && av.td?.ok) {
      rec.target = 'td';
      if (name === 'td_build') {
        const b = tdBuildCode(args);
        if (b.error) return done(b.error, true);
        const r = await hub({ server: 'td', tool: 'execute_code', args: { code: b.code }, timeout: 60 }, 120000).catch((e) => ({ ok: false, error: e.message }));
        if (!r || !r.ok) { if (r && r.unknown) run.writes.td.push(...b.paths.map((p) => ({ path: p, unknown: true, at: rec.at }))); return done((r && r.error) || 'TD 답 없음', true); }
        if (!r.isError) run.writes.td.push(...b.paths.map((p) => ({ path: p, at: rec.at })));
        return done(r.text, !!r.isError);
      }
      const tool = name.slice(3);
      if (!READ_PREFIX.test(tool) || !av.td.tools.includes(tool)) return done(`TD는 읽기 도구와 td_build만: ${tool}`, true);
      const r = await hub({ server: 'td', tool, args, timeout: 30 }, 60000).catch((e) => ({ ok: false, error: e.message }));
      return r && r.ok ? done(r.text, !!r.isError) : done((r && r.error) || 'TD 답 없음', true);
    }
    return done(`쓸 수 없는 도구: ${name}`, true);
  }

  function summarize(run) {
    const per = {};
    for (const [k, v] of Object.entries(run.servers)) per[k] = { ok: v.ok, why: v.why || '', route: v.route || (v.ok ? 'installed-mcp' : ''), ...(v.off ? { off: true } : {}) }; // PC-CARD-01: off(이번 부름에서 뺀 것)를 화면까지
    // PK-18: writes.blender = 지금도 장면에 있는 쓰기(실행기가 마지막으로 멈춘 뒤에 끝난 것) · lost.blender = 그 전에 끝나 멈춤과 함께 사라진 것
    const down = run.blenderDown, lostB = down ? run.writes.blender.filter((w) => (w.t ?? w.at) <= down.at).length : 0;
    if (down && per.blender) per.blender = { ...per.blender, down: `짓는 도중 앱 안 Blender 실행기가 멈췄어요(${down.why}) — 다시 켠 실행기는 작품의 사본을 다시 열어요${lostB ? ` · 그 전에 MCP로 고친 ${lostB}번은 사라짐` : ''}` };
    return { at: run.started, servers: per, calls: run.calls.length, tools: run.calls.map((c) => ({ name: c.name, ok: c.ok, route: c.route })), writes: { blender: run.writes.blender.length - lostB, max: run.writes.max.length, td: run.writes.td.length, pd: run.writes.pd.length, app: run.writes.app.length }, ...(lostB ? { lost: { blender: lostB } } : {}), undone: false };
  }

  async function finish(run) {
    if (run.done) return run.part ? parts[run.part].rec : last;
    run.done = true;
    if (run.offCar) { const off = run.offCar; run.offCar = null; off(); } // 멈춤 듣기는 여기까지(PK-18 — 아래 log가 실행기를 다시 켜는 것은 멈춤이 아님)
    if (run.server) await new Promise((res) => run.server.close(() => res()));
    if (pd && run.servers.pd?.ok) await pd.bridge.close(); // 부름이 끝나면 3000을 닫음(SPEED-PAR-01: Pd를 쓴 부름만 — 동시에 도는 Pd 부름을 끊지 않게)
    if (run.dir) { try { fs.rmSync(run.dir, { recursive: true, force: true }); } catch { /* 임시 */ } }
    // Blender: 설치한 MCP로 쓴 것은 사이드카 기록에서 이 부름 뒤 것을 찾아 되돌릴 번호를 정함
    if (car && run.servers.blender?.ok) {
      const lg = await car.internal({ type: 'mcp', action: 'log', gen: { work: 'ai-mcp', seq: 0 } }).catch(() => null);
      const mine = lg && lg.ok ? lg.entries.filter((e) => e.at * 1000 >= run.started - 1000) : [];
      run.blenderFirst = mine.length ? mine[0].id : null;
      await car.internal({ type: 'mcp', action: 'stop', gen: { work: 'ai-mcp', seq: 0 } }).catch(() => null); // 부름이 끝나면 9876을 닫음
    }
    const rec = { ...summarize(run), used: true, undo: { blender: run.blenderFirst ?? null, max: run.writes.max.map((w) => w.varname), td: run.writes.td.map((w) => w.path), pd: run.writes.pd.length && run.servers.pd?.ok ? run.servers.pd.mark : null } };
    if (run.part) { parts[run.part] = { rec, started: run.started, ended: now() }; return rec; }
    last = rec;
    return last;
  }

  /** 본래 부름과 겹쳐 돈 프로그램별 부름(끝나지 않았거나 본래 부름이 시작한 뒤 끝남) — 지난 짓기의 것은 섞지 않음 */
  const liveParts = () => (last ? Object.entries(parts).filter(([, p]) => p.ended == null || p.ended >= last.at) : []);
  /** 화면이 보는 기록: 본래 부름 + 프로그램별 부름(그 앱 칸은 그 부름의 결과 · 도구 수·지은 것은 더함) */
  function merged() {
    const ps = liveParts();
    if (!last || !ps.length) return last;
    const servers = { ...last.servers }, writes = { ...last.writes };
    let calls = last.calls, tools = [...last.tools], used = last.used;
    for (const [k, p] of ps) {
      if (p.rec.servers[k]) servers[k] = p.rec.servers[k];
      calls += p.rec.calls; tools = tools.concat(p.rec.tools); used = used || p.rec.used;
      for (const w of Object.keys(writes)) writes[w] += p.rec.writes[w] || 0;
    }
    return { ...last, used, servers, calls, tools, writes, parts: ps.map(([k]) => k) };
  }

  /** 마지막 짓기(본래 부름 + 겹쳐 돈 프로그램별 부름)가 바깥에 지은 것을 거꾸로(TD → Max → Pd → Blender) 되돌림 */
  async function undoLast() {
    const recs = [last, ...liveParts().map(([, p]) => p.rec)].filter((r) => r && r.undo && !r.undone);
    if (!last || last.undone || !recs.length) return { ok: false, detail: '되돌릴 AI MCP 작업이 없어요' };
    const out = [];
    for (const r of recs) { out.push(...await undoOne(r.undo)); r.undone = true; }
    last = { ...last, undone: true };
    return { ok: true, detail: out.join(' · ') || '되돌릴 것이 없었어요' };
  }
  async function undoOne(u) {
    const out = [];
    if (u.td.length && hub) {
      const r = await hub({ server: 'td', tool: 'execute_code', args: { code: tdUndoCode(u.td) }, timeout: 60 }, 120000).catch((e) => ({ ok: false, error: e.message }));
      out.push(`TD: ${r && r.ok && !r.isError ? '지움' : `못 지움(${(r && (r.error || r.text)) || ''})`.slice(0, 200)}`);
    }
    if (u.max.length && hub) {
      const r = await hub({ server: 'max', remove: u.max, timeout: 30 }, 120000).catch((e) => ({ ok: false, error: e.message }));
      out.push(`Max: ${r && r.ok ? r.text : `못 지움(${(r && r.error) || ''})`.slice(0, 200)}`);
    }
    if (u.pd != null && pd) {
      const r = await pd.ask({ op: 'revert', mark: u.pd }).catch((e) => ({ ok: false, error: e.message }));
      out.push(`Pd: ${r && r.ok ? '부름 전 패치로' : `못 되돌림(${(r && r.error) || ''})`.slice(0, 200)}`);
    }
    if (u.blender != null && car) {
      const r = await car.internal({ type: 'mcp', action: 'revert', entry: u.blender, gen: { work: 'ai-mcp', seq: 0 } });
      out.push(`Blender: ${r.ok ? '실행 전 장면으로' : `못 되돌림(${r.error})`}`);
    }
    return out;
  }

  /** PICK-APPS-01: 긴 부름 전 빠른 확인(고른 앱만 · 안 붙은 TD·Max는 그 앱만 깨움) */
  const check = (apps) => checkApps({ car, pd, ensure: hub ? ensure : null, wake }, apps);
  return { prepare, check, undoLast, last: merged, _call: call, _servers: servers, _run: () => current };
}

/** 앱 본체(main.cjs)가 실행기를 쓸 때 켜는 관리자를 늦게 잡음 — 부를 때마다 그때의 관리자(PK-18: 멈춤 듣기 onStatus 포함) */
const lazyCar = (get) => ({ internal: (r) => get().internal(r), status: () => get().status(), onStatus: (f) => get().onStatus(f) });

module.exports = { createAiMcp, lazyCar, tdBuildCode, tdUndoCode, pdDirectFudi, pdMcpArgs, PD_TOOLS, BLENDER_MCP_PORT, PROXY };
