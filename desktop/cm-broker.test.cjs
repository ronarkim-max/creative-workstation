'use strict';
// CODE-MODE-HYBRID-01 CM-01 — Capability Broker·registry·journal·공통 정책 시험.
// 등급: 가짜 MCP 허브·가짜 사이드카·가짜 화면(ai-mcp.cjs는 진짜 — 직접 MCP 길과 같은 call) + 진짜 Pd 엔진(pd-serve, 없으면 그 시험만 건너뜀).
// 실제 Claude CLI·실제 Blender/TD/Max·Windows는 아님(CM-02 이후).
// 확인(CM-00 6절 AC-01-2~8): 같은 인자·권한 검사가 두 길에 같은 글 · 권한 밖 앱 거절 · 위조/끝난/시한 runId 거절 · journal 동시성 · 등록 ∩ 연결 · patch-control route.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { createAiMcp } = require('./ai-mcp.cjs');
const { createRegistry, BUILTIN } = require('./cm-registry.cjs');
const { createJournal } = require('./cm-journal.cjs');
const { createBroker, mcpRoute, patchControlRoute } = require('./cm-broker.cjs');
const { checkCall, MAX_CALLS } = require('./cm-policy.cjs');
const C = require('./cm-contract.cjs');
const { PdServe, pdAdapter, DEFAULT_BIN } = require('./patch-control-pd.cjs');

function fakeCar() {
  let next = 1; const entries = [];
  return {
    status: () => ({ kind: 'embedded', state: 'ready', opened: 'scene.blend' }),
    internal: async (r) => {
      if (r.action === 'start') return { ok: true, listening: true };
      if (r.action === 'stop') return { ok: true, listening: false };
      if (r.action === 'log') return { ok: true, entries };
      if (r.action === 'command') {
        if (r.command.type === 'execute_code') { const id = next++; entries.push({ id, at: Date.now() / 1000 }); return { ok: true, answer: { status: 'success', result: { executed: true, entry: id } } }; }
        return { ok: true, answer: { status: 'success', result: { name: 'Scene', objects: [{ name: 'Cube' }] } } };
      }
      return { ok: false, error: 'x' };
    },
  };
}
function fakeHub({ delay = 0 } = {}) {
  const seen = [];
  const hub = async (body) => {
    seen.push(body);
    if (delay) await new Promise((r) => setTimeout(r, delay * Math.random()));
    if (body.list) {
      if (body.server === 'blender') return { ok: false, error: '시험: 설치 Blender MCP 없음' }; // → 사이드카 바로(direct)
      if (body.server === 'td') return { ok: true, tools: ['get_td_info', 'list_nodes', 'execute_code', 'delete_node'], schemas: { list_nodes: { type: 'object', properties: { path: { type: 'string' } } }, execute_code: { type: 'object', properties: { code: { type: 'string' } } } } };
      if (body.server === 'max') return { ok: true, tools: ['get_objects_in_patch', 'add_max_object', 'connect_max_objects', 'set_number', 'remove_max_object', 'set_patch_lock'], schemas: {} };
    }
    return { ok: true, text: '{"success": true}', isError: false };
  };
  hub.seen = seen; return hub;
}
const work = { ask: async (q) => (q.op === 'ready' ? { ok: true, text: 'ready' } : { ok: true, text: `{"op":"${q.op}"}` }) };

async function setup({ apps, delay } = {}) {
  const hub = fakeHub({ delay });
  const ai = createAiMcp({ hub, ensure: async () => ({ ok: true }), car: fakeCar(), work, node: () => ({ command: process.execPath }) });
  const p = await ai.prepare(apps ? { apps } : {});
  assert.equal(p.used, true);
  const registry = createRegistry(); const journal = createJournal();
  const broker = createBroker({ registry, journal, routes: { mcp: mcpRoute() }, session: ai.session });
  return { hub, ai, p, registry, journal, broker, done: () => p.finish() };
}

test('CM-01 registry: 등록 정책 ∩ 실제 연결만 · 서버가 광고한 도구(TD execute_code)는 등록 안 됨 · 틀린 등록 거절', async () => {
  const s = await setup();
  try {
    const ids = s.registry.connected(s.ai.session().av).map((c) => c.id).sort();
    assert.ok(ids.includes('blender.code.execute') && ids.includes('td.network.build') && ids.includes('td.mcp.list_nodes') && ids.includes('max.object.add') && ids.includes('app.work.apply'));
    assert.ok(!ids.some((i) => /execute_code|delete_node|set_patch_lock/.test(i)), `광고만 된 쓰기 도구는 없음: ${ids.join(',')}`);
    assert.equal(s.registry.get('td.mcp.execute_code'), null, 'TD 코드 실행은 무리 규칙(읽기 접두)에도 안 걸림');
    // 직접 길 도구 목록(p.tools) 중 등록된 것 = connected — 두 길이 보는 도구가 같음
    const direct = new Set(s.p.tools);
    for (const c of s.registry.connected(s.ai.session().av)) assert.ok(direct.has(c.tool), `${c.id}의 도구 ${c.tool}가 직접 길에도 있음`);
    assert.equal(s.registry.register({ ...BUILTIN[0], id: 'Bad Id' }).ok, false);
    assert.equal(s.registry.register({ ...BUILTIN[2], id: 'blender.code.execute2', rollback: 'none' }).ok, false, 'write-owned + rollback none 거절');
    assert.equal(s.registry.register({ ...BUILTIN[0] }).ok, false, '같은 id 두 번 안 됨');
    const found = s.broker.search('blender', { effect: 'read' });
    assert.deepEqual(found.map((f) => f.id).sort(), ['blender.object.inspect', 'blender.scene.inspect']);
    const d = s.broker.describe(['td.mcp.list_nodes', 'td.mcp.execute_code']);
    assert.equal(d.length, 1); assert.equal(d[0].contractVersion, C.VERSION);
  } finally { await s.done(); }
});

test('CM-01 같은 인자·권한 검사가 두 길에 동일(거절 글 한 글자까지) · 통과도 같음', async () => {
  const s = await setup();
  try {
    const sess = s.ai.session();
    const run = await s.broker.createRun({ intent: 'parity' });
    assert.ok(run.runId && run.allowedApps.includes('max'));
    const byTool = new Map(BUILTIN.map((c) => [c.tool, c.id]));
    const capOf = (tool) => byTool.get(tool) || s.registry.forTool(tool).id;
    const cases = [
      ['max_add_max_object', { varname: 'osc1', obj_type: 'cycle~' }],            // cwai_ 아님
      ['max_set_number', { varname: 'human_dial', value: 3 }],                     // 사람 것
      ['max_connect_max_objects', { src_varname: 'a', dst_varname: 'b' }],          // 둘 다 사람 것
      ['blender_get_object_info', { name: 3 }],                                     // 꼴 틀림(schema에도 걸림 → 아래 따로)
      ['app_apply_steps', { steps: [] }],
      ['app_recipe', { name: 'nope' }],
    ];
    let policy = 0;
    for (const [tool, args] of cases) {
      const b = await s.broker.call(run.runId, capOf(tool), args);
      const d = await sess.call(tool, args);
      assert.equal(d.isError, true, tool); assert.equal(b.status, 'rejected', tool);
      if (b.error.code === C.CODES.POLICY) { policy++; assert.equal(b.error.detail, d.text, `${tool}: 같은 글`); }
      else assert.equal(b.error.code, C.CODES.SCHEMA, `${tool}: schema가 먼저 잡음(정책 글과 다르면 schema일 때만) — ${b.error.detail}`);
      assert.deepEqual(checkCall(tool, args, { av: sess.av, calls: 0, mineMax: sess.mineMax() }).detail, d.text, `${tool}: 공통 함수 = 직접 길 글`);
    }
    assert.equal(policy, 4, '정책 글 비교가 실제로 4건(schema가 먼저 잡은 2건 — name:3 · steps:[] — 제외)');
    // 통과: broker로 더한 cwai_ 물체는 직접 길에서도 '이번에 더한 것'(소유권 기록을 같이 씀)
    const add = await s.broker.call(run.runId, 'max.object.add', { varname: 'cwai_osc', obj_type: 'cycle~', args: [220] });
    assert.equal(add.status, 'ok', JSON.stringify(add)); assert.equal(add.route, 'mcp');
    const again = await sess.call('max_add_max_object', { varname: 'cwai_osc', obj_type: 'cycle~' });
    assert.equal(again.text, '이미 더한 varname이에요');
    const setOk = await sess.call('max_set_number', { varname: 'cwai_osc', value: 1 });
    assert.equal(setOk.isError, false);
    const sentAdd = s.hub.seen.filter((b) => b.tool === 'add_max_object');
    assert.equal(sentAdd.length, 1, '거절된 것은 Max에 하나도 안 감');
    assert.deepEqual(sentAdd[0].args.args, [220], 'float/정수 인자 바로잡기(maxArgs)도 같은 함수');
    // 세션 호출 수는 두 길이 함께 셈(MAX_CALLS 하나)
    assert.ok(s.ai._run().calls.length >= cases.length + 3);
    const view = s.broker.inspect(run.runId);
    assert.ok(view.calls.every((c) => c.callId.startsWith(run.runId + '.')));
    assert.ok(view.calls.some((c) => c.status === 'ok' && c.capability === 'max.object.add' && c.args.sha256 && !('varname' in c.args)), '인자 전문 대신 요약');
  } finally { await s.done(); }
});

test('CM-01 권한 밖 앱: run이 안 받은 앱 · 사람이 뺀 앱 · 등록 안 된 capability → 거절, 프로그램에 안 감', async () => {
  const s = await setup({ apps: ['blender', 'td'] }); // 사람이 Max를 뺌(PICK-APPS-01)
  try {
    const run = await s.broker.createRun({ apps: ['blender'] });
    assert.deepEqual([...run.allowedApps], ['blender']);
    const td = await s.broker.call(run.runId, 'td.network.build', { nodes: [{ type: 'noiseTOP', name: 'n1' }] });
    assert.equal(td.error.code, C.CODES.APP_NOT_ALLOWED);
    const run2 = await s.broker.createRun({}); // 모든 앱을 달라 해도 사람이 뺀 Max는 안 들어감
    assert.ok(!run2.allowedApps.includes('max'));
    const mx = await s.broker.call(run2.runId, 'max.object.add', { varname: 'cwai_x', obj_type: 'cycle~' });
    assert.equal(mx.error.code, C.CODES.APP_NOT_ALLOWED);
    assert.equal((await s.broker.call(run2.runId, 'max.mcp.set_patch_lock', {})).error.code, C.CODES.CAP_UNKNOWN);
    assert.equal((await s.broker.call(run2.runId, 'td.mcp.execute_code', { code: 'x' })).error.code, C.CODES.CAP_UNKNOWN, 'TD 임의 코드는 등록 자체가 없음');
    const run3 = await s.broker.createRun({ capabilities: ['blender.scene.*'] });
    assert.equal((await s.broker.call(run3.runId, 'blender.code.execute', { code: 'pass' })).error.code, C.CODES.CAP_NOT_ALLOWED);
    assert.equal((await s.broker.call(run3.runId, 'blender.scene.inspect', {})).status, 'ok');
    assert.equal(s.hub.seen.filter((b) => b.tool && b.server !== 'pd').length, 0, 'TD·Max 쓰기 하나도 안 감');
  } finally { await s.done(); }
});

test('CM-01 위조·끝난·시한 지난 runId 거절 · 세션이 끝나면 mcp 길 없음 · 한도는 낮추기만', async () => {
  let t = 1000;
  const s = await setup();
  try {
    const b = createBroker({ registry: s.registry, journal: s.journal, routes: { mcp: mcpRoute() }, session: s.ai.session, now: () => t });
    const forged = await b.call('run_' + 'a'.repeat(24), 'blender.scene.inspect', {});
    assert.equal(forged.status, 'rejected'); assert.equal(forged.error.code, C.CODES.RUN_UNKNOWN);
    assert.equal((await b.call(undefined, 'blender.scene.inspect', {})).error.code, C.CODES.RUN_UNKNOWN);
    assert.ok(s.journal.orphans().count >= 2, '모르는 run의 call은 어느 run에도 안 섞이고 따로 셈');
    const other = await s.broker.createRun({}); // 다른 broker가 만든 run은 이 broker에서 모르는 run
    assert.equal((await b.call(other.runId, 'blender.scene.inspect', {})).error.code, C.CODES.RUN_UNKNOWN);
    const run = await b.createRun({ limits: { maxCalls: 2, deadlineMs: 50, maxOutputBytes: 1e9 } });
    assert.equal(run.maxCalls, 2); assert.equal(run.maxOutputBytes, C.DEFAULT_RUN_LIMITS.maxOutputBytes, '올리려 해도 기본값까지만');
    assert.equal((await b.call(run.runId, 'blender.scene.inspect', {})).status, 'ok');
    assert.equal((await b.call(run.runId, 'blender.scene.inspect', {})).status, 'ok');
    assert.equal((await b.call(run.runId, 'blender.scene.inspect', {})).error.code, C.CODES.CALL_LIMIT);
    const r2 = await b.createRun({});
    t += 60001;
    assert.equal((await b.call(r2.runId, 'blender.scene.inspect', {})).error.code, C.CODES.DEADLINE);
    assert.equal(s.journal.state(r2.runId), 'expired');
    const r3 = await b.createRun({}); b.endRun(r3.runId);
    assert.equal((await b.call(r3.runId, 'blender.scene.inspect', {})).error.code, C.CODES.RUN_ENDED);
    const r4 = await b.createRun({});
    await s.done();
    assert.equal((await b.call(r4.runId, 'blender.scene.inspect', {})).error.code, C.CODES.CAP_UNKNOWN, '세션이 끝나면 연결된 것이 없음');
  } finally { await s.done(); }
});

test('CM-01 schema·크기·prototype 칸·세션 MAX_CALLS · 쓰기 revision(사람이 그새 고침 → 덮지 않음)', async () => {
  const s = await setup();
  try {
    let rev = 'r1';
    const b = createBroker({ registry: s.registry, journal: s.journal, routes: { mcp: mcpRoute() }, session: s.ai.session, revisionOf: async () => rev });
    assert.equal((await b.createRun({ baseRevision: 'r0' })).error.code, C.CODES.STALE_REVISION);
    const run = await b.createRun({ baseRevision: 'r1' });
    assert.equal((await b.call(run.runId, 'blender.object.inspect', {})).error.code, C.CODES.SCHEMA);
    assert.equal((await b.call(run.runId, 'blender.object.inspect', JSON.parse('{"name":"a","__proto__":{"x":1}}'))).error.code, C.CODES.SCHEMA);
    assert.equal((await b.call(run.runId, 'blender.code.execute', { code: 'x'.repeat(300000) })).error.code, C.CODES.ARGS_TOO_BIG);
    const w = await b.call(run.runId, 'blender.code.execute', { code: 'import bpy' });
    assert.equal(w.status, 'ok'); assert.equal(w.revision, 'r1');
    rev = 'r2-사람이-고침';
    const stale = await b.call(run.runId, 'blender.code.execute', { code: 'import bpy' });
    assert.equal(stale.error.code, C.CODES.STALE_REVISION);
    assert.equal((await b.call(run.runId, 'blender.scene.inspect', {})).status, 'ok', '읽기는 revision과 무관');
    // 세션 상한: 직접 길과 같은 MAX_CALLS(120)를 함께 씀
    const r = s.ai._run(); while (r.calls.length < MAX_CALLS) r.calls.push({ name: 'pad' });
    const run2 = await b.createRun({});
    assert.equal(run2.maxCalls, 0, '세션에 남은 호출이 없으면 run 한도도 0');
    const lim = await b.call(run2.runId, 'blender.scene.inspect', {});
    assert.equal(lim.error.code, C.CODES.CALL_LIMIT);
    assert.equal((await s.ai.session().call('blender_get_scene_info', {})).text, `이번 부름의 도구 호출 상한(${MAX_CALLS})을 넘었어요`);
  } finally { await s.done(); }
});

test('CM-01 journal 동시성: 두 run을 섞어 돌려도 각자 기록만 · callId 겹침 없음 · legacy last()는 마지막으로 끝난 run', async () => {
  const s = await setup({ delay: 15 });
  try {
    const a = await s.broker.createRun({ intent: 'A' }); const b = await s.broker.createRun({ intent: 'B' });
    const jobs = [];
    for (let i = 0; i < 6; i++) {
      jobs.push(s.broker.call(a.runId, 'td.mcp.list_nodes', { path: `/a${i}` }));
      jobs.push(s.broker.call(b.runId, 'max.mcp.get_objects_in_patch', {}));
    }
    const res = await Promise.all(jobs);
    assert.ok(res.every((r) => r.status === 'ok'), JSON.stringify(res.filter((r) => r.status !== 'ok')));
    const ids = res.map((r) => r.callId); assert.equal(new Set(ids).size, ids.length);
    const va = s.broker.inspect(a.runId), vb = s.broker.inspect(b.runId);
    assert.equal(va.calls.length, 6); assert.equal(vb.calls.length, 6);
    assert.ok(va.calls.every((c) => c.capability === 'td.mcp.list_nodes' && c.status === 'ok' && c.callId.startsWith(a.runId)));
    assert.ok(vb.calls.every((c) => c.capability === 'max.mcp.get_objects_in_patch'));
    s.broker.endRun(b.runId); s.broker.endRun(a.runId);
    assert.equal(s.broker.last().run.runId, a.runId); assert.equal(s.broker.last().run.intent, 'A');
    assert.equal(s.broker.inspect(b.runId).run.state, 'ended', '나중에 끝난 run이 앞 run 기록을 덮지 않음');
    // 오래된 run 비우기는 끝난 것만
    const j = createJournal({ maxRuns: 2 });
    j.begin({ runId: 'r1' }); j.begin({ runId: 'r2' }); j.begin({ runId: 'r3' });
    assert.equal(j.list().length, 3, '달리는 run은 지우지 않음');
    j.end('r1'); j.begin({ runId: 'r4' });
    assert.deepEqual(j.list().map((x) => x.runId), ['r2', 'r3', 'r4']);
  } finally { await s.done(); }
});

test('CM-01 결과 크기 한도: 쓰기가 됐으면 상태는 ok 그대로 · 글만 자르고 잘랐다고 적음 · 쓰기 중 예외는 unknown(재시도 없음)', async () => {
  const s = await setup();
  try {
    let n = 0;
    const big = { available: () => true, exec: async () => { n++; return C.ok(null, 'mcp', { blob: 'x'.repeat(200000) }); } };
    const boom = { available: () => true, exec: async () => { n++; throw new Error('연결 끊김'); } };
    const b1 = createBroker({ registry: s.registry, journal: s.journal, routes: { mcp: big }, session: s.ai.session });
    const r1 = await b1.createRun({});
    const out = await b1.call(r1.runId, 'blender.code.execute', { code: 'x' });
    // CM-05: 자르던 자리 → run 범위 handle(원본 전체를 범위로 읽음) · 보관 한도를 넘으면 예전처럼 자르고 그렇다고 적음
    assert.equal(out.status, 'ok'); assert.equal(out.text, undefined); assert.match(out.artifact.handle, /^art_[0-9a-f]{36}$/);
    const part = b1.readArtifact(r1.runId, out.artifact.handle, { offset: 0, limit: 64 }); assert.equal(part.ok, true); assert.equal(part.total, JSON.stringify({ blob: 'x'.repeat(200000) }).length);
    const { createArtifacts } = require('./cm-lock.cjs');
    const b0 = createBroker({ registry: s.registry, journal: s.journal, routes: { mcp: big }, session: s.ai.session, artifacts: createArtifacts({ maxBytes: 1000 }) });
    const r0 = await b0.createRun({});
    const cut = await b0.call(r0.runId, 'blender.code.execute', { code: 'x' });
    assert.equal(cut.status, 'ok'); assert.equal(cut.truncated.code, C.CODES.OUTPUT_TOO_BIG); assert.equal(cut.truncated.artifact, 'artifact-too-big'); assert.ok(cut.text.length < r0.maxOutputBytes);
    const b2 = createBroker({ registry: s.registry, journal: s.journal, routes: { mcp: boom }, session: s.ai.session });
    const r2 = await b2.createRun({});
    const u = await b2.call(r2.runId, 'blender.code.execute', { code: 'x' });
    assert.equal(u.status, 'unknown'); assert.equal(n, 3, '자동 재시도 없음(big 둘 + boom 하나)');
    const rd = await b2.call(r2.runId, 'blender.scene.inspect', {});
    assert.equal(rd.status, 'failed'); assert.equal(rd.error.retryable, true, '읽기 예외는 다시 해도 됨');
  } finally { await s.done(); }
});

test('CM-01 patch-control route: broker → 기존 runTx(사전 검사·dryRun·적용) · Code Mode는 opsFromCodeIsolated 그대로(진짜 Pd)', { skip: fs.existsSync(DEFAULT_BIN) ? false : `pd-serve 없음(${DEFAULT_BIN})` }, async () => {
  const pd = new PdServe();
  try {
    await pd.ready;
    const ad = pdAdapter(pd);
    const av = { pd: { ok: true, tools: [], schemas: {} } }; // 세션 없음 — 따로 도는 엔진(pd-serve)
    const b = createBroker({ registry: createRegistry(), journal: createJournal(), routes: { native: patchControlRoute({ adapterFor: () => ad }) }, av: () => av });
    const run = await b.createRun({ apps: ['pd'] });
    assert.ok(run.allowedCapabilities.includes('pd.patch.apply') && run.allowedCapabilities.includes('pd.patch.code'));
    const bad = await b.call(run.runId, 'pd.patch.apply', { ops: [{ op: 'create', id: 'x', text: 'nosuch~' }] });
    assert.equal(bad.status, 'failed'); assert.match(bad.error.detail, /nosuch~/); assert.equal(bad.data.phase, 'check');
    const prev = await b.call(run.runId, 'pd.patch.apply', { ops: [{ op: 'create', id: 'o', text: 'osc~ 440' }], dryRun: true });
    assert.equal(prev.status, 'ok'); assert.equal(prev.data.phase, 'preview');
    assert.equal((await pd.graph()).objects.length, 0, 'dryRun은 엔진을 안 바꿈');
    const code = await b.call(run.runId, 'pd.patch.code', { code: 'const d = obj("dac~"); for (const i of range(10)) connect(obj("osc~ " + (100 + i)), 0, d, i % 2);' });
    assert.equal(code.status, 'ok', JSON.stringify(code.error)); assert.equal(code.route, 'native'); assert.equal(code.data.phase, 'done');
    assert.equal((await pd.graph()).objects.length, 11);
    const esc = await b.call(run.runId, 'pd.patch.code', { code: 'obj.constructor("return process")().mainModule.require("fs").writeFileSync("/tmp/cm-escape","x")' });
    assert.equal(esc.status, 'failed'); assert.equal(fs.existsSync('/tmp/cm-escape'), false);
    const j = b.inspect(run.runId);
    assert.equal(j.calls.length, 4); assert.ok(j.calls.every((c) => c.route === 'native'));
  } finally { await pd.close(); }
});
