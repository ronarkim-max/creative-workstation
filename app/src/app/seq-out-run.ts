/**
 * 시퀀서 출력 실행기(SEQ-OUT-01): 음악이 재생 중이고 켜진 출력이 있으면 짧은 간격으로 SeqOutPlayer를 돌려 메시지를 앱별로 보낸다.
 * TD·Max → 데스크톱 streamSeq(OSC) · Pd → 앱 안 Pd 트랙의 [r cw_seq_<이름>](FX-11 — seq-out-pd.ts, 기존 Pd 다리) · Blender → 앱 안 Blender 잇기가 값을 끌어감(blenderSeqValue).
 * 위치는 '지금 들리는 틱'(heardTick) — 바깥 앱 움직임이 귀에 들리는 음과 맞게. 받았는지는 모름(UDP) — 화면에 '정확도 모름'.
 * LAT-COMP-01: 앱마다 따로 계산기(SeqOutPlayer)를 돌려, 그 앱의 보정 값(lat-comp-run — 끔·잰 값·직접 ms)만큼 **미리**(음수면 늦게) 읽어 보냄.
 *  보정이 꺼져 있으면 예전과 같음(들리는 틱 그대로).
 */
import type { MusicSection } from '../model/music.ts'
import type { OutApp } from '../model/music-seqtypes.ts'
import { SeqOutPlayer, type SeqMsg } from '../loop/seq-out.ts'
import { musicTransport } from './music-shared.ts'
import { latCompRun } from './lat-comp-run.ts'
import { leadTicks } from '../loop/lat-comp.ts'
import { pdSeqAdapter } from './seq-out-pd.ts'

export type SeqAdapter = (msgs: SeqMsg[]) => Promise<{ status: string; note?: string; sent?: number }> // sent: 실제로 넘긴 수(없으면 받은 목록 전체)
export interface SeqOutView { running: boolean; sent: Partial<Record<OutApp, number>>; last: Partial<Record<OutApp, string>>; errors: number
  /** 사건 틱 → 실제 보낸 순간의 늦음(ms, 화면 시계 기준 · 받는 앱 도착은 모름) — 최근 값들의 가장 큰 것 */
  lateMaxMs: number | null
  /** LAT-COMP-01: 이번 바퀴에 앱마다 미리 보낸 ms(+ 앞당김 · − 늦춤 · 0 = 제때) */
  leadMs: Partial<Record<OutApp, number>> }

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
  /** 앱마다 계산기 하나(앞당김이 앱마다 달라서) */
  private players = new Map<OutApp, { p: SeqOutPlayer; last: number }>()
  private split: { src: MusicSection; by: Map<OutApp, MusicSection> } | null = null
  private timer: ReturnType<typeof setInterval> | null = null
  private music: MusicSection | null = null
  private blender = new Map<string, number>()
  private view: SeqOutView = { running: false, sent: {}, last: {}, errors: 0, lateMaxMs: null, leadMs: {} }
  private lates: number[] = []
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
    if (want && !this.timer) { this.lates = []; this.players.clear(); this.timer = setInterval(() => this.frame(), INTERVAL_MS); this.set({ running: true }) }
    else if (!want && this.timer) {
      clearInterval(this.timer); this.timer = null
      // 마지막으로 나간 틱 — 정지하면 운반 장치가 0으로 돌아가서, 정지 때 끄는 메시지에 0을 달면 바깥 앱에는 시간이 거꾸로 감(PC 밤 검사에서 잡힘)
      if (this.music) for (const [app, x] of this.players) { const m = this.byApp(this.music).get(app); if (m) this.dispatch(x.p.release(m, Math.max(x.last, musicTransport.heardTick()))) }
      this.players.clear(); this.blender.clear(); this.set({ running: false })
    }
  }
  /** 켜진 출력을 앱별로 나눈 음악(같은 음악이면 다시 안 나눔) */
  private byApp(m: MusicSection): Map<OutApp, MusicSection> {
    if (this.split?.src === m) return this.split.by
    const by = new Map<OutApp, MusicSection>()
    for (const o of (m.outs ?? []).filter((x) => x.on)) if (!by.has(o.app)) by.set(o.app, { ...m, outs: (m.outs ?? []).filter((x) => x.app === o.app) })
    this.split = { src: m, by }; return by
  }
  private frame() {
    if (!this.music) return
    const heard = Math.max(0, musicTransport.heardTickSmooth())
    const spb = 60000 / (this.music.bpm * 3840)
    const leadMs: Partial<Record<OutApp, number>> = {}
    const msgs: SeqMsg[] = []
    for (const [app, m] of this.byApp(this.music)) {
      const lead = latCompRun.lead(app).ms
      leadMs[app] = lead
      // LAT-COMP-01: 그 앱이 lead ms 뒤에 받을 것이므로 지금 lead ms 뒤의 틱까지 읽어 보냄(음수 = 늦게 — 0 아래로는 안 감)
      const look = Math.max(0, heard + leadTicks(lead, this.music.bpm))
      let x = this.players.get(app)
      if (!x) { x = { p: new SeqOutPlayer(), last: look }; x.p.reset(look); this.players.set(app, x) }
      x.last = look
      const out = x.p.advance(m, look)
      // 음 사건(켬/끔·게이트)이 겨눈 틱보다 얼마나 늦게 나가는가 — 화면 타이머·부하 흔들림을 숨기지 않고 보임
      for (const e of out) if (e.address.endsWith('/note') || e.address.endsWith('/gate') || e.app === 'blender') { this.lates.push(Math.max(0, (look - e.tick) * spb)); if (this.lates.length > 64) this.lates.shift() }
      msgs.push(...out)
    }
    for (const app of this.players.keys()) if (!(app in leadMs)) this.players.delete(app) // 꺼진 출력의 계산기는 버림
    if (msgs.length && this.lates.length) this.view = { ...this.view, lateMaxMs: Math.round(Math.max(...this.lates)) }
    if (JSON.stringify(leadMs) !== JSON.stringify(this.view.leadMs)) this.view = { ...this.view, leadMs }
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
      const f = adapters.get(app) ?? (app === 'blender' ? null : app === 'pd' ? pdSeqAdapter : bridgeAdapter(app))
      if (!f) continue
      f(list).then((r) => { const s = { ...this.view.sent }; if (r.status === 'streamed-unconfirmed' || r.status === 'ok') s[app] = (s[app] ?? 0) + (r.sent ?? list.length); this.set({ sent: s, last: { ...this.view.last, [app]: r.note ?? r.status } }) },
        (e) => this.set({ errors: this.view.errors + 1, last: { ...this.view.last, [app]: e instanceof Error ? e.message : String(e) } }))
    }
    if (bl) this.set({ sent })
  }
}

export const seqOutRun = new SeqOutRun()
;(globalThis as unknown as { __cwSeqOut?: unknown }).__cwSeqOut = { run: seqOutRun, register: registerSeqAdapter }
