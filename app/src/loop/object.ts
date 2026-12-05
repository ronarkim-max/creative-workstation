/**
 * 물체 고르기 · 뜯기 (사용자 정정 2026-11-03: 포착은 "시간 몇 초"가 아니라 "화면 속 물체"를 고르는 것).
 *
 * 고른 물체에서 두 가지를 함께 뜯는다:
 *  1) 그 물체가 실제로 움직인 모습(기록에서 재구성한 궤적·속도) — 관찰 기반
 *  2) 그 움직임을 만드는 규칙(실제 그래프의 upstream 노드·값) — 직접 추적
 * 같은 신호로 움직이는 다른 것(소리 등)은 "연결된 것"으로 보여 주기만 하고, 넣을지는 사람이 고른다.
 *
 * MOCK 결과의 입자 위치는 (입자 번호, 누적 위상)으로 결정되므로 기록된 위상에서 정확히 되살릴 수 있다.
 */
import type { NodeId, Project } from '../model/types.ts'
import type { TraceFrame } from './trace.ts'
import { isShape, plugFactor } from './fragment.ts'
import { simSelectionValid, type SimSelection } from './sim-live.ts'
import { formSelectionValid, type FormSelection } from './form3d.ts'
import { pushPickValid, type PushPick } from './push-pick.ts'

export const PARTICLE_NODE = 'node-particle-motion'

export interface ObjectSelection {
  particles: number[]
  shapes: string[]
  /** CW-500: 실제 입자 시뮬레이션에서 고른 입자(노드·열쇠·번호). MOCK 입자(particles)와 다른 것 */
  sim?: SimSelection[]
  /** PD-03: 실제 3D 형태에서 고른 자리(노드·메시 열쇠·꼭짓점). 고른 형태 = 그 노드 */
  form?: FormSelection[]
  /** #118: 입자 밀어내기 장에서 고른 입자 하나(노드·열쇠·세대·안정 id·고른 순간 값). 고른 것 = 그 노드 */
  push?: PushPick[]
}
export const emptySelection = (): ObjectSelection => ({ particles: [], shapes: [] })
export const simCount = (s: ObjectSelection) => (s.sim ?? []).reduce((n, x) => n + x.indices.length, 0)
export const selectionSize = (s: ObjectSelection) => s.particles.length + s.shapes.length + simCount(s) + (s.form?.length ?? 0) + (s.push?.length ?? 0)

const frac = (v: number) => ((v % 1) + 1) % 1

/** 입자 i의 위치(0~1 정규화). ResultStage의 그리기 식과 같아야 한다. */
export function particlePos(i: number, phase: number): [number, number] {
  return [frac(i * 0.61803398875 + phase * 0.012 * Math.sin(i * 1.7)), frac(i * 0.41421356237 + phase * 0.012 * Math.cos(i * 2.3))]
}
/** 입자 i의 상대 빠르기(위상 1당 이동량). */
export const particleSpeedFactor = (i: number) => 0.012 * Math.hypot(Math.sin(i * 1.7), Math.cos(i * 2.3))

export function pickParticle(count: number, phase: number, x: number, y: number, width: number, height: number, radiusPx = 8): number | null {
  let best: number | null = null, bestD = radiusPx * radiusPx
  for (let i = 0; i < count; i++) {
    const [px, py] = particlePos(i, phase)
    const dx = px * width - x, dy = py * height - y, d = dx * dx + dy * dy
    if (d <= bestD) { bestD = d; best = i }
  }
  return best
}

export function particlesInRect(count: number, phase: number, x0: number, y0: number, x1: number, y1: number, width: number, height: number): number[] {
  const [lx, hx] = x0 < x1 ? [x0, x1] : [x1, x0], [ly, hy] = y0 < y1 ? [y0, y1] : [y1, y0]
  const out: number[] = []
  for (let i = 0; i < count; i++) {
    const [px, py] = particlePos(i, phase)
    const sx = px * width, sy = py * height
    if (sx >= lx && sx <= hx && sy >= ly && sy <= hy) out.push(i)
  }
  return out
}

/** 3D 물체의 화면 중심·반지름(ResultStage drawShapes와 같은 배치). */
export function shapeLayout(project: Project, width: number, height: number): { id: string; cx: number; cy: number; r: number }[] {
  return project.composition.nodeOrder.filter((id) => isShape(project.composition.nodes[id])).map((id, i) => {
    const size = (project.composition.nodes[id]!.params.find((x) => x.id === 'size')?.base ?? 0.22) * Math.min(width, height) * 0.55
    return { id, cx: width * (0.55 - i * 0.16), cy: height * 0.5, r: size * 1.25 }
  })
}
export function pickShape(project: Project, x: number, y: number, width: number, height: number): string | null {
  for (const s of shapeLayout(project, width, height)) if (Math.hypot(x - s.cx, y - s.cy) <= s.r) return s.id
  return null
}

/** 같은 집합 토글(Shift 더하기). */
export function mergeSelection(a: ObjectSelection, b: ObjectSelection, additive: boolean): ObjectSelection {
  if (!additive) return b
  const toggle = <T,>(base: T[], add: T[]) => { const s = new Set(base); for (const v of add) { if (s.has(v)) s.delete(v); else s.add(v) } return [...s] }
  const sim = new Map((a.sim ?? []).map((x) => [`${x.nodeId}|${x.key}`, x]))
  for (const x of b.sim ?? []) { const k = `${x.nodeId}|${x.key}`, have = sim.get(k); sim.set(k, have ? { ...have, indices: toggle(have.indices, x.indices).sort((m, n) => m - n) } : x) }
  const simList = [...sim.values()].filter((x) => x.indices.length)
  // 3D 형태: 노드마다 한 자리(같은 노드를 다시 고르면 빼기 — Shift 토글)
  const form = new Map((a.form ?? []).map((x) => [x.nodeId, x]))
  for (const x of b.form ?? []) { if (form.has(x.nodeId)) form.delete(x.nodeId); else form.set(x.nodeId, x) }
  const formList = [...form.values()]
  // #118 밀어내기 입자: (노드·세대·id)마다 하나 — 같은 것을 다시 고르면 빼기
  const push = new Map((a.push ?? []).map((x) => [`${x.nodeId}|${x.gen}|${x.id}`, x]))
  for (const x of b.push ?? []) { const k = `${x.nodeId}|${x.gen}|${x.id}`; if (push.has(k)) push.delete(k); else push.set(k, x) }
  const pushList = [...push.values()]
  return { particles: toggle(a.particles, b.particles), shapes: toggle(a.shapes, b.shapes), ...(simList.length ? { sim: simList } : {}), ...(formList.length ? { form: formList } : {}), ...(pushList.length ? { push: pushList } : {}) }
}

/**
 * 말로 고르기 (규칙 기반, 실제 AI 아님). 이해하지 못하면 null — 추측해서 고르지 않는다.
 * 예: "느린 입자", "빠르게 움직이는 입자들", "정육면체", "입자 전부".
 */
export function parseSpokenSelection(text: string, count: number, project: Project): ObjectSelection | null {
  const t = text.replace(/\s+/g, '')
  const shapes = project.composition.nodeOrder.filter((id) => isShape(project.composition.nodes[id]))
  if (/정육면체|큐브|3D|물체|모양/i.test(t)) return shapes.length ? { particles: [], shapes } : null
  if (!/입자|점|파티클/.test(t) || count <= 0) return null
  const order = Array.from({ length: count }, (_, i) => i).sort((a, b) => particleSpeedFactor(a) - particleSpeedFactor(b))
  const n = Math.max(1, Math.round(count * 0.1))
  if (/전부|모두|다/.test(t)) return { particles: order.sort((a, b) => a - b), shapes: [] }
  if (/느|멈칫|천천/.test(t)) return { particles: order.slice(0, n).sort((a, b) => a - b), shapes: [] }
  if (/빠|빨리|날쌘/.test(t)) return { particles: order.slice(-n).sort((a, b) => a - b), shapes: [] }
  return null
}

export interface RuleView {
  /** 고른 물체를 직접 만드는 노드(입자 노드, 3D 물체 노드) */
  producers: NodeId[]
  /** 움직임을 만드는 규칙: 실제 그래프에서 거슬러 올라간 노드(직접 추적) */
  ruleNodes: NodeId[]
  /** 같은 신호를 받아 함께 움직이는 다른 출력(사람이 넣을지 고른다) */
  connected: { nodeId: NodeId; label: string; via: string }[]
}

function upstreamOf(project: Project, start: NodeId[]): Set<NodeId> {
  const { nodes, edges, edgeOrder } = project.composition
  const seen = new Set(start.filter((id) => nodes[id])), queue = [...seen]
  while (queue.length) {
    const cur = queue.shift()!
    for (const eid of edgeOrder) {
      const e = edges[eid]
      if (e && e.target.nodeId === cur && nodes[e.source.nodeId] && !seen.has(e.source.nodeId)) { seen.add(e.source.nodeId); queue.push(e.source.nodeId) }
    }
  }
  return seen
}

export function rulesFor(project: Project, sel: ObjectSelection): RuleView {
  const { nodes, edges, edgeOrder, nodeOrder } = project.composition
  // 실제 입자: 만든 곳은 그 시뮬레이션 노드(고를 때 열쇠가 지금과 같을 때만 — 다르면 다른 입자라 버림)
  const simProducers = [...new Set((sel.sim ?? []).filter((x) => simSelectionValid(project, x)).map((x) => x.nodeId))]
  const formProducers = [...new Set((sel.form ?? []).filter((x) => formSelectionValid(project, x)).map((x) => x.nodeId))]
  const pushProducers = [...new Set((sel.push ?? []).filter((x) => pushPickValid(project, x)).map((x) => x.nodeId))]
  const producers = [...(sel.particles.length && nodes[PARTICLE_NODE] ? [PARTICLE_NODE] : []), ...simProducers, ...formProducers, ...pushProducers, ...sel.shapes.filter((id) => nodes[id])]
  const rule = upstreamOf(project, producers)
  const connected: RuleView['connected'] = []
  for (const eid of edgeOrder) {
    const e = edges[eid]
    if (!e || !rule.has(e.source.nodeId) || rule.has(e.target.nodeId)) continue
    const target = nodes[e.target.nodeId]
    if (!target || target.kind === 'output' || connected.some((c) => c.nodeId === target.id)) continue
    connected.push({ nodeId: target.id, label: target.label, via: nodes[e.source.nodeId]!.label })
  }
  return { producers, ruleNodes: nodeOrder.filter((id) => rule.has(id)), connected }
}

/** 고른 물체가 기록 구간 동안 실제로 움직인 모습: 속도 곡선 + 첫 물체의 궤적(정규화 좌표). */
export function objectMotion(frames: readonly (Pick<TraceFrame, 't' | 'phase'> & Partial<Pick<TraceFrame, 'sim' | 'form'>>)[], sel: ObjectSelection, project: Project): { speed: number[]; path: number[] } {
  const parts = sel.particles.slice(0, 200)
  const speed: number[] = [], path: number[] = []
  // PD-03 3D 형태만 골랐으면: 기록된 그 형태의 실제 표면 출렁임(움직임의 크기). 형태 하나만 기록하므로 다른 형태면 0 — 지어내지 않음
  const formPick = !parts.length && !sel.shapes.length && !sel.sim?.length ? sel.form?.[0] : undefined
  if (formPick) { for (const f of frames) speed.push(f.form?.id === formPick.nodeId ? f.form.energy : 0); return { speed: speed.map((v) => Math.round(v * 10000) / 10000), path } }
  // 실제 입자만 골랐으면: 기록된 그 시뮬레이션의 입자 빠르기(이 모형은 모든 입자가 같은 빠르기 — 고른 입자의 실제 값). 궤적은 기록하지 않아 비움(지어내지 않음)
  const simPick = !parts.length && !sel.shapes.length ? sel.sim?.[0] : undefined
  if (simPick) {
    for (const f of frames) speed.push(f.sim?.id === simPick.nodeId ? f.sim.speed * 100 : 0)
    return { speed: speed.map((v) => Math.round(v * 10000) / 10000), path }
  }
  for (let k = 0; k < frames.length; k++) {
    const f = frames[k]!, prev = frames[k - 1]
    if (parts.length) {
      const [px, py] = particlePos(parts[0]!, f.phase)
      path.push(Math.round(px * 1000) / 1000, Math.round(py * 1000) / 1000)
      if (prev) {
        const dt = f.t - prev.t, dphase = f.phase - prev.phase
        const v = parts.reduce((s, i) => s + particleSpeedFactor(i), 0) / parts.length
        speed.push(dt > 0 ? (v * dphase) / dt * 100 : 0)
      }
    } else if (sel.shapes.length && prev) {
      const id = sel.shapes[0]!, spin = project.composition.nodes[id]?.params.find((x) => x.id === 'spin')?.base ?? 0.8
      speed.push(spin * plugFactor(project, id, f.t))
    }
  }
  if (speed.length) speed.unshift(speed[0]!)
  return { speed: speed.map((v) => Math.round(v * 10000) / 10000), path }
}

export function describeSelection(sel: ObjectSelection): string {
  const parts: string[] = []
  if (sel.particles.length) parts.push(`입자 ${sel.particles.length}개`)
  if (simCount(sel)) parts.push(`실제 입자 ${simCount(sel)}개`)
  if (sel.shapes.length) parts.push(sel.shapes.length === 1 ? '3D 물체' : `3D 물체 ${sel.shapes.length}개`)
  if (sel.form?.length) parts.push(sel.form.length === 1 ? '3D 형태의 한 자리' : `3D 형태 ${sel.form.length}개`)
  if (sel.push?.length) parts.push(sel.push.length === 1 ? `밀어내기 입자 #${sel.push[0]!.id}` : `밀어내기 입자 ${sel.push.length}개`)
  return parts.join(' + ') || '없음'
}

/** 규칙 노드 + 함께 넣은 노드만 담은 그래프 부분. 그 사이의 연결만 남긴다(바깥 연결은 끊긴 채로 기록). */
export function extractRule(project: Project, nodeIds: readonly NodeId[]): string {
  const keep = new Set(nodeIds.filter((id) => project.composition.nodes[id]))
  const { nodes, edges, edgeOrder, nodeOrder } = project.composition
  return JSON.stringify({
    nodes: nodeOrder.filter((id) => keep.has(id)).map((id) => nodes[id]),
    edges: edgeOrder.map((id) => edges[id]).filter((e) => e && keep.has(e.source.nodeId) && keep.has(e.target.nodeId)),
  })
}
