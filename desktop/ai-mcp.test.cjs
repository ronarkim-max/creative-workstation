// AI-MCP-01(사용자 11-18 23:06 "항상 MCP를 사용하게 해") — AI 부름의 MCP 다리. 등급: 가짜 MCP 허브·가짜 사이드카·가짜 claude(진짜 프록시 프로세스·진짜 TCP·진짜 JSON-RPC).
// 확인: ① Claude 부름에 이 부름만의 MCP 설정·그 도구만 허락·셸/파일 쓰기 막음 ② 프록시가 앱 다리로만 닿고 틀린 비밀은 거절 ③ 정책 — Blender는 설치한 MCP 길,
// Max는 cwai_ 물체만 쓰기, TD는 읽기 + td_build(틀 코드, /cw_ai 안)만 · AI 코드 execute_code는 TD에 그대로 안 감 ④ 기록·되돌리기(TD → Max → Blender)
// ⑤ 쓸 MCP가 없으면 이유를 남기고 지금 방식(plan 권한) ⑥ Codex는 MCP 없음(이유).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), net = require('node:net');

const fake = fs.mkdtempSync(path.join(os.tmpdir(), 'cw-fake-mcp-cli-'));
const LOG = path.join(fake, 'log.json');
// 가짜 claude: 받은 인자를 남기고, --mcp-config의 서버(진짜 프록시)를 띄워 JSON-RPC로 도구 목록·호출을 한 뒤 JSON 답
const claudeSrc = `#!/usr/bin/env node
const fs=require('fs'),cp=require('child_process');let s='';process.stdin.on('data',d=>s+=d).on('end',async()=>{
const a=process.argv.slice(2);const log={args:a,prompt:s.slice(0,6000),calls:[]};const i=a.indexOf('--mcp-config');
if(i>=0){const cfg=JSON.parse(fs.readFileSync(a[i+1],'utf8')).mcpServers.cw;const p=cp.spawn(cfg.command,cfg.args,{env:{...process.env,...cfg.env},stdio:['pipe','pipe','inherit']});
let buf='',n=1;const wait=new Map();p.stdout.setEncoding('utf8');p.stdout.on('data',d=>{buf+=d;let k;while((k=buf.indexOf('\\n'))>=0){const m=JSON.parse(buf.slice(0,k));buf=buf.slice(k+1);const w=wait.get(m.id);if(w){wait.delete(m.id);w(m)}}});
const rpc=(method,params)=>new Promise(r=>{const id=n++;wait.set(id,r);p.stdin.write(JSON.stringify({jsonrpc:'2.0',id,method,params})+'\\n')});
await rpc('initialize',{protocolVersion:'2025-06-18',capabilities:{},clientInfo:{name:'fake',version:'0'}});p.stdin.write(JSON.stringify({jsonrpc:'2.0',method:'notifications/initialized'})+'\\n');
const l=await rpc('tools/list',{});log.tools=l.result.tools.map(t=>t.name);
for(const [name,args] of JSON.parse(process.env.CW_FAKE_CALLS||'[]')){const r=await rpc('tools/call',{name,arguments:args});log.calls.push({name,isError:r.result?r.result.isError:true,text:r.result?r.result.content[0].text:r.error.message})}
p.stdin.end();}
fs.writeFileSync(${JSON.stringify(LOG)},JSON.stringify(log));process.stdout.write(JSON.stringify({summary:'built',steps:[]}));});
`;
fs.writeFileSync(path.join(fake, 'claude'), claudeSrc, { mode: 0o755 });
const bin = (n) => { if (process.platform !== 'win32') return path.join(fake, n); const cmd = path.join(fake, `${n}.cmd`); fs.writeFileSync(cmd, `@"${process.execPath}" "%~dp0${n}" %*\r\n`); return cmd; };
process.env.CW_CLI_CLAUDE = bin('claude');
const c = require('./connections.cjs');
const { createAiMcp, tdBuildCode, tdUndoCode } = require('./ai-mcp.cjs');

function fakeCar({ opened = 'scene.blend' } = {}) {
  const seen = [];
  let entries = [], next = 1, listening = false;
  return {
    seen,
    status: () => ({ kind: 'embedded', state: 'ready', opened }),
    internal: async (r) => {
      seen.push(r);
      if (r.action === 'start') { listening = true; return { ok: true, type: 'mcp', listening: true, port: r.port }; }
      if (r.action === 'stop') { listening = false; return { ok: true, type: 'mcp', listening: false }; }
      if (r.action === 'log') return { ok: true, type: 'mcp', entries, hash: 'h' };
      if (r.action === 'revert') return entries.some((e) => e.id === r.entry) ? { ok: true, reverted: r.entry } : { ok: false, error: 'no entry' };
      if (r.action === 'command') {
        if (r.command.type === 'execute_code') { const id = next++; entries.push({ id, at: Date.now() / 1000 }); return { ok: true, answer: { status: 'success', result: { executed: true, entry: id, changed: true } } }; }
        return { ok: true, answer: { status: 'success', result: { name: 'Scene', objects: [{ name: 'Branches' }] } } };
      }
      return { ok: false, error: 'x' };
    },
    get listening() { return listening; },
    addEntry() { entries.push({ id: next++, at: Date.now() / 1000 }); },
  };
}
function fakeHub({ blender = true, td = true, max = true } = {}) {
  const seen = [];
  const hub = async (body) => {
    seen.push(body);
    if (body.list) {
      if (body.server === 'blender') return blender ? { ok: true, tools: ['get_scene_info', 'get_object_info', 'execute_blender_code', 'get_viewport_screenshot'] } : { ok: false, error: 'uv를 못 찾았어요' };
      if (body.server === 'td') return td ? { ok: true, tools: ['get_td_info', 'list_nodes', 'execute_code', 'delete_node'], schemas: { list_nodes: { type: 'object', properties: { path: { type: 'string' } } } } } : { ok: false, error: 'no td' };
      if (body.server === 'max') return max ? { ok: true, tools: ['get_objects_in_patch', 'add_max_object', 'connect_max_objects', 'set_number', 'remove_max_object', 'set_patch_lock'], schemas: {} } : { ok: false, error: 'no max' };
    }
    if (body.remove) return { ok: true, text: `removed ${body.remove.length} of ${body.remove.length} objects` };
    if (body.server === 'blender') { car.addEntry(); return { ok: true, text: '{"executed": true}', isError: false }; }
    return { ok: true, text: '{"success": true}', isError: false };
  };
  hub.seen = seen;
  return hub;
}
let car;

test('tdBuildCode: 선언형만 받고 /cw_ai 안 틀 코드 · 이상한 이름·값은 거절', () => {
  const ok = tdBuildCode({ nodes: [{ type: 'noiseTOP', name: 'n1', params: { period: 2, mono: true } }, { type: 'nullTOP', name: 'out1' }], connect: [{ from: 'n1', to: 'out1' }] });
  assert.ok(ok.code.includes("op('/cw_ai')") && ok.code.includes('json.loads('));
  assert.deepEqual(ok.paths, ['/cw_ai/n1', '/cw_ai/out1']);
  assert.ok(!ok.code.includes('noiseTOP\n'), '종류 이름은 JSON 안에만');
  for (const bad of [{ nodes: [] }, { nodes: [{ type: 'os.system', name: 'a' }] }, { nodes: [{ type: 'noiseTOP', name: '../x' }] }, { nodes: [{ type: 'noiseTOP', name: 'a', params: { 'p\nx': 1 } }] },
    { nodes: [{ type: 'noiseTOP', name: 'a', params: { p: 'a\nimport os' } }] }, { nodes: [{ type: 'noiseTOP', name: 'a' }, { type: 'noiseTOP', name: 'a' }] }]) assert.ok(tdBuildCode(bad).error, JSON.stringify(bad));
  assert.ok(tdUndoCode(['/cw_ai/n1', '/project1/x']).includes('/cw_ai/n1'));
  assert.ok(!tdUndoCode(['/cw_ai/n1', '/project1/x']).includes('/project1/x'), '/cw_ai 밖은 지우지 않음');
});

test('Claude 부름: MCP 설정·허락 도구·막은 도구 · 프록시로 정책 · 기록 · 되돌리기', async () => {
  car = fakeCar(); const hub = fakeHub();
  const ensured = [];
  c.setAiMcp(createAiMcp({ hub, ensure: async (t) => { ensured.push(t); return { ok: true }; }, car, node: () => ({ command: process.execPath }) }));
  process.env.CW_FAKE_CALLS = JSON.stringify([
    ['blender_get_scene_info', {}],
    ['blender_execute_code', { code: "import bpy\nbpy.ops.mesh.primitive_cube_add()" }],
    ['max_add_max_object', { varname: 'osc1', text: 'cycle~ 220' }],
    ['max_add_max_object', { varname: 'cwai_osc', text: 'cycle~ 220' }],
    ['max_set_number', { varname: 'human_dial', value: 3 }],
    ['max_set_number', { varname: 'cwai_osc', value: 3 }],
    ['max_set_patch_lock', { lock: 0 }],
    ['td_build', { nodes: [{ type: 'noiseTOP', name: 'n1' }] }],
    ['td_execute_code', { code: 'op("/").destroy()' }],
    ['td_list_nodes', { path: '/cw_ai' }],
  ]);
  try {
    const r = await c.postLocalAI({ model: 'cli:claude', messages: [{ role: 'system', content: 'sys' }, { role: 'user', content: 'make it' }], format: { type: 'object' } });
    assert.equal(JSON.parse(r.message.content).summary, 'built');
    const log = JSON.parse(fs.readFileSync(LOG, 'utf8'));
    const a = log.args;
    assert.ok(a.includes('--strict-mcp-config') && a.includes('--mcp-config'));
    assert.equal(a[a.indexOf('--permission-mode') + 1], 'default');
    const allowed = a[a.indexOf('--allowedTools') + 1].split(',');
    assert.ok(allowed.length > 3 && allowed.every((t) => t.startsWith('mcp__cw__')), '이 서버 도구만 허락');
    assert.ok(allowed.includes('mcp__cw__max_add_max_object') && allowed.includes('mcp__cw__max_connect_max_objects'), 'AI-XBUILD-MUST-01: Max MCP 도구가 허락 목록에'); // 11-20 PC 9판 '도구 0번' 원인 찾기
    assert.match(log.prompt, /must get something built in it/);
    assert.ok(a[a.indexOf('--disallowedTools') + 1].split(',').includes('Bash'));
    assert.match(log.prompt, /ALWAYS use them/);
    // 도구 목록: 정책 — TD execute_code·delete_node, Max set_patch_lock은 목록에 없음
    assert.ok(log.tools.includes('blender_execute_code') && log.tools.includes('td_build') && log.tools.includes('td_list_nodes') && log.tools.includes('max_add_max_object'));
    assert.ok(!log.tools.includes('td_execute_code') && !log.tools.includes('td_delete_node') && !log.tools.includes('max_set_patch_lock'));
    const by = Object.fromEntries(log.calls.map((x, i) => [i, x]));
    assert.equal(by[0].isError, false);
    assert.equal(by[1].isError, false);
    assert.equal(by[2].isError, true); assert.match(by[2].text, /cwai_/);
    assert.equal(by[3].isError, false);
    assert.equal(by[4].isError, true); assert.match(by[4].text, /이번에 AI가 더한/);
    assert.equal(by[5].isError, false);
    assert.equal(by[6].isError, true);
    assert.equal(by[7].isError, false);
    assert.equal(by[8].isError, true);
    assert.equal(by[9].isError, false);
    // 허브로 간 것: Blender는 설치한 MCP(execute_blender_code), TD 쓰기는 틀 코드만
    const sent = hub.seen.filter((b) => b.tool);
    assert.ok(sent.some((b) => b.server === 'blender' && b.tool === 'execute_blender_code'));
    const tdCode = sent.filter((b) => b.server === 'td' && b.tool === 'execute_code');
    assert.equal(tdCode.length, 1); assert.ok(tdCode[0].args.code.includes("op('/cw_ai')"));
    assert.ok(!sent.some((b) => b.args && String(b.args.code || '').includes('op("/").destroy()')), 'AI 코드는 TD에 안 감');
    assert.ok(!sent.some((b) => b.server === 'max' && b.tool === 'set_number' && b.args.varname === 'human_dial'));
    assert.deepEqual(ensured.sort(), ['max', 'td']);
    // 부름이 끝나면 9876 닫음 · 기록
    assert.equal(car.listening, false);
    const last = c.aiMcpLast();
    assert.equal(last.used, true); assert.equal(last.servers.blender.route, 'installed-mcp');
    assert.deepEqual(last.writes, { blender: 1, max: 1, td: 1, pd: 0, app: 0 }); // PD-LITE-01: pd 칸 · LIVE-BUILD-01: app 칸(이 시험엔 앱 안 Pd·작품 다리를 안 줌)
    // 되돌리기: TD → Max → Blender
    const u = await c.aiMcpUndo();
    assert.ok(u.ok, u.detail);
    const after = hub.seen.slice(-2);
    assert.ok(after[0].server === 'td' && after[0].args.code.includes('/cw_ai/n1'));
    assert.deepEqual(after[1].remove, ['cwai_osc']);
    assert.ok(car.seen.some((r) => r.action === 'revert'));
    assert.equal(c.aiMcpLast().undone, true);
    assert.equal((await c.aiMcpUndo()).ok, false, '두 번 되돌리지 않음');
  } finally { delete process.env.CW_FAKE_CALLS; c.setAiMcp(null); }
});

test('설치한 Blender MCP를 못 띄우면 같은 명령을 사이드카에 바로 · 이유 기록', async () => {
  car = fakeCar(); const hub = fakeHub({ blender: false, td: false, max: false });
  c.setAiMcp(createAiMcp({ hub, ensure: async () => ({ ok: false, detail: 'TouchDesigner가 앱에 이어져 있지 않아요' }), car, node: () => ({ command: process.execPath }) }));
  process.env.CW_FAKE_CALLS = JSON.stringify([['blender_execute_code', { code: 'import bpy' }]]);
  try {
    await c.postLocalAI({ model: 'cli:claude', messages: [{ role: 'user', content: 'x' }], format: {} });
    const log = JSON.parse(fs.readFileSync(LOG, 'utf8'));
    assert.deepEqual(log.tools.filter((t) => t.startsWith('blender_')), [ // CM-08 12-02 기본 켬: cm_* 도구가 함께 붙어도 직접 길 도구는 그대로
      'blender_get_scene_info', 'blender_get_object_info', 'blender_execute_code']);
    assert.equal(log.calls[0].isError, false);
    assert.ok(car.seen.some((r) => r.action === 'command' && r.command.type === 'execute_code'));
    const last = c.aiMcpLast();
    assert.equal(last.servers.blender.route, 'direct'); assert.match(last.servers.blender.why, /Blender MCP를 못 띄웠어요/);
    assert.match(last.servers.td.why, /이어져 있지 않아요/);
  } finally { delete process.env.CW_FAKE_CALLS; c.setAiMcp(null); }
});

test('쓸 MCP가 없으면 이유를 남기고 지금 방식(plan) · 다리가 없으면도', async () => {
  car = fakeCar({ opened: null });
  c.setAiMcp(createAiMcp({ hub: null, ensure: null, car, node: () => ({ command: process.execPath }) }));
  try {
    await c.postLocalAI({ model: 'cli:claude', messages: [{ role: 'user', content: 'x' }], format: {} });
    const a = JSON.parse(fs.readFileSync(LOG, 'utf8')).args;
    assert.equal(a[a.indexOf('--permission-mode') + 1], 'plan'); assert.ok(!a.includes('--mcp-config'));
    const last = c.aiMcpLast();
    assert.equal(last.used, false); assert.match(last.why, /열린 3D 장면이 없어요/);
  } finally { c.setAiMcp(null); }
  await c.postLocalAI({ model: 'cli:claude', messages: [{ role: 'user', content: 'x' }], format: {} });
  assert.match(c.aiMcpLast().why, /MCP 다리가 없어요/);
});

test('프록시 다리: 틀린 비밀은 거절', async () => {
  car = fakeCar(); const hub = fakeHub({ td: false, max: false });
  const m = createAiMcp({ hub, ensure: async () => ({ ok: false }), car, node: () => ({ command: process.execPath }) });
  const p = await m.prepare();
  assert.equal(p.used, true);
  const port = Number(JSON.parse(fs.readFileSync(p.config, 'utf8')).mcpServers.cw.env.CW_AI_MCP_PORT);
  const reply = await new Promise((res) => { const s = net.connect(port, '127.0.0.1'); let b = ''; s.on('data', (d) => { b += d; }); s.on('close', () => res(b)); s.write(JSON.stringify({ id: 1, token: 'nope', op: 'list' }) + '\n'); });
  assert.match(reply, /허락되지 않은 연결/);
  await p.finish();
  await assert.rejects(new Promise((res, rej) => { const s = net.connect(port, '127.0.0.1'); s.on('connect', () => { s.destroy(); res(); }); s.on('error', rej); }), '끝난 뒤에는 다리가 닫힘');
});

test('사이드카 관리자: 화면은 mcp status·log·revert만 — start·stop·command(코드·포트)는 앱 본체만', () => {
  const { vetRequest } = require('./blender-sidecar.cjs');
  const g = { work: 'w', seq: 0 }, ctx = { lastOpen: null, written: new Set() }, ex = () => false;
  for (const action of ['status', 'log', 'revert']) assert.ok(!vetRequest({ type: 'mcp', action, gen: g }, ctx, ex).error, action);
  for (const action of ['start', 'stop', 'command']) {
    assert.match(vetRequest({ type: 'mcp', action, gen: g }, ctx, ex).error, /앱 본체만/, action);
    assert.ok(!vetRequest({ type: 'mcp', action, gen: g }, ctx, ex, { internal: true }).error, `${action} internal`);
  }
  assert.ok(vetRequest({ type: 'mcp', action: 'rm', gen: g }, ctx, ex, { internal: true }).error);
});

test('AUTO-OPEN-01: 안 붙은 TD·Max는 깨워 보고 붙으면 그 도구를 · 못 붙은 앱은 이유와 함께 알림 · 고르기는 Claude 몫이라는 글', async () => {
  car = fakeCar(); const hub = fakeHub();
  const up = new Set(), woke = [];
  const m = createAiMcp({ hub, ensure: async (t) => (up.has(t) ? { ok: true } : { ok: false, detail: `${t} 안 붙음` }), wake: async (t) => { woke.push(t); if (t === 'td') { up.add('td'); return { ok: true, woke: true }; } return { ok: false, detail: '이 컴퓨터에 설치되어 있지 않아요' }; }, car, node: () => ({ command: process.execPath }) });
  const p = await m.prepare();
  try {
    assert.deepEqual(woke.sort(), ['max', 'td'], '안 붙은 둘 다 깨워 봄');
    assert.ok(p.tools.some((t) => t.startsWith('td_')), 'TD는 깨운 뒤 붙어 도구가 생김');
    assert.ok(!p.tools.some((t) => t.startsWith('max_')), 'Max는 못 붙어 도구 없음');
    assert.match(p.note, /Choose the programs yourself/);
    assert.match(p.note, /Not available right now[^\n]*Max \(이 컴퓨터에 설치되어 있지 않아요\)/);
    assert.doesNotMatch(p.note, /Not available right now[^\n]*TouchDesigner/);
  } finally { await p.finish(); }
});

test('AUTO-OPEN-01: 이미 붙어 있으면 깨우지 않음', async () => {
  car = fakeCar(); const hub = fakeHub();
  const woke = [];
  const m = createAiMcp({ hub, ensure: async () => ({ ok: true }), wake: async (t) => { woke.push(t); return { ok: true }; }, car, node: () => ({ command: process.execPath }) });
  const p = await m.prepare();
  try { assert.deepEqual(woke, []); assert.doesNotMatch(p.note, /Not available right now[^\n]*(TouchDesigner|Max )/); assert.match(p.note, /Not available right now[^\n]*Pure Data/, '이 시험엔 Pd가 없음 — 그것만 알림'); } finally { await p.finish(); }
});

test('PICK-APPS-01: 사람이 고른 앱만 붙임 — 안 고른 TD·Max는 묻지도 깨우지도 않고, Claude에게 뺐다고 알림', async () => {
  car = fakeCar(); const hub = fakeHub();
  const asked = [], woke = [];
  const m = createAiMcp({ hub, ensure: async (t) => { asked.push(t); return { ok: false, detail: '안 붙음' }; }, wake: async (t) => { woke.push(t); return { ok: false, detail: 'x' }; }, car, node: () => ({ command: process.execPath }) });
  const p = await m.prepare({ apps: ['blender'] });
  try {
    assert.deepEqual(asked, [], 'TD·Max 연결을 묻지 않음');
    assert.deepEqual(woke, [], 'TD·Max를 켜지 않음');
    assert.ok(p.tools.some((t) => t.startsWith('blender_')), 'Blender 도구는 붙음');
    assert.ok(!p.tools.some((t) => /^(td_|max_)/.test(t)));
    assert.match(p.note, /The person chose which programs to use this time: Blender\./);
    assert.match(p.note, /chose NOT to use: TouchDesigner, Pure Data, Max/);
    assert.doesNotMatch(p.note, /Choose the programs yourself/);
    assert.doesNotMatch(p.note, /Not available right now[^\n]*(TouchDesigner|Max )/, '뺀 앱을 "못 씀"으로 섞지 않음');
  } finally { await p.finish(); }
  await assert.rejects(() => m.prepare({ apps: ['blender', 'blender'] }), /apps must be/);
  await assert.rejects(() => m.prepare({ apps: ['ableton'] }), /apps must be/);
});

test('PICK-APPS-01: 긴 부름 전 확인(check) — 고른 앱만 · 안 붙은 Max는 그 앱만 깨워 보고 이유를 돌려줌', async () => {
  car = fakeCar(); const hub = fakeHub();
  const woke = [];
  const m = createAiMcp({ hub, ensure: async (t) => (t === 'td' ? { ok: true } : { ok: false, detail: 'Max 안 붙음' }), wake: async (t) => { woke.push(t); return { ok: false, detail: 'Max 다리 패치가 안 열렸어요' }; }, car, node: () => ({ command: process.execPath }) });
  const r = await m.check(['td', 'max']);
  assert.deepEqual(Object.keys(r).sort(), ['max', 'td']);
  assert.equal(r.td.ok, true);
  assert.deepEqual(r.max, { ok: false, why: 'Max 다리 패치가 안 열렸어요' });
  assert.deepEqual(woke, ['max']);
});

test('SPEED-PAR-01: 프로그램별 부름(withApp:false)은 앱 안 작품 도구를 안 붙임 · Pd를 안 쓴 부름이 끝나도 Pd 다리를 닫지 않음', async () => {
  car = fakeCar(); const hub = fakeHub();
  let closed = 0, readyAsked = 0;
  const pd = { ask: async () => ({ ok: true, track: 't', objects: 0, mark: 'm' }), bridge: { open: async () => ({ ok: true }), close: async () => { closed++; } } };
  const work = { ask: async () => { readyAsked++; return { ok: true, text: '첫 짓기 중' }; } };
  const m = createAiMcp({ hub, car, pd, work, node: () => ({ command: process.execPath }) });
  const p = await m.prepare({ apps: ['blender'], withApp: false });
  try {
    assert.equal(readyAsked, 0); assert.ok(!p.tools.some((t) => t.startsWith('app_'))); assert.ok(p.tools.some((t) => t.startsWith('blender_')));
  } finally { await p.finish(); }
  assert.equal(closed, 0, 'Blender만 쓴 부름이 Pd 다리를 닫지 않음');
  const q = await m.prepare({ apps: ['blender'] });
  try { assert.equal(readyAsked, 1); assert.ok(q.tools.includes('app_apply_steps')); } finally { await q.finish(); }
});

test('PC-CARD-01(PC 11-22 09:55): 동시 짓기 — 카드 기록은 본래 부름 + 프로그램별 부름을 합침(늦게 끝난 Pd 부름이 덮지 않음) · 사람이 뺀 Max만 off · 되돌리기는 모두', async () => {
  car = fakeCar(); const base = fakeHub();
  const hub = async (b) => (b.list && b.server === 'pd' ? { ok: true, tools: ['pd_init', 'pd_create_object'], schemas: {} } : base(b));
  const pd = { ask: async () => ({ ok: true, track: 't', objects: 0, mark: 'm' }), bridge: { open: async () => ({ ok: true }), close: async () => {} } };
  const work = { ask: async () => ({ ok: true, text: '첫 짓기 중' }) };
  const m = createAiMcp({ hub, ensure: async () => ({ ok: true }), car, pd, work, node: () => ({ command: process.execPath }) });
  // 사람이 Blender·TD·Pd·Max를 골랐고 Max는 '빼고 계속'으로 빠짐 → 화면은 Blender·TD·Pd 부름만 띄우고(ai-parallel-build partsStart) 본래 부름은 apps:[]
  const parts = []; for (const a of ['blender', 'td', 'pd']) parts.push(await m.prepare({ apps: [a], withApp: false }));
  const main = await m.prepare({ apps: [] });
  await main.finish(); for (const p of parts) await p.finish(); // Pd가 가장 늦게 끝남(PC 그대로)
  const r = m.last();
  assert.equal(r.servers.blender.ok, true, 'Blender 부름의 결과 — 사람이 뺀 것이 아님');
  assert.equal(r.servers.td.ok, true);
  assert.equal(r.servers.pd.ok, true);
  assert.equal(r.servers.app.ok, true, '앱 안 노드는 본래 부름의 결과(Pd 부름의 "한 프로그램만"이 아님)');
  assert.equal(r.servers.max.ok, false); assert.equal(r.servers.max.off, true, '사람이 뺀 Max만 off');
  for (const k of ['blender', 'td', 'pd', 'app']) assert.ok(!r.servers[k].off, `${k}는 off가 아님`);
  // 다음 부름(동시 아님)에는 지난 프로그램별 부름이 섞이지 않음
  await new Promise((res) => setTimeout(res, 5));
  const next = await m.prepare({ apps: ['blender'] }); await next.finish();
  const r2 = m.last();
  assert.equal(r2.servers.td.off, true, '지난 TD 부름 결과를 다음 부름에 섞지 않음');
  assert.equal(r2.servers.blender.ok, true);
  // 되돌리기: 프로그램별 부름(Blender)이 지은 것도 — 늦게 끝난 Pd 부름만이 아니라
  const parts2 = []; for (const a of ['blender', 'pd']) parts2.push(await m.prepare({ apps: [a], withApp: false }));
  const main2 = await m.prepare({ apps: [] });
  car.addEntry(); // Blender 부름 동안 MCP로 고친 것 하나
  await main2.finish(); for (const p of parts2) await p.finish();
  const u = await m.undoLast();
  assert.equal(u.ok, true);
  assert.match(u.detail, /Blender: 실행 전 장면으로/, 'Blender 부름이 지은 것을 되돌림');
  assert.equal(m.last().undone, true);
  assert.equal((await m.undoLast()).ok, false, '두 번 되돌리지 않음');
});

test('AI-MAX-LINK-01: Max가 붙으면 Claude 글에 월드 시계 받기([udpreceive 7405] → [route /cw/world/beat …])와 박 맞추기 — 앱이 보내는 포트·주소 그대로 · 안 붙으면 없음', async () => {
  car = fakeCar();
  const { MAX_MCP_NOTE } = require('./mcp-ai-build.cjs');
  const { SEQ_PORTS } = require('./connections-seq.cjs');
  const on = await createAiMcp({ hub: fakeHub(), ensure: async () => ({ ok: true }), car, node: () => ({ command: process.execPath }) }).prepare();
  try {
    assert.ok(on.note.includes(MAX_MCP_NOTE));
    assert.match(on.note, /\[udpreceive 7405\] -> \[route \/cw\/world\/beat \/cw\/world\/playing\]/);
    assert.match(on.note, /not a free \[metro\]/);
    assert.equal(SEQ_PORTS.max, 7405, '월드 시계가 실제로 가는 포트(connections-seq streamSeq)');
  } finally { await on.finish(); }
  const off = await createAiMcp({ hub: fakeHub(), ensure: async (t) => (t === 'max' ? { ok: false, detail: '안 붙음' } : { ok: true }), car, node: () => ({ command: process.execPath }) }).prepare();
  try { assert.doesNotMatch(off.note, /\/cw\/world\/beat/); } finally { await off.finish(); }
});

test('PK-18 짓는 도중 앱 안 Blender 실행기가 멈추면: 멈추기 전에 끝난 MCP 쓰기는 사라진 것(lost)으로 · 다시 켠 뒤 쓰기만 지은 것 · 이유 한 줄 · 화면 줄도 그렇게', async () => {
  car = fakeCar(); const hub = fakeHub({ blender: false, td: false, max: false });
  const subs = new Set(); car.onStatus = (f) => { subs.add(f); return () => subs.delete(f); };
  const m = createAiMcp({ hub, car, node: () => ({ command: process.execPath }) });
  const p = await m.prepare({ apps: ['blender'], withApp: false });
  assert.equal(p.used, true); assert.equal(subs.size, 1);
  const run = m._run();
  assert.equal((await m._call(run, run.servers, 'blender_execute_code', { code: 'import bpy' })).isError, false);
  await new Promise((r) => setTimeout(r, 5));
  for (const f of subs) f({ state: 'crashed', detail: '멈춤(code -, SIGKILL)' });
  await new Promise((r) => setTimeout(r, 5));
  assert.equal((await m._call(run, run.servers, 'blender_execute_code', { code: 'import bpy' })).isError, false); // 다시 켠 실행기에서 지음 = 남음
  const rec = await p.finish();
  assert.equal(subs.size, 0); // 부름이 끝나면 듣기를 뗌
  assert.equal(rec.writes.blender, 1); assert.deepEqual(rec.lost, { blender: 1 });
  assert.match(rec.servers.blender.down, /짓는 도중 앱 안 Blender 실행기가 멈췄어요\(멈춤\(code -, SIGKILL\)\).*1번은 사라짐/);
  // 멈춤이 없으면 lost 없음(예전 그대로)
  car = fakeCar(); car.onStatus = () => () => undefined;
  const m2 = createAiMcp({ hub, car, node: () => ({ command: process.execPath }) });
  const p2 = await m2.prepare({ apps: ['blender'], withApp: false }), run2 = m2._run();
  await m2._call(run2, run2.servers, 'blender_execute_code', { code: 'import bpy' });
  const rec2 = await p2.finish();
  assert.equal(rec2.writes.blender, 1); assert.equal(rec2.lost, undefined); assert.equal(rec2.servers.blender.down, undefined);
});

test('PD-INTEG: Pd가 켜진 부름에 pd_apply·pd_run_code가 붙고, 거래 하나 = 화면 set 한 번 · 지은 것 1번 · 소리 검사 줄이 기록에(진짜 Pd)', { skip: fs.existsSync(require('./patch-control-pd.cjs').DEFAULT_BIN) ? false : 'pd-serve 없음' }, async () => {
  car = fakeCar(); const base = fakeHub({ blender: false, td: false, max: false }); const hub = async (b) => (b.server === 'pd' ? { ok: false, error: '설치한 Pd MCP 없음' } : base(b));
  let patch = 'obj 20 20 osc~ 440;\nobj 20 80 dac~;', sets = 0;
  const { PdServe } = require('./patch-control-pd.cjs'); const probePd = new PdServe(); let cleanup = async () => {};
  const pd = { bridge: { open: async () => ({ ok: true }), close: async () => {}, inject: () => 1 }, ask: async (q) => {
    if (q.op === 'mark') return { ok: true, track: 't', objects: 2, mark: 7 };
    if (q.op === 'patch') return { ok: true, track: 't', patch };
    if (q.op === 'set') { if (q.expect !== patch) return { ok: false, error: 'cas' }; patch = q.patch; sets++; return { ok: true, track: 't' }; }
    return { ok: false, error: q.op };
  } };
  try {
    const m = createAiMcp({ hub, car, pd, node: () => ({ command: process.execPath }) });
    const p = await m.prepare({ apps: ['pd'], withApp: false }); cleanup = () => p.finish();
    assert.ok(p.tools.includes('pd_apply') && p.tools.includes('pd_run_code'), p.tools.join(','));
    const run = m._run();
    const r = await m._call(run, run.servers, 'pd_apply', { ops: [{ op: 'create', id: 'g', text: '*~ 0.2', x: 20, y: 50 }, { op: 'connect', from: 0, to: 'g' }, { op: 'connect', from: 'g', to: 1 }, { op: 'connect', from: 'g', to: 1, inlet: 1 }], spec: { seconds: 1, checks: [{ kind: 'sine', hz: 440 }] } });
    assert.equal(r.isError, false, JSON.stringify(r));
    assert.equal(sets, 1);
    // 옛 이름(직접 길)도 같은 거래로: 없는 상자는 작품에 닿기 전에 거절, 맞는 것은 set 한 번
    const bad = await m._call(run, run.servers, 'pd_create_object', { type: 'nosuch~', x: 5, y: 5 });
    assert.equal(bad.isError, true); assert.match(bad.text, /nosuch~/); assert.equal(sets, 1);
    const sig = await m._call(run, run.servers, 'pd_connect', { source_id: 0, target_id: 2, target_inlet: 1 }); // [*~ 0.2] 오른쪽 = 제어 입구
    assert.equal(sig.isError, true); assert.match(sig.text, /신호 출구/);
    const ok = await m._call(run, run.servers, 'pd_disconnect', { source_id: 0, target_id: 2 });
    assert.equal(ok.isError, false, ok.text); assert.equal(sets, 2); assert.match(patch, /disconnect 0 0 2 0;$/); // 앱 Pd 트랙 글은 문장을 이어 붙이는 꼴(pd-bridge.ts와 같음)
    const last = await p.finish();
    assert.equal(last.writes.pd, 2); assert.match(last.pdVerify[0], /Pd 소리 검사 통과: sine ○/);
    assert.equal(last.undo.pd, 7, '부름 전체 되돌리기(mark)도 그대로');
  } finally { await cleanup(); await probePd.close(); }
});

// UNDO-WHY-01(사용자 11-26 09:2x 1번 "코드로 (권장)": 카드에 거절 이유를 정직하게 보인다 · 강제 되돌리기는 넣지 않음)
test('UNDO-WHY-01: Blender 되돌리기가 거절되면 되돌림이 아님 — 앱마다 결과·이유 · TD는 지웠다고 · 두 번 부르지 않음', async () => {
  car = fakeCar(); const inner = car.internal;
  car.internal = async (r) => (r.action === 'revert' ? { ok: false, error: '다른 장면이 열려 있어요' } : inner(r));
  const m = createAiMcp({ hub: fakeHub(), ensure: async () => ({ ok: true }), car, node: () => ({ command: process.execPath }) });
  const p = await m.prepare({ apps: ['blender', 'td'] }); const run = m._run();
  await m._call(run, run.servers, 'blender_execute_code', { code: 'import bpy\nbpy.ops.mesh.primitive_cube_add()' });
  await m._call(run, run.servers, 'td_build', { nodes: [{ type: 'noiseTOP', name: 'n1' }] });
  await p.finish();
  const u = await m.undoLast();
  assert.equal(u.ok, false, '거절이 섞이면 ok 아님');
  assert.equal(u.partial, true, 'TD는 지웠음 = 일부만');
  assert.deepEqual(u.parts.map((x) => [x.app, x.ok]), [['td', true], ['blender', false]]);
  assert.match(u.detail, /TD: 지움 · Blender: 못 되돌림\(다른 장면이 열려 있어요\)/);
  const r = m.last();
  assert.equal(r.undone, true, '한 번 해 봄(다시 눌러 덮어쓰기 없음)');
  assert.deepEqual(r.undoResult, { ok: false, partial: true, text: u.detail });
  assert.equal((await m.undoLast()).ok, false, '두 번 부르지 않음');
});

test('UNDO-WHY-01: 체크포인트가 사라져(실행기 재시작) Blender 쓰기를 되돌릴 수 없으면 그 이유를 되돌리기 결과로', async () => {
  car = fakeCar(); const inner = car.internal; let pins = [];
  car.internal = async (r) => {
    if (r.action === 'pin') { pins = [{ id: 7 }]; return { ok: true, pin: 7, from: 1, hash: 'h' }; }
    if (r.action === 'log') { const x = await inner(r); return { ...x, pins }; }
    return inner(r);
  };
  const m = createAiMcp({ hub: fakeHub(), ensure: async () => ({ ok: true }), car, node: () => ({ command: process.execPath }) });
  const p = await m.prepare({ apps: ['blender'] }); const run = m._run();
  await m._call(run, run.servers, 'blender_execute_code', { code: 'import bpy\nbpy.ops.mesh.primitive_cube_add()' });
  pins = []; // 실행기가 다시 켜져 체크포인트(임시 폴더)가 사라짐
  const rec = await p.finish();
  assert.equal(rec.writes.blender, 1); assert.equal(rec.undo.blender, null);
  const u = await m.undoLast();
  assert.equal(u.ok, false); assert.equal(u.partial, false);
  assert.match(u.detail, /Blender: 못 되돌림\(부름 체크포인트가 없어졌어요/);
  assert.equal(m.last().undoResult.ok, false);
});

test('UNDO-WHY-01: 다 되돌리면 예전 그대로(ok · undoResult.ok)', async () => {
  car = fakeCar();
  const m = createAiMcp({ hub: fakeHub(), ensure: async () => ({ ok: true }), car, node: () => ({ command: process.execPath }) });
  const p = await m.prepare({ apps: ['blender'] }); const run = m._run();
  await m._call(run, run.servers, 'blender_execute_code', { code: 'import bpy\nbpy.ops.mesh.primitive_cube_add()' });
  await p.finish();
  const u = await m.undoLast();
  assert.equal(u.ok, true, u.detail); assert.equal(u.partial, false);
  assert.match(u.detail, /Blender: 실행 전 장면으로/);
  assert.deepEqual(m.last().undoResult, { ok: true, partial: false, text: u.detail });
});

test('설치한 Blender MCP가 보낸 뒤 답이 없으면(unknown) 같은 코드를 사이드카에 다시 안 보냄 — 실행 1회 · 됐는지 모름 · 체크포인트로 되돌릴 쓰기로 셈 · 안 보낸 게 확실한 실패만 바로 보냄', async () => {
  car = fakeCar();
  let ran = 0, mode = 'unknown';
  const hub = async (b) => {
    if (b.list) return b.server === 'blender' ? { ok: true, tools: ['execute_blender_code'] } : { ok: false, error: 'no' };
    if (b.tool === 'execute_blender_code') {
      if (mode === 'unknown') { setTimeout(() => { ran++; car.addEntry(); }, 5); return { ok: false, unknown: true, error: '시간 안에 답이 없어요(140초) — 보낸 뒤라 그 프로그램에서 어디까지 됐는지 몰라요' }; } // 늦게 실행 · 답 없음
      return { ok: false, error: 'no tool execute_blender_code on blender' }; // 부르기 전 실패(안 보냄이 확실)
    }
    return { ok: false, error: 'x' };
  };
  const m = createAiMcp({ hub, car, node: () => ({ command: process.execPath }) });
  const p = await m.prepare({ apps: ['blender'], withApp: false });
  try {
    const run = m._run();
    assert.equal(run.servers.blender.route, 'installed-mcp');
    const r = await m._call(run, run.servers, 'blender_execute_code', { code: 'import bpy' });
    await new Promise((res) => setTimeout(res, 30));
    assert.equal(ran, 1, '실행 1회');
    assert.equal(car.seen.filter((x) => x.action === 'command' && x.command.type === 'execute_code').length, 0, '사이드카에 다시 안 보냄');
    assert.equal(r.isError, true); assert.equal(r.unknown, true); assert.match(r.text, /어디까지 됐는지 몰라요/);
    assert.equal(run.writes.blender.length, 1, '됐을 수 있는 쓰기로 셈(되돌리기 대상)'); assert.equal(run.writes.blender[0].unknown, true);
    mode = 'refused';
    const r2 = await m._call(run, run.servers, 'blender_execute_code', { code: 'import bpy' });
    assert.equal(r2.isError, false, '안 보낸 게 확실하면 같은 명령을 바로(예전 그대로)');
    assert.equal(car.seen.filter((x) => x.action === 'command' && x.command.type === 'execute_code').length, 1);
  } finally { await p.finish(); }
});
