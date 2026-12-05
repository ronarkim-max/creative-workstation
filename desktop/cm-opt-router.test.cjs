'use strict';
// CODE-MODE-OPTIMIZATION-01 4절(Adaptive Execution Router) · 5절(실행 계층 최적화) 시험.
// 등급: 라우팅 표·artifact 인자 = 단위(순수 함수·메모리 route) · Blender 배치·rollback = **진짜 bpy**(Blender 모듈 · 진짜 사이드카 · 진짜 격리 worker ·
//       진짜 broker/journal/run 상태 기계 · mcp 길은 진짜 ai-mcp.cjs 직접 길) · Pd 배치 = **진짜 Pd 엔진**(pd-serve). 프로그램은 시험이 쓴 JS(실모델 아님).
// 원본 보호: 시험 장면 gn-a.blend를 임시 "원본"으로 복사 → 그 사본을 앱 관리 사본처럼 엶 · 원본 sha256 끝까지 같아야 함. bpy·pd-serve 없으면 건너뜀(통과 아님).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn, spawnSync } = require('node:child_process');
const { recommendRoute, chooseRoute, APP_CODE } = require('./cm-route.cjs');
const K = require('./cm-context-contract.cjs');
const { createRegistry } = require('./cm-registry.cjs');
const { createJournal } = require('./cm-journal.cjs');
const { createBroker, mcpRoute } = require('./cm-broker.cjs');
const { createLocks } = require('./cm-lock.cjs');
const { findQuickJs, createSandbox } = require('./cm-sandbox.cjs');
const { WRITE_CAPS, blenderBatchTransformCode, MAX_BATCH } = require('./cm-write.cjs');
const C = require('./cm-contract.cjs');

const ROOT = path.join(__dirname, '..');
const PY = process.env.CW_BPY_PYTHON || 'python3';
const HAS_BPY = spawnSync(PY, ['-s', '-c', 'import bpy'], { timeout: 60000, stdio: 'ignore', env: { ...process.env, PYTHONNOUSERSITE: '1' } }).status === 0;
const NOQJS = findQuickJs() ? false : 'QuickJS 파일 없음';
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');

// ───────── 1. 라우팅 표(4절 원칙 그대로) ─────────
test('CMO-4 라우팅 표: 물체 100개 단일 앱 → app-code · Blender→Max→TD 다매체 → code-mode · 단일 → direct · 조건 → code-mode(inApp이면 app-code) · 실험 → code-mode · 실시간 → engine · 모름 → code-mode+search', () => {
  const R = (t, ctx, o) => recommendRoute(t, ctx, o);
  const all = [];
  const r1 = R({ kind: 'in-app-batch', apps: ['blender'], bulk: 100, write: true }); all.push(r1);
  assert.equal(r1.route, 'app-code'); assert.equal(r1.tool, 'blender_execute_code', '물체 수만으로 code-mode 아님 — bpy 글 한 번');
  assert.ok(r1.alternatives.some((a) => a.route === 'code-mode' && /blender\.batch\.exec/.test(a.why)), 'Code Mode 안에서도 배치 한 번이라는 대안');
  assert.ok(r1.cost.modelTurns < R({ kind: 'in-app-batch', apps: ['max'], bulk: 100 }).estimate.modelTurns + 100);
  const r2 = R({ kind: 'cross-app', apps: ['blender', 'max', 'td'], crossApp: true }); all.push(r2);
  assert.equal(r2.route, 'code-mode');
  assert.deepEqual(r2.inner.map((x) => x.app), ['blender', 'max', 'td']);
  assert.deepEqual(r2.inner.find((x) => x.app === 'blender').use.slice(0, 1), ['blender.batch.exec'], '앱 안 일은 그 프로그램 배치');
  assert.deepEqual(r2.inner.find((x) => x.app === 'td').use, ['td.network.build'], 'TD는 선언형 td_build만(임의 Python 없음)');
  assert.deepEqual(r2.inner.find((x) => x.app === 'max').use, [], 'Max: 지금 배치 도구 없음 — 지어내지 않음');
  all.push(R({ kind: 'single-write', apps: ['blender'], write: true })); assert.equal(all.at(-1).route, 'direct');
  all.push(R({ kind: 'single-read', apps: ['td'] })); assert.equal(all.at(-1).route, 'direct');
  all.push(R({ kind: 'conditional', apps: ['blender'] })); assert.equal(all.at(-1).route, 'code-mode');
  all.push(R({ kind: 'conditional', apps: ['blender'], inApp: true })); assert.equal(all.at(-1).route, 'app-code');
  all.push(R({ kind: 'conditional', apps: ['td'], inApp: true })); assert.equal(all.at(-1).route, 'code-mode', 'TD 틀은 조건 판단 못 함 → 밖에서');
  all.push(R({ kind: 'experiment', apps: ['blender'], n: 10 })); assert.equal(all.at(-1).route, 'code-mode');
  all.push(R({ kind: 'realtime', apps: ['pd'], loop: true })); assert.equal(all.at(-1).route, 'engine');
  all.push(R({ kind: 'unknown', apps: [] })); assert.equal(all.at(-1).route, 'code-mode'); assert.equal(all.at(-1).searchFirst, true);
  all.push(R({ kind: 'in-app-batch', apps: ['pd'], bulk: 100 })); assert.equal(all.at(-1).tool, 'pd_apply');
  all.push(R({ kind: 'in-app-batch', apps: ['td'], bulk: 40 })); assert.equal(all.at(-1).tool, 'td_build');
  all.push(R({ kind: 'in-app-batch', apps: ['app'], bulk: 200 })); assert.notEqual(all.at(-1).route, 'app-code', 'app_apply_steps 한 번 한도(64) 넘음 → 배치 길 아님');
  // Max: 배치 도구 없음 → 비용 추정 비교(개수 때문이 아니라 배치 길이 없어서)
  const m = R({ kind: 'in-app-batch', apps: ['max'], bulk: 30 }); all.push(m);
  assert.equal(m.route, 'code-mode'); assert.match(m.why.join(' '), /배치 길이 없음.*비용 추정 비교/);
  const m1 = R({ kind: 'in-app-batch', apps: ['max'], bulk: 1, loop: true }); all.push(m1); assert.equal(m1.route, 'direct', '작으면 직접이 쌈');
  // 독립 앱 일(교환 없음이라고 말해 줌) → 앱마다 제 길
  const ind = R({ kind: 'in-app-batch', apps: ['blender', 'td'], crossApp: false, bulk: 5 }); all.push(ind);
  assert.equal(ind.route, 'app-code'); assert.deepEqual(ind.perApp.map((p) => p.tool), ['blender_execute_code', 'td_build']);
  // 모든 답이 계약 꼴 · escape hatch · 같은 입력 같은 답
  for (const r of all) { assert.deepEqual(K.routeErrors(r), [], JSON.stringify(r).slice(0, 200)); assert.equal(r.escapeHatch, true); assert.ok(r.alternatives.length >= 1, '다른 길과 이유'); }
  assert.deepEqual(R({ kind: 'cross-app', apps: ['td', 'blender'] }), R({ kind: 'cross-app', apps: ['blender', 'td'] }));
  // 비용 칸: 추정이라고 적음
  assert.match(r1.cost.note, /추정\(실측 아님\)/);
});

test('CMO-4 쓸 수 없는 길 추천 0: Code Mode 꺼진 부름 · 안 붙은 앱 · 사람이 뺀 앱 · escape hatch(prefer)는 막지 않음', () => {
  const off = recommendRoute({ kind: 'cross-app', apps: ['blender', 'pd'] }, null, { codeMode: false });
  assert.notEqual(off.route, 'code-mode'); assert.equal(off.alternatives[0].route, 'code-mode'); assert.match(off.alternatives[0].why, /꺼져/);
  const offB = recommendRoute({ kind: 'in-app-batch', apps: ['blender'], bulk: 100 }, null, { codeMode: false });
  assert.equal(offB.route, 'app-code', '꺼져 있어도 원래 추천이 app-code면 그대로');
  const ctx = { connection: { blender: { connected: false, routes: [], capabilities: 0 }, td: { connected: true, routes: ['mcp'], capabilities: 3 } }, recommended: [] };
  const nc = recommendRoute({ kind: 'in-app-batch', apps: ['blender'], bulk: 100 }, ctx);
  assert.equal(nc.blocked, true); assert.equal(nc.tool, undefined, '안 붙은 Blender 도구를 추천하지 않음'); assert.match(nc.why.join(' '), /안 붙은 앱: blender/);
  const mix = recommendRoute({ kind: 'cross-app', apps: ['blender', 'td'] }, ctx);
  assert.deepEqual([...mix.apps], ['td']); assert.equal(mix.route, 'direct', '붙은 TD만 남음 → 그 앱 하나 일'); assert.equal(mix.tool, undefined);
  const ex = recommendRoute({ kind: 'cross-app', apps: ['blender', 'max'], excluded: ['max'], bulk: 100 });
  assert.deepEqual([...ex.apps], ['blender']); assert.match(ex.why[0], /사람이 뺀 앱.*max/);
  const p = chooseRoute({ kind: 'in-app-batch', apps: ['blender'], bulk: 100, prefer: 'code-mode' });
  assert.equal(p.route, 'code-mode'); assert.equal(p.recommended, 'app-code'); assert.equal(p.escapeHatch, true, '추천과 달라도 막지 않음(경고만)');
  // 컨텍스트가 미리 오면 모델 쪽 발견 왕복 0으로 추정 · 없으면 +2(CM-07 실측: cm_search·describe 먼저)
  assert.ok(recommendRoute({ kind: 'conditional', apps: ['blender'] }, { connection: { blender: { connected: true } }, recommended: [] }).cost.modelTurns < recommendRoute({ kind: 'conditional', apps: ['blender'] }).cost.modelTurns);
  assert.ok(APP_CODE.max === null, 'Max 배치 도구는 지어내지 않음');
});

// ───────── 2. artifact 인자(큰 중간 결과를 worker·모델로 다시 안 옮김) ─────────
test('CMO-5 artifact handle을 다음 부름 인자로: 같은 run handle만 · 풀어 낸 뒤 schema·크기 검사 그대로 · 기록', async () => {
  const reg = createRegistry({ builtin: [] });
  const mk = (id, effect, schema) => ({ id, version: '1.0.0', app: 'pd', via: 'pdEngine', policy: 'server', tool: id.replace(/\W/g, '_'), effect, ownership: 'pd:engine-main', rollback: effect === 'read' ? 'none' : 'snapshot', thread: 'worker', routes: ['native'], inputSchema: schema, outputSchema: { type: ['object', 'array', 'string', 'number', 'null'] }, limits: { timeoutMs: 1000, maxBytes: 1 << 20 }, provenance: 'builtin', description: id });
  assert.equal(reg.register(mk('pd.engine.bigread', 'read', { type: 'object' })).ok, true);
  assert.equal(reg.register(mk('pd.engine.take', 'write-owned', { type: 'object', required: ['rows'], properties: { rows: { type: 'array', maxItems: 5000 } } })).ok, true);
  let got = null;
  const b = createBroker({ registry: reg, journal: createJournal(), av: () => ({ pdEngine: { ok: true, tools: ['pd_engine_bigread', 'pd_engine_take'] } }),
    routes: { native: { available: () => true, exec: async (cap, a) => (cap.id === 'pd.engine.bigread' ? C.ok(null, 'native', Array.from({ length: 4000 }, (_, i) => ({ i, v: Math.sin(i) }))) : (got = a, C.ok(null, 'native', { n: a.rows.length }))) } } });
  const r1 = await b.createRun({ apps: ['pd'] }), r2 = await b.createRun({ apps: ['pd'] });
  const big = await b.call(r1.runId, 'pd.engine.bigread', {});
  assert.ok(big.artifact && big.artifact.handle, '64KiB 넘는 답 = handle');
  const t = await b.call(r1.runId, 'pd.engine.take', { rows: { $artifact: big.artifact.handle } });
  assert.equal(t.status, 'ok', JSON.stringify(t)); assert.equal(t.data.n, 4000); assert.equal(got.rows[3999].i, 3999, 'host 안에서 풀어 그대로 넘김');
  assert.ok(b.inspect(r1.runId).notes.some((n) => n.kind === 'artifact-arg'), '기록');
  const other = await b.call(r2.runId, 'pd.engine.take', { rows: { $artifact: big.artifact.handle } });
  assert.equal(other.status, 'rejected'); assert.match(other.error.detail, /다른 run/);
  const notJson = await b.call(r1.runId, 'pd.engine.take', { rows: { $artifact: big.artifact.handle, as: 'text' } });
  assert.equal(notJson.status, 'rejected', '글로 풀면 schema(array)에 걸림 — 검사를 건너뛰지 않음'); assert.equal(notJson.error.code, C.CODES.SCHEMA);
});

test('CMO-5 blender.batch.* capability: 기존 blender_execute_code와 같은 도구·같은 정책(lower → checkCall) · 되돌리기 snapshot · 글 한도', () => {
  const ids = WRITE_CAPS.map((c) => c.id);
  for (const id of ['blender.batch.exec', 'blender.batch.set_transform']) {
    const c = WRITE_CAPS.find((x) => x.id === id);
    assert.ok(c, id); assert.equal(c.tool, 'blender_execute_code', '새 도구 아님 — 기존 직접 길 도구'); assert.equal(c.rollback, 'snapshot'); assert.deepEqual(c.routes, ['native', 'mcp']); assert.equal(typeof c.lower, 'function');
  }
  assert.ok(ids.includes('blender.object.set_transform'), '기존 하나짜리도 그대로');
  assert.throws(() => blenderBatchTransformCode({ items: [] })); assert.throws(() => blenderBatchTransformCode({ items: [{ object: 'a\nimport os', channel: 'location', value: [0, 0, 0] }] }));
  assert.throws(() => blenderBatchTransformCode({ items: Array.from({ length: MAX_BATCH + 1 }, (_, i) => ({ object: `O${i}`, channel: 'location', value: [0, 0, 0] })) }));
  assert.throws(() => blenderBatchTransformCode({ items: Array.from({ length: MAX_BATCH }, (_, i) => ({ object: `${'x'.repeat(58)}${i}`, channel: 'location', value: [1e5, 1e5, 1e5] })) }), /나눠/, '사이드카 64KB 한도 안');
});

// ───────── 3. 진짜 bpy: 배치 한 번 vs 개별 100번 · rollback(배치·mcp 길) ─────────
test('CMO-5 진짜 bpy: 배치 한 번 = 기록 하나 → rollback readback = 시작 · 개별 100번은 사이드카 기록 32칸을 넘어 되돌리기 확인 못 함(정직하게 blocked) · mcp 길 쓰기도 rollback(CM-07 B 고침) · 검사 그대로 · 원본 그대로', { skip: (!HAS_BPY && 'bpy 없음') || NOQJS, timeout: 300000 }, async (t) => {
  const { createBlenderSidecar } = require('./blender-sidecar.cjs');
  const { createWriteFacade } = require('./cm-write-facade.cjs');
  const { createRunTx } = require('./cm-run-tx.cjs');
  const { createAiMcp } = require('./ai-mcp.cjs');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cmo5-'));
  const original = path.join(dir, 'original.blend'), managed = path.join(dir, 'managed-copy.blend');
  fs.copyFileSync(path.join(ROOT, 'app', 'e2e', 'assets', 'blend', 'gn-a.blend'), original); fs.copyFileSync(original, managed);
  const shaOriginal = sha(original);
  const car = createBlenderSidecar({ env: { ...process.env, CW_BLENDER_SIDECAR: spawnSync('which', [PY]).stdout.toString().trim() || PY }, integrations: path.join(ROOT, 'integrations'), exists: fs.existsSync, spawn, makeProfile: () => fs.mkdtempSync(path.join(dir, 'p-')) });
  t.after(() => { car.dispose(); fs.rmSync(dir, { recursive: true, force: true }); });
  const G = { work: 'cmo5', seq: 1 }; let rid = 700;
  const hash = async () => (await car.request({ id: ++rid, gen: G, type: 'mcp', action: 'log' })).hash;
  const zOf = async () => { const r = await car.internal({ type: 'mcp', action: 'command', command: { type: 'get_scene_info', params: {} }, gen: G }); return r.answer.result.objects.filter((o) => o.name.startsWith('Opt_')).map((o) => o.location[2]); };
  const setup = async () => {
    assert.equal((await car.request({ id: ++rid, gen: G, type: 'open', path: managed })).ok, true);
    const r = await car.internal({ type: 'mcp', action: 'command', command: { type: 'execute_code', params: { code: "for i in range(100):\n    o = bpy.data.objects.new('Opt_%d' % i, bpy.data.meshes.new('OptM_%d' % i))\n    bpy.context.scene.collection.objects.link(o)\n    o.location = (i, 0, 0)\nprint('ok')" } }, gen: G });
    assert.equal(r.answer.status, 'success', JSON.stringify(r).slice(0, 300));
    return hash();
  };
  const execs = { n: 0 };
  const carH = { internal: async (req) => { if (req.action === 'command' && req.command.type === 'execute_code') execs.n++; return car.internal(req); } };
  const mkF = () => createWriteFacade({ sandbox: createSandbox(), registry: createRegistry(), journal: createJournal(), car: carH, app: null, av: () => ({ blender: { ok: true }, app: { ok: false } }) });

  await t.test('a. blender.batch.set_transform 100개 = 사이드카 쓰기 1번 · 미리 보기 diff 100 · rollback readback = 시작 · route-record = app-code가 맞았음', async () => {
    const base = await setup(); execs.n = 0;
    const f = mkF();
    const r = await f.execute({ code: "const items = []; for (let i = 0; i < 100; i++) items.push({ object: 'Opt_' + i, channel: 'location', value: [i, 5, 3] }); const w = await tools.call('blender.batch.set_transform', { items }); if (w.status !== 'ok') throw new Error(JSON.stringify(w.error)); return w.data.printed;", apps: ['blender'] });
    assert.equal(r.state, 'preview', JSON.stringify(r).slice(0, 500)); assert.equal(execs.n, 1, '사이드카 execute_code 1번');
    assert.equal(r.preview.blender.diff.filter((d) => d.change === 'location').length, 100);
    assert.match(String(r.worker.value), /'count': 100, 'changed': 100/);
    assert.ok((await zOf()).every((z) => z === 3), '후보는 앱 관리 사본에 들어가 있음(사람 채택 전 작품 반영 아님)');
    const rec = f.inspect(r.runId).journal.notes.find((n) => n.kind === 'route-record');
    assert.equal(rec.recommended, 'app-code'); assert.equal(rec.chosen, 'code-mode'); assert.equal(rec.result.status, 'ok'); assert.ok(Number.isFinite(rec.result.ms));
    const back = await f.rollback(r.runId);
    assert.equal(back.state, 'rolled-back', JSON.stringify(back)); assert.equal(back.blender.readback, base); assert.equal(await hash(), base);
  });

  await t.test('b. blender.batch.exec(bpy 반복은 Blender 안) → rollback = 시작 · 사이드카 코드 검사 그대로(import os 거절 · 장면 안 바뀜)', async () => {
    const base = await setup();
    const f = mkF();
    const r = await f.execute({ code: "const w = await tools.call('blender.batch.exec', { code: \"for i in range(100):\\n    bpy.context.scene.objects.get('Opt_%d' % i).location.z = 3\\nprint('ok')\" }); if (w.status !== 'ok') throw new Error(JSON.stringify(w.error)); return w.data.printed;", apps: ['blender'] });
    assert.equal(r.state, 'preview', JSON.stringify(r).slice(0, 500));
    assert.equal((await f.rollback(r.runId)).state, 'rolled-back'); assert.equal(await hash(), base);
    const bad = await f.execute({ code: "return await tools.call('blender.batch.exec', { code: 'import os\\nos.listdir(\".\")' });", apps: ['blender'] });
    assert.equal(bad.worker.value.status, 'failed'); assert.match(bad.worker.value.error.detail, /쓸 수 없어요: os/, '사이드카 check_code 그대로');
    assert.equal(await hash(), base, '장면 안 바뀜');
    await f.rollback(bad.runId);
    // 없는 물체가 섞이면 아무것도 안 바꿈(전부 아니면 하나도)
    const miss = await f.execute({ code: "return await tools.call('blender.batch.set_transform', { items: [{ object: 'Opt_1', channel: 'location', value: [0, 0, 9] }, { object: 'Nope', channel: 'location', value: [0, 0, 9] }] });", apps: ['blender'] });
    assert.equal(miss.worker.value.status, 'failed'); assert.match(miss.worker.value.error.detail, /아무것도 안 바꿈/);
    assert.equal((await zOf())[1], 0);
    await f.rollback(miss.runId); assert.equal(await hash(), base);
  });

  await t.test('c. 개별 set_transform 100번 = 쓰기 100번 · CMO-BTX(사용자 11-25 18:18 결정 2) 뒤: run 체크포인트 하나로 rollback readback = 시작(예전: 32칸을 넘어 blocked) · Router는 여전히 배치를 권함(효율)', async () => {
    const base = await setup(); execs.n = 0;
    const f = mkF();
    const r = await f.execute({ code: "let ok = 0; for (let i = 0; i < 100; i++) { const w = await tools.call('blender.object.set_transform', { object: 'Opt_' + i, channel: 'location', value: [i, 5, 3] }); if (w.status !== 'ok') break; ok++; } return ok;", apps: ['blender'] });
    assert.equal(r.worker.value, 100); assert.equal(execs.n, 100);
    const rec = f.inspect(r.runId).journal.notes.find((n) => n.kind === 'route');
    assert.equal(rec.recommended, 'app-code', '같은 앱 개별 쓰기 100번 → 맞는 길은 그 프로그램 배치(기록)'); assert.equal(rec.agree, false);
    const back = await f.rollback(r.runId);
    assert.equal(back.state, 'rolled-back', JSON.stringify(back).slice(0, 400)); assert.equal(back.blender.readback, base); assert.match(back.blender.detail, /체크포인트/);
  });

  await t.test('d. mcp 길(ai-mcp 직접 길과 같은 call)로 보낸 blender.code.execute도 run 쓰기로 셈 — 답이 사라져도 rollback readback = 시작(CM-07 B09-B blocked 고침)', async () => {
    const base = await setup();
    const locks = createLocks();
    let lose = true;
    const carL = Object.assign(Object.create(car), { internal: async (req) => { const r = await car.internal(req); if (lose && req.action === 'command' && req.command.type === 'execute_code') { lose = false; return { ok: false, error: '시간 초과(시험이 답을 버림)' }; } return r; } });
    const ai = createAiMcp({ car: carL, node: () => ({ command: process.execPath }), locks });
    const p = await ai.prepare({ apps: ['blender'] });
    const sess = () => ai.session(p.session);
    const f = createWriteFacade({ sandbox: createSandbox(), registry: createRegistry(), journal: createJournal(), car, app: null, av: () => ({ blender: { ok: true }, app: { ok: false } }), locks,
      makeTx: (o) => createRunTx({ ...o, routes: { mcp: mcpRoute() }, session: sess }) });
    const r = await f.execute({ code: "const w = await tools.call('blender.code.execute', { code: \"for i in range(10):\\n    bpy.context.scene.objects.get('Opt_%d' % i).location.z = 3\\nprint('ok')\" }); if (w.status !== 'ok') throw new Error('답 없음 ' + w.status); return 1;", apps: ['blender'], capabilities: ['blender.scene.inspect', 'blender.code.execute'] });
    const call = f.inspect(r.runId).journal.calls.find((c) => c.capability === 'blender.code.execute');
    if (!call || r.state !== 'rolled-back') await p.finish();
    assert.equal(call && call.route, 'mcp', 'mcp 길로 감 ' + JSON.stringify(r).slice(0, 600));
    assert.notEqual(r.state, 'preview'); assert.equal(r.state, 'rolled-back', JSON.stringify(r).slice(0, 600));
    try {
      assert.equal(r.blender.readback, base); assert.equal(await hash(), base, '실행은 됐던 쓰기까지 되돌림(사이드카 기록 = 이 run 것)');
    } finally { await p.finish(); }
  });

  assert.equal(sha(original), shaOriginal, '원본 .blend 그대로');
});

// ───────── 4. 진짜 Pd 엔진: pd_apply 한 번 = 실행 취소 한 칸 ─────────
test('CMO-5 진짜 pd-serve: Code Mode 안 pd.engine.apply 한 번(상자 100개) = 엔진 부름 적음 · 실행 취소 한 칸 · route-record app-code', { timeout: 120000 }, async (t) => {
  const { PdServe, DEFAULT_BIN } = require('./patch-control-pd.cjs');
  if (!fs.existsSync(DEFAULT_BIN)) return t.skip(`pd-serve 없음(${DEFAULT_BIN})`);
  if (NOQJS) return t.skip(NOQJS);
  const { createServer } = require('./pd-mcp-server.cjs');
  const { createPdEngineBroker } = require('./cm-adapters.cjs');
  const { createRunner } = require('./cm-reconcile.cjs');
  const srv = createServer({ pd: new PdServe() });
  try {
    await srv.pd.ready;
    const save = async () => JSON.parse((await srv.callTool('pd_save_patch', {})).text).text;
    const before = await save();
    let calls = 0; const c0 = srv.callTool.bind(srv); srv.callTool = (n, a) => { calls++; return c0(n, a); };
    const b = createPdEngineBroker({ server: srv, revision: true });
    const run = await createRunner({ broker: b, sandbox: createSandbox(), compensate: b.compensate }).run({ apps: ['pd'], code: "const ops = []; for (let i = 0; i < 100; i++) ops.push({ op: 'create', text: 'osc~ ' + (100 + i), x: 10 + i, y: 10 }); const r = await tools.call('pd.engine.apply', { ops }); if (r.status !== 'ok') throw new Error(JSON.stringify(r.error)); return ops.length;" });
    assert.equal(run.state, 'done', JSON.stringify(run).slice(0, 400));
    assert.ok(calls <= 6, `엔진 부름 ${calls}번(쓰기 1 + revision 읽기)`);
    const after = await save();
    assert.equal(after.split('\n').filter((l) => l.startsWith('#X obj ')).length - before.split('\n').filter((l) => l.startsWith('#X obj ')).length, 100);
    const rr = b.inspect(run.runId).notes.find((n) => n.kind === 'route-record');
    assert.equal(rr.recommended, 'app-code'); assert.deepEqual(rr.usedIds, ['pd.engine.apply']);
    const u = JSON.parse((await c0('pd_undo', {})).text);
    assert.equal(u.ok, true); assert.equal(await save(), before, '실행 취소 한 칸에 시작 상태');
  } finally { await srv.pd.close().catch(() => {}); }
});
