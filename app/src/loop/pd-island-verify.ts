/**
 * RUE P3 · D2 적용 전 검증(메인 스레드 · 오프라인): 같은 초기 상태(새 엔진)·같은 입력(음·메시지·소리 입력 — 고정 씨앗)으로
 * 원래 계획(track = 엔진 하나)과 섬 계획(섬마다 엔진 — 실제 실행과 **같은 커널** worklets/pd-islands.ts)을 그려 비교한다.
 *  - 출력 표본: L·R·[dac~ 3..] 비트까지 같음(지연 보정 없음 → 입출력 지연 증가 0도 같이 확인 — D2-T02·T03)
 *  - 메시지 순서: 블록마다 Pd 인쇄 줄 — 트랙의 줄이 섬마다의 줄을 (섬 안 차례 그대로) 섞은 것이어야 함(섬 사이는 서로 닿지 않아 섞는 차례는 뜻이 없음) ·
 *    블록마다 [s cw_out_…] 값 같음. 판정 상태가 너무 많으면 '판정 불가' → 거절.
 *  - 다르거나 판정 불가면 적용하지 않음(D2-T04 — 원래 계획 유지) · 유한 시험은 모든 입력의 동등성 증명이 아님(명세 3절 — 화면에 그대로 적음).
 * 시간(짓기·DSP 정렬)은 이 자리에서 잰 실측 — 작품에 두지 않음(임시 계측 · D2-T07).
 */
import type { WasmModule } from '../worklets/cardinal-kernel.ts'
import { pdKernel } from '../worklets/pd-kernel.ts'
import type { MusicPd } from '../model/music-pd.ts'
import { pdDefsPrelude } from '../model/pd-defs-run.ts'
import { applicableIslands, splitIslands } from '../model/pd-island-split.ts'
import { fastFp, planFp, PD_ENGINE_ID, type PdIslandCheck, type PdIslandPlan } from '../model/pd-island-plan.ts'

export const VERIFY_FRAMES = 12288
const SR = 48000, B = 64
/** 시험 음(프레임 · 켬 3/끔 0 · id · 음높이 · 세기) — 미리 보기(블록 안 오프셋)와 늦게 보내기 둘 다 지남 */
const NOTES: [number, number, number, number, number][] = [[100, 3, 1, 60, 0.8], [3000, 3, 2, 64, 0.6], [6000, 0, 1, 0, 0], [8000, 3, 3, 67, 1], [9000, 0, 2, 0, 0], [11000, 0, 3, 0, 0]]

export interface VerifyMeasure { trackBuildMs: number; islandBuildMs: number; trackDspMs: number; islandDspMs: number[]; renderMs: number; /** 증분: 다시 안 그리고 기억에서 쓴 렌더 수 */ cacheHits?: number }
export type VerifyResult = { ok: true; plan: PdIslandPlan; measured: VerifyMeasure } | { ok: false; why: string; measured?: VerifyMeasure }

/** 트랙의 섞인 줄이 섬마다 줄의 섞기인가(섬 안 차례 유지) — 깊이 우선 + 기억 · 상태가 limit 넘으면 null(판정 불가) */
export function interleaves(track: readonly string[], parts: readonly (readonly string[])[], limit = 20000): boolean | null {
  if (track.length !== parts.reduce((a, p) => a + p.length, 0)) return false
  const seen = new Set<string>(), pos = parts.map(() => 0)
  let states = 0
  const go = (t: number): boolean | null => {
    if (t === track.length) return true
    const key = pos.join(','); if (seen.has(key)) return false
    if (++states > limit) return null
    seen.add(key)
    for (let k = 0; k < parts.length; k++) {
      if (pos[k]! < parts[k]!.length && parts[k]![pos[k]!] === track[t]) { pos[k]!++; const r = go(t + 1); pos[k]!--; if (r !== false) return r }
    }
    return false
  }
  return go(0)
}

const lcg = (seed: number) => { let s = seed >>> 0; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296 * 2 - 1 } }
const lines = (s: string) => (s ? s.split('\n').filter((l) => l.length) : [])
const outKey = (o: Record<string, number> | null) => (o ? JSON.stringify(Object.keys(o).sort().map((k) => [k, o[k]])) : '')

// oxlint-disable-next-line no-explicit-any
type Any = any
/** 엔진 하나로 그리기(트랙 글 또는 섬 글 하나) — 섬 계획은 섬마다 따로 그린 것을 섬 커널과 같은 차례로 더함(섬은 서로 닿지 않음 · tools/pd-islands.test.ts가 섬 커널 길과 비트 같음을 확인) */
function render(mod: WasmModule, g: Any, receives: string[], banner: string[]) {
  const pk = pdKernel(SR, () => mod)
  const t0 = performance.now(), p: Any = pk.build(g, null), buildMs = performance.now() - t0
  const nout = Math.max(2, g.outs ?? 2), L = new Float32Array(VERIFY_FRAMES), R = new Float32Array(VERIFY_FRAMES), X = Array.from({ length: nout - 2 }, () => new Float32Array(VERIFY_FRAMES))
  const xs = Array.from({ length: nout - 2 }, () => new Float32Array(B))
  const ev = NOTES.map(([f, k, id, pp, v]) => ({ f, k, id, p: pp, v, d: 0 }))
  const ahead = (from: number, to: number, visit: (k: number, f: number, id: number, p: number, v: number) => boolean) => { for (const e of ev) if (!e.d && e.f >= from && e.f < to && visit(e.k, e.f, e.id, e.p, e.v)) e.d = 1 }
  const tr: Any = { frame0: 0, ahead, x: xs.length ? xs : null }
  const rnd = lcg(0x5eed), nin = (g.ins ?? []).length
  const logs: string[][] = [], outs: (Record<string, number> | null)[] = []
  // 짓는 동안 찍힌 줄([loadbang] 등)도 비교 — 엔진마다 처음 찍는 판 글(pd 0.56.5 …)만 뺌
  { const l = lines(p.eng ? p.eng.log() : ''); logs.push(l.slice(0, banner.length).join('\n') === banner.join('\n') ? l.slice(banner.length) : l) }
  const t1 = performance.now()
  for (let f = 0, b = 0; f < VERIFY_FRAMES; f += B, b++) {
    if (b === 20 || b === 120) for (const r of receives) pk.message(p, { send: r, atoms: [b === 20 ? 0.5 : 1] })
    tr.frame0 = f
    pk.process(p, L.subarray(f, f + B), R.subarray(f, f + B), 0, B, tr)
    for (let c = 0; c < xs.length; c++) X[c]!.set(xs[c]!, f)
    for (const e of ev) if (!e.d && e.f >= f && e.f < f + B) { e.d = 1; if (e.k === 3) pk.noteOn(p, e.id, e.p, e.v); else pk.noteOff(p, e.id) } // 미리 못 보낸 음: 그 프레임(블록 뒤 — music-dsp와 같음)
    if (nin) { const inb = p.inb as Float32Array; for (let i = 0; i < B; i++) for (let k = 0; k < nin; k++) inb[((f + i) % B) * nin + k] = rnd() * 0.5 } // 모은 입력 = [f, f+64) → 다음 블록의 [adc~]
    logs.push(lines(p.eng ? p.eng.log() : ''))
    outs.push(pk.outputs(p))
  }
  const h: Any = pk.health(p)
  return { L, R, X, logs, outs, buildMs, renderMs: performance.now() - t1, dspMs: h ? h.dspMs : NaN, note: h?.note ?? '', ok: !!p.eng?.ok }
}
type One = ReturnType<typeof render>
/** 증분 검증(사용자 12-03 21:52): 그린 결과를 글·입출력·메시지 이름으로 기억 — 바뀐 섬(과 트랙)만 다시 그림. 작품이 아니라 이 스레드(워커)의 임시 캐시 */
const CACHE = new Map<string, One>(), CACHE_MAX = 48
let hits = 0
function cached(mod: WasmModule, g: Any, receives: string[], banner: string[]): One {
  const key = fastFp(JSON.stringify([VERIFY_FRAMES, g.patch, g.ins ?? null, g.outs ?? 2, receives]))
  const c = CACHE.get(key)
  if (c) { hits++; CACHE.delete(key); CACHE.set(key, c); return c }
  const r = render(mod, g, receives, banner)
  CACHE.set(key, r); if (CACHE.size > CACHE_MAX) CACHE.delete(CACHE.keys().next().value!)
  return r
}
/** 섬마다 그린 것을 섬 커널과 같은 차례로 더함(L = 섬1 + 섬2 + … — Float32 칸에 더해 넣는 것까지 같음) */
function compose(parts: One[]) {
  const L = new Float32Array(VERIFY_FRAMES), R = new Float32Array(VERIFY_FRAMES), X = parts[0]!.X.map(() => new Float32Array(VERIFY_FRAMES))
  L.set(parts[0]!.L); R.set(parts[0]!.R); X.forEach((x, c) => x.set(parts[0]!.X[c]!))
  for (const p of parts.slice(1)) { for (let i = 0; i < VERIFY_FRAMES; i++) { L[i]! += p.L[i]!; R[i]! += p.R[i]! } X.forEach((x, c) => { const y = p.X[c]!; for (let i = 0; i < VERIFY_FRAMES; i++) x[i]! += y[i]! }) }
  const logs = parts[0]!.logs.map((_, b) => parts.map((p) => p.logs[b]!))
  const outs = parts[0]!.outs.map((_, b) => { let o: Record<string, number> | null = null; for (const p of parts) { const v = p.outs[b] as Record<string, number> | null; if (v) o = Object.assign(o ?? {}, v) } return o })
  return { L, R, X, logs, outs, built: parts.filter((p) => p.ok).length, note: parts.map((p) => p.note).find((n) => n) ?? '' }
}
const BANNER = new WeakMap<object, string[]>()
const sameBits = (a: Float32Array, b: Float32Array) => { const x = new Uint32Array(a.buffer, a.byteOffset, a.length), y = new Uint32Array(b.buffer, b.byteOffset, b.length); for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return i; return -1 }

/** 지금 트랙의 제안(+ 실행 제약)을 검증 → 맞으면 채택할 계획. islands를 주면 그 섬으로(편집 뒤 다시 검증은 제안기를 다시 돌림) */
export function verifyIslands(pd: MusicPd, trackId: string, mod: WasmModule | null, islands?: string[][]): VerifyResult {
  if (!mod) return { ok: false, why: 'Pd 엔진(wasm)이 아직 준비 안 됨' }
  const a = islands ? { islands, blocked: [] as string[] } : applicableIslands({ id: trackId, pd })
  if (!a.islands.length) return { ok: false, why: `나눌 수 없음: ${a.blocked.join(' · ')}` }
  const pre = pd.source !== undefined ? pdDefsPrelude(pd) : ''
  const io = { ...(pd.ins?.length ? { ins: pd.ins.map((_, k) => ({ t: -1, c: k % 2 })) } : {}), ...(pd.outs && pd.outs !== 2 ? { outs: pd.outs } : {}) } // 입력 원천은 시험 소리(고정 씨앗)로 바꿔 넣음
  const full = pre + pd.patch
  const receives = [...new Set([...full.matchAll(/(?:^|[\s;])(?:r|receive)\s+([A-Za-z_][\w-]{0,31})\s*[;,]/g)].map((m) => m[1]!))].slice(0, 32)
  // 섬 합의 차례: 엔진 하나 안 [dac~]는 Pd DSP 정렬 차례로 더해짐(VM: 나중에 만든 덩어리 먼저) — 섬 계획도 같은 차례로 더해야 비트가 같음.
  // 거꾸로 · 그대로 둘만 시험(ASSUMPTION P3-SUM-ORDER — 섬 안 [dac~]가 다른 섬과 섞여 정렬되면 둘 다 다름 → 적용 안 함)
  const orders = [a.islands.map((_, k) => a.islands.length - 1 - k), a.islands.map((_, k) => k)]
  let T: One, banner: string[] | undefined
  const h0 = hits
  try {
    banner = BANNER.get(mod)
    if (!banner) { const e0: Any = pdKernel(SR, () => mod).build({ engine: 'pd', patch: '' }, null); banner = lines(e0.eng ? e0.eng.log() : ''); BANNER.set(mod, banner) }
    T = cached(mod, { engine: 'pd', patch: full, ...io }, receives, banner)
  } catch (e) { return { ok: false, why: `검증 렌더 실패(판정 불가): ${e instanceof Error ? e.message : String(e)}` } }
  let first: VerifyResult | null = null
  for (const order of orders) {
    const islandsO = order.map((k) => a.islands[k]!), s = splitIslands(pd, islandsO)
    if (!s.ok) return { ok: false, why: s.why }
    let parts: One[]
    try { parts = s.texts.map((t) => cached(mod, { engine: 'pd', patch: pre + t, ...io }, receives, banner!)) } catch (e) { return { ok: false, why: `검증 렌더 실패(판정 불가): ${e instanceof Error ? e.message : String(e)}` } }
    const I = compose(parts)
    const measured: VerifyMeasure = { trackBuildMs: T.buildMs, islandBuildMs: parts.reduce((n, p) => n + p.buildMs, 0), trackDspMs: T.dspMs, islandDspMs: parts.map((p) => p.dspMs), renderMs: T.renderMs + parts.reduce((n, p) => n + p.renderMs, 0), cacheHits: hits - h0 }
    const why = compare(T, I, s.texts.length)
    if (why === null) {
      const check: PdIslandCheck = { frames: VERIFY_FRAMES, channels: 2 + T.X.length, lines: T.logs.reduce((n, b) => n + b.length, 0), outs: T.outs.filter((o) => o).length, inputs: NOTES.length + receives.length * 2, audioIn: !!pd.ins?.length }
      return { ok: true, measured, plan: { v: 1, policy: 'suggest', islands: islandsO, texts: s.texts, engine: PD_ENGINE_ID, fp: planFp(pd, s.texts), check } }
    }
    first ??= { ok: false, why: `${why} — 적용 안 함`, measured }
    if (!/출력 표본/.test(why)) break // 합 차례로 풀 수 없는 차이(인쇄·값·짓기)
  }
  return first!
}

function compare(T: One, I: ReturnType<typeof compose>, n: number): string | null {
  if (I.built !== n) return `섬 엔진 ${n}개를 다 짓지 못함(판정 불가)`
  if (T.note || I.note) return `짓기 문제(판정 불가): ${T.note || I.note}`
  const chans: [string, Float32Array, Float32Array][] = [['L', T.L, I.L], ['R', T.R, I.R], ...T.X.map((v, c): [string, Float32Array, Float32Array] => [`[dac~ ${c + 3}]`, v, I.X[c]!])]
  for (const [nm, x, y] of chans) { const at = sameBits(x, y); if (at >= 0) return `출력 표본이 달라요(${nm} ${at}번째 프레임 — 섬 사이 숨은 공유 상태 가능: 예) [noise~]·[random] 씨앗)` }
  for (let b = 0; b < T.logs.length; b++) {
    const r = interleaves(T.logs[b]!, I.logs[b]!), where = b === 0 ? '짓는 동안' : `블록 ${b - 1}`
    if (r === null) return `메시지 순서 판정 불가(${where} — 경우가 너무 많음)`
    if (!r) return `Pd 인쇄 순서·내용이 달라요(${where})`
    if (b > 0 && outKey(T.outs[b - 1]!) !== outKey(I.outs[b - 1]!)) return `[s cw_out_…] 값이 달라요(${where})`
  }
  return null
}
