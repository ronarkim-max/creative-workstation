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

// PK-15 요청 1절(.maxpat — 같은 길, 기록한 사본과 그 폴더의 이름 맞는 이웃만 읽음)
test('PK-15 .maxpat 사본: 원본 옆 사본 · readMaxpat은 기록한 Max 사본만 · 이웃은 이름만(../·절대·구분자·우리 사본·링크는 안 읽음)', async () => {
  const d = tmp(), data = tmp(), outside = tmp();
  const text = JSON.stringify({ patcher: { boxes: [{ box: { id: 'obj-1', text: 'voice' } }], lines: [] } });
  const f = original(d, 'A.maxpat', Buffer.from(text)), before = sha(f), mtime = fs.statSync(f).mtimeMs;
  fs.writeFileSync(path.join(d, 'voice.maxpat'), '{"patcher":{}}');
  fs.writeFileSync(path.join(d, '목소리.gendsp'), 'gen');
  fs.writeFileSync(path.join(outside, 'secret.json'), 'secret');
  let linked = false;
  try { fs.symlinkSync(path.join(outside, 'secret.json'), path.join(d, 'link.json')); linked = true; } catch { /* 링크를 못 만드는 체제 */ }
  let chosen = f;
  const si = createSourceIntake({ storeFile: path.join(data, 's.json'), pickFile: async (app) => { assert.equal(app, 'max'); return chosen; }, now: () => NOW });
  const r = await si.pick({ app: 'max' });
  assert.equal(r.status, 'ok');
  assert.equal(r.record.app, 'max');
  assert.equal(path.dirname(r.record.copyPath), d);
  assert.equal(path.basename(r.record.copyPath), 'A.cw-analysis-20261109-142005.maxpat');
  const got = await si.readMaxpat({ id: r.record.id, want: ['voice.maxpat', '목소리.gendsp', 'nope.maxpat', '../secret.json', path.join(outside, 'secret.json'), 'sub/x.maxpat', 'A.cw-analysis-20261109-142005.maxpat', 'link.json', 'x.wav'] });
  assert.equal(got.status, 'read');
  assert.equal(got.text, text);
  assert.equal(got.sha256Bytes, before);
  assert.equal(got.name, 'A.maxpat');
  assert.deepEqual(Object.keys(got.bundle).sort(), ['voice.maxpat', '목소리.gendsp'].sort(), '없는 이웃은 bundle에 없음 = 없음');
  assert.ok(!Object.values(got.bundle).includes('secret'), '폴더 밖·링크는 읽지 않음');
  if (linked) assert.ok(got.skipped.includes('link.json'));
  assert.equal(sha(f), before, '원본 바이트 그대로');
  assert.equal(fs.statSync(f).mtimeMs, mtime, '원본 시각 그대로');
  // 다른 프로그램 기록 · 모르는 id · 모양
  chosen = original(d, 'g.blend');
  const b = await createSourceIntake({ storeFile: path.join(data, 's.json'), pickFile: async () => chosen, now: () => NOW }).pick();
  assert.equal((await si.readMaxpat({ id: b.record.id })).status, 'unknown-id', 'Max 기록만');
  assert.equal((await si.readMaxpat({ id: 'nope' })).status, 'unknown-id');
  assert.equal((await si.readMaxpat({ id: r.record.id, path: f })).status, 'rejected');
  assert.equal((await si.readMaxpat({ id: r.record.id, want: 'voice.maxpat' })).status, 'rejected');
  // 사본이 Max에서 저장돼 바뀌면 읽지 않음
  fs.appendFileSync(r.record.copyPath, ' ');
  assert.equal((await si.readMaxpat({ id: r.record.id })).status, 'copy-changed');
});

test('PK-15 .maxpat: 4 MB 넘는 사본은 읽지 않음 · 사본이 지워졌으면 missing', async () => {
  const d = tmp(), data = tmp(), f = original(d, 'big.maxpat', Buffer.alloc(4_000_001, 0x20));
  const si = createSourceIntake({ storeFile: path.join(data, 's.json'), pickFile: async () => f, now: () => NOW });
  const r = await si.pick({ app: 'max' });
  assert.equal(r.status, 'ok');
  assert.equal((await si.readMaxpat({ id: r.record.id })).status, 'rejected');
  fs.unlinkSync(r.record.copyPath);
  assert.equal((await si.readMaxpat({ id: r.record.id })).status, 'missing');
});

test('PK-16 열기 창 필터: 렌더러는 프로그램 종류만 말함 — 다른 종류 파일이 골라지면 사본을 만들지 않음 · 모르는 종류·경로는 거절', async () => {
  const d = tmp(), data = tmp(), f = original(d, 'net.toe', Buffer.from('TOE'));
  const asked = [];
  const si = createSourceIntake({ storeFile: path.join(data, 's.json'), pickFile: async (app) => { asked.push(app); return f; }, now: () => NOW });
  const n = listing(d).length;
  assert.equal((await si.pick({ app: 'blender' })).status, 'rejected', '.toe를 Blender 자리에서');
  assert.equal(listing(d).length, n, '아무것도 안 만듦');
  assert.equal((await si.pick({ app: 'maya' })).status, 'rejected');
  assert.equal((await si.pick({ app: 'touchdesigner', path: '/x' })).status, 'rejected');
  assert.equal((await si.pick({ app: 'touchdesigner' })).status, 'ok');
  assert.equal((await si.pick()).status, 'ok', '필터 없이(모든 종류)');
  assert.deepEqual(asked, ['blender', 'touchdesigner', null]);
});

test('PK-16 신뢰 경계: 렌더러가 엉뚱한 값을 넣어도 거절·상태로 답하고, 멈추지 않고, 전역을 더럽히지 않고, 파일을 만들지 않음', async () => {
  // trust.test.cjs(CW-207)와 같은 엉뚱한 값 — 그 시험은 connections.cjs 함수만 보므로 source-intake IPC 넷은 여기서 지킨다.
  const JUNK = [
    undefined, null, 0, -1, NaN, 'x', '', true, [], [1, 2],
    {}, { extra: 1 }, JSON.parse('{"__proto__":{"polluted":1}}'), { constructor: { prototype: { polluted: 1 } } },
    { path: '../../etc/passwd', par: 'x', value: 1 }, { path: 'C:\\Windows\\system32', value: 1 },
    { id: 'x'.repeat(100000), ops: [] }, { ops: new Array(5000).fill({}) },
    { id: 'x', openPath: '/etc/passwd' }, { id: 'x', want: ['../../etc/passwd'] }, { app: '__proto__' }, { app: 'max', extra: 1 },
  ];
  const within = (p, ms) => Promise.race([Promise.resolve(p), new Promise((_, no) => setTimeout(() => no(new Error(`멈춤(${ms}ms)`)), ms).unref())]);
  const d = tmp(), data = tmp();
  const si = createSourceIntake({ storeFile: path.join(data, 's.json'), pickFile: async () => null, now: () => NOW });
  const ALLOWED = { pick: ['rejected', 'cancelled'], list: ['ok'], check: ['rejected', 'unknown-id'], readMaxpat: ['rejected', 'unknown-id'] };
  const bad = [];
  for (const m of Object.keys(ALLOWED)) {
    for (const junk of JUNK) {
      try {
        const r = await within(si[m](junk), 2000);
        if (!r || typeof r !== 'object' || !ALLOWED[m].includes(r.status)) bad.push(`${m}(${JSON.stringify(junk)?.slice(0, 40)}) → ${JSON.stringify(r)?.slice(0, 80)}`);
        if (m === 'list' && r?.intakes?.length) bad.push(`list가 기록을 지어냄 ${JSON.stringify(r).slice(0, 80)}`);
      } catch (e) { bad.push(`${m}(${JSON.stringify(junk)?.slice(0, 40)}) → 던짐 ${e?.message?.slice(0, 80)}`); }
    }
  }
  assert.equal({}.polluted, undefined, '전역 Object가 더럽혀짐');
  assert.deepEqual(bad, []);
  assert.deepEqual(listing(d), [], '파일을 만들지 않음');
  assert.deepEqual((await si.list()).intakes, [], '기록이 생기지 않음');
});
