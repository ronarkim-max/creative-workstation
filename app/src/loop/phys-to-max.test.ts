/**
 * PHYS-TO-MAX-01 — Blender Simulation Zone 물리 → 새 .maxpat(gen~ history 되먹임).
 * 등급: unit(진짜 Blender 5.3.0이 읽고 계산한 기록 phys-to-max.fixture.json + 진짜 읽기·짓기·Max 뜻 모형). Max 쪽은 실제 Max 실행이 아님.
 */
import { describe, expect, it } from 'vitest'
import fixture from './phys-to-max.fixture.json' with { type: 'json' }
import { f32Short, readSimPhysics, runSystem, simulateGenMaxpat, systemToMaxpat, type SimRead } from './phys-to-max.ts'
import { parseMaxpat } from './maxpat-source.ts'

const cap = fixture as unknown as { blender: string; frames: number; scenes: Record<string, { read: SimRead; runs: { x: number | null; values: number[] }[] }> }
const read = (name: string) => structuredClone(cap.scenes[name]!.read)
const diff = (a: readonly number[], b: readonly number[]) => a.reduce((m, v, i) => Math.max(m, Math.abs(v - b[i]!)), 0)

/** 손으로 적은 정답(읽기 코드와 무관): 감쇠 스프링, 반암시적 오일러, 첫 프레임 dt = 0 */
function springByHand(N: number): number[] {
  let p = 1, v = 0; const out: number[] = []
  for (let n = 0; n < N; n++) { const dt = n === 0 ? 0 : 1 / 24; v = v + (-9 * p - 0.4 * v) * dt; p = p + v * dt; out.push(p) }
  return out
}

describe('PHYS-TO-MAX-01 Blender 물리 → Max 신호 구조', () => {
  it('기록은 진짜 Blender 5.3.0에서 240프레임', () => {
    expect(cap.blender).toBe('5.3.0'); expect(cap.frames).toBe(240)
  })

  it('스프링: 읽은 상태 방정식과 지은 gen~ 패치가 손으로 적은 정답과 같고, 진짜 Blender 값과 1e-5 안', () => {
    const r = readSimPhysics(read('spring')); if (!r.ok) throw new Error(r.why)
    expect(r.sys.states.map((s) => [s.name, s.init])).toEqual([['p', 1], ['v', 0]])
    expect(r.sys.uses).toEqual({ dt: true, frame: false, x: false })
    const N = 240, hand = springByHand(N), mp = systemToMaxpat(r.sys)
    const max = simulateGenMaxpat(mp.text, Array(N).fill(0)); if (!Array.isArray(max)) throw new Error(max.error)
    expect(diff(runSystem(r.sys, N), hand)).toBeLessThan(1e-12)
    expect(diff(max, hand)).toBeLessThan(1e-12)
    expect(diff(cap.scenes.spring!.runs[0]!.values, hand)).toBeLessThan(1e-5)
    expect(Math.max(...hand) - Math.min(...hand)).toBeGreaterThan(1) // 실제로 흔들림
  })

  it('지은 .maxpat은 다시 읽히는 Max 패치 — gen~ 안(dsp.gen)에 상태마다 history 하나, in/out, 상수는 사람이 읽는 십진수', () => {
    const r = readSimPhysics(read('driven')); if (!r.ok) throw new Error(r.why)
    const mp = systemToMaxpat(r.sys), p = parseMaxpat(mp.text, 'driven.maxpat'); if (!p.ok) throw new Error(p.error)
    const gen = p.source.root.boxes.find((b) => b.head === 'gen~')!
    expect(gen.sub!.classnamespace).toBe('dsp.gen')
    const heads = gen.sub!.boxes.map((b) => b.text)
    expect(heads.filter((t) => t!.startsWith('history '))).toEqual(['history p 0', 'history v 0'])
    expect(heads).toContain('in 1'); expect(heads).toContain('out 1'); expect(heads).toContain('* 0.3')
    expect(p.source.issues).toEqual([])
    expect(mp.text).toContain('실제 Max에서 돌려 본 것이 아님')
    expect(mp.lost.some((l) => l.includes('샘플'))).toBe(true)
  })

  it('패치의 숫자 하나를 바꾸면 Blender와 어긋남을 잡는다(비교가 실제로 일함)', () => {
    const r = readSimPhysics(read('spring')); if (!r.ok) throw new Error(r.why)
    const text = systemToMaxpat(r.sys).text, bad = text.replace('"* -9"', '"* -8"')
    expect(bad).not.toBe(text)
    const N = 240, good = simulateGenMaxpat(text, Array(N).fill(0)), wrong = simulateGenMaxpat(bad, Array(N).fill(0))
    if (!Array.isArray(good) || !Array.isArray(wrong)) throw new Error('sim')
    const blender = cap.scenes.spring!.runs[0]!.values
    expect(diff(good, blender)).toBeLessThan(1e-5); expect(diff(wrong, blender)).toBeGreaterThan(1e-2)
  })

  it('받지 않는 꼴은 이유와 함께 거절: 모르는 수학 연산 · 꺼진 연결 · 처음 값이 다른 노드에서 옴', () => {
    const g1 = read('spring'), mathNode = g1.objects[0]!.modifiers[0]!.group!.nodes.find((n) => n.type === 'ShaderNodeMath')!
    mathNode.operation = 'ARCTAN2'
    const a = readSimPhysics(g1); expect(a.ok).toBe(false); if (!a.ok) { expect(a.why).toContain('ARCTAN2'); expect(a.at).toBe(mathNode.name) }
    const g2 = read('spring'), grp2 = g2.objects[0]!.modifiers[0]!.group!; grp2.links.find((l) => grp2.nodes.find((n) => n.name === l.to)?.type === 'ShaderNodeMath')!.muted = true
    const b = readSimPhysics(g2); expect(b.ok).toBe(false); if (!b.ok) expect(b.why).toContain('꺼졌거나')
    const g3 = read('spring'), grp = g3.objects[0]!.modifiers[0]!.group!
    grp.links.push({ from: grp.nodes.find((n) => n.type === 'ShaderNodeMath')!.name, out: 0, to: 'Simulation Input', in: 1, muted: false, valid: true })
    const c = readSimPhysics(g3); expect(c.ok).toBe(false); if (!c.ok) expect(c.why).toContain('처음 값')
  })

  it('float32 값은 같은 float32가 되는 가장 짧은 십진수로', () => {
    expect(f32Short(Math.fround(0.4))).toBe(0.4); expect(f32Short(Math.fround(6.54))).toBe(6.54); expect(f32Short(1 / 3)).toBe(1 / 3)
  })
})
