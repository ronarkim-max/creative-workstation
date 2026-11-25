'use strict';
// PK-01(독립 검토 #9): 부팅 기록은 **맨 먼저** — 다른 모듈 require가 죽어도(모듈 없음) 그 예외가 기록에 남게
const bootLog = require('./boot-log.cjs');
bootLog.installCrashHooks();
bootLog.phase('main-start', bootLog.processInfo());
// Renat Table (formerly Creative Workstation) desktop prototype shell. Loads the prebuilt Vite UI (built with base './')
// from resources/app/ui via file:, with no UI server or renderer Node/network access.
// Validated IPC delegates only fixed localhost connections to the main process.
const { app, BrowserWindow, dialog, session, ipcMain, shell } = require('electron');
// PK-20(FUSE-01 후속, 요청 PK-20-release-guards §1 승인 — 총괄 2026-11-09): Chromium 원격 디버깅 스위치는 퓨즈로 막히지 않는다 →
// Node 검사기가 안 켜져 있으면(=Playwright 시험이 아니면) 거절. 배포용 묶음은 검사기 퓨즈가 꺼져 늘 거절 · 시험용은 Playwright(--inspect + --remote-debugging-port)만 통과.
if (app.commandLine.hasSwitch('remote-debugging-port') || app.commandLine.hasSwitch('remote-debugging-pipe')) {
  let inspecting = false;
  try { inspecting = Boolean(require('node:inspector').url()); } catch { /* 검사기 없음 */ }
  if (!inspecting) { bootLog.phase('refused-remote-debugging'); app.exit(3); }
}
const connections = require('./connections.cjs');
const liveSoak = require('./live-soak.cjs');
const deviceLog = require('./device-log.cjs').fromEnv(); // DEVICE-KIT-01: CW_DEVICE_LOG가 있을 때만(시험용) — 없으면 null
// 우리 식 → 새 Max 패치: 앱이 쓴 .maxpat 파일을 운영체제로 연다(Max가 엶). openPath는 성공이면 '' (connections.cjs maxNewPatch)
connections.setMaxOpener((file) => shell.openPath(file));
const { createLibraryStore } = require('./library-store.cjs');
const { createSourceIntake } = require('./source-intake.cjs');
const { ensureLinkToken, releaseLinkToken } = require('./link-token.cjs');
const { createCompanion } = require('./download-companion.cjs');
bootLog.phase('main-loaded'); bootLog.loaded(); // 시작 보호 끝(모듈을 다 읽음)
const path = require('node:path');
const fs = require('node:fs');
const { fileURLToPath, pathToFileURL } = require('node:url');

const UI_DIR = path.join(__dirname, 'ui');
const INDEX = path.join(UI_DIR, 'index.html');

// CSP assumption: Chromium file: responses carry no HTTP headers, and Electron's
// webRequest.onHeadersReceived is not reliably invoked for file:, so a header-based CSP
// is not set here. Network is instead restricted below by onBeforeRequest (file: inside
// ui/, blob:, data: only), which also blocks remote scripts. desktop-package.ps1
// injects a meta CSP (including connect-src 'none') into the bundled entry page.

function isInsideUi(fileUrl) {
  try {
    // path.relative is case-insensitive on win32; query/hash are ignored by fileURLToPath.
    const rel = path.relative(UI_DIR, path.resolve(fileURLToPath(fileUrl)));
    return rel === '' || (rel.split(path.sep)[0] !== '..' && !path.isAbsolute(rel));
  } catch {
    return false;
  }
}

function isAllowedUrl(url) {
  let protocol;
  try {
    protocol = new URL(url).protocol;
  } catch {
    return false;
  }
  if (protocol === 'blob:' || protocol === 'data:') return true;
  return protocol === 'file:' && isInsideUi(url);
}

// PD-12 GAP-025: 권한은 전부 거절하고 **MIDI(sysex 없음)만** 우리 UI 화면에서 허락한다 — 사람이 "MIDI 장치 켜기"를 누를 때만 요청됨.
// 카메라·화면·위치·알림·sysex는 그대로 거절(마이크는 아래 MIC-INPUT-01 범위만).
// MIC-INPUT-01(사용자 2026-11-12 17:44 "마이크부터 구현해. 사용자가 켤 때만 … 원본 오디오는 저장·전송하지 않도록" — NIGHT-SENSOR-01의 "마이크 안 씀"을 이 범위만큼 바꿈):
// **소리(마이크)만** 우리 UI 화면에서 허락한다. 화면이 "마이크 켜기"를 누를 때만 요청하고, 소리는 화면 안에서 세기·음높이 숫자로만 쓰인다
// (이 다리·IPC로는 소리가 오지 않는다). 카메라가 하나라도 섞인 요청·화면 캡처·그 밖의 권한은 그대로 거절.
function allowPermission(permission, url, details) {
  if (typeof url !== 'string' || !isAllowedUrl(url) || !url.startsWith('file:')) return false;
  if (permission === 'midi') return true;
  if (permission !== 'media') return false;
  const d = details || {};
  // 독립 검토(Codex 2026-11-12) #1: 마이크는 **요청한 쪽을 직접** 확인한다 — 맨 위 창 주소로 대신하지 않는다.
  //  · 요청한 주소(details.requestingUrl)가 있어야 하고 그것이 우리 UI 화면이어야 한다(없으면 거절 — 창 주소로 채우지 않음)
  //  · 맨 위 프레임만(isMainFrame === true) — 안에 든 프레임(다른 출처든 아니든)은 거절
  //  · 확인 처리기가 주는 출처(securityOrigin·embeddingOrigin)가 있으면 file: 이어야 한다
  if (typeof d.requestingUrl !== 'string' || !isAllowedUrl(d.requestingUrl) || !d.requestingUrl.startsWith('file:')) return false;
  if (d.isMainFrame !== true) return false;
  for (const o of [d.securityOrigin, d.embeddingOrigin]) if (o !== undefined && !(typeof o === 'string' && o.startsWith('file:'))) return false;
  // 요청(request handler): mediaTypes 배열 — 정확히 ['audio']만. 확인(check handler): mediaType 글자 — 'audio'만. 둘이 함께 오면 둘 다 맞아야 한다.
  const byList = Array.isArray(d.mediaTypes) ? d.mediaTypes.length === 1 && d.mediaTypes[0] === 'audio' : null;
  const byType = d.mediaType !== undefined ? d.mediaType === 'audio' : null;
  if (byList === null && byType === null) return false;
  return byList !== false && byType !== false;
}

function hardenSession(ses) {
  ses.setPermissionRequestHandler((wc, permission, callback, details) => callback(allowPermission(permission, (details && details.requestingUrl) || (wc && wc.getURL && wc.getURL()), details)));
  ses.setPermissionCheckHandler((wc, permission, origin, details) => allowPermission(permission, (details && details.requestingUrl) || (wc && wc.getURL && wc.getURL()), permission === 'media' ? { ...(details || {}), ...((!details || details.securityOrigin === undefined) && typeof origin === 'string' && origin ? { securityOrigin: origin } : {}) } : details)); // 독립 검토 2차: 출처 칸이 **없을 때만** origin으로 채운다(null·빈 글자는 그대로 두어 거절되게)
  ses.webRequest.onBeforeRequest((details, callback) => {
    callback({ cancel: !isAllowedUrl(details.url) });
  });
  // Existing renderer Blob JSON download: always ask where to save (no savePath is set, so
  // nothing is written silently). The Windows native Save dialog asks before overwriting.
  // MUSIC-EXPORT-ONE-DIALOG(실제 Windows 2026-11-15, 사용자 "코드로 해결"): WAV 내보내기의 이벤트 로그는 WAV 옆으로 — 저장 창은 한 번(download-companion.cjs).
  const companion = createCompanion({
    now: () => Date.now(), tempDir: app.getPath('temp'), exists: (p) => fs.existsSync(p),
    move: (from, to) => { try { fs.renameSync(from, to); } catch { fs.copyFileSync(from, to, fs.constants.COPYFILE_EXCL); fs.rmSync(from, { force: true }); } },
    remove: (p) => fs.rmSync(p, { force: true }),
    ask: async (defaultPath) => { const r = await dialog.showSaveDialog(mainWindow, { title: 'Save file', defaultPath }); return r.canceled ? null : r.filePath || null; },
  });
  ses.on('will-download', (_event, item, contents) => {
    const name = item.getFilename();
    const owner = mainWindow;
    if (owner && contents === owner.webContents && /^creative-workstation-[ab]\.json$/.test(name)) {
      const pending = projectSaves.get(owner);
      if (pending) {
        pending.count++;
        item.once('done', (_e, state) => {
          pending.count--;
          if (state !== 'completed') pending.closeRequested = false;
          if (!pending.count && pending.closeRequested && !owner.isDestroyed()) owner.close();
        });
      }
    }
    const temp = companion.tempFor(name);
    if (temp) { item.setSavePath(temp); item.once('done', (_e, state) => { companion.logDone(state).catch(() => {}); }); return; }
    if (/\.wav$/i.test(name)) { companion.wavStarted(name); item.once('done', (_e, state) => { companion.wavDone(state, item.getSavePath()).catch(() => {}); }); }
    item.setSaveDialogOptions({
      title: 'Save file',
      defaultPath: path.join(app.getPath('downloads'), name),
    });
  });
  // SAVE-WIN-01: Windows에서 Chromium 내려받기가 파일을 남기지 않던 결함 → 화면은 바이트를 넘기고 메인이 저장 창으로 물은 뒤 쓴다(save-download.cjs)
  saveDownloadImpl = require('./save-download.cjs').createSaveDownload({
    companion, downloadsDir: () => app.getPath('downloads'),
    ask: async (defaultPath) => { const r = await dialog.showSaveDialog(mainWindow, { title: 'Save file', defaultPath }); return r.canceled ? null : r.filePath || null; },
    write: (p, bytes) => fs.writeFileSync(p, bytes),
    projectStart: () => { const s = mainWindow && projectSaves.get(mainWindow); if (s) s.count++; },
    projectEnd: (ok) => {
      const owner = mainWindow, s = owner && projectSaves.get(owner); if (!s) return;
      s.count--; if (!ok) s.closeRequested = false;
      if (!s.count && s.closeRequested && !owner.isDestroyed()) owner.close();
    },
  });
}

// Applies to every webContents, including any created unexpectedly.
app.on('web-contents-created', (_event, contents) => {
  contents.setWindowOpenHandler(() => ({ action: 'deny' }));
  const blockExternal = (event, url) => {
    if (!url.startsWith('file:') || !isInsideUi(url)) event.preventDefault();
  };
  contents.on('will-navigate', blockExternal);
  contents.on('will-redirect', blockExternal);
  contents.on('will-attach-webview', (event) => event.preventDefault());
});

const projectSaves = new WeakMap();
let mainWindow = null;

// file: origins are opaque, so require this exact window, its top frame, and entry file.
function assertTrustedFrame(event) {
  if (!mainWindow || event.sender !== mainWindow.webContents || !event.senderFrame ||
      event.senderFrame !== event.sender.mainFrame || event.senderFrame.url !== pathToFileURL(INDEX).href) {
    throw new Error('허용되지 않은 연결 요청입니다.');
  }
}

const aiLastLog = require('./ai-last-log.cjs').createAiLastLog({ dir: () => path.join(app.getPath('documents'), 'Creative-Workstation', 'logs'), mcpLast: () => connections.aiMcpLast() });
for (const [channel, method] of [['cw:local-ai', 'askLocalAI'], ['cw:app-to-td', 'appToTd'], ['cw:local-ai-routes', 'askLocalAIRoutes'], ['cw:local-ai-plan', 'askLocalAIPlan'], ['cw:local-ai-part', 'askLocalAIPart'], ['cw:local-ai-cancel', 'cancelLocalAI'], ['cw:ai-mcp-last', 'aiMcpLast'], ['cw:ai-mcp-undo', 'aiMcpUndo'], ['cw:ai-apps-check', 'aiAppsCheck'], ['cw:mcp-build-ai', 'mcpBuildAI'], ['cw:mcp-undo-ai', 'mcpUndoAI'], ['cw:mcp-ready', 'mcpReady'], ['cw:osc', 'sendOsc'], ['cw:motion', 'streamMotion'], ['cw:signals', 'streamSignals'], ['cw:seq', 'streamSeq'], ['cw:blender', 'blenderRequest'], ['cw:td-view', 'tdView'], ['cw:td-watch', 'tdWatch'], ['cw:td-quality', 'tdQuality'], ['cw:td-set', 'tdSet'], ['cw:td-plug', 'tdPlug'], ['cw:td-unplug', 'tdUnplug'], ['cw:td-branch', 'tdBranch'], ['cw:td-unbranch', 'tdUnbranch'], ['cw:blender-set', 'blenderSet'], ['cw:blender-pick', 'blenderPick'], ['cw:td-pick', 'tdPick'], ['cw:blender-analyze', 'blenderAnalyze'], ['cw:td-analyze', 'tdAnalyze'], ['cw:blender-plug', 'blenderPlug'], ['cw:blender-unplug', 'blenderUnplug'], ['cw:blender-branch', 'blenderBranch'], ['cw:blender-unbranch', 'blenderUnbranch'], ['cw:blender-to-td', 'blenderToTd'], ['cw:ableton-set', 'abletonSet'], ['cw:local-models', 'localModels'], ['cw:local-model-set', 'setLocalModel'], ['cw:laya-classify', 'layaClassify'], ['cw:ableton-clip', 'abletonClip'], ['cw:ableton-read-clip', 'abletonReadClip'], ['cw:ableton-watch', 'abletonWatch'], ['cw:save-render', 'saveRender'], ['cw:ableton-audio-clip', 'abletonAudioClip'], ['cw:ableton-arrangement-clip', 'abletonArrangementClip'], ['cw:ableton-note', 'abletonNote'], ['cw:ableton-live-writes', 'abletonLiveWrites'], ['cw:max-bridge-writes', 'maxBridgeWrites'], ['cw:max-set', 'maxBridgeSet'], ['cw:max-new-patch', 'maxNewPatch'], ['cw:mcp-build', 'mcpBuild'], ['cw:mcp-undo', 'mcpUndo'], ['cw:mcp-status', 'mcpStatus'], ['cw:td-auth', 'tdAuth']]) {
  ipcMain.handle(channel, (event, payload) => {
    assertTrustedFrame(event);
    // AI-LAST-LOG-01: 계획 부름마다 요청·답·검사·MCP 기록(문서\Creative-Workstation\logs\ai-last.json, 최근 5개)
    const run = method === 'askLocalAIPlan' ? () => aiLastLog.wrap(payload, () => connections[method](payload)) : () => connections[method](payload);
    return deviceLog ? deviceLog.wrap(channel, payload, run) : run();
  });
}

const flushStorage = () => { try { session.defaultSession.flushStorageData(); } catch { /* 이미 닫히는 중 */ } };
const rendererCrash = require('./renderer-crash.cjs').createRendererCrash({ log: bootLog.phase, flush: flushStorage, ask: (o) => dialog.showMessageBox(mainWindow, o) });
ipcMain.handle('cw:crash-note', (e) => { assertTrustedFrame(e); return rendererCrash.take(); });
let saveDownloadImpl = null; // SAVE-WIN-01: hardenSession(기본 세션)이 만듦
ipcMain.handle('cw:save-download', (e, a) => { assertTrustedFrame(e); return saveDownloadImpl ? saveDownloadImpl(a) : { ok: false, why: '저장 준비 전' }; });
ipcMain.handle('cw:autosave-flush', (e) => { assertTrustedFrame(e); return rendererCrash.flushNow(); });
require('./autosave-disk.cjs').wireApp(ipcMain, assertTrustedFrame, app); // 요청표 97
// DEVICE-KIT-01: 화면 쪽 시험 판정을 실기기 시험 기록에 — CW_DEVICE_LOG가 없으면 안 쓰고 { logged: false }(화면은 시험 단추를 숨김)
ipcMain.handle('cw:device-note', (event, payload) => {
  assertTrustedFrame(event);
  if (!deviceLog) return { logged: false };
  if (!payload || typeof payload !== 'object' || Array.isArray(payload) || JSON.stringify(payload).length > 4000) throw new TypeError('device note must be a small object');
  if (payload.ping === true) return { logged: true };
  deviceLog.note(payload);
  return { logged: true };
});

// LIB-STORE-Q: 라이브러리 파일 저장소(문서/Creative-Workstation/Library). 렌더러는 글만 넘기고 경로는 정하지 못한다.
let libraryStore = null;
// WIN-KIT-01: 시험 기록이 켜졌고 시험 라이브러리 폴더(CW_WIN_KIT_LIBRARY)가 있을 때만 그 폴더(사용자 문서 폴더를 건드리지 않음) — 아니면 원래 그대로
const PICTURE_PORT = require('./connections-picture.cjs').PICTURE.port; // WIN-KIT-01: 포트 가로채기 기록용(값만 읽음)
const winKit = require('./win-kit.cjs').createWinKit({ deviceLog, createLibraryStore });
const libraryDir = () => winKit.libraryDir(path.join(app.getPath('documents'), 'Creative-Workstation', 'Library'));
const getLibraryStore = () => (libraryStore ??= createLibraryStore(libraryDir()));
ipcMain.handle('cw:library-read', (event) => {
  assertTrustedFrame(event);
  try { return { ...winKit.timedLibrary('library-read', () => getLibraryStore().read()), where: libraryDir() }; } catch (e) { return { error: String(e && e.message || e), where: libraryDir() }; }
});
ipcMain.handle('cw:library-write', (event, json) => {
  assertTrustedFrame(event);
  try { return winKit.timedLibrary('library-write', () => getLibraryStore().write(json), typeof json === 'string' ? json.length : null); } catch (e) { return { ok: false, message: `파일에 쓰지 못했어요: ${String(e && e.message || e)}` }; }
});

// PK-16 (b) 분석 사본(PK16-Q1·Q2, 2026-11-09 13:59): 사람이 운영체제 열기 창에서 원본 .blend/.toe를 고름 → 원본 옆에 새 이름 사본(원본은 읽기만,
// 있으면 덮지 않음). 앱은 Blender·TD·Max에서 파일을 열지 않는다 — 사본 경로를 보여 주고 사람이 연다. 렌더러는 경로를 정하지 못함(열기 창만, 필터 종류만 고름).
// PK-15 요청 1절: .maxpat 사본은 데스크톱이 읽어 줌(readMaxpat — 기록한 사본과 그 폴더의 이름 맞는 이웃만).
let sourceIntake = null;
const getSourceIntake = () => (sourceIntake ??= createSourceIntake({
  storeFile: path.join(app.getPath('userData'), 'source-intakes.json'),
  pickFile: async (app) => {
    const all = { blender: { name: 'Blender', extensions: ['blend'] }, touchdesigner: { name: 'TouchDesigner', extensions: ['toe'] }, max: { name: 'Max patch', extensions: ['maxpat', 'maxhelp'] } };
    const r = await dialog.showOpenDialog(mainWindow, { title: '분석할 원본 고르기(옆에 사본을 만들어요 — 원본은 그대로)', properties: ['openFile'],
      filters: app && all[app] ? [all[app]] : [{ name: 'Blender · TouchDesigner · Max', extensions: ['blend', 'toe', 'maxpat', 'maxhelp'] }] });
    return r.canceled || !r.filePaths.length ? null : r.filePaths[0];
  },
}));
// (모양 주의: trust.test.cjs는 `['cw:…', '이름']` 짝을 connections.cjs 함수로 읽는다 — 이것은 source-intake.cjs 함수라 채널→이름 객체로 둔다.
//  같은 엉뚱한 값 시험은 source-intake.test.cjs "PK-16 신뢰 경계"가 한다.)
const SOURCE_INTAKE_IPC = { 'cw:source-intake-pick': 'pick', 'cw:source-intake-list': 'list', 'cw:source-intake-check': 'check', 'cw:source-intake-read-maxpat': 'readMaxpat' };
for (const [channel, method] of Object.entries(SOURCE_INTAKE_IPC)) {
  ipcMain.handle(channel, (event, payload) => {
    assertTrustedFrame(event);
    try { return getSourceIntake()[method](payload); } catch (e) { return { status: 'error', detail: String(e && e.message || e) }; }
  });
}

// TD -> us live link: start/stop are request/response IPC; each value then arrives as a push
// (cw:td-value) rather than a reply, since values keep coming after start() has already resolved.
// WIN-KIT-01 · CW-204: 대량 라이브러리 저장·읽기 시간(시험 기록 + 시험 라이브러리 폴더가 있을 때만 — 아니면 { status: 'off' }) · 따로 만든 시험 저장소에만 씀
ipcMain.handle('cw:win-kit-bulk', (event, json) => {
  assertTrustedFrame(event);
  if (!winKit.testLibrary) return { status: 'off', detail: '시험 기록·시험 라이브러리 폴더가 없어 하지 않았어요' }; // 보통 실행: 아무것도 안 함
  if (typeof json !== 'string' || json.length > 64 * 1024 * 1024) return { status: 'off', detail: '라이브러리 글(64MB 이하)이 아니라 하지 않았어요' };
  return winKit.bulkProbe(json);
});

ipcMain.handle('cw:td-link-start', (event) => {
  assertTrustedFrame(event);
  const sender = event.sender;
  return connections.startTdLink((value) => { if (!sender.isDestroyed()) sender.send('cw:td-value', value); });
});
ipcMain.handle('cw:td-link-stop', (event) => {
  assertTrustedFrame(event);
  return connections.stopTdLink();
});

// Max -> us live link: same shape (cw:max-value push channel).
ipcMain.handle('cw:max-link-start', (event) => {
  assertTrustedFrame(event);
  const sender = event.sender;
  return connections.startMaxLink((value) => { if (!sender.isDestroyed()) sender.send('cw:max-value', value); });
});
ipcMain.handle('cw:max-link-stop', (event) => {
  assertTrustedFrame(event);
  return connections.stopMaxLink();
});

// Blender -> us live link: same shape as the TD link above (cw:blender-value push channel).
ipcMain.handle('cw:blender-link-start', (event) => {
  assertTrustedFrame(event);
  const sender = event.sender;
  return connections.startBlenderLink((value) => { if (!sender.isDestroyed()) sender.send('cw:blender-value', value); });
});
ipcMain.handle('cw:blender-link-stop', (event) => {
  assertTrustedFrame(event);
  return connections.stopBlenderLink();
});

// External pictures (VISUAL-01): forward only the newest frame, at most `perSecond`, so a fast program can
// never flood the renderer; older undelivered frames are simply replaced.
function latestOnly(sender, channel, perSecond) {
  const minGap = 1000 / perSecond;
  let latest = null, lastSent = 0, timer = null;
  const flush = () => {
    timer = null;
    if (latest === null || sender.isDestroyed()) return;
    sender.send(channel, latest);
    latest = null; lastSent = Date.now();
  };
  return {
    offer(payload) { latest = payload; if (!timer) timer = setTimeout(flush, Math.max(0, minGap - (Date.now() - lastSent))); },
    stop() { if (timer) { clearTimeout(timer); timer = null; } latest = null; },
  };
}
const forwarders = new Map(); // channel -> latestOnly
function stopPictureForwarding(channel) {
  for (const [key, f] of forwarders) if (!channel || key === channel) { f.stop(); forwarders.delete(key); }
}
ipcMain.handle('cw:td-picture-start', (event) => {
  assertTrustedFrame(event);
  const sender = event.sender;
  stopPictureForwarding('cw:td-frame'); stopPictureForwarding('cw:td-values');
  const frames = latestOnly(sender, 'cw:td-frame', 30);
  forwarders.set('cw:td-frame', frames);
  const values = latestOnly(sender, 'cw:td-values', 30); // COMBINE-01: watched CHOP values, newest only
  forwarders.set('cw:td-values', values);
  return winKit.pictureStart(PICTURE_PORT, () => connections.startTdPicture(
    (jpeg) => { deviceLog?.frame('td', { bytes: jpeg.byteLength }); frames.offer(new Uint8Array(jpeg.buffer, jpeg.byteOffset, jpeg.byteLength)); },
    (state) => { deviceLog?.state('td-picture', state); winKit.pictureState(state); if (!sender.isDestroyed()) sender.send('cw:td-picture-state', state); },
    (structure) => { if (!sender.isDestroyed()) sender.send('cw:td-structure', structure); }, // already validated; TD sends only on change
    (thumb) => { if (!sender.isDestroyed()) sender.send('cw:td-thumb', { path: thumb.path, jpeg: new Uint8Array(thumb.jpeg.buffer, thumb.jpeg.byteOffset, thumb.jpeg.byteLength) }); }, // TD caps these at 8/s
    (list) => values.offer(list),
  ));
});
ipcMain.handle('cw:td-picture-stop', (event) => {
  assertTrustedFrame(event);
  stopPictureForwarding('cw:td-frame'); stopPictureForwarding('cw:td-values');
  return connections.stopTdPicture();
});
ipcMain.handle('cw:blender-picture-start', (event) => {
  assertTrustedFrame(event);
  const sender = event.sender;
  stopPictureForwarding('cw:blender-frame');
  const frames = latestOnly(sender, 'cw:blender-frame', 15); // raw RGBA is heavier than JPEG
  forwarders.set('cw:blender-frame', frames);
  return connections.startBlenderPicture(
    (raw) => (deviceLog?.frame('blender', { width: raw.width, height: raw.height, seq: raw.seq }), frames.offer({ width: raw.width, height: raw.height, rgba: new Uint8Array(raw.rgba.buffer, raw.rgba.byteOffset, raw.rgba.byteLength), seq: raw.seq, session: raw.session })), // PK-06 (a)
    (state) => { deviceLog?.state('blender-picture', state); if (!sender.isDestroyed()) sender.send('cw:blender-picture-state', state); },
    (structure) => { if (!sender.isDestroyed()) sender.send('cw:blender-structure', structure); }, // validated, sent only on change
  );
});
ipcMain.handle('cw:blender-picture-status', (event) => { assertTrustedFrame(event); return connections.blenderPictureStatus(); }); // PK-02 요청 승인
ipcMain.handle('cw:blender-picture-stop', (event) => {
  assertTrustedFrame(event);
  stopPictureForwarding('cw:blender-frame');
  return connections.stopBlenderPicture();
});

// Ableton Live · Max 9 (2026-11-07): structure + live values + answers, same as Blender (no picture).
for (const [name, start, stop] of [['ableton', 'startAbleton', 'stopAbleton'], ['max', 'startMaxBridge', 'stopMaxBridge']]) {
  ipcMain.handle(`cw:${name}-start`, (event) => {
    assertTrustedFrame(event);
    const sender = event.sender;
    stopPictureForwarding(`cw:${name}-values`);
    const values = latestOnly(sender, `cw:${name}-values`, 15);
    forwarders.set(`cw:${name}-values`, values);
    stopPictureForwarding(`cw:${name}-watched`);
    const watched = latestOnly(sender, `cw:${name}-watched`, 15); // PD-08A A3: 앱이 고른 Live 값들
    forwarders.set(`cw:${name}-watched`, watched);
    return connections[start](
      (state) => { if (!sender.isDestroyed()) sender.send(`cw:${name}-state`, state); },
      (structure) => { if (!sender.isDestroyed()) sender.send(`cw:${name}-structure`, structure); },
      (list, watch) => { values.offer(list); if (watch && name === 'ableton') watched.offer(watch); },
    );
  });
  ipcMain.handle(`cw:${name}-stop`, (event) => { assertTrustedFrame(event); stopPictureForwarding(`cw:${name}-values`); return connections[stop](); });
}

// AI-MODELS-02(사용자 2026-11-16 10:07 "다른 ai 모델도 추가 … ai와 완벽한 협업"): 이 컴퓨터에 있는 AI(Ollama·구독 CLI·Laya)를 찾아 역할마다 고름.
// 사람이 고른 역할 모델은 앱 설정 파일(userData/ai-models.json — 작품 데이터 아님). 찾기는 화면이 'AI 모델' 칸을 열 때만(127.0.0.1).
const { createAiModels } = require('./ai-models.cjs');
let aiModels = null;
const getAiModels = () => (aiModels ??= createAiModels({ storeFile: path.join(app.getPath('userData'), 'ai-models.json'), listModels: () => connections.localModels(), layaHealth: () => connections.layaHealth(), cliNames: () => connections.cliModels().map((m) => m.name) }));
connections.setRoleResolver((role, def) => getAiModels().resolve(role, def));
ipcMain.handle('cw:ai-models-status', (event, payload) => { assertTrustedFrame(event); return Promise.resolve().then(() => getAiModels().status(payload, connections.defaultModel())).catch((e) => ({ status: 'error', detail: String(e && e.message || e) })); });
ipcMain.handle('cw:ai-model-role-set', (event, payload) => { assertTrustedFrame(event); return Promise.resolve().then(() => getAiModels().setRole(payload, connections.defaultModel())).catch((e) => ({ status: 'error', detail: String(e && e.message || e) })); });

// APP-RUN-01(사용자 2026-11-16): TD·Blender·Max를 최소화 창으로 켜 두고 연결을 지킴 — 편집 탭 열고 닫기와 무관.
// 연결 검사 = 그 앱의 다리가 우리 서버에 붙어 있나(picture/bridge health). 끊기면 알림(아래 reconnect).
const { createAppRunner, windowsMinimizedLaunch, windowsRestore } = require('./app-runner.cjs');
const { processRunning } = require('./app-autoopen.cjs'); // AUTO-OPEN-01
const APP_HEALTH = { touchdesigner: () => require('./connections-td.cjs').tdPicture.health(), blender: () => require('./connections-blender.cjs').blenderPicture.health(), max: () => require('./connections-live-max.cjs').maxBridge.health() };
const appRunner = createAppRunner({
  env: process.env, exists: (f) => { try { return fs.statSync(f).isFile(); } catch { return false; } },
  integrations: [path.join(__dirname, '..', '..', 'integrations'), path.join(__dirname, '..', 'integrations')].find((d) => fs.existsSync(d)) || '',
  launch: windowsMinimizedLaunch(require('node:child_process').spawn, process.platform),
  probe: async (a) => APP_HEALTH[a]().state !== 'disconnected',
  running: processRunning, restore: windowsRestore(require('node:child_process').spawn, process.platform),
  freshCopy: require('./max-fresh.cjs').freshMaxCopy,
  reconnect: (a) => { if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('cw:app-run-reconnect', a); }, // 우리 포트는 늘 기다림 → 화면에 알리기만
});
appRunner.onStatus((list) => { if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('cw:app-run-state', list); });
ipcMain.handle('cw:app-run-start', (event, payload) => { assertTrustedFrame(event); appRunner.run(); return appRunner.start(payload); });
ipcMain.handle('cw:app-run-stop', (event, payload) => { assertTrustedFrame(event); return appRunner.stop(payload); });
ipcMain.handle('cw:app-run-status', (event) => { assertTrustedFrame(event); return appRunner.status(); });
// AUTO-OPEN-01(사용자 11-21 09:26 "우리 앱을 키면은 터치 디자이너랑 맥스가 자동으로 열리게"): 설정(기본 켬)이면 앱 시작 때 설치된 TD·Max를 뒤에서 켬 + Claude 부르기 전에 깨움
require('./rt-debug.cjs').wire(ipcMain, assertTrustedFrame); // RT-TDR-01
require('./soak-log.cjs').wireApp(ipcMain, assertTrustedFrame, app); // SOAK-01
const autoOpen = require('./app-autoopen.cjs').wireAutoOpen({ ipcMain, assertTrustedFrame, runner: appRunner, ensure: (t) => connections.mcpEnsure(t), file: () => path.join(app.getPath('userData'), 'app-autoopen.json') });

// BLEND-EMBED-01(#112): 배포본 안 Blender(창 없음·공장 설정·자동 실행 끔)를 다른 프로세스로 — 화면은 줄 JSON 요청만(GPL 경계: 앱은 bpy를 불러들이지 않음).
// 3D 계산은 그 프로세스에서 돌아 이 프로세스·오디오를 막지 않는다. 켜기는 첫 요청 때(앱 시작 때 켜지 않음).
const { createBlenderSidecar } = require('./blender-sidecar.cjs');
let blendCar = null;
const makeBlendCar = () => createBlenderSidecar({
  env: process.env || {}, platform: process.platform, resources: path.join(__dirname, '..'),
  integrations: [path.join(__dirname, '..', '..', 'integrations'), path.join(__dirname, '..', 'integrations')].find((d) => fs.existsSync(d)) || '',
  exists: (f) => { try { return fs.statSync(f).isFile(); } catch { return false; } },
  spawn: require('node:child_process').spawn, makeProfile: () => fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'cw-blender-profile-')),
});
const getBlendCar = () => (blendCar ??= (() => {
  const car = makeBlendCar();
  car.onStatus((s) => { if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('cw:blend-state', s); });
  return car;
})());
ipcMain.handle('cw:blend-status', (event) => { assertTrustedFrame(event); return getBlendCar().status(); });
// AI-MCP-01(11-18 "항상 MCP"): Claude 부름마다 MCP 다리
// 프록시는 PATH의 node로(없으면 이 실행 파일을 node로 — 시험용 묶음만)
{
  const { createAiMcp, lazyCar } = require('./ai-mcp.cjs');
  const findNode = () => {
    try {
      const r = require('node:child_process').spawnSync(process.platform === 'win32' ? 'where' : 'which', ['node'], { timeout: 4000, windowsHide: true, encoding: 'utf8' });
      const first = (r.stdout || '').split(/\r?\n/).find((l) => l.trim());
      if (r.status === 0 && first) return { command: first.trim() };
    } catch { /* 아래 */ }
    return process.versions.electron ? { command: process.execPath, env: { ELECTRON_RUN_AS_NODE: '1' } } : { command: process.execPath };
  };
  const pdLink = require('./pd-main.cjs').setupPd({ ipcMain, window: () => mainWindow, assertTrustedFrame, channels: { fudi: 'cw:pd-fudi', ask: 'cw:pd-ask' } }); // PD-LITE-01: 앱 안 Pd FUDI 다리
  connections.setTdAuthStore(require('./td-auth.cjs').createTdAuthStore({ file: path.join(app.getPath('userData'), 'td-mcp-auth.bin'), fs, safe: require('electron').safeStorage })); // TD-TOKEN-01: TD 허가 암호화 기억
  require('./td-back.cjs').setupTdBack({ ipcMain, window: () => mainWindow, assertTrustedFrame, channels: { listen: 'cw:td-back-listen', push: 'cw:td-back' } });
  const workLink = require('./app-work-main.cjs').setupAppWork({ ipcMain, window: () => mainWindow, assertTrustedFrame, channel: 'cw:app-work-ask' }); // LIVE-BUILD-01: AI가 앱 안 작품에 바로 짓기
  connections.setAiMcp(createAiMcp({ hub: connections.hubRequest, ensure: connections.mcpEnsure, car: lazyCar(getBlendCar), pd: pdLink, work: workLink, wake: (t) => autoOpen.wake(t), node: findNode }));
}
// 합침: 화면은 앱 관리 폴더(userData/blend-scenes) 안 **이름**만 보냄 — 절대 경로는 여기서만 정함(blend-store.cjs). 가져오기는 원본을 읽기만 해 사본으로.
const { createBlendStore } = require('./blend-store.cjs');
let blendStore = null;
const getBlendStore = () => (blendStore ??= createBlendStore({
  dir: blendDir(), fs, car: getBlendCar(), makeAnalysisCar: makeBlendCar, // #111 첨부 읽기는 따로 켠 실행기로(편집 중인 장면과 섞이지 않음)
  examples: ((d) => ({ test: process.env?.CW_TEST_BLEND || '', empty: path.join(d, 'empty.blend') }))(path.join([path.join(__dirname, '..', '..', 'integrations'), path.join(__dirname, '..', 'integrations')].find((d) => fs.existsSync(d)) || '', 'blender-embed', 'examples')), // empty: 빈 장면
  attachedBlend: (id) => attachStore.blendPath(id), // AI-ATTACH-01: 첨부한 .blend를 첫 장면으로(그 사본에서 다시 사본)
  pickFile: async () => {
    const r = await dialog.showOpenDialog(mainWindow, { title: 'Blender 장면 가져오기(앱 안에 사본을 만들어요 — 원본은 그대로)', properties: ['openFile'], filters: [{ name: 'Blender', extensions: ['blend'] }] });
    return r.canceled || !r.filePaths.length ? null : r.filePaths[0];
  },
}));
// OPEN-BLEND-NEAR-01: near = 작품 파일 옆 .blend 중 지문 같은 것만 사본으로(blend-near.cjs)
const blendDir = () => path.join(app.getPath('userData'), 'blend-scenes');
for (const [ch, f] of Object.entries({ request: (p) => getBlendStore().request(p), import: (p) => getBlendStore().importScene(p), analyze: (p) => getBlendStore().analyze(p), 'render-image': (p) => getBlendStore().renderImage(p), reset: () => getBlendCar().reset(), near: (p) => require('./blend-near.cjs').bringNear({ dir: blendDir(), fs }, p) })) ipcMain.handle(`cw:blend-${ch}`, (event, payload) => { assertTrustedFrame(event); return f(payload); });
// AI-ATTACH-01(사용자 11-20 23:03): 첫 짓기 첨부 — 열기 창에서 고른 파일의 사본만 userData/ai-attach에(원본은 읽기만 · 화면은 이름만 앎)
const attachStore = require('./ai-attach.cjs').createAttachStore({ dir: path.join(app.getPath('userData'), 'ai-attach'), fs, path, crypto: require('node:crypto'),
  pickFiles: async () => { const r = await dialog.showOpenDialog(mainWindow, { title: 'AI에게 보여 줄 파일 고르기(사본을 만들어요 — 원본은 그대로)', properties: ['openFile', 'multiSelections'] }); return r.canceled ? [] : r.filePaths; } });
connections.setAttachStore(attachStore);
const attachCall = (f) => Promise.resolve().then(f).catch((e) => ({ status: 'error', why: String((e && e.message) || e) }));
ipcMain.handle('cw:attach-pick', (event) => { assertTrustedFrame(event); return attachCall(() => attachStore.pick()); }); // 틀린 입력은 { status: 'error', why }로(던지지 않음)
ipcMain.handle('cw:attach-read', (event, payload) => { assertTrustedFrame(event); return attachCall(() => attachStore.read(payload)); }); // 틀린 입력은 { status: 'error', why }로(던지지 않음)
ipcMain.handle('cw:attach-derived', (event, payload) => { assertTrustedFrame(event); return attachCall(() => attachStore.putDerived(payload)); }); // 틀린 입력은 { status: 'error', why }로(던지지 않음)

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    // WIN-MIN-01(ASSUMPTION 2026-11-18, PC 실측 CW-906·PK-19): 467×389 창에서 조작 40여 개가 닿을 수 없었음. 화면 시험이 지키는 가장 작은 크기는
    // 940×640(e2e/pk19-access — 랜덤 구조·배율 2) → 창 바깥 크기 960×700(1920 화면의 반쪽 붙이기 = 960은 그대로 됨)보다 작게 줄지 않게
    minWidth: 960,
    minHeight: 700,
    title: 'Renat Table — prototype',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      sandbox: true,
      nodeIntegration: false,
      contextIsolation: true,
      // real-app 2026-11-09(사용자 PC, 실행본 295eff8): Blender를 전체 화면으로 앞에 두자 가려진 앱 창의 화면 갱신·타이머가 10분 넘게 멈춰
      // 다시 이어진 Blender 그림도 '기다리는 중'으로 남았다(앞으로 가져오자 바로 초당 10장). 그물(MESH-01 10번/초)·소리 고르기 탭·외부 값
      // 잇기도 같은 렌더러 타이머로 돌아 — 사람이 TD·Blender·Live를 앞에 두고 일하는 동안 멈추면 안 됨. 그림 그리기는 창이 보일 때만(rAF) 그대로.
      backgroundThrottling: false,
    },
  });
  const win = mainWindow;
  const saves = { count: 0, closeRequested: false };
  projectSaves.set(win, saves);
  win.on('close', (event) => {
    if (saves.count) { saves.closeRequested = true; event.preventDefault(); }
  });
  win.on('page-title-updated', (event) => event.preventDefault());
  win.once('ready-to-show', () => { bootLog.phase('ready-to-show'); win.show(); });
  win.webContents.on('did-finish-load', () => bootLog.phase('did-finish-load'));
  // PK-01 요청 승인(§16.3): preload·renderer·다리 단계 — 기록은 CW_BOOT_LOG 있을 때만(사용자 실행본은 동작 같음)
  win.webContents.on('preload-error', (_e, preloadPath, error) => bootLog.phase('preload-error', { preloadPath, message: String((error && error.message) || error) }));
  rendererCrash.watch(win, () => win.loadFile(INDEX).catch(() => {})); // CRASH-REC-01
  if (bootLog.enabled) win.webContents.on('did-finish-load', () => {
    win.webContents.executeJavaScript("({ bridge: typeof window.creativeConnections === 'object', root: (document.getElementById('root')?.childElementCount ?? 0) })")
      .then((r) => bootLog.phase('renderer-check', r), (e) => bootLog.phase('renderer-check', { error: String(e) }));
  });
  win.on('closed', () => {
    if (mainWindow === win) mainWindow = null;
  });
  win.webContents.on('did-fail-load', (_event, code, description, url, isMainFrame) => {
    bootLog.phase('did-fail-load', { code, description, url });
    if (!isMainFrame || code === -3) return; // -3 = ERR_ABORTED (superseded navigation)
    // Local-only message; the window may still be hidden, so quit rather than leave it invisible.
    dialog.showErrorBox(
      'Renat Table could not load',
      'The interface failed to load (' + description + ', code ' + code + ').\n' + url +
        '\n\nCheck that resources/app/ui/index.html exists and was built with a relative base.'
    );
    app.quit();
  });
  // Failures are reported by did-fail-load above; avoid an unhandled rejection.
  win.loadFile(INDEX).catch(() => {});
}

const gotLock = app.requestSingleInstanceLock();
bootLog.phase('single-instance-lock', { gotLock });
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    winKit.secondInstance(); // WIN-KIT-01 · CW-203 창 중복(시험 기록이 켜졌을 때만 남김)
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
  });

  app.on('will-quit', () => { connections.closeMotionStream(); connections.stopTdLink(); connections.stopMaxLink(); connections.stopBlenderLink(); stopPictureForwarding(); connections.stopTdPicture(); connections.stopBlenderPicture(); connections.stopMcp(); appRunner.dispose(); if (blendCar) blendCar.dispose(); });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });

  app.whenReady().then(() => {
    bootLog.phase('app-ready');
    hardenSession(session.defaultSession);
    // PORT-TOKEN-Q: 이번 실행의 연결 비밀 값(TD·Blender가 인사로 보냄). 파일을 못 쓰면 예전처럼(비밀 값 없이) — 연결이 아예 안 되는 것보다 낫다고 봄
    // TD-TOKEN-OWNER-01: 다른 실행본이 살아서 주인이면 그 값을 같이 씀(덮어서 그 앱의 TD 연결을 깨지 않음)
    try { const dir = [path.join(__dirname, '..', '..', 'integrations'), path.join(__dirname, '..', 'integrations')].find((d) => fs.existsSync(d)); if (dir) bootLog.phase('bridge-home', require('./bridge-home.cjs').syncBridgeHome({ srcDir: dir }).files); } catch (e) { bootLog.phase('bridge-home', { error: String(e && e.message) }); } // CW-BRIDGE-HOME: TD 다리를 고정 자리에
    try { const t = ensureLinkToken(); connections.setLinkToken(t.token); if (t.adopted) bootLog.phase('link-token-adopted'); app.on('will-quit', () => releaseLinkToken()); } catch (e) { console.error('link token not written; links accept any local program', e); }
    // 자동 저장을 2초마다 디스크로(까닭: renderer-crash.cjs 머리말)
    setInterval(flushStorage, 2000).unref();
    app.on('before-quit', flushStorage);
    bootLog.phase('session-hardened');
    createWindow();
    // AUTO-OPEN-01: 창이 뜬 뒤 잠깐 쉬고(부팅을 늦추지 않게) 설치된 TD·Max를 뒤에서 켬 — 설정에서 끌 수 있음
    setTimeout(() => { autoOpen.atStartup().then((r) => bootLog.phase('auto-open', { result: JSON.stringify(r).slice(0, 200) })).catch(() => null); }, 3000).unref();
    bootLog.phase('window-created');
    // PK-03 3A-PK03 실기기 시험용(CW_LIVE_SOAK가 있을 때만 — 없으면 아무 일도 안 함): live-soak.cjs 머리말
    const soak = liveSoak.startFromEnv(connections);
    if (soak) { bootLog.phase('live-soak-started'); app.on('will-quit', () => soak.stop('app-quit')); }
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });
}
