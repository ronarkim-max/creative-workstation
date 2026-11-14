'use strict';
// LIB-STORE-Q 파일 저장소: 중복 제거 · 원자적 쓰기 · 망가진 목록은 지우지 않음 · 큰 목록 · 다시 읽으면 같은 글.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createLibraryStore } = require('./library-store.cjs');

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'cw-lib-'));
const item = (id, projectJson) => ({ id, kind: 'capture', name: id, record: { t: [0, 1], projectJson } });
const lib = (items) => ({ version: 1, items, externals: [] });

test('처음엔 비어 있음(null) · 쓰고 다시 읽으면 같은 글 · 같은 작품 JSON은 blob 하나', () => {
  const dir = tmp(), s = createLibraryStore(dir)
  assert.deepEqual(s.read(), { json: null })
  const doc = JSON.stringify({ schemaVersion: 3, big: 'x'.repeat(5000) })
  const state = lib([item('a', doc), item('b', doc), item('c', '{"other":1}')])
  const w = s.write(JSON.stringify(state))
  assert.equal(w.ok, true); assert.equal(w.newBlobs, 2)
  assert.equal(fs.readdirSync(path.join(dir, 'blobs')).length, 2)
  assert.ok(fs.statSync(path.join(dir, 'library.json')).size < 1000, '목록에는 작품 JSON이 다시 들어가지 않음')
  assert.equal(createLibraryStore(dir).read().json, JSON.stringify(state))
  assert.equal(s.write(JSON.stringify(state)).newBlobs, 0) // 같은 내용은 다시 안 씀
});

test('목록에서 빠진 항목의 blob은 지우지 않음 · blob이 없어지면 그 항목은 빈 작품 + missing 목록(몰래 버리지 않음)', () => {
  const dir = tmp(), s = createLibraryStore(dir)
  s.write(JSON.stringify(lib([item('a', '{"a":1}'), item('b', '{"b":2}')])))
  s.write(JSON.stringify(lib([item('a', '{"a":1}')])))
  assert.equal(fs.readdirSync(path.join(dir, 'blobs')).length, 2)
  for (const f of fs.readdirSync(path.join(dir, 'blobs'))) fs.unlinkSync(path.join(dir, 'blobs', f))
  const r = s.read()
  assert.equal(r.missing.length, 1); assert.equal(JSON.parse(r.json).items[0].record.projectJson, '')
});

test('망가진 library.json은 오류로 알리고 그대로 둠 · 잘못된 글·다른 형식·64MB 넘음은 쓰지 않음', () => {
  const dir = tmp(), s = createLibraryStore(dir)
  fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, 'library.json'), '{broken')
  assert.match(s.read().error, /읽을 수 없어요/)
  assert.equal(fs.readFileSync(path.join(dir, 'library.json'), 'utf8'), '{broken')
  assert.equal(s.write('nope').ok, false); assert.equal(s.write('{"version":2}').ok, false); assert.equal(s.write('x'.repeat(64 * 1024 * 1024 + 1)).ok, false)
});

test('쓰는 중 꺼짐 흉내: 임시 파일만 남고 원래 목록은 그대로(이름 바꾸기 전 단계에서 멈춤)', () => {
  const dir = tmp(), s = createLibraryStore(dir)
  s.write(JSON.stringify(lib([item('a', '{"a":1}')])))
  const before = fs.readFileSync(path.join(dir, 'library.json'), 'utf8')
  const rename = fs.renameSync
  fs.renameSync = () => { throw new Error('crash') }
  try { assert.throws(() => s.write(JSON.stringify(lib([item('z', '{"z":9}')])))) } finally { fs.renameSync = rename }
  assert.equal(fs.readFileSync(path.join(dir, 'library.json'), 'utf8'), before)
  assert.ok([dir, path.join(dir, 'blobs')].some((d) => fs.readdirSync(d).some((f) => f.endsWith('.tmp'))))
});

test('2000개 항목(작품은 20가지): 쓰고 읽기 · blob 20개', () => {
  const dir = tmp(), s = createLibraryStore(dir)
  const items = Array.from({ length: 2000 }, (_, i) => item(`i${i}`, JSON.stringify({ doc: i % 20, pad: 'p'.repeat(2000) })))
  assert.equal(s.write(JSON.stringify(lib(items))).ok, true)
  assert.equal(fs.readdirSync(path.join(dir, 'blobs')).length, 20)
  assert.equal(JSON.parse(s.read().json).items.length, 2000)
});
