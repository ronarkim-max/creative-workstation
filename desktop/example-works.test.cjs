'use strict';
// LIB-PROJECTS-01: 앱에 든 예시 작품 — 목록 5개 · 열기 = 글 + 장면 사본을 예시 폴더의 같은 지문 .blend에서(원본은 그대로) · 모르는 id 거절.
// 등급: 진짜 저장소 integrations/artworks + 진짜 fs(임시 관리 폴더).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { createExampleWorks, wireMain } = require('./example-works.cjs');

const root = path.join(__dirname, '..', 'integrations', 'artworks');
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');

test('LIB-PROJECTS-01 목록: 예시 작품 5개(이름·한 줄 설명 · 경로는 안 줌)', () => {
  const w = createExampleWorks({ root, blendDir: os.tmpdir(), fs });
  const r = w.list();
  assert.equal(r.status, 'ok');
  assert.deepEqual(r.items.map((x) => x.id), ['demo-01', 'demo-02', 'demo-03', 'demo-04', 'demo-05']);
  for (const x of r.items) { assert.ok(x.name && x.about); assert.doesNotMatch(JSON.stringify(x), /artworks|[\\/]project[\\/]/); }
});

test('LIB-PROJECTS-01 열기: 작품 글 + 빈 관리 폴더에 그 작품의 장면 사본을 예시 폴더 .blend에서(지문 같음) · 원본 그대로 · 두 번째는 have', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cw-ex-'));
  try {
    const w = createExampleWorks({ root, blendDir: dir, fs });
    const blend = path.join(root, 'demo-01', 'blender', 'demo-01.blend'), before = sha(blend);
    const r = await w.open('demo-01');
    assert.equal(r.status, 'ok'); assert.equal(r.name, 'demo-01.cw.json');
    assert.equal(JSON.parse(r.text).name, JSON.parse(fs.readFileSync(path.join(root, 'demo-01', 'project', 'demo-01.cw.json'), 'utf8')).name);
    assert.equal(r.near.status, 'ok');
    assert.deepEqual(r.near.results.map((x) => [x.state, x.from]), [['imported', 'blender/demo-01.blend']]);
    assert.equal(sha(path.join(dir, `${before}.blend`)), before, '관리 사본 = 같은 지문');
    assert.equal(sha(blend), before, '예시 원본 그대로');
    assert.deepEqual((await w.open('demo-01')).near.results.map((x) => x.state), ['have']);
    const r3 = await w.open('demo-03'); assert.equal(r3.status, 'ok'); assert.equal(r3.near, null, 'Blender 장면 없는 작품');
    assert.deepEqual(await w.open('../secret'), { status: 'error', why: '모르는 예시 작품' });
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('LIB-PROJECTS-01 IPC: 믿는 화면에서만 · 채널 둘', async () => {
  const h = {}, checked = [];
  wireMain({ ipcMain: { handle: (ch, f) => { h[ch] = f; } }, assertTrustedFrame: (e) => checked.push(e), fs, root: () => root, blendDir: () => os.tmpdir() });
  assert.deepEqual(Object.keys(h).sort(), ['cw:example-list', 'cw:example-open']);
  assert.equal((await h['cw:example-list']('E')).items.length, 5);
  assert.deepEqual(checked, ['E']);
});
