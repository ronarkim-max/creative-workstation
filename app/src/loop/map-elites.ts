/**
 * MAP-ELITES-01 — 작품 값 공간을 "실제로 들리는 성질"의 격자로 넓게 탐색한다(목표·취향 점수 없음).
 *
 * 차용: Mouret·Clune, "Illuminating search spaces by mapping elites"(arXiv 1504.04909, 2015) — 성질(descriptor) 격자의 칸마다
 * 하나씩 남기는 보관소 + 무작위 시작 뒤 보관소에서 고른 것을 흔들어(돌연변이) 다시 재기.
 * 변이 기본은 Iso+LineDD(Vassiliades·Mouret, GECCO 2018 "Discovering the elite hypervolume by leveraging interspecies correlation"). pyribs는 원리만 참고(파이썬 의존성 없음 — 순수 TS).
 *
 * 철학(두 작업 흐름 · archive 28 "사용자 미학 점수 자동 최적화하지 말 것"): 칸 안에서 무엇을 남길지 정하는 '품질'을 아름다움으로 두지 않는다.
 *  - 품질 = **칸 대표성**(성질이 칸 한가운데에 얼마나 가까운가) — 칸들을 고르게 덮으려는 것일 뿐 취향이 아님.
 *  - 소리가 안 나거나 수가 깨진 것(무음·NaN)만 '못 씀'으로 빼되, 버리지 않고 이유와 함께 따로 센다(RANDOM-BROKEN 보존 원칙).
 *  - 결과는 사람이 고르는 후보 목록. 적용은 기존 제안 → 검토 → 적용(실행 취소 한 칸) 경로로만.
 */
import { moduleDef, toUnit, fromUnit, type ModuleParamDef } from '../model/music-modules.ts'
import { musicProblems, type MusicSection } from '../model/music.ts'
import { rng32, spectralCentroid } from './ddsp.ts'
import { renderMusic } from './music-render.ts'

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

function newArchive(spec: Pick<MapElitesSpec, 'bins' | 'ranges'>): ArchiveResult {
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

// ------------------------------------------------------------------ 음악에 붙이기 — 유전자 = 트랙 체인 모듈 값(사람이 음악 편집에서 직접 고치는 바로 그 값)
export interface MusicGene { trackId: string; moduleId: string; moduleType: string; paramId: string; def: ModuleParamDef }

/** 탐색할 값 목록: 대상 트랙(없으면 전부)의 바이패스 안 된 모듈의 연속 값. 고르는 값(choices)·보이스 수는 뺌(소리 성질 탐색이 아니라 구조 선택이라) */
export function musicGenes(music: MusicSection, trackId?: string): MusicGene[] {
  const out: MusicGene[] = []
  for (const t of music.tracks) {
    if (trackId && t.id !== trackId) continue
    for (const m of t.chain) {
      if (m.bypass) continue
      const def = moduleDef(m.type); if (!def) continue
      for (const p of def.params) if (!p.choices && p.id !== 'voices' && p.max > p.min) out.push({ trackId: t.id, moduleId: m.id, moduleType: m.type, paramId: p.id, def: p })
    }
  }
  return out
}

export function genomeOf(music: MusicSection, genes: MusicGene[]): Genome {
  const g = new Float64Array(genes.length)
  genes.forEach((x, i) => { const t = music.tracks.find((tt) => tt.id === x.trackId), m = t?.chain.find((c) => c.id === x.moduleId); g[i] = toUnit(x.def, m?.params[x.paramId] ?? x.def.def) })
  return g
}

/** 유전자 → 새 음악(원래는 그대로 — 복사본). 사람이 고친 것과 같은 모양(값만 바뀜) */
export function applyGenome(music: MusicSection, genes: MusicGene[], g: Genome): MusicSection {
  const byTrack = new Map<string, Map<string, Record<string, number>>>()
  genes.forEach((x, i) => {
    const mods = byTrack.get(x.trackId) ?? new Map<string, Record<string, number>>(); byTrack.set(x.trackId, mods)
    const ps = mods.get(x.moduleId) ?? {}; mods.set(x.moduleId, ps); ps[x.paramId] = fromUnit(x.def, g[i]!)
  })
  return { ...music, tracks: music.tracks.map((t) => { const mods = byTrack.get(t.id); return mods ? { ...t, chain: t.chain.map((m) => { const ps = mods.get(m.id); return ps ? { ...m, params: { ...m.params, ...ps } } : m }) } : t }) }
}

/** 성질 두 축: 밝기(스펙트럼 무게중심, log2 Hz) × 음량(RMS dBFS) — 실제 렌더(WAV와 같은 엔진)를 재서 */
export const MUSIC_RANGES: [[number, number], [number, number]] = [[Math.log2(100), Math.log2(6000)], [-48, -6]]
export const MUSIC_AXES = ['밝기(스펙트럼 무게중심)', '음량(RMS dBFS)'] as const

export function measureMusic(music: MusicSection, sampleRate = 8000): Measured {
  if (musicProblems(music).length) return { ok: false, desc: [0, 0], why: '값 검사 실패' }
  const r = renderMusic(music, { sampleRate, bars: 1, tail: 0 })
  const n = r.L.length, mono = new Float32Array(n); let s = 0, bad = false
  for (let i = 0; i < n; i++) { const v = 0.5 * (r.L[i]! + r.R[i]!); if (!Number.isFinite(v)) bad = true; mono[i] = v; s += v * v }
  if (bad) return { ok: false, desc: [0, 0], why: '수가 깨짐(NaN)' }
  const db = 10 * Math.log10(s / Math.max(1, n) + 1e-20)
  if (db < -70) return { ok: false, desc: [0, 0], why: '무음' }
  const c = spectralCentroid(mono, sampleRate, 512)
  return { ok: true, desc: [Math.log2(Math.max(1, c)), db] }
}

export interface MusicExploreResult { archive: ArchiveResult; genes: MusicGene[]; candidates: { music: MusicSection; desc: [number, number]; cell: number; changed: number }[] }

/** 음악 탐색 한 번 — 후보 = 채운 칸마다 하나(지금 작품과 다른 값 수 포함) */
export function exploreMusic(music: MusicSection, o: { trackId?: string; budget?: number; seed?: number; bins?: [number, number]; sampleRate?: number; search?: 'map-elites' | 'random'; sigma?: number; sigmaLine?: number; initial?: number } = {}): MusicExploreResult {
  const genes = musicGenes(music, o.trackId)
  const start = genomeOf(music, genes)
  const spec: MapElitesSpec = {
    dims: genes.length, ranges: MUSIC_RANGES, bins: o.bins ?? [6, 6], initial: o.initial ?? Math.min(8, o.budget ?? 48), budget: o.budget ?? 48, seed: o.seed ?? 1, start, sigma: o.sigma, sigmaLine: o.sigmaLine,
    evaluate: (g) => measureMusic(applyGenome(music, genes, g), o.sampleRate ?? 8000),
  }
  const archive = genes.length ? (o.search === 'random' ? randomSearch(spec) : mapElites(spec)) : newArchive(spec)
  const candidates = archive.cells.filter((c): c is Elite => !!c).map((e) => ({ music: applyGenome(music, genes, e.genome), desc: e.desc, cell: e.cell, changed: genes.filter((_, i) => Math.abs(e.genome[i]! - start[i]!) > 1e-9).length }))
  return { archive, genes, candidates }
}
