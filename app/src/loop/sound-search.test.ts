// CLAP-SLOT-01 특징 검색(CLAP 아님) — 잰 특징이 맞는지 · 글 → 조건 규칙 · 순위. 등급: unit(만든 소리로 실제 측정)
import { describe, expect, it } from 'vitest'
import { CLAP_BRIDGE, featureEngine, parseSoundQuery, searchSounds, soundFeatures, type SoundItem } from './sound-search.ts'

const SR = 16000
const tone = (hz: number, sec: number, amp = 0.5, harmonics = 1) => { const x = new Float32Array(Math.round(SR * sec)); for (let i = 0; i < x.length; i++) for (let h = 1; h <= harmonics; h++) x[i]! += (amp / h) * Math.sin((2 * Math.PI * hz * h * i) / SR); return x }
const noise = (sec: number, amp = 0.3, seed = 7) => { let s = seed; const x = new Float32Array(Math.round(SR * sec)); for (let i = 0; i < x.length; i++) { s = (s * 1103515245 + 12345) >>> 0; x[i] = amp * (s / 2 ** 32 * 2 - 1) } return x }
const clicks = (perSec: number, sec: number) => { const x = new Float32Array(Math.round(SR * sec)), gap = Math.round(SR / perSec); for (let i = 0; i < x.length; i += gap) for (let j = 0; j < 160 && i + j < x.length; j++) x[i + j] = 0.6 * Math.exp(-j / 30) * Math.sin(j); return x }
const pad = (x: Float32Array, sec: number) => { const y = new Float32Array(Math.round(SR * sec)); y.set(x.subarray(0, Math.min(x.length, y.length))); return y }

describe('잰 특징이 실제 소리와 맞음', () => {
  it('음높이·밝기·잡음·음량·길이·리듬', () => {
    const lo = soundFeatures(tone(110, 1), SR), hi = soundFeatures(tone(880, 1), SR), buzz = soundFeatures(tone(220, 1, 0.5, 12), SR), nz = soundFeatures(noise(1), SR)
    expect(lo.pitch).toBeGreaterThan(100); expect(lo.pitch).toBeLessThan(120)
    expect(hi.pitch).toBeGreaterThan(850); expect(hi.pitch).toBeLessThan(910)
    expect(buzz.brightness).toBeGreaterThan(lo.brightness * 2)
    expect(nz.noisiness).toBeGreaterThan(hi.noisiness * 3)
    expect(soundFeatures(tone(440, 1, 0.05), SR).loudness).toBeLessThan(hi.loudness - 15)
    expect(soundFeatures(pad(tone(440, 0.2), 1), SR).length).toBeLessThan(0.35)
    expect(soundFeatures(clicks(8, 2), SR).rhythm).toBeGreaterThan(soundFeatures(clicks(2, 2), SR).rhythm * 2.5)
    expect(soundFeatures(new Float32Array(SR), SR)).toMatchObject({ loudness: -120, brightness: 0, pitch: 0 })
  })
})

describe('글 → 조건(규칙 표) · 못 알아들은 말은 돌려줌', () => {
  it('한국어·영어 · "아주"는 무게 2', () => {
    const q = parseSoundQuery('아주 밝고 짧은 소리')
    expect(q.terms).toEqual([{ feature: 'brightness', dir: 1, weight: 2, word: '밝고' }, { feature: 'length', dir: -1, weight: 1, word: '짧은' }])
    expect(parseSoundQuery('dark slow bass').terms.map((t) => [t.feature, t.dir])).toEqual([['brightness', -1], ['rhythm', -1], ['pitch', -1]])
    expect(parseSoundQuery('보라색 소리').unknown).toEqual(['보라색'])
  })
})

describe('순위 — 특징 검색 · CLAP 아님(표시)', () => {
  const items: SoundItem[] = [
    { id: 'kick', label: '낮고 짧은', source: 'sample', features: soundFeatures(pad(tone(60, 0.15, 0.8), 1), SR) },
    { id: 'lead', label: '밝고 긴', source: 'sample', features: soundFeatures(tone(880, 1, 0.5, 8), SR) },
    { id: 'hat', label: '잡음 짧은', source: 'sample', features: soundFeatures(pad(noise(0.08, 0.5), 1), SR) },
    { id: 'pad', label: '어둡고 긴', source: 'sample', features: soundFeatures(tone(150, 1, 0.3), SR) },
  ]
  it('질의마다 맞는 것이 1등 · 이유가 붙음 · 엔진 이름이 정직', () => {
    expect(searchSounds(items, '낮은 음 짧은').hits[0]!.id).toBe('kick')
    expect(searchSounds(items, '밝고 긴').hits[0]!.id).toBe('lead')
    expect(searchSounds(items, '잡음 noisy').hits[0]!.id).toBe('hat')
    expect(searchSounds(items, 'dark long').hits[0]!.id).toBe('pad')
    const r = searchSounds(items, '밝고 긴')
    expect(r.engine).toBe('특징 검색 · CLAP 아님'); expect(r.real).toBe('features')
    expect(r.hits[0]!.reasons.join(' ')).toMatch(/밝기 높은 쪽 \d+%/)
    expect(featureEngine.search(items, '').note).toMatch(/알아들은 말이 없어요/)
    expect(CLAP_BRIDGE.status).toBe('not-installed')
  })
})
