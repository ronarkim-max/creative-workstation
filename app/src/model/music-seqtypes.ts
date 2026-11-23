/**
 * 시퀀스 종류(SEQ-TYPES-01 · 사용자 11-19 22:16 "시퀀서가 단순히 스텝 시퀀서만 있는 게 아니라 미디 시퀀스도 찍을 수 있고 이런 식으로 여러 가지 시퀀스를 넣자").
 * 트랙마다 고름: step(기존 스텝 — 그대로) · clip(MIDI 클립 · 피아노롤). 어느 쪽이든 트랙에 CV 레인(곡선)을 여럿 붙일 수 있다.
 * 시퀀서 출력(SEQ-OUT-01 · 같은 원문 "블렌더·퓨어 데이터·맥스·터치 디자이너 … 다 연결이 되게"): music.outs — 트랙의 음·게이트·세기·음높이 또는 레인 값을
 * 앱 안 Blender · TouchDesigner · Max · Pure Data로 보냄. 순수 데이터 + 검사 + 값 계산(시간 = 틱). 보내기는 app/seq-out-run.ts.
 * 시간: 사분음표 3,840틱(MUSIC_PPQ). 클립은 length 틱마다 되풀이(트랙의 공통 위치 위에서 — 스텝 트랙과 같은 규칙).
 */
export const CLIP_MAX_NOTES = 4096
export const CLIP_MIN_LEN = 960
export const CLIP_MAX_LEN = 3840 * 4 * 64
export const LANE_MAX = 8
export const LANE_MAX_POINTS = 512
export const OUTS_MAX = 32
export const SEQ_KINDS = ['step', 'clip'] as const
export type SeqKind = (typeof SEQ_KINDS)[number]

export interface ClipNote {
  id: string
  /** 클립 안 시작 틱(0 ≤ tick < length) — 마이크로 타이밍은 틱 그대로(퀀타이즈 안 하면 어긋난 채) */
  tick: number
  /** 길이 틱 ≥ 1 */
  dur: number
  pitch: number
  /** 1..127 */
  vel: number
}
export interface MidiClip { length: number; notes: ClipNote[] }

export type LaneCurve = 'hold' | 'linear' | 'smooth'
export interface LanePoint { tick: number; value: number; curve: LaneCurve }
/** 레인이 앱 안 소리 모듈 값을 움직일 때(없으면 출력 전용 — music.outs로만 씀) */
export interface LaneParam { module: string; param: string; min: number; max: number }
/**
 * span 'arr'(ARRANGE-2): 레인이 **편곡 시간줄**에 놓임 — 점의 틱 = 시간줄 틱, 되풀이하지 않음(첫 점 앞 = 첫 값 · 마지막 점 뒤 = 마지막 값), 길이는 시간줄 한계까지.
 * 없음 = 옛 방식(레인 길이로 되풀이 · 64마디까지) — 옛 작품의 값은 그대로.
 */
export interface CvLane { id: string; name: string; length: number; points: LanePoint[]; param?: LaneParam; span?: 'arr' }
/** 편곡 길이 레인의 길이 한계(시간줄 한계와 같음 — model/music-arr-check ARR_MAX_TICK) */
export const LANE_ARR_MAX_LEN = 4_000_000_000

export const OUT_APPS = ['blender', 'touchdesigner', 'max', 'pd'] as const
export type OutApp = (typeof OUT_APPS)[number]
export const OUT_WHATS = ['gate', 'pitch', 'vel', 'note', 'lane'] as const
export type OutWhat = (typeof OUT_WHATS)[number]
/**
 * 출력 하나. name은 받는 쪽 이름: TD·Max·Pd = 주소 `/cw/seq/<name>`(FUDI는 `cw/seq/<name>`) · Blender = 앱 안 Blender 잇기 값 이름 `seq:<id>`(BlendInputLink source.value 라벨).
 * what: gate(0/1) · pitch(MIDI 음 0..127 → min..max) · vel(0..1 → min..max) · note(음 켬/끔 이벤트: pitch·vel 두 값) · lane(레인 값 0..1 → min..max)
 */
export interface SeqOut { id: string; track: string; what: OutWhat; lane?: string; app: OutApp; name: string; min: number; max: number; on: boolean }

// ---------------------------------------------------------------- 검사
const isRec = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const isInt = (v: unknown): v is number => Number.isInteger(v)
const ID_RE = /^[A-Za-z0-9_.:-]{1,80}$/
const NAME_RE = /^[a-z0-9_]{1,32}$/
const between = (v: unknown, lo: number, hi: number): boolean => isNum(v) && v >= lo && v <= hi
const unknownKeys = (o: Record<string, unknown>, allowed: readonly string[], at: string, out: string[]) => { for (const k of Object.keys(o)) if (!allowed.includes(k)) out.push(`${at}: 모르는 칸 ${JSON.stringify(k).slice(0, 40)}`) }

/** 트랙의 seq·clip·lanes 칸 검사. ids = 작품 안 ID 겹침 검사용(음악 검사와 같은 집합) */
export function trackSeqProblems(t: Record<string, unknown>, at: string, claim: (id: unknown, at: string) => void): string[] {
  const out: string[] = []
  if (t.seq !== undefined && !(SEQ_KINDS as readonly unknown[]).includes(t.seq)) out.push(`${at}.seq: ${SEQ_KINDS.join(' | ')}`)
  if (t.seq === 'clip' && t.clip === undefined) out.push(`${at}.clip: seq가 clip이면 클립이 있어야 함`)
  if (t.clip !== undefined) {
    const c = t.clip
    if (!isRec(c)) out.push(`${at}.clip: 객체가 아님`)
    else {
      unknownKeys(c, ['length', 'notes'], `${at}.clip`, out)
      if (!isInt(c.length) || !between(c.length, CLIP_MIN_LEN, CLIP_MAX_LEN)) out.push(`${at}.clip.length: ${CLIP_MIN_LEN}..${CLIP_MAX_LEN} 틱 정수`)
      if (!Array.isArray(c.notes) || c.notes.length > CLIP_MAX_NOTES) out.push(`${at}.clip.notes: ${CLIP_MAX_NOTES}개까지`)
      else c.notes.forEach((n, i) => {
        const nat = `${at}.clip.notes[${i}]`
        if (!isRec(n)) { out.push(`${nat}: 객체가 아님`); return }
        unknownKeys(n, ['id', 'tick', 'dur', 'pitch', 'vel'], nat, out); claim(n.id, nat)
        if (!isInt(n.tick) || n.tick < 0 || (isInt(c.length) && n.tick >= c.length)) out.push(`${nat}.tick: 0..길이-1 정수`)
        if (!isInt(n.dur) || !between(n.dur, 1, CLIP_MAX_LEN)) out.push(`${nat}.dur: 1 이상 정수`)
        if (!isInt(n.pitch) || !between(n.pitch, 0, 127)) out.push(`${nat}.pitch: 0..127`)
        if (!isInt(n.vel) || !between(n.vel, 1, 127)) out.push(`${nat}.vel: 1..127`)
      })
    }
  }
  if (t.lanes !== undefined) {
    if (!Array.isArray(t.lanes) || t.lanes.length > LANE_MAX) out.push(`${at}.lanes: ${LANE_MAX}개까지`)
    else t.lanes.forEach((l, i) => {
      const lat = `${at}.lanes[${i}]`
      if (!isRec(l)) { out.push(`${lat}: 객체가 아님`); return }
      unknownKeys(l, ['id', 'name', 'length', 'points', 'param', 'span'], lat, out); claim(l.id, lat)
      if (l.span !== undefined && l.span !== 'arr') out.push(`${lat}.span: 'arr'만(없으면 레인 길이로 되풀이)`)
      if (typeof l.name !== 'string' || l.name.length > 40) out.push(`${lat}.name: 40자까지`)
      { const maxLen = l.span === 'arr' ? LANE_ARR_MAX_LEN : CLIP_MAX_LEN; if (!isInt(l.length) || !between(l.length, CLIP_MIN_LEN, maxLen)) out.push(`${lat}.length: ${CLIP_MIN_LEN}..${maxLen} 틱 정수`) }
      if (!Array.isArray(l.points) || l.points.length > LANE_MAX_POINTS) out.push(`${lat}.points: ${LANE_MAX_POINTS}개까지`)
      else { const pts: unknown[] = l.points; pts.forEach((p, k) => {
        const pat = `${lat}.points[${k}]`
        if (!isRec(p)) { out.push(`${pat}: 객체가 아님`); return }
        unknownKeys(p, ['tick', 'value', 'curve'], pat, out)
        if (!isInt(p.tick) || p.tick < 0 || (isInt(l.length) && p.tick >= l.length)) out.push(`${pat}.tick: 0..길이-1 정수`)
        if (k > 0 && isRec(pts[k - 1]) && isInt(p.tick) && p.tick <= ((pts[k - 1] as Record<string, unknown>).tick as number)) out.push(`${pat}.tick: 앞 점보다 뒤`)
        if (!between(p.value, 0, 1)) out.push(`${pat}.value: 0..1`)
        if (p.curve !== 'hold' && p.curve !== 'linear' && p.curve !== 'smooth') out.push(`${pat}.curve: hold | linear | smooth`)
      }) }
      if (l.param !== undefined) {
        const q = l.param
        if (!isRec(q) || !ID_RE.test(String(q.module)) || typeof q.param !== 'string' || !isNum(q.min) || !isNum(q.max)) out.push(`${lat}.param: module·param·min·max`)
        else unknownKeys(q, ['module', 'param', 'min', 'max'], `${lat}.param`, out)
      }
    })
  }
  return out
}

/** music.outs 검사 — 트랙·레인이 있는지까지 */
export function outsProblems(outs: unknown, tracks: readonly { id: string; lanes?: readonly { id: string }[] }[], claim: (id: unknown, at: string) => void): string[] {
  const out: string[] = []
  if (!Array.isArray(outs) || outs.length > OUTS_MAX) return [`music.outs: ${OUTS_MAX}개까지 목록`]
  outs.forEach((o, i) => {
    const at = `music.outs[${i}]`
    if (!isRec(o)) { out.push(`${at}: 객체가 아님`); return }
    unknownKeys(o, ['id', 'track', 'what', 'lane', 'app', 'name', 'min', 'max', 'on'], at, out); claim(o.id, at)
    const t = tracks.find((x) => x.id === o.track)
    if (!t) out.push(`${at}.track: 없는 트랙`)
    if (!(OUT_WHATS as readonly unknown[]).includes(o.what)) out.push(`${at}.what: ${OUT_WHATS.join(' | ')}`)
    if (o.what === 'lane' && (!t || !t.lanes?.some((l) => l.id === o.lane))) out.push(`${at}.lane: 그 트랙의 레인`)
    if (o.what !== 'lane' && o.lane !== undefined) out.push(`${at}.lane: what이 lane일 때만`)
    if (!(OUT_APPS as readonly unknown[]).includes(o.app)) out.push(`${at}.app: ${OUT_APPS.join(' | ')}`)
    if (typeof o.name !== 'string' || !NAME_RE.test(o.name)) out.push(`${at}.name: 영문 소문자·숫자·_ 1~32자`)
    if (!between(o.min, -1e6, 1e6) || !between(o.max, -1e6, 1e6)) out.push(`${at}.min·max: -1e6..1e6`)
    if (typeof o.on !== 'boolean') out.push(`${at}.on: true/false`)
  })
  return out
}

// ---------------------------------------------------------------- 값
const smooth = (x: number) => x * x * (3 - 2 * x)
/** 레인 값(0..1) — 레인 길이로 되풀이. 점 없음 = 0. 첫 점 앞은 마지막 점에서 이어짐(되풀이 경계를 넘는 곡선) */
export function laneValueAt(l: CvLane, tick: number): number {
  const pts = l.points
  if (!pts.length) return 0
  if (l.span === 'arr') { // 편곡 길이: 되풀이 없음
    const first = pts[0]!, last = pts[pts.length - 1]!
    if (tick <= first.tick) return first.value
    if (tick >= last.tick) return last.value
    let k = 0
    while (k + 1 < pts.length && pts[k + 1]!.tick <= tick) k++
    const p = pts[k]!, q = pts[k + 1]!
    if (p.curve === 'hold') return p.value
    const x = (tick - p.tick) / (q.tick - p.tick)
    return p.value + (q.value - p.value) * (p.curve === 'smooth' ? smooth(x) : x)
  }
  const L = l.length, t = ((tick % L) + L) % L
  let i = -1
  for (let k = 0; k < pts.length; k++) if (pts[k]!.tick <= t) i = k; else break
  const a = i >= 0 ? pts[i]! : pts[pts.length - 1]!
  const b = i + 1 < pts.length ? pts[i + 1]! : pts[0]!
  if (a.curve === 'hold' || pts.length === 1) return a.value
  const at = i >= 0 ? a.tick : a.tick - L
  const bt = i + 1 < pts.length ? b.tick : b.tick + L
  const span = bt - at
  if (span <= 0) return a.value
  const x = Math.min(1, Math.max(0, (t - at) / span))
  const w = a.curve === 'smooth' ? smooth(x) : x
  return a.value + (b.value - a.value) * w
}

/** 퀀타이즈: 격자(틱)에 붙임 · amount 0..1(1 = 완전히) · 길이도 붙일지 — 원본 보존(새 배열) */
export function quantizeNotes(notes: readonly ClipNote[], grid: number, amount = 1, ends = false, length = Infinity): ClipNote[] {
  if (!(grid >= 1)) throw new RangeError('grid must be ≥ 1 tick')
  const a = Math.max(0, Math.min(1, amount))
  return notes.map((n) => {
    const target = Math.round(n.tick / grid) * grid
    let tick = Math.round(n.tick + (target - n.tick) * a)
    if (tick >= length) tick = Math.max(0, Math.floor((length - 1) / grid) * grid)
    let dur = n.dur
    if (ends) { const end = n.tick + n.dur, qe = Math.round(end / grid) * grid; dur = Math.max(1, Math.round(end + (qe - end) * a) - tick) }
    return { ...n, tick, dur }
  })
}

export const outAddress = (o: Pick<SeqOut, 'name'>): string => `/cw/seq/${o.name}`
export const outValueLabel = (o: Pick<SeqOut, 'id'>): string => `seq:${o.id}`
/** 0..1 → min..max */
export const outScale = (o: Pick<SeqOut, 'min' | 'max'>, u: number): number => o.min + (o.max - o.min) * Math.max(0, Math.min(1, u))
