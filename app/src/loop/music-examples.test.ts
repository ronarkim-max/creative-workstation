/** 네 조합 예시(카탈로그 5절 4): 신호·소리가 바뀌는 핵심 동작 — 같은 엔진으로 그려 PCM·이벤트로 확인 */
import { describe, expect, it } from 'vitest'
import { MUSIC_EXAMPLES, musicExample } from '../model/music-examples.ts'
import { musicProblems, type MusicSection } from '../model/music.ts'
import { setBypass, setLock, updateTrack } from '../model/music-edit.ts'
import { renderMusic } from './music-render.ts'
import { tickToFrame } from './music-plan.ts'

let n = 0
const id = (p: string) => `${p}${++n}`
const rms = (x: Float32Array, a = 0, b = x.length) => { let s = 0; for (let i = a; i < b; i++) s += x[i]! * x[i]!; return Math.sqrt(s / Math.max(1, b - a)) }
const diff = (a: Float32Array, b: Float32Array, from: number, to: number) => { let s = 0; for (let i = from; i < to; i++) s += Math.abs(a[i]! - b[i]!); return s / (to - from) }
const tr = (m: MusicSection, name: string) => m.tracks.find((t) => t.name === name)!

describe('음악 예시', () => {
  it('다섯 예시 모두 검사 통과 · 소리 남 · 놓침 0 · 넘친 샘플 적음 · 두 번 그려도 같음', { timeout: 60_000 }, () => {
    for (const ex of MUSIC_EXAMPLES) {
      const m = musicExample(ex.id, id)
      expect(musicProblems(m), ex.id).toEqual([])
      const r = renderMusic(m, { tail: 1 })
      expect(r.stats.missed, ex.id).toBe(0); expect(r.rms, ex.id).toBeGreaterThan(0.01); expect(r.L.every(Number.isFinite)).toBe(true)
      expect(r.stats.clipped / r.frames, ex.id).toBeLessThan(0.01)
      expect(renderMusic(m, { tail: 1 }).L).toEqual(r.L)
    }
  })
  it('원샷 드럼 + FM 베이스: 베이스를 뮤트하면 그 몫만 빠짐(킥 타격 위치는 그대로)', () => {
    const m = musicExample('drums-fm', id), b = tr(m, 'FM 베이스')
    const all = renderMusic(m), noBass = renderMusic(updateTrack(m, b.id, { mute: true }))
    expect(diff(all.L, noBass.L, 0, all.frames)).toBeGreaterThan(0.005)
    expect(all.applied.filter((a) => a.note.startsWith(tr(m, '킥').id)).map((a) => a.actual)).toEqual(noBass.applied.filter((a) => a.note.startsWith(tr(m, '킥').id)).map((a) => a.actual))
  })
  it('폴리 화음 + 필터/LFO: LFO를 바이패스하면 소리가 달라짐 · 화음 이음은 공통음을 다시 치지 않음', () => {
    const m = musicExample('poly-filter', id), c = tr(m, '패드'), lfo = c.chain.find((x) => x.type === 'lfo')!
    const on = renderMusic(m), off = renderMusic(setBypass(m, c.id, lfo.id, true))
    expect(diff(on.L, off.L, 0, on.frames)).toBeGreaterThan(0.002)
    const second = on.plan.filter((e) => e.kind === 'on' && e.tick === 960).map((e) => e.pitch)
    expect(second).toEqual([]) // 55·60·64 모두 앞 셀에서 이어짐
  })
  it('슬라이스 + 스텝 락: 락을 빼면 그 셀 소리만 바뀜', () => {
    const m = musicExample('slice-lock', id), sl = tr(m, '슬라이스'), s = sl.chain[0]!
    const a = renderMusic(m), b = renderMusic(setLock(m, sl.id, [2], s.id, 'slice', null))
    const c2 = tickToFrame(960 * 2, 120, 48000), c3 = tickToFrame(960 * 3, 120, 48000), c0 = tickToFrame(960 * 1, 120, 48000)
    expect(diff(a.L, b.L, c2, c3)).toBeGreaterThan(0.001)
    expect(diff(a.L, b.L, 0, c0)).toBe(0)
  })
  it('FM 퍼커션 + 딜레이/리버브 센드: 센드를 0으로 하면 꼬리가 줄어듦 · 리턴은 인스턴스 하나', () => {
    const m = musicExample('perc-send', id)
    expect(m.ret.chain.map((x) => x.type)).toEqual(['delay', 'reverb'])
    const dry = m.tracks.reduce((x, t) => updateTrack(x, t.id, { mix: { ...t.mix, send: 0 } }), m)
    const wet = renderMusic(m, { tail: 2 }), d = renderMusic(dry, { tail: 2 })
    const end = wet.frames - 2 * 48000 // 루프 끝(꼬리 시작)
    const ret = wet.L.map((x, i) => x - d.L[i]!) // 리턴(딜레이·리버브) 몫
    expect(rms(ret, end + 12000, end + 36000)).toBeGreaterThan(0.002) // 루프가 끝난 뒤에도 꼬리
    expect(rms(ret, end + 12000, end + 36000)).toBeGreaterThan(rms(ret, wet.frames - 12000) * 2) // 줄어듦
  })
})
