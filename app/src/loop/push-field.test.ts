// #118 1~2단계: "점에서 밀어내는 힘" CPU 기준(정답표) — 결정론(같은 seed·고정 dt → 비트까지 같음)·식 자체·경계 규칙·대조 틀. 등급 unit.
import { describe, expect, it } from 'vitest'
import { PUSH_CPU_MAX, comparePushStates, initPushState, insideRatio, pushConstants, pushFieldSettings, pushKey, stepPushCpu, withinTolerance, type PushFieldSettings } from './push-field.ts'
import { pushBackendLabel } from '../app/push-field-gpu.ts'

const S = (o: Partial<PushFieldSettings> = {}): PushFieldSettings => ({ ...pushFieldSettings([]), count: 2000, ...o })
const run = (s: PushFieldSettings, steps: number, dt = 1 / 60) => { const st = initPushState(s.count, s.seed, s.bound), c = pushConstants(s, dt); for (let k = 0; k < steps; k++) stepPushCpu(st, c); return st }
const bits = (a: Float32Array) => Array.from(new Uint32Array(a.buffer))

describe('#118 점 밀어내기 힘 — CPU 기준', () => {
  it('결정론: 같은 seed·같은 값·고정 dt면 120단계 뒤 위치·속도·요약이 비트까지 같다 · seed가 다르면 다르다', () => {
    const a = run(S(), 120), b = run(S(), 120), c = run(S({ seed: 12 }), 120)
    expect(bits(a.pos)).toEqual(bits(b.pos)); expect(bits(a.vel)).toEqual(bits(b.vel)); expect(a.inside).toBe(b.inside); expect(a.tick).toBe(120)
    expect(bits(c.pos)).not.toEqual(bits(a.pos))
    expect(pushKey(S())).not.toBe(pushKey(S({ seed: 12 })))
  })
  it('식 그대로: 한 입자 한 단계 — a = strength·(1−d/r)²·바깥 단위벡터, v=(v+a·dt)·k, p=p+v·dt (k = exp(−damping·dt))', () => {
    const st = initPushState(1, 1); st.pos.set([0.3, 0, 0, 0]); st.vel.set([0, 0, 0, 0])
    const s = S({ count: 1, radius: 0.5, strength: 2, damping: 1 }), dt = 0.01
    stepPushCpu(st, pushConstants(s, dt))
    const a = 2 * (1 - 0.3 / 0.5) ** 2, v = a * dt * Math.exp(-dt)
    expect(st.vel[0]).toBeCloseTo(v, 6); expect(st.pos[0]).toBeCloseTo(0.3 + v * dt, 6); expect(st.vel[1]).toBe(0); expect(st.vel[2]).toBe(0)
    expect(st.inside).toBe(1)
  })
  it('경계 규칙: 중심과 같은 자리 = 힘 0(방향을 지어내지 않음) · 반경 0·NaN = 힘 0 · 반경 밖 = 힘 0 · 음수 세기 = 끌어당김', () => {
    const one = (x: number, o: Partial<PushFieldSettings>) => { const st = initPushState(1, 1); st.pos.set([x, 0, 0, 0]); stepPushCpu(st, pushConstants(S({ count: 1, damping: 0, ...o }), 0.01)); return st.vel[0]! }
    expect(one(0, { radius: 0.5, strength: 5 })).toBe(0)
    expect(one(0.2, { radius: 0, strength: 5 })).toBe(0)
    expect(one(0.2, { radius: NaN, strength: 5 })).toBe(0)
    expect(one(0.2, { radius: 0.5, strength: NaN })).toBe(0)
    expect(one(0.6, { radius: 0.5, strength: 5 })).toBe(0)
    expect(one(0.2, { radius: 0.5, strength: 5 })).toBeGreaterThan(0)
    expect(one(0.2, { radius: 0.5, strength: -5 })).toBeLessThan(0)
  })
  it('벽: 상자 밖으로 나가면 거울 반사(그 축 속도 부호 반전) · 오래 돌려도 모든 입자가 상자 안 · 수가 아닌 값 없음', () => {
    const st = initPushState(1, 1); st.pos.set([0.99, 0, 0, 0]); st.vel.set([1, 0, 0, 0])
    stepPushCpu(st, pushConstants(S({ count: 1, radius: 0, damping: 0 }), 0.1))
    expect(st.pos[0]).toBeCloseTo(0.91, 5); expect(st.vel[0]).toBeCloseTo(-1, 6)
    const big = run(S({ count: 3000, strength: 50, radius: 2 }), 600)
    for (let i = 0; i < big.count * 4; i++) { expect(Number.isFinite(big.pos[i]!)).toBe(true); if (i % 4 !== 3) expect(Math.abs(big.pos[i]!)).toBeLessThanOrEqual(1) }
  })
  it('밀어내면 반경 안 비율이 준다(규칙이 실제로 작동) · 안정 id는 단계 뒤에도 그대로', () => {
    const s = S({ count: 5000, strength: 5, radius: 0.6 }), st = initPushState(s.count, s.seed, s.bound), c = pushConstants(s, 1 / 60)
    stepPushCpu(st, c); const before = insideRatio(st)
    for (let k = 0; k < 179; k++) stepPushCpu(st, c)
    expect(insideRatio(st)).toBeLessThan(before * 0.6)
    for (let i = 0; i < st.count; i++) expect(st.pos[4 * i + 3]).toBe(i)
  })
  it('값 읽기: 없거나 수가 아니면 기본 · 범위 밖은 자름(읽을 때만) · count·seed는 정수', () => {
    const s = pushFieldSettings([{ id: 'count', base: 1e9 }, { id: 'radius', base: 'x' }, { id: 'seed', base: 3.6 }, { id: 'strength', base: -1e9 }])
    expect(s.count).toBe(150000); expect(s.radius).toBe(0.5); expect(s.seed).toBe(4); expect(s.strength).toBe(-50)
  })
  it('대조 틀: 같은 상태 = 차이 0·합의 안 · 한 입자를 1e-3 옮기면 합의 밖 · id가 어긋나면 합의 밖', () => {
    const a = run(S({ count: 500 }), 30), b = { pos: a.pos.slice(), vel: a.vel.slice(), inside: a.inside }
    const same = comparePushStates(a, b, 500); expect(same.maxPos).toBe(0); expect(withinTolerance(same)).toBe(true)
    b.pos[4 * 7] = b.pos[4 * 7]! + 1e-3; const off = comparePushStates(a, b, 500); expect(off.worst).toBe(7); expect(withinTolerance(off)).toBe(false)
    const c = { pos: a.pos.slice(), vel: a.vel.slice(), inside: a.inside }; c.pos[3] = 99; expect(comparePushStates(a, c, 500).idMismatch).toBe(1); expect(withinTolerance(comparePushStates(a, c, 500))).toBe(false)
  })
  it('정직한 표시: CPU로 떨어지면 이유와 상한을 말하고 저장값은 그대로라고 · 소프트웨어 WebGPU는 "실제 GPU 아님"', () => {
    expect(pushBackendLabel({ kind: 'cpu', probe: { ok: false, reason: '어댑터 없음' }, count: 50000, ran: PUSH_CPU_MAX })).toMatch(/CPU 계산\(WebGPU 못 씀: 어댑터 없음\).*10,000개만 돎.*50,000개는 그대로/)
    expect(pushBackendLabel({ kind: 'webgpu', probe: { ok: true, reason: '', architecture: 'swiftshader', fallback: true }, count: 10000, ran: 10000 })).toMatch(/소프트웨어 swiftshader — 실제 GPU 아님/)
    expect(pushBackendLabel({ kind: 'webgpu', probe: { ok: true, reason: '', vendor: 'nvidia', architecture: 'ada', fallback: false }, count: 10000, ran: 10000 })).not.toMatch(/실제 GPU 아님/)
  })
})
