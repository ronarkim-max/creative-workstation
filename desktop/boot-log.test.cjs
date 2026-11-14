// PK-01 real-app 2026-11-09: 시작 중(모듈 읽는 중) 예외는 프로세스를 남기지 않고 끝낸다(사용자 PC에서 창 없이 남아 다음 켜기를 막았음).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const boot = path.join(__dirname, 'boot-log.cjs');
const run = (body, env = {}) => spawnSync(process.execPath, ['-e', `const b = require(${JSON.stringify(boot)}); b.installCrashHooks(); ${body}`], { env: { ...process.env, CW_BOOT_LOG: '', ...env }, timeout: 5000, encoding: 'utf8' });

test('시작 중 예외(모듈 없음): 남지 않고 코드 1로 끝남 — 진단 모드(CW_BOOT_LOG)든 아니든', () => {
  const r = run("require('./no-such-module.cjs')");
  assert.equal(r.error, undefined, '5초 안에 끝나야 함(멈춤 아님)'); assert.equal(r.status, 1);
  const log = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'cw-boot-')), 'b.jsonl');
  const d = run("require('./no-such-module.cjs')", { CW_BOOT_LOG: log });
  assert.equal(d.error, undefined); assert.equal(d.status, 1);
  const line = JSON.parse(fs.readFileSync(log, 'utf8').trim().split('\n').at(-1));
  assert.equal(line.phase, 'uncaughtException'); assert.equal(line.during, 'startup'); assert.match(line.message, /no-such-module/);
});
test('다 읽은 뒤(loaded) 예외는 시작 보호가 끝냄(=Node·Electron 기본 처리로 감) · 진단 모드면 기록만', () => {
  const r = run("b.loaded(); setTimeout(() => { throw new Error('later') }, 10)");
  assert.notEqual(r.status, 0); assert.match(r.stderr, /later/); // 기본 처리(우리 상자·코드 1이 아님)
  const log = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'cw-boot-')), 'b.jsonl');
  const d = run("b.loaded(); setTimeout(() => { throw new Error('later') }, 10); setTimeout(() => process.exit(7), 200)", { CW_BOOT_LOG: log });
  assert.equal(d.status, 7); // 진단 모드: 기록만(예전 그대로)
  assert.match(fs.readFileSync(log, 'utf8'), /later/);
});
