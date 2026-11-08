/**
 * PD-12 GAP-007(받은 그대로 기록·보간 표시) + PD-08A A3: Live 값 → 기록 노드(결정적 재료). 등급: unit.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { executeTransaction, type Op } from '../model/commands.ts'
import { parseProject, serializeProject } from '../model/session.ts'
import { firstArtworkProject } from './artwork.ts'
import { FORM_NODE_TEMPLATE_ID as FORM } from './form3d.ts'
import { liveInputNode, liveInputs } from './live-input.ts'
import { recordingAt, recordingFacts, recordingNode } from './recording.ts'
import { replayOf } from '../model/replay.ts'
import { runOutputs } from './ai-observe.ts'

afterEach(() => liveInputs.reset())
const input = liveInputNode('node-in', { path: '/live/t0/d0', par: 'p1', label: 'Filter' }, 0, 1)

function feed() {
  const p = { composition: { nodes: { 'node-in': input }, nodeOrder: ['node-in'] } } as never
  liveInputs.reset(); const rev = liveInputs.setOrder([{ path: '/live/t0/d0', par: 'p1' }])
  // 0~2초: 0 → 1로 돌림(10번/초), 2~3초 끊김(안 옴), 3~4초: 0.5
  for (let k = 0; k <= 20; k++) liveInputs.values({ rev, values: [k / 20] }, 1000 + k * 100)
  for (let k = 0; k <= 10; k++) liveInputs.values({ rev, values: [0.5] }, 4000 + k * 100)
  void p
  return liveInputs.capture(input, 10, 5000)!
}

describe('받은 그대로 기록 → 작품 재료', () => {
  it('값·받은 시각을 그대로(고치지 않음) · 끊긴 구간은 값을 지어내지 않음 · 사이 값은 고른 방식(마지막 값/직선)', () => {
    const m = feed()
    expect(m.rec.samples.length).toBe(32)
    expect(m.rec.samples[0]).toEqual({ device: { clock: 'monotonic', value: 1000, epoch: 0 }, receivedMs: 1000, value: 0 })
    const n = recordingNode('node-rec', m) as ReturnType<typeof recordingNode> & { material: typeof m }
    expect(recordingAt(n, 0)).toEqual({ value: 0, grade: 'exact' })
    // GAP-030(사용자 결정): 보통 조절은 보간이 기본 · 원본 그대로(마지막 값)는 고를 수 있음
    expect(n.params.find((x) => x.id === 'linear')!.base).toBe(1)
    expect(recordingAt(n, 0.15)).toMatchObject({ grade: 'interpolated' }); expect(recordingAt(n, 0.15).value).toBeCloseTo(0.075, 9)
    n.params.find((x) => x.id === 'linear')!.base = 0
    expect(recordingAt(n, 0.15).grade).toBe('held'); expect(recordingAt(n, 0.15).value).toBeCloseTo(0.05, 9)
    expect(recordingAt(n, 2.5)).toEqual({ value: 0, grade: 'gap' }) // 3.0~4.0초 사이 안 옴(1초 > 0.5초) — 0, 끊김이라고 말함
    expect(recordingFacts(m)).toMatch(/값 32개 · 4\.0초/)
  })
  it('기록 노드는 결정적(바깥 입력과 달리 다시 돌리기에 기록이 필요 없음) · 3D에 이으면 실제로 움직이고 저장·다시 열기 그대로', () => {
    const m = feed(), n = recordingNode('node-rec', m)
    expect(replayOf(n).grade).not.toBe('needs-record')
    expect(replayOf(input).grade).toBe('needs-record')
    const ops: Op[] = [{ type: 'node.add', args: { node: n, position: { x: 0, y: 0 } } }, { type: 'edge.connect', args: { edge: { id: 'e', source: { nodeId: 'node-rec', portId: 'value' }, target: { nodeId: FORM, portId: 'push' } } } }]
    const r = executeTransaction({ document: firstArtworkProject(), revision: 0 }, { id: 'x', label: '기록', origin: 'user', ops }); if (!r.ok) throw new Error(r.error.message)
    const a = runOutputs(firstArtworkProject(), 3).outputs.find((o) => o.what === '3D 표면 출렁임')!.values
    const b1 = runOutputs(r.state.document, 3).outputs.find((o) => o.what === '3D 표면 출렁임')!.values
    const b2 = runOutputs(r.state.document, 3).outputs.find((o) => o.what === '3D 표면 출렁임')!.values
    expect(a.some((v, i) => Math.abs(v - b1[i]!) > 1e-6)).toBe(true)
    expect(b1).toEqual(b2) // 같은 기록 → 같은 결과
    const back = parseProject(serializeProject(r.state.document)); if (!back.ok) throw new Error(back.error.message)
    expect(back.document.composition.nodes['node-rec']!.material).toEqual(m)
  })
})
