/**
 * PERF-GRAPH-01: 얼린 작품 구성(작품 기록·immer가 만든 것 — 제자리에서 바뀔 수 없음)에 대한 색인을 한 번만 만든다.
 * 결과 한 바퀴·plan이 노드·포트마다 연결 전체를 훑던 것(연결 수 × 부름 수)을 줄인다. 답은 훑기와 같다(같은 순서·같은 거르기).
 * 얼지 않은 구성(시험이 만든 날 객체 등)은 색인을 두지 않고 전처럼 매번 훑는다 — 제자리 고침에도 낡은 답을 주지 않음.
 */
import type { Composition, Edge, NodeId } from './types.ts'

const frozenSeen = new WeakSet<object>()
/** 끝까지 얼었는가(한 번 확인한 객체는 기억 — 얼면 다시 녹지 않음). 작품 기록은 바뀐 노드만 새 객체라(나머지는 같은 객체) 새 구성도 거의 바로 끝남 */
function deepFrozen(v: unknown): boolean {
  if (v === null || typeof v !== 'object') return true
  if (frozenSeen.has(v)) return true
  if (!Object.isFrozen(v)) return false
  for (const k of Object.keys(v)) if (!deepFrozen((v as Record<string, unknown>)[k])) return false
  frozenSeen.add(v)
  return true
}
/** 구성 전체(노드·포트·값·연결·순서 …)가 끝까지 얼었는가 — 얼었으면 제자리 고침이 불가능해 같은 객체에 같은 답을 기억해도 됨 */
export const isFrozenComposition = (c: Composition): boolean => deepFrozen(c)

interface Index { into: Map<string, Edge[]>; reach: Set<NodeId> | null }
const indexes = new WeakMap<Composition, Index>()
const slot = (nodeId: string, portId: string) => `${nodeId}\u0000${portId}`
/**
 * Q-PERF-1(11-25 '코드로'): 얼지 않은 구성도 **읽기만 하는 한 덩어리 계산**(결과 한 바퀴·plan) 동안은 색인·판정을 한 번만 만든다.
 * 그 덩어리 안에서는 작품을 제자리에서 고치는 코드가 돌지 않으므로(읽기만) 같은 객체 = 같은 답. 덩어리가 끝나면 버림 → 그 뒤 제자리 고침에도 낡은 답 없음.
 * 전: 얼지 않은 객체로 한 바퀴를 돌면 controlAt마다 구성 서명·연결 훑기를 다시 해 O(노드²)(200노드 56 ms vs 얼린 것 17 ms — PERF_BOTTLENECK_MAP §2).
 */
let scope: Map<Composition, { index?: Index; memo: Map<string, unknown> }> | null = null
export function withGraphScope<T>(fn: () => T): T {
  if (scope) return fn()
  scope = new Map()
  try { return fn() } finally { scope = null }
}
/** 지금 읽기 덩어리 안이면 그 구성에 대해 make()를 한 번만(얼지 않은 구성용). 밖이면 null(부르는 쪽이 전처럼 계산) */
export function scopedMemo<T>(c: Composition, key: string, make: () => T): T | null {
  if (!scope) return null
  let e = scope.get(c); if (!e) scope.set(c, e = { memo: new Map() })
  if (e.memo.has(key)) return e.memo.get(key) as T
  const v = make(); e.memo.set(key, v); return v
}
function buildIndex(c: Composition): Index {
  const into = new Map<string, Edge[]>()
  for (const id of c.edgeOrder) { const e = c.edges[id]; if (!e) continue; const k = slot(e.target.nodeId, e.target.portId); let l = into.get(k); if (!l) into.set(k, l = []); l.push(e) }
  return { into, reach: null }
}
function indexOf(c: Composition): Index | null {
  let x = indexes.get(c)
  if (x) return x
  if (!isFrozenComposition(c)) {
    if (!scope) return null
    let e = scope.get(c); if (!e) scope.set(c, e = { memo: new Map() })
    return e.index ??= buildIndex(c)
  }
  x = buildIndex(c); indexes.set(c, x)
  return x
}

/** 그 입력 포트로 들어오는 연결(작품 순서) — 색인이 있으면 색인, 없으면 훑기 */
export function edgesInto(c: Composition, nodeId: NodeId, portId: string): readonly Edge[] {
  const x = indexOf(c)
  if (x) return x.into.get(slot(nodeId, portId)) ?? []
  const out: Edge[] = []
  for (const id of c.edgeOrder) { const e = c.edges[id]; if (e && e.target.nodeId === nodeId && e.target.portId === portId) out.push(e) }
  return out
}

/**
 * 결과(output 노드)까지 연결을 따라 닿는 노드 집합(길이 1 이상 — 결과 노드 자신은 넣지 않음: 결과 노드의 답은 부르는 쪽이 훑어서 냄).
 * 얼린 구성(또는 읽기 덩어리 안 — withGraphScope)만(없으면 null). 결과 노드들에서 거꾸로 한 번 훑음 — 노드마다 앞으로 훑던 것(노드 × 연결)과 같은 답.
 */
export function reachSet(c: Composition): ReadonlySet<NodeId> | null {
  const x = indexOf(c)
  if (!x) return null
  if (x.reach) return x.reach
  const back = new Map<NodeId, NodeId[]>()
  for (const id of c.edgeOrder) { const e = c.edges[id]; if (!e) continue; let l = back.get(e.target.nodeId); if (!l) back.set(e.target.nodeId, l = []); l.push(e.source.nodeId) }
  const reach = new Set<NodeId>(), queue: NodeId[] = []
  for (const id of c.nodeOrder) if (c.nodes[id]?.kind === 'output') queue.push(id)
  for (let i = 0; i < queue.length; i++) for (const s of back.get(queue[i]!) ?? []) if (!reach.has(s)) { reach.add(s); queue.push(s) }
  for (const id of c.nodeOrder) if (c.nodes[id]?.kind === 'output') reach.delete(id)
  x.reach = reach
  return reach
}
