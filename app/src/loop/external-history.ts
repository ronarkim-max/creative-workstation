/**
 * 외부 프로그램에 한 값 바꾸기의 기록 (TD-WRITE, 2026-11-04 사용자 승인: "바꾸기 전 값 기록 → 앱 실행 취소로 되돌림").
 *
 * 앱의 작품 Undo와 같은 실행 취소/다시 실행에서 시간 순서대로 섞여 되돌려지도록 각 기록에 시각을 둔다:
 * 실행 취소는 (작품 기록 맨 위, 외부 기록 맨 위) 중 더 나중 것을, 다시 실행은 더 먼저 것을 고른다.
 */
import type { TdOp } from './td-structure.ts'

/** desktop/mcp-ai-build.cjs maxBuildPlan이 받는 선언형 목록(데스크톱이 다시 검사 — 앱을 믿지 않음) */
export interface MaxBuildSpec { listen: string; objects: { name: string; type: string; args?: (string | number)[] }[]; links?: { from: string; to: string; outlet?: number; inlet?: number }[]; input?: string }
/** maxBuildPlan과 같은 이름 규칙: 받기 rx·route + 물체마다 ai_<tag>_<이름> */
export const maxBuildVarnames = (tag: string, spec: MaxBuildSpec) => [`ai_${tag}_rx`, `ai_${tag}_route`, ...spec.objects.map((o) => `ai_${tag}_${o.name}`)]

/** 되돌릴 수 있는 외부 쓰기: 값 하나 바꾸기(A3), 조각 꽂기(A4, 되돌리기 = 빼기), 여기서부터 다시(A5, 되돌리기 = 복사본 지우기). */
export type ExternalAction =
  | { kind: 'set'; path: string; par: string; before: number | boolean; after: number | boolean }
  | { kind: 'plug'; id: string; root: string; ops: TdOp[]; target?: string; /** BIND-EDIT-01: 사람이 고른 채우기(되돌리기·다시 하기도 같은 채우기로) */ bind?: Record<string, string> }
  | { kind: 'branch'; id: string; root: string; ops: TdOp[]; momentAt: number }
  /** COPY-DELETE(사용자 2026-11-06): 복사본을 앱에서 지우기. 되돌리기 = 같은 id·같은 순간으로 다시 만들기(우리 공간 안만). */
  | { kind: 'remove-copy'; id: string; root: string; ops: TdOp[]; momentAt: number }
  /** MCP-UNDO-01(사용자 2026-11-08 "권장하는 대로"): MCP로 뒤에서 지은 것 하나. 되돌리기 = 그 짓기가 만든 것만 통째로 지우기, 다시 하기 = 다시 짓기. */
  | { kind: 'build'; build: string }
  /** D9-1: 사람이 Renat에서 Max에 지은 물체 묶음(앱 범위 ai_<tag>_ 이름만 — ASSUMPTION D9-SCOPE). 되돌리기 = 그 이름 물체만 지우기, 다시 하기 = 같은 목록으로 다시 짓기 */
  | { kind: 'max-build'; tag: string; spec: MaxBuildSpec; varnames: string[] }
  /**
   * UNDO-GROUP-01: 사람 행동(또는 AI 한 번) 하나가 여러 프로그램(작품·앱 안 Blender·TD·Max·Blender·Live)을 바꾼 묶음 하나 —
   * 실행 취소 한 번 = 묶음 전체를 거꾸로(`app/undo-group.ts` → TXN-GROUP-01 엔진). once = 되돌릴 수 없어 되돌린다고 말하지 않는 것(이미 나간 소리 등).
   */
  | { kind: 'group'; group: string; steps: number; apps: string[]; once?: string[] }
export type ExternalChange = ExternalAction & {
  source: 'td' | 'blender' | 'ableton' | 'max'; label: string; at: number
  /** EXT-ACK-01: 보냈지만 그 프로그램의 답을 못 받음(됐는지 모름). 다음 구조에서 값이 보이면 확인됨/안 됨으로 정리한다. */
  unconfirmed?: true
  /** PK-18: 이 기록을 지금 자리에 놓은 거래(하기·다시 하기)의 id — `app/external-tx.ts` 작업 기록에서 단계·이유를 찾는다. */
  tx?: string
}

export class ExternalHistory {
  private past: ExternalChange[] = []
  /** 되돌린 것 + 되돌린 시각(다시 실행 순서용). 다시 하면 원래 시각(at) 그대로 past로 돌아간다. */
  private future: { change: ExternalChange; undoneAt: number; /** CW-206: 되돌리기를 보냈지만 답이 없었음(실제로 되돌렸는지 모름) */ undoUnconfirmed?: true; /** PK-18: 되돌리기 거래 id */ undoTx?: string }[] = []
  private listeners = new Set<() => void>()
  private version = 0
  private readonly limit: number

  constructor(limit = 200) { this.limit = limit }

  /** 새로 바꿨을 때. 다시 실행 목록은 비운다(작품 Undo와 같은 규칙). */
  record(change: ExternalChange): void {
    this.touch(change.source, change.at)
    this.past.push(change)
    if (this.past.length > this.limit) this.past.shift()
    this.future = []
    this.changed()
  }
  /** 되돌릴 기록을 꺼내 돌려준다(보낼 값 = before). undoTx = 그 되돌리기 거래(PK-18). */
  undo(undoneAt: number, undoTx?: string): ExternalChange | undefined {
    const c = this.past.pop(); if (!c) return undefined
    this.touch(c.source, undoneAt)
    this.future.push({ change: c, undoneAt, ...(undoTx ? { undoTx } : {}) }); this.changed(); return c
  }
  /** 다시 할 기록을 꺼내 돌려준다(보낼 값 = after). tx = 그 다시 하기 거래(PK-18) — 기록이 이제 그 거래를 가리킨다. */
  redo(tx?: string): ExternalChange | undefined {
    const f = this.future.pop(); if (!f) return undefined
    this.touch(f.change.source, Date.now())
    const c = tx ? { ...f.change, tx } : f.change
    this.past.push(c); this.changed(); return c
  }
  /** 실행 취소 순서: 원래 바꾼 시각 */
  lastPastAt(): number | undefined { return this.past.at(-1)?.at }
  /** 다시 실행 순서: 되돌린 시각 */
  lastUndoneAt(): number | undefined { return this.future.at(-1)?.undoneAt }
  /** 지금 되돌릴 수 있는 기록들(오래된 것부터) — 사건 타임라인 표시용, 바뀔 때만 새 배열. */
  entries(): readonly ExternalChange[] { if (this.cache?.v !== this.version) this.cache = { v: this.version, list: [...this.past] }; return this.cache.list }
  private cache: { v: number; list: readonly ExternalChange[] } | undefined
  peekUndo(): ExternalChange | undefined { return this.past.at(-1) }
  /** EXT-ACK-01 정리: 확인 안 된 기록이 실제로 적용된 것으로 보이면 확인됨으로 바꾼다. */
  confirm(c: ExternalChange): void { const i = this.past.indexOf(c); if (i < 0 || !c.unconfirmed) return; this.past[i] = { ...c, unconfirmed: undefined }; delete this.past[i]!.unconfirmed; this.changed() }
  /** EXT-ACK-01 정리: 확인 안 된 기록이 실제로는 적용되지 않았으면 지운다(되돌릴 것이 없음). */
  discard(c: ExternalChange): void { const i = this.past.indexOf(c); if (i < 0) return; this.past.splice(i, 1); this.changed() }
  /** 이미 있는 기록을 "확인 안 됨"으로 표시(다시 실행 목록은 건드리지 않음) */
  markUnconfirmed(c: ExternalChange): void { const i = this.past.indexOf(c); if (i < 0) return; this.past[i] = { ...c, unconfirmed: true }; this.changed() }
  /** 확인 안 된 기록들 */
  unconfirmed(): readonly ExternalChange[] { return this.past.filter((c) => c.unconfirmed) }
  peekRedo(): ExternalChange | undefined { return this.future.at(-1)?.change }
  /** CW-206: 방금 되돌린 기록을 "되돌리기 확인 안 됨"으로 표시 */
  markUndoUnconfirmed(c: ExternalChange): void { const f = this.future.find((x) => x.change === c); if (!f) return; f.undoUnconfirmed = true; this.changed() }
  /** 되돌리기를 확인하지 못한 기록들 */
  undoUnconfirmed(): readonly ExternalChange[] { return this.future.filter((x) => x.undoUnconfirmed).map((x) => x.change) }
  /** PK-18: 그 기록을 되돌린 거래 id(되돌린 것 목록에 있을 때) */
  undoTxOf(c: ExternalChange): string | undefined { return this.future.find((x) => x.change === c)?.undoTx }
  /** 정리: 실제로 되돌려졌음(값 = 바꾸기 전) */
  confirmUndo(c: ExternalChange): void { const f = this.future.find((x) => x.change === c); if (!f?.undoUnconfirmed) return; delete f.undoUnconfirmed; this.changed() }
  /**
   * 정리: 실제로는 되돌려지지 않았음(값 = 바꾼 값) → 되돌린 것 목록에서 빼고 다시 "실행 취소할 것"으로(원래 시각 그대로).
   * 그보다 나중에 되돌린 것들이 있으면 순서가 꼬이므로 그 경우에는 옮기지 않고 그대로 둔다(false).
   */
  revertUndo(c: ExternalChange): boolean {
    const i = this.future.findIndex((x) => x.change === c)
    if (i < 0 || !this.future[i]!.undoUnconfirmed || i !== this.future.length - 1) return false
    this.future.pop(); this.past.push(c); this.changed(); return true
  }

  /**
   * TIMELINE-HAND: 앱이 그 프로그램을 건드린 시각(기록·되돌리기·다시 하기·잇기가 보낸 값). 시간 막대가 "그 프로그램에서 바뀜"과
   * 앱이 한 일을 가르는 데 쓴다. 되돌린 기록이 목록에서 빠져도 시각은 남는다. 최근 500개, 바뀔 때 알리지 않음(그림 다시 그리기 줄임).
   */
  private touches: { source: 'td' | 'blender' | 'ableton' | 'max'; at: number }[] = []
  touch(source: 'td' | 'blender' | 'ableton' | 'max', at: number): void { this.touches.push({ source, at }); if (this.touches.length > 500) this.touches.splice(0, this.touches.length - 500) }
  touchedAt(source: 'td' | 'blender' | 'ableton' | 'max'): number[] { return this.touches.filter((t) => t.source === source).map((t) => t.at) }

  subscribe = (f: () => void) => { this.listeners.add(f); return () => { this.listeners.delete(f) } }
  getVersion = () => this.version
  private changed() { this.version++; this.listeners.forEach((f) => f()) }
}

/**
 * 실행 취소/다시 실행이 무엇을 되돌릴지: 작품(doc)과 외부(ext) 중 시각으로 고른다.
 * undo = 더 나중에 일어난 것, redo = 더 최근에 되돌린 것(되돌린 시각이 더 나중인 것).
 */
export function pickUndo(docAt: number | undefined, extAt: number | undefined): 'doc' | 'ext' | null {
  if (docAt === undefined && extAt === undefined) return null
  if (extAt === undefined) return 'doc'
  if (docAt === undefined) return 'ext'
  return extAt > docAt ? 'ext' : 'doc'
}
export function pickRedo(docUndoneAt: number | undefined, extUndoneAt: number | undefined): 'doc' | 'ext' | null {
  if (docUndoneAt === undefined && extUndoneAt === undefined) return null
  if (extUndoneAt === undefined) return 'doc'
  if (docUndoneAt === undefined) return 'ext'
  return extUndoneAt > docUndoneAt ? 'ext' : 'doc'
}
