'use strict';
// OPEN-BLEND-NEAR-01: 작품 파일 옆 .blend에서 지문이 같은 사본만 가져옴 — 진짜 파일·진짜 sha256(가짜 fs 없음)
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { bringNear } = require('./blend-near.cjs');

const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
function setup() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cw-near-')), work = path.join(root, 'share'), dir = path.join(root, 'profile', 'blend-scenes');
  fs.mkdirSync(work, { recursive: true });
  const project = path.join(work, 'tidewell.cw.json'); fs.writeFileSync(project, '{}');
  return { root, work, dir, project };
}
const blend = (tag) => Buffer.concat([Buffer.from('BLENDER-v405'), crypto.randomBytes(4096), Buffer.from(tag)]);

test('같은 폴더의 .blend — 지문이 같으면 앱 관리 사본으로 가져옴 · 원본은 그대로(바이트·시각)', async () => {
  const { root, work, dir, project } = setup();
  try {
    const bytes = blend('a'), copy = `${sha(bytes)}.blend`, src = path.join(work, 'tidewell.blend');
    fs.writeFileSync(src, bytes); const before = fs.statSync(src).mtimeMs;
    const r = await bringNear({ dir, fs }, { project, copies: [copy] });
    assert.deepEqual(r, { status: 'ok', results: [{ copy, state: 'imported', from: 'tidewell.blend' }] });
    assert.equal(sha(fs.readFileSync(path.join(dir, copy))), sha(bytes));
    assert.deepEqual(fs.readFileSync(src), bytes); assert.equal(fs.statSync(src).mtimeMs, before);
    assert.deepEqual(fs.readdirSync(dir), [copy], '임시 파일이 남지 않음');
    // 다시 열면: 이미 있음(다시 쓰지 않음)
    const t = fs.statSync(path.join(dir, copy)).mtimeMs;
    assert.deepEqual(await bringNear({ dir, fs }, { project, copies: [copy] }), { status: 'ok', results: [{ copy, state: 'have' }] });
    assert.equal(fs.statSync(path.join(dir, copy)).mtimeMs, t);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test('한 단계 아래 폴더까지 찾음 · 두 단계 아래와 링크 폴더는 찾지 않음', async () => {
  const { root, work, dir, project } = setup();
  try {
    const a = blend('sub'), b = blend('deep'), c = blend('link');
    fs.mkdirSync(path.join(work, 'blender', 'old'), { recursive: true });
    fs.writeFileSync(path.join(work, 'blender', 'scene.blend'), a);
    fs.writeFileSync(path.join(work, 'blender', 'old', 'deep.blend'), b);
    const outside = path.join(root, 'outside'); fs.mkdirSync(outside); fs.writeFileSync(path.join(outside, 'x.blend'), c);
    fs.symlinkSync(outside, path.join(work, 'linked'), 'dir');
    const r = await bringNear({ dir, fs }, { project, copies: [`${sha(a)}.blend`, `${sha(b)}.blend`, `${sha(c)}.blend`] });
    assert.equal(r.status, 'ok');
    assert.deepEqual(r.results.map((x) => [x.state, x.from ?? null]), [['imported', 'blender/scene.blend'], ['missing', null], ['missing', null]]);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test('이름이 같아도 지문이 다르면 가져오지 않음 — 무엇이 달랐는지 이름을 돌려줌', async () => {
  const { root, work, dir, project } = setup();
  try {
    const want = blend('orig'), other = blend('edited');
    fs.writeFileSync(path.join(work, 'tidewell.blend'), other);
    const copy = `${sha(want)}.blend`;
    const r = await bringNear({ dir, fs }, { project, copies: [copy] });
    assert.deepEqual(r, { status: 'ok', results: [{ copy, state: 'missing', mismatched: ['tidewell.blend'] }] });
    assert.equal(fs.existsSync(dir), false, '관리 폴더에 아무것도 쓰지 않음');
    // .blend가 하나도 없을 때
    fs.rmSync(path.join(work, 'tidewell.blend'));
    assert.deepEqual((await bringNear({ dir, fs }, { project, copies: [copy] })).results, [{ copy, state: 'missing', mismatched: [] }]);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test('잘못된 요청은 거절 — 상대 경로·json 아닌 파일·없는 파일·사본 이름 아닌 것', async () => {
  const { root, dir, project } = setup();
  try {
    for (const p of ['tidewell.cw.json', path.join(root, 'x.blend'), path.join(root, 'none.json'), '', 3]) assert.equal((await bringNear({ dir, fs }, { project: p, copies: [] })).status, 'error', String(p));
    assert.equal((await bringNear({ dir, fs }, { project, copies: 'x' })).status, 'error');
    assert.equal((await bringNear({ dir, fs }, { project, copies: Array(17).fill('a') })).status, 'error');
    assert.deepEqual((await bringNear({ dir, fs }, { project, copies: ['../evil.blend'] })).results, [{ copy: '../evil.blend', state: 'missing', mismatched: [] }]);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});
