/**
 * SEMPORT-07(AI-EXT-01 · 지시 5절 "기존 MAP-Elites를 파라미터 변경에서 구조·연결·상태 규칙 탐색으로"): Pd 패치의 **생성 구조**를 바꾸는 탐색.
 * - 보관소 규칙은 기존 `src/loop/map-elites.ts`의 것(qdSearch — 칸 = 두 성질 · 칸 대표 = 칸 가운데에 가까운 것 · **미학 점수 없음**). 새 엔진 아님.
 * - 유전자 = 타입이 있는 그래프 바꾸기 목록(신호 선에 끼움): delayfb(이름 붙은 지연선 되먹임 — 상태) · lop(저역) · ring(링 변조 — 다른 발진기 연결) · clip(구동 + 자르기 — 비선형).
 *   길이가 바뀜(0~4단). 파라미터는 단마다. 같은 보관소에 파라미터만 바꾸는 기준선(구조 고정)도 같은 함수로.
 * - 평가 = 진짜 Pd(pd-serve) 오프라인 그리기. 성질 = 스펙트럼 무게중심(log2 Hz) × 시간 변화(20 ms RMS 포락의 변동 계수).
 *   **무음도 깨짐이 아님**(의도적 무음을 실패로 세지 않음) — 깨짐 = NaN·Inf·엔진 오류 줄·못 만든 상자만.
 * - 후보마다 Pd 글 + 바뀐 생성 원리 목록(사람이 고르고 Pd 칸에서 직접 고침). 오디오 스레드와 무관(오프라인 시험 도구).
 */
import { qdSearch, type QdResult, type Measured } from '../src/loop/qd-archive.ts'
import { spectralCentroid } from '../src/loop/ddsp.ts'
import { createHash } from 'node:crypto'
import { runPatch } from './pd-dsptest/engine.ts'

export type Stage =
  | { kind: 'delayfb'; ms: number; gain: number }
  | { kind: 'lop'; hz: number }
  | { kind: 'ring'; hz: number }
  | { kind: 'clip'; drive: number }
export interface StructGenome { base: number; stages: Stage[] }
export const KINDS: Stage['kind'][] = ['delayfb', 'lop', 'ring', 'clip']
const lin = (r: () => number, a: number, b: number) => a + (b - a) * r()
const logr = (r: () => number, a: number, b: number) => Math.exp(Math.log(a) + (Math.log(b) - Math.log(a)) * r())
const r4 = (v: number) => Math.round(v * 1e4) / 1e4
export function randomStage(r: () => number, kind = KINDS[Math.floor(r() * KINDS.length)]!): Stage {
  switch (kind) {
    case 'delayfb': return { kind, ms: r4(logr(r, 5, 400)), gain: r4(lin(r, 0, 0.95)) }
    case 'lop': return { kind, hz: r4(logr(r, 80, 8000)) }
    case 'ring': return { kind, hz: r4(logr(r, 0.5, 2000)) }
    case 'clip': return { kind, drive: r4(logr(r, 1, 30)) }
  }
}
function nudge(s: Stage, r: () => number): Stage {
  const f = (v: number, a: number, b: number, log = true) => r4(Math.min(b, Math.max(a, log ? v * Math.exp((r() - 0.5) * 0.8) : v + (r() - 0.5) * 0.3 * (b - a))))
  switch (s.kind) {
    case 'delayfb': return { kind: s.kind, ms: f(s.ms, 5, 400), gain: f(s.gain, 0, 0.95, false) }
    case 'lop': return { kind: s.kind, hz: f(s.hz, 80, 8000) }
    case 'ring': return { kind: s.kind, hz: f(s.hz, 0.5, 2000) }
    case 'clip': return { kind: s.kind, drive: f(s.drive, 1, 30) }
  }
}

/** 유전자 → Pd 글(.pd) — 원천 [osc~ base] → 단들 → [*~ 0.3] → [dac~]. 이름 붙은 지연선은 단마다 다른 $0 이름(SEMPORT-02 규칙) */
export function patchOf(g: StructGenome): string {
  const L: string[] = ['#N canvas 0 50 900 700 12;'], C: string[] = []
  let n = 0, y = 20
  const obj = (t: string, x = 20) => { L.push(`#X obj ${x} ${y} ${t};`); y += 30; return n++ }
  let cur = obj(`osc~ ${g.base}`)
  g.stages.forEach((s, k) => {
    if (s.kind === 'lop') { const o = obj(`lop~ ${s.hz}`); C.push(`${cur} 0 ${o} 0`); cur = o }
    else if (s.kind === 'ring') { const m = obj('osc~ ' + s.hz, 200), o = obj('*~'); C.push(`${cur} 0 ${o} 0`, `${m} 0 ${o} 1`); cur = o }
    else if (s.kind === 'clip') { const d = obj(`*~ ${s.drive}`), o = obj('clip~ -1 1'); C.push(`${cur} 0 ${d} 0`, `${d} 0 ${o} 0`); cur = o }
    else { // 되먹임 지연: in → [+~] → [delwrite~ $0-fbK 1000] ; [delread~ $0-fbK ms] → [*~ gain] → [+~] 오른쪽 · 출력 = [+~]
      const sum = obj('+~'), w = obj(`delwrite~ \\$0-fb${k} 1000`), rd = obj(`delread~ \\$0-fb${k} ${s.ms}`, 200), gn = obj(`*~ ${s.gain}`, 200)
      C.push(`${cur} 0 ${sum} 0`, `${sum} 0 ${w} 0`, `${rd} 0 ${gn} 0`, `${gn} 0 ${sum} 1`); cur = sum
    }
  })
  const out = obj('*~ 0.3'), dac = obj('dac~')
  C.push(`${cur} 0 ${out} 0`, `${out} 0 ${dac} 0`, `${out} 0 ${dac} 1`)
  return [...L, ...C.map((c) => `#X connect ${c};`)].join('\n') + '\n'
}
/** 바뀐 생성 원리(사람이 읽는 말) — 숫자 차이가 아니라 규칙 */
export const principleOf = (g: StructGenome) => g.stages.length ? g.stages.map((s) => s.kind === 'delayfb' ? `되먹임 지연 ${s.ms} ms × ${s.gain}` : s.kind === 'lop' ? `저역 ${s.hz} Hz` : s.kind === 'ring' ? `링 변조 ${s.hz} Hz` : `구동 ×${s.drive} → 자르기`).join(' → ') : '원천만'
export const ruleSet = (g: StructGenome) => [...new Set(g.stages.map((s) => s.kind))].sort().join('+') || '(없음)'

export const SR = 16000, SECONDS = 1
export const RANGES: [[number, number], [number, number]] = [[Math.log2(50), Math.log2(8000)], [0, 1.2]]
/** 진짜 Pd에서 그려 두 성질. 무음 = 무게중심 바닥 칸·변동 0(깨짐 아님) */
/** 진짜 Pd 오프라인 그리기 한 번(모든 출력 채널 PCM float32) */
/** 그리는 엔진(기본 pd-serve). W2-AI 제품 길(pd-struct-cli — 한 번 도는 프로세스)은 pd-serve가 없으면 앱과 같은 C의 wasm으로 바꿔 쓰고 답에 적음 */
let ENGINE: 'native' | 'wasm' = 'native'
export const setStructEngine = (e: 'native' | 'wasm') => { ENGINE = e }
export const renderStruct = (g: StructGenome) => runPatch(patchOf(g), { seconds: SECONDS, engine: ENGINE, sampleRate: SR })
/**
 * PCM 전체의 바이트 지문(검토 항목 7 · 11-26): 채널마다 float32 바이트 그대로 sha256 — '비트 같음'은 이 지문이 같을 때만 말한다.
 * 계약 범위: 같은 pd-serve 바이너리·같은 기계·같은 표본율/길이에서의 재현. 다른 환경(다른 Pd 판·CPU·컴파일러)의 비트 동일은 계약이 아니다.
 */
export function pcmHash(out: readonly Float32Array[]): string {
  const h = createHash('sha256')
  for (const ch of out) { h.update(`ch${ch.length};`); h.update(new Uint8Array(ch.buffer, ch.byteOffset, ch.byteLength)) }
  return h.digest('hex')
}
export function measureStruct(g: StructGenome, keep?: { pcm?: Float32Array[] }): Measured & { rms?: number } {
  let r
  try { r = renderStruct(g) } catch (e) { return { ok: false, desc: [0, 0], why: `엔진: ${(e as Error).message.slice(0, 60)}` } }
  if (keep) keep.pcm = r.out
  if (/error|couldn't create/i.test(r.log)) return { ok: false, desc: [0, 0], why: '엔진 오류 줄' }
  const x = r.out[0]!
  for (let i = 0; i < x.length; i++) if (!Number.isFinite(x[i]!)) return { ok: false, desc: [0, 0], why: 'NaN/Inf' }
  const win = Math.round(SR * 0.02), env: number[] = []
  for (let i = 0; i + win <= x.length; i += win) { let s = 0; for (let j = i; j < i + win; j++) s += x[j]! * x[j]!; env.push(Math.sqrt(s / win)) }
  const mean = env.reduce((a, b) => a + b, 0) / env.length, rms = mean
  if (mean < 1e-6) return { ok: true, desc: [RANGES[0][0], 0], rms } // 무음 — 그대로 보관(깨짐 아님)
  const sd = Math.sqrt(env.reduce((a, b) => a + (b - mean) ** 2, 0) / env.length)
  const c = spectralCentroid(x.subarray(0, 8192), SR)
  return { ok: true, desc: [Math.log2(Math.max(50, c)), sd / mean], rms }
}

export type Mode = 'param-only' | 'struct-random' | 'struct-map-elites'
/** 파라미터만(구조 고정 = 저역 → 링 두 단) / 구조 무작위 / 구조 MAP-Elites — 같은 보관소 규칙·같은 예산 */
export function explore(mode: Mode, o: { budget: number; seed: number; bins?: [number, number] }): QdResult<StructGenome> {
  const fixed: Stage['kind'][] = ['lop', 'ring']
  const random = (r: () => number): StructGenome => mode === 'param-only'
    ? { base: r4(logr(r, 55, 440)), stages: fixed.map((k) => randomStage(r, k)) }
    : { base: r4(logr(r, 55, 440)), stages: Array.from({ length: Math.floor(r() * 5) }, () => randomStage(r)) }
  const mutate = (p: StructGenome, r: () => number, other: StructGenome): StructGenome => {
    const st = p.stages.map((s) => ({ ...s }))
    const u = r()
    if (u < 0.2 && st.length < 4) st.splice(Math.floor(r() * (st.length + 1)), 0, randomStage(r)) // 단 더하기(연결 바꿈)
    else if (u < 0.35 && st.length) st.splice(Math.floor(r() * st.length), 1) // 단 빼기
    else if (u < 0.5 && st.length) { const i = Math.floor(r() * st.length); st[i] = randomStage(r) } // 단 종류 바꾸기
    else if (u < 0.6 && other.stages.length) { const s = other.stages[Math.floor(r() * other.stages.length)]!; if (st.length < 4) st.push({ ...s }) } // 다른 엘리트의 규칙 가져오기(재조합)
    else if (st.length) { const i = Math.floor(r() * st.length); st[i] = nudge(st[i]!, r) } // 파라미터
    return { base: r() < 0.2 ? r4(Math.min(440, Math.max(55, p.base * Math.exp((r() - 0.5) * 0.6)))) : p.base, stages: st }
  }
  return qdSearch<StructGenome>({ ranges: RANGES, bins: o.bins ?? [6, 6], budget: o.budget, initial: Math.min(8, o.budget), seed: o.seed, random, mutate, evaluate: measureStruct, search: mode === 'struct-map-elites' ? 'map-elites' : 'random' })
}
/** 보관소 정규화(검토 항목 7): 칸 번호마다 유전자·성질 그대로 + 깨짐 기록 — '같은 보관소'는 이것이 같을 때만 */
export function archiveOf(a: QdResult<StructGenome>) {
  return { bins: a.bins, evaluations: a.evaluations, broken: a.broken, curve: a.curve, cells: a.cells.map((c, i) => (c ? { cell: i, genome: c.genome, desc: c.desc } : null)).filter((c) => c !== null) }
}
export function summary(a: QdResult<StructGenome>) {
  const el = a.cells.filter((c): c is NonNullable<typeof c> => !!c)
  return { filled: a.filled, evaluations: a.evaluations, runnable: (a.evaluations - a.broken.count) / a.evaluations, broken: a.broken.reasons, distinctRules: new Set(el.map((e) => ruleSet(e.genome))).size, rules: [...new Set(el.map((e) => ruleSet(e.genome)))].sort() }
}

// ───────────────────────── SEMPORT-08 포착 → 격리 개입 → 원리 추출 → 재조합 ─────────────────────────
export type Intervention = { stage: number; kind: 'remove' | 'constant' }
/** 사본 유전자에 개입 하나(원본은 안 바꿈). constant = 링 발진기 0 Hz(상수 1 — 곱하기가 통과)·되먹임 이득 0(상태 고리 끊기)·저역/자르기는 해당 없음(null) */
export function intervene(g: StructGenome, iv: Intervention): StructGenome | null {
  const st = g.stages.map((s) => ({ ...s })), s = st[iv.stage]; if (!s) return null
  if (iv.kind === 'remove') { st.splice(iv.stage, 1); return { base: g.base, stages: st } }
  if (s.kind === 'ring') st[iv.stage] = { ...s, hz: 0 }
  else if (s.kind === 'delayfb') st[iv.stage] = { ...s, gain: 0 }
  else return null
  return { base: g.base, stages: st }
}
export interface Effect { stage: number; principle: string; kind: Intervention['kind']; desc: [number, number]; change: number; evidence: '개입으로 달라짐' | '개입해도 그대로' }
/** 성질 변화(정규화 거리 — 두 축 범위로 나눔). 문턱 0.1 = 칸 하나 남짓(6칸) */
const dist = (a: [number, number], b: [number, number]) => Math.hypot((a[0] - b[0]) / (RANGES[0][1] - RANGES[0][0]), (a[1] - b[1]) / (RANGES[1][1] - RANGES[1][0]))
export function interventions(g: StructGenome): { base: Measured; repro: boolean; reproHash: [string, string]; reproFrames: number; effects: Effect[] } {
  // 재현 = 같은 조건 두 번 그린 PCM 전체의 바이트 지문이 같음(옛 판은 성질 숫자 두 개만 비교 — 그것으로 '비트 같음'이라 할 수 없었음)
  const k1: { pcm?: Float32Array[] } = {}, k2: { pcm?: Float32Array[] } = {}
  const base = measureStruct(g, k1), again = measureStruct(g, k2)
  const h1 = k1.pcm ? pcmHash(k1.pcm) : '', h2 = k2.pcm ? pcmHash(k2.pcm) : ''
  const repro = base.ok && again.ok && !!h1 && h1 === h2
  const effects: Effect[] = []
  g.stages.forEach((s, i) => {
    for (const kind of ['remove', 'constant'] as const) {
      const v = intervene(g, { stage: i, kind }); if (!v) continue
      const m = measureStruct(v); if (!m.ok) continue
      const change = dist(base.desc, m.desc)
      effects.push({ stage: i, principle: principleOf({ base: g.base, stages: [s] }), kind, desc: m.desc, change: Math.round(change * 1e4) / 1e4, evidence: change > 0.1 ? '개입으로 달라짐' : '개입해도 그대로' })
    }
  })
  return { base, repro, reproHash: [h1, h2], reproFrames: k1.pcm?.[0]?.length ?? 0, effects }
}
/** 원리 = 현상(성질)을 문턱 안에서 지키는 가장 작은 단 부분집합(빼기만 — 차례는 원래대로). 지수 탐색이지만 단 ≤ 4라 ≤ 16번 */
export function extractPrinciple(g: StructGenome, tol = 0.1): { stages: Stage[]; desc: [number, number]; tried: number } {
  const base = measureStruct(g), n = g.stages.length
  let best: { stages: Stage[]; desc: [number, number] } = { stages: g.stages, desc: base.desc }, tried = 0
  for (let mask = 0; mask < 1 << n; mask++) {
    const st = g.stages.filter((_, i) => mask & (1 << i)); if (st.length >= best.stages.length) continue
    const m = measureStruct({ base: g.base, stages: st }); tried++
    if (m.ok && dist(base.desc, m.desc) <= tol) best = { stages: st, desc: m.desc }
  }
  return { ...best, tried }
}
/** 재조합: 뽑은 단을 다른 원천(base)에 — 같은 성질이 유지되나(일반화 — 재현과 따로) */
export function transplant(stages: Stage[], bases: number[], want: [number, number], tol = 0.1) {
  return bases.map((b) => { const m = measureStruct({ base: b, stages }); return { base: b, ok: m.ok, desc: m.desc, change: Math.round(dist(want, m.desc) * 1e4) / 1e4, kept: m.ok && dist(want, m.desc) <= tol } })
}
