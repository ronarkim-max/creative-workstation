// PK-20 / FUSE-01: 퓨즈가 실제로 효과가 있는지 실행해서 보는 시도(tools/release/fuse-behavior.cjs)가 헛돌지 않는지.
// 가짜 Electron(자기 파일의 퓨즈 바이트를 읽어 Electron처럼 행동하는 작은 프로그램)으로: 시험용은 세 시도 모두 통함, 배포용은 모두 막힘,
// 기대를 바꾸면 실패, 아예 안 뜨는 exe는 '판단 못 함'(통과로 치지 않음).
// 실제 Electron 45.2.1 linux-x64가 있으면(CW_ELECTRON_LINUX_DIR=<공식 zip을 푼 폴더>) 그 바이너리로도 — 없으면 건너뜀.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const F = require('../tools/release/fuses.cjs');
const { runAll } = require('../tools/release/fuse-behavior.cjs');

const FUSES = path.join(__dirname, '..', 'tools', 'release', 'fuses.cjs');
const HELPER = `
const fs = require('fs'), http = require('http');
const [self, ...args] = process.argv.slice(2);
const st = require(${JSON.stringify(FUSES)}).readFuses(fs.readFileSync(self)).states;
const log = (p) => fs.appendFileSync(process.env.CW_BOOT_LOG, JSON.stringify({ phase: p }) + '\\n');
const m = (process.env.CW_FAKE_NO || '').match(/--require\\s+"?([^"]+)"?/);
// Node로 돌 때: NODE_OPTIONS는 퓨즈만 따짐(공식 문서)
if (process.env.CW_FAKE_RAN === '1' && st.RunAsNode === 'on') { if (m && st.EnableNodeOptionsEnvironmentVariable === 'on') require(m[1]); require(args[0]); process.exit(0); }
log('main-start');
// 앱으로 뜰 때: packaged 앱은 Electron이 NODE_OPTIONS를 원래 무시(공식 문서) — 진짜 묶음과 같게 기본은 packaged
if (m && st.EnableNodeOptionsEnvironmentVariable === 'on' && fs.existsSync(self + '.unpackaged')) require(m[1]);
const serve = (port, body) => http.createServer((q, r) => r.end(JSON.stringify(body))).listen(port, '127.0.0.1');
for (const a of args) {
  let x = a.match(/^--inspect=127\\.0\\.0\\.1:(\\d+)$/); if (x && st.EnableNodeCliInspectArguments === 'on') serve(+x[1], { Browser: 'node.js/fake' });
  x = a.match(/^--remote-debugging-port=(\\d+)$/); if (x) serve(+x[1], { Browser: 'Chrome/fake' });
}
setTimeout(() => log('did-finish-load'), 150);
setInterval(() => {}, 1000);
`;

/** 가짜 Electron: sh 머리(시스템 node가 NODE_OPTIONS를 먹지 않게 옮겨 담음) + 퓨즈 줄(주석 안) */
function fakeElectron(wire = '101100011', { neverStarts = false, unpackaged = false } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cw fake electron '));
  if (unpackaged) fs.writeFileSync(path.join(dir, 'electron.unpackaged'), '');
  fs.writeFileSync(path.join(dir, 'helper.cjs'), HELPER);
  const exe = path.join(dir, 'electron');
  const body = neverStarts
    ? ['#!/bin/sh', 'sleep 30', '']
    : ['#!/bin/sh', `exec env -u NODE_OPTIONS -u ELECTRON_RUN_AS_NODE CW_FAKE_NO="$NODE_OPTIONS" CW_FAKE_RAN="$ELECTRON_RUN_AS_NODE" ${JSON.stringify(process.execPath)} "$(dirname "$0")/helper.cjs" "$0" "$@"`, ''];
  fs.writeFileSync(exe, Buffer.concat([Buffer.from(body.join('\n')), Buffer.from('# '), F.SENTINEL, Buffer.from([1, wire.length]), Buffer.from(wire, 'ascii'), Buffer.from('\n')]), { mode: 0o755 });
  return exe;
}
const flipped = (exe) => { const b = fs.readFileSync(exe); fs.writeFileSync(exe, F.flip(b, F.RELEASE_V1).buf); return exe; };
const summary = (r) => Object.fromEntries(r.probes.map((p) => [p.probe, p.active]));

test('가짜 Electron: 시험용(기본 퓨즈)은 세 시도 모두 통함 · 배포용(퓨즈 끔)은 모두 막힘 · remote-debugging은 참고로만', { skip: process.platform === 'win32' }, async () => {
  const t = await runAll(fakeElectron(), { expect: 'test', timeout: 8000 });
  assert.equal(t.ok, true, JSON.stringify(t.probes, null, 1));
  assert.deepEqual(summary(t), { runAsNode: true, nodeOptions: true, nodeOptionsApp: false, inspect: true, remoteDebugging: true });
  const r = await runAll(flipped(fakeElectron()), { expect: 'release', timeout: 8000 });
  assert.equal(r.ok, true, JSON.stringify(r.probes, null, 1));
  assert.deepEqual(summary(r), { runAsNode: false, nodeOptions: false, nodeOptionsApp: false, inspect: false, remoteDebugging: true });
  // 배포용 runAsNode: Node로 돌지 않고 앱(main)이 대신 떴다는 증거가 있어야 '막힘'
  assert.equal(r.probes[0].evidence.startedAppInstead, true);
  for (const info of ['remoteDebugging', 'nodeOptionsApp']) assert.equal(r.probes.find((p) => p.probe === info).gate, false, info);
});

test('참고 시도 nodeOptionsApp: packaged가 아니면(exe 이름 electron) 퓨즈를 가른다 — packaged에선 시험용도 막혀 판정에 안 넣음', { skip: process.platform === 'win32' }, async () => {
  const t = await runAll(fakeElectron(undefined, { unpackaged: true }), { expect: 'test', timeout: 8000 });
  const r = await runAll(flipped(fakeElectron(undefined, { unpackaged: true })), { expect: 'release', timeout: 8000 });
  assert.equal(t.probes.find((p) => p.probe === 'nodeOptionsApp').active, true);
  assert.equal(r.probes.find((p) => p.probe === 'nodeOptionsApp').active, false);
  assert.equal(t.ok && r.ok, true);
});

test('기대를 바꾸면 실패한다(시도가 헛돌지 않음) · 퓨즈 하나만 꺼진 exe는 배포용으로도 시험용으로도 통과 못 함', { skip: process.platform === 'win32' }, async () => {
  assert.equal((await runAll(fakeElectron(), { expect: 'release', timeout: 8000 })).ok, false);
  assert.equal((await runAll(flipped(fakeElectron()), { expect: 'test', timeout: 8000 })).ok, false);
  const half = fakeElectron(); fs.writeFileSync(half, F.flip(fs.readFileSync(half), { EnableNodeCliInspectArguments: 'off' }).buf);
  const rel = await runAll(half, { expect: 'release', timeout: 8000 });
  assert.equal(rel.ok, false);
  assert.deepEqual(rel.probes.filter((p) => p.gate !== false && !p.pass).map((p) => p.probe), ['runAsNode', 'nodeOptions']);
  // NODE_OPTIONS 퓨즈만 켜 둔 배포본(RunAsNode는 끔)은 nodeOptions 시도가 '막힘'으로 보인다 — 바이트 대조(bundle verify)가 잡아야 하는 경우(그 시험은 release-bundle)
});

test('안 뜨는 exe는 판단 못 함(null) — 시험용·배포용 어느 기대로도 통과가 아님(짐작하지 않음)', { skip: process.platform === 'win32' }, async () => {
  const exe = fakeElectron(undefined, { neverStarts: true });
  const r = await runAll(exe, { expect: 'release', timeout: 1500 });
  assert.equal(r.ok, false);
  for (const p of r.probes.filter((x) => x.gate !== false)) assert.equal(p.active, null, p.probe);
});

const LINUX = process.env.CW_ELECTRON_LINUX_DIR;
test('실제 Electron 45.2.1 linux-x64: 시험용(기본)은 통함 · 퓨즈 바꾼 사본은 막힘 — 같은 시도로', { skip: (!LINUX || process.platform !== 'linux') && 'CW_ELECTRON_LINUX_DIR 없음(공식 electron-v45.2.1-linux-x64.zip을 푼 폴더)' }, async (ctx) => {
  // TEMP-LEAK(2026-11-12): 런타임 사본(약 270MB)을 시험이 끝나도 남겨 디스크가 찼다(전체 검사가 ENOSPC로 죽음) — 이 시험이 만든 폴더만 끝날 때 지운다
  const made = [];
  ctx.after(() => { for (const d of made) fs.rmSync(d, { recursive: true, force: true }); });
  const mk = (name) => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cw-real-')); made.push(tmp);
    const root = path.join(tmp, name);
    fs.cpSync(LINUX, root, { recursive: true, preserveTimestamps: true });
    const app = path.join(root, 'resources', 'app'); fs.mkdirSync(app, { recursive: true });
    fs.writeFileSync(path.join(app, 'package.json'), '{"name":"cw-fuse-fixture","main":"main.cjs"}');
    // 실제 앱 main.cjs와 같은 부팅 기록(CW_BOOT_LOG)만 남기는 최소 앱
    fs.writeFileSync(path.join(app, 'main.cjs'), `const fs=require('fs');const f=process.env.CW_BOOT_LOG;const ph=(p)=>{if(f)fs.appendFileSync(f,JSON.stringify({phase:p})+'\\n')};
ph('main-start');const {app,BrowserWindow}=require('electron');ph('main-loaded');
app.whenReady().then(()=>{ph('app-ready');const w=new BrowserWindow({show:false});w.webContents.on('did-finish-load',()=>ph('did-finish-load'));w.loadURL('data:text/html,ok');});`);
    return path.join(root, 'electron');
  };
  const opts = { timeout: 30000, args: ['--ozone-platform=headless'], env: { ELECTRON_DISABLE_SANDBOX: '1' } };
  const t = await runAll(mk('test'), { expect: 'test', ...opts });
  assert.equal(t.ok, true, JSON.stringify(t.probes, null, 1));
  const r = await runAll(flipped(mk('release')), { expect: 'release', ...opts });
  assert.equal(r.ok, true, JSON.stringify(r.probes, null, 1));
  assert.equal(r.probes[0].evidence.startedAppInstead, true);
  // 이 최소 앱은 exe 이름이 electron(=packaged 아님)이라 앱으로 켤 때의 NODE_OPTIONS도 퓨즈가 가른다 — 퓨즈 바이트가 실제로 효과 있음
  assert.equal(t.probes.find((p) => p.probe === 'nodeOptionsApp').active, true);
  assert.equal(r.probes.find((p) => p.probe === 'nodeOptionsApp').active, false);
});

test('--gate-remote-debugging(main.cjs 지킴 요청 뒤용): 지금처럼 열려 있으면 시험용·배포용 모두 실패로 드러난다', { skip: process.platform === 'win32' }, async () => {
  const t = await runAll(fakeElectron(), { expect: 'test', timeout: 8000, gateRemote: true });
  const rd = t.probes.find((p) => p.probe === 'remoteDebugging');
  assert.equal(rd.gate, true); assert.equal(rd.active, true); assert.equal(rd.pass, false); assert.equal(t.ok, false);
});
