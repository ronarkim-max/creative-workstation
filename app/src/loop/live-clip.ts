/**
 * PD-08A A2: 지금 작품의 실제 출력(결과 바퀴와 같은 계산 SimLive.step)을 Ableton Live의 MIDI 클립 노트로.
 * 무엇을 듣나(고름): 3D 표면 출렁임 · 소리 변조 지수 · 입자 정렬도 · 발진기 질서도.
 * ASSUMPTION(대응 규칙 — 바꿀 수 있게 하는 건 다음 조각): 16분음표마다 그 순간 값을 이 구간의 최소~최대로 0..1로 펴서
 * 단조 5음 음계(C3부터 2옥타브)에 놓고, 같은 음이 이어지면 한 음으로 길게, 세기 = 값의 높이(60~120).
 * 정직: 작품 시계와 Live 박자는 bpm으로만 맞춤(Link 아님 — A5). 바깥 입력(센서)은 0으로 돌림.
 */
import type { Project } from '../model/types.ts'
import { SimLive } from './sim-live.ts'
import { fmVoices } from './fm.ts'
import { plugFactor } from './fragment.ts'
import { resultFormIds } from './form3d.ts'
import { resultSimIds } from './particles.ts'
import { oscIds } from './oscillators.ts'

export type ClipSource = 'form' | 'sound' | 'particles' | 'osc'
export const CLIP_SOURCES: { id: ClipSource; label: string }[] = [
  { id: 'form', label: '3D 표면 출렁임' }, { id: 'sound', label: '소리 변조 지수' }, { id: 'particles', label: '입자 정렬도' }, { id: 'osc', label: '발진기 질서도' },
]
const SCALE = [0, 3, 5, 7, 10] // 단조 5음
export interface LiveNote { pitch: number; start: number; duration: number; velocity: number }

/** 작품을 bars마디(4/4) 동안 돌려 16분음표마다 고른 출력을 읽음 — 없는 출력이면 null */
export function sampleWork(p: Project, source: ClipSource, bars: number, bpm: number): number[] | null {
  const stepSec = 60 / bpm / 4
  return sampleAt(p, source, Array.from({ length: bars * 16 }, (_, i) => i * stepSec))
}
/** PD-08A S1: 정해 둔 시각들(초, 오름차순)에서 고른 출력을 읽음(결과 바퀴와 같은 SimLive.step) — 없는 출력이면 null */
export function sampleAt(p: Project, source: ClipSource, times: readonly number[]): number[] | null {
  const steps = times.length, dt = 1 / 30, book = new SimLive(), out: number[] = []
  const pick = (live: Map<string, number>, t: number): number | null => {
    if (source === 'form') { const id = resultFormIds(p)[0]; return id ? live.get(id) ?? 0 : null }
    if (source === 'particles') { const id = resultSimIds(p)[0]; return id ? live.get(id) ?? 0 : null }
    if (source === 'osc') { const id = oscIds(p)[0]; return id ? live.get(`${id}:order`) ?? 0 : null }
    const v = [...fmVoices(p, t, (id) => plugFactor(p, id, t), undefined, live).voices.values()][0]; return v ? v.index : null
  }
  let t = 0
  for (let k = 0; out.length < steps && k < 100000; k++) {
    t += dt
    const live = book.step(p, t, dt)
    while (out.length < steps && t >= times[out.length]!) { const v = pick(live, t); if (v === null) return null; out.push(Number.isFinite(v) ? v : 0) }
  }
  return out
}

export function notesFrom(values: readonly number[]): LiveNote[] {
  if (!values.length) return []
  const lo = Math.min(...values), hi = Math.max(...values), span = hi - lo || 1, notes: LiveNote[] = []
  const pitchOf = (v: number) => { const k = Math.round(((v - lo) / span) * (SCALE.length * 2 - 1)); return 48 + 12 * Math.floor(k / SCALE.length) + SCALE[k % SCALE.length]! }
  values.forEach((v, i) => {
    const pitch = pitchOf(v), prev = notes[notes.length - 1]
    if (prev && prev.pitch === pitch && Math.abs(prev.start + prev.duration - i * 0.25) < 1e-9) prev.duration += 0.25
    else notes.push({ pitch, start: i * 0.25, duration: 0.25, velocity: Math.round(60 + 60 * ((v - lo) / span)) })
  })
  return notes
}

/** Live 세트 구조에서: MIDI 트랙과 그 트랙의 가장 앞 빈 클립 칸(구조에 클립이 있는 칸은 건너뜀, 8칸 안) */
export function emptyMidiSlots(ops: readonly { path: string; type: string; family: string; name: string }[]): { track: string; name: string; slot: string }[] {
  return emptySlots(ops, 'midi')
}
/** 그 종류(midi·audio) 트랙의 가장 앞 빈 칸 */
export function emptySlots(ops: readonly { path: string; type: string; family: string; name: string }[], type: 'midi' | 'audio'): { track: string; name: string; slot: string }[] {
  return ops.filter((o) => o.family === 'TRACK' && o.type === type).flatMap((t) => {
    for (let s = 0; s < 8; s++) if (!ops.some((o) => o.path === `${t.path}/c${s}`)) return [{ track: t.path, name: t.name, slot: `${t.path}/c${s}` }]
    return []
  })
}
