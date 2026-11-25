/**
 * RUST-PART-01 (2026-11-25, 실험) — 입자 시뮬레이션의 Rust 판(engine/rust-particles → wasm)을 JS ParticleSim과 **같은 모양**으로 잇는 곳 + 기능 스위치.
 *
 * - 기본은 JS 판(`PARTICLES_RS.on = false`). 켜도 wasm 파일(`./rust/cw_particles.wasm`, build-wasm.sh가 만듦)이 없거나 못 올리면 JS 판으로 돌고 이유를 `particlesRsStatus()`에 남긴다.
 * - 뜻의 기준은 particles.ts(JS). Rust 판은 같은 순서·같은 연산으로 비트까지 같은 상태를 낸다 — 삼각함수는 이 파일이 JS Math를 넘겨 주므로 V8과 같다
 *   (차등·성질 기반 시험: tools/perf/particles-diff.ts · Rust 지문 시험: engine/rust-particles/tests/fingerprint.rs = perf-model.test CW-408 지문).
 * - 상태 배열 x·y·a는 wasm 메모리 위의 Float32Array 보기 — 다른 코드(entrain·되살리기 x.set·그리기·궤적 기록)가 JS 판과 똑같이 읽고 쓴다.
 *   wasm 쪽 할당은 init 한 번뿐이라 메모리가 그 뒤로 커지지 않아 보기가 떨어지지 않는다(시뮬레이션마다 인스턴스 하나).
 * - 숨은 상태(난수 위치)도 wasm 안에 있어 port-state의 "더미 단계로 난수 위치 맞추기"가 그대로 맞는다(같은 수를 뽑음).
 * 정직: 2026-11-25 이 VM에서는 wasm 대상 표준 라이브러리 내려받기가 막혀(프록시 403) wasm을 짓지 못했다 — 그동안 이 스위치를 켜도 JS 판이다.
 */
/// <reference types="vite/client" />
import { ParticleSim, type SimSettings } from './particles.ts'

export const PARTICLES_RS = { on: false }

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
export function setParticlesRsFactory(f: ParticlesRsFactory | null): void { factory = f ?? undefined; why = '' }
export function particlesRsStatus(): { on: boolean; available: boolean; why: string } {
  if (factory === undefined) factory = wasmFactory()
  return { on: PARTICLES_RS.on, available: !!factory, why }
}

export class ParticleSimRs extends ParticleSim {
  private readonly w: Exports
  constructor(count: number, seed: number, w: Exports) {
    super(0, seed) // JS 쪽 배열·난수는 쓰지 않음(빈 것) — 상태는 모두 wasm 안
    if (w.abi_version() !== PARTICLES_ABI) throw new Error(`ABI 판이 다름(${w.abi_version()} ≠ ${PARTICLES_ABI})`)
    if (w.init(count, seed) !== 1) throw new Error(`init 거절(입자 ${count})`)
    this.w = w
    const buf = w.memory.buffer
    const view = (ptr: number) => new Float32Array(buf, ptr, count)
    Object.defineProperties(this, {
      count: { value: count, enumerable: true },
      x: { value: view(w.ptr_x()), enumerable: true }, y: { value: view(w.ptr_y()), enumerable: true }, a: { value: view(w.ptr_a()), enumerable: true },
      t: { get: () => w.get_t(), set: (v: number) => { w.set_t(v) }, enumerable: true },
      lastSpeed: { get: () => w.get_last_speed(), set: (v: number) => { w.set_last_speed(v) }, enumerable: true },
    })
  }
  override step(dt: number, s: Pick<SimSettings, 'speed' | 'coupling' | 'noise'> & Partial<Pick<SimSettings, 'attract' | 'lag' | 'radius'>>, force: number): void {
    // JS 판과 같은 기본값(s.attract ?? 0 · s.lag ?? 0 · s.radius ?? 1). 거르기(dt·force·NaN)는 Rust가 JS와 같은 규칙으로
    if (this.x.buffer !== this.w.memory.buffer) throw new Error('wasm 메모리가 커져 상태 보기가 떨어짐(init 뒤 커지면 안 됨)') // 방어 — 조용히 옛 보기를 쓰지 않음
    try { this.w.step(dt, s.speed, s.coupling, s.noise, s.attract ?? 0, s.lag ?? 0, s.radius ?? 1, force) } catch (e) {
      why = `wasm 단계 실패(이 뒤 새 입자는 JS 판): ${(e as Error).message}`; PARTICLES_RS.on = false; throw e // 조용히 다른 난수로 이어 가지 않음
    }
  }
}

/** 입자 시뮬레이션 만들기 — 스위치가 켜지고 wasm이 있으면 Rust 판, 아니면 JS 판(기존 그대로). */
export function makeParticleSim(count: number, seed: number): ParticleSim {
  if (PARTICLES_RS.on) {
    const st = particlesRsStatus()
    if (st.available) try { return new ParticleSimRs(count, seed, factory!()) } catch (e) { why = `wasm 판을 못 만듦: ${(e as Error).message}` }
  }
  return new ParticleSim(count, seed)
}
