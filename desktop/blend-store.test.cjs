'use strict';
// BLEND-EMBED-01(#112) 합침 — 앱 관리 폴더(가져오기 사본·경로 지킴·렌더 그림). 등급: unit(진짜 파일 · 가짜 사이드카 관리자).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), crypto = require('node:crypto');
const { createBlendStore } = require('./blend-store.cjs');

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
function setup({ pick, kind = 'embedded', ping = true } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cw-blend-store-'));
  const src = path.join(root, 'orig', '나무 scene.blend'); fs.mkdirSync(path.dirname(src)); fs.writeFileSync(src, 'BLENDER-fake-bytes');
  const seen = [];
  const car = {
    status: () => ({ kind, state: kind === 'none' ? 'missing' : 'ready', detail: kind === 'none' ? '내장 Blender 없음' : '', blenderVersion: '5.3.0' }),
    request: async (req) => { seen.push(req); if (req.type === 'ping') return ping ? { id: 1, gen: req.gen, ok: true, type: 'done' } : { id: 1, gen: req.gen, ok: false, code: 'blender-error', error: '안 켜짐' }; if (req.type === 'render') { fs.writeFileSync(req.out, PNG); return { id: req.id, gen: req.gen, ok: true, type: 'rendered', out: req.out, ms: 7 }; } return { id: req.id, gen: req.gen, ok: true, type: 'done' }; },
  };
  const dir = path.join(root, 'userData', 'blend-scenes');
  const store = createBlendStore({ dir, fs, car, pickFile: async () => (pick === undefined ? src : pick) });
  return { root, src, dir, seen, store };
}
const gen = { work: 'n', seq: 1 };

test('가져오기: 원본은 읽기만 — 지문 이름 사본을 관리 폴더에, 답은 이름(상대)만', async () => {
  const { src, dir, store } = setup();
  const before = fs.readFileSync(src), mtime = fs.statSync(src).mtimeMs;
  const r = await store.importScene();
  const sha = crypto.createHash('sha256').update(before).digest('hex');
  assert.deepEqual(r, { status: 'ok', copy: `${sha}.blend`, source: { name: '나무 scene.blend', sha256: sha }, blenderVersion: '5.3.0' });
  assert.deepEqual(fs.readFileSync(path.join(dir, r.copy)), before);
  assert.deepEqual(fs.readFileSync(src), before); assert.equal(fs.statSync(src).mtimeMs, mtime);
  // 같은 원본을 다시 가져오면 사본을 다시 쓰지 않음
  const m1 = fs.statSync(path.join(dir, r.copy)).mtimeMs; await store.importScene();
  assert.equal(fs.statSync(path.join(dir, r.copy)).mtimeMs, m1);
  assert.deepEqual(fs.readdirSync(dir), [r.copy]);
});

test('가져오기: 취소 · .blend 아님 · 내장 Blender 없음 · 못 켬은 정직하게', async () => {
  assert.deepEqual(await setup({ pick: null }).store.importScene(), { status: 'cancel' });
  const t = setup(); const txt = path.join(t.root, 'a.txt'); fs.writeFileSync(txt, 'x');
  assert.equal((await createBlendStore({ dir: t.dir, fs, car: { status: () => ({ kind: 'embedded' }), request: async () => ({ ok: true }) }, pickFile: async () => txt }).importScene()).status, 'error');
  const none = await setup({ kind: 'none' }).store.importScene();
  assert.deepEqual(none, { status: 'error', why: '내장 Blender 없음' });
  const dead = await setup({ ping: false }).store.importScene();
  assert.equal(dead.status, 'error'); assert.match(dead.why, /못 켰어요.*안 켜짐/);
});

test('요청: 화면은 이름만 — open/save/render를 관리 폴더 절대 경로로, 답의 그림은 다시 이름으로', async () => {
  const { dir, seen, store } = setup();
  await store.request({ id: 3, gen, type: 'open', path: 'abc.blend' });
  assert.equal(seen.at(-1).path, path.join(dir, 'abc.blend'));
  const r = await store.request({ id: 4, gen, type: 'render', out: 'render-n-1.png', width: 8, height: 8, samples: 1 });
  assert.equal(seen.at(-1).out, path.join(dir, 'renders', 'render-n-1.png'));
  assert.deepEqual(r, { id: 4, gen, ok: true, type: 'rendered', out: 'render-n-1.png', ms: 7 });
  assert.match(store.renderImage('render-n-1.png'), /^data:image\/png;base64,iVBOR/);
  const pass = { id: 5, gen, type: 'evaluate', measures: [] }; await store.request(pass); assert.deepEqual(seen.at(-1), pass);
});

test('신뢰 경계: 절대 경로 · .. · 폴더 구분 · 다른 확장자는 사이드카까지 가지 않는다', async () => {
  const { root, seen, store } = setup();
  const outside = path.join(root, 'orig', '나무 scene.blend');
  for (const bad of [outside, '../orig/x.blend', 'a/b.blend', 'a\\b.blend', '..blend', 'x.blend\0', 'x.txt', '', null, 7, {}]) {
    for (const type of ['open', 'save']) {
      const r = await store.request({ id: 9, gen, type, path: bad });
      assert.equal(r.ok, false, `${type} ${String(bad)}`); assert.equal(r.code, 'bad-request'); assert.deepEqual(r.gen, gen);
    }
  }
  for (const bad of [path.join(root, 'x.png'), '../x.png', 'renders/x.png', 'x.blend', null]) {
    assert.equal((await store.request({ id: 9, gen, type: 'render', out: bad, width: 8, height: 8 })).ok, false, String(bad));
    assert.equal(store.renderImage(bad), null);
  }
  assert.equal(seen.length, 0);
  assert.equal((await store.request(null)).ok, false);
  // PNG가 아닌 내용은 그림으로 내보내지 않음
  fs.mkdirSync(path.join(store.dir, 'renders'), { recursive: true }); fs.writeFileSync(path.join(store.dir, 'renders', 'fake.png'), 'not a png at all');
  assert.equal(store.renderImage('fake.png'), null); assert.equal(store.renderImage('none.png'), null);
});
