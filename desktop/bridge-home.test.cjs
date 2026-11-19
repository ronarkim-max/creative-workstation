'use strict';
// CW-BRIDGE-HOME: 앱이 켜질 때 TD 다리 파일을 고정 자리에 채움 — 복사·갱신·지문·사람이 고친 파일은 덮지 않음·링크 안 따라감
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { syncBridgeHome, TD_FILES, TD_PASTE_LINE, MANIFEST } = require('./bridge-home.cjs');

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'cw-bridge-'));
function src(files) { const d = tmp(); for (const [n, t] of Object.entries(files)) fs.writeFileSync(path.join(d, n), t); return d; }

test('처음: 다 씀 · 다시: same · 새 판: 우리가 쓴 것만 갱신', () => {
  const dest = path.join(tmp(), 'bridge');
  const a = src(Object.fromEntries(TD_FILES.map((n) => [n, `v1 ${n}`])));
  const r1 = syncBridgeHome({ srcDir: a, dest });
  for (const n of TD_FILES) { assert.equal(r1.files[n], 'wrote'); assert.equal(fs.readFileSync(path.join(dest, n), 'utf8'), `v1 ${n}`); }
  assert.ok(fs.existsSync(path.join(dest, MANIFEST)));
  const r2 = syncBridgeHome({ srcDir: a, dest });
  for (const n of TD_FILES) assert.equal(r2.files[n], 'same');
  const b = src(Object.fromEntries(TD_FILES.map((n) => [n, `v2 ${n}`])));
  const r3 = syncBridgeHome({ srcDir: b, dest });
  for (const n of TD_FILES) { assert.equal(r3.files[n], 'wrote'); assert.equal(fs.readFileSync(path.join(dest, n), 'utf8'), `v2 ${n}`); }
});

test('사람이 고친 파일은 덮지 않고 옆에 .new · 소스 없는 파일은 missing-source', () => {
  const dest = path.join(tmp(), 'bridge');
  const a = src({ 'td_pick.py': 'v1' });
  syncBridgeHome({ srcDir: a, dest, files: ['td_pick.py', 'nope.py'] });
  fs.writeFileSync(path.join(dest, 'td_pick.py'), 'person edit');
  const b = src({ 'td_pick.py': 'v2' });
  const r = syncBridgeHome({ srcDir: b, dest, files: ['td_pick.py', 'nope.py'] });
  assert.equal(r.files['td_pick.py'], 'kept-edited');
  assert.equal(fs.readFileSync(path.join(dest, 'td_pick.py'), 'utf8'), 'person edit');
  assert.equal(fs.readFileSync(path.join(dest, 'td_pick.py.new'), 'utf8'), 'v2');
  assert.equal(r.files['nope.py'], 'missing-source');
});

test('기록이 없는데 이미 다른 파일이 있으면(누가 둔 것) 덮지 않음 · 링크는 따라가지 않음', () => {
  const dest = path.join(tmp(), 'bridge'); fs.mkdirSync(dest, { recursive: true });
  fs.writeFileSync(path.join(dest, 'td_pick.py'), 'someone else');
  const outside = path.join(tmp(), 'outside.py'); fs.writeFileSync(outside, 'keep me');
  fs.symlinkSync(outside, path.join(dest, 'touchdesigner_setup.py'));
  const a = src({ 'td_pick.py': 'v1', 'touchdesigner_setup.py': 'v1' });
  const r = syncBridgeHome({ srcDir: a, dest, files: ['td_pick.py', 'touchdesigner_setup.py'] });
  assert.equal(r.files['td_pick.py'], 'kept-edited');
  assert.equal(r.files['touchdesigner_setup.py'], 'skipped-link');
  assert.equal(fs.readFileSync(outside, 'utf8'), 'keep me');
});

test('붙여 넣는 줄은 하나 — 앱 화면·BUILD-INFO와 같은 글 · 비밀 값 없음', () => {
  const ts = fs.readFileSync(path.join(__dirname, '..', 'app', 'src', 'app', 'td-paste-line.ts'), 'utf8');
  assert.ok(ts.includes(JSON.stringify(TD_PASTE_LINE)), '앱 화면의 줄이 같음');
  const pkg = fs.readFileSync(path.join(__dirname, '..', 'tools', 'package-windows.sh'), 'utf8');
  assert.ok(pkg.includes(TD_PASTE_LINE), 'BUILD-INFO의 TD 줄이 같음');
  assert.doesNotMatch(TD_PASTE_LINE, /token/i);
  for (const n of TD_FILES) assert.ok(fs.existsSync(path.join(__dirname, '..', 'integrations', n)), `${n}이 저장소에 있음`);
});
