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

function installCrashHooks() {
  if (!file) return;
  process.on('uncaughtException', (e) => { phase('uncaughtException', { message: String(e && e.stack || e) }); });
  process.on('unhandledRejection', (e) => { phase('unhandledRejection', { message: String(e && e.stack || e) }); });
}

function processInfo() { return { electron: process.versions.electron, node: process.versions.node, argv: process.argv.slice(1), execPath: process.execPath, cwd: process.cwd() }; }

module.exports = { processInfo, phase, installCrashHooks, enabled: Boolean(file) };
