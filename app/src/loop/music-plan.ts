/**
 * 음악 계획기(MUSIC-V1 · 벤치마크 3절 "계획의 순서"). 작품의 음악 칸 → 음악 시간(틱)의 이벤트 목록. 소리 스레드 밖에서만 돈다.
 * 실시간 재생(app/music-transport.ts)과 WAV 내보내기(loop/music-render.ts)가 **같은 함수**를 쓴다 — 같은 입력·시드면 같은 음표와 락.
 *
 * 1. 논리 셀: (트랙 ID, 스텝 ID, 절대 회차). 트랙은 공통 위치 위에서 각자 순환(마디선에서 몰래 리셋하지 않음 — 16·7스텝은 112스텝마다 다시 맞음).
 * 2. 조건/확률: 회차·Fill·확률. 난수 입력 = (작품 시드, 트랙 ID, 스텝 ID, 회차, 목적) 고정 글 → FNV-1a 32 + fmix32(음악 칸 v1의 시드 알고리즘).
 *    화면 프레임·방문 순서·전역 난수는 입력이 아니다.
 * 3. 펼치기: 음정(화음)·세기(강세 +24, 127에서 자름)·오프셋·연타 위치·이음/게이트. 이음은 음정마다(다음 셀에 같은 음이 있으면 다시 치지 않고 이어감).
 *    ASSUMPTION(Claude 2026-11-15): 이음·Gate 이어감은 트랙 순환 끝(마지막 셀 → 첫 셀)을 넘지 않는다 — 넘으면 다 켠 Gate 트랙이 끝없는 한 음이 됨.
 * 4. 음표 효과(체인 순서). 락 걸린 음표 효과 값은 그 셀의 값으로.
 * 5. 창(window) 소속 = 셀의 가장 이른 이벤트 틱(앞당긴 타격 포함). 그 셀의 모든 이벤트(뒤따르는 음 끄기·반복·락 풀기)를 같이 낸다.
 * 같은 틱 순서: off → unlock → lock → on, 같은 종류는 안정 ID 순(벤치마크 3절 5).
 */
import { moduleDef, DIV_BEATS, RATE_DIVS } from '../model/music-modules.ts'
import { ACCENT_ADD, DIV_TICKS, MUSIC_PPQ, type MusicModule, type MusicSection, type MusicTrack, type Step } from '../model/music.ts'
import { clipRange, laneRange } from './music-plan-clip.ts'
import { arrRange } from './music-plan-arr.ts'

export type PlanKind = 'off' | 'unlock' | 'lock' | 'on'
export const KIND_ORDER: Record<PlanKind, number> = { off: 0, unlock: 1, lock: 2, on: 3 }
export interface PlanEvent {
  tick: number
  kind: PlanKind
  track: string
  /** 음 ID(on·off 짝) — 트랙/스텝/회차/타격/음 순번/효과 번호에서 만든 안정 글 */
  note?: string
  pitch?: number
  /** 0..1 */
  vel?: number
  /** 락: 모듈·값·값 · 주인(같은 대상의 새 락이 먼저 오면 옛 풀기는 새 값을 지우지 않음) */
  module?: string
  param?: string
  value?: number
  owner?: string
  /** 원인(어느 셀·회차·타격) */
  step: string
  cycle: number
  hit: number
  /** 재생 시작점에서 이어 받은 지속음·락(시작점보다 먼저 시작한 것) */
  restored?: boolean
  /** ARRANGE-01: 이 이벤트를 낸 편곡 클립 ID(편곡 안 한 트랙은 없음) */
  clip?: string
}
export interface PlanOptions {
  /** 회차별 Fill 상태(연주 중 상태 — 작품 데이터 아님). 없으면 끔 */
  fill?: (trackId: string, cycle: number) => boolean
  /** 이 틱에서 재생을 시작함: 그 전에 시작해서 이 틱을 덮는 지속음·락을 이 틱에 다시 냄 */
  restoreAt?: number
}
/** 생략 사유(예정 표시용) */
export type SkipReason = 'off' | 'cond' | 'prob' | 'fill' | 'muted' | null

// ------------------------------------------------------------------ 시드
export function hash32(text: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0 }
  h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b) >>> 0; h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35) >>> 0; h ^= h >>> 16
  return h >>> 0
}
/** 0 이상 1 미만 */
export const seeded = (seed: number, track: string, step: string, cycle: number, purpose: string): number => hash32(`${seed}|${track}|${step}|${cycle}|${purpose}`) / 4294967296

// ------------------------------------------------------------------ 시간
export const stepTicks = (t: MusicTrack): number => DIV_TICKS[t.div]
/** 절대식: frame = round(tick × sr × 60 / (PPQ × BPM)) (+ 구간 시작) — 스텝마다 반올림을 누적하지 않음 */
export function tickToFrame(tick: number, bpm: number, sampleRate: number, seg: { tick: number; frame: number } = { tick: 0, frame: 0 }): number {
  return seg.frame + Math.round(((tick - seg.tick) * sampleRate * 60) / (MUSIC_PPQ * bpm))
}
export function frameToTick(frame: number, bpm: number, sampleRate: number, seg: { tick: number; frame: number } = { tick: 0, frame: 0 }): number {
  return seg.tick + ((frame - seg.frame) * MUSIC_PPQ * bpm) / (sampleRate * 60)
}

// ------------------------------------------------------------------ 셀 평가
export function audibleTracks(music: MusicSection): Set<string> {
  const solo = music.tracks.some((t) => t.solo)
  return new Set(music.tracks.filter((t) => !t.mute && (!solo || t.solo)).map((t) => t.id))
}
const stepActive = (s: Step): boolean => s.state !== 'off' || !!s.lockOnly
/** 셀이 이번 회차에 살아 있는가(꺼짐·조건·Fill·확률) — 사유 함께 */
export function cellGate(music: MusicSection, t: MusicTrack, s: Step, cycle: number, opts: PlanOptions): SkipReason {
  if (!stepActive(s)) return 'off'
  const c = s.cond
  if (c) {
    const fill = opts.fill?.(t.id, cycle) ?? false
    if (c.kind === 'first' && cycle !== 0) return 'cond'
    if (c.kind === 'nth' && ((cycle % c.of) + c.of) % c.of !== c.at - 1) return 'cond'
    if (c.kind === 'fill' && !fill) return 'fill'
    if (c.kind === 'notfill' && fill) return 'fill'
  }
  const p = s.prob ?? 1
  if (p <= 0) return 'prob'
  if (p < 1 && seeded(music.seed, t.id, s.id, cycle, 'prob') >= p) return 'prob'
  return null
}
const occ = (t: MusicTrack, a: number) => { const L = t.length, s = ((a % L) + L) % L; return { s, step: t.steps[s]!, cycle: Math.floor(a / L) } }
const pitchesOf = (t: MusicTrack, s: Step): number[] => s.pitches ?? [t.pitch]
const velOf = (t: MusicTrack, s: Step): number => Math.min(127, (s.velocity ?? t.velocity) + (s.state === 'accent' ? ACCENT_ADD : 0))
const gateOf = (t: MusicTrack, s: Step): number => (t.mode === 'gate' ? 1 : (s.gate ?? t.gate))
/** 셀의 타격 틱(상대 — 셀 시작 + 트랙·스텝 오프셋 + 연타 위치) */
function hitTicks(t: MusicTrack, s: Step, a: number): number[] {
  const dur = stepTicks(t), base = a * dur + Math.round((t.offset + (s.offset ?? 0)) * dur)
  return s.ratchet ? s.ratchet.at.map((x) => base + Math.round(x * dur)) : [base]
}
/** 이 셀의 음정 p가 다음 셀로 이어지는가(트랙 Gate 방식 또는 이음, 다음 셀이 살아 있고 같은 음, 둘 다 연타 아님, 음이 있는 셀) */
function continues(music: MusicSection, t: MusicTrack, a: number, p: number, opts: PlanOptions): boolean {
  const A = occ(t, a), B = occ(t, a + 1)
  if (a < 0 || A.s === t.length - 1) return false // 트랙 순환 끝에서는 끊음(마지막 셀 → 첫 셀은 다시 침 — 모두 켠 Gate 트랙이 영영 한 음이 되지 않게)
  if (A.step.state === 'off' || B.step.state === 'off') return false
  if (!(t.mode === 'gate' || A.step.tie)) return false
  if (A.step.ratchet || B.step.ratchet) return false
  if (cellGate(music, t, A.step, A.cycle, opts) !== null || cellGate(music, t, B.step, B.cycle, opts) !== null) return false
  return pitchesOf(t, A.step).includes(p) && pitchesOf(t, B.step).includes(p)
}

/** 락 값 찾기(셀의 락 → 모듈 기본값) */
const lockedParam = (m: MusicModule, s: Step, param: string): number => s.locks?.find((l) => l.module === m.id && l.param === param)?.value ?? m.params[param] ?? 0

interface RawNote { on: number; off: number; pitch: number; vel: number; id: string; hit: number }

/** 음표 효과 체인 — 셀 하나에서 나온 음들(같은 셀, 시간순) → 바뀐 음들 */
function noteFx(music: MusicSection, t: MusicTrack, s: Step, a: number, cycle: number, notes: RawNote[]): RawNote[] {
  let list = notes
  const beat = MUSIC_PPQ, dur = stepTicks(t)
  t.chain.forEach((m, mi) => {
    const def = moduleDef(m.type)
    if (!def || def.role !== 'note' || m.bypass) return
    const P = (k: string) => lockedParam(m, s, k)
    switch (m.type) {
      case 'transpose': { const d = Math.round(P('semis')) + 12 * Math.round(P('octave')); list = list.map((n) => ({ ...n, pitch: n.pitch + d })).filter((n) => n.pitch >= 0 && n.pitch <= 127); break }
      case 'notelen': { const len = Math.max(1, Math.round(P('beats') * beat)); list = list.map((n) => ({ ...n, off: n.on + len })); break }
      case 'notefilter': {
        const inside = (n: RawNote) => n.pitch >= P('pitchLo') && n.pitch <= P('pitchHi') && n.vel * 127 >= P('velLo') - 0.5 && n.vel * 127 <= P('velHi') + 0.5
        list = list.filter((n) => (P('invert') ? !inside(n) : inside(n))); break
      }
      case 'chord': {
        const ints = [P('i1'), P('i2'), P('i3')].map(Math.round).filter((x) => x !== 0), vs = P('velScale')
        list = list.flatMap((n) => [n, ...ints.map((d, k) => ({ ...n, pitch: n.pitch + d, vel: n.vel * vs, id: `${n.id}~c${mi}.${k}` }))]).filter((n) => n.pitch >= 0 && n.pitch <= 127); break
      }
      case 'scale': {
        const SC = [[0, 2, 4, 5, 7, 9, 11], [0, 2, 3, 5, 7, 8, 10], [0, 2, 3, 5, 7, 9, 10], [0, 1, 3, 5, 7, 8, 10], [0, 2, 4, 6, 7, 9, 11], [0, 2, 4, 5, 7, 9, 10], [0, 2, 4, 7, 9], [0, 3, 5, 7, 10]][Math.round(P('scale'))]!
        const root = Math.round(P('root')), dir = Math.round(P('dir'))
        const inScale = (p: number) => SC.includes((((p - root) % 12) + 12) % 12)
        const fit = (p: number): number => {
          if (inScale(p)) return p
          for (let d = 1; d < 12; d++) {
            if (dir !== 1 && inScale(p - d)) return p - d // 같은 거리면 아래(가장 가까운) · 아래로
            if (dir !== 2 && inScale(p + d)) return p + d
          }
          return p
        }
        list = list.map((n) => ({ ...n, pitch: Math.max(0, Math.min(127, fit(n.pitch))) })); break
      }
      case 'clock': {
        const div = Math.round(P('div')), mult = Math.round(P('mult')), width = P('width')
        if (div > 1 && ((a % div) + div) % div !== 0) { list = []; break }
        if (mult > 1) {
          const sp = Math.max(1, Math.floor(dur / mult))
          list = list.flatMap((n) => Array.from({ length: mult }, (_, k) => ({ ...n, on: n.on + k * sp, off: n.on + k * sp + Math.max(1, Math.round(sp * width)), id: `${n.id}~k${mi}.${k}` })))
        }
        break
      }
      case 'repeat': {
        const interval = P('useMs') ? Math.max(1, Math.round((P('ms') / 1000) * (music.bpm / 60) * beat)) : Math.max(1, Math.round(DIV_BEATS[RATE_DIVS[Math.round(P('rate'))]!] * beat))
        const count = Math.round(P('count')), gate = P('gate'), dec = P('velDecay'), prob = P('prob')
        list = list.flatMap((n) => Array.from({ length: count }, (_, k) => ({ ...n, on: n.on + k * interval, off: n.on + k * interval + Math.max(1, Math.round(interval * gate)), vel: n.vel * Math.pow(1 - dec, k), id: k === 0 ? n.id : `${n.id}~r${mi}.${k}` }))
          .filter((x, k) => k === 0 || seeded(music.seed, t.id, s.id, cycle, `repeat:${m.id}:${x.id}`) < prob))
        break
      }
      case 'arp': {
        const rate = Math.max(1, Math.round(DIV_BEATS[RATE_DIVS[Math.round(P('rate'))]!] * beat)), gate = P('gate'), oct = Math.round(P('octaves')), mode = Math.round(P('mode'))
        const groups = new Map<number, RawNote[]>()
        for (const n of list) { const g = groups.get(n.on) ?? []; g.push(n); groups.set(n.on, g) }
        const out: RawNote[] = []
        for (const [on, g] of [...groups].sort((x, y) => x[0] - y[0])) {
          const base = g.map((n, i) => ({ n, i })).sort((x, y) => x.n.pitch - y.n.pitch || x.i - y.i).map((x) => x.n)
          let seq: RawNote[] = []
          for (let o = 0; o < oct; o++) seq.push(...base.map((n) => ({ ...n, pitch: n.pitch + 12 * o })))
          seq = seq.filter((n) => n.pitch <= 127)
          if (mode === 1) seq.reverse()
          if (mode === 2 && seq.length > 2) seq = [...seq, ...seq.slice(1, -1).reverse()]
          const end = Math.max(...g.map((n) => n.off))
          for (let k = 0, at = on; at < end && seq.length; k++, at += rate) {
            const n = seq[k % seq.length]!
            out.push({ ...n, on: at, off: Math.min(end, at + Math.max(1, Math.round(rate * gate))), id: `${n.id}~a${mi}.${k}` })
          }
        }
        list = out; break
      }
    }
  })
  return list
}

/** 셀 하나(트랙 t, 절대 스텝 a)의 모든 이벤트 — 창과 상관없이. earliest = 가장 이른 틱(창 소속) */
export function cellEvents(music: MusicSection, t: MusicTrack, a: number, opts: PlanOptions = {}): { events: PlanEvent[]; earliest: number; skip: SkipReason } {
  const { step: s, cycle } = occ(t, a)
  const skip = cellGate(music, t, s, cycle, opts)
  if (skip) return { events: [], earliest: Infinity, skip }
  const dur = stepTicks(t), hits = hitTicks(t, s, a), events: PlanEvent[] = []
  const owner = `${t.id}/${s.id}/${cycle}`, nominalEnd = (a + 1) * dur
  if (s.locks?.length) {
    const lockAt = Math.min(...hits), unlockAt = Math.max(nominalEnd, Math.max(...hits) + 1)
    for (const l of s.locks) {
      const m = t.chain.find((x) => x.id === l.module)
      if (!m || moduleDef(m.type)?.role === 'note') continue // 음표 효과 락은 계획기 안에서 이미 씀(noteFx)
      events.push({ tick: lockAt, kind: 'lock', track: t.id, module: l.module, param: l.param, value: l.value, owner, step: s.id, cycle, hit: 0 })
      events.push({ tick: unlockAt, kind: 'unlock', track: t.id, module: l.module, param: l.param, owner, step: s.id, cycle, hit: 0 })
    }
  }
  if (s.state !== 'off') {
    const pitches = pitchesOf(t, s), vel = velOf(t, s) / 127, gate = gateOf(t, s)
    // 앞 셀에서 이어진 음정은 다시 치지 않음
    const carried = new Set(pitches.filter((p) => continues(music, t, a - 1, p, opts)))
    const raw: RawNote[] = []
    hits.forEach((h, k) => {
      const next = k + 1 < hits.length ? hits[k + 1]! : a * dur + dur + Math.round((t.offset + (s.offset ?? 0)) * dur)
      const span = s.ratchet ? Math.max(1, next - h) : dur
      const hv = vel * (s.ratchet?.vel?.[k] ?? 1)
      pitches.forEach((p, pi) => {
        if (k === 0 && carried.has(p)) return
        let off = h + Math.max(1, Math.round(span * gate))
        if (!s.ratchet) { let b = a; while (continues(music, t, b, p, opts) && b - a < t.length * 4) b++; if (b > a) { const last = occ(t, b).step; off = b * dur + Math.round((t.offset + (last.offset ?? 0)) * dur) + Math.max(1, Math.round(dur * gateOf(t, last))) } }
        raw.push({ on: h, off, pitch: p, vel: hv, id: `${owner}/${k}/${pi}`, hit: k })
      })
    })
    for (const n of noteFx(music, t, s, a, cycle, raw)) {
      events.push({ tick: n.on, kind: 'on', track: t.id, note: n.id, pitch: n.pitch, vel: Math.max(0, Math.min(1, n.vel)), step: s.id, cycle, hit: n.hit })
      events.push({ tick: Math.max(n.on + 1, n.off), kind: 'off', track: t.id, note: n.id, pitch: n.pitch, step: s.id, cycle, hit: n.hit })
    }
  }
  const earliest = events.length ? Math.min(...events.map((e) => e.tick)) : Infinity
  return { events, earliest, skip: events.length ? null : skip }
}

export const sortEvents = (list: PlanEvent[]): PlanEvent[] =>
  list.sort((x, y) => x.tick - y.tick || KIND_ORDER[x.kind] - KIND_ORDER[y.kind] || (x.track < y.track ? -1 : x.track > y.track ? 1 : 0) || ((x.note ?? x.owner ?? '') < (y.note ?? y.owner ?? '') ? -1 : (x.note ?? x.owner ?? '') > (y.note ?? y.owner ?? '') ? 1 : 0) || ((x.param ?? '') < (y.param ?? '') ? -1 : 1))

/** 트랙 하나의 패턴(스텝 또는 MIDI 클립)이 창 [from, to)에서 내는 이벤트 — 패턴 시간(0틱부터 끝없이 되풀이). 레인은 여기 없음 */
export function patternRange(music: MusicSection, t: MusicTrack, from: number, to: number, opts: PlanOptions = {}): PlanEvent[] {
  const out: PlanEvent[] = [], dur = stepTicks(t)
  if (t.seq === 'clip') return clipRange(music, t, from, to, opts, noteFx, dur) // MIDI 클립 트랙은 스텝 대신 클립의 음
  // 앞당김(-0.49) · 노트 반복이 셀 밖으로 나가도 셀 소속은 가장 이른 틱 — 가장 이른 틱은 셀 시작 - 0.98 스텝보다 이르지 않음
  const a0 = Math.floor(from / dur) - 2, a1 = Math.ceil(to / dur) + 2
  for (let a = Math.max(-2, a0); a <= a1; a++) {
    if (a < 0) continue
    const { events, earliest } = cellEvents(music, t, a, opts)
    if (earliest >= from && earliest < to) out.push(...events)
  }
  if (opts.restoreAt !== undefined && from <= opts.restoreAt && opts.restoreAt < to) out.push(...restored(music, t, opts.restoreAt, opts))
  return out
}

/** 창 [from, to)의 이벤트: 가장 이른 틱이 창 안에 있는 셀의 모든 이벤트. 들리지 않는 트랙(뮤트·솔로 밖)은 음을 내지 않음(락도) */
export function planRange(music: MusicSection, from: number, to: number, opts: PlanOptions = {}): PlanEvent[] {
  const out: PlanEvent[] = [], audible = audibleTracks(music)
  for (const t of music.tracks) {
    if (!audible.has(t.id) || t.length < 1) continue
    for (const l of t.lanes ?? []) out.push(...laneRange(t, l, from, to, opts)) // SEQ-TYPES-01: CV 레인 → 앱 안 모듈 값
    if (t.arr !== undefined) out.push(...arrRange(music, t, from, to, opts, patternRange)) // ARRANGE-01: 편곡한 트랙은 클립 안에서만
    else out.push(...patternRange(music, t, from, to, opts))
  }
  // 재생 시작 전 틱은 없음(시작 오프셋으로 앞당긴 첫 타격은 이번 재생에서 건너뜀 — 반복부터 평소대로)
  return sortEvents(out.filter((e) => e.tick >= 0 || e.kind === 'off' || e.kind === 'unlock'))
}

/** 시작점 앞에서 시작해 시작점을 덮는 음·락 → 시작점에서 다시(v1 기본안: 내부 악기의 활성 게이트·락 복원, FX 꼬리는 보장 안 함) */
function restored(music: MusicSection, t: MusicTrack, at: number, opts: PlanOptions): PlanEvent[] {
  const dur = stepTicks(t), out: PlanEvent[] = []
  for (let a = Math.max(0, Math.floor(at / dur) - t.length * 4 - 2); a <= Math.floor(at / dur) + 1; a++) {
    const { events, earliest } = cellEvents(music, t, a, opts)
    if (!(earliest < at)) continue
    const ons = new Map(events.filter((e) => e.kind === 'on').map((e) => [e.note!, e]))
    for (const off of events.filter((e) => e.kind === 'off')) {
      const on = ons.get(off.note!)
      if (on && on.tick < at && off.tick > at) out.push({ ...on, tick: at, restored: true, note: `${on.note}@${at}` }, { ...off, note: `${on.note}@${at}` })
      else if (on && on.tick >= at) out.push(on, off) // 시작점 앞 셀의 뒤 타격(연타·노트 반복)은 그대로
    }
    const locks = new Map(events.filter((e) => e.kind === 'lock').map((e) => [`${e.module}.${e.param}`, e]))
    for (const u of events.filter((e) => e.kind === 'unlock')) {
      const l = locks.get(`${u.module}.${u.param}`)
      if (l && l.tick < at && u.tick > at) out.push({ ...l, tick: at, restored: true }, u)
      else if (l && l.tick >= at) out.push(l, u)
    }
  }
  return out
}

/** 예정 보기(화면): 이 셀이 이 회차에 무엇을 낼지 — 생략 사유 함께 */
export function cellPreview(music: MusicSection, trackId: string, stepIndex: number, cycle: number, opts: PlanOptions = {}): { events: PlanEvent[]; skip: SkipReason } {
  const t = music.tracks.find((x) => x.id === trackId)
  if (!t) return { events: [], skip: 'off' }
  const r = cellEvents(music, t, cycle * t.length + stepIndex, opts)
  return { events: sortEvents(r.events), skip: r.skip }
}
