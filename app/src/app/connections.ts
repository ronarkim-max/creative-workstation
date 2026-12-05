import type { TaskRouteView } from './ai-route-report.ts'
import type { AppRunStatus, RunApp, RunState } from '../loop/app-run.ts'
import type { AiModelsStatus, AiRole, AiRoleState } from '../loop/ai-models.ts'
/** PK-02: 짓기 뒤 결과 화면에 그 짓기의 새 장이 들어왔나(앞뒤 장 번호) — 안 왔으면 정확한 이유 */
export interface BuildPicture { state: 'ready' | 'recovered' | 'no-frames' | 'disconnected'; framesBefore: number; framesAfter: number; session: number; sessionBefore: number; reason?: string }

export interface AIParameter { nodeId: string; paramId: string; label: string; base: number; min: number; max: number }
export interface AIRouteChannel { path: string; chan: string; label: string }
export interface AIRouteTarget { path: string; par: string; label: string; value: number }
export interface AIRouteAnswer { model: string; summary: string; routes: { from: AIRouteChannel; to: AIRouteTarget; inMin: number; inMax: number; outMin: number; outMax: number }[] }
export interface AIAnswer { model: string; summary: string; changes: { nodeId: string; paramId: string; value: number }[] }
export type { AppRunStatus, RunApp, RunState }
/** 내장 Blender 실행기 상태 — 'restarted'(onBlendState만): 멈췄다 다시 켜 사본을 다시 엶 → 저장 안 한 편집을 다시 보내야 함 */
export interface BlendSidecarStatus { state: 'missing' | 'off' | 'starting' | 'ready' | 'crashed' | 'restarted' | 'failed'; kind: 'embedded' | 'bpy-python' | 'none'; detail: string; blenderVersion: string; opened: string | null; restarts: number; queued: number }
/** AUTOSAVE-DISK-01: 데스크톱 자동 저장 파일 답 */
export type AutosaveDiskResult = { status: 'written'; file: string } | { status: 'ok'; text: string; file: string; broken: number } | { status: 'none'; broken: number } | { status: 'too-big'; bytes: number; max: number } | { status: 'rejected' | 'error'; detail: string }
/** FX-02: 버전(실험 갈래) 기록도 같은 디스크 길로 */
export type AutosaveSlot = 'autosave' | 'previous' | 'versions' | 'previous-versions'

/** FX-05 샘플 사본 답(desktop/sample-store.cjs) */
export type SampleStoreResult = { status: 'kept'; sha256: string; bytes: number; path?: string; remembered?: boolean; why?: string } | { status: 'ok'; from: 'copy' | 'source'; bytes: Uint8Array } | { status: 'dropped'; removed?: number; why?: string } | { status: 'changed' | 'missing' | 'rejected' | 'too-big' | 'error'; why: string }
export interface CreativeConnections {
  /** LIB-PROJECTS-01: 앱에 든 예시 작품(라이브러리 '프로젝트') — 화면은 id만 · 여는 글과 장면 사본 가져온 결과(blend-near와 같은 꼴) */
  exampleList?(): Promise<{ status: 'ok'; items: { id: string; name: string; about: string }[] }>
  exampleOpen?(id: string): Promise<{ status: 'ok'; name: string; text: string; near: import('./blend-bridge.ts').BlendNearReply | null } | { status: 'error'; why: string }>
  askLocalAI(input: { instruction: string; parameters: AIParameter[] }): Promise<AIAnswer>
  /** COMBINE-01: 로컬 AI가 TD 채널 → Blender 값 잇기를 번호로만 제안(사람이 검토 후 적용). */
  askLocalAIRoutes?(input: { instruction: string; channels: AIRouteChannel[]; targets: AIRouteTarget[] }): Promise<AIRouteAnswer>
  /** CW-702: 구조 제안 — 답 글(JSON)을 그대로. 검사는 앱(loop/ai-plan.ts)이 한다 */
  /** boundary(CW-701): 이 답을 만든 길의 비용·권한 경계 — 예전 실행본엔 없음 */
  /** PICK-APPS-01: 고른 앱이 지금 붙는지(긴 부름 전 빠른 확인 · 안 붙은 TD·Max는 그 앱만 깨움) */
  aiAppsCheck?(apps?: ('music' | 'blender' | 'td' | 'pd' | 'max')[]): Promise<{ status: string; apps: Partial<Record<'music' | 'blender' | 'td' | 'pd' | 'max', { ok: boolean; why: string }>> }>
  /** SPEED-PAR-01: 프로그램 하나(Blender·TD·Pd·Max)만 짓는 Claude 부름 — 첫 짓기가 프로그램마다 동시에 */
  askLocalAIPart?(input: { app: 'blender' | 'td' | 'pd' | 'max' | 'all'; request: string; deepMs: number; totalMs?: number; apps?: ('blender' | 'td' | 'pd' | 'max')[]; attachments?: { id: string }[] }): Promise<{ status: 'done' | 'off' | 'error'; app: 'blender' | 'td' | 'pd' | 'max' | 'all'; content?: string; why?: string; writes?: Record<string, number>; /** PK-18: 짓는 도중 앱 안 Blender 실행기가 멈춰 사라진 쓰기 */ lost?: Record<string, number>; /** DESIGN-VERIFY-01: 앱이 보이는 결과를 잰 것 */ verify?: unknown }>
  askLocalAIPlan?(input: { instruction: string; graph: unknown; feedback: string | null; /** CW-707: 사람이 누른 한 번만 구독 CLI로 */ retryWith?: 'cli:claude' | 'cli:codex'; /** AI-DEEP-01: 첫 짓기 — 가장 깊은 생각·긴 시간 */ deep?: true; /** AI-TIME-5MIN-01: 첫 짓기에 줄 시간(ms · 60초~45분) */ deepMs?: number; /** SPEED-PAR-01: 바깥 프로그램은 다른 부름들이 동시에 — 이 부름은 앱 안만 */ parallel?: true; /** AI-CHAT-01: 대화 — 답 글(reply) + 바꿀 것(없어도 됨) */ chat?: true; /** AI-ATTACH-01: 첨부(앱 관리 폴더의 이름) */ attachments?: { id: string; note?: string }[]; /** PICK-APPS-01: 사람이 고른 바깥 앱(없으면 Claude가 알아서) · SEQ-LINK-01: music = 앱 안 시퀀서 */ apps?: ('music' | 'blender' | 'td' | 'pd' | 'max')[] }): Promise<{ model: string; content: string; boundary?: import('../loop/ai-run-log.ts').AIBoundary }>
  /** AI-ATTACH-01: 열기 창 → 사본(원본은 읽기만) */
  attachPick?(): Promise<{ status: 'ok' | 'cancel' | 'error'; items: { id: string; name: string; kind: 'image' | 'video' | 'audio' | 'blend' | 'text' | 'project' | 'other'; bytes: number; frames: number; note: string }[]; skipped?: string[] }>
  /** AI-ATTACH-01: 장면 뽑기용으로 사본 읽기(그림·영상·소리만) */
  attachRead?(arg: { id: string }): Promise<Uint8Array>
  /** AI-ATTACH-01: 뽑은 장면(PNG)·측정 글을 사본 옆에 */
  attachDerived?(arg: { id: string; frames: Uint8Array[]; note?: string }): Promise<{ status: 'ok'; frames: number }>
  /** AI-BUILD-STOP-01: 지금 도는 AI 부름 하나를 끊음(CLI 자식 프로세스 끝냄 · Ollama 요청 끊음) — 예전 실행본엔 없음 */
  cancelLocalAI?(): Promise<{ status?: string; stopped: boolean }>
  /** AI-MCP-01: 마지막 AI 부름이 MCP로 한 일(쓸 수 있던 프로그램·이유·도구 호출·바깥에 쓴 것) */
  aiMcpLast?(): Promise<AiMcpReport>
  /** AI-MCP-01: 그 부름이 바깥(앱 안 Blender·TD·Max)에 지은 것을 되돌림 */
  aiMcpUndo?(): Promise<{ status: string; ok: boolean; detail: string; /** UNDO-WHY-01: 일부만 됨 */ partial?: boolean; /** UNDO-WHY-01: 앱마다 결과 */ parts?: { app: string; ok: boolean; text: string }[] }>
  sendOsc(input: { target: 'max' | 'touchdesigner'; value: number }): Promise<{ status: 'sent-unconfirmed'; target: string; value: number }>
  /** 움직임 실시간 내보내기(OSC /cw/motion). 옛 실행본에는 없을 수 있다. */
  streamMotion?(input: { target: 'touchdesigner'; value: number }): Promise<{ status: 'streamed-unconfirmed'; target: string; value: number }>
  /** 3단계: 여러 신호(채널: motion·wind·particles·fm·hesitate·sound)를 TD로 한 번에. 채널마다 주소·범위 고정. */
  streamSignals?(input: { target: 'touchdesigner' | 'max'; values: Partial<Record<'motion' | 'wind' | 'particles' | 'fm' | 'hesitate' | 'sound' | 'swarm' | 'surface', number>> }): Promise<{ status: 'streamed-unconfirmed'; target: string; count: number }>
  /** SEQ-OUT-01: 시퀀서 출력(/cw/seq/<이름> · 숫자 1..4개) — TD 7401 · Max 7405 · Pd는 결합 전(no-adapter) */
  streamSeq?(input: { target: 'touchdesigner' | 'max' | 'pd'; messages: { address: string; args: number[] }[] }): Promise<{ status: 'streamed-unconfirmed' | 'no-adapter'; target: string; count: number; note?: string }>
  /** TouchDesigner와 실시간으로 잇기(2026-11-03). 옛 실행본에는 없을 수 있다. */
  startTdLink?(): Promise<{ status: 'listening' | 'already-listening'; port: number }>
  stopTdLink?(): Promise<{ status: 'stopped' | 'not-listening' }>
  /** TD가 보낸 값(0..1)이 올 때마다 부른다. 구독 해제 함수를 돌려준다. */
  onTdValue?(callback: (value: number) => void): () => void
  /** Max와 실시간으로 잇기(2026-11-04). 옛 실행본에는 없을 수 있다. */
  startMaxLink?(): Promise<{ status: 'listening' | 'already-listening'; port: number }>
  stopMaxLink?(): Promise<{ status: 'stopped' | 'not-listening' }>
  onMaxValue?(callback: (value: number) => void): () => void
  /** APP-RUN-01: 외부 앱을 최소화 창으로 켜 두고 연결을 지킴(편집 탭과 무관) — desktop/app-runner.cjs */
  appRunStart?(input: { app: RunApp }): Promise<{ status: 'launching' | 'attached' | 'already' | 'not-installed' | 'failed'; state: RunState }>
  appRunStop?(input: { app: RunApp }): Promise<{ status: 'stopped-watching' | 'off'; detail?: string }>
  /** TD-TOKEN-01: TD 허가 기억 상태·지우기(값은 오지 않음) */
  tdAuth?(input: { action: 'status' | 'forget' }): Promise<{ status: string; mode: string; text: string; detail?: string }>
  appRunStatus?(): Promise<AppRunStatus[]>
  /** AUTO-OPEN-01: 앱 켤 때 TD·Max도 켜기(기본 켬) */
  appAutoGet?(): Promise<{ on: boolean }>
  /** RT-TDR-01: 앱을 켤 때의 CW_RT_OFF·CW_RT_FORCE 글(실시간 3D 시험·진단 — app/src/app/blend-rt-debug.ts) */
  rtDebug?(): Promise<{ off: string; force: string }>
  soakConfig?(): Promise<import('../loop/soak-analyze.ts').SoakConfig | null> // SOAK-01
  soakWrite?(input: object): Promise<{ logged: boolean; file?: string; appMem?: number | null }> // SOAK-01
  appAutoSet?(input: { on: boolean }): Promise<{ status: 'saved' | 'rejected'; on?: boolean; detail?: string }>
  /** BLEND-EMBED-01(#112): 내장 Blender 실행기 — 요청·답 형식은 ../loop/blend-sidecar.ts. 없으면 status.state = 'missing' */
  blendStatus?(): Promise<BlendSidecarStatus>
  blendRequest?(input: import('../loop/blend-sidecar.ts').SidecarRequest): Promise<import('../loop/blend-sidecar.ts').SidecarReply>
  blendReset?(): Promise<BlendSidecarStatus>
  /** D8-CKPT-LIFE: 메시 체크포인트 수명주기(desktop/blend-mesh-gc.cjs) — 참조(refs·complete)는 화면이 가진 것(app/src/app/mesh-refs.ts) · 경로는 데스크톱만 */
  blendMeshGc?(input: { action: 'status' | 'purge'; refs: string[]; complete: boolean } | { action: 'quarantine'; refs: string[]; complete: boolean; files: { name: string; stamp: string }[] } | { action: 'restore'; batch?: string }): Promise<import('./blend-mesh-gc-types.ts').MeshGcReply>
  onBlendState?(callback: (state: BlendSidecarStatus & { reopened?: string }) => void): () => void
  /** PD-LITE-01: 앱 안 Pd — FUDI 다리(127.0.0.1:3000, AI 부름 동안만)가 받은 문장 · AI MCP가 묻는 것과 그 답(pd-bridge.ts가 처리) */
  onPdFudi?(callback: (batch: { statements: string[]; source: string }) => void): () => void
  /** LIVE-BUILD-01: AI의 MCP 도구(app_read_work·app_apply_steps)가 앱 안 작품에 묻는 것 — 화면이 같은 검사로 넣고 답함 */
  onAppWorkAsk?(callback: (q: { id: number; op: 'ready' | 'read' | 'apply' | 'recipe' | 'music'; steps?: unknown[]; ops?: unknown[]; name?: string; params?: { law?: string; voice?: string; picture?: string } }) => void): () => void
  appWorkAnswer?(answer: { id: number; ok: boolean; text?: string; error?: string }): Promise<{ status: 'ok' | 'ignored' }>
  /** CM-06: Code Mode 후보(미리 보기·되돌림)를 기존 AI 카드로 · 사람의 채택·부분 채택·되돌리기(cm-adopt.ts) */
  onCmRun?(callback: (x: import('./cm-adopt.ts').CmPush) => void): () => void
  cmAdopt?(a: import('./cm-adopt.ts').CmAct): Promise<import('./cm-adopt.ts').CmActResult>
  /** D5: AI 길(Auto·Direct·Code Mode) + 다음 부름 한 번 전환(next) → 데스크톱(cm-setting.cjs) · 답 = 지금 상태. 옛 모양 {on}도 받음 */
  codeModeSet?(on: boolean, mode?: 'auto' | 'direct' | 'code-mode', next?: { mode: 'direct' | 'code-mode'; from?: string; fromRoute?: string } | null): Promise<{ on: boolean; mode?: 'auto' | 'direct' | 'code-mode'; next?: 'direct' | 'code-mode' | null; env: 'off' | 'hybrid-read' | 'hybrid-write'; effective: { hybrid: boolean; write: boolean } }>
  onPdAsk?(callback: (q: { id: number; op: 'mark' | 'graph' | 'revert' | 'patch' | 'probe' | 'set'; mark?: number; patch?: string; expect?: string; label?: string }) => void): () => void
  pdAnswer?(answer: { id: number; ok: boolean; error?: string; [k: string]: unknown }): Promise<{ status: 'ok' }>
  saveDownload?(name: string, bytes: Uint8Array): Promise<{ ok: boolean; path?: string; canceled?: boolean; saved?: string; /** D8-CKPT-LIFE: 저장은 됐지만 메시 기록 장부를 못 씀 */ warning?: string }> // SAVE-WIN-01
  /** AIX-1: Max 패치(.maxpat 글) → 앱 안 Pd FUDI 글 + 의미 계약(SEMPORT) — 앱에는 넣지 않음 */
  pdPortMaxpat?(maxpat: string): Promise<PdPortAnswer>
  onAppRunState?(callback: (list: AppRunStatus[]) => void): () => void
  /** 연결이 끊겨 화면이 그 앱의 서버(그림·다리)를 다시 듣게 할 때 */
  onAppRunReconnect?(callback: (app: RunApp) => void): () => void
  blenderRequest(input: { action: 'inspect' | 'set'; value?: number }): Promise<{ status: 'confirmed'; object: string; value: number }>
  /** Blender와 실시간으로 잇기(2026-11-03). 옛 실행본에는 없을 수 있다. */
  startBlenderLink?(): Promise<{ status: 'listening' | 'already-listening'; port: number }>
  stopBlenderLink?(): Promise<{ status: 'stopped' | 'not-listening' }>
  /** Blender가 보낸 값(0..1)이 올 때마다 부른다. 구독 해제 함수를 돌려준다. */
  onBlenderValue?(callback: (value: number) => void): () => void
  /** TouchDesigner가 실제로 그린 화면 받기(VISUAL-01, 2026-11-04). 옛 실행본에는 없을 수 있다. */
  startTdPicture?(): Promise<{ status: 'listening' | 'already-listening'; port: number }>
  stopTdPicture?(): Promise<{ status: 'stopped' | 'not-listening' }>
  /** JPEG 한 장(가장 최근 것만)이 올 때마다 부른다. */
  onTdFrame?(callback: (jpeg: Uint8Array) => void): () => void
  /** PORT-TOKEN: 'refused:old-script'|'refused:bad-token'|'refused:no-hello'|'refused:malformed' = 새 연결을 받지 않음(지금 연결은 그대로) */
  onTdPictureState?(callback: (state: 'connected' | 'waiting' | `refused:${string}`) => void): () => void
  /** PK-02: + 'picture:building' | 'picture:recovering' | 'picture:ready' | `picture:no-frames:<이유>` (짓기 뒤 새 장이 왔나) */
  /** PK-02: 지금 Blender 그림 상태(다리에 묻고 사람에게 보일 이유 한 줄). 연결 없으면 묻지 않고 이유만. */
  blenderPictureStatus?(): Promise<{ health: { state: string; session: number; frames: number }; reason: string; bridge?: Record<string, unknown> }>
  /** PK-03: Max 다리 쓰기 기록('stats') · 우리가 넣은 값 그대로인 곳만 원래 값으로('restore' — 사람이 고를 때만) */
  maxBridgeWrites?(input: { action: 'stats' | 'restore' }): Promise<ExternalResult & { data?: Record<string, unknown> }>
  onBlenderPictureState?(callback: (state: 'connected' | 'waiting' | `refused:${string}` | `picture:${string}`) => void): () => void
  /** Blender 3D 뷰가 실제로 그린 화면(압축 없는 RGBA, 아래 줄부터, 가장 최근 것만). */
  startBlenderPicture?(): Promise<{ status: 'listening' | 'already-listening'; port: number }>
  stopBlenderPicture?(): Promise<{ status: 'stopped' | 'not-listening' }>
  onBlenderFrame?(callback: (frame: { width: number; height: number; rgba: Uint8Array; /** PK-06: 그 연결의 CWR1 순서(= 다리 장 번호) */ seq?: number; session?: number }) => void): () => void
  /** Blender 장면의 실제 구조 스냅숏(읽기 전용, 바뀔 때만): 물체·부모·모디파이어 순서·드라이버. */
  onBlenderStructure?(callback: (structure: import('../loop/td-structure.ts').TdStructure) => void): () => void
  /** 2026-11-07 로컬 AI: 이 컴퓨터 Ollama에 설치된 모델과 지금 고른 것 · 고르기(설치된 것만) */
  /** AI-ROUTER-01: 사용자 PC의 Laya(있을 때만) — 꺼져 있으면 status 'off' */
  layaClassify?(input: { text: string; labels: { id: string; description: string }[] }): Promise<{ status: 'ok'; id: string; score: number; model: string } | { status: 'off'; note: string }>
  localModels?(): Promise<{ models: { name: string; size: number | null; family: string | null }[]; chosen: string; status?: 'off'; note?: string }>
  setLocalModel?(input: { model: string }): Promise<{ chosen: string }>
  /** AI-MODELS-02: 이 컴퓨터에서 찾은 AI와 역할마다 지금 쓰는 모델(fresh = 다시 찾기) */
  aiModels?(input?: { fresh?: boolean }): Promise<AiModelsStatus | { status: 'error'; detail: string }>
  /** AI-MODELS-02: 역할의 모델 고르기('auto' = 자동으로) */
  setAiModelRole?(input: { role: AiRole; model: string }): Promise<(AiRoleState & { role: AiRole }) | { status: 'error'; detail: string }>
  /** 2026-11-07 Ableton Live · Max 9 연결(Blender와 같은 모양, 그림 없음): 실제 구조·실시간 값·연결 상태 · 값 하나 바꾸기(답 기다림) */
  startAbleton?(): Promise<{ status: 'listening' | 'already-listening'; port: number }>
  stopAbleton?(): Promise<{ status: 'stopped' | 'not-listening' }>
  abletonSet?(input: { path: string; par: string; value: number | boolean; confirm?: true; expect?: number | boolean; /** PK-03 그물 trace id(m…) — 답을 기다리지 않는 쓰기만 */ id?: string }): Promise<ExternalResult>
  /** PD-08A A2: 빈 칸에 새 MIDI 클립(있는 클립은 덮지 않음, Live 답을 기다림) · 장치 MIDI out으로 노트 하나(답 없음) */
  abletonClip?(input: { path: string; length: number; name: string; notes: { pitch: number; start: number; duration: number; velocity: number }[] }): Promise<ExternalResult>
  /** PD-08A S1: 있는 MIDI 클립의 노트를 읽기만(원본 그대로) */
  abletonReadClip?(input: { path: string }): Promise<{ status: string; detail?: string; path: string; clip?: { name: string; length: number; tempo: number; notes: import('../model/types.ts').LiveNoteRaw[] } }>
  /** PD-08A A3: Live 값 몇 개(≤8)를 작품 입력으로 — 범위를 답하고, 그 뒤 10번/초 onAbletonWatch로 */
  abletonWatch?(input: { targets: { path: string; par: string }[]; rev: number }): Promise<{ status: string; detail?: string; rev?: number; ranges?: ({ lo: number | null; hi: number | null; onOff: boolean } | null)[] }>
  onAbletonWatch?(callback: (w: { rev: number; values: (number | null)[] }) => void): () => void
  /** PD-08A A2: 앱이 그린 WAV를 앱 폴더(문서/Creative-Workstation/renders)에 새 파일로 · 그 id로 Live 오디오 트랙 빈 칸에 새 클립 */
  saveRender?(input: { name: string; wav: Uint8Array }): Promise<{ status: 'saved'; id: string; path: string; bytes: number }>
  abletonAudioClip?(input: { path: string; render: string; name: string }): Promise<ExternalResult>
  /** PD-08A A2: Arrangement(곡 줄)에 새 MIDI 클립 — 그 자리가 비었을 때만 */
  abletonArrangementClip?(input: { track: string; start: number; length: number; name: string; notes: { pitch: number; start: number; duration: number; velocity: number }[] }): Promise<ExternalResult>
  /** PD-08A S4: 우리 식(Max expr 글로 바꾼 것) → 새 Max 패치 창(사용자 패치는 그대로) */
  maxNewPatch?(input: { expr: string; name: string }): Promise<{ status: 'opened' | 'saved' | 'rejected'; detail?: string; path?: string }>
  abletonNote?(input: { pitch: number; velocity: number; duration: number }): Promise<{ status: 'sent' | 'not-connected' }>
  /** PK-03: Live 쓰기 기록('stats') · 우리가 넣은 값 그대로인 곳만 원래 값으로('restore', 사람이 바꾼 값은 둠) */
  abletonLiveWrites?(input: { action: 'stats' | 'restore' }): Promise<ExternalResult & { data?: Record<string, unknown> }>
  onAbletonStructure?(callback: (structure: import('../loop/td-structure.ts').TdStructure) => void): () => void
  /** [템포, 곡 위치(박), 재생 중 0/1, 마스터 세기, 트랙 1~4 세기] */
  onAbletonValues?(callback: (values: (number | null)[]) => void): () => void
  onAbletonState?(callback: (state: 'connected' | 'waiting' | `refused:${string}`) => void): () => void
  startMax?(): Promise<{ status: 'listening' | 'already-listening'; port: number }>
  stopMax?(): Promise<{ status: 'stopped' | 'not-listening' }>
  maxSet?(input: { path: string; par: string; value: number | boolean; confirm?: true; expect?: number | boolean; id?: string }): Promise<ExternalResult>
  onMaxStructure?(callback: (structure: import('../loop/td-structure.ts').TdStructure) => void): () => void
  /** [소리 세기(peakamp~), 패치 UI 물체 값들…] */
  onMaxValues?(callback: (values: (number | null)[]) => void): () => void
  onMaxState?(callback: (state: 'connected' | 'waiting' | `refused:${string}`) => void): () => void
  /** TD의 실제 생성 구조 스냅숏(읽기 전용, 바뀔 때만). 데스크톱이 모양을 검증해서 넘긴다. */
  onTdStructure?(callback: (structure: import('../loop/td-structure.ts').TdStructure) => void): () => void
  /** 결과 화면에 TD 체인의 한 단계를 보이기(null = 원래 out_picture). 우리 /cw_probe 안의 view_src만 바뀐다. */
  tdView?(input: { path: string | null }): Promise<{ status: 'sent' | 'not-connected'; path: string | null }>
  /** PK-07: TD 그림의 한 점을 무엇이 만들었나(읽기만). 답 data는 loop/td-pick.ts parseTdPickAnswer가 다시 검사 */
  tdPick?(input: import('../loop/td-pick.ts').TdPickCommand): Promise<import('../loop/td-pick.ts').TdPickResult>
  /** COMBINE-01: TD에 CHOP 채널(최대 8개)의 지금 값을 매 프레임 보내 달라고 함(빈 목록 = 그만). */
  tdWatch?(input: { channels: { path: string; chan: string }[] }): Promise<{ status: 'sent' | 'not-connected'; count: number }>
  /** 지켜보는 채널 값(요청 순서, 없으면 null), 초당 최대 30번 */
  onTdValues?(callback: (values: (number | null)[]) => void): () => void
  /** TD-BACK-01: TD가 계산한 이름 붙은 값(/cw/td/<이름>, 데스크톱 127.0.0.1:7414) 받기를 켜고 끔. 켜야만 소켓이 열림 */
  tdBackListen?(input: { on: boolean }): Promise<{ status: string; port: number; listening: boolean; names: string[]; received: number; dropped: number }>
  /** TD-BACK-01: 받은 값 묶음 {이름: 값}(최대 30번/초, 같은 이름은 마지막 값) */
  onTdBack?(callback: (batch: Record<string, number>) => void): () => void
  /** CW-BUS-01: 모든 프로그램 값 버스(앱 안 Pd 몫) */
  busStart?(): Promise<unknown>
  busPut?(batch: Record<string, number>): Promise<{ took: string[] }>
  busStatus?(): Promise<{ running: boolean; names: number; lastError: string; values: Record<string, { value: number; from: string }> }>
  onBus?(callback: (batch: Record<string, number>) => void): () => void
  /** TD 값 하나 바꾸기(TD-WRITE): 스냅숏에 있는 OP의 일반 값만, 숫자·켜기/끄기만. 식은 TD가 거절. */
  /** confirm: true = 사람이 한 번 바꾸기(TD 답을 기다림, EXT-ACK-01). 없으면 잇기의 흐르는 값(보내고 끝). */
  tdSet?(input: { path: string; par: string; value: number | boolean; confirm?: true; expect?: number | boolean }): Promise<ExternalResult>
  /** 외부 조각 꽂기(A4): TD가 우리 /cw_plugged 안에만 다시 만들고 우리 out_picture만 그쪽으로. */
  tdPlug?(input: { id: string; root: string; ops: import('../loop/td-structure.ts').TdOp[]; bind?: Record<string, string> }): Promise<ExternalResult>
  /** 꽂은 것 빼기: out_picture 원래 입력으로, 우리 COMP만 지움(가장 나중 것만). */
  tdUnplug?(input: { id: string }): Promise<ExternalResult>
  /** 여기서부터 다시(A5): 최신 구조를 우리 /cw_versions/v_<id>에 복사하고 그 순간의 값을 복사본에만. */
  tdBranch?(input: { id: string; root: string; ops: import('../loop/td-structure.ts').TdOp[] }): Promise<ExternalResult>
  /** 그 복사본 지우기 */
  tdUnbranch?(input: { id: string }): Promise<ExternalResult>
  /** Blender 값 하나 바꾸기: 물체의 사용자 속성·모디파이어의 숫자/켜기·끄기만, 드라이버가 정하는 값·범위 밖은 Blender가 거절. */
  /** PK-06 읽기만: 그 장의 그 자리에 있는 실제 Blender 물체와 원인 후보(blender-pick.ts가 해석) */
  blenderPick?(input: { frameId: number; session: number; u: number; v: number }): Promise<{ status: string; detail?: string; data?: unknown }>
  /** PK-16 (EPL-01): 지금 Blender에 열린 파일의 실제 생성 구조를 읽기만(쓰기 없음). data는 loop/blend-source.ts parseBlendReply가 다시 확인 */
  blenderAnalyze?(input: { only?: { objects?: string[]; trees?: string[] }; samples?: number }): Promise<{ status: string; detail?: string; data?: unknown }>
  /** PK-16 (EPL-01): 지금 TD에 열린 네트워크(root 아래)의 실제 생성 구조를 읽기만. data는 loop/toe-source.ts parseToeReply가 다시 확인 */
  tdAnalyze?(input: { root?: string }): Promise<{ status: string; detail?: string; data?: unknown }>
  /** PK-16 (b) PK16-Q1·Q2: 사람이 열기 창에서 원본을 고름 → 원본 옆에 새 이름 사본(원본은 읽기만·덮지 않음). 앱이 Blender·TD에서 열지 않음 */
  sourceIntakePick?(input?: { app?: 'blender' | 'touchdesigner' | 'max' }): Promise<{ status: string; detail?: string; record?: import('../loop/blend-toe-knowledge.ts').IntakeRecord }>
  sourceIntakeList?(): Promise<{ status: string; detail?: string; intakes?: import('../loop/blend-toe-knowledge.ts').IntakeRecord[] }>
  /** 열린 파일(분석 답이 가리킴)이 그 기록의 사본/원본일 때만 데스크톱이 다시 잼 — 다른 경로는 읽지 않고 other-file */
  sourceIntakeCheck?(input: { id: string; openPath: string }): Promise<{ status: string; detail?: string; matches?: 'copy' | 'original'; openSha256?: string; originalShaNow?: string | null }>
  /** PK-15 요청 1절: 기록한 .maxpat 사본(디스크 지문이 기록과 같을 때만)과 그 폴더의 이름 맞는 이웃 파일(want, 이름만)을 읽기만. bundle에 없는 이름 = 없음 */
  sourceIntakeReadMaxpat?(input: { id: string; want?: string[] }): Promise<{ status: string; detail?: string; name?: string; text?: string; sha256Bytes?: string; record?: import('../loop/blend-toe-knowledge.ts').IntakeRecord; bundle?: Record<string, string>; skipped?: string[] }>
  blenderSet?(input: { path: string; par: string; value: number | boolean; confirm?: true; expect?: number | boolean }): Promise<ExternalResult>
  /** BACKGROUND-BUILD-01: 앱에 들어 있는 짓기 파일을 그 프로그램의 MCP로(이름만 고름 — 코드는 못 보냄) */
  /** PK-18: opId = 거래 id(같은 거래 다시 보내도 다시 짓지 않음) · unknown = 보낸 뒤 끊김/시간 초과(어디까지 됐는지 모름) */
  /** AI-XBUILD-01: AI 짓기 TD·Max — 선언형 목록만(데스크톱이 다시 검사해 고정 틀로 MCP에 보냄) */
  mcpBuildAI?(input: { target: 'td' | 'max'; tag: string; spec: unknown; opId?: string }): Promise<{ status: 'applied' | 'rejected' | 'unknown'; detail: string; ms?: number; varnames?: string[]; mcp?: string }>
  mcpUndoAI?(input: { target: 'td' | 'max'; tag: string; varnames?: string[] }): Promise<{ status: 'applied' | 'rejected' | 'unknown'; detail: string }>
  mcpReady?(): Promise<{ hub: { running: boolean; ready: boolean; lastError: string; notice: string }; uv: boolean; integrations: boolean; servers: { blender: boolean; max: boolean; td: string }; apps: { td: boolean | null; max: boolean | null } }>
  mcpBuild?(input: { build: string; opId?: string }): Promise<{ status: 'applied' | 'rejected' | 'unknown'; detail: string; ms?: number; build?: string; picture?: BuildPicture }>
  /** MCP-UNDO-01: 그 짓기가 만든 것만 통째로 지움 */
  mcpUndo?(input: { build: string; opId?: string }): Promise<{ status: 'applied' | 'rejected' | 'unknown'; detail: string; ms?: number; build?: string }>
  mcpStatus?(): Promise<{ hub: { running: boolean; ready: boolean; lastError: string }; builds: { id: string; target: string; label: string }[] }>
  /** Blender 꽂기: 우리 CW_Plugged 컬렉션에 target의 모양을 같이 쓰는 새 물체 + 조각의 모디파이어 줄(원래 물체 불변). */
  blenderPlug?(input: { id: string; target: string; root: string; ops: import('../loop/td-structure.ts').TdOp[] }): Promise<{ status: 'sent' | 'not-connected' }>
  blenderUnplug?(input: { id: string }): Promise<ExternalResult>
  /** Blender 여기서부터 다시: 그 순간의 물체 복사본을 우리 CW_Versions에 원래 옆으로(원래 불변). */
  blenderBranch?(input: { id: string; root: string; ops: import('../loop/td-structure.ts').TdOp[] }): Promise<{ status: 'sent' | 'not-connected' }>
  blenderUnbranch?(input: { id: string }): Promise<ExternalResult>
  /** COMBINE-01: Blender 화면을 TD 안 우리 from_blender 단계로 보낼지. 돌려주는 값: 지금 상태와 보낸/버린 장 수. */
  blenderToTd?(input: { on: boolean; /** EMBED-TO-TD-01: 내장 Blender 장면의 새 렌더(아래 줄부터 RGBA, 16..1280) — 바깥 Blender 그림과 같은 길로 TD from_blender에 */ picture?: { width: number; height: number; rgba: Uint8Array } }): Promise<{ on: boolean; sent: number; dropped: number; /** picture를 줬을 때만 */ status?: 'sent' | 'busy' | 'not-connected' | 'off' | 'external' }>
  /** FOUR-01: 앱 결과 그림(아래 줄부터 RGBA)을 TD의 from_app으로(가장 새 것만) */
  appToTd?(input: { width: number; height: number; rgba: Uint8Array }): Promise<{ status: 'sent' | 'busy' | 'not-connected'; sent: number; dropped: number }>
  /** DEVICE-KIT-01: 실기기 시험 기록(CW_DEVICE_LOG)에 화면 쪽 판정을 남김. 기록이 꺼졌으면 { logged: false } — ping: true는 켜졌는지만 물음 */
  deviceNote?(input: object): Promise<{ logged: boolean }>
  /** CRASH-REC-01: 방금 앱 화면이 죽어 main이 다시 띄운 것이면 그 까닭(한 번 알리면 지움) · 아니면 null */
  crashNote?(): Promise<{ reason: string; exitCode: number | null; at: number; times: number } | null>
  /** CRASH-REC-01: 자동 저장을 쓴 직후 이 컴퓨터 저장소를 디스크로 바로 내림(앱이 강제로 꺼져도 남게) */
  flushAutosave?(): Promise<{ flushed: boolean }>
  /** AUTOSAVE-DISK-01(요청표 97): 자동 저장·직전 작업을 앱 데이터 폴더 파일로도(최근 몇 개 돌려 씀 · 작품 파일은 안 건드림) */
  autosaveDisk?(input: { action: 'write'; slot: AutosaveSlot; at: number; text: string } | { action: 'read'; slot: AutosaveSlot }): Promise<AutosaveDiskResult>
  /** FX-05(사용자 11-26 "앱 관리 사본"): 가져온 WAV의 지문 이름 사본(userData/samples) — keep = 원본은 읽기만 해 사본으로(원래 경로는 preload가 File에서 읽음) · load = 사본 → 원래 경로(지문 확인) → 없음 */
  sample?(input: { action: 'keep'; sha256: string; bytes: Uint8Array } | { action: 'load'; sha256: string; path?: string } | { action: 'drop'; sha256: string }, file?: File): Promise<SampleStoreResult>
  /** WIN-KIT-01 · CW-204: 대량 라이브러리 글을 따로 만든 시험 저장소에 쓰고 다시 읽은 시간(시험 기록 + 시험 라이브러리 폴더가 없으면 { status: 'off' }) */
  winKitBulk?(json: string): Promise<{ status: 'measured' | 'write-failed' | 'off'; writeMs?: number; readMs?: number; bytes?: number; files?: number; diskBytes?: number; missing?: number | null; json?: string | null; detail?: string; message?: string }>
  /** TD 화면 품질: low 320×180·15장, mid 640×360·30장, high 1280×720·30장(우리 송신기와 out_small만). */
  tdQuality?(input: { level: 'low' | 'mid' | 'high' }): Promise<{ status: 'sent' | 'not-connected'; level: string }>
  /** 그 구조 속 TOP 하나의 작은 그림(경로 + JPEG). */
  onTdThumb?(callback: (thumb: { path: string; jpeg: Uint8Array }) => void): () => void
}
declare global { interface Window { creativeConnections?: CreativeConnections } }

// Validate again at the document boundary; preload/main output is still external data.
export function validateAIAnswer(answer: AIAnswer, parameters: AIParameter[]): void {
  if (!answer || typeof answer.summary !== 'string' || answer.summary.length > 1000 || !Array.isArray(answer.changes) || answer.changes.length < 1 || answer.changes.length > 8) throw new Error('AI 응답 형식이 올바르지 않습니다.')
  const seen = new Set<string>()
  for (const change of answer.changes) {
    const param = parameters.find(p => p.nodeId === change?.nodeId && p.paramId === change?.paramId)
    const key = JSON.stringify([change?.nodeId, change?.paramId])
    if (!param || seen.has(key) || !Number.isFinite(change.value) || change.value < param.min || change.value > param.max) throw new Error('AI가 허용 범위 밖의 변경을 제안했습니다. 적용하지 않았습니다.')
    seen.add(key)
  }
}

/**
 * EXT-ACK-01: 외부 프로그램 명령의 결과. applied = 그 프로그램이 실제로 적용했다고 답함(값은 다시 읽어 확인),
 * rejected = 거절(이유 detail), unknown = 답을 못 받음(됐는지 모름 — 성공으로 치지 않음), not-connected,
 * sent = 답을 기다리지 않는 흐르는 값(잇기).
 */
/** frozen(Q-18): 데스크톱이 TD로 보내지 않은 위험한 모양의 식(꽂기 = 그때 값으로, 다시 시작 = 기록에서 뺌) */
export interface ExternalResult { status: 'applied' | 'rejected' | 'unknown' | 'not-connected' | 'sent'; detail?: string; frozen?: string[] }

/** AI-MCP-01(사용자 11-18 23:06 "항상 MCP를 사용하게 해") — desktop/ai-mcp.cjs 기록 모양 */
export interface AiMcpReport {
  status?: string
  /** PD-INTEG: AI가 Pd 거래(pd_apply·pd_run_code)를 넣은 뒤 진짜 Pd 소리로 잰 의도·건강 검사 한 줄(최근 3) — desktop/pd-app-tx.cjs */
  pdVerify?: string[]
  /** 설치한 Pd MCP 번호 맞추기 실패('번호 맞추기 실패 — 이유') — 성공이면 없음 */
  pdResync?: string
  used: boolean
  why?: string
  at?: number
  /** off = 이번 부름에서 뺀 것(사람이 뺐거나 동시 짓기에서 다른 부름이 맡음) — 카드에 안 씀(PC-CARD-01) */
  servers?: Record<string, { ok: boolean; why: string; route: string; off?: boolean; /** PK-18: 이 부름 중 실행기가 멈춤(그 뜻 한 줄) */ down?: string }>
  calls?: number
  tools?: { name: string; ok: boolean; route?: string }[]
  writes?: { blender: number; max: number; td: number; pd?: number }
  /** PK-18: 짓는 도중 실행기가 멈춰 사라진 쓰기(writes에는 안 셈) */
  lost?: { blender?: number }
  /** 되돌리기를 한 번 해 봄(다 됐는지는 undoResult) */
  undone?: boolean
  /** UNDO-WHY-01: 되돌리기 결과 — ok = 다 됨 · partial = 일부만 · text = 앱마다 글(거절 이유 포함) */
  undoResult?: { ok: boolean; partial: boolean; text: string }
  /** D5: 이 부름의 TaskRoute(desktop/cm-task-route.cjs — 실행 기록, 작품 Undo 아님) */
  route?: TaskRouteView
}

/** AIX-1: 변환기 답(desktop/pd-main.cjs cw:pd-port-maxpat) */
export type PdPortLevel = 'exact' | 'conditional' | 'approximate' | 'unsupported'
export type PdPortAnswer = { ok: false; why: string } | { ok: true; fudi: string; semantic: { overall: PdPortLevel; overall_ko: string; count: Record<PdPortLevel, number>; notExact: { at: string; aspect: string; max?: string; pd?: string; level: PdPortLevel; why: string }[] }; unconverted: { at: string; max: string; why: string }[]; droppedCords: number; rules: { id: string; level: PdPortLevel; conditions: string[] }[]; /** 11-26: 모드별 전체 등급 — fudi = 이 글(앱 안 Pd) · ops = .pd/Pd MCP 넣기(하위 패치를 지음) */ modes?: { ops: PdPortLevel; fudi?: PdPortLevel } }
