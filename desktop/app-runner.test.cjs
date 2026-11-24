// APP-RUN-01 시험 — 외부 앱 뒤에서 켜 두기·연결 지키기 관리자(desktop/app-runner.cjs).
// 등급: 상태 기계 단위(가짜 실행·가짜 검사·가짜 시계). 실제 TD·Blender·Max가 최소화 창으로 켜져 그림을 계속 보내는지는 실기기(USER_ACTION_QUEUE).
const test = require('node:test');
const assert = require('node:assert/strict');
const { createAppRunner, windowsMinimizedLaunch, APPS, LAUNCH_GRACE_MS, RECONNECT_GRACE_MS, MAX_RELAUNCH } = require('./app-runner.cjs');

function rig({ up = {}, installed = true, prepareMax = false } = {}) {
  let t = 1000;
  const launches = [], reconnects = [];
  const r = createAppRunner({
    now: () => t,
    env: {},
    integrations: 'C:\\cw\\integrations',
    exists: () => installed,
    launch: (app, exe, args) => { launches.push({ app, exe, args }); },
    probe: async (app) => !!up[app],
    reconnect: (app) => { reconnects.push(app); },
    prepareMax,
  });
  return { r, launches, reconnects, up, advance: (ms) => { t += ms; } };
}

test('켜기: 붙어 있지 않으면 최소화 창으로 켜고(launching) → 붙으면 connected', async () => {
  const k = rig();
  const res = await k.r.start({ app: 'blender' });
  assert.equal(res.status, 'launching');
  assert.equal(k.launches.length, 1);
  assert.equal(k.launches[0].app, 'blender');
  assert.deepEqual(k.launches[0].args, [], '원본 작품 파일을 열지 않음(자동 시작 다리로 붙음)');
  k.up.blender = true; k.advance(2000); await k.r.tick();
  const s = k.r.status().find((x) => x.app === 'blender');
  assert.equal(s.state, 'connected');
  assert.ok(s.lastOk);
});

test('이미 켜져 붙어 있으면 새로 켜지 않고 이어 붙음(attach)', async () => {
  const k = rig({ up: { touchdesigner: true } });
  const res = await k.r.start({ app: 'touchdesigner' });
  assert.equal(res.status, 'attached');
  assert.equal(k.launches.length, 0);
});

test('Max는 저장소의 다리 + MCP 에이전트 패치만 엶(MAX-AGENT-01 — 다리만 있는 패치로는 Max MCP가 못 붙었음) · 켜기 전에 에이전트 파일 준비', async () => {
  const prepared = [];
  const k = rig({ prepareMax: (d) => { prepared.push(d); return { ok: true, copied: [], why: '' }; } });
  await k.r.start({ app: 'max' });
  assert.equal(k.launches.length, 1);
  assert.match(k.launches[0].args[0], /live-max[\\/]creative_workstation_max_mcp\.maxpat$/);
  assert.equal(prepared.length, 1); assert.match(prepared[0], /live-max$/);
});

test('MAX-AGENT-01 openAgentPatch: 이미 켜진 Max에 앱 패치를 엶 · 에이전트 파일이 없으면 열지 않고 이유', () => {
  const ok = rig({ prepareMax: () => ({ ok: true, copied: ['max_mcp.js'], why: '' }) });
  assert.deepEqual(ok.r.openAgentPatch(), { ok: true, copied: false, detail: 'Max에 다리 + MCP 에이전트 패치를 열었어요' });
  assert.match(ok.launches[0].args[0], /creative_workstation_max_mcp\.maxpat$/);
  const bad = rig({ prepareMax: () => ({ ok: false, copied: [], why: 'socket.io가 없어요' }) });
  assert.deepEqual(bad.r.openAgentPatch(), { ok: false, detail: 'socket.io가 없어요' }); assert.equal(bad.launches.length, 0);
  assert.equal(rig({ installed: false }).r.openAgentPatch().ok, false);
});

test('끊김 → reconnecting(우리 서버 다시 듣기) → 다시 붙으면 connected · 다시 켜지 않음', async () => {
  const k = rig({ up: { max: true } });
  await k.r.start({ app: 'max' });
  k.up.max = false; k.advance(2000); await k.r.tick();
  assert.equal(k.r.status().find((x) => x.app === 'max').state, 'reconnecting');
  assert.deepEqual(k.reconnects, ['max']);
  k.up.max = true; k.advance(2000); await k.r.tick();
  const s = k.r.status().find((x) => x.app === 'max');
  assert.equal(s.state, 'connected');
  assert.equal(s.detail, '다시 이어짐');
  assert.equal(k.launches.length, 0);
});

test('오래 끊기면 다시 켬(앱이 꺼졌을 수 있음) · 최대 횟수 넘으면 failed(이유)', async () => {
  const k = rig({ up: { blender: true } });
  await k.r.start({ app: 'blender' });
  k.up.blender = false; k.advance(2000); await k.r.tick(); // reconnecting
  k.advance(RECONNECT_GRACE_MS + 1); await k.r.tick(); // 다시 켜기 1
  assert.equal(k.launches.length, 1);
  assert.equal(k.r.status().find((x) => x.app === 'blender').state, 'launching');
  for (let i = 1; i < MAX_RELAUNCH; i++) { k.advance(LAUNCH_GRACE_MS + 1); await k.r.tick(); }
  assert.equal(k.launches.length, MAX_RELAUNCH, '켜기 기다림마다 한 번씩만(틱마다 켜지 않음)');
  k.advance(LAUNCH_GRACE_MS + 1); await k.r.tick();
  const s = k.r.status().find((x) => x.app === 'blender');
  assert.equal(s.state, 'failed');
  assert.match(s.detail, /다리/);
});

test('켜기 기다리는 동안(grace)에는 다시 켜지 않음', async () => {
  const k = rig();
  await k.r.start({ app: 'touchdesigner' });
  for (let i = 0; i < 10; i++) { k.advance(2000); await k.r.tick(); }
  assert.equal(k.launches.length, 1);
});

test('설치 안 됨 → failed(설치하지 않음, 경로 환경 변수 안내)', async () => {
  const k = rig({ installed: false });
  const res = await k.r.start({ app: 'max' });
  assert.equal(res.status, 'not-installed');
  assert.equal(k.launches.length, 0);
  assert.match(k.r.status().find((x) => x.app === 'max').detail, /CW_MAX_EXE/);
});

test('지키기 멈춤(사람이 앱 끄기)도 앱 프로세스는 끄지 않음 — 저장 안 된 작업 보호', async () => {
  const k = rig({ up: { blender: true } });
  await k.r.start({ app: 'blender' });
  const res = k.r.stop({ app: 'blender' });
  assert.equal(res.status, 'stopped-watching');
  assert.equal(k.r.status().find((x) => x.app === 'blender').state, 'off');
  k.up.blender = false; k.advance(60_000); await k.r.tick();
  assert.equal(k.launches.length, 0, '지키기를 멈춘 앱은 다시 켜지 않음');
});

test('모르는 앱은 거절', async () => {
  const k = rig();
  assert.equal((await k.r.start({ app: 'photoshop' })).status, 'rejected');
  assert.equal((await k.r.start({ app: '__proto__' })).status, 'rejected');
  assert.equal((await k.r.start(null)).status, 'rejected');
  assert.equal(k.r.stop({ app: 'constructor' }).status, 'rejected');
  assert.equal(k.launches.length, 0);
});

test('같은 앱 두 번 켜기 → 이미 지키는 중', async () => {
  const k = rig();
  await k.r.start({ app: 'max' });
  const res = await k.r.start({ app: 'max' });
  assert.equal(res.status, 'already');
  assert.equal(k.launches.length, 1);
});

test('상태 알림(onStatus)이 바뀔 때마다 옴', async () => {
  const k = rig();
  const seen = [];
  k.r.onStatus((s) => seen.push(s.find((x) => x.app === 'max').state));
  await k.r.start({ app: 'max' });
  k.up.max = true; k.advance(2000); await k.r.tick();
  assert.deepEqual(seen.slice(-2), ['launching', 'connected']);
});

test('Windows 최소화 켜기: cmd(전체 경로) start /min · 창 숨김 · 떼어 냄 · 실행 실패는 조용히 · 다른 운영체제는 켜지 않음', () => {
  const calls = [];
  const fakeSpawn = (cmd, args, opts) => { calls.push({ cmd, args, opts }); return { on(ev, f) { calls.at(-1)[ev] = f; }, unref() { calls.at(-1).unref = true; } }; };
  windowsMinimizedLaunch(fakeSpawn, 'win32')('blender', 'C:\\B\\blender.exe', []);
  // PC 11-21 14:58 'spawn cmd.exe ENOENT'(잡히지 않은 오류 창): cmd.exe는 전체 경로(ComSpec/SystemRoot) · 실패는 오류 창 대신 조용히
  assert.match(calls[0].cmd, /^[A-Za-z]:\\.*\\cmd\.exe$/i);
  assert.equal(typeof calls[0].error, 'function'); assert.doesNotThrow(() => calls[0].error(new Error('spawn cmd.exe ENOENT')));
  assert.deepEqual(calls[0].args.slice(0, 5), ['/d', '/c', 'start', '""', '/min']);
  assert.equal(calls[0].args[5], 'C:\\B\\blender.exe');
  assert.equal(calls[0].opts.detached, true);
  assert.equal(calls[0].opts.shell, false);
  assert.ok(calls[0].unref);
  assert.throws(() => windowsMinimizedLaunch(fakeSpawn, 'linux')('max', '/x', []), /Windows/);
});

test('앱마다 뒤에서 켜는 방법이 적혀 있음(최소화 · 창 없는 실행을 쓰지 않는 까닭)', () => {
  for (const a of Object.values(APPS)) assert.match(a.background, /최소화/);
  assert.match(APPS.blender.background, /-b/);
});

test('AUTO-OPEN-01: 그 앱이 이미 켜져 있으면(다리는 아직 안 붙음) 두 번째 창을 켜지 않고 기다림 · 다시 켜기 때도', async () => {
  let t = 1000; const launches = [];
  const r = createAppRunner({ now: () => t, env: {}, integrations: 'C:\\cw\\integrations', exists: () => true, launch: (app) => { launches.push(app); }, probe: async () => false, reconnect: () => {}, running: (app) => app === 'touchdesigner' });
  const res = await r.start({ app: 'touchdesigner' });
  assert.equal(res.status, 'running');
  assert.equal(launches.length, 0);
  const s = r.status().find((x) => x.app === 'touchdesigner');
  assert.equal(s.ownLaunch, false); assert.match(s.detail, /이미 켜져 있어요/);
  t += LAUNCH_GRACE_MS + 1; await r.tick();
  assert.equal(launches.length, 0, '기다린 뒤 다시 켜기에서도 두 번째 창 없음');
  const m = await r.start({ app: 'max' });
  assert.equal(m.status, 'launching'); assert.deepEqual(launches, ['max'], '켜져 있지 않은 앱은 켬');
});

test('TD-NO-MIN-01(PC 11-21 15:40 TD는 최소화되면 멈춰 다리가 안 붙음): TD는 /min 없이 · Max·Blender는 최소화', () => {
  const calls = [];
  const fakeSpawn = (cmd, args) => { calls.push(args); return { on() {}, unref() {} }; };
  const go = windowsMinimizedLaunch(fakeSpawn, 'win32');
  go('touchdesigner', 'C:\\T\\TouchDesigner.exe', []); go('max', 'C:\\M\\Max.exe', ['p.maxpat']);
  assert.deepEqual(calls[0], ['/d', '/c', 'start', '""', 'C:\\T\\TouchDesigner.exe']);
  assert.deepEqual(calls[1], ['/d', '/c', 'start', '""', '/min', 'C:\\M\\Max.exe', 'p.maxpat']);
});

test('NUDGE-01: 이미 켜져 있는데 6초 넘게 안 붙으면 한 번만 — TD는 창을 되살리고, Max는 다리 + 에이전트 패치를 엶(새 프로그램은 안 켬)', async () => {
  const { windowsRestore } = require('./app-runner.cjs');
  let t = 0; const restored = [], launched = [];
  const r = createAppRunner({ env: {}, now: () => t, exists: () => true, integrations: 'C:\\I', prepareMax: () => ({ ok: true }),
    probe: async () => false, running: () => true, reconnect: () => {}, launch: (app, exe, args) => launched.push([app, args]), restore: (app) => restored.push(app) });
  await r.start({ app: 'touchdesigner' }); await r.start({ app: 'max' });
  assert.equal(launched.length, 0); // 이미 켜져 있음 → 켜지 않음
  t = 3000; await r.tick(); assert.deepEqual(restored, []);
  t = 7000; await r.tick(); assert.deepEqual(restored, ['touchdesigner']); assert.equal(launched.length, 1); assert.equal(launched[0][0], 'max');
  t = 12000; await r.tick(); assert.equal(restored.length, 1); assert.equal(launched.length, 1); // 한 번만
  // 되살리기 명령: PowerShell로 최소화된 창만(초점은 안 뺏음)
  const sp = []; windowsRestore((cmd, args) => { sp.push([cmd, args]); return { on() {}, unref() {} }; }, 'win32')('touchdesigner', 'C:\\T\\TouchDesigner.exe');
  assert.match(sp[0][0], /powershell\.exe$/i); assert.match(sp[0][1].join(' '), /Get-Process -Name 'TouchDesigner'.*IsIconic.*ShowWindowAsync\(\$_\.MainWindowHandle, 4\)/);
  assert.equal(windowsRestore(() => { throw new Error('x'); }, 'linux')('touchdesigner', '/x'), false);
});


test('MAX-REOPEN-01: 이미 켜진 Max에 다리가 안 붙으면 같은 패치가 아니라 새 이름 사본을 엶(같은 이름이면 Max가 다시 읽지 않아 멈춘 다리가 안 켜짐 — PC 11-24)', async () => {
  let t = 0; const launched = [], copies = [];
  const r = createAppRunner({ env: {}, now: () => t, exists: () => true, integrations: 'C:\\I', prepareMax: () => ({ ok: true }),
    probe: async () => false, running: () => true, reconnect: () => {}, launch: (app, exe, args) => launched.push(args),
    freshCopy: (f) => { copies.push(f); return f.replace(/\.maxpat$/, '.reopen-1.maxpat') } });
  await r.start({ app: 'max' });
  t = 7000; await r.tick();
  assert.equal(copies.length, 1); assert.match(copies[0], /creative_workstation_max_mcp\.maxpat$/);
  assert.match(launched[0][0], /creative_workstation_max_mcp\.reopen-1\.maxpat$/);
  assert.match(r.status().find((x) => x.app === 'max').detail, /새 사본으로/);
  // 사본을 못 만들면 원래 파일로(열기는 함)
  const l2 = [];
  const r2 = createAppRunner({ env: {}, now: () => t, exists: () => true, integrations: 'C:\\I', prepareMax: () => ({ ok: true }), probe: async () => false, running: () => true, reconnect: () => {},
    launch: (app, exe, args) => l2.push(args), freshCopy: () => { throw new Error('읽기 전용') } });
  assert.deepEqual(r2.openAgentPatch(true).copied, false); assert.match(l2[0][0], /creative_workstation_max_mcp\.maxpat$/);
});

test('MAX-REOPEN-01 freshMaxCopy: 같은 폴더에 새 이름 · 우리 옛 사본만 지우고 최근 하나는 남김 · 원래 패치·다른 파일은 그대로', () => {
  const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
  const { freshMaxCopy } = require('./max-fresh.cjs');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cw-maxfresh-')), f = path.join(dir, 'creative_workstation_max_mcp.maxpat');
  fs.writeFileSync(f, '{"patcher":{}}'); fs.writeFileSync(path.join(dir, 'mine.maxpat'), 'x')
  let t = Date.UTC(2026, 10, 24, 7, 0, 0)
  const a = freshMaxCopy(f, { now: () => t }); t += 1000
  const b = freshMaxCopy(f, { now: () => t }); t += 1000
  const c = freshMaxCopy(f, { now: () => t })
  assert.equal(path.dirname(c), dir); assert.equal(fs.readFileSync(c, 'utf8'), '{"patcher":{}}')
  const names = fs.readdirSync(dir).sort()
  assert.ok(names.includes('creative_workstation_max_mcp.maxpat') && names.includes('mine.maxpat'))
  assert.ok(!fs.existsSync(a)); assert.ok(fs.existsSync(b) && fs.existsSync(c)) // 최근 사본 하나 + 새 것
  fs.rmSync(dir, { recursive: true, force: true })
});
