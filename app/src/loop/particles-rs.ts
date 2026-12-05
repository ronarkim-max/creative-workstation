/**
 * RUST-PART-01 (2026-11-25) · RUST-ON-01 (2026-11-26 사용자 "켜기 + 화면 확인") — 입자 시뮬레이션의 Rust 판(engine/rust-particles → wasm)을
 * JS ParticleSim과 **같은 모양**으로 잇는 곳 + 기능 스위치.
 *
 * - 기본은 **켬**(`PARTICLES_RS.on = true` — 앱 설정 칸이 덮어씀: app/rust-engine-setting.ts). 결과는 비트 같음이 계약
 *   (PC·VM 차등 고정 6/6·성질 300/300 — RUST_MIGRATION_EXPERIMENTS 13절, 이 파일 시험 src/loop/particles-rs.test.ts는 저장소의 진짜 wasm으로).
 * - 저절로 JS로(조용히 넘어가지 않음 — 까닭이 `particlesRsStatus().why`):
 *   · wasm 파일 없음 / 못 올림(CSP 등) / 인스턴스·ABI 판·init 실패 → 그 시뮬레이션은 처음부터 JS 판.
 *   · 단계 중 트랩 → **그 단계를 JS 판으로 다시**(단계 전 상태를 JS 쪽에 복사해 둠 — x·y·a·t·lastSpeed + 숨은 상태: 뽑은 난수 수·lag 고리) 하고 그 뒤로 JS.
 *     JS 판의 같은 단계와 비트까지 같은 상태가 됨(시험).
 * - 스위치를 바꾸면 **이미 도는 시뮬레이션도 다음 단계부터 그 판으로 옮겨 감**(같은 객체 — 기록기·고른 입자가 끊기지 않음). 옮길 때 숨은 상태를 그대로 이어서
 *   결과가 바꾸지 않은 것과 비트까지 같다(시험: 무작위로 켜고 끄며 JS만으로 돈 것과 단계마다 비교).
 * - 상태 배열 x·y·a는 Rust 판이면 wasm 메모리 위의 Float32Array 보기, JS 판이면 JS 배열 — 다른 코드(entrain·되살리기 x.set·그리기·궤적)가 똑같이 읽고 쓴다.
 *   wasm 쪽 할당은 init 한 번뿐이라 메모리가 그 뒤로 커지지 않아 보기가 떨어지지 않는다(시뮬레이션마다 인스턴스 하나).
 */
/// <reference types="vite/client" />
import { PARTICLE_MAX_LAG, ParticleSim, type ParticleHidden, type SimSettings } from './particles.ts'
import { mulberry32State } from './signal.ts'

/** on = 사람이 고른 설정(앱 설정 칸). 실제로 어느 판으로 도는지는 particlesRsStatus() */
export const PARTICLES_RS = { on: true }

// tools(tsconfig.node — DOM 형식 없음)도 이 파일을 읽으므로 WebAssembly는 globalThis에서 꺼냄(music-render.ts와 같은 꼴)
interface WasmMemory { readonly buffer: ArrayBuffer }
interface WasmApi { Module: new (b: Uint8Array) => object; Instance: new (m: object, imports: object) => { exports: unknown } }
const WA = () => (globalThis as unknown as { WebAssembly: WasmApi }).WebAssembly
/** 공통 ABI 판(RUST_INTEGRATION_ARCHITECTURE_20261125.md §1.2) — 다르면 쓰지 않고 JS 판 */
export const PARTICLES_ABI = 1
interface Exports {
  memory: WasmMemory
  abi_version(): number
  /** 1 = 됨 · 0 = 못 함(입자 수 범위 밖) */
  init(count: number, seed: number): number
  ptr_x(): number; ptr_y(): number; ptr_a(): number
  get_t(): number; set_t(v: number): void
  get_last_speed(): number; set_last_speed(v: number): void
  step(dt: number, speed: number, coupling: number, noise: number, attract: number, lag: number, radius: number, force: number): void
}
/** 시뮬레이션 하나의 wasm 출구를 만드는 것(시험은 가짜를 끼울 수 있음) */
export type ParticlesRsFactory = () => Exports

// vite가 이 부르기를 빌드 때 파일 목록(없으면 빈 것)으로 바꾼다. vite 없이 node로 직접 도는 도구(tools/maxfb-measure 등)에서는 import.meta.glob이 없어 빈 것
let files: Record<string, string> = {}
try { files = import.meta.glob<string>('./rust/cw_particles.wasm', { query: '?b64', import: 'default', eager: true }) } catch { files = {} }
const IMPORTS = { m: { jcos: Math.cos, jsin: Math.sin, jatan2: Math.atan2 } }
let factory: ParticlesRsFactory | null | undefined
let why = ''
/** 되돌아간 횟수(만들기 실패·단계 트랩·옮기기 실패) — 상태 글용 */
let fallbacks = 0
const fellBack = (w: string) => { why = w; fallbacks++ }

function wasmFactory(): ParticlesRsFactory | null {
  const b64 = Object.values(files)[0]
  if (!b64) { why = 'wasm 파일 없음(engine/rust-particles/build-wasm.sh로 짓기 전)'; return null }
  try {
    const bin = atob(b64), bytes = new Uint8Array(bin.length)
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
    const W = WA(), mod = new W.Module(bytes)
    return () => new W.Instance(mod, IMPORTS).exports as unknown as Exports
  } catch (e) { why = `wasm을 못 올림: ${(e as Error).message}`; return null } // 배포본 CSP에 'wasm-unsafe-eval'이 없으면 여기
}
/** 시험용: 출구 공급자를 바꿈(null = 다시 파일에서) */
export function setParticlesRsFactory(f: ParticlesRsFactory | null): void { factory = f ?? undefined; why = ''; fallbacks = 0 }
/** 되돌아간 뒤 다시 해 보기(설정을 다시 켤 때) — 파일에서 다시 올림 */
export function retryParticlesRs(): void { if (factory === null) { factory = undefined; why = '' } }
/** on = 설정 · available = wasm을 쓸 수 있음 · why = JS로 도는/되돌아간 까닭 · fallbacks = 되돌아간 횟수 */
export function particlesRsStatus(): { on: boolean; available: boolean; why: string; fallbacks: number } {
  if (factory === undefined) factory = wasmFactory()
  return { on: PARTICLES_RS.on, available: !!factory, why, fallbacks }
}

type StepSettings = Pick<SimSettings, 'speed' | 'coupling' | 'noise'> & Partial<Pick<SimSettings, 'attract' | 'lag' | 'radius'>>
const RING = PARTICLE_MAX_LAG + 1

/** wasm init에 줄 seed: Rust Mulberry32::new(seed·7919+1)의 상태가 want가 되는 수(JS·Rust 모두 IEEE f64 곱·더하기라 같은 값) */
function seedForState(want: number): number | null {
  if (want === 0) return null // 상태 0은 init이 1로 바꿈 — 못 만듦(2^-32 확률)
  for (const s of [(want - 0.5) / 7919, (want - 0.25) / 7919, (want - 0.75) / 7919]) if (((Math.floor(s * 7919 + 1) >>> 0) || 1) === want) return s
  return null
}

/**
 * 판을 옮길 수 있는 입자 시뮬레이션. impl = 'rs'(Rust wasm) | 'js'(JS 판 — 안에 ParticleSim 하나).
 * 단계마다 PARTICLES_RS.on을 보고 다르면 옮겨 간다(follow). 만들 때 w를 주면 Rust 판에서 시작(도구·시험 — 옛 모양 그대로).
 */
export class ParticleSimRs extends ParticleSim {
  private w: Exports | null = null
  private js: ParticleSim | null = null
  private vx!: Float32Array; private vy!: Float32Array; private va!: Float32Array
  /** Rust 판일 때 JS 쪽에 두는 것: 단계 전 상태(트랩이면 이것으로 JS가 그 단계를 다시) · lag 고리 거울 · 뽑은 난수 수 */
  private readonly px: Float32Array; private readonly py: Float32Array; private readonly pa: Float32Array
  private readonly mirror: Float32Array
  private mStart = 0; private mLen = 0; private rsDrawn = 0
  /** 설정을 따라 옮겨 가는가(도구가 w를 직접 주면 따르지 않음 — 그 판 그대로 잼) */
  private readonly follows: boolean
  constructor(count: number, seed: number, w?: Exports) {
    super(0, seed) // JS 쪽 배열·난수는 쓰지 않음(빈 것) — 상태는 wasm 안 또는 안쪽 JS 판
    const n = count
    this.px = new Float32Array(n); this.py = new Float32Array(n); this.pa = new Float32Array(n); this.mirror = new Float32Array(n * RING)
    Object.defineProperties(this, {
      count: { value: count, enumerable: true },
      x: { get: () => (this.w ? this.vx : this.js!.x), enumerable: true }, y: { get: () => (this.w ? this.vy : this.js!.y), enumerable: true }, a: { get: () => (this.w ? this.va : this.js!.a), enumerable: true },
      t: { get: () => (this.w ? this.w.get_t() : this.js!.t), set: (v: number) => { if (this.w) this.w.set_t(v); else this.js!.t = v }, enumerable: true },
      lastSpeed: { get: () => (this.w ? this.w.get_last_speed() : this.js!.lastSpeed), set: (v: number) => { if (this.w) this.w.set_last_speed(v); else this.js!.lastSpeed = v }, enumerable: true },
    })
    this.follows = w === undefined
    if (w) this.attach(w, null) // 실패하면 예외(만드는 쪽이 JS 판으로)
    else if (!PARTICLES_RS.on || !particlesRsStatus().available) this.js = new ParticleSim(count, seed)
    else this.attach(factory!(), null)
  }
  /** 지금 어느 판인가 */
  get impl(): 'rs' | 'js' { return this.w ? 'rs' : 'js' }

  /** wasm 출구를 붙임. from이 있으면 그 JS 판의 보이는·숨은 상태를 그대로 이어받음(난수 위치 = seed를 골라서, lag 고리 = 더미 단계로 채워서) */
  private attach(w: Exports, from: ParticleSim | null): void {
    const n = this.count
    if (w.abi_version() !== PARTICLES_ABI) throw new Error(`ABI 판이 다름(${w.abi_version()} ≠ ${PARTICLES_ABI})`)
    const h: ParticleHidden = from ? from.hidden() : { drawn: 3 * n, ring: [] }
    let seed = this.seed
    if (from) {
      // init이 3n개, 고리 채우는 더미 단계가 고리 칸마다 n개를 뽑으므로 그만큼 앞 상태에서 시작
      const want = mulberry32State(this.seed * 7919 + 1, h.drawn - 3 * n - h.ring.length * n)
      const s = seedForState(want)
      if (s === null) throw new Error('난수 위치를 이을 seed를 못 찾음')
      seed = s
    }
    if (w.init(n, seed) !== 1) throw new Error(`init 거절(입자 ${n})`)
    const buf = w.memory.buffer
    const vx = new Float32Array(buf, w.ptr_x(), n), vy = new Float32Array(buf, w.ptr_y(), n), va = new Float32Array(buf, w.ptr_a(), n)
    if (from) {
      // lag 고리: 더미 단계(빠르기 0 · 결합 0 · 잡음 0 · lag 8)가 단계 전 a를 고리에 넣음 — 오래된 것부터. 나머지 값은 바로 아래에서 덮어씀
      for (const r of h.ring) { va.set(r); w.step(1e-9, 0, 0, 0, 0, PARTICLE_MAX_LAG, 1, 0) }
      if (vx.buffer !== w.memory.buffer) throw new Error('wasm 메모리가 커짐')
      vx.set(from.x); vy.set(from.y); va.set(from.a); w.set_t(from.t); w.set_last_speed(from.lastSpeed)
    }
    h.ring.forEach((r, k) => this.mirror.set(r, k * n)); this.mStart = 0; this.mLen = h.ring.length; this.rsDrawn = h.drawn
    this.vx = vx; this.vy = vy; this.va = va; this.w = w; this.js = null
  }
  /** Rust 판 → JS 판(보이는·숨은 상태 그대로) */
  private detach(): void {
    const w = this.w!, n = this.count, ring: Float32Array[] = []
    for (let k = 0; k < this.mLen; k++) { const s0 = ((this.mStart + k) % RING) * n; ring.push(this.mirror.subarray(s0, s0 + n)) }
    this.js = ParticleSim.resume(n, this.seed, { x: this.vx, y: this.vy, a: this.va, t: w.get_t(), lastSpeed: w.get_last_speed(), drawn: this.rsDrawn, ring })
    this.w = null
  }
  /** 설정을 따라 판을 옮김(단계 전에). 옮기지 못하면 지금 판 그대로 + 까닭 */
  follow(): void {
    if (!this.follows) return
    const want = PARTICLES_RS.on && particlesRsStatus().available
    if (want && !this.w) { try { this.attach(factory!(), this.js!) } catch (e) { this.w = null; factory = null; fellBack(`Rust 판으로 못 옮김(JS 그대로): ${(e as Error).message}`) } }
    else if (!want && this.w) this.detach()
  }
  override hidden(): ParticleHidden {
    if (!this.w) return this.js!.hidden()
    const n = this.count, ring: Float32Array[] = []
    for (let k = 0; k < this.mLen; k++) { const s0 = ((this.mStart + k) % RING) * n; ring.push(this.mirror.slice(s0, s0 + n)) }
    return { drawn: this.rsDrawn, ring }
  }

  override step(dt: number, s: StepSettings, force: number): void {
    this.follow()
    const w = this.w
    if (!w) { this.js!.step(dt, s, force); return }
    if (!(dt > 0) || !Number.isFinite(dt)) return // JS 판과 같음(아무것도 안 함) — Rust도 같지만 부르지 않음
    if (this.vx.buffer !== w.memory.buffer) throw new Error('wasm 메모리가 커져 상태 보기가 떨어짐(init 뒤 커지면 안 됨)') // 방어 — 조용히 옛 보기를 쓰지 않음
    const n = this.count
    this.px.set(this.vx); this.py.set(this.vy); this.pa.set(this.va)
    const t0 = w.get_t(), ls0 = w.get_last_speed()
    try {
      // JS 판과 같은 기본값(s.attract ?? 0 · s.lag ?? 0 · s.radius ?? 1). 거르기(force·NaN)는 Rust가 JS와 같은 규칙으로
      w.step(dt, s.speed, s.coupling, s.noise, s.attract ?? 0, s.lag ?? 0, s.radius ?? 1, force)
    } catch (e) {
      // 트랩: 단계 전 상태에서 JS 판을 만들어 **이 단계를 JS로 다시** — 그 뒤로 JS. wasm 상태(중간에 멈춘 것)는 버림
      const ring: Float32Array[] = []
      for (let k = 0; k < this.mLen; k++) { const s0 = ((this.mStart + k) % RING) * n; ring.push(this.mirror.subarray(s0, s0 + n)) }
      this.js = ParticleSim.resume(n, this.seed, { x: this.px, y: this.py, a: this.pa, t: t0, lastSpeed: ls0, drawn: this.rsDrawn, ring })
      this.w = null; factory = null
      fellBack(`wasm 단계 실패 — 그 단계를 JS로 다시 하고 그 뒤 JS: ${(e as Error).message}`)
      this.js.step(dt, s, force)
      return
    }
    this.rsDrawn += n
    // lag 고리 거울(JS step과 같은 규칙 — 단계 전 a를 넣음)
    const lag = Math.max(0, Math.min(8, Math.round(s.lag ?? 0)))
    if (lag > 0) {
      if (this.mLen === RING) { this.mStart = (this.mStart + 1) % RING; this.mLen-- }
      this.mirror.set(this.pa, ((this.mStart + this.mLen) % RING) * n); this.mLen++
      while (this.mLen > lag + 1) { this.mStart = (this.mStart + 1) % RING; this.mLen-- }
    } else if (this.mLen) { this.mLen = 0; this.mStart = 0 }
  }
}

/** 입자 시뮬레이션 만들기 — wasm을 쓸 수 있으면 판을 옮길 수 있는 것(설정이 켜졌으면 Rust 판에서 시작), 아니면 JS 판(기존 그대로). */
export function makeParticleSim(count: number, seed: number): ParticleSim {
  if (particlesRsStatus().available) {
    try { return new ParticleSimRs(count, seed) } catch (e) { fellBack(`wasm 판을 못 만듦: ${(e as Error).message}`); if (factory) factory = null }
  }
  return new ParticleSim(count, seed)
}
