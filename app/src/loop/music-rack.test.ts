/** MUSIC-RACK 첫 경로(GRID-01 · INT-01 일부): 스텝 노트 → 랙 케이블 → 실제 PCM. 케이블을 바꾸면 소리가 바뀌고, 같은 작품은 같은 소리 */
import { describe, expect, it } from 'vitest'
import { emptyMusic, musicProblems, type MusicSection } from '../model/music.ts'
import { addTrack, toggleStep } from '../model/music-edit.ts'
import { connectRack, defaultRack, disconnectRack, setCableMods, type MusicRack } from '../model/music-rack.ts'
import { renderMusic } from './music-render.ts'

let n = 0
const id = (p: string) => `${p}-${++n}`
function withRack(steps: number[], f?: (r: MusicRack) => MusicRack): MusicSection {
  let m = emptyMusic(3)
  const r0 = addTrack(m, 'bass', id); m = r0.music
  const t = m.tracks[0]!
  for (const s of steps) m = toggleStep(m, t.id, s)
  const rack = f ? f(defaultRack(id)) : defaultRack(id)
  return { ...m, tracks: m.tracks.map((x) => ({ ...x, rack })) }
}
const rms = (a: Float32Array, from = 0, to = a.length) => { let s = 0; for (let i = from; i < to; i++) s += a[i]! * a[i]!; return Math.sqrt(s / Math.max(1, to - from)) }
const diff = (a: Float32Array, b: Float32Array) => { let s = 0; for (let i = 0; i < a.length; i++) s += Math.abs(a[i]! - b[i]!); return s / a.length }

describe('MUSIC-RACK 기본 패치', () => {
  it('검사를 통과하고, 스텝 노트가 랙을 지나 실제 소리가 됨 · 노트 없는 칸은 조용', () => {
    const m = withRack([0, 8])
    expect(musicProblems(m)).toEqual([])
    const r = renderMusic(m, { sampleRate: 48000 })
    const step = 48000 * 0.125 // 120BPM 16분 = 0.125초
    expect(rms(r.L, 0, step)).toBeGreaterThan(0.01)
    expect(rms(r.L, step * 4, step * 7)).toBeLessThan(rms(r.L, 0, step) * 0.05)
    expect(r.applied.length).toBe(2)
    expect(r.applied.every((a) => a.actual === a.target)).toBe(true)
  })
  it('케이블을 바꾸면 소리가 바뀜(톱니 → 사인) · 케이블을 빼면 소리 없음 · 같은 작품은 같은 PCM', () => {
    const a = withRack([0])
    const ra = renderMusic(a, { sampleRate: 48000 }), ra2 = renderMusic(a, { sampleRate: 48000 })
    expect(diff(ra.L, ra2.L)).toBe(0)
    const rack = a.tracks[0]!.rack!
    const saw = rack.cables.find((c) => c.from.p === 'saw')!
    const ton = rack.modules.find((m) => m.type === 'ton')!, svf = rack.modules.find((m) => m.type === 'svf')!
    const swapped = connectRack(disconnectRack(rack, saw.id), { m: ton.id, p: 'sine' }, { m: svf.id, p: 'in' }, id)
    expect(swapped.ok).toBe(true)
    const b = { ...a, tracks: a.tracks.map((t) => ({ ...t, rack: swapped.ok ? swapped.rack : rack })) }
    const rb = renderMusic(b, { sampleRate: 48000 })
    expect(diff(ra.L, rb.L)).toBeGreaterThan(0.001)
    const out = rack.cables.find((c) => c.to.p === 'in' && rack.modules.find((m) => m.id === c.to.m)?.type === 'out')!
    const c = { ...a, tracks: a.tracks.map((t) => ({ ...t, rack: disconnectRack(rack, out.id) })) }
    expect(rms(renderMusic(c, { sampleRate: 48000 }).L)).toBe(0)
  })
  it('chassis: 두 케이블이 한 입력에 들어오면 합산 · 케이블마다 감쇠가 따로', () => {
    const base = withRack([0])
    const rack = base.tracks[0]!.rack!
    const ton = rack.modules.find((m) => m.type === 'ton')!, svf = rack.modules.find((m) => m.type === 'svf')!
    const two = connectRack(rack, { m: ton.id, p: 'sine' }, { m: svf.id, p: 'in' }, id)
    if (!two.ok) throw new Error(two.why)
    const sine = two.rack.cables.find((c) => c.id === two.id)!
    const mk = (r: MusicRack) => ({ ...base, tracks: base.tracks.map((t) => ({ ...t, rack: r })) })
    const sum = renderMusic(mk(two.rack), { sampleRate: 48000 }).L
    const muted = renderMusic(mk(setCableMods(two.rack, sine.id, { atten: 0 })), { sampleRate: 48000 }).L
    const only = renderMusic(base, { sampleRate: 48000 }).L
    expect(diff(muted, only)).toBeLessThan(1e-6) // 감쇠 0 = 그 케이블만 빠짐(다른 케이블은 그대로)
    expect(diff(sum, only)).toBeGreaterThan(0.001)
  })
  it('grid: 입력 하나에 케이블 하나(새 케이블이 옛 것을 바꿈) · 지연 없는 되먹임 거절', () => {
    const rack = { ...defaultRack(id, 'grid') }
    const ton = rack.modules.find((m) => m.type === 'ton')!, svf = rack.modules.find((m) => m.type === 'svf')!, van = rack.modules.find((m) => m.type === 'vanne')!
    const r1 = connectRack(rack, { m: ton.id, p: 'sine' }, { m: svf.id, p: 'in' }, id)
    expect(r1.ok && r1.replaced).toBeTruthy()
    if (r1.ok) expect(r1.rack.cables.filter((c) => c.to.m === svf.id && c.to.p === 'in')).toHaveLength(1)
    const loop = connectRack(rack, { m: van.id, p: 'out1' }, { m: ton.id, p: 'p2' }, id)
    expect(loop.ok).toBe(false)
    const ch = connectRack(defaultRack(id), { m: van.id, p: 'out1' }, { m: ton.id, p: 'p2' }, id) // chassis는 되먹임 허용(한 구간 늦게)
    void ch
  })
})
