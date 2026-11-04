/**
 * 뜯어서 꽂기 (FRAG-01, MAP-01/02, BIND-01의 MOCK 첫 구현).
 *
 * 라이브러리의 잡은 덩어리에서 "움직이는 방식"(속도 곡선)을 뜯어 작품 안의 조각 노드로 만든다.
 * 조각 노드 → 대상 노드의 motion 입력으로 연결(엣지)되며, 이 연결이 보이는 Mapping이다.
 * 꽂을 때마다 독립 복사본이 생긴다(BIND-01 격리 우선). 한 번의 꽂기 = Undo 1단계.
 */
import type { Op } from '../model/commands.ts'
import type { GraphNode, MotionMaterial, Project } from '../model/types.ts'
import { seededRandom } from './signal.ts'
import type { LibraryItem } from './library.ts'

export const SHAPE_KIND_LABEL = '3D Shape (Mock)'
export const FRAGMENT_PARAMS = { strength: 'strength', novelty: 'novelty', on: 'on' } as const

export const isFragment = (n: GraphNode | undefined): n is GraphNode & { material: MotionMaterial } => !!n && n.kind === 'source' && n.material?.kind === 'motion'
/** 움직임을 꽂을 수 있는 노드: 'motion' 입력(여러 개)이 있는 것. 3D 물체·입자·소리. */
export const takesMotion = (n: GraphNode | undefined): boolean => !!n && n.ports.some((p) => p.id === 'motion' && p.direction === 'in' && p.accepts === 'multi')
/** 3D 물체(MOCK 정육면체): 꽂는 자리 + 돌기(spin). 입자도 꽂는 자리가 있지만 3D 물체가 아니다. */
export const isShape = (n: GraphNode | undefined): boolean => !!n && n.kind === 'visual' && takesMotion(n) && n.params.some((p) => p.id === 'spin')

export type PlugTargetKind = 'shape' | 'particles' | 'sound'
export interface PlugTarget { id: string; label: string; kind: PlugTargetKind }
/** 작품 안에서 움직임을 꽂을 수 있는 곳(구조 순서). 옛 파일의 입자·소리처럼 꽂는 자리가 없으면 빠진다. */
export function plugTargets(project: Project): PlugTarget[] {
  return project.composition.nodeOrder.flatMap((id) => {
    const n = project.composition.nodes[id]
    if (!n || !takesMotion(n)) return []
    return [{ id, label: n.label, kind: isShape(n) ? 'shape' : n.kind === 'audio' ? 'sound' : 'particles' } as PlugTarget]
  })
}

/** 잡은 기록에서 움직이는 방식을 뜯는다: 속도 곡선을 평균 1로 정규화(관찰 범위 기반, MAP-02). */
export function motionFromItem(item: LibraryItem): MotionMaterial {
  const { t, speed } = item.record
  const duration = t.length > 1 ? t[t.length - 1]! - t[0]! : 0
  const rate = duration > 0 ? (t.length - 1) / duration : 30
  const mean = speed.reduce((s, v) => s + v, 0) / Math.max(1, speed.length)
  const samples = (speed.length >= 2 ? speed : [1, 1]).slice(0, 4000).map((v) => Math.round((mean > 1e-9 ? v / mean : 1) * 10000) / 10000)
  return { kind: 'motion', samples, rate: Math.round(rate * 1000) / 1000, sourceId: item.id, sourceName: item.name }
}

export function shapeNode(id: string): GraphNode {
  return {
    id, kind: 'visual', label: SHAPE_KIND_LABEL, mock: true,
    ports: [
      { id: 'motion', label: 'Motion', direction: 'in', domain: 'control', accepts: 'multi', combine: 'control-sum' },
      { id: 'out', label: 'Image', direction: 'out', domain: 'image' },
    ],
    params: [
      { id: 'spin', label: 'Spin', base: 0.8, min: 0, max: 4, unit: 'rev/s' },
      { id: 'size', label: 'Size', base: 0.22, min: 0.05, max: 0.5 },
    ],
    feedthrough: [['motion', 'out']],
  }
}

/** 꽂을 때의 처음 설정. 기본은 세기 1·똑같이(0). 값은 범위 안으로 맞춘다. */
export interface PlugSettings { strength: number; novelty: number }
const clampTo = (v: number, lo: number, hi: number, fallback: number) => Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : fallback

export function fragmentNode(id: string, material: MotionMaterial, settings?: Partial<PlugSettings>): GraphNode {
  return {
    id, kind: 'source', label: `움직임: ${material.sourceName}`.slice(0, 120), mock: true,
    ports: [{ id: 'motion', label: 'Motion', direction: 'out', domain: 'control' }],
    params: [
      { id: FRAGMENT_PARAMS.strength, label: '세기', base: clampTo(settings?.strength ?? 1, 0, 2, 1), min: 0, max: 2 },
      { id: FRAGMENT_PARAMS.novelty, label: '똑같이 ↔ 새롭게', base: clampTo(settings?.novelty ?? 0, 0, 1, 0), min: 0, max: 1 },
      { id: FRAGMENT_PARAMS.on, label: '켜짐', base: 1, min: 0, max: 1 },
    ],
    feedthrough: [],
    material,
  }
}

/**
 * 라이브러리 항목의 움직임을 3D 물체에 꽂는 연산들. 3D 물체가 없으면 함께 만든다.
 * targetId가 주어지면 그 물체에 꽂는다.
 */
export function buildMotionPlug(project: Project, item: LibraryItem, ids: { fragment: string; shape: string; edge: string }, targetId?: string, settings?: Partial<PlugSettings>): { ops: Op[]; shapeId: string } {
  const nodes = project.composition.nodes
  const existing = targetId ?? project.composition.nodeOrder.find((id) => isShape(nodes[id]))
  if (existing && !takesMotion(nodes[existing])) throw new Error('이 대상에는 움직임을 꽂을 수 없어요(꽂는 자리가 없는 노드예요).')
  const ops: Op[] = []
  const shapeId = existing ?? ids.shape
  const count = project.composition.nodeOrder.length
  if (!existing) ops.push({ type: 'node.add', args: { node: shapeNode(shapeId), position: { x: 820, y: 320 + (count % 4) * 30 } } })
  ops.push({ type: 'node.add', args: { node: fragmentNode(ids.fragment, motionFromItem(item), settings), position: { x: 540, y: 400 + (count % 6) * 50 } } })
  ops.push({ type: 'edge.connect', args: { edge: { id: ids.edge, source: { nodeId: ids.fragment, portId: 'motion' }, target: { nodeId: shapeId, portId: 'motion' } } } })
  return { ops, shapeId }
}

export interface PlugView {
  fragmentId: string
  edgeId: string
  targetId: string
  name: string
  strength: number
  novelty: number
  on: boolean
}

/** 작품 안의 꽂힌 움직임 목록 (연결 위의 Mapping으로 보여 준다). */
export function listPlugs(project: Project): PlugView[] {
  const { nodes, edges, edgeOrder } = project.composition
  const out: PlugView[] = []
  for (const eid of edgeOrder) {
    const e = edges[eid], src = e && nodes[e.source.nodeId]
    if (!e || !isFragment(src) || !nodes[e.target.nodeId]) continue
    const p = (id: string, d: number) => src.params.find((x) => x.id === id)?.base ?? d
    out.push({ fragmentId: src.id, edgeId: eid, targetId: e.target.nodeId, name: src.material.sourceName, strength: p('strength', 1), novelty: p('novelty', 0), on: p('on', 1) >= 0.5 })
  }
  return out
}

/** 같은 길이의 구간 몇 개로 나눠 일부를 다른 구간으로 바꾸고 길이를 살짝 늘이거나 줄인다. */
function variant(samples: readonly number[], novelty: number, cycle: number, salt: number): number[] {
  if (novelty <= 0 || samples.length < 4) return [...samples]
  const r = seededRandom(cycle * 7919 + salt * 104729 + 1)
  const segLen = Math.max(2, Math.round(samples.length / 8))
  const segs: number[][] = []
  for (let i = 0; i < samples.length; i += segLen) segs.push(samples.slice(i, i + segLen))
  const out: number[] = []
  for (const seg of segs) {
    const pick = r() < novelty ? segs[Math.floor(r() * segs.length)]! : seg
    const stretch = 1 + (r() * 2 - 1) * 0.35 * novelty
    const n = Math.max(1, Math.round(pick.length * stretch))
    for (let j = 0; j < n; j++) out.push(pick[Math.min(pick.length - 1, Math.floor((j / n) * pick.length))]!)
  }
  return out
}

const variantCache = new Map<string, number[]>()

/**
 * 시각 t의 움직임 값(평균 1 기준). novelty=0이면 잡은 곡선을 그대로 반복(똑같이),
 * 커질수록 같은 성격의 새 배열을 매 반복마다 만든다(새롭게). 결정적이다.
 */
export function motionValue(material: MotionMaterial, t: number, novelty: number, salt = 0): number {
  const base = material.samples
  const duration = base.length / material.rate
  if (!(duration > 0) || !Number.isFinite(t)) return 1
  const cycle = Math.floor(Math.max(0, t) / duration)
  const nov = Math.min(1, Math.max(0, novelty))
  let curve = base
  if (nov > 0) {
    const key = `${material.sourceId}|${base.length}|${nov.toFixed(3)}|${cycle}|${salt}`
    curve = variantCache.get(key) ?? variant(base, nov, cycle, salt)
    if (!variantCache.has(key)) { if (variantCache.size > 256) variantCache.clear(); variantCache.set(key, curve) }
  }
  const local = (Math.max(0, t) - cycle * duration) / duration
  return curve[Math.min(curve.length - 1, Math.floor(local * curve.length))] ?? 1
}

/** 물체에 꽂힌 조각들의 합(control-sum): 1 + Σ 세기×(움직임−1). 꺼진 조각은 0. */
export function plugFactor(project: Project, targetId: string, t: number): number {
  let sum = 0
  for (const plug of listPlugs(project)) {
    if (plug.targetId !== targetId || !plug.on) continue
    const node = project.composition.nodes[plug.fragmentId]
    if (!isFragment(node)) continue
    sum += plug.strength * (motionValue(node.material, t, plug.novelty, node.id.length) - 1)
  }
  return Math.max(0, 1 + sum)
}
