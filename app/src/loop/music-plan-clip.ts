/**
 * SEQ-TYPES-01 계획: MIDI 클립 트랙의 음과 CV 레인(앱 안 모듈 값)을 계획기 이벤트로. music-plan.ts planRange가 부름 —
 * 실시간 재생(소리 스레드의 music-player)과 WAV 내보내기가 같은 함수를 쓰므로 둘의 음·값이 같다.
 * 클립: length 틱마다 되풀이, 회차 r의 음 = r·length + note.tick. 창 소속 = 음 켬 틱. 음표 효과 체인(옮기기·스케일·화음·아르페지오 …)도 같이 거침.
 * 레인(param이 있을 때만): LANE_RES 틱마다 값을 읽어 바뀐 곳에서만 'lock'(주인 = 트랙/레인) — 풀기(unlock)는 내지 않음(마지막 값이 남음).
 * ASSUMPTION(SEQ-LANE-HOLD): 레인이 값을 쥔 뒤 재생을 멈추면 그 모듈 값은 마지막 레인 값에 남는다(다시 재생하면 레인이 다시 씀). 작품 값은 바뀌지 않음.
 */
import { MUSIC_PPQ, type MusicSection, type MusicTrack, type Step } from '../model/music.ts'
import { laneValueAt, type CvLane } from '../model/music-seqtypes.ts'
import type { PlanEvent, PlanOptions } from './music-plan.ts'

/** 레인 값을 읽는 간격(1/64음표) */
export const LANE_RES = MUSIC_PPQ / 16

type NoteFx = (music: MusicSection, t: MusicTrack, s: Step, a: number, cycle: number, notes: { on: number; off: number; pitch: number; vel: number; id: string; hit: number }[]) => { on: number; off: number; pitch: number; vel: number; id: string; hit: number }[]

function noteEvents(music: MusicSection, t: MusicTrack, r: number, fx: NoteFx, stepDur: number): PlanEvent[] {
  const c = t.clip!, out: PlanEvent[] = []
  for (const n of c.notes) {
    const on = r * c.length + n.tick
    const s: Step = { id: n.id, state: 'on' }
    const raw = [{ on, off: on + n.dur, pitch: n.pitch, vel: n.vel / 127, id: `${t.id}/${n.id}/${r}`, hit: 0 }]
    for (const x of fx(music, t, s, Math.floor(on / stepDur), r, raw)) {
      out.push({ tick: x.on, kind: 'on', track: t.id, note: x.id, pitch: x.pitch, vel: Math.max(0, Math.min(1, x.vel)), step: n.id, cycle: r, hit: 0 })
      out.push({ tick: Math.max(x.on + 1, x.off), kind: 'off', track: t.id, note: x.id, pitch: x.pitch, step: n.id, cycle: r, hit: 0 })
    }
  }
  return out
}

/** 클립 트랙의 창 [from, to) 이벤트 — 켬 틱이 창 안인 음 + (restoreAt) 시작점을 덮는 음은 시작점에서 다시 */
export function clipRange(music: MusicSection, t: MusicTrack, from: number, to: number, opts: PlanOptions, fx: NoteFx, stepDur: number): PlanEvent[] {
  const c = t.clip
  if (!c || !c.notes.length) return []
  const out: PlanEvent[] = []
  // 음표 효과(반복·아르페지오)가 음을 뒤로 늘릴 수 있으니 창 소속은 '처음 켬'으로: 켬이 창 안인 원음의 모든 결과
  const r0 = Math.max(0, Math.floor(from / c.length) - 1), r1 = Math.floor((to - 1) / c.length)
  for (let r = r0; r <= r1; r++) {
    for (const n of c.notes) {
      const on = r * c.length + n.tick
      if (on < from || on >= to) continue
      const one = { ...t, clip: { ...c, notes: [n] } }
      out.push(...noteEvents(music, one, r, fx, stepDur))
    }
  }
  if (opts.restoreAt !== undefined && from <= opts.restoreAt && opts.restoreAt < to) {
    const at = opts.restoreAt
    const longest = Math.max(...c.notes.map((n) => n.dur))
    const ra = Math.max(0, Math.floor((at - longest) / c.length) - 1), rb = Math.floor(at / c.length)
    for (let r = ra; r <= rb; r++) {
      const evs = noteEvents(music, t, r, fx, stepDur)
      const ons = new Map(evs.filter((e) => e.kind === 'on').map((e) => [e.note!, e]))
      for (const off of evs.filter((e) => e.kind === 'off')) {
        const on = ons.get(off.note!)
        if (on && on.tick < at && off.tick > at) out.push({ ...on, tick: at, restored: true, note: `${on.note}@${at}` }, { ...off, note: `${on.note}@${at}` })
      }
    }
  }
  return out
}

/** 레인 하나의 창 [from, to) lock 이벤트(값이 바뀐 격자점 + restoreAt엔 그 값) */
export function laneRange(t: MusicTrack, l: CvLane, from: number, to: number, opts: PlanOptions): PlanEvent[] {
  const p = l.param
  if (!p || !l.points.length) return []
  const out: PlanEvent[] = [], owner = `${t.id}/lane/${l.id}`
  const val = (tick: number) => p.min + (p.max - p.min) * laneValueAt(l, tick)
  const ev = (tick: number, value: number, restored?: boolean): PlanEvent => ({ tick, kind: 'lock', track: t.id, module: p.module, param: p.param, value, owner, step: l.id, cycle: Math.floor(tick / l.length), hit: 0, ...(restored ? { restored } : {}) })
  const g0 = Math.ceil(from / LANE_RES) * LANE_RES
  for (let g = g0; g < to; g += LANE_RES) {
    const v = val(g)
    if (g === 0 || g === opts.restoreAt || Math.abs(v - val(g - LANE_RES)) > 1e-9) out.push(ev(g, v, g === opts.restoreAt && g !== 0 ? true : undefined))
  }
  if (opts.restoreAt !== undefined && from <= opts.restoreAt && opts.restoreAt < to && opts.restoreAt % LANE_RES !== 0) out.push(ev(opts.restoreAt, val(opts.restoreAt), true))
  return out
}
