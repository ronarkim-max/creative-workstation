// CMO-CAPS — 사용자 11-25 18:18 결정 1·3: AI bpy 일괄 실행·Max 쓰기·TD 짓기·작품 단계 묶음을 Code Mode 기본 허락에(권한 확대·검사 완화 금지).
// 등급: **제품 길 그대로**(createAiMcp → 쓰기 고리 → 진짜 broker·journal·QuickJS worker → mcp 길 = 그 부름의 같은 call → 공통 정책 checkCall·소유권)
//       · 화면 쪽 진짜 TS 모듈(cm-work·runGrouped·makeUnifiedUndo·cm-ext-port) · **Max·TD·Blender는 상태 있는 가짜**(더하기·지우기·읽기가 맞아야 readback 통과)
//       — 실 Max·TD·Electron·실모델 아님(PC에서 따로).
const test = require('node:test');
const assert = require('node:assert/strict');
const { createAiMcp } = require('./ai-mcp.cjs');
const { DEFAULT_EXTRA, WRITE_CAPS } = require('./cm-write.cjs');
const { hasVar } = require('./cm-ext-undo.cjs');

function world() {
  const max = new Set(['human_dial']), td = new Set(['/project1/human']); // 사람 것
  const seen = [], st = { stuck: false };
  let entries = [], next = 1, sceneN = 0;
  const car = {
    status: () => ({ kind: 'embedded', state: 'ready', opened: 'scene.blend' }),
    internal: async (r) => {
      if (r.action === 'start' || r.action === 'stop') return { ok: true, type: 'mcp', listening: r.action === 'start' };
      if (r.action === 'log') return { ok: true, type: 'mcp', entries, pins: [], hash: `h${sceneN}` };
      if (r.action === 'pin') return { ok: true, pin: 1, from: next, hash: `h${sceneN}` };
      if (r.action === 'unpin' || r.action === 'keep') return { ok: true };
      if (r.action === 'command') return { ok: true, answer: { status: 'success', result: { name: 'Scene', objects: [] } } };
      return { ok: false, error: 'x' };
    },
  };
  const hub = async (b) => {
    seen.push(b);
    if (b.list) {
      if (b.server === 'max') return { ok: true, tools: ['get_objects_in_patch', 'add_max_object', 'connect_max_objects', 'set_number', 'set_message_text', 'set_object_attribute', 'remove_max_object', 'set_patch_lock'], schemas: {} };
      if (b.server === 'td') return { ok: true, tools: ['get_td_info', 'execute_code'], schemas: {} };
      return { ok: false, error: 'no' };
    }
    if (b.server === 'max' && b.remove) { if (st.stuck) return { ok: true, text: 'removed 0' }; for (const v of b.remove) if (v.startsWith('cwai_')) max.delete(v); return { ok: true, text: `removed ${b.remove.length}` }; }
    if (b.server === 'max') {
      if (b.tool === 'get_objects_in_patch') return { ok: true, text: JSON.stringify({ boxes: [...max].map((v) => ({ box: { varname: v, maxclass: 'newobj' } })), lines: [] }) }; // 실 Max 답 꼴(PC 벤치 maxRaw) — FX-04 지문이 구조로 읽음
      if (b.tool === 'add_max_object') { if (max.has(b.args.varname)) return { ok: true, text: '{"success": false}', isError: true }; max.add(b.args.varname); return { ok: true, text: '{"success": true}' }; }
      if (b.tool === 'remove_max_object') { max.delete(b.args.varname); return { ok: true, text: '{"success": true}' }; }
      return { ok: true, text: '{"success": true}' };
    }
    if (b.server === 'td' && b.tool === 'execute_code') {
      const code = b.args.code;
      // FX-04: TD 구조 지문 읽기(앱이 쓴 글 그대로) — 이 가짜 TD 상태의 지문(사용자 결정 11-26 14:4x: 못 읽으면 쓰지 않으므로 가짜도 답함)
      if (code === require('./cm-ext-revision.cjs').TD_FP_CODE) return { ok: true, text: JSON.stringify({ cw_fp: require('node:crypto').createHash('sha256').update([...td].sort().join('|')).digest('hex').slice(0, 24), ops: td.size }) };
      const lits = (() => { const m = /json\.loads\(("(?:[^"\\]|\\.)*")\)/.exec(code); return m ? JSON.parse(JSON.parse(m[1])) : null; })();
      if (code.includes("'left'")) return { ok: true, text: JSON.stringify({ left: lits.filter((p) => td.has(p)) }) };
      if (code.includes("'removed'")) { let n = 0; for (const p of lits) if (td.delete(p)) n++; return { ok: true, text: JSON.stringify({ removed: n }) }; }
      if (code.includes("spec = json.loads")) { for (const n of lits.nodes) td.add(`/cw_ai/${n.name}`); return { ok: true, text: JSON.stringify({ made: lits.nodes.map((n) => `/cw_ai/${n.name}`) }) }; }
      return { ok: true, text: '{}' };
    }
    return { ok: false, error: 'x' };
  };
  return { max, td, seen, car, hub, st };
}

test('기본 허락 목록: 결정 1·3에서 더한 것 = 직접 길이 이미 허락한 도구(새 도구·새 이름 없음)', () => {
  const { toolList } = require('./cm-policy.cjs');
  const { createRegistry } = require('./cm-registry.cjs');
  const reg = createRegistry();
  const av = { blender: { ok: true }, app: { ok: true }, max: { ok: true, tools: ['add_max_object', 'connect_max_objects', 'set_number', 'set_message_text', 'set_object_attribute', 'remove_max_object'], schemas: {} }, td: { ok: true, tools: [], schemas: {} } };
  const direct = new Set(toolList(av).map((t) => t.name));
  for (const id of DEFAULT_EXTRA) { const c = reg.get(id); assert.ok(c, id); assert.ok(direct.has(c.tool), `${id} → ${c.tool}는 직접 길 도구`); }
  const aw = WRITE_CAPS.find((c) => c.id === 'app.work.apply');
  assert.equal(aw.ownership, 'app:work-candidate'); assert.deepEqual(aw.routes, ['native'], 'Code Mode 안 작품 쓰기는 후보로만(mcp 직접 넣기 길 없음)');
  assert.ok(!DEFAULT_EXTRA.some((id) => id.startsWith('pd.')), 'DEFAULT_EXTRA(바로 쓰는 앱)에는 Pd 없음 — 앱 안 Pd 쓰기는 후보 판(cm-candidates.cjs · 감사 문서 7절)');
  assert.equal(hasVar('{"varname": "cwai_a"}', 'cwai_a'), true); assert.equal(hasVar('{"varname": "cwai_ab"}', 'cwai_a'), false);
});

test('Code Mode 제품 길: Max·TD 쓰기 = 같은 정책·소유권 → 실패하면 지우고 readback · 미리 보기 → 사람 채택 → Ctrl+Z 한 칸에 지움', async (t) => {
  const w = world();
  const mem = new Map();
  globalThis.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k), clear: () => mem.clear(), key: () => null, length: 0 };
  globalThis.window = globalThis;
  const { createDocumentStore } = await import('../app/src/model/history.ts');
  const { createSeedProject } = await import('../app/src/model/seed.ts');
  const ee = await import('../app/src/app/external-edits.ts');
  const cmw = await import('../app/src/app/cm-work.ts');
  const store = createDocumentStore(createSeedProject());
  cmw.setCmStore(store);
  const notes = [], errors = [];
  const u = ee.makeUnifiedUndo((m) => errors.push(m), (m) => notes.push(m));
  const idle = async () => { await new Promise((r) => setTimeout(r, 0)); while (u.busy()) await new Promise((r) => setTimeout(r, 10)); };

  const ai = createAiMcp({ hub: w.hub, ensure: async () => ({ ok: true }), car: w.car, work: { ask: (q) => cmw.answerCm(q) }, node: () => ({ command: process.execPath }), codeMode: true, codeModeWrite: true });
  globalThis.creativeConnections = { cmAdopt: (a) => (a.action === 'undo-ext' ? ai.codeModeWrite.undoExt(a.runId) : Promise.resolve({ status: 'rejected' })) };
  const p = await ai.prepare({ apps: ['max', 'td'] });
  t.after(() => p.finish());
  const run = ai._run();
  assert.ok(run.servers.max && run.servers.max.ok, JSON.stringify(run.servers.max));
  const exec = async (code) => { const r = await ai._call(run, run.servers, 'cm_execute', { code }); return JSON.parse(r.text); };
  const ADD = `
    const a = await tools.call('max.object.add', { varname: 'cwai_osc', obj_type: 'cycle~', args: [220], position: [40, 40] });
    const b = await tools.call('max.object.set_number', { varname: 'cwai_osc', value: 330 });
    const c = await tools.call('td.network.build', { nodes: [{ type: 'noiseTOP', name: 'n1' }] });
    __TAIL__
    return [a.status, b.status, c.status];`;

  await t.test('남의 물체는 Code Mode에서도 못 건드림(같은 소유권 검사) · 기본 허락에 Max·TD 쓰기가 있음', async () => {
    const r = await exec(`
      const s = await tools.call('max.object.set_number', { varname: 'human_dial', value: 3 });
      const l = await tools.call('max.object.add', { varname: 'osc1', obj_type: 'cycle~' });
      return [s.status + ':' + (s.error && s.error.detail), l.status + ':' + (l.error && l.error.detail)];`);
    assert.equal(r.worker.status, 'ok', JSON.stringify(r).slice(0, 1500));
    assert.match(r.worker.value[0], /^(failed|rejected):.*이번에 AI가 더한 물체/); assert.match(r.worker.value[1], /^(failed|rejected):.*cwai_/);
    assert.ok(w.max.has('human_dial') && !w.max.has('osc1'));
  });

  await t.test('중간 실패 → 이 run이 더한 Max·TD 지우고 다시 읽어 확인(rolled-back) · 사람 것 그대로', async () => {
    const r = await exec(ADD.replace('__TAIL__', "throw new Error('일부러 실패');"));
    assert.equal(r.state, 'rolled-back', JSON.stringify(r).slice(0, 2000));
    assert.equal(r.ext.status, 'rolled-back'); assert.match(r.ext.detail, /Max 1·TD 1개 지움\(readback 확인\)/);
    assert.ok(!w.max.has('cwai_osc') && !w.td.has('/cw_ai/n1')); assert.ok(w.max.has('human_dial') && w.td.has('/project1/human'), '사람 것 그대로');
    assert.ok(!run.writes.max.some((x) => x.varname === 'cwai_osc'), '세션 기록에서도 뺌(AI 카드 되돌리기가 없는 것을 또 지우지 않음)');
  });

  await t.test('미리 보기(후보) → 사람 채택 → Ctrl+Z 한 칸 = 지우고 확인 · 다시 실행은 정직하게 못 함', async () => {
    const r = await exec(ADD.replace('__TAIL__', ''));
    assert.equal(r.state, 'preview', JSON.stringify(r).slice(0, 2000));
    assert.deepEqual(r.worker.value, ['ok', 'ok', 'ok']);
    assert.deepEqual(r.preview.ext.max, ['cwai_osc']); assert.deepEqual(r.preview.ext.td, ['/cw_ai/n1']);
    const c = await ai.codeModeWrite.commit(r.runId, { label: 'Code Mode Max·TD' });
    assert.equal(c.state, 'committed', JSON.stringify(c));
    assert.ok(w.max.has('cwai_osc') && w.td.has('/cw_ai/n1'), '채택 = 그대로 둠');
    assert.deepEqual(ee.externalHistory.entries().map((e) => e.kind), ['group'], '실행 취소 한 칸');
    u.undo(store); await idle();
    assert.ok(!w.max.has('cwai_osc') && !w.td.has('/cw_ai/n1'), `Ctrl+Z 한 번에 지움 · ${errors.concat(notes).join(' | ')}`);
    assert.ok(w.max.has('human_dial'));
    u.redo(store); await idle();
    assert.ok(!w.max.has('cwai_osc'), '다시 실행은 하지 않음');
    assert.match(errors.concat(notes).join('\n'), /다시 실행/);
  });

  await t.test('부분 채택: Max만 채택 → TD 후보는 지우고 확인', async () => {
    const r = await exec(ADD.replace('cwai_osc', 'cwai_osc2').replace(/'cwai_osc'/g, "'cwai_osc2'").replace("name: 'n1'", "name: 'n2'").replace('__TAIL__', ''));
    assert.equal(r.state, 'preview', JSON.stringify(r).slice(0, 1500));
    const c = await ai.codeModeWrite.commit(r.runId, { parts: ['max'] });
    assert.equal(c.state, 'committed', JSON.stringify(c));
    assert.ok(w.max.has('cwai_osc2') && !w.td.has('/cw_ai/n2'));
  });

  await t.test('readback을 못 하면(Max 읽기 실패) 되돌렸다고 말하지 않음 → blocked', async () => {
    const orig = w.hub;
    const r0 = await exec(ADD.replace(/cwai_osc/g, 'cwai_osc3').replace("name: 'n1'", "name: 'n3'").replace('__TAIL__', ''));
    assert.equal(r0.state, 'preview');
    w.st.stuck = true; // Max가 지우기에 답은 했는데 실제로 안 지움 → 다시 읽으면 아직 있음
    const rb = await ai.codeModeWrite.rollback(r0.runId);
    w.st.stuck = false;
    assert.equal(rb.state, 'blocked', JSON.stringify(rb).slice(0, 1500)); assert.match(rb.ext.detail, /아직 남음/);
    void orig;
  });

  await t.test('bpy 일괄(AI가 쓴 bpy): blender.code.execute도 기본 허락(batch.exec와 같은 도구·같은 검사)', async () => {
    const { createWriteFacade } = require('./cm-write-facade.cjs');
    const ids = new Set();
    const f = createWriteFacade({ sandbox: require('./cm-sandbox.cjs').createSandbox(), registry: require('./cm-registry.cjs').createRegistry(), journal: require('./cm-journal.cjs').createJournal(), car: w.car, app: null, av: () => ({ blender: { ok: true } }) });
    const ctx = await f.tx.begin({ apps: ['blender'] });
    for (const id of ctx.allowedCapabilities) ids.add(id);
    await f.tx.rollback(ctx.runId, 'test');
    for (const id of ['blender.code.execute', 'blender.batch.exec', 'blender.batch.set_transform']) assert.ok(ids.has(id), `${id} 기본 허락`);
  });
});
