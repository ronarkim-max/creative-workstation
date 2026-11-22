/**
 * 임시 받침(B2): B1의 model/one-graph.ts가 오기 전까지 같은 계약으로 화면을 짓기 위한 것. 그 파일이 오면 지운다.
 * 우리 앱 노드끼리의 연결만 고칠 수 있고, 다른 프로그램 안 연결은 읽기만(이유를 단다).
 */
import type { Project, PortDomain } from '../model/types.ts'
import type { Op as Command } from '../model/commands.ts'
import type { TdStructure } from '../loop/td-structure.ts'

export type Program = 'app' | 'td' | 'max' | 'blender' | 'pd' | 'live'
export type OnePort = { id: string; name: string; dir: 'in' | 'out'; kind: 'value' | 'picture' | 'sound' | 'mesh' | 'any' }
export type OneNode = { id: string; program: Program; label: string; type: string; path: string; ports: OnePort[]; group?: string; editable: boolean; x?: number; y?: number }
export type OneEdge = { id: string; from: { node: string; port: string }; to: { node: string; port: string }; program: Program | 'cross'; via: string; editable: boolean; why?: string }
export type OneGraph = { nodes: OneNode[]; edges: OneEdge[]; missing: { program: Program; why: string }[] }
export type OneEnd = { node: string; port: string }
export type OneEdit = { kind: 'connect'; from: OneEnd; to: OneEnd } | { kind: 'disconnect'; edge: string } | { kind: 'retarget'; edge: string; from: OneEnd; to: OneEnd }
export type OneInput = { project: Project; structures: { td?: TdStructure | null; max?: TdStructure | null; blender?: TdStructure | null; ableton?: TdStructure | null } }
export type OnePlan = { ok: true; ops: Command[]; note: string } | { ok: false; why: string }

const KIND: Record<PortDomain, OnePort['kind']> = { control: 'value', audio: 'sound', image: 'picture', event: 'value', state: 'any' }
const PROG = { td: 'td', max: 'max', blender: 'blender', ableton: 'live' } as const
const NAME: Record<Program, string> = { app: '우리 앱', td: 'TouchDesigner', max: 'Max', blender: 'Blender', pd: 'Pd', live: 'Live' }

export function buildOneGraph(input: OneInput): OneGraph {
  const { project, structures } = input, c = project.composition
  const nodes: OneNode[] = [], edges: OneEdge[] = [], missing: OneGraph['missing'] = []
  for (const id of c.nodeOrder) {
    const n = c.nodes[id]; if (!n) continue
    const at = project.layout.nodes[id]
    nodes.push({ id, program: 'app', label: n.label, type: n.kind, path: id, editable: true, ports: n.ports.map((p) => ({ id: p.id, name: p.label, dir: p.direction, kind: KIND[p.domain] })), ...(at ? { x: at.x, y: at.y } : {}) })
  }
  for (const id of c.edgeOrder) { const e = c.edges[id]; if (e) edges.push({ id, from: { node: e.source.nodeId, port: e.source.portId }, to: { node: e.target.nodeId, port: e.target.portId }, program: 'app', via: '작품 연결', editable: true }) }
  for (const k of ['td', 'max', 'blender', 'ableton'] as const) {
    const s = structures[k], prog = PROG[k]
    if (!s) { missing.push({ program: prog, why: `${NAME[prog]}가 아직 이어지지 않았어요` }); continue }
    const known = new Set(s.ops.map((o) => o.path))
    for (const o of s.ops) {
      nodes.push({ id: `${prog}:${o.path}`, program: prog, label: o.name, type: o.type, path: o.path, editable: false, ports: [{ id: 'in', name: '입력', dir: 'in', kind: 'any' }, { id: 'out', name: '출력', dir: 'out', kind: 'any' }], x: o.x, y: -o.y })
      o.inputs.forEach((src, i) => { if (known.has(src)) edges.push({ id: `${prog}:w:${src}>${o.path}:${i}`, from: { node: `${prog}:${src}`, port: 'out' }, to: { node: `${prog}:${o.path}`, port: 'in' }, program: prog, via: `${NAME[prog]} 연결`, editable: false, why: `${NAME[prog]} 안 연결은 아직 여기서 못 바꿔요(읽기만)` }) })
    }
    for (const id of c.nodeOrder) {
      const ext = c.nodes[id]?.external; if (!ext) continue
      const p = ext.program === 'td-par' ? 'td' : ext.program
      if (PROG[p as keyof typeof PROG] !== prog || !known.has(ext.path)) continue
      const n = c.nodes[id]!, outP = n.ports.find((q) => q.direction === 'out'), inP = n.ports.find((q) => q.direction === 'in')
      if (outP && !inP) edges.push({ id: `x:${prog}:${ext.path}>${id}`, from: { node: `${prog}:${ext.path}`, port: 'out' }, to: { node: id, port: n.ports[0]!.id }, program: 'cross', via: `${NAME[prog]}에서 받기`, editable: false, why: '받는 노드가 정하는 연결 — 그 노드를 바꿔요' })
      else if (inP) edges.push({ id: `x:${id}>${prog}:${ext.path}`, from: { node: id, port: inP.id }, to: { node: `${prog}:${ext.path}`, port: 'in' }, program: 'cross', via: `${NAME[prog]}로 보내기`, editable: false, why: '보내는 노드가 정하는 연결 — 그 노드를 바꿔요' })
    }
  }
  missing.push({ program: 'pd', why: 'Pd 구조는 아직 받지 않아요' })
  return { nodes, edges, missing }
}

export function canConnect(g: OneGraph, from: OneEnd, to: OneEnd): { ok: true } | { ok: false; why: string } {
  const a = g.nodes.find((n) => n.id === from.node), b = g.nodes.find((n) => n.id === to.node)
  const pa = a?.ports.find((p) => p.id === from.port), pb = b?.ports.find((p) => p.id === to.port)
  if (!a || !b || !pa || !pb) return { ok: false, why: '없는 단자예요' }
  if (pa.dir !== 'out' || pb.dir !== 'in') return { ok: false, why: '출력에서 입력으로만 이어요' }
  if (a.id === b.id) return { ok: false, why: '같은 노드 안에서는 잇지 않아요' }
  if (a.program !== 'app' || b.program !== 'app') return { ok: false, why: '다른 프로그램 단자는 아직 이 받침에서 못 이어요' }
  if (pa.kind !== pb.kind && pa.kind !== 'any' && pb.kind !== 'any') return { ok: false, why: `종류가 달라요(${pa.kind} → ${pb.kind})` }
  if (g.edges.some((e) => e.from.node === from.node && e.from.port === from.port && e.to.node === to.node && e.to.port === to.port)) return { ok: false, why: '이미 이어져 있어요' }
  return { ok: true }
}

let seq = 0
export function planOneEdit(g: OneGraph, edit: OneEdit, _input: OneInput): OnePlan {
  const fresh = (from: OneEnd, to: OneEnd): Command => ({ type: 'edge.connect', args: { edge: { id: `edge-one-${Date.now().toString(36)}-${seq++}`, source: { nodeId: from.node, portId: from.port }, target: { nodeId: to.node, portId: to.port } }, replace: true } })
  if (edit.kind === 'connect') { const c = canConnect(g, edit.from, edit.to); return c.ok ? { ok: true, ops: [fresh(edit.from, edit.to)], note: '하나로: 잇기' } : c }
  const e = g.edges.find((x) => x.id === edit.edge)
  if (!e) return { ok: false, why: '없는 연결이에요' }
  if (!e.editable) return { ok: false, why: e.why ?? '바꿀 수 없는 연결이에요' }
  if (edit.kind === 'disconnect') return { ok: true, ops: [{ type: 'edge.disconnect', args: { edgeId: e.id } }], note: '하나로: 끊기' }
  const c = canConnect({ ...g, edges: g.edges.filter((x) => x.id !== e.id) }, edit.from, edit.to)
  return c.ok ? { ok: true, ops: [{ type: 'edge.disconnect', args: { edgeId: e.id } }, fresh(edit.from, edit.to)], note: '하나로: 옮기기' } : c
}
