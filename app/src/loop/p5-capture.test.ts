// P5 CW-500~505·507 — 실제 입자 고르기 · 한 번의 힘 vs 규칙 · 다시 돌려 원인 비교 · Closure. 등급 unit.
import { describe, expect, it } from 'vitest'
import { executeTransaction, type Op } from '../model/commands.ts'
import { createSeedProject } from '../model/seed.ts'
import type { GraphNode, Project } from '../model/types.ts'
import { extractRule, mergeSelection, objectMotion, rulesFor, selectionSize } from './object.ts'
import { simExampleProject, SIM_NODE_TEMPLATE_ID as SIM } from './particles.ts'
import { reachesResult, SimLive, pickSimParticle, replayCoherence, replayedSoundEffect, simParticlesInRect, simSelectionValid } from './sim-live.ts'
import { closureLine, closureOf } from './closure.ts'
import { readLibrary, type LibraryItem } from './library.ts'

const apply = (p: Project, ops: Op[]) => { const r = executeTransaction({ document: p, revision: 0 }, { id: 't', label: 't', origin: 'user', ops }); if (!r.ok) throw new Error(r.error.message); return r.state.document }
const run = (live: SimLive, p: Project, seconds: number) => { live.sync(p); for (let t = 0; t < seconds; t += 1 / 60) for (const { sim } of live.entries.values()) sim.step(1 / 60, { speed: 1, coupling: 0.1, noise: 0.5 }, 0.5) }

describe('CW-500 결과의 실제 입자 → 만든 노드', () => {
  it('클릭·끌기로 고른 실제 입자는 (노드, 열쇠, 번호) · 만든 곳은 그 시뮬레이션 노드 하나 · 규칙은 실제 그래프 위쪽(Mapper·바람)', () => {
    const p = simExampleProject(), live = new SimLive()
    run(live, p, 0.5)
    const sim = live.entries.get(SIM)!.sim
    const one = pickSimParticle(live, sim.x[7]! * 400, sim.y[7]! * 300, 400, 300, 2)!
    expect(one).toMatchObject({ nodeId: SIM, key: '300|11' })
    expect(one.indices.length).toBe(1)
    const rect = simParticlesInRect(live, 0, 0, 200, 300, 400, 300)
    expect(rect[0]!.indices.length).toBeGreaterThan(100)
    expect(rect[0]!.indices.every((i) => sim.x[i]! <= 0.5)).toBe(true)
    const r = rulesFor(p, { particles: [], shapes: [], sim: [one] })
    expect(r.producers).toEqual([SIM])
    expect(r.ruleNodes).toEqual(expect.arrayContaining([SIM, 'node-mapper', 'node-sensor-noise']))
  })
  it('입자 수·seed가 바뀌면(시뮬레이션 새로 시작) 고른 번호는 다른 입자 → 무효 · 만든 곳에서 빠짐', () => {
    const p = simExampleProject(), sel = { nodeId: SIM, key: '300|11', indices: [3] }
    expect(simSelectionValid(p, sel)).toBe(true)
    const q = apply(p, [{ type: 'param.set', args: { nodeId: SIM, paramId: 'seed', base: 12 } }])
    expect(simSelectionValid(q, sel)).toBe(false)
    expect(rulesFor(q, { particles: [], shapes: [], sim: [sel] }).producers).toEqual([])
  })
  it('Shift로 더하기: 같은 입자는 빠지고 다른 입자는 더해짐 · 비연속 여러 개', () => {
    const a = { particles: [], shapes: [], sim: [{ nodeId: SIM, key: 'k', indices: [1, 5] }] }
    const m = mergeSelection(a, { particles: [], shapes: [], sim: [{ nodeId: SIM, key: 'k', indices: [5, 9] }] }, true)
    expect(m.sim).toEqual([{ nodeId: SIM, key: 'k', indices: [1, 9] }])
    expect(selectionSize(m)).toBe(2)
  })
})

describe('CW-501 한 번의 힘(상태) ≠ 규칙 바꾸기(문서)', () => {
  it('nudge는 고른 입자의 지금 방향만 뒤집고 작품 문서는 그대로 · 상태 기록에 남음 · 낡은 열쇠면 아무것도 안 함', () => {
    const p = simExampleProject(), live = new SimLive(), before = JSON.stringify(p)
    run(live, p, 0.2)
    const sim = live.entries.get(SIM)!.sim, a0 = sim.a[4]!, a1 = sim.a[5]!
    expect(live.nudge({ nodeId: SIM, key: '300|11', indices: [4] }, 'reverse', 0, 1.5, 3)).toBe(1)
    expect(sim.a[4]).toBeCloseTo(a0 + Math.PI, 5)
    expect(sim.a[5]).toBe(a1)
    expect(JSON.stringify(p)).toBe(before)
    expect(live.events).toEqual([expect.objectContaining({ t: 1.5, revision: 3, nodeId: SIM, indices: [4], op: 'reverse', origin: 'user' })])
    expect(live.nudge({ nodeId: SIM, key: '300|99', indices: [4] }, 'reverse', 0, 2, 3)).toBe(0)
    expect(live.events.length).toBe(1)
  })
  it('다시 돌리기: 상태 사건을 넣으면 그 뒤 정렬도가 달라지고, 안 넣으면 원래대로(문서만으로는 그 사건이 없음)', () => {
    const p = simExampleProject()
    const plain = replayCoherence(p, SIM, { seconds: 3 })
    const ev = [{ t: 1, revision: 0, nodeId: SIM, key: '300|11', indices: Array.from({ length: 150 }, (_, i) => i), op: 'reverse' as const, amount: 0, origin: 'user' as const }]
    const withEv = replayCoherence(p, SIM, { seconds: 3, events: ev })
    expect(withEv.coherence.slice(0, 59)).toEqual(plain.coherence.slice(0, 59))
    expect(withEv.coherence.slice(61)).not.toEqual(plain.coherence.slice(61))
    expect(replayCoherence(p, SIM, { seconds: 3 }).coherence).toEqual(plain.coherence) // 결정적
    expect(plain.grade).toBe('replayed-approx')
  })
})

describe('CW-502 기록 → 고른 실제 입자의 움직임', () => {
  it('실제 입자만 골랐으면 기록된 시뮬레이션 빠르기를 쓴다(MOCK 바람 속도로 바꿔치지 않음) · 궤적은 비움', () => {
    const frames = [0, 1, 2].map((t) => ({ t, phase: t, sim: { id: SIM, coherence: 0.3, speed: 0.02 + t * 0.01 } }))
    const m = objectMotion(frames, { particles: [], shapes: [], sim: [{ nodeId: SIM, key: 'k', indices: [1] }] }, simExampleProject())
    expect(m.speed).toEqual([2, 3, 4])
    expect(m.path).toEqual([])
  })
})

describe('CW-503 상태를 거친 원인 — 다시 돌려 비교(근사)', () => {
  it('바람을 빼면 입자 force가 0 → 정렬도가 달라져 소리 조절이 달라짐(숫자) · 입자를 빼면 조절 0', () => {
    const p = simExampleProject()
    const wind = replayedSoundEffect(p, 'node-sensor-noise', ['node-audio-fm'])!
    expect(wind.grade).toBe('replayed-approx')
    expect(wind.change).toBeGreaterThan(0.001)
    const self = replayedSoundEffect(p, SIM, ['node-audio-fm'])!
    expect(self.silentWithout).toBe(true)
    expect(replayedSoundEffect(p, 'node-result', ['node-audio-fm'])).toBeNull() // 소리에 안 닿음
  })
})

describe('CW-504·505 Closure', () => {
  it('입자만 뜯으면: 바깥에서 받아야 하는 것 = Force(Mapper에서) · 상태는 담지 않음 · 보증 needs-state · 출처 지문', () => {
    const p = simExampleProject(), ids = [SIM], json = extractRule(p, ids)
    const c = closureOf(p, ids, json, 4)
    expect(c.sockets).toEqual([expect.objectContaining({ nodeId: SIM, portId: 'force', from: 'Mapper' })])
    expect(c.outlets.map((o) => o.portId).sort()).toEqual(['coherence', 'out'])
    expect(c.state).toEqual([expect.objectContaining({ slot: 'particles', carried: false })])
    expect(c).toMatchObject({ runnable: 'needs-inputs', replay: { grade: 'needs-state' }, lineage: { projectId: 'example-sim', revision: 4 } })
    expect(c.lineage.fingerprint).toMatch(/^[0-9a-f]{8}$/)
    expect(closureLine(c)).toContain('Force(원래 Mapper에서)')
  })
  it('바람·Mapper까지 같이 뜯으면 잘린 입력 없음 · 선언 없는 노드가 끼면 보증이 undeclared로 내려감(숨기지 않음)', () => {
    const p = simExampleProject(), ids = ['node-sensor-noise', 'node-mapper', SIM]
    expect(closureOf(p, ids, extractRule(p, ids), 0)).toMatchObject({ sockets: [], runnable: 'runnable' })
    const q = structuredClone(p); delete q.composition.nodes['node-mapper']!.effects
    expect(closureOf(q, ids, extractRule(q, ids), 0).replay.grade).toBe('undeclared')
  })
  it('되먹임(입자 → Mapper → 입자)을 함께 뜯어도 끝나고, 바깥 입력 노드가 있으면 needs-binding', () => {
    const p = simExampleProject()
    const mapper: GraphNode = { ...structuredClone(createSeedProject().composition.nodes['node-mapper']!), id: 'm-fb' }
    const fb = apply(p, [{ type: 'node.add', args: { node: mapper, position: { x: 0, y: 0 } } },
      { type: 'edge.connect', args: { edge: { id: 'e1', source: { nodeId: SIM, portId: 'coherence' }, target: { nodeId: 'm-fb', portId: 'in' } } } },
      { type: 'edge.connect', args: { edge: { id: 'e2', source: { nodeId: 'm-fb', portId: 'out' }, target: { nodeId: SIM, portId: 'force' } } } }])
    const c = closureOf(fb, [SIM, 'm-fb'], extractRule(fb, [SIM, 'm-fb']), 0)
    expect(c.sockets.map((s) => s.from)).toEqual(['Mapper'])
    const inp: GraphNode = { id: 'in', kind: 'source', label: '풍속계', mock: false, effects: ['external-read'], ports: [{ id: 'out', label: 'V', direction: 'out', domain: 'control' }], params: [], feedthrough: [] }
    const q = apply(p, [{ type: 'node.add', args: { node: inp, position: { x: 0, y: 0 } } }])
    expect(closureOf(q, ['in'], '{}', 0)).toMatchObject({ runnable: 'needs-binding', replay: { grade: 'needs-record' } })
  })
  it('라이브러리에 저장 → 다시 읽기: closure·고른 실제 입자·상태 사건이 그대로 · 망가진 closure는 그 칸만 버림', () => {
    const p = simExampleProject(), c = closureOf(p, [SIM], extractRule(p, [SIM]), 0)
    const item = { id: 'i1', kind: 'capture', name: 'n', nameEdited: false, folder: '', tags: [], createdAt: 1, seconds: 1, media: [], traits: { duration: 1, meanWind: 0, maxWind: 0, hesitations: 0, meanSpeed: 0 }, preview: [1], record: { t: [0, 1], wind: [0, 0], speed: [0, 0], gaps: [], truncated: false, projectJson: '{}', revision: 0 },
      object: { particles: [], shapes: [], path: [], ruleNodeIds: [SIM], includedIds: [], ruleJson: '{}', closure: c, sim: { picks: [{ nodeId: SIM, key: '300|11', indices: [2] }], stateEvents: [{ t: 0.5, revision: 0, nodeId: SIM, key: '300|11', indices: [2], op: 'reverse', amount: 0, origin: 'user' }] } } } as unknown as LibraryItem
    const store = (o: unknown) => ({ getItem: () => JSON.stringify({ version: 1, items: [o], externals: [] }) })
    const back = readLibrary(store(item)).items[0]
    expect(back?.object?.closure).toEqual(c)
    expect(back?.object?.sim?.stateEvents.length).toBe(1)
    const broken = structuredClone(item) as unknown as { object: { closure: unknown } }; broken.object.closure = { nodes: 'x' }
    const b2 = readLibrary(store(broken)).items[0]
    expect(b2?.object).toBeDefined(); expect(b2?.object?.closure).toBeUndefined()
  })
})

describe('CW-507 다시 돌리기 보증', () => {
  it('실제 입자 시뮬레이션이 있는 작품을 잡으면 구조가 같고 빈틈이 없어도 "근사" — 그 순간 상태를 담지 않는다고 말함 · MOCK 작품은 그대로 결정적', async () => {
    const { captureFidelity } = await import('./fidelity.ts')
    const { serializeProject } = await import('../model/format.ts')
    const rec = { t: [0, 1, 2], gaps: [], truncated: false, revision: 3, firstRevision: 3 }
    const sim = captureFidelity({ ...rec, projectJson: serializeProject(simExampleProject()) })
    expect(sim.level).toBe('approximate')
    expect(sim.lines.join('\n')).toContain('그 순간 상태(입자 위치·방향 등)는 담지 않음')
    expect(captureFidelity({ ...rec, projectJson: serializeProject(createSeedProject()) }).level).toBe('deterministic-mock')
  })
})

describe('CW-309 자원 수명', () => {
  it('50번 수정·실행 취소(입자 결과에서 빼기/넣기·seed 바꾸기)를 섞어도 살아 있는 시뮬레이션 = 결과에 이어진 수, 만든 수 − 지운 수 = 살아 있는 수', async () => {
    const { createDocumentStore } = await import('../model/history.ts')
    const store = createDocumentStore(simExampleProject()), live = new SimLive()
    let r = 3
    for (let i = 0; i < 50; i++) {
      r = (r * 48271) % 2147483647
      const k = r % 3
      if (k === 0) store.dispatch({ id: `d${i}`, label: 'x', origin: 'user', ops: [{ type: 'param.set', args: { nodeId: SIM, paramId: 'seed', base: r % 999 } }] })
      else if (k === 1 && store.getSnapshot().document.composition.edges['edge-sim-result']) store.dispatch({ id: `c${i}`, label: 'x', origin: 'user', ops: [{ type: 'edge.disconnect', args: { edgeId: 'edge-sim-result' } }] })
      else store.undo()
      live.sync(store.getSnapshot().document)
      // PD-05 이후: 그림에서 빼도 정렬도가 소리(→ 결과)로 가면 시뮬레이션은 계속 돈다(전에는 멈춰 소리가 0을 받는 거짓). 수는 '결과에 닿는' 시뮬레이션 수
      const doc = store.getSnapshot().document, want = reachesResult(doc, SIM) ? 1 : 0
      expect(live.entries.size).toBe(want)
      expect(live.counters.created - live.counters.released).toBe(want)
    }
    expect(live.counters.created).toBeGreaterThan(5)
  })
})
