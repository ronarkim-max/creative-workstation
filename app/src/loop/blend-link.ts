import { playingAt } from '../model/music-arrange.ts'
import { cueAt, type LinkScore } from '../model/link-performance.ts'
/**
 * BLEND-EMBED-01(GitHub #112) 갈래 C — 내장 Blender 장면과 다른 매체를 **양방향으로 잇는 계층**(앱 쪽, 사이드카와는 blend-sidecar.ts 계약으로만 이야기함).
 * 사용자 원문(11-17 08:52): "시퀀서 박으로 Geometry Nodes 입력을 움직이고, 3D에서 계산된 값을 다시 신스 파라미터에 연결 … 3D 계산이 늦어져도 오디오가 계속 도는지 확인".
 *
 * 들어가는 쪽(앱 → 3D): 앱 제어 신호(시퀀서 트랙의 박 봉우리 · 게이트 · 오디오 레벨 · 그 밖 0..1 신호) → 범위 맵퍼 → GN 그룹 인터페이스 숫자 입력.
 *   - 3D 평가가 따라올 만큼만 보냄: **한 번에 하나만 날아감**(in-flight 1) · 그사이 온 값은 **마지막 것만** 남김(coalesce) · 최소 간격(rate).
 *   - 답이 오래 안 오면(staleMs) 그 요청을 '늦음'으로 세고 다음 값을 보냄(막히지 않음).
 * 나오는 쪽(3D → 앱): 사이드카가 실제로 계산한 대표 값(Measure: 면적·높이·정점 수·위치) → 범위 맵퍼 → 음악 모듈 파라미터(예: FM 변조 지수).
 *   - 세대(Gen)가 낡은 답은 버림(isCurrent) · 같은 세대 안에서도 **늦게 보낸 요청의 답보다 먼저 보낸 요청의 답이 나중에 오면 버림**(seq 비교) → 늦은 답이 최신 값을 덮지 않음.
 *   - 음악 쪽은 **연주 값**으로 보냄(작품 문서는 그대로 — Undo 기록을 늘리지 않음). 엔진은 받은 마지막 값으로 계속 돎.
 * 오디오 독립: 이 계층은 소리 스레드를 기다리게 하는 일이 없다 — 3D 답을 기다리는 곳은 이 계층의 Promise뿐이고, 음악 엔진(워클릿 MusicPlayer)은 스스로 계획함(MUSIC-PRO 3).
 * 실행 시각: 공통 시간표(CW-302)의 외부 실행기처럼 보낸 때와 답 받은 때의 왕복으로 '추정'(±RTT/2) — '실제'라고 하지 않음.
 */
import type { BeatMaterial } from '../model/blend.ts'
import { seeded } from './music-plan.ts'
import { MUSIC_PPQ, DIV_TICKS, type MusicSection } from '../model/music.ts'
import { setModuleParam } from '../model/music-edit.ts'
import { isCurrent, type Gen, type GnRef, type Measure, type SidecarReply, type SidecarRequest } from './blend-sidecar.ts'

// ------------------------------------------------------------------ 범위 맵퍼
export interface RangeMap { inMin: number; inMax: number; outMin: number; outMax: number; /** 1 = 곧게 · >1 = 아래로 휨 · <1 = 위로 휨 */ curve?: number }
export function mapRange(v: number, m: RangeMap): number {
  const span = m.inMax - m.inMin
  let t = span === 0 ? 0 : (v - m.inMin) / span
  t = t < 0 ? 0 : t > 1 ? 1 : t
  const c = m.curve ?? 1
  if (c !== 1) t = Math.pow(t, c)
  return m.outMin + (m.outMax - m.outMin) * t
}

// ------------------------------------------------------------------ 앱 제어 신호: 시퀀서 박 봉우리
/**
 * 트랙의 켜진 스텝마다 1로 솟았다가 decayTicks 동안 0으로 떨어지는 봉우리(지수 감쇠) — "킥이 칠 때마다 가지가 벌어짐".
 * 틱은 들리는 위치(MusicTransport.heardTick) 기준 · 트랙 길이로 돌아감 · 꺼진(off) 스텝·뮤트는 무시 · accent는 1, on은 track velocity 비율.
 */
export function stepEnvelope(music: MusicSection, trackId: string, tick: number, decayTicks = MUSIC_PPQ / 2): number {
  const t0 = music.tracks.find((x) => x.id === trackId)
  if (!t0 || t0.mute) return 0
  // ARRANGE-01: 편곡한 트랙은 그 틱에 울리는 클립의 내용·클립 안 위치(클립 밖이면 0 — 소리와 같은 규칙)
  const now = playingAt(t0, tick)
  if (!now || now.track.length <= 0) return 0
  const t = now.track; tick = now.local
  const st = DIV_TICKS[t.div], loop = st * t.length
  const at = ((tick % loop) + loop) % loop
  let best = 0
  for (let back = 0; back < t.length; back++) {
    const i = (Math.floor(at / st) - back + t.length) % t.length
    const s = t.steps[i]
    if (!s || s.state === 'off') continue
    const since = (at - i * st + loop) % loop
    const v = Math.exp(-since / Math.max(1, decayTicks))
    const peak = s.state === 'accent' ? 1 : Math.min(1, (s.velocity ?? t.velocity) / 127)
    best = Math.max(best, peak * v)
    break // 가장 최근에 친 스텝 하나(그 앞 것은 이미 더 작음)
  }
  return best
}

// ------------------------------------------------------------------ 잇기 설정(작품에 저장할 수 있는 모양)
export type ControlSource =
  | { kind: 'step-envelope'; trackId: string; score?: LinkScore; material?: BeatMaterial; decayTicks?: number; chance?: number; fadeBeats?: number; rate?: number; gateLoop?: boolean[] }
  | { kind: 'value'; label: string } // 오디오 레벨·LFO 등 앱이 0..1로 넘겨 주는 값
export interface BlendInputLink { id: string; source: ControlSource; ref: GnRef; input: string; /** I119-B: Blender 소켓 identifier */ inputId?: string; map: RangeMap }
export interface BlendOutputLink { id: string; measure: Measure['name']; object: string; target: { trackId: string | 'ret'; moduleId: string; param: string }; map: RangeMap }
/** The four stored switches are indexed by absolute beat modulo four. */
export function gateAtBeat(seed: number, linkId: string, src: Extract<ControlSource, { kind: 'step-envelope' }>, beat: number): boolean {
  return src.gateLoop?.[beat % 4] ?? (src.chance === undefined || seeded(seed, src.trackId, linkId, beat, 'blend-gate') < src.chance)
}

/** Step-grid relationships before probability and fade. Units are expressed in local beats. */
export function beatMaterial(music: MusicSection, source: Extract<ControlSource, { kind: 'step-envelope' }>, tick: number) {
  if (!source.material || source.material === 'envelope') return stepEnvelope(music, source.trackId, tick, source.decayTicks)
  const track0 = music.tracks.find(t => t.id === source.trackId)
  if (!track0 || track0.mute) return 0
  const now = playingAt(track0, tick) // ARRANGE-01
  if (!now || !now.track.length) return 0
  const track = now.track; tick = now.local
  const stepTicks = DIV_TICKS[track.div], pos = Math.floor(tick / stepTicks) % track.length
  const velocity = (i: number) => {
    const s = track.steps[(i + track.length) % track.length]
    return !s || s.state === 'off' ? 0 : s.state === 'accent' ? 1 : (s.velocity ?? track.velocity) / 127
  }
  if (source.material === 'rate-of-change') return (velocity(pos) - velocity(pos - 1)) * MUSIC_PPQ / stepTicks
  if (source.material === 'accumulation') {
    let sum = 0
    for (let i = 0; i <= pos; i++) sum += velocity(i)
    return sum
  }
  if (source.material === 'density') {
    const count = track.steps.slice(0, track.length).filter(s => s.state !== 'off').length
    return count * MUSIC_PPQ / (stepTicks * track.length)
  }
  let recent = -1
  for (let back = 0; back <= track.length * 2; back++) {
    if (!velocity((pos - back) % track.length)) continue
    if (recent >= 0) return (back - recent) * stepTicks / MUSIC_PPQ
    recent = back
  }
  return 0
}

export function beatStrength(music: MusicSection, source: Extract<ControlSource, { kind: 'step-envelope' }>, localTick: number, open: boolean): number {
  if (!open) return 0
  const strength = source.fadeBeats ? Math.min(1, localTick / MUSIC_PPQ / source.fadeBeats) : 1
  return beatMaterial(music, source, localTick) * strength
}

type BeatControl = Extract<ControlSource, { kind: 'step-envelope' }>
export function performanceValue(music: MusicSection, id: string, src: BeatControl, globalTick: number): number {
  const score = src.score
  const sample = (tick: number) => {
    const cue = score ? cueAt(score.cues, tick) : null
    if (cue?.mode === 'manual') return cue.value
    const local = tick * (src.rate ?? 1)
    let beat = Math.floor(local / MUSIC_PPQ)
    if (cue?.mode === 'auto') {
      while (beat >= 0 && !(cue.beats & (1 << (beat % 4)))) beat--
      const value = beat < 0 ? cue.low : cue.low + (cue.high - cue.low) * seeded(music.seed, src.trackId, id, beat, 'link-auto')
      return value
    }
    return beatStrength(music, src, local, gateAtBeat(music.seed, id, src, beat))
  }
  const dry = sample(globalTick), echo = score?.echo
  if (!echo) return dry
  let sum = dry, weight = 1, gain = 1
  for (let i = 1; i <= echo.repeats; i++) {
    const at = globalTick - i * echo.delay * MUSIC_PPQ
    gain *= echo.feedback
    if (at < 0 || gain === 0) break
    sum += gain * sample(at)
    weight += gain
  }
  return sum / weight
}

export interface BlendLinks { inputs: BlendInputLink[]; outputs: BlendOutputLink[] }

/** 음악 연주 값 입히기: 문서는 그대로 두고 엔진에 보낼 사본에만 값을 넣음(기존 setModuleParam — 범위 검사 같음) */
export function musicPerformCopy(music: MusicSection, overrides: ReadonlyMap<string, { trackId: string | 'ret'; moduleId: string; param: string; value: number }>): MusicSection {
  let m = music
  for (const o of overrides.values()) {
    try { m = setModuleParam(m, o.trackId, o.moduleId, o.param, o.value) } catch { /* 모듈이 지워졌으면 그 값은 버림 */ }
  }
  return m
}

// ------------------------------------------------------------------ 잇기 실행기
export interface BlendLinkDeps {
  /** 사이드카에 요청 하나(답은 언젠가 — 늦을 수 있음) */
  send(req: SidecarRequest): Promise<SidecarReply>
  nowMs(): number
  /** 지금 작품 세대(작품을 바꿔 열거나 다시 가져오면 work가 바뀜) */
  gen(): Gen
  /** 3D에서 온 값을 음악 연주 값으로(앱이 musicPerformCopy → transport.update) */
  onMusicParam(target: BlendOutputLink['target'], value: number, measure: Measure): void
  /** 평가 메시가 오면(뷰포트) — 선택 */
  onEvaluated?(reply: Extract<SidecarReply, { type: 'evaluated' }>): void
}
export interface BlendLinkOptions { minIntervalMs?: number; staleMs?: number; musicMinIntervalMs?: number }
export interface BlendLinkStats {
  sent: number; coalesced: number; replies: number; staleDropped: number; lateTimedOut: number; errors: number; musicSent: number
  lastRttMs: number | null
  /** 마지막으로 음악에 보낸 3D 값의 출처 요청 번호(검증: 늦은 답이 덮지 않음) */
  lastAppliedSeq: number
}

export class BlendLink {
  readonly stats: BlendLinkStats = { sent: 0, coalesced: 0, replies: 0, staleDropped: 0, lateTimedOut: 0, errors: 0, musicSent: 0, lastRttMs: null, lastAppliedSeq: -1 }
  private links: BlendLinks
  private readonly d: BlendLinkDeps
  private readonly minIntervalMs: number
  private readonly staleMs: number
  private readonly musicMinIntervalMs: number
  private nextId = 1
  /** 이 계층이 보낸 요청 번호(같은 세대 안 순서) — 답의 seq와 비교 */
  private seq = 0
  private inflight: { id: number; seq: number; at: number } | null = null
  /** 보내지 못하고 기다리는 마지막 값들(입력 id → 값) */
  private pending = new Map<string, number>()
  private lastSentAt = -Infinity
  private lastMusicAt = new Map<string, number>()
  private newestAppliedSeq = -1
  constructor(links: BlendLinks, deps: BlendLinkDeps, opt: BlendLinkOptions = {}) {
    this.links = links; this.d = deps
    this.minIntervalMs = opt.minIntervalMs ?? 33
    this.staleMs = opt.staleMs ?? 1500
    this.musicMinIntervalMs = opt.musicMinIntervalMs ?? 50
  }
  private lastAreas = new Map<string, number>()
  private beatHistory = new Map<string, Map<number, boolean>>()
  private lastBeat = new Map<string, number>()
  clearHistory() { this.beatHistory.clear(); this.lastBeat.clear(); this.lastAreas.clear(); this.newestAppliedSeq = this.seq }
  captureGateLoop(id: string, beat: number): boolean[] | null {
    const history = this.beatHistory.get(id)
    const pattern = Array<boolean>(4)
    for (let i = beat - 4; i < beat; i++) {
      const open = history?.get(i)
      if (open === undefined) return null
      pattern[i % 4] = open
    }
    return pattern
  }
  setLinks(l: BlendLinks) { this.links = l; this.pending.clear(); this.clearHistory() }
  /** 바깥 'value' 신호 하나를 넣음(0..1) */
  feedValue(label: string, v: number) { for (const l of this.links.inputs) if (l.source.kind === 'value' && l.source.label === label) this.pending.set(l.id, mapRange(v, l.map)) }
  /** 시퀀서 위치로 박 봉우리 입력을 모두 다시 계산해 넣음 */
  feedMusic(music: MusicSection, heardTick: number) {
    for (const link of this.links.inputs) {
      const src = link.source
      if (src.kind !== 'step-envelope') continue
      const layerTick = Math.max(0, heardTick) * (src.rate ?? 1)
      const position = layerTick / MUSIC_PPQ, beat = Math.floor(position)
      const previous = this.lastBeat.get(link.id)
      if (previous !== undefined && (beat < previous || beat > previous + 1)) this.beatHistory.delete(link.id)
      this.lastBeat.set(link.id, beat)
      const open = gateAtBeat(music.seed, link.id, src, beat)
      let history = this.beatHistory.get(link.id)
      if (!history) { history = new Map(); this.beatHistory.set(link.id, history) }
      history.delete(beat - 5); history.set(beat, open)
      const envelope = src.score ? performanceValue(music, link.id, src, Math.max(0, heardTick)) : beatStrength(music, src, layerTick, open)
      const value = mapRange(envelope, link.map)
      const area = this.lastAreas.get(link.ref.object), mix = src.score?.areaMix ?? 0
      const measured = area === undefined ? value : link.map.outMin + (link.map.outMax - link.map.outMin) * (area / (1 + area))
      this.pending.set(link.id, value + mix * (measured - value))
    }
  }
  /** 바퀴마다 부름(화면 rAF 또는 타이머) — 보낼 때가 됐으면 최신 값을 한 요청으로 보냄. 기다리지 않음 */
  tick(): void {
    const now = this.d.nowMs()
    if (this.inflight && now - this.inflight.at > this.staleMs) { this.stats.lateTimedOut++; this.inflight = null } // 막히지 않게: 답은 와도 seq로 걸러짐
    if (this.inflight || !this.pending.size || now - this.lastSentAt < this.minIntervalMs) { if (this.pending.size && this.inflight) this.stats.coalesced++; return }
    const edits = [...this.pending].flatMap(([id, value]) => { const l = this.links.inputs.find((x) => x.id === id); return l ? [{ op: 'set-interface' as const, ref: l.ref, input: l.input, value }] : [] })
    this.pending.clear()
    if (!edits.length) return
    const measures = [...new Set(this.links.outputs.map((o) => o.measure))]
    const gen: Gen = { work: this.d.gen().work, seq: ++this.seq }
    const editId = this.nextId++, evalId = this.nextId++
    this.inflight = { id: evalId, seq: gen.seq, at: now }
    this.lastSentAt = now; this.stats.sent++
    const objects = [...new Set(this.links.outputs.map((o) => o.object))]
    const feedback = this.links.inputs.filter(l => l.source.kind === 'step-envelope' && l.source.score?.areaMix)
    if (feedback.length && !measures.includes('area')) measures.push('area')
    for (const l of feedback) if (!objects.includes(l.ref.object)) objects.push(l.ref.object)
    void this.d.send({ id: editId, gen, type: 'edit', edits })
      .then((r) => {
        if (!r.ok) return { ...r, id: evalId }
        if (gen.seq <= this.newestAppliedSeq) {
          if (this.inflight?.id === evalId) this.inflight = null
          this.stats.staleDropped++
          return null
        }
        return this.d.send({ id: evalId, gen, type: 'evaluate', ...(objects.length ? { objects } : {}), ...(measures.length ? { measures } : {}) })
      })
      .then((r) => { if (r) this.onReply(r, now) }, () => { this.stats.errors++; if (this.inflight?.id === evalId) this.inflight = null })
  }
  private onReply(r: SidecarReply, sentAt: number) {
    if (this.inflight?.id === r.id) this.inflight = null
    if (!r.ok) { this.stats.errors++; return }
    if (r.type !== 'evaluated') return
    this.stats.replies++
    const cur: Gen = { work: this.d.gen().work, seq: this.newestAppliedSeq + 1 }
    // 낡음: 다른 작품의 답이거나 이미 더 새 요청의 답을 썼음
    if (!isCurrent(r, cur) || r.gen.seq <= this.newestAppliedSeq) { this.stats.staleDropped++; return }
    this.newestAppliedSeq = r.gen.seq
    this.stats.lastRttMs = this.d.nowMs() - sentAt
    for (const m of r.measures) if (m.name === 'area' && Number.isFinite(m.value) && m.value >= 0) this.lastAreas.set(m.object, m.value)
    this.d.onEvaluated?.(r)
    const now = this.d.nowMs()
    for (const o of this.links.outputs) {
      const m = r.measures.find((x) => x.name === o.measure && x.object === o.object)
      if (!m) continue
      const key = `${o.target.trackId}:${o.target.moduleId}:${o.target.param}`
      if (now - (this.lastMusicAt.get(key) ?? -Infinity) < this.musicMinIntervalMs) continue
      this.lastMusicAt.set(key, now)
      this.stats.musicSent++; this.stats.lastAppliedSeq = r.gen.seq
      this.d.onMusicParam(o.target, mapRange(m.value, o.map), m)
    }
  }
  /**
   * SEMPORT-05(코드로 — 있는 잇기의 결함): 이 잇기가 보낸 평가가 아니어도(그물·사람 편집·타임라인이 장면을 몬 평가) 사이드카가 **실제로 평가한** 대표 값을
   * 나오는 잇기(3D → 음악·Pd)로 보낸다. 전에는 들어가는 잇기가 보낸 평가의 답에서만 나와, 장면을 다른 길이 움직이면 3D → Pd가 멈춰 있었다(진짜 bpy e2e로 찾음).
   * 같은 받는 곳은 musicMinIntervalMs마다 한 번(onReply와 같은 규칙) · 값이 없거나 수가 아니면 보내지 않음(지어내지 않음).
   */
  feedEvaluated(measures: readonly Measure[]): number {
    const now = this.d.nowMs(); let sent = 0
    for (const o of this.links.outputs) {
      const m = measures.find((x) => x.name === o.measure && x.object === o.object)
      if (!m || !Number.isFinite(m.value)) continue
      const key = `${o.target.trackId}:${o.target.moduleId}:${o.target.param}`
      if (now - (this.lastMusicAt.get(key) ?? -Infinity) < this.musicMinIntervalMs) continue
      this.lastMusicAt.set(key, now)
      this.stats.musicSent++; sent++
      this.d.onMusicParam(o.target, mapRange(m.value, o.map), m)
    }
    return sent
  }
  /** 왕복으로 추정한 실행 시각 오차(±RTT/2) — 공통 시간표 외부 실행기와 같은 근거. 없으면 null(지어내지 않음) */
  estimatedErrorMs(): number | null { return this.stats.lastRttMs === null ? null : this.stats.lastRttMs / 2 }
}

// ------------------------------------------------------------------ 느린 가짜 사이드카(시험·예제 미리보기용 — 화면 제품 경로에는 쓰지 않음)
/**
 * 사이드카를 흉내 냄: 받은 인터페이스 값으로 '가지' 메시의 면적·높이를 결정적으로 계산(실제 Blender 아님 — 시험 전용, 이름에 fake).
 * delayMs로 답을 늦춤 · delayFor로 요청마다 다르게(먼저 보낸 것이 나중에 오게) 할 수 있음.
 */
export function fakeSlowSidecar(opt: { delayMs?: number | ((req: SidecarRequest) => number); setTimer?: (ms: number, f: () => void) => unknown } = {}) {
  const state = new Map<string, number>()
  const log: SidecarRequest[] = []
  const later = (ms: number, f: () => void) => (opt.setTimer ?? ((m, g) => setTimeout(g, m)))(ms, f)
  const send = (req: SidecarRequest): Promise<SidecarReply> => new Promise((done) => {
    log.push(req)
    const ms = typeof opt.delayMs === 'function' ? opt.delayMs(req) : (opt.delayMs ?? 0)
    later(ms, () => {
      if (req.type === 'edit') { for (const e of req.edits) if (e.op === 'set-interface' && typeof e.value === 'number') state.set(e.input, e.value); done({ id: req.id, gen: req.gen, ok: true, type: 'done' }); return }
      if (req.type === 'evaluate') {
        const spread = state.get('Spread') ?? 0.2
        const area = branchArea(spread), height = 1 + 2 * spread
        done({ id: req.id, gen: req.gen, ok: true, type: 'evaluated', meshes: [], measures: [{ name: 'area', object: 'Branches', value: area }, { name: 'bbox-height', object: 'Branches', value: height }], ms })
        return
      }
      done({ id: req.id, gen: req.gen, ok: true, type: 'done' })
    })
  })
  return { send, log, state }
}
/** 가짜 사이드카의 면적 식(시험이 기대값을 계산할 때도 씀) */
export const branchArea = (spread: number) => 0.5 + 3 * spread * spread
