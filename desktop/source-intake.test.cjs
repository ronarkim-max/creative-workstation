// PK-16 (b) 분석 사본 — 임시 폴더에서만(사용자 파일 없음). 원본은 읽기만 · 같은 폴더에 새 이름 사본 · 있으면 덮지 않고 다른 이름 ·
// 기록에 있는 경로만 다시 잼. 결정 PK16-Q1(앱이 열지 않음)·Q2(원본 옆) 2026-11-09 13:59.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), crypto = require('node:crypto');
const { makeAnalysisCopy, createSourceIntake, copyName, samePath } = require('./source-intake.cjs');

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'cw-intake-'));
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const listing = (d) => fs.readdirSync(d).sort();
const NOW = new Date(2026, 10, 9, 14, 20, 5).getTime();

function original(dir, name = 'garden.blend', bytes = Buffer.from('BLENDER-v405' + 'x'.repeat(5000))) {
  const f = path.join(dir, name);
  fs.writeFileSync(f, bytes);
  fs.utimesSync(f, new Date(2026, 0, 1), new Date(2026, 0, 1));
  return f;
}

test('PK-16 사본: 원본 옆에 새 이름 사본 — 원본 바이트·시각 그대로, 두 지문 같음', async () => {
  const d = tmp(), f = original(d), before = sha(f), mtime = fs.statSync(f).mtimeMs;
  const r = await makeAnalysisCopy(f, NOW);
  assert.equal(r.status, 'ok');
  assert.equal(path.dirname(r.record.copyPath), d, '같은 폴더(Q2)');
  assert.equal(path.basename(r.record.copyPath), 'garden.cw-analysis-20261109-142005.blend');
  assert.equal(r.record.originalSha256, before);
  assert.equal(r.record.copySha256, before);
  assert.equal(sha(r.record.copyPath), before);
  assert.equal(r.record.app, 'blender');
  assert.equal(r.record.originalUnchanged, true);
  assert.equal(sha(f), before, '원본 바이트 그대로');
  assert.equal(fs.statSync(f).mtimeMs, mtime, '원본 시각 그대로');
  assert.deepEqual(listing(d), ['garden.blend', 'garden.cw-analysis-20261109-142005.blend'], '사본 하나만 생김');
});

test('PK-16 사본: 같은 이름이 있으면 덮지 않고 다음 이름(-2, -3) — 있던 파일 바이트 그대로', async () => {
  const d = tmp(), f = original(d, 'net.toe', Buffer.from('TOE'))
  const taken = path.join(d, copyName(f, NOW, 1));
  fs.writeFileSync(taken, 'someone else');
  const r = await makeAnalysisCopy(f, NOW);
  assert.equal(r.status, 'ok');
  assert.equal(path.basename(r.record.copyPath), 'net.cw-analysis-20261109-142005-2.toe');
  assert.equal(r.record.app, 'touchdesigner');
  assert.equal(fs.readFileSync(taken, 'utf8'), 'someone else', '덮지 않음');
  const r3 = await makeAnalysisCopy(f, NOW);
  assert.equal(path.basename(r3.record.copyPath), 'net.cw-analysis-20261109-142005-3.toe');
});

test('PK-16 사본: 거절 — 다른 확장자·상대 경로·없는 파일·폴더·사본의 사본(아무것도 안 만듦)', async () => {
  const d = tmp(), txt = original(d, 'notes.txt'), f = original(d)
  assert.equal((await makeAnalysisCopy(txt, NOW)).status, 'rejected');
  assert.equal((await makeAnalysisCopy('garden.blend', NOW)).status, 'rejected');
  assert.equal((await makeAnalysisCopy(path.join(d, 'nope.blend'), NOW)).status, 'missing');
  fs.mkdirSync(path.join(d, 'dir.blend'));
  assert.equal((await makeAnalysisCopy(path.join(d, 'dir.blend'), NOW)).status, 'rejected');
  const c = (await makeAnalysisCopy(f, NOW)).record.copyPath;
  const n = listing(d).length;
  assert.equal((await makeAnalysisCopy(c, NOW + 1000)).status, 'rejected', '사본의 사본은 만들지 않음');
  assert.equal(listing(d).length, n);
});

test('PK-16 사본: 쓸 수 없는 폴더면 실패 이유 — 원본 그대로', { skip: process.platform === 'win32' || process.getuid?.() === 0 }, async () => {
  const d = tmp(), f = original(d), before = sha(f);
  fs.chmodSync(d, 0o555);
  try {
    const r = await makeAnalysisCopy(f, NOW);
    assert.equal(r.status, 'failed');
    assert.match(r.detail, /원본은 그대로/);
  } finally { fs.chmodSync(d, 0o755); }
  assert.equal(sha(f), before);
});

test('PK-16 IPC 묶음: 사람이 고름 → 사본·기록 · 취소 · 기록은 앱 데이터 폴더에 남아 다시 켜도 읽힘', async () => {
  const d = tmp(), data = tmp(), f = original(d), storeFile = path.join(data, 'source-intakes.json');
  let chosen = null;
  const si = createSourceIntake({ storeFile, pickFile: async () => chosen, now: () => NOW });
  assert.deepEqual(await si.pick(), { status: 'cancelled' });
  assert.equal((await si.pick({ path: f })).status, 'rejected', '렌더러가 경로를 정하지 못함 — 사람이 열기 창에서 고름');
  chosen = f;
  const r = await si.pick();
  assert.equal(r.status, 'ok');
  const again = createSourceIntake({ storeFile, pickFile: async () => null });
  const l = await again.list();
  assert.equal(l.status, 'ok');
  assert.deepEqual(l.intakes.map((x) => x.id), [r.record.id]);
  fs.writeFileSync(storeFile, '{깨짐');
  assert.deepEqual((await again.list()).intakes, [], '깨진 기록은 빈 목록(원본·사본은 그대로)');
});

test('PK-16 열린 파일 확인: 기록의 사본/원본일 때만 다시 재고, 다른 경로는 읽지 않음 · 사본이 저장돼 바뀌면 다른 지문', async () => {
  const d = tmp(), data = tmp(), f = original(d);
  const si = createSourceIntake({ storeFile: path.join(data, 's.json'), pickFile: async () => f, now: () => NOW });
  const { record } = await si.pick();
  const ok = await si.check({ id: record.id, openPath: record.copyPath.replace(/\//g, path.sep) });
  assert.equal(ok.status, 'ok');
  assert.equal(ok.matches, 'copy');
  assert.equal(ok.openSha256, record.copySha256);
  assert.equal(ok.originalShaNow, record.originalSha256);
  assert.equal((await si.check({ id: record.id, openPath: f })).matches, 'original');
  const other = original(d, 'secret.blend', Buffer.from('private'));
  assert.equal((await si.check({ id: record.id, openPath: other })).status, 'other-file', '기록에 없는 파일은 해시하지 않음');
  assert.equal((await si.check({ id: 'nope', openPath: record.copyPath })).status, 'unknown-id');
  assert.equal((await si.check({ id: record.id, openPath: record.copyPath, extra: 1 })).status, 'rejected');
  assert.equal((await si.check({ test: true })).status, 'rejected');
  fs.appendFileSync(record.copyPath, 'saved in Blender');
  const changed = await si.check({ id: record.id, openPath: record.copyPath });
  assert.notEqual(changed.openSha256, record.copySha256, '사본이 바뀌면 지문이 다름 → 앱이 원본 지문을 붙이지 않음');
  fs.unlinkSync(record.copyPath);
  assert.equal((await si.check({ id: record.id, openPath: record.copyPath })).status, 'missing');
});

test('PK-16 경로 비교: Windows는 대소문자·구분자 무시, 다른 체제는 그대로', () => {
  assert.equal(samePath('C:\\Art\\Garden.blend', 'c:/art/garden.blend', 'win32'), true);
  assert.equal(samePath('/art/Garden.blend', '/art/garden.blend', 'linux'), false);
  assert.equal(samePath('/art/./garden.blend', '/art/garden.blend', 'linux'), true);
});
