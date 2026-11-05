/**
 * 시작 화면: 구조부터 랜덤 생성 / 추천 (B4).
 *
 * - 랜덤은 값만이 아니라 구조(변환 단계 수, 지연, 어떤 매체를 쓰는지)도 바꾼다. 취향으로 거르지 않는다.
 * - "추천"은 지금 규칙 기반이며 실제 AI가 아니다(UI에 표시). 사용자 기준: 취향 무관 · 지금 환경 · 라이브러리 조각 조합.
 * - 만든 작품은 항상 구조 검사를 통과한다. MOCK 결과 화면은 기본 ID(node-mapper 등)의 값만 그린다.
 */
import { createSeedProject } from '../model/seed.ts'
import type { Edge, GraphNode, Project } from '../model/types.ts'
import { seededRandom } from './signal.ts'

export type Part = 'input' | 'transform' | 'particles' | 'sound'
export const PARTS: readonly { id: Part; label: string }[] = [
  { id: 'input', label: '입력(바람)' }, { id: 'transform', label: '변환' }, { id: 'particles', label: '입자' }, { id: 'sound', label: '소리' },
]

const setParam = (node: GraphNode | undefined, id: string, v: number) => {
  const p = node?.params.find((x) => x.id === id)
  if (p) p.base = Math.round(Math.min(p.max, Math.max(p.min, v)) * 1000) / 1000 || 0 // -0 금지(파일 형식)
}
const between = (r: () => number, lo: number, hi: number) => lo + r() * (hi - lo)

/** 변환 단계(추가 Mapper·Delay)를 무작위로 끼운다. 기본 Mapper ID는 유지한다. */
function randomTransform(project: Project, r: () => number, tag: string): void {
  const c = project.composition
  const extra = Math.floor(r() * 3) // 0~2개 추가 단계
  let prevNode = 'node-sensor-noise', prevPort = 'out'
  const firstEdge = c.edges['edge-sensor-mapper']
  if (!firstEdge || extra === 0) return
  delete c.edges['edge-sensor-mapper']
  c.edgeOrder = c.edgeOrder.filter((id) => id !== 'edge-sensor-mapper')
  for (let i = 0; i < extra; i++) {
    const useDelay = r() < 0.4
    const id = `node-${tag}-step-${i}`
    const node: GraphNode = useDelay
      ? { id, kind: 'delay', label: `Delay ${i + 1}`, mock: true, ports: [{ id: 'in', label: 'In', direction: 'in', domain: 'control', accepts: 'single' }, { id: 'out', label: 'Out', direction: 'out', domain: 'control' }], params: [], feedthrough: [], delay: { amount: 1 + Math.floor(r() * 8), unit: 'control-ticks' } }
      : { id, kind: 'mapper', label: `Mapper ${i + 2}`, mock: true, ports: [{ id: 'in', label: 'Signal', direction: 'in', domain: 'control', accepts: 'single' }, { id: 'out', label: 'Control', direction: 'out', domain: 'control' }], params: [{ id: 'amount', label: 'Amount', base: Math.round(r() * 1000) / 1000, min: 0, max: 1 }, { id: 'offset', label: 'Offset', base: 0, min: -1, max: 1 }, { id: 'smoothing', label: 'Smoothing', base: Math.round(r() * 1000) / 1000, min: 0, max: 1 }], feedthrough: [['in', 'out']] }
    c.nodes[id] = node
    c.nodeOrder.splice(c.nodeOrder.indexOf('node-mapper'), 0, id)
    project.layout.nodes[id] = { x: 130 + i * 70, y: 220 + i * 60 }
    const eid = `edge-${tag}-step-${i}`
    const edge: Edge = { id: eid, source: { nodeId: prevNode, portId: prevPort }, target: { nodeId: id, portId: 'in' } }
    c.edges[eid] = edge; c.edgeOrder.push(eid)
    prevNode = id; prevPort = 'out'
  }
  const last: Edge = { id: `edge-${tag}-to-mapper`, source: { nodeId: prevNode, portId: prevPort }, target: { nodeId: 'node-mapper', portId: 'in' } }
  c.edges[last.id] = last; c.edgeOrder.push(last.id)
}

/** 매체를 하나 뺄 수도 있다(구조 랜덤). 둘 다 빠지지는 않게 한다. */
function maybeDropMedium(project: Project, r: () => number, parts: ReadonlySet<Part>): void {
  if (!(parts.has('particles') && parts.has('sound')) || r() > 0.25) return
  const drop = r() < 0.5 ? 'node-audio-fm' : 'node-particle-motion'
  const c = project.composition
  delete c.nodes[drop]; delete project.layout.nodes[drop]
  c.nodeOrder = c.nodeOrder.filter((id) => id !== drop)
  for (const eid of [...c.edgeOrder]) {
    const e = c.edges[eid]
    if (e && (e.source.nodeId === drop || e.target.nodeId === drop)) { delete c.edges[eid]; c.edgeOrder = c.edgeOrder.filter((x) => x !== eid) }
  }
}

/** 인과 구조 모양(Q-12): 같은 재료로도 서로 다른 원리. 실제 소리는 모두 연결대로 계산한다(control-graph.ts). */
export type Topology = 'chain' | 'branch' | 'two-winds' | 'feedback'
export const TOPOLOGY_LABEL: Record<Topology, string> = { chain: '이어진 줄', branch: '갈라진 조절', 'two-winds': '두 바람 더하기', feedback: '되먹임' }
/** 이 작품에 랜덤이 만든 구조 모양(노드로 판단, 사람이 지우면 그만큼 바뀜) */
export function topologyOf(p: Project): Topology {
  const ids = p.composition.nodeOrder
  return ids.some((id) => id.endsWith('-sound-map')) ? 'branch' : ids.some((id) => id.endsWith('-wind-2')) ? 'two-winds' : ids.some((id) => id.endsWith('-echo')) ? 'feedback' : 'chain'
}
const ctlIn = (id: string, multi = false) => ({ id, label: id === 'in' ? 'Signal' : id, direction: 'in' as const, domain: 'control' as const, accepts: multi ? 'multi' as const : 'single' as const, ...(multi ? { combine: 'control-sum' as const } : {}) })
const ctlOut = { id: 'out', label: 'Out', direction: 'out' as const, domain: 'control' as const }
const addNode = (project: Project, node: GraphNode, x: number, y: number) => { project.composition.nodes[node.id] = node; project.composition.nodeOrder.push(node.id); project.layout.nodes[node.id] = { x, y } }
const addEdge = (project: Project, id: string, from: string, to: string, toPort: string) => { project.composition.edges[id] = { id, source: { nodeId: from, portId: 'out' }, target: { nodeId: to, portId: toPort } }; project.composition.edgeOrder.push(id) }
const makeMulti = (node: GraphNode | undefined, portId: string) => { const port = node?.ports.find((x) => x.id === portId); if (port && port.direction === 'in') { port.accepts = 'multi'; port.combine = 'control-sum' } }

/**
 * 구조 모양을 무작위로(따로 된 난수열 — 같은 seed의 기존 값은 그대로). 아무것도 안 바꾸면 'chain'.
 *  - branch: 소리만 자기 Mapper로 갈라짐(그림과 소리가 다른 세기로 같은 바람을 따름)
 *  - two-winds: 두 번째 센서(다른 Seed·Rate)를 소리 조절에 더함
 *  - feedback: Mapper 출력이 Delay를 지나 자기 입력으로 돌아옴(울림처럼 쌓이는 조절)
 */
function randomTopology(project: Project, seed: number, tag: string): Topology {
  const r = seededRandom(seed * 7919 + 101)
  const n = project.composition.nodes
  const roll = r()
  const hasFm = !!n['node-audio-fm'], hasMapper = !!n['node-mapper']
  let pick: Topology = roll < 0.4 ? 'chain' : roll < 0.6 ? 'branch' : roll < 0.8 ? 'two-winds' : 'feedback'
  // 새 모양은 실제로 계산되는 곳(실제 소리)에만 만든다 — 아무도 읽지 않는 장식 구조를 만들지 않음(MOCK 그림은 연결을 따르지 않음)
  if (pick !== 'chain' && (!hasFm || !hasMapper)) pick = 'chain'
  if (pick === 'branch') {
    const id = `node-${tag}-sound-map`
    addNode(project, { id, kind: 'mapper', label: 'Mapper (소리)', mock: true, ports: [ctlIn('in'), ctlOut], params: [{ id: 'amount', label: 'Amount', base: Math.round(between(r, 0.2, 1) * 1000) / 1000, min: 0, max: 1 }, { id: 'offset', label: 'Offset', base: 0, min: -1, max: 1 }, { id: 'smoothing', label: 'Smoothing', base: Math.round(r() * 1000) / 1000, min: 0, max: 1 }], feedthrough: [['in', 'out']] }, 400, 0)
    const c = project.composition
    for (const eid of [...c.edgeOrder]) { const e = c.edges[eid]; if (e && e.target.nodeId === 'node-audio-fm' && e.target.portId === 'mod') { delete c.edges[eid]; c.edgeOrder = c.edgeOrder.filter((x) => x !== eid) } }
    addEdge(project, `edge-${tag}-sensor-soundmap`, 'node-sensor-noise', id, 'in')
    addEdge(project, `edge-${tag}-soundmap-fm`, id, 'node-audio-fm', 'mod')
  } else if (pick === 'two-winds') {
    const base = n['node-sensor-noise']
    if (!base) return 'chain'
    const id = `node-${tag}-wind-2`
    const s2 = structuredClone(base); s2.id = id; s2.label = 'Sensor/Noise 2'
    setParam(s2, 'seed', Math.floor(r() * 999)); setParam(s2, 'rate', r())
    addNode(project, s2, 260, -60)
    makeMulti(n['node-audio-fm'], 'mod')
    addEdge(project, `edge-${tag}-wind2-fm`, id, 'node-audio-fm', 'mod')
  } else if (pick === 'feedback') {
    const id = `node-${tag}-echo`
    addNode(project, { id, kind: 'delay', label: 'Delay (되먹임)', mock: true, ports: [ctlIn('in'), ctlOut], params: [], feedthrough: [], delay: { amount: 3 + Math.floor(r() * 13), unit: 'control-ticks' } }, 260, 260)
    makeMulti(n['node-mapper'], 'in')
    addEdge(project, `edge-${tag}-mapper-echo`, 'node-mapper', id, 'in')
    addEdge(project, `edge-${tag}-echo-mapper`, id, 'node-mapper', 'in')
  }
  return pick
}

/**
 * 구조부터 랜덤 생성. base가 있으면 parts에 든 부분만 다시 만들고 나머지는 base 그대로 둔다(일부만 다시).
 */
export function randomProject(seed: number, base: Project | null = null, parts: ReadonlySet<Part> = new Set(PARTS.map((p) => p.id))): Project {
  const r = seededRandom(seed)
  const tag = `r${Math.abs(Math.floor(seed)) % 1000000}`
  const project = base && parts.size < PARTS.length ? structuredClone(base) : createSeedProject()
  const all = !base || parts.size === PARTS.length
  const n = project.composition.nodes
  if (all || parts.has('input')) { setParam(n['node-sensor-noise'], 'seed', Math.floor(r() * 999)); setParam(n['node-sensor-noise'], 'rate', r()) }
  if (all) randomTransform(project, r, tag)
  if (all || parts.has('transform')) { setParam(n['node-mapper'], 'amount', between(r, 0.15, 1)); setParam(n['node-mapper'], 'offset', between(r, -0.3, 0.3)); setParam(n['node-mapper'], 'smoothing', r()) }
  if (all || parts.has('particles')) { setParam(n['node-particle-motion'], 'count', Math.round(between(r, 60, 1400))); setParam(n['node-particle-motion'], 'speed', between(r, 0.2, 3.5)) }
  if (all || parts.has('sound')) { setParam(n['node-audio-fm'], 'carrier', Math.round(between(r, 40, 1200))); setParam(n['node-audio-fm'], 'index', between(r, 0, 10)) }
  if (all) maybeDropMedium(project, r, new Set(PARTS.map((p) => p.id)))
  const shape = all ? randomTopology(project, seed, tag) : 'chain'
  project.id = `random-${tag}`
  project.name = shape === 'chain' ? `랜덤 생성 #${tag}` : `랜덤 생성 #${tag} · ${TOPOLOGY_LABEL[shape]}`
  return project
}

export interface Recommendation {
  title: string
  why: string
  project: Project
  /** 추천에 라이브러리 항목의 움직임을 꽂을 때 그 항목 ID */
  plugItemId: string | null
}

/**
 * 규칙 기반 추천(실제 AI 아님). 사용자 기준 세 가지를 돌아가며 쓴다.
 * libraryIds가 있으면 "라이브러리 조각 조합"이 가능하다.
 */
export function recommend(seed: number, now: Date | undefined, libraryIds: readonly string[]): Recommendation {
  now ??= new Date()
  const r = seededRandom(seed * 31 + 17)
  const kinds = libraryIds.length ? ['taste-free', 'environment', 'library'] as const : ['taste-free', 'environment'] as const
  const kind = kinds[Math.floor(r() * kinds.length)]!
  const project = randomProject(Math.floor(r() * 1e6))
  if (kind === 'environment') {
    const hour = now.getHours()
    const rate = hour < 6 || hour >= 22 ? 0.12 : hour < 12 ? 0.45 : hour < 18 ? 0.8 : 0.3
    setParam(project.composition.nodes['node-sensor-noise'], 'rate', rate)
    return { title: '지금 시각의 바람', why: `지금 ${hour}시에 맞춘 바람 빠르기 (규칙 기반 추천 · 실제 AI 아님)`, project, plugItemId: null }
  }
  if (kind === 'library') {
    const id = libraryIds[Math.floor(r() * libraryIds.length)]!
    return { title: '라이브러리 조각 조합', why: '보관한 움직임 하나를 새 구조의 3D 물체에 꽂아요 (규칙 기반 추천 · 실제 AI 아님)', project, plugItemId: id }
  }
  return { title: '취향과 상관없는 조합', why: '당신의 지난 작업과 무관하게 무작위로 고른 구조예요 (규칙 기반 추천 · 실제 AI 아님)', project, plugItemId: null }
}
