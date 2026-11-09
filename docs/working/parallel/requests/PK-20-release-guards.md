# PK-20 요청 — 배포본 지킴(총괄 파일) · 시험 목록 · 문서 (작업자 A3, 2026-11-09)

근거: FUSE-01(사용자 2026-11-09 10:54 "보안과 실제 배포본 검증 모두 훼손하지 마") · 스펙 §17(보안·배포) · PK-20.

## §1 `desktop/main.cjs` — Chromium 원격 디버깅 스위치 거절(퓨즈가 못 막는 길)
- 왜: 배포용 묶음에서 RunAsNode·NODE_OPTIONS·`--inspect` 퓨즈를 껐지만 `--remote-debugging-port`/`--remote-debugging-pipe`는 **Chromium 스위치라 퓨즈가 없다**. 실제 Electron 45.2.1(linux-x64, 실제 앱 묶음)에서 확인: 퓨즈를 끈 배포본도 `--remote-debugging-port=<p>`로 켜면 `/json/version`이 `Chrome/…`로 답함(`tools/release/fuse-behavior.cjs` remoteDebugging 참고 시도). 렌더러에 CDP로 붙으면 `window.creativeConnections`(TD·Blender·Max·Live 쓰기 다리)를 그대로 부를 수 있다 — `--inspect`를 막은 이유와 같은 길.
- 어떻게("시험한 것 = 나가는 것"을 지키며): 표시 파일을 따로 넣지 않고 **두 묶음 같은 코드**로 가른다 — Node 검사기가 켜져 있지 않은데 원격 디버깅 스위치가 왔으면 거절. Playwright `_electron.launch`는 `--inspect=0`과 `--remote-debugging-port=0`을 함께 넘기므로 시험용 묶음의 시험은 그대로 통과하고, 배포용은 검사기 퓨즈가 꺼져 검사기가 절대 안 켜지므로 늘 거절된다.
- diff(9행 `require('electron')` 바로 뒤):
```diff
 const { app, BrowserWindow, dialog, session, ipcMain, shell } = require('electron');
+// PK-20(FUSE-01 후속): Chromium 원격 디버깅 스위치는 퓨즈로 막히지 않는다 → Node 검사기가 안 켜져 있으면(=Playwright 시험이 아니면) 거절.
+// 배포용 묶음은 EnableNodeCliInspectArguments 퓨즈가 꺼져 검사기가 켜질 수 없으므로 늘 거절 · 시험용 묶음은 Playwright(--inspect + --remote-debugging-port)만 통과.
+if (app.commandLine.hasSwitch('remote-debugging-port') || app.commandLine.hasSwitch('remote-debugging-pipe')) {
+  let inspecting = false;
+  try { inspecting = Boolean(require('node:inspector').url()); } catch { /* 검사기 없음 */ }
+  if (!inspecting) { bootLog.phase('refused-remote-debugging'); app.exit(3); }
+}
 const connections = require('./connections.cjs');
```
- 시험(반영 뒤 A3/총괄): ① `windows.yml`의 두 `fuse-behavior.cjs` 줄에 `--gate-remote-debugging` 추가(그때부터 remoteDebugging이 판정 — 시험용·배포용 모두 '막힘'이어야 통과; 지금 붙이면 실패하는 것을 `desktop/release-behavior.test.cjs` 마지막 시험이 보임) ② Playwright smoke(시험용)가 그대로 통과하는지 = Windows 실행 ③ 남는 위험: 원격 디버깅 HTTP 서버가 main 스크립트보다 먼저 잠깐 열리는지 — 시도가 '답함'으로 잡으면 `app.commandLine`이 아니라 다른 자리(예: Electron이 스위치를 받기 전)가 필요하다는 뜻이므로 그대로 보고.
- 바꾸지 않으면: 배포본도 `--remote-debugging-port`로 켜면 렌더러를 원격 조작 가능(같은 사용자 권한이 있어야 하므로 위험은 퓨즈들과 같은 등급 — 방어 심층).

## §2 `app/test-inventory.json` — 새 시험 이름(통합 때 총괄)
- `desktop/release-fuses.test.cjs`(7) · `desktop/release-bundle.test.cjs`(5) · `desktop/release-behavior.test.cjs`(6) · `desktop/release-evidence.test.cjs`(5) — 이름은 PR 본문 목록. 실제 바이너리가 있어야 도는 3개(`CW_ELECTRON_WIN_EXE`·`CW_ELECTRON_LINUX_DIR`)는 CI에서 건너뜀(이유 표시) — 목록에는 "skip 허용"으로.

## §3 문서(총괄 소유) — 넣을 줄
- `DEV_CHECKS.md` §16 끝: "배포 전: `node tools/release/evidence.cjs --out <폴더> --root <windows 기록을 푼 폴더> --tested … --release … --require` — 로컬 CI 전체 기록(이 SHA·깨끗한 트리) + windows.yml 기록(시험용 smoke·실패 주입·배포용 바이트 대조·직접 부팅·퓨즈 동작)이 모두 PASS여야 '자동 문턱 통과'. E4 사용자 PC·E5는 따로."
- `REAL_APP_CHECKLIST.md`: PK-20.md "실기기 순서" 절을 1단계(배포용 ZIP 열기)로.
- `STATUS_REGISTRY.md`/`PARALLEL_PLAN` 현황판: PK-20 1단계 IMPLEMENTED, Windows 실행 UNVERIFIED.

승인(총괄 2026-11-09): §1 그대로 반영(main.cjs) + windows.yml 두 줄에 --gate-remote-debugging · shell.test 스텁에 app.commandLine. §2 시험 목록은 전체 검사 때 갱신. Windows 확인은 Actions 몫 소진으로 UNVERIFIED.
