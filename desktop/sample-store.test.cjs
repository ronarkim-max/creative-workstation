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
  assert.deepEqual(await store.keep({ path: src, sha256: h, bytes: b }), { status: 'kept', sha256: h, bytes: b.length, path: src });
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
