import { describe, expect, it } from 'vitest'
import { createSeedProject } from '../model/seed.ts'
import { BLENDER_PICTURE, TD_FROM_BLENDER, plan, planText, supportLine } from './plan.ts'
import { createDocumentStore } from '../model/history.ts'
import { externalNodeId } from '../model/links.ts'
import { MAX_VOICES as MAX_VOICES_FOR_TEST } from './fm.ts'
import type { LinkRoute, Project } from '../model/types.ts'
import { parseProject, serializeProject } from '../model/session.ts'
import { firstArtworkProject } from './artwork.ts'
import { FORM_NODE_TEMPLATE_ID as FORM } from './form3d.ts'
import { SIM_NODE_TEMPLATE_ID as SIM, isSimNode, simExampleProject } from './particles.ts'
import { rulesFor } from './object.ts'
import { buildAssembly, cutFragment } from './cut.ts'
import { defaultMapping, observedRange } from './port-map.ts'
import { SimLive, liveFormIds, liveSimIds } from './sim-live.ts'

const route = (id: string, on = true): LinkRoute => ({ id, from: { path: '/cw_signals/out', chan: 'wind' }, to: { path: '/objects/Cube', par: 'scale', label: 'Cube 크기' }, inMin: 0, inMax: 1, outMin: 0, outMax: 2, round: false, on })

describe('UCR-DESIGN-01 plan: 그래프와 외부 잇기를 하나의 인과 그래프로', () => {
  it('예제: 노드마다 실제 실행자, Mapper는 실제 소리와 MOCK 그림 둘 다', () => {
    const p = plan(createSeedProject())
    const ex = Object.fromEntries(p.nodes.map((n) => [n.id, n.executors]))
    expect(ex['node-result']).toEqual(['result'])
    expect(ex['node-audio-fm']).toEqual(['web-audio'])
    expect(ex['node-mapper']).toEqual(['web-audio', 'orbit'])
    expect(ex['node-particle-motion']).toEqual(['orbit'])
    expect(p.edges.filter((e) => e.kind === 'graph')).toHaveLength(5)
    // 새 작품의 기본: Blender 화면 → TD 안 우리 단계(결과 = 이어진 작업물), 겹쳐 보기는 인과가 아님
    expect(p.edges.filter((e) => e.kind !== 'graph')).toEqual([{ from: BLENDER_PICTURE, to: TD_FROM_BLENDER, kind: 'td-input', on: true, ref: 'blenderToTd' }])
  })

  it('외부 잇기는 TD 채널 → Blender 값의 앱 중계 연결, 꺼진 잇기도 꺼짐으로 보임', () => {
    const store = createDocumentStore(createSeedProject())
    expect(store.dispatch({ id: 't', label: 't', origin: 'user', ops: [{ type: 'link.route.add', args: { route: route('r1') } }, { type: 'link.route.add', args: { route: route('r2', false) } }, { type: 'link.blenderToTd.set', args: { on: false } }] }).ok).toBe(true)
    const p = plan(store.getCommittedState().document)
    const td = externalNodeId({ program: 'td', path: '/cw_signals/out', chan: 'wind' }), bl = externalNodeId({ program: 'blender', path: '/objects/Cube', par: 'scale', label: '' })
    const relay = p.edges.filter((e) => e.kind === 'app-relay')
    // v3: 잇기는 그래프 안 — TD 채널 노드 → 잇기 노드(앱 중계) → Blender 값 노드, 꺼진 잇기는 꺼짐
    expect(relay.map((e) => [e.from, e.to, e.on])).toEqual([[td, 'r1', true], ['r1', bl, true], [td, 'r2', false], ['r2', bl, false]])
    const ex = new Map(p.nodes.map((n) => [n.id, n.executors]))
    expect([ex.get(td), ex.get('r1'), ex.get(bl)]).toEqual([['td'], ['relay'], ['blender']]) // 같은 끝은 한 노드
    expect(p.edges.some((e) => e.kind === 'td-input')).toBe(false)
  })

  it('결과에 안 이어진 노드는 실행자가 없고 이유가 있다, 목소리 상한을 넘은 소리도', () => {
    const doc = createSeedProject()
    const fm = doc.composition.nodes['node-audio-fm']!
    for (let i = 0; i < MAX_VOICES_FOR_TEST + 1; i++) {
      const id = `fm${i}`
      doc.composition.nodes[id] = { ...structuredClone(fm), id }; doc.composition.nodeOrder.push(id)
      doc.composition.edges[`e${i}`] = { id: `e${i}`, source: { nodeId: id, portId: 'out' }, target: { nodeId: 'node-result', portId: 'audio' } }; doc.composition.edgeOrder.push(`e${i}`)
    }
    const p = plan(doc)
    const last = p.nodes.find((n) => n.id === `fm${MAX_VOICES_FOR_TEST}`)!
    expect(last.executors).toEqual([])
    expect(last.why[0]).toContain('목소리 상한')
    expect(planText(p)).toContain('[none]')
  })
})

describe('Q-20 한 노드가 무엇을 바꾸나', () => {
  it('읽는 실행자와 결과까지 가장 짧은 길, 끊기면 길 없음', async () => {
    const { influence } = await import('./plan.ts')
    const doc = createSeedProject()
    const r = influence(plan(doc), 'node-sensor-noise')
    expect(r.executors).toEqual(['web-audio', 'orbit'])
    expect(r.path).toEqual(['node-sensor-noise', 'node-mapper', 'node-audio-fm', 'node-result'])
    delete doc.composition.edges['edge-sensor-mapper']; doc.composition.edgeOrder = doc.composition.edgeOrder.filter((x) => x !== 'edge-sensor-mapper')
    const cut = influence(plan(doc), 'node-sensor-noise')
    expect(cut.path).toBeNull()
    expect(cut.executors).toEqual([]) // MOCK-REMOVE-01: 끊긴 센서는 아무도 안 읽음(전에는 MOCK 그림이 이름으로 읽었음)
    expect(influence(plan(doc), 'nope')).toEqual({ executors: [], why: [], path: null, outside: null })
  })
})

// PK-10-plan-form-reach(I2 2026-11-09): 뜯은 3D 표면을 다른 작품에 붙여 소리에만 이으면(Energy → FM mod) 표면은 실제로 돈다(SimLive liveFormIds).
// 그 표면 Push 앞에 끼운 범위 바꾸기 노드가 "결과에 아직 반영 안 됨"으로 보이면 거짓 표시.
describe('PK-10 소리로만 결과에 닿는 3D 형태 — 그 입력 위쪽도 실행자 form', () => {
  it('붙인 표면 Push 앞 범위 바꾸기 노드: executors에 form, "결과에 아직 반영 안 됨" 아님 · 표면은 그림에는 안 그림이라고 말함', () => {
    const A = firstArtworkProject()
    const r0 = rulesFor(A, { particles: [], shapes: [], form: [{ nodeId: FORM, key: '4|5', vertex: 0 }] })
    const frag = cutFragment(A, r0.producers, r0.ruleNodes, [], { cutOut: [SIM, 'node-sensor-noise', 'node-mapper', 'node-osc-beat'], carry: [] }, 0)
    const re = parseProject(serializeProject(simExampleProject()).replaceAll('"node-', '"b-node-').replaceAll('"edge-', '"b-edge-'))
    if (!re.ok) throw new Error(re.error.message)
    const B = { ...re.document, id: 'other-b-work' }
    const key = `${FORM}.push`, m = defaultMapping({ src: observedRange([0, 1], '시험'), dst: observedRange([0, 2], '시험'), srcName: 'B', dstName: 'A' })
    expect(m.mode).toBe('range')
    const a = buildAssembly(B, frag.ruleJson, {}, frag.closure, { sockets: { [key]: { nodeId: 'b-node-mapper', portId: 'out' } }, outlets: { [`${FORM}.energy`]: { nodeId: 'b-node-audio-fm', portId: 'mod' } }, maps: { [key]: m } }, 'pf', [])
    const pasted = a.idOf.get(FORM)!, mid = a.mappings.get(key)!
    expect(liveFormIds(a.after)).toContain(pasted) // 실제로 돈다(소리로 결과에 닿음)
    const p = plan(a.after), at = (id: string) => p.nodes.find((n) => n.id === id)!
    expect(at(mid).executors).toContain('form')
    expect(at(mid).why.join()).not.toMatch(/아직 반영 안 됨/)
    expect(at(pasted).executors).toContain('form')
    expect(at(pasted).why[at(pasted).executors.indexOf('form')]).toMatch(/그림에는 안 그림/)
  })
})

// R0-SIMREACH-01(2026-11-11): 입자 예제에서 그림 연결(edge-sim-result)만 끊고 정렬도 → 소리(edge-sim-fm)는 남기면 입자는 계속 돈다(SimLive liveSimIds).
// plan이 그림 길(resultSimIds)만 보면 입자와 그 force 위쪽(Mapper·Sensor/Noise)이 "결과에 아직 반영 안 됨"으로 보인다 — 거짓 표시.
describe('R0-SIMREACH-01 소리로만 결과에 닿는 입자 시뮬레이션 — plan은 SimLive와 같은 판정', () => {
  const without = (...ids: string[]) => { const doc = simExampleProject(); for (const id of ids) { delete doc.composition.edges[id]; doc.composition.edgeOrder = doc.composition.edgeOrder.filter((x) => x !== id) } return doc }
  const rows = (doc: Project) => plan(doc).nodes.map((n) => [n.id, n.executors, n.why])
  const line = (doc: Project, id: string) => supportLine(doc.composition.nodes[id]!, plan(doc).nodes.find((n) => n.id === id)!.executors)
  const DRAWN = '결과의 그림 입력에 이어짐 → 실제 입자 시뮬레이션(CPU, 상태 있음)', UP = '실제 입자 시뮬레이션의 force 입력 위쪽(연결대로 계산)', OFF = '결과가 이 노드를 읽지 않음(결과에 아직 반영 안 됨)'
  const FIXED = [['node-audio-fm', ['web-audio'], ['결과의 소리 입력에 이어짐 → 실제 소리(Web Audio)']], ['node-result', ['result'], ['결과(Result) 출력']], ['blender:picture', ['blender'], ['Blender가 그림']], ['td:/cw_probe/from_blender', ['td'], ['TD가 받아 합성(결과 = 둘이 이어진 작업물)']]]

  it('AC-01 그림 연결만 끊음: 입자는 실행자 sim(계산함·그림에는 안 그림), Mapper·Sensor/Noise도 sim — "아직 반영 안 됨" 아님', () => {
    const B = without('edge-sim-result'), p = plan(B), at = (id: string) => p.nodes.find((n) => n.id === id)!
    const live = new SimLive()
    live.step(B, 1 / 60, 1 / 60)
    expect(live.entries.has(SIM)).toBe(true) // 실제로 돈다(정렬도가 소리로 결과에 닿음)
    expect(at(SIM).executors).toEqual(['web-audio', 'sim'])
    const why = at(SIM).why[at(SIM).executors.indexOf('sim')]
    expect(why).toMatch(/실제 입자 시뮬레이션이 상태를 계산/)
    expect(why).toMatch(/그림에는 안 그림/)
    expect(why).not.toBe(DRAWN)
    for (const id of ['node-mapper', 'node-sensor-noise']) {
      expect(at(id).executors).toEqual(['sim'])
      expect(at(id).why).toEqual([UP])
    }
    expect(p.nodes.map((n) => n.why.join()).join()).not.toMatch(/아직 반영 안 됨/)
    expect(line(B, SIM)).toBe('visual · 실제 입자 시뮬레이션 · 정렬도가 실제 소리 조절')
    expect(line(B, 'node-mapper')).toBe('mapper · 실제 입자 시뮬레이션 조절에 쓰임')
    expect(line(B, 'node-sensor-noise')).toBe('source · 실제 입자 시뮬레이션 조절에 쓰임') // MOCK-REMOVE-01: 잡음은 정해진 식(Mock 신호 아님)
  })

  it('AC-01 plan의 입자 실행자 = liveSimIds = SimLive.sync가 실제로 돌리는 입자(여섯 작품 상태 모두)', () => {
    for (const doc of [simExampleProject(), without('edge-sim-result'), without('edge-sim-fm'), without('edge-sim-result', 'edge-sim-fm'), firstArtworkProject(), createSeedProject()]) {
      const planned = plan(doc).nodes.filter((n) => n.executors.includes('sim') && isSimNode(doc.composition.nodes[n.id])).map((n) => n.id)
      expect(planned).toEqual(liveSimIds(doc))
      expect(planned).toEqual(new SimLive().sync(doc))
    }
  })

  it('AC-02 결과로 가는 길이 하나도 없으면 입자와 그 입력 위쪽은 그대로 "결과에 아직 반영 안 됨"', () => {
    const C = without('edge-sim-result', 'edge-sim-fm')
    expect(new SimLive().sync(C)).toEqual([])
    expect(rows(C)).toEqual([['node-sensor-noise', [], [OFF]], ['node-mapper', [], [OFF]], [SIM, [], [OFF]], ...FIXED])
    expect(line(C, 'node-mapper')).toBe('mapper · 실제') // MOCK-REMOVE-01: 'Mock' 대신 — 결과에 반영 안 됨은 rows의 OFF가 말함
  })

  it('AC-02 원래 예제(그림 + 소리)와 그림만 남긴 예제의 plan은 고치기 전 그대로', () => {
    expect(rows(simExampleProject())).toEqual([['node-sensor-noise', ['sim'], [UP]], ['node-mapper', ['sim'], [UP]], [SIM, ['web-audio', 'sim'], ['실제 소리 조절 입력의 위쪽(연결대로 계산)', DRAWN]], ...FIXED])
    expect(rows(without('edge-sim-fm'))).toEqual([['node-sensor-noise', ['sim'], [UP]], ['node-mapper', ['sim'], [UP]], [SIM, ['sim'], [DRAWN]], ...FIXED])
  })

  it('AC-02 계산 못 하는 입력은 그림에 안 이어도 올려 주지 않음(그림에 이은 때와 같은 판정)', () => {
    const broken = (doc: Project) => { doc.composition.nodes['node-mapper']!.kind = 'visual'; return doc } // 조절로 계산 못 하는 종류
    const drawn = plan(broken(simExampleProject())), sound = plan(broken(without('edge-sim-result')))
    for (const id of ['node-mapper', 'node-sensor-noise']) expect(sound.nodes.find((n) => n.id === id)).toEqual(drawn.nodes.find((n) => n.id === id))
    expect(sound.nodes.find((n) => n.id === 'node-mapper')!.executors).not.toContain('sim')
  })

  it('AC-04 읽기만: plan을 계산해도 작품·revision·시뮬레이션 숫자가 그대로', () => {
    const B = without('edge-sim-result'), before = serializeProject(B)
    plan(B)
    expect(serializeProject(B)).toBe(before)
    const store = createDocumentStore(B), snap = store.getSnapshot() // 얼린 작품(쓰려 하면 던짐)
    expect(() => plan(snap.document)).not.toThrow()
    expect(store.getSnapshot()).toBe(snap)
    expect(store.getSnapshot().committedRevision).toBe(0)
    const run = (look: boolean) => {
      const live = new SimLive(), out: [string, number][][] = []
      for (let i = 1; i <= 120; i++) { if (look) plan(B); out.push([...live.step(B, i / 60, 1 / 60)]) }
      const e = live.entries.get(SIM)!
      return { out, x: Array.from(e.sim.x), y: Array.from(e.sim.y), a: Array.from(e.sim.a) }
    }
    expect(run(true)).toEqual(run(false))
  })
})
