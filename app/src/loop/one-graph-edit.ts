/**
 * ONE-GRAPH-01 편집: 합친 그래프에서 선을 잇고·끊고·고쳐 잇는 것을 **기존 길의 기존 명령**으로 바꾼다(새 잇기 엔진 없음).
 * 돌려준 ops는 문서 편집기 한 번(transaction) = 실행 취소 한 칸. 길이 없으면 ok:false + 까닭(지어내지 않음 — 빈 곳은 계약 문서).
 */
import type { Op } from '../model/commands.ts'
import type { Edge, ExternalBinding, GraphNode, LinkRoute, Project } from '../model/types.ts'
import { linksOf, MAX_LINK_ROUTES, pdSourcePath } from '../model/links.ts'
import { BLEND_LIMITS, type BlendLinkSpec, type GnSocketRef } from '../model/blend.ts'
import { fudiStatements, PD_LINK_MODULE } from '../model/music-pd.ts'
import { pdConnect, pdDisconnect } from '../model/pd-record.ts'
import { withSource } from '../model/pd-defs.ts'
import { readNode, writeNode, VALUE_PORT, LIVE_WRITE_SAFE } from './mesh.ts'
import { expectFrom } from './target-resolve.ts'
import { TD_BACK_PATH, tdBackReadNode } from './td-back.ts'
import type { TdOp } from './td-structure.ts'
import {
  EXT_PORT, NAME_PORT, PD_SEND_PORT, pdSendName, NO_WIRE_EDIT, PROGRAM_NAME, TD_BACK_NODE, findPort, gnNodeId, pdObjects, pdReceiveName,
  type End, type ExtProgram, type OneEdge, type OneGraph, type OneGraphInput, type OneNode, type OnePort,
} from './one-graph.ts'

export type OneEdit =
  | { type: 'connect'; from: End; to: End }
  | { type: 'disconnect'; edge: string }
  | { type: 'retarget'; edge: string; end: 'from' | 'to'; to: End }
export type OnePlan = { ok: true; ops: Op[]; note: string } | { ok: false; why: string }

const isDocApp = (n: OneNode) => n.id.startsWith('app:') && !n.id.startsWith('app:@')
const docId = (n: OneNode) => n.id.slice(4)
const isExt = (n: OneNode): n is OneNode & { program: ExtProgram } => !n.id.startsWith('app:') && !n.id.startsWith('pd:') && !n.id.startsWith('blender:gn:')
const parName = (portId: string) => portId.slice(portId.indexOf(':') + 1)
const fresh = (p: Project, base: string, taken: Set<string> = new Set()) => {
  const used = (id: string) => taken.has(id) || id in p.composition.nodes || id in p.composition.edges
  let n = 1
  while (used(`${base}-${n}`)) n++
  const id = `${base}-${n}`; taken.add(id); return id
}
const opOf = (input: OneGraphInput, n: OneNode): TdOp | undefined => {
  const s = n.program === 'live' ? input.live : n.program === 'td' || n.program === 'max' || n.program === 'blender' ? input[n.program] : null
  return s?.ops.find((o) => o.path === n.path)
}

/** 이 바깥 값 포트를 그물 binding으로(읽기 / 쓰기) */
function bindingFor(input: OneGraphInput, n: OneNode, port: OnePort, side: 'read' | 'write'): ExternalBinding | null {
  const o = opOf(input, n), name = parName(port.id)
  if (n.id === TD_BACK_NODE) return side === 'read' ? { program: 'td', path: TD_BACK_PATH, chan: name } : null
  if (n.program === 'pd') { const nm = pdSendNameOf(input, n); return side === 'read' && port.id === PD_SEND_PORT && nm ? { program: 'pd', path: pdSourcePath(pdTrack(n.id)), chan: nm } : null } // PD-OUT-01
  const expect = o ? { expect: expectFrom(o, port.id.startsWith('chan:') ? undefined : name) } : {}
  const label = `${n.label} · ${port.name}`.slice(0, 128)
  if (n.program === 'td') return side === 'read' ? (port.id.startsWith('chan:') ? { program: 'td', path: n.path, chan: name, ...expect } : null) : port.id.startsWith('par:') ? { program: 'td-par', path: n.path, par: name, label, ...expect } : null
  const program = n.program === 'live' ? 'ableton' : n.program
  if (program !== 'max' && program !== 'blender' && program !== 'ableton') return null
  if (side === 'read' ? !port.id.startsWith('val:') : !port.id.startsWith('par:')) return null
  return { program, path: n.path, par: name, label, ...expect }
}
/** 받기 범위(이 값을 0으로·1로): 그 프로그램이 선언한 범위 → 없으면 0..1(TD 채널·되돌림) 또는 지금 값 둘레 */
function readRange(input: OneGraphInput, n: OneNode, port: OnePort): [number, number] {
  const p = opOf(input, n)?.pars.find((x) => x.name === parName(port.id))
  if (p?.range) return p.range
  if (typeof p?.value === 'number' && p.value !== 0) return [Math.min(0, p.value * 2), Math.max(0, p.value * 2)]
  return [0, 1]
}

type Kind = 'internal' | 'read' | 'write' | 'mesh' | 'route' | 'blenderToTd' | 'pd' | 'gn' | 'blendOut'
/** 잇기 판정(그래프 모양만 보고 — 문서 규칙은 명령이 한 번 더 검사) */
function judge(g: OneGraph, from: End, to: End, input?: OneGraphInput): { ok: true; kind: Kind; via: string; why?: string } | { ok: false; why: string } {
  const a = findPort(g, from), b = findPort(g, to)
  if (!a || !b) return { ok: false, why: '그 노드·포트가 지금 그래프에 없어요' }
  if (a.port.dir !== 'out' || b.port.dir !== 'in') return { ok: false, why: '출력에서 입력으로만 이어요' }
  if (a.node.id === b.node.id) return { ok: false, why: '같은 노드 안에서는 잇지 않아요' }
  const na = a.node, nb = b.node, pa = a.port, pb = b.port
  // 앱(작품) 노드끼리
  if (isDocApp(na) && isDocApp(nb) && !pa.synthetic && !pb.synthetic) {
    return { ok: true, kind: 'internal', via: 'internal', ...(pa.kind !== pb.kind && pa.kind !== 'any' && pb.kind !== 'any' ? { why: `종류가 달라요(${pa.kind} → ${pb.kind}) — 이을 수는 있지만 구조 판정에서 막혀요` } : {}) }
  }
  // Blender 화면 → TD from_blender (이 한 쌍만)
  if (nb.program === 'td' && nb.label === 'from_blender' && pb.id === 'wire:0' && ((isExt(na) && na.program === 'blender' && pa.id === 'wire') || (isDocApp(na) && na.program === 'blender' && pa.id === 'image'))) return { ok: true, kind: 'blenderToTd', via: 'blenderToTd' }
  // PD-OUT-01: Pd [s cw_out_…]의 값 → Blender 값(잇기) · TD 값·Max 상자·Live 값(그물) · 우리 노드(받기). 원천 없음 자리·Pd 안으로는 아님
  if (na.program === 'pd' && pa.id === PD_SEND_PORT) {
    if (na.ghost) return { ok: false, why: '원천 없음 — 그 Pd 트랙이나 [s] 상자가 없어요' }
    if (nb.program === 'pd') return { ok: false, why: 'Pd 안에서는 [r 이름]으로 받아요 — 같은 이름 [r]을 쓰세요' }
    if (isDocApp(nb) && !pb.synthetic) return { ok: true, kind: 'read', via: 'mesh' }
    if (!isExt(nb) || !pb.writable) return { ok: false, why: isExt(nb) ? (nb.ghost ? '지금 구조에 없는 대상이라 쓰지 않아요' : `${PROGRAM_NAME[nb.program]}의 이 값은 식·내보내기·묶임이라 덮어쓰지 않아요(상수 값만)`) : '이 둘을 잇는 길이 아직 없어요' }
    if (pb.kind !== 'value') return { ok: false, why: `값(숫자) 말고 ${pb.kind}를 보내는 길은 없어요` }
    if (nb.program === 'blender') { const full = input ? linksOf(input.project).routes.length >= MAX_LINK_ROUTES : false; return full ? { ok: false, why: `잇기는 ${MAX_LINK_ROUTES}개까지예요` } : { ok: true, kind: 'route', via: 'route' } }
    const liveWarn = nb.program === 'live' && !LIVE_WRITE_SAFE ? { why: 'Live로 보내기는 실제 PC에서 Live가 멈춘 적이 있어요(LIVE-HANG) — 천천히 확인하세요' } : {}
    return { ok: true, kind: 'mesh', via: nb.program === 'max' ? 'maxSend' : 'mesh', ...liveWarn }
  }
  // Pd 상자끼리(같은 트랙)
  if (na.program === 'pd' && nb.program === 'pd') {
    if (na.id.split(':')[1] !== nb.id.split(':')[1]) return { ok: false, why: '다른 트랙의 Pd 패치끼리는 선으로 잇지 않아요 — [s 이름]/[r 이름]으로 이으세요' }
    if (pb.synthetic) return { ok: false, why: '[r 이름]의 이름 자리는 Pd 선이 아니라 이름으로 받아요' }
    return { ok: true, kind: 'pd', via: 'internal' }
  }
  // 내장 Blender GN 소켓끼리(같은 그룹)
  if (na.id.startsWith('blender:gn:') && nb.id.startsWith('blender:gn:')) {
    if (na.group !== nb.group || na.id.split(':')[2] !== nb.id.split(':')[2]) return { ok: false, why: '같은 노드 그룹 안에서만 이어요' }
    if (!na.editable || !nb.editable) return { ok: false, why: '안쪽 그룹은 읽기만이에요(GN-NODES-01)' }
    return { ok: true, kind: 'gn', via: 'internal' }
  }
  // 내장 Blender 잰 값 → Pd [r 이름] / 음악 모듈 값
  if (isDocApp(na) && na.program === 'blender' && pa.id.startsWith('m:')) {
    if (nb.program === 'pd' && pb.id === NAME_PORT) return { ok: true, kind: 'blendOut', via: 'blendLink' }
  }
  if (nb.program === 'pd' && pb.id === NAME_PORT && na.id === TD_BACK_NODE) return { ok: false, why: 'TD 되돌림 값은 이름으로 받아요 — Pd 상자를 [r cw_td_이름]으로 고치세요' }
  if (nb.program === 'pd' || na.program === 'pd') return { ok: false, why: 'Pd 패치 밖과 Pd 선을 잇는 길은 없어요 — Pd는 [r 이름](내장 Blender 잰 값 · TD 되돌림 cw_td_ · 트랙 음)으로 받아요' }
  if (na.id.startsWith('app:@') || nb.id.startsWith('app:@')) return { ok: false, why: na.id.startsWith('app:@track') || nb.id.startsWith('app:@track') ? '음악 박 → 3D 잇기는 내장 Blender 잇기 판에서 만들어요(박 재료·확률을 골라야 해요)' : '앱 신호 내보내기는 외부 연결 판에서 켜고 꺼요' }
  if (pa.synthetic || pb.synthetic) return { ok: false, why: '묶음 자리(@ext)는 잇지 않아요 — 그 묶음 선을 고쳐 이으세요' }
  // 바깥 구조 선(연산자 선·참조): 길 없음
  if (isExt(na) && (pa.id === 'wire' || pa.id === 'ref')) return { ok: false, why: NO_WIRE_EDIT[na.program] + (pb.kind === 'picture' || pa.kind === 'picture' ? ' · 그림을 프로그램 사이로 보내는 길은 Blender 화면 → TD 하나뿐이에요' : '') }
  if (isExt(nb) && (pb.id.startsWith('wire:') || pb.id === 'ref')) return { ok: false, why: NO_WIRE_EDIT[nb.program] }
  // 바깥 값 읽기·쓰기(그물 · TD→Blender 잇기 · TD 되돌림)
  const readable = isExt(na) && pa.readable === true, writable = isExt(nb) && pb.writable === true
  if (isExt(na) && !pa.readable) return { ok: false, why: `${PROGRAM_NAME[na.program]}의 이 값은 앱이 읽어 오는 길이 없어요${na.program === 'td' ? '(TD는 CHOP 채널 · /cw/td 되돌림만 받아요)' : ''}` }
  if (isExt(nb) && !pb.writable) return { ok: false, why: nb.ghost ? '지금 구조에 없는 대상이라 쓰지 않아요' : `${PROGRAM_NAME[nb.program]}의 이 값은 식·내보내기·묶임이라 덮어쓰지 않아요(상수 값만)` }
  if (pa.kind !== 'value' || pb.kind !== 'value') return { ok: false, why: `값(숫자) 말고 ${pa.kind === 'value' ? pb.kind : pa.kind}를 프로그램 사이로 보내는 길은 없어요` }
  const liveWarn = isExt(nb) && nb.program === 'live' && !LIVE_WRITE_SAFE ? 'Live로 보내기는 실제 PC에서 Live가 멈춘 적이 있어요(LIVE-HANG) — 천천히 확인하세요' : undefined
  const w = liveWarn ? { why: liveWarn } : {}
  if (readable && writable) {
    if (na.program === 'td' && na.id !== TD_BACK_NODE && pa.id.startsWith('chan:') && nb.program === 'blender') {
      const full = input ? linksOf(input.project).routes.length >= MAX_LINK_ROUTES : false
      return full ? { ok: false, why: `TD → Blender 잇기는 ${MAX_LINK_ROUTES}개까지예요` } : { ok: true, kind: 'route', via: 'route' }
    }
    return { ok: true, kind: 'mesh', via: nb.program === 'max' ? 'maxSend' : na.id === TD_BACK_NODE ? 'tdBack' : 'mesh', ...w }
  }
  if (readable && isDocApp(nb)) return { ok: true, kind: 'read', via: na.id === TD_BACK_NODE ? 'tdBack' : 'mesh' }
  if (writable && isDocApp(na)) return { ok: true, kind: 'write', via: nb.program === 'max' ? 'maxSend' : 'mesh', ...w }
  return { ok: false, why: '이 둘을 잇는 길이 아직 없어요' }
}

export function canConnect(g: OneGraph, from: End, to: End, input?: OneGraphInput): { ok: boolean; why?: string; via?: string } {
  const j = judge(g, from, to, input)
  return j.ok ? { ok: true, via: j.via, ...(j.why ? { why: j.why } : {}) } : { ok: false, why: j.why }
}

const posOf = (p: Project, nodeId: string) => p.layout.nodes[nodeId] ?? { x: 0, y: 0 }
const lowest = (p: Project) => Math.max(0, ...Object.values(p.layout.nodes).map((q) => q.y)) + 140
const music = (p: Project) => JSON.parse(JSON.stringify(p.music)) as NonNullable<Project['music']>
const pdTrack = (id: string) => id.split(':')[1]!
/** PD-OUT-01: Pd 상자 노드의 [s cw_out_…] 이름(작품의 패치 글에서) */
const pdSendNameOf = (input: OneGraphInput, n: OneNode): string | null => {
  const t = input.project.music?.tracks.find((x) => x.id === pdTrack(n.id)), o = t?.pd ? pdObjects(t.pd.patch)[pdIndex(n.id)] : undefined
  return o ? pdSendName(o) : null
}
const pdIndex = (id: string) => Number(id.split(':')[2])
const pdPort = (port: string) => Number(port.split(':')[1])
/** Pd 패치 글의 connect 한 줄 더하기·빼기(music.set 한 번) */
function pdPatchOp(p: Project, trackId: string, add: number[][], remove: number[][]): Op | string {
  const m = music(p), t = m.tracks.find((x) => x.id === trackId)
  if (!t?.pd) return '그 트랙에 Pd 패치가 없어요'
  if (t.pd.source !== undefined) { // D1: .pd 정본이 있으면 글 편집과 같은 변경 연산(pd-record) — 맨 위 캔버스 선만(하위 캔버스는 Pd 구조 칸)
    let src = t.pd.source
    for (const c of remove) { const r = pdDisconnect(src, '', c[0]!, c[1]!, c[2]!, c[3]!); if (!r.ok) return '그 Pd 선이 패치 글에 없어요'; src = r.text }
    for (const c of add) { const r = pdConnect(src, '', c[0]!, c[1]!, c[2]!, c[3]!); if (!r.ok) return r.why === '이미 있는 선' ? '이미 이어져 있어요' : r.why; src = r.text }
    const w = withSource(t.pd, src); if (!w.ok) return w.why
    t.pd = w.store
    return { type: 'music.set', args: { music: m } }
  }
  const same = (w: string[], c: number[]) => w[0] === 'connect' && w.length === 5 && c.every((v, i) => Number(w[i + 1]) === v)
  let removed = 0
  const kept = fudiStatements(t.pd.patch).filter((st) => { const w = st.split(/\s+/); if (remove.some((c) => same(w, c))) { removed++; return false } return true })
  if (removed < remove.length) return '그 Pd 선이 패치 글에 없어요'
  for (const c of add) { if (kept.some((st) => same(st.split(/\s+/), c))) return '이미 이어져 있어요'; kept.push(`connect ${c.join(' ')}`) }
  t.pd = { ...t.pd, patch: kept.map((s) => `${s};`).join('\n') } // RUE P1-io 검토 D1: ins·outs·fx(입출력·효과 표지)는 그대로
  return { type: 'music.set', args: { music: m } }
}
const sock = (g: OneGraph, input: OneGraphInput, e: End): GnSocketRef => {
  const port = g.nodes.find((x) => x.id === e.node)!.ports.find((q) => q.id === e.port)!
  return { node: gnScene(input, e.node)!.name, socket: port.name, dir: port.dir, index: pdPort(e.port) }
}
/** GN 노드 id → 장면 노드 id · ref(그룹) */
function gnScene(input: OneGraphInput, nodeId: string) {
  for (const [sceneId, groups] of Object.entries(input.blendGroups ?? {})) for (const { ref, group } of groups) for (const n of group.nodes) if (gnNodeId(sceneId, { ...ref, group: group.name }, n.name) === nodeId) return { sceneId, ref: { ...ref, group: group.name }, name: n.name }
  return null
}
const sceneLinks = (p: Project, sceneId: string): BlendLinkSpec => JSON.parse(JSON.stringify(p.composition.nodes[sceneId]?.blend?.links ?? { inputs: [], outputs: [] })) as BlendLinkSpec
const linksOp = (sceneId: string, l: BlendLinkSpec): Op => ({ type: 'blend.links', args: { nodeId: sceneId, links: l.inputs.length + l.outputs.length ? l : null } })

/** 잇기 하나의 ops(판정은 이미 통과) */
function connectOps(g: OneGraph, input: OneGraphInput, from: End, to: End, kind: Kind, taken: Set<string>): { ops: Op[]; note: string } | string {
  const p = input.project, a = findPort(g, from)!, b = findPort(g, to)!
  switch (kind) {
    case 'internal': {
      const edge: Edge = { id: fresh(p, 'edge-og', taken), source: { nodeId: docId(a.node), portId: from.port }, target: { nodeId: docId(b.node), portId: to.port } }
      return { ops: [{ type: 'edge.connect', args: { edge, replace: true } }], note: `잇기: ${a.node.label} → ${b.node.label}` }
    }
    case 'read': {
      const bd = bindingFor(input, a.node, a.port, 'read')!, [lo, hi] = readRange(input, a.node, a.port), id = fresh(p, 'node-og-in', taken)
      const node: GraphNode = bd.program === 'td' && bd.path === TD_BACK_PATH ? tdBackReadNode(id, bd.chan, lo, hi) : readNode(id, bd, `${a.node.label} · ${a.port.name}`, lo, hi)
      const at = posOf(p, docId(b.node))
      return { ops: [{ type: 'node.add', args: { node, position: { x: at.x - 280, y: at.y } } }, { type: 'edge.connect', args: { edge: { id: fresh(p, 'edge-og', taken), source: { nodeId: id, portId: VALUE_PORT }, target: { nodeId: docId(b.node), portId: to.port } }, replace: true } }],
        note: `${PROGRAM_NAME[a.node.program]} ${a.node.label}.${a.port.name} → ${b.node.label}` }
    }
    case 'write': {
      const bd = bindingFor(input, b.node, b.port, 'write')!, id = fresh(p, 'node-og-out', taken), at = posOf(p, docId(a.node))
      return { ops: [{ type: 'node.add', args: { node: writeNode(id, bd, `${b.node.label} · ${b.port.name}`), position: { x: at.x + 280, y: at.y } } }, { type: 'edge.connect', args: { edge: { id: fresh(p, 'edge-og', taken), source: { nodeId: docId(a.node), portId: from.port }, target: { nodeId: id, portId: 'in' } } } }],
        note: `${a.node.label} → ${PROGRAM_NAME[b.node.program]} ${b.node.label}.${b.port.name}` }
    }
    case 'mesh': {
      const rb = bindingFor(input, a.node, a.port, 'read')!, wb = bindingFor(input, b.node, b.port, 'write')!, [lo, hi] = readRange(input, a.node, a.port)
      const rid = fresh(p, 'node-og-in', taken), wid = fresh(p, 'node-og-out', taken), y = lowest(p)
      const rn = rb.program === 'td' && rb.path === TD_BACK_PATH ? tdBackReadNode(rid, rb.chan, lo, hi) : readNode(rid, rb, `${a.node.label} · ${a.port.name}`, lo, hi)
      return { ops: [
        { type: 'node.add', args: { node: rn, position: { x: 40, y } } },
        { type: 'node.add', args: { node: writeNode(wid, wb, `${b.node.label} · ${b.port.name}`), position: { x: 420, y } } },
        { type: 'edge.connect', args: { edge: { id: fresh(p, 'edge-og', taken), source: { nodeId: rid, portId: VALUE_PORT }, target: { nodeId: wid, portId: 'in' } } } },
      ], note: `${PROGRAM_NAME[a.node.program]} ${a.node.label}.${a.port.name} → ${PROGRAM_NAME[b.node.program]} ${b.node.label}.${b.port.name}(받은 값 0..1 그대로 — 사이에 식을 넣어 바꿔요)` }
    }
    case 'route': {
      const par = opOf(input, b.node)?.pars.find((x) => x.name === parName(to.port)), [outMin, outMax] = par?.range ?? [0, 1]
      const pdFrom = a.node.program === 'pd' ? bindingFor(input, a.node, a.port, 'read') : null // PD-OUT-01
      const route: LinkRoute = { id: fresh(p, 'route-og', taken), from: pdFrom?.program === 'pd' ? { path: pdFrom.path, chan: pdFrom.chan, program: 'pd' } : { path: a.node.path, chan: parName(from.port) }, to: { path: b.node.path, par: parName(to.port), label: `${b.node.label} · ${b.port.name}`.slice(0, 128) }, inMin: 0, inMax: 1, outMin, outMax, round: false, on: true }
      return { ops: [{ type: 'link.route.add', args: { route } }], note: `잇기: ${pdFrom ? 'Pd' : 'TD'} ${a.node.label}.${route.from.chan} → Blender ${route.to.label}` }
    }
    case 'blenderToTd': return { ops: [{ type: 'link.blenderToTd.set', args: { on: true } }], note: 'Blender 화면 → TD 켜기' }
    case 'pd': {
      const op = pdPatchOp(p, pdTrack(a.node.id), [[pdIndex(a.node.id), pdPort(from.port), pdIndex(b.node.id), pdPort(to.port)]], [])
      return typeof op === 'string' ? op : { ops: [op], note: `Pd 잇기: ${a.node.label} → ${b.node.label}` }
    }
    case 'gn': {
      const s = gnScene(input, a.node.id)
      if (!s) return '그 GN 그룹을 찾지 못했어요'
      const f = sock(g, input, from), t = sock(g, input, to)
      return { ops: [{ type: 'blend.edit', args: { nodeId: s.sceneId, edit: { op: 'link', ref: s.ref, from: f, to: t }, inverse: { op: 'unlink', ref: s.ref, from: f, to: t } } }], note: `GN 잇기: ${f.node}.${f.socket} → ${t.node}.${t.socket}` }
    }
    case 'blendOut': {
      const sceneId = docId(a.node), l = sceneLinks(p, sceneId), [, object, measure] = from.port.split(':') as [string, string, string]
      if (l.outputs.length >= BLEND_LIMITS.links) return `내장 Blender 잇기는 ${BLEND_LIMITS.links}개까지예요`
      const tr = pdTrack(b.node.id), name = pdReceiveName(pdObjects(p.music!.tracks.find((t) => t.id === tr)!.pd!.patch)[pdIndex(b.node.id)]!)!
      l.outputs.push({ id: fresh(p, 'blink-og', taken), measure: measure as BlendLinkSpec['outputs'][number]['measure'], object, target: { trackId: tr, moduleId: PD_LINK_MODULE, param: name }, map: { inMin: 0, inMax: 1, outMin: 0, outMax: 1 } })
      return { ops: [linksOp(sceneId, l)], note: `3D 값 ${object} ${measure} → Pd [r ${name}](범위 0..1 — 잇기 판에서 고쳐요)` }
    }
  }
}

/** 끊기 하나의 ops */
function disconnectOps(g: OneGraph, input: OneGraphInput, e: OneEdge): { ops: Op[]; note: string } | string {
  const p = input.project
  if (e.id.startsWith('app-edge:')) return { ops: [{ type: 'edge.disconnect', args: { edgeId: e.id.slice('app-edge:'.length) } }], note: '선 끊기' }
  if (e.id.startsWith('bind:')) {
    const id = e.id.slice(5), n = g.nodes.find((x) => x.id === `app:${id}`)!
    if (n.role === 'route-end') {
      const routes = linksOf(p).routes.filter((r) => r.id in p.composition.nodes && p.composition.edgeOrder.some((x) => { const ed = p.composition.edges[x]!; return (ed.source.nodeId === id && ed.target.nodeId === r.id) || (ed.target.nodeId === id && ed.source.nodeId === r.id) }))
      if (!routes.length) return { ops: [{ type: 'node.remove', args: { nodeId: id } }], note: `잇기 끝 지우기: ${n.label}` }
      return { ops: routes.map((r) => ({ type: 'link.route.remove', args: { routeId: r.id } }) as Op), note: `TD → Blender 잇기 ${routes.length}개 끊기` }
    }
    return { ops: [{ type: 'node.remove', args: { nodeId: id } }], note: `${n.role === 'write' ? '보내기' : '받기'} 끊기: ${n.label}` }
  }
  if (e.id === 'b2td') return { ops: [{ type: 'link.blenderToTd.set', args: { on: false } }], note: 'Blender 화면 → TD 끄기' }
  if (e.id.startsWith('pd:')) {
    const op = pdPatchOp(p, pdTrack(e.from.node), [], [[pdIndex(e.from.node), pdPort(e.from.port), pdIndex(e.to.node), pdPort(e.to.port)]])
    return typeof op === 'string' ? op : { ops: [op], note: 'Pd 선 끊기' }
  }
  if (e.id.startsWith('gn:')) {
    const s = gnScene(input, e.from.node)
    if (!s) return '그 GN 그룹을 찾지 못했어요'
    const f = sock(g, input, e.from), t = sock(g, input, e.to)
    return { ops: [{ type: 'blend.edit', args: { nodeId: s.sceneId, edit: { op: 'unlink', ref: s.ref, from: f, to: t }, inverse: { op: 'link', ref: s.ref, from: f, to: t } } }], note: `GN 끊기: ${f.node}.${f.socket} → ${t.node}.${t.socket}` }
  }
  const bl = /^blink-(in|out):(.+):([^:]+)$/.exec(e.id)
  if (bl) {
    const l = sceneLinks(p, bl[2]!), key = bl[1] === 'in' ? 'inputs' : 'outputs'
    ;(l as unknown as Record<string, { id: string }[]>)[key] = l[key].filter((x) => x.id !== bl[3])
    return { ops: [linksOp(bl[2]!, l)], note: '내장 Blender 잇기 끊기' }
  }
  return e.why ?? '이 선은 끊는 길이 없어요'
}

export function planOneEdit(g: OneGraph, e: OneEdit, input: OneGraphInput): OnePlan {
  const taken = new Set<string>()
  if (e.type === 'connect') {
    const j = judge(g, e.from, e.to, input)
    if (!j.ok) return j
    const r = connectOps(g, input, e.from, e.to, j.kind, taken)
    return typeof r === 'string' ? { ok: false, why: r } : { ok: true, ops: r.ops, note: j.why ? `${r.note} · ${j.why}` : r.note }
  }
  const edge = g.edges.find((x) => x.id === e.edge)
  if (!edge) return { ok: false, why: '그 선이 지금 그래프에 없어요' }
  if (!edge.editable) return { ok: false, why: edge.why ?? '이 선은 바꾸는 길이 없어요' }
  if (e.type === 'disconnect') { const r = disconnectOps(g, input, edge); return typeof r === 'string' ? { ok: false, why: r } : { ok: true, ...r } }
  // 고쳐 잇기
  const from = e.end === 'from' ? e.to : edge.from, to = e.end === 'to' ? e.to : edge.to
  if (from.node === edge.from.node && from.port === edge.from.port && to.node === edge.to.node && to.port === edge.to.port) return { ok: false, why: '같은 자리예요' }
  if (edge.id.startsWith('bind:')) return retargetBinding(g, input, edge, e.end, e.to)
  if (edge.id === 'b2td') return { ok: false, why: 'Blender 화면 → TD는 from_blender 한 자리뿐이라 끊기·잇기만 돼요' }
  const bl = /^blink-(in|out):(.+):([^:]+)$/.exec(edge.id)
  if (bl) return retargetBlendLink(g, input, bl[1] as 'in' | 'out', bl[2]!, bl[3]!, e.end, e.to)
  const j = judge(g, from, to, input)
  if (!j.ok) return j
  const off = disconnectOps(g, input, edge)
  if (typeof off === 'string') return { ok: false, why: off }
  if (j.kind === 'pd' && edge.id.startsWith('pd:')) { // 한 번의 music.set으로(두 번이면 두 번째가 첫 번째를 덮음)
    const op = pdPatchOp(input.project, pdTrack(from.node), [[pdIndex(from.node), pdPort(from.port), pdIndex(to.node), pdPort(to.port)]], [[pdIndex(edge.from.node), pdPort(edge.from.port), pdIndex(edge.to.node), pdPort(edge.to.port)]])
    return typeof op === 'string' ? { ok: false, why: op } : { ok: true, ops: [op], note: 'Pd 선 고쳐 잇기' }
  }
  const on = connectOps(g, input, from, to, j.kind, taken)
  if (typeof on === 'string') return { ok: false, why: on }
  return { ok: true, ops: [...off.ops, ...on.ops], note: `고쳐 잇기: ${on.note}` }
}

/** 묶음 선 고쳐 잇기: 바깥 쪽 끝만 — 같은 노드 id로 지우고 새 대상으로 다시(앱 쪽 선·값 범위 그대로) */
function retargetBinding(g: OneGraph, input: OneGraphInput, edge: OneEdge, end: 'from' | 'to', to: End): OnePlan {
  const p = input.project, appEnd = edge.from.port === EXT_PORT ? 'from' : 'to'
  if (end === appEnd) return { ok: false, why: '앱 쪽 끝은 앱 선을 고쳐 이어요(이 선은 바깥 값과의 묶음)' }
  const id = edge.id.slice(5), n = p.composition.nodes[id]!, one = g.nodes.find((x) => x.id === `app:${id}`)!
  const t = findPort(g, to)
  if (!t || !isExt(t.node)) return { ok: false, why: '바깥 프로그램의 값으로만 고쳐 이어요' }
  const side = appEnd === 'to' ? 'read' : 'write'
  if (side === 'read' ? !t.port.readable : !t.port.writable) return { ok: false, why: side === 'read' ? '이 값은 앱이 읽어 오는 길이 없어요' : '이 값은 덮어쓰지 않아요(상수 값만)' }
  if (one.role === 'route-end') {
    const routes = linksOf(p).routes.filter((r) => p.composition.edgeOrder.some((x) => { const ed = p.composition.edges[x]!; return (ed.source.nodeId === id && ed.target.nodeId === r.id) || (ed.target.nodeId === id && ed.source.nodeId === r.id) }))
    if (side === 'read' && !(t.node.program === 'td' && t.port.id.startsWith('chan:') && t.node.id !== TD_BACK_NODE)) return { ok: false, why: 'TD → Blender 잇기의 앞 끝은 TD CHOP 채널이에요' }
    if (side === 'write' && t.node.program !== 'blender') return { ok: false, why: 'TD → Blender 잇기의 뒤 끝은 Blender 값이에요 — 다른 프로그램이면 끊고 새로 이으세요' }
    const ops: Op[] = []
    for (const r of routes) {
      const next: LinkRoute = side === 'read' ? { ...r, from: { path: t.node.path, chan: parName(t.port.id) } } : { ...r, to: { path: t.node.path, par: parName(t.port.id), label: `${t.node.label} · ${t.port.name}`.slice(0, 128) } }
      ops.push({ type: 'link.route.remove', args: { routeId: r.id } }, { type: 'link.route.add', args: { route: next } })
    }
    return ops.length ? { ok: true, ops, note: `잇기 ${routes.length}개 대상 바꾸기 → ${t.node.label}.${t.port.name}` } : { ok: false, why: '이 끝을 쓰는 잇기가 없어요' }
  }
  const bd = bindingFor(input, t.node, t.port, side)
  if (!bd) return { ok: false, why: '그 값으로 묶는 길이 없어요' }
  const node: GraphNode = JSON.parse(JSON.stringify(n)) as GraphNode
  node.external = bd
  if (side === 'read') { const [lo, hi] = readRange(input, t.node, t.port); node.params = node.params.map((q) => (q.id === 'lo' ? { ...q, base: lo, min: Math.min(lo, hi) - Math.abs(hi - lo || 1), max: Math.max(lo, hi) + Math.abs(hi - lo || 1) } : q.id === 'hi' ? { ...q, base: hi, min: Math.min(lo, hi) - Math.abs(hi - lo || 1), max: Math.max(lo, hi) + Math.abs(hi - lo || 1) } : q)) }
  const keep = p.composition.edgeOrder.map((x) => p.composition.edges[x]!).filter((ed) => ed.source.nodeId === id || ed.target.nodeId === id)
  return { ok: true, ops: [
    { type: 'node.remove', args: { nodeId: id } },
    { type: 'node.add', args: { node, position: posOf(p, id) } },
    ...keep.map((ed) => ({ type: 'edge.connect', args: { edge: JSON.parse(JSON.stringify(ed)) as Edge } }) as Op),
  ], note: `${side === 'read' ? '받기' : '보내기'} 대상 바꾸기 → ${PROGRAM_NAME[t.node.program]} ${t.node.label}.${t.port.name}` }
}

function retargetBlendLink(g: OneGraph, input: OneGraphInput, dir: 'in' | 'out', sceneId: string, linkId: string, end: 'from' | 'to', to: End): OnePlan {
  const p = input.project, l = sceneLinks(p, sceneId), t = findPort(g, to)
  if (!t) return { ok: false, why: '그 노드·포트가 지금 그래프에 없어요' }
  if (dir === 'in') {
    const x = l.inputs.find((q) => q.id === linkId)!
    if (end === 'from') {
      if (!t.node.id.startsWith('app:@track:') || x.source.kind !== 'step-envelope') return { ok: false, why: '박 잇기의 앞 끝은 음악 트랙이에요' }
      x.source = { ...x.source, trackId: t.node.path }
    } else {
      const ex = p.composition.nodes[sceneId]?.blend?.exposed.find((q) => q.param === to.port)
      if (t.node.id !== `app:${sceneId}` || !ex) return { ok: false, why: '같은 내장 장면의 노출된 GN 입력으로만 고쳐 이어요' }
      x.ref = ex.ref; x.input = ex.input; delete x.inputId
    }
    return { ok: true, ops: [linksOp(sceneId, l)], note: '박 잇기 고쳐 잇기' }
  }
  const x = l.outputs.find((q) => q.id === linkId)!
  if (end === 'from') {
    const m = /^m:(.+):([a-z-]+)$/.exec(to.port)
    if (t.node.id !== `app:${sceneId}` || !m) return { ok: false, why: '같은 내장 장면의 잰 값으로만 고쳐 이어요' }
    x.object = m[1]!; x.measure = m[2] as typeof x.measure
  } else if (t.node.program === 'pd' && to.port === NAME_PORT) {
    const tr = pdTrack(t.node.id), name = pdReceiveName(pdObjects(p.music!.tracks.find((q) => q.id === tr)!.pd!.patch)[pdIndex(t.node.id)]!)!
    x.target = { trackId: tr, moduleId: PD_LINK_MODULE, param: name }
  } else if (t.node.id.startsWith('app:@track:') && to.port.startsWith('mod:')) {
    const [, moduleId, param] = to.port.split(':') as [string, string, string]
    x.target = { trackId: t.node.path, moduleId, param }
  } else return { ok: false, why: '3D 값 잇기의 뒤 끝은 음악 모듈 값이나 Pd [r 이름]이에요' }
  return { ok: true, ops: [linksOp(sceneId, l)], note: '3D 값 잇기 고쳐 잇기' }
}
