/**
 * 시퀀서 출력 실행기(SEQ-OUT-01): 음악이 재생 중이고 켜진 출력이 있으면 짧은 간격으로 SeqOutPlayer를 돌려 메시지를 앱별로 보낸다.
 * TD·Max → 데스크톱 streamSeq(OSC) · Pd → 붙일 자리(registerSeqAdapter('pd', …) — PD-01이 붙임) · Blender → 앱 안 Blender 잇기가 값을 끌어감(blenderSeqValue).
 * 위치는 '지금 들리는 틱'(heardTick) — 바깥 앱 움직임이 귀에 들리는 음과 맞게. 받았는지는 모름(UDP) — 화면에 '정확도 모름'.
 */
import type { MusicSection } from '../model/music.ts'
import type { OutApp } from '../model/music-seqtypes.ts'
import { SeqOutPlayer, type SeqMsg } from '../loop/seq-out.ts'
import { musicTransport } from './music-shared.ts'

export type SeqAdapter = (msgs: SeqMsg[]) => Promise<{ status: string; note?: string }>
export interface SeqOutView { running: boolean; sent: Partial<Record<OutApp, number>>; last: Partial<Record<OutApp, string>>; errors: number
  /** 사건 틱 → 실제 보낸 순간의 늦음(ms, 화면 시계 기준 · 받는 앱 도착은 모름) — 최근 값들의 가장 큰 것 */
  lateMaxMs: number | null }

const INTERVAL_MS = 10
const adapters = new Map<OutApp, SeqAdapter>()
/** 바깥 앱 하나의 보내기 끝점을 붙임(같은 앱은 바꿔 끼움). 시험·Pd 결합이 씀 */
export function registerSeqAdapter(app: OutApp, f: SeqAdapter | null) { if (f) adapters.set(app, f); else adapters.delete(app) }

function bridgeAdapter(target: 'touchdesigner' | 'max' | 'pd'): SeqAdapter {
  return async (msgs) => {
    const b = (globalThis as unknown as { creativeConnections?: { streamSeq?: (x: { target: typeof target; messages: { address: string; args: number[] }[] }) => Promise<{ status: string; note?: string }> } }).creativeConnections
    if (!b?.streamSeq) return { status: 'no-bridge', note: '데스크톱 앱에서만 보내요' }
    let last: { status: string; note?: string } = { status: 'empty' }
    for (let i = 0; i < msgs.length; i += 64) last = await b.streamSeq({ target, messages: msgs.slice(i, i + 64).map((m) => ({ address: m.address, args: m.args })) })
    return last
  }
}

class SeqOutRun {
  private player = new SeqOutPlayer()
  private timer: ReturnType<typeof setInterval> | null = null
  private music: MusicSection | null = null
  private blender = new Map<string, number>()
  private view: SeqOutView = { running: false, sent: {}, last: {}, errors: 0, lateMaxMs: null }
  private lates: number[] = []
  /** 마지막으로 나간 틱 — 정지하면 운반 장치가 0으로 돌아가서, 정지 때 끄는 메시지에 0을 달면 바깥 앱에는 시간이 거꾸로 감(PC 밤 검사에서 잡힘) */
  private lastTick = 0
  private listeners = new Set<() => void>()
  private unsub: (() => void) | null = null
  subscribe = (f: () => void) => { this.listeners.add(f); return () => { this.listeners.delete(f) } }
  getView = () => this.view
  private set(p: Partial<SeqOutView>) { this.view = { ...this.view, ...p }; for (const f of this.listeners) f() }
  /** 화면이 지금 음악을 알려 줌(재생 중 고쳐도 다음 바퀴부터 새 값) */
  setMusic(m: MusicSection | null) {
    this.music = m
    this.unsub ??= musicTransport.subscribe(() => this.watch())
    this.watch()
  }
  /** 앱 안 Blender 잇기가 끌어가는 값(0..1) — 라벨 seq:<출력 ID> */
  blenderValues(): ReadonlyMap<string, number> { return this.blender }
  private watch() {
    const want = musicTransport.state === 'playing' && !!this.music?.outs?.some((o) => o.on)
    if (want && !this.timer) { this.lates = []; this.lastTick = 0; this.player.reset(musicTransport.heardTickSmooth()); this.timer = setInterval(() => this.frame(), INTERVAL_MS); this.set({ running: true }) }
    else if (!want && this.timer) { clearInterval(this.timer); this.timer = null; if (this.music) this.dispatch(this.player.release(this.music, Math.max(this.lastTick, musicTransport.heardTick()))); this.blender.clear(); this.set({ running: false }) }
  }
  private frame() {
    if (!this.music) return
    const now = Math.max(0, musicTransport.heardTickSmooth())
    this.lastTick = now
    const msgs = this.player.advance(this.music, now)
    // 음 사건(켬/끔·게이트)이 들리는 틱보다 얼마나 늦게 나가는가 — 화면 타이머·부하 흔들림을 숨기지 않고 보임
    const spb = 60000 / (this.music.bpm * 3840)
    for (const m of msgs) if (m.address.endsWith('/note') || m.address.endsWith('/gate') || m.app === 'blender') { this.lates.push(Math.max(0, (now - m.tick) * spb)); if (this.lates.length > 64) this.lates.shift() }
    if (msgs.length && this.lates.length) this.view = { ...this.view, lateMaxMs: Math.round(Math.max(...this.lates)) }
    this.dispatch(msgs)
  }
  private dispatch(msgs: SeqMsg[]) {
    if (!msgs.length) return
    const by = new Map<OutApp, SeqMsg[]>()
    for (const m of msgs) { if (m.app === 'blender') { this.blender.set(m.address, m.args[0]!); continue } const l = by.get(m.app) ?? []; l.push(m); by.set(m.app, l) }
    const sent = { ...this.view.sent }
    const bl = msgs.filter((m) => m.app === 'blender').length
    if (bl) sent.blender = (sent.blender ?? 0) + bl
    for (const [app, list] of by) {
      const f = adapters.get(app) ?? (app === 'blender' ? null : bridgeAdapter(app))
      if (!f) continue
      f(list).then((r) => { const s = { ...this.view.sent }; if (r.status === 'streamed-unconfirmed' || r.status === 'ok') s[app] = (s[app] ?? 0) + list.length; this.set({ sent: s, last: { ...this.view.last, [app]: r.note ?? r.status } }) },
        (e) => this.set({ errors: this.view.errors + 1, last: { ...this.view.last, [app]: e instanceof Error ? e.message : String(e) } }))
    }
    if (bl) this.set({ sent })
  }
}

export const seqOutRun = new SeqOutRun()
;(globalThis as unknown as { __cwSeqOut?: unknown }).__cwSeqOut = { run: seqOutRun, register: registerSeqAdapter }
