/**
 * MAP-ELITES-01 보관소 핵심(성질 격자 · 칸 대표 = 칸 가운데에 가까운 것 — 미학 점수 없음). map-elites.ts에서 나눔(W2-AI):
 * 음악 그리기(music-render → wasm)에 기대지 않아 Node 단독 프로세스(tools/pd-struct-cli.ts — 제품 Code Mode 길)에서도 실림. 규칙·설명은 map-elites.ts 머리글.
 */
import { rng32 } from './ddsp.ts'

export type Genome = Float64Array // 0..1 단위 값들

export interface Measured { ok: boolean; desc: [number, number]; why?: string }

export interface MapElitesSpec {
  dims: number
  /** 성질 두 축의 범위와 칸 수 */
  ranges: [[number, number], [number, number]]
  bins: [number, number]
  evaluate(g: Genome): Measured
  /** 처음 무작위로 몇 개(나머지는 돌연변이) */
  initial: number
  /** 재기 총 횟수(예산) */
  budget: number
  seed: number
  /** 변이: 'iso-line'(기본 — Vassiliades·Mouret 2018 Iso+LineDD: 등방 잡음 + 두 엘리트를 잇는 선 방향 잡음) · 'gauss'(한 부모 정규 잡음, 원 논문) */
  variation?: 'iso-line' | 'gauss'
  /** gauss의 표준편차 / iso-line의 등방 몫(단위 공간) */
  sigma?: number
  /** iso-line의 선 방향 몫 */
  sigmaLine?: number
  /** 시작점(지금 작품) — 있으면 첫 평가 */
  start?: Genome
}

export interface Elite { genome: Genome; desc: [number, number]; cell: number; at: number }

export interface ArchiveResult {
  cells: (Elite | null)[]
  bins: [number, number]
  ranges: [[number, number], [number, number]]
  evaluations: number
  /** 못 쓴 것(무음·깨짐) 수와 이유 — 버리지 않고 셈 */
  broken: { count: number; reasons: Record<string, number> }
  filled: number
  /** 채운 칸 수 변화(평가 n번째에 몇 칸) — 이득 측정용 */
  curve: number[]
}

const cellOf = (d: [number, number], r: ArchiveResult['ranges'], b: [number, number]): number => {
  const ix = Math.floor(((d[0] - r[0][0]) / (r[0][1] - r[0][0])) * b[0]), iy = Math.floor(((d[1] - r[1][0]) / (r[1][1] - r[1][0])) * b[1])
  const cx = Math.min(b[0] - 1, Math.max(0, ix)), cy = Math.min(b[1] - 1, Math.max(0, iy))
  return cy * b[0] + cx
}
/** 칸 한가운데까지의 정규화 거리(작을수록 대표) */
const centerDist = (d: [number, number], cell: number, r: ArchiveResult['ranges'], b: [number, number]): number => {
  const cx = cell % b[0], cy = Math.floor(cell / b[0])
  const ux = ((d[0] - r[0][0]) / (r[0][1] - r[0][0])) * b[0] - (cx + 0.5), uy = ((d[1] - r[1][0]) / (r[1][1] - r[1][0])) * b[1] - (cy + 0.5)
  return Math.hypot(ux, uy)
}

function gauss(rnd: () => number) { const u = Math.max(1e-12, rnd()), v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v) }

export function newArchive(spec: Pick<MapElitesSpec, 'bins' | 'ranges'>): ArchiveResult {
  return { cells: new Array(spec.bins[0] * spec.bins[1]).fill(null), bins: spec.bins, ranges: spec.ranges, evaluations: 0, broken: { count: 0, reasons: {} }, filled: 0, curve: [] }
}
function insert(a: ArchiveResult, g: Genome, m: Measured) {
  a.evaluations++
  if (!m.ok) { a.broken.count++; const w = m.why ?? '알 수 없음'; a.broken.reasons[w] = (a.broken.reasons[w] ?? 0) + 1; a.curve.push(a.filled); return }
  const cell = cellOf(m.desc, a.ranges, a.bins), cur = a.cells[cell]
  if (!cur) { a.cells[cell] = { genome: g, desc: m.desc, cell, at: a.evaluations }; a.filled++ }
  else if (centerDist(m.desc, cell, a.ranges, a.bins) < centerDist(cur.desc, cell, a.ranges, a.bins)) a.cells[cell] = { genome: g, desc: m.desc, cell, at: a.evaluations }
  a.curve.push(a.filled)
}

/** MAP-Elites 한 번(결정적: 같은 시드 = 같은 보관소) */
export function mapElites(spec: MapElitesSpec): ArchiveResult {
  const rnd = rng32(spec.seed), a = newArchive(spec), iso = spec.variation !== 'gauss', sigma = spec.sigma ?? (iso ? 0.2 : 0.15), sigmaLine = spec.sigmaLine ?? 0.5 // 11-16 측정으로 고름(음악 예시 drums-fm 96회: 0.02/0.3은 무작위보다 적게 덮었음, 0.2/0.5가 가장 넓음 — 문서 표)
  const rand = () => { const g = new Float64Array(spec.dims); for (let i = 0; i < spec.dims; i++) g[i] = rnd(); return g }
  let n = 0
  if (spec.start) { insert(a, spec.start, spec.evaluate(spec.start)); n++ }
  for (; n < spec.budget; n++) {
    const elites = a.cells.filter((c): c is Elite => !!c)
    let g: Genome
    if (n < spec.initial || !elites.length) g = rand()
    else {
      const parent = elites[Math.floor(rnd() * elites.length)]!.genome
      g = new Float64Array(spec.dims)
      if (iso) {
        // x' = x + σ_iso·N(0, I) + σ_line·N(0, 1)·(y − x): 엘리트 사이 상관을 따라 늘리거나 넘어감(보관소 바깥 경계를 밀어냄)
        const other = elites[Math.floor(rnd() * elites.length)]!.genome, k = gauss(rnd) * sigmaLine
        for (let i = 0; i < spec.dims; i++) g[i] = Math.min(1, Math.max(0, parent[i]! + gauss(rnd) * sigma + k * (other[i]! - parent[i]!)))
      } else for (let i = 0; i < spec.dims; i++) g[i] = Math.min(1, Math.max(0, parent[i]! + gauss(rnd) * sigma))
    }
    insert(a, g, spec.evaluate(g))
  }
  return a
}

/** 비교 기준선: 같은 예산을 전부 무작위로(보관소 규칙은 같음) — "탐색 알고리즘 없이 많이 뽑기" */
export function randomSearch(spec: MapElitesSpec): ArchiveResult {
  const rnd = rng32(spec.seed), a = newArchive(spec)
  let n = 0
  if (spec.start) { insert(a, spec.start, spec.evaluate(spec.start)); n++ }
  for (; n < spec.budget; n++) { const g = new Float64Array(spec.dims); for (let i = 0; i < spec.dims; i++) g[i] = rnd(); insert(a, g, spec.evaluate(g)) }
  return a
}

// ------------------------------------------------------------------ SEMPORT-07: 같은 보관소 규칙의 일반판 — 유전자가 수 벡터가 아니어도(구조 바꾸기 목록 등)
/** 칸 = 두 성질 · 칸 대표 = 칸 가운데에 가까운 것(미학 점수 없음 — 위 insert와 같은 규칙) · 못 쓴 것은 이유와 함께 셈 */
export interface QdSpec<G> {
  ranges: [[number, number], [number, number]]; bins: [number, number]; budget: number; initial: number; seed: number
  random(rnd: () => number): G
  /** 보관소의 엘리트 하나(또는 둘)에서 새 유전자 */
  mutate(parent: G, rnd: () => number, other: G): G
  evaluate(g: G): Measured
  /** 'map-elites'(엘리트에서 변이) · 'random'(같은 예산 전부 무작위 — 기준선) */
  search?: 'map-elites' | 'random'
}
export interface QdElite<G> { genome: G; desc: [number, number]; cell: number; at: number }
export interface QdResult<G> { cells: (QdElite<G> | null)[]; bins: [number, number]; ranges: [[number, number], [number, number]]; evaluations: number; broken: { count: number; reasons: Record<string, number> }; filled: number; curve: number[] }
export function qdSearch<G>(spec: QdSpec<G>): QdResult<G> {
  const rnd = rng32(spec.seed), a: QdResult<G> = { cells: new Array(spec.bins[0] * spec.bins[1]).fill(null), bins: spec.bins, ranges: spec.ranges, evaluations: 0, broken: { count: 0, reasons: {} }, filled: 0, curve: [] }
  for (let n = 0; n < spec.budget; n++) {
    const elites = a.cells.filter((c): c is QdElite<G> => !!c)
    const g = spec.search === 'random' || n < spec.initial || !elites.length ? spec.random(rnd) : spec.mutate(elites[Math.floor(rnd() * elites.length)]!.genome, rnd, elites[Math.floor(rnd() * elites.length)]!.genome)
    const m = spec.evaluate(g); a.evaluations++
    if (!m.ok) { a.broken.count++; const w = m.why ?? '알 수 없음'; a.broken.reasons[w] = (a.broken.reasons[w] ?? 0) + 1; a.curve.push(a.filled); continue }
    const cell = cellOf(m.desc, a.ranges, a.bins), cur = a.cells[cell]
    if (!cur) { a.cells[cell] = { genome: g, desc: m.desc, cell, at: a.evaluations }; a.filled++ }
    else if (centerDist(m.desc, cell, a.ranges, a.bins) < centerDist(cur.desc, cell, a.ranges, a.bins)) a.cells[cell] = { genome: g, desc: m.desc, cell, at: a.evaluations }
    a.curve.push(a.filled)
  }
  return a
}
