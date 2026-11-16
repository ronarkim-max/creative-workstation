/**
 * WEK-01 "배운 대응" 학습·실행(Wekinator식 — Fiebrink 2009·2011 "Real-time human interaction with supervised learning"의 원리를 차용, 코드는 직접 씀).
 *  - 사람이 입력 예 → 출력 예를 기록 → 바로 학습 → 실행 중 실시간 대응 → 마음에 안 들면 예를 지우고·고치고·더해 다시 학습(대화형 고리).
 *  - 방식 셋: kNN(가까운 k개 예의 출력 평균 · 거리 가중) · 선형 회귀(최소제곱, 작은 능선값) · 작은 MLP(숨은 칸 하나·tanh, 전체 묶음 경사 하강, 시드 고정 → 같은 예 = 같은 가중치).
 *  - 입력은 예에서 잰 최소~최대로 0..1 정규화(범위는 학습 결과 안에 숫자로 남음 — 사람이 볼 수 있고 고칠 수 있음).
 *  - 결정적: 난수는 seed에서만, Math.random 없음. 학습 결과가 없으면 0을 낸다(지어내지 않음) — 화면이 "학습 안 됨"이라 말함.
 * 공개 함수(다른 화면·AI 입구가 부를 이름): wekTrain · wekRun · wekRecord · wekRemove · wekEdit · wekTable · wekNode · isWekNode · wekDefault.
 */
import type { GraphNode } from '../model/types.ts'
import { WEK_LIMITS, wekProblem, type WekAlgo, type WekModel, type WekSpec } from '../model/wek.ts'

export const WEK_PORTS = ['x', 'y'] as const
export const isWekNode = (n: GraphNode | undefined): n is GraphNode & { wek: WekSpec } => !!n && n.kind === 'mapper' && !!n.wek && !n.code && !n.js

export function wekDefault(): WekSpec { return { algo: 'knn', inputs: 2, examples: [], k: 2, hidden: 6, seed: 1 } }

/** 새 "배운 대응" 노드(Mapper 자리 · 입력 x·y · 출력 하나). 같은 입력·같은 학습 결과 = 같은 출력이라 pure */
export function wekNode(id = 'node-wek', spec: WekSpec = wekDefault()): GraphNode {
  return {
    id, kind: 'mapper', label: '배운 대응(Wekinator식)', mock: false, effects: ['pure'], tags: ['wek'], wek: structuredClone(spec),
    ports: [
      { id: 'x', label: '입력 1', direction: 'in', domain: 'control', accepts: 'multi', combine: 'control-sum' },
      { id: 'y', label: '입력 2', direction: 'in', domain: 'control', accepts: 'multi', combine: 'control-sum' },
      { id: 'out', label: '배운 값', direction: 'out', domain: 'control' },
    ],
    params: [], feedthrough: [['x', 'out'], ['y', 'out']],
  }
}

const mulberry = (seed: number) => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }
const round = (v: number) => Math.round(v * 1e6) / 1e6 // 문서에 남기는 숫자(작게·읽게) — 실행은 이 반올림한 값으로 함(저장 전후 같은 대응)
const norm = (x: readonly number[], lo: readonly number[], hi: readonly number[]) => x.map((v, i) => (hi[i]! > lo[i]! ? (v - lo[i]!) / (hi[i]! - lo[i]!) : 0))

/** 예로 학습한 결과(예가 없으면 null). 같은 spec = 같은 결과(시드 고정) */
export function wekTrain(spec: WekSpec): WekModel | null {
  const ex = spec.examples, n = spec.inputs
  if (!ex.length) return null
  const lo = Array.from({ length: n }, (_, i) => Math.min(...ex.map((e) => e.x[i]!)))
  const hi = Array.from({ length: n }, (_, i) => Math.max(...ex.map((e) => e.x[i]!)))
  const X = ex.map((e) => norm(e.x, lo, hi)), Y = ex.map((e) => e.y)
  const base: WekModel = { algo: spec.algo, n: ex.length, lo: lo.map(round), hi: hi.map(round) }
  if (spec.algo === 'knn') return base
  if (spec.algo === 'linear') {
    // 최소제곱: [X 1]ᵀ[X 1] w = [X 1]ᵀ y (능선 1e-6 — 예가 적거나 한 줄로 늘어서도 풀림)
    const d = n + 1, A = Array.from({ length: d }, () => new Array<number>(d).fill(0)), bv = new Array<number>(d).fill(0)
    X.forEach((x, k) => { const r = [...x, 1]; for (let i = 0; i < d; i++) { bv[i]! += r[i]! * Y[k]!; for (let j = 0; j < d; j++) A[i]![j]! += r[i]! * r[j]! } })
    for (let i = 0; i < d; i++) A[i]![i]! += 1e-6
    const w = solve(A, bv)
    return { ...base, w: w.slice(0, n).map(round), b: round(w[n]!) }
  }
  // MLP: 숨은 칸 h개(tanh) → 선형 출력. 출력은 예의 평균·폭으로 맞춘 뒤 되돌림(학습이 고르게 됨)
  const h = spec.hidden, rnd = mulberry(spec.seed), ym = Y.reduce((a, b) => a + b, 0) / Y.length
  const ys = Math.max(1e-9, Math.sqrt(Y.reduce((a, b) => a + (b - ym) ** 2, 0) / Y.length)), T = Y.map((y) => (y - ym) / ys)
  const w1 = Array.from({ length: h }, () => Array.from({ length: n }, () => (rnd() * 2 - 1) * 1.5)), b1 = Array.from({ length: h }, () => (rnd() * 2 - 1) * 0.5)
  const w2 = Array.from({ length: h }, () => (rnd() * 2 - 1) * 0.5)
  let b2 = 0
  const lr = 0.1, epochs = Math.min(WEK_LIMITS.epochs, 2000)
  for (let ep = 0; ep < epochs; ep++) {
    const g1 = w1.map((r) => r.map(() => 0)), gb1 = new Array<number>(h).fill(0), g2 = new Array<number>(h).fill(0)
    let gb2 = 0
    X.forEach((x, k) => {
      const a = w1.map((r, j) => Math.tanh(r.reduce((s, wv, i) => s + wv * x[i]!, b1[j]!)))
      const err = a.reduce((s, av, j) => s + av * w2[j]!, b2) - T[k]!
      gb2 += err
      for (let j = 0; j < h; j++) { g2[j]! += err * a[j]!; const da = err * w2[j]! * (1 - a[j]! * a[j]!); gb1[j]! += da; for (let i = 0; i < n; i++) g1[j]![i]! += da * x[i]! }
    })
    const m = 1 / X.length
    for (let j = 0; j < h; j++) { w2[j]! -= lr * g2[j]! * m; b1[j]! -= lr * gb1[j]! * m; for (let i = 0; i < n; i++) w1[j]![i]! -= lr * g1[j]![i]! * m }
    b2 -= lr * gb2 * m
  }
  // 출력 맞춤(평균·폭)을 마지막 층에 접어 넣음 — 문서에 남는 가중치만으로 실행됨
  return { ...base, w1: w1.map((r) => r.map(round)), b1: b1.map(round), w2: w2.map((v) => round(v * ys)), b2: round(b2 * ys + ym) }
}

function solve(A: number[][], b: number[]): number[] {
  const n = b.length, M = A.map((r, i) => [...r, b[i]!])
  for (let c = 0; c < n; c++) {
    let p = c
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r]![c]!) > Math.abs(M[p]![c]!)) p = r
    ;[M[c], M[p]] = [M[p]!, M[c]!]
    const piv = M[c]![c]!
    if (Math.abs(piv) < 1e-12) continue
    for (let r = 0; r < n; r++) if (r !== c) { const f = M[r]![c]! / piv; for (let k = c; k <= n; k++) M[r]![k]! -= f * M[c]![k]! }
  }
  return M.map((r, i) => (Math.abs(r[i]!) < 1e-12 ? 0 : r[n]! / r[i]!))
}

/** 지금 입력에서 배운 값. 학습 결과가 없거나 지금 예와 맞지 않으면 0(지어내지 않음) */
export function wekRun(spec: WekSpec, input: readonly number[]): number {
  const m = spec.model
  if (!m || m.algo !== spec.algo || m.n !== spec.examples.length) return 0
  const x = norm(input.slice(0, spec.inputs).map((v) => (Number.isFinite(v) ? v : 0)), m.lo, m.hi)
  let v = 0
  if (m.algo === 'knn') {
    const d = spec.examples.map((e) => ({ y: e.y, d: Math.hypot(...norm(e.x, m.lo, m.hi).map((q, i) => q - x[i]!)) })).sort((a, b) => a.d - b.d || a.y - b.y).slice(0, spec.k)
    if (d[0]!.d < 1e-9) v = d.filter((q) => q.d < 1e-9).reduce((s, q) => s + q.y, 0) / d.filter((q) => q.d < 1e-9).length
    else { const w = d.map((q) => 1 / q.d); v = d.reduce((s, q, i) => s + q.y * w[i]!, 0) / w.reduce((a, b) => a + b, 0) }
  } else if (m.algo === 'linear') v = x.reduce((s, q, i) => s + q * m.w![i]!, m.b!)
  else v = m.w1!.reduce((s, r, j) => s + m.w2![j]! * Math.tanh(r.reduce((t, wv, i) => t + wv * x[i]!, m.b1![j]!)), m.b2!)
  return Number.isFinite(v) ? v : 0
}

/** 바꾸기 함수들 — 모두 새 spec(예가 바뀌면 학습 결과는 뺌: 다시 학습해야 함). 실패면 이유 */
type Edit = { ok: true; spec: WekSpec } | { ok: false; why: string }
const checked = (s: WekSpec): Edit => { const p = wekProblem(s); return p ? { ok: false, why: p } : { ok: true, spec: s } }
const drop = (s: WekSpec): WekSpec => { const { model: _m, ...rest } = s; return structuredClone(rest) }
export function wekRecord(spec: WekSpec, x: readonly number[], y: number): Edit {
  if (spec.examples.length >= WEK_LIMITS.examples) return { ok: false, why: `예는 ${WEK_LIMITS.examples}개까지` }
  const s = drop(spec); s.examples.push({ x: x.slice(0, s.inputs).map(round), y: round(y) }); return checked(s)
}
export function wekRemove(spec: WekSpec, index: number): Edit {
  if (!Number.isInteger(index) || index < 0 || index >= spec.examples.length) return { ok: false, why: '없는 예' }
  const s = drop(spec); s.examples.splice(index, 1); return checked(s)
}
export function wekEdit(spec: WekSpec, index: number, ex: { x?: readonly number[]; y?: number }): Edit {
  const e = spec.examples[index]
  if (!e) return { ok: false, why: '없는 예' }
  const s = drop(spec); s.examples[index] = { x: (ex.x ?? e.x).slice(0, s.inputs).map(round), y: round(ex.y ?? e.y) }; return checked(s)
}
/** 방식·이웃 수·숨은 칸·시드를 바꿈(학습 결과는 뺌) */
export function wekSettings(spec: WekSpec, c: Partial<Pick<WekSpec, 'algo' | 'inputs' | 'k' | 'hidden' | 'seed'>>): Edit {
  const s = drop(spec); Object.assign(s, c)
  if (c.inputs !== undefined) s.examples = s.examples.map((e) => ({ x: Array.from({ length: s.inputs }, (_, i) => e.x[i] ?? 0), y: e.y }))
  return checked(s)
}
/** 학습해서 결과를 넣은 새 spec */
export function wekTrained(spec: WekSpec): Edit {
  const m = wekTrain(spec)
  if (!m) return { ok: false, why: '예가 하나도 없어요 — 먼저 예를 기록하세요' }
  return checked({ ...structuredClone(spec), model: m })
}
/** 사람이 고친 학습 결과(가중치 직접 고치기) — 모양 검사만, 다시 학습하지 않음 */
export function wekSetModel(spec: WekSpec, model: unknown): Edit { return checked({ ...structuredClone(spec), model: model as WekModel }) }

/** 대응 표(보기용 파생 — 문서 아님): 입력 범위를 steps×steps로 나눠 배운 값 */
export function wekTable(spec: WekSpec, steps = 5): { xs: number[]; ys: number[]; v: number[][] } | null {
  const m = spec.model
  if (!m || m.n !== spec.examples.length) return null
  const at = (i: number, k: number) => m.lo[i]! + ((m.hi[i]! - m.lo[i]!) * k) / Math.max(1, steps - 1)
  const xs = Array.from({ length: steps }, (_, k) => at(0, k)), ys = spec.inputs > 1 ? Array.from({ length: steps }, (_, k) => at(1, k)) : [0]
  return { xs, ys, v: ys.map((y) => xs.map((x) => wekRun(spec, spec.inputs > 1 ? [x, y] : [x]))) }
}
export const wekAlgo = (s: WekSpec): WekAlgo => s.algo
