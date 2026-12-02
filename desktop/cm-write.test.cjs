// CODE-MODE-HYBRID-01 CM-03 — Blender + Renat 그래프 좁은 write 수직 통합(설계 9절 CM-03 게이트).
// 등급: **진짜 bpy**(Blender 5.3 모듈 — 진짜 사이드카 integrations/blender_sidecar.py를 진짜 관리자 desktop/blender-sidecar.cjs로 띄움) ·
//       진짜 격리 worker(cm-sandbox QuickJS) · 진짜 CM-01 broker·journal · 화면 쪽은 **진짜 TS 모듈**(DocumentStore·planFromAI·runGrouped·
//       makeUnifiedUndo = Ctrl+Z가 부르는 그것 · cm-work.ts · cm-blender-port.ts)을 node에서 그대로 — Electron IPC·화면 그림은 없음(e2e 아님).
//       AI 프로그램은 시험이 쓴 JS(실모델 아님 — 실Claude CLI는 CM-T05).
// 원본 보호: 시험 장면 app/e2e/assets/blend/gn-a.blend를 임시 폴더 "원본"으로 복사 → 그 복사본을 앱 관리 사본처럼 엶. 원본·사본 파일 지문이 끝까지 같아야 함.
// bpy가 없으면 건너뜀(통과 아님).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn, spawnSync } = require('node:child_process');
const { createBlenderSidecar } = require('./blender-sidecar.cjs');
const { createRegistry } = require('./cm-registry.cjs');
const { createJournal } = require('./cm-journal.cjs');
const { createSandbox } = require('./cm-sandbox.cjs');
const { createWriteFacade, codeModeWriteOn, WRITE_TOOLS } = require('./cm-write-facade.cjs');
const { blenderTransformCode, WRITE_CAPS } = require('./cm-write.cjs');

const ROOT = path.join(__dirname, '..');
const PY = process.env.CW_BPY_PYTHON || 'python3';
const HAS_BPY = spawnSync(PY, ['-s', '-c', 'import bpy'], { timeout: 60000, stdio: 'ignore', env: { ...process.env, PYTHONNOUSERSITE: '1' } }).status === 0;
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const G = { work: 'cm-test', seq: 1 };

test('lower: 형식 있는 인자만 앱이 쓴 bpy 글로(이름은 JSON 글자 · 틀리면 throw)', () => {
  const code = blenderTransformCode({ object: 'Bra"nch\\es', channel: 'location', value: [0, 0, 1.5] });
  assert.match(code, /objects\.get\("Bra\\"nch\\\\es"\)/);
  assert.match(code, /_o\.location = \(0, 0, 1\.5\)/);
  for (const bad of [{ object: '', channel: 'location', value: [0, 0, 0] }, { object: 'a\nimport os', channel: 'location', value: [0, 0, 0] }, { object: '__x', channel: 'location', value: [0, 0, 0] },
    { object: 'a', channel: 'data', value: [0, 0, 0] }, { object: 'a', channel: 'scale', value: [0, 0] }, { object: 'a', channel: 'scale', value: [0, 0, NaN] }, { object: 'a', channel: 'scale', value: [0, 0, 1e9] }]) assert.throws(() => blenderTransformCode(bad));
  for (const c of WRITE_CAPS.filter((x) => x.effect !== 'read')) assert.notEqual(c.rollback, 'none', `${c.id}: 되돌릴 길이 있어야 함`);
  const S = require('./cm-setting.cjs'), was = S.state.on;
  assert.equal(codeModeWriteOn({}), true, 'CM-08 12-02 임시 기본 켬(과제별 라우터 대기)');
  S.state.on = false; // 화면이 끔을 보낸 뒤 = 환경변수만(예전 뜻)
  try { assert.equal(codeModeWriteOn({}), false, '끔'); assert.equal(codeModeWriteOn({ CW_CODE_MODE: 'hybrid-preview' }), false); assert.equal(codeModeWriteOn({ CW_CODE_MODE: 'hybrid-preview', CW_CODE_MODE_WRITE: '1' }), true); } finally { S.state.on = was; }
  assert.deepEqual(WRITE_TOOLS.map((t) => t.name), ['cm_execute', 'cm_rollback'], 'AI에게 commit 도구는 없음(채택은 사람)');
});

test('CM-03 진짜 bpy: 읽기 → 측정값으로 작품 값 → Blender 값 → preview diff → commit → Ctrl+Z 한 번에 둘 다 원래 · 실패 주입', { skip: !HAS_BPY && 'bpy(Blender 모듈)가 없음', timeout: 240000 }, async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cm03-'));
  const original = path.join(dir, 'original.blend'), managed = path.join(dir, 'managed-copy.blend');
  fs.copyFileSync(path.join(ROOT, 'app', 'e2e', 'assets', 'blend', 'gn-a.blend'), original);
  fs.copyFileSync(original, managed);
  const shaOriginal = sha(original), shaManaged = sha(managed);
  const car = createBlenderSidecar({ env: { ...process.env, CW_BLENDER_SIDECAR: spawnSync('which', [PY]).stdout.toString().trim() || PY }, integrations: path.join(ROOT, 'integrations'), exists: fs.existsSync, spawn, makeProfile: () => fs.mkdtempSync(path.join(dir, 'p-')) });
  t.after(() => { car.dispose(); fs.rmSync(dir, { recursive: true, force: true }); });
  let rid = 100;
  const opened = await car.request({ id: ++rid, gen: G, type: 'open', path: managed });
  assert.equal(opened.ok, true, opened.error);

  // 화면 쪽(진짜 TS 모듈) — 화면 다리는 사이드카 관리자의 화면 길(request — mcp는 status·log·revert만)
  const mem = new Map();
  globalThis.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k), clear: () => mem.clear(), key: () => null, length: 0 };
  globalThis.window = globalThis;
  globalThis.creativeConnections = { blendRequest: (r) => car.request(r) };
  const { createDocumentStore } = await import('../app/src/model/history.ts');
  const { createSeedProject } = await import('../app/src/model/seed.ts');
  const ee = await import('../app/src/app/external-edits.ts');
  const cmw = await import('../app/src/app/cm-work.ts');
  const store = createDocumentStore(createSeedProject());
  cmw.setCmStore(store);
  const notes = [], errors = [];
  const u = ee.makeUnifiedUndo((m) => errors.push(m), (m) => notes.push(m));
  const idle = async () => { await new Promise((r) => setTimeout(r, 0)); while (u.busy()) await new Promise((r) => setTimeout(r, 10)); };
  const rate = () => store.getSnapshot().document.composition.nodes['node-sensor-noise'].params.find((p) => p.id === 'rate').base;

  let hook = null; // 실패 주입 자리(사이드카 명령 직전)
  let lose = null; // 응답 유실 주입: 명령은 진짜로 보내고 답만 버림
  const carH = { internal: async (req) => { if (hook) await hook(req); const r = await car.internal(req); if (lose && lose(req)) { lose = null; return { ok: false, error: '시간 초과(시험이 답을 버림)' }; } return r; } };
  const app = { ask: (q) => cmw.answerCm(q) };
  const sandbox = createSandbox();
  const journal = createJournal();
  const f = createWriteFacade({ sandbox, registry: createRegistry(), journal, car: carH, app, av: () => ({ blender: { ok: true }, app: { ok: true } }) });
  const sceneHash = async () => (await car.request({ id: ++rid, gen: G, type: 'mcp', action: 'log' })).hash;
  const loc = async (name) => { const r = await car.internal({ type: 'mcp', action: 'command', command: { type: 'get_object_info', params: { name } }, gen: G }); return r.answer.result.location; };
  const base = await sceneHash();
  const baseLoc = await loc('Branches');

  // 측정 → 작품 값 → Blender 값 (worker 안 AI 프로그램)
  const PROGRAM = `
    const found = await capabilities.search('blender');
    const o = await tools.call('blender.object.inspect', { name: 'Sun' });
    if (o.status !== 'ok') throw new Error('읽기 실패 ' + JSON.stringify(o.error));
    const sunZ = o.data.location[2];                       // 측정: 해 높이
    const v = Math.round(Math.min(1, Math.abs(sunZ) / 10) * 1000) / 1000;
    const s = await tools.call('app.graph.set_value', { node: 'node-sensor-noise', param: 'rate', value: v });
    if (s.status !== 'ok') throw new Error('작품 값 ' + JSON.stringify(s.error));
    const b = await tools.call('blender.object.set_transform', { object: 'Branches', channel: 'location', value: [0, 0, 1 + v] });
    if (b.status !== 'ok') throw new Error('Blender 값 ' + JSON.stringify(b.error));
    __TAIL__
    return { sunZ, v, found: found.map((c) => c.id) };`;

  await t.test('1. 끝까지: preview(작품 그대로 · 실제 diff) → commit(실행 취소 한 칸) → Ctrl+Z 한 번 = 작품·Blender 둘 다 원래 · 원본 지문 그대로', async () => {
    const r = await f.execute({ code: PROGRAM.replace('__TAIL__', ''), intent: '해 높이로 소음 속도 · 가지 높이' });
    assert.ok(r.worker, JSON.stringify(r)); assert.equal(r.worker.status, 'ok', JSON.stringify(r).slice(0, 3000));
    assert.equal(r.state, 'preview', JSON.stringify(r));
    const v = r.worker.value.v;
    assert.equal(r.worker.value.sunZ, 8); assert.equal(v, 0.8, '측정값(해 높이 8 → 0.8)');
    assert.ok(r.worker.value.found.includes('blender.batch.exec'), 'CMO-CAPS 결정 1(11-25 18:18): AI가 쓴 bpy 일괄 실행이 기본 run에 있음(같은 사이드카 검사)');
    assert.equal(rate(), 0.5, '채택 전 작품은 그대로(후보는 문서 밖)');
    const p = r.preview;
    assert.equal(p.blender.before, base); assert.notEqual(p.blender.after, base);
    assert.deepEqual(p.blender.diff, [{ object: 'Branches', change: 'location', before: baseLoc.map((x) => Math.round(x * 1e4) / 1e4), after: [0, 0, Math.round((1 + v) * 1e4) / 1e4] }]);
    assert.deepEqual(p.app.preview.ops, [{ type: 'param.set', node: 'node-sensor-noise', param: 'rate', before: 0.5, after: v }]);
    const calls = journal.get(r.runId).calls;
    assert.deepEqual(calls.map((c) => [c.capability, c.route, c.status]), [['blender.object.inspect', 'native', 'ok'], ['app.graph.set_value', 'native', 'ok'], ['blender.object.set_transform', 'native', 'ok']]);

    const c = await f.commit(r.runId, { label: 'Code Mode: 가지 → 소음' });
    assert.equal(c.state, 'committed', JSON.stringify(c));
    assert.equal(rate(), v); assert.equal(await sceneHash(), p.blender.after);
    assert.deepEqual(ee.externalHistory.entries().map((e) => e.kind), ['group'], '실행 취소 기록 한 칸');
    assert.match(u.undoLabel(store), /Code Mode: 가지 → 소음/);

    u.undo(store); await idle();
    assert.equal(rate(), 0.5, '작품 원래'); assert.equal(await sceneHash(), base, 'Blender 원래(지문 readback)');
    assert.deepEqual(await loc('Branches'), baseLoc);
    assert.match(notes.at(-1), /모두 원래 값/);
    assert.equal(sha(original), shaOriginal, '원본 .blend 지문 그대로'); assert.equal(sha(managed), shaManaged, '앱 사본 파일도 저장 안 함');

    // 다시 실행: Blender 사본은 실행 전 장면만 가져 다시 할 수 없음 → 정직하게 못 함(작품도 원래대로 둠 — 반쪽 다시 실행 없음)
    u.redo(store); await idle();
    assert.equal(rate(), 0.5); assert.equal(await sceneHash(), base);
    assert.match(errors.concat(notes).join('\n'), /다시 실행 못 했어요|다시 실행은 아직 못/);
  });

  const expectBack = async (r, what) => {
    assert.equal(r.state, 'rolled-back', `${what}: ${JSON.stringify(r)}`);
    assert.equal(r.blender.status, 'rolled-back'); assert.equal(r.blender.readback, base, `${what}: readback 지문 = baseline`);
    assert.equal(await sceneHash(), base); assert.equal(rate(), 0.5, `${what}: 작품 그대로`);
  };

  await t.test('2. 중간 실패(Blender 쓴 뒤 throw) → rollback · readback', async () => {
    const r = await f.execute({ code: PROGRAM.replace('__TAIL__', "throw new Error('일부러 중간 실패');") });
    assert.equal(r.worker.status, 'failed'); await expectBack(r, '중간 실패');
  });

  await t.test('3. 시간 초과(무한 루프) → cpu-limit → rollback', async () => {
    const r = await f.execute({ code: PROGRAM.replace('__TAIL__', 'while (true) {}') });
    assert.match(String(r.worker.error && r.worker.error.code), /cpu|limit|timeout/); await expectBack(r, '무한 루프');
  });

  await t.test('4. worker crash(Blender 쓴 뒤 SIGKILL) → rollback', async () => {
    hook = async (req) => { // Blender를 쓴 뒤의 장면 읽기 직전(worker 안 tools.call) worker 프로세스를 죽임
      const run = journal.list().find((x) => x.state === 'running');
      if (req.command && req.command.type === 'get_scene_info' && run && journal.get(run.runId).calls.some((c) => c.capability === 'blender.object.set_transform')) { hook = null; sandbox.cancel(run.runId); }
    };
    const code = PROGRAM.replace('__TAIL__', "await tools.call('blender.scene.inspect', {}); await tools.call('blender.scene.inspect', {});");
    const run = f.execute({ code });
    const r = await run; hook = null;
    assert.notEqual(r.worker.status, 'ok'); await expectBack(r, 'worker crash');
  });

  await t.test('5. 권한 밖: run에 허락 안 된 쓰기 · raw bpy · 없는 앱 → 거절, Blender 기록 없음', async () => {
    const before = (await car.request({ id: ++rid, gen: G, type: 'mcp', action: 'log' })).entries.length;
    const r = await f.execute({ capabilities: ['blender.object.inspect'], code: `
      const a = await tools.call('blender.object.set_transform', { object: 'Branches', channel: 'location', value: [0, 0, 9] });
      const b = await tools.call('blender.code.execute', { code: 'import os' });
      const c = await tools.call('td.network.build', { nodes: [] });
      return [a, b, c].map((x) => x.status + ':' + x.error.code);` });
    assert.deepEqual(r.worker.value, ['rejected:capability-not-allowed', 'rejected:capability-not-allowed', 'rejected:app-not-allowed']);
    assert.equal(r.state, 'preview'); assert.equal(r.preview.blender.changed, false);
    assert.equal((await car.request({ id: ++rid, gen: G, type: 'mcp', action: 'log' })).entries.length, before, 'Blender에 아무것도 안 감');
    // CMO-CAPS 결정 1(11-25 18:18): 기본 run에 AI bpy 일괄 실행이 있음 — 검사는 그대로(사이드카 check_code가 파일·프로그램 접근을 거절, 장면 그대로)
    const h0 = (await car.request({ id: ++rid, gen: G, type: 'mcp', action: 'log' })).hash;
    const d = await f.execute({ code: "const r = await tools.call('blender.batch.exec', { code: 'import os\\nos.system(\"x\")' }); return r.status + ':' + (r.error && r.error.detail)" });
    assert.match(d.worker.value, /^failed:.*(모듈|os)/, JSON.stringify(d.worker)); assert.equal((await car.request({ id: ++rid, gen: G, type: 'mcp', action: 'log' })).hash, h0, '장면 그대로');
    await f.rollback(d.runId);
    // 형식 밖 인자 → schema(앱이 bpy 글을 안 만듦)
    const e = await f.execute({ code: "return (await tools.call('blender.object.set_transform', { object: 'Branches', channel: 'location', value: [0, 0, 1], code: 'import os' })).error.code" });
    assert.equal(e.worker.value, 'schema');
  });

  await t.test('6. stale revision: 사람이 run 도중 작품을 고침 → 쓰기 거절 · 미리 보기 뒤 고침 → 채택 거절 + Blender 되돌림', async () => {
    hook = async (req) => { if (req.command && req.command.type === 'get_object_info') { hook = null; store.dispatch({ id: 'person-1', label: '사람 편집', origin: 'user', ops: [{ type: 'param.set', args: { nodeId: 'node-sensor-noise', paramId: 'seed', base: 11 } }] }); } };
    const r = await f.execute({ code: PROGRAM.replace('__TAIL__', '') });
    assert.match(JSON.stringify(r.worker.error), /stale-revision/); await expectBack(r, 'run 도중 사람 편집');
    assert.equal(store.getSnapshot().document.composition.nodes['node-sensor-noise'].params.find((p) => p.id === 'seed').base, 11, '사람 값 그대로');

    const r2 = await f.execute({ code: PROGRAM.replace('__TAIL__', '') });
    assert.equal(r2.state, 'preview');
    store.dispatch({ id: 'person-2', label: '사람 편집 2', origin: 'user', ops: [{ type: 'param.set', args: { nodeId: 'node-sensor-noise', paramId: 'seed', base: 12 } }] });
    const c = await f.commit(r2.runId);
    assert.equal(c.status, 'rejected', JSON.stringify(c)); assert.equal(c.error.code, 'stale-revision');
    assert.equal(c.state, 'rolled-back'); assert.equal(await sceneHash(), base); assert.equal(rate(), 0.5);
  });

  await t.test('7. 부분 채택: 작품만 채택 → Blender 되돌림 · 실행 취소 한 칸은 작품만', async () => {
    const r = await f.execute({ code: PROGRAM.replace('__TAIL__', '') });
    const c = await f.commit(r.runId, { parts: ['app'] });
    assert.equal(c.state, 'committed', JSON.stringify(c));
    assert.equal(await sceneHash(), base, 'Blender 안 채택 = 되돌림'); assert.equal(rate(), r.worker.value.v);
    u.undo(store); await idle();
    assert.equal(rate(), 0.5); assert.equal(await sceneHash(), base);
  });

  await t.test('8. 사람이 채택 뒤 Blender를 바꾸면 Ctrl+Z는 Blender를 덮지 않음(needs-person)', async () => {
    const r = await f.execute({ code: PROGRAM.replace('__TAIL__', '') });
    await f.commit(r.runId);
    await car.internal({ type: 'mcp', action: 'command', command: { type: 'execute_code', params: { code: "bpy.context.scene.objects['Camera'].location = (1, 2, 3)" } }, gen: G }); // 다른 쪽(사람 자리) 고침
    const changed = await sceneHash();
    u.undo(store); await idle();
    assert.equal(await sceneHash(), changed, 'Blender는 덮지 않음'); assert.equal(rate(), 0.5, '작품 쪽은 되돌림');
    assert.match(errors.concat(notes).join('\n'), /덮지 않았|덮지 않음|바뀌어/);
    assert.equal(sha(original), shaOriginal, '원본 .blend 지문 끝까지 그대로');
  });
  await t.test('9. Blender stale: 사람이 run 도중 Blender를 고침 → Blender 쓰기 거절(덮지 않음) · 사람 값 그대로', async () => {
    hook = async (req) => { if (req.command && req.command.type === 'get_object_info') { hook = null; await car.internal({ type: 'mcp', action: 'command', command: { type: 'execute_code', params: { code: "bpy.context.scene.objects['Camera'].location = (6, -6, 4)" } }, gen: G }); } };
    const before = await sceneHash();
    const r = await f.execute({ code: PROGRAM.replace('__TAIL__', '') });
    assert.match(JSON.stringify(r.worker.error), /stale-revision/);
    assert.equal(r.state, 'blocked', '이 run의 Blender 기록 없이 장면이 baseline과 달라짐 → 덮지 않고 UNKNOWN/BLOCKED');
    assert.equal(r.blender.status, 'unknown'); assert.notEqual(await sceneHash(), before);
    assert.deepEqual(await loc('Camera'), [6, -6, 4], '사람 값 그대로'); assert.equal(rate(), 0.5);
  });

  await t.test('10. 응답 유실(Blender 쓰기는 됐는데 답이 없음) → unknown · 다시 안 보냄 · 사이드카 기록으로 찾아 rollback · readback', async () => {
    const start = await sceneHash();
    lose = (req) => req.command && req.command.type === 'execute_code';
    const r = await f.execute({ code: `
      const b = await tools.call('blender.object.set_transform', { object: 'Branches', channel: 'scale', value: [2, 2, 2] });
      return b.status;` });
    assert.equal(r.worker.value, 'unknown', 'AI 프로그램은 unknown을 받음(성공으로 안 침)');
    assert.equal(r.state, 'rolled-back', JSON.stringify(r)); assert.equal(r.blender.readback, start);
    assert.equal(journal.get(r.runId).calls.filter((c) => c.capability === 'blender.object.set_transform').length, 1, '자동 재시도 없음');
    assert.equal(sha(original), shaOriginal);
  });
  await t.test('11. 직접 MCP 길(ai-mcp.cjs)에 붙은 쓰기 façade: 플래그 꺼짐 = 없음 · 켜짐 = cm_execute(후보) → 사람 commit → Ctrl+Z', async () => {
    const { createAiMcp } = require('./ai-mcp.cjs');
    const work = { ask: (q) => cmw.answerCm(q) };
    const start = await sceneHash(); // 8·9에서 사람 자리가 Camera를 바꿈 — 이 시험의 시작 장면
    const off = createAiMcp({ car, work, node: () => ({ command: process.execPath }), codeMode: true, codeModeWrite: false });
    const p0 = await off.prepare({ apps: ['blender'] }); assert.ok(!p0.tools.includes('cm_rollback')); await p0.finish();
    const on = createAiMcp({ car, work, node: () => ({ command: process.execPath }), codeMode: true, codeModeWrite: true });
    const p1 = await on.prepare({ apps: ['blender'] });
    assert.ok(p1.tools.includes('cm_execute') && p1.tools.includes('cm_rollback') && !p1.tools.includes('cm_commit'), p1.tools.join(','));
    const run = on._run();
    const r = await on._call(run, run.servers, 'cm_execute', { code: PROGRAM.replace('__TAIL__', ''), intent: 'ai-mcp 길' });
    assert.equal(r.isError, false, r.text);
    const v = JSON.parse(r.text);
    assert.equal(v.state, 'preview'); assert.equal(rate(), 0.5);
    assert.deepEqual(run.calls[0] && [run.calls[0].name, run.calls[0].route, run.calls[0].ok], ['cm_execute', 'code-mode-write', true]);
    assert.ok(run.calls.slice(1).every((c) => c.route === 'direct' && /^blender_/.test(c.name)), 'CMO-CAPS: Code Mode 안 mcp 길 부름도 이 부름의 같은 기록에(공통 기록 우회 없음)');
    const c = await on.codeModeWrite.commit(v.runId, { label: 'ai-mcp Code Mode' });
    assert.equal(c.state, 'committed', JSON.stringify(c)); assert.equal(rate(), 0.8);
    await p1.finish();
    u.undo(store); await idle();
    assert.equal(rate(), 0.5); assert.equal(await sceneHash(), start, 'Blender도 시작 장면');
    assert.equal(sha(original), shaOriginal);
  });
});
