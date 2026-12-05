// V1-SETUP-02: 다른 PC(PATH에 uv 없음)에서도 허브가 뜨는 길 — 서버 .venv Python 우선, 설치 키트의 uv, PATH 앞에 uv 폴더. 등급: unit(가짜 폴더).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cw-hublaunch-'));
const tools = path.join(root, '_tools'), server = path.join(root, 'blender-lab-server');
fs.mkdirSync(tools, { recursive: true }); fs.mkdirSync(server, { recursive: true });
delete process.env.CW_UV; process.env.CW_MCP_TOOLS_DIR = tools; process.env.PATH = '';
const hub = require('./mcp-hub.cjs');
const win = process.platform === 'win32';
const uvKit = path.join(tools, win ? 'uv.exe' : 'uv');
const py = path.join(server, '.venv', win ? 'Scripts' : 'bin', win ? 'python.exe' : 'python');

test('nothing installed → null (honest reason upstream), never a bare "uv"', () => {
  assert.equal(hub.findUv(), null);
  assert.equal(hub.hubCommand(server, 'hub.py'), null);
});
test('kit uv only → uv run, and the uv folder goes first on PATH for child servers', () => {
  fs.writeFileSync(uvKit, '');
  assert.equal(hub.findUv(), uvKit);
  const r = hub.hubCommand(server, 'hub.py');
  assert.equal(r.cmd, uvKit);
  assert.deepEqual(r.args, ['run', '--directory', server, 'python', 'hub.py']);
  const k = Object.keys(r.env).find((x) => x.toUpperCase() === 'PATH');
  assert.ok(r.env[k].startsWith(tools + path.delimiter));
  assert.equal(r.env.CW_UV, uvKit); assert.equal(r.env.PYTHONUTF8, '1');
});
test('offline venv present → runs its Python directly (no uv run = no network re-resolve)', () => {
  fs.mkdirSync(path.dirname(py), { recursive: true }); fs.writeFileSync(py, '');
  const r = hub.hubCommand(server, 'hub.py');
  assert.equal(r.cmd, py); assert.deepEqual(r.args, ['hub.py']);
});
test('CW_UV still wins over the kit', () => {
  process.env.CW_UV = '/x/uv';
  try { assert.equal(hub.findUv(), '/x/uv'); } finally { delete process.env.CW_UV; }
});
test('venv whose base Python is gone (pyvenv.cfg home missing) → falls back to uv run', () => {
  fs.writeFileSync(path.join(server, '.venv', 'pyvenv.cfg'), `home = ${path.join(root, 'gone-python')}\n`);
  assert.equal(hub.hubCommand(server, 'hub.py').cmd, uvKit);
  fs.mkdirSync(path.join(root, 'gone-python'));
  assert.equal(hub.hubCommand(server, 'hub.py').cmd, py);
});
