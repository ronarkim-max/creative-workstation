/** RUE P1-io 시험 공통 틀(pd-io.test.ts · pd-io-rt.test.ts) */
import { addTrack } from '../src/model/music-edit.ts'
import { emptyMusic, type MusicSection, type MusicTrack } from '../src/model/music.ts'
import type { MusicPd } from '../src/model/music-pd.ts'

/** [r imp] → [vline~] → [dac~ 1 2]: 'imp 1'을 F에, 'imp 0'을 F+1에 → 표본 F 하나만 1 */
export const IMP = 'obj 10 10 r imp;\nobj 10 40 vline~;\nobj 10 70 dac~ 1 2;\nconnect 0 0 1 0;\nconnect 1 0 2 0;\nconnect 1 0 2 1;\n'
/** [adc~ 1 2] → [dac~ 1 2] 그대로 */
export const THRU = 'obj 10 10 adc~ 1 2;\nobj 10 40 dac~ 1 2;\nconnect 0 0 1 0;\nconnect 0 1 1 1;\n'
export type T = { id: string; pd: MusicPd; gain?: number; chain?: MusicTrack['chain'] }
/** 트랙들(차례 그대로) · 음량 0 dB(gain 지정 시 그 dB) · 마스터 리미터 끔 · 1마디(96000프레임 @ 48 kHz) */
export function song(ts: T[]): MusicSection {
  let m = emptyMusic(); let k = 0
  for (let i = 0; i < ts.length; i++) m = addTrack(m, 'bass', (p: string) => `${p}io${++k}`).music
  return { ...m, bpm: 120, bars: 1, master: { ...m.master, gain: 0, limiter: { on: false, ceiling: -1, release: 0.1 } },
    tracks: m.tracks.map((t, i) => ({ ...t, id: ts[i]!.id, chain: ts[i]!.chain ?? [], steps: t.steps.map((s) => ({ ...s, on: false })), mix: { ...t.mix, gain: ts[i]!.gain ?? 0, pan: 0, send: 0 }, pd: ts[i]!.pd })) }
}
