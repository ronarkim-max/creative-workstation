/**
 * PD-12 GAP-025 MIDI 배우기·입력. 등급: unit(결과 바퀴와 같은 SimLive.step · 같은 명령 실행기 · 같은 저장 형식). 진짜 장치는 쓰지 않음(NIGHT-SENSOR-01).
 */
import { afterEach, describe, expect, it } from 'vitest'
import { executeTransaction, type Op } from '../model/commands.ts'
import { analyzeExecution } from '../model/execution.ts'
import { validateProject } from '../model/validate.ts'
import { parseProject, serializeProject } from '../model/session.ts'
import type { Project } from '../model/types.ts'
import { replayOf } from '../model/replay.ts'
import { firstArtworkProject } from './artwork.ts'
import { FORM_NODE_TEMPLATE_ID as FORM } from './form3d.ts'
import { SimLive } from './sim-live.ts'
import { isMidiInput, learnOps, midiInputNode, midiInputs, parseCc } from './midi-input.ts'

function apply(p: Project, ops: Op[]): Project { const r = executeTransaction({ document: p, revision: 0 }, { id: 'x', label: 'MIDI', origin: 'user', ops }); if (!r.ok) throw new Error(r.error.message); return r.state.document }
/** 작품 1에서 아무 조절 입력 하나(형태 노드의 control 입력) */
function controlTarget(p: Project) {
  const n = p.composition.nodes[FORM]!, port = n.ports.find((q) => q.direction === 'in' && q.domain === 'control')!
  return { nodeId: FORM, portId: port.id }
}
const msg = { port: '가짜 MIDI 장치', channel: 1, cc: 74, source: 'fake' as const }

afterEach(() => midiInputs.reset())

describe('MIDI CC 읽기', () => {
  it('CC 메시지만 받고(채널 1..16), 노트·이상한 바이트는 버림', () => {
    expect(parseCc([0xb0, 74, 100])).toEqual({ channel: 1, cc: 74, value: 100 })
    expect(parseCc([0xbf, 1, 0])).toEqual({ channel: 16, cc: 1, value: 0 })
    expect(parseCc([0x90, 60, 100])).toBeNull() // 노트 켬
    expect(parseCc([0xb0, 74])).toBeNull()
    expect(parseCc([0xb0, 200, 1])).toBeNull()
  })
})

describe('배우기: 다음 CC 하나가 그 조절 입력에 이어짐(노드 더하기 + 잇기 = 실행 취소 한 칸)', () => {
  it('learn → receive 한 번만 배우기에 쓰이고, 그 뒤 메시지는 배우기를 다시 부르지 않음 · 취소하면 안 부름', () => {
    const got: number[] = []
    midiInputs.learn((m) => got.push(m.cc))
    expect(midiInputs.learning).toBe(true)
    midiInputs.receive({ ...msg, value: 10 }); midiInputs.receive({ ...msg, cc: 75, value: 10 })
    expect(got).toEqual([74]); expect(midiInputs.learning).toBe(false)
    const cancel = midiInputs.learn((m) => got.push(m.cc)); cancel()
    midiInputs.receive({ ...msg, value: 11 })
    expect(got).toEqual([74])
  })
  it('learnOps: 구조 검사·실행 판정 통과 · 저장/다시 열기 그대로 · 가짜는 이름에 "가짜 MIDI(시험)" · 다시 돌리기엔 기록 필요', () => {
    const base = firstArtworkProject(), t = controlTarget(base)
    const ops = learnOps(base, msg, t, 'node-midi-a', { x: 0, y: 0 })
    const p = apply(base, ops)
    expect(validateProject(p)).toEqual([])
    const ex = analyzeExecution(p.composition); expect(ex.ok && ex.executable).toBe(true)
    const n = p.composition.nodes['node-midi-a']!
    expect(isMidiInput(n)).toBe(true)
    expect(n.label).toContain('가짜 MIDI(시험)'); expect(n.mock).toBe(true)
    expect(midiInputNode('y', { ...msg, source: 'device' }).label.startsWith('MIDI ')).toBe(true)
    expect(p.composition.edgeOrder.map((e) => p.composition.edges[e]!).some((e) => e.source.nodeId === 'node-midi-a' && e.target.nodeId === t.nodeId && e.target.portId === t.portId)).toBe(true)
    const back = parseProject(serializeProject(p)); if (!back.ok) throw new Error(back.error.message)
    expect(back.document.composition.nodes['node-midi-a']!.external).toEqual(n.external)
    expect(replayOf(n).grade).toBe('needs-record')
  })
  it('같은 장치·같은 CC를 다른 입력에 또 배우면 노드를 새로 만들지 않고 같은 노드를 이음 · 이미 이어진 곳이면 아무것도 안 함', () => {
    const base = firstArtworkProject(), t = controlTarget(base)
    const p = apply(base, learnOps(base, msg, t, 'node-midi-a', { x: 0, y: 0 }))
    expect(learnOps(p, msg, t, 'node-midi-b', { x: 0, y: 0 })).toEqual([])
    const other = p.composition.nodeOrder.flatMap((id) => p.composition.nodes[id]!.ports.filter((q) => q.direction === 'in' && q.domain === 'control').map((q) => ({ nodeId: id, portId: q.id }))).find((x) => x.nodeId !== t.nodeId)!
    const ops = learnOps(p, msg, other, 'node-midi-b', { x: 0, y: 0 })
    expect(ops.some((o) => o.type === 'node.add')).toBe(false)
    expect(ops.some((o) => o.type === 'edge.connect')).toBe(true)
  })
})

describe('결과 바퀴가 노브 자리를 읽음 — 한 번도 안 왔으면 지어내지 않음, 장치가 빠지면 값 지움, 기록은 원본 그대로', () => {
  it('값이 오면 3D가 달라지고, 안 오면 그대로(0)', () => {
    const base = firstArtworkProject(), p = apply(base, learnOps(base, msg, controlTarget(base), 'node-midi-a', { x: 0, y: 0 }))
    const run = (feed: number | null) => {
      midiInputs.reset(); const book = new SimLive(), e: number[] = []
      book.externalInput = (id) => midiInputs.valueFor(p, id)
      if (feed !== null) midiInputs.receive({ ...msg, value: feed })
      let t = 0; for (let k = 0; k < 90; k++) { t += 1 / 30; e.push(book.step(p, t, 1 / 30).get(`${FORM}:energy`) ?? 0) }
      return e
    }
    const none = run(null), high = run(127)
    expect(none.some((v, i) => Math.abs(v - high[i]!) > 1e-6)).toBe(true)
    midiInputs.reset()
    expect(midiInputs.valueFor(p, 'node-midi-a')).toBeUndefined()
    midiInputs.receive({ ...msg, value: 127 })
    expect(midiInputs.valueFor(p, 'node-midi-a')).toBe(1) // 바뀔 때만 오는 MIDI — 마지막 자리 유지
    midiInputs.unplug(msg.port)
    expect(midiInputs.valueFor(p, 'node-midi-a')).toBeUndefined()
  })
  it('최근 10초 기록 = 받은 값·시각 그대로(결정적 기록 노드 재료)', () => {
    const n = midiInputNode('node-midi-a', msg)
    for (let i = 0; i < 5; i++) midiInputs.receive({ ...msg, value: i * 30 }, 1000 + i * 100)
    const m = midiInputs.capture(n, 10, 2000)!
    expect(m.rec.samples.map((s) => s.value)).toEqual([0, 30, 60, 90, 120])
    expect(m.rec.samples.map((s) => s.receivedMs)).toEqual([1000, 1100, 1200, 1300, 1400])
    expect(m.rec.gaps).toEqual([])
    expect(midiInputs.capture(n, 10, 60_000)).toBeNull() // 그 10초 안에 받은 게 없음
  })
})
