/**
 * 7단계 조사(11-26) · Codex 5차: GnGraph가 React Flow가 잰 노드 상자 크기를 기억해 다시 만든 노드에 넘기는 규칙(순수).
 * - 같은 id라도 **상자 모양이 다른 노드**(종류·이름표·보이는 소켓·이어짐·설정·램프·곡선·안 그룹)에는 옛 크기를 넘기지 않음 → React Flow가 새로 잼.
 * - 지금 그래프에 없는 id는 버림(지운 노드 · 다른 그래프로 바뀜 — 그래프가 바뀌면 부른 쪽이 통째로 비움).
 * 한계(Codex 6차): 설정(settings)·숫자 설정(props)은 **열쇠만** 보고 값·고를 수 있는 목록·범위는 안 봄(그 값은 고르기·숫자 칸 안의 글이라 상자 크기를 바꾸지 않는다고 봄 — ASSUMPTION).
 * 값(숫자·색)만 바뀌면 같은 모양으로 봄 — 크기가 실제로 바뀌면 React Flow가 다시 재어 알림(ResizeObserver).
 */
import { useState } from 'react'
import type { GnNode } from '../loop/blend-sidecar.ts'

export interface Measured { shape: string; width: number; height: number }
export type MeasuredMap = Readonly<Record<string, Measured>>

/** 상자 모양 열쇠(값은 뺌) */
export function boxShape(n: GnNode): string {
  const sock = (s: GnNode['inputs'][number]) => `${s.name}:${s.type}:${s.off ? 'off' : ''}:${s.linked ? 'L' : ''}:${s.editable ? 'E' : ''}` // editable = 값 칸이 그려짐(Codex 6차)
  return JSON.stringify([n.type, n.label, n.group ?? '', n.mute ?? false, n.inputs.map(sock), n.outputs.map(sock), Object.keys(n.settings ?? {}), Object.keys(n.props ?? {}),
    n.ramp ? n.ramp.points.length : -1, n.curves ? n.curves.curves.map((c) => c.length) : -1])
}
/** 넘길 크기: 같은 id · 같은 모양일 때만 */
export function measuredFor(m: MeasuredMap, id: string, n: GnNode): { width: number; height: number } | undefined {
  const x = m[id]; return x && x.shape === boxShape(n) ? { width: x.width, height: x.height } : undefined
}
/** 잰 크기 적기 — 지금 그래프에 없는 id·모양이 바뀐 것은 이때 버림(늘지 않음). 바뀐 것이 없으면 같은 물체 */
export function recordMeasured(m: MeasuredMap, boxes: readonly { id: string; node: GnNode }[], got: readonly { id: string; width: number; height: number }[]): MeasuredMap {
  const byId = new Map(boxes.map((b) => [b.id, b.node]))
  const next: Record<string, Measured> = {}
  for (const [id, x] of Object.entries(m)) { const n = byId.get(id); if (n && x.shape === boxShape(n)) next[id] = x }
  for (const g of got) { const n = byId.get(g.id); if (n) next[g.id] = { shape: boxShape(n), width: g.width, height: g.height } }
  const same = Object.keys(next).length === Object.keys(m).length && Object.entries(next).every(([id, x]) => m[id] && m[id]!.shape === x.shape && m[id]!.width === x.width && m[id]!.height === x.height)
  return same ? m : next
}

type Box = { id: string; node: GnNode }
/**
 * GnGraph의 잰 크기 기억(React 상태). Codex 7차: 예전엔 이름이 바뀌면 setDims({}) · 노드 목록이 바뀌면 setDims(kept)를 따로 불러,
 * 둘이 같은 렌더에서 바뀌면 뒤의 것(옛 기억에서 정리한 것)이 비움을 덮었음 → **그래프 이름·노드 목록·기억을 한 상태로** 묶고 한 번에 고침:
 * 이름이 다르면 빈 기억에서 시작 · 노드 목록이 바뀌면 그 목록으로 정리 · 잰 크기는 함수형 갱신으로 지금 상태에(아래 record — 옛 렌더의 것이 늦게 와도 지금 기억을 안 지움).
 */
export function useMeasuredDims(graph: string, boxes: readonly Box[]): { dims: MeasuredMap; record(got: readonly { id: string; width: number; height: number }[]): void } {
  const [st, setSt] = useState<{ graph: string; boxes: readonly Box[]; m: MeasuredMap }>(() => ({ graph, boxes, m: {} }))
  let cur = st
  if (st.graph !== graph || st.boxes !== boxes) { cur = { graph, boxes, m: recordMeasured(st.graph === graph ? st.m : {}, boxes, []) }; setSt(cur) }
  // Codex 8차: record는 그 렌더의 그래프·노드 목록을 쥠 → 늦게 불려도 지금 상태(o)를 옛 것으로 되돌리지 않음.
  //   다른 그래프 = 무시 · 같은 그래프의 옛 목록 = 지금 목록에 있고 **그 측정 때와 지금 모양이 같은** 노드 것만 지금 상태에 적음(새로 잰 기억은 그대로)
  const record = (got: readonly { id: string; width: number; height: number }[]) => setSt((o) => {
    if (o.graph !== graph) return o
    let use = got
    if (o.boxes !== boxes) {
      const then = new Map(boxes.map((b) => [b.id, boxShape(b.node)])), now = new Map(o.boxes.map((b) => [b.id, boxShape(b.node)]))
      use = got.filter((g) => then.get(g.id) !== undefined && then.get(g.id) === now.get(g.id))
      if (!use.length) return o
    }
    const m = recordMeasured(o.m, o.boxes, use)
    return m === o.m ? o : { ...o, m }
  })
  return { dims: cur.m, record }
}
