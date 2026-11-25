import type { Edge, ExternalBinding, ExternalLinks, GraphNode, LinkRoute, PictureBlend, PictureMixSpec, PictureSettings, Project } from './types.ts'

/** COMBINE-01 작품 안 잇기·합성의 규칙과 기본값(모델·검증·명령·앱이 함께 쓴다). */
export const MAX_LINK_ROUTES = 8
export const PICTURE_BLENDS: readonly PictureBlend[] = ['normal', 'plus-lighter', 'screen', 'multiply', 'difference']
export const defaultMixSpec = (): PictureMixSpec => ({ mode: 'front', front: 'td', top: 'blender', blend: 'screen', opacity: 1 })
export const defaultLinks = (): ExternalLinks => ({ routes: [], mix: defaultMixSpec(), blenderToTd: true })
export const defaultPictures = (): PictureSettings => ({ mix: defaultMixSpec(), blenderToTd: true })

/**
 * UCR-FORMAT-Q(v3): 잇기는 그래프 안에 있다 — TD 채널 노드(external) → 잇기 노드(mapping, id = 잇기 id) → Blender 값 노드(external).
 * 이 함수는 그래프에서 옛 모양(ExternalLinks)을 **읽어 낸다**(화면·중계기·AI 제안·합치기가 그대로 쓰도록). 저장되는 정본은 그래프.
 * 들어오는 TD 채널이나 나가는 Blender 값이 없는(사람이 한쪽 노드를 지운) 잇기 노드는 잇기로 치지 않는다(중계 안 함, 구조에는 남음).
 */
export function linksOf(project: Project): ExternalLinks {
  const { nodes, edges, edgeOrder, nodeOrder } = project.composition
  const pictures = project.pictures ?? defaultPictures()
  const routes: LinkRoute[] = []
  for (const id of nodeOrder) {
    const n = nodes[id]
    if (n?.kind !== 'mapping' || !n.mapping) continue
    const inE = edgeOrder.map((e) => edges[e]).find((e) => e && e.target.nodeId === id && e.target.portId === 'in')
    const outE = edgeOrder.map((e) => edges[e]).find((e) => e && e.source.nodeId === id && e.source.portId === 'out')
    const src = inE ? nodes[inE.source.nodeId]?.external : undefined, dst = outE ? nodes[outE.target.nodeId]?.external : undefined
    if ((src?.program !== 'td' && src?.program !== 'pd') || dst?.program !== 'blender') continue
    routes.push({ id, from: { path: src.path, chan: src.chan, ...(src.program === 'pd' ? { program: 'pd' as const } : {}) }, to: { path: dst.path, par: dst.par, label: dst.label }, ...(JSON.parse(JSON.stringify(n.mapping)) as typeof n.mapping) }) // JSON 복사: 명령 안(Immer 초안)에서도 부름
  }
  return { routes, mix: { ...pictures.mix }, blenderToTd: pictures.blenderToTd }
}

/** 외부 값 하나의 노드 id(같은 TD 채널·같은 Blender 값이면 같은 노드 — 여러 잇기가 함께 씀) */
export function externalNodeId(b: ExternalBinding): string {
  const key = b.program === 'td' || b.program === 'pd' ? `${b.program}\u0000${b.path}\u0000${b.chan}` : `blender\u0000${b.path}\u0000${'par' in b ? b.par : ''}`
  let h = 0x811c9dc5
  for (let i = 0; i < key.length; i++) { h ^= key.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0 }
  return `ext-${b.program === 'td' ? 'td' : b.program === 'pd' ? 'pd' : 'bl'}-${h.toString(16).padStart(8, '0')}`
}
export const routeEdgeIds = (routeId: string) => ({ in: `${routeId}~in`, out: `${routeId}~out` })

/** 잇기 하나를 그래프 조각으로(없는 외부 노드만 새로). 배치는 예제 구조 아래 줄(사람이 옮길 수 있음). */
export function routeGraph(route: LinkRoute, existing: Record<string, GraphNode>, row: number): { nodes: { node: GraphNode; position: { x: number; y: number } }[]; edges: Edge[] } {
  const pd = route.from.program === 'pd', src: ExternalBinding = { program: pd ? 'pd' : 'td', path: route.from.path, chan: route.from.chan }
  const srcName = pd ? `Pd ${pdSendLabel(route.from.chan)}` : `TD ${route.from.chan}`
  const dst: ExternalBinding = { program: 'blender', path: route.to.path, par: route.to.par, label: route.to.label }
  const srcId = externalNodeId(src), dstId = externalNodeId(dst)
  const control = 'control' as const
  const out: { node: GraphNode; position: { x: number; y: number } }[] = []
  const y = 420 + row * 130
  if (!existing[srcId]) out.push({ node: { id: srcId, kind: 'external', label: srcName, mock: false, external: src, params: [], ports: [{ id: 'out', label: route.from.chan, direction: 'out', domain: control }] }, position: { x: 260, y } })
  const { id: _id, from: _f, to: _t, ...mapping } = route // from.program은 받기 노드(external)가 말함
  void _id; void _f; void _t
  out.push({ node: { id: route.id, kind: 'mapping', label: `잇기 ${pd ? srcName : route.from.chan} → ${route.to.label}`.slice(0, 120), mock: false, mapping: JSON.parse(JSON.stringify(mapping)) as typeof mapping, params: [], ports: [{ id: 'in', label: pd ? 'Pd' : 'TD', direction: 'in', domain: control, accepts: 'single' }, { id: 'out', label: 'Blender', direction: 'out', domain: control }], feedthrough: [['in', 'out']] }, position: { x: 540, y } })
  if (!existing[dstId]) out.push({ node: { id: dstId, kind: 'external', label: `Blender ${route.to.label}`.slice(0, 120), mock: false, external: dst, params: [], ports: [{ id: 'in', label: route.to.par, direction: 'in', domain: control, accepts: 'multi' }] }, position: { x: 820, y } })
  const e = routeEdgeIds(route.id)
  return { nodes: out, edges: [{ id: e.in, source: { nodeId: srcId, portId: 'out' }, target: { nodeId: route.id, portId: 'in' } }, { id: e.out, source: { nodeId: route.id, portId: 'out' }, target: { nodeId: dstId, portId: 'in' } }] }
}

/** 옛 파일(v2)의 links를 그래프로 옮긴다(열 때 한 번). 원래 파일은 건드리지 않는다. */
export function migrateLinksIntoGraph(project: Project, links: ExternalLinks): void {
  const c = project.composition
  links.routes.forEach((r, i) => {
    const g = routeGraph(r, c.nodes, i)
    for (const { node, position } of g.nodes) { c.nodes[node.id] = node; c.nodeOrder.push(node.id); project.layout.nodes[node.id] = position }
    for (const edge of g.edges) { c.edges[edge.id] = edge; c.edgeOrder.push(edge.id) }
  })
  project.pictures = { mix: links.mix, blenderToTd: links.blenderToTd }
}

const PATH = /^\/[\w./-]*$/
/** PD-OUT-01: 앱 안 Pd 원천 — 경로 '/pd/<트랙 id>' · 이름 [s cw_out_<이름>]의 cw_out_<이름> */
export const PD_OUT_PREFIX = 'cw_out_'
export const pdSourcePath = (trackId: string) => `/pd/${trackId}`
export const pdTrackOfPath = (path: string): string | null => (path.startsWith('/pd/') && path.length > 4 && !path.slice(4).includes('/') ? path.slice(4) : null)
export const pdSendLabel = (chan: string) => (chan.startsWith(PD_OUT_PREFIX) ? chan.slice(PD_OUT_PREFIX.length) : chan)
const PD_SEND = /^cw_out_[A-Za-z0-9_]{1,57}$/
const PAR = /^\w{1,64}$/
const fin = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n)
const hasControl = (v: string): boolean => [...v].some((c) => c.charCodeAt(0) < 32)
const text = (v: unknown, max: number): v is string => typeof v === 'string' && v.length >= 1 && v.length <= max

/** 잇기 하나가 규칙에 맞는지(맞지 않는 까닭을 돌려줌). */
export function routeProblem(r: LinkRoute): string | null {
  if (!text(r.id, 64)) return 'id'
  if (!text(r.from?.path, 256) || !PATH.test(r.from.path) || !text(r.from?.chan, 64) || hasControl(r.from.chan)) return 'from'
  if (r.from.program !== undefined && (r.from.program !== 'pd' || !pdTrackOfPath(r.from.path) || !PD_SEND.test(r.from.chan))) return 'from' // PD-OUT-01
  if (!text(r.to?.path, 256) || !PATH.test(r.to.path) || typeof r.to?.par !== 'string' || !PAR.test(r.to.par) || !text(r.to?.label, 128)) return 'to'
  if (![r.inMin, r.inMax, r.outMin, r.outMax].every(fin)) return 'range-not-finite'
  if (r.inMin === r.inMax) return 'range-empty'
  if (typeof r.round !== 'boolean' || typeof r.on !== 'boolean') return 'flags'
  if (r.curve !== undefined && curveProblem(r.curve)) return `curve-${curveProblem(r.curve)}`
  if (r.smooth !== undefined && (!fin(r.smooth) || r.smooth < 0 || r.smooth > MAX_SMOOTH)) return 'smooth'
  if (r.novelty !== undefined && (!fin(r.novelty) || r.novelty < 0 || r.novelty > 1)) return 'novelty'
  if (r.group !== undefined && (!text(r.group, 64) || hasControl(r.group))) return 'group'
  return null
}
export const MAX_CURVE_POINTS = 8
export const MAX_SMOOTH = 5
/** 곡선 점: 2~8개, 0~1 안, x는 처음 0·끝 1, 엄격히 증가. */
export function curveProblem(c: unknown): string | null {
  if (!Array.isArray(c) || c.length < 2 || c.length > MAX_CURVE_POINTS) return 'count'
  for (const p of c) if (!Array.isArray(p) || p.length !== 2 || !p.every((v) => fin(v) && v >= 0 && v <= 1)) return 'point'
  const pts = c as [number, number][]
  if (pts[0]![0] !== 0 || pts[pts.length - 1]![0] !== 1) return 'ends'
  for (let i = 1; i < pts.length; i++) if (!(pts[i]![0] > pts[i - 1]![0])) return 'order'
  return null
}
/** 곡선 따라 0~1 → 0~1. 범위 밖은 양 끝 구간의 기울기로 늘린다(자르지 않음). 곡선이 없으면 그대로. */
export function applyCurve(curve: readonly (readonly [number, number])[] | undefined, t: number): number {
  if (!curve || curve.length < 2) return t
  let i = 1
  while (i < curve.length - 1 && t > curve[i]![0]) i++
  const [x0, y0] = curve[i - 1]!, [x1, y1] = curve[i]!
  return y0 + ((t - x0) / (x1 - x0)) * (y1 - y0)
}
export function mixProblem(m: PictureMixSpec): string | null {
  if (m.mode !== 'front' && m.mode !== 'layer') return 'mode'
  if ((m.front !== 'td' && m.front !== 'blender') || (m.top !== 'td' && m.top !== 'blender')) return 'picture'
  if (!PICTURE_BLENDS.includes(m.blend)) return 'blend'
  if (!fin(m.opacity) || m.opacity < 0 || m.opacity > 1) return 'opacity'
  return null
}
/** 작품 안 잇기·합성 전체 검사(문제 목록). */
export function linksProblems(l: ExternalLinks): string[] {
  const out: string[] = []
  if (!Array.isArray(l.routes)) return ['routes must be a list']
  if (l.routes.length > MAX_LINK_ROUTES) out.push(`at most ${MAX_LINK_ROUTES} routes`)
  const ids = new Set<string>()
  for (const r of l.routes) {
    const p = routeProblem(r)
    if (p) out.push(`route ${String(r?.id)}: ${p}`)
    if (ids.has(r?.id)) out.push(`route ${String(r?.id)}: duplicate id`)
    ids.add(r?.id)
  }
  const groups = new Map<string, string>()
  for (const r of l.routes) {
    if (r?.group === undefined) continue
    const src = `${r.from?.program ?? 'td'}\u0000${r.from?.path}\u0000${r.from?.chan}`
    if (groups.has(r.group) && groups.get(r.group) !== src) out.push(`group ${r.group}: members must share one source channel`)
    groups.set(r.group, src)
  }
  const m = mixProblem(l.mix)
  if (m) out.push(`mix: ${m}`)
  if (typeof l.blenderToTd !== 'boolean') out.push('blenderToTd must be true or false')
  return out
}
