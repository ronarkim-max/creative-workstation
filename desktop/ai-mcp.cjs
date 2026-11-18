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
 * 끝나면 이번 부름의 기록(도구·대상·성공·되돌릴 것)을 남기고, undoLast()가 거꾸로 되돌린다(Blender = 실행 전 장면, Max = 더한 물체 지움, TD = 만든 것 지움).
 * 쓸 수 있는 MCP가 하나도 없으면 그 이유를 남기고 지금 방식(도구 없이 계획만)으로.
 */
const net = require('node:net');
const crypto = require('node:crypto');
const path = require('node:path');

const PROXY = path.join(__dirname, 'ai-mcp-proxy.cjs');
const BLENDER_MCP_PORT = 9876;
const READ_PREFIX = /^(get|list|read|describe|find|search|inspect)_/;
const MAX_WRITE = new Set(['add_max_object', 'connect_max_objects', 'set_number', 'set_message_text', 'set_object_attribute', 'remove_max_object']);
const TD_TYPE = /^[a-z][A-Za-z0-9]{1,40}(TOP|CHOP|SOP|DAT|COMP|MAT|POP)$/;
const NAME = /^[A-Za-z][A-Za-z0-9_]{0,40}$/;
const PAR = /^[a-z][a-z0-9]{0,30}$/;
const MAX_CALLS = 120;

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
 */
function createAiMcp({ hub = null, ensure = null, car = null, node, fs = require('node:fs'), os = require('node:os'), now = Date.now } = {}) {
  let last = null; // 마지막 부름의 기록(화면·되돌리기)

  async function servers() {
    const out = {};
    // blender — 앱 안 Blender: 열린 장면이 있어야
    if (car) {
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
    for (const t of ['td', 'max']) {
      if (!hub || !ensure) { out[t] = { ok: false, why: 'MCP 허브가 없어요' }; continue; }
      const e = await ensure(t).catch((x) => ({ ok: false, detail: x.message }));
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
    if (av.max?.ok) for (const t of av.max.tools) {
      if (!READ_PREFIX.test(t) && !MAX_WRITE.has(t) && t !== 'check_signal_safety') continue;
      tools.push({ name: `max_${t}`, description: `Max(우리 패치 안) ${t}${t === 'add_max_object' ? ' — varname은 cwai_로 시작' : ''}${MAX_WRITE.has(t) && t !== 'add_max_object' ? ' — 이번에 AI가 더한 물체에만' : ''}`, inputSchema: av.max.schemas[t] || { type: 'object' } });
    }
    if (av.td?.ok) {
      for (const t of av.td.tools) if (READ_PREFIX.test(t)) tools.push({ name: `td_${t}`, description: `TouchDesigner 읽기 ${t}`, inputSchema: av.td.schemas[t] || { type: 'object' } });
      tools.push({ name: 'td_build', description: 'TouchDesigner /cw_ai 안에 연산자를 짓고 잇기(선언형). nodes:[{type:"noiseTOP", name:"n1", params:{period:2}}], connect:[{from:"n1", to:"out1", input:0}]. /cw_ai 밖은 못 건드림', inputSchema: { type: 'object', properties: { nodes: { type: 'array' }, connect: { type: 'array' } }, required: ['nodes'] } });
    }
    return tools;
  }

  /** 한 부름 시작: 다리 서버 + MCP 설정 파일. 쓸 MCP가 없으면 { used: false, why } */
  async function prepare() {
    const started = now();
    const av = await servers();
    const tools = toolList(av);
    const run = { started, servers: av, calls: [], writes: { blender: [], max: [], td: [] }, done: false };
    last = { ...summarize(run), used: false };
    if (!tools.length) { last.why = Object.entries(av).map(([k, v]) => `${k}: ${v.why}`).join(' · '); return { used: false, why: last.why, finish: async () => last }; }
    const n = node();
    if (!n) {
      if (car && av.blender?.ok) await car.internal({ type: 'mcp', action: 'stop', gen: { work: 'ai-mcp', seq: 0 } }).catch(() => null);
      last.why = 'MCP 프록시를 돌릴 node가 없어요'; return { used: false, why: last.why, finish: async () => last };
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
      note: noteFor(av),
      finish: () => finish(run),
    };
  }

  function noteFor(av) {
    const l = [];
    if (av.blender?.ok) l.push(`- Blender (the app's own Blender, scene ${av.blender.scene}): blender_get_scene_info, blender_get_object_info, blender_execute_code`);
    if (av.td?.ok) l.push('- TouchDesigner: td_* read tools, td_build (inside /cw_ai only)');
    if (av.max?.ok) l.push('- Max: max_* tools (our own patch; new objects need varname starting cwai_)');
    return `You have MCP tools (server "cw") that reach the user's real programs. ALWAYS use them: first read what is there, then build what the request asks in those programs, then answer with the JSON.\n${l.join('\n')}\nThe person can undo everything you build there in one step.`;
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
        if (r && r.ok) { if (kind === 'execute_code') run.writes.blender.push({ via: 'installed-mcp', at: rec.at }); return done(r.text, !!r.isError); }
        rec.route = 'direct'; rec.fallback = String((r && r.error) || '').slice(0, 200); // 설치한 MCP가 이번에 실패 → 같은 명령을 바로
      }
      const r = await car.internal({ type: 'mcp', action: 'command', command: { type: kind, params: kind === 'execute_code' ? { code: args.code } : kind === 'get_object_info' ? { name: args.name } : {} }, gen: { work: 'ai-mcp', seq: 0 } });
      rec.route = rec.route || 'direct';
      if (!r.ok) return done(r.error, true);
      const a = r.answer;
      if (kind === 'execute_code' && a.result && Number.isInteger(a.result.entry)) run.writes.blender.push({ entry: a.result.entry, at: rec.at });
      if (kind === 'execute_code' && Number.isInteger(a.entry)) run.writes.blender.push({ entry: a.entry, at: rec.at, failed: true });
      return a.status === 'success' ? done(JSON.stringify(a.result)) : done(a.message, true);
    }
    if (name.startsWith('max_') && av.max?.ok) {
      const tool = name.slice(4);
      rec.target = 'max';
      if (!av.max.tools.includes(tool)) return done(`Max MCP에 없는 도구: ${tool}`, true);
      const mine = new Set(run.writes.max.map((w) => w.varname));
      if (tool === 'add_max_object') {
        if (typeof args.varname !== 'string' || !/^cwai_[A-Za-z0-9_]{1,40}$/.test(args.varname)) return done('varname은 cwai_로 시작해야 해요(이번에 AI가 더한 것만 되돌리려고)', true);
        if (mine.has(args.varname)) return done('이미 더한 varname이에요', true);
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
    for (const [k, v] of Object.entries(run.servers)) per[k] = { ok: v.ok, why: v.why || '', route: v.route || (v.ok ? 'installed-mcp' : '') };
    return { at: run.started, servers: per, calls: run.calls.length, tools: run.calls.map((c) => ({ name: c.name, ok: c.ok, route: c.route })), writes: { blender: run.writes.blender.length, max: run.writes.max.length, td: run.writes.td.length }, undone: false };
  }

  async function finish(run) {
    if (run.done) return last;
    run.done = true;
    if (run.server) await new Promise((res) => run.server.close(() => res()));
    if (run.dir) { try { fs.rmSync(run.dir, { recursive: true, force: true }); } catch { /* 임시 */ } }
    // Blender: 설치한 MCP로 쓴 것은 사이드카 기록에서 이 부름 뒤 것을 찾아 되돌릴 번호를 정함
    if (car && run.servers.blender?.ok) {
      const lg = await car.internal({ type: 'mcp', action: 'log', gen: { work: 'ai-mcp', seq: 0 } }).catch(() => null);
      const mine = lg && lg.ok ? lg.entries.filter((e) => e.at * 1000 >= run.started - 1000) : [];
      run.blenderFirst = mine.length ? mine[0].id : null;
      await car.internal({ type: 'mcp', action: 'stop', gen: { work: 'ai-mcp', seq: 0 } }).catch(() => null); // 부름이 끝나면 9876을 닫음
    }
    last = { ...summarize(run), used: true, undo: { blender: run.blenderFirst ?? null, max: run.writes.max.map((w) => w.varname), td: run.writes.td.map((w) => w.path) } };
    return last;
  }

  /** 마지막 부름이 바깥에 지은 것을 거꾸로(TD → Max → Blender) 되돌림 */
  async function undoLast() {
    if (!last || !last.undo || last.undone) return { ok: false, detail: '되돌릴 AI MCP 작업이 없어요' };
    const u = last.undo, out = [];
    if (u.td.length && hub) {
      const r = await hub({ server: 'td', tool: 'execute_code', args: { code: tdUndoCode(u.td) }, timeout: 60 }, 120000).catch((e) => ({ ok: false, error: e.message }));
      out.push(`TD: ${r && r.ok && !r.isError ? '지움' : `못 지움(${(r && (r.error || r.text)) || ''})`.slice(0, 200)}`);
    }
    if (u.max.length && hub) {
      const r = await hub({ server: 'max', remove: u.max, timeout: 30 }, 120000).catch((e) => ({ ok: false, error: e.message }));
      out.push(`Max: ${r && r.ok ? r.text : `못 지움(${(r && r.error) || ''})`.slice(0, 200)}`);
    }
    if (u.blender != null && car) {
      const r = await car.internal({ type: 'mcp', action: 'revert', entry: u.blender, gen: { work: 'ai-mcp', seq: 0 } });
      out.push(`Blender: ${r.ok ? '실행 전 장면으로' : `못 되돌림(${r.error})`}`);
    }
    last = { ...last, undone: true };
    return { ok: true, detail: out.join(' · ') || '되돌릴 것이 없었어요' };
  }

  return { prepare, undoLast, last: () => last, _call: call, _servers: servers };
}

module.exports = { createAiMcp, tdBuildCode, tdUndoCode, BLENDER_MCP_PORT, PROXY };
