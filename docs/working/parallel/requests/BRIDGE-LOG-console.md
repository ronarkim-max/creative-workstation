# 요청 BRIDGE-LOG-console — 다리 기록·스크립트 콘솔을 데스크톱 IPC에 잇기 (SCRIPT-CONSOLE-01)

요청자: 작업자(BRIDGE-LOG) · 2026-11-09 · 브랜치 `claude/bridge-log`
대상(총괄 소유): `desktop/connections.cjs` · `desktop/main.cjs` · `desktop/preload.cjs` · `app/src/app/connections.ts`

## 왜(원문)
DECISIONS_CURRENT SCRIPT-CONSOLE-01 — 사용자 18:21 "그냥 아예 앱 안에다가 스크립트 콘솔을 넣는거 어때. 블렌더 터디 맥스랑 연결되는." ·
18:22 "진행해 근데 콘솔을 인간이 명령하거나 허락하면 ai도 사용 가능하게 해야지." · 18:24 "넓히고싶어 자유롭게 사용하게".
실기기 2026-11-09: 앱이 켠 Blender(콘솔 없음)에서 다리 타이머가 몇 시간 전에 죽었는데 오류가 아무 데도 안 보였음.

이 PR의 데스크톱 모듈(`desktop/bridge-console.cjs`, 작업자 소유 새 파일)과 화면(`app/src/app/bridge-console*.ts(x)`)은 이미 있고 시험된다.
**빠진 것은 그 모듈을 이미 있는 다리 서버(blenderPicture·tdPicture·maxBridge·abletonBridge)와 link-token에 잇는 몇 줄 + IPC 6개 + 허락 창.**
바꾸지 않으면: 실행본에서 "다리 기록 · 스크립트 콘솔" 칸이 보이지 않는다(화면은 `bridgeLog`가 없으면 그리지 않음 — 옛 실행본과 같음).

## 무엇을(정확한 diff — 이 브랜치에서 적용해 `trust.test.cjs`가 통과함을 확인한 뒤 되돌림)
- connections.cjs: `createBridgeConsole({ servers, token: () => linkToken, askAI })` · 내보내기 7개(`bridgeLog, consoleRun, consoleAiFree, consoleStop, consoleState, consoleAskAI, setConsoleConfirm`).
  askAI는 기존 `postLocalAI`·`currentModel` 그대로(새 서버·새 비용 없음). AI 답은 **실행하지 않고** 글만 돌려줌.
- main.cjs: IPC 6개(`cw:bridge-log` … `cw:console-ask-ai`, 기존 `assertTrustedFrame` 고리 그대로) + `setConsoleConfirm`(Electron `dialog.showMessageBox` —
  "AI 스크립트 실행"은 그 글자 그대로를 보이고 "이 글자 그대로 한 번 실행" · "AI 콘솔 자유 사용 켜기"). 이 기본 창은 화면 코드·AI가 대신 누를 수 없음 →
  "스위치는 사람만 켬"·"허락 없이 AI 실행 안 됨"을 데스크톱이 지킨다. confirm이 없으면(시험·이 diff 전) AI 실행·자유 사용은 거절.
- preload.cjs: 같은 6개 invoke.
- connections.ts: 형식 6줄(모양은 `bridge-console-model.ts`의 `ConsoleConnections`).

```diff
diff --git a/app/src/app/connections.ts b/app/src/app/connections.ts
index f75c70f..ace9b64 100644
--- a/app/src/app/connections.ts
+++ b/app/src/app/connections.ts
@@ -133,6 +133,13 @@ export interface CreativeConnections {
   appToTd?(input: { width: number; height: number; rgba: Uint8Array }): Promise<{ status: 'sent' | 'busy' | 'not-connected'; sent: number; dropped: number }>
   /** TD 화면 품질: low 320×180·15장, mid 640×360·30장, high 1280×720·30장(우리 송신기와 out_small만). */
   tdQuality?(input: { level: 'low' | 'mid' | 'high' }): Promise<{ status: 'sent' | 'not-connected'; level: string }>
+  /** SCRIPT-CONSOLE-01: 다리 기록·스크립트 콘솔(모양·검사는 app/src/app/bridge-console-model.ts) */
+  bridgeLog?: import('./bridge-console-model.ts').ConsoleConnections['bridgeLog']
+  consoleRun?: import('./bridge-console-model.ts').ConsoleConnections['consoleRun']
+  consoleAiFree?: import('./bridge-console-model.ts').ConsoleConnections['consoleAiFree']
+  consoleStop?: import('./bridge-console-model.ts').ConsoleConnections['consoleStop']
+  consoleState?: import('./bridge-console-model.ts').ConsoleConnections['consoleState']
+  consoleAskAI?: import('./bridge-console-model.ts').ConsoleConnections['consoleAskAI']
   /** 그 구조 속 TOP 하나의 작은 그림(경로 + JPEG). */
   onTdThumb?(callback: (thumb: { path: string; jpeg: Uint8Array }) => void): () => void
 }
diff --git a/desktop/connections.cjs b/desktop/connections.cjs
index dd2a9ed..55bbddf 100644
--- a/desktop/connections.cjs
+++ b/desktop/connections.cjs
@@ -1665,7 +1665,22 @@ function stopMcp() {
   for (const t of Object.values(MCP_TARGETS)) { try { t.bridge().command({ v: 1, mcp: 'stop' }); } catch { /* not connected */ } }
 }
 
+// SCRIPT-CONSOLE-01 (사용자 2026-11-09 18:21·18:22·18:24): 다리 기록(읽기) + 스크립트 콘솔 — desktop/bridge-console.cjs.
+// 같은 다리 서버(이미 있는 연결)와 같은 link-token(서명)을 쓴다. 허락 창(confirm)은 main.cjs가 dialog로 넣는다(없으면 AI 실행·자유 사용 거절).
+const bridgeConsole = require('./bridge-console.cjs').createBridgeConsole({
+  servers: { blender: blenderPicture, td: tdPicture, max: maxBridge, live: abletonBridge },
+  token: () => linkToken,
+  askAI: async ({ system, user }) => {
+    const reply = await postLocalAI({ model: currentModel(), stream: false, keep_alive: '2m', options: { temperature: 0.2, num_predict: 2048 },
+      messages: [{ role: 'system', content: system }, { role: 'user', content: user }] });
+    return { model: currentModel(), content: isPlainObject(reply) && isPlainObject(reply.message) && typeof reply.message.content === 'string' ? reply.message.content : '' };
+  },
+});
+const { bridgeLog, consoleRun, consoleAiFree, consoleStop, consoleState, consoleAskAI } = bridgeConsole;
+const setConsoleConfirm = (fn) => bridgeConsole.setConfirm(fn);
+
 module.exports = {
+  bridgeLog, consoleRun, consoleAiFree, consoleStop, consoleState, consoleAskAI, setConsoleConfirm,
   subscriptionOnlyEnv, PAID_API_ENV,
   mcpBuild, mcpUndo, mcpStatus, stopMcp, pictureAfterBuild, describePictureStatus, setPictureWaits, blenderPictureStatus, blenderPick, blenderAnalyze, tdAnalyze, maxBridgeWrites,
   localModels, setLocalModel, extractJson, CLI_MODELS,
diff --git a/desktop/main.cjs b/desktop/main.cjs
index 30a7a4a..9e104ea 100644
--- a/desktop/main.cjs
+++ b/desktop/main.cjs
@@ -97,13 +97,29 @@ function assertTrustedFrame(event) {
   }
 }
 
-for (const [channel, method] of [['cw:local-ai', 'askLocalAI'], ['cw:app-to-td', 'appToTd'], ['cw:local-ai-routes', 'askLocalAIRoutes'], ['cw:local-ai-plan', 'askLocalAIPlan'], ['cw:osc', 'sendOsc'], ['cw:motion', 'streamMotion'], ['cw:signals', 'streamSignals'], ['cw:blender', 'blenderRequest'], ['cw:td-view', 'tdView'], ['cw:td-watch', 'tdWatch'], ['cw:td-quality', 'tdQuality'], ['cw:td-set', 'tdSet'], ['cw:td-plug', 'tdPlug'], ['cw:td-unplug', 'tdUnplug'], ['cw:td-branch', 'tdBranch'], ['cw:td-unbranch', 'tdUnbranch'], ['cw:blender-set', 'blenderSet'], ['cw:blender-pick', 'blenderPick'], ['cw:td-pick', 'tdPick'], ['cw:blender-analyze', 'blenderAnalyze'], ['cw:td-analyze', 'tdAnalyze'], ['cw:blender-plug', 'blenderPlug'], ['cw:blender-unplug', 'blenderUnplug'], ['cw:blender-branch', 'blenderBranch'], ['cw:blender-unbranch', 'blenderUnbranch'], ['cw:blender-to-td', 'blenderToTd'], ['cw:ableton-set', 'abletonSet'], ['cw:local-models', 'localModels'], ['cw:local-model-set', 'setLocalModel'], ['cw:ableton-clip', 'abletonClip'], ['cw:ableton-read-clip', 'abletonReadClip'], ['cw:ableton-watch', 'abletonWatch'], ['cw:save-render', 'saveRender'], ['cw:ableton-audio-clip', 'abletonAudioClip'], ['cw:ableton-arrangement-clip', 'abletonArrangementClip'], ['cw:ableton-note', 'abletonNote'], ['cw:ableton-live-writes', 'abletonLiveWrites'], ['cw:max-bridge-writes', 'maxBridgeWrites'], ['cw:max-set', 'maxBridgeSet'], ['cw:max-new-patch', 'maxNewPatch'], ['cw:mcp-build', 'mcpBuild'], ['cw:mcp-undo', 'mcpUndo'], ['cw:mcp-status', 'mcpStatus']]) {
+for (const [channel, method] of [['cw:local-ai', 'askLocalAI'], ['cw:app-to-td', 'appToTd'], ['cw:local-ai-routes', 'askLocalAIRoutes'], ['cw:local-ai-plan', 'askLocalAIPlan'], ['cw:osc', 'sendOsc'], ['cw:motion', 'streamMotion'], ['cw:signals', 'streamSignals'], ['cw:blender', 'blenderRequest'], ['cw:td-view', 'tdView'], ['cw:td-watch', 'tdWatch'], ['cw:td-quality', 'tdQuality'], ['cw:td-set', 'tdSet'], ['cw:td-plug', 'tdPlug'], ['cw:td-unplug', 'tdUnplug'], ['cw:td-branch', 'tdBranch'], ['cw:td-unbranch', 'tdUnbranch'], ['cw:blender-set', 'blenderSet'], ['cw:blender-pick', 'blenderPick'], ['cw:td-pick', 'tdPick'], ['cw:blender-analyze', 'blenderAnalyze'], ['cw:td-analyze', 'tdAnalyze'], ['cw:blender-plug', 'blenderPlug'], ['cw:blender-unplug', 'blenderUnplug'], ['cw:blender-branch', 'blenderBranch'], ['cw:blender-unbranch', 'blenderUnbranch'], ['cw:blender-to-td', 'blenderToTd'], ['cw:ableton-set', 'abletonSet'], ['cw:local-models', 'localModels'], ['cw:local-model-set', 'setLocalModel'], ['cw:ableton-clip', 'abletonClip'], ['cw:ableton-read-clip', 'abletonReadClip'], ['cw:ableton-watch', 'abletonWatch'], ['cw:save-render', 'saveRender'], ['cw:ableton-audio-clip', 'abletonAudioClip'], ['cw:ableton-arrangement-clip', 'abletonArrangementClip'], ['cw:ableton-note', 'abletonNote'], ['cw:ableton-live-writes', 'abletonLiveWrites'], ['cw:max-bridge-writes', 'maxBridgeWrites'], ['cw:max-set', 'maxBridgeSet'], ['cw:max-new-patch', 'maxNewPatch'], ['cw:mcp-build', 'mcpBuild'], ['cw:mcp-undo', 'mcpUndo'], ['cw:mcp-status', 'mcpStatus'], ['cw:bridge-log', 'bridgeLog'], ['cw:console-run', 'consoleRun'], ['cw:console-ai-free', 'consoleAiFree'], ['cw:console-stop', 'consoleStop'], ['cw:console-state', 'consoleState'], ['cw:console-ask-ai', 'consoleAskAI']]) {
   ipcMain.handle(channel, (event, payload) => {
     assertTrustedFrame(event);
     return connections[method](payload);
   });
 }
 
+// SCRIPT-CONSOLE-01: AI 스크립트 실행 허락·"AI 콘솔 자유 사용" 켜기는 이 기본 창에서 사람만(화면 코드·AI는 대신 누를 수 없음).
+connections.setConsoleConfirm(async (q) => {
+  if (!mainWindow) return false;
+  const run = q.kind === 'ai-run';
+  const { response } = await dialog.showMessageBox(mainWindow, {
+    type: 'warning', noLink: true, defaultId: 0, cancelId: 0,
+    buttons: ['취소', run ? '이 글자 그대로 한 번 실행' : 'AI 자유 사용 켜기'],
+    title: run ? 'AI가 쓴 스크립트 실행' : 'AI 콘솔 자유 사용',
+    message: run
+      ? `${q.program}에서 AI가 쓴 스크립트를 실행할까요?\n되돌리기 안 됨 — 앱은 이 스크립트가 무엇을 바꾸는지 다 알 수 없어요. 시험 사본에서 먼저 하세요.`
+      : 'AI가 콘솔 스크립트를 하나씩 허락받지 않고 바로 실행하게 할까요?\n켜 있는 동안 모든 실행이 다리 기록에 보이고, 언제든 멈추기·끄기를 누를 수 있어요. 되돌리기 안 됨.',
+    detail: run ? `${q.code}\n\n(${q.length}자 · sha256 ${String(q.sha256).slice(0, 16)}…)` : '',
+  });
+  return response === 1;
+});
+
 // LIB-STORE-Q: 라이브러리 파일 저장소(문서/Creative-Workstation/Library). 렌더러는 글만 넘기고 경로는 정하지 못한다.
 let libraryStore = null;
 const libraryDir = () => path.join(app.getPath('documents'), 'Creative-Workstation', 'Library');
diff --git a/desktop/preload.cjs b/desktop/preload.cjs
index b85c181..71cea3e 100644
--- a/desktop/preload.cjs
+++ b/desktop/preload.cjs
@@ -64,6 +64,13 @@ contextBridge.exposeInMainWorld('creativeConnections', Object.freeze({
   mcpBuild: payload => ipcRenderer.invoke('cw:mcp-build', payload),
   mcpUndo: payload => ipcRenderer.invoke('cw:mcp-undo', payload),
   mcpStatus: () => ipcRenderer.invoke('cw:mcp-status'),
+  // SCRIPT-CONSOLE-01: 다리 기록(읽기) · 스크립트 콘솔(사람 실행 · AI는 허락 창이나 사람이 켠 자유 사용 중에만)
+  bridgeLog: payload => ipcRenderer.invoke('cw:bridge-log', payload),
+  consoleRun: payload => ipcRenderer.invoke('cw:console-run', payload),
+  consoleAiFree: payload => ipcRenderer.invoke('cw:console-ai-free', payload),
+  consoleStop: payload => ipcRenderer.invoke('cw:console-stop', payload),
+  consoleState: payload => ipcRenderer.invoke('cw:console-state', payload),
+  consoleAskAI: payload => ipcRenderer.invoke('cw:console-ask-ai', payload),
   blenderPlug: payload => ipcRenderer.invoke('cw:blender-plug', payload),
   blenderUnplug: payload => ipcRenderer.invoke('cw:blender-unplug', payload),
   blenderBranch: payload => ipcRenderer.invoke('cw:blender-branch', payload),
```

## 시험
- 이 diff를 적용한 채로: `node --test desktop/trust.test.cjs` 3/3 통과(새 IPC 6개 모두 엉뚱한 값 18종 → 모양 오류 또는 상태 `stopped`/`off`, 2초 안, 전역 안 더럽힘).
  처음에는 `consoleStop`·`consoleState` 답에 `status`가 없어 실패 → 모듈에 `status` 넣어 고침(이 PR에 포함).
- 모듈 자체: `desktop/bridge-console.test.cjs`(unit 10 + loopback 2) — 아래 보고서.
- 적용 뒤 총괄이 할 것: `tsc -b`, 전체 데스크톱 시험, e2e `bridge-console.spec.ts`(가짜 데스크톱이라 이 diff 없이도 돎).

## 실기기(승인 뒤, 시험 사본에서 — REAL-APP-INSTALL-01 범위)
보고서 `docs/working/pk-reports/BRIDGE-LOG.md` "실기기 순서".
