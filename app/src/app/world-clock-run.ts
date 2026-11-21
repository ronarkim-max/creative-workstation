/**
 * WORLD-TIME-01(사용자 2026-11-21 15:27 "모든 워크스테이션에서 다 호환이 되는 그 월드 타임라인 … 시퀀서랑 연동이 돼야 돼"): 월드 시계 실행기.
 *  1) 운전대: 음악 재생기(소리 시계)를 월드 시계(loop/world-clock.ts)에 물림 — 타임라인의 재생·멈추기·옮기기 = 시퀀서의 재생·멈추기·그 박부터.
 *     시퀀서 화면에서 재생해도 같은 시계(월드 시계가 재생기를 읽음).
 *  2) 따라가기: 월드 시간(초·박·템포·재생 중)을 다른 프로그램에 보냄 —
 *     앱 안 Blender: 장면 프레임 = 시작 프레임 + 초 × fps(사이드카 frame · 쉴 때만 · 약 8번/초) · TouchDesigner·Max: OSC /cw/world/seconds·beat·bpm·playing(약 20번/초)
 *     · Pure Data(앱 안): Pd 트랙마다 [r cw_time] [r cw_beat] [r cw_bpm] [r cw_play].
 *     받았는지는 모름(UDP) — 상태에는 '보냄'과 '이어짐/안 이어짐'만 정직하게.
 * ASSUMPTION WORLD-RESULT-CLOCK: 결과 화면의 계산 시계(쉬지 않고 흐르는 초)는 그대로 둔다 — 월드 타임라인이 움직이는 것은 시퀀서·값 레인·다른 프로그램.
 */
import type { DocumentStore } from '../model/history.ts'
import { isBlendNode } from '../model/blend.ts'
import type { Project } from '../model/types.ts'
import { worldClock, type WorldState } from '../loop/world-clock.ts'
import { structureStores } from '../loop/td-structure.ts'
import { musicTransport } from './music-shared.ts'
import { blendLinkRun, playMusicOf } from './blend-link-run.ts'
import { blendSync } from './blend-client.ts'

export const TICKS_PER_BEAT = 3840
const PULSE_MS = 33, OSC_MS = 50, BLENDER_MS = 120
export type FollowApp = 'blender' | 'td' | 'max' | 'pd'
export interface FollowRow { state: 'following' | 'off'; why: string; sent: number }
export type FollowView = Record<FollowApp, FollowRow>
const OFF = (why: string): FollowRow => ({ state: 'off', why, sent: 0 })
const INITIAL: FollowView = { blender: OFF('앱 안 3D 장면이 없어요'), td: OFF('TouchDesigner가 이어져 있지 않아요'), max: OFF('Max가 이어져 있지 않아요'), pd: OFF('Pd 트랙이 없어요') }

type Bridge = { streamSeq?: (x: { target: 'touchdesigner' | 'max'; messages: { address: string; args: number[] }[] }) => Promise<{ status: string; note?: string }> }
const bridge = (): Bridge | undefined => (globalThis as unknown as { creativeConnections?: Bridge }).creativeConnections

class WorldRun {
  private store: DocumentStore | null = null
  private unsubStore: (() => void) | null = null
  private timer: ReturnType<typeof setInterval> | null = null
  private startBeat = 0
  private view: FollowView = INITIAL
  private subs = new Set<() => void>()
  private lastOsc = 0; private lastBlender = 0; private lastSent = ''; private blenderBusy = false; private lastBlenderSec = -1
  subscribe = (f: () => void) => { this.subs.add(f); return () => { this.subs.delete(f) } }
  getView = () => this.view
  private setRow(app: FollowApp, row: Partial<FollowRow>) {
    const cur = this.view[app], next = { ...cur, ...row }
    if (next.state === cur.state && next.why === cur.why && next.sent === cur.sent) return
    this.view = { ...this.view, [app]: next }; this.subs.forEach((f) => f())
  }
  private doc(): Project | null { return this.store?.getSnapshot().document ?? null }

  /** 화면이 지금 작품 저장소를 알려 줌(작품이 바뀌면 템포·반복을 월드 시계에) */
  attach(store: DocumentStore): () => void {
    this.unsubStore?.(); this.store = store
    this.lastOsc = 0; this.lastBlender = 0; this.lastSent = ''; this.lastBlenderSec = -1; this.blenderBusy = false // 새로 물릴 때마다 보냄 기록을 비움
    const sync = () => { const p = this.doc(); if (!p) return; const tl = p.timeline; worldClock.setTempo(tl?.tempo ?? [{ atBeat: 0, bpm: p.music?.bpm ?? p.timing?.bpm ?? 120 }], tl?.beatsPerBar ?? p.timing?.beatsPerBar ?? 4, tl?.loop ?? null) }
    this.unsubStore = store.subscribe(sync); sync()
    worldClock.setDriver({
      playing: () => musicTransport.state === 'playing' || musicTransport.state === 'starting',
      positionBeats: () => (musicTransport.state === 'playing' ? Math.max(this.startBeat, musicTransport.heardTickSmooth() / TICKS_PER_BEAT) : musicTransport.state === 'starting' ? this.startBeat : null),
      play: async (from) => {
        const p = this.doc(); if (!p) return
        this.startBeat = from
        await musicTransport.play(blendLinkRun.perform(playMusicOf(p)), Math.round(from * TICKS_PER_BEAT))
      },
      stop: () => musicTransport.stop(),
    })
    // 시퀀서 화면에서 직접 재생을 시작하면 그 시작 자리를 모름 → 재생기가 켜지는 순간의 자리(0 이상)를 그대로 읽음
    const unTransport = musicTransport.subscribe(() => { if (musicTransport.state !== 'playing' && musicTransport.state !== 'starting') this.startBeat = 0; worldClock.pulse() })
    this.timer ??= setInterval(() => this.frame(), PULSE_MS)
    return () => { unTransport(); if (this.store === store) { this.unsubStore?.(); this.unsubStore = null; this.store = null; worldClock.setDriver(null); if (this.timer) { clearInterval(this.timer); this.timer = null } } }
  }

  private frame() {
    worldClock.pulse()
    let w = worldClock.get()
    const now = Date.now()
    // 반복 구간: 끝을 넘으면 처음으로(ASSUMPTION WORLD-LOOP-GAP: 재생기를 그 박부터 다시 켬 — 넘어가는 순간 아주 짧게 끊길 수 있음, 샘플 단위 이음매 아님)
    if (w.playing && w.loop && w.positionBeats >= w.loop.startBeat + w.loop.lengthBeats) { worldClock.seek(w.loop.startBeat); w = worldClock.get() }
    const key = `${w.playing ? 1 : 0}|${w.positionBeats.toFixed(4)}|${w.bpm}`
    const changed = key !== this.lastSent
    if (changed && now - this.lastOsc >= OSC_MS) { this.lastOsc = now; this.lastSent = key; this.sendOsc(w); this.sendPd(w) }
    else if (!changed) this.status()
    if (now - this.lastBlender >= BLENDER_MS && Math.abs(w.positionSeconds - this.lastBlenderSec) > 1e-4) { this.lastBlender = now; this.sendBlender(w) }
  }
  /** 보낼 것이 없을 때도 '이어짐/안 이어짐'은 맞게 */
  private status() {
    const p = this.doc()
    for (const [app, src] of [['td', 'td'], ['max', 'max']] as const) { const on = !!structureStores[src].get()?.structure; if (!on) this.setRow(app, { state: 'off', why: app === 'td' ? 'TouchDesigner가 이어져 있지 않아요' : 'Max가 이어져 있지 않아요' }); else if (this.view[app].state === 'off') this.setRow(app, { state: 'following', why: '이어짐 — 타임라인이 움직이면 보내요' }) }
    const pd = p?.music?.tracks.filter((t) => t.pd).length ?? 0
    if (!pd) this.setRow('pd', { state: 'off', why: 'Pd 트랙이 없어요' }); else if (this.view.pd.state === 'off') this.setRow('pd', { state: 'following', why: `Pd 트랙 ${pd}개 — 재생 중에 [r cw_time]…로 보내요` })
    const scene = p ? Object.values(p.composition.nodes).some(isBlendNode) : false
    if (!scene) this.setRow('blender', { state: 'off', why: '앱 안 3D 장면이 없어요' })
  }
  private messages(w: WorldState) {
    return [{ address: '/cw/world/seconds', args: [Math.min(1e6, w.positionSeconds)] }, { address: '/cw/world/beat', args: [Math.min(1e6, w.positionBeats)] }, { address: '/cw/world/bpm', args: [w.bpm] }, { address: '/cw/world/playing', args: [w.playing ? 1 : 0] }]
  }
  private sendOsc(w: WorldState) {
    const b = bridge()
    for (const [app, src, target] of [['td', 'td', 'touchdesigner'], ['max', 'max', 'max']] as const) {
      const name = app === 'td' ? 'TouchDesigner' : 'Max'
      if (!b?.streamSeq) { this.setRow(app, { state: 'off', why: '데스크톱 앱에서만 보내요' }); continue }
      if (!structureStores[src].get()?.structure) { this.setRow(app, { state: 'off', why: `${name}가 이어져 있지 않아요` }); continue }
      b.streamSeq({ target, messages: this.messages(w) }).then(
        (r) => { if (r.status === 'streamed-unconfirmed' || r.status === 'ok') this.setRow(app, { state: 'following', why: '보냄(받았는지는 모름 · /cw/world/…)', sent: this.view[app].sent + 4 }); else this.setRow(app, { state: 'off', why: r.note ?? r.status }) },
        (e: unknown) => this.setRow(app, { state: 'off', why: e instanceof Error ? e.message : String(e) }))
    }
  }
  private sendPd(w: WorldState) {
    const tracks = this.doc()?.music?.tracks.filter((t) => t.pd) ?? []
    if (!tracks.length) { this.setRow('pd', { state: 'off', why: 'Pd 트랙이 없어요' }); return }
    if (musicTransport.state !== 'playing') { this.setRow('pd', { state: 'following', why: `Pd 트랙 ${tracks.length}개 — 재생 중에만 받아요(소리 엔진이 켜져 있을 때)` }); return }
    for (const t of tracks) { musicTransport.pdSend(t.id, 'cw_time', w.positionSeconds); musicTransport.pdSend(t.id, 'cw_beat', w.positionBeats); musicTransport.pdSend(t.id, 'cw_bpm', w.bpm); musicTransport.pdSend(t.id, 'cw_play', w.playing ? 1 : 0) }
    this.setRow('pd', { state: 'following', why: `Pd 트랙 ${tracks.length}개에 보냄([r cw_time] [r cw_beat] [r cw_bpm] [r cw_play])`, sent: this.view.pd.sent + 4 * tracks.length })
  }
  private sendBlender(w: WorldState) {
    const p = this.doc(), node = p ? Object.values(p.composition.nodes).find(isBlendNode) : undefined
    if (!node) { this.setRow('blender', { state: 'off', why: '앱 안 3D 장면이 없어요' }); return }
    if (this.blenderBusy) return
    this.blenderBusy = true
    const sec = w.positionSeconds
    void blendSync.frame(node.id, sec).then((r) => {
      this.blenderBusy = false
      if (r) { this.lastBlenderSec = sec; this.setRow('blender', { state: 'following', why: `장면 프레임 ${r.frame}(${Math.round(r.fps * 100) / 100}fps)`, sent: this.view.blender.sent + 1 }) }
      else if (this.view.blender.state === 'off') this.setRow('blender', { state: 'off', why: '앱 안 Blender가 지금 이 장면을 열고 있지 않거나 바빠요' })
    })
  }
}

export const worldRun = new WorldRun()
;(globalThis as unknown as { __cwWorld?: unknown }).__cwWorld = { clock: worldClock, run: worldRun }
