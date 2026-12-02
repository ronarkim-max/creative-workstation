/**
 * D4(FC-12) 사건 연산 — 실시간 쪽(메인 스레드 · 결과 바퀴가 읽음). 받기 노드마다 상태 하나: Pd → 앱 사건 큐(pdOut.events — 커서 (gen, seq) 뒤만)를
 * model/event-ops.ts의 feed·read 그대로(기록 재생 runEventOps와 같은 함수 — D4-T07). '지금' = 처리기 보고 프레임(pdOut.now — 사건과 같은 시계).
 * 노드가 생기거나 연산 글이 바뀐 때는 **그 뒤 사건부터**(이미 지난 사건을 세지 않음). 보관이 밀려 못 받은 사건은 missed로 셈(지어내지 않음).
 * 소리 스레드와 무관(D4-T09) — 처리기는 이 상태를 모른다.
 */
import type { NodeId } from '../model/types.ts'
import { evStateNew, feed, fromPd, parseEventOps, read, type EvPlan, type EvState } from '../model/event-ops.ts'
import { pdOut } from './pd-out.ts'

const live = new Map<NodeId, { text: string; plan: EvPlan; st: EvState; cur: { gen: number; seq: number } | null }>()

/** 그 받기 노드의 지금 값(처리기 시계가 아직 없으면 undefined → 0) */
export function eventOpValue(id: NodeId, path: string, chan: string, text: string): number | undefined {
  let x = live.get(id)
  if (!x || x.text !== text) {
    const plan = parseEventOps(text); if ('error' in plan) return undefined
    const past = pdOut.events(path, null, chan), last = past.at(-1)
    x = { text, plan, st: evStateNew(), cur: last ? { gen: last.gen, seq: last.seq } : null }
    if (last) { x.st.gen = last.gen; x.st.seq = last.seq } // 그 뒤 사건부터(세대·차례 따로 — 검토 E3)
    live.set(id, x)
  }
  const now = pdOut.now(), sr = now?.sr ?? 48000
  const evs = pdOut.events(path, x.cur, chan)
  if (evs.length) { const l = evs.at(-1)!; x.cur = { gen: l.gen, seq: l.seq }; feed(x.plan, x.st, evs.map((e) => fromPd({ gen: e.gen, seq: e.seq, frame: e.frame, sel: e.sel, atoms: e.atoms })), sr) }
  return now ? read(x.plan, x.st, now.frame, sr) : undefined
}
/** 진단·화면: 그 노드가 못 받은(보관이 밀린) 사건 수 */
export const eventOpMissed = (id: NodeId) => live.get(id)?.st.missed ?? 0
/** 진단·화면: 그 노드가 본 처리기 세대 바뀜 수(새 세대 첫 사건 앞은 셈하지 않았다는 뜻) */
export const eventOpGens = (id: NodeId) => live.get(id)?.st.gens ?? 0
/** 시험: 상태 비움 */
export const eventOpsReset = () => live.clear()
