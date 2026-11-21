/**
 * ART-TIDEWELL-01 「조수정 — Tidewell」 소리 부분 시험(등급: unit — 진짜 앱 안 Pd(libpd wasm)·진짜 앱 음악 엔진(renderMusic = 실시간과 같은 재생기). 오디오 장치·Max 없음).
 *  (a) Pd 패치(integrations/artworks/tidewell/pd/tidewell.fudi): 작품 검사 통과 · 진짜 Pd가 상자를 모두 만듦 · 구조(모달 28·알갱이 6·FDN 8선)
 *  (b) libpd 렌더(패치 단독, 블록마다 월드 시계): 장마다 스펙트럼 중심이 다르고 III가 가장 밝음 · 피크 < −1 dBFS · 봉우리 여럿(사인 하나 아님)
 *  (c) cw_area(결정 면적) → 공명 기본 주파수가 식대로 내려감(측정)
 *  (d) 편곡(app_music ops + 사람 편집 함수) → 검사 통과 · 저장본과 같음 · 앱 엔진 WAV 구간(놓침 0 · Pd가 장을 따라 바뀜)
 *  (e) 전체 렌더 길: CW_TIDEWELL_OUT=<폴더>면 64마디 전체 WAV·측정 JSON을 그 폴더에(저장소 밖 — 큼) · 없으면 같은 길로 첫 마디만
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { pdEngine } from '../src/worklets/pd-kernel.ts'
import { setPdModule } from '../src/worklets/pd-module.ts'
import { musicProblems, TICKS_PER_BAR, type MusicSection } from '../src/model/music.ts'
import { pdProblems, type PdGraph } from '../src/model/music-pd.ts'
import { renderMusic } from '../src/loop/music-render.ts'
import { pdRender, wav32 } from '../../integrations/artworks/tidewell/tools/pd_render.ts'
import { buildTidewellMusic, pdNotes, readPdPatch, TIDEWELL_BARS, TIDEWELL_BPM } from '../../integrations/artworks/tidewell/project/build_music.ts'

const ART = resolve('../integrations/artworks/tidewell')
const mod = new (globalThis as unknown as { WebAssembly: { Module: new (b: Uint8Array) => object } }).WebAssembly.Module(readFileSync(resolve('src/worklets/pd/pd-lite.wasm')))
const patch = readPdPatch()

/** 실수 FFT 크기 스펙트럼(2의 거듭제곱 n, 한 창 — 한 덩어리 Hann) */
function power(x: Float32Array, at: number, n: number): Float64Array {
  const re = new Float64Array(n), im = new Float64Array(n)
  for (let i = 0; i < n; i++) re[i] = (x[at + i] ?? 0) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (n - 1)))
  for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j]!, re[i]!]; [im[i], im[j]] = [im[j]!, im[i]!] } }
  for (let len = 2; len <= n; len <<= 1) {
    const a = (-2 * Math.PI) / len
    for (let i = 0; i < n; i += len) for (let k = 0; k < len / 2; k++) {
      const c = Math.cos(a * k), s = Math.sin(a * k), u = i + k, v = u + len / 2
      const tr = re[v]! * c - im[v]! * s, ti = re[v]! * s + im[v]! * c
      re[v] = re[u]! - tr; im[v] = im[u]! - ti; re[u] = re[u]! + tr; im[u] = im[u]! + ti
    }
  }
  const p = new Float64Array(n / 2 + 1); for (let i = 0; i <= n / 2; i++) p[i] = re[i]! ** 2 + im[i]! ** 2
  return p
}
/** 구간 평균 스펙트럼(8192 창 반씩 겹침) */
function avgPower(x: Float32Array, from: number, to: number, n = 8192): Float64Array {
  const acc = new Float64Array(n / 2 + 1); let c = 0
  for (let i = from; i + n <= to; i += n / 2) { const p = power(x, i, n); for (let k = 0; k < p.length; k++) acc[k]! += p[k]!; c++ }
  return acc.map((v) => v / Math.max(1, c))
}
const centroid = (p: Float64Array, sr: number) => { let a = 0, b = 0; const df = sr / ((p.length - 1) * 2); for (let k = 1; k < p.length; k++) { const f = k * df; if (f < 20 || f > 20000) continue; a += f * p[k]!; b += p[k]! } return a / b }
const mono = (L: Float32Array, R: Float32Array) => { const m = new Float32Array(L.length); for (let i = 0; i < L.length; i++) m[i] = (L[i]! + R[i]!) / 2; return m }
const peakOf = (L: Float32Array, R: Float32Array) => { let p = 0; for (let i = 0; i < L.length; i++) p = Math.max(p, Math.abs(L[i]!), Math.abs(R[i]!)); return p }
/** 4배 보간(창 sinc 16탭) 트루 피크 — 측정용 */
function truePeak(x: Float32Array): number {
  let p = 0
  for (let i = 8; i < x.length - 8; i++) {
    p = Math.max(p, Math.abs(x[i]!))
    for (let ph = 1; ph < 4; ph++) {
      const t = ph / 4; let s = 0
      for (let k = -7; k <= 8; k++) { const d = t - k; const w = 0.5 + 0.5 * Math.cos((Math.PI * d) / 8.5); s += x[i + k]! * (Math.sin(Math.PI * d) / (Math.PI * d)) * w }
      p = Math.max(p, Math.abs(s))
    }
  }
  return p
}
const db = (v: number) => 20 * Math.log10(Math.max(v, 1e-12))
const notesFrom = (fromBar: number, bars: number) => pdNotes().flatMap((c) => c.notes.map((n) => ({ beat: c.start + n.at, pitch: n.pitch, vel: n.vel / 127, dur: n.dur }))).filter((n) => n.beat >= fromBar * 4 && n.beat < (fromBar + bars) * 4)

describe('ART-TIDEWELL-01 소리 — Pd 패치(진짜 libpd)', () => {
  it('작품 검사 통과 · 진짜 Pd가 상자를 모두 만듦(깨진 상자 0) · 모달 vcf~ 28(목소리 2 × 14모드)·알갱이 6·FDN 8선 · 바닐라 물체만 · 64,000자 안', () => {
    expect(pdProblems({ patch }, 'pd')).toEqual([])
    const e = pdEngine(mod as never, 48000); e.fudi(patch)
    const g = JSON.parse(e.graph()) as PdGraph
    expect(g.objects.length).toBeGreaterThan(700)
    expect(g.objects.filter((o) => !o.ok).map((o) => o.text)).toEqual([])
    const n = (re: RegExp) => g.objects.filter((o) => re.test(o.text)).length
    expect(n(/^vcf~$/)).toBe(28); expect(n(/^route [0-5]$/)).toBe(6); expect(n(/^delwrite~ tw_d\d 200$/)).toBe(8)
    for (const name of ['cw_pitch', 'cw_vel', 'cw_gate', 'cw_beat', 'cw_play', 'cw_area', 'cw_growth']) expect(n(new RegExp(`^r ${name}$`)), name).toBeGreaterThan(0)
    expect(n(/^s cw_out_(resonance|section)$/)).toBe(2)
    // .pd(데스크톱 Pd)도 같은 상자 순서
    const pd = readFileSync(resolve(ART, 'pd/tidewell.pd'), 'ascii').split('\n').filter((l) => l.startsWith('#X ') && !l.startsWith('#X connect'))
    expect(pd.length).toBe(g.objects.length)
  })

  it('장마다 다른 소리(진짜 libpd 렌더, 장마다 2마디 · 블록마다 월드 시계): 스펙트럼 중심이 서로 15% 넘게 다르고 III가 가장 밝음 · 피크 < −1 dBFS · 봉우리 여럿(사인 하나 아님)', () => {
    const at = [4, 20, 38, 54], cen: number[] = []
    for (const fromBar of at) {
      const r = pdRender({ bpm: TIDEWELL_BPM, bars: 2, fromBar, notes: notesFrom(fromBar, 2), patch })
      expect(r.broken).toEqual([])
      const m = mono(r.L, r.R)
      expect(Number.isFinite(m.reduce((a, b) => a + b, 0))).toBe(true)
      expect(db(peakOf(r.L, r.R)), `bar ${fromBar + 1}`).toBeLessThan(-1)
      const p = avgPower(m, 0, m.length)
      cen.push(centroid(p, 48000))
      if (fromBar === 20) { // II: 봉우리 수(최대의 −40 dB 위 국소 최대, 50 Hz..8 kHz)
        const max = Math.max(...p); let peaks = 0
        for (let k = 10; k < 1366; k++) if (p[k]! > max * 1e-4 && p[k]! > p[k - 1]! && p[k]! > p[k + 1]!) peaks++
        expect(peaks).toBeGreaterThan(8)
      }
    }
    for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) expect(Math.abs(cen[i]! - cen[j]!) / Math.min(cen[i]!, cen[j]!), `장 ${i + 1}·${j + 1}: ${cen.map(Math.round).join(' / ')} Hz`).toBeGreaterThan(0.15)
    expect(cen.indexOf(Math.max(...cen))).toBe(2)
  }, 120_000)

  it('형태 → 소리: cw_area 0.1 → 0.8이면 결정 공명의 기본 주파수가 (1+3a)^-½ 식대로 내려감(측정 — 110 Hz 음: 96.5 → 59.7 Hz)', () => {
    const f0: number[] = []
    for (const a of [0.1, 0.8]) {
      const r = pdRender({ bpm: TIDEWELL_BPM, bars: 1, fromBar: 14, notes: [{ beat: 56.25, pitch: 45, vel: 0.9, dur: 0.25 }], area: [[0, a], [64, a]], growth: [[0, 0], [64, 0]], patch })
      const m = mono(r.L, r.R), s0 = Math.round(((0.25 * 60) / TIDEWELL_BPM + 0.12) * 48000)
      const N = 65536, p = power(m, s0, N), df = 48000 / N
      let best = 0, bk = 0
      for (let k = Math.round(40 / df); k < Math.round(150 / df); k++) if (p[k]! > best) { best = p[k]!; bk = k }
      f0.push(bk * df)
    }
    const want = [110 * (1.3 ** -0.5), 110 * (3.4 ** -0.5)]
    expect(f0[0]!).toBeGreaterThan(want[0]! * 0.97); expect(f0[0]!).toBeLessThan(want[0]! * 1.03)
    expect(f0[1]!).toBeGreaterThan(want[1]! * 0.97); expect(f0[1]!).toBeLessThan(want[1]! * 1.03)
  }, 60_000)
})

describe('ART-TIDEWELL-01 소리 — 앱 시퀀서 편곡(앱 엔진)', () => {
  const built = buildTidewellMusic(patch)
  const music = built.music
  it('app_music ops + 사람 편집 함수 → 작품 검사 통과 · 저장본(tidewell-music.json)과 같음 · 72 BPM 64마디 · 트랙 5 · 물방울 클립에 확률·미세 타이밍', () => {
    expect(musicProblems(music)).toEqual([])
    expect(JSON.parse(readFileSync(resolve(ART, 'project/tidewell-music.json'), 'utf8'))).toEqual(music)
    expect(music.bpm).toBe(72); expect(music.bars).toBe(TIDEWELL_BARS); expect(music.tracks).toHaveLength(5)
    const drip = music.tracks.find((t) => t.name === '물방울 틱')!
    expect(drip.arr).toHaveLength(4)
    const steps = drip.arr!.flatMap((c) => c.steps?.steps ?? [])
    expect(steps.some((s) => s.prob !== undefined && s.prob < 1)).toBe(true); expect(steps.some((s) => s.offset)).toBe(true)
    expect(music.tracks.find((t) => t.pd)!.pd!.patch).toBe(patch)
  })
  it('앱 엔진 WAV 구간(장 I 마디 9–10 · 장 III 마디 37–38): 놓침 0 · 리미터 아래(< −1 dBFS) · Pd만 들으면 장 III가 장 I보다 밝음(시계가 WAV에서도 Pd에 감)', () => {
    setPdModule(mod)
    const solo: MusicSection = { ...music, tracks: music.tracks.map((t) => ({ ...t, mute: !t.pd })) }
    const cen: number[] = []
    for (const bar of [8, 36]) {
      const full = renderMusic(music, { sampleRate: 48000, range: { from: bar * TICKS_PER_BAR, to: (bar + 2) * TICKS_PER_BAR } })
      expect(full.stats.missed).toBe(0); expect(db(full.peak)).toBeLessThan(-1); expect(full.peak).toBeGreaterThan(0.01)
      const s = renderMusic(solo, { sampleRate: 48000, range: { from: bar * TICKS_PER_BAR, to: (bar + 2) * TICKS_PER_BAR } })
      const m = mono(s.L, s.R); cen.push(centroid(avgPower(m, 0, m.length), 48000))
    }
    expect(cen[1]! / cen[0]!).toBeGreaterThan(1.5)
    setPdModule(null)
  }, 180_000)
  it('전체 렌더 길: CW_TIDEWELL_OUT=<폴더>면 64마디 + 꼬리 8초 전체를 앱 엔진으로 그려 WAV·측정 JSON을 그 폴더에 · 없으면 같은 길로 첫 마디만(파일 안 씀)', () => {
    setPdModule(mod)
    const out = process.env.CW_TIDEWELL_OUT
    const t0 = Date.now()
    const r = renderMusic(music, out ? { sampleRate: 48000, tail: 8 } : { sampleRate: 48000, range: { from: 0, to: TICKS_PER_BAR } })
    const ms = Date.now() - t0
    expect(r.stats.missed).toBe(0)
    const tp = Math.max(db(truePeak(r.L)), db(truePeak(r.R)))
    expect(tp).toBeLessThan(-0.9) // 마스터 리미터 −1 dBTP
    if (out) {
      writeFileSync(resolve(out, 'tidewell-app-mix.wav'), wav32(r.L, r.R, 48000))
      const m = mono(r.L, r.R), barF = (240 / TIDEWELL_BPM) * 48000
      const chapters = [[0, 12], [12, 32], [32, 48], [48, 64]].map(([a, b]) => ({ bars: `${a! + 1}-${b}`, centroid: Math.round(centroid(avgPower(m, Math.round(a! * barF), Math.round(b! * barF)), 48000)) }))
      writeFileSync(resolve(out, 'tidewell-app-mix.json'), JSON.stringify({ seconds: r.frames / 48000, renderMs: ms, missed: r.stats.missed, applied: r.stats.applied, clipped: r.stats.clipped, peakDb: db(r.peak), truePeakDb: tp, rmsDb: db(r.rms), chapters }, null, 1))
    }
    setPdModule(null)
  }, 1_800_000)
})
