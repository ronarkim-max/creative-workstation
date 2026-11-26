/**
 * FX-02 8차(총괄 11-26: "땜질 구조 → 명시적 상태기계"): 버전 복원 + 디스크 칸 보호를 순수 상태기계로.
 * 훅(version-autosave.ts)은 시계·디스크 다리·React 수명만 맡고, **무엇을 넣고 언제 보호를 풀지는 여기서만** 정한다.
 * 같은 규칙을 version-restore.test.ts가 끼워 넣기 순서를 생성기로 모두 돌려 매 단계 확인한다.
 *
 * 상태(요청 하나 = Machine 하나):
 *  - waiting  : 아직 아무것도 넣지 않음. 버전 자동 저장을 멈춤(빈 목록으로 남은 기록을 덮지 않음).
 *  - shown    : 무엇을 넣었음(applied: 출처 local|disk · 그 기록의 쓴 시각 at).
 *  - kept     : 넣기 전에 사람 편집이 있어 넣기를 거절함(사람 편집을 그대로 둠). 이 요청으로는 다시 넣지 않음.
 *  - released : 디스크 칸 보호를 풂(끝). 그 뒤 답은 모두 버림.
 *  - replaced : 새 요청으로 교체됨(끝). 그 뒤 답·이어 가기 모두 없음.
 * 따로 들고 가는 것: seenAt(디스크에서 본 이 작품 기록 중 가장 새 시각 — 옛 시도에서 본 것 포함) · applied(넣은 것: 출처·at)
 *  · seenDisk(이 작품의 디스크 기록을 한 번이라도 봤나) · settled(최신 시도가 판정할 수 있는 답을 줬나) · conflictAt(알림을 거듭 내지 않으려는 값 — 판정에는 안 씀).
 * 풀리지 않은 충돌 = conflicted(m): seenAt이 넣은 것의 at보다 새거나, 넣은 것이 없으면 저장소 at과 같거나 새다(①은 이것으로만 판정).
 *
 * 불변식(글 = docs/working/final/W1_STATE_20261126.md 8차 절, 시험 = version-restore.test.ts):
 *  ① conflicted(m)인 동안 디스크 보호를 풀지 않는다. 곧 이 요청이 본 디스크 기록 중 가장 새 것(seenAt)이
 *     · 넣은 것이 있으면 그 at보다 새거나(같은 at은 넣은 것과 같은 기록으로 봄 — 시각만 비교하므로 같은 시각의 다른 내용은 가리지 못함)
 *     · 넣은 것이 없으면 이 컴퓨터 저장소 기록의 at과 같거나 새면(같은 at도 충돌 — 보수적) 보호를 유지한다. conflictAt은 알림용이고 판정에 쓰지 않는다.
 *  ② 실제로 넣은 것이 없으면 "열었어요"를 띄우지 않는다. 넣었으면 무엇(출처)을 넣었는지 그대로 말한다.
 *  ③ 교체된 요청은 다시 살아나지 않는다(이어 가기에서도 지움 — RestoreLife.start).
 *  ④ 사람 편집이 늦은 자동 복원보다 먼저: 요청을 시작한 뒤(또는 마지막으로 넣은 뒤) 편집 세대가 바뀌었으면 넣지 않는다.
 * 보호를 푸는 것은 **최신 시도**의 답뿐이다(옛 시도의 답은 더 새 기록을 넣을 수는 있어도 끝내지 못함).
 * '기록 없음(none)'으로 푸는 근거: desktop/autosave-disk.cjs read()는 그 칸에 멀쩡한 파일이 하나도 없을 때만 none을 준다 → 덮을 기록이 없다.
 *  다만 이 요청에서 이미 이 작품의 디스크 기록을 봤는데 최신 시도가 none이면 서로 맞지 않으므로(파일이 깨져 옮겨졌을 수 있음) 읽기 실패로 본다(보수적).
 *  다른 작품의 정상 기록(otherWork)도 같은 규칙(이 작품 기록 없음).
 * 보장 범위: 이 요청 동안 **본** 디스크 기록만 지킨다. 한 번도 답이 오지 않은 읽기 너머의 기록은 알 수 없다(그래서 답이 없으면 보호를 계속함).
 */
import { parseVersions, type VersionsRead } from './recovery.ts'

export type Phase = 'waiting' | 'shown' | 'kept' | 'released' | 'replaced'
export type Source = 'local' | 'disk'
/** 디스크 읽기 답을 판정한 것 */
export type Answer = { kind: 'record'; read: VersionsRead & { at: number } } | { kind: 'none' } | { kind: 'fail'; why: string }
export type Effect =
  | { type: 'apply'; id: number; source: Source; read: VersionsRead }
  | { type: 'say'; text: string }
  | { type: 'read'; id: number; attempt: number }
  | { type: 'timer'; id: number }

export interface Machine {
  id: number
  phase: Phase
  mine: VersionsRead
  startGen: number
  appliedGen: number | null
  applied: { source: Source; at: number | undefined } | null
  seenDisk: boolean
  seenAt: number | undefined
  conflictAt: number | null
  settled: boolean
  attempts: number
  suspended: boolean
}

const lt = (a: number | undefined, b: number | undefined) => (a ?? -Infinity) < (b ?? -Infinity)
export const MSG = {
  slowLocal: (s: number) => `디스크 버전 기록 읽기 답이 늦어요(${s}초) — 이 컴퓨터 저장소의 기록으로 먼저 열었어요 · 답이 올 때까지 디스크 파일은 덮지 않아요`,
  failLocal: '디스크의 버전 기록을 읽지 못해 이 컴퓨터 저장소의 기록으로 열었어요 · 디스크 파일은 덮지 않아요(다시 읽을 때까지 버전은 이 컴퓨터 저장소에만 자동 저장)',
  failShown: (src: Source) => `디스크의 버전 기록을 다시 읽지 못했어요 · 지금 버전(${src === 'disk' ? '디스크에서 넣은 기록' : '이 컴퓨터 저장소의 기록'})을 그대로 둬요 · 디스크 파일은 덮지 않아요(다시 읽을 때까지 이 컴퓨터 저장소에만 자동 저장)`,
  failKept: '디스크의 버전 기록을 다시 읽지 못했어요 · 지금 편집을 그대로 두고 이 컴퓨터 저장소에만 자동 저장해요(디스크 파일은 덮지 않아요)',
  rejectFirst: '버전 기록을 되살리기 전에 편집이 있어 넣지 않았어요 · 지금 편집을 그대로 두고 자동 저장해요(디스크의 버전 기록은 확인 전에는 덮지 않아요)',
  conflictKeptSame: '디스크에 이 컴퓨터 저장소와 같은 시각의 버전 기록이 있지만 되살리기 전에 한 편집이 있어 넣지 않았어요 · 그 디스크 기록은 덮지 않고 둬요(이 작품을 여는 동안 버전은 이 컴퓨터 저장소에만 자동 저장)',
  conflictKept: '디스크에 더 새 버전 기록이 늦게 왔지만 되살리기 전에 한 편집이 있어 넣지 않았어요 · 그 디스크 기록은 덮지 않고 둬요(이 작품을 여는 동안 버전은 이 컴퓨터 저장소에만 자동 저장)',
  conflictShown: '디스크에 더 새 버전 기록이 늦게 왔지만 그사이 편집이 있어 넣지 않았어요 · 그 디스크 기록은 덮지 않고 둬요(이 작품을 여는 동안 버전은 이 컴퓨터 저장소에만 자동 저장)',
  lateDisk: '디스크의 더 새 버전 기록이 늦게 와서 그것으로 바꿨어요(그사이 편집 없음)',
} as const

/** 넣기 시도(④): 기준 세대에서 편집이 없을 때만 넣음. 디스크 기록을 못 넣으면 충돌로 남김(①) */
function offer(m: Machine, read: VersionsRead, source: Source, gen: number, out: Effect[], wasShown: boolean): boolean {
  const base = m.appliedGen ?? m.startGen
  if (gen !== base) {
    if (source === 'disk' && read.at !== undefined) m.conflictAt = Math.max(m.conflictAt ?? -Infinity, read.at)
    if (m.phase === 'waiting') { m.phase = 'kept'; out.push({ type: 'say', text: MSG.rejectFirst }) }
    else if (source === 'disk') out.push({ type: 'say', text: m.phase === 'kept' ? MSG.conflictKept : MSG.conflictShown })
    return false
  }
  m.applied = { source, at: read.at }; m.appliedGen = gen; m.phase = 'shown'
  if (m.conflictAt !== null && !lt(read.at, m.conflictAt)) m.conflictAt = null // 그 충돌과 같거나 더 새 기록을 넣음
  out.push({ type: 'apply', id: m.id, source, read })
  if (wasShown && source === 'disk') out.push({ type: 'say', text: MSG.lateDisk })
  return true
}
/** 지금 가진 것의 시각(①의 비교 바탕) */
const haveAt = (m: Machine) => (m.applied ? m.applied.at : m.mine.at)
/** ① 풀리지 않은 충돌: 본 디스크 기록 중 가장 새 것이 넣은 것보다 새거나, 넣은 것이 없으면 저장소 at과 같거나 새다(옛 시도에서 본 것 포함) */
export const conflicted = (m: Machine) => m.seenAt !== undefined && (m.applied ? lt(m.applied.at, m.seenAt) : !lt(m.seenAt, m.mine.at))

export function createMachine(id: number, mine: VersionsRead, gen: number, hasDisk: boolean): { m: Machine; out: Effect[] } {
  const m: Machine = { id, phase: 'waiting', mine, startGen: gen, appliedGen: null, applied: null, seenDisk: false, seenAt: undefined, conflictAt: null, settled: false, attempts: 0, suspended: false }
  const out: Effect[] = []
  if (!hasDisk) { offer(m, mine, 'local', gen, out, false); m.phase = 'released'; m.settled = true; return { m, out } } // 디스크 없음 → 지킬 디스크 칸도 없음
  out.push(nextRead(m), { type: 'timer', id })
  return { m, out }
}
export function nextRead(m: Machine): Effect { m.attempts++; return { type: 'read', id: m.id, attempt: m.attempts } }
const done = (m: Machine) => m.phase === 'released' || m.phase === 'replaced' || m.suspended

/** 3초 안에 답이 없음 → 아직 아무것도 안 넣었으면 이 컴퓨터 저장소 것(④ 편집이 있으면 거절) */
export function onTimeout(m: Machine, gen: number, seconds: number): Effect[] {
  const out: Effect[] = []
  if (done(m) || m.phase !== 'waiting') return out
  if (offer(m, m.mine, 'local', gen, out, false)) out.push({ type: 'say', text: MSG.slowLocal(seconds) })
  return out
}

/** 다시 읽을지(보호 중이고 최신 시도가 판정할 답을 아직 안 줌) */
export const wantsRetry = (m: Machine) => !done(m) && !m.settled

export function onAnswer(m: Machine, attempt: number, a: Answer, gen: number): Effect[] {
  const out: Effect[] = []
  if (done(m)) return out
  const latest = attempt === m.attempts
  if (a.kind === 'record') {
    const at = a.read.at
    m.seenDisk = true
    if (lt(m.seenAt, at)) m.seenAt = at
    const wasKept = m.phase === 'kept'
    if (m.phase === 'waiting') {
      if (lt(m.mine.at, at)) offer(m, a.read, 'disk', gen, out, false)
      else if (latest) offer(m, m.mine, 'local', gen, out, false) // 디스크가 더 새지 않음 → 저장소 것(옛 시도면 최신 시도를 기다림)
    } else if (m.phase === 'shown' && lt(haveAt(m), at)) offer(m, a.read, 'disk', gen, out, true)
    if (m.phase === 'kept' && !lt(at, m.mine.at)) { // 넣은 것 없음 — 저장소 at과 같거나 더 새면 충돌(① 같은 at도 보수적으로)
      if (wasKept && (m.conflictAt === null || lt(m.conflictAt, at))) out.push({ type: 'say', text: lt(m.mine.at, at) ? MSG.conflictKept : MSG.conflictKeptSame }) // 같은 at이면 '더 새'라 하지 않음(9차)
      m.conflictAt = Math.max(m.conflictAt ?? -Infinity, at)
    }
    if (latest) { m.settled = true; if (!conflicted(m) && m.phase !== 'waiting') m.phase = 'released' }
    return out
  }
  if (!latest) return out // 옛 시도의 none·실패는 버림(최신 시도를 끝내지 못함)
  if (a.kind === 'none' && !m.seenDisk) {
    m.settled = true
    if (m.phase === 'waiting') offer(m, m.mine, 'local', gen, out, false)
    if (!conflicted(m)) m.phase = 'released'
    return out
  }
  // 실패(또는 이미 디스크 기록을 봤는데 none — 맞지 않음, 보수적으로 실패)
  if (m.phase === 'waiting') { if (offer(m, m.mine, 'local', gen, out, false)) out.push({ type: 'say', text: MSG.failLocal }) }
  else if (m.phase === 'shown') out.push({ type: 'say', text: MSG.failShown(m.applied!.source) })
  else out.push({ type: 'say', text: MSG.failKept })
  return out
}

/** 작품 수명 하나의 복원(지금 요청 · 같은 수명에서 effect가 다시 깔릴 때 이어 갈 것) */
export class RestoreLife {
  cur: Machine | null = null
  /** ③ 새 요청이면 옛 요청은 replaced — 이어 가기에서도 사라짐 */
  start(id: number, mine: VersionsRead, gen: number, hasDisk: boolean): Effect[] {
    if (this.cur) this.cur.phase = 'replaced'
    const { m, out } = createMachine(id, mine, gen, hasDisk)
    this.cur = m
    return out
  }
  /** effect 정리(StrictMode·Activity 숨김·진짜 내림 — 구별할 수 없음): 답을 받지 않음. 진짜 내림이면 다시 깨지 않으니 끝 */
  suspend(): void { if (this.cur) this.cur.suspended = true }
  /** 같은 수명에서 다시 깔림: 이어 감(끝난 것·교체된 것은 이어 가지 않음) */
  wake(): Effect[] {
    const m = this.cur
    if (!m || !m.suspended) return []
    m.suspended = false
    if (m.phase === 'released' || m.phase === 'replaced') return []
    const out: Effect[] = []
    if (m.phase === 'waiting') out.push({ type: 'timer', id: m.id })
    if (!m.settled) out.push(nextRead(m))
    return out
  }
  get diskHeld(): boolean { return !!this.cur && this.cur.phase !== 'released' && this.cur.phase !== 'replaced' }
  get localHeld(): boolean { return !!this.cur && this.cur.phase === 'waiting' && !this.cur.suspended }
}

/** 디스크 버전 기록 글이 다른 작품의 정상 기록인가(형식이 다 맞아야 — 중간 형태는 깨진 글 · 6차 P2) */
export function otherWork(text: string, workId: string): boolean {
  try {
    const j = JSON.parse(text) as { v?: unknown; workId?: unknown; versions?: unknown; at?: unknown } | null
    return !!j && j.v === 1 && Array.isArray(j.versions) && typeof j.workId === 'string' && j.workId.length > 0 && j.workId !== workId && typeof j.at === 'number' && Number.isFinite(j.at)
  } catch { return false }
}
/** 디스크 다리의 읽기 답 → 판정(none · 이 작품 기록 · 실패). 다른 작품의 정상 기록 = 이 작품 기록 없음(none) · 깨진 글 = 실패 */
export function classify(raw: unknown, workId: string): Answer {
  const a = raw as { status?: string; text?: unknown; detail?: unknown } | undefined
  if (a?.status === 'none') return { kind: 'none' }
  if (a?.status !== 'ok' || typeof a.text !== 'string') return { kind: 'fail', why: typeof a?.detail === 'string' ? a.detail : String(a?.status ?? '답 없음') }
  const read = parseVersions(a.text, workId)
  if (read.at !== undefined) return { kind: 'record', read: read as VersionsRead & { at: number } }
  return otherWork(a.text, workId) ? { kind: 'none' } : { kind: 'fail', why: '기록이 깨졌어요' }
}
