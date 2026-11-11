/**
 * SCRIPT-CONSOLE-01 (사용자 2026-11-09 18:21 "앱 안에 스크립트 콘솔을 넣는거 어때. 블렌더 터디 맥스랑 연결되는" · 18:22 "진행해 근데
 * 콘솔을 인간이 명령하거나 허락하면 ai도 사용 가능하게 해야지" · 18:24 "넓히고싶어 자유롭게 사용하게") — 화면 쪽 모양·검사·기억.
 *
 * 데스크톱(desktop/bridge-console.cjs)이 이미 검사하지만 preload를 지나온 값도 바깥 데이터다 → 여기서 다시 모양을 보고 글을 줄인다.
 * 화면은 이 글을 **글자로만** 그린다(React 텍스트 — HTML로 넣지 않음).
 */
export type BridgeProgram = 'blender' | 'td' | 'max' | 'live'
export type ScriptProgram = Exclude<BridgeProgram, 'live'>
export const BRIDGE_PROGRAMS: readonly BridgeProgram[] = ['blender', 'td', 'max', 'live']
export const SCRIPT_PROGRAMS: readonly ScriptProgram[] = ['blender', 'td', 'max']
export const PROGRAM_NAME: Record<BridgeProgram, string> = { blender: 'Blender', td: 'TouchDesigner', max: 'Max', live: 'Ableton Live' }
export const SCRIPT_LANGUAGE: Record<ScriptProgram, string> = { blender: 'Python (bpy · C · D · Vector)', td: 'Python (op · project · td)', max: 'JavaScript [js] 함수 몸통 (patcher · post · scope · return)' }
/** 정직한 한계(cw_console.py · cw_max_patch.js 문서와 같음) — 실행 전에 보인다 */
export const SCRIPT_LIMIT_NOTE: Record<ScriptProgram, string> = {
  blender: '시간 한도·멈추기는 Python 줄 사이에서만 — 렌더 한 번 같은 긴 bpy 호출 안에서는 그 호출이 끝난 뒤에 멈춰요.',
  td: '시간 한도·멈추기는 Python 줄 사이에서만 — 도는 동안 TD 화면이 멈춰요.',
  max: 'Max [js]에는 시간 한도·멈추기가 없어요 — 끝없는 반복은 Max를 멈춰요.',
}

export type LogLevel = 'info' | 'warn' | 'error'
export interface LogLine { seq: number; t: number; src: 'app' | 'bridge'; level: LogLevel; text: string }
export interface BridgeLogAnswer {
  program: BridgeProgram; status: 'ok' | 'not-connected' | 'no-answer'; lines: LogLine[]; next: number; dropped: number
  link: { state: string; session: number | null; frames: number | null; lastFrameAgeMs: number | null; connectedMs: number | null }
  facts: Record<string, unknown>; replyMs: number | null; answering: boolean | null
}
export interface RunAnswer {
  id: string; program: ScriptProgram; by: 'person' | 'ai'; how: 'person' | 'ai-free' | 'ai-approved' | 'refused'; at: number; sha256: string; limit: number
  status: 'ran' | 'refused' | 'rejected' | 'unknown' | 'not-connected' | 'stopped'; endedAt: number
  result?: 'ok' | 'error' | 'timeout' | 'stopped'; out?: string; err?: string; value?: string; ms?: number | null; cut?: number; detail?: string
}
export interface ConsoleStateAnswer { status: string; aiFree: boolean; open: boolean; running: { program: ScriptProgram; id: string }[]; waiting: number }
export interface ConsoleConnections {
  bridgeLog(input: { program: BridgeProgram; since: number }): Promise<BridgeLogAnswer>
  consoleRun(input: { program: ScriptProgram; code: string; by: 'person' | 'ai'; limit: number }): Promise<RunAnswer>
  consoleAiFree(input: { on: boolean }): Promise<{ aiFree: boolean; status?: string; detail?: string }>
  consoleStop(input: Record<string, never>): Promise<{ status: string; dropped: number; stopping: number; aiFree: boolean }>
  consoleState(input?: Record<string, never>): Promise<ConsoleStateAnswer>
  consoleAskAI(input: { program: ScriptProgram; instruction: string }): Promise<{ status: 'written' | 'empty' | 'off'; code?: string; model?: string; detail?: string }>
}

export const LIMITS = { ring: 500, text: 400, out: 32000, value: 4000, code: 100000, results: 30 } as const
// oxlint-disable-next-line no-control-regex -- removing control characters from outside text is the point
const CONTROL = /[\u0000-\u0008\u000b-\u001f\u007f]/g
// oxlint-disable-next-line no-control-regex -- same, but keeps tab, newline and carriage return in program output
const OUT_CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g
const isObj = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === 'object' && !Array.isArray(v)
const text = (v: unknown, max: number, re = CONTROL) => (typeof v === 'string' ? v.replace(re, '').slice(0, max) : '')
const int = (v: unknown) => (typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : null)

/** 데스크톱 답을 다시 검사. 모양이 틀리면 null(그 답은 버림). */
export function parseLogAnswer(v: unknown, program: BridgeProgram): BridgeLogAnswer | null {
  if (!isObj(v) || v.program !== program || !Array.isArray(v.lines) || v.lines.length > LIMITS.ring || int(v.next) === null) return null
  if (v.status !== 'ok' && v.status !== 'not-connected' && v.status !== 'no-answer') return null
  const lines: LogLine[] = []
  for (const l of v.lines) {
    if (!isObj(l) || int(l.seq) === null || typeof l.text !== 'string') return null
    lines.push({ seq: l.seq as number, t: typeof l.t === 'number' && Number.isFinite(l.t) ? l.t : 0, src: l.src === 'bridge' ? 'bridge' : 'app',
      level: l.level === 'warn' || l.level === 'error' ? l.level : 'info', text: text(l.text, LIMITS.text) })
  }
  const link = isObj(v.link) ? v.link : {}
  return {
    program, status: v.status, lines, next: v.next as number, dropped: int(v.dropped) ?? 0,
    link: { state: text(link.state, 40) || 'unknown', session: int(link.session), frames: int(link.frames), lastFrameAgeMs: int(link.lastFrameAgeMs), connectedMs: int(link.connectedMs) },
    facts: isObj(v.facts) ? v.facts : {}, replyMs: int(v.replyMs), answering: typeof v.answering === 'boolean' ? v.answering : null,
  }
}
export function parseRunAnswer(v: unknown): RunAnswer | null {
  if (!isObj(v) || typeof v.id !== 'string' || !/^c[0-9a-f]{8,32}$/.test(v.id) || !SCRIPT_PROGRAMS.includes(v.program as ScriptProgram)) return null
  const statuses = ['ran', 'refused', 'rejected', 'unknown', 'not-connected', 'stopped']
  if (!statuses.includes(v.status as string) || (v.by !== 'person' && v.by !== 'ai')) return null
  const r: RunAnswer = {
    id: v.id, program: v.program as ScriptProgram, by: v.by, how: (['person', 'ai-free', 'ai-approved', 'refused'].includes(v.how as string) ? v.how : 'refused') as RunAnswer['how'],
    at: int(v.at) ?? 0, sha256: text(v.sha256, 64), limit: int(v.limit) ?? 0, status: v.status as RunAnswer['status'], endedAt: int(v.endedAt) ?? 0,
  }
  if (['ok', 'error', 'timeout', 'stopped'].includes(v.result as string)) r.result = v.result as RunAnswer['result']
  if (typeof v.out === 'string') r.out = text(v.out, LIMITS.out, OUT_CONTROL)
  if (typeof v.err === 'string') r.err = text(v.err, LIMITS.out, OUT_CONTROL)
  if (typeof v.value === 'string') r.value = text(v.value, LIMITS.value, OUT_CONTROL)
  if (typeof v.detail === 'string') r.detail = text(v.detail, 400)
  r.ms = int(v.ms); r.cut = int(v.cut) ?? 0
  return r
}

/** 기록 줄 몇 개를 복사할 글로(사람이 붙여 넣어 남에게 보이거나 찾아볼 수 있게). */
export function logAsText(program: BridgeProgram, lines: readonly LogLine[]): string {
  return lines.map((l) => `${new Date(l.t).toISOString()} ${PROGRAM_NAME[program]} ${l.src === 'bridge' ? '다리' : '앱'} ${l.level}: ${l.text}`).join('\n')
}
export function runAsText(r: RunAnswer, code: string): string {
  const who = r.by === 'person' ? '사람' : r.how === 'ai-free' ? 'AI(자유 사용)' : r.how === 'ai-approved' ? 'AI(사람 허락)' : 'AI'
  return [`${PROGRAM_NAME[r.program]} · ${who} · ${r.status}${r.result ? ` · ${r.result}` : ''}${r.ms != null ? ` · ${r.ms} ms` : ''} · ${r.id}`, '--- 스크립트', code,
    ...(r.out ? ['--- 출력', r.out] : []), ...(r.err ? ['--- 오류', r.err] : []), ...(r.value !== undefined ? ['--- 값', r.value] : []), ...(r.detail ? ['--- 이유', r.detail] : [])].join('\n')
}

/** 프로그램마다 받은 기록(앱 쪽 고리와 같은 상한) — 화면이 다시 켜져도(패널을 닫았다 열어도) 남음. */
const store: Record<BridgeProgram, { lines: LogLine[]; next: number; last: BridgeLogAnswer | null }> = {
  blender: { lines: [], next: 0, last: null }, td: { lines: [], next: 0, last: null }, max: { lines: [], next: 0, last: null }, live: { lines: [], next: 0, last: null },
}
const listeners = new Set<() => void>()
let version = 0
export const bridgeLogStore = {
  subscribe(f: () => void) { listeners.add(f); return () => { listeners.delete(f) } },
  version: () => version,
  get: (p: BridgeProgram) => store[p],
  merge(a: BridgeLogAnswer) {
    const s = store[a.program]
    const fresh = a.lines.filter((l) => l.seq > s.next)
    s.lines = [...s.lines, ...fresh].slice(-LIMITS.ring)
    s.next = Math.max(s.next, a.next)
    s.last = a
    version += 1
    listeners.forEach((f) => f())
  },
  /** 시험용 */
  reset() { for (const p of BRIDGE_PROGRAMS) store[p] = { lines: [], next: 0, last: null }; version += 1; listeners.forEach((f) => f()) },
}

/** 고정 길이 실행 결과 목록(최근 것이 위) — 실행한 글자 그대로와 함께 */
export interface RunRecord { answer: RunAnswer; code: string }
export function pushResult(list: readonly RunRecord[], r: RunRecord): RunRecord[] { return [r, ...list].slice(0, LIMITS.results) }
