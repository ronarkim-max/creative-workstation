/**
 * MUSIC-PRO 1 — 실시간 = WAV 동일성(보고서 「음악 워크스테이션 품질 설계」 적용 계획 1).
 * 같은 작품이면 (a) 오프라인 렌더 두 번이 비트 같고, (b) 실시간처럼 블록마다 앞으로 조금씩만 이벤트를 넣으며(lookahead)
 * 블록 크기를 바꿔 돌려도(64·96·128·256·333) 오프라인과 같은 PCM이 나와야 한다. 허용치는 0(최대차 0 · 해시 같음).
 * (c) 소리를 만드는 코드에는 시드 없는 난수·벽시계가 없어야 한다(같은 입력 → 같은 출력의 전제).
 */
import { describe, expect, it } from 'vitest'
import { MUSIC_EXAMPLES, musicExample } from '../model/music-examples.ts'
import { TICKS_PER_BAR, emptyMusic, type MusicSection } from '../model/music.ts'
import { addTrack, toggleStep } from '../model/music-edit.ts'
import { addRackModule, connectRack, defaultRack, type MusicRack } from '../model/music-rack.ts'
import { rackKernel } from '../worklets/rack-dsp.ts'
import { RACK_IMPLS } from '../worklets/rack-impls.ts'
import { musicDsp } from '../worklets/music-dsp.ts'
import { EventIds, engineGraph, samplesFor, toEngineEvents } from './music-graph.ts'
import { planRange, tickToFrame } from './music-plan.ts'
import { renderMusic } from './music-render.ts'
import { MusicPlayer } from './music-player.ts'
import { masterDsp } from '../worklets/master-dsp.ts'
import { driveDsp } from '../worklets/drive-dsp.ts'

let n = 0
const id = (p: string) => `${p}-${++n}`

function hash(a: Float32Array, b: Float32Array) {
  // FNV-1a 32비트를 float 비트 그대로(부호 있는 0·NaN도 구별)
  let h = 0x811c9dc5
  for (const x of [a, b]) { const u = new Uint8Array(x.buffer, x.byteOffset, x.byteLength); for (let i = 0; i < u.length; i++) { h ^= u[i]!; h = Math.imul(h, 0x01000193) } }
  return (h >>> 0).toString(16)
}
function maxDiff(a: Float32Array, b: Float32Array) { let d = a.length === b.length ? 0 : Infinity; for (let i = 0; i < Math.min(a.length, b.length); i++) { const x = Math.abs(a[i]! - b[i]!); if (!(x <= d)) d = x } return d }

function rackSong(f: (r: MusicRack) => MusicRack): MusicSection {
  let m = emptyMusic(2)
  m = addTrack(m, 'bass', id).music
  const t = m.tracks[0]!
  for (const s of [0, 3, 6, 8, 11, 14]) m = toggleStep(m, t.id, s)
  return { ...m, tracks: m.tracks.map((x) => ({ ...x, rack: f(defaultRack(id)) })) }
}
/** 대표 패치: 기본 패치 + fracas(스텝 trig·v/o) → pli → vanne 2번 · qmod LFO → 필터 fm · 출력 합산 */
function representative(r: MusicRack): MusicRack {
  const find = (t: string) => r.modules.find((m) => m.type === t)!
  const keys = find('keys'), svf = find('svf'), van = find('vanne'), out = find('out')
  let x = addRackModule(r, 'fracas', id); const fr = x.id; r = x.rack
  x = addRackModule(r, 'pli', id); const pli = x.id; r = x.rack
  x = addRackModule(r, 'qmod', id); const qm = x.id; r = x.rack
  const wires: [string, string, string, string][] = [
    [keys.id, 'trig', fr, 'tr1'], [keys.id, 'vo', fr, 'vo1'], [fr, 'o1', pli, 'in'], [pli, 'out', van.id, 'in2'], [van.id, 'out2', out.id, 'in'],
    [keys.id, 'trig', qm, 'trig'], [qm, 'a1', svf.id, 'fm'],
  ]
  for (const [fm, fp, tm, tp] of wires) { const c = connectRack(r, { m: fm, p: fp }, { m: tm, p: tp }, id); if (!c.ok) throw new Error(`${fp}→${tp}: ${c.why}`); r = c.rack }
  return r
}

const SONGS: [string, () => MusicSection][] = [
  ...MUSIC_EXAMPLES.map((e) => [`예시 ${e.id}`, () => musicExample(e.id, id)] as [string, () => MusicSection]),
  ['랙 기본 패치', () => rackSong((r) => r)],
  ['랙 대표 패치(fracas·pli·qmod·vanne)', () => rackSong(representative)],
  // 새 작품 기본(리미터 켬·클립 끔) — 리미터 지연이 실시간·WAV에서 같게 처리되는지
  ['예시 첫째 + 트루피크 리미터(지연 있음)', () => { const m = musicExample(MUSIC_EXAMPLES[0]!.id, id); return { ...m, master: { gain: m.master.gain + 12, clip: { on: false, at: 0.8 }, limiter: { on: true, ceiling: -1, release: 0.1 } } } }],
]

/**
 * 실시간 흉내: music-transport처럼 "지금 + lookahead"까지의 이벤트만 블록 경계마다 넣고, 블록 크기 bl로 process(now) 호출,
 * report는 4096프레임마다(실제 처리기와 같음 — 보고가 소리에 영향을 주면 안 됨).
 */
function realtime(music: MusicSection, sr: number, bl: number, frames: number, lookahead = Math.round(0.2 * sr)) {
  const seg = { tick: 0, frame: 0 }
  const plan = planRange(music, 0, music.bars * TICKS_PER_BAR)
  const ev = toEngineEvents(music, plan, sr, seg, new EventIds()).sort((a, b) => a.f - b.f)
  const dsp = musicDsp(sr, 0, (r: number) => rackKernel(r, RACK_IMPLS), masterDsp, driveDsp) // 처리기(cw-music)와 같은 조립
  for (const [k, p] of samplesFor(music, () => null).pcm) dsp.setSample(k, p.rate, p.ch)
  dsp.graph(engineGraph(music, seg))
  // 마스터 리미터 지연(MUSIC-PRO 5): 실시간은 lat만큼 늦게 들리고 WAV는 그만큼 앞을 잘라 계획 프레임에 맞춘다 → 실시간 출력의 lat 뒤부터 비교
  const lat = dsp.latency
  frames += lat
  const L = new Float32Array(frames), R = new Float32Array(frames), bL = new Float32Array(bl), bR = new Float32Array(bl)
  let next = 0, lastReport = 0
  for (let f = 0; f < frames; f += bl) {
    const k = Math.min(bl, frames - f)
    const chunk: typeof ev = []
    while (next < ev.length && ev[next]!.f < f + lookahead) chunk.push(ev[next++]!)
    if (chunk.length) dsp.events(chunk)
    const l = k === bl ? bL : bL.subarray(0, k), r = k === bl ? bR : bR.subarray(0, k)
    dsp.process(l, r, k, f)
    L.set(l, f); R.set(r, f)
    if (f + k - lastReport >= 4096) { dsp.report(); lastReport = f + k }
  }
  return { L: L.subarray(lat), R: R.subarray(lat) }
}

/**
 * 처리기와 같은 길(MUSIC-PRO 3): cw-music처럼 MusicPlayer가 소리 스레드 안에서 스스로 계획하고 블록 크기 bl로 돈다. 리미터 지연은 위와 같이 맞춤.
 */
function realtimePlayer(music: MusicSection, sr: number, bl: number, frames: number) {
  const p = new MusicPlayer(sr, () => musicDsp(sr, 0, (r: number) => rackKernel(r, RACK_IMPLS), masterDsp, driveDsp))
  p.dsp.prepare(bl)
  for (const [k, x] of samplesFor(music, () => null).pcm) p.dsp.setSample(k, x.rate, x.ch)
  p.play(music, 0, 0)
  const lat = p.dsp.latency, total = frames + lat
  const L = new Float32Array(total), R = new Float32Array(total), bL = new Float32Array(bl), bR = new Float32Array(bl)
  let lastReport = 0
  for (let f = 0; f < total; f += bl) {
    const k = Math.min(bl, total - f)
    const l = k === bl ? bL : bL.subarray(0, k), r = k === bl ? bR : bR.subarray(0, k)
    p.process(l, r, k, f)
    L.set(l, f); R.set(r, f)
    if (f + k - lastReport >= 4096) { p.report(); lastReport = f + k }
  }
  return { L: L.subarray(lat), R: R.subarray(lat) }
}

describe('MUSIC-PRO 1 실시간 = WAV 동일성', () => {
  for (const [name, mk] of SONGS) {
    it(`${name}: 오프라인 두 번 비트 같음 · 실시간 흉내(블록 64·96·128·256·333, lookahead 200ms·12ms)도 같음`, () => {
      const m = mk()
      for (const sr of [48000, 44100]) {
        const a = renderMusic(m, { sampleRate: sr }), b = renderMusic(m, { sampleRate: sr })
        expect(a.frames).toBe(tickToFrame(m.bars * TICKS_PER_BAR, m.bpm, sr, { tick: 0, frame: 0 }))
        expect(a.peak).toBeGreaterThan(0.001) // 조용한 작품끼리 같다는 빈 시험이 아님
        expect(hash(a.L, a.R)).toBe(hash(b.L, b.R))
        expect(a.stats.missed).toBe(0)
        for (const bl of [64, 96, 128, 256, 333]) {
          const o = renderMusic(m, { sampleRate: sr, block: bl })
          expect(maxDiff(o.L, a.L), `오프라인 블록 ${bl} @${sr}`).toBe(0)
          for (const la of [Math.round(0.2 * sr), Math.round(0.012 * sr)]) {
            const rt = realtime(m, sr, bl, a.frames, la)
            expect(maxDiff(rt.L, a.L), `실시간 L 블록 ${bl} lookahead ${la} @${sr}`).toBe(0)
            expect(maxDiff(rt.R, a.R), `실시간 R 블록 ${bl} lookahead ${la} @${sr}`).toBe(0)
          }
          const pl = realtimePlayer(m, sr, bl, a.frames)
          expect(maxDiff(pl.L, a.L), `처리기 길(MusicPlayer) L 블록 ${bl} @${sr}`).toBe(0)
          expect(maxDiff(pl.R, a.R), `처리기 길(MusicPlayer) R 블록 ${bl} @${sr}`).toBe(0)
        }
      }
    }, 120_000)
  }
})

// ------------------------------------------------------------ 소스 감시
// 소스 글(Vite ?raw): 처리기(worklets/**)와 음악 계획·그래프·렌더(loop/music-*.ts, 시험 제외)
const RAW = {
  ...import.meta.glob<string>('../worklets/**/*.ts', { query: '?raw', import: 'default', eager: true }),
  ...import.meta.glob<string>(['./music-*.ts', '!./music-*.test.ts'], { query: '?raw', import: 'default', eager: true }),
}
/**
 * 허용 목록(이유 필수): 소리를 만들지 않고 계산 시간만 재는 곳. 출력 PCM에 닿지 않음.
 * - worklets/cw-expr-voice.ts: 식 음성 처리기의 CPU 부하 측정(performance.now/Date.now) — 결과는 보고에만, 소리 계산에는 안 쓰임.
 * - worklets/pd-kernel.ts: 시계 정의 한 줄(`const clock`)만. 쓰는 곳은 아래 시험이 넷으로 묶음 — DSP 다시 짜기 ms(보고·화면에만)와
 *   그래프 바꿔 끼울 때 한 블록에 지울 상자 수(W1-pd 2차 — 소리 스레드가 블록 시간을 넘지 않게). 지우기는 소리를 0으로 줄인 뒤라
 *   출력 PCM 값에는 안 닿고, 새 그래프가 몇 블록 뒤에 소리를 내는지만 기계 빠르기에 따름(살아 있는 편집에서만 — 오프라인 렌더는 패치가 바뀌지 않아 지우기가 없음).
 */
const ALLOW: Record<string, RegExp> = {
  '../worklets/cw-expr-voice.ts': /^(\/\/.*|const CLOCK = .*|const NOW = .*)$/,
  '../worklets/pd-kernel.ts': /^const clock: \(\) => number = HIRES \? \(\) => \(globalThis as any\)\.performance\.now\(\) : \(\) => Date\.now\(\) \/\/ .*$/,
  '../worklets/pd-islands.ts': /^const clock: \(\) => number = HIRES \? \(\) => \(globalThis as any\)\.performance\.now\(\) : \(\) => Date\.now\(\) \/\/ 준비 걸음 시간 재기만.*$/, // RUE P3: 섬 준비 걸음 ms(보고만)
}
describe('MUSIC-PRO 1 소스 감시: 시드 없는 난수·벽시계 금지', () => {
  it('worklets/**·loop/music-*.ts에 Math.random·Date.now·performance.now 없음(허용 목록은 시간 측정 줄만)', () => {
    const list = Object.keys(RAW).filter((k) => !/\.test\.ts$/.test(k))
    expect(list.length).toBeGreaterThan(10)
    expect(list).toContain('../worklets/music-dsp.ts')
    expect(list).toContain('./music-render.ts')
    const bad: string[] = []
    for (const rel of list) {
      RAW[rel]!.split('\n').forEach((line, i) => {
        if (!/Math\.random|Date\.now|performance\.now/.test(line)) return
        if (ALLOW[rel]?.test(line.trim())) return
        bad.push(`${rel}:${i + 1}: ${line.trim()}`)
      })
    }
    expect(bad).toEqual([])
  })
  it('cw-expr-voice의 시간 측정이 소리 계산에 쓰이지 않음(NOW는 부하 측정에만)', () => {
    const s = RAW['../worklets/cw-expr-voice.ts']!
    const uses = s.split('\n').filter((l) => /\bNOW\(\)/.test(l))
    expect(uses.length).toBeGreaterThan(0)
    for (const l of uses) expect(l, l).toMatch(/(t0|t1|start|took|dt|ms|cpu|load|busy|spent|elapsed)/i)
  })
  it('pd-kernel의 clock()은 DSP 다시 짜기 ms 보고와 지우기 조각 크기에만(PCM 계산·음 시각에는 안 쓰임)', () => {
    const s = RAW['../worklets/pd-kernel.ts']!
    const lines = s.split('\n'), uses = lines.map((l, i) => [l, i] as const).filter(([l]) => /\bclock\(\)/.test(l))
    // 지금 쓰는 곳 넷(처음 켬 · 작은 이어 짓기 · 지우기 조각 · 다 지은 뒤 DSP 켬) — 새로 쓰면 여기서 이유를 적게 실패
    expect(uses.length).toBe(4)
    for (const [l, i] of uses) {
      const calls = l.match(/[^;,(]*\bclock\(\)[^;,]*/g) ?? []
      for (const c of calls) expect(c.trim(), `${i + 1}: ${l.trim()}`).toMatch(/^(const t0 = clock\(\)|(\w+\.)?dspMs = clock\(\) - t0|d = clock\(\) - t0)$/)
      if (/\bd = clock\(\)/.test(l)) { // 잰 d는 바로 다음 줄의 조각 크기(cslice)만 바꾼다
        expect(l).toMatch(/e\.clearSome\(p\.cslice\)/)
        expect(lines[i + 1]!.trim()).toMatch(/^if \(d > [\d.]+ && p\.cslice > 1\) p\.cslice >>= 1; else if \(d < [\d.]+ && p\.cslice < PD_CLEAR_SLICE\) p\.cslice <<= 1$/)
        // d는 이 블록 안 const — 블록 끝(다음 줄의 '}')까지 조각 크기 말고는 안 읽힘
        expect(lines[i + 2]!.replace(/\/\/.*$/, ''), 'd를 조각 크기 말고 쓰지 않음').not.toMatch(/(^|[^\w.'])d([^\w']|$)/)
        expect(lines[i + 3]!.trim()).toMatch(/^}/)
      }
    }
  })
})
