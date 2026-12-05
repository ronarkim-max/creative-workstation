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
import { spectralCentroid } from './ddsp.ts'
import { renderMusic } from './music-render.ts'
import { mapElites, newArchive, randomSearch, type ArchiveResult, type Elite, type Genome, type MapElitesSpec, type Measured } from './qd-archive.ts'
export * from './qd-archive.ts'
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
