/**
 * WORLD-TIME-01(사용자 2026-11-21 15:27 "모든 워크스테이션에서 다 호환이 되는 그 월드 타임라인 … 시퀀서랑 연동이 돼야 돼"): 월드 시계 실행기.
 *  1) 운전대: 음악 재생기(소리 시계)를 월드 시계(loop/world-clock.ts)에 물림 — 타임라인의 재생·멈추기·옮기기 = 시퀀서의 재생·멈추기·그 박부터.
 *     시퀀서 화면에서 재생해도 같은 시계(월드 시계가 재생기를 읽음).
 *  2) 따라가기: 월드 시간(초·박·템포·재생 중)을 다른 프로그램에 보냄 —
 *     앱 안 Blender: 장면 프레임 = 시작 프레임 + 초 × fps(사이드카 frame · 쉴 때만 · 약 8번/초) · TouchDesigner·Max: OSC /cw/world/seconds·beat·bpm·playing(약 20번/초)
 *     · Pure Data(앱 안): Pd 트랙마다 [r cw_time] [r cw_beat] [r cw_bpm] [r cw_play] — 소리 엔진의 재생기가 블록마다 보냄(이 실행기는 상태만 · ART-TIDEWELL-01).
 *     받았는지는 모름(UDP) — 상태에는 '보냄'과 '이어짐/안 이어짐'만 정직하게.
 * LAT-COMP-01: TD·Max·앱 안 Blender로 보내는 월드 시간은 그 앱의 보정 값(lat-comp-run — 끔·잰 값·직접 ms)만큼 **앞선 시간**(재생 중일 때만 · 템포 지도·반복대로).
 *  앱 안 Blender 프레임 맞춤의 왕복(보냄→답)은 Blender 지연 표본으로 넣음. Pd(앱 안)는 소리 엔진이 블록마다 보내므로 손대지 않음.
 * STIME-01: 결과 화면의 계산 시계도 재생 중에는 월드 초를 따름(app/transport-follow.ts resultClockStep — 예전 ASSUMPTION WORLD-RESULT-CLOCK 끝) · 되풀이 구간은 하나(model/world-loop.ts) — 재생기가 샘플 단위로 넘김.
 */
import type { DocumentStore } from '../model/history.ts'
import { isBlendNode } from '../model/blend.ts'
import type { Project } from '../model/types.ts'
import { worldClock, type WorldState } from '../loop/world-clock.ts'
import { structureStores } from '../loop/td-structure.ts'
import { musicTransport } from './music-shared.ts'
import { blendLinkRun, playMusicOf } from './blend-link-run.ts'
import { seqOutRun } from './seq-out-run.ts'
import { blendSync } from './blend-client.ts'
import { arrangePos } from './arrange-view-state.ts'
import { blendRt } from './blend-rt-run.ts'
import { latCompRun } from './lat-comp-run.ts'
import { aheadWorld, type LatApp } from '../loop/lat-comp.ts'
import { loopToBeats, worldLoop } from '../model/world-loop.ts'

export const TICKS_PER_BEAT = 3840
const PULSE_MS = 33, OSC_MS = 50, BLENDER_MS = 120
/** RT-VIEW-01 · RT3: 실시간 화면이 트랙으로 시간을 그리는 동안(재생 중) 장면 프레임 맞춤(맞춤 바퀴 — 장면 전체 평가)은 이 간격으로만.
 * ASSUMPTION RT-SCENE-FOLLOW: 화면은 트랙·지오메트리 프레임이 매 틱 따라가고, 사이드카의 '지금 프레임'(재기·렌더·잇기 평가가 쓰는 것)은 1 s마다 · 멈추면 바로 */
const BLENDER_RT_PLAY_MS = 1000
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
  private playerLoops = false
  private worldStop = false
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
    const sync = () => { const p = this.doc(); if (!p) return; const tl = p.timeline, loop = worldLoop(p)
      // STIME-01: 되풀이 구간은 작품에 하나(model/world-loop.ts) — 재생기가 늘 샘플 단위로 넘김(타임라인 구간도 · 예전 WORLD-LOOP-GAP의 다시 켜기 없음)
      this.playerLoops = !!loop
      // INTERPLAY-01 결함(코드로): 시퀀서 출력(SEQ-OUT-01)이 음악 편집 화면이 열려 있을 때만 음악을 알았음 → 타임라인 재생에서 TD·Max로 안 나감. 작품이 바뀔 때마다 여기서도 알림(편집 화면과 같은 식)
      seqOutRun.setMusic(p.music ? playMusicOf(p) : null)
      worldClock.setTempo(tl?.tempo ?? [{ atBeat: 0, bpm: p.music?.bpm ?? p.timing?.bpm ?? 120 }], tl?.beatsPerBar ?? p.timing?.beatsPerBar ?? 4, loopToBeats(loop)) }
    this.unsubStore = store.subscribe(sync); sync()
    worldClock.setDriver({
      playing: () => musicTransport.state === 'playing' || musicTransport.state === 'starting',
      positionBeats: () => (musicTransport.state === 'playing' ? (this.playerLoops ? Math.max(0, musicTransport.heardTickSmooth() / TICKS_PER_BEAT) : Math.max(this.startBeat, musicTransport.heardTickSmooth() / TICKS_PER_BEAT)) : musicTransport.state === 'starting' ? this.startBeat : null),
      play: async (from) => {
        const p = this.doc(); if (!p) return
        this.startBeat = from
        musicTransport.setWork(p.id); await musicTransport.play(blendLinkRun.perform(playMusicOf(p)), Math.round(from * TICKS_PER_BEAT))
      },
      stop: () => { this.worldStop = true; try { musicTransport.stop() } finally { this.worldStop = false } },
    })
    // 시퀀서 화면에서 직접 재생을 시작하면 그 시작 자리를 모름 → 재생기가 켜지는 순간의 자리(0 이상)를 그대로 읽음
    let rolling = false
    const unTransport = musicTransport.subscribe(() => {
      const on = musicTransport.state === 'playing' || musicTransport.state === 'starting'
      if (!on) this.startBeat = 0
      worldClock.pulse()
      // ASSUMPTION WORLD-STOP-MARKER: 시퀀서 화면의 정지 = 재생 선이 편곡의 시작 자리(arrangePos)로 돌아감(다시 재생하면 같은 자리부터 — 시퀀서의 예전 동작 그대로).
      //   타임라인의 멈추기(월드 시계) = 그 자리에 머묾 → 시작 자리도 그 자리로(이어서 재생).
      if (rolling && !on) {
        if (this.worldStop) arrangePos.set(Math.round(worldClock.get().positionBeats * TICKS_PER_BEAT))
        else { const b = arrangePos.get() / TICKS_PER_BEAT; if (Math.abs(worldClock.get().positionBeats - b) > 1e-6) worldClock.seek(b) }
      }
      rolling = on
    })
    // ARRANGE-01 ↔ 월드 시계(계약 1·2): 편곡의 재생 시작 자리(arrangePos · 틱)와 월드 시계의 잡아 둔 자리는 같은 수 — 멈춰 있을 때 어느 쪽에서 옮겨도 같이 감
    const unArr = arrangePos.subscribe(() => { const w = worldClock.get(), b = arrangePos.get() / TICKS_PER_BEAT; if (!w.playing && Math.abs(w.positionBeats - b) > 1e-6) worldClock.seek(b) })
    let wasRolling = false // 재생 → 멈춤으로 바뀌는 그 알림은 건너뜀(멈춘 자리가 시작 자리를 덮지 않게 — 아래 WORLD-STOP-MARKER가 되돌림)
    const unClock = worldClock.subscribe(() => { const w = worldClock.get(), t = Math.round(w.positionBeats * TICKS_PER_BEAT), skip = wasRolling; wasRolling = w.playing; if (!w.playing && !skip && arrangePos.get() !== t) arrangePos.set(t) })
    this.timer ??= setInterval(() => this.frame(), PULSE_MS)
    return () => { unTransport(); unArr(); unClock(); if (this.store === store) { this.unsubStore?.(); this.unsubStore = null; this.store = null; worldClock.setDriver(null); if (this.timer) { clearInterval(this.timer); this.timer = null } } }
  }

  private frame() {
    worldClock.pulse()
    const w = worldClock.get()
    const now = Date.now()
    // 반복 구간: 재생기가 샘플 단위로 넘김(STIME-01) — 여기서 다시 켜지 않음
    const key = `${w.playing ? 1 : 0}|${w.positionBeats.toFixed(4)}|${w.bpm}`
    const changed = key !== this.lastSent
    if (changed && now - this.lastOsc >= OSC_MS) { this.lastOsc = now; this.lastSent = key; this.sendOsc(w); this.pdRow() }
    else if (!changed) this.status()
    const rtNode = w.playing ? this.blendNodeId() : null
    const gap = rtNode && blendRt.status(rtNode)?.tracks === 'ready' ? BLENDER_RT_PLAY_MS : BLENDER_MS
    if (now - this.lastBlender >= gap && Math.abs(w.positionSeconds - this.lastBlenderSec) > 1e-4) { this.lastBlender = now; this.sendBlender(w) }
  }
  /** 보낼 것이 없을 때도 '이어짐/안 이어짐'은 맞게 */
  private status() {
    const p = this.doc()
    // WORLD-UDP-01: 보내기는 다리(구조) 연결과 무관(아래 sendOsc) — 여기서는 데스크톱이 아니면 '안 보냄'만, 그 밖은 보낸 줄 상태를 그대로 둠
    for (const [app, src] of [['td', 'td'], ['max', 'max']] as const) {
      if (!bridge()?.streamSeq) { this.setRow(app, { state: 'off', why: '데스크톱 앱에서만 보내요' }); continue }
      if (this.view[app].sent) continue // 한 번이라도 보냈으면 보낸 결과 글을 그대로
      const linked = !!structureStores[src].get()?.structure
      this.setRow(app, { state: 'following', why: linked ? '이어짐 — 타임라인이 움직이면 보내요' : `타임라인이 움직이면 UDP로 보내요(${app === 'td' ? 'TouchDesigner' : 'Max'} 다리는 안 이어짐 — 받는 패치가 있으면 따라가요)` })
    }
    const pd = p?.music?.tracks.filter((t) => t.pd).length ?? 0
    if (!pd) this.setRow('pd', { state: 'off', why: 'Pd 트랙이 없어요' }); else if (this.view.pd.state === 'off') this.setRow('pd', { state: 'following', why: `Pd 트랙 ${pd}개 — 재생 중에 [r cw_time]…로 보내요` })
    const scene = p ? Object.values(p.composition.nodes).some(isBlendNode) : false
    if (!scene) this.setRow('blender', { state: 'off', why: '앱 안 3D 장면이 없어요' })
  }
  /** 그 앱이 받을 때의 월드 시간(보정 끔이면 그대로) */
  private ahead(w: WorldState, app: LatApp): WorldState { return aheadWorld(w, worldClock.tempo(), latCompRun.lead(app).ms) }
  private messages(w: WorldState) {
    return [{ address: '/cw/world/seconds', args: [Math.min(1e6, w.positionSeconds)] }, { address: '/cw/world/beat', args: [Math.min(1e6, w.positionBeats)] }, { address: '/cw/world/bpm', args: [w.bpm] }, { address: '/cw/world/playing', args: [w.playing ? 1 : 0] }]
  }
  private sendOsc(w: WorldState) {
    const b = bridge()
    for (const [app, src, target] of [['td', 'td', 'touchdesigner'], ['max', 'max', 'max']] as const) {
      const name = app === 'td' ? 'TouchDesigner' : 'Max'
      if (!b?.streamSeq) { this.setRow(app, { state: 'off', why: '데스크톱 앱에서만 보내요' }); continue }
      // WORLD-UDP-01(PC 11-24 "타임라인에 대놓고 맥스 안따라감"): 월드 시간은 UDP(TD 7401 · Max 7405)라 받는 패치([udpreceive 7405] 등)만 있으면 들린다 —
      // 예전에는 다리(구조 7424·TD 그림 다리)가 붙어 있을 때만 보내 다리가 멈추면 Max·TD 패치가 박을 영영 못 받았음. 이제 늘 보내고, 다리 상태는 글로만.
      const linked = !!structureStores[src].get()?.structure
      const why = linked ? '보냄(받았는지는 모름 · /cw/world/…)' : `보냄(받았는지는 모름 · /cw/world/…) · ${name} 다리는 안 이어짐 — 받는 패치가 있으면 따라가요`
      b.streamSeq({ target, messages: this.messages(this.ahead(w, target)) }).then(
        (r) => { if (r.status === 'streamed-unconfirmed' || r.status === 'ok') this.setRow(app, { state: 'following', why, sent: this.view[app].sent + 4 }); else this.setRow(app, { state: 'off', why: r.note ?? r.status }) },
        (e: unknown) => this.setRow(app, { state: 'off', why: e instanceof Error ? e.message : String(e) }))
    }
  }
  /** Pd 줄 상태만(보내기는 소리 엔진 — ART-TIDEWELL-01) */
  private pdRow() {
    const tracks = this.doc()?.music?.tracks.filter((t) => t.pd) ?? []
    if (!tracks.length) { this.setRow('pd', { state: 'off', why: 'Pd 트랙이 없어요' }); return }
    if (musicTransport.state !== 'playing') { this.setRow('pd', { state: 'following', why: `Pd 트랙 ${tracks.length}개 — 재생 중에만 받아요(소리 엔진이 켜져 있을 때)` }); return }
    // ART-TIDEWELL-01: 보내기는 소리 엔진의 재생기(loop/music-player.ts pdClock)가 블록마다 한다 — 여기서 또 보내면 늦은(메인 스레드) 값이 끼어 박이 뒤로 감
    this.setRow('pd', { state: 'following', why: `Pd 트랙 ${tracks.length}개 — 소리 엔진이 블록마다 보내요([r cw_time] [r cw_beat] [r cw_bpm] [r cw_play])`, sent: this.view.pd.sent + 4 * tracks.length })
  }
  private blendNodeId(): string | null { const p = this.doc(); return (p ? Object.values(p.composition.nodes).find(isBlendNode)?.id : null) ?? null }
  private sendBlender(w: WorldState) {
    const p = this.doc(), node = p ? Object.values(p.composition.nodes).find(isBlendNode) : undefined
    if (!node) { this.setRow('blender', { state: 'off', why: '앱 안 3D 장면이 없어요' }); return }
    if (this.blenderBusy) return
    this.blenderBusy = true
    const sec = w.positionSeconds, t0 = performance.now()
    void blendSync.frame(node.id, this.ahead(w, 'blender').positionSeconds).then((r) => {
      this.blenderBusy = false
      if (r) { latCompRun.record('blender', performance.now() - t0); this.lastBlenderSec = sec; this.setRow('blender', { state: 'following', why: `장면 프레임 ${r.frame}(${Math.round(r.fps * 100) / 100}fps)`, sent: this.view.blender.sent + 1 }) }
      else if (this.view.blender.state === 'off') this.setRow('blender', { state: 'off', why: '앱 안 Blender가 지금 이 장면을 열고 있지 않거나 바빠요' })
    })
  }
}

export const worldRun = new WorldRun()
;(globalThis as unknown as { __cwWorld?: unknown }).__cwWorld = { clock: worldClock, run: worldRun }
