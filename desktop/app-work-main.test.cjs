'use strict';
// LIVE-BUILD-01(사용자 11-21 09:20 "둘 다 하는 걸로 하자"): AI MCP 도구 app_read_work·app_apply_steps → 데스크톱 → 화면(작품의 정본) 묻고 답하기.
// 등급: 가짜 ipcMain·가짜 창(진짜 setupAppWork·진짜 createAiMcp 정책). 화면 쪽 검사·적용은 app/src/app/ai-live-work.test.ts.
const test = require('node:test');
const assert = require('node:assert/strict');
const { setupAppWork } = require('./app-work-main.cjs');
const { createAiMcp } = require('./ai-mcp.cjs');

function rig(answer) {
  const handlers = {}, sent = [];
  const ipcMain = { handle: (ch, fn) => { handlers[ch] = fn; } };
  const win = { isDestroyed: () => false, webContents: { send: (ch, q) => { sent.push([ch, q]); if (answer) setImmediate(() => { const a = answer(q); if (a) void handlers['cw:app-work-answer']({}, { id: q.id, ...a }); }); } } };
  const link = setupAppWork({ ipcMain, window: () => win, assertTrustedFrame: () => {} });
  return { link, handlers, sent };
}

test('묻기: 화면으로 보내고 같은 번호의 답만 받음 · 늦은·모르는 번호는 버림 · 틀린 질문은 거절', async () => {
  const { link, handlers, sent } = rig((q) => (q.op === 'apply' ? { ok: false, error: '1번째: 없는 노드' } : { ok: true, text: `답 ${q.op}` }));
  assert.deepEqual(await link.ask({ op: 'read' }), { ok: true, text: '답 read' });
  assert.deepEqual(await link.ask({ op: 'apply', steps: [{ add: 'osc' }] }), { ok: false, text: '', error: '1번째: 없는 노드' });
  assert.deepEqual(sent.map(([ch, q]) => [ch, q.op, q.steps]), [['cw:app-work-ask', 'read', undefined], ['cw:app-work-ask', 'apply', [{ add: 'osc' }]]]);
  assert.deepEqual(await handlers['cw:app-work-answer']({}, { id: 999, ok: true }), { status: 'ignored' });
  await assert.rejects(link.ask({ op: 'delete' }), /op/);
  await assert.rejects(link.ask({ op: 'apply', steps: [] }), /steps/);
  await assert.rejects(link.ask({ op: 'apply', steps: Array.from({ length: 65 }, () => ({})) }), /steps/);
  assert.throws(() => handlers['cw:app-work-answer']({}, { ok: true }), /id/);
});

test('ai-mcp: 화면이 짓는 중일 때만 app_ 도구가 붙고, 넣기·읽기는 화면으로 · 막히면 이유가 Claude에게 · 기록에 남음', async () => {
  let ready = false; const asked = [];
  const work = { ask: async (q) => { asked.push(q); if (q.op === 'ready') return ready ? { ok: true, text: '짓는 중' } : { ok: false, error: '앱이 지금 짓는 중이 아니에요' }; if (q.op === 'read') return { ok: true, text: '{"nodes":[]}' }; if (q.op === 'music') return { ok: true, text: '넣었어요(시퀀서)' }; return q.steps[0].add === 'nope' ? { ok: false, error: '1번째: 모르는 종류 nope' } : { ok: true, text: '넣었어요 · {"$a":"node-1"}' }; } };
  const m = createAiMcp({ work, node: () => ({ command: process.execPath }) });
  let av = await m._servers();
  assert.equal(av.app.ok, false); assert.match(av.app.why, /짓는 중이 아니/);
  ready = true; av = await m._servers();
  assert.equal(av.app.ok, true);
  const run = { started: Date.now(), servers: av, calls: [], writes: { blender: [], max: [], td: [], pd: [], app: [] }, done: false };
  assert.deepEqual(await m._call(run, av, 'app_read_work', {}), { text: '{"nodes":[]}', isError: false });
  assert.deepEqual(await m._call(run, av, 'app_apply_steps', { steps: [{ add: 'osc', as: 'a' }] }), { text: '넣었어요 · {"$a":"node-1"}', isError: false });
  assert.deepEqual(await m._call(run, av, 'app_apply_steps', { steps: [{ add: 'nope' }] }), { text: '1번째: 모르는 종류 nope', isError: true });
  assert.equal((await m._call(run, av, 'app_apply_steps', { steps: [] })).isError, true);
  assert.equal((await m._call(run, av, 'app_apply_steps', {})).isError, true);
  assert.equal((await m._call(run, av, 'app_delete_all', {})).isError, true);
  assert.equal(run.writes.app.length, 1);
  assert.deepEqual(asked.filter((q) => q.op === 'apply').map((q) => q.steps.length), [1, 1]);
  // ARRANGE-2 app_music: 시퀀서 ops가 화면으로 · 빈 부름은 화면에 묻지 않고 거절 · 기록에 남음
  const mu = await m._call(run, av, 'app_music', { ops: [{ op: 'track', preset: 'kick', as: 'k' }, { op: 'clip', track: '$k', start: 0, length: 8 }] });
  assert.equal(mu.isError, false);
  assert.equal((await m._call(run, av, 'app_music', { ops: [] })).isError, true);
  assert.equal((await m._call(run, av, 'app_music', {})).isError, true);
  assert.deepEqual(asked.filter((q) => q.op === 'music').map((q) => q.ops.length), [2]);
  assert.deepEqual(run.writes.app.at(-1).music, 2); assert.equal(run.writes.app.length, 2);
  const off = { ...av, app: { ok: false, why: 'x' } };
  assert.equal((await m._call(run, off, 'app_apply_steps', { steps: [{ add: 'osc' }] })).isError, true);
});

test('Claude에게 주는 안내: app_ 도구가 있으면 조금씩 바로 넣고 최종 JSON에는 남은 것만', async () => {
  const work = { ask: async () => ({ ok: true, text: '' }) };
  const m = createAiMcp({ work, node: () => ({ command: process.execPath }) });
  const p = await m.prepare();
  try {
    assert.equal(p.used, true);
    assert.ok(p.tools.includes('app_apply_steps') && p.tools.includes('app_read_work'));
    // SPEED-SLIM-01: 지시문 글이 바뀜("PIECE BY PIECE" → "a few steps per call") — 조금씩 넣으라는 뜻은 그대로 · 시작 조각(app_recipe)을 먼저
    assert.match(p.note, /a few steps per call/); assert.match(p.note, /"steps": \[\]/);
    assert.ok(p.tools.includes('app_recipe')); assert.ok(p.tools.includes('app_music')); assert.match(p.note, /app_music\(\{ops\}\)/); assert.match(p.note, /app_recipe\(\{name, law\?, voice\?, picture\?\}\)[^\n]*FIRST/);
  } finally { await p.finish(); }
});

test('SPEED-SLIM-01 app_recipe: 이름만 화면에 묻고(같은 검사·실행 취소 한 칸은 화면 몫) · 모르는 이름·빈 식은 거름 · 기록에 남음', async () => {
  const asked = [];
  const work = { ask: async (q) => { asked.push(q); return q.op === 'ready' ? { ok: true, text: '짓는 중' } : { ok: true, text: '넣었어요' }; } };
  const m = createAiMcp({ work, node: () => ({ command: process.execPath }) });
  const av = await m._servers();
  const run = { started: Date.now(), servers: av, calls: [], writes: { blender: [], max: [], td: [], pd: [], app: [] }, done: false };
  assert.deepEqual(await m._call(run, av, 'app_recipe', { name: 'swarm-voice', voice: 'sin(2 * pi * 220 * t)', law: '  ', extra: 1 }), { text: '넣었어요', isError: false });
  assert.deepEqual(asked.filter((q) => q.op === 'recipe'), [{ op: 'recipe', name: 'swarm-voice', params: { voice: 'sin(2 * pi * 220 * t)' } }]);
  const bad = await m._call(run, av, 'app_recipe', { name: 'nope' });
  assert.equal(bad.isError, true); assert.equal(asked.filter((q) => q.op === 'recipe').length, 1);
  assert.equal(run.writes.app.length, 1); assert.equal(run.writes.app[0].recipe, 'swarm-voice');
});

test('FX-03 범위 읽기: app_read_work focus·hops가 화면 질문까지 감(read·cm-read) · 틀린 모양은 화면에 묻지 않고 거절', async () => {
  const { link, sent } = rig((q) => ({ ok: true, text: JSON.stringify({ focus: q.focus ?? null, hops: q.hops ?? null }) }));
  assert.deepEqual(JSON.parse((await link.ask({ op: 'read', focus: ['node-a'], hops: 2 })).text), { focus: ['node-a'], hops: 2 });
  assert.deepEqual(JSON.parse((await link.ask({ op: 'cm-read', steps: [], focus: ['t1'] })).text), { focus: ['t1'], hops: null });
  // 검토 ④: 모양이 틀린 범위는 고쳐서 보내지 않고 거절(빈 범위 = 기본 읽기로 바뀌면 AI가 다른 것을 읽음)
  for (const bad of [{ focus: ['node-a', 3] }, { focus: [3] }, { focus: [''] }, { focus: ['x'.repeat(161)] }, { focus: Array.from({ length: 65 }, (_, i) => `n${i}`) }, { focus: 'node-a' }, { hops: 9 }, { hops: -1 }, { hops: 1.5 }]) {
    await assert.rejects(link.ask({ op: 'read', ...bad }), /focus|hops/, JSON.stringify(bad).slice(0, 80));
    await assert.rejects(link.ask({ op: 'cm-read', steps: [], ...bad }), /focus|hops/);
  }
  assert.equal(sent.length, 2);
  const asked = [];
  const work = { ask: async (q) => { asked.push(q); return q.op === 'ready' ? { ok: true, text: '짓는 중' } : { ok: true, text: '{}' }; } };
  const m = createAiMcp({ work, node: () => ({ command: process.execPath }) });
  const av = await m._servers();
  const run = { started: Date.now(), servers: av, calls: [], writes: { blender: [], max: [], td: [], pd: [], app: [] }, done: false };
  assert.equal((await m._call(run, av, 'app_read_work', { focus: ['node-x'], hops: 1 })).isError, false);
  assert.deepEqual(asked.filter((q) => q.op === 'read').at(-1), { op: 'read', focus: ['node-x'], hops: 1 });
  // 검토 2차 ⑦: 객체가 아님·모르는 칸도 직접 거절(READ_SCHEMA와 같은 뜻)
  const { readProblem } = require('./ai-mcp-app.cjs');
  for (const bad of [[], 'x', 3, { focus: ['a'], extra: 1 }, { hop: 1 }]) assert.ok(readProblem(bad), JSON.stringify(bad));
  for (const good of [undefined, null, {}, { focus: ['a'] }, { hops: 0 }]) assert.equal(readProblem(good), null, JSON.stringify(good));
  assert.equal((await m._call(run, av, 'app_read_work', { focus: ['node-x'], extra: true })).isError, true);
  for (const bad of [{ focus: 'node-x' }, { focus: [3] }, { focus: ['ok', 3] }, { focus: [''] }, { focus: Array.from({ length: 65 }, (_, i) => `n${i}`) }, { hops: 7 }, { hops: 1.5 }]) {
    const r = await m._call(run, av, 'app_read_work', bad);
    assert.equal(r.isError, true, JSON.stringify(bad).slice(0, 80)); assert.match(r.text, /focus|hops/);
  }
  assert.equal(asked.filter((q) => q.op === 'read').length, 1);
  const tool = require('./ai-mcp-app.cjs').APP_TOOLS.find((t) => t.name === 'app_read_work');
  assert.deepEqual(Object.keys(tool.inputSchema.properties), ['focus', 'hops']); assert.match(tool.description, /partial/);
  // Code Mode 길(app.graph.read·app.work.read)은 broker가 같은 READ_SCHEMA로 먼저 거절(cm-contract validate — 고치지 않음)
  const C = require('./cm-contract.cjs');
  for (const bad of [{ focus: [3] }, { focus: ['ok', ''] }, { focus: Array.from({ length: 65 }, () => 'a') }, { hops: 7 }, { hops: 1.5 }]) assert.ok(C.validate(tool.inputSchema, bad).length > 0, JSON.stringify(bad).slice(0, 60));
  assert.deepEqual(C.validate(tool.inputSchema, { focus: ['a'], hops: 2 }), []);
});

// CM-FWD-01(PC 12-04: Code Mode 시퀀서 후보가 늘 "후보가 비었어요" — 이 다리가 cm- 질문의 music·pd·ext·pin을 버렸음)
test('CM-FWD-01 cm-preview·cm-commit: 시퀀서·Pd 후보·Max/TD 기록·Blender pin이 화면까지 · 틀린 모양은 안 넘김', async () => {
  const { link, sent } = rig(() => ({ ok: true, text: 'ok' }));
  const music = [{ op: 'track', preset: 'kick', as: 'k' }, { op: 'pattern', track: '$k', steps: 'x...x...x...x...' }];
  await link.ask({ op: 'cm-preview', steps: [], music, pd: { patch: '#N canvas 0 0 10 10 12;', expect: '', track: null } });
  await link.ask({ op: 'cm-commit', runId: 'r1', steps: [], music, pd: null, ext: { runId: 'r1', max: ['cwai_osc', 3], td: ['/cw_ai/a'] }, blender: { entry: 4, before: 'a', after: 'b', pin: 2 } });
  await link.ask({ op: 'cm-preview', steps: [], music: 'nope', pd: { patch: 1 }, ext: { max: [] } });
  const [p, c, bad] = sent.map(([, q]) => q);
  assert.deepEqual(p.music, music); assert.deepEqual(p.pd, { patch: '#N canvas 0 0 10 10 12;', expect: '', track: null });
  assert.deepEqual(c.music, music); assert.deepEqual(c.ext, { runId: 'r1', max: ['cwai_osc'], td: ['/cw_ai/a'] }); assert.deepEqual(c.blender, { entry: 4, before: 'a', after: 'b', pin: 2 });
  assert.equal(c.pd, undefined);
  for (const k of ['music', 'pd', 'ext']) assert.equal(bad[k], undefined, k);
  await link.ask({ op: 'cm-commit', runId: 'r2', music: Array.from({ length: 300 }, () => ({ op: 'bpm', bpm: 120 })), pd: { patch: 'x', expect: 'y', track: 7 }, blender: { entry: 1, before: 'a', after: 'b', pin: 1.5 } });
  const edge = sent.at(-1)[1];
  assert.equal(edge.music.length, 256); assert.equal(edge.pd.track, null); assert.equal('pin' in edge.blender, false);
});
