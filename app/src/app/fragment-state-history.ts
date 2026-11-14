/**
 * R0-STATE-REDO-01: 조각을 붙일 때 고른 출발 상태를 **그 붙이기의 실행 취소 기록 한 칸**에 묶어 둔다.
 * 전에는 붙일 때 한 번만 결과 바퀴 대기열(SimLive.pendingState)에 넣었다 → 실행 취소로 노드가 사라졌다가 다시 실행으로 돌아오면 말없이 처음부터였다.
 *
 * 하는 일(새 실행 취소 엔진·상태 보관소가 아님 — 기록은 DocumentStore, 넣기는 SimLive.pendingState + applyState 그대로):
 * - 붙이기: 전과 같은 자리에 한 번 넣는다(결과 바퀴가 그 노드의 장부를 만든 바퀴 끝에 한 번 적용).
 * - 그 붙이기를 실행 취소: 아직 안 들어간 것을 거둔다(사라진 노드를 기다리는 상태가 남지 않게).
 * - 그 붙이기를 다시 실행: **처음 고른 그 상태**를 같은 자리에 한 번 다시 넣는다(실행 취소하던 순간의 흘러간 상태가 아님).
 * - 다른 변경(값 고치기·선 잇기)의 실행 취소·다시 실행: 아무것도 안 함(돌던 노드를 되감지 않음).
 * - 화면의 작품이 바뀜(갈래·버전): 대기열은 하나뿐이라, 떠나는 작품의 **아직 안 들어간 것**을 대기열에서 거둬 그 작품 몫으로 맡아 두었다가
 *   그 작품이 다시 화면이 되면 돌려놓는다 — 같은 ID의 노드를 가진 다른 작품이 그 상태를 먹지 않게. 이미 들어간 것은 맡지 않는다(돌아올 때 상태는 STATE-SWITCH-01의 일).
 * 묶음은 그 붙이기가 그 작품의 실행 취소 기록(과거·다시 실행 목록)에 있는 동안만 산다 — 새 변경으로 다시 실행 목록이 지워지거나
 * 기록 상한에서 밀려나면 버린다(상한에서 밀려났는데 아직 한 번도 안 들어간 것만, 들어갈 때까지 어느 작품 것인지 기억함). 작품(DocumentStore)마다 따로이고, 파일에 저장하지 않는다(프로그램을 껐다 켜면 기록과 함께 없어짐).
 * "처음부터"를 고른 붙이기는 묶을 것이 없다(등록하지 않음). 고른 상태(payload)는 읽기만 한다.
 */
import type { DocumentStore, HistoryEntry, HistoryView } from '../model/history.ts'
import type { NodeId } from '../model/types.ts'
import { applyState } from '../loop/cut.ts'
import type { SimLive } from '../loop/sim-live.ts'

type Pending = SimLive['pendingState']
type Item = Pending extends Map<NodeId, infer V> ? V : never
/** 붙인 노드(새 ID) → 그 노드가 시작할 상태 — buildFragmentPaste·buildAssembly·previewSkill의 stateFor */
export type InsertionState = ReadonlyMap<NodeId, Parameters<typeof applyState>[2]>

/** held = 그 작품이 화면에 없는 동안 맡아 둔 것(아직 한 번도 안 들어간 노드) */
interface Insertion { readonly entry: HistoryEntry; readonly items: ReadonlyMap<NodeId, Item>; inDocument: boolean; readonly held: Set<NodeId> }
interface Watch { insertions: Insertion[]; past: HistoryView['past']; future: HistoryView['future']; readonly off: () => void }

export function createFragmentStateHistory(book: { readonly pendingState: Pending }) {
  const watches = new Map<DocumentStore, Watch>()
  let active: DocumentStore | null = null
  const enqueue = (x: Insertion) => { for (const [id, item] of x.items) book.pendingState.set(id, item) }
  /** 아직 안 들어간 것만 거둔다 — 대기열에 있는 것이 이 붙이기가 넣은 바로 그 항목일 때만(이미 들어간 것은 대기열에 없음) */
  const withdraw = (x: Insertion) => { for (const [id, item] of x.items) if (book.pendingState.get(id) === item) book.pendingState.delete(id) }
  /** 아직 한 번도 안 들어간 것이 있는가(대기열에서 기다림 · 화면 밖이라 맡아 둠) */
  const waiting = (x: Insertion) => x.held.size > 0 || [...x.items].some(([id, item]) => book.pendingState.get(id) === item)
  /** 묶음을 둘 이유: 실행 취소·다시 실행으로 닿을 수 있거나, 기록에서는 밀려났어도(상한) 문서에 그대로이고 아직 기다리는 것이 있음(주인 없는 대기 상태가 다른 작품으로 새지 않게 — 들어가면 버림) */
  const alive = (w: Watch, x: Insertion) => w.past.includes(x.entry) || w.future.includes(x.entry) || (x.inDocument && waiting(x))
  const drop = (store: DocumentStore, w: Watch) => { w.off(); watches.delete(store) }
  const forget = (store: DocumentStore, w: Watch) => { drop(store, w); for (const x of w.insertions) withdraw(x) }
  /** 화면을 떠나는 작품: 아직 안 들어간 것을 대기열에서 거둬 맡아 둔다 */
  const hold = (w: Watch) => { for (const x of w.insertions) for (const [id, item] of x.items) if (book.pendingState.get(id) === item) { book.pendingState.delete(id); x.held.add(id) } }
  /** 화면으로 돌아온 작품: 맡아 둔 것을 돌려놓는다(그 붙이기가 지금 문서에 있을 때만 — 화면 밖에서 실행 취소된 채면 다시 실행할 때 처음부터 다시 넣음) */
  const giveBack = (store: DocumentStore, w: Watch) => {
    for (const x of w.insertions) { if (x.inDocument) for (const id of x.held) book.pendingState.set(id, x.items.get(id)!); x.held.clear() }
    w.insertions = w.insertions.filter((x) => alive(w, x))
    if (!w.insertions.length) drop(store, w)
  }
  /** 그 작품의 기록이 움직일 때: 붙이기 기록 칸이 과거(문서에 있음) ↔ 다시 실행 목록(문서에 없음) 사이를 오갔는지만 본다 */
  const follow = (store: DocumentStore) => {
    const w = watches.get(store)
    if (!w) return
    const { past, future } = store.getHistory()
    if (past === w.past && future === w.future) return // 조절 중 미리 보기 등: 기록은 그대로
    w.past = past; w.future = future
    w.insertions = w.insertions.filter((x) => {
      const now = past.includes(x.entry)
      if (!now && !future.includes(x.entry)) return alive(w, x) // 기록에서 사라짐(새 변경이 다시 실행 목록을 지움 · 상한에서 밀려남): 다시 실행할 수 없으니 버림 — 문서에 그대로이고 아직 기다리는 것이 있는 동안만 둠
      if (now === x.inDocument) return true // 다른 변경의 실행 취소·다시 실행
      x.inDocument = now
      if (!now) withdraw(x)
      else if (store === active) enqueue(x) // 화면에 없는 작품의 기록이 움직인 것은 화면의 장부에 넣지 않는다(이미 들어갔던 것이 돌아올 때 상태는 STATE-SWITCH-01이 정함 · 맡아 둔 것은 돌아올 때 돌려놓음)
      return true
    })
    if (!w.insertions.length) drop(store, w)
  }
  return {
    /** 조각을 붙인 직후(dispatch가 돌려준 기록 칸과 함께). 처음 넣기는 전과 같다 — 고른 상태가 없으면 아무것도 안 함. */
    insert(store: DocumentStore, entry: HistoryEntry, state: InsertionState): void {
      if (!state.size) return
      const x: Insertion = { entry, items: new Map([...state].map(([id, snap]) => [id, { snap, apply: applyState as never }])), inDocument: true, held: new Set() }
      const away = active !== null && store !== active // 화면에 없는 작품에 붙임: 그 작품이 화면이 될 때까지 맡아 둠
      if (away) for (const id of x.items.keys()) x.held.add(id)
      else enqueue(x)
      const { past, future } = store.getHistory()
      let w = watches.get(store)
      if (!w) watches.set(store, w = { insertions: [], past, future, off: store.subscribe(() => follow(store)) })
      w.insertions.push(x)
    },
    /** 지금 화면에 있는 작품(결과 바퀴가 도는 문서) — 대기열에는 이 작품의 것만 둔다: 다른 작품의 아직 안 들어간 것은 맡아 두고, 이 작품 몫으로 맡아 둔 것은 돌려놓는다 */
    setActive(store: DocumentStore | null): void {
      for (const [s, w] of watches) if (s !== store) hold(w)
      active = store
      const w = store && watches.get(store)
      if (store && w) giveBack(store, w)
    },
    /** 아직 쓰는 작품들만 남긴다 — 버린 작품(다른 파일을 엶 · 새 작품으로 바꿈)의 묶음과 아직 안 들어간 상태(맡아 둔 것 포함)는 버린다(다른 작품으로 새지 않게) */
    keep(stores: readonly DocumentStore[]): void { for (const [s, w] of [...watches]) if (!stores.includes(s)) forget(s, w) },
    dispose(): void { for (const [s, w] of [...watches]) forget(s, w); active = null },
    /** 지금 묶어 둔 붙이기 수(시험·점검용 — 기록에서 사라진 것이 남지 않는지) */
    size: (): number => [...watches.values()].reduce((n, w) => n + w.insertions.length, 0),
  }
}
export type FragmentStateHistory = ReturnType<typeof createFragmentStateHistory>
