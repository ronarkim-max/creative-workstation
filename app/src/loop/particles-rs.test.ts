/**
 * RUST-PART-01 잇는 곳(particles-rs.ts) 시험 — 등급: unit + **가짜 wasm 출구**(진짜 Rust wasm 아님: 이 VM에서 wasm 대상을 못 지음, BLOCKED).
 * 가짜 출구는 진짜 WebAssembly.Memory 위에 상태를 두고 안에서 JS ParticleSim(뜻의 기준)으로 계산한다 — 그래서 여기서 보는 것은 **잇는 방식**:
 * 메모리 위 보기(x·y·a)·t/lastSpeed 접근·설정 기본값 넘기기·바깥에서 고친 상태(entrain·x.set)가 다음 단계에 쓰임·스위치·물러나기·SimLive 연결.
 * Rust 계산 자체의 비트 같음은 engine/rust-particles(cargo test 지문) + tools/perf/particles-diff.ts(네이티브 차등·fast-check)가 본다.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { ParticleSim } from './particles.ts'
import { PARTICLES_RS, ParticleSimRs, makeParticleSim, particlesRsStatus, setParticlesRsFactory, type ParticlesRsFactory } from './particles-rs.ts'
import { SimLive } from './sim-live.ts'
import { simExampleProject, SIM_NODE_TEMPLATE_ID } from './particles.ts'

type Ex = ReturnType<ParticlesRsFactory>
/** 진짜 Memory + 안에서 JS 기준 판으로 계산하는 가짜 출구. calls에 step 인자를 남김 */
function fake(calls: number[][] = []): ParticlesRsFactory {
  return () => {
    const memory = new WebAssembly.Memory({ initial: 1 }) // 진짜 wasm 메모리(보기가 떨어지지 않게 init에서만 키움)
    let sim: ParticleSim | null = null, n = 0
    const v = (k: number) => new Float32Array(memory.buffer, k * 4 * n, n)
    const ex: Ex = {
      memory, abi_version: () => 1,
      init(count, seed) { n = count; sim = new ParticleSim(count, seed); const need = Math.ceil((12 * count) / 65536); if (need > 1) memory.grow(need - 1); v(0).set(sim.x); v(1).set(sim.y); v(2).set(sim.a); return 1 },
      ptr_x: () => 0, ptr_y: () => 4 * n, ptr_a: () => 8 * n,
      get_t: () => sim!.t, set_t: (t) => { sim!.t = t }, get_last_speed: () => sim!.lastSpeed, set_last_speed: (s) => { sim!.lastSpeed = s },
      step(dt, speed, coupling, noise, attract, lag, radius, force) {
        calls.push([dt, speed, coupling, noise, attract, lag, radius, force])
        sim!.x.set(v(0)); sim!.y.set(v(1)); sim!.a.set(v(2)) // 바깥에서 보기로 고친 것이 계산에 들어가야 함
        sim!.step(dt, { speed, coupling, noise, attract, lag, radius }, force)
        v(0).set(sim!.x); v(1).set(sim!.y); v(2).set(sim!.a)
      },
    }
    return ex
  }
}
const same = (a: Float32Array, b: Float32Array) => { const p = new Uint32Array(a.buffer, a.byteOffset, a.length), q = new Uint32Array(b.buffer, b.byteOffset, b.length); return p.length === q.length && p.every((v, i) => v === q[i]) }

afterEach(() => { PARTICLES_RS.on = false; setParticlesRsFactory(null) })

describe('RUST-PART-01 스위치·잇기', () => {
  it('기본은 JS 판 그대로(스위치 꺼짐) · 켜도 wasm 파일이 없으면 JS 판 + 이유', () => {
    expect(PARTICLES_RS.on).toBe(false)
    expect(makeParticleSim(50, 3).constructor).toBe(ParticleSim)
    PARTICLES_RS.on = true
    const st = particlesRsStatus()
    if (!st.available) { expect(makeParticleSim(50, 3).constructor).toBe(ParticleSim); expect(st.why).toMatch(/wasm/) }
  })

  it('켜고 출구가 있으면 Rust 판 모양: 같은 입력이면 JS 판과 비트까지 같은 x·y·a·t·lastSpeed·정렬도·이웃 그래프', () => {
    const calls: number[][] = []
    setParticlesRsFactory(fake(calls)); PARTICLES_RS.on = true
    const r = makeParticleSim(400, 7), j = new ParticleSim(400, 7)
    expect(r).toBeInstanceOf(ParticleSimRs)
    expect(r).toBeInstanceOf(ParticleSim)
    expect(r.count).toBe(400)
    for (let i = 0; i < 60; i++) {
      const s = i < 30 ? { speed: 1.2, coupling: 0.3, noise: 0.5 } : { speed: 1.2, coupling: 0.3, noise: 0.5, attract: 0.4, lag: 3, radius: 2 }
      r.step(1 / 60, s, (i % 5) / 2); j.step(1 / 60, s, (i % 5) / 2)
    }
    expect(same(r.x, j.x) && same(r.y, j.y) && same(r.a, j.a)).toBe(true)
    expect(r.t).toBe(j.t); expect(r.lastSpeed).toBe(j.lastSpeed); expect(r.coherence()).toBe(j.coherence())
    expect(r.neighbourGraph([0, 5, 9, 200, 399], 2)).toEqual(j.neighbourGraph([0, 5, 9, 200, 399], 2))
    // 설정 기본값: attract·lag·radius가 없으면 0·0·1을 넘김
    expect(calls[0]!.slice(4, 7)).toEqual([0, 0, 1])
    expect(calls[40]!.slice(4, 7)).toEqual([0.4, 3, 2])
  })

  it('바깥에서 보기로 고친 상태(entrain·되살리기 x.set·t)가 다음 단계에 그대로 쓰임', () => {
    setParticlesRsFactory(fake()); PARTICLES_RS.on = true
    const r = makeParticleSim(120, 2), j = new ParticleSim(120, 2), s = { speed: 1, coupling: 0.2, noise: 0.3 }
    r.step(0.02, s, 1); j.step(0.02, s, 1)
    const ph = Array.from({ length: 7 }, (_, k) => k * 0.9)
    r.entrain(ph, 0.3); j.entrain(ph, 0.3)
    const xs = Array.from(j.x, (v, k) => (v + k * 0.001) % 1)
    r.x.set(xs); j.x.set(xs); r.t = 5; j.t = 5
    r.step(0.02, s, 1); j.step(0.02, s, 1)
    expect(same(r.x, j.x) && same(r.a, j.a)).toBe(true)
    expect(r.t).toBe(j.t)
  })

  it('SimLive(결과 한 바퀴)가 스위치를 따라 만들고, 켜고 끈 두 판의 정렬도 흐름이 같다', () => {
    const run = () => { const p = simExampleProject(), live = new SimLive(); live.prepare(p); const out: number[] = []; for (let i = 1; i <= 40; i++) { const v = live.step(p, i / 30, 1 / 30); out.push(v.get(SIM_NODE_TEMPLATE_ID) ?? NaN) } return { out, sim: live.entries.get(SIM_NODE_TEMPLATE_ID)!.sim } }
    const off = run()
    setParticlesRsFactory(fake()); PARTICLES_RS.on = true
    const on = run()
    expect(off.sim.constructor).toBe(ParticleSim)
    expect(on.sim).toBeInstanceOf(ParticleSimRs)
    expect(on.out).toEqual(off.out)
    expect(off.out.every(Number.isFinite)).toBe(true)
  })

  it('못 만들면(인스턴스 실패·ABI 판 다름·init 거절) JS 판으로 물러나고 이유를 남김 · 단계가 실패하면 스위치를 끄고 그 실패를 감추지 않음', () => {
    setParticlesRsFactory(() => { throw new Error('인스턴스 실패') }); PARTICLES_RS.on = true
    expect(makeParticleSim(30, 1).constructor).toBe(ParticleSim)
    expect(particlesRsStatus().why).toMatch(/못 만듦/)
    // ABI 판이 다르거나 init을 거절하면 JS 판
    setParticlesRsFactory(() => ({ ...fake()(), abi_version: () => 2 })); PARTICLES_RS.on = true
    expect(makeParticleSim(30, 1).constructor).toBe(ParticleSim); expect(particlesRsStatus().why).toMatch(/ABI/)
    setParticlesRsFactory(() => ({ ...fake()(), init: () => 0 })); PARTICLES_RS.on = true
    expect(makeParticleSim(30, 1).constructor).toBe(ParticleSim); expect(particlesRsStatus().why).toMatch(/init 거절/)
    const f = fake()
    setParticlesRsFactory(() => { const e = f(); return { ...e, memory: e.memory, step: () => { throw new Error('trap') } } }); PARTICLES_RS.on = true
    const r = makeParticleSim(30, 1)
    expect(() => r.step(0.1, { speed: 1, coupling: 0, noise: 0 }, 0)).toThrow('trap')
    expect(PARTICLES_RS.on).toBe(false)
    expect(particlesRsStatus().why).toMatch(/단계 실패/)
    expect(makeParticleSim(30, 1).constructor).toBe(ParticleSim)
  })
})
