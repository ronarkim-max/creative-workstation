'use strict';
// CM-08 사용자 답(11-26 13:3x "재벤치 뒤 결정" — 그동안 설정 칸에 켜기 한 줄, 기본 끔): 화면 설정 → IPC → cm-setting → 다음 AI 부름이 실제로 하이브리드로.
// 등급: 진짜 createAiMcp·진짜 쓰기 고리·진짜 QuickJS worker · 가짜 ipcMain · 상태 있는 가짜 Max 허브(진짜 Max 아님).
const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('./cm-setting.cjs');
const { createAiMcp } = require('./ai-mcp.cjs');

function h0() { const h = {}; S.setupCodeModeSetting({ ipcMain: { handle: (ch, fn) => { h[ch] = fn; } }, assertTrustedFrame: () => {} }); return h; }
function ipc() { const h = {}; S.setupCodeModeSetting({ ipcMain: { handle: (ch, fn) => { h[ch] = fn; } }, assertTrustedFrame: () => {} }); return { set: (a) => h['cw:code-mode-set']({}, a), get: () => S.view() }; }
function hub() {
  const max = new Set();
  return async (b) => {
    if (b.list) return b.server === 'max' ? { ok: true, tools: ['get_objects_in_patch', 'add_max_object', 'remove_max_object', 'set_number', 'check_signal_safety'], schemas: {} } : { ok: false, error: 'no' };
    if (b.server === 'max' && b.remove) { for (const v of b.remove) max.delete(v); return { ok: true, text: 'removed' }; }
    if (b.tool === 'get_objects_in_patch') return { ok: true, text: JSON.stringify({ boxes: [...max].map((v) => ({ box: { varname: v, maxclass: 'newobj' } })), lines: [], ...(hub.big ? { pad: 'é"'.repeat(80000) } : {}) }) };
    if (b.tool === 'add_max_object') { max.add(b.args.varname); return { ok: true, text: '{"success": true}' }; }
    if (b.tool === 'remove_max_object') { max.delete(b.args.varname); return { ok: true, text: '{"success": true}' }; }
    return { ok: true, text: '{}' };
  };
}
const saved = { a: process.env.CW_CODE_MODE, b: process.env.CW_CODE_MODE_WRITE };
test.beforeEach(() => { delete process.env.CW_CODE_MODE; delete process.env.CW_CODE_MODE_WRITE; S.state.on = false; S.state.mode = 'direct'; S.state.next = null; });
test.after(() => { if (saved.a !== undefined) process.env.CW_CODE_MODE = saved.a; if (saved.b !== undefined) process.env.CW_CODE_MODE_WRITE = saved.b; S.state.on = false; S.state.mode = 'direct'; S.state.next = null; });

test('D5(12-02 과제별 라우터): 새로 띄운 데스크톱은 화면이 보내기 전에도 Auto(Code Mode 쓸 수 있음) · 화면이 끔을 보내면 Direct', async () => {
  const k = require.resolve('./cm-setting.cjs'); const old = require.cache[k]; delete require.cache[k];
  try {
    const F = require('./cm-setting.cjs');
    assert.deepEqual(F.view(), { on: true, mode: 'auto', next: null, env: 'off', effective: { hybrid: true, write: true } });
    const h = {}; F.setupCodeModeSetting({ ipcMain: { handle: (ch, fn) => { h[ch] = fn; } }, assertTrustedFrame: () => {} });
    const v = h['cw:code-mode-set']({}, { on: false }); assert.deepEqual(v.effective, { hybrid: false, write: false }); assert.equal(v.mode, 'direct');
  } finally { require.cache[k] = old; }
});

test('끔 · IPC 모양 검사 · 환경변수는 그대로(설정이 끄지 않음)', async () => {
  const i = ipc();
  assert.deepEqual(await i.get(), { on: false, mode: 'direct', next: null, env: 'off', effective: { hybrid: false, write: false } });
  assert.equal(Object.keys(h0()).join(), 'cw:code-mode-set', '채널은 set 하나');
  assert.throws(() => i.set({ on: 'yes' }), /on: boolean/); assert.throws(() => i.set(null), /on/);
  assert.deepEqual((await i.set({ on: true })).effective, { hybrid: true, write: true });
  await i.set({ on: false });
  process.env.CW_CODE_MODE = 'hybrid-preview';
  assert.deepEqual(await i.get(), { on: false, mode: 'direct', next: null, env: 'hybrid-read', effective: { hybrid: true, write: false } });
  process.env.CW_CODE_MODE_WRITE = '1';
  assert.equal((await i.get()).env, 'hybrid-write');
  // 시험이 직접 준 참/거짓은 설정보다 먼저(예전 시험 그대로)
  S.state.on = true; const f = S.flags(false, false); assert.equal(f.cm(), false); assert.equal(f.write(), false);
});

test('D5: Code Mode를 고르면 같은 데스크톱의 다음 부름이 cm_*만(재벤치 C+) · cm_execute 쓰기 = 후보(preview) · Direct면 예전 길 · 옛 {on:true} = Auto(요청 없으면 Direct)', async () => {
  const i = ipc();
  const ai = createAiMcp({ hub: hub(), ensure: async () => ({ ok: true }), work: null, node: () => ({ command: process.execPath }) }); // 제품처럼 codeMode 인자 없이(main.cjs와 같음)
  const p0 = await ai.prepare({ apps: ['max'] });
  assert.ok(p0.tools.includes('max_add_max_object'), p0.tools.join(','));
  assert.ok(!p0.tools.some((t) => t.startsWith('cm_')), `꺼짐: cm_ 없음 · ${p0.tools.join(',')}`);
  await p0.finish();

  await i.set({ on: true });
  assert.equal(S.view().mode, 'auto', '옛 화면의 켬 = Auto');
  const pa = await ai.prepare({ apps: ['max'] });
  assert.ok(pa.tools.includes('max_add_max_object') && !pa.tools.some((t) => t.startsWith('cm_')), `Auto · 요청 글 없음 → Direct: ${pa.tools.join(',')}`);
  await pa.finish();
  await i.set({ on: true, mode: 'code-mode' });
  const p1 = await ai.prepare({ apps: ['max'] });
  try {
    for (const t of ['cm_search', 'cm_execute', 'cm_rollback', 'cm_inspect']) assert.ok(p1.tools.includes(t), `Code Mode: ${t} · ${p1.tools.join(',')}`);
    assert.ok(!p1.tools.some((t) => !t.startsWith('cm_')), `Code Mode = cm_*만(H처럼 섞지 않음): ${p1.tools.join(',')}`);
    assert.match(p1.note, /Code Mode|cm_execute/);
    const run = ai._run();
    const r = JSON.parse((await ai._call(run, run.servers, 'cm_execute', { code: "const a = await tools.call('max.object.add', { varname: 'cwai_set', obj_type: 'cycle~', position: [0, 0] }); return a.status;" })).text);
    assert.equal(r.worker && r.worker.value, 'ok', JSON.stringify(r).slice(0, 1200));
    assert.equal(r.state, 'preview', '쓰기 후보 → 사람 채택 대기(하이브리드 쓰기)');
    assert.ok(run.calls.some((c) => c.name === 'cm_execute' && c.route === 'code-mode-write'), JSON.stringify(run.calls.map((c) => [c.name, c.route])));
    await ai.codeModeWrite.rollback(r.runId);
  } finally { await p1.finish(); }

  await i.set({ on: false });
  const p2 = await ai.prepare({ apps: ['max'] });
  assert.ok(!p2.tools.some((t) => t.startsWith('cm_')), p2.tools.join(','));
  const run2 = ai._run();
  assert.equal((await ai._call(run2, run2.servers, 'cm_execute', { code: 'return 1' })).isError, true, '끈 뒤에는 cm_ 부름도 거절');
  await p2.finish();
});

test('검토 CM-08③: 모드는 부름 시작 때 고정 — 도는 중 끄면 그 부름은 그대로(cm_rollback·cm_inspect로 후보 정리 가능) · 다음 부름부터 꺼짐 · 사람 정리 길(codeModeWrite.rollback)은 늘', async () => {
  const i = ipc();
  const ai = createAiMcp({ hub: hub(), ensure: async () => ({ ok: true }), work: null, node: () => ({ command: process.execPath }) });
  await i.set({ on: true });
  const p1 = await ai.prepare({ apps: ['max'] });
  const run = ai._run();
  const mk = async (v) => JSON.parse((await ai._call(run, run.servers, 'cm_execute', { code: `const a = await tools.call('max.object.add', { varname: '${v}', obj_type: 'cycle~', position: [0, 0] }); return a.status;` })).text);
  const r = await mk('cwai_f1');
  assert.equal(r.state, 'preview', JSON.stringify(r).slice(0, 800));
  await i.set({ on: false }); // 도는 중 끔
  const ins = await ai._call(run, run.servers, 'cm_inspect', { runId: r.runId });
  assert.equal(ins.isError, false, ins.text);
  const rb = await ai._call(run, run.servers, 'cm_rollback', { runId: r.runId });
  assert.equal(rb.isError, false, `같은 부름의 후보 정리는 그대로: ${rb.text}`);
  const r2 = await mk('cwai_f2');
  assert.equal(r2.state, 'preview', '같은 부름은 시작 때 모드 그대로(쓰기 후보)');
  await p1.finish();
  const p2 = await ai.prepare({ apps: ['max'] });
  assert.ok(!p2.tools.some((t) => t.startsWith('cm_')), '다음 부름부터 꺼짐');
  const h = await ai.codeModeWrite.rollback(r2.runId); // 사람 길: 앞 부름의 후보도 정리됨
  assert.notEqual(h && h.status, 'rejected', JSON.stringify(h));
  await p2.finish();
});

test('검토 CM-08③ 반대: 환경변수 읽기 모드로 시작한 부름은 도는 중 설정을 켜도 쓰기 고리로 안 감(도구 목록·설명과 권한이 같음)', async () => {
  process.env.CW_CODE_MODE = 'hybrid-preview';
  S.state.mode = 'code-mode'; // D5: 환경변수는 Code Mode를 쓸 수 있게 할 뿐 길을 정하지 않음 — 길은 설정(여기서는 Code Mode · 쓰기는 꺼짐)
  const i = ipc();
  const ai = createAiMcp({ hub: hub(), ensure: async () => ({ ok: true }), work: null, node: () => ({ command: process.execPath }) });
  const p = await ai.prepare({ apps: ['max'] });
  try {
    assert.ok(p.tools.includes('cm_execute') && !p.tools.includes('cm_rollback'), p.tools.join(','));
    await i.set({ on: true });
    const run = ai._run();
    await ai._call(run, run.servers, 'cm_execute', { code: 'return 1' });
    assert.ok(!run.calls.some((c) => c.route === 'code-mode-write'), JSON.stringify(run.calls.map((c) => [c.name, c.route])));
    assert.equal((await ai._call(run, run.servers, 'cm_rollback', { runId: 'run_x' })).isError, true);
  } finally { await p.finish(); }
});

test('검토 ⑤: 믿을 수 없는 쪽(창 밖 프레임)이 보낸 설정은 거절 · 상태 그대로', async () => {
  const h = {};
  S.setupCodeModeSetting({ ipcMain: { handle: (ch, fn) => { h[ch] = fn; } }, assertTrustedFrame: (ev) => { if (!ev || ev.trusted !== true) throw new Error('untrusted frame'); } });
  assert.throws(() => h['cw:code-mode-set']({ trusted: false }, { on: true }), /untrusted/);
  assert.equal(S.state.on, false);
  assert.deepEqual(h['cw:code-mode-set']({ trusted: true }, { on: true }).effective, { hybrid: true, write: true });
});

test('검토3 P1·P2: 정말 큰 성공 결과(Blender 미리 보기 diff 2000개 — 답 10만 자 넘음)의 cm_execute 답도 온전한 JSON · runId·status·state가 맨 위에 남음 · 후보 알림이 감 · inspect·rollback 됨', async () => {
  const i = ipc();
  const notes = [];
  const work = { ask: async (q) => (q.op === 'cm-revision' ? { ok: true, text: '{"revision":"1"}' } : { ok: false, error: 'x' }), cm: { host: () => {}, notify: (x) => notes.push(x) } };
  // 가짜 Blender 사이드카: 쓰기 한 번 뒤 장면에 물체 2000개 → 미리 보기 diff가 커서 cm_execute 답이 10만 자를 넘음(worker 값은 64KiB 상한이라 큰 답은 미리 보기에서 생김)
  let entries = [], next = 1, grown = false;
  const carCalls = [];
  const car = { status: () => ({ kind: 'embedded', state: 'ready', opened: 'scene.blend' }), internal: async (r) => {
    carCalls.push(r.action);
    if (r.action === 'start' || r.action === 'stop') return { ok: true, listening: r.action === 'start' };
    if (r.action === 'log') return { ok: true, hash: `h${entries.length}`, entries, pins: [{ id: 1 }] };
    if (r.action === 'pin') return { ok: true, pin: 1, from: next, hash: `h${entries.length}` };
    if (r.action === 'log') return { ok: true, hash: `h${entries.length}`, entries, pins: [{ id: 1 }] };
    if (r.action === 'unpin' || r.action === 'keep' || r.action === 'restore') { if (r.action === 'restore') { entries = []; grown = false; } return { ok: true, hash: 'h0' }; }
    if (r.action === 'command') {
      if (r.command.type === 'execute_code') { const id = next++; entries.push({ id, at: Date.now() / 1000, before: `h${entries.length}`, after: `h${entries.length + 1}`, code_sha: require('./cm-write.cjs').codeSha(String(r.command.params && r.command.params.code)) }); grown = true; return { ok: true, answer: { status: 'success', result: { executed: true, entry: id } } }; }
      return { ok: true, answer: { status: 'success', result: { name: 'Scene', objects: grown ? Array.from({ length: 2000 }, (_, k) => ({ name: `Obj_${k}_${'n'.repeat(20)}`, type: 'MESH', location: [k, 0, 0] })) : [{ name: 'Cube', type: 'MESH', location: [0, 0, 0] }] } } };
    }
    return { ok: false, error: 'x' };
  } };
  const ai = createAiMcp({ hub: hub(), ensure: async () => ({ ok: true }), car, work, node: () => ({ command: process.execPath }) });
  await i.set({ on: true });
  const p = await ai.prepare({ apps: ['blender'] });
  try {
    const run = ai._run();
    const r = await ai._call(run, run.servers, 'cm_execute', { code: "const a = await tools.call('blender.object.set_transform', { object: 'Cube', channel: 'location', value: [0, 0, 1] }); return a.status;" });
    assert.ok(r.text.length <= 100000, String(r.text.length));
    const j = JSON.parse(r.text);
    assert.ok(j.truncated && j.truncated.chars > 100000, `정말 컸어야 함: ${r.text.slice(0, 300)}`); // 큰 결과가 실제로 만들어졌다는 증거
    assert.match(j.runId, /^run_/); assert.equal(j.state, 'preview'); assert.equal(j.status, 'ok');
    assert.ok(notes.some((n) => n.kind === 'run' && n.run && n.run.runId === j.runId), `후보 알림: ${JSON.stringify(notes).slice(0, 300)}`);
    const ins = await ai._call(run, run.servers, 'cm_inspect', { runId: j.runId });
    assert.equal(ins.isError, false); assert.match(JSON.parse(ins.text).runId, /^run_/);
    assert.ok(grown, '쓰기 뒤 장면이 바뀌어 있었음');
    const rb = await ai._call(run, run.servers, 'cm_rollback', { runId: j.runId });
    assert.equal(rb.isError, false, rb.text);
    // 검토4: 되돌림이 장면을 실제로 되돌렸는지 — 체크포인트 restore를 불렀고 · 장면 정보가 시작(Cube 하나) · 기록 지문이 시작(h0)
    assert.ok(carCalls.includes('restore'), carCalls.join(','));
    const sc = await car.internal({ action: 'command', command: { type: 'get_scene_info', params: {} } });
    assert.deepEqual(sc.answer.result.objects.map((o) => o.name), ['Cube']);
    assert.equal((await car.internal({ action: 'log' })).hash, 'h0');
    assert.equal(JSON.parse(rb.text).blender.status, 'rolled-back', rb.text);
  } finally { await p.finish(); }
});

test('검토2 FX-03④: cm_execute 답이 100,000자를 넘어도 AI가 받는 글은 온전한 JSON(잘렸다는 표시와 함께) — slice로 깨지지 않음', async () => {
  const i = ipc();
  const ai = createAiMcp({ hub: hub(), ensure: async () => ({ ok: true }), work: null, node: () => ({ command: process.execPath }) });
  await i.set({ on: true });
  const p = await ai.prepare({ apps: ['max'] });
  try {
    const run = ai._run();
    const r = await ai._call(run, run.servers, 'cm_execute', { code: "return Array.from({ length: 3000 }, (_, k) => ({ k, s: 'é\"'.repeat(30) }));" });
    assert.ok(r.text.length <= 100000, String(r.text.length));
    let j; assert.doesNotThrow(() => { j = JSON.parse(r.text); }, r.text.slice(-200));
    if (r.text.length > 90000 || (j && j.truncated)) assert.match(JSON.stringify(j.truncated || {}), /지어내지/);
    // 직접 도구 길(done)도 같은 정직한 줄임: 15만 자 Max 읽기 답 → 온전한 JSON + truncated 표시
    hub.big = true;
    const big = await ai._call(run, run.servers, 'max_get_objects_in_patch', {});
    assert.ok(big.text.length <= 100000, String(big.text.length));
    const b = JSON.parse(big.text);
    assert.equal(b.truncated.chars > 100000, true); assert.match(b.truncated.note, /지어내지/); assert.equal(typeof b.head, 'string');
  } finally { hub.big = false; await p.finish(); }
});
