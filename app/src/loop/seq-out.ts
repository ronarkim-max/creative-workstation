/**
 * 시퀀서 출력(SEQ-OUT-01 · 사용자 11-19 22:16 "우리가 만든 시퀀서가 … 블렌더라던가 퓨어 데이터라던가 맥스라던가 터치 디자이너라던가 이런 거랑 다 연결이 되게").
 * 트랙의 음(켬/끔)·게이트·음높이·세기와 CV 레인 값을 '시퀀서 출력' 하나로 모아 받는 앱별 메시지로 만든다. 소리 스레드 밖(화면)에서만 돈다.
 * 음은 계획기(planRange — 소리·WAV와 **같은 함수**)에서 오므로 앱으로 가는 음과 들리는 음이 같다. 레인 값도 같은 laneValueAt.
 * 시각: 메시지마다 그 사건의 틱(tick)을 단다. 바깥 앱은 받는 시각을 확인하지 못함(UDP · '정확도 모름' — 기존 공통 시간축 규칙 그대로).
 * 앱별 값: TD·Max·Pd = 받는 쪽 범위로 바꾼 값(min..max) · Blender = 0..1(앱 안 Blender 잇기의 map이 범위를 바꿈).
 */
import { MUSIC_PPQ, type MusicSection } from '../model/music.ts'
import { laneValueAt, outAddress, outScale, outValueLabel, type OutApp, type SeqOut } from '../model/music-seqtypes.ts'
import { planRange, type PlanEvent } from './music-plan.ts'

export interface SeqMsg {
  app: OutApp
  out: string
  /** TD·Max = OSC 주소 · Pd = FUDI 머리(앞 / 없음) · Blender = 잇기 값 이름(seq:<id>) */
  address: string
  args: number[]
  /** 사건 틱(음 켬/끔이면 그 음의 틱 · 계속 값이면 읽은 틱) */
  tick: number
}

/** Pd FUDI 한 줄: `cw/seq/<name> 1 0.5;` + 줄바꿈 — 숫자는 유한 값만, 소수 6자리까지 */
export function fudiMessage(address: string, args: readonly number[]): string {
  if (!/^\/cw\/seq\/[a-z0-9_]{1,32}$/.test(address)) throw new TypeError('FUDI address must be /cw/seq/<name>')
  if (!args.length || args.length > 4 || !args.every((a) => Number.isFinite(a) && Math.abs(a) <= 1e6)) throw new RangeError('FUDI args: 1..4 finite numbers')
  const num = (x: number) => String(Math.round(x * 1e6) / 1e6)
  return `${address.slice(1)} ${args.map(num).join(' ')};\n`
}

const addressFor = (o: SeqOut): string => (o.app === 'blender' ? outValueLabel(o) : outAddress(o))

/** 재생 중 출력 계산기: advance(music, 지금 들리는 틱)를 자주 부르면 그사이 사건의 메시지를 돌려줌 */
export class SeqOutPlayer {
  private planned = 0
  private pending: PlanEvent[] = []
  private sounding = new Map<string, Map<string, { pitch: number; vel: number }>>()
  private lastOn = new Map<string, { pitch: number; vel: number }>()
  private sent = new Map<string, number>()
  private started = false
  private lastTick = 0
  /** 재생 시작(또는 위치를 옮김): 그 틱을 덮는 음은 그 틱에서 다시 켬(계획기 restoreAt) */
  reset(at = 0) { this.planned = Math.max(0, at); this.lastTick = Math.max(0, at); this.pending = []; this.sounding.clear(); this.lastOn.clear(); this.sent.clear(); this.started = false }
  /** 끌 때: 켜진 음마다 끔 메시지(note) · 게이트 0 — 바깥 앱에 음이 걸려 남지 않게 */
  release(music: MusicSection, tick: number): SeqMsg[] {
    const out: SeqMsg[] = []
    for (const o of (music.outs ?? []).filter((x) => x.on)) {
      const s = this.sounding.get(o.track)
      if (o.what === 'note' && s) for (const n of s.values()) out.push({ app: o.app, out: o.id, address: addressFor(o), args: [n.pitch, 0], tick })
      if (o.what === 'gate' && this.sent.get(o.id) === (o.app === 'blender' ? 1 : outScale(o, 1))) out.push({ app: o.app, out: o.id, address: addressFor(o), args: [o.app === 'blender' ? 0 : outScale(o, 0)], tick })
    }
    this.reset(tick)
    return out
  }
  advance(music: MusicSection, tick: number): SeqMsg[] {
    // STIME-01: 들리는 틱이 뒤로 감(되풀이 구간 처음으로 · 재생 중 옮기기) — 예전에는 지난 계획 끝까지 아무것도 안 나가고 켜진 음이 바깥 앱에 걸려 남았음.
    //   켜진 음을 끄고 그 틱부터 다시(재생기와 같은 규칙: 되풀이 처음을 덮는 음은 그 틱에서 다시 켬)
    if (this.started && tick < this.lastTick - 480) { // 480틱(1/8박) — 화면 시계 흔들림(수 ms)은 되감기로 보지 않음
      const off = this.release(music, tick); return [...off, ...this.advance(music, tick)] }
    this.lastTick = tick
    const outs = (music.outs ?? []).filter((o) => o.on)
    if (!outs.length) { this.planned = Math.max(this.planned, Math.floor(tick) + 1); return [] }
    const out: SeqMsg[] = []
    const upto = Math.floor(tick) + 1 // 창 [planned, upto) — 이 틱의 사건까지
    if (upto > this.planned) {
      const restoreAt = this.started ? undefined : this.planned
      this.pending.push(...planRange(music, this.planned, upto, restoreAt !== undefined && restoreAt > 0 ? { restoreAt } : {}).filter((e) => e.kind === 'on' || e.kind === 'off'))
      this.pending.sort((a, b) => a.tick - b.tick || (a.kind === 'off' ? -1 : 1) - (b.kind === 'off' ? -1 : 1))
      this.planned = upto
    }
    this.started = true
    const due: PlanEvent[] = []
    while (this.pending.length && this.pending[0]!.tick <= tick) due.push(this.pending.shift()!)
    for (const e of due) {
      let s = this.sounding.get(e.track)
      if (!s) { s = new Map(); this.sounding.set(e.track, s) }
      if (e.kind === 'on') { s.set(e.note!, { pitch: e.pitch!, vel: e.vel ?? 0 }); this.lastOn.set(e.track, { pitch: e.pitch!, vel: e.vel ?? 0 }) }
      else s.delete(e.note!)
      for (const o of outs) if (o.what === 'note' && o.track === e.track) out.push({ app: o.app, out: o.id, address: addressFor(o), args: e.kind === 'on' ? [e.pitch!, Math.round((e.vel ?? 0) * 127)] : [e.pitch!, 0], tick: e.tick })
    }
    for (const o of outs) {
      if (o.what === 'note') continue
      let u: number | null = null
      if (o.what === 'gate') u = (this.sounding.get(o.track)?.size ?? 0) > 0 ? 1 : 0
      else if (o.what === 'pitch') { const n = this.lastOn.get(o.track); u = n ? n.pitch / 127 : null }
      else if (o.what === 'vel') { const n = this.lastOn.get(o.track); u = n ? n.vel : null }
      else { const l = music.tracks.find((t) => t.id === o.track)?.lanes?.find((x) => x.id === o.lane); u = l ? laneValueAt(l, tick) : null }
      if (u === null) continue
      const v = o.app === 'blender' ? u : outScale(o, u)
      const prev = this.sent.get(o.id)
      if (prev !== undefined && Math.abs(prev - v) <= 1e-9) continue
      this.sent.set(o.id, v)
      const at = o.what === 'lane' ? tick : (due.filter((e) => e.track === o.track).at(-1)?.tick ?? tick)
      out.push({ app: o.app, out: o.id, address: addressFor(o), args: [v], tick: at })
    }
    return out
  }
}

/** 틱 → 초(템포 하나) — 메시지 시각 시험·표시용 */
export const tickSeconds = (tick: number, bpm: number): number => (tick * 60) / (MUSIC_PPQ * bpm)
