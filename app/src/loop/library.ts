/**
 * 라이브러리: 잡은 덩어리와 조각을 같은 곳에 보관한다(크기만 다른 같은 것).
 * 작품과 별개로 사용자 컴퓨터에 남아 다른 작품에서도 꺼내 쓴다.
 *
 * 저장은 실패할 수 있다(용량 초과, 저장 차단). 실패를 숨기지 않고 결과로 돌려준다.
 */
import { measureTraits, recordFrames, type CaptureRecord, type MotionTraits } from './capture.ts'
import { cleanExternal, type ExternalItem } from './external-fragment.ts'

import type { Closure } from './closure.ts'
import { cleanTrajectory, type FragmentTrajectory } from './trajectory.ts'
import type { StateSnapshot } from './cut.ts'
import type { SimSelection, StateEvent } from './sim-live.ts'
import { revisionOk, type Skill } from './skill.ts'
import { MAX_CONTROLS, type GestureControl } from './gesture-control.ts'
import { cleanKnowledge, type KnowledgeRecord } from './blend-toe-knowledge.ts'

export const LIBRARY_KEY = 'cw.library.v1'
export const MAX_ITEMS = 200
export const MAX_NAME = 120
export const MAX_TAG = 40
export const MAX_TAGS = 16

export interface LibraryItem {
  id: string
  /** 'capture' = 잡은 덩어리(그때 구조 포함). 이후 조각 종류가 늘어난다(FRAG-01). */
  kind: 'capture'
  name: string
  /** 이름을 사람이 고쳤는지(자동 이름과 구분) */
  nameEdited: boolean
  folder: string
  tags: string[]
  createdAt: number
  seconds: number
  media: string[]
  traits: MotionTraits
  /** 미리보기 곡선(속도, 0~1 정규화 전 값) */
  preview: number[]
  record: CaptureRecord
  /** 화면에서 고른 물체를 뜯은 경우(사용자 정정 2026-11-03). 없으면 시간 구간으로 잡은 것. */
  object?: ObjectPart
}

/** 물체 뜯기: 무엇을 골랐는지 + 만드는 규칙(실제 그래프 부분) + 사람이 함께 넣기로 고른 연결된 것. */
export interface ObjectPart {
  particles: number[]
  shapes: string[]
  /** 고른 물체의 실제 궤적(첫 물체, x,y 번갈아, 0~1) */
  path: number[]
  /** 움직임을 만드는 규칙 노드 ID(직접 추적) */
  ruleNodeIds: string[]
  /** 사람이 함께 넣기로 고른 연결된 출력 노드 ID */
  includedIds: string[]
  /** 규칙 + 함께 넣은 것만 담은 그래프 부분({nodes, edges} JSON) */
  ruleJson: string
  /** P5 CW-505: 이 조각을 다른 곳에서 돌리려면 필요한 것(잘린 입력·상태·장치·보증·출처). 예전 항목에는 없음 */
  closure?: Closure
  /** P5 CW-500/502: 실제 입자 시뮬레이션에서 고른 입자 + 그 구간에 한 상태 조작(문서 밖). 예전 항목에는 없음 */
  sim?: { picks: SimSelection[]; stateEvents: StateEvent[] }
  /** PD-04: 뜯을 때 바깥으로 자른 규칙 노드(그 자리는 소켓) · 함께 담은 그 순간 상태. 예전 항목에는 없음 */
  cutOut?: string[]
  state?: StateSnapshot[]
  /**
   * PK-09: 뜯을 때 기록한 경계 궤적(소켓 원래 입력·상태 슬롯 기록·원래 출력·시계·effect) — Closure와 **따로** 둔 독립 기록(CUT-01, Closure에는 해시 참조만).
   * 조각 작업대가 "단독으로 돌려도 원래와 같은가"를 구간별로 재고, 고친 조각을 원래 입력으로 구동하는 데 쓴다. 예전 항목에는 없음.
   */
  trajectory?: FragmentTrajectory
  /** 궤적이 있었는데 읽을 수 없었음(깨짐·해시 다름·새 판) — 조용히 버리지 않고 이유를 남김 */
  trajectoryBroken?: string
}

/** 모양만 확인하고 그대로(값 의미는 closureOf가 만든 것) — 틀리면 그 칸만 버림(항목은 살림) */
function cleanClosure(v: unknown): Closure | undefined {
  if (typeof v !== 'object' || v === null) return undefined
  const c = v as Record<string, unknown>, arr = (x: unknown) => Array.isArray(x)
  if (!isStrArr(c.nodes) || !arr(c.sockets) || !arr(c.outlets) || !arr(c.state) || !arr(c.bindings) || typeof c.replay !== 'object' || typeof c.lineage !== 'object' || !['runnable', 'needs-inputs', 'needs-binding'].includes(c.runnable as string)) return undefined
  return JSON.parse(JSON.stringify(c)) as Closure
}
function cleanSim(v: unknown): ObjectPart['sim'] | undefined {
  if (typeof v !== 'object' || v === null) return undefined
  const o = v as Record<string, unknown>
  const picks = Array.isArray(o.picks) ? o.picks.filter((x): x is SimSelection => typeof x === 'object' && x !== null && typeof (x as SimSelection).nodeId === 'string' && typeof (x as SimSelection).key === 'string' && Array.isArray((x as SimSelection).indices) && (x as SimSelection).indices.every((i) => Number.isInteger(i) && i >= 0)) : []
  const ev = Array.isArray(o.stateEvents) ? o.stateEvents.filter((x): x is StateEvent => typeof x === 'object' && x !== null && Number.isFinite((x as StateEvent).t) && typeof (x as StateEvent).nodeId === 'string' && ((x as StateEvent).op === 'reverse' || (x as StateEvent).op === 'turn') && Array.isArray((x as StateEvent).indices)) : []
  return picks.length || ev.length ? { picks, stateEvents: ev.slice(0, 500) } : undefined
}
function cleanControls(v: unknown): { controls?: GestureControl[] } {
  if (!Array.isArray(v)) return {}
  const ok = (k: unknown) => k === null || (typeof k === 'string' && k.length <= 128)
  const out = v.filter((c): c is GestureControl => typeof c === 'object' && c !== null && typeof (c as GestureControl).id === 'string' && typeof (c as GestureControl).name === 'string' && typeof (c as GestureControl).nodeId === 'string' && typeof (c as GestureControl).nodeKind === 'string' && ok((c as GestureControl).x) && ok((c as GestureControl).y) && Number.isFinite((c as GestureControl).gain)).slice(0, MAX_CONTROLS)
  return out.length ? { controls: out } : {}
}
export const MAX_SKILLS = 50
/** 원리 기록: 모양 확인은 PK-16 cleanKnowledge 그대로(틀린 기록만 버림) · 같은 원리 id는 마지막 것 · 최근 MAX_PRINCIPLES개 */
export const MAX_PRINCIPLES = 200
function cleanPrinciples(v: unknown): { principles?: KnowledgeRecord[] } {
  if (!Array.isArray(v)) return {}
  const out = v.map(cleanKnowledge).filter((k): k is KnowledgeRecord => k !== null).slice(-MAX_PRINCIPLES)
  return out.length ? { principles: out } : {}
}
/**
 * ARCHIVE-RESTORE-01(사용자 결정 2026-11-16 14:5x, 요청표 28 — "보관 칸으로 옮기고 되살리기"): 보관 칸. 가득 찬 원리 기록에서 비키는 것은 지우지 않고 여기로.
 * 보관 칸은 상한에 닿아도 저절로 지우지 않음(영구 삭제는 사람이 확인하고 할 때만) — 보관 칸도 가득이면 비키지 않고 새 기록을 넣지 않음(이유를 말함).
 */
export const MAX_ARCHIVED_PRINCIPLES = 2000
export type ArchivedPrinciple = KnowledgeRecord & { archivedAt: number }
function cleanArchive(v: unknown, active: readonly KnowledgeRecord[]): { principleArchive?: ArchivedPrinciple[] } {
  if (!Array.isArray(v)) return {}
  const live = new Set(active.map((k) => k.principleId))
  const out = v.map((x) => { const k = cleanKnowledge(x), at = (x as { archivedAt?: unknown } | null)?.archivedAt; return k && typeof at === 'number' && Number.isFinite(at) ? { ...k, archivedAt: at } : null })
    .filter((k): k is ArchivedPrinciple => k !== null && !live.has(k.principleId)).slice(-MAX_ARCHIVED_PRINCIPLES) // 같은 id가 지금 기록에 있으면 지금 것이 이김
  return out.length ? { principleArchive: out } : {}
}
const withArchive = (state: LibraryState, archive: ArchivedPrinciple[]): LibraryState => {
  const { principleArchive: _old, ...rest } = state
  return archive.length ? { ...rest, principleArchive: archive } : rest
}
/** 가득 찬 기록에서 하나를 비켜 보관 칸으로(도구가 가리키지 않는 가장 오래된 것). 비킬 것이 없거나 보관 칸도 가득이면 null */
function evictToArchive(state: LibraryState, rest: KnowledgeRecord[], now: number): { principles: KnowledgeRecord[]; archive: ArchivedPrinciple[] } | null {
  const archive = state.principleArchive ?? []
  if (archive.length >= MAX_ARCHIVED_PRINCIPLES) return null
  // 독립 검토(Codex 11-14): 도구가 "가리킨다"는 그 도구가 아직 있을 때만(휴지통 포함 — 되살릴 수 있음). 완전히 지운 도구의 옛 링크는 자리를 막지 않음
  const free = rest.findIndex((k) => !linkedToLiveSkill(state, k))
  if (free < 0) return null
  return { principles: [...rest.slice(0, free), ...rest.slice(free + 1)], archive: [...archive.filter((a) => a.principleId !== rest[free]!.principleId), { ...rest[free]!, archivedAt: now }] }
}
/**
 * 원리 기록 하나를 더함(같은 principleId면 바꿈 — 도구 판 링크는 합침 · 보관 칸에 같은 id가 있으면 보관 것은 빠짐: 새 기록이 그 자리).
 * CW-1002(상한이 창작 기록을 말없이 지우지 않게) + ARCHIVE-RESTORE-01: 가득 찼으면 **도구가 가리키지 않는** 가장 오래된 기록 하나를 **보관 칸으로 옮김**(지우지 않음 — 되살릴 수 있음).
 * 모두 도구가 가리키는 기록이거나 보관 칸도 가득이면 옛 것을 옮기지 않고 새 기록을 넣지 않는다(작품에 넣은 식 노드는 그대로). 어느 쪽이든 `principleCapNote`가 사람에게 할 말을 준다.
 */
export function addPrinciple(state: LibraryState, rec: KnowledgeRecord, now: number = Date.now()): LibraryState {
  const all = state.principles ?? []
  const old = all.find((k) => k.principleId === rec.principleId)
  const merged = old ? { ...rec, linkedSkillRevisions: [...new Set([...(old.linkedSkillRevisions ?? []), ...(rec.linkedSkillRevisions ?? [])])] } : rec
  const rest = all.filter((k) => k.principleId !== rec.principleId)
  const archive = (state.principleArchive ?? []).filter((a) => a.principleId !== rec.principleId)
  if (rest.length < MAX_PRINCIPLES) return withArchive({ ...state, principles: [...rest, merged] }, archive)
  const ev = evictToArchive({ ...state, principleArchive: archive }, rest, now)
  if (!ev) return state // 모두 도구가 쓰거나 보관 칸이 가득 — 아무것도 옮기지 않음(새 기록은 안 들어감)
  return withArchive({ ...state, principles: [...ev.principles, merged] }, ev.archive)
}
/**
 * 보관 칸의 기록 하나를 되살림(맨 뒤 = 방금 손댄 것으로). 원리 기록이 가득이면 도구가 쓰지 않는 가장 오래된 것을 보관 칸으로 **맞바꿈**.
 * 맞바꿀 것이 없으면(모두 도구가 씀) 되살리지 않고 이유. note는 사람에게 할 말.
 */
export function restorePrinciple(state: LibraryState, principleId: string, now: number = Date.now()): { state: LibraryState; note: string } {
  const archive = state.principleArchive ?? [], hit = archive.find((a) => a.principleId === principleId)
  if (!hit) return { state, note: '보관 칸에 그 기록이 없어요' }
  const { archivedAt: _at, ...rec } = hit
  const left = archive.filter((a) => a.principleId !== principleId)
  const all = (state.principles ?? []).filter((k) => k.principleId !== principleId)
  if (all.length < MAX_PRINCIPLES) return { state: withArchive({ ...state, principles: [...all, rec] }, left), note: `되살렸어요 · ${rec.claim.slice(0, 60)}` }
  const free = all.findIndex((k) => !linkedToLiveSkill(state, k))
  if (free < 0) return { state, note: `원리 기록이 ${MAX_PRINCIPLES}개로 가득 차 있고 모두 지금 있는 도구가 쓰고 있어 되살리지 못했어요(보관 칸에 그대로) — 도구를 휴지통에서 완전히 지우면 그 도구만 쓰던 기록의 자리가 나요` }
  const out = all[free]!
  return { state: withArchive({ ...state, principles: [...all.slice(0, free), ...all.slice(free + 1), rec] }, [...left, { ...out, archivedAt: now }]), note: `되살렸어요 · ${rec.claim.slice(0, 60)} — 원리 기록이 가득이라 도구가 쓰지 않는 가장 오래된 하나를 보관 칸으로 맞바꿨어요(되살릴 수 있어요): ${out.claim.slice(0, 60)}` }
}
/** 보관 칸에서 영구 삭제 — 사람이 확인하고 누를 때만(화면이 확인을 받음). 지금 기록은 건드리지 않음 */
export function deleteArchivedPrinciple(state: LibraryState, principleId: string): LibraryState {
  return withArchive(state, (state.principleArchive ?? []).filter((a) => a.principleId !== principleId))
}
/** 링크 글 `도구id@판`의 도구 id — 판(숫자)은 마지막 @ 뒤라 id에 @가 있어도 같은 규칙(만들기·찾기·빼기 모두 이것 하나) */
export const linkSkillId = (t: string) => { const i = t.lastIndexOf('@'); return i < 0 ? t : t.slice(0, i) }
/** 이 원리 기록을 쓰는 지금 있는 도구(휴지통 포함 — 되살릴 수 있음) id들 */
export function liveSkillsOf(state: LibraryState, k: KnowledgeRecord): Set<string> {
  const live = new Set((state.skills ?? []).map((s) => s.id))
  return new Set((k.linkedSkillRevisions ?? []).map(linkSkillId).filter((id) => live.has(id)))
}
export const linkedToLiveSkill = (state: LibraryState, k: KnowledgeRecord): boolean => liveSkillsOf(state, k).size > 0
/** 도구를 완전히 지울 때: 원리 기록에서 **그 도구**의 링크만 뺀다(id가 겹치는 다른 도구는 그대로 · 원리 기록 자체는 그대로) */
export function unlinkSkill(state: LibraryState, skillId: string): LibraryState {
  if (!state.principles?.length) return state
  return { ...state, principles: state.principles.map((k) => ({ ...k, linkedSkillRevisions: (k.linkedSkillRevisions ?? []).filter((t) => linkSkillId(t) !== skillId) })) }
}
/** addPrinciple 전·후를 보고 상한 때문에 생긴 일을 사람 말로(없으면 null) */
export function principleCapNote(before: LibraryState, after: LibraryState, rec: KnowledgeRecord): string | null {
  const b = before.principles ?? [], a = after.principles ?? []
  if (!a.some((k) => k.principleId === rec.principleId)) {
    if ((before.principleArchive?.length ?? 0) >= MAX_ARCHIVED_PRINCIPLES && b.some((k) => !linkedToLiveSkill(before, k)))
      return `원리 기록이 ${MAX_PRINCIPLES}개로 가득이고 보관 칸도 ${MAX_ARCHIVED_PRINCIPLES}개로 가득이라 이번 원리는 기록에 넣지 못했어요(작품에 넣은 것은 그대로 · 아무것도 지우지 않음) — 보관 칸에서 필요 없는 것을 완전히 지우면 자리가 나요`
    // 독립 검토(Codex 11-14 2차): 안내는 실제로 자리가 나는 길만 — 도구 하나만 쓰는 기록이 있으면 그 도구 이름, 없으면 그렇다고
    const only = b.map((k) => liveSkillsOf(before, k)).find((s) => s.size === 1), id = only ? [...only][0]! : null
    const name = id ? (before.skills ?? []).find((s) => s.id === id)?.name ?? id : null
    return `원리 기록이 ${MAX_PRINCIPLES}개로 가득 차 있고 모두 지금 있는 도구가 쓰고 있어 이번 원리는 기록에 넣지 못했어요(작품에 넣은 것은 그대로) — ${name ? `도구 "${name}"을(를) 휴지통에서 완전히 지우면 그 도구만 쓰던 기록의 자리가 나요` : '기록마다 도구가 둘 이상 쓰고 있어 도구 하나를 지워서는 자리가 나지 않아요'}`
  }
  const gone = b.find((k) => !a.some((x) => x.principleId === k.principleId))
  return gone ? `원리 기록이 ${MAX_PRINCIPLES}개로 가득 차 도구가 쓰지 않는 기록 중 가장 오래 손대지 않은 하나를 보관 칸으로 옮겼어요(지우지 않음 — 도구 → 원리 보관에서 되살릴 수 있어요): ${gone.claim.slice(0, 60)}` : null
}
/** 모양만 확인(실행 전 늘 dry-run이 다시 검사). 등록 상태는 시험 기록이 있어야만 유지 — 손으로 고친 파일이 시험 없이 'registered'가 되지 않게 */
function cleanSkills(v: unknown): { skills?: Skill[] } {
  if (!Array.isArray(v)) return {}
  const out = v.filter((x): x is Skill => typeof x === 'object' && x !== null && typeof (x as Skill).id === 'string' && typeof (x as Skill).name === 'string'
    && ((x as Skill).mode === 'macro' || (x as Skill).mode === 'tool') && ((x as Skill).origin === 'user' || (x as Skill).origin === 'ai')
    && Array.isArray((x as Skill).ops) && Array.isArray((x as Skill).roles) && Array.isArray((x as Skill).fresh) && typeof (x as Skill).revision === 'string'
    && typeof (x as Skill).fixture === 'object' && (x as Skill).fixture !== null)
    .slice(0, MAX_SKILLS).map((x) => { const ok = revisionOk(x); const { trashed, ...rest } = x; return { ...rest, ...(typeof trashed === 'number' && Number.isFinite(trashed) ? { trashed } : {}), state: ok && x.state === 'registered' && x.test?.ok ? 'registered' as const : ok && x.state === 'tested' && x.test?.ok ? 'tested' as const : 'draft' as const } })
  return out.length ? { skills: out } : {}
}
const isStrArr = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === 'string')
/** PD-04 담은 상태: 모양만 확인(종류·열쇠·숫자 배열·크기 상한), 틀린 칸은 그 상태만 버림 */
const MAX_STATE_NUMBERS = 20000
function cleanState(v: unknown): StateSnapshot[] {
  if (!Array.isArray(v)) return []
  return v.filter((x): x is StateSnapshot => {
    if (typeof x !== 'object' || x === null) return false
    const o = x as Record<string, unknown>
    return typeof o.nodeId === 'string' && typeof o.slot === 'string' && typeof o.key === 'string' && isNum(o.t) && ['sim', 'form', 'osc'].includes(o.kind as string) && Array.isArray(o.data) && o.data.every((a) => isNumArr(a)) && (o.data as number[][]).reduce((n, a) => n + a.length, 0) <= MAX_STATE_NUMBERS
  }).slice(0, 8).map((x) => ({ nodeId: x.nodeId, slot: x.slot, kind: x.kind, key: x.key, t: x.t, data: x.data.map((a) => [...a]), rounding: 1e-4 as const }))
}
function cleanObject(v: unknown): ObjectPart | undefined {
  if (typeof v !== 'object' || v === null) return undefined
  const o = v as Record<string, unknown>
  const ints = (a: unknown) => Array.isArray(a) && a.every((x) => Number.isInteger(x) && (x as number) >= 0)
  if (!ints(o.particles) || !isStrArr(o.shapes) || !isNumArr(o.path) || !isStrArr(o.ruleNodeIds) || !isStrArr(o.includedIds) || typeof o.ruleJson !== 'string') return undefined
  const closure = cleanClosure(o.closure), sim = cleanSim(o.sim), state = cleanState(o.state)
  const traj = o.trajectory === undefined ? null : cleanTrajectory(o.trajectory)
  const broken = traj && !traj.ok ? traj.problems.join(' · ').slice(0, 300) : typeof o.trajectoryBroken === 'string' ? o.trajectoryBroken.slice(0, 300) : null
  return { particles: o.particles as number[], shapes: o.shapes, path: o.path, ruleNodeIds: o.ruleNodeIds, includedIds: o.includedIds, ruleJson: o.ruleJson, ...(closure ? { closure } : {}), ...(sim ? { sim } : {}), ...(isStrArr(o.cutOut) && o.cutOut.length ? { cutOut: o.cutOut.slice(0, 64) } : {}), ...(state.length ? { state } : {}),
    ...(traj?.ok ? { trajectory: traj.trajectory } : {}), ...(broken ? { trajectoryBroken: broken } : {}) }
}

export interface LibraryState {
  /** CW-605/606: 시연에서 만든 도구(재사용 절차형 스킬). 예전 기록에는 없음 */
  skills?: Skill[]
  /** CW-805: 끌기 조작기(결과 화면 손짓 → 노드 값). 예전 기록에는 없음 */
  controls?: GestureControl[]
  /**
   * PK-17 요청 (3) — 사용자 "코드로"(2026-11-09 18:45): "이 파일의 원리"에서 작품에 넣은 원리 기록(PK-16). 화면에 따로 보이지 않음 —
   * 도구 카드가 출처·근거 등급을 여기서 그대로 옮기고, 도구로 저장하면 기록에 도구@판을 이음. 뜯은 외부 조각의 knowledge 칸과 같은 모양. 예전 기록에는 없음.
   */
  principles?: KnowledgeRecord[]
  /** ARCHIVE-RESTORE-01(2026-11-16): 가득 차 비킨 원리 기록(지우지 않음 · 되살리기). 예전 기록에는 없음 */
  principleArchive?: ArchivedPrinciple[]
  version: 1
  items: LibraryItem[]
  /** 외부 프로그램 조각(LIB-EXT, 2026-11-04). 옛 저장본에는 없다 → 빈 목록. 같은 서랍에 함께 보인다. */
  externals: ExternalItem[]
}

export type LibraryResult = { ok: true; state: LibraryState } | { ok: false; message: string; state: LibraryState }

export const emptyLibrary = (): LibraryState => ({ version: 1, items: [], externals: [] })

const isStr = (v: unknown): v is string => typeof v === 'string'
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const isNumArr = (v: unknown): v is number[] => Array.isArray(v) && v.every(isNum)

function cleanItem(v: unknown): LibraryItem | null {
  if (typeof v !== 'object' || v === null) return null
  const o = v as Record<string, unknown>
  const r = o.record as Record<string, unknown> | undefined
  if (!isStr(o.id) || o.kind !== 'capture' || !isStr(o.name) || !isNum(o.createdAt) || !isNum(o.seconds)) return null
  if (!r || !isNumArr(r.t) || !isNumArr(r.wind) || !isNumArr(r.speed) || !isStr(r.projectJson) || !isNum(r.revision)) return null
  if (r.t.length !== r.wind.length || r.t.length !== r.speed.length) return null
  const gaps = Array.isArray(r.gaps) ? r.gaps.filter((g): g is [number, number] => Array.isArray(g) && g.length === 2 && isNum(g[0]) && isNum(g[1])) : []
  const record: CaptureRecord = { t: r.t, wind: r.wind, speed: r.speed, gaps, truncated: r.truncated === true, projectJson: r.projectJson, revision: r.revision, ...(Number.isInteger(r.firstRevision) && (r.firstRevision as number) >= 0 ? { firstRevision: r.firstRevision as number } : {}) }
  return {
    id: o.id,
    kind: 'capture',
    name: o.name.slice(0, MAX_NAME),
    nameEdited: o.nameEdited === true,
    folder: isStr(o.folder) ? o.folder.slice(0, MAX_TAG) : '',
    tags: Array.isArray(o.tags) ? o.tags.filter(isStr).map((t) => t.slice(0, MAX_TAG)).slice(0, MAX_TAGS) : [],
    createdAt: o.createdAt,
    seconds: o.seconds,
    media: Array.isArray(o.media) ? o.media.filter(isStr) : [],
    traits: measureTraits(recordFrames(record)),
    preview: isNumArr(o.preview) ? o.preview : [],
    record,
    ...(o.object !== undefined && cleanObject(o.object) ? { object: cleanObject(o.object) } : {}),
  }
}

/** 손상되거나 읽을 수 없으면 빈 라이브러리(작업은 막지 않는다). 읽을 수 있는 항목만 살린다. */
export function readLibrary(storage: Pick<Storage, 'getItem'> | null): LibraryState {
  try {
    const raw = storage?.getItem(LIBRARY_KEY)
    if (!raw) return emptyLibrary()
    const parsed = JSON.parse(raw) as unknown
    if (typeof parsed !== 'object' || parsed === null || (parsed as { version?: unknown }).version !== 1) return emptyLibrary()
    const items = (parsed as { items?: unknown }).items
    const externals = (parsed as { externals?: unknown }).externals
    const base: LibraryState = {
      version: 1,
      items: Array.isArray(items) ? items.map(cleanItem).filter((x): x is LibraryItem => x !== null).slice(0, MAX_ITEMS) : [],
      externals: Array.isArray(externals) ? externals.map(cleanExternal).filter((x): x is ExternalItem => x !== null).slice(0, MAX_ITEMS) : [],
      ...cleanSkills((parsed as { skills?: unknown }).skills),
      ...cleanControls((parsed as { controls?: unknown }).controls),
      ...cleanPrinciples((parsed as { principles?: unknown }).principles),
    }
    return { ...base, ...cleanArchive((parsed as { principleArchive?: unknown }).principleArchive, base.principles ?? []) }
  } catch {
    return emptyLibrary()
  }
}

/**
 * Q-05 (품질 감사): 읽다가 깨졌거나 버린 항목이 있으면, 다음 저장이 원래 기록을 덮어 영영 잃지 않도록 알린다.
 * dropped = 모양이 맞지 않아 읽지 못한 항목 수(캡처+외부), broken = 기록 자체를 읽을 수 없음. raw = 원래 기록 그대로.
 */
export function readLibraryChecked(storage: Pick<Storage, 'getItem'> | null): { state: LibraryState; problem: { raw: string; dropped: number; broken: boolean } | null } {
  let raw: string | null | undefined
  try { raw = storage?.getItem(LIBRARY_KEY) } catch { return { state: emptyLibrary(), problem: null } }
  if (!raw) return { state: emptyLibrary(), problem: null }
  const state = readLibrary(storage)
  let total = 0, broken = false
  try {
    const parsed = JSON.parse(raw) as { version?: unknown; items?: unknown; externals?: unknown }
    if (typeof parsed !== 'object' || parsed === null || parsed.version !== 1) broken = true
    else {
      total = (Array.isArray(parsed.items) ? parsed.items.length : 0) + (Array.isArray(parsed.externals) ? parsed.externals.length : 0)
      // 원리 기록(요청 PK-17 (3))도 모양이 틀려 버린 것이 있으면 알림 — 덮어서 잃지 않게(상한으로 자른 것은 셈하지 않음)
      const pr = (parsed as { principles?: unknown }).principles
      if (Array.isArray(pr)) total += Math.min(pr.length, MAX_PRINCIPLES) - (state.principles?.length ?? 0)
      // 보관 칸도(ARCHIVE-RESTORE-01) — 모양이 틀려 버린 것만(지금 기록과 겹쳐 빠진 것·상한으로 자른 것은 셈하지 않음)
      const ar = (parsed as { principleArchive?: unknown }).principleArchive
      if (Array.isArray(ar)) { const live = new Set((state.principles ?? []).map((k) => k.principleId)); total += Math.min(ar.filter((x) => !live.has((x as { principleId?: unknown } | null)?.principleId as string)).length, MAX_ARCHIVED_PRINCIPLES) - (state.principleArchive?.length ?? 0) }
    }
  } catch { broken = true }
  const dropped = broken ? 0 : Math.max(0, total - state.items.length - state.externals.length)
  return { state, problem: broken || dropped > 0 ? { raw, dropped, broken } : null }
}
export const LIBRARY_BACKUP_KEY = 'cw.library.v1.unreadable'

export function writeLibrary(storage: Pick<Storage, 'setItem'> | null, state: LibraryState): LibraryResult {
  if (!storage) return { ok: false, message: '라이브러리를 이 환경에 저장할 수 없습니다. 이번 실행 동안만 유지됩니다.', state }
  try {
    storage.setItem(LIBRARY_KEY, JSON.stringify(state))
    return { ok: true, state }
  } catch {
    return { ok: false, message: '라이브러리 저장 공간이 부족해 저장하지 못했습니다. 오래된 항목을 지우면 다시 저장됩니다.', state }
  }
}

export function addItem(state: LibraryState, item: LibraryItem): LibraryState | { error: string } {
  if (state.items.length >= MAX_ITEMS) return { error: `라이브러리는 최대 ${MAX_ITEMS}개까지 보관합니다. 지우고 다시 잡아 주세요.` }
  return { ...state, items: [item, ...state.items] }
}

export function renameItem(state: LibraryState, id: string, name: string): LibraryState {
  const clean = name.trim().slice(0, MAX_NAME)
  if (!clean) return state
  return { ...state, items: state.items.map((i) => (i.id === id ? { ...i, name: clean, nameEdited: true } : i)), externals: state.externals.map((i) => (i.id === id ? { ...i, name: clean, nameEdited: true } : i)) }
}

export function setTags(state: LibraryState, id: string, tags: readonly string[]): LibraryState {
  const clean = [...new Set(tags.map((t) => t.trim().slice(0, MAX_TAG)).filter(Boolean))].slice(0, MAX_TAGS)
  return { ...state, items: state.items.map((i) => (i.id === id ? { ...i, tags: clean } : i)), externals: state.externals.map((i) => (i.id === id ? { ...i, tags: clean } : i)) }
}

export function setFolder(state: LibraryState, id: string, folder: string): LibraryState {
  return { ...state, items: state.items.map((i) => (i.id === id ? { ...i, folder: folder.trim().slice(0, MAX_TAG) } : i)), externals: state.externals.map((i) => (i.id === id ? { ...i, folder: folder.trim().slice(0, MAX_TAG) } : i)) }
}

export function removeItem(state: LibraryState, id: string): LibraryState {
  return { ...state, items: state.items.filter((i) => i.id !== id), externals: state.externals.filter((i) => i.id !== id) }
}

/** 이름·태그·폴더 검색(대소문자 무시), 최근 순. */
export function searchItems(state: LibraryState, query: string, folder: string | null = null): LibraryItem[] {
  const q = query.trim().toLowerCase()
  return state.items
    .filter((i) => folder === null || i.folder === folder)
    .filter((i) => !q || i.name.toLowerCase().includes(q) || i.tags.some((t) => t.toLowerCase().includes(q)) || i.folder.toLowerCase().includes(q))
    .sort((a, b) => b.createdAt - a.createdAt)
}

export function folders(state: LibraryState): string[] {
  return [...new Set([...state.items, ...state.externals].map((i) => i.folder).filter(Boolean))].sort()
}

export function addExternal(state: LibraryState, item: ExternalItem): LibraryState | { error: string } {
  if (state.externals.length >= MAX_ITEMS) return { error: `외부 조각은 최대 ${MAX_ITEMS}개까지 보관합니다. 지우고 다시 뜯어 주세요.` }
  return { ...state, externals: [item, ...state.externals] }
}

/** 외부 조각 검색(이름·태그·폴더), 최근 순. */
export function searchExternals(state: LibraryState, query: string, folder: string | null = null): ExternalItem[] {
  const q = query.trim().toLowerCase()
  return state.externals
    .filter((i) => folder === null || i.folder === folder)
    .filter((i) => !q || i.name.toLowerCase().includes(q) || i.tags.some((t) => t.toLowerCase().includes(q)) || i.folder.toLowerCase().includes(q))
    .sort((a, b) => b.createdAt - a.createdAt)
}

// ---- Q-05/Q-29: 라이브러리 내보내기·가져오기(이 컴퓨터 밖에 백업하고 다른 컴퓨터로 옮기기) ----
export const LIBRARY_FILE_KIND = 'creative-workstation-library'
export const MAX_LIBRARY_FILE_CHARS = 16 * 1024 * 1024

/** 라이브러리 전체를 파일 글로(읽을 때와 같은 모양 + 종류 표시). */
export function exportLibrary(state: LibraryState): string {
  return JSON.stringify({ kind: LIBRARY_FILE_KIND, version: 1, items: state.items, externals: state.externals })
}

/** duplicates = 같은 ID·같은 내용(그대로 건너뜀). conflicts = 같은 ID인데 내용이 다름(다른 컴퓨터에서 이름·태그를 고친 것 등) — **지금 것을 그대로 두고** 센다(CW-205: 원본과 복사본을 몰래 섞지 않음). */
export interface ImportSummary { state: LibraryState; added: number; duplicates: number; conflicts: number; dropped: number; over: number }
/**
 * 파일의 항목을 지금 라이브러리에 더한다(덮지 않음). 같은 ID는 건너뛰고, 읽을 때와 같은 엄격한 검사를 통과한 것만,
 * 상한(MAX_ITEMS)을 넘는 것은 더하지 않고 센다.
 */
export function importLibrary(state: LibraryState, text: string): ImportSummary | { error: string } {
  if (text.length > MAX_LIBRARY_FILE_CHARS) return { error: `파일이 너무 커요(${Math.round(MAX_LIBRARY_FILE_CHARS / 1024 / 1024)}MB까지)` }
  let kind: unknown
  try { kind = (JSON.parse(text) as { kind?: unknown })?.kind } catch { return { error: '라이브러리 파일이 아니에요(JSON이 아님)' } }
  if (kind !== LIBRARY_FILE_KIND) return { error: '라이브러리 파일이 아니에요(종류 표시가 없음)' }
  const { state: incoming, problem } = readLibraryChecked({ getItem: () => text })
  if (problem?.broken) return { error: '라이브러리 파일을 읽을 수 없어요(모양이 다름)' }
  // 비교는 같은 검사를 거친 모양끼리(지금 것도 한 번 더 같은 검사로 — 저장 때 빠진 칸 차이를 "다름"으로 치지 않게)
  const canon = readLibraryChecked({ getItem: () => JSON.stringify(state) }).state
  const have = new Map<string, string>([...canon.items, ...canon.externals].map((x) => [x.id, JSON.stringify(x)]))
  const items = [...state.items], externals = [...state.externals]
  let added = 0, duplicates = 0, conflicts = 0, over = 0
  const take = <T extends { id: string }>(it: T, into: T[]) => {
    const mine = have.get(it.id)
    if (mine !== undefined) { if (mine === JSON.stringify(it)) duplicates++; else conflicts++; return }
    if (into.length >= MAX_ITEMS) { over++; return }
    into.push(it); have.set(it.id, JSON.stringify(it)); added++
  }
  for (const it of incoming.items) take(it, items)
  for (const it of incoming.externals) take(it, externals)
  return { state: { version: 1, items, externals }, added, duplicates, conflicts, dropped: problem?.dropped ?? 0, over }
}
