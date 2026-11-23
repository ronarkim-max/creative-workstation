/**
 * PK-04 공통 실행 계약: 앱 안 작품(W1)과 외부 프로그램 작품이 **같은 계약 모양**으로 설명되고, 계산 주인은 실제로 다르게 보인다.
 * 확인하는 뜻: 외부 값이 없으면 0이 아니라 null + 이유 · 같은 계산 두 번 · 주인 없는 보내기 · 앱 안 0-지연 고리는 막힘 · 외부 고리는 알림 ·
 * 저장·열기(v3) 뒤에도 같은 설명. 등급: unit(가짜 구조).
 */
import { describe, expect, it } from 'vitest'
import { executionContract, ownerSummary, type EngineId } from './executor-contract.ts'
import { firstArtworkProject } from './artwork.ts'
import { MESH_TAG, VALUE_PORT, isMeshRead, isMeshWrite, readNode, writeNode } from './mesh.ts'
import { aiCanvasProject, exprNode } from './templates.ts'
import { createDocumentStore } from '../model/history.ts'
import { parseProject, serializeProject } from '../model/format.ts'
import type { TdOp, TdStructure } from './td-structure.ts'
import type { GraphNode, NodeId, Project } from '../model/types.ts'
import type { Op } from '../model/commands.ts'
import { SimLive } from './sim-live.ts'
import { isOscNode, oscNode } from './oscillators.ts'
import { isSimNode } from './particles.ts'
import { isFormNode } from './form3d.ts'
import { isStatefulExpr } from './control-graph.ts'

const op = (o: Partial<TdOp> & Pick<TdOp, 'path' | 'name' | 'family'>): TdOp => ({ type: 'x', x: 0, y: 0, inputs: [], refs: [], pars: [], ...o })
const par = (name: string, value: number) => ({ name, label: name, value, mode: 'constant' as const })
const td: TdStructure = { v: 1, root: '/cw_probe/out_picture', ops: [
  op({ path: '/cw_probe/probe_out', name: 'probe_out', family: 'CHOP', chans: ['growth', 'sway', 'flutter', 'orbit', 'glow', 'wind'] }),
  op({ path: '/cw_probe/probe_ctrl', name: 'probe_ctrl', family: 'CHOP', pars: [par('const0value', 80), par('const1value', 1), { name: 'const2name', label: 'Name', value: 'boost' as unknown as number, mode: 'constant' }] }),
] }
const blender: TdStructure = { v: 1, root: '/CW_Probe', ops: [op({ path: '/CW_Probe', name: 'CW_Probe', family: 'OBJ', pars: ['growth', 'sway', 'flutter', 'orbit', 'glow'].map((k) => par(k, 0)) })] }
const max: TdStructure = { v: 1, root: '/max', ops: ['growth', 'sway', 'flutter', 'wind', 'glow'].map((k) => op({ path: `/max/${k}_in`, name: 'flonum', family: 'BOX', pars: [par('value', 0)] }))
  .concat([op({ path: '/max/level_out', name: 'flonum', family: 'BOX', pars: [par('value', 0)] })]) }

/**
 * 외부 프로그램 작품(시험용 가짜 구조로 지음): TD 채널 받기 → 같은 이름의 Blender 값·Max 숫자 상자 보내기 · Max 소리 크기 → 법칙 → TD 값(고리 TD → Max → TD).
 * 앱은 받은 값을 옮기기만 한다(앱 그림·소리 없음).
 */
function tree(): Project {
  const p = aiCanvasProject('외부 작품'), store = createDocumentStore(p), ops: Op[] = []
  const id = (x: string) => `node-x-${x}` as NodeId
  const add = (node: GraphNode, i: number, x: number) => ops.push({ type: 'node.add', args: { node, position: { x, y: 40 + i * 110 } } })
  let e = 0
  const edge = (from: NodeId, fromPort: string, to: NodeId, toPort: string) => ops.push({ type: 'edge.connect', args: { edge: { id: `edge-x-${++e}`, source: { nodeId: from, portId: fromPort }, target: { nodeId: to, portId: toPort } } } })
  ;['growth', 'sway', 'flutter', 'orbit', 'glow', 'wind'].forEach((chan, i) => add(readNode(id(`td-${chan}`), { program: 'td', path: '/cw_probe/probe_out', chan }, `probe_out · ${chan}`, 0, 1), i, 40))
  ;['growth', 'sway', 'flutter', 'orbit', 'glow'].forEach((key, i) => { add(writeNode(id(`blender-${key}`), { program: 'blender', path: '/CW_Probe', par: key, label: `CW_Probe · ${key}` }, `CW_Probe · ${key}`), i, 700); edge(id(`td-${key}`), VALUE_PORT, id(`blender-${key}`), 'in') })
  ;['growth', 'sway', 'flutter', 'wind', 'glow'].forEach((key, i) => { add(writeNode(id(`max-${key}`), { program: 'max', path: `/max/${key}_in`, par: 'value', label: `${key}_in` }, `${key}_in`), i, 1000); edge(id(`td-${key}`), VALUE_PORT, id(`max-${key}`), 'in') })
  add(readNode(id('max-level'), { program: 'max', path: '/max/level_out', par: 'value', label: 'level_out' }, 'level_out · 소리 크기', 0, 1), 6, 1000)
  const law = exprNode(id('law-level'), 'min(1, 4 * x)'); law.label = 'Max 소리 크기 → TD 빛 법칙'; law.tags = [MESH_TAG, 'law']; add(law, 6, 1250)
  add(writeNode(id('td-boost'), { program: 'td-par', path: '/cw_probe/probe_ctrl', par: 'const2value', label: 'probe_ctrl · boost(빛)' }, 'probe_ctrl · boost(빛)'), 6, 1500)
  edge(id('max-level'), VALUE_PORT, id('law-level'), 'in'); edge(id('law-level'), 'out', id('td-boost'), 'in')
  const r = store.dispatch({ id: 'x', label: '외부 작품 짓기', origin: 'user', ops })
  if (!r.ok) throw new Error(r.error.message)
  return store.getSnapshot().document
}
const engines = (p: Project, o = {}) => Object.keys(executionContract(p, o).owners).sort() as EngineId[]

describe('PK-04 공통 실행 계약', () => {
  it('W1(앱 안 작품)과 외부 작품은 같은 계약 모양 — 계산 주인은 실제로 다르다', () => {
    const w1 = executionContract(firstArtworkProject()), t = executionContract(tree(), { structures: { td, blender, max } })
    for (const k of [w1, t]) for (const n of k.nodes) expect(Object.keys(n).sort()).toEqual(expect.arrayContaining(['effects', 'evidence', 'label', 'nodeId', 'owner', 'role', 'time']))
    const w1Engines = Object.keys(w1.owners)
    expect(w1Engines.every((e) => e.startsWith('app-') || e === 'mock')).toBe(true)
    expect(w1Engines).toEqual(expect.arrayContaining(['app-gpu', 'app-cpu']))
    // PK-04에서 찾아 고침: W1의 FM 소리 노드는 실제 Web Audio인데 mock:true로 남아 '가짜'로 보고됐음
    expect(w1.nodes.find((n) => n.nodeId === 'node-audio-fm')?.owner.engineId).toBe('app-audio')
    expect(engines(tree()).filter((e) => !e.startsWith('app-') && e !== 'mock')).toEqual(['blender', 'max', 'td'])
    // 외부 작품의 계산은 TD·Blender·Max가 함 — 앱은 받은 값을 옮기는 길(법칙 한 개)뿐, 앱 그림·소리 없음
    expect(t.owners['app-audio']).toBeUndefined(); expect(t.owners['app-gpu']).toBeUndefined()
    expect(ownerSummary(t)).toMatch(/TouchDesigner \d+ · /)
  })

  it('받은 구조에 있으면 RUNTIME_OBSERVED, 구조가 없으면 UNAVAILABLE + 이유(지어내지 않음)', () => {
    const p = tree()
    const seen = executionContract(p, { structures: { td, blender, max } })
    expect(seen.nodes.filter((n) => n.owner.engineId === 'blender').every((n) => n.evidence === 'RUNTIME_OBSERVED')).toBe(true)
    const none = executionContract(p, { structures: { td, blender: null, max } })
    const b = none.nodes.filter((n) => n.owner.engineId === 'blender')
    expect(b.length).toBeGreaterThan(0)
    expect(b.every((n) => n.evidence === 'UNAVAILABLE' && /이어져 있지 않아요/.test(n.missing ?? ''))).toBe(true)
    const gone = executionContract(p, { structures: { td, blender: { v: 1, root: '/x', ops: [] }, max } })
    expect(gone.nodes.find((n) => n.owner.engineId === 'blender')!.missing).toMatch(/\/CW_Probe가 없어요/)
  })

  it('PK-04 6차(EXTERNAL-BASE-01): 외부에 잇힌 노드에 MOCK 표시가 붙어도 주인은 그 프로그램 · 근거는 받은 구조·값으로(표시와 무관) · 표시가 틀렸다고 알림', () => {
    const p = structuredClone(tree()), c = p.composition
    const id = c.nodeOrder.find((i) => c.nodes[i]!.external?.program === 'blender')!
    c.nodes[id]!.mock = true
    const k = executionContract(p, { structures: { td, blender, max } }), n = k.nodes.find((x) => x.nodeId === id)!
    expect(n.owner.engineId).toBe('blender'); expect(n.owner.objectPath).toBe('/CW_Probe')
    expect(n.evidence).toBe('RUNTIME_OBSERVED') // 받은 Blender 구조에 있음 = 관찰(표시가 근거를 바꾸지 않음)
    expect(k.owners.mock ?? []).not.toContain(id)
    expect(k.issues.some((i) => i.code === 'mock-but-runs' && i.nodeIds.includes(id))).toBe(true)
    // 구조를 못 받았으면 표시와 무관하게 UNAVAILABLE(가짜 값으로 채우지 않음)
    expect(executionContract(p, { structures: { td, blender: null, max } }).nodes.find((x) => x.nodeId === id)!.evidence).toBe('UNAVAILABLE')
    // 받기: 값이 오면 관찰, 안 오면 UNAVAILABLE — MOCK 표시가 관찰을 만들지도 막지도 않음
    const rid = c.nodeOrder.find((i) => executionContract(p).nodes.find((x) => x.nodeId === i)?.role === 'read')!
    c.nodes[rid]!.mock = true
    expect(executionContract(p, { structures: { td, blender, max } }).nodes.find((x) => x.nodeId === rid)!.evidence).toBe('UNAVAILABLE')
  })

  it('외부 값이 지금 없으면 값은 0이 아니라 null + 이유', () => {
    const p = tree()
    const reads = executionContract(p, { structures: { td, blender, max } }).nodes.filter((n) => n.role === 'read')
    const values = new Map(reads.map((n, i) => [n.nodeId, i === 0 ? 0.42 : null]))
    const k = executionContract(p, { structures: { td, blender, max }, values })
    const r = k.nodes.filter((n) => n.role === 'read')
    expect(r[0]!.value).toBe(0.42)
    expect(r.slice(1).every((n) => n.value === null && /0으로 채우지 않음/.test(n.missing ?? ''))).toBe(true)
  })

  it('같은 계산 두 번: Max에서 옮긴 식을 앱이 돌리면서 Max에도 보냄 · 같은 식·같은 입력 둘', () => {
    const p = aiCanvasProject('두 번'), c = p.composition
    const src = readNode('node-r', { program: 'td', path: '/cw_probe/probe_out', chan: 'growth' }, 'g', 0, 1)
    const copied = exprNode('node-copied', 'x * 2'); copied.tags = ['from-max', 'structure']
    const w = writeNode('node-w', { program: 'max', path: '/max/growth_in', par: 'value', label: 'growth_in' }, 'growth_in')
    const twin = exprNode('node-twin', 'x*2')
    for (const n of [src, copied, w, twin]) { c.nodes[n.id] = n; c.nodeOrder.push(n.id) }
    const e = (id: string, s: string, sp: string, t: string, tp: string) => { c.edges[id] = { id, source: { nodeId: s, portId: sp }, target: { nodeId: t, portId: tp } }; c.edgeOrder.push(id) }
    e('e1', 'node-r', 'value', 'node-copied', 'in'); e('e2', 'node-r', 'value', 'node-w', 'in'); e('e3', 'node-r', 'value', 'node-twin', 'in')
    const dup = executionContract(p).issues.filter((i) => i.code === 'duplicate-compute')
    expect(dup.some((i) => i.nodeIds[0] === 'node-copied' && /Max/.test(i.text))).toBe(true)
    expect(dup.some((i) => i.nodeIds.length === 2 && i.nodeIds.includes('node-twin'))).toBe(true)
  })

  it('주인 없는 보내기(들어오는 값 없음)는 알림 — 보내지 않음', () => {
    const p = aiCanvasProject('빈 보내기')
    const w = writeNode('node-lonely', { program: 'blender', path: '/CW_Probe', par: 'growth', label: 'growth' }, 'growth')
    p.composition.nodes[w.id] = w; p.composition.nodeOrder.push(w.id)
    expect(executionContract(p).issues.find((i) => i.code === 'ownerless-write')?.nodeIds).toEqual(['node-lonely'])
  })

  it('앱 안 0-지연 고리는 막힘(block), 외부 프로그램을 도는 고리는 알림(info)', () => {
    const p = aiCanvasProject('고리'), c = p.composition
    const a = exprNode('node-a', 'x + 1'), b = exprNode('node-b', 'x * 0.5')
    for (const n of [a, b]) { c.nodes[n.id] = n; c.nodeOrder.push(n.id) }
    c.edges.ab = { id: 'ab', source: { nodeId: 'node-a', portId: 'out' }, target: { nodeId: 'node-b', portId: 'in' } }
    c.edges.ba = { id: 'ba', source: { nodeId: 'node-b', portId: 'out' }, target: { nodeId: 'node-a', portId: 'in' } }
    c.edgeOrder.push('ab', 'ba')
    const z = executionContract(p).issues.find((i) => i.code === 'zero-delay-cycle')
    expect(z?.level).toBe('block'); expect(z?.nodeIds.sort()).toEqual(['node-a', 'node-b'])
    const loop = executionContract(tree()).issues.filter((i) => i.code === 'external-loop')
    expect(loop.length).toBeGreaterThan(0); expect(loop.every((i) => i.level === 'info')).toBe(true)
  })

  it('저장·열기(v3) 뒤에도 같은 설명 — 저장 형식은 바뀌지 않음', () => {
    for (const p of [firstArtworkProject(), tree()]) {
      const text = serializeProject(p)
      expect(text).not.toMatch(/"owner"|"evidence"/) // 계약은 저장하지 않고 그래프에서 읽어 냄
      const back = parseProject(text)
      if (!back.ok) throw new Error(back.error.message)
      expect(executionContract(back.document, { structures: { td, blender, max } })).toEqual(executionContract(p, { structures: { td, blender, max } }))
    }
  })

  it('PK-04 6차: MOCK 표시는 주인을 정하지 않음 — 앱이 계산하는 식 노드는 앱 계산이 주인 · 아무도 계산 못 하는 MOCK 노드만 주인 mock·UNAVAILABLE', () => {
    const p = aiCanvasProject('가짜'), n = exprNode('node-fake', 'x'); n.mock = true
    p.composition.nodes[n.id] = n; p.composition.nodeOrder.push(n.id)
    const r = executionContract(p), k = r.nodes.find((x) => x.nodeId === 'node-fake')!
    expect(k.owner.engineId).toBe('app-cpu'); expect(k.evidence).toBe('SOURCE_VERIFIED'); expect(k.canRun).toBe(true)
    expect(r.issues.some((i) => i.code === 'mock-but-runs' && i.nodeIds.includes('node-fake'))).toBe(true)
    // 앱이 계산하지 못하는 종류에 MOCK 표시 → 주인 mock · UNAVAILABLE(가설이라 하지도 않음 — 계산하는 곳이 없다고 말함)
    const odd = { ...structuredClone(n), id: 'node-odd', kind: 'audio', params: [], code: undefined } as never
    p.composition.nodes['node-odd'] = odd; p.composition.nodeOrder.push('node-odd')
    const o = executionContract(p).nodes.find((x) => x.nodeId === 'node-odd')!
    expect(o.owner.engineId).toBe('mock'); expect(o.evidence).toBe('UNAVAILABLE'); expect(o.missing).toMatch(/계산하지 않아요/)
  })

  it('독립 검토 #5: 값 없는 받기·MIDI는 관찰이라 하지 않고, 쓰기 권한은 실제 쓰기 길이 있는 값만', () => {
    const p = aiCanvasProject('권한')
    const midi = readNode('node-midi', { program: 'midi', path: 'dev', par: 'cc:1:7', label: 'cc7' }, 'cc7', 0, 1)
    const chop = writeNode('node-chop', { program: 'td', path: '/cw_probe/probe_out', chan: 'growth' }, 'growth') // CHOP 채널에는 쓰는 길이 없음
    for (const n of [midi, chop]) { p.composition.nodes[n.id] = n; p.composition.nodeOrder.push(n.id) }
    const k = executionContract(p, { structures: { td } })
    expect(k.nodes.find((n) => n.nodeId === 'node-midi')!.evidence).toBe('UNAVAILABLE')
    expect(executionContract(p, { structures: { td }, values: new Map([['node-midi', 0.3]]) }).nodes.find((n) => n.nodeId === 'node-midi')!.evidence).toBe('RUNTIME_OBSERVED')
    const w = k.nodes.find((n) => n.nodeId === 'node-chop')!
    expect(w.owner.writePermission).toBe(false); expect(w.owner.access).toBe('OBSERVABLE_ONLY')
  })

  it('3차(Codex 11-14)+6차: 앱 노드의 근거를 실제 실행 길과 대조 — 계산 못 하는 종류는 SOURCE_VERIFIED가 아님 · 결과에 안 닿으면 "지금 계산 안 됨" · MOCK인데 실제로 계산되면 주인은 실제대로 + 알림', () => {
    const p = structuredClone(firstArtworkProject()), c = p.composition
    // 앱이 계산하지 않는 소리 종류(FM·식 소리 아님)
    const odd = { ...structuredClone(c.nodes['node-audio-fm']!), id: 'odd-audio', label: '모르는 소리', params: [], code: undefined, mock: false } as never
    c.nodes['odd-audio'] = odd; c.nodeOrder.push('odd-audio')
    // 결과에 안 닿는 식 노드
    const lone = exprNode('lone', 'x * 2'); c.nodes.lone = lone; c.nodeOrder.push('lone')
    c.nodes['node-mapper']!.mock = true // 예전 파일의 MOCK 표시(MOCK-REMOVE-01 뒤 새 작품에는 없음 — 읽은 옛 파일의 규칙은 그대로 시험)
    const k = executionContract(p), at = (id: string) => k.nodes.find((n) => n.nodeId === id)!
    expect(at('odd-audio')).toMatchObject({ canRun: false, runs: false, evidence: 'UNAVAILABLE' })
    expect(k.issues.some((i) => i.code === 'app-cannot-run' && i.nodeIds.includes('odd-audio'))).toBe(true)
    expect(at('lone')).toMatchObject({ canRun: true, runs: false, evidence: 'SOURCE_VERIFIED' })
    expect(k.issues.some((i) => i.code === 'app-not-running' && i.nodeIds.includes('lone'))).toBe(true)
    expect(at('node-audio-fm')).toMatchObject({ canRun: true, runs: true })
    // 작품 1의 Mapper는 MOCK 표시지만 결과 바퀴가 실제로 계산하고 결과에 닿음 → 주인·근거는 실제대로(6차) + 표시가 틀렸다고 알림
    expect(at('node-mapper')).toMatchObject({ evidence: 'SOURCE_VERIFIED', canRun: true, runs: true })
    expect(at('node-mapper').owner.engineId).not.toBe('mock')
    expect(k.issues.some((i) => i.code === 'mock-but-runs' && i.nodeIds.includes('node-mapper'))).toBe(true)
  })
  it('4차(Codex "실제 실행의 활성화 조건과 BFS가 같은가"): 상태 노드의 runs = SimLive.step이 그 바퀴에 실제로 계산한 것 · 안 닿아도 도는 노드(발진기·상태 식)는 "계산은 돎, 값은 안 쓰임"', () => {
    const p = structuredClone(firstArtworkProject()), c = p.composition
    const sim = Object.values(c.nodes).find((n) => isSimNode(n))!
    const loneSim = { ...structuredClone(sim), id: 'lone-sim', label: '외딴 입자' }; c.nodes['lone-sim'] = loneSim; c.nodeOrder.push('lone-sim')
    const osc = oscNode('lone-osc'); c.nodes['lone-osc'] = osc; c.nodeOrder.push('lone-osc')
    const st = exprNode('lone-state', 'prev * 0.9 + x'); c.nodes['lone-state'] = st; c.nodeOrder.push('lone-state')
    expect(isStatefulExpr(st)).toBe(true)
    const k = executionContract(p), book = new SimLive(), live = book.step(p, 1 / 60, 1 / 60)
    let checked = 0
    for (const n of k.nodes) {
      const g = c.nodes[n.nodeId]!
      if (!(isSimNode(g) || isFormNode(g) || isOscNode(g) || isStatefulExpr(g)) || n.runs === undefined) continue
      expect(n.runs, `${g.label}: 계약의 runs와 SimLive가 실제로 계산한 것`).toBe(live.has(n.nodeId)); checked++
    }
    expect(checked).toBeGreaterThanOrEqual(5)
    const at = (id: string) => k.nodes.find((n) => n.nodeId === id)!
    expect(at('lone-sim')).toMatchObject({ runs: false, used: false })
    expect(at('lone-osc')).toMatchObject({ runs: true, used: false })
    expect(at('lone-state')).toMatchObject({ runs: true, used: false })
    expect(k.issues.find((i) => i.code === 'app-not-running' && i.nodeIds.includes('lone-osc'))!.text).toMatch(/바퀴마다 계산은 돎/)
    expect(k.issues.find((i) => i.code === 'app-not-running' && i.nodeIds.includes('lone-sim'))!.text).toMatch(/지금은 계산되지 않아요/)
  })
  it('3차 불변식: 예제·외부 작품에서 한 노드가 받기와 보내기를 함께 하지 않음 · 쓰기 권한은 쓰기 길이 있는 프로그램만', () => {
    for (const p of [firstArtworkProject(), tree()]) {
      const k = executionContract(p, { structures: { td, blender, max } })
      for (const id of p.composition.nodeOrder) { const n = p.composition.nodes[id]!; expect(isMeshRead(n) && isMeshWrite(n), n.label).toBe(false) }
      for (const n of k.nodes) if (n.owner.writePermission && n.owner.engineId !== 'mock' && !n.owner.engineId.startsWith('app-')) expect(['blender', 'max', 'live', 'td']).toContain(n.owner.engineId)
      for (const n of k.nodes) if (n.role === 'read') expect(n.owner.writePermission).toBe(false)
    }
  })
  it('5차(Codex 4차 "권한을 프로그램 종류로"): 같은 프로그램이라도 값마다 어댑터 규칙대로 — 계산 주인(owner)과 앱의 묶음 책임(binding)을 따로 적음', () => {
    const p = aiCanvasProject('값마다'), c = p.composition
    const src = readNode('node-src', { program: 'td', path: '/cw_probe/probe_out', chan: 'growth' }, 'g', 0, 1)
    const ui = writeNode('node-ui', { program: 'max', path: '/max/growth_in', par: 'value', label: 'growth_in' }, 'growth_in')
    const notUi = writeNode('node-notui', { program: 'max', path: '/max/expr1', par: 'value', label: 'expr' }, 'expr')
    const clip = writeNode('node-clip', { program: 'ableton', path: '/live/t0/c1', par: 'is_playing', label: 'clip' }, 'clip')
    const knob = writeNode('node-knob', { program: 'ableton', path: '/live/t0/d0', par: 'p2', label: 'knob' }, 'knob')
    for (const n of [src, ui, notUi, clip, knob]) { c.nodes[n.id] = n; c.nodeOrder.push(n.id) }
    for (const t of ['node-ui', 'node-notui', 'node-clip', 'node-knob']) { const id = `e-${t}`; c.edges[id] = { id, source: { nodeId: 'node-src', portId: 'value' }, target: { nodeId: t, portId: 'in' } }; c.edgeOrder.push(id) }
    const mx: TdStructure = { v: 1, root: '/max', ops: [op({ path: '/max/growth_in', name: 'flonum', family: 'BOX', pars: [par('value', 0)] }), op({ path: '/max/expr1', name: 'expr', family: 'BOX' })] }
    const k = executionContract(p, { structures: { td, max: mx } }), at = (id: string) => k.nodes.find((n) => n.nodeId === id)!
    expect(at('node-ui').owner).toMatchObject({ engineId: 'max', access: 'ADAPTER_ADDRESSABLE', writePermission: true })
    expect(at('node-ui').binding).toMatchObject({ write: 'maxSet', writable: true, basis: 'structure' })
    expect(at('node-notui').owner).toMatchObject({ engineId: 'max', access: 'OBSERVABLE_ONLY', writePermission: false })
    expect(at('node-clip').owner.writePermission).toBe(false)
    expect(at('node-knob').owner.writePermission).toBe(true)
    expect(at('node-knob').binding!.runtimeRefusals.join(' ')).toMatch(/자동화/) // 실행 때만 아는 거절은 숨기지 않고 적음
    expect(at('node-src').binding).toMatchObject({ write: null, writable: false })
    const bad = k.issues.filter((i) => i.code === 'write-unsupported').flatMap((i) => i.nodeIds).sort()
    expect(bad).toEqual(['node-clip', 'node-notui'])
    // 앱 노드에는 묶음이 없음(앱이 계산) · 외부 노드는 늘 있음
    for (const n of executionContract(firstArtworkProject()).nodes) expect(n.binding).toBeUndefined()
  })
  it('5차 불변식: 예제·외부 작품에서 외부 노드의 쓰기 권한 = 어댑터 표의 판정 · 외부 작품의 보내기는 모두 실제 쓰기 길이 있음', () => {
    const t = tree(), k = executionContract(t, { structures: { td, blender, max } })
    for (const n of k.nodes) {
      const g = t.composition.nodes[n.nodeId]!
      if (!g.external) continue
      expect(n.binding, n.label).toBeDefined()
      expect(n.owner.writePermission, n.label).toBe(n.role === 'write' && n.binding!.writable)
    }
    expect(k.issues.filter((i) => i.code === 'write-unsupported')).toEqual([])
  })
  it('5차 중복 계산 오탐(외부 작품에 입력 없이 들인 Max 규칙·Blender 원리): 같은 값에서 나온 보내기가 없으면 "두 번"이라 하지 않음 · 이으면 알림', () => {
    const p = structuredClone(tree()), c = p.composition
    const rule = exprNode('node-max-rule', 'x * 2 + 1'); rule.tags = ['from-max', 'structure']
    const principle = exprNode('node-principle', 'sin(x)'); principle.tags = ['from-blender', 'principle', 'principle:p1']
    for (const n of [rule, principle]) { c.nodes[n.id] = n; c.nodeOrder.push(n.id) }
    const dup = (q: Project) => executionContract(q).issues.filter((i) => i.code === 'duplicate-compute').flatMap((i) => i.nodeIds)
    // 전에는 외부 작품이 Max·Blender로 보낸다는 것만으로 둘 다 잡혔음(AI 고치기 반복에서 '문제'로 셈 — evidence-observer)
    expect(dup(p)).toEqual([])
    // 외부 작품의 TD 받기 하나를 Max 규칙에 이으면, 같은 받기가 Max 보내기에도 가므로 알림
    const read = c.nodeOrder.find((id) => isMeshRead(c.nodes[id]) && c.nodes[id]!.external!.program === 'td')!
    c.edges['e-rule'] = { id: 'e-rule', source: { nodeId: read, portId: 'value' }, target: { nodeId: 'node-max-rule', portId: 'in' } }; c.edgeOrder.push('e-rule')
    expect(dup(p)).toEqual(['node-max-rule'])
  })
})
