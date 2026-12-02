// CODE-MODE-HYBRID-01 CM-06 — 창작 경로 통합(설계 8절): 다매체 run 하나(Blender 측정 → 앱 그래프 → Pd 엔진) · 부분 채택 · Ctrl+Z 한 번 ·
// 공통 타임라인에 따라 변함(정지 장면 아님) · 사람이 결과 노드 식·Pd 상자를 직접 고침 · 실험(seed 여러 개 → 기술 유효성만 · 실패도 보관 · lineage) ·
// 재현(같은 seed → exact) · 재사용 절차 후보(검증 → 사람만 등록 · 자동 실행 없음) · 사람 채택 자리(IPC — AI 도구에 commit 없음).
// 등급: **진짜 bpy**(Blender 5.3 모듈 · 진짜 사이드카) · **진짜 Pd 엔진**(pd-serve, 오프라인 render_check) · 진짜 격리 worker(QuickJS) · 진짜 broker·journal ·
//       화면 쪽 **진짜 TS 모듈**(DocumentStore·planFromAI·runGrouped·makeUnifiedUndo·expr 해석기). Electron IPC는 가짜 ipcMain(같은 처리기 함수) · AI 프로그램은
//       시험이 쓴 JS(실모델 아님 — 구독 CLI는 UNVERIFIED, CM-T05). 원본 보호: 시험용 새 장면 사본만(원본 .blend 지문 끝까지 같음) — 사용자 작품 안 씀.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn, spawnSync } = require('node:child_process');
const { createBlenderSidecar } = require('./blender-sidecar.cjs');
const { createJournal } = require('./cm-journal.cjs');
const { createSandbox } = require('./cm-sandbox.cjs');
const { createWriteFacade, aiMcpWriteHook } = require('./cm-write-facade.cjs');
const { withPdEngine, registryForPdEngine, createCreative, CREATE_TOOLS, CODE_MODE_NOTE } = require('./cm-create.cjs');
const { setupCmAdopt } = require('./cm-adopt-main.cjs');
const { PdServe, DEFAULT_BIN } = require('./patch-control-pd.cjs');
const { createServer } = require('./pd-mcp-server.cjs');

const ROOT = path.join(__dirname, '..');
const PY = process.env.CW_BPY_PYTHON || 'python3';
const HAS_BPY = spawnSync(PY, ['-s', '-c', 'import bpy'], { timeout: 60000, stdio: 'ignore', env: { ...process.env, PYTHONNOUSERSITE: '1' } }).status === 0;
const NOPD = fs.existsSync(DEFAULT_BIN) ? false : `pd-serve 없음(${DEFAULT_BIN})`;
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const G = { work: 'cm06-test', seq: 1 };
const CAPS = ['blender.scene.inspect', 'blender.object.inspect', 'blender.object.set_transform', 'app.graph.read', 'app.graph.add_node', 'app.graph.set_value', 'app.graph.connect', 'pd.engine.*'];

// AI 프로그램(시험이 씀): Blender 해 높이를 재서 → 떨림 빠르기(Hz, seed마다 다른 변형) → 앱 식 노드(공통 타임라인 t) → 앱 FM 소리의 motion ·
// 같은 빠르기로 Pd 엔진에 AM 패치(진폭이 시간에 따라 떨림) → render_check(진짜 Pd가 그린 소리로 판정) · Blender 가지 높이도
const PROGRAM = `
  const { seed } = await project.inspect();
  const sun = await tools.call('blender.object.inspect', { name: 'Sun' });
  if (sun.status !== 'ok') throw new Error('Blender 읽기 ' + JSON.stringify(sun.error));
  const z = sun.data.location[2];
  const rate = 6 + (z % 4) + (seed % 5);
  if (seed === 99) { const bad = await tools.call('app.graph.add_node', { kind: 'expr', as: 'law', code: 'sin(2 * pi * ' + rate + ' * t' }); throw new Error('식 거절: ' + JSON.stringify(bad.error)); }
  const law = await tools.call('app.graph.add_node', { kind: 'expr', as: 'law', label: '해 높이 → 떨림', code: '0.5 + 0.5 * sin(2 * pi * ' + rate + ' * t)' });
  if (law.status !== 'ok') throw new Error('식 노드 ' + JSON.stringify(law.error));
  const con = await tools.call('app.graph.connect', { from: '$law.out', to: 'node-audio-fm.motion' });
  if (con.status !== 'ok') throw new Error('연결 ' + JSON.stringify(con.error));
  const ops = [
    { op: 'create', text: 'osc~ 220', id: 'car', x: 20, y: 20 }, { op: 'create', text: 'osc~ ' + rate, id: 'lfo', x: 120, y: 20 },
    { op: 'create', text: '*~ 0.5', id: 'h', x: 120, y: 60 }, { op: 'create', text: '+~ 0.5', id: 'b', x: 120, y: 100 },
    { op: 'create', text: '*~', id: 'm', x: 20, y: 140 }, { op: 'create', text: '*~ 0.2', id: 'g', x: 20, y: 180 }, { op: 'create', text: 'dac~', id: 'out', x: 20, y: 220 },
    { op: 'connect', from: 'lfo', to: 'h' }, { op: 'connect', from: 'h', to: 'b' }, { op: 'connect', from: 'b', to: 'm', inlet: 1 }, { op: 'connect', from: 'car', to: 'm' },
    { op: 'connect', from: 'm', to: 'g' }, { op: 'connect', from: 'g', to: 'out' }, { op: 'connect', from: 'g', to: 'out', inlet: 1 }];
  const pd = await tools.call('pd.engine.apply', { ops });
  if (pd.status !== 'ok') throw new Error('Pd ' + JSON.stringify(pd.error));
  const heard = await tools.call('pd.engine.render_check', { spec: { checks: [{ kind: 'healthy' }, { kind: 'am', f1: 220, f2: rate }] }, seconds: 2 });
  const b = await tools.call('blender.object.set_transform', { object: 'Branches', channel: 'location', value: [0, 0, 1 + rate / 10] });
  if (b.status !== 'ok') throw new Error('Blender 쓰기 ' + JSON.stringify(b.error));
  return { z, seed, rate, heard: heard.status === 'ok' ? { pass: heard.data.pass, verdicts: heard.data.verdicts.map((v) => [v.kind, v.pass, v.reason]) } : heard.error };`;

test('CM-06 도구·안내: AI 도구에 commit·등록 없음 · 켜졌을 때만 Code Mode 기본 후보 안내', () => {
  assert.deepEqual(CREATE_TOOLS.map((t) => t.name), ['cm_explore', 'cm_procedures']);
  const off = aiMcpWriteHook({ on: false, car: null, work: null, sandbox: () => null });
  assert.equal(off.note('base', [{ name: 'cm_execute' }]), 'base', '꺼지면 안내 그대로');
  assert.deepEqual(off.tools([{ name: 'a' }], {}), [{ name: 'a' }]);
  const on = aiMcpWriteHook({ on: true, car: null, work: null, sandbox: () => null });
  const base = [{ name: 'blender_get_scene_info' }];
  assert.deepEqual(on.tools([], {}), [], '쓸 MCP 도구가 하나도 없으면 Code Mode 도구도 안 붙임(→ 지금 방식 · CM-08 기본 켬 12-02)');
  const names = on.tools(base, {}).map((t) => t.name);
  assert.ok(names.includes('cm_explore') && names.includes('cm_procedures') && names.includes('cm_execute'));
  assert.ok(!names.some((n) => /commit|adopt|register/.test(n)), `AI 도구에 채택·등록 없음: ${names}`);
  assert.equal(on.note('base', on.tools(base, {})), `base\n\n${CODE_MODE_NOTE}`);
  assert.equal(on.note('base', []), 'base', 'cm_execute가 없는 부름에는 안내 안 붙음');
});

test('CM-06 사람 채택 자리(IPC): 신뢰 프레임만 · host 없으면 꺼짐 거절 · 모양 밖 거절 · 보내기는 화면 채널', async () => {
  const handlers = {}, sent = [];
  const ipcMain = { handle: (n, fn) => { handlers[n] = fn; } };
  const win = { isDestroyed: () => false, webContents: { send: (ch, x) => sent.push([ch, x]) } };
  const cm = setupCmAdopt({ ipcMain, window: () => win, assertTrustedFrame: (e) => { if (!e.trusted) throw new Error('untrusted'); } });
  assert.ok(handlers['cw:cm-adopt']);
  assert.throws(() => handlers['cw:cm-adopt']({ trusted: false }, { action: 'commit', runId: 'run_x' }), /untrusted/); // 동기 거절(shell.test와 같은 규칙 — act 전에 throw)
  assert.equal((await handlers['cw:cm-adopt']({ trusted: true }, { action: 'commit', runId: 'run_x' })).error.code, 'off');
  const calls = [];
  cm.host({ commit: async (id, o) => { calls.push(['commit', id, o]); return { status: 'ok', state: 'committed' }; }, rollback: async () => ({}), view: (id) => ({ runId: id }), reproduce: async () => ({}), saveProcedure: () => ({}), registerProcedure: () => ({}) });
  assert.equal((await handlers['cw:cm-adopt']({ trusted: true }, { action: 'delete-all' })).error.code, 'schema');
  assert.equal((await handlers['cw:cm-adopt']({ trusted: true }, { action: 'commit', runId: '../x' })).error.code, 'schema');
  const r = await handlers['cw:cm-adopt']({ trusted: true }, { action: 'commit', runId: 'run_a1', parts: ['app', 'evil', 'pd'] });
  assert.equal(r.state, 'committed');
  assert.deepEqual(calls, [['commit', 'run_a1', { parts: ['app', 'pd'] }]], '모르는 부분 이름은 버림');
  assert.deepEqual(sent.at(-1), ['cw:cm-run', { kind: 'run', run: { runId: 'run_a1' }, result: { status: 'ok', state: 'committed' } }]);
});

test('CM-06 진짜 bpy + 진짜 Pd 엔진: 다매체 run → 카드 요약 → 부분 채택 → 타임라인 변화 · 직접 편집 · Ctrl+Z 한 번 / 실험 seed 3+1 · 재현 · 절차', { skip: (!HAS_BPY && 'bpy(Blender 모듈)가 없음') || NOPD, timeout: 400000 }, async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cm06-'));
  const original = path.join(dir, 'test-original.blend'), managed = path.join(dir, 'managed-copy.blend');
  fs.copyFileSync(path.join(ROOT, 'app', 'e2e', 'assets', 'blend', 'gn-a.blend'), original); // 시험용 장면(사용자 작품 아님)
  fs.copyFileSync(original, managed);
  const shaOriginal = sha(original);
  const car = createBlenderSidecar({ env: { ...process.env, CW_BLENDER_SIDECAR: spawnSync('which', [PY]).stdout.toString().trim() || PY }, integrations: path.join(ROOT, 'integrations'), exists: fs.existsSync, spawn, makeProfile: () => fs.mkdtempSync(path.join(dir, 'p-')) });
  const srv = createServer({ pd: new PdServe() });
  t.after(async () => { car.dispose(); await srv.close(); fs.rmSync(dir, { recursive: true, force: true }); });
  await srv.pd.ready;
  let rid = 100;
  const opened = await car.request({ id: ++rid, gen: G, type: 'open', path: managed });
  assert.equal(opened.ok, true, opened.error);

  const mem = new Map();
  globalThis.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k), clear: () => mem.clear(), key: () => null, length: 0 };
  globalThis.window = globalThis;
  globalThis.creativeConnections = { blendRequest: (r) => car.request(r) };
  const { createDocumentStore } = await import('../app/src/model/history.ts');
  const { createSeedProject } = await import('../app/src/model/seed.ts');
  const ee = await import('../app/src/app/external-edits.ts');
  const cmw = await import('../app/src/app/cm-work.ts');
  const { runExpr } = await import('../app/src/model/expr.ts');
  const store = createDocumentStore(createSeedProject());
  cmw.setCmStore(store);
  const notes = [], errors = [];
  const u = ee.makeUnifiedUndo((m) => errors.push(m), (m) => notes.push(m));
  const idle = async () => { await new Promise((r) => setTimeout(r, 0)); while (u.busy()) await new Promise((r) => setTimeout(r, 10)); };
  const nodes = () => store.getSnapshot().document.composition.nodes;
  const lawNode = () => Object.values(nodes()).find((n) => n.code && n.code.lang === 'expr' && /sin\(2 \* pi/.test(n.code.source));
  const sceneHash = async () => (await car.request({ id: ++rid, gen: G, type: 'mcp', action: 'log' })).hash;
  const pdText = async () => (await srv.callTool('pd_save_patch', {})).text;
  const base = { scene: await sceneHash(), pd: await pdText(), nodes: Object.keys(nodes()).length, rev: store.getCommittedState().revision };

  const journal = createJournal();
  const sandbox = createSandbox();
  const app = { ask: (q) => cmw.answerCm(q) };
  const f = createWriteFacade({ sandbox, registry: registryForPdEngine(), journal, car, app, av: () => ({ blender: { ok: true }, app: { ok: true } }), makeTx: withPdEngine(srv) });
  const cr = createCreative({ facade: f, journal, registry: f.tx.registry });

  let committedRun = null;
  await t.test('1. 다매체 run 하나: 미리 보기(세 매체 diff) → 카드 요약 → 부분 채택(작품+Pd, Blender 안 함) → 타임라인 변화 → 직접 편집 → Ctrl+Z 한 번', async () => {
    const t0 = Date.now();
    const r = await f.execute({ code: PROGRAM, intent: '해 높이로 떨림 — 3D·앱·Pd 같은 빠르기', apps: ['blender', 'app', 'pd'], capabilities: CAPS, seed: 11 });
    t.diagnostic(`다매체 run 벽 ${Date.now() - t0}ms · worker ${JSON.stringify(r.worker.value)}`);
    assert.equal(r.worker.status, 'ok', JSON.stringify(r).slice(0, 3000));
    assert.equal(r.state, 'preview', JSON.stringify(r).slice(0, 2000));
    const { rate, heard } = r.worker.value;
    assert.equal(rate, 7, '측정(해 높이 8) + seed 11 → 7Hz');
    assert.equal(heard.pass, true, `진짜 Pd가 그린 소리: 진폭이 ${rate}Hz로 떨림(AM 측대역) — ${JSON.stringify(heard)}`);
    assert.equal(Object.keys(nodes()).length, base.nodes, '채택 전 작품 그대로');
    // 카드 요약(사람이 보는 것)
    const v = cr.view(f.inspect(r.runId));
    assert.deepEqual(v.parts, ['blender', 'app', 'pd']);
    assert.deepEqual(v.diff.blender.map((d) => [d.object, d.change]), [['Branches', 'location']]);
    assert.deepEqual(v.diff.app.map((o) => o.type), ['node.add', 'node.code.set', 'edge.connect']);
    assert.match(v.diff.app[1].source, /sin\(2 \* pi \* 7 \* t\)/, '카드에 실제 식');
    assert.equal(v.diff.pd.changed, true); assert.equal(v.diff.pd.state.objects, 7);
    assert.ok(v.read.includes('blender.object.inspect') && v.read.includes('pd.engine.render_check'), '실제로 읽은 것');
    assert.deepEqual(v.wrote.map((w) => w.capability), ['app.graph.add_node', 'app.graph.connect', 'pd.engine.apply', 'blender.object.set_transform']);
    assert.equal(v.derived.fidelity, 'derived', '프로그램이 계산한 값은 추정·재구성 표시');
    assert.ok(v.journal.length >= 6 && v.journal.every((c) => c.status === 'ok'));

    // 부분 채택: 작품 + Pd · Blender 안 함
    const c = await f.commit(r.runId, { parts: ['app', 'pd'], label: 'Code Mode: 해 높이 → 떨림' });
    assert.equal(c.state, 'committed', JSON.stringify(c));
    assert.equal(c.pd.status, 'kept');
    assert.equal(await sceneHash(), base.scene, 'Blender는 안 채택 → 되돌림(readback 지문 = baseline)');
    assert.notEqual(await pdText(), base.pd, 'Pd 엔진에 남음');
    const law = lawNode(); assert.ok(law, '식 노드가 작품에');
    const edge = Object.values(store.getSnapshot().document.composition.edges).find((e) => e.source.nodeId === law.id);
    assert.deepEqual([edge.target.nodeId, edge.target.portId], ['node-audio-fm', 'motion']);
    assert.deepEqual(ee.externalHistory.entries().map((e) => e.kind), ['group'], '실행 취소 기록 한 칸');

    // 공통 타임라인(결과 시계 t초)에 따라 변함 — 정지 값 아님 · Pd와 같은 빠르기
    const at = (tt) => Math.round(runExpr(law.code.source, 0, tt).value * 1000) / 1000;
    const samples = [0, 1 / (4 * rate), 1 / (2 * rate), 3 / (4 * rate)].map(at);
    assert.deepEqual(samples, [0.5, 1, 0.5, 0], `앱 식이 ${rate}Hz로 변함: ${samples}`);
    assert.match(await pdText(), new RegExp(`osc~ ${rate}`), 'Pd 떨림도 같은 빠르기');

    // 사람이 결과 노드의 식을 직접 고침(일반 편집 — 실행 취소 한 칸) → 값이 바뀜 → 그 편집만 되돌림
    const d = store.dispatch({ id: 'person-code', label: '사람: 식 고침', origin: 'user', ops: [{ type: 'node.code.set', args: { nodeId: law.id, source: `0.5 + 0.5 * sin(2 * pi * ${rate * 2} * t)` } }] });
    assert.equal(d.ok, true, d.error && d.error.message);
    assert.equal(Math.round(runExpr(lawNode().code.source, 0, 1 / (8 * rate)).value * 1000) / 1000, 1, '사람이 고친 식(두 배 빠르기)');
    u.undo(store); await idle();
    assert.match(lawNode().code.source, new RegExp(`\\* ${rate} \\* t`), '사람 편집만 되돌림');
    // 사람이 Pd 상자 글을 직접 고침(직접 MCP 길 — 같은 거래) → 엔진 실행 취소로 되돌림
    const g = JSON.parse((await srv.callTool('pd_get_graph', {})).text);
    const lfoIdx = (g.objects || g.main?.objects || []).findIndex((o) => o.text === `osc~ ${rate}` || (o.cls === 'osc~' && String(o.text).endsWith(String(rate))));
    const ed = await srv.callTool('pd_apply', { ops: [{ op: 'edit', ref: lfoIdx >= 0 ? lfoIdx : 'lfo', text: 'osc~ 3' }] });
    assert.equal(ed.isError, false, ed.text);
    assert.match(await pdText(), /osc~ 3/);
    assert.equal(JSON.parse((await srv.callTool('pd_undo', {})).text).ok, true);
    assert.match(await pdText(), new RegExp(`osc~ ${rate}`));

    // Ctrl+Z 한 번 = Code Mode 채택 한 칸(작품) · Blender는 이미 baseline · Pd는 따로 도는 엔진이라 엔진 실행 취소로(정직 — CM06-PD-UNDO)
    u.undo(store); await idle();
    assert.equal(lawNode(), undefined, 'Ctrl+Z 한 번에 식 노드·연결 빠짐');
    assert.equal(Object.keys(nodes()).length, base.nodes);
    assert.equal(await sceneHash(), base.scene);
    assert.equal(JSON.parse((await srv.callTool('pd_undo', {})).text).ok, true);
    assert.equal(await pdText(), base.pd, 'Pd 엔진 실행 취소 = 원래 바이트');
    assert.equal(sha(original), shaOriginal, '원본 .blend 지문 그대로');
    committedRun = r.runId;
  });

  let job = null;
  await t.test('2. 실험: 같은 프로그램 seed 11·23·37·99 → 각각 run → 기술 유효성만(실패도 이유·재현 정보) · 같은 기준에서 출발 · lineage', async () => {
    const before = { scene: await sceneHash(), pd: await pdText(), nodes: Object.keys(nodes()).length };
    job = await cr.explore({ code: PROGRAM, intent: '떨림 빠르기 변형', seeds: [11, 23, 37, 99], apps: ['blender', 'app', 'pd'], capabilities: CAPS });
    t.diagnostic(`실험 ${JSON.stringify(job.candidates.map((c) => [c.seed, c.status, c.fingerprint, c.reason && c.reason.slice(0, 80)]))}`);
    assert.equal(job.candidates.length, 4);
    const ok = job.candidates.filter((c) => c.status === 'validated');
    assert.deepEqual(ok.map((c) => c.seed), [11, 23, 37]);
    assert.equal(new Set(ok.map((c) => c.fingerprint)).size, 3, '변형마다 다른 구조');
    const bad = job.candidates.find((c) => c.seed === 99);
    assert.equal(bad.status, 'failed'); assert.match(bad.reason, /식 거절|invalid-expr|안 넣었어요/, bad.reason);
    assert.deepEqual(bad.repro.seed, 99); assert.equal(bad.repro.codeSha, job.planRef, '실패도 재현 정보 보관');
    const baseRev = ok[0].baseRevision;
    for (const c of job.candidates) {
      assert.equal(c.baseRevision, baseRev, `${c.id}: 같은 기준에서 출발`);
      assert.deepEqual(c.parents, [`rev:${baseRev}`]); assert.equal(c.planRef, job.planRef);
      assert.match(c.branchRef, /^cm-run:run_/); assert.equal(c.evidenceRefs.length, 1);
    }
    assert.ok(ok.every((c) => c.back.state === 'rolled-back' && c.back.blender === 'rolled-back' && c.back.pd === 'rolled-back'));
    assert.equal(await sceneHash(), before.scene); assert.equal(await pdText(), before.pd); assert.equal(Object.keys(nodes()).length, before.nodes, '실험 뒤 셋 다 기준 그대로');
  });

  await t.test('3. 재현: seed 23 후보를 다시 돌림 → 지문 같음(exact) · 부모 = 그 후보 → 사람이 전부 채택 → Ctrl+Z 한 번(작품+Blender)', async () => {
    const c23 = job.candidates.find((c) => c.seed === 23);
    const n = await cr.reproduce(job.jobId, c23.id);
    assert.equal(n.status, 'validated'); assert.equal(n.fidelity, 'exact', '같은 code·seed·기준 → 같은 미리 보기 지문');
    assert.deepEqual(n.parents, [c23.id]);
    assert.equal(cr.job(job.jobId).candidates.find((c) => c.id === c23.id).reproducedAs, n.id);
    const c = await f.commit(n.runId, {});
    assert.equal(c.state, 'committed', JSON.stringify(c));
    assert.notEqual(await sceneHash(), base.scene);
    u.undo(store); await idle();
    assert.equal(lawNode(), undefined); assert.equal(await sceneHash(), base.scene, 'Ctrl+Z 한 번에 작품·Blender 둘 다');
    assert.equal(JSON.parse((await srv.callTool('pd_undo', {})).text).ok, true); assert.equal(await pdText(), base.pd);
    committedRun = n.runId;
  });

  await t.test('4. 재사용 절차 후보: 성공 run → 저장·검증 → AI 목록에는 아직 없음 → 사람만 등록 → 자동 실행 없음 · 실패 run은 거절', async () => {
    const runsBefore = journal.list().length;
    const s = cr.saveProcedure(committedRun, { name: '해 높이 → 떨림' });
    assert.equal(s.status, 'ok', JSON.stringify(s)); assert.equal(s.procedure.status, 'verified');
    assert.ok(s.procedure.capabilities.includes('pd.engine.apply'));
    assert.deepEqual(cr.registered(), [], '검증만으로는 AI 목록에 없음');
    const reg = cr.registerProcedure(s.procedure.id);
    assert.equal(reg.procedure.status, 'registered');
    assert.equal(cr.registered().length, 1); assert.equal(cr.registered()[0].code, PROGRAM);
    assert.equal(journal.list().length, runsBefore, '등록이 아무것도 실행하지 않음');
    const failedRun = job.candidates.find((c) => c.seed === 99).runId;
    assert.equal(cr.saveProcedure(failedRun).status, 'rejected');
    assert.equal(cr.registerProcedure('proc_nope').status, 'rejected');
  });

  await t.test('5. 실패 주입: Pd 쓴 뒤 프로그램이 throw → 세 매체 모두 rollback(Pd 바이트·Blender 지문·작품) · 카드에 이유', async () => {
    const r = await f.execute({ code: PROGRAM.replace("const b = await tools.call('blender.object.set_transform'", "throw new Error('일부러 Pd 뒤 실패'); const b = await tools.call('blender.object.set_transform'"), apps: ['blender', 'app', 'pd'], capabilities: CAPS, seed: 11 });
    assert.equal(r.state, 'rolled-back', JSON.stringify(r).slice(0, 1500));
    assert.equal(r.pd.status, 'rolled-back'); assert.equal(await pdText(), base.pd);
    assert.equal(await sceneHash(), base.scene); assert.equal(lawNode(), undefined);
    const v = cr.view(f.inspect(r.runId));
    assert.match(v.reason, /일부러 Pd 뒤 실패/); assert.ok(v.rolledBack.pd);
  });
  await t.test('6. 앱 길 끝까지(플래그 켬): ai-mcp 고리 cm_execute → 카드로 보냄(미리 보기) → 사람 IPC 채택(작품만) → Ctrl+Z 한 번 · AI는 채택 못 함', async () => {
    const handlers = {}, sent = [];
    const win = { isDestroyed: () => false, webContents: { send: (ch, x) => sent.push([ch, x]) } };
    const cm = setupCmAdopt({ ipcMain: { handle: (n, fn) => { handlers[n] = fn; } }, window: () => win, assertTrustedFrame: () => {} });
    const hook = aiMcpWriteHook({ on: true, car, work: { ask: app.ask, cm }, sandbox: () => sandbox });
    const names = hook.tools([]).map((x) => x.name); // 연결 상태는 부름 ctx.av로(마지막 tools() 것 아님)
    assert.ok(!names.some((n) => /commit/.test(n)));
    assert.equal((await hook.call('cm_commit', { runId: 'x' }).catch(() => ({ isError: true }))).isError, true, 'AI가 commit을 불러도 없음');
    const r = await hook.call('cm_execute', { intent: '앱 길 시험', code: `
      const sun = await tools.call('blender.object.inspect', { name: 'Sun' });
      const s = await tools.call('app.graph.set_value', { node: 'node-sensor-noise', param: 'rate', value: Math.round(sun.data.location[2]) / 10 });
      const b = await tools.call('blender.object.set_transform', { object: 'Branches', channel: 'location', value: [0, 0, 1.5] });
      return [s.status, b.status];` }, { key: {}, av: { blender: { ok: true } } }); // CM-05: ai-mcp 부름 하나(key)의 façade — 채택은 host가 runId로 그 façade를 찾음
    const out = JSON.parse(r.text);
    assert.equal(out.state, 'preview', r.text.slice(0, 1500)); assert.equal(out.code, undefined, 'AI 답에 코드 되풀이 안 함');
    const pushed = sent.filter(([ch, x]) => ch === 'cw:cm-run' && x.kind === 'run').at(-1)[1];
    assert.equal(pushed.run.state, 'preview'); assert.deepEqual(pushed.run.parts, ['blender', 'app']);
    const rate = () => nodes()['node-sensor-noise'].params.find((p) => p.id === 'rate').base;
    const before = rate();
    const c = await handlers['cw:cm-adopt']({}, { action: 'commit', runId: out.runId, parts: ['app'] });
    assert.equal(c.state, 'committed', JSON.stringify(c));
    assert.equal(rate(), 0.8); assert.equal(await sceneHash(), base.scene, 'Blender 안 채택 → 되돌림');
    assert.equal(sent.at(-1)[1].run.state, 'committed', '채택 뒤 카드 갱신');
    u.undo(store); await idle();
    assert.equal(rate(), before, 'Ctrl+Z 한 번');
    const sp = await handlers['cw:cm-adopt']({}, { action: 'procedure-save', runId: out.runId });
    assert.equal(sp.procedure.status, 'verified');
  });
  await t.test('7. CM-05+06 합침: Pd 엔진 run은 lock 먼저 → baseline · 미리 보기 동안 엔진 lock 유지(다른 run = locked) · 되돌린 뒤 놓음 · 바이트 같음', async () => {
    const { createLocks } = require('./cm-lock.cjs');
    const locks = createLocks();
    const mk = () => createWriteFacade({ sandbox, registry: registryForPdEngine(), journal: createJournal(), car: null, app: null, av: () => ({}), locks, lockWaitMs: 300, makeTx: withPdEngine(srv) });
    const A = mk(), B = mk();
    const prog = "const w = await tools.call('pd.engine.apply', { ops: [{ op: 'create', text: 'osc~ 555', x: 10, y: 10 }] }); return w.status;";
    const p0 = await pdText();
    const ra = await A.execute({ code: prog, apps: ['pd'], capabilities: ['pd.engine.*'] });
    assert.equal(ra.state, 'preview', JSON.stringify(ra).slice(0, 1500));
    assert.equal(ra.worker.value, 'ok');
    assert.ok(locks.held().some((h) => h.holder === ra.runId && /^pd:/.test(h.resource)), `미리 보기 동안 엔진 lock: ${JSON.stringify(locks.held())}`);
    const rb = await B.execute({ code: prog, apps: ['pd'], capabilities: ['pd.engine.*'] });
    assert.equal(rb.error && rb.error.code, 'locked', `다른 run은 섞이지 않고 거절: ${JSON.stringify(rb).slice(0, 600)}`);
    assert.notEqual(await pdText(), p0, 'A 후보가 엔진에 있음');
    const back = await A.rollback(ra.runId);
    assert.equal(back.state, 'rolled-back', JSON.stringify(back).slice(0, 800));
    assert.equal(await pdText(), p0, '되돌림 readback = 시작 바이트');
    assert.equal(locks.held().length, 0, '되돌린 뒤 lock 놓음');
    const rc = await B.execute({ code: prog, apps: ['pd'], capabilities: ['pd.engine.*'] });
    assert.equal(rc.state, 'preview', '놓은 뒤 B가 이어 감');
    const cc = await B.commit(rc.runId, { parts: ['pd'] }); // 화면 없음(app null) → 채택 거절 — 후보·lock 그대로(사람이 다시 고름)
    assert.equal(cc.status, 'rejected', JSON.stringify(cc).slice(0, 800));
    assert.notEqual(await pdText(), p0, '거절돼도 후보는 그대로');
    assert.ok(locks.held().some((h) => h.holder === rc.runId), '거절 뒤에도 lock 유지');
    const bb = await B.rollback(rc.runId);
    assert.equal(bb.state, 'rolled-back'); assert.equal(await pdText(), p0, '버림 → 바이트 같음');
    assert.equal(locks.held().length, 0, '버린 뒤 lock 놓음');
  });
});
