/**
 * AI-BUILD-SHOW-01(사용자 2026-11-18 21:58): 시작 화면 '만들게 하기'로 AI가 처음 짓는 동안 — 지금 보는 화면 한가운데에서
 * 어떤 AI가 · 몇 번째 시도로 · 무엇을 하는지(묻는 중/검사/고쳐 묻는 중/돌려 보는 중) · 지난 시간을 보이고, 사람이 멈출 수 있게 한다.
 * 상태만 담는 작은 저장소(화면은 ai-build-overlay.tsx). 짓기 자체는 기존 구조 제안 길(panels.tsx proposePlan · ai-plan.ts 검사·돌려 봄)을 그대로 쓴다.
 */
import type { IntentRow } from '../loop/ai-intent.ts'

export type BuildPhase = 'apps' | 'attach' | 'scene' | 'asking' | 'checking' | 'repairing' | 'observing' | 'building'
export const PHASE_TEXT: Record<BuildPhase, string> = { apps: '고른 프로그램이 붙는지 확인 중', attach: '붙인 파일 준비 중(영상 장면·소리 측정)', scene: '3D 장면 여는 중', asking: 'AI가 생각하며 짓는 중', checking: '받은 답 검사 중', repairing: '문제를 알려 주고 다시 묻는 중', observing: '지은 것을 돌려 보는 중', building: 'Blender·TouchDesigner·Max에 짓는 중' }

export type BuildState =
  | { status: 'idle' }
  | { status: 'running'; ai: string; attempt: number; phase: BuildPhase; startedAt: number; request: string; stopping: boolean }
  /** 화면에 띄움(자동 적용) — revision: 적용 직후의 작품 판(그 뒤 사람이 고치면 '실행 취소' 단추는 숨김: Ctrl+Z는 그대로) */
  | { status: 'applied'; ai: string; calls: number; ms: number; summary: string; revision: number; problems: string[]; stopped: boolean
      /** AI-XBUILD-01: 앱마다 무엇을 지었나(지었음·못 지음·됐는지 모름) · MCP 상태 한 줄 · 바깥 앱 되돌리기(카드의 실행 취소가 작품과 함께 부름) */
      apps?: AppBuilt[]; mcp?: string; undoOutside?: () => Promise<string> }
  | { status: 'failed'; ai: string; calls: number; ms: number; reason: string; stopped: boolean }

/** partial(PC-PART-01) = 끝 답은 못 받았지만 그 앱 MCP로 실제로 고친 것이 남음 */
/** unmet(DESIGN-VERIFY-01) = 지었지만 앱이 보이는 결과를 재 보니 설계대로 안 나옴(측정 글은 text) */
export interface AppBuilt { app: string; status: 'built' | 'partial' | 'unmet' | 'skipped' | 'failed' | 'unknown'; text: string }
let state: BuildState = { status: 'idle' }
/** AI-INTENT-01: 마지막으로 돌려 본 요청 대응표(요청 부분 → 만든 것 · 확인됨/안 됨). 새로 시작하면 비움 */
let rows: readonly IntentRow[] = []
const subs = new Set<() => void>()
const emit = () => subs.forEach((f) => f())
let stopHook: (() => void) | null = null
/** AI-FIRST-SCENE-01: 첫 짓기가 미리 연 3D 장면 한 줄(카드에 짧게) — 새로 시작·닫으면 비움 */
let sceneLine: string | null = null
/** 11-19 PC: 첫 짓기를 시작한 때의 작품(참조)·시각 — 카드의 '실행 취소(빈 작품으로)'가 그 사이 생긴 칸(앱 안 Pd MCP 문장 등)까지 되돌림 */
let start: { doc: unknown; at: number } | null = null
/** LIVE-BUILD-01: 짓는 동안 바로 생긴 것(앱 안 노드 등) — 카드에 최근 것부터 몇 줄 · 새로 시작·닫으면 비움 */
let liveLines: readonly string[] = []

export const aiBuild = {
  get: (): BuildState => state,
  subscribe: (f: () => void) => { subs.add(f); return () => { subs.delete(f) } },
  set(next: BuildState) { if ((next.status === 'running' && state.status !== 'running') || next.status === 'idle') { rows = []; sceneLine = null; liveLines = [] } state = next; emit() },
  scene: (): string | null => sceneLine,
  setScene(text: string | null) { sceneLine = text; emit() },
  rows: (): readonly IntentRow[] => rows,
  live: (): readonly string[] => liveLines,
  addLive(text: string) { liveLines = [...liveLines, text.slice(0, 160)].slice(-8); emit() },
  markStart(doc: unknown) { start = { doc, at: Date.now() } },
  start: () => start,
  setRows(next: readonly IntentRow[]) { rows = next; emit() },
  /** 도는 동안만: 단계·시도·AI 이름을 바꿈 */
  step(patch: Partial<{ ai: string; attempt: number; phase: BuildPhase }>) { if (state.status === 'running') { state = { ...state, ...patch }; emit() } },
  /** 짓기가 멈추는 길을 걸어 둠(panels가 시작할 때) */
  onStop(f: (() => void) | null) { stopHook = f },
  /** 사람이 '멈추기' — 한 번만 */
  stop() { if (state.status !== 'running' || state.stopping) return; state = { ...state, stopping: true }; emit(); stopHook?.() },
  close() { state = { status: 'idle' }; rows = []; sceneLine = null; liveLines = []; emit() },
}
