# 요청 PK-01 → 총괄: 부팅 단계 기록 보강(`desktop/main.cjs`) + 포트 점유 시험(`desktop/connections.test.cjs`)

작성: 작업자 A(PK-01) · 2026-11-09 · 근거: 스펙 §16.3 "`main start`, `ready`, `window created`, `did-finish-load`, `preload`, `renderer ready`, `bridge ready`의 structured log. 무한 로딩/접근 권한 거부/포트 점유를 별개 failure code" · PK-01 실패 주입 "preload 없애기 … 포트 점유".
두 파일 모두 총괄 소유라 고치지 않고 요청한다. 모든 추가는 `CW_BOOT_LOG`가 있을 때만 동작(사용자 PC에 흔적·동작 변화 없음). 외부 쓰기·새 권한 없음.

## 1. `main.cjs` — 기록을 `connections.cjs`보다 먼저(이번 사고 같은 모듈 빠짐을 이름으로 잡기)
지금은 6행 `require('./connections.cjs')`가 11~13행 `boot-log`보다 먼저라, `mcp-hub.cjs` 같은 모듈이 빠지면 기록이 하나도 안 남고
Windows는 "A JavaScript error occurred in the main process" 대화상자에서 멈춘다(= 원래 60초 멈춤의 모양). 실패 주입 `missing-module`이 지금 `MAIN_NEVER_LOADED`(시간 초과)로만 끝나는 이유.
```diff
 'use strict';
 // Creative Workstation desktop prototype shell. …
+const bootLog = require('./boot-log.cjs'); // PK-01: 다른 모듈보다 먼저 — 모듈이 빠지면 uncaughtException으로 기록됨(CW_BOOT_LOG 있을 때만)
+bootLog.installCrashHooks();
+bootLog.phase('main-loaded', bootLog.processInfo());
 const { app, BrowserWindow, dialog, session, ipcMain, shell } = require('electron');
 const connections = require('./connections.cjs');
 …
 const { writeLinkToken } = require('./link-token.cjs');
-const bootLog = require('./boot-log.cjs');
-bootLog.installCrashHooks();
-bootLog.phase('main-loaded', bootLog.processInfo());
```
- 주의: `installCrashHooks`는 `CW_BOOT_LOG`가 있을 때만 리스너를 단다 → 그때만 Electron 기본 오류 대화상자가 안 뜨고 기록됨(사용자 실행본은 지금과 같음).
- 반영 뒤 내 파일에서: `fault-inject.cjs`의 `missing-module` 기대를 `MAIN_EXCEPTION` + detail에 `mcp-hub`로 좁힌다(지금은 `MAIN_NEVER_LOADED`도 허용).

## 2. `main.cjs createWindow()` — preload·renderer·bridge 단계
```js
  win.webContents.on('preload-error', (_e, preloadPath, error) => bootLog.phase('preload-error', { preloadPath, message: String(error && error.message || error) }));
  win.webContents.on('render-process-gone', (_e, d) => bootLog.phase('render-process-gone', { reason: d.reason, exitCode: d.exitCode }));
  win.on('unresponsive', () => bootLog.phase('unresponsive'));
  if (bootLog.enabled) win.webContents.on('did-finish-load', () => {
    // 다리(preload contextBridge)와 화면 뿌리가 실제로 생겼는지 — 새 IPC 없이 main에서 확인
    win.webContents.executeJavaScript("({ bridge: typeof window.creativeConnections === 'object', root: (document.getElementById('root')?.childElementCount ?? 0) })")
      .then((r) => bootLog.phase('renderer-check', r), (e) => bootLog.phase('renderer-check', { error: String(e) }));
  });
```
- 반영 뒤 내 파일에서: `boot-probe.cjs` `ORDER`에 `renderer-check`, 판정 `PRELOAD_FAILED`(preload-error) · `BRIDGE_MISSING`(bridge:false) · `RENDERER_GONE` · `UNRESPONSIVE` 추가, `fault-inject.cjs`에 `missing-preload`(resources/app/preload.cjs 치움 → `PRELOAD_FAILED`) 추가. 그 시험도 내가 쓴다.
- 지금은 preload 없음이 boot-probe에선 OK로 보이고, Playwright smoke의 `typeof window.creativeConnections === 'object'`에서만 잡힌다.

## 3. `connections.test.cjs` — 포트 점유가 멈춤이 아니라 이름 있는 오류로 끝나는지
앱은 켤 때 포트를 열지 않는다(`connections.cjs`의 `listen`은 화면 받기를 누를 때만, 992행). 그래서 포트 점유는 부팅 실패가 아니라 "그 연결 시작" 실패다.
```js
test('PK-01 포트 점유: TD 화면 받기 포트를 다른 프로그램이 쥐고 있으면 이름 있는 오류로 곧바로 끝난다(멈추지 않음)', async () => {
  const net = require('node:net');
  const port = adapters.PICTURE.port; // connections.cjs:690 PICTURE (module.exports에 있음)
  const squatter = net.createServer().listen(port, '127.0.0.1');
  await new Promise((r) => squatter.once('listening', r));
  try {
    await assert.rejects(adapters.startTdPicture(() => {}), /포트 \d+.*열 수 없습니다/);
  } finally { squatter.close(); adapters.stopTdPicture(); }
});
```
## 시험
- 1·2 반영 뒤 Windows 작업의 `boot-probe`·`fault-inject` 단계가 증거(내가 기대값을 좁힘). 3은 Linux·Windows 데스크톱 시험.
