// AI-XBUILD-01: AI 짓기의 TD·Max 고정 틀 — 렌더러가 보낸 선언형 목록을 다시 검사하고, 코드가 아니라 데이터로만 틀에 넣는가.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const b = require('./mcp-ai-build.cjs');

test('TD 식: 앱 신호·시간·사칙·math만 — 그 밖(이름·import·다른 op 경로·속성)은 거절', () => {
  for (const ok of ["op('/cw_probe/sound')['sound'] / 10", 'math.sin(absTime.seconds * 2) * 0.5 + 0.5', "min(1, op('/cw_probe/surface')['surface'] * 0.25)", '3.5'])
    assert.equal(b.tdExprOk(ok), true, ok);
  for (const bad of ["__import__('os')", "op('/project1/x')['a']", "op('/cw_probe/sound')['surface']", "op('/cw_probe/nope')['nope']", 'me.par.x', 'project.save()', "eval('1')", '(1', '1)', "'a' * 9"])
    assert.equal(b.tdExprOk(bad), false, bad);
});

test('TD 짓기: 목록 검사 · root는 TOP · 앞에 나온 이름만 잇기 · 틀에는 JSON 데이터로만', () => {
  const spec = { ops: [{ name: 'n1', type: 'noiseTOP', pars: [{ name: 'amp', expr: "op('/cw_probe/sound')['sound'] / 10" }] }, { name: 'lv', type: 'levelTOP', inputs: ['n1'], pars: [{ name: 'brightness1', value: 1.2 }] }], root: 'lv' };
  const clean = b.validTdBuild(spec);
  assert.equal(clean.root, 'lv');
  const code = b.tdBuildCode('ab12cd', clean);
  assert.match(code, /SPEC = json\.loads\(/); assert.match(code, /'cw_ai_' \+ SPEC\['tag'\]/); assert.match(code, /comp\.destroy\(\)/);
  assert.equal(code.split('\n').filter((l) => l.includes('noiseTOP')).length, 1) // 목록은 SPEC 한 줄 안(JSON)에만
});

test('TD 짓기 거절: 따옴표 든 글 값·CHOP 끝·뒤 이름 잇기·위험한 식·종류 이름', () => {
  assert.throws(() => b.validTdBuild({ ops: [{ name: 'x', type: 'constantTOP', pars: [{ name: 'colorr', value: 'a"); import os; ("' }] }] }), /value/);
  assert.throws(() => b.validTdBuild({ ops: [{ name: 'l', type: 'lfoCHOP' }] }), /root must be a TOP/);
  assert.throws(() => b.validTdBuild({ ops: [{ name: 'a', type: 'noiseTOP', inputs: ['b'] }, { name: 'b', type: 'levelTOP' }] }), /earlier steps/);
  assert.throws(() => b.validTdBuild({ ops: [{ name: 'a', type: 'noiseTOP', pars: [{ name: 'amp', expr: "__import__('os').system('x')" }] }] }), /expression/);
  assert.throws(() => b.validTdBuild({ ops: [{ name: 'a', type: 'scriptDAT' }] }), /type/);
  assert.throws(() => b.tdBuildCode('BAD TAG', { ops: [], root: '' }), /tag/);
  assert.match(b.tdUndoCode('ab12cd'), /comp\.destroy\(\)/);
});

test('Max 짓기: 물체 이름은 모두 ai_<표시>_ · 받기(udpreceive 7405 → route /cw/<신호>)를 앞에 붙임 · 정해진 종류만', () => {
  const plan = b.maxBuildPlan('ab12cd', { listen: 'sound', input: 'sc', objects: [{ name: 'sc', type: 'scale', args: [0, 20, 110, 440] }, { name: 'osc', type: 'cycle~' }, { name: 'amp', type: '*~', args: [0.1] }, { name: 'out', type: 'dac~' }], links: [{ from: 'sc', to: 'osc' }, { from: 'osc', to: 'amp' }, { from: 'amp', to: 'out' }, { from: 'amp', to: 'out', inlet: 1 }] });
  assert.ok(plan.varnames.every((v) => v.startsWith('ai_ab12cd_')));
  assert.deepEqual(plan.varnames.slice(0, 2), ['ai_ab12cd_rx', 'ai_ab12cd_route']);
  const rx = plan.steps.find((s) => s.args.varname === 'ai_ab12cd_rx'), route = plan.steps.find((s) => s.args.varname === 'ai_ab12cd_route');
  assert.equal(rx.args.obj_type, 'udpreceive'); assert.deepEqual(rx.args.args, [b.MAX_SIGNAL_PORT]); assert.deepEqual(route.args.args, ['/cw/sound']);
  assert.ok(plan.steps.some((s) => s.tool === 'connect_max_objects' && s.args.src_varname === 'ai_ab12cd_route' && s.args.dst_varname === 'ai_ab12cd_sc'));
  // PC 10판: Max MCP가 scale 정수 인수를 거절('FLOAT REQUIRED') — 실수 계산 물체는 'N.' 글자로, 소수는 늘 글자로
  assert.deepEqual(plan.steps.find((s) => s.args.varname === 'ai_ab12cd_sc').args.args, ['0.', '20.', '110.', '440.']);
  assert.deepEqual(plan.steps.find((s) => s.args.varname === 'ai_ab12cd_amp').args.args, ['0.1']);
  assert.deepEqual(b.maxArgs('cycle~', [110]), [110]); assert.deepEqual(b.maxArgs('*', [1e-7]), ['0.0000001']); assert.deepEqual(b.maxArgs('scale', ['x']), ['x']);
  assert.equal(plan.steps[plan.steps.length - 1].tool, 'check_signal_safety');
  assert.ok(plan.steps.every((s) => ['get_avoid_rect_position', 'add_max_object', 'connect_max_objects', 'check_signal_safety'].includes(s.tool)));
  assert.throws(() => b.maxBuildPlan('ab12cd', { listen: 'sound', objects: [{ name: 'js', type: 'js', args: ['evil.js'] }] }), /type not allowed/);
  assert.throws(() => b.maxBuildPlan('ab12cd', { listen: 'sound', objects: [{ name: 'm', type: 'message', args: ['a;b'] }] }), /args/);
  assert.throws(() => b.maxBuildPlan('ab12cd', { listen: 'nope', objects: [{ name: 'f', type: 'flonum' }] }), /listen/);
});

test('mcpBuildAI: 렌더러 입력을 다시 검사(틀린 목록은 보내기 전에 거절) · 다리가 없으면 정직하게 not-connected', async () => {
  const c = require('./connections.cjs');
  await assert.rejects(() => c.mcpBuildAI({ target: 'td', tag: 'ab12cd', spec: { ops: [{ name: 'a', type: 'scriptDAT' }] } }), /type/);
  await assert.rejects(() => c.mcpBuildAI({ target: 'blender', tag: 'ab12cd', spec: {} }), /target/);
  await assert.rejects(() => c.mcpBuildAI({ target: 'max', tag: 'ab12cd', spec: { listen: 'sound', objects: [{ name: 'f', type: 'flonum' }] }, code: 'x' }), /MCP AI build/);
  const r = await c.mcpBuildAI({ target: 'td', tag: 'ab12cd', spec: { ops: [{ name: 'n', type: 'noiseTOP' }] } });
  assert.equal(r.status, 'rejected'); assert.equal(r.mcp, 'no-bridge'); assert.match(r.detail, /^TouchDesigner 다리 안 붙음 — TouchDesigner 켜기$/);
  // 11-19 PC: Max 9가 켜져 있어도 '이어져 있지 않아요(Max 켜기)'만 나왔음 — 구조 다리 패치를 열어야 이어짐 → 그 패치 경로까지 한 줄로
  const mx = await c.mcpEnsure('max');
  assert.equal(mx.ok, false); assert.match(mx.detail, /^Max 다리 안 붙음 — Max가 켜져 있으면 creative_workstation_max_mcp 창의 \[script start\] 상자를 누르거나\(편집 중이면 Ctrl\+클릭\) 그 창을 닫고 다시 지어요 · 꺼져 있으면 'Max 켜기' 또는 Max에서 .*live-max[\\/]creative_workstation_max_mcp\.maxpat 열기$/);
  const ready = c.mcpReady();
  assert.equal(typeof ready.uv, 'boolean'); assert.equal(ready.hub.running, false); assert.ok('td' in ready.apps && 'max' in ready.apps);
  c.stopMcp();
});

test('FC-15 maxNamesThere: 패치에 같은 varname이 있으면 그 이름을 돌려줌(Max 짓기가 덮지 않게) · 못 물으면 ok:false', async () => {
  const { maxNamesThere } = require('./connections-mcp.cjs');
  const hub = (answer) => ({ request: async (body) => { assert.equal(body.tool, 'get_objects_in_patch'); return answer; } });
  const text = JSON.stringify({ objects: [{ varname: 'ai_ab12cd_b1' }, { varname: 'human_osc' }] });
  assert.deepEqual(await maxNamesThere(hub({ ok: true, text }), ['ai_ab12cd_rx', 'ai_ab12cd_b1']), { ok: true, there: ['ai_ab12cd_b1'] });
  assert.deepEqual(await maxNamesThere(hub({ ok: true, text }), ['ai_zz99zz_b1']), { ok: true, there: [] });
  assert.equal((await maxNamesThere(hub({ ok: false, error: 'down' }), ['x'])).ok, false);
});

test('FX-MAX-2PATCH maxRemoveVerified: Max가 지웠다 해도 패치를 다시 읽어 남아 있으면 결과 불명(기록 그대로) · 다 지워졌으면 applied · 다시 못 읽으면 불명', async () => {
  const { maxRemoveVerified, maxVerify } = require('./connections-mcp.cjs');
  const names = ['ai_ab12cd_rx', 'ai_ab12cd_route', 'ai_ab12cd_b1'];
  const patch = (left) => JSON.stringify({ boxes: left.map((v) => ({ varname: v })) });
  const hub = (removeAns, objectsAns) => { const calls = []; return { calls, request: async (q) => { calls.push(q); return q.remove ? removeAns : objectsAns; } }; };
  // PC 실측 모양: removed 3 of 4라 했지만 화면 패치에 다 남음
  let h = hub({ ok: true, text: 'removed 3 of 4 objects' }, { ok: true, text: patch(names) });
  let r = await maxRemoveVerified(h, names);
  assert.equal(r.status, 'unknown'); assert.match(r.detail, /아직 남은 물체 3개/); assert.match(r.detail, /기록 그대로/);
  assert.deepEqual(h.calls.map((c) => c.remove ? 'remove' : c.tool), ['remove', 'get_objects_in_patch']);
  h = hub({ ok: true, text: 'removed 3 of 3 objects' }, { ok: true, text: patch(['ai_zz99zz_b1']) });
  assert.equal((await maxRemoveVerified(h, names)).status, 'applied');
  h = hub({ ok: true, text: 'removed' }, { ok: false, error: 'down' });
  assert.equal((await maxRemoveVerified(h, names)).status, 'unknown');
  // 검토 P1: 다시 읽은 답이 구조가 아니면(빈 글·오류 글·boxes 없음·따옴표 이스케이프 글) '지워짐'으로 보지 않음
  for (const bad of ['', '{"error":"no patch"}', '{"lines":[]}', JSON.stringify(JSON.stringify({ boxes: [] })), 'not json']) {
    h = hub({ ok: false, isError: true, text: 'removed 0 of 2' }, { ok: true, text: bad });
    assert.equal((await maxRemoveVerified(h, names)).status, 'unknown', `다시 읽기 답 ${JSON.stringify(bad)}`);
  }
  h = hub({ ok: true, text: 'removed 3 of 3' }, { ok: true, text: JSON.stringify({ boxes: [{ box: { maxclass: 'newobj', id: 'ai_ab12cd_rx' } }] }) });
  assert.equal((await maxRemoveVerified(h, names)).status, 'unknown'); // id로만 남은 것도 남은 것
  // 확인되면 applied 상세에 Max의 'removed n of m'를 남기지 않음(앱 classifyMaxBuild가 뒤집지 않게)
  h = hub({ ok: true, text: 'removed 3 of 4 objects' }, { ok: true, text: patch([]) });
  r = await maxRemoveVerified(h, names); assert.equal(r.status, 'applied'); assert.doesNotMatch(r.detail, /removed \d+ of \d+/); assert.match(r.detail, /에이전트가 답한 패치만/);
  // 짓기 쪽: 지었다는데 패치에 하나가 없으면 불명
  h = hub(null, { ok: true, text: patch(['ai_ab12cd_rx', 'ai_ab12cd_route']) });
  const v = await maxVerify(h, names, 'there', { text: 'ok' });
  assert.equal(v.status, 'unknown'); assert.match(v.detail, /안 보이는 물체 1개\(ai_ab12cd_b1\)/);
  h = hub(null, { ok: true, text: patch(names) });
  assert.equal(await maxVerify(h, names, 'there', { text: 'ok' }), null);
});
