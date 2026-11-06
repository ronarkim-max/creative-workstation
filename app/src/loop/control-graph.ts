/**
 * 조절 신호(control)를 **연결대로** 계산한다 (품질 감사 Q-06 근본 수정의 소리 쪽, UCR-SLICE-01).
 *
 * 전에는 실제 소리가 "mod 입력에 바로 이어진 Mapper 하나"의 값만 읽고 바람은 고정 노드 이름(node-sensor-noise)에서 가져왔다.
 * 그래서 사이에 끼운 Mapper·Delay(랜덤 시작이 만드는 것 포함)나 새로 붙인 센서는 구조에만 있고 소리에는 반영되지 않았다.
 * 이제 입력 포트에서 위쪽으로 연결을 따라가며 계산한다. 계산할 수 없는 노드는 지어내지 않고 0 + 이유.
 *
 * 노드별 뜻(v0, ASSUMPTION — 지금 MOCK 노드의 의미를 그대로 옮김, 예제 작품의 소리는 전과 똑같다):
 *  - source(Rate·Seed 값이 있는 것): 그 노드의 Seed·Rate로 만든 바람 windAt(t)
 *  - mapper: 입력 × clamp(Amount + Offset, 0, 1) × (1 − 0.5 × Smoothing)   (Smoothing은 진짜 부드럽게가 아니라 MOCK 세기 줄임)
 *  - delay(control-ticks): 입력을 Amount 틱 전 시각에서 읽음, 1틱 = CONTROL_TICK_S초. 다른 단위는 아직 계산 못 함
 *  - 한 포트에 여러 연결: 그 포트가 control-sum이면 더함, 아니면 첫 연결
 * 되먹임(Delay를 지나 자기에게 돌아옴)은 MAX_CONTROL_DEPTH 단계까지만 펼치고 그 너머는 0(시간 0 이전과 같음).
 *
 * 0-지연 순환(Delay 없이 자기에게 돌아오는 연결, 2026-11-06 Q-12): 구조 판정(execution.ts analyzeExecution)이 막은 그 연결은
 * 소리 계산에서도 **읽지 않는다**(0). 전에는 판정은 "막힘"인데 소리는 같은 시각을 64단계 몰래 펼쳐 값을 지어냈고, 더하기 입력이
 * 여럿이면 계산이 지수로 커져 멈출 수 있었다. 숨은 지연을 넣지 않는다(LOOP-01) — 풀려면 사람이 Delay를 넣는다.
 * 같은 (노드, 시각)은 한 번만 계산(메모) — 갈라졌다 다시 만나는 그물도 계산량이 노드 수에 비례.
 */
import type { Composition, EdgeId, NodeId, Project } from '../model/types.ts'
import { analyzeExecution } from '../model/execution.ts'
import { windAt, windShape, type WindShape } from './signal.ts'

export const CONTROL_TICK_S = 1 / 30
export const MAX_CONTROL_DEPTH = 64

export type ControlSupport = { ok: true } | { ok: false; reason: string }

const num = (p: Project, id: string, param: string, fallback: number) => {
  const v = p.composition.nodes[id]?.params.find((x) => x.id === param)?.base
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback
}
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
const hasParam = (p: Project, id: string, param: string) => !!p.composition.nodes[id]?.params.some((x) => x.id === param)

/** Mapper 세기(입력에 곱하는 값): clamp(Amount + Offset, 0, 1) × (1 − 0.5 × Smoothing). MOCK 그림(view.ts deriveMock)도 이것을 쓴다 — 한 곳. */
export function mapperGain(p: Project, id: NodeId): number {
  return clamp(num(p, id, 'amount', 0) + num(p, id, 'offset', 0), 0, 1) * (1 - 0.5 * clamp(num(p, id, 'smoothing', 0), 0, 1))
}

/** 이 노드를 조절 신호로 계산할 수 있는가(못 하면 이유). */
export function controlSupport(p: Project, id: NodeId): ControlSupport {
  const n = p.composition.nodes[id]
  if (!n) return { ok: false, reason: '없는 노드' }
  if (n.kind === 'source' && hasParam(p, id, 'seed') && hasParam(p, id, 'rate')) return { ok: true }
  if (n.kind === 'mapper') return { ok: true }
  if (n.kind === 'delay') return n.delay?.unit === 'control-ticks' ? { ok: true } : { ok: false, reason: `지연 단위 ${n.delay?.unit ?? '없음'}는 아직 계산 못 함` }
  return { ok: false, reason: `${n.kind} 종류는 실제 소리 조절로 아직 계산 못 함` }
}

const cycleCache = new WeakMap<Composition, { sig: string; edges: ReadonlySet<EdgeId> }>()
/** 판정에 닿는 것만(연결·포트·즉시 통과·지연) — 작품을 제자리에서 고쳐도 낡은 답을 주지 않게 내용으로 비교 */
const cycleSignature = (c: Composition) => JSON.stringify([
  c.edgeOrder.map((id) => { const e = c.edges[id]; return e ? [id, e.source.nodeId, e.source.portId, e.target.nodeId, e.target.portId] : [id] }),
  c.nodeOrder.map((id) => { const n = c.nodes[id]; return n ? [id, n.feedthrough, n.delay ?? null, n.ports.map((x) => [x.id, x.direction, x.domain, x.accepts ?? '', x.combine ?? ''])] : [id] }),
])
/** 구조 판정이 0-지연 순환으로 막은 연결(같은 구조면 다시 계산하지 않음). */
export function zeroDelayCycleEdges(c: Composition): ReadonlySet<EdgeId> {
  const sig = cycleSignature(c), hit = cycleCache.get(c)
  if (hit && hit.sig === sig) return hit.edges
  const r = analyzeExecution(c)
  const edges = new Set(r.ok ? r.edges.filter((e) => e.reasons.includes('zero-delay-cycle')).map((e) => e.edgeId) : [])
  cycleCache.set(c, { sig, edges })
  return edges
}

/** 입력 포트로 들어오는 연결들(작품 순서). 0-지연 순환으로 막힌 연결은 뺀다. */
function incoming(p: Project, nodeId: NodeId, portId: string, blocked: ReadonlySet<EdgeId>) {
  const { edges, edgeOrder, nodes } = p.composition
  const all = edgeOrder.map((id) => edges[id]).filter((e) => !!e && !blocked.has(e.id) && e.target.nodeId === nodeId && e.target.portId === portId && !!nodes[e.source.nodeId])
  const port = nodes[nodeId]?.ports.find((x) => x.id === portId)
  return port?.combine === 'control-sum' ? all : all.slice(0, 1)
}

/** 입력 포트의 위쪽에 있는 노드 전부와 그중 계산 못 하는 것(구조 표시·plan용, 계산과 같은 규칙). */
export function traceControl(p: Project, nodeId: NodeId, portId: string): { nodes: NodeId[]; unsupported: Map<NodeId, string> } {
  const seen = new Set<NodeId>(), unsupported = new Map<NodeId, string>(), blocked = zeroDelayCycleEdges(p.composition)
  const walk = (id: NodeId, port: string) => {
    for (const e of incoming(p, id, port, blocked)) {
      const src = e!.source.nodeId
      if (seen.has(src)) continue
      seen.add(src)
      const s = controlSupport(p, src)
      if (!s.ok) { unsupported.set(src, s.reason); continue }
      if (p.composition.nodes[src]!.kind !== 'source') walk(src, 'in')
    }
  }
  walk(nodeId, portId)
  return { nodes: [...seen], unsupported }
}

/** 시각 t(초)에 이 입력 포트로 들어오는 조절 값. 이어진 것이 없으면 0. */
export function controlAt(p: Project, nodeId: NodeId, portId: string, t: number): number {
  const shapes = new Map<number, WindShape>()
  const memo = new Map<string, number>(), blocked = zeroDelayCycleEdges(p.composition)
  const out = (id: NodeId, at: number, depth: number): number => {
    if (depth > MAX_CONTROL_DEPTH || !controlSupport(p, id).ok) return 0
    const key = `${id}@${at}`
    const hit = memo.get(key)
    if (hit !== undefined) return hit
    const v = compute(id, at, depth)
    memo.set(key, v)
    return v
  }
  const compute = (id: NodeId, at: number, depth: number): number => {
    const n = p.composition.nodes[id]!
    if (n.kind === 'source') {
      const seed = num(p, id, 'seed', 7)
      let shape = shapes.get(seed); if (!shape) { shape = windShape(seed); shapes.set(seed, shape) }
      return windAt(at, seed, num(p, id, 'rate', 0.5), shape)
    }
    const input = inp(id, 'in', n.kind === 'delay' ? at - (n.delay?.amount ?? 0) * CONTROL_TICK_S : at, depth + 1)
    if (n.kind === 'delay') return input
    return input * mapperGain(p, id)
  }
  const inp = (id: NodeId, port: string, at: number, depth: number): number => {
    if (at < 0) return 0 // 시작 전
    let sum = 0
    for (const e of incoming(p, id, port, blocked)) sum += out(e!.source.nodeId, at, depth)
    return Number.isFinite(sum) ? sum : 0
  }
  return inp(nodeId, portId, t, 0)
}
