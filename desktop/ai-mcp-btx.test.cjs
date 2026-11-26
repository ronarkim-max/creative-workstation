// 직접 MCP AI 부름(Code Mode 아님)의 Blender 되돌리기 = 체크포인트 하나 — 사용자 11-26 06:0x "코드로 (권장) — 코드 모드 체크포인트 방식을 그대로 씀"
// (11-25 18:18 결정 2: 32칸 한도 늘리기 금지 · 한 run = 한 거래 · 내부 변경 수와 사용자 Undo 수 분리 · 32/33/100+·중간 실패·취소·응답 유실·동시 편집 시험).
// 등급: **진짜 bpy**(Blender 5.3 모듈 · 진짜 사이드카 integrations/blender_sidecar.py · 진짜 관리자 desktop/blender-sidecar.cjs) · 진짜 ai-mcp 다리
//       (prepare → 직접 길 call → finish → undoLast — 카드의 '실행 취소' 한 번이 부르는 것). AI는 시험이 보낸 bpy 글(실모델 아님) · 프록시·CLI 없음(_call).
//       bpy가 없으면 건너뜀(통과 아님) — CW_BPY_PYTHON=<bpy 든 python>. 아래 마지막 시험(체크포인트 못 뜨는 관리자)은 가짜 관리자.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn, spawnSync } = require('node:child_process');
const { createBlenderSidecar } = require('./blender-sidecar.cjs');
const { createAiMcp } = require('./ai-mcp.cjs');

const ROOT = path.join(__dirname, '..');
const PY = process.env.CW_BPY_PYTHON || 'python3';
const HAS_BPY = spawnSync(PY, ['-s', '-c', 'import bpy'], { timeout: 60000, stdio: 'ignore', env: { ...process.env, PYTHONNOUSERSITE: '1' } }).status === 0;
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const G = { work: 'aimcp-btx-test', seq: 1 };
const node = () => ({ command: process.execPath });
const write = (i) => `bpy.context.scene.objects['Branches'].location.z = ${(1 + i / 100).toFixed(4)}`;

test('직접 MCP AI 부름 진짜 bpy: 부름 하나 = 체크포인트 하나 — 32·33·110회 · 중간 실패 · 취소 · 응답 끊김 · 사람 동시 편집 · 겹친 부름', { skip: !HAS_BPY && 'bpy(Blender 모듈)가 없음', timeout: 900000 }, async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aimcpbtx-'));
  const original = path.join(dir, 'original.blend'), managed = path.join(dir, 'managed-copy.blend');
  fs.copyFileSync(path.join(ROOT, 'app', 'e2e', 'assets', 'blend', 'gn-a.blend'), original);
  fs.copyFileSync(original, managed);
  const shaOriginal = sha(original), shaManaged = sha(managed);
  const car = createBlenderSidecar({ env: { ...process.env, CW_BLENDER_SIDECAR: spawnSync('which', [PY]).stdout.toString().trim() || PY }, integrations: path.join(ROOT, 'integrations'), exists: fs.existsSync, spawn, makeProfile: () => fs.mkdtempSync(path.join(dir, 'p-')) });
  t.after(() => { car.dispose(); fs.rmSync(dir, { recursive: true, force: true }); });
  let rid = 100;
  const opened = await car.request({ id: ++rid, gen: G, type: 'open', path: managed });
  assert.equal(opened.ok, true, opened.error);

  let writes = 0, lose = null;
  const carH = { status: () => car.status(), onStatus: (f) => car.onStatus(f), internal: async (req) => {
    const isWrite = req.command && req.command.type === 'execute_code';
    if (isWrite) writes += 1;
    const r = await car.internal(req);
    if (isWrite && lose && lose(writes)) { lose = null; return { ok: false, error: '시간 초과(시험이 답을 버림 — 사이드카는 실행함)' }; }
    return r;
  } };
  const m = createAiMcp({ car: carH, node });
  const log = async () => car.request({ id: ++rid, gen: G, type: 'mcp', action: 'log' }); // 화면이 볼 수 있는 길
  const sceneHash = async () => (await log()).hash;
  const base = await sceneHash();
  /** 부름 하나: prepare → n번 직접 길 쓰기(each(i) 가 글을 바꿀 수 있음) → finish */
  async function aiCall(n, { code = write, before = null, opts = {} } = {}) {
    const p = await m.prepare({ apps: ['blender'], ...opts });
    assert.equal(p.used, true, p.why);
    const run = m._run(), out = [];
    for (let i = 0; i < n; i++) { if (before) await before(i, p); out.push(await m._call(run, run.servers, 'blender_execute_code', { code: code(i) })); }
    return { p, run, out };
  }
  const expectBase = async (what) => {
    assert.equal(await sceneHash(), base, `${what}: 지문 = 부름 전 장면(readback)`);
    const l = await log();
    assert.equal((l.pins || []).filter((x) => x.state === 'open').length, 0, `${what}: 열린 체크포인트 남지 않음`);
    assert.equal(sha(original), shaOriginal, `${what}: 원본 .blend 그대로`); assert.equal(sha(managed), shaManaged, `${what}: 앱 사본 파일 저장 안 함`);
  };

  for (const n of [32, 33, 110]) {
    await t.test(`${n}회 쓰기 한 부름 → 카드 '실행 취소' 한 번 = 부름 전 장면(예전: 33번째부터 첫 기록 사본이 밀려 '못 되돌림')`, async () => {
      const t0 = Date.now();
      const { p, out } = await aiCall(n);
      assert.equal(out.filter((x) => !x.isError).length, n, JSON.stringify(out.find((x) => x.isError) || {}).slice(0, 300));
      const l = await log();
      const open = (l.pins || []).filter((x) => x.state === 'open');
      assert.equal(open.length, 1, '부름 하나 = 열린 체크포인트 하나');
      assert.equal(l.entries.filter((e) => e.pin === open[0].id).length, n, '내부 변경 n번 모두 기록(사본 없이 기록만 — 32칸과 무관)');
      const rec = await p.finish();
      assert.equal(rec.writes.blender, n); assert.equal(typeof rec.undo.blender, 'object'); assert.equal(rec.undo.blender.pin, open[0].id);
      assert.ok((await log()).pins.some((x) => x.id === open[0].id && x.state === 'kept'), '끝난 부름의 체크포인트 = 사용자 되돌리기 한 칸');
      assert.notEqual(await sceneHash(), base);
      const u = await m.undoLast();
      assert.equal(u.ok, true, u.detail); assert.match(u.detail, new RegExp(`Blender: 부름 전 장면으로\\(체크포인트 하나 · 이 부름 쓰기 ${n}번`));
      await expectBase(`${n}회`);
      t.diagnostic(`${n}회: 부름 ${Date.now() - t0} ms`);
    });
  }

  await t.test('중간 실패: 40회 뒤 AI 글이 바꾸고 예외 → 그 부름 되돌리기 = 부름 전 장면', async () => {
    const { p, out } = await aiCall(41, { code: (i) => (i === 40 ? "bpy.context.scene.objects['Branches'].location.x = 3.0\nraise ValueError('일부러 중간 실패')" : write(i)) });
    assert.equal(out[40].isError, true); assert.match(out[40].text, /일부러 중간 실패/);
    await p.finish();
    const u = await m.undoLast(); assert.match(u.detail, /이 부름 쓰기 41번/, u.detail);
    await expectBase('중간 실패');
  });

  await t.test('취소: 50회 뒤 사람이 멈춤(부름 finish) — 멈춤 직후 늦게 닿은 쓰기도 함께 되돌림', async () => {
    let rec = null;
    const { out } = await aiCall(52, { before: async (i, p) => { if (i === 50) rec = await p.finish(); } });
    assert.ok(rec && rec.undo.blender, '멈출 때 체크포인트를 사용자 되돌리기 칸으로 남김');
    assert.equal(out.filter((x) => !x.isError).length, 52);
    const u = await m.undoLast(); assert.match(u.detail, /Blender: 부름 전 장면으로.*이 부름 쓰기 52번/, u.detail);
    await expectBase('취소');
  });

  await t.test('응답 끊김: 35번째 답이 사라짐(사이드카는 실행) → 자동 재시도 없음 · 답 잃은 쓰기까지 사이드카 기록으로 찾아 함께 되돌림', async () => {
    writes = 0; lose = (w) => w === 35;
    const { p, out } = await aiCall(35);
    assert.equal(out[34].isError, true); assert.equal(writes, 35, '다시 보내지 않음');
    const rec = await p.finish();
    assert.equal(rec.writes.blender, 34, '답 잃은 것은 성공으로 안 셈');
    const u = await m.undoLast(); assert.match(u.detail, /이 부름 쓰기 35번/, u.detail);
    await expectBase('응답 끊김');
  });

  await t.test('사람 동시 편집: 부름 중 사람이 화면에서 Blender를 고침 → 되돌리기 거절(사람 값 보호) · 장면 그대로', async () => {
    const human = async () => { const r = await car.request({ id: ++rid, gen: G, type: 'edit', edits: [{ op: 'set-hidden', object: 'Camera', viewport: true, render: false }] }); assert.equal(r.ok, true, r.error); };
    const { p } = await aiCall(40, { before: async (i) => { if (i === 20) await human(); } });
    const rec = await p.finish();
    const mid = await sceneHash();
    const u = await m.undoLast();
    assert.match(u.detail, /Blender: 못 되돌림\(부름 뒤 기록 밖 Blender 변경/, u.detail);
    assert.equal(u.ok, false, 'UNDO-WHY-01: 거절은 되돌림이 아님'); assert.equal(u.partial, false);
    assert.deepEqual(m.last().undoResult, { ok: false, partial: false, text: u.detail }, 'UNDO-WHY-01: 카드가 읽는 기록에 거절 이유');
    assert.equal(await sceneHash(), mid, '덮지 않음 — 사람 편집·AI 쓰기 그대로');
    const cam = (await car.internal({ type: 'mcp', action: 'command', command: { type: 'get_object_info', params: { name: 'Camera' } }, gen: G })).answer.result;
    assert.equal(cam.visible, false, '사람 값 그대로');
    // 사람이 확인한 뒤 정리(시험 정리 — 다음 시험이 같은 장면에서 시작하게): 체크포인트로 직접
    const back = await car.internal({ type: 'mcp', action: 'restore', pin: rec.undo.blender.pin, gen: G });
    assert.equal(back.ok, true, back.error); await car.internal({ type: 'mcp', action: 'unpin', pin: rec.undo.blender.pin, gen: G });
    await expectBase('사람 동시 편집 정리');
  });

  await t.test('겹친 부름(동시 짓기 — 본래 부름 + Blender 부름): 서로의 쓰기가 섞이면 둘 다 덮지 않음 · 장면 그대로', async () => {
    const a = await m.prepare({ apps: ['blender'] }); const runA = m._run();
    const b = await m.prepare({ apps: ['blender'], withApp: false }); const runB = m._run();
    for (let i = 0; i < 6; i++) { await m._call(runA, runA.servers, 'blender_execute_code', { code: write(i) }); await m._call(runB, runB.servers, 'blender_execute_code', { code: `bpy.context.scene.objects['Branches'].location.y = ${i}` }); }
    await b.finish(); const recA = await a.finish();
    const mid = await sceneHash();
    const u = await m.undoLast();
    assert.equal((u.detail.match(/다른 AI 쓰기/g) || []).length, 2, u.detail);
    assert.equal(u.ok, false, 'UNDO-WHY-01'); assert.equal(m.last().undoResult.ok, false);
    assert.equal(await sceneHash(), mid, '덮지 않음');
    const back = await car.internal({ type: 'mcp', action: 'restore', pin: recA.undo.blender.pin, gen: G }); // 사람이 확인한 뒤(시험 정리) — 먼저 시작한 부름의 체크포인트
    assert.equal(back.ok, true, back.error);
    for (const x of (await log()).pins) await car.internal({ type: 'mcp', action: 'unpin', pin: x.id, gen: G });
    await expectBase('겹친 부름 정리');
  });

  await t.test('쓰기 없는 부름: 체크포인트를 바로 정리 · 32칸 직접 기록 칸은 그대로(체크포인트 밖 쓰기 = 예전 사본)', async () => {
    const { p } = await aiCall(0);
    const rec = await p.finish();
    assert.equal(rec.undo.blender, null);
    assert.equal((await log()).pins.length, 0, '체크포인트 정리');
    const r = await car.internal({ type: 'mcp', action: 'command', command: { type: 'execute_code', params: { code: write(1) } }, gen: G });
    const e = (await log()).entries.find((x) => x.id === r.answer.result.entry);
    assert.equal(e.pin, undefined, '체크포인트 밖 쓰기 — 사본 있는 예전 기록');
    const rv = await car.internal({ type: 'mcp', action: 'revert', entry: e.id, gen: G });
    assert.equal(rv.ok, true, rv.error);
    await expectBase('쓰기 없는 부름');
  });
});

test('체크포인트를 못 뜨는 관리자(가짜): 예전 32칸으로 쓰되 33번째 쓰기는 실행 전 거절(안전 중단) · 되돌리기는 예전 첫 기록 되돌리기', async () => {
  const seen = []; let next = 1; const entries = [];
  const car = { status: () => ({ kind: 'embedded', state: 'ready', opened: 'scene.blend' }), internal: async (r) => {
    seen.push(r);
    if (r.action === 'start') return { ok: true, listening: true };
    if (r.action === 'pin') return { ok: false, error: '디스크가 가득 참' };
    if (r.action === 'log') return { ok: true, entries, hash: 'h', pins: [] };
    if (r.action === 'revert') return { ok: true };
    if (r.action === 'command') { const id = next++; entries.push({ id, at: Date.now() / 1000 }); return { ok: true, answer: { status: 'success', result: { executed: true, entry: id } } }; }
    return { ok: true };
  } };
  const m = createAiMcp({ car, node });
  const p = await m.prepare({ apps: ['blender'] }); const run = m._run();
  const out = [];
  for (let i = 0; i < 34; i++) out.push(await m._call(run, run.servers, 'blender_execute_code', { code: write(i) }));
  assert.equal(out.slice(0, 32).filter((x) => !x.isError).length, 32);
  assert.equal(out[32].isError, true); assert.match(out[32].text, /체크포인트를 못 만들어.*디스크가 가득 참.*더 쓰지 않고 멈춤/);
  assert.equal(seen.filter((r) => r.action === 'command').length, 32, '33번째부터는 사이드카에 안 보냄');
  const rec = await p.finish();
  assert.equal(rec.undo.blender, 1, '예전처럼 첫 기록 번호');
  const u = await m.undoLast();
  assert.equal(u.ok, true); assert.ok(seen.some((r) => r.action === 'revert' && r.entry === 1));
});
