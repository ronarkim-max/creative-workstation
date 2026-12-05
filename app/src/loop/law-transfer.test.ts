/**
 * LAW-TRANSFER-01 — 식 노드의 규칙만 다른 매체 입력에 쓰기(E1 unit — 결과 바퀴와 같은 SimLive.step·controlAt).
 * 씨앗 작품(센서 → Mapper → 소리 FM + 입자)에 식 노드 하나(센서 → 식 → 소리 motion)를 더하고, 그 규칙을 입자(그림) Force에 씀.
 */
import { describe, expect, it } from 'vitest'
import { createSeedProject } from '../model/seed.ts'
import { executeTransaction } from '../model/commands.ts'
import { createDocumentStore } from '../model/history.ts'
import type { Project } from '../model/types.ts'
import { exprNode } from './templates.ts'
import { buildLawTransfer, lawTargets, LAW_TRANSFER_TAG } from './law-transfer.ts'
import { mapNumber } from './port-map.ts'

function withLaw(source = 'sin(x * 6) * 0.5 + 0.5'): Project {
  const p = createSeedProject()
  const r = executeTransaction({ document: p, revision: 0 }, { id: 't', label: 't', origin: 'user', ops: [
    { type: 'node.add', args: { node: { ...exprNode('law', source), label: '접힘 규칙' }, position: { x: 260, y: 360 } } },
    { type: 'edge.connect', args: { edge: { id: 'e-in', source: { nodeId: 'node-sensor-noise', portId: 'out' }, target: { nodeId: 'law', portId: 'in' } } } },
    { type: 'edge.connect', args: { edge: { id: 'e-out', source: { nodeId: 'law', portId: 'out' }, target: { nodeId: 'node-audio-fm', portId: 'motion' } } } },
  ] })
  if (!r.ok) throw Error(r.error.message)
  return r.state.document
}

describe('LAW-TRANSFER-01 원리만 다른 매체에', () => {
  it('후보: 다른 매체가 앞 · 이미 받는 곳·입력 쪽(고리)은 빼고 이유', () => {
    const t = lawTargets(withLaw(), 'law')
    expect(t.ok).toBe(true)
    expect(t.from.media).toEqual(['소리'])
    expect(t.targets[0]!.otherMedia).toBe(true)
    expect(t.targets.find((x) => x.nodeId === 'node-particle-motion' && x.portId === 'force')).toMatchObject({ media: '그림', replaces: 'Mapper' })
    expect(t.excluded.find((x) => x.label.startsWith('Audio FM · Motion'))?.why).toContain('이미')
    expect(t.targets.some((x) => x.nodeId === 'node-audio-fm' && x.portId === 'motion')).toBe(false)
  })
  it('식 노드가 아니면 이유와 함께 거절', () => {
    expect(lawTargets(withLaw(), 'node-mapper')).toMatchObject({ ok: false })
  })
  it('규칙 글 그대로 · 같은 입력 · 범위는 받던 범위로(MAP-02 재구성) · 원래 작품 그대로 · 실행 취소 한 번', () => {
    const p = withLaw()
    const tr = buildLawTransfer(p, 'law', { nodeId: 'node-particle-motion', portId: 'force' }, 'k1')
    const n = tr.after.composition.nodes[tr.lawId]!
    expect(n.code?.source).toBe(p.composition.nodes['law']!.code!.source)
    expect(n.tags).toContain(LAW_TRANSFER_TAG)
    expect(tr.lawCheck.compared).toBeGreaterThan(50)
    expect(tr.lawCheck.maxAbs).toBe(0)
    // 원래 연결 그대로
    expect(tr.after.composition.edges['e-out']).toBeDefined()
    expect(tr.mapping.basis).toBe('MAP-02')
    expect(tr.mappingId).not.toBeNull()
    // 받는 값이 받던 범위 안으로(선형 맞춤 — 식 출력의 최소·최대가 받던 최소·최대로)
    expect(mapNumber(tr.mapping, tr.mapping.inMin)).toBeCloseTo(tr.received.before!.min, 9)
    expect(tr.received.after!.min).toBeGreaterThanOrEqual(tr.received.before!.min - 1e-9)
    expect(tr.received.after!.max).toBeLessThanOrEqual(tr.received.before!.max + 1e-9)
    const g = Object.fromEntries(tr.diffs.map((d) => [d.what, d.grade]))
    expect(g).toMatchObject({ '규칙(식 글)': '실제', '값 범위': '재구성', '매체': '실제', '원래 작품': '실제' })
    // 실행 취소 한 번 = 원래로
    const store = createDocumentStore(p)
    expect(store.dispatch({ id: 'x', label: 'x', origin: 'user', ops: tr.ops }).ok).toBe(true)
    expect(store.getSnapshot().document.composition.nodes[tr.lawId]).toBeDefined()
    expect(store.undo().ok).toBe(true)
    expect(store.getSnapshot().document).toEqual(p)
  })
  it('받던 값이 한 값뿐(이어진 곳 없음)이면 범위를 정하지 않고 추정으로 표시', () => {
    const tr = buildLawTransfer(withLaw(), 'law', { nodeId: 'node-particle-motion', portId: 'motion' }, 'k2')
    expect(tr.mapping.mode).toBe('none')
    expect(tr.mappingId).toBeNull()
    expect(tr.diffs.find((d) => d.what === '값 범위')!.grade).toBe('추정')
  })
  it('시간 상태 식은 "처음부터"를 추정으로 밝힘', () => {
    const tr = buildLawTransfer(withLaw('prev * 0.9 + x * 0.1'), 'law', { nodeId: 'node-particle-motion', portId: 'force' }, 'k3')
    expect(tr.diffs.find((d) => d.what.startsWith('시간 상태'))?.grade).toBe('추정')
  })
  it('후보 객체를 그대로 넘겨도 연결에는 노드·포트만(화면이 고른 것 그대로)', () => {
    const p = withLaw(), t = lawTargets(p, 'law').targets.find((x) => x.portId === 'force')!
    const tr = buildLawTransfer(p, 'law', t, 'k5')
    expect(Object.keys(tr.after.composition.edges['law-k5-out']!.target).sort()).toEqual(['nodeId', 'portId'])
  })
  it('식의 입력 쪽에 쓰면 고리라 거절', () => {
    const p = withLaw()
    expect(() => buildLawTransfer(p, 'law', { nodeId: 'node-sensor-noise', portId: 'x' }, 'k4')).toThrow()
  })
})
