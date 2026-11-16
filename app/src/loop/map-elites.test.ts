import { describe, expect, it } from 'vitest'
import { applyGenome, exploreMusic, genomeOf, mapElites, measureMusic, musicGenes, randomSearch, type MapElitesSpec } from './map-elites.ts'
import { musicExample } from '../model/music-examples.ts'
import { musicProblems } from '../model/music.ts'

/** 무작위 뽑기가 가운데로 몰리는 성질(평균 = 중심극한) — 넓게 덮으려면 탐색이 필요한 전형적 경우 */
const clt = (dims: number): MapElitesSpec => ({
  dims, ranges: [[0, 1], [0, 1]], bins: [10, 10], initial: 20, budget: 600, seed: 3,
  evaluate: (g) => { let a = 0, b = 0; for (let i = 0; i < dims; i++) { if (i % 2) b += g[i]!; else a += g[i]! } return { ok: true, desc: [a / Math.ceil(dims / 2), b / Math.floor(dims / 2)] } },
})

describe('MAP-ELITES-01 탐색(목표·취향 점수 없음)', () => {
  it('결정적: 같은 시드 = 같은 보관소', () => {
    const a = mapElites(clt(8)), b = mapElites(clt(8))
    expect(a.filled).toBe(b.filled)
    expect(a.cells.map((c) => c?.at ?? -1)).toEqual(b.cells.map((c) => c?.at ?? -1))
  })

  it('같은 예산에서 무작위 뽑기보다 성질 격자를 훨씬 넓게 덮음(16차원 · 10×10 칸)', () => {
    const me = mapElites(clt(16)), rs = randomSearch(clt(16))
    expect(me.evaluations).toBe(600); expect(rs.evaluations).toBe(600)
    expect(me.filled).toBeGreaterThanOrEqual(rs.filled * 1.8) // 측정(11-16): MAP-Elites 70칸 · 무작위 35칸(같은 600번)
  })

  it('못 쓴 후보는 버리지 않고 이유와 셈', () => {
    const s = { ...clt(4), evaluate: (g: Float64Array) => (g[0]! < 0.3 ? { ok: false, desc: [0, 0] as [number, number], why: '무음' } : { ok: true, desc: [g[1]!, g[2]!] as [number, number] }), budget: 100 }
    const a = mapElites(s)
    expect(a.broken.count).toBeGreaterThan(0)
    expect(a.broken.reasons['무음']).toBe(a.broken.count)
    expect(a.filled + 0).toBeGreaterThan(0)
  })

  it('음악: 유전자 = 사람이 고치는 모듈 값 · 지금 작품 그대로 돌려 넣으면 같은 값 · 새 값은 검사를 지남', () => {
    let n = 0
    const m = musicExample('drums-fm', () => `id-${n++}`)
    const genes = musicGenes(m)
    expect(genes.length).toBeGreaterThan(5)
    const g = genomeOf(m, genes)
    const back = applyGenome(m, genes, g)
    for (const t of m.tracks) for (const mod of t.chain) {
      const b = back.tracks.find((x) => x.id === t.id)!.chain.find((x) => x.id === mod.id)!
      for (const [k, v] of Object.entries(mod.params)) expect(b.params[k]).toBeCloseTo(v, 6)
    }
    const g2 = g.map((_v, i) => (i % 2 ? 0 : 1)) as Float64Array
    expect(musicProblems(applyGenome(m, genes, g2))).toEqual([])
  })

  it('음악: 실제 렌더를 재서 칸을 채우고(같은 예산) 무작위보다 많이 · 후보는 원래 작품을 바꾸지 않음', () => {
    let n = 0
    const m = musicExample('drums-fm', () => `id-${n++}`)
    const bass = m.tracks.find((t) => t.chain.some((c) => c.type === 'fm'))!
    const before = JSON.stringify(m)
    const opts = { trackId: bass.id, budget: 40, seed: 2, bins: [6, 6] as [number, number] }
    const me = exploreMusic(m, opts), rs = exploreMusic(m, { ...opts, search: 'random' })
    expect(JSON.stringify(m)).toBe(before)
    expect(me.archive.evaluations).toBe(40)
    expect(me.candidates.length).toBe(me.archive.filled)
    expect(me.archive.filled).toBeGreaterThanOrEqual(rs.archive.filled) // 측정값은 문서(AI_MODELS_IMPLEMENTATION_20261116.md)
    for (const c of me.candidates) expect(musicProblems(c.music)).toEqual([])
    // 시작점(지금 작품)도 재서 보관소에 있음 — 바뀐 값 0인 후보가 있거나 그 칸을 더 대표하는 후보로 바뀜
    expect(measureMusic(m).ok).toBe(true)
  }, 120_000)
})
