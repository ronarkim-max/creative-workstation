// CMO-BTX — 사용자 11-25 18:18 결정 2("Blender 되돌리기 기록 32칸 한도는 코드로 · 한도 늘리기 금지"):
//   Code Mode run 하나 = 사이드카 체크포인트(pin) 하나 · 내부 변경 횟수와 사용자 Undo 횟수 분리.
// 등급: **진짜 bpy**(Blender 5.3 모듈 · 진짜 사이드카 integrations/blender_sidecar.py · 진짜 관리자 desktop/blender-sidecar.cjs) ·
//       진짜 격리 worker(QuickJS) · 진짜 broker·journal · 화면 쪽 진짜 TS 모듈(DocumentStore·runGrouped·makeUnifiedUndo·cm-work·cm-blender-port).
//       AI 프로그램은 시험이 쓴 JS(실모델 아님). bpy가 없으면 건너뜀(통과 아님) — CW_BPY_PYTHON=<bpy 든 python>.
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
const { createWriteFacade } = require('./cm-write-facade.cjs');

const ROOT = path.join(__dirname, '..');
const PY = process.env.CW_BPY_PYTHON || 'python3';
const HAS_BPY = spawnSync(PY, ['-s', '-c', 'import bpy'], { timeout: 60000, stdio: 'ignore', env: { ...process.env, PYTHONNOUSERSITE: '1' } }).status === 0;
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const G = { work: 'cm-btx-test', seq: 1 };

/** n번 따로 쓰는 AI 프로그램(물체 하나씩 — 일부러 배치 안 씀: 내부 변경 수를 늘리려고) · after(i)가 있으면 i번째 쓰기 뒤 그 글을 실행 */
const loopProgram = (n, tail = '') => `
  const out = [];
  for (let i = 0; i < ${n}; i++) {
    const r = await tools.call('blender.object.set_transform', { object: 'Branches', channel: 'location', value: [0, 0, 1 + i / 100] });
    out.push(r.status);
    if (r.status !== 'ok' && r.status !== 'unknown') throw new Error('쓰기 ' + i + ' ' + JSON.stringify(r.error));
    ${tail}
  }
  return { n: out.length, ok: out.filter((s) => s === 'ok').length, unknown: out.filter((s) => s === 'unknown').length };`;

test('CMO-BTX 진짜 bpy: run 하나 = 체크포인트 하나 — 32·33·110회 쓰기 · 중간 실패 · 취소 · 응답 유실 · 사람 동시 편집', { skip: !HAS_BPY && 'bpy(Blender 모듈)가 없음', timeout: 900000 }, async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cmbtx-'));
  const original = path.join(dir, 'original.blend'), managed = path.join(dir, 'managed-copy.blend');
  fs.copyFileSync(path.join(ROOT, 'app', 'e2e', 'assets', 'blend', 'gn-a.blend'), original);
  fs.copyFileSync(original, managed);
  const shaOriginal = sha(original), shaManaged = sha(managed);
  const car = createBlenderSidecar({ env: { ...process.env, CW_BLENDER_SIDECAR: spawnSync('which', [PY]).stdout.toString().trim() || PY }, integrations: path.join(ROOT, 'integrations'), exists: fs.existsSync, spawn, makeProfile: () => fs.mkdtempSync(path.join(dir, 'p-')) });
  t.after(() => { car.dispose(); fs.rmSync(dir, { recursive: true, force: true }); });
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
  const store = createDocumentStore(createSeedProject());
  cmw.setCmStore(store);
  const notes = [], errors = [];
  const u = ee.makeUnifiedUndo((m) => errors.push(m), (m) => notes.push(m));
  const idle = async () => { await new Promise((r) => setTimeout(r, 0)); while (u.busy()) await new Promise((r) => setTimeout(r, 10)); };

  let writes = 0, hook = null, lose = null;
  const carH = { internal: async (req) => {
    const isWrite = req.command && req.command.type === 'execute_code';
    if (isWrite) writes += 1;
    if (hook) await hook(req, writes);
    const r = await car.internal(req);
    if (isWrite && lose && lose(writes)) { lose = null; return { ok: false, error: '시간 초과(시험이 답을 버림)' }; }
    return r;
  } };
  const sandbox = createSandbox();
  const journal = createJournal();
  const f = createWriteFacade({ sandbox, registry: createRegistry(), journal, car: carH, app: { ask: (q) => cmw.answerCm(q) }, av: () => ({ blender: { ok: true }, app: { ok: true } }) });
  const log = async () => car.request({ id: ++rid, gen: G, type: 'mcp', action: 'log' });
  const sceneHash = async () => (await log()).hash;
  const journalFiles = () => { const l = fs.readdirSync(os.tmpdir()).filter((d) => d.startsWith('cw-mcp-journal-')); return l.map((d) => fs.readdirSync(path.join(os.tmpdir(), d))).flat(); };
  const base = await sceneHash();

  const expectBack = async (r, what) => {
    assert.equal(r.state, 'rolled-back', `${what}: ${JSON.stringify(r).slice(0, 1500)}`);
    assert.equal(r.blender.status, 'rolled-back', what); assert.equal(r.blender.readback, base, `${what}: readback 지문 = baseline`);
    assert.equal(await sceneHash(), base, what);
    const l = await log();
    assert.equal((l.pins || []).filter((p) => p.state === 'open').length, 0, `${what}: 열린 체크포인트 남지 않음`);
  };

  for (const n of [32, 33, 110]) {
    await t.test(`${n}회 쓰기 → 미리 보기 → 채택 → Ctrl+Z 한 번 = run 시작 장면(32칸 한도와 무관)`, async () => {
      writes = 0;
      const t0 = Date.now();
      const r = await f.execute({ code: loopProgram(n), intent: `${n}번 쓰기` });
      const ms = Date.now() - t0;
      assert.equal(r.worker && r.worker.status, 'ok', JSON.stringify(r).slice(0, 2000));
      assert.equal(r.worker.value.ok, n); assert.equal(r.state, 'preview');
      assert.equal(r.preview.blender.entries.length, n, '이 run 기록이 하나도 안 지워짐(예전: 32를 넘으면 첫 기록 사본이 지워져 blocked)');
      const l = await log();
      const open = (l.pins || []).filter((p) => p.state === 'open');
      assert.equal(open.length, 1, 'run 하나 = 열린 체크포인트 하나');
      const covered = l.entries.filter((e) => e.pin === open[0].id);
      assert.equal(covered.length, n, '내부 변경 n번 모두 기록(사본 없이 기록만)');
      const c = await f.commit(r.runId, { label: `Code Mode ${n}회` });
      assert.equal(c.state, 'committed', JSON.stringify(c));
      assert.notEqual(await sceneHash(), base);
      const k = (await log()).pins.filter((p) => p.state === 'kept');
      assert.ok(k.some((p) => p.id === open[0].id), '채택한 run의 체크포인트 = 사용자 Ctrl+Z 한 칸');
      u.undo(store); await idle();
      assert.equal(await sceneHash(), base, `Ctrl+Z 한 번에 ${n}회 변경 전부 되돌림(지문 readback)`);
      assert.equal(sha(original), shaOriginal); assert.equal(sha(managed), shaManaged, '앱 사본 파일도 저장 안 함');
      t.diagnostic(`${n}회: run ${ms} ms · 기록 ${covered.length} · 사본 파일(현재) ${journalFiles().length}`);
    });
  }

  await t.test('중간 실패: 40회 쓴 뒤 throw → 체크포인트로 rollback · readback', async () => {
    const r = await f.execute({ code: loopProgram(60, "if (i === 39) throw new Error('일부러 중간 실패');") });
    assert.equal(r.worker.status, 'failed'); await expectBack(r, '중간 실패');
    assert.match(r.blender.detail, /체크포인트/); assert.equal(r.blender.writes, 40);
  });

  await t.test('취소: 50회 쓴 뒤 사람이 취소 → rollback · readback', async () => {
    writes = 0;
    let cancelled = null;
    hook = async (req, w) => { if (w === 51 && !cancelled) { const run = journal.list().find((x) => x.state === 'running'); cancelled = run && run.runId; if (cancelled) await f.cancel(cancelled); } };
    const r = await f.execute({ code: loopProgram(90) });
    hook = null;
    assert.ok(cancelled, '취소함'); assert.notEqual(r.worker.status, 'ok', JSON.stringify(r.worker).slice(0, 500));
    await expectBack(r, '취소');
  });

  await t.test('응답 유실: 35번째 쓰기 답이 사라짐 → unknown · 다시 안 보냄 · 체크포인트로 rollback', async () => {
    writes = 0;
    lose = (w) => w === 35;
    // 규칙(CM-01): unknown 결과는 다시 보내지 말고 readback — 프로그램은 거기서 멈춤(계속 쓰면 broker가 stale로 거절: 장면을 모르는 채 쓰지 않음)
    const r = await f.execute({ code: loopProgram(45, "if (out[out.length - 1] === 'unknown') break;") });
    assert.equal(r.worker.status, 'ok', JSON.stringify(r.worker).slice(0, 800)); assert.equal(r.worker.value.unknown, 1, 'AI 프로그램은 unknown을 받음(성공으로 안 침)');
    await expectBack(r, '응답 유실');
    assert.equal(journal.get(r.runId).calls.filter((c) => c.capability === 'blender.object.set_transform').length, 35, '자동 재시도 없음(35번만 보냄)');
    assert.equal(r.blender.writes, 35, '답을 잃은 35번째도 사이드카 기록으로 찾아 함께 되돌림');
  });

  await t.test('사람 동시 편집(검사와 보내기 사이 틈): 40회 쓴 사이 사람이 Blender를 고침 → 채택 거절 · 되돌리지 않음(사람 값 보호) · blocked', async () => {
    writes = 0;
    // broker의 revision 검사를 지난 뒤 우리 41번째 쓰기가 사이드카에 닿기 직전에 사람 쓰기가 끼는 가장 나쁜 틈 — 쓰기 단계 stale 검사로는 못 잡음
    hook = async (req, w) => { if (w === 41) { hook = null; await car.internal({ type: 'mcp', action: 'command', command: { type: 'execute_code', params: { code: "bpy.context.scene.objects['Camera'].location = (7, -7, 5)" } }, gen: G }); } };
    const r = await f.execute({ code: loopProgram(60) });
    const cam = async () => (await car.internal({ type: 'mcp', action: 'command', command: { type: 'get_object_info', params: { name: 'Camera' } }, gen: G })).answer.result.location;
    if (r.state === 'preview') { // 틈을 지나 후보가 됨 → 채택이 기록 사슬·남의 쓰기를 보고 거절해야 함
      const c = await f.commit(r.runId);
      assert.equal(c.state, 'blocked', JSON.stringify(c).slice(0, 1500)); assert.equal(c.error.code, 'stale-revision');
      const rb = await f.rollback(r.runId);
      assert.equal(rb.state, 'blocked', '되돌리면 사람 쓰기까지 지워지므로 덮지 않음'); assert.match(rb.blender.detail, /다른 쓰기|기록 밖/);
    } else {
      assert.equal(r.state, 'blocked', JSON.stringify(r).slice(0, 1500));
    }
    assert.deepEqual(await cam(), [7, -7, 5], '사람 값 그대로');
    // 사람이 확인한 뒤 정리: 체크포인트로 직접 run 시작 장면에(사람 결정 자리) → 그다음 시험이 같은 장면에서 시작하게
    const pin = f.tx.state(r.runId).pin.id;
    const back = await car.internal({ type: 'mcp', action: 'restore', pin, gen: G });
    assert.equal(back.ok, true, back.error); assert.equal(await sceneHash(), base);
    await car.internal({ type: 'mcp', action: 'unpin', pin, gen: G }); f.tx.release(r.runId);
  });

  await t.test('화면은 채택한 run 체크포인트만 되돌림(열린 것·코드 실행·pin 만들기 거절)', async () => {
    const p = await car.internal({ type: 'mcp', action: 'pin', gen: G });
    assert.equal(p.ok, true, p.error);
    const s1 = await car.request({ id: ++rid, gen: G, type: 'mcp', action: 'restore', pin: p.pin });
    assert.equal(s1.ok, false); assert.match(s1.error, /채택한 run/);
    const s2 = await car.request({ id: ++rid, gen: G, type: 'mcp', action: 'pin' });
    assert.equal(s2.ok, false); assert.match(s2.error, /앱 본체만/);
    await car.internal({ type: 'mcp', action: 'unpin', pin: p.pin, gen: G });
    assert.equal(sha(original), shaOriginal, '원본 .blend 지문 끝까지 그대로');
  });
});

test('CMO-BTX 사이드카 기록(진짜 bpy): 체크포인트 하나로 300번 변경 되돌림 · 상한에서 실행 전 안전 중단 · 32칸 직접 기록은 예전 그대로', { skip: !HAS_BPY && 'bpy(Blender 모듈)가 없음', timeout: 600000 }, () => {
  const script = `
import json, sys, time
sys.path.insert(0, ${JSON.stringify(path.join(ROOT, 'integrations'))})
import bpy
import blender_mcp_socket as ms
bpy.ops.wm.open_mainfile(filepath=${JSON.stringify(path.join(ROOT, 'app', 'e2e', 'assets', 'blend', 'gn-a.blend'))}, load_ui=False, use_scripts=False)
import hashlib
def describe(sc):
    return [(o.name, tuple(round(v, 5) for v in o.location), tuple(round(v, 5) for v in o.scale)) for o in sc.objects]
def state_hash(d):
    return hashlib.sha256(json.dumps(d).encode()).hexdigest()[:16]
out = {}
j = ms.McpJournal(bpy, describe, state_hash)
base = j.scene_hash()
# 1) 직접 기록(체크포인트 없음): 40번 → 사본 파일 있는 기록 32개만(예전 그대로)
for i in range(40):
    r = ms.run_command(bpy, j, {'type': 'execute_code', 'params': {'code': "bpy.context.scene.objects['Branches'].location.z = %f" % (i / 10)}})
    assert r['status'] == 'success', r
out['direct_entries'] = len(j.entries)
out['direct_first'] = j.entries[0]['id']
r0 = j.revert(j.entries[0]['id'])
out['direct_revert_ok'] = r0['hash'] == r0['expected']
# 2) 체크포인트 하나로 300번
start = j.scene_hash()
p = j.pin('/scene.blend')
t0 = time.time()
for i in range(300):
    r = ms.run_command(bpy, j, {'type': 'execute_code', 'params': {'code': "bpy.context.scene.objects['Branches'].location = (%f, 0, %f)" % (i / 50, i / 30)}})
    assert r['status'] == 'success', r
out['tx_ms'] = round((time.time() - t0) * 1000)
out['tx_covered'] = j.covered()
out['tx_files'] = len([e for e in j.entries if e['_path']])
out['changed'] = j.scene_hash() != start
out['other_scene'] = j.restore(p['pin'], '/other.blend')
r = j.restore(p['pin'], '/scene.blend')
out['restored_ok'] = r['hash'] == start == r['expected']
out['restore_dropped'] = r['dropped']
j.unpin(p['pin'])
# 3) 상한: MAX_TX_ENTRIES를 시험에서만 5로 → 6번째 쓰기는 실행 전 거절, 장면은 5번째 그대로, 체크포인트로 전부 되돌림
ms.MAX_TX_ENTRIES = 5
p = j.pin('/scene.blend')
for i in range(5):
    ms.run_command(bpy, j, {'type': 'execute_code', 'params': {'code': "bpy.context.scene.objects['Branches'].location.x = %d" % (i + 1)}})
h5 = j.scene_hash()
r6 = ms.run_command(bpy, j, {'type': 'execute_code', 'params': {'code': "bpy.context.scene.objects['Branches'].location.x = 99"}})
out['full'] = {'status': r6['status'], 'tx_full': r6.get('tx_full'), 'unchanged': j.scene_hash() == h5}
r = j.restore(p['pin'], '/scene.blend')
out['full_restored'] = r['hash'] == r['expected']
# 4) 채택 run 되돌리기 칸(kept) 상한: 넘으면 오래된 것부터 정리(그 Ctrl+Z는 not-found로 정직하게)
j.unpin(p['pin'])
ms.MAX_KEPT_PINS = 2
ids = []
for k in range(3):
    q = j.pin('/scene.blend'); ids.append(q['pin']); j.keep_pin(q['pin'])
out['kept_left'] = sorted(x['id'] for x in j.public_pins())
out['kept_first_gone'] = j.restore(ids[0], '/scene.blend') is None
out['open_only_kept'] = None
q = j.pin('/scene.blend'); out['open_only_kept'] = j.restore(q['pin'], '/scene.blend', only_kept=True)
j.dispose()
print('RESULT ' + json.dumps(out))
`;
  const r = spawnSync(PY, ['-s', '-c', script], { timeout: 540000, encoding: 'utf8', env: { ...process.env, PYTHONNOUSERSITE: '1' } });
  const line = (r.stdout || '').split('\n').find((x) => x.startsWith('RESULT '));
  assert.ok(line, `${r.stderr}`.slice(-3000));
  const o = JSON.parse(line.slice(7));
  assert.equal(o.direct_entries, 32, '체크포인트 없는 직접 기록 칸은 예전 그대로 32(한도 안 늘림)');
  assert.equal(o.direct_first, 9); assert.equal(o.direct_revert_ok, true);
  assert.equal(o.tx_covered, 300); assert.equal(o.tx_files, 0, '체크포인트가 덮는 쓰기는 사본을 따로 안 뜸(저장 효율)');
  assert.equal(o.changed, true); assert.deepEqual(o.other_scene, { error: 'other-scene' }, '다른 장면의 체크포인트는 거절');
  assert.equal(o.restored_ok, true, '300번 변경 → 체크포인트 하나로 시작 장면(지문)'); assert.equal(o.restore_dropped, 300);
  assert.deepEqual(o.full, { status: 'error', tx_full: true, unchanged: true }, '상한에서 실행 전 멈춤 · 장면 그대로');
  assert.equal(o.full_restored, true);
  assert.equal(o.kept_left.length, 2); assert.equal(o.kept_first_gone, true);
  assert.deepEqual(o.open_only_kept, { error: 'not-kept' });
  console.log(`# 300번 변경(사본 없이 기록만) ${o.tx_ms} ms`);
});
