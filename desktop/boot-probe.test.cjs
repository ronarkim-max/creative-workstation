// PK-01: 부팅 진단 판정이 "어디서 멈췄나"를 정확히 가르는지(진짜 exe 없이 가짜 기록·가짜 프로그램으로)
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { diagnose, parseLog, run, ORDER } = require('../app/e2e-electron/boot-probe.cjs');

const e = (...p) => p.map((phase) => ({ phase }));

test('끝까지 가면 OK', () => assert.equal(diagnose(e(...ORDER)).verdict, 'OK'));
test('main에 못 들어오고 모듈이 없다고 하면 MODULE_MISSING (이번 사고)', () => {
  const d = diagnose([], { exited: { code: 1 }, stderr: "Error: Cannot find module './mcp-hub.cjs'\nRequire stack" });
  assert.equal(d.verdict, 'MODULE_MISSING'); assert.match(d.detail, /mcp-hub/);
});
test('main에 못 들어오고 살아 있으면 MAIN_NEVER_LOADED, 죽었으면 EXITED_BEFORE_MAIN', () => {
  assert.equal(diagnose([], { timedOut: true }).verdict, 'MAIN_NEVER_LOADED');
  assert.equal(diagnose([], { exited: { code: 3 } }).verdict, 'EXITED_BEFORE_MAIN');
});
test('ready 전에 멈추면 STUCK_BEFORE_READY, 이후 멈추면 마지막 단계 이름', () => {
  assert.equal(diagnose(e('main-loaded', 'single-instance-lock'), { timedOut: true }).verdict, 'STUCK_BEFORE_READY');
  assert.equal(diagnose(e('main-loaded', 'single-instance-lock', 'app-ready', 'session-hardened', 'window-created'), { timedOut: true }).verdict, 'STUCK_AFTER_window-created');
});
test('main 예외·화면 로드 실패는 자기 이름으로', () => {
  assert.equal(diagnose([...e('main-loaded'), { phase: 'uncaughtException', message: 'boom\nstack' }]).verdict, 'MAIN_EXCEPTION');
  assert.equal(diagnose([...e('main-loaded', 'app-ready'), { phase: 'did-fail-load', code: -6, description: 'ERR_FILE_NOT_FOUND', url: 'file:///x' }]).verdict, 'LOAD_FAILED');
});
test('parseLog는 깨진 줄에도 죽지 않는다', () => assert.equal(parseLog('{"phase":"a"}\nnot json\n').length, 2));

test('run: 가짜 프로그램이 기록을 남기면 끝까지 읽고 OK, 아무것도 안 남기고 안 죽으면 시간 초과로 MAIN_NEVER_LOADED', { skip: process.platform === 'win32' }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cw-fake-'));
  const ok = path.join(dir, 'ok.sh'), hang = path.join(dir, 'hang.sh');
  const lines = ORDER.map((p) => `echo '{"phase":"${p}"}' >> "$CW_BOOT_LOG"`).join('\n');
  fs.writeFileSync(ok, `#!/bin/sh\n${lines}\nsleep 5\n`, { mode: 0o755 });
  fs.writeFileSync(hang, '#!/bin/sh\nsleep 5\n', { mode: 0o755 });
  assert.equal((await run(ok, { timeout: 3000 })).verdict, 'OK');
  const h = await run(hang, { timeout: 800 });
  assert.equal(h.verdict, 'MAIN_NEVER_LOADED'); assert.equal(h.timedOut, true);
});

// ── 켜기 전 기록 · 퓨즈 · 새 판정(권한 거부·중도 종료) · 실패 주입 ──
const { parseFuses, preflight, FUSE_V1 } = require('../app/e2e-electron/boot-probe.cjs');
const { runAll } = require('../app/e2e-electron/fault-inject.cjs');
const SENT = Buffer.from('dL7pKGdnNz796PbbjQWNKmHXBZaB9tsX', 'ascii');
const wire = (states) => Buffer.concat([Buffer.from('junk'), SENT, Buffer.from([1, states.length]), Buffer.from(states, 'ascii'), Buffer.from('tail')]);

test('퓨즈: 공식 형식(SENTINEL 뒤 판·길이·바이트)을 이름으로 읽는다 — 기본 Electron(nodeCliInspect 켜짐)과 꺼진 경우', () => {
  const def = parseFuses(wire('101101101'));
  assert.equal(def.found, true); assert.equal(def.version, 1); assert.equal(def.length, 9);
  assert.equal(def.states.RunAsNode, 'on'); assert.equal(def.states.EnableCookieEncryption, 'off');
  assert.equal(def.states.EnableNodeCliInspectArguments, 'on'); assert.equal(def.states[FUSE_V1[8]], 'on');
  assert.equal(parseFuses(wire('1110')).states.EnableNodeCliInspectArguments, 'off');
  assert.equal(parseFuses(wire('r')).states.RunAsNode, 'removed');
});
test('퓨즈: 못 찾거나 둘 이상이면 짐작하지 않는다(found:false)', () => {
  assert.deepEqual(parseFuses(Buffer.from('no fuses here')), { found: false, why: 'no-sentinel' });
  assert.equal(parseFuses(Buffer.concat([wire('1'), wire('0')])).why, 'multiple-sentinels');
  assert.equal(parseFuses(Buffer.concat([SENT, Buffer.from([2, 1, 0x31])])).why, 'unknown-wire-version');
});
test('preflight: 크기·SHA-256·퓨즈, 없는 파일은 exists:false', () => {
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'cw-pre-')), 'x.exe');
  fs.writeFileSync(f, wire('1111'));
  const p = preflight(f);
  assert.equal(p.exists, true); assert.equal(p.bytes, fs.statSync(f).size); assert.match(p.sha256, /^[0-9a-f]{64}$/);
  assert.equal(p.fuses.states.EnableNodeCliInspectArguments, 'on');
  assert.equal(preflight(f + '.none').exists, false);
});
test('판정: 실행 거절은 앱 결함과 따로(ACCESS_DENIED·EXE_MISSING), 일부러 끈 것은 KILLED_AT_<단계>, ready 전 죽음은 EXITED_BEFORE_READY', () => {
  assert.equal(diagnose([], { spawnError: 'EACCES' }).verdict, 'ACCESS_DENIED');
  assert.equal(diagnose([], { spawnError: 'EPERM' }).verdict, 'ACCESS_DENIED');
  assert.equal(diagnose([], { spawnError: 'ENOENT' }).verdict, 'EXE_MISSING');
  assert.equal(diagnose(e('main-loaded', 'app-ready', 'window-created'), { killedAt: 'window-created' }).verdict, 'KILLED_AT_window-created');
  assert.equal(diagnose(e('main-loaded'), { exited: { code: 1 } }).verdict, 'EXITED_BEFORE_READY');
  assert.equal(diagnose(e('main-loaded'), { timedOut: true }).verdict, 'STUCK_BEFORE_READY');
});

// 가짜 묶음: 셸 스크립트를 "Creative Workstation.exe"로 두고 resources/app 파일 유무에 따라 진짜 앱처럼 기록한다.
// early: main.cjs가 맨 앞에 'main-start'를 기록하는 형식(독립 검토 #9). 아니면 옛 형식(main-start 없음, 모듈이 빠지면 기록 없이 멈춤).
function fakePackage({ early = false } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cw-pkg-'));
  const app = path.join(root, 'resources', 'app');
  fs.mkdirSync(path.join(app, 'ui'), { recursive: true });
  fs.writeFileSync(path.join(app, 'mcp-hub.cjs'), ''); fs.writeFileSync(path.join(app, 'ui', 'index.html'), '');
  fs.writeFileSync(path.join(app, 'main.cjs'), early ? "bootLog.phase('main-start');\nrequire('./connections.cjs');\nbootLog.phase('main-loaded');\n" : "require('./connections.cjs');\nbootLog.phase('main-loaded');\n");
  const w = (p) => `echo '{"phase":"${p}"}' >> "$CW_BOOT_LOG"`;
  const phases = early ? ORDER : ORDER.filter((p) => p !== 'main-start');
  fs.writeFileSync(path.join(root, 'Creative Workstation.exe'), [
    '#!/bin/sh', 'D="$(dirname "$0")/resources/app"',
    ...(early ? [w('main-start')] : []),
    '[ -f "$D/mcp-hub.cjs" ] || { sleep 5; exit 1; }', // 진짜 Windows: main 로딩 중 예외 → 오류 대화상자에서 멈춤
    ...phases.slice(early ? 1 : 0, 5 + (early ? 1 : 0)).map(w),
    `[ -f "$D/ui/index.html" ] || { echo '{"phase":"did-fail-load","code":-6,"description":"ERR_FILE_NOT_FOUND","url":"file:///x"}' >> "$CW_BOOT_LOG"; sleep 5; exit 0; }`,
    ...phases.slice(5 + (early ? 1 : 0)).map(w), 'sleep 5', '',
  ].join('\n'), { mode: 0o755 });
  return root;
}

test('run: --profile을 그대로 넘기고, kill-at 단계에서 끈다', { skip: process.platform === 'win32' }, async () => {
  const root = fakePackage();
  const prof = path.join(root, 'p r o f');
  const r = await run(path.join(root, 'Creative Workstation.exe'), { timeout: 3000, profile: prof, killAt: 'window-created' });
  assert.equal(r.verdict, 'KILLED_AT_window-created');
  assert.deepEqual(r.command.slice(1), [`--user-data-dir=${prof}`]);
});
test('실패 주입: 공백 경로·따뜻한 켜기·중도 종료 뒤 다시 켜기 OK, UI 뿌리 없음 LOAD_FAILED, 모듈 없음은 OK로 숨지 않음 · 원본 묶음은 그대로', { skip: process.platform === 'win32' }, async () => {
  const src = fakePackage();
  const before = fs.readdirSync(path.join(src, 'resources', 'app')).sort();
  const res = await runAll(src, { hangMs: 800, timeout: 3000 });
  const by = Object.fromEntries(res.map((r) => [r.name, r]));
  for (const n of ['path-with-space-cold', 'warm-same-profile', 'after-interrupt']) assert.equal(by[n].verdict, 'OK', n);
  assert.equal(by['interrupted-cold'].verdict, 'KILLED_AT_window-created');
  assert.equal(by['missing-ui-root'].verdict, 'LOAD_FAILED');
  assert.equal(by['missing-module'].verdict, 'MAIN_NEVER_LOADED'); assert.equal(by['missing-module'].pass, true);
  assert.equal(by['exe-access-denied'].skipped, 'win32 only');
  assert.ok(res.every((r) => r.pass !== false), JSON.stringify(res));
  assert.deepEqual(fs.readdirSync(path.join(src, 'resources', 'app')).sort(), before);
});
test('run: 실행 거절 — 실행 권한 없는 파일은 ACCESS_DENIED, spawn이 그 자리에서 던져도(Windows 거부 ACE는 EPERM을 던짐) 판정으로 끝난다', { skip: process.platform === 'win32' }, async () => {
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'cw-deny-')), 'noexec.exe');
  fs.writeFileSync(f, '#!/bin/sh\n', { mode: 0o644 });
  const r = await run(f, { timeout: 2000 });
  assert.equal(r.verdict, 'ACCESS_DENIED'); assert.equal(r.timedOut, false);
  const t = await run('bad\0path', { timeout: 2000 }); // 동기 throw(ERR_INVALID_ARG_VALUE)
  assert.equal(t.verdict, 'SPAWN_FAILED'); assert.equal(t.ms, 0);
});

test('main-start(모든 require 전)는 있는데 main-loaded가 없으면 MODULE_LOAD_FAILED — stderr에 Cannot find module이 없어도(Windows 대화상자)', () => {
  const stuck = diagnose(e('main-start'), { timedOut: true });
  assert.equal(stuck.verdict, 'MODULE_LOAD_FAILED'); assert.match(stuck.detail, /stuck/);
  const died = diagnose(e('main-start'), { exited: { code: 1 }, stderr: "Error: Cannot find module './mcp-hub.cjs'" });
  assert.equal(died.verdict, 'MODULE_LOAD_FAILED'); assert.match(died.detail, /mcp-hub/);
  // 기록 훅이 먼저 달려 예외가 남으면 그 이름이 우선(어느 모듈인지)
  assert.equal(diagnose([...e('main-start'), { phase: 'uncaughtException', message: "Error: Cannot find module './mcp-hub.cjs'\nRequire stack" }]).verdict, 'MAIN_EXCEPTION');
  // 옛 main.cjs(main-start 없음)와 새 main.cjs 모두 끝까지 가면 OK
  assert.equal(diagnose(e(...ORDER.filter((p) => p !== 'main-start'))).verdict, 'OK');
  assert.equal(diagnose(e('main-start', 'main-loaded'), { timedOut: true }).verdict, 'STUCK_BEFORE_READY');
});
test('실패 주입(새 main.cjs 형식): 모듈 없음은 시간 초과가 아니라 MODULE_LOAD_FAILED여야 통과(옛 판정 MAIN_NEVER_LOADED는 실패)', { skip: process.platform === 'win32' }, async () => {
  const res = await runAll(fakePackage({ early: true }), { hangMs: 800, timeout: 3000 });
  const mm = res.find((r) => r.name === 'missing-module');
  assert.equal(mm.verdict, 'MODULE_LOAD_FAILED'); assert.equal(mm.pass, true);
  assert.ok(res.every((r) => r.pass !== false), JSON.stringify(res));
  const { scenarios } = require('../app/e2e-electron/fault-inject.cjs');
  const root = fakePackage({ early: true });
  const s = scenarios(root, {}).find((x) => x.name === 'missing-module');
  assert.equal(s.expect({ verdict: 'MAIN_NEVER_LOADED', detail: '' }), false, '새 형식에서 이름 없는 시간 초과는 통과시키지 않음');
});
