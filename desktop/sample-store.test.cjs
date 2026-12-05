'use strict';
// FX-05 샘플 앱 관리 사본(sample-store.cjs). 등급: unit(진짜 파일 · 진짜 fs). 검토 11-26 FAIL 뒤: 깨진 사본 확인 · 고른 적 있는 경로만 · 링크 안 따라감.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), fsp = require('node:fs/promises'), path = require('node:path'), os = require('node:os'), crypto = require('node:crypto');
const { createSampleStore, wireApp } = require('./sample-store.cjs');

const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
function setup(over = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cw-sample-store-'));
  const src = path.join(root, 'orig', '내 소리.wav'); fs.mkdirSync(path.dirname(src)); fs.writeFileSync(src, Buffer.from('RIFF-fake-wav-bytes'));
  const dir = path.join(root, 'userData', 'samples');
  return { root, src, dir, store: createSampleStore({ dir: () => dir, ...over }) };
}
const wavs = (dir) => fs.readdirSync(dir).filter((f) => f.endsWith('.wav'));

test('keep: 원본은 읽기만 — 지문 이름 사본을 앱 데이터에 · 같은 지문은 다시 쓰지 않음 · 고른 경로를 기억', async () => {
  const { src, dir, store } = setup();
  const b = fs.readFileSync(src), h = sha(b), mtime = fs.statSync(src).mtimeMs;
  assert.deepEqual(await store.keep({ path: src, sha256: h, bytes: b }), { status: 'kept', sha256: h, bytes: b.length, path: src, remembered: true });
  assert.deepEqual(fs.readFileSync(path.join(dir, `${h}.wav`)), b);
  assert.deepEqual(fs.readFileSync(src), b); assert.equal(fs.statSync(src).mtimeMs, mtime);
  const m1 = fs.statSync(path.join(dir, `${h}.wav`)).mtimeMs; await store.keep({ path: src, sha256: h });
  assert.equal(fs.statSync(path.join(dir, `${h}.wav`)).mtimeMs, m1); assert.deepEqual(wavs(dir), [`${h}.wav`]);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir, 'picked.json'), 'utf8')), { [h]: [src] });
});

test('keep: 경로가 없으면 바이트로(지문 확인) · 지문이 다르면 쓰지 않음 · 틀린 입력은 거절 · 경로를 못 읽으면 경로는 안 남김', async () => {
  const { dir, store, root } = setup();
  const b = new Uint8Array([1, 2, 3, 4]), h = sha(b);
  assert.equal((await store.keep({ sha256: h, bytes: b })).status, 'kept');
  assert.deepEqual([...fs.readFileSync(path.join(dir, `${h}.wav`))], [1, 2, 3, 4]);
  assert.equal((await store.keep({ sha256: '0'.repeat(64), bytes: b })).status, 'changed');
  assert.equal((await store.keep({ sha256: 'x', bytes: b })).status, 'rejected');
  assert.equal((await store.keep({ sha256: h })).status, 'rejected');
  const r = await store.keep({ sha256: h, path: path.join(root, 'none.wav'), bytes: b }); // 없는 경로 → 바이트로, 경로는 기억 안 함
  assert.equal(r.status, 'kept'); assert.equal(r.path, undefined); assert.ok(!fs.existsSync(path.join(dir, 'picked.json')));
});

test('keep: 이미 있는 사본이 깨졌으면(지문 다름) .broken으로 옆에 두고 새로 씀 — kept는 정상 사본이 확보됐을 때만', async () => {
  const { src, dir, store } = setup();
  const b = fs.readFileSync(src), h = sha(b);
  fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, `${h}.wav`), 'damaged');
  assert.equal((await store.keep({ path: src, sha256: h, bytes: b })).status, 'kept');
  assert.deepEqual(fs.readFileSync(path.join(dir, `${h}.wav`)), b);
  assert.equal(fs.readFileSync(path.join(dir, `${h}.wav.broken`), 'utf8'), 'damaged');
});

test('.broken으로 못 옮겨도(이름 바꾸기 실패) 깨진 사본 위에 새 사본을 씀', async () => {
  const realRename = fsp.rename;
  const fsFail = { ...fsp, rename: (a, b) => (String(b).endsWith('.broken') ? Promise.reject(Object.assign(new Error('busy'), { code: 'EBUSY' })) : realRename(a, b)) };
  const { src, dir, store } = setup({ fs: fsFail });
  const b = fs.readFileSync(src), h = sha(b);
  fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, `${h}.wav`), 'damaged');
  assert.equal((await store.keep({ path: src, sha256: h, bytes: b })).status, 'kept');
  assert.deepEqual(fs.readFileSync(path.join(dir, `${h}.wav`)), b);
  const c = await store.load({ sha256: h }); assert.equal(c.from, 'copy');
});

test('load: 사본 → 없으면 (고른 적 있는) 원래 경로에서 지문 확인 뒤 다시 들임 → 둘 다 없으면 missing · 바뀐 원본은 changed', async () => {
  const { src, dir, store } = setup();
  const b = fs.readFileSync(src), h = sha(b);
  await store.keep({ path: src, sha256: h, bytes: b }); fs.rmSync(path.join(dir, `${h}.wav`));
  assert.equal((await store.load({ sha256: h, path: src })).from, 'source');
  assert.ok(fs.existsSync(path.join(dir, `${h}.wav`)), '원래 경로에서 들이며 사본도 다시 만듦');
  const c = await store.load({ sha256: h }); assert.equal(c.status, 'ok'); assert.equal(c.from, 'copy'); assert.deepEqual(Buffer.from(c.bytes), b);
  fs.rmSync(path.join(dir, `${h}.wav`)); fs.writeFileSync(src, Buffer.concat([b, Buffer.from([0])]));
  const ch = await store.load({ sha256: h, path: src }); assert.equal(ch.status, 'changed'); assert.ok(!fs.existsSync(path.join(dir, `${h}.wav`)));
  fs.rmSync(src);
  assert.equal((await store.load({ sha256: h, path: src })).status, 'missing');
  assert.equal((await store.load({ sha256: h })).status, 'missing');
});

test('load: 작품 파일에 적힌 경로라도 이 컴퓨터에서 고른 적 없으면 읽지 않음(존재도 안 알림) · ../ · 링크 · .wav 아님', async () => {
  const { src, root, store } = setup();
  const b = fs.readFileSync(src), h = sha(b);
  const other = path.join(root, 'secret.wav'); fs.writeFileSync(other, b); // 같은 바이트라도
  const r = await store.load({ sha256: h, path: other });
  assert.equal(r.status, 'missing'); assert.match(r.why, /원래 경로 확인 안 함/);
  assert.equal((await store.load({ sha256: h, path: '/etc/passwd' })).status, 'missing');
  assert.match((await store.load({ sha256: h, path: path.join(root, 'orig', '..', 'secret.wav') })).why, /원래 경로 확인 안 함/);
  // 고른 뒤 그 자리를 링크로 바꿔치기 → 따라가지 않음
  await store.keep({ path: src, sha256: h, bytes: b }); fs.rmSync(path.join(root, 'userData', 'samples', `${h}.wav`))
  fs.rmSync(src); fs.symlinkSync(other, src)
  const l = await store.load({ sha256: h, path: src }); assert.equal(l.status, 'missing'); assert.match(l.why, /링크/);
  // 링크로 고른 파일은 경로를 남기지 않음(바이트로 사본)
  const k = await store.keep({ path: src, sha256: h, bytes: b }); assert.equal(k.status, 'kept'); assert.equal(k.path, undefined);
});

test('load: 깨진 사본은 지우지 않고 .broken으로 옆에 두고 (고른 적 있는) 원래 경로에서 다시', async () => {
  const { src, dir, store } = setup();
  const b = fs.readFileSync(src), h = sha(b);
  await store.keep({ path: src, sha256: h, bytes: b }); fs.writeFileSync(path.join(dir, `${h}.wav`), 'broken');
  const r = await store.load({ sha256: h, path: src });
  assert.equal(r.from, 'source'); assert.ok(fs.existsSync(path.join(dir, `${h}.wav.broken`))); assert.deepEqual(fs.readFileSync(path.join(dir, `${h}.wav`)), b);
});

test('wireApp: 채널 cw:sample 하나 · 믿는 화면만 · 모르는 일은 거절', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cw-sample-wire-')); const handlers = {}; let checked = 0;
  wireApp({ handle: (c, f) => { handlers[c] = f; } }, () => { checked++; }, { getPath: () => root });
  assert.deepEqual(Object.keys(handlers), ['cw:sample']);
  assert.equal((await handlers['cw:sample']({}, { action: 'nope' })).status, 'rejected'); assert.equal(checked, 1);
  const b = new Uint8Array([9, 9]); assert.equal((await handlers['cw:sample']({}, { action: 'keep', sha256: sha(b), bytes: b })).status, 'kept');
  assert.ok(fs.existsSync(path.join(root, 'samples', `${sha(b)}.wav`)));
  const h2 = {}; wireApp({ handle: (c, f) => { h2[c] = f; } }, () => { throw new Error('untrusted'); }, { getPath: () => root })
  assert.throws(() => h2['cw:sample']({}, { action: 'load', sha256: sha(b) }), /untrusted/) // 믿지 않는 화면은 일을 시작도 안 함
});

// ---- 검토 2차(11-26)
test('경로 기억(picked.json 쓰기)이 실패하면 kept지만 remembered: false · 까닭 — 숨기지 않음', async () => {
  const realRename = fsp.rename;
  const fsFail = { ...fsp, rename: (a, b) => (String(b).endsWith('picked.json') ? Promise.reject(Object.assign(new Error('disk full'), { code: 'ENOSPC' })) : realRename(a, b)) };
  const { src, store } = setup({ fs: fsFail });
  const b = fs.readFileSync(src), h = sha(b);
  const r = await store.keep({ path: src, sha256: h, bytes: b });
  assert.equal(r.status, 'kept'); assert.equal(r.remembered, false); assert.match(r.why, /원래 경로를 기억하지 못했어요: disk full/);
});

test("진짜 '../' 글자 그대로의 경로: 고른 적 없는 곳은 읽지 않음 · 고른 파일을 가리키면 같은 파일로 봄", async () => {
  const { src, root, store, dir } = setup();
  const b = fs.readFileSync(src), h = sha(b);
  fs.writeFileSync(path.join(root, 'secret.wav'), b);
  const dotted = `${root}/orig/../secret.wav`; // path.join 안 거침
  assert.match((await store.load({ sha256: h, path: dotted })).why, /원래 경로 확인 안 함/);
  await store.keep({ path: src, sha256: h, bytes: b }); fs.rmSync(path.join(dir, `${h}.wav`));
  assert.equal((await store.load({ sha256: h, path: `${root}/orig/../orig/내 소리.wav` })).from, 'source');
});

test('위 폴더가 링크인 원래 경로는 따라가지 않음(고른 적이 있어도)', async () => {
  const { src, root, store, dir } = setup();
  const b = fs.readFileSync(src), h = sha(b);
  await store.keep({ path: src, sha256: h, bytes: b }); fs.rmSync(path.join(dir, `${h}.wav`));
  fs.renameSync(path.join(root, 'orig'), path.join(root, 'real')); fs.symlinkSync(path.join(root, 'real'), path.join(root, 'orig'));
  const r = await store.load({ sha256: h, path: src });
  assert.equal(r.status, 'missing'); assert.match(r.why, /위 폴더가 링크/);
});

test('검사와 읽기 사이 바꿔치기: 연 핸들이 처음 본 파일이 아니면 읽지 않음', async () => {
  const { src, root, dir } = setup();
  const b = fs.readFileSync(src), h = sha(b);
  const other = path.join(root, 'other.wav'); fs.writeFileSync(other, b);
  let swap = false;
  const fsSwap = { ...fsp, open: async (p, f) => { if (swap && p === src) { swap = false; fs.renameSync(src, `${src}.old`); fs.copyFileSync(other, src); /* 옛 파일을 살려 둬 같은 inode가 다시 쓰이지 않게 */ } return fsp.open(p, f); } };
  const store = createSampleStore({ dir: () => dir, fs: fsSwap });
  await store.keep({ path: src, sha256: h, bytes: b }); fs.rmSync(path.join(dir, `${h}.wav`));
  swap = true;
  const r = await store.load({ sha256: h, path: src });
  assert.equal(r.status, 'missing'); assert.match(r.why, /여는 동안 파일이 바뀌었어요/);
});

test('관리 사본이 링크면 읽지 않고(.broken으로 옆에) 새로 씀 · picked.json이 링크면 믿지 않음 · 관리 폴더가 링크면 쓰지 않음', async () => {
  const { src, root, dir, store } = setup();
  const b = fs.readFileSync(src), h = sha(b);
  fs.mkdirSync(dir, { recursive: true });
  const elsewhere = path.join(root, 'elsewhere.wav'); fs.writeFileSync(elsewhere, b);
  fs.symlinkSync(elsewhere, path.join(dir, `${h}.wav`));
  assert.equal((await store.load({ sha256: h })).status, 'missing', '링크 사본은 사본으로 보지 않음');
  assert.equal((await store.keep({ path: src, sha256: h, bytes: b })).status, 'kept');
  assert.ok(!fs.lstatSync(path.join(dir, `${h}.wav`)).isSymbolicLink()); assert.ok(fs.lstatSync(path.join(dir, `${h}.wav.broken`)).isSymbolicLink());
  assert.deepEqual(fs.readFileSync(elsewhere), b, '링크가 가리키던 파일은 그대로');
  // picked.json을 링크로 바꿔치기 → 고른 목록으로 믿지 않음
  const fake = path.join(root, 'fake.json'); fs.writeFileSync(fake, JSON.stringify({ [h]: [path.join(root, 'secret.wav')] })); fs.writeFileSync(path.join(root, 'secret.wav'), b);
  fs.rmSync(path.join(dir, 'picked.json')); fs.symlinkSync(fake, path.join(dir, 'picked.json')); fs.rmSync(path.join(dir, `${h}.wav`));
  assert.match((await store.load({ sha256: h, path: path.join(root, 'secret.wav') })).why, /원래 경로 확인 안 함/);
  // 관리 폴더 자체가 링크
  const r2 = fs.mkdtempSync(path.join(os.tmpdir(), 'cw-ss-')); const realDir = path.join(r2, 'real'); fs.mkdirSync(realDir); const linkDir = path.join(r2, 'samples'); fs.symlinkSync(realDir, linkDir);
  const s2 = createSampleStore({ dir: () => linkDir });
  const k = await s2.keep({ sha256: h, bytes: b }); assert.equal(k.status, 'error'); assert.match(k.why, /관리 폴더가 링크/); assert.deepEqual(fs.readdirSync(realDir), []);
});

// ---- 검토 3차(11-26): 관리 폴더 자체가 링크면 읽기(사본·picked.json)도 하지 않음 — 원본을 읽기 전에 까닭
test('관리 폴더가 링크: load가 그 폴더의 사본을 읽지 않고 · 그 폴더의 picked.json을 믿지 않고 · 원본도 읽기 전에 멈춤', async () => {
  const { src, root } = setup();
  const b = fs.readFileSync(src), h = sha(b);
  const realDir = path.join(root, 'real-samples'), linkDir = path.join(root, 'samples-link');
  const real = createSampleStore({ dir: () => realDir });
  assert.equal((await real.keep({ path: src, sha256: h, bytes: b })).status, 'kept'); // 진짜 폴더에 사본 + picked.json
  fs.symlinkSync(realDir, linkDir);
  let readSrc = 0;
  const fsSpy = { ...fsp, open: (p, f) => { if (p === src) readSrc++; return fsp.open(p, f); } };
  const viaLink = createSampleStore({ dir: () => linkDir, fs: fsSpy });
  const c = await viaLink.load({ sha256: h });
  assert.notEqual(c.status, 'ok'); assert.match(c.why, /관리 폴더가 링크/);
  const s = await viaLink.load({ sha256: h, path: src }); // picked.json에 있는 경로라도
  assert.notEqual(s.status, 'ok'); assert.match(s.why, /관리 폴더가 링크/); assert.equal(readSrc, 0, '원본을 열지 않음');
});

// ---- 검토 4차(11-26): 폴더 검사와 읽기 사이 관리 폴더 바꿔치기
function swapSetup() {
  const { src, root } = setup();
  const b = fs.readFileSync(src), h = sha(b);
  const samples = path.join(root, 'samples'), aside = path.join(root, 'samples-real'), fake = path.join(root, 'fake');
  const secret = path.join(root, 'secret.wav'); fs.writeFileSync(secret, b); // 지문은 같지만 사람이 고른 적 없는 파일
  fs.mkdirSync(fake); fs.writeFileSync(path.join(fake, 'picked.json'), JSON.stringify({ [h]: [secret] })); fs.writeFileSync(path.join(fake, `${h}.wav`), b)
  // 검사(lstat) 다음, 관리 파일을 열기 직전에 samples를 옆으로 옮기고 fake를 가리키는 링크로 바꿈
  let armed = null, opened = [];
  const swap = (p) => { if (!armed || path.basename(String(p)) !== armed) return; armed = null; fs.renameSync(samples, aside); fs.symlinkSync(fake, samples); };
  const inside = (p) => String(p).startsWith(samples + path.sep);
  const fsHook = { ...fsp, lstat: (p) => { if (inside(p)) swap(p); return fsp.lstat(p); }, open: (p, f) => { if (inside(p)) swap(p); opened.push(String(p)); return fsp.open(p, f); } }; // 폴더 검사(lstat(samples)) 다음 첫 관리 파일 손댐에서 바꿈
  const store = createSampleStore({ dir: () => samples, fs: fsHook });
  return { src, b, h, samples, fake, secret, store, arm: (name) => { armed = name; }, opened: () => opened };
}

test('사본을 지운 뒤 picked.json으로 넘어가는 길: 관리 폴더가 (이미) 링크면 그 목록을 믿지 않고 원본을 열지 않음', async () => {
  const { src, root } = setup();
  const b = fs.readFileSync(src), h = sha(b);
  const realDir = path.join(root, 'real-samples'), linkDir = path.join(root, 'samples-link');
  await createSampleStore({ dir: () => realDir }).keep({ path: src, sha256: h, bytes: b });
  fs.rmSync(path.join(realDir, `${h}.wav`)); // 사본 없음 → picked.json으로 넘어가는 길
  fs.symlinkSync(realDir, linkDir);
  let opened = 0; const viaLink = createSampleStore({ dir: () => linkDir, fs: { ...fsp, open: (p, f) => { opened++; return fsp.open(p, f); } } });
  const r = await viaLink.load({ sha256: h, path: src });
  assert.notEqual(r.status, 'ok'); assert.match(r.why, /관리 폴더가 링크/); assert.equal(opened, 0);
});

test('폴더 검사 직후 관리 폴더를 링크로 바꿔치기(사본 읽기): 바뀐 폴더의 사본을 쓰지 않음', async () => {
  const s = swapSetup();
  await s.store.keep({ sha256: s.h, bytes: s.b }); // 진짜 사본(경로 없이)
  s.arm(`${s.h}.wav`);
  const r = await s.store.load({ sha256: s.h });
  assert.notEqual(r.status, 'ok', '링크 너머 폴더의 사본으로 성공하면 안 됨');
  assert.match(r.why, /관리 폴더가 (바뀌었|링크)/);
});

test('폴더 검사 직후 관리 폴더를 링크로 바꿔치기(picked.json): 바뀐 폴더의 허용 목록을 믿지 않고 그 경로를 열지 않음', async () => {
  const s = swapSetup();
  fs.mkdirSync(s.samples, { recursive: true }); // 사본도 목록도 없는 진짜 폴더
  fs.rmSync(path.join(s.fake, `${s.h}.wav`)); // 바뀐 폴더에도 사본 없음 → picked.json으로 넘어가는 길
  s.arm('picked.json');
  const r = await s.store.load({ sha256: s.h, path: s.secret });
  assert.notEqual(r.status, 'ok');
  assert.ok(!s.opened().includes(s.secret), '고른 적 없는 원본을 열지 않음');
});

test('D3 M3 drop: 사본·.broken·고른 경로 기억을 지우고 지운 표에 남김 → 사본이 있든 원래 경로가 있든 load는 되살리지 않음(dropped) · 다시 가져오면(keep) 되살아남', async () => {
  const { src, dir, store } = setup();
  const b = fs.readFileSync(src), h = sha(b);
  await store.keep({ path: src, sha256: h, bytes: b }); fs.writeFileSync(path.join(dir, `${h}.wav.broken`), 'x')
  assert.deepEqual(await store.drop({ sha256: h }), { status: 'dropped', removed: 2 });
  assert.deepEqual(wavs(dir), []); assert.ok(!fs.existsSync(path.join(dir, `${h}.wav.broken`)));
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir, 'picked.json'), 'utf8')), {});
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir, 'dropped.json'), 'utf8')), [h]);
  assert.equal((await store.load({ sha256: h, path: src })).status, 'dropped') // 옛 판이 원래 경로를 적고 있어도
  fs.writeFileSync(path.join(dir, `${h}.wav`), b) // 누가 사본을 다시 놓아도(백업 되돌림 등)
  assert.equal((await store.load({ sha256: h })).status, 'dropped')
  assert.ok(fs.existsSync(src)) // 사람의 원본 파일은 건드리지 않음
  assert.equal((await store.keep({ sha256: h, bytes: b })).status, 'kept'); assert.equal((await store.load({ sha256: h })).status, 'ok')
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir, 'dropped.json'), 'utf8')), [])
  assert.equal((await store.drop({ sha256: '../x' })).status, 'rejected')
  assert.deepEqual(await store.drop({ sha256: '1'.repeat(64) }), { status: 'dropped', removed: 0 }) // 없는 것도 표에는 남김(되살림 막기)
});

test('D3 P3 메모: 지운 표(dropped.json)가 깨졌으면 빈 표로 보지 않음 — load는 사본이 있어도 멈춤(이유 보임) · 지우기·다시 가져오기도 표를 덮어쓰지 않고 멈춤', async () => {
  const { src, dir, store } = setup();
  const b = fs.readFileSync(src), h = sha(b);
  await store.keep({ path: src, sha256: h, bytes: b });
  assert.equal((await store.drop({ sha256: h })).status, 'dropped');
  fs.writeFileSync(path.join(dir, `${h}.wav`), b); // 사본이 다시 놓여 있어도
  for (const bad of ['{', '{"a":1}', '']) {
    fs.writeFileSync(path.join(dir, 'dropped.json'), bad);
    const r = await store.load({ sha256: h });
    assert.equal(r.status, 'error', `깨진 표 ${JSON.stringify(bad)}`); assert.match(r.why, /dropped\.json/);
    assert.notEqual((await store.drop({ sha256: '3'.repeat(64) })).status, 'dropped');
    assert.notEqual((await store.keep({ sha256: h, bytes: b })).status, 'kept'); // 다시 가져오기도 표를 못 고치니 멈춤(되살아나지 않음)
    assert.equal((await store.load({ sha256: h })).status, 'error');
    assert.equal(fs.readFileSync(path.join(dir, 'dropped.json'), 'utf8'), bad, '표를 덮어쓰지 않음');
  }
  fs.rmSync(path.join(dir, 'dropped.json'));
  assert.equal((await store.load({ sha256: h })).status, 'ok'); // 표가 없을 때만 빈 표
});

test('D3 검토 2차: 지운 표를 읽다 ENOENT 아닌 오류(EIO)면 빈 표로 보지 않음 — 사본이 있어도 멈춤', async () => {
  let eio = false;
  const fsHook = { ...require('node:fs/promises'), lstat: (p) => { if (eio && String(p).endsWith('dropped.json')) { const e = new Error('EIO'); e.code = 'EIO'; return Promise.reject(e); } return require('node:fs/promises').lstat(p); } };
  const { src, dir, store } = setup({ fs: fsHook });
  const b = fs.readFileSync(src), h = sha(b);
  await store.keep({ path: src, sha256: h, bytes: b });
  assert.equal((await store.drop({ sha256: h })).status, 'dropped');
  fs.writeFileSync(path.join(dir, `${h}.wav`), b);
  eio = true;
  const r = await store.load({ sha256: h });
  assert.equal(r.status, 'error'); assert.match(r.why, /dropped\.json/);
});

test('D3 M3 drop: 관리 폴더가 링크거나 사본 자리가 링크면 지우지 않음(따라가 남의 파일을 지우지 않게)', async () => {
  const { root, dir, store } = setup();
  const b = new Uint8Array([5, 6, 7]), h = sha(b)
  await store.keep({ sha256: h, bytes: b })
  const outside = path.join(root, 'outside.wav'); fs.writeFileSync(outside, 'keep me')
  fs.unlinkSync(path.join(dir, `${h}.wav`)); fs.symlinkSync(outside, path.join(dir, `${h}.wav`))
  assert.equal((await store.drop({ sha256: h })).status, 'error'); assert.equal(fs.readFileSync(outside, 'utf8'), 'keep me')
  const { root: r2, dir: d2, store: s2 } = setup(); fs.mkdirSync(path.dirname(d2), { recursive: true }); const real = path.join(r2, 'real'); fs.mkdirSync(real); fs.symlinkSync(real, d2)
  assert.equal((await s2.drop({ sha256: h })).status, 'error')
});

test('D3 M3 wireApp: drop도 같은 채널 · 믿는 화면만', async () => {
  const handlers = {}; let checked = 0
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cw-sample-wire-'))
  wireApp({ handle: (c, f) => { handlers[c] = f } }, () => { checked++ }, { getPath: () => root })
  assert.equal((await handlers['cw:sample']({}, { action: 'drop', sha256: '2'.repeat(64) })).status, 'dropped'); assert.equal(checked, 1)
});
