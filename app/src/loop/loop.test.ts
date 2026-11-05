import { describe, expect, it } from 'vitest'
import { HESITATION_EDGE, seededRandom, windAt, windShape } from './signal.ts'
import { GAP_SECONDS, SAMPLE_INTERVAL, TraceRecorder, type TraceFrame } from './trace.ts'
import { autoName, downsample, measureTraits, recordFrames, recordFromWindow } from './capture.ts'
import {
  LIBRARY_KEY, MAX_ITEMS, addItem, emptyLibrary, folders, readLibrary, removeItem, renameItem, searchItems,
  setFolder, setTags, writeLibrary, type LibraryItem, type LibraryState,
} from './library.ts'

const frame = (t: number, wind = 1, speed = 1): TraceFrame => ({ t, wind, speed, phase: t, amount: 0.5, revision: 0 })

describe('signal', () => {
  it('is deterministic for the same seed, rate and time', () => {
    expect(windAt(3.21, 7, 0.5)).toBe(windAt(3.21, 7, 0.5))
    expect(seededRandom(9)()).toBe(seededRandom(9)())
    expect(windShape(1)).not.toEqual(windShape(2))
  })
  it('produces hesitations (deep dips) and normal gusts over a minute', () => {
    const vals = Array.from({ length: 1800 }, (_, i) => windAt(i / 30, 7, 0.5))
    expect(Math.min(...vals)).toBeLessThan(0.35)
    expect(Math.max(...vals)).toBeGreaterThan(1.1)
    expect(vals.every((v) => v > 0 && Number.isFinite(v))).toBe(true)
  })
  it('keeps the hesitation boundary continuous', () => {
    expect(HESITATION_EDGE).toBeLessThan(0)
    for (let t = 0; t < 60; t += 0.01) {
      const a = windAt(t, 7, 0.5), b = windAt(t + 0.0001, 7, 0.5)
      expect(Math.abs(a - b)).toBeLessThan(0.05)
    }
  })
})

describe('TraceRecorder', () => {
  it('keeps only the most recent capacity and skips over-dense frames', () => {
    const r = new TraceRecorder(2)
    for (let i = 0; i < 600; i++) r.push(frame(i / 120))
    expect(r.size).toBeLessThanOrEqual(r.capacity)
    const w = r.window(1)
    expect(w.frames.length).toBeGreaterThan(25)
    expect(w.frames.length).toBeLessThan(35)
    for (let i = 1; i < w.frames.length; i++) expect(w.frames[i]!.t - w.frames[i - 1]!.t).toBeGreaterThanOrEqual(SAMPLE_INTERVAL * 0.94)
  })
  it('ignores non-monotonic and non-finite frames', () => {
    const r = new TraceRecorder(5)
    r.push(frame(1)); r.push(frame(0.5)); r.push(frame(Number.NaN))
    expect(r.size).toBe(1)
  })
  it('reports truncated windows and gaps (recording loss is recorded)', () => {
    const r = new TraceRecorder(70)
    for (let t = 0; t < 3; t += SAMPLE_INTERVAL) r.push(frame(t))
    for (let t = 3 + GAP_SECONDS * 4; t < 5; t += SAMPLE_INTERVAL) r.push(frame(t))
    const w = r.window(10)
    expect(w.truncated).toBe(true)
    expect(w.gaps).toHaveLength(1)
    expect(r.window(1).truncated).toBe(false)
  })
  it('span = seconds of history held (0 when empty or one frame, capped by capacity)', () => {
    const r = new TraceRecorder(2)
    expect(r.span()).toBe(0)
    r.push(frame(0.5))
    expect(r.span()).toBe(0)
    for (let t = 0.5; t <= 1.5 + 1e-9; t += SAMPLE_INTERVAL) r.push(frame(t))
    expect(r.span()).toBeCloseTo(1, 1)
    for (let t = 1.5; t < 10; t += SAMPLE_INTERVAL) r.push(frame(t))
    expect(r.span()).toBeLessThanOrEqual(2 + SAMPLE_INTERVAL)
  })
  it('returns copies, not live buffer frames', () => {
    const r = new TraceRecorder(5)
    r.push(frame(1))
    r.window(5).frames[0]!.wind = 99
    expect(r.window(5).frames[0]!.wind).toBe(1)
  })
})

describe('capture', () => {
  it('counts each sustained dip as one hesitation and ignores brief flickers', () => {
    const fs: { t: number; wind: number; speed: number }[] = []
    for (let i = 0; i < 300; i++) {
      const t = i / 30
      const dip = (t > 2 && t < 2.6) || (t > 6 && t < 6.5)
      const flicker = t > 8 && t < 8.05
      fs.push({ t, wind: dip || flicker ? 0.1 : 1, speed: dip ? 0.1 : 1 })
    }
    const traits = measureTraits(fs)
    expect(traits.hesitations).toBe(2)
    expect(traits.irregularity).toBeGreaterThan(0)
    expect(measureTraits([]).hesitations).toBe(0)
  })
  it('names by motion and lets the shape be read', () => {
    const name = autoName({ hesitations: 3, meanSpeed: 1, irregularity: 0.5 }, 10, ['입자', '소리'], new Date(2026, 10, 3, 9, 5))
    expect(name).toBe('멈칫 3회 · 10초 · 입자+소리 · 09:05')
    expect(autoName({ hesitations: 0, meanSpeed: 1, irregularity: 0.01 }, 5, ['입자'], new Date(2026, 0, 1, 0, 0))).toContain('고른 흐름')
  })
  it('downsamples by averaging and keeps short series', () => {
    expect(downsample([1, 2, 3], 10)).toEqual([1, 2, 3])
    expect(downsample([0, 0, 2, 2], 2)).toEqual([0, 2])
    expect(downsample([], 4)).toEqual([])
  })
  it('round-trips frames through a record', () => {
    const r = new TraceRecorder(5)
    for (let t = 0; t < 2; t += SAMPLE_INTERVAL) r.push(frame(t, 0.5, 0.25))
    const rec = recordFromWindow(r.window(5), '{"p":1}', 3)
    expect(recordFrames(rec)).toHaveLength(rec.t.length)
    expect(rec.revision).toBe(3)
    expect(recordFrames(rec)[0]).toEqual({ t: 0, wind: 0.5, speed: 0.25 })
  })
})

const item = (id: string, createdAt = 1, name = id): LibraryItem => {
  const record = { t: [0, 0.1], wind: [1, 0.1], speed: [1, 0.1], gaps: [], truncated: false, projectJson: '{}', revision: 0 }
  return { id, kind: 'capture', name, nameEdited: false, folder: '', tags: [], createdAt, seconds: 1, media: ['입자'], traits: measureTraits(recordFrames(record)), preview: [1, 0.1], record }
}
const memory = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v) }, m } }

describe('library', () => {
  it('adds newest first, renames, tags, folders, searches and removes', () => {
    let s: LibraryState = emptyLibrary()
    for (const [id, at] of [['a', 1], ['b', 3], ['c', 2]] as const) { const n = addItem(s, item(id, at)); if ('error' in n) throw new Error(n.error); s = n }
    s = renameItem(s, 'a', '  바람 멈칫  ')
    s = setTags(s, 'a', ['거친', '거친', ' 리듬 ', ''])
    s = setFolder(s, 'c', '실험')
    expect(s.items.find((i) => i.id === 'a')).toMatchObject({ name: '바람 멈칫', nameEdited: true, tags: ['거친', '리듬'] })
    expect(searchItems(s, '').map((i) => i.id)).toEqual(['b', 'c', 'a'])
    expect(searchItems(s, '리듬').map((i) => i.id)).toEqual(['a'])
    expect(searchItems(s, '', '실험').map((i) => i.id)).toEqual(['c'])
    expect(folders(s)).toEqual(['실험'])
    expect(renameItem(s, 'a', '   ')).toBe(s)
    expect(removeItem(s, 'b').items.map((i) => i.id)).toEqual(['c', 'a'])
  })
  it('refuses to grow past the limit instead of silently dropping', () => {
    const s: LibraryState = { version: 1, items: Array.from({ length: MAX_ITEMS }, (_, i) => item(String(i))), externals: [] }
    expect(addItem(s, item('x'))).toHaveProperty('error')
  })
  it('persists, survives corrupt storage, and keeps only valid items', () => {
    const st = memory()
    let s = addItem(emptyLibrary(), item('a')) as LibraryState
    s = addItem(s, item('b')) as LibraryState
    expect(writeLibrary(st, s).ok).toBe(true)
    expect(readLibrary(st).items.map((i) => i.id)).toEqual(['b', 'a'])
    st.m.set(LIBRARY_KEY, '{not json')
    expect(readLibrary(st)).toEqual(emptyLibrary())
    st.m.set(LIBRARY_KEY, JSON.stringify({ version: 1, items: [item('ok'), { id: 'bad', kind: 'capture' }, { ...item('mismatch'), record: { ...item('m').record, t: [0] } }] }))
    expect(readLibrary(st).items.map((i) => i.id)).toEqual(['ok'])
    expect(readLibrary(null)).toEqual(emptyLibrary())
  })
  it('reports storage failure honestly', () => {
    const r = writeLibrary({ setItem: () => { throw new Error('quota') } }, emptyLibrary())
    expect(r.ok).toBe(false)
    expect(writeLibrary(null, emptyLibrary()).ok).toBe(false)
  })
})
