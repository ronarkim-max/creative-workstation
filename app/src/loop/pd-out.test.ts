/**
 * PD-OUT-01: 앱 안 Pd [s cw_out_…] 값이 기존 잇기(Pd → Blender)·그물(Pd 받기 → TD 값·Max 상자)의 원천이 된다. 등급: unit(가짜 구조 · 진짜 문서 편집기·검사).
 * 확인하는 뜻: 옛 작품의 잇기(program 없음)는 TD 그대로 · 새 Pd 잇기는 저장·다시 열기·검사를 지남 · 잘못된 Pd 원천은 버림 ·
 * TD에 Pd 경로를 지켜보라 하지 않음 · 범위 바꾸기 · 원천(트랙·[s])이 사라지면 '원천 없음' · 같은 값이면 장부가 알리지 않음 ·
 * '하나로' 보기에서 [s cw_out_…] 상자의 '값'을 Blender 값에 이으면 Pd 잇기 · TD 값에 이으면 그물(받기 → 보내기) — 실행 취소 한 칸.
 */
import { describe, expect, it } from 'vitest'
import { cleanRoutes, mapValue, watchList, type Route } from './routes.ts'
import { linksOf, linksProblems, pdSourcePath, routeGraph } from '../model/links.ts'
import { pdOut, pdSendNames, pdSourceState, pdSources } from './pd-out.ts'
import { createSeedProject } from '../model/seed.ts'
import { createDocumentStore } from '../model/history.ts'
import { validateProject } from '../model/validate.ts'
import { parseProject, serializeProject } from '../model/session.ts'
import { addTrack } from '../model/music-edit.ts'
import { buildOneGraph, PD_SEND_PORT, pdNodeId } from './one-graph.ts'
import { canConnect, planOneEdit } from './one-graph-edit.ts'
import { isMeshRead, meshStep, programOf } from './mesh.ts'
import type { Project } from '../model/types.ts'
import type { TdOp, TdStructure } from './td-structure.ts'

const PATCH = 'obj 20 20 osc~ 1;\nobj 20 50 snapshot~;\nobj 20 80 s cw_out_lfo;\nobj 120 20 metro 20;\nconnect 0 0 1 0;\nconnect 3 0 1 0;\nconnect 1 0 2 0;'
function pdProject(patch = PATCH): { p: Project; tr: string } {
  const p = createSeedProject()
  let k = 0
  const { music, trackId } = addTrack(undefined, 'empty', (pre) => `${pre}-${++k}`, 'Pd')
  music.tracks.find((t) => t.id === trackId)!.pd = { patch }
  p.music = music
  return { p, tr: trackId }
}
const op = (o: Partial<TdOp> & Pick<TdOp, 'path' | 'name' | 'family'>): TdOp => ({ type: 'x', x: 0, y: 0, inputs: [], refs: [], pars: [], ...o })
const blender: TdStructure = { v: 1, root: '/CW_Probe', ops: [op({ path: '/CW_Probe', name: 'CW_Probe', family: 'OBJ', pars: [{ name: 'scale_x', label: 'Scale X', value: 1, mode: 'constant', range: [0, 3] }] })] }
const td: TdStructure = { v: 1, root: '/cw_probe', ops: [op({ path: '/cw_probe/level', name: 'level', family: 'CHOP', chans: ['chan1'], pars: [{ name: 'const0value', label: 'Value', value: 0, mode: 'constant' }] })] }

const tdRoute: Route = { id: 'r-td', from: { path: '/cw_probe/lfo', chan: 'chan1' }, to: { path: '/CW_Probe', par: 'scale_x', label: 'S' }, inMin: 0, inMax: 1, outMin: 0, outMax: 3, round: false, on: true }
const pdRoute = (tr: string): Route => ({ ...tdRoute, id: 'r-pd', from: { path: pdSourcePath(tr), chan: 'cw_out_lfo', program: 'pd' }, inMin: -1, inMax: 1 })

describe('PD-OUT-01 잇기 원천 = Pd', () => {
  it('cleanRoutes: 옛(program 없음)은 TD 그대로 · Pd는 경로·이름 규칙 · 그 밖의 원천 종류는 버림', () => {
    const pd = pdRoute('trk-1')
    expect(cleanRoutes([tdRoute])[0]!.from).toEqual({ path: '/cw_probe/lfo', chan: 'chan1' }) // 옛 작품: 키 하나도 안 늘어남
    expect(cleanRoutes([pd])[0]!.from).toEqual({ path: '/pd/trk-1', chan: 'cw_out_lfo', program: 'pd' })
    expect(cleanRoutes([{ ...pd, from: { ...pd.from, program: 'max' } }, { ...pd, from: { ...pd.from, chan: 'lfo' } }, { ...pd, from: { ...pd.from, path: '/cw_probe/lfo' } }])).toEqual([])
  })
  it('검사·저장·다시 열기: 그래프에 Pd 받기 노드 → 잇기 노드 → Blender 값 · linksOf가 program pd로 읽음 · TD 지켜보기에 안 들어감', () => {
    const { p, tr } = pdProject(), store = createDocumentStore(p)
    const r = store.dispatch({ id: 't1', label: 'Pd 잇기', origin: 'user', ops: [{ type: 'link.route.add', args: { route: pdRoute(tr) } }, { type: 'link.route.add', args: { route: tdRoute } }] })
    expect(r.ok ? '' : r.error.message).toBe('')
    const doc = store.getSnapshot().document
    expect(validateProject(doc)).toEqual([])
    const back = parseProject(serializeProject(doc))
    if (!back.ok) throw new Error('열기 실패')
    const again = back.document
    const routes = linksOf(again).routes
    expect(routes.map((x) => x.from)).toEqual([{ path: `/pd/${tr}`, chan: 'cw_out_lfo', program: 'pd' }, { path: '/cw_probe/lfo', chan: 'chan1' }])
    expect(linksProblems(linksOf(again))).toEqual([])
    expect(watchList(routes)).toEqual([{ path: '/cw_probe/lfo', chan: 'chan1' }])
    const src = Object.values(again.composition.nodes).find((n) => n.external?.program === 'pd')!
    expect(src.label).toBe('Pd lfo')
    store.undo(); expect(linksOf(store.getSnapshot().document).routes).toEqual([]) // 실행 취소 한 칸
  })
  it('routeGraph: Pd와 TD의 같은 경로·이름은 다른 노드(섞이지 않음) · 범위 바꾸기는 같은 규칙', () => {
    const a = routeGraph(pdRoute('trk-1'), {}, 0), b = routeGraph({ ...tdRoute, from: { path: '/pd/trk-1', chan: 'cw_out_lfo' } }, {}, 0)
    expect(a.nodes[0]!.node.id).not.toBe(b.nodes[0]!.node.id)
    expect(mapValue(pdRoute('trk-1'), 0)).toBeCloseTo(1.5) // -1..1 → 0..3
    expect(mapValue(pdRoute('trk-1'), 1)).toBeCloseTo(3)
  })
  it('원천 상태: 있음 · [s]를 지움 → no-send · 트랙을 지움 → no-track', () => {
    const { p, tr } = pdProject()
    expect(pdSendNames(PATCH)).toEqual(['cw_out_lfo'])
    expect(pdSendNames('obj 0 0 s cw_out_a;\nobj 0 0 send cw_out_b;\nobj 0 0 s other;\nobj 0 0 s cw_out_a;')).toEqual(['cw_out_a', 'cw_out_b']) // [send]도 같은 Pd 물체(SEMPORT-05 — Max에서 옮긴 패치는 send로 씀 · 처리기도 둘 다 들음)
    expect(pdSources(p)).toEqual([{ trackId: tr, trackName: p.music!.tracks[0]!.name, path: `/pd/${tr}`, chans: ['cw_out_lfo'] }])
    expect(pdSourceState(p, `/pd/${tr}`, 'cw_out_lfo')).toBe('ok')
    p.music!.tracks[0]!.pd = { patch: 'obj 20 20 osc~ 1;' }
    expect(pdSourceState(p, `/pd/${tr}`, 'cw_out_lfo')).toBe('no-send')
    p.music!.tracks = []
    expect(pdSourceState(p, `/pd/${tr}`, 'cw_out_lfo')).toBe('no-track')
  })
  it('값 장부: 보고마다 받되 같은 값이면 알리지 않음 · 숫자·cw_out_만 · 멈추면 지움(관찰 범위는 남음)', () => {
    let calls = 0
    const off = pdOut.subscribe(() => calls++)
    pdOut.receive({ 'trk-9': { cw_out_lfo: 0.25, other: 3, cw_out_bad: Number.NaN } })
    pdOut.receive({ 'trk-9': { cw_out_lfo: 0.25 } })
    expect(calls).toBe(1)
    expect(pdOut.get('/pd/trk-9', 'cw_out_lfo')?.value).toBe(0.25)
    expect(pdOut.get('/pd/trk-9', 'other')).toBeNull()
    pdOut.receive({ 'trk-9': { cw_out_lfo: -0.5 } })
    expect(calls).toBe(2)
    expect(pdOut.observed('/pd/trk-9', 'cw_out_lfo')).toEqual({ min: -0.5, max: 0.25 })
    pdOut.clear()
    expect(pdOut.get('/pd/trk-9', 'cw_out_lfo')).toBeNull()
    expect(pdOut.observed('/pd/trk-9', 'cw_out_lfo')).toEqual({ min: -0.5, max: 0.25 })
    off()
  })
})

describe('PD-OUT-01 하나로 보기 · 그물', () => {
  it('[s cw_out_lfo] 상자에 "값" 자리 · Blender 값으로 이으면 Pd 잇기(실행 취소 한 칸) · 그 묶음 선이 상자에서 나옴', () => {
    const { p, tr } = pdProject(), store = createDocumentStore(p)
    const input = () => ({ project: store.getSnapshot().document, blender, td })
    const g = buildOneGraph(input()), box = pdNodeId(tr, 2)
    expect(g.nodes.find((n) => n.id === box)!.ports.find((q) => q.id === PD_SEND_PORT)).toMatchObject({ dir: 'out', readable: true, name: '값 lfo' })
    expect(canConnect(g, { node: box, port: PD_SEND_PORT }, { node: pdNodeId(tr, 1), port: 'in:0' }).ok).toBe(false) // Pd 안으로는 [r]
    const before = serializeProject(store.getSnapshot().document)
    const plan = planOneEdit(g, { type: 'connect', from: { node: box, port: PD_SEND_PORT }, to: { node: 'blender:/CW_Probe', port: 'par:scale_x' } }, input())
    expect(plan.ok).toBe(true)
    if (!plan.ok) return
    expect(store.dispatch({ id: 'og', label: plan.note, origin: 'user', ops: plan.ops }).ok).toBe(true)
    const r = linksOf(store.getSnapshot().document).routes
    expect(r).toHaveLength(1)
    expect(r[0]!.from).toEqual({ path: `/pd/${tr}`, chan: 'cw_out_lfo', program: 'pd' })
    expect(r[0]!.to.par).toBe('scale_x')
    const g2 = buildOneGraph(input())
    expect(g2.edges.find((e) => e.kind === 'bind' && e.from.node === box)).toBeTruthy()
    store.undo(); expect(serializeProject(store.getSnapshot().document)).toBe(before)
  })
  it('TD 값으로 이으면 그물(Pd 받기 → TD 보내기) · 받은 값이 범위대로 보내짐 · [s]를 지우면 원천 없음 자리', () => {
    const { p, tr } = pdProject(), store = createDocumentStore(p)
    const input = () => ({ project: store.getSnapshot().document, blender, td })
    const box = pdNodeId(tr, 2), g = buildOneGraph(input())
    const plan = planOneEdit(g, { type: 'connect', from: { node: box, port: PD_SEND_PORT }, to: { node: 'td:/cw_probe/level', port: 'par:const0value' } }, input())
    expect(plan.ok).toBe(true)
    if (!plan.ok) return
    expect(store.dispatch({ id: 'og', label: plan.note, origin: 'user', ops: plan.ops }).ok).toBe(true)
    const doc = store.getSnapshot().document
    expect(validateProject(doc)).toEqual([])
    const read = Object.values(doc.composition.nodes).find(isMeshRead)!
    expect(read.external).toEqual({ program: 'pd', path: `/pd/${tr}`, chan: 'cw_out_lfo' })
    expect(programOf(read.external)).toBe('pd')
    expect(read.label).toMatch(/^앱 안 Pd에서 받기/)
    const sends = meshStep(doc, new Map([[read.id, 0.75]]), 0)
    expect(sends).toEqual([{ nodeId: expect.any(String), binding: expect.objectContaining({ program: 'td-par', path: '/cw_probe/level', par: 'const0value' }), value: 0.75 }]) // 받기 0..1 그대로(사이 식 없음)
    // 사람이 Pd 패치에서 [s cw_out_lfo]를 지움 → 하나로 보기에 '원천 없음' 자리(지어내지 않음)
    const m = structuredClone(doc.music!); m.tracks[0]!.pd = { patch: 'obj 20 20 osc~ 1;' }
    expect(store.dispatch({ id: 'pd-x', label: 'x', origin: 'user', ops: [{ type: 'music.set', args: { music: m } }] }).ok).toBe(true)
    const g3 = buildOneGraph(input()), bind = g3.edges.find((e) => e.id === `bind:${read.id}`)!
    expect(bind.why).toMatch(/원천 없음/)
    expect(g3.nodes.find((n) => n.id === bind.from.node)!.ghost).toBe(true)
  })
})
