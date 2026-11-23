export interface LinkCue {
  tick: number
  mode: 'manual' | 'rule' | 'auto'
  value: number
  low: number
  high: number
  /** Bit n permits a new autonomous value on beat n of four. */
  beats: number
}
export interface LinkScore { cues: LinkCue[]; areaMix?: number; echo?: { delay: number; repeats: number; feedback: number } }
export const INITIAL_CUE: LinkCue = { tick: 0, mode: 'rule', value: 0.5, low: 0, high: 1, beats: 15 }
const unit = (n: number) => Number.isFinite(n) && n >= 0 && n <= 1
export function validScore(score: LinkScore) {
  if (!score || !Array.isArray(score.cues) || score.cues.length > 512) return false
  const valid = score.cues.every((c, i) => c && ['manual', 'rule', 'auto'].includes(c.mode) &&
    Number.isSafeInteger(c.tick) && c.tick >= 0 && (!i || c.tick > score.cues[i-1]!.tick) &&
    unit(c.value) && unit(c.low) && unit(c.high) && c.low <= c.high &&
    Number.isInteger(c.beats) && c.beats >= 1 && c.beats <= 15)
  const e = score.echo
  return valid && (score.areaMix === undefined || unit(score.areaMix)) && (e === undefined || !!e && Number.isFinite(e.delay) && e.delay >= 1/16 && e.delay <= 16 &&
    Number.isInteger(e.repeats) && e.repeats >= 1 && e.repeats <= 8 && unit(e.feedback))
}
export function cueAt(cues: LinkCue[], tick: number): LinkCue {
  let lo = 0, hi = cues.length
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2)
    if (cues[mid]!.tick <= tick) lo = mid + 1
    else hi = mid
  }
  return cues[lo-1] ?? INITIAL_CUE
}
export function putCue(score: LinkScore, cue: LinkCue): LinkScore {
  return { ...score, cues: [...score.cues.filter(c => c.tick !== cue.tick), cue].sort((a,b) => a.tick - b.tick) }
}
