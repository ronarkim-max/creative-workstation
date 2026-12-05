/**
 * ARRANGE-01 계획: 편곡한 트랙(track.arr)의 클립들 → 계획기 이벤트. music-plan.ts planRange가 부름 — 실시간 재생·WAV·시퀀서 출력이 같은 함수라 셋이 같다.
 * 클립마다: 내용을 끼운 트랙 모양(model/music-arrange clipTrack)을 **패턴 시간**(local = 틱 − start + from)에서 기존 패턴 계획(patternRange)으로 그린 뒤 시간줄로 옮김.
 *  - 창 소속은 패턴 시간에서도 '가장 이른 틱' 그대로(클립 시작보다 앞당겨진 첫 타격은 그 클립에서 건너뜀).
 *  - 클립 끝을 넘는 음·락은 끝에서 끊음(끄기·풀기를 끝 틱으로 · 끝 뒤의 켜기는 버림).
 *  - 되풀이를 끈 클립은 내용 한 바퀴 뒤 조용함. 자른 뒤쪽 조각(from > 0)은 자른 자리를 덮는 지속음·락을 클립 시작에서 다시 냄(재생 시작 복원과 같은 길).
 *  - 음·락 주인 글에 '#클립ID'를 붙임(같은 내용을 쓰는 두 클립의 음이 섞이지 않게) · 회차는 클립 안에서 0부터.
 */
import type { MusicSection, MusicTrack } from '../model/music.ts'
import { clipEnd, clipTrack, contentTicks } from '../model/music-arrange.ts'
import type { PlanEvent, PlanOptions } from './music-plan.ts'

type PatternRange = (music: MusicSection, t: MusicTrack, from: number, to: number, opts: PlanOptions) => PlanEvent[]

export function arrRange(music: MusicSection, t: MusicTrack, from: number, to: number, opts: PlanOptions, pattern: PatternRange): PlanEvent[] {
  const out: PlanEvent[] = []
  for (const c of t.arr ?? []) {
    const end = clipEnd(c)
    if (end <= from || c.start >= to) continue
    const cut = c.from ?? 0, shift = c.start - cut
    const lo = Math.max(from, c.start) - shift
    let hi = Math.min(to, end) - shift
    const localEnd = c.loop ? end - shift : Math.min(end - shift, contentTicks(t, c))
    hi = Math.min(hi, localEnd)
    if (hi <= lo) continue
    const vt = clipTrack(t, c)
    if (vt.length < 1) continue
    // 복원 지점(패턴 시간): 재생 시작이 이 클립 안이면 그 자리 · 자른 뒤쪽 조각의 시작이 이 창 안이면 자른 자리
    let restoreAt: number | undefined
    if (opts.restoreAt !== undefined && opts.restoreAt > c.start && opts.restoreAt < end) restoreAt = opts.restoreAt - shift
    else if (cut > 0 && from <= c.start && c.start < to) restoreAt = cut
    const evs = pattern(music, vt, lo, hi, { ...(opts.fill ? { fill: opts.fill } : {}), ...(restoreAt !== undefined && restoreAt >= lo && restoreAt < hi ? { restoreAt } : {}) })
    const dropped = new Set<string>()
    for (const e of evs) if (e.kind === 'on' && e.tick >= localEnd && e.note) dropped.add(e.note)
    for (const e of evs) {
      if (e.note && dropped.has(e.note)) continue
      if (e.kind === 'lock' && e.tick >= localEnd) continue
      const tick = (e.kind === 'off' || e.kind === 'unlock' ? Math.min(e.tick, localEnd) : e.tick) + shift
      out.push({ ...e, tick, clip: c.id, ...(e.note ? { note: `${e.note}#${c.id}` } : {}), ...(e.owner ? { owner: `${e.owner}#${c.id}` } : {}) })
    }
  }
  return out
}
