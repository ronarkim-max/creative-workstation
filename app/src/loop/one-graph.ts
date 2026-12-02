/**
 * ONE-GRAPH-01(사용자 2026-11-22): "구조 탭에 … 우리 구조랑 터치 디자이너 구조랑 맥스 … 블렌더 구조랑 다 따로따로 있는데 이걸 하나로 합칠 수 없나? …
 * 내가 원하는 대로 노드끼리 연결을 바꾸면서 … 이 연결된 걸 내가 자유자재로 바꿀 수 있는 그런 게 됐으면 좋겠어."
 *
 * 하나로 합친 구조 그래프(**보기용 모양 — 정본이 아님**). 정본은 그대로: 작품 문서(앱 노드·선·잇기·그물·Pd 패치·내장 Blender 잇기)와
 * 각 프로그램이 보내 준 구조(TD·Max·바깥 Blender·Live 스냅숏, 내장 GN 그룹, 앱 안 Pd 구조). 새 잇기 엔진 없음 — 프로그램 사이 선은 모두
 * 지금 있는 길(via)의 그림이고, 편집(one-graph-edit.ts)은 그 길의 기존 명령으로 바뀐다(실행 취소 한 칸).
 * 계약: docs/working/ONE_GRAPH_CONTRACT_20261122.md(id 규칙·이어진 길 목록·빈 곳).
 * 층: loop(model 위) — 그물 받기·보내기 노드(mesh.ts)·TD 되돌림(td-back.ts)·구조 형식(td-structure.ts)을 다시 쓰려고 여기 둠.
 */
import type { GraphNode, PortDomain, Project } from '../model/types.ts'
import { defaultPictures, PD_OUT_PREFIX, pdTrackOfPath } from '../model/links.ts'
import { fudiStatements, PD_LINK_MODULE, type PdGraph } from '../model/music-pd.ts'
import { parsePd } from '../model/pd-record.ts'
import { addPdHierarchy } from './one-graph-pd.ts'
import { isBlendNode } from '../model/blend.ts'
import { wireIn, wireOut, type TdOp, type TdStructure } from './td-structure.ts'
import type { GnGroup, GnRef } from './blend-sidecar.ts'
import { isMeshRead, isMeshWrite } from './mesh.ts'
import { TD_BACK_PATH, pdTdNames, PD_PREFIX } from './td-back.ts'
import { SIGNAL_ORDER } from './stream.ts'

export type Program = 'app' | 'td' | 'max' | 'blender' | 'pd' | 'live'
export type PortKind = 'value' | 'picture' | 'sound' | 'mesh' | 'any'
export type OnePort = { id: string; name: string; dir: 'in' | 'out'; kind: PortKind
  /** 작품 문서에는 없는 자리: 앱 받기·보내기 노드가 바깥 값과 묶이는 `@ext` · Pd [r 이름]의 `@name` */ synthetic?: true
  /** 바깥 값 포트: 앱이 이 값을 쓸 길이 있나(TD·Max·Blender·Live 상수 값) */ writable?: boolean
  /** 바깥 값 포트: 앱이 이 값을 읽을 길이 있나(TD CHOP 채널 · Max·Blender·Live 값 · TD 되돌림) */ readable?: boolean }
export type OneNode = { id: string; program: Program; label: string; type: string; path: string; ports: OnePort[]; group?: string; editable: boolean
  /** 앱 노드 중 바깥 값 하나와 묶인 것: 받기(read)·보내기(write)·TD→Blender 잇기 끝(route-end)·Live/MIDI 입력(source) · 화면 자리 노드(pseudo) */
  role?: 'read' | 'write' | 'route-end' | 'source' | 'pseudo'
  /** role이 있으면 묶인 바깥 노드·포트 */ binds?: End
  /** 구조에 없는 바깥 대상(그 프로그램 구조를 못 받았거나 경로가 없음) — 묶음을 숨기지 않으려고 자리만 */ ghost?: true
  /** RUE P2 Pd 계층: 이 상자를 품은 상자(하위 패치·정의) 노드 id · 깊이(맨 위 = 없음) */ within?: string; depth?: number }
export type End = { node: string; port: string }
export type EdgeKind = 'wire' | 'ref' | 'bind' | 'value' | 'picture' | 'name'
export type OneEdge = { id: string; from: End; to: End; program: Program | 'cross'
  /** 기존 길 이름: internal · mesh · maxSend · route · blenderToTd · stream · tdBack · pdRecv · blendLink */ via: string
  editable: boolean; why?: string; kind?: EdgeKind }
/** 프로그램 → 프로그램으로 실제로 가는 길 한 줄(앱 노드를 거쳐도) — "합친 보기"가 앱 중계 노드를 접어 그릴 때 */
export type OneFlow = { id: string; from: End; to: End; via: string; through: string[] }
export type OneGraph = { nodes: OneNode[]; edges: OneEdge[]; flows: OneFlow[]; missing: { program: Program; why: string }[] }
export type ExtStructure = TdStructure
export interface OneGraphInput {
  project: Project
  /** structureStores.<td|max|blender|ableton>.get()?.structure */
  td?: ExtStructure | null; max?: ExtStructure | null; blender?: ExtStructure | null; live?: ExtStructure | null
  /** 사이드카가 읽어 준 내장 장면 GN·재질 그룹(장면 노드 id마다) */
  blendGroups?: Record<string, { ref: GnRef; group: GnGroup }[]>
  /** 앱 안 Pd가 돌려준 구조(트랙 id마다) — 없으면 패치 글에서 추정 */
  pdGraphs?: Record<string, PdGraph>
  /** TD가 /cw/td 로 보내 온 이름들 */
  tdBackNames?: string[]
  /** 앱 신호 → TD 내보내기가 켜졌나(세션) */
  stream?: { on: boolean }
}

export const EXT_PROGRAMS = ['td', 'max', 'blender', 'live'] as const
export type ExtProgram = typeof EXT_PROGRAMS[number]
export const PROGRAM_NAME: Record<Program, string> = { app: '우리 구조', td: 'TouchDesigner', max: 'Max', blender: 'Blender', pd: 'Pure Data', live: 'Ableton Live' }
export const extId = (p: Program, path: string) => `${p}:${path}`
export const appId = (nodeId: string) => `app:${nodeId}`
export const trackNodeId = (trackId: string) => `app:@track:${trackId}`
export const STREAM_NODE = 'app:@stream'
export const TD_BACK_NODE = extId('td', TD_BACK_PATH)
export const pdNodeId = (trackId: string, i: number) => `pd:${trackId}:${i}`
export const refKey = (r: GnRef) => [r.object, r.modifier, r.group, ...(r.material ? [r.material] : [])].join('/')
export const gnNodeId = (sceneId: string, r: GnRef, node: string) => `blender:gn:${sceneId}:${refKey(r)}:${node}`
export const EXT_PORT = '@ext'
export const NAME_PORT = '@name'
/** PD-OUT-01: Pd [s cw_out_이름] 상자의 '값' 자리(Pd 선이 아니라 앱이 처리기 보고로 받는 값 — 그물 받기·Blender 잇기의 원천) */
export const PD_SEND_PORT = '@send'
/** [s cw_out_…]이면 그 이름(cw_out_ 포함 — 처리기가 듣는 모양과 같게 's'·'send' — 같은 Pd 물체) */
export const pdSendName = (o: { head: string; text: string }) => { const m = o.head === 'obj' ? /^(?:s|send)\s+(cw_out_[A-Za-z0-9_]+)$/.exec(o.text) : null; return m ? m[1]! : null }
/** 바깥 프로그램 구조 선을 앱에서 바꾸는 길이 없는 까닭(빈 곳 1~3 · 계약 문서) */
export const NO_WIRE_EDIT: Record<ExtProgram, string> = {
  td: 'TouchDesigner 선·연산자는 앱에서 바꾸지 않아요(TD-WRITE·EXT-ADOPT-Q: 값만) — TD에서 직접 이으세요',
  max: 'Max 패치 선은 앱에서 바꾸는 길이 아직 없어요(값 쓰기만) — Max에서 직접 이으세요',
  blender: '바깥 Blender 구조(부모·수정자·드라이버)는 앱에서 바꾸지 않아요(값만) — 내장 Blender 장면은 GN 선까지 바꿀 수 있어요',
  live: 'Live 트랙·장치 차례는 앱에서 바꾸지 않아요(값만)',
}

const DOMAIN_KIND: Record<PortDomain, PortKind> = { control: 'value', event: 'value', image: 'picture', audio: 'sound', state: 'any' }
const FAMILY_KIND: Record<string, PortKind> = { TOP: 'picture', CHOP: 'value', SOP: 'mesh', POP: 'mesh', OBJ: 'mesh', MAT: 'picture' }
const SOCKET_KIND = (t: string): PortKind => /GEOMETRY/.test(t) ? 'mesh' : /VALUE|INT|FLOAT|BOOLEAN|VECTOR|RGBA|ROTATION|MATRIX/.test(t) ? 'value' : 'any'
const numeric = (v: unknown) => (typeof v === 'number' && Number.isFinite(v)) || typeof v === 'boolean'
const parentOf = (path: string) => { const i = path.lastIndexOf('/'); return i > 0 ? path.slice(0, i) : '/' }
const extOf = (src: 'td' | 'max' | 'blender' | 'live', i: OneGraphInput) => (src === 'live' ? i.live : i[src]) ?? null

/** 바깥 연산자 하나 → 노드(선 포트 · CHOP 채널 · 값 포트) */
function extNode(program: ExtProgram, o: TdOp, outs = 1): OneNode {
  const wireKind = FAMILY_KIND[o.family] ?? 'any', ports: OnePort[] = []
  // EXT-EDIT-IN-01: 입구는 실제 번호까지(빈 입구 0을 건너 1에 이은 선 · Max 입구 2) — at이 없으면 예전처럼 선 수만큼
  const top = o.inputs.reduce((m, _, k) => Math.max(m, wireIn(o, k) + 1), o.inputs.length)
  const ins = program === 'td' || program === 'max' ? Math.max(top, 1) : top
  for (let i = 0; i < ins; i++) ports.push({ id: `wire:${i}`, name: `입력 ${i + 1}`, dir: 'in', kind: wireKind })
  if (o.refs.length) ports.push({ id: 'ref', name: '참조', dir: 'in', kind: 'any' })
  ports.push({ id: 'wire', name: '출력', dir: 'out', kind: wireKind })
  for (let k = 1; k < outs; k++) ports.push({ id: `wire:out:${k}`, name: `출력 ${k + 1}`, dir: 'out', kind: wireKind })
  for (const c of o.chans ?? []) ports.push({ id: `chan:${c}`, name: c, dir: 'out', kind: 'value', readable: program === 'td' })
  for (const p of o.pars) {
    if (!numeric(p.value)) continue
    ports.push({ id: `par:${p.name}`, name: p.label || p.name, dir: 'in', kind: 'value', writable: p.mode === 'constant' })
    if (program !== 'td') ports.push({ id: `val:${p.name}`, name: p.label || p.name, dir: 'out', kind: 'value', readable: true }) // TD 매개변수 읽기 길 없음(빈 곳 4)
  }
  return { id: extId(program, o.path), program, label: o.name, type: o.type || o.family, path: o.path, ports, group: parentOf(o.path), editable: false }
}

/** 앱 노드가 가리키는 바깥 노드·포트(없으면 null — MIDI·마이크는 프로그램 구조가 없음) */
function bindingOf(n: GraphNode): { program: ExtProgram; path: string; port: string; side: 'read' | 'write'; role: NonNullable<OneNode['role']>; via: string } | null {
  const b = n.external
  if (!b || b.program === 'midi' || b.program === 'mic' || b.program === 'pd') return null // Pd 원천은 5절(Pd 상자 뒤)에서 묶음
  const program: ExtProgram = b.program === 'td' || b.program === 'td-par' ? 'td' : b.program === 'ableton' ? 'live' : b.program
  if (isMeshWrite(n)) return { program, path: b.path, port: `par:${'par' in b ? b.par : ''}`, side: 'write', role: 'write', via: program === 'max' ? 'maxSend' : 'mesh' }
  const readPort = b.program === 'td' ? `chan:${b.chan}` : `val:${b.par}`
  if (isMeshRead(n)) return { program, path: b.path, port: readPort, side: 'read', role: 'read', via: b.program === 'td' && b.path === TD_BACK_PATH ? 'tdBack' : 'mesh' }
  if (n.kind === 'external' && b.program === 'td') return { program, path: b.path, port: readPort, side: 'read', role: 'route-end', via: 'route' }
  if (n.kind === 'external' && b.program === 'blender') return { program, path: b.path, port: `par:${b.par}`, side: 'write', role: 'route-end', via: 'route' }
  if (n.kind === 'source') return { program, path: b.path, port: readPort, side: 'read', role: 'source', via: 'mesh' }
  return null
}

/** D1 실행 글 판 2(`__pdx 1;` … `__pdx 0;` — .pd 레코드 그대로): 맨 위 캔버스만 레코드 읽개로(하위 패치 안 상자는 번호에 들지 않음) */
const pdxRoot = (patch: string) => { const d = parsePd(`#N canvas 0 0 10 10 12;\n${patch.replace(/^__pdx [01];\n?/gm, '')}`); return { nodes: d.nodes.filter((n) => n.canvasId === '').sort((a, b) => a.index - b.index), edges: d.edges.filter((e) => e.canvasId === '') } }
const isPdx = (patch: string) => patch.startsWith('__pdx 1;')
/** Pd 패치 글 → 상자 목록(글 차례 = Pd 번호) */
export function pdObjects(patch: string): { i: number; head: string; text: string }[] {
  if (isPdx(patch)) return pdxRoot(patch).nodes.map((n) => ({ i: n.index, head: n.head === 'array' ? 'obj' : n.head, text: n.text }))
  const out: { i: number; head: string; text: string }[] = []
  for (const st of fudiStatements(patch)) {
    const w = st.split(/\s+/), head = w[0]!
    if (head === '__send') continue // D1 실행 글의 하위 패치 안 문장 — 맨 위 번호에 들지 않음(계층은 pd-record.ts · Pd 구조 칸)
    if (head === 'connect' || head === 'disconnect' || head === 'clear' || head === 'coords' || head === 'array') continue
    out.push({ i: out.length, head, text: w.slice(3).join(' ') })
  }
  return out
}
export function pdConnects(patch: string): [number, number, number, number][] {
  if (isPdx(patch)) return pdxRoot(patch).edges.map((e) => [Number(e.from), e.outlet, Number(e.to), e.inlet])
  return fudiStatements(patch).map((s) => s.split(/\s+/)).filter((w) => w[0] === 'connect' && w.length === 5).map((w) => w.slice(1).map(Number) as [number, number, number, number])
}
/** [r 이름] / [receive 이름]이면 그 이름 */
export const pdReceiveName = (o: { head: string; text: string }) => { const m = o.head === 'obj' ? /^(?:r|receive)\s+(\S+)/.exec(o.text) : null; return m ? m[1]! : null }
const PD_KNOWN: Record<string, [number, number]> = { r: [0, 1], receive: [0, 1], s: [1, 0], send: [1, 0], 'dac~': [2, 0], 'adc~': [0, 2], 'r~': [0, 1], 's~': [1, 0] }

/** 하나로 합친 구조 그래프 */
export function buildOneGraph(input: OneGraphInput): OneGraph {
  const { project } = input, c = project.composition
  const nodes = new Map<string, OneNode>(), edges: OneEdge[] = [], flows: OneFlow[] = [], missing: OneGraph['missing'] = []
  const add = (n: OneNode) => { if (!nodes.has(n.id)) nodes.set(n.id, n); return nodes.get(n.id)! }
  const port = (nodeId: string, p: OnePort) => { const n = nodes.get(nodeId); if (n && !n.ports.some((q) => q.id === p.id)) n.ports.push(p) }
  const programOfNode = (id: string) => nodes.get(id)?.program
  const edge = (e: Omit<OneEdge, 'program'> & { program?: OneEdge['program'] }) => {
    const a = programOfNode(e.from.node), b = programOfNode(e.to.node)
    edges.push({ ...e, program: e.program ?? (a && a === b ? a : 'cross') })
  }

  // 1. 바깥 프로그램 구조
  for (const p of EXT_PROGRAMS) {
    const s = extOf(p, input)
    if (!s) { missing.push({ program: p, why: `${PROGRAM_NAME[p]} 구조를 아직 못 받았어요` }); continue }
    const outs = new Map<string, number>() // 원천마다 쓰인 출구 수(at)
    for (const o of s.ops) o.inputs.forEach((src, k) => outs.set(src, Math.max(outs.get(src) ?? 1, wireOut(o, k) + 1)))
    for (const o of s.ops) add(extNode(p, o, outs.get(o.path)))
    for (const o of s.ops) {
      o.inputs.forEach((src, i) => { const out = wireOut(o, i); if (nodes.has(extId(p, src))) edge({ id: `${p}-wire:${o.path}:${i}`, from: { node: extId(p, src), port: out ? `wire:out:${out}` : 'wire' }, to: { node: extId(p, o.path), port: `wire:${wireIn(o, i)}` }, via: 'internal', editable: false, why: NO_WIRE_EDIT[p], kind: 'wire' }) })
      for (const r of o.refs) if (nodes.has(extId(p, r)) && r !== o.path) edge({ id: `${p}-ref:${r}>${o.path}`, from: { node: extId(p, r), port: 'wire' }, to: { node: extId(p, o.path), port: 'ref' }, via: 'internal', editable: false, why: NO_WIRE_EDIT[p], kind: 'ref' })
    }
  }
  const ghost = (p: ExtProgram, path: string, pt: OnePort) => {
    const id = extId(p, path)
    if (!nodes.has(id)) add({ id, program: p, label: path.split('/').pop() || path, type: '(구조에 없음)', path, ports: [], group: parentOf(path), editable: false, ghost: true })
    port(id, pt)
    return id
  }

  // 2. TD가 보내는 값(/cw/td) — 이름마다 출력
  const backNames = new Set(input.tdBackNames ?? [])
  for (const id of c.nodeOrder) { const b = c.nodes[id]?.external; if (b?.program === 'td' && b.path === TD_BACK_PATH) backNames.add(b.chan) }
  for (const t of project.music?.tracks ?? []) if (t.pd) for (const nm of pdTdNames(t.pd.patch)) backNames.add(nm)
  if (backNames.size) add({ id: TD_BACK_NODE, program: 'td', label: 'TD가 계산해 보내는 값', type: 'OSC /cw/td', path: TD_BACK_PATH, group: '/cw', editable: false, role: 'pseudo',
    ports: [...backNames].map((nm) => ({ id: `chan:${nm}`, name: nm, dir: 'out' as const, kind: 'value' as const, readable: true })) })

  // 3. 앱(작품) 노드와 선
  for (const id of c.nodeOrder) {
    const n = c.nodes[id]!, bind = bindingOf(n)
    const ports: OnePort[] = n.ports.map((p) => ({ id: p.id, name: p.label, dir: p.direction, kind: DOMAIN_KIND[p.domain] }))
    if (n.external?.program === 'pd') ports.push({ id: EXT_PORT, name: 'Pd에서', dir: 'in', kind: 'value', synthetic: true })
    if (bind) ports.push({ id: EXT_PORT, name: bind.side === 'read' ? '바깥에서' : '바깥으로', dir: bind.side === 'read' ? 'in' : 'out', kind: 'value', synthetic: true })
    add({ id: appId(id), program: isBlendNode(n) ? 'blender' : 'app', label: n.label, type: n.kind, path: id, ports, editable: true, ...(isBlendNode(n) ? { group: '내장 Blender' } : {}), ...(bind ? { role: bind.role } : n.external?.program === 'pd' ? { role: n.kind === 'external' ? 'route-end' as const : isMeshRead(n) ? 'read' as const : 'source' as const } : {}) })
  }
  for (const eid of c.edgeOrder) {
    const e = c.edges[eid]!
    edge({ id: `app-edge:${eid}`, from: { node: appId(e.source.nodeId), port: e.source.portId }, to: { node: appId(e.target.nodeId), port: e.target.portId }, via: 'internal', editable: true, kind: 'value', ...(programOfNode(appId(e.source.nodeId)) !== programOfNode(appId(e.target.nodeId)) ? {} : { program: 'app' as const }) })
  }
  // 앱 노드 ↔ 바깥 값 묶음(그물 받기·보내기 · TD→Blender 잇기 끝 · TD 되돌림 · Live 입력)
  for (const id of c.nodeOrder) {
    const n = c.nodes[id]!, bind = bindingOf(n)
    if (!bind) continue
    const s = extOf(bind.program, input)
    const isBack = bind.program === 'td' && bind.path === TD_BACK_PATH
    const extNodeId = isBack ? TD_BACK_NODE : extId(bind.program, bind.path)
    const found = nodes.get(extNodeId)?.ports.find((q) => q.id === bind.port)
    const name = bind.port.slice(bind.port.indexOf(':') + 1)
    const target = found ? extNodeId : ghost(bind.program, bind.path, { id: bind.port, name, dir: bind.side === 'read' ? 'out' : 'in', kind: 'value', ...(bind.side === 'read' ? { readable: true } : { writable: true }) })
    const ext: End = { node: target, port: bind.port }, mine: End = { node: appId(id), port: EXT_PORT }
    nodes.get(appId(id))!.binds = ext
    const why = !s && !isBack ? `${PROGRAM_NAME[bind.program]} 구조를 아직 못 받아 대상을 대조하지 못했어요` : !found && !isBack ? '지금 구조에 이 대상이 없어요(옮겨졌거나 지워짐) — 고쳐 잇기로 다시 고르세요' : undefined
    edge({ id: `bind:${id}`, from: bind.side === 'read' ? ext : mine, to: bind.side === 'read' ? mine : ext, via: bind.via, editable: true, kind: 'bind', program: 'cross', ...(why ? { why } : {}) })
  }

  // 4. 내장 Blender GN·재질 그룹
  for (const [sceneId, groups] of Object.entries(input.blendGroups ?? {})) {
    for (const { ref, group } of groups) {
      const ro = group.name !== ref.group // 안쪽 그룹은 읽기만(GN-NODES-01)
      for (const g of group.nodes) {
        const ports: OnePort[] = [...g.inputs.filter((x) => !x.off).map((x) => ({ id: `in:${x.index}`, name: x.name, dir: 'in' as const, kind: SOCKET_KIND(x.type) })), ...g.outputs.filter((x) => !x.off).map((x) => ({ id: `out:${x.index}`, name: x.name, dir: 'out' as const, kind: SOCKET_KIND(x.type) }))]
        add({ id: gnNodeId(sceneId, { ...ref, group: group.name }, g.name), program: 'blender', label: g.label || g.name, type: g.type, path: `${refKey({ ...ref, group: group.name })}/${g.name}`, ports, group: `${ref.object} › ${ref.modifier || ref.material || ''} › ${group.name}`, editable: !ro })
      }
      for (const l of group.links) {
        const r = { ...ref, group: group.name }
        edge({ id: `gn:${sceneId}:${refKey(r)}:${l.from.node}.${l.from.index}>${l.to.node}.${l.to.index}`, from: { node: gnNodeId(sceneId, r, l.from.node), port: `out:${l.from.index}` }, to: { node: gnNodeId(sceneId, r, l.to.node), port: `in:${l.to.index}` }, via: 'internal', editable: !ro, kind: 'wire', ...(ro ? { why: '안쪽 그룹은 읽기만이에요(GN-NODES-01) — 그 그룹을 쓰는 바깥 노드만 바꿀 수 있어요' } : {}) })
      }
    }
  }
  const blendScenes = c.nodeOrder.filter((id) => isBlendNode(c.nodes[id]))
  if (blendScenes.length && !Object.keys(input.blendGroups ?? {}).length) missing.push({ program: 'blender', why: '내장 Blender 장면의 GN 노드는 사이드카가 읽어 준 뒤에 보여요' })

  // 5. 음악 트랙(앱) · Pd 상자
  const tracks = project.music?.tracks ?? []
  for (const t of tracks) add({ id: trackNodeId(t.id), program: 'app', label: `트랙 ${t.name}`, type: 'music-track', path: t.id, ports: [{ id: 'beat', name: '박', dir: 'out', kind: 'value' }], group: '음악', editable: true, role: 'pseudo' })
  for (const t of tracks) {
    if (!t.pd) continue
    const objs = pdObjects(t.pd.patch), conns = pdConnects(t.pd.patch), real = input.pdGraphs?.[t.id]
    for (const o of objs) {
      const known = real?.objects.find((x) => x.i === o.i), first = o.text.split(/\s+/)[0] ?? ''
      let nIn = known?.in ?? PD_KNOWN[first]?.[0] ?? 1, nOut = known?.out ?? PD_KNOWN[first]?.[1] ?? 1
      if (!known) for (const [a, oo, b, ii] of conns) { if (a === o.i) nOut = Math.max(nOut, oo + 1); if (b === o.i) nIn = Math.max(nIn, ii + 1) }
      if (o.head === 'text') { nIn = 0; nOut = 0 }
      const kind: PortKind = /~/.test(first) ? 'sound' : 'value'
      const ports: OnePort[] = []
      for (let k = 0; k < nIn; k++) ports.push({ id: `in:${k}`, name: `입구 ${k}`, dir: 'in', kind })
      for (let k = 0; k < nOut; k++) ports.push({ id: `out:${k}`, name: `출구 ${k}`, dir: 'out', kind })
      if (pdReceiveName(o)) ports.push({ id: NAME_PORT, name: `이름 ${pdReceiveName(o)}`, dir: 'in', kind: 'value', synthetic: true })
      if (pdSendName(o)) ports.push({ id: PD_SEND_PORT, name: `값 ${pdSendName(o)!.slice(PD_OUT_PREFIX.length)}`, dir: 'out', kind: 'value', readable: true, synthetic: true })
      add({ id: pdNodeId(t.id, o.i), program: 'pd', label: `${o.head === 'obj' ? '' : `${o.head} `}${o.text}`.trim() || o.head, type: `${o.head}${known ? '' : ' (입출구 추정)'}`, path: `${t.id}/${o.i}`, ports, group: `Pd · ${t.name}`, editable: true })
    }
    for (const [a, o, b, i] of conns) {
      edge({ id: `pd:${t.id}:${a}.${o}>${b}.${i}`, from: { node: pdNodeId(t.id, a), port: `out:${o}` }, to: { node: pdNodeId(t.id, b), port: `in:${i}` }, via: 'internal', editable: true, kind: 'wire' })
    }
    addPdHierarchy(t, (i) => pdNodeId(t.id, i), add, edge, port) // RUE P2: 하위 패치 안 · abstraction·[clone] 정의(정본이 있는 트랙만)
    // TD 되돌림 → [r cw_td_이름](이름으로 이어짐)
    for (const o of objs) {
      const nm = pdReceiveName(o)
      if (nm?.startsWith(PD_PREFIX) && nodes.has(TD_BACK_NODE)) {
        const e: OneEdge = { id: `pdrecv:${t.id}:${o.i}`, from: { node: TD_BACK_NODE, port: `chan:${nm.slice(PD_PREFIX.length)}` }, to: { node: pdNodeId(t.id, o.i), port: NAME_PORT }, program: 'cross', via: 'pdRecv', editable: false, kind: 'name', why: `이름으로 이어져요 — Pd 상자 [r ${nm}]의 글을 고치면 바뀌어요` }
        edges.push(e); flows.push({ id: `flow:${e.id}`, from: e.from, to: e.to, via: 'pdRecv', through: [] })
      }
    }
  }

  // PD-OUT-01: 작품 노드(그물 받기 · Pd → Blender 잇기 끝)의 Pd 원천 → 그 트랙의 [s cw_out_…] 상자. 트랙·[s]가 없으면 '원천 없음' 자리(지어내지 않음)
  for (const id of c.nodeOrder) {
    const b = c.nodes[id]?.external
    if (b?.program !== 'pd') continue
    const tr = pdTrackOfPath(b.path), t = tracks.find((x) => x.id === tr)
    const box = t?.pd ? pdObjects(t.pd.patch).find((o) => pdSendName(o) === b.chan) : undefined
    let from: End
    if (box && t) from = { node: pdNodeId(t.id, box.i), port: PD_SEND_PORT }
    else {
      const gid = `pd:${tr ?? '?'}:gone:${b.chan}`
      if (!nodes.has(gid)) add({ id: gid, program: 'pd', label: `[s ${b.chan}]`, type: '(원천 없음)', path: b.path, ports: [{ id: PD_SEND_PORT, name: `값 ${b.chan.slice(PD_OUT_PREFIX.length)}`, dir: 'out', kind: 'value', readable: true, synthetic: true }], group: t ? `Pd · ${t.name}` : 'Pd(트랙 없음)', editable: false, ghost: true })
      from = { node: gid, port: PD_SEND_PORT }
    }
    nodes.get(appId(id))!.binds = from
    edge({ id: `bind:${id}`, from, to: { node: appId(id), port: EXT_PORT }, via: c.nodes[id]!.kind === 'external' ? 'route' : 'mesh', editable: true, kind: 'bind', program: 'cross', ...(box ? {} : { why: t ? `원천 없음 — 트랙 ${t.name}의 Pd 패치에 [s ${b.chan}]가 없어요(지워졌거나 이름이 바뀜)` : '원천 없음 — 그 Pd 트랙이 작품에 없어요' }) })
  }

  // 6. 내장 Blender 잇기(음악 박 → GN 입력 · 잰 3D 값 → 음악 모듈 / Pd [r 이름])
  for (const sceneId of blendScenes) {
    const n = c.nodes[sceneId]!, links = n.blend!.links
    if (!links) continue
    for (const l of links.inputs) {
      if (l.source.kind !== 'step-envelope' || !nodes.has(trackNodeId(l.source.trackId))) continue
      const exposed = n.blend!.exposed.find((x) => x.ref.object === l.ref.object && x.ref.group === l.ref.group && x.input === l.input)
      const to: End = { node: appId(sceneId), port: exposed?.param ?? `link:${l.id}` }
      if (!exposed) port(appId(sceneId), { id: to.port, name: `${l.input} (${l.ref.object})`, dir: 'in', kind: 'value', synthetic: true })
      const e: OneEdge = { id: `blink-in:${sceneId}:${l.id}`, from: { node: trackNodeId(l.source.trackId), port: 'beat' }, to, program: 'cross', via: 'blendLink', editable: true, kind: 'value' }
      edges.push(e); flows.push({ id: `flow:${e.id}`, from: e.from, to: e.to, via: 'blendLink', through: [] })
    }
    for (const l of links.outputs) {
      const from: End = { node: appId(sceneId), port: `m:${l.object}:${l.measure}` }
      port(appId(sceneId), { id: from.port, name: `${l.object} ${l.measure}`, dir: 'out', kind: 'value' })
      let to: End
      const pdTrack = tracks.find((t) => t.id === l.target.trackId)
      const recv = l.target.moduleId === PD_LINK_MODULE && pdTrack?.pd ? pdObjects(pdTrack.pd.patch).find((o) => pdReceiveName(o) === l.target.param) : undefined
      if (recv) to = { node: pdNodeId(pdTrack!.id, recv.i), port: NAME_PORT }
      else {
        if (!nodes.has(trackNodeId(l.target.trackId))) continue
        to = { node: trackNodeId(l.target.trackId), port: `mod:${l.target.moduleId}:${l.target.param}` }
        port(to.node, { id: to.port, name: `${l.target.moduleId} · ${l.target.param}`, dir: 'in', kind: 'value' })
      }
      const e: OneEdge = { id: `blink-out:${sceneId}:${l.id}`, from, to, program: 'cross', via: 'blendLink', editable: true, kind: 'value' }
      edges.push(e); flows.push({ id: `flow:${e.id}`, from, to, via: 'blendLink', through: [] })
    }
  }

  // 7. Blender 화면 → TD from_blender
  const fromBlender = input.td?.ops.find((o) => o.name === 'from_blender')
  if (fromBlender) {
    const on = (project.pictures ?? defaultPictures()).blenderToTd
    const outside = input.blender ? extId('blender', input.blender.root) : null
    const src: End | null = outside && nodes.has(outside) ? { node: outside, port: 'wire' } : blendScenes[0] ? { node: appId(blendScenes[0]), port: 'image' } : null
    if (on && src) {
      const e: OneEdge = { id: 'b2td', from: src, to: { node: extId('td', fromBlender.path), port: 'wire:0' }, program: 'cross', via: 'blenderToTd', editable: true, kind: 'picture' }
      edges.push(e); flows.push({ id: 'flow:b2td', from: e.from, to: e.to, via: 'blenderToTd', through: [] })
    }
  }

  // 8. 앱 신호 → TD /cw_probe/<채널>
  if (input.stream?.on && input.td) {
    const chs = SIGNAL_ORDER.filter((ch) => nodes.has(extId('td', `/cw_probe/${ch}`)))
    if (chs.length) {
      add({ id: STREAM_NODE, program: 'app', label: '앱 신호 내보내기', type: 'OSC /cw/*', path: '@stream', ports: chs.map((ch) => ({ id: `sig:${ch}`, name: ch, dir: 'out' as const, kind: 'value' as const })), group: '외부 연결', editable: false, role: 'pseudo' })
      for (const ch of chs) {
        const e: OneEdge = { id: `stream:${ch}`, from: { node: STREAM_NODE, port: `sig:${ch}` }, to: { node: extId('td', `/cw_probe/${ch}`), port: 'wire:0' }, program: 'cross', via: 'stream', editable: false, kind: 'value', why: '앱 신호 채널은 고정 8개이고 외부 연결 판에서 켜고 꺼요(작품 밖 설정)' }
        edges.push(e); flows.push({ id: `flow:${e.id}`, from: e.from, to: e.to, via: 'stream', through: [] })
      }
    }
  }

  // 9. 프로그램 → 프로그램 길(앱 노드를 거쳐) — 보내기 쪽 묶음마다 거슬러 받기 쪽 묶음을 찾음
  const bound = new Map<string, { end: End; via: string; side: 'read' | 'write' }>()
  for (const e of edges) if (e.kind === 'bind') bound.set(e.from.node.startsWith('app:') && e.from.port === EXT_PORT ? e.from.node : e.to.node, { end: e.from.port === EXT_PORT ? e.to : e.from, via: e.via, side: e.from.port === EXT_PORT ? 'write' : 'read' })
  const into = new Map<string, string[]>()
  for (const eid of c.edgeOrder) { const e = c.edges[eid]!; const k = appId(e.target.nodeId); into.set(k, [...(into.get(k) ?? []), appId(e.source.nodeId)]) }
  for (const [w, wb] of bound) {
    if (wb.side !== 'write') continue
    const seen = new Set<string>([w]), queue: { at: string; path: string[] }[] = [{ at: w, path: [w] }]
    while (queue.length) {
      const { at, path } = queue.shift()!
      for (const s of into.get(at) ?? []) {
        if (seen.has(s)) continue
        seen.add(s)
        const rb = bound.get(s), next = [...path, s]
        if (rb?.side === 'read') flows.push({ id: `flow:${s}>${w}`, from: rb.end, to: wb.end, via: wb.via === 'route' && rb.via === 'route' ? 'route' : wb.via === 'maxSend' ? 'maxSend' : rb.via === 'tdBack' ? 'tdBack' : 'mesh', through: next.reverse() })
        else queue.push({ at: s, path: next })
      }
    }
  }
  return { nodes: [...nodes.values()], edges, flows, missing }
}

/** 프로그램 하나만(따로 보기) — 그 프로그램 노드와 그 사이 선, 그리고 바깥과 이어진 선의 끝은 남김 */
export function onlyProgram(g: OneGraph, p: Program): OneGraph {
  const keep = new Set(g.nodes.filter((n) => n.program === p).map((n) => n.id))
  return { nodes: g.nodes.filter((n) => keep.has(n.id)), edges: g.edges.filter((e) => keep.has(e.from.node) && keep.has(e.to.node)), flows: g.flows.filter((f) => keep.has(f.from.node) && keep.has(f.to.node)), missing: g.missing.filter((m) => m.program === p) }
}
export const findPort = (g: OneGraph, e: End): { node: OneNode; port: OnePort } | null => {
  const node = g.nodes.find((n) => n.id === e.node), port = node?.ports.find((q) => q.id === e.port)
  return node && port ? { node, port } : null
}
