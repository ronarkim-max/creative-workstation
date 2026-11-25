/// <reference types="vite/client" />
/**
 * RUST-PUSH-01 (2026-11-25) · RUST-ON-01 (2026-11-26) — 밀어내기 장 CPU 단계의 Rust 판(engine/rust-push → wasm)을 `stepPushCpu`와 **같은 모양**으로 + 기능 스위치.
 * - 기본 **켬**(앱 설정 칸이 덮어씀 — app/rust-engine-setting.ts, 입자와 같은 칸). 근거: 저장소 wasm으로 `tools/perf/push-diff.ts --wasm` 고정 1 + 성질 300 × seed 2개 비트 같음(11-26 VM).
 * - 상태(pos·vel)는 그대로 JS 배열이 주인. 단계마다 wasm 작업 칸으로 복사 → Rust f32 단계 → 되복사(입자 1만 = 왕복 320 KB). wasm이 실패하면 **그 단계를 JS 판으로 다시**
 *   (복사해 돌려놓기 전이라 상태가 그대로 — 결과가 같음) 하고 스위치를 끈다.
 * - 뜻의 기준은 push-field.ts stepPushCpu(f32 흉내). Rust f32 판이 비트까지 같음: tools/perf/push-diff.ts(네이티브 차등·fast-check).
 * - on은 사람이 고른 설정 — 되돌아가도 바꾸지 않는다(되돌아감은 available = false + why로 보임).
 */
import { stepPushCpu, type PushState } from './push-field.ts'

export const PUSH_RS = { on: true }
export const PUSH_ABI = 1
/** 작업 칸 크기(입자 수) — 넘는 상태는 JS 판 */
export const PUSH_RS_MAX = 10000
interface WasmMemory { readonly buffer: ArrayBuffer }
interface WasmApi { Module: new (b: Uint8Array) => object; Instance: new (m: object, imports: object) => { exports: unknown } }
const WA = () => (globalThis as unknown as { WebAssembly: WasmApi }).WebAssembly
interface Exports { memory: WasmMemory; abi_version(): number; init(max: number): number; ptr_pos(): number; ptr_vel(): number; ptr_c(): number; step(count: number, limit: number): number; inside(): number }
export type PushRsFactory = () => Exports
let files: Record<string, string> = {}
try { files = import.meta.glob<string>('./rust/cw_push.wasm', { query: '?b64', import: 'default', eager: true }) } catch { files = {} }
let factory: PushRsFactory | null | undefined, why = '', fallbacks = 0
let inst: { w: Exports; pos: Float32Array; vel: Float32Array; c: Float32Array } | null = null
function wasmFactory(): PushRsFactory | null {
  const b64 = Object.values(files)[0]
  if (!b64) { why = 'wasm 파일 없음(engine/rust-push/build-wasm.sh로 짓기 전)'; return null }
  try { const bin = atob(b64), bytes = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i); const W = WA(), mod = new W.Module(bytes); return () => new W.Instance(mod, {}).exports as unknown as Exports } catch (e) { why = `wasm을 못 올림: ${(e as Error).message}`; return null }
}
export function setPushRsFactory(f: PushRsFactory | null): void { factory = f ?? undefined; inst = null; why = ''; fallbacks = 0 }
/** 되돌아간 뒤 다시 해 보기(설정을 다시 켤 때) */
export function retryPushRs(): void { if (factory === null) { factory = undefined; inst = null; why = '' } }
export function pushRsStatus(): { on: boolean; available: boolean; why: string; fallbacks: number } { if (factory === undefined) factory = wasmFactory(); return { on: PUSH_RS.on, available: !!factory, why, fallbacks } }
function open(): typeof inst {
  if (inst) return inst
  if (!pushRsStatus().available) return null
  try {
    const w = factory!()
    if (w.abi_version() !== PUSH_ABI) throw new Error(`ABI 판이 다름(${w.abi_version()} ≠ ${PUSH_ABI})`)
    if (w.init(PUSH_RS_MAX) !== 1) throw new Error('init 거절')
    const buf = w.memory.buffer
    return inst = { w, pos: new Float32Array(buf, w.ptr_pos(), 4 * PUSH_RS_MAX), vel: new Float32Array(buf, w.ptr_vel(), 4 * PUSH_RS_MAX), c: new Float32Array(buf, w.ptr_c(), 8) }
  } catch (e) { why = `wasm 판을 못 만듦: ${(e as Error).message}`; fallbacks++; factory = null; return null }
}
/** stepPushCpu와 같은 뜻·같은 돌려준 값. 스위치가 켜지고 wasm이 있으면 Rust 판, 아니면 JS 판 */
export function stepPushCpuSel(st: PushState, c: Float32Array, limit = st.count): number {
  const x = PUSH_RS.on ? open() : null
  if (!x || st.count > PUSH_RS_MAX || x.pos.buffer !== x.w.memory.buffer) return stepPushCpu(st, c, limit)
  if (!(c[6]! > 0)) { st.inside = 0; return 0 } // JS와 같음(돌지 않음 · tick 그대로)
  const n4 = 4 * st.count
  try {
    x.pos.set(st.pos.subarray(0, n4)); x.vel.set(st.vel.subarray(0, n4)); x.c.set(c.subarray(0, 8))
    const n = Math.min(st.count, Math.max(0, limit)) // JS 판이 돌려주는 값 그대로(정수가 아닐 수 있음)
    const ran = x.w.step(st.count, Math.ceil(n) || 0) // JS: i < n → 도는 입자 수는 올림 · NaN이면 0
    if (ran === 0xffffffff) return stepPushCpu(st, c, limit)
    st.pos.set(x.pos.subarray(0, n4)); st.vel.set(x.vel.subarray(0, n4)); st.inside = x.w.inside(); st.tick++
    return n
  } catch (e) { why = `wasm 단계 실패 — 그 단계를 JS로 다시 하고 그 뒤 JS: ${(e as Error).message}`; fallbacks++; factory = null; inst = null; return stepPushCpu(st, c, limit) }
}
