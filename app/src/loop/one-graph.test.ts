/**
 * ONE-GRAPH-01: 하나로 합친 구조 그래프 + 편집. 등급: unit(가짜 구조 — loop/mesh.test.ts와 같은 모양의 TD·Max·Blender·Live 스냅숏).
 * 확인하는 뜻: 네 프로그램·앱·Pd·내장 GN이 한 그래프에 · 프로그램 사이 선 = 지금 있는 길(via)만 · 길이 없는 잇기는 이유와 함께 거절 ·
 * 편집마다 기존 명령으로 문서 편집기 한 번 = 실행 취소 한 칸(되돌리면 문서가 바이트까지 같음) · 바깥 구조 선은 편집 불가(이유).
 */
import { describe, expect, it } from 'vitest'
import { buildOneGraph, onlyProgram, type OneGraph, type OneGraphInput } from './one-graph.ts'
import { canConnect, planOneEdit, type OneEdit } from './one-graph-edit.ts'
import { meshChoice, meshOps } from './mesh.ts'
import { createSeedProject } from '../model/seed.ts'
import { createDocumentStore, type DocumentStore } from '../model/history.ts'
import { serializeProject } from '../model/session.ts'
import { linksOf } from '../model/links.ts'
import { addTrack } from '../model/music-edit.ts'
import { blendSceneNode, type BlendAsset, type GnRef } from '../model/blend.ts'
import type { Project } from '../model/types.ts'
import type { TdOp, TdStructure } from './td-structure.ts'
import type { GnGroup } from './blend-sidecar.ts'

const op = (o: Partial<TdOp> & Pick<TdOp, 'path' | 'name' | 'family'>): TdOp => ({ type: 'x', x: 0, y: 0, inputs: [], refs: [], pars: [], ...o })
const par = (name: string, label: string, value: number, mode: 'constant' | 'expression' = 'constant') => ({ name, label, value, mode })
const td: TdStructure = { v: 1, root: '/cw_probe/out_picture', ops: [
  op({ path: '/cw_probe/motion', name: 'motion', family: 'CHOP', chans: ['motion'], pars: [par('const0value', 'Value', 1)] }),
  op({ path: '/cw_probe/spin', name: 'spin', family: 'CHOP', chans: ['motion'], inputs: ['/cw_probe/motion'], pars: [par('rate', 'Rate', 2, 'expression')] }),
  op({ path: '/cw_probe/from_blender', name: 'from_blender', family: 'TOP' }),
  op({ path: '/cw_probe/out_picture', name: 'out_picture', family: 'TOP', inputs: ['/cw_probe/from_blender'] }),
] }
const max: TdStructure = { v: 1, root: '/max', ops: [
  op({ path: '/max/rule_in', name: 'flonum', family: 'BOX', pars: [par('value', '값', 0)] }),
  op({ path: '/max/o16', name: 'scale 0. 1. 48. 84.', family: 'BOX', inputs: ['/max/rule_in'] }),
  op({ path: '/max/o17', name: 'mtof', family: 'BOX', inputs: ['/max/o16'] }),
  op({ path: '/max/freq', name: 'flonum', family: 'BOX', inputs: ['/max/o17'], pars: [par('value', '값', 220)] }),
] }
const blender: TdStructure = { v: 1, root: '/CW_Probe', ops: [op({ path: '/CW_Probe', name: 'CW_Probe', family: 'OBJ', pars: [par('rotation_euler_z', 'Rotation Z', 0), { name: 'scale_x', label: 'Scale X', value: 1, mode: 'constant', range: [0, 3] }] })] }
const live: TdStructure = { v: 1, root: '/live', ops: [op({ path: '/live/r0/d0', name: 'Reverb', family: 'DEVICE', pars: [par('p1', 'Predelay', 0.3), par('p2', 'Decay', 0.5)] })] }

const ser = (s: DocumentStore) => serializeProject(s.getSnapshot().document)
function apply(store: DocumentStore, input: Omit<OneGraphInput, 'project'>, e: OneEdit) {
  const full = { ...input, project: store.getSnapshot().document }
  const g = buildOneGraph(full), r = planOneEdit(g, e, full)
  if (!r.ok) throw new Error(r.why)
  const d = store.dispatch({ id: `og-${Math.random()}`, label: r.note, origin: 'user', ops: r.ops })
  if (!d.ok) throw new Error(d.error.message)
  return { note: r.note, graph: () => buildOneGraph({ ...input, project: store.getSnapshot().document }) }
}
/** 편집 한 번 → 실행 취소 한 번이면 바이트까지 원래대로 */
function undoOnce(store: DocumentStore, before: string) { store.undo(); expect(ser(store)).toBe(before) }
const base = () => createSeedProject()
const ext = { td, max, blender, live }
const edgeOf = (g: OneGraph, f: (e: OneGraph['edges'][number]) => boolean) => { const e = g.edges.find(f); if (!e) throw new Error('no edge'); return e }

describe('ONE-GRAPH-01 하나로 합친 구조', () => {
  it('짓기: 네 프로그램 + 앱이 한 그래프 · 바깥 선은 보이되 편집 불가(이유) · 구조 없는 프로그램은 missing · 따로 보기', () => {
    const g = buildOneGraph({ project: base(), td, max, blender: null, live })
    expect(g.nodes.some((n) => n.id === 'td:/cw_probe/spin' && n.ports.some((p) => p.id === 'chan:motion' && p.readable))).toBe(true)
    expect(g.nodes.find((n) => n.id === 'td:/cw_probe/spin')!.ports.find((p) => p.id === 'par:rate')!.writable).toBe(false) // 식은 안 덮음
    expect(g.nodes.find((n) => n.id === 'max:/max/freq')!.ports.map((p) => p.id)).toEqual(expect.arrayContaining(['par:value', 'val:value']))
    const wire = edgeOf(g, (e) => e.id === 'td-wire:/cw_probe/spin:0')
    expect(wire).toMatchObject({ program: 'td', via: 'internal', editable: false })
    expect(wire.why).toMatch(/TD-WRITE/)
    expect(g.edges.filter((e) => e.program === 'max').length).toBe(3)
    expect(g.missing).toEqual([{ program: 'blender', why: expect.stringContaining('Blender') }])
    expect(g.nodes.some((n) => n.program === 'app')).toBe(true)
    const only = onlyProgram(g, 'max')
    expect(only.nodes.every((n) => n.program === 'max')).toBe(true)
    expect(only.edges.length).toBe(3)
  })

  it('네 프로그램 그물(MESH-01)이 묶음 선 + 프로그램 → 프로그램 길(flows)로 보임', () => {
    const p = base(), store = createDocumentStore(p)
    const r = store.dispatch({ id: 'mesh', label: '그물', origin: 'user', ops: meshOps(p, meshChoice({ td, max, blender, ableton: live }), 't1').ops })
    expect(r.ok).toBe(true)
    const g = buildOneGraph({ project: store.getSnapshot().document, ...ext })
    const binds = g.edges.filter((e) => e.kind === 'bind')
    expect(binds.length).toBe(7) // 받기 4(live·td·max·blender) + 보내기 3(td·max·blender)
    expect(binds.find((e) => e.to.node === 'max:/max/rule_in')?.via).toBe('maxSend')
    expect(binds.every((e) => !e.why)).toBe(true)
    const pairs = g.flows.map((f) => `${f.from.node}>${f.to.node}`)
    expect(pairs).toEqual(expect.arrayContaining(['live:/live/r0/d0>td:/cw_probe/motion', 'td:/cw_probe/spin>max:/max/rule_in', 'max:/max/freq>blender:/CW_Probe', 'blender:/CW_Probe>td:/cw_probe/motion']))
    expect(g.flows.find((f) => f.to.node === 'blender:/CW_Probe')!.through.length).toBe(3) // 받기 → 법칙 → 보내기
  })

  it('canConnect: 길이 있는 것만 · 없는 것은 이유', () => {
    const g = buildOneGraph({ project: base(), ...ext })
    expect(canConnect(g, { node: 'td:/cw_probe/spin', port: 'chan:motion' }, { node: 'blender:/CW_Probe', port: 'par:scale_x' })).toEqual({ ok: true, via: 'route' })
    expect(canConnect(g, { node: 'blender:/CW_Probe', port: 'val:rotation_euler_z' }, { node: 'td:/cw_probe/motion', port: 'par:const0value' })).toEqual({ ok: true, via: 'mesh' })
    expect(canConnect(g, { node: 'blender:/CW_Probe', port: 'val:scale_x' }, { node: 'max:/max/rule_in', port: 'par:value' })).toEqual({ ok: true, via: 'maxSend' })
    expect(canConnect(g, { node: 'max:/max/freq', port: 'val:value' }, { node: 'live:/live/r0/d0', port: 'par:p2' })).toMatchObject({ ok: true, via: 'mesh', why: expect.stringMatching(/LIVE-HANG/) })
    expect(canConnect(g, { node: 'blender:/CW_Probe', port: 'wire' }, { node: 'td:/cw_probe/from_blender', port: 'wire:0' })).toEqual({ ok: true, via: 'blenderToTd' })
    const no = (a: [string, string], b: [string, string]) => { const r = canConnect(g, { node: a[0], port: a[1] }, { node: b[0], port: b[1] }); expect(r.ok).toBe(false); return r.why! }
    expect(no(['td:/cw_probe/motion', 'wire'], ['td:/cw_probe/out_picture', 'wire:0'])).toMatch(/TD-WRITE/)
    expect(no(['max:/max/o16', 'wire'], ['max:/max/freq', 'wire:0'])).toMatch(/Max 패치 선/)
    expect(no(['td:/cw_probe/out_picture', 'wire'], ['blender:/CW_Probe', 'par:scale_x'])).toMatch(/Blender 화면 → TD 하나뿐/)
    expect(no(['td:/cw_probe/spin', 'chan:motion'], ['td:/cw_probe/spin', 'par:rate'])).toMatch(/같은 노드|덮어쓰지/)
    expect(no(['td:/cw_probe/motion', 'chan:motion'], ['td:/cw_probe/spin', 'par:rate'])).toMatch(/덮어쓰지/)
    expect(no(['blender:/CW_Probe', 'par:scale_x'], ['max:/max/rule_in', 'par:value'])).toMatch(/출력에서 입력/)
  })

  it('잇기 · 끊기 · 고쳐 잇기 — TD 채널 → 바깥 Blender 값(route): link.route.* · 각각 실행 취소 한 칸', () => {
    const store = createDocumentStore(base()), input = ext, before = ser(store)
    const a = apply(store, input, { type: 'connect', from: { node: 'td:/cw_probe/spin', port: 'chan:motion' }, to: { node: 'blender:/CW_Probe', port: 'par:scale_x' } })
    const routes = linksOf(store.getSnapshot().document).routes
    expect(routes).toHaveLength(1)
    expect(routes[0]).toMatchObject({ from: { path: '/cw_probe/spin', chan: 'motion' }, to: { path: '/CW_Probe', par: 'scale_x' }, outMin: 0, outMax: 3, on: true })
    let g = a.graph()
    expect(g.flows.find((f) => f.via === 'route')).toMatchObject({ from: { node: 'td:/cw_probe/spin' }, to: { node: 'blender:/CW_Probe', port: 'par:scale_x' } })
    // 고쳐 잇기: Blender 쪽 끝을 다른 값으로
    const bl = edgeOf(g, (e) => e.kind === 'bind' && e.to.node === 'blender:/CW_Probe')
    const mid = ser(store)
    apply(store, input, { type: 'retarget', edge: bl.id, end: 'to', to: { node: 'blender:/CW_Probe', port: 'par:rotation_euler_z' } })
    expect(linksOf(store.getSnapshot().document).routes.map((r) => [r.id, r.to.par])).toEqual([[routes[0]!.id, 'rotation_euler_z']]) // 같은 잇기(설정·id 그대로)
    undoOnce(store, mid)
    g = buildOneGraph({ ...input, project: store.getSnapshot().document })
    apply(store, input, { type: 'disconnect', edge: edgeOf(g, (e) => e.kind === 'bind' && e.from.node === 'td:/cw_probe/spin').id })
    expect(linksOf(store.getSnapshot().document).routes).toHaveLength(0)
    expect(store.getSnapshot().document.composition.nodeOrder).toEqual(JSON.parse(before).composition.nodeOrder) // 잇기 끝 노드도 같이 사라짐
    undoOnce(store, mid); store.undo(); expect(ser(store)).toBe(before)
  })

  it('그물: Max 값 → Blender 값(받기+보내기) · 앱 → Max(보내기) · TD 되돌림 → 앱(받기) · 고쳐 잇기(같은 노드 id) · 끊기', () => {
    const store = createDocumentStore(base()), input = { ...ext, tdBackNames: ['bright'] }, before = ser(store)
    apply(store, input, { type: 'connect', from: { node: 'max:/max/freq', port: 'val:value' }, to: { node: 'blender:/CW_Probe', port: 'par:rotation_euler_z' } })
    let g = buildOneGraph({ ...input, project: store.getSnapshot().document })
    const flow = g.flows.find((f) => f.from.node === 'max:/max/freq' && f.to.node === 'blender:/CW_Probe')
    expect(flow?.via).toBe('mesh')
    const doc = store.getSnapshot().document
    const read = doc.composition.nodeOrder.map((id) => doc.composition.nodes[id]!).find((n) => n.external?.program === 'max')!
    expect(read.params.find((q) => q.id === 'hi')!.base).toBe(440) // 지금 값 둘레(범위 선언이 없을 때)
    expect(read.external).toMatchObject({ program: 'max', path: '/max/freq', par: 'value', expect: { family: 'BOX', valueType: 'number' } })
    // 고쳐 잇기: 받는 쪽을 Live 노브로 — 같은 노드 id · 앱 쪽 선 그대로
    const mid = ser(store), bind = edgeOf(g, (e) => e.kind === 'bind' && e.from.node === 'max:/max/freq')
    apply(store, input, { type: 'retarget', edge: bind.id, end: 'from', to: { node: 'live:/live/r0/d0', port: 'val:p1' } })
    const after = store.getSnapshot().document
    expect(after.composition.nodes[read.id]!.external).toMatchObject({ program: 'ableton', path: '/live/r0/d0', par: 'p1' })
    expect(after.composition.edgeOrder.length).toBe(JSON.parse(mid).composition.edgeOrder.length)
    undoOnce(store, mid)
    // TD 되돌림 값 → 앱 노드 입력(받기 노드 · tdBack)
    const p = store.getSnapshot().document, target = p.composition.nodeOrder.map((id) => p.composition.nodes[id]!).find((n) => n.ports.some((q) => q.direction === 'in' && q.domain === 'control') && !n.external)!
    const tin = target.ports.find((q) => q.direction === 'in' && q.domain === 'control')!
    g = buildOneGraph({ ...input, project: p })
    expect(canConnect(g, { node: 'td:/cw/td', port: 'chan:bright' }, { node: `app:${target.id}`, port: tin.id }).via).toBe('tdBack')
    const m2 = ser(store)
    apply(store, input, { type: 'connect', from: { node: 'td:/cw/td', port: 'chan:bright' }, to: { node: `app:${target.id}`, port: tin.id } })
    g = buildOneGraph({ ...input, project: store.getSnapshot().document })
    expect(g.edges.find((e) => e.via === 'tdBack' && e.kind === 'bind')).toBeTruthy()
    undoOnce(store, m2)
    // 끊기 = 받기 노드 지우기
    g = buildOneGraph({ ...input, project: store.getSnapshot().document })
    apply(store, input, { type: 'disconnect', edge: edgeOf(g, (e) => e.kind === 'bind' && e.to.node === 'blender:/CW_Probe').id })
    expect(buildOneGraph({ ...input, project: store.getSnapshot().document }).flows.some((f) => f.to.node === 'blender:/CW_Probe')).toBe(false)
    store.undo(); undoOnce(store, before)
  })

  it('앱 선(internal) 끊기 · 고쳐 잇기 · 앱 → Max 보내기(maxSend)', () => {
    const store = createDocumentStore(base()), before = ser(store)
    const p = store.getSnapshot().document, c = p.composition
    const e0 = c.edges[c.edgeOrder[0]!]!
    let g = buildOneGraph({ project: p, ...ext })
    expect(planOneEdit(g, { type: 'retarget', edge: `app-edge:${e0.id}`, end: 'from', to: { node: `app:${e0.source.nodeId}`, port: e0.source.portId } }, { project: p, ...ext })).toEqual({ ok: false, why: '같은 자리예요' })
    apply(store, ext, { type: 'disconnect', edge: `app-edge:${e0.id}` })
    expect(store.getSnapshot().document.composition.edges[e0.id]).toBeUndefined()
    undoOnce(store, before)
    // 앱 출력(control) → Max 숫자 상자
    const src = c.nodeOrder.map((id) => c.nodes[id]!).find((n) => n.ports.some((q) => q.direction === 'out' && q.domain === 'control'))!
    const out = src.ports.find((q) => q.direction === 'out' && q.domain === 'control')!
    apply(store, ext, { type: 'connect', from: { node: `app:${src.id}`, port: out.id }, to: { node: 'max:/max/rule_in', port: 'par:value' } })
    g = buildOneGraph({ project: store.getSnapshot().document, ...ext })
    const w = edgeOf(g, (e) => e.kind === 'bind' && e.to.node === 'max:/max/rule_in')
    expect(w.via).toBe('maxSend')
    expect(g.nodes.find((n) => n.id === w.from.node)!.role).toBe('write')
    undoOnce(store, before)
  })

  it('Blender 화면 → TD from_blender: 끊기 = 끄기 · 잇기 = 켜기(그 한 쌍만) · 고쳐 잇기는 거절', () => {
    const store = createDocumentStore(base()), before = ser(store)
    let g = buildOneGraph({ project: store.getSnapshot().document, ...ext })
    expect(edgeOf(g, (e) => e.id === 'b2td')).toMatchObject({ via: 'blenderToTd', kind: 'picture', editable: true })
    expect(planOneEdit(g, { type: 'retarget', edge: 'b2td', end: 'to', to: { node: 'td:/cw_probe/out_picture', port: 'wire:0' } }, { project: store.getSnapshot().document, ...ext }).ok).toBe(false)
    apply(store, ext, { type: 'disconnect', edge: 'b2td' })
    expect(store.getSnapshot().document.pictures?.blenderToTd).toBe(false)
    g = buildOneGraph({ project: store.getSnapshot().document, ...ext })
    expect(g.edges.some((e) => e.id === 'b2td')).toBe(false)
    const mid = ser(store)
    apply(store, ext, { type: 'connect', from: { node: 'blender:/CW_Probe', port: 'wire' }, to: { node: 'td:/cw_probe/from_blender', port: 'wire:0' } })
    expect(store.getSnapshot().document.pictures?.blenderToTd).toBe(true)
    undoOnce(store, mid); undoOnce(store, before)
  })

  it('바깥 구조 선은 끊기·고쳐 잇기 모두 거절(이유) — 작품 그대로', () => {
    const p = base(), g = buildOneGraph({ project: p, ...ext })
    const r = planOneEdit(g, { type: 'disconnect', edge: 'max-wire:/max/freq:0' }, { project: p, ...ext })
    expect(r).toEqual({ ok: false, why: expect.stringMatching(/Max 패치 선/) })
  })
})

const ref: GnRef = { object: 'Tree', modifier: 'GeometryNodes', group: 'Branch' }
const asset: BlendAsset = { copy: 'blend/tree-1234.blend', source: { name: 'tree.blend', sha256: 'a'.repeat(64) }, blenderVersion: '4.2.3' }
const sk = (name: string, index: number, dir: 'in' | 'out', type: string) => ({ name, index, dir, type, linked: false, editable: true })
const group: GnGroup = { name: 'Branch', interface: [], nodes: [
  { name: 'Grid', type: 'GeometryNodeMeshGrid', label: '', location: [0, 0], inputs: [sk('Size X', 0, 'in', 'VALUE')], outputs: [sk('Mesh', 0, 'out', 'GEOMETRY')] },
  { name: 'Set Position', type: 'GeometryNodeSetPosition', label: '', location: [200, 0], inputs: [sk('Geometry', 0, 'in', 'GEOMETRY'), sk('Offset', 3, 'in', 'VECTOR')], outputs: [sk('Geometry', 0, 'out', 'GEOMETRY')] },
  { name: 'Group Output', type: 'NodeGroupOutput', label: '', location: [400, 0], inputs: [sk('Geometry', 0, 'in', 'GEOMETRY')], outputs: [] },
], links: [{ from: { node: 'Grid', socket: 'Mesh', dir: 'out', index: 0 }, to: { node: 'Set Position', socket: 'Geometry', dir: 'in', index: 0 } }] }

/** 작품: 내장 Blender 장면 + Pd 트랙 하나([r cw_area] → osc~ → dac~ · [r cw_td_bright]) */
function sceneProject(): Project {
  const p = base()
  const n = blendSceneNode('node-blend-t', asset, [{ ref, iface: [{ name: 'Spread', index: 1, type: 'FLOAT', dir: 'in', value: 0.5, min: 0, max: 2 }] }], ['Tree'])
  p.composition.nodes[n.id] = n; p.composition.nodeOrder.push(n.id); p.layout.nodes[n.id] = { x: 0, y: 900 }
  let k = 0
  const { music, trackId } = addTrack(undefined, 'empty', (pre) => `${pre}-${++k}`, 'Pd')
  music.tracks.find((t) => t.id === trackId)!.pd = { patch: 'obj 20 20 r cw_area;\nobj 20 50 osc~;\nobj 20 80 dac~;\nobj 200 20 r cw_td_bright;\nconnect 0 0 1 0;\nconnect 1 0 2 0;' }
  p.music = music
  return p
}

describe('EXT-EDIT-IN-01 사람이 TD·Max에서 고친 선이 합친 구조에 그대로', () => {
  it('빈 입구를 건넌 선(TD 단자 1) · Max 출구 1 → 입구 2 · 한 상자에서 두 입구로 — 포트 번호까지', () => {
    const t: TdStructure = { v: 1, root: '/p/out', ops: [op({ path: '/p/noise', name: 'noise', family: 'TOP' }), op({ path: '/p/cross', name: 'cross', family: 'TOP', inputs: ['/p/noise'], at: [[0, 1]] }), op({ path: '/p/out', name: 'out', family: 'TOP', inputs: ['/p/cross'] })] }
    const m: TdStructure = { v: 1, root: '/max', ops: [op({ path: '/max/pair', name: 'unpack', family: 'BOX' }), op({ path: '/max/mul', name: '*~', family: 'BOX', inputs: ['/max/pair', '/max/pair'], at: [[0, 0], [1, 2]] })] }
    const g = buildOneGraph({ project: createSeedProject(), td: t, max: m })
    const e = (id: string) => g.edges.find((x) => x.id === id)!
    expect(e('td-wire:/p/cross:0').to.port).toBe('wire:1')
    expect(g.nodes.find((n) => n.id === 'td:/p/cross')!.ports.filter((p) => p.dir === 'in').map((p) => p.id)).toEqual(['wire:0', 'wire:1'])
    expect([e('max-wire:/max/mul:0').from.port, e('max-wire:/max/mul:0').to.port]).toEqual(['wire', 'wire:0'])
    expect([e('max-wire:/max/mul:1').from.port, e('max-wire:/max/mul:1').to.port]).toEqual(['wire:out:1', 'wire:2'])
    expect(g.nodes.find((n) => n.id === 'max:/max/pair')!.ports.filter((p) => p.dir === 'out').map((p) => p.id)).toEqual(['wire', 'wire:out:1'])
    // at이 없으면 예전 그대로(k번째 선 = 입구 k)
    expect(buildOneGraph({ project: createSeedProject(), td }).edges.find((x) => x.id === 'td-wire:/cw_probe/out_picture:0')!.to.port).toBe('wire:0')
  })
})

describe('ONE-GRAPH-01 앱 안 Pd · 내장 Blender', () => {
  const input = (p: Project): OneGraphInput => ({ project: p, td, blendGroups: { 'node-blend-t': [{ ref, group }] }, tdBackNames: ['bright'] })
  it('짓기: Pd 상자·선 · TD 되돌림 → [r cw_td_bright](이름 · 편집 불가) · 내장 GN 노드·선 · 장면 렌더 → TD(바깥 Blender가 없을 때)', () => {
    const p = sceneProject(), g = buildOneGraph(input(p)), tr = p.music!.tracks[0]!.id
    expect(g.nodes.filter((n) => n.program === 'pd').map((n) => n.label)).toEqual(['r cw_area', 'osc~', 'dac~', 'r cw_td_bright'])
    expect(g.nodes.find((n) => n.id === `pd:${tr}:2`)!.ports.filter((q) => q.dir === 'in').length).toBe(2) // dac~ 좌우(아는 상자)
    expect(g.edges.filter((e) => e.program === 'pd').map((e) => e.id)).toEqual([`pd:${tr}:0.0>1.0`, `pd:${tr}:1.0>2.0`])
    expect(edgeOf(g, (e) => e.via === 'pdRecv')).toMatchObject({ from: { node: 'td:/cw/td', port: 'chan:bright' }, editable: false, kind: 'name' })
    expect(g.nodes.filter((n) => n.id.startsWith('blender:gn:')).length).toBe(3)
    expect(edgeOf(g, (e) => e.id.startsWith('gn:'))).toMatchObject({ program: 'blender', editable: true, from: { port: 'out:0' }, to: { port: 'in:0' } })
    expect(edgeOf(g, (e) => e.id === 'b2td').from).toEqual({ node: 'app:node-blend-t', port: 'image' })
    expect(g.nodes.find((n) => n.id === 'app:node-blend-t')!.program).toBe('blender')
  })

  it('Pd 선 잇기·끊기·고쳐 잇기 = music.set 한 번(패치 글의 connect 줄) · 실행 취소 한 칸', () => {
    const store = createDocumentStore(sceneProject()), before = ser(store), tr = store.getSnapshot().document.music!.tracks[0]!.id
    const patch = () => store.getSnapshot().document.music!.tracks[0]!.pd!.patch
    apply(store, input(store.getSnapshot().document), { type: 'connect', from: { node: `pd:${tr}:1`, port: 'out:0' }, to: { node: `pd:${tr}:2`, port: 'in:1' } })
    expect(patch()).toContain('connect 1 0 2 1;')
    undoOnce(store, before)
    apply(store, input(store.getSnapshot().document), { type: 'retarget', edge: `pd:${tr}:1.0>2.0`, end: 'to', to: { node: `pd:${tr}:2`, port: 'in:1' } })
    expect(patch()).toContain('connect 1 0 2 1;'); expect(patch()).not.toContain('connect 1 0 2 0;')
    undoOnce(store, before)
    apply(store, input(store.getSnapshot().document), { type: 'disconnect', edge: `pd:${tr}:0.0>1.0` })
    expect(patch()).not.toContain('connect 0 0 1 0;')
    undoOnce(store, before)
    const g = buildOneGraph(input(store.getSnapshot().document))
    expect(canConnect(g, { node: 'td:/cw/td', port: 'chan:bright' }, { node: `pd:${tr}:3`, port: '@name' }).why).toMatch(/이름으로/)
  })

  it('내장 GN 선 잇기·끊기 = blend.edit link ↔ unlink(되돌리는 짝) · 잰 값 → Pd [r cw_area] = blend.links · 고쳐 잇기', () => {
    const store = createDocumentStore(sceneProject()), before = ser(store), tr = store.getSnapshot().document.music!.tracks[0]!.id
    const gnId = (n: string) => `blender:gn:node-blend-t:Tree/GeometryNodes/Branch:${n}`
    apply(store, input(store.getSnapshot().document), { type: 'connect', from: { node: gnId('Set Position'), port: 'out:0' }, to: { node: gnId('Group Output'), port: 'in:0' } })
    const ed = store.getSnapshot().document.composition.nodes['node-blend-t']!.blend!.edits
    expect(ed).toEqual([{ edit: { op: 'link', ref, from: { node: 'Set Position', socket: 'Geometry', dir: 'out', index: 0 }, to: { node: 'Group Output', socket: 'Geometry', dir: 'in', index: 0 } }, inverse: { op: 'unlink', ref, from: { node: 'Set Position', socket: 'Geometry', dir: 'out', index: 0 }, to: { node: 'Group Output', socket: 'Geometry', dir: 'in', index: 0 } } }])
    undoOnce(store, before)
    apply(store, input(store.getSnapshot().document), { type: 'disconnect', edge: 'gn:node-blend-t:Tree/GeometryNodes/Branch:Grid.0>Set Position.0' })
    expect(store.getSnapshot().document.composition.nodes['node-blend-t']!.blend!.edits[0]!.edit.op).toBe('unlink')
    undoOnce(store, before)
    // 잰 값(면적) → Pd [r cw_area]
    const a = apply(store, input(store.getSnapshot().document), { type: 'connect', from: { node: 'app:node-blend-t', port: 'm:Tree:area' }, to: { node: `pd:${tr}:0`, port: '@name' } })
    expect(store.getSnapshot().document.composition.nodes['node-blend-t']!.blend!.links!.outputs).toMatchObject([{ object: 'Tree', measure: 'area', target: { trackId: tr, moduleId: 'pd', param: 'cw_area' } }])
    const g = a.graph(), bo = edgeOf(g, (e) => e.id.startsWith('blink-out:'))
    expect(g.flows.some((f) => f.via === 'blendLink' && f.to.node === `pd:${tr}:0`)).toBe(true)
    const mid = ser(store)
    apply(store, input(store.getSnapshot().document), { type: 'retarget', edge: bo.id, end: 'from', to: { node: 'app:node-blend-t', port: 'm:Tree:bbox-height' } })
    expect(store.getSnapshot().document.composition.nodes['node-blend-t']!.blend!.links!.outputs[0]!.measure).toBe('bbox-height')
    undoOnce(store, mid)
    apply(store, input(store.getSnapshot().document), { type: 'disconnect', edge: bo.id })
    expect(store.getSnapshot().document.composition.nodes['node-blend-t']!.blend!.links).toBeUndefined()
    undoOnce(store, mid); undoOnce(store, before)
  })
})

describe('D1 하나로 보기 ↔ .pd 정본 — 같은 변경 연산', () => {
  it('D1-T07 정본(하위 패치 포함) 트랙: 하나로 보기에서 Pd 선 잇기 = 정본 편집 한 칸 · 하위 패치·주석 바이트 보존 · 맨 위 번호는 하위 패치 안 문장에 안 밀림 · 실행 취소 한 칸', async () => {
    const { withSource } = await import('../model/pd-defs.ts')
    const p = sceneProject(), t = p.music!.tracks[0]!
    const src = '#N canvas 0 50 450 300 12;\n#X obj 20 20 r cw_area;\n#N canvas 0 50 450 300 fx 0;\n#X obj 1 1 inlet;\n#X obj 1 30 outlet;\n#X connect 0 0 1 0;\n#X restore 20 50 pd fx;\n#X obj 20 80 print a;\n#X text 100 20 keep 주석;\n#X connect 0 0 1 0;\n'
    const w = withSource({ patch: '' }, src); if (!w.ok) throw new Error(w.why)
    t.pd = w.store
    const store = createDocumentStore(p), before = ser(store)
    const g = buildOneGraph({ project: store.getSnapshot().document })
    const mine = g.nodes.filter((n) => n.id.startsWith(`pd:${t.id}:`))
    expect(mine.filter((n) => n.within === undefined && n.role !== 'pseudo').map((n) => n.label)).toEqual(['r cw_area', 'pd fx', 'print a', 'text keep U+C8FCU+C11D']) // 맨 위 4상자(편집 길 그대로)
    expect(mine.find((n) => n.role === 'pseudo')).toMatchObject({ label: '섬 나눔 제안 · 섬 2개(적용 안 함)', type: expect.stringContaining('섬 1: #0 #1 · 섬 2: #2'), editable: false }) // P3 1조각: 제안 자리 노드(실행 안 바꿈)
    expect(mine.filter((n) => n.within === `pd:${t.id}:1`).map((n) => [n.label, n.editable])).toEqual([['fx › inlet', false], ['fx › outlet', false]]) // RUE P2: 하위 패치 안은 [pd fx] 아래 계층(보기 · Pd 구조 칸에서 고침)
    apply(store, {}, { type: 'connect', from: { node: `pd:${t.id}:1`, port: 'out:0' }, to: { node: `pd:${t.id}:2`, port: 'in:0' } })
    const pd = store.getSnapshot().document.music!.tracks[0]!.pd!
    expect(pd.source).toBe(src.slice(0, -1) + '\n#X connect 1 0 2 0;\n') // 마지막 레코드 뒤에 레코드 하나만(나머지 바이트 그대로)
    expect(pd.patch).toContain('connect 1 0 2 0;')
    expect(store.getHistory().past.length).toBe(1)
    undoOnce(store, before)
  })
})
