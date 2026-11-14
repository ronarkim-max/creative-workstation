// CW-406/407 바깥 입력 계약 · 원본 샘플 기록 · 재생. 등급 unit("장치" = 기록 재생; 실제 장치는 사용자 PC·승인 뒤).
import { describe, expect, it } from 'vitest'
import { executeTransaction } from '../model/commands.ts'
import { createSeedProject } from '../model/seed.ts'
import type { GraphNode, Project } from '../model/types.ts'
import { controlAt, isExternalInput, soundEffectOf } from './control-graph.ts'
import { fmVoices } from './fm.ts'
import { SensorInput, replay, type SensorSpec } from './sensor-input.ts'

const spec: SensorSpec = { id: 'wind-real', label: '풍속계', unit: 'm/s', min: 0, max: 20, gapAfter: 0.5 }
const at = (t: number, v: number, epoch = 0) => ({ device: { clock: 'external:td' as const, value: t, epoch }, receivedMs: t * 1000 + 3, value: v })
/** 10Hz 풍속계 흉내(결정적) */
const feed = (s: SensorInput, from: number, to: number, hz = 10) => { for (let i = Math.round(from * hz); i <= Math.round(to * hz); i++) s.push(at(i / hz, 5 + 4 * Math.sin(i / 7))) }

/** 예제 작품의 바람(seed) 대신 바깥 입력 노드를 꽂은 작품 — 연결은 그대로 */
function inputProject(): Project {
  const p = createSeedProject()
  const input: GraphNode = { id: 'node-input-wind', kind: 'source', label: '풍속계(바깥 입력)', mock: false, effects: ['external-read'], ports: [{ id: 'out', label: 'Value', direction: 'out', domain: 'control', unit: 'm/s' }], params: [], feedthrough: [] }
  const r = executeTransaction({ document: p, revision: 0 }, { id: 'x', label: 'x', origin: 'user', ops: [
    { type: 'node.add', args: { node: input, position: { x: 0, y: 0 } } },
    { type: 'edge.disconnect', args: { edgeId: 'edge-sensor-mapper' } },
    { type: 'edge.connect', args: { edge: { id: 'e-in', source: { nodeId: 'node-input-wind', portId: 'out' }, target: { nodeId: 'node-mapper', portId: 'in' } } } }] })
  if (!r.ok) throw new Error(r.error.message)
  return r.state.document
}

describe('CW-406 바깥 입력', () => {
  it('뽑힘 → 다시 꽂힘: 끊긴 구간은 gap(값 없음, 0을 지어내지 않음) · 앞뒤 값은 그대로 · 작품 정의는 안 바뀜', () => {
    const s = new SensorInput(spec)
    feed(s, 0, 3); s.unplug(3.05); feed(s, 5, 7)
    expect(s.valueAt(4).grade).toBe('gap')
    expect(s.valueAt(4).value).toBeNull()
    expect(s.valueAt(2).grade).toBe('exact')
    expect(s.valueAt(6.05, 'linear').grade).toBe('interpolated')
    expect(s.gaps).toEqual([[3.05, 5]])
    const p = inputProject(), before = JSON.stringify(p)
    const live = (t: number) => { const v = s.graphValue(t); return new Map(v === null ? [] : [['node-input-wind', v]]) }
    const idx = (t: number) => fmVoices(p, t, () => 1, undefined, live(t)).voices.get('node-audio-fm')!.index
    expect(idx(2)).toBeGreaterThan(0)
    expect(idx(4)).toBe(0) // 끊김 → 입력 0(값 없음) — 그 이유는 Reading.grade로 보임
    expect(JSON.stringify(p)).toBe(before)
  })
  it('빠르기 변화(10Hz → 50Hz)·범위 밖 값: 원본은 그대로 저장, 그래프 값만 자름, 범위 밖 표시', () => {
    const s = new SensorInput(spec)
    feed(s, 0, 1, 10); feed(s, 1.02, 2, 50)
    s.push(at(2.1, 35))
    expect(s.samples.length).toBe(11 + 50 + 1)
    expect(s.valueAt(2.1)).toMatchObject({ value: 35, outOfRange: true, grade: 'exact' })
    expect(s.graphValue(2.1)).toBe(20)
  })
  it('시각이 거꾸로 온 샘플(지터로 순서 바뀜)은 버리고 센다 · 기록 상한을 넘치면 버린 수를 센다', () => {
    const s = new SensorInput(spec, 20)
    feed(s, 0, 3)
    s.push(at(2.95, 1))
    expect(s.outOfOrder).toBe(1)
    expect(s.samples.length).toBe(20)
    expect(s.dropped).toBe(31 - 20)
    expect(s.valueAt(0.5).grade).toBe('unrecorded') // 버려진 시간 — 있는 척하지 않음
  })
  it('기록 → 재생 parity: 같은 시각들에서 값·등급이 같다(원본 시각·끊김 포함)', () => {
    const s = new SensorInput(spec)
    feed(s, 0, 2); s.unplug(2.05); feed(s, 3, 4)
    const r = replay(JSON.parse(JSON.stringify(s.record())))
    for (let t = 0; t <= 4.2; t += 0.033) for (const m of ['hold', 'linear'] as const) expect(r.valueAt(t, m)).toEqual(s.valueAt(t, m))
    expect(r.record().samples).toEqual(s.record().samples)
  })
  it('그래프: 바깥 입력 노드는 이름이 아니라 effect 선언으로 알아봄 · 원인 꺼 보기는 공식 숫자를 지어내지 않음', () => {
    const p = inputProject()
    expect(isExternalInput(p.composition.nodes['node-input-wind'])).toBe(true)
    expect(controlAt(p, 'node-audio-fm', 'mod', 1, undefined, new Map([['node-input-wind', 0.5]]))).toBeGreaterThan(0)
    expect(soundEffectOf(p, 'node-input-wind', ['node-audio-fm'])).toMatchObject({ reaches: true, viaState: true })
  })
})
