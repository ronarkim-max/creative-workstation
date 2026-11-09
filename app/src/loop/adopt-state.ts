/**
 * PK-11 상태 단위 채택 — 결과 화면은 상태 장부(SimLive)가 **하나**라서, 버전을 보다가 원래로 돌아오면 원래 작품이 **버전에서 돈 상태**(입자 자리·표면·위상)에서
 * 말없이 이어진다(같은 열쇠의 노드). 상태를 고르지 않았는데 원래에 들어오는 셈이다(원본 보호와 부딪힘 — 이 PK에서 찾음).
 *
 * StateShelf: 보기(원래 / 버전 id)를 떠날 때 그 보기의 상태를 반올림 없이 적어 두고(PK-09 captureState), 돌아올 때 그 보기의 상태를 되살린다(PK-10 restoreStateRecord).
 * 사람이 "이 버전의 지금 상태도 가져가기"로 고른 노드(carry)만 떠나는 보기의 상태를 그대로 가져간다 = 상태 단위 부분 채택.
 * 상태는 작품 문서가 아니다 — 실행 취소가 아니라 "되돌리기(이 상태 전으로)"로 되돌린다(CW-501 "지금 한 번만"과 같은 종류). 되살린 결과를 숨기지 않음.
 * 화면 연결(App.tsx chooseVersion)은 총괄 요청 PK-11-state.
 */
import type { NodeId, Project } from '../model/types.ts'
import type { SimLive } from './sim-live.ts'
import { captureState, type StateRecord } from './trajectory.ts'
import { LIVE_RNG_BUDGET, restoreStateRecord, type RestoreResult } from './port-state.ts'

export interface ShelfResult { nodeId: NodeId; from: 'kept-here' | 'carried' | 'fresh'; result?: RestoreResult['result']; why: string }

export class StateShelf {
  private readonly saved = new Map<string, { t: number; state: StateRecord[] }>()
  /** 마지막으로 상태를 가져간 일(되돌리기용): 가져가기 전 그 보기의 상태 */
  private undoRecord: { viewId: string; state: StateRecord[] } | null = null

  /** 보기를 떠날 때: 지금 장부의 상태를 그 보기 이름으로 적어 둠 */
  leave(viewId: string, book: SimLive, doc: Project): void {
    this.saved.set(viewId, { t: book.lastT, state: captureState(book, doc) })
  }
  has(viewId: string): boolean { return this.saved.has(viewId) }

  /**
   * 보기에 들어올 때: 그 보기에 적어 둔 상태를 되살림(장부를 그 작품에 맞춘 뒤). carry에 든 노드는 되살리지 않고 지금 장부 상태(= 떠난 보기의 상태)를 그대로.
   * 적어 둔 것이 없으면(처음 들어옴) 지금 장부 그대로 — 그렇다고 돌려줌.
   */
  arrive(viewId: string, book: SimLive, doc: Project, carry: ReadonlySet<NodeId> = new Set()): ShelfResult[] {
    book.prepare(doc)
    const here = this.saved.get(viewId), out: ShelfResult[] = [], budget = { left: LIVE_RNG_BUDGET }
    if (carry.size) this.undoRecord = here ? { viewId, state: here.state.filter((s) => carry.has(s.nodeId)) } : null
    for (const s of here?.state ?? []) {
      if (carry.has(s.nodeId)) { out.push({ nodeId: s.nodeId, from: 'carried', why: '가져가기로 고른 상태 — 떠난 보기의 지금 상태 그대로' }); continue }
      if (s.kind === 'expr') { out.push({ nodeId: s.nodeId, from: 'fresh', why: '식 상태는 다시 넣지 않음(첫 바퀴에 생김)' }); continue }
      const r = restoreStateRecord(book, s, budget)
      out.push({ nodeId: s.nodeId, from: r.result === 'failed' ? 'fresh' : 'kept-here', result: r.result, why: r.why })
    }
    if (!here) for (const id of carry) out.push({ nodeId: id, from: 'carried', why: '이 보기에 적어 둔 상태가 없어 지금 상태 그대로' })
    return out
  }
  /** 마지막 상태 가져가기 되돌리기: 가져가기 전 그 노드들의 상태로(같은 보기에 있을 때만) */
  undoCarry(viewId: string, book: SimLive): ShelfResult[] | null {
    const u = this.undoRecord
    if (!u || u.viewId !== viewId) return null
    this.undoRecord = null
    const budget = { left: LIVE_RNG_BUDGET }
    return u.state.map((s) => { const r = restoreStateRecord(book, s, budget); return { nodeId: s.nodeId, from: r.result === 'failed' ? 'fresh' : 'kept-here', result: r.result, why: r.why } })
  }
  forget(viewId: string): void { this.saved.delete(viewId) }
}
