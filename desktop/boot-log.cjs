'use strict';
// PK-01: 부팅 단계 기록. 환경 변수 CW_BOOT_LOG=<파일>이 있을 때만 한 줄 JSON을 덧붙인다(없으면 아무 일도 안 함 — 사용자 PC에 흔적 없음).
// 목적: Windows CI에서 electron.launch가 "DevTools listening"을 못 받고 멈출 때, 앱이 어느 단계까지 갔는지(또는 아예 main에 못 들어왔는지) 알아낸다.
const fs = require('node:fs');

const file = process.env.CW_BOOT_LOG || '';

function phase(name, extra) {
  if (!file) return false;
  try {
    const line = JSON.stringify({ pid: process.pid, up: Math.round(process.uptime() * 1000), at: new Date().toISOString(), phase: name, ...(extra || {}) });
    fs.appendFileSync(file, line + '\n');
    return true;
  } catch {
    return false; // 기록 실패가 앱 시작을 막으면 안 됨
  }
}

/**
 * PK-01 real-app 2026-11-09 (사용자 PC, 실행본 295eff8): 모듈이 빠진 채 켜면 Electron 기본 오류 상자가 뜨지만 "확인"을 눌러도
 * 프로세스(+gpu·network)가 창 없이 남았다 → 다음에 켜면 단일 실행 잠금 때문에 "안 켜짐"처럼 보임. CW_BOOT_LOG가 있으면 기록만 하고
 * 상자도 없이 남았다(진단 모드가 멈춤을 만듦). 이제 main이 모듈을 다 읽기 전(startup)의 예외는: 기록 → 이유가 적힌 상자 → 끝냄(코드 1).
 * 다 읽은 뒤(loaded())는 예전 그대로(Electron 기본 처리 · 진단 모드면 기록).
 */
let startupGuard = null;
function fatalAtStartup(e) {
  phase('uncaughtException', { message: String(e && e.stack || e), during: 'startup', exiting: true });
  try {
    const { app, dialog } = require('electron');
    dialog.showErrorBox('Creative Workstation could not start', `${String(e && e.message || e)}\n\nThe program files may be incomplete. Unpack the ZIP again into a new folder and start it from there.`);
    app.exit(1);
  } catch { /* electron 밖(시험) */ }
  process.exit(1);
}
function installCrashHooks() {
  startupGuard = fatalAtStartup;
  process.on('uncaughtException', startupGuard);
  if (file) process.on('unhandledRejection', (e) => { phase('unhandledRejection', { message: String(e && e.stack || e) }); });
}
/** main이 모듈을 다 읽었음: 시작 보호를 풀고(그 뒤 예외는 Electron 기본 처리), 진단 모드면 기록만 단다 */
function loaded() {
  if (startupGuard) { process.removeListener('uncaughtException', startupGuard); startupGuard = null; }
  if (file) process.on('uncaughtException', (e) => { phase('uncaughtException', { message: String(e && e.stack || e) }); });
}

function processInfo() { return { electron: process.versions.electron, node: process.versions.node, argv: process.argv.slice(1), execPath: process.execPath, cwd: process.cwd() }; }

module.exports = { processInfo, phase, installCrashHooks, loaded, enabled: Boolean(file) };
