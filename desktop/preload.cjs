'use strict';
const {contextBridge, ipcRenderer, webUtils} = require('electron');
// One bounded capability per method. Never expose IPC, shell, or filesystem access.
contextBridge.exposeInMainWorld('creativeConnections', Object.freeze({
  askLocalAI: payload => ipcRenderer.invoke('cw:local-ai', payload),
  // LIB-STORE-Q: 라이브러리 글 읽기·쓰기(위치는 앱이 정함 — 렌더러는 경로를 못 고름)
  libraryRead: () => ipcRenderer.invoke('cw:library-read'),
  libraryWrite: json => ipcRenderer.invoke('cw:library-write', json),
  askLocalAIRoutes: payload => ipcRenderer.invoke('cw:local-ai-routes', payload),
  askLocalAIPlan: payload => ipcRenderer.invoke('cw:local-ai-plan', payload),
  askLocalAIPart: payload => ipcRenderer.invoke('cw:local-ai-part', payload), // SPEED-PAR-01
  cancelLocalAI: () => ipcRenderer.invoke('cw:local-ai-cancel'), // AI-BUILD-STOP-01
  aiAppsCheck: (apps) => ipcRenderer.invoke('cw:ai-apps-check', apps), // PICK-APPS-01: 고른 앱이 붙는지 긴 부름 전에
  aiMcpLast: () => ipcRenderer.invoke('cw:ai-mcp-last'), // AI-MCP-01: 마지막 AI 부름이 MCP로 무엇을 했나
  aiMcpUndo: () => ipcRenderer.invoke('cw:ai-mcp-undo'), // AI-MCP-01: 그 부름이 바깥에 지은 것을 되돌림
  sendOsc: payload => ipcRenderer.invoke('cw:osc', payload),
  streamMotion: payload => ipcRenderer.invoke('cw:motion', payload),
  streamSignals: payload => ipcRenderer.invoke('cw:signals', payload),
  streamSeq: payload => ipcRenderer.invoke('cw:seq', payload),
  startTdLink: () => ipcRenderer.invoke('cw:td-link-start'),
  stopTdLink: () => ipcRenderer.invoke('cw:td-link-stop'),
  // Push channel: TD keeps sending after start() already resolved, so values arrive as events, not replies.
  onTdValue: callback => {
    const handler = (_event, value) => callback(value);
    ipcRenderer.on('cw:td-value', handler);
    return () => ipcRenderer.removeListener('cw:td-value', handler);
  },
  startMaxLink: () => ipcRenderer.invoke('cw:max-link-start'),
  stopMaxLink: () => ipcRenderer.invoke('cw:max-link-stop'),
  onMaxValue: callback => {
    const handler = (_event, value) => callback(value);
    ipcRenderer.on('cw:max-value', handler);
    return () => ipcRenderer.removeListener('cw:max-value', handler);
  },
  // APP-RUN-01: 외부 앱 뒤에서 켜 두기·연결 지키기(탭 열고 닫기와 무관)
  appRunStart: payload => ipcRenderer.invoke('cw:app-run-start', payload),
  appRunStop: payload => ipcRenderer.invoke('cw:app-run-stop', payload),
  appRunStatus: () => ipcRenderer.invoke('cw:app-run-status'),
  appAutoGet: () => ipcRenderer.invoke('cw:app-auto-get'),
  appAutoSet: payload => ipcRenderer.invoke('cw:app-auto-set', payload),
  // BLEND-EMBED-01: 내장 Blender 실행기(창 없음) — 줄 JSON 요청(app/src/loop/blend-sidecar.ts)
  blendStatus: () => ipcRenderer.invoke('cw:blend-status'),
  blendRequest: payload => ipcRenderer.invoke('cw:blend-request', payload),
  blendReset: () => ipcRenderer.invoke('cw:blend-reset'),
  blendImport: payload => ipcRenderer.invoke('cw:blend-import', payload),
  exampleList: () => ipcRenderer.invoke('cw:example-list'), // LIB-PROJECTS-01: 앱에 든 예시 작품(라이브러리 '프로젝트')
  exampleOpen: id => ipcRenderer.invoke('cw:example-open', id),
  blendAdoptFile: payload => ipcRenderer.invoke('cw:blend-adopt-file', payload), // D8-A: Blender 창에서 고쳐 저장한 .blend를 그대로 새 사본으로(그 파일은 읽기만)
  blendAnalyze: payload => ipcRenderer.invoke('cw:blend-analyze', payload),
  blendRenderImage: payload => ipcRenderer.invoke('cw:blend-render-image', payload),
  blendMeshGc: payload => ipcRenderer.invoke('cw:blend-mesh-gc', payload), // D8-CKPT-LIFE: 메시 기록 정리(상태 · 격리 · 되돌리기 · 기한 지난 것 지우기 — 경로는 데스크톱만)
  rtDebug: () => ipcRenderer.invoke('cw:rt-debug'), // RT-TDR-01: 실시간 3D 시험 손잡이(앱을 켤 때 CW_RT_OFF·CW_RT_FORCE)
  soakConfig: () => ipcRenderer.invoke('cw:soak-config'), // SOAK-01: 앱을 켤 때 CW_SOAK가 있으면 장시간 구동 기록 설정(없으면 null)
  soakWrite: payload => ipcRenderer.invoke('cw:soak-write', payload), // SOAK-01: 표본·결과를 문서\Creative-Workstation\logs에(CW_SOAK일 때만)
  // OPEN-BLEND-NEAR-01: 사람이 고른 작품 파일(File)의 경로는 여기서만 읽음(화면은 경로를 지어내지 못함) — 그 옆 .blend에서 지문이 같은 사본만 가져옴
  blendNear: (file, copies) => ipcRenderer.invoke('cw:blend-near', { project: (() => { try { return webUtils.getPathForFile(file) } catch { return '' } })(), copies }),
  // AI-ATTACH-01: 첫 짓기 첨부(열기 창 · 사본만 · 화면은 이름만) — 장면 뽑기용 읽기 · 뽑은 장면·측정 글 돌려주기
  attachPick: () => ipcRenderer.invoke('cw:attach-pick'),
  attachRead: payload => ipcRenderer.invoke('cw:attach-read', payload),
  attachDerived: payload => ipcRenderer.invoke('cw:attach-derived', payload),
  // PD-LITE-01: 앱 안 Pd — FUDI 다리가 받은 문장 · AI MCP가 묻는 것(mark·graph·revert)과 그 답
  onPdFudi: callback => { const handler = (_event, batch) => callback(batch); ipcRenderer.on('cw:pd-fudi', handler); return () => ipcRenderer.removeListener('cw:pd-fudi', handler); },
  onAppWorkAsk: callback => { const handler = (_event, q) => callback(q); ipcRenderer.on('cw:app-work-ask', handler); return () => ipcRenderer.removeListener('cw:app-work-ask', handler); },
  appWorkAnswer: answer => ipcRenderer.invoke('cw:app-work-answer', answer),
  // CM-06: Code Mode 후보를 기존 AI 카드로 · 사람이 채택·부분 채택·되돌리기(cm-adopt-main.cjs)
  onCmRun: callback => { const handler = (_event, x) => callback(x); ipcRenderer.on('cw:cm-run', handler); return () => ipcRenderer.removeListener('cw:cm-run', handler); },
  cmAdopt: payload => ipcRenderer.invoke('cw:cm-adopt', payload),
  codeModeSet: (on, mode, next) => ipcRenderer.invoke('cw:code-mode-set', { on, ...(mode ? { mode } : {}), ...(next !== undefined ? { next } : {}) }), // D5: AI 길 Auto·Direct·Code Mode + 다음 부름 한 번(cm-setting.cjs가 모양 검사)
  onPdAsk: callback => { const handler = (_event, q) => callback(q); ipcRenderer.on('cw:pd-ask', handler); return () => ipcRenderer.removeListener('cw:pd-ask', handler); },
  pdAnswer: payload => ipcRenderer.invoke('cw:pd-answer', payload),
  saveDownload: (name, bytes) => ipcRenderer.invoke('cw:save-download', { name, bytes }), // SAVE-WIN-01: 화면 내려받기 → 메인이 저장 창으로 묻고 씀(경로는 사람이 고름)
  pdPortMaxpat: maxpat => ipcRenderer.invoke('cw:pd-port-maxpat', { maxpat }), // AIX-1: Max 패치 → Pd 글 + 의미 계약(앱에 넣지는 않음)
  onBlendState: callback => {
    const handler = (_event, state) => callback(state);
    ipcRenderer.on('cw:blend-state', handler);
    return () => ipcRenderer.removeListener('cw:blend-state', handler);
  },
  onAppRunState: callback => {
    const handler = (_event, list) => callback(list);
    ipcRenderer.on('cw:app-run-state', handler);
    return () => ipcRenderer.removeListener('cw:app-run-state', handler);
  },
  onAppRunReconnect: callback => {
    const handler = (_event, app) => callback(app);
    ipcRenderer.on('cw:app-run-reconnect', handler);
    return () => ipcRenderer.removeListener('cw:app-run-reconnect', handler);
  },
  blenderRequest: payload => ipcRenderer.invoke('cw:blender', payload),
  startBlenderLink: () => ipcRenderer.invoke('cw:blender-link-start'),
  stopBlenderLink: () => ipcRenderer.invoke('cw:blender-link-stop'),
  onBlenderValue: callback => {
    const handler = (_event, value) => callback(value);
    ipcRenderer.on('cw:blender-value', handler);
    return () => ipcRenderer.removeListener('cw:blender-value', handler);
  },
  // TD's real picture (VISUAL-01): JPEG bytes pushed by main, newest only.
  startTdPicture: () => ipcRenderer.invoke('cw:td-picture-start'),
  stopTdPicture: () => ipcRenderer.invoke('cw:td-picture-stop'),
  onTdFrame: callback => {
    const handler = (_event, jpeg) => callback(jpeg);
    ipcRenderer.on('cw:td-frame', handler);
    return () => ipcRenderer.removeListener('cw:td-frame', handler);
  },
  tdView: payload => ipcRenderer.invoke('cw:td-view', payload),
  tdPick: payload => ipcRenderer.invoke('cw:td-pick', payload),
  tdWatch: payload => ipcRenderer.invoke('cw:td-watch', payload),
  onTdValues: callback => {
    const handler = (_event, values) => callback(values);
    ipcRenderer.on('cw:td-values', handler);
    return () => ipcRenderer.removeListener('cw:td-values', handler);
  },
  // TD-BACK-01: TD가 계산해 /cw/td/<이름>으로 보내는 값(127.0.0.1:7414) — 화면이 켤 때만 받음, 묶음 {이름: 값}
  tdBackListen: payload => ipcRenderer.invoke('cw:td-back-listen', payload),
  onTdBack: callback => {
    const handler = (_event, batch) => callback(batch);
    ipcRenderer.on('cw:td-back', handler);
    return () => ipcRenderer.removeListener('cw:td-back', handler);
  },
  // CW-BUS-01: 모든 프로그램이 이름 붙은 값을 주고받는 버스 — 화면은 앱 안 Pd 몫(받기 cw:bus · 보내기 [s cw_out_…])
  busStart: () => ipcRenderer.invoke('cw:bus-start'),
  busPut: batch => ipcRenderer.invoke('cw:bus-put', batch),
  busStatus: () => ipcRenderer.invoke('cw:bus-status'),
  onBus: callback => {
    const handler = (_event, batch) => callback(batch);
    ipcRenderer.on('cw:bus', handler);
    return () => ipcRenderer.removeListener('cw:bus', handler);
  },
  tdQuality: payload => ipcRenderer.invoke('cw:td-quality', payload),
  tdSet: payload => ipcRenderer.invoke('cw:td-set', payload),
  tdPlug: payload => ipcRenderer.invoke('cw:td-plug', payload),
  tdUnplug: payload => ipcRenderer.invoke('cw:td-unplug', payload),
  tdBranch: payload => ipcRenderer.invoke('cw:td-branch', payload),
  tdUnbranch: payload => ipcRenderer.invoke('cw:td-unbranch', payload),
  blenderSet: payload => ipcRenderer.invoke('cw:blender-set', payload),
  blenderPick: payload => ipcRenderer.invoke('cw:blender-pick', payload),
  // PK-16: 열린 파일·네트워크의 실제 생성 구조를 읽기만(답은 blend-source.ts·toe-source.ts가 다시 확인)
  blenderAnalyze: payload => ipcRenderer.invoke('cw:blender-analyze', payload),
  tdAnalyze: payload => ipcRenderer.invoke('cw:td-analyze', payload),
  // PK-16 (b): 원본은 사람이 열기 창에서 고름 → 옆에 사본(원본 읽기만) · 열린 파일이 그 사본인지 지문으로 확인. 앱이 Blender·TD에서 파일을 열지 않음
  sourceIntakePick: payload => ipcRenderer.invoke('cw:source-intake-pick', payload),
  sourceIntakeList: () => ipcRenderer.invoke('cw:source-intake-list'),
  sourceIntakeCheck: payload => ipcRenderer.invoke('cw:source-intake-check', payload),
  sourceIntakeReadMaxpat: payload => ipcRenderer.invoke('cw:source-intake-read-maxpat', payload), // PK-15 요청 1절
  mcpBuild: payload => ipcRenderer.invoke('cw:mcp-build', payload),
  mcpBuildAI: payload => ipcRenderer.invoke('cw:mcp-build-ai', payload),
  mcpUndoAI: payload => ipcRenderer.invoke('cw:mcp-undo-ai', payload),
  mcpReady: () => ipcRenderer.invoke('cw:mcp-ready'),
  mcpUndo: payload => ipcRenderer.invoke('cw:mcp-undo', payload),
  mcpStatus: () => ipcRenderer.invoke('cw:mcp-status'),
  tdAuth: (a) => ipcRenderer.invoke('cw:td-auth', a), // TD-TOKEN-01 {action:'status'|'forget'}
  blenderPlug: payload => ipcRenderer.invoke('cw:blender-plug', payload),
  blenderUnplug: payload => ipcRenderer.invoke('cw:blender-unplug', payload),
  blenderBranch: payload => ipcRenderer.invoke('cw:blender-branch', payload),
  blenderUnbranch: payload => ipcRenderer.invoke('cw:blender-unbranch', payload),
  blenderToTd: payload => ipcRenderer.invoke('cw:blender-to-td', payload),
  appToTd: payload => ipcRenderer.invoke('cw:app-to-td', payload),
  deviceNote: payload => ipcRenderer.invoke('cw:device-note', payload), // DEVICE-KIT-01(시험 기록이 켜졌을 때만 남김)
  crashNote: () => ipcRenderer.invoke('cw:crash-note'), // CRASH-REC-01: 방금 화면이 죽어 다시 띄운 것인지(한 번)
  flushAutosave: () => ipcRenderer.invoke('cw:autosave-flush'), // CRASH-REC-01: 자동 저장을 디스크로 바로
  autosaveDisk: a => ipcRenderer.invoke('cw:autosave-disk', a), // AUTOSAVE-DISK-01: 자동 저장·직전 작업을 앱 데이터 폴더 파일로도 {action:'write'|'read', slot}
  // FX-05: 샘플 앱 관리 사본 {action:'keep', sha256, bytes} + 고른 File(원래 경로는 여기서만 읽음 — 화면은 경로를 지어내지 못함) · {action:'load', sha256, path(작품에 적힌 원래 경로)}
  sample: (a, file) => ipcRenderer.invoke('cw:sample', a && a.action === 'keep' ? { action: 'keep', sha256: a.sha256, bytes: a.bytes, path: (() => { try { return file ? webUtils.getPathForFile(file) : '' } catch { return '' } })() } : a),
  winKitBulk: json => ipcRenderer.invoke('cw:win-kit-bulk', json), // WIN-KIT-01 · CW-204(시험 기록 + 시험 라이브러리 폴더일 때만 — 아니면 { status: 'off' })
  onTdStructure: callback => {
    const handler = (_event, structure) => callback(structure);
    ipcRenderer.on('cw:td-structure', handler);
    return () => ipcRenderer.removeListener('cw:td-structure', handler);
  },
  onTdThumb: callback => {
    const handler = (_event, thumb) => callback(thumb);
    ipcRenderer.on('cw:td-thumb', handler);
    return () => ipcRenderer.removeListener('cw:td-thumb', handler);
  },
  // Blender's real viewport picture: raw RGBA frames {width, height, rgba}, newest only.
  startBlenderPicture: () => ipcRenderer.invoke('cw:blender-picture-start'),
  blenderPictureStatus: () => ipcRenderer.invoke('cw:blender-picture-status'), // PK-02
  stopBlenderPicture: () => ipcRenderer.invoke('cw:blender-picture-stop'),
  onBlenderFrame: callback => {
    const handler = (_event, frame) => callback(frame);
    ipcRenderer.on('cw:blender-frame', handler);
    return () => ipcRenderer.removeListener('cw:blender-frame', handler);
  },
  onBlenderStructure: callback => {
    const handler = (_event, structure) => callback(structure);
    ipcRenderer.on('cw:blender-structure', handler);
    return () => ipcRenderer.removeListener('cw:blender-structure', handler);
  },
  onTdPictureState: callback => {
    const handler = (_event, state) => callback(state);
    ipcRenderer.on('cw:td-picture-state', handler);
    return () => ipcRenderer.removeListener('cw:td-picture-state', handler);
  },
  // 로컬 AI 모델 고르기(2026-11-07): 이 컴퓨터 Ollama에 설치된 것 중에서
  localModels: () => ipcRenderer.invoke('cw:local-models', {}),
  layaClassify: payload => ipcRenderer.invoke('cw:laya-classify', payload),
  setLocalModel: (payload) => ipcRenderer.invoke('cw:local-model-set', payload),
  aiModels: (payload) => ipcRenderer.invoke('cw:ai-models-status', payload || {}), // AI-MODELS-02 역할별 모델(찾기·지금 무엇을 쓰나)
  setAiModelRole: (payload) => ipcRenderer.invoke('cw:ai-model-role-set', payload),
  // Ableton Live · Max 9 (2026-11-07): same as Blender — structure, live values, connection state; edits wait for the answer.
  ...Object.fromEntries(['ableton', 'max'].flatMap((name) => {
    const on = (channel) => (callback) => { const handler = (_event, x) => callback(x); ipcRenderer.on(channel, handler); return () => ipcRenderer.removeListener(channel, handler); };
    const cap = name === 'ableton' ? 'Ableton' : 'Max';
    return [[`start${cap}`, () => ipcRenderer.invoke(`cw:${name}-start`)], [`stop${cap}`, () => ipcRenderer.invoke(`cw:${name}-stop`)],
      [`${name}Set`, (payload) => ipcRenderer.invoke(`cw:${name}-set`, payload)],
      ...(name === 'max' ? [['maxNewPatch', (payload) => ipcRenderer.invoke('cw:max-new-patch', payload)], ['maxBridgeWrites', (payload) => ipcRenderer.invoke('cw:max-bridge-writes', payload)]] : []),
      ...(name === 'ableton' ? [['abletonClip', (payload) => ipcRenderer.invoke('cw:ableton-clip', payload)], ['abletonReadClip', (payload) => ipcRenderer.invoke('cw:ableton-read-clip', payload)], ['abletonWatch', (payload) => ipcRenderer.invoke('cw:ableton-watch', payload)], ['saveRender', (payload) => ipcRenderer.invoke('cw:save-render', payload)], ['abletonAudioClip', (payload) => ipcRenderer.invoke('cw:ableton-audio-clip', payload)], ['abletonArrangementClip', (payload) => ipcRenderer.invoke('cw:ableton-arrangement-clip', payload)], ['onAbletonWatch', on('cw:ableton-watched')], ['abletonNote', (payload) => ipcRenderer.invoke('cw:ableton-note', payload)], ['abletonLiveWrites', (payload) => ipcRenderer.invoke('cw:ableton-live-writes', payload)]] : []),
      [`on${cap}Structure`, on(`cw:${name}-structure`)], [`on${cap}Values`, on(`cw:${name}-values`)], [`on${cap}State`, on(`cw:${name}-state`)]];
  })),
  // Q-22: Blender 연결이 새로 이어지면 잇기가 마지막 값을 다시 보낸다
  onBlenderPictureState: callback => {
    const handler = (_event, state) => callback(state);
    ipcRenderer.on('cw:blender-picture-state', handler);
    return () => ipcRenderer.removeListener('cw:blender-picture-state', handler);
  },
}));
