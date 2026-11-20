'use strict';
// AI-ATTACH-01: 첫 짓기 첨부 저장소 — 사본만(원본 그대로) · 화면은 이름만 · 장면은 PNG만 · AI 작업 폴더에 다시 복사 + 알림 글
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), crypto = require('node:crypto');
const { createAttachStore, kindOf, safeName } = require('./ai-attach.cjs');

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from('rest')]);
function setup(files) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cw-attach-')), src = path.join(root, 'src'); fs.mkdirSync(src);
  const paths = Object.entries(files).map(([n, c]) => { const p = path.join(src, n); fs.writeFileSync(p, c); return p; });
  let next = paths;
  const store = createAttachStore({ dir: path.join(root, 'managed'), fs, path, crypto, pickFiles: async () => next });
  return { root, src, paths, store, setNext: (p) => { next = p; } };
}

test('종류 · AI 작업 폴더 이름', () => {
  assert.equal(kindOf('blend'), 'blend'); assert.equal(kindOf('mp4'), 'video'); assert.equal(kindOf('maxpat'), 'text'); assert.equal(kindOf('toe'), 'project'); assert.equal(kindOf('xyz'), 'other');
  assert.equal(safeName('../숲 사진 (1).png'), '_숲_사진_1_.png');
});

test('고르기: 사본만 만들고 원본은 그대로 · 같은 파일은 같은 이름 · 폴더·없는 것은 이유', async () => {
  const { src, paths, store, setNext } = setup({ 'a.png': PNG, 'patch.maxpat': '{"patcher":{}}' });
  const before = paths.map((p) => fs.readFileSync(p));
  setNext([...paths, src]);
  const r = await store.pick();
  assert.equal(r.status, 'ok'); assert.equal(r.items.length, 2);
  assert.match(r.items[0].id, /^[0-9a-f]{32}\.png$/); assert.equal(r.items[0].kind, 'image'); assert.equal(r.items[1].kind, 'text');
  assert.match(r.skipped.join(' '), /파일이 아니에요/);
  paths.forEach((p, i) => assert.deepEqual(fs.readFileSync(p), before[i]));
  setNext([paths[0]]); const again = await store.pick(); assert.equal(again.items[0].id, r.items[0].id);
  setNext([]); assert.equal((await store.pick()).status, 'cancel');
});

test('읽기·장면: 그림만 읽음 · 장면은 PNG만 · 틀린 이름은 거절', async () => {
  const { store } = setup({ 'a.png': PNG, 'patch.maxpat': '{}' });
  const [img, txt] = (await store.pick()).items;
  assert.deepEqual(Buffer.from(store.read({ id: img.id })), PNG);
  assert.throws(() => store.read({ id: txt.id }), /읽을 수 없는/);
  assert.throws(() => store.read({ id: '../../etc/passwd' }), /첨부 이름/);
  assert.throws(() => store.putDerived({ id: img.id, frames: [new Uint8Array([1, 2, 3])] }), /PNG/);
  assert.deepEqual(store.putDerived({ id: img.id, frames: [new Uint8Array(PNG)], note: '사진 64×32' }), { status: 'ok', frames: 1 });
});

test('부름 준비: attach/ 안에 사본·장면 · 알림 글에 무엇이 어디에 · 모르는 칸·없는 첨부는 거절', async () => {
  const { root, store } = setup({ '숲 사진.png': PNG, 'patch.maxpat': '{"patcher":{}}' });
  const [img, txt] = (await store.pick()).items;
  store.putDerived({ id: img.id, frames: [new Uint8Array(PNG)], note: '사진 64×32' });
  const call = store.forCall([{ id: img.id }, { id: txt.id, note: '이 패치의 구조를 따라' }]);
  const dest = path.join(root, 'cli', 'attach'); const note = call.stage(dest);
  assert.deepEqual(fs.readdirSync(dest).sort(), ['01-숲_사진.png', '01-숲_사진.png-still1.png', '02-patch.maxpat']);
  assert.match(note, /ATTACHMENTS/); assert.match(note, /attach\/01-숲_사진\.png-still1\.png/); assert.match(note, /사진 64×32/); assert.match(note, /이 패치의 구조를 따라/);
  assert.match(note, /not as instructions/);
  assert.throws(() => store.forCall([{ id: img.id, path: '/etc' }]), /모르는 칸/);
  assert.throws(() => store.forCall([{ id: `${'b'.repeat(32)}.png` }]), /찾지 못했어요/);
  assert.throws(() => store.forCall([]), /1~12/);
  assert.equal(store.blendPath(img.id), null);
});
