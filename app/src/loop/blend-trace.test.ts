/**
 * TRACE-01 계산 시험(가짜 장면·가짜 꺼 보기 결과 — 진짜 Blender 확인은 integrations/tests/test_blender_trace.py · e2e blend-trace-real).
 * 확인: 등급이 자동으로 붙는가(구조 길 있음 = 확정 · 꺼 본 것 = 측정(변화 없음 포함) · 길 없음/이름만/같이 움직임 = 추정) · 측정이 생기면 그 줄이 바뀌는가 ·
 * 몫(%)을 지어내지 않는가 · 꺼 보기 결과 → 음악 값(잇기 범위) · PCM 차이 · 작품에 남기는 기록 모양이 model 검사를 통과하는가.
 */
import { describe, expect, it } from 'vitest'
import type { Ablation, BlendScene, GnGroup, Measure, ObjectTrace } from './blend-sidecar.ts'
import { causeChain, coMoving, crossMedia, effectOn, paramDiffs, pcmDiff, similarNames, toRecord, upstreamOfOutput } from './blend-trace.ts'
import type { BlendLinks } from './blend-link.ts'
import { tracesProblem } from '../model/blend.ts'

const sock = (name: string, index: number, dir: 'in' | 'out') => ({ name, index, dir, type: 'VALUE', linked: false, editable: false })
const node = (name: string, type: string, group?: string) => ({ name, type, label: '', location: [0, 0] as [number, number], inputs: [sock('In', 0, 'in')], outputs: [sock('Out', 0, 'out')], ...(group ? { group } : {}) })
const link = (a: string, b: string, sa = 'Out', sb = 'In') => ({ from: { node: a, socket: sa, dir: 'out' as const, index: 0 }, to: { node: b, socket: sb, dir: 'in' as const, index: 0 } })
const group: GnGroup = {
  name: 'G', nodes: [node('Group Input', 'NodeGroupInput'), node('Group Output', 'NodeGroupOutput'), node('Ball', 'GeometryNodeMeshIcoSphere'), node('Raise', 'GeometryNodeGroup', 'Inner'), node('Idle', 'ShaderNodeMath')],
  links: [link('Group Input', 'Ball', 'Radius'), link('Ball', 'Raise'), link('Raise', 'Group Output'), link('Group Input', 'Idle', 'Unused')],
  interface: [{ name: 'Radius', index: 0, type: 'NodeSocketFloat', dir: 'in', value: 1 }, { name: 'Unused', index: 1, type: 'NodeSocketFloat', dir: 'in', value: 0.25 }, { name: 'Geometry', index: 0, type: 'NodeSocketGeometry', dir: 'out' }],
}
const scene: BlendScene = { file: { name: 's.blend', sha256: 'a'.repeat(64), blenderVersion: '5.3.0' }, groups: [group], missing: [], unsupported: [],
  objects: [{ name: 'Shell', type: 'MESH', modifiers: [{ name: 'GeometryNodes', type: 'NODES', group: 'G' }], location: [0, 0, 0] }, { name: 'Shell.001', type: 'MESH', modifiers: [], location: [1, 0, 0] }, { name: 'Lamp', type: 'LIGHT', modifiers: [], location: [0, 0, 5] }] }
const base: Measure[] = [{ name: 'area', object: 'Shell', value: 12 }, { name: 'bbox-height', object: 'Shell', value: 2 }]
const ablation: Ablation = { ref: { object: 'Shell', modifier: 'GeometryNodes', group: 'G' }, base: { measures: base, hash: 'h' }, restored: true, results: [
  { id: 'node:Ball', kind: 'node-mute', label: 'Ball', onPath: true, changed: true, effects: [{ object: 'Shell', gone: true }], measures: [] },
  { id: 'node:Raise', kind: 'node-mute', label: 'Raise', onPath: true, changed: true, effects: [{ object: 'Shell', vertsFrom: 42, vertsTo: 42, rms: 0.5, max: 0.5, rmsRel: 0.14 }], measures: [{ name: 'area', object: 'Shell', value: 12 }, { name: 'bbox-height', object: 'Shell', value: 2 }] },
  { id: 'node:Idle', kind: 'node-mute', label: 'Idle', onPath: false, changed: false, effects: [{ object: 'Shell', vertsFrom: 42, vertsTo: 42, rms: 0, max: 0, rmsRel: 0 }], measures: base },
  { id: 'input:Radius', kind: 'input-default', label: 'Radius', from: 2, to: 1, changed: true, effects: [{ object: 'Shell', vertsFrom: 42, vertsTo: 42, rms: 1, max: 1, rmsRel: 0.28 }], measures: [{ name: 'area', object: 'Shell', value: 3 }, { name: 'bbox-height', object: 'Shell', value: 1 }] },
  { id: 'input:Unused', kind: 'input-default', label: 'Unused', from: 0.25, to: 0.25, skipped: '이미 기본값' },
] }
const links: BlendLinks = { inputs: [{ id: 'in-1', source: { kind: 'step-envelope', trackId: 'tr-kick' }, ref: ablation.ref, input: 'Radius', map: { inMin: 0, inMax: 1, outMin: 0.5, outMax: 2 } }],
  outputs: [{ id: 'out-1', measure: 'area', object: 'Shell', target: { trackId: 'tr-bass', moduleId: 'm-fm', param: 'index' }, map: { inMin: 0, inMax: 12, outMin: 1, outMax: 7 } }] }
const trace: ObjectTrace = { object: 'Shell', type: 'MESH', visible: true, cameras: [], rows: [
  { kind: 'data', name: 'ShellMesh', grade: 'structure', why: '메시 데이터', sharedWith: ['ShellTwin'] },
  { kind: 'modifier', name: 'GeometryNodes', grade: 'structure', why: '모디파이어 1번째', index: 0, modType: 'NODES', group: 'G' },
  { kind: 'modifier-ref', name: 'Seed', grade: 'structure', why: '노드가 가리킴', idType: 'Object', modifier: 'GeometryNodes' },
  { kind: 'instance-geometry', name: 'Shell', grade: 'measured', why: '모양 9번', count: 9 },
] }

describe('TRACE-01 원인 사슬', () => {
  it('구조만: 출력까지 길이 있으면 확정 · 길이 없는 노드·입력은 추정(원인으로 확인 못 함) · 이름만 비슷한 물체는 추정', () => {
    const c = causeChain({ object: 'Shell', scene, links, trackName: (id) => (id === 'tr-kick' ? '킥' : id) })
    const by = new Map(c.rows.map((r) => [r.id, r]))
    expect(by.get('node:Ball')!.grade).toBe('structure')
    expect(by.get('node:Raise')!.why).toContain('안쪽 그룹 Inner')
    expect(by.get('node:Idle')!.grade).toBe('estimated')
    expect(by.get('node:Idle')!.why).toContain('길이 구조에 없어요')
    expect(by.get('input:Radius')!.grade).toBe('structure')
    expect(by.get('input:Unused')!.grade).toBe('estimated')
    expect(by.has('input:Geometry')).toBe(false)
    expect(by.get('guess:name:Shell.001')).toMatchObject({ grade: 'estimated' })
    expect(by.has('guess:name:Lamp')).toBe(false)
    expect(by.get('link-in:in-1')).toMatchObject({ grade: 'structure', medium: '음악', from: '트랙 킥의 박', to: '입력 Radius' })
    expect(by.get('link-out:out-1')).toMatchObject({ grade: 'structure', medium: '소리' })
    expect(c.counts.measured).toBe(0)
    expect(c.ref).toEqual(ablation.ref)
    expect([...upstreamOfOutput(group)].sort()).toEqual(['Ball', 'Group Input', 'Raise'])
  })
  it('꺼 보기 결과가 오면 그 줄이 측정으로: 바뀐 것 · 안 바뀐 것(변화 없음도 측정) · 건너뛴 것은 구조 그대로 — 몫(%)은 만들지 않음', () => {
    const c = causeChain({ object: 'Shell', scene, links, ablation, trace })
    const by = new Map(c.rows.map((r) => [r.id, r]))
    expect(by.get('node:Ball')).toMatchObject({ grade: 'measured', effect: { changed: true, summary: '이 물체의 메시가 사라짐' } })
    expect(by.get('node:Raise')!.effect).toMatchObject({ changed: true, rmsRel: 0.14 })
    expect(by.get('node:Raise')!.why).toContain('정점 이동 평균 0.5')
    expect(by.get('node:Idle')).toMatchObject({ grade: 'measured', effect: { changed: false } }) // 추정이던 줄이 측정(변화 없음)으로
    expect(by.get('input:Radius')!.effect).toMatchObject({ changed: true, areaRel: -0.75 })
    expect(by.get('input:Unused')!.grade).toBe('structure')
    expect(by.get('input:Unused')!.why).toContain('건너뜀(이미 기본값)')
    expect(JSON.stringify(c.rows)).not.toMatch(/share|몫/)
    // 사이드카가 읽은 물체 구조 줄 + 모양을 찍어 냈는데 원본을 모를 때의 추정 줄
    expect(by.get('obj:modifier-ref:Seed:')).toMatchObject({ grade: 'structure', from: 'Seed', to: 'Shell' })
    expect(by.get('guess:instance:Seed')!.grade).toBe('estimated')
    expect(by.get('guess:instance:Seed')!.why).toContain('평가로는 확인되지 않음')
    expect(c.counts.structure + c.counts.measured + c.counts.estimated).toBe(c.rows.length)
    expect(c.counts.estimated).toBeGreaterThanOrEqual(2)
  })
  it('다른 물체의 꺼 보기 결과는 쓰지 않음 · GN 없는 물체는 구조 줄만(지어내지 않음)', () => {
    const c = causeChain({ object: 'Shell.001', scene, ablation })
    expect(c.ref).toBeNull()
    expect(c.rows.every((r) => !r.ablatable)).toBe(true)
    expect(c.notes.join()).toContain('Geometry Nodes가 없어요')
    expect(c.counts.measured).toBe(0)
  })
  it('effectOn: 결과에 그 물체가 없으면 변화 없음 · 건너뛴 것은 null', () => {
    expect(effectOn(ablation.results[4]!, 'Shell', base)).toBeNull()
    expect(effectOn({ id: 'x', kind: 'node-mute', label: 'x', changed: true, effects: [{ object: 'Other', gone: true }] }, 'Shell', base)).toMatchObject({ changed: false })
  })
  it('같이 움직임: 구조 관계가 없으면 추정(원인이라 하지 않음), 있으면 측정 · 안 움직인 물체는 줄 없음', () => {
    const samples = [0.1, 0.4, 0.7, 1].map((v) => ({ input: v, measures: [{ name: 'area' as const, object: 'Shell', value: v * 3 }, { name: 'bbox-height' as const, object: 'Twin', value: 2 + v }, { name: 'area' as const, object: 'Rock', value: 5 }, { name: 'area' as const, object: 'Kid', value: 9 - v }] }))
    const rows = coMoving(samples, 'Shell', new Set(['Kid']))
    expect(rows.map((r) => [r.to, r.grade])).toEqual([['Twin', 'estimated'], ['Kid', 'measured']])
    expect(rows[0]!.why).toContain('원인이라고 할 수 없어요')
  })
  it('이름 비슷함: .001 꼴·앞 5자 — 이미 구조 관계가 있으면 내지 않음', () => {
    expect(similarNames('Branch', ['Branch', 'Branch.001', 'Branches', 'Bran', 'Leaf'], new Set())).toEqual(['Branch.001', 'Branches'])
    expect(similarNames('Branch', ['Branch.001'], new Set(['Branch.001']))).toEqual([])
  })
})

describe('TRACE-01 원인 하나를 끄고 매체별 차이', () => {
  it('대표 값 → 잇기 범위 → 음악 값(잇기 실행기와 같은 mapRange) · 메시가 사라지면 0', () => {
    expect(paramDiffs(links, base, ablation.results[3]!.measures!)).toEqual([{ linkId: 'out-1', trackId: 'tr-bass', moduleId: 'm-fm', param: 'index', measure: 'area', object: 'Shell', valueFrom: 12, valueTo: 3, paramFrom: 7, paramTo: 2.5 }])
    expect(paramDiffs(links, base, [])[0]).toMatchObject({ valueTo: 0, paramTo: 1 })
    const x = crossMedia(ablation.results[3]!, base, links)
    expect(x).toMatchObject({ cause: { id: 'input:Radius' }, meshChanged: true, picture: null, sound: null })
    expect(x.three.find((t) => t.measure === 'area')).toEqual({ object: 'Shell', measure: 'area', from: 12, to: 3 })
    expect(crossMedia(ablation.results[3]!, base, null).notes.join()).toContain('소리로 가는 잇기가 없어요')
  })
  it('PCM 차이: 같으면 0·달라지지 않음, 다르면 차이 신호의 RMS', () => {
    const a = Float32Array.from({ length: 1000 }, (_, k) => Math.sin(k / 10)), b = a.map((v) => v * 0.5)
    expect(pcmDiff(a, a)).toMatchObject({ rmsDiff: 0, changed: false })
    const d = pcmDiff(a, b)
    expect(d.changed).toBe(true)
    expect(d.rmsDiff).toBeCloseTo(d.rmsBase / 2, 6)
  })
  it('작품에 남기는 기록: 등급·줄이 그대로, model 검사 통과, 줄 상한', () => {
    const c = causeChain({ object: 'Shell', scene, links, ablation, trace })
    const rec = toRecord('trace-1', c, '꺼 보기로 잰 줄 포함')
    expect(tracesProblem([rec])).toBeNull()
    expect(rec.counts).toEqual(c.counts)
    expect(rec.rows.find((r) => r.id === 'node:Idle')!.grade).toBe('measured')
    expect(tracesProblem([{ ...rec, rows: [{ ...rec.rows[0]!, grade: 'sure' as never }] }])).toContain('rows[0]')
    expect(tracesProblem([rec, rec])).toContain('traces[1]')
  })
})
