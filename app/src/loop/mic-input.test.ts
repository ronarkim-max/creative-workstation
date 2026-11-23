import { beforeEach, describe, expect, it } from 'vitest'
import { createSeedProject } from '../model/seed.ts'
import { executeTransaction } from '../model/commands.ts'
import { parseProject, serializeProject } from '../model/session.ts'
import { validateProject } from '../model/validate.ts'
import { detectPitch, isMicInput, micConnectOps, micInputNode, micInputs, rms } from './mic-input.ts'

const sine = (hz: number, rate = 48000, n = 2048, amp = 0.3) => Float32Array.from({ length: n }, (_, i) => amp * Math.sin((2 * Math.PI * hz * i) / rate))

describe('MIC-INPUT-01 마이크 입력(숫자만)', () => {
  beforeEach(() => micInputs.clear())
  it('세기 = RMS, 음높이 = 자기상관 — 사인 110·220·440·880Hz를 1% 안으로, 배음이 섞여도 바탕음', () => {
    expect(rms(sine(220))).toBeCloseTo(0.3 / Math.SQRT2, 2)
    for (const hz of [110, 220, 440, 880]) expect(Math.abs(detectPitch(sine(hz), 48000)! - hz) / hz).toBeLessThan(0.01)
    const rich = sine(200).map((v, i) => v + 0.5 * sine(400)[i]! + 0.3 * sine(600)[i]!)
    expect(Math.abs(detectPitch(rich, 48000)! - 200) / 200).toBeLessThan(0.02)
    expect(Math.abs(detectPitch(sine(330, 44100), 44100)! - 330) / 330).toBeLessThan(0.01)
  })
  it('조용하거나 잡음이면 음높이를 지어내지 않는다(null)', () => {
    expect(detectPitch(new Float32Array(2048), 48000)).toBeNull()
    expect(detectPitch(sine(220, 48000, 2048, 0.001), 48000)).toBeNull()
    let seed = 7; const noise = Float32Array.from({ length: 2048 }, () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return (seed / 0x7fffffff - 0.5) * 0.6 })
    expect(detectPitch(noise, 48000)).toBeNull()
    expect(detectPitch(sine(220, 48000, 64), 48000)).toBeNull()
  })
  it('노드: 받은 값이 없으면 값 없음 · 받으면 최소~최대로 0..1 · 끄면 다시 없음 · 가짜는 가짜라고', () => {
    const p = createSeedProject()
    p.composition.nodes.m = micInputNode('m', 'level', 'device'); p.composition.nodes.q = micInputNode('q', 'pitch', 'fake')
    expect(isMicInput(p.composition.nodes.m)).toBe(true)
    expect(p.composition.nodes.q!.label).toContain('가짜 마이크(시험)'); expect(p.composition.nodes.q!.mock).toBe(true)
    expect(micInputs.valueFor(p, 'm')).toBeUndefined()
    micInputs.receive('level', 0.15, 'device'); micInputs.receive('pitch', 440, 'fake'); micInputs.receive('pitch', Number.NaN, 'fake')
    expect(micInputs.valueFor(p, 'm')).toBeCloseTo(0.5)
    expect(micInputs.valueFor(p, 'q')).toBeCloseTo((440 - 80) / 720)
    expect(micInputs.valueFor(p, 'node-mapper')).toBeUndefined()
    micInputs.clear()
    expect(micInputs.valueFor(p, 'm')).toBeUndefined()
  })
  it('잇기: 노드 더하기 + (하나만 받는 입력이면) 있던 연결 바꾸기 = 한 묶음 · 같은 값 노드는 다시 만들지 않음 · 문서 검사 통과 · 틀린 par는 거절', () => {
    const p = createSeedProject()
    const ops = micConnectOps(p, 'level', 'device', { nodeId: 'node-audio-fm', portId: 'mod' }, 'node-mic-1', { x: 0, y: 0 })
    expect(ops.map((o) => o.type)).toEqual(['node.add', 'edge.disconnect', 'edge.connect'])
    const run = executeTransaction({ document: p, revision: 0 }, { id: 't', origin: 'user', label: 'mic', ops })
    expect(run.ok, JSON.stringify(run)).toBe(true)
    if (!run.ok) return
    const r = { project: run.state.document }
    expect(validateProject(r.project)).toEqual([])
    const back = parseProject(serializeProject(r.project)); if (!back.ok) throw new Error(back.error.message)
    expect(back.document.composition.nodes['node-mic-1']!.external).toEqual({ program: 'mic', path: 'mic', par: 'level', label: '마이크 세기' }) // 저장·열기 왕복(소리는 문서에 없음 — 이 묶음뿐)
    expect(micConnectOps(r.project, 'level', 'device', { nodeId: 'node-audio-fm', portId: 'mod' }, 'x', { x: 0, y: 0 })).toEqual([])
    expect(micConnectOps(r.project, 'level', 'device', { nodeId: 'node-particle-motion', portId: 'force' }, 'y', { x: 0, y: 0 }).some((o) => o.type === 'node.add')).toBe(false)
    expect(micConnectOps(p, 'level', 'device', { nodeId: 'node-audio-fm', portId: 'out' }, 'z', { x: 0, y: 0 })).toEqual([])
    const bad = structuredClone(r.project); (bad.composition.nodes['node-mic-1']!.external as { par: string }).par = 'raw'
    expect(validateProject(bad).some((i) => i.code === 'invalid-links')).toBe(true)
  })
})
