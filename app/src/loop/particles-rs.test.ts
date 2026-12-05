/**
 * RUST-PART-01 · RUST-ON-01 잇는 곳(particles-rs.ts) 시험 — 등급: unit + **저장소의 진짜 Rust wasm**(src/loop/rust/cw_particles.wasm, PC rustc 1.100에서 지음 · 출처 wasm-manifest.json).
 * 일부(부른 인자 보기)는 가짜 출구(진짜 WebAssembly.Memory 위, 안은 JS 기준 판).
 * 본 것: 기본 켬 · 결과 = JS 판과 비트 같음(CW-408 지문 포함) · 켜고 끌 때 도는 시뮬레이션이 그 자리에서 옮겨 가도 비트 같음(lag 고리·난수 위치를 이어받음 — fast-check + 고정 사례) ·
 * 만들기 실패 → JS + 까닭 · 단계 중 트랩 → 그 단계를 JS로 다시 하고 그 뒤 JS(비트 같음) · SimLive 같은 객체·같은 흐름.
 * 변이 확인(11-26): 옮길 때 난수 건너뛰기에서 고리 몫을 빼거나 · 고리 하나를 덜 채우거나 · 거울에 단계 뒤 a를 넣으면 아래 시험이 깨짐.
 */
import { afterEach, describe, expect, it } from 'vitest'
import fc from 'fast-check'
import wasmB64 from './rust/cw_particles.wasm?b64'
import { ParticleSim } from './particles.ts'
import { PARTICLES_RS, ParticleSimRs, makeParticleSim, particlesRsStatus, retryParticlesRs, setParticlesRsFactory, type ParticlesRsFactory } from './particles-rs.ts'
import { SimLive } from './sim-live.ts'
import { simExampleProject, SIM_NODE_TEMPLATE_ID } from './particles.ts'

type Ex = ReturnType<ParticlesRsFactory>
const bytes = Uint8Array.from(atob(wasmB64), (c) => c.charCodeAt(0))
const mod = new WebAssembly.Module(bytes)
const IMPORTS = { m: { jcos: Math.cos, jsin: Math.sin, jatan2: Math.atan2 } }
/** 진짜 wasm 출구(제품과 같은 바이트·같은 가져오기) */
const real = (): Ex => new WebAssembly.Instance(mod, IMPORTS).exports as unknown as Ex
/** 진짜 Memory + 안에서 JS 기준 판으로 계산하는 가짜 출구. calls에 step 인자를 남김 */
function fake(calls: number[][] = []): ParticlesRsFactory {
  return () => {
    const memory = new WebAssembly.Memory({ initial: 1 })
    let sim: ParticleSim | null = null, n = 0
    const v = (k: number) => new Float32Array(memory.buffer, k * 4 * n, n)
    const ex: Ex = {
      memory, abi_version: () => 1,
      init(count, seed) { n = count; sim = new ParticleSim(count, seed); const need = Math.ceil((12 * count) / 65536); if (need > 1) memory.grow(need - 1); v(0).set(sim.x); v(1).set(sim.y); v(2).set(sim.a); return 1 },
      ptr_x: () => 0, ptr_y: () => 4 * n, ptr_a: () => 8 * n,
      get_t: () => sim!.t, set_t: (t) => { sim!.t = t }, get_last_speed: () => sim!.lastSpeed, set_last_speed: (s) => { sim!.lastSpeed = s },
      step(dt, speed, coupling, noise, attract, lag, radius, force) {
        calls.push([dt, speed, coupling, noise, attract, lag, radius, force])
        sim!.x.set(v(0)); sim!.y.set(v(1)); sim!.a.set(v(2))
        sim!.step(dt, { speed, coupling, noise, attract, lag, radius }, force)
        v(0).set(sim!.x); v(1).set(sim!.y); v(2).set(sim!.a)
      },
    }
    return ex
  }
}
const same = (a: Float32Array, b: Float32Array) => { const p = new Uint32Array(a.buffer, a.byteOffset, a.length), q = new Uint32Array(b.buffer, b.byteOffset, b.length); return p.length === q.length && p.every((v, i) => v === q[i]) }
const sameSim = (r: ParticleSim, j: ParticleSim) => same(r.x, j.x) && same(r.y, j.y) && same(r.a, j.a) && Object.is(r.t, j.t) && Object.is(r.lastSpeed, j.lastSpeed)
const fnv = (u: Uint8Array) => { let h = 0x811c9dc5; for (const b of u) h = Math.imul(h ^ b, 0x01000193) >>> 0; return h.toString(16) }
/** perf-model.test.ts CW-408 고정 지문(JS 판 — 2026-11-07 고정) 그대로 */
const CW408 = ['b5e789d51aa59f038e51eaa', '6545e25b7342835af25e4c73', '9bd71f2cba04f4f729c473bc']

afterEach(() => { PARTICLES_RS.on = true; setParticlesRsFactory(null) })

describe('RUST-ON-01 입자 Rust wasm 기본 켬', () => {
  it('기본 켬 · 저장소 wasm을 올림 · 만든 시뮬레이션은 Rust 판 · 끄면 JS 판', () => {
    expect(PARTICLES_RS.on).toBe(true)
    const st = particlesRsStatus()
    expect(st.available).toBe(true); expect(st.why).toBe('')
    const r = makeParticleSim(50, 3) as ParticleSimRs
    expect(r).toBeInstanceOf(ParticleSimRs); expect(r.impl).toBe('rs')
    PARTICLES_RS.on = false
    expect((makeParticleSim(50, 3) as ParticleSimRs).impl).toBe('js')
  })

  it('CW-408 고정 지문: Rust wasm 판(makeParticleSim)이 JS 기준 지문을 그대로 냄', () => {
    const out: string[] = []
    for (const n of [10, 300, 2000]) {
      const s = makeParticleSim(n, 3) as ParticleSimRs
      expect(s.impl).toBe('rs')
      for (let i = 0; i < 300; i++) s.step(1 / 60, { speed: 1.3, coupling: 0.2, noise: 0.4 }, (i % 17) / 8)
      expect(s.impl).toBe('rs')
      out.push(fnv(new Uint8Array(s.a.slice().buffer)) + fnv(new Uint8Array(s.x.slice().buffer)) + fnv(new Uint8Array(s.y.slice().buffer)))
    }
    expect(out).toEqual(CW408)
  })

  it('진짜 wasm: 같은 입력이면 JS 판과 비트까지 같은 x·y·a·t·lastSpeed·정렬도·이웃 그래프(attract·lag·radius 포함)', () => {
    const r = makeParticleSim(400, 7), j = new ParticleSim(400, 7)
    for (let i = 0; i < 80; i++) {
      const s = i < 30 ? { speed: 1.2, coupling: 0.3, noise: 0.5 } : { speed: 1.2, coupling: 0.3, noise: 0.5, attract: i < 60 ? 0.4 : -0.7, lag: i < 60 ? 3 : 8, radius: i < 60 ? 2 : 3 }
      r.step(1 / 60, s, (i % 5) / 2); j.step(1 / 60, s, (i % 5) / 2)
    }
    expect(sameSim(r, j)).toBe(true)
    expect(r.coherence()).toBe(j.coherence())
    expect(r.neighbourGraph([0, 5, 9, 200, 399], 2)).toEqual(j.neighbourGraph([0, 5, 9, 200, 399], 2))
  })

  it('설정 기본값(attract·lag·radius 없으면 0·0·1)을 넘기고 · 나쁜 dt는 부르지 않음(JS처럼 아무것도 안 함)', () => {
    const calls: number[][] = []
    setParticlesRsFactory(fake(calls))
    const r = makeParticleSim(40, 1)
    r.step(1 / 60, { speed: 1, coupling: 0.2, noise: 0.3 }, 1)
    r.step(0, { speed: 1, coupling: 0.2, noise: 0.3 }, 1); r.step(Number.NaN, { speed: 1, coupling: 0.2, noise: 0.3 }, 1)
    r.step(1 / 60, { speed: 1, coupling: 0.2, noise: 0.3, attract: 0.4, lag: 3, radius: 2 }, 1)
    expect(calls.length).toBe(2)
    expect(calls[0]!.slice(4, 7)).toEqual([0, 0, 1]); expect(calls[1]!.slice(4, 7)).toEqual([0.4, 3, 2])
  })

  it('옮기기 고정 사례: lag 1~8 고리가 찬 채로 JS → Rust · Rust → JS, 다음 단계들이 JS만으로 돈 것과 비트 같음', () => {
    for (let lag = 1; lag <= 8; lag++) for (const startOn of [false, true]) {
      PARTICLES_RS.on = startOn
      const r = makeParticleSim(120, lag * 13) as ParticleSimRs, j = new ParticleSim(120, lag * 13), s = { speed: 1.1, coupling: 0.35, noise: 0.6, attract: 0.2, lag, radius: 2 }
      for (let i = 0; i < 12; i++) { r.step(1 / 60, s, 1); j.step(1 / 60, s, 1) }
      expect(r.hidden().ring.length).toBe(lag + 1)
      PARTICLES_RS.on = !startOn
      for (let i = 0; i < 12; i++) { const s2 = i < 6 ? s : { ...s, lag: 8 - (i % 8) }; r.step(1 / 60, s2, 1); j.step(1 / 60, s2, 1); expect(r.impl).toBe(startOn ? 'js' : 'rs'); expect(sameSim(r, j)).toBe(true) }
    }
  })

  it('켜고 끄기를 단계 사이 아무 때나 해도(도는 시뮬레이션이 그 자리에서 옮겨 감) JS만으로 돈 것과 단계마다 비트 같음 — fast-check', () => {
    const lagArb = fc.oneof({ weight: 6, arbitrary: fc.integer({ min: 1, max: 8 }) }, { weight: 1, arbitrary: fc.constant(0) }, { weight: 1, arbitrary: fc.constant(Number.NaN) }, { weight: 1, arbitrary: fc.double({ min: -2, max: 10, noNaN: true }) })
    const op = fc.oneof(
      { weight: 5, arbitrary: fc.record({ k: fc.constant('step' as const), dt: fc.oneof({ weight: 4, arbitrary: fc.constant(1 / 60) }, { weight: 1, arbitrary: fc.constantFrom(0, Number.NaN) }, { weight: 1, arbitrary: fc.double({ min: 1e-6, max: 0.3, noNaN: true }) }),
        speed: fc.double({ min: 0, max: 5, noNaN: true }), coupling: fc.double({ min: 0, max: 1, noNaN: true }), noise: fc.double({ min: 0.05, max: 1, noNaN: true }),
        attract: fc.double({ min: -1, max: 1, noNaN: true }), lag: lagArb, radius: fc.integer({ min: 1, max: 3 }), force: fc.oneof(fc.double({ min: -2, max: 10, noNaN: true }), fc.constant(Number.NaN)) }) },
      { weight: 2, arbitrary: fc.record({ k: fc.constant('toggle' as const) }) },
      { weight: 1, arbitrary: fc.record({ k: fc.constant('poke' as const), v: fc.double({ min: 0, max: 0.999, noNaN: true }), t: fc.double({ min: 0, max: 100, noNaN: true }) }) },
    )
    let moved = 0, movedWithRing = 0
    fc.assert(fc.property(fc.integer({ min: 10, max: 300 }), fc.integer({ min: -50, max: 999 }), fc.boolean(), fc.array(op, { minLength: 1, maxLength: 40 }), (n, seed, startOn, ops) => {
      PARTICLES_RS.on = startOn
      const r = makeParticleSim(n, seed) as ParticleSimRs, j = new ParticleSim(n, seed)
      for (const o of ops) {
        if (o.k === 'toggle') { PARTICLES_RS.on = !PARTICLES_RS.on; continue }
        if (o.k === 'poke') { r.x[0] = o.v; j.x[0] = o.v; r.a[n - 1] = o.v * 3; j.a[n - 1] = o.v * 3; r.t = o.t; j.t = o.t; continue }
        const before = r.impl, ring = r.hidden().ring.length
        const s = { speed: o.speed, coupling: o.coupling, noise: o.noise, attract: o.attract, lag: o.lag, radius: o.radius }
        r.step(o.dt, s, o.force); j.step(o.dt, s, o.force)
        if (r.impl !== before) { moved++; if (ring) movedWithRing++ }
        if (r.impl !== (PARTICLES_RS.on ? 'rs' : 'js') || !sameSim(r, j)) return false
      }
      return true
    }), { numRuns: 150, seed: 1126 })
    expect(moved).toBeGreaterThan(100) // 옮겨 가는 길을 실제로 많이 지났나
    expect(movedWithRing).toBeGreaterThan(50) // lag 고리를 들고 옮긴 것
  })

  it('단계 중 트랩(상태를 반쯤 바꾼 뒤): 그 단계를 JS로 다시 하고 그 뒤 JS — JS만으로 돈 것과 비트 같음 · 까닭이 보이고 새 입자도 JS · 다시 켜면 다시 Rust', () => {
    let calls = 0
    setParticlesRsFactory(() => { const e = real(); return { ...e, memory: e.memory, step: (...a: Parameters<Ex['step']>) => { if (++calls === 25) { e.step(...a); throw new Error('unreachable') } e.step(...a) } } })
    const r = makeParticleSim(300, 5) as ParticleSimRs, j = new ParticleSim(300, 5)
    expect(r.impl).toBe('rs')
    for (let i = 0; i < 60; i++) {
      const s = { speed: 1.4, coupling: 0.25, noise: 0.45, attract: 0.3, lag: i < 40 ? 4 : 2, radius: 2 }
      r.step(1 / 60, s, (i % 7) / 3); j.step(1 / 60, s, (i % 7) / 3)
      expect(r.impl).toBe(i < 24 ? 'rs' : 'js')
      expect(sameSim(r, j)).toBe(true)
    }
    const st = particlesRsStatus()
    expect(st.on).toBe(true); expect(st.available).toBe(false); expect(st.why).toMatch(/단계 실패 — 그 단계를 JS로 다시/); expect(st.fallbacks).toBe(1)
    expect(makeParticleSim(30, 1).constructor).toBe(ParticleSim)
    setParticlesRsFactory(null); retryParticlesRs()
    expect((makeParticleSim(30, 1) as ParticleSimRs).impl).toBe('rs')
  })

  it('못 만들면(인스턴스 실패·ABI 판 다름·init 거절) JS 판으로 물러나고 까닭을 남김', () => {
    setParticlesRsFactory(() => { throw new Error('인스턴스 실패') })
    expect(makeParticleSim(30, 1).constructor).toBe(ParticleSim)
    expect(particlesRsStatus().why).toMatch(/못 만듦/); expect(particlesRsStatus().available).toBe(false)
    setParticlesRsFactory(() => ({ ...real(), abi_version: () => 2 }))
    expect(makeParticleSim(30, 1).constructor).toBe(ParticleSim); expect(particlesRsStatus().why).toMatch(/ABI/)
    setParticlesRsFactory(() => { const e = real(); return { ...e, memory: e.memory, init: () => 0 } })
    expect(makeParticleSim(30, 1).constructor).toBe(ParticleSim); expect(particlesRsStatus().why).toMatch(/init 거절/)
  })

  it('SimLive(결과 한 바퀴): 켬·끔·중간에 바꿈 셋의 정렬도 흐름이 같고, 바꿔도 같은 시뮬레이션 객체(기록기가 끊기지 않음)', () => {
    const run = (flip: (i: number) => boolean) => {
      const p = simExampleProject(), live = new SimLive(); live.prepare(p); const out: number[] = [], objs = new Set<object>(), impls = new Set<string>()
      for (let i = 1; i <= 60; i++) { PARTICLES_RS.on = flip(i); const v = live.step(p, i / 30, 1 / 30); out.push(v.get(SIM_NODE_TEMPLATE_ID) ?? NaN); const sim = live.entries.get(SIM_NODE_TEMPLATE_ID)!.sim as ParticleSimRs; objs.add(sim); impls.add(sim.impl) }
      return { out, objs: objs.size, impls: [...impls].sort() }
    }
    const on = run(() => true), off = run(() => false), mixed = run((i) => Math.floor(i / 7) % 2 === 0)
    expect(on.impls).toEqual(['rs']); expect(off.impls).toEqual(['js']); expect(mixed.impls).toEqual(['js', 'rs'])
    expect(mixed.objs).toBe(1)
    expect(on.out).toEqual(off.out); expect(mixed.out).toEqual(off.out)
    expect(off.out.every(Number.isFinite)).toBe(true)
  })
})
