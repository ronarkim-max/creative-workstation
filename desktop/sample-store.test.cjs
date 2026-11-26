'use strict';
// FX-05 샘플 앱 관리 사본(sample-store.cjs). 등급: unit(진짜 파일 · 진짜 fs).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), crypto = require('node:crypto');
const { createSampleStore, wireApp } = require('./sample-store.cjs');

const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
function setup() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cw-sample-store-'));
  const src = path.join(root, 'orig', '내 소리.wav'); fs.mkdirSync(path.dirname(src)); fs.writeFileSync(src, Buffer.from('RIFF-fake-wav-bytes'));
  const dir = path.join(root, 'userData', 'samples');
  return { root, src, dir, store: createSampleStore({ dir: () => dir }) };
}

test('keep: 원본은 읽기만 — 지문 이름 사본을 앱 데이터에 · 같은 지문은 다시 쓰지 않음', async () => {
  const { src, dir, store } = setup();
  const b = fs.readFileSync(src), h = sha(b), mtime = fs.statSync(src).mtimeMs;
  assert.deepEqual(await store.keep({ path: src, sha256: h }), { status: 'kept', sha256: h, bytes: b.length, path: src });
  assert.deepEqual(fs.readFileSync(path.join(dir, `${h}.wav`)), b);
  assert.deepEqual(fs.readFileSync(src), b); assert.equal(fs.statSync(src).mtimeMs, mtime);
  const m1 = fs.statSync(path.join(dir, `${h}.wav`)).mtimeMs; await store.keep({ path: src, sha256: h });
  assert.equal(fs.statSync(path.join(dir, `${h}.wav`)).mtimeMs, m1); assert.deepEqual(fs.readdirSync(dir), [`${h}.wav`]);
});

test('keep: 경로가 없으면 바이트로(지문 확인) · 지문이 다르면 쓰지 않음 · 틀린 입력은 거절', async () => {
  const { dir, store } = setup();
  const b = new Uint8Array([1, 2, 3, 4]), h = sha(b);
  assert.equal((await store.keep({ sha256: h, bytes: b })).status, 'kept');
  assert.deepEqual([...fs.readFileSync(path.join(dir, `${h}.wav`))], [1, 2, 3, 4]);
  assert.equal((await store.keep({ sha256: '0'.repeat(64), bytes: b })).status, 'changed');
  assert.equal((await store.keep({ sha256: 'x', bytes: b })).status, 'rejected');
  assert.equal((await store.keep({ sha256: h })).status, 'rejected');
  assert.equal((await store.keep({ sha256: h, path: 'relative.wav', bytes: b })).status, 'kept'); // 상대 경로는 무시하고 바이트로
});

test('load: 사본 → 없으면 원래 경로(지문 확인 뒤 다시 들임) → 둘 다 없으면 missing · 바뀐 원본은 changed', async () => {
  const { src, dir, store } = setup();
  const b = fs.readFileSync(src), h = sha(b);
  assert.equal((await store.load({ sha256: h, path: src })).from, 'source'); // 사본 없음 → 원본에서
  assert.ok(fs.existsSync(path.join(dir, `${h}.wav`)), '원래 경로에서 들이며 사본도 다시 만듦');
  const c = await store.load({ sha256: h }); assert.equal(c.status, 'ok'); assert.equal(c.from, 'copy'); assert.deepEqual(Buffer.from(c.bytes), b);
  fs.rmSync(path.join(dir, `${h}.wav`)); fs.writeFileSync(src, Buffer.concat([b, Buffer.from([0])]));
  const ch = await store.load({ sha256: h, path: src }); assert.equal(ch.status, 'changed'); assert.ok(!fs.existsSync(path.join(dir, `${h}.wav`)));
  fs.rmSync(src);
  assert.equal((await store.load({ sha256: h, path: src })).status, 'missing');
  assert.equal((await store.load({ sha256: h })).status, 'missing');
  assert.equal((await store.load({ sha256: h, path: '/etc/passwd' })).status, 'missing', '.wav가 아닌 경로는 읽지 않음');
});

test('load: 깨진 사본은 지우지 않고 .broken으로 옆에 두고 원래 경로에서 다시', async () => {
  const { src, dir, store } = setup();
  const b = fs.readFileSync(src), h = sha(b);
  fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, `${h}.wav`), 'broken');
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
});
