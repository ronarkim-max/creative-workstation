/**
 * RUE PoC-0 측정 도구(사용자 승인 RUE-13 · 정본 docs/working/PD_UNIFIED_ENGINE_PLAN_20261126.md §9) — 공통 부분.
 * **제품 코드가 아니다.** 제품의 pd-lite.wasm·`pdEngine`(공개 pde_* 함수)을 그대로 쓰고, 섬 스케줄·다음 인스턴스 준비(L1)는
 * 이 하네스 안에서만 흉내 낸다. SAB·스레드·COOP/COEP 없음(RUE-09).
 * 결과 문서: docs/working/final/RUE_POC0_MEASURE_20261126.md
 */
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { cpus, loadavg } from 'node:os'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { pdEngine, type PdEngine } from '../../src/worklets/pd-kernel.ts'
import type { WasmModule } from '../../src/worklets/cardinal-kernel.ts'

const HERE = dirname(fileURLToPath(import.meta.url))
export const WASM_PATH = join(HERE, '..', '..', 'src', 'worklets', 'pd', 'pd-lite.wasm')
export const SR = 48000
/** 처리기 호출 하나(Web Audio quantum 128프레임) 예산 ms — 48 kHz */
export const BUDGET_MS = (128 / SR) * 1000
export const TICK = 64

let modCache: WasmModule | null = null
export function wasmModule(): WasmModule {
  // oxlint-disable-next-line no-explicit-any
  if (!modCache) modCache = new (globalThis as any).WebAssembly.Module(readFileSync(WASM_PATH)) as WasmModule
  return modCache
}
export const wasmSha = () => createHash('sha256').update(readFileSync(WASM_PATH)).digest('hex')
/** 새 Pd 하나 = 새 wasm 인스턴스(제품의 트랙 하나와 같은 단위) */
export function newPd(): PdEngine {
  const e = pdEngine(wasmModule(), SR)
  if (!e.ok) throw new Error('pd init failed')
  return e
}
export const now = () => performance.now()
/** 그 인스턴스의 wasm 메모리 바이트(render가 돌려주는 보기의 buffer = 인스턴스 메모리 — 64프레임 하나를 그림) */
export const memBytes = (e: PdEngine) => e.render(TICK).buffer.byteLength

// ---------- 통계 ----------
export interface Stat { n: number; min: number; p50: number; p95: number; max: number; mean: number }
export function stat(xs: number[]): Stat {
  if (!xs.length) return { n: 0, min: NaN, p50: NaN, p95: NaN, max: NaN, mean: NaN }
  const s = [...xs].sort((a, b) => a - b), q = (p: number) => s[Math.min(s.length - 1, Math.max(0, Math.ceil(p * s.length) - 1))]!
  return { n: s.length, min: s[0]!, p50: q(0.5), p95: q(0.95), max: s[s.length - 1]!, mean: s.reduce((a, b) => a + b, 0) / s.length }
}
export const r3 = (x: number) => (Number.isFinite(x) ? Math.round(x * 1000) / 1000 : x)
export const fmt = (s: Stat) => `n=${s.n} p50=${r3(s.p50)} p95=${r3(s.p95)} max=${r3(s.max)}`

// ---------- 환경 ----------
export interface Env { where: string; at: string; node: string; cpu: string; cores: number; load: number[]; wasmSha256: string }
export function env(where: string): Env {
  const c = cpus()
  return { where, at: new Date().toISOString(), node: process.version, cpu: c[0]?.model ?? '?', cores: c.length, load: loadavg().map(r3), wasmSha256: wasmSha() }
}

// ---------- 패치 만들기(FUDI — 제품 pd-canvas에 들어가는 것과 같은 말) ----------
export interface Patch { fudi: string; boxes: number; signalBoxes: number; connects: number; statements: number }
/**
 * 'voices' 꼴: 무리 g마다 신호 상자 8개 — osc~ → *~(phasor~ 곱) → lop~ → hip~ → *~ 0.001 → clip~ → +~(앞 무리 합) · phasor~
 * 마지막 무리 +~ → dac~ 두 채널. 신호 상자 수 ≈ 8 × 무리 + dac~. 실제 패치(보이스·필터·합)를 닮게 — 모양에 따라 정렬 시간이 다를 수 있음(chain 꼴과 비교).
 */
export function voicesPatch(signalBoxes: number, seed = 0): Patch {
  const groups = Math.max(1, Math.round((signalBoxes - 1) / 8))
  const L: string[] = [], C: string[] = []
  let prevSum = -1
  for (let g = 0; g < groups; g++) {
    const b = L.length, x = 10 + (g % 40) * 60, y = 10 + Math.floor(g / 40) * 300
    L.push(`obj ${x} ${y} osc~ ${220 + g + seed}`, `obj ${x + 30} ${y} phasor~ ${0.5 + g * 0.01}`, `obj ${x} ${y + 30} *~`, `obj ${x} ${y + 60} lop~ 3000`,
      `obj ${x} ${y + 90} hip~ 20`, `obj ${x} ${y + 120} *~ 0.001`, `obj ${x} ${y + 150} clip~ -1 1`, `obj ${x} ${y + 180} +~`)
    C.push(`connect ${b} 0 ${b + 2} 0`, `connect ${b + 1} 0 ${b + 2} 1`, `connect ${b + 2} 0 ${b + 3} 0`, `connect ${b + 3} 0 ${b + 4} 0`,
      `connect ${b + 4} 0 ${b + 5} 0`, `connect ${b + 5} 0 ${b + 6} 0`, `connect ${b + 6} 0 ${b + 7} 0`)
    if (prevSum >= 0) C.push(`connect ${prevSum} 0 ${b + 7} 1`)
    prevSum = b + 7
  }
  const dac = L.length; L.push('obj 10 2000 dac~'); C.push(`connect ${prevSum} 0 ${dac} 0`, `connect ${prevSum} 0 ${dac} 1`)
  return { fudi: [...L, ...C].map((s) => `${s};`).join('\n'), boxes: L.length, signalBoxes: L.length, connects: C.length, statements: L.length + C.length }
}
/** 'chain' 꼴: osc~ 하나 → *~ 0.999 를 길게 한 줄로 → dac~ (가장 단순한 모양 — 정렬 비용이 모양에 따라 다른지 보려고) */
export function chainPatch(signalBoxes: number): Patch {
  const n = Math.max(3, signalBoxes), L = ['obj 10 10 osc~ 220'], C: string[] = []
  for (let i = 1; i < n - 1; i++) { L.push(`obj ${10 + (i % 50) * 40} ${10 + Math.floor(i / 50) * 30} *~ 0.999`); C.push(`connect ${i - 1} 0 ${i} 0`) }
  L.push('obj 10 2000 dac~'); C.push(`connect ${n - 2} 0 ${n - 1} 0`, `connect ${n - 2} 0 ${n - 1} 1`)
  return { fudi: [...L, ...C].map((s) => `${s};`).join('\n'), boxes: L.length, signalBoxes: L.length, connects: C.length, statements: L.length + C.length }
}

/** pos부터 ';' n개 뒤 자리(pd-kernel의 afterStatements와 같은 규칙 — 탈출 '\;' 건너뜀) */
export function afterStatements(t: string, pos: number, n: number) {
  for (let i = pos; i < t.length; i++) { const c = t.charCodeAt(i); if (c === 92) { i++; continue } if (c === 59 && --n === 0) return i + 1 }
  return t.length
}
/** 캔버스를 다 지움(DSP 끈 채) */
export function clearAll(e: PdEngine) { e.fudi('__dsp 0;'); while (e.clearSome(64) > 0) { /* 계속 */ } }
/** 패치 글을 16문장씩 나눠 넣음(제품 PD_BUILD_SLICE와 같음) → 조각마다 ms */
export function buildSliced(e: PdEngine, t: string, slice = 16): number[] {
  const out: number[] = []
  for (let pos = 0; pos < t.length;) {
    const end = afterStatements(t, pos, slice), t0 = now()
    if (e.fudiRange(t, pos, end) < 0) throw new Error('fudi refused')
    out.push(now() - t0); pos = end
  }
  return out
}

// ---------- 섬 사이 오디오를 흉내 내는 길(M2 — 의미 확인용, 비용 아님) ----------
/** 앱 → Pd 오디오 입력이 아직 없다(pde_init 입력 0). 하네스는 배열 [array define 이름 64]에 64표본을 FUDI로 쓰고 [tabreceive~ 이름]이 그 틱에 읽게 한다.
 *  FUDI 글을 만들고 푸는 값은 비용 측정에 쓰지 않는다(M5는 메모리 복사 대리값을 따로 잰다). */
export function writeTable(e: PdEngine, name: string, x: Float32Array) {
  let s = `__send ${name} 0`
  for (let i = 0; i < x.length; i++) s += ' ' + (x[i] === 0 ? '0' : String(x[i]))
  if (e.fudi(s + ';') < 0) throw new Error('table write refused')
}
/** 한 틱(64) 그리기 → 왼쪽 채널 사본 */
export function tickL(e: PdEngine): Float32Array {
  const v = e.render(TICK), o = new Float32Array(TICK)
  for (let i = 0; i < TICK; i++) o[i] = v[i * 2]!
  return o
}
export const firstNonZero = (x: Float32Array, from = 0) => { for (let i = from; i < x.length; i++) if (x[i] !== 0) return i; return -1 }
export function peaks(x: Float32Array, eps = 1e-9): number[] { const o: number[] = []; for (let i = 0; i < x.length; i++) if (Math.abs(x[i]!) > eps) o.push(i); return o }
