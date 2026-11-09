import { describe, expect, it } from 'vitest'
import { createSeedProject } from '../model/seed.ts'
import { BLENDER_PICTURE, TD_FROM_BLENDER, plan, planText } from './plan.ts'
import { createDocumentStore } from '../model/history.ts'
import { externalNodeId } from '../model/links.ts'
import { MAX_VOICES as MAX_VOICES_FOR_TEST } from './fm.ts'
import type { LinkRoute } from '../model/types.ts'
import { parseProject, serializeProject } from '../model/session.ts'
import { firstArtworkProject } from './artwork.ts'
import { FORM_NODE_TEMPLATE_ID as FORM } from './form3d.ts'
import { SIM_NODE_TEMPLATE_ID as SIM, simExampleProject } from './particles.ts'
import { rulesFor } from './object.ts'
import { buildAssembly, cutFragment } from './cut.ts'
import { defaultMapping, observedRange } from './port-map.ts'
import { liveFormIds } from './sim-live.ts'

const route = (id: string, on = true): LinkRoute => ({ id, from: { path: '/cw_signals/out', chan: 'wind' }, to: { path: '/objects/Cube', par: 'scale', label: 'Cube 크기' }, inMin: 0, inMax: 1, outMin: 0, outMax: 2, round: false, on })

describe('UCR-DESIGN-01 plan: 그래프와 외부 잇기를 하나의 인과 그래프로', () => {
  it('예제: 노드마다 실제 실행자, Mapper는 실제 소리와 MOCK 그림 둘 다', () => {
    const p = plan(createSeedProject())
    const ex = Object.fromEntries(p.nodes.map((n) => [n.id, n.executors]))
    expect(ex['node-result']).toEqual(['result'])
    expect(ex['node-audio-fm']).toEqual(['web-audio'])
    expect(ex['node-mapper']).toEqual(['web-audio', 'mock-visual'])
    expect(ex['node-particle-motion']).toEqual(['mock-visual'])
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
    expect(r.executors).toEqual(['web-audio', 'mock-visual'])
    expect(r.path).toEqual(['node-sensor-noise', 'node-mapper', 'node-audio-fm', 'node-result'])
    delete doc.composition.edges['edge-sensor-mapper']; doc.composition.edgeOrder = doc.composition.edgeOrder.filter((x) => x !== 'edge-sensor-mapper')
    const cut = influence(plan(doc), 'node-sensor-noise')
    expect(cut.path).toBeNull()
    expect(cut.executors).toEqual(['mock-visual']) // MOCK 그림은 여전히 이름으로 읽음(정직하게 보임)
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
