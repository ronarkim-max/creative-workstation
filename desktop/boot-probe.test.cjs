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
