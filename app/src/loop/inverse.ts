/**
 * CW-508 재구성·역발명 후보의 정직한 출발점 (DOMINO-005 CORE 2 — "역문제는 보통 하나의 해가 없음").
 *
 * 관찰한 곡선 하나(소리 조절·TD 채널·입자 정렬도 등, 시각열)에서 **실제로 돌려 본** 생성 구조 후보 여러 개를 낸다.
 *  - 출처가 있으면(우리 그래프가 만든 것) 원인 찾기(rulesFor·꺼 보기)가 먼저다 — 이 파일은 출처가 없을 때(외부·녹음)의 출발점.
 *  - 후보는 서로 **다른 원리**: (A) 관찰을 그대로 다시 재생(원리 없음 — 기준선) · (B) 겹친 사인 바람(seed·rate 찾기) · (C) 결합↔잡음 입자 무리의 정렬도(coupling·noise 찾기).
 *    찾기는 블랙박스 격자 탐색(작은 예산) — 미분·학습 모델 아님.
 *  - 각 후보는 실제로 돌려 특징 거리를 잰다(평균·흔들림·위아래 지나감 빈도·바로 앞과의 닮음). 특징은 사람이 고를 수 있다(보존할 성질).
 *  - **절대 하지 않음:** 가장 가까운 후보를 "원래 원리"라고 부르기, 하나만 남기기(가까운 것 여럿이면 모두 남기고 "구별 불가"라고 말함), 작품을 덮어쓰기.
 */
import { ParticleSim } from './particles.ts'
import { windAt, windShape } from './signal.ts'

export type FeatureId = 'mean' | 'spread' | 'crossings' | 'smooth'
export const FEATURES: Record<FeatureId, string> = { mean: '평균', spread: '흔들림 크기', crossings: '평균을 지나가는 빈도(/초)', smooth: '바로 앞과의 닮음' }

export function features(v: readonly number[], dt: number): Record<FeatureId, number> {
  const n = v.length
  if (n < 3) return { mean: 0, spread: 0, crossings: 0, smooth: 0 }
  const mean = v.reduce((s, x) => s + x, 0) / n
  const spread = Math.sqrt(v.reduce((s, x) => s + (x - mean) ** 2, 0) / n)
  let cross = 0, num = 0
  for (let i = 1; i < n; i++) { if ((v[i - 1]! - mean) * (v[i]! - mean) < 0) cross++; num += (v[i - 1]! - mean) * (v[i]! - mean) }
  return { mean, spread, crossings: cross / (n * dt), smooth: spread > 1e-12 ? num / ((n - 1) * spread * spread) : 1 }
}

/** 특징별 상대 거리의 평균(작을수록 그 성질들이 닮음). 0으로 나누지 않게 바닥값. */
export function distance(a: Record<FeatureId, number>, b: Record<FeatureId, number>, keep: readonly FeatureId[]): number {
  if (!keep.length) return 0
  return keep.reduce((s, k) => s + Math.abs(a[k] - b[k]) / Math.max(0.05, Math.abs(b[k])), 0) / keep.length
}

export interface Candidate {
  id: string
  principle: 'replay' | 'layered-sines' | 'flocking'
  label: string
  /** 실제 노드로 옮길 값(재생은 없음) */
  params: Record<string, number>
  /** 실제로 돌린 결과 */
  series: number[]
  features: Record<FeatureId, number>
  distance: number
  /** 언제나 재구성 — 원래 원리라고 하지 않음 */
  kind: 'reconstruction' | 'baseline'
}
export interface InverseResult {
  target: Record<FeatureId, number>
  keep: FeatureId[]
  candidates: Candidate[]
  /** 가까운 후보(거리 tol 안)가 원리가 다른 것 둘 이상이면: 관찰만으로는 어느 원리인지 가를 수 없음 */
  indistinguishable: string[]
  note: string
}

const scale = (v: number[], target: Record<FeatureId, number>) => {
  // 평균·크기만 맞춰 옮김(원리의 모양은 그대로) — "같은 범위에서 다른 원리"를 비교하려고. 이것도 후보 값으로 남김
  const f = features(v, 1), k = f.spread > 1e-12 ? target.spread / f.spread : 1
  return { series: v.map((x) => (x - f.mean) * k + target.mean), gain: k, offset: target.mean - f.mean * k }
}

/**
 * observed = 같은 간격(dt초)의 관찰 값. keep = 보존할 성질(기본 전부). tol = "가깝다"의 거리.
 * 예산: 바람 seed 24 × rate 5, 입자 coupling 4 × noise 4(각 200입자 · 관찰 길이만큼) — 몇십~몇백 ms.
 */
export function inverseCandidates(observed: readonly number[], dt: number, keep: readonly FeatureId[] = ['mean', 'spread', 'crossings', 'smooth'], tol = 0.15): InverseResult {
  const target = features(observed, dt), n = observed.length, out: Candidate[] = []
  const add = (c: Omit<Candidate, 'features' | 'distance'>) => { const f = features(c.series, dt); out.push({ ...c, features: f, distance: distance(f, target, keep) }) }
  add({ id: 'replay', principle: 'replay', label: '관찰 그대로 다시 재생(원리 아님 — 기준선)', params: {}, series: [...observed], kind: 'baseline' })
  // B: 겹친 사인 바람
  let bestB: Omit<Candidate, 'features' | 'distance'> | null = null, bestBd = Infinity
  for (let seed = 1; seed <= 24; seed++) for (const rate of [0.1, 0.3, 0.5, 0.7, 0.9]) {
    const shape = windShape(seed), raw = Array.from({ length: n }, (_, i) => windAt(i * dt, seed, rate, shape))
    const s = scale(raw, target), d = distance(features(s.series, dt), target, keep)
    if (d < bestBd) { bestBd = d; bestB = { id: `sines-${seed}-${rate}`, principle: 'layered-sines', label: `겹친 사인 바람(seed ${seed}, rate ${rate})`, params: { seed, rate, gain: s.gain, offset: s.offset }, series: s.series, kind: 'reconstruction' } }
  }
  if (bestB) add(bestB)
  // C: 입자 무리 정렬도
  let bestC: Omit<Candidate, 'features' | 'distance'> | null = null, bestCd = Infinity
  for (const coupling of [0.05, 0.1, 0.3, 0.6]) for (const noise of [0.2, 0.4, 0.6, 0.9]) {
    const sim = new ParticleSim(200, 11), raw: number[] = []
    for (let i = 0; i < n; i++) { sim.step(dt, { speed: 1, coupling, noise }, 0.5); raw.push(sim.coherence()) }
    const s = scale(raw, target), d = distance(features(s.series, dt), target, keep)
    if (d < bestCd) { bestCd = d; bestC = { id: `flock-${coupling}-${noise}`, principle: 'flocking', label: `입자 무리 정렬도(결합 ${coupling}, 잡음 ${noise})`, params: { coupling, noise, gain: s.gain, offset: s.offset }, series: s.series, kind: 'reconstruction' } }
  }
  if (bestC) add(bestC)
  const close = out.filter((c) => c.kind === 'reconstruction' && c.distance <= tol)
  const indistinguishable = new Set(close.map((c) => c.principle)).size >= 2 ? close.map((c) => c.id) : []
  const note = indistinguishable.length
    ? `고른 성질로는 ${close.map((c) => c.label).join(' / ')}가 모두 가까워요 — 관찰만으로는 어느 원리인지 가를 수 없어요(원래 원리를 찾은 것이 아님)`
    : close.length ? `가까운 후보 ${close.length}개 — 재구성 후보일 뿐 원래 원리라는 근거는 없어요` : '고른 성질에 가까운 후보가 없어요 — 다른 원리가 필요할 수 있어요(후보는 그대로 남김)'
  return { target, keep: [...keep], candidates: out, indistinguishable, note }
}
