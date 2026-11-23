/**
 * 표준 MIDI 파일(SMF) 읽기·쓰기 — 외부 라이브러리 없이(SEQ-TYPES-01). 근거: MIDI 1.0 Detailed Specification의 Standard MIDI Files 1.0(MThd·MTrk·가변 길이 수·running status).
 * 쓰기: 형식 0, 트랙 하나, 분해능 = 우리 MUSIC_PPQ(3,840틱 — 16비트 안). 템포 메타(BPM) · 박자 4/4 · 음 켬/끔(채널 1) · 끝.
 * 읽기: 형식 0·1(모든 트랙 합침, 채널 무시 — 고른 채널만 필요하면 channel 인자), running status, 세기 0 켬 = 끔, 같은 음 겹침은 먼저 켠 것부터 끔(FIFO).
 *       분해능이 다르면 틱을 우리 PPQ로 비례 환산(반올림). SMPTE 분해능(음수)은 거절. 템포 바뀜은 틱에 영향 없음(첫 템포만 bpm으로 알려 줌).
 */
import { MUSIC_PPQ, TICKS_PER_BAR } from '../model/music.ts'
import { CLIP_MAX_LEN, CLIP_MAX_NOTES, CLIP_MIN_LEN, type ClipNote, type MidiClip } from '../model/music-seqtypes.ts'

const vlq = (n: number): number[] => {
  const out = [n & 0x7f]
  n >>>= 7
  while (n > 0) { out.unshift((n & 0x7f) | 0x80); n >>>= 7 }
  return out
}
const u32 = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]

/** 클립 → .mid 바이트(형식 0). 같은 틱 순서: 끔 → 켬(재발음이 이어 붙지 않게) */
export function writeMidi(clip: MidiClip, bpm = 120): Uint8Array {
  const evs: { tick: number; order: number; bytes: number[] }[] = []
  for (const n of clip.notes) {
    evs.push({ tick: n.tick, order: 1, bytes: [0x90, n.pitch & 127, Math.max(1, Math.min(127, n.vel))] })
    evs.push({ tick: n.tick + n.dur, order: 0, bytes: [0x80, n.pitch & 127, 0] })
  }
  evs.sort((a, b) => a.tick - b.tick || a.order - b.order || a.bytes[1]! - b.bytes[1]!)
  const usPerQ = Math.round(60_000_000 / bpm)
  const body: number[] = [0, 0xff, 0x51, 3, (usPerQ >> 16) & 255, (usPerQ >> 8) & 255, usPerQ & 255, 0, 0xff, 0x58, 4, 4, 2, 24, 8]
  let last = 0
  for (const e of evs) { body.push(...vlq(e.tick - last), ...e.bytes); last = e.tick }
  body.push(...vlq(Math.max(0, clip.length - last)), 0xff, 0x2f, 0)
  return new Uint8Array([0x4d, 0x54, 0x68, 0x64, ...u32(6), 0, 0, 0, 1, (MUSIC_PPQ >> 8) & 255, MUSIC_PPQ & 255, 0x4d, 0x54, 0x72, 0x6b, ...u32(body.length), ...body])
}

export interface MidiRead { clip: MidiClip; bpm: number | null; tracks: number; dropped: number }

/** .mid 바이트 → 클립. newId: 음 ID 만들기. channel(0..15)을 주면 그 채널만 */
export function readMidi(bytes: Uint8Array, newId: (p: string) => string, channel?: number): MidiRead {
  let p = 0
  const need = (n: number) => { if (p + n > bytes.length) throw new RangeError('MIDI 파일이 중간에 끝남') }
  const r8 = () => { need(1); return bytes[p++]! }
  const r16 = () => { need(2); const v = (bytes[p]! << 8) | bytes[p + 1]!; p += 2; return v }
  const r32 = () => { need(4); const v = ((bytes[p]! << 24) | (bytes[p + 1]! << 16) | (bytes[p + 2]! << 8) | bytes[p + 3]!) >>> 0; p += 4; return v }
  const rv = () => { let v = 0; for (let i = 0; i < 4; i++) { const b = r8(); v = (v << 7) | (b & 0x7f); if (!(b & 0x80)) return v } throw new RangeError('가변 길이 수가 4바이트를 넘음') }
  const tag = () => String.fromCharCode(r8(), r8(), r8(), r8())
  if (tag() !== 'MThd') throw new TypeError('MIDI 파일이 아님(MThd 없음)')
  const hl = r32(), fmt = r16(), ntr = r16(), div = r16()
  p += hl - 6
  if (fmt > 2) throw new RangeError(`모르는 MIDI 형식 ${fmt}`)
  if (div & 0x8000) throw new RangeError('SMPTE 시간(분해능)은 아직 못 읽음')
  if (div === 0) throw new RangeError('분해능 0')
  const scale = (t: number) => Math.round((t * MUSIC_PPQ) / div)
  let bpm: number | null = null
  const notes: ClipNote[] = []
  let endTick = 0, dropped = 0
  for (let k = 0; k < ntr && p < bytes.length; k++) {
    if (tag() !== 'MTrk') throw new TypeError('MTrk가 있어야 할 자리')
    const len = r32(), end = p + len
    if (end > bytes.length) throw new RangeError('트랙 길이가 파일보다 김')
    let tick = 0, status = 0
    const open = new Map<number, { tick: number; vel: number }[]>()
    while (p < end) {
      tick += rv()
      let b = r8()
      if (b < 0x80) { if (!status) throw new TypeError('running status 앞에 상태 바이트 없음'); p--; b = status }
      else if (b < 0xf0) status = b
      if (b === 0xff) { const type = r8(), l = rv(); if (type === 0x51 && l === 3 && bpm === null) { const us = (bytes[p]! << 16) | (bytes[p + 1]! << 8) | bytes[p + 2]!; if (us > 0) bpm = Math.round((60_000_000 / us) * 1000) / 1000 } need(l); p += l; continue }
      if (b === 0xf0 || b === 0xf7) { const l = rv(); need(l); p += l; continue }
      const hi = b & 0xf0, ch = b & 0x0f
      const d1 = r8(), d2 = hi === 0xc0 || hi === 0xd0 ? 0 : r8()
      if (channel !== undefined && ch !== channel) continue
      const key = (ch << 8) | d1
      if (hi === 0x90 && d2 > 0) { const q = open.get(key) ?? []; q.push({ tick, vel: d2 }); open.set(key, q) }
      else if (hi === 0x80 || (hi === 0x90 && d2 === 0)) {
        const q = open.get(key), on = q?.shift()
        if (on) { const a = scale(on.tick), z = Math.max(a + 1, scale(tick)); notes.push({ id: newId('n'), tick: a, dur: z - a, pitch: d1, vel: on.vel }); endTick = Math.max(endTick, z) }
      }
    }
    for (const q of open.values()) dropped += q.length // 끝날 때까지 끄지 않은 음은 버림(길이를 지어내지 않음)
    endTick = Math.max(endTick, scale(tick))
    p = end
  }
  notes.sort((a, b) => a.tick - b.tick || a.pitch - b.pitch)
  if (notes.length > CLIP_MAX_NOTES) { dropped += notes.length - CLIP_MAX_NOTES; notes.length = CLIP_MAX_NOTES }
  const length = Math.min(CLIP_MAX_LEN, Math.max(CLIP_MIN_LEN, Math.ceil(endTick / TICKS_PER_BAR) * TICKS_PER_BAR || TICKS_PER_BAR))
  const kept = notes.filter((n) => n.tick < length)
  dropped += notes.length - kept.length
  return { clip: { length, notes: kept }, bpm, tracks: ntr, dropped }
}
