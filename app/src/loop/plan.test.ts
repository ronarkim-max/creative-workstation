import { describe, expect, it } from 'vitest'
import { createSeedProject } from '../model/seed.ts'
import { BLENDER_PICTURE, TD_FROM_BLENDER, plan, planText } from './plan.ts'
import { createDocumentStore } from '../model/history.ts'
import { externalNodeId } from '../model/links.ts'
import { MAX_VOICES as MAX_VOICES_FOR_TEST } from './fm.ts'
import type { LinkRoute } from '../model/types.ts'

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
