/** FX-06: 끊어 그리기(startMusicRender.step) = 한 번에 그리기(renderMusic) — 비트까지 같음(일꾼 스레드 내보내기가 같은 결과를 내는 근거) · 스템 */
import { describe, expect, it } from 'vitest'
import { renderMusic, startMusicRender } from './music-render.ts'
import { MUSIC_EXAMPLES, musicExample } from '../model/music-examples.ts'
import { audibleTracks, stemMusic } from './music-stem.ts'

let n = 0
const id = (p: string) => `${p}${++n}`
const same = (a: Float32Array, b: Float32Array) => { if (a.length !== b.length) return false; const x = new Uint32Array(a.buffer, a.byteOffset, a.length), y = new Uint32Array(b.buffer, b.byteOffset, b.length); return x.every((v, i) => v === y[i]) } // 비트 비교(-0·NaN 포함)

describe('FX-06 끊어 그리기', () => {
  for (const ex of MUSIC_EXAMPLES.slice(0, 3)) it(`${ex.id}: 1·333·48000프레임씩 끊어도 renderMusic과 비트 같음`, () => {
    const m = { ...musicExample(ex.id, id), bars: 2 }
    const whole = renderMusic(m, { sampleRate: 48000 })
    for (const chunk of [1, 333, 48000]) {
      const job = startMusicRender(m, { sampleRate: 48000 })
      let steps = 0
      while (!job.step(chunk)) { steps++; expect(job.done).toBeLessThanOrEqual(job.total) }
      const r = job.finish()
      expect(steps).toBeGreaterThan(0)
      expect(same(r.L, whole.L) && same(r.R, whole.R), `${chunk}`).toBe(true)
      expect(r.applied).toEqual(whole.applied); expect(r.stats).toEqual(whole.stats); expect(r.plan).toEqual(whole.plan)
    }
  })
  it('스템: 들리는 트랙마다 그 트랙만 솔로 · 뮤트한 트랙은 스템 없음', () => {
    const m = musicExample(MUSIC_EXAMPLES[0]!.id, id)
    const muted = { ...m, tracks: m.tracks.map((t, i) => (i === 0 ? { ...t, mute: true } : t)) }
    expect(audibleTracks(muted)).toEqual(m.tracks.slice(1).map((t) => t.id))
    const s = stemMusic(muted, m.tracks[1]!.id)
    expect(audibleTracks(s)).toEqual([m.tracks[1]!.id])
    const a = renderMusic({ ...s, bars: 1 }, { sampleRate: 48000 }), all = renderMusic({ ...muted, bars: 1 }, { sampleRate: 48000 })
    expect(a.rms).toBeGreaterThan(0); expect(a.rms).toBeLessThan(all.rms + 1e-9)
  })
})
