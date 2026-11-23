/**
 * 음악 예시 작품(MUSIC-V1 · 카탈로그 5절 4: 네 조합의 신호·소리가 바뀌는 핵심 동작을 시험하는 샘플). 모두 앱 생성음·우리 합성만 씀(상용 프리셋·샘플 없음).
 * 사람이 같은 조작(트랙 추가·스텝·모듈 넣기)으로 똑같이 만들 수 있다 — 여기 함수는 그 조작을 순서대로 부를 뿐.
 */
import { addTrack, insertModule, paintSteps, setLock, setModuleFields, setModuleParam, setStepFields, templateMusic, updateTrack, type NewId } from './music-edit.ts'
import { emptyMusic, type MusicSection } from './music.ts'

export const MUSIC_EXAMPLES = [
  { id: 'basic', label: '기본: 킥·햇·FM 베이스' },
  { id: 'drums-fm', label: '원샷 드럼 + FM 베이스' },
  { id: 'poly-filter', label: '폴리 화음 + 필터/LFO' },
  { id: 'slice-lock', label: '슬라이스 + 스텝 락' },
  { id: 'perc-send', label: 'FM 퍼커션 + 딜레이/리버브 센드' },
] as const
export type MusicExampleId = (typeof MUSIC_EXAMPLES)[number]['id']

export function musicExample(which: MusicExampleId, newId: NewId): MusicSection {
  let m = emptyMusic(1)
  const track = (preset: Parameters<typeof addTrack>[1], name?: string) => { const r = addTrack(m, preset, newId, name); m = r.music; return r.trackId }
  const mod = (t: string | 'ret', type: string, params: Record<string, number> = {}) => { const r = insertModule(m, t, type, newId); m = r.music; for (const [k, v] of Object.entries(params)) m = setModuleParam(m, t, r.moduleId, k, v); return r.moduleId }
  const inst = (t: string) => m.tracks.find((x) => x.id === t)!.chain.find((c) => ['fm', 'sampler', 'osc', 'fmperc', 'supersaw'].includes(c.type))!.id
  switch (which) {
    case 'basic': return templateMusic(newId)
    case 'drums-fm': {
      const k = track('kick'), s = track('snare'), h = track('hat'), b = track('bass')
      m = paintSteps(m, k, [0, 3, 8, 11], 'on'); m = paintSteps(m, s, [4, 12], 'on'); m = setStepFields(m, s, [15], { state: 'on', velocity: 45 }) // 고스트
      m = paintSteps(m, h, [0, 2, 4, 6, 8, 10, 12, 14], 'on'); m = setStepFields(m, h, [2, 6, 10, 14], { velocity: 60, offset: 0.08 })
      m = setStepFields(m, b, [0], { state: 'on', pitches: [36] }); m = setStepFields(m, b, [3], { state: 'accent', pitches: [36] }); m = setStepFields(m, b, [7], { state: 'on', pitches: [43] }); m = setStepFields(m, b, [10], { state: 'on', pitches: [39] })
      m = updateTrack(m, b, { mix: { gain: -3, pan: 0, send: 0 } })
      return m
    }
    case 'poly-filter': {
      const c = track('chord', '패드'), f = m.tracks[0]!.chain.find((x) => x.type === 'filter')!.id
      m = setModuleParam(m, c, f, 'cutoff', 900); m = setModuleParam(m, c, f, 'q', 3)
      m = setStepFields(m, c, [0], { state: 'on', pitches: [48, 55, 60, 64], gate: 1, tie: true }); m = setStepFields(m, c, [1], { state: 'on', pitches: [55, 60, 64], gate: 1 })
      m = setStepFields(m, c, [8], { state: 'on', pitches: [45, 52, 57, 60], gate: 1 })
      const lfo = mod(c, 'lfo', { rate: 1, polar: 1 })
      m = setModuleFields(m, c, lfo, { targets: [{ module: f, param: 'cutoff', amount: 0.35 }] })
      return m
    }
    case 'slice-lock': {
      const sl = track('slice'), s = inst(sl)
      m = paintSteps(m, sl, [0, 2, 4, 6, 8, 10, 12, 14], 'on')
      m = setLock(m, sl, [2], s, 'slice', 2); m = setLock(m, sl, [4], s, 'slice', 1); m = setLock(m, sl, [6], s, 'slice', 3)
      m = setLock(m, sl, [10], s, 'reverse', 1); m = setLock(m, sl, [12], s, 'pitch', 7); m = setLock(m, sl, [14], s, 'slice', 3); m = setLock(m, sl, [14], s, 'reverse', 1)
      m = setStepFields(m, sl, [14], { ratchet: { n: 3, at: [0, 0.33, 0.66] } })
      const k = track('kick'); m = paintSteps(m, k, [0, 8], 'on')
      return m
    }
    case 'perc-send': {
      const p = track('perc', '메탈'), k = track('perc', 'FM 킥'), pi = inst(p), ki = inst(k)
      m = setModuleParam(m, k, ki, 'ratio', 0.5); m = setModuleParam(m, k, ki, 'drop', 30); m = setModuleParam(m, k, ki, 'ampDecay', 0.35); m = updateTrack(m, k, { pitch: 36 })
      m = setModuleParam(m, p, pi, 'ratio', 3.7); m = setModuleParam(m, p, pi, 'index', 7); m = setModuleParam(m, p, pi, 'ampDecay', 0.08); m = setModuleParam(m, p, pi, 'drop', 0); m = setModuleParam(m, p, pi, 'noise', 0.3); m = updateTrack(m, p, { pitch: 84 })
      m = paintSteps(m, k, [0, 6, 10], 'on'); m = paintSteps(m, p, [2, 5, 9, 13, 14], 'on'); m = setStepFields(m, p, [5, 13], { velocity: 50 })
      m = updateTrack(m, p, { mix: { gain: -4, pan: 0.2, send: 0.6 } }); m = updateTrack(m, k, { mix: { gain: 0, pan: 0, send: 0.15 } })
      mod('ret', 'delay', { mix: 1, rate: 7, feedback: 0.45, pingpong: 1 }); mod('ret', 'reverb', { mix: 1, decay: 2.2 })
      m = { ...m, ret: { ...m.ret, level: 0.6 } }
      return m
    }
  }
}
