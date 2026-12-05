/**
 * EMBED-TO-TD-01 (2026-11-22, 사용자 PC 실측 · "코드로" 고침 — 새 단추·패널 없음): 조수정/Tidewell에서 TD /tidewell의 picture_in은
 * /cw_probe/from_blender를 읽는데, 거기엔 **바깥 Blender 다리** 그림만 들어갔다(COMBINE-01). 작품의 장면은 앱에 든 Blender(사이드카)가
 * 그리므로 바깥 다리가 없으면 from_blender는 비고, TD는 from_app(앱 3D 무대 — 격자·작은 상자·카메라 표시)만 받았다.
 *
 * 고침: 이미 있는 COMBINE-01 스위치 "Blender 화면을 TD 안으로"(작품 links.blenderToTd — 기본 켜짐·저장·실행 취소)가 켜져 있으면
 * 내장 Blender 장면 카드가 받은 **실제 사이드카 렌더**(저절로 Solid·EEVEE 미리보기 · '최종 렌더' Cycles)를 같은 데스크톱 길
 * (blenderToTd → forwardBlenderToTd → CWB1 → from_blender · 최신 한 장만 · 같은 보낸/버린 장 수)로 보낸다.
 *
 * ASSUMPTION(EMBED-TO-TD-01):
 *  1. 규칙 = 스위치 켜짐 + 작품에 내장 장면이 있음 + 새 렌더가 옴. TD가 안 붙었으면 데스크톱이 'not-connected'라 말하고 셈하지 않음.
 *  2. 바깥 Blender 다리가 그림을 보내는 중이면(데스크톱 health 'ready') 그 실시간 그림이 from_blender를 쥐고 내장 그림은 안 보냄('external') —
 *     둘이 매 장 서로 덮지 않게. 예전 동작(바깥 다리)은 그대로.
 *  3. 보내는 것은 사이드카가 실제로 그린 그림뿐(앱 WebGL 메시 보기는 보내지 않음). 그래서 장면이 바뀌는 동안(재생·편집 중 렌더 쉼)
 *     TD는 마지막 렌더를 들고 있다 — 지금 그림이 옛것일 수 있음을 상태 글에 적는다.
 *  4. TD 쪽 한도(16..1280)에 맞춰 긴 변 1280까지 줄인다(비율 유지). 원본 그림·파일은 건드리지 않음(화면 안 사본만 줄임).
 */
import { useSyncExternalStore } from 'react'

/** TD from_blender가 받는 크기(긴 변 ≤ 1280, 두 변 ≥ 16, 비율 유지). 못 맞추면 null */
export function tdPictureSize(w: number, h: number, max = 1280, min = 16): { width: number; height: number } | null {
  if (!(w > 0 && h > 0)) return null
  const s = Math.min(1, max / Math.max(w, h))
  const width = Math.round(w * s), height = Math.round(h * s)
  return width < min || height < min ? null : { width, height }
}

export type EmbeddedToTdStatus = 'idle' | 'off' | 'sent' | 'busy' | 'not-connected' | 'external' | 'failed' | 'unavailable'
type Picture = { width: number; height: number; rgba: Uint8Array }
type Send = (x: { on: boolean; picture: Picture }) => Promise<{ status?: string }>
type Decode = (url: string) => Promise<Picture | null>

/** 보내기 결정(순수): 무엇을 해야 하나 */
export function embeddedToTdRule(x: { on: boolean; hasSender: boolean; url: string | null }): 'send' | 'off' | 'unavailable' | 'nothing' {
  if (!x.hasSender) return 'unavailable'
  if (!x.on) return 'off'
  return x.url ? 'send' : 'nothing'
}

/** data:image/png → 아래 줄부터 RGBA(TD·바깥 Blender와 같은 모양), 크기는 tdPictureSize */
export async function decodeBottomUp(url: string): Promise<Picture | null> {
  if (typeof Image === 'undefined' || typeof document === 'undefined') return null
  const im = new Image(); im.src = url
  try { await im.decode() } catch { return null }
  const size = tdPictureSize(im.naturalWidth, im.naturalHeight); if (!size) return null
  const c = document.createElement('canvas'); c.width = size.width; c.height = size.height
  const ctx = c.getContext('2d', { willReadFrequently: true }); if (!ctx) return null
  ctx.setTransform(1, 0, 0, -1, 0, size.height) // 위아래 뒤집기 → 첫 줄이 맨 아래 줄
  ctx.drawImage(im, 0, 0, size.width, size.height)
  const d = ctx.getImageData(0, 0, size.width, size.height).data
  return { ...size, rgba: new Uint8Array(d.buffer, d.byteOffset, d.byteLength) }
}

/** 내장 장면 그림 → TD 한 줄: 풀고 보내는 동안 온 새 그림은 마지막 것만 남김(쌓지 않음) */
export class EmbeddedToTd {
  status: EmbeddedToTdStatus = 'idle'
  /** 마지막으로 TD가 받은 그림(크기·언제) */
  last: { width: number; height: number; at: number } | null = null
  /** FX-13: 마지막으로 TD가 받은 그림의 주소·연결 세대(상태 글이 지금 그림·지금 연결 것인지 가림 — Codex FAIL B) */
  sentUrl: string | null = null
  sentGen = -1
  /** 지금 상태(status)가 어느 그림·어느 연결 세대의 것인가 */
  private statusUrl: string | null = null
  private statusGen = -1
  private lastGen = -1
  private working = false
  private pending: { url: string; on: boolean; gen: number } | null = null
  private lastUrl: string | null = null
  private readonly subs = new Set<() => void>()
  private readonly send: Send | undefined
  private readonly decode: Decode
  constructor(send: Send | undefined, decode: Decode = decodeBottomUp) { this.send = send; this.decode = decode }
  subscribe = (f: () => void) => { this.subs.add(f); return () => { this.subs.delete(f) } }
  get = () => this.status
  /** 데스크톱 다리가 있어 보낼 수 있나 */
  get canSend(): boolean { return !!this.send }
  /** 바뀜 번호 — 상태 글이 같아도(sent → sent) 그 상태가 다른 그림·다른 세대의 것이 되면 오름(Codex 3차 조사: 화면이 '보냄'을 못 보고 'waiting'에 머물렀음) */
  private revN = 0
  getRev = () => this.revN
  private set(s: EmbeddedToTdStatus) { this.status = s; this.revN++; this.subs.forEach((f) => f()) }
  /** 그 그림을 그 연결 세대에 보냈나 */
  sentFor(url: string | null | undefined, gen: number): boolean { return !!url && this.sentUrl === url && this.sentGen === gen }
  /** 지금 상태가 그 그림·그 연결 세대의 것인가 */
  statusFor(url: string | null | undefined, gen: number): boolean { return !!url && this.statusUrl === url && this.statusGen === gen }
  /** 새 렌더(또는 스위치·연결 세대가 바뀜) — 같은 그림을 같은 스위치·같은 연결 세대로 다시 주면 아무것도 안 함. 새 연결이면 같은 그림도 다시 보냄(Codex FAIL B) */
  offer(url: string | null, on: boolean, gen = tdLink.gen): Promise<void> {
    const rule = embeddedToTdRule({ on, hasSender: !!this.send, url })
    if (rule === 'unavailable') { this.set('unavailable'); return Promise.resolve() }
    if (rule === 'off') { this.lastUrl = null; this.pending = null; this.set('off'); return Promise.resolve() }
    if (rule === 'nothing' || !url || (url === this.lastUrl && gen === this.lastGen)) return Promise.resolve()
    this.pending = { url, on, gen }
    return this.working ? Promise.resolve() : this.pump()
  }
  private async pump(): Promise<void> {
    this.working = true
    try {
      while (this.pending) {
        const { url, on, gen } = this.pending; this.pending = null
        const pic = await this.decode(url)
        if (!pic) { this.statusUrl = url; this.statusGen = gen; this.set('failed'); continue }
        if (this.pending) continue // 그사이 더 새 그림이 옴 — 옛것은 보내지 않음
        try {
          const ep = tdLink.epoch // 보낸 때의 연결 구간(붙음·끊김마다 바뀜)
          const r = await this.send!({ on, picture: pic })
          const s = (['sent', 'busy', 'not-connected', 'off', 'external'] as const).find((k) => k === r.status) ?? 'failed'
          // Codex 2차 P2: 답이 오는 사이 연결이 붙거나 끊겼으면(epoch가 다름) 이 답으로 지금 연결의 붙음/떨어짐을 바꾸지 않음 — 상태는 요청 때 세대 것으로만 적음
          const same = ep === tdLink.epoch
          if (s === 'sent') { this.last = { width: pic.width, height: pic.height, at: Date.now() }; this.sentUrl = url; this.sentGen = gen; if (same) tdLink.set(true) } else if (s === 'not-connected' && same) tdLink.set(false)
          // 'busy'·'not-connected'면 같은 그림을 다음 바꿈 때 다시 보낼 수 있게 기억하지 않음
          this.lastUrl = s === 'sent' || s === 'external' || s === 'off' ? url : null; this.lastGen = gen
          this.statusUrl = url; this.statusGen = gen
          this.set(s)
        } catch { this.lastUrl = null; this.statusUrl = url; this.statusGen = gen; this.set('failed') }
      }
    } finally { this.working = false }
  }
}

/** 사람이 읽는 한 줄(BlenderToTdRow에 붙음) */
export function embeddedToTdText(s: EmbeddedToTdStatus, last: EmbeddedToTd['last']): string {
  switch (s) {
    case 'sent': return `내장 Blender 장면 렌더 → TD from_blender${last ? ` (${last.width}×${last.height})` : ''} · 장면이 바뀌는 동안은 마지막 렌더`
    case 'busy': return '내장 장면 렌더: TD가 앞 장을 아직 받는 중이라 이번 장은 버림'
    case 'not-connected': return '내장 장면 렌더: TD가 아직 안 붙음'
    case 'external': return '내장 장면 렌더: 따로 설치한 Blender 그림이 오는 중이라 그쪽이 from_blender를 씀'
    case 'failed': return '내장 장면 렌더: 그림을 풀거나 보내지 못함'
    case 'off': return '내장 장면 렌더 → TD 꺼짐'
    case 'unavailable': return ''
    default: return '내장 장면 렌더: 아직 렌더 없음'
  }
}

/**
 * FX-13(사용자 2026-11-26 13:3x "코드로" — SURVEY_D_H D-13/H-D1): 장면 빛 실시간(RT)이 켜진 장면은 멈춰도 저절로 그림을 그리지 않아(RT-NO-AUTO-STILL)
 * 위 길로 보낼 진짜 그림이 없었다 → TD from_blender가 '최종 렌더'를 누르기 전엔 조용히 비어 있었음.
 * 고침: **TD로 보내는 연결이 있을 때만**(스위치 켜짐 + TD 그림 연결이 붙음 + 데스크톱 다리) 장면·시점이 멈추면 사이드카가 진짜 그림 **한 장**을 그려 같은 길로 보낸다.
 * RT 화면은 그대로(그 그림은 결과 화면을 덮지 않음 — 사람이 누른 '최종 렌더'만 덮는 규칙 그대로). 못 보내면 이유 글(rtTdNote).
 * ASSUMPTION(FX-13): ① 그림 종류 = 그 기계의 저절로 그림 중 가장 좋은 것 하나(GPU면 EEVEE 재질 보기, 아니면 Solid) — Cycles는 사람이 누를 때만.
 *     '한 장'(Codex 검토 C): GPU 종류는 첫 그림 답에서야 알므로, 창의 첫 장면은 Solid 한 장으로 끝날 수 있음(같은 지문 그림이 있으면 종류가 달라도 건너뜀 —
 *     먼저 GPU를 묻는 요청을 더하면 실행기를 한 번 더 붙잡고 사이드카 계약이 늘어서). 다음 장면부터 EEVEE.
 *  ⑤ 그림이 한 번 실패하면 같은 장면·같은 연결 세대에서는 다시 묻지 않음(끝없는 반복 막음) — 편집·시점이 바뀌거나 다시 연결되면 다시 시도(Codex 검토 D).
 *  ② 크기 = 칸 비율 그대로 긴 변 1280(TD 상한 — 더 크게 그려도 줄여 보냄) · 창이 작아도 같음.
 *  ③ 장면 카메라 시점에서는 그리지 않음(그림 요청은 자유 시점만 — 다른 시점 그림을 보내지 않게) · 이유 글로 알림.
 *  ④ 'TD 붙음'은 데스크톱의 TD 그림 연결 알림(cw:td-picture-state)을 따름 — 앱이 다시 켜지기 전부터 붙어 있던 연결은 다음 알림·보낸 결과까지 모름.
 */
export const TD_STILL_LONG = 1280
/** TD 그림 연결이 지금 붙어 있나(데스크톱 알림 · 보낸 결과로 고침) */
export class TdLink {
  private on = false
  /** 연결 세대: **새로 붙을 때만** 하나씩(Codex FAIL B — 같은 장면이라도 새 TD에 지금 그림을 다시 보냄 · '보냄'은 그 세대 것). 끊김에는 안 바뀜(3차: 끊긴 동안 다시 보내지 않음) */
  gen = 0
  /** 연결 구간: 붙거나 끊길 때마다 하나씩 — 늦게 온 보내기 답이 다른 구간의 붙음/떨어짐을 바꾸지 않게만 씀(2차 P2) */
  epoch = 0
  /** 이 창에서 한 번이라도 붙었나(Codex FAIL A — 끊긴 뒤에도 끊김 이유를 보임) */
  ever = false
  private readonly subs = new Set<() => void>()
  subscribe = (f: () => void) => { this.subs.add(f); return () => { this.subs.delete(f) } }
  get = () => this.on
  getGen = () => this.gen
  /** 보낸 결과로 알게 된 붙음/떨어짐 — 세대는 그대로(그 그림을 받은 바로 그 연결이라 다시 보낼 까닭 없음) */
  set(v: boolean) { if (v === this.on) return; this.on = v; if (v) this.ever = true; this.subs.forEach((f) => f()) }
  /** 데스크톱 상태 글 → 붙음/떨어짐('refused:*'는 새 연결만 거절 — 지금 연결은 그대로). 'connected' = 새 연결 → 세대를 올림(이미 붙음이어도) */
  state(s: string) { if (s === 'connected') { this.on = true; this.ever = true; this.gen++; this.epoch++; this.subs.forEach((f) => f()) } else if (s === 'waiting' && this.on) { this.on = false; this.epoch++; this.subs.forEach((f) => f()) } }
}
export const tdLink = new TdLink()
if (typeof window !== 'undefined') window.creativeConnections?.onTdPictureState?.((s) => tdLink.state(s))

/** TD용 그림 크기: 칸 비율 그대로 긴 변 1280(키우기도 함) */
export function tdStillSize(w: number, h: number, long = TD_STILL_LONG): { width: number; height: number } {
  const s = long / Math.max(1, w, h)
  return { width: Math.max(16, Math.round(Math.max(1, w) * s)), height: Math.max(16, Math.round(Math.max(1, h) * s)) }
}

/**
 * RT-TD-STILL-02(12-02 PC P59 실측 · FINAL 결함 '코드로'): TD가 붙은 PC에서 멈출 때마다 TD용 EEVEE 한 장(1280 · 32표본)이 내장 Blender 실행기를 9~20 s 잡아,
 * 그동안 장을 건너 끌면 트랙 표본이 35 s까지 늦었다(도는 그림은 끊지 못함 — SIDECAR-LANE-01).
 * 고침(둘을 함께): ① 장면·시점이 **2.5 s** 멈춘 뒤에 그림(전 0.7 s — 끄는 사이사이 쉬는 순간에 시작하지 않게) + 실시간 화면이 지금 자리를 다 받은 뒤(트랙 표본·지오메트리 프레임)
 *  ② EEVEE 표본 32 → **16**(PC 실측: 1280×720 32표본 5.4~5.9 s · 8표본 1.75 s — 표본 수에 거의 비례). 크기(긴 변 1280)·엔진·스튜디오 빛은 그대로.
 * 품질 차이(정직): 16표본은 32표본보다 부드러운 그림자·AO·반투명의 알갱이가 조금 더 남음 — TD로 가는 그 한 장만(화면 RT·사람이 누른 최종 렌더 Cycles 128은 그대로).
 * 결과 화면이 RT가 아닌 장면의 저절로 그림(0.7 s · 32표본)은 바뀌지 않음.
 */
export const TD_STILL_WAIT_MS = 2500, TD_STILL_EEVEE_SAMPLES = 16, AUTO_STILL_WAIT_MS = 700
/** 저절로 그림을 언제·몇 표본으로(순수): rtOn = TD용 한 장 길 */
export function stillPlan(rtOn: boolean): { waitMs: number; eeveeSamples: number } {
  return rtOn ? { waitMs: TD_STILL_WAIT_MS, eeveeSamples: TD_STILL_EEVEE_SAMPLES } : { waitMs: AUTO_STILL_WAIT_MS, eeveeSamples: 32 }
}
/** 실시간 화면이 지금 자리를 다 받았나(순수) — 트랙 표본이 있고, 지오메트리 물체가 있으면 그 프레임까지 왔을 때. 상태가 없으면(RT 아님) 막지 않음 */
export function rtSettled(s: { sampled: boolean; frame: number | null; geoFrame: number | null; geoTargets: number; tracks: string } | null | undefined): boolean {
  if (!s || s.tracks === 'none' || s.tracks === 'unsupported' || s.tracks === 'error') return true
  if (s.tracks === 'loading' || !s.sampled) return false
  return s.geoTargets === 0 || (s.frame !== null && s.geoFrame === s.frame)
}

/** RT 켬 장면에서 TD용으로 지금 그릴 그림(순수) — 없으면 null. 같은 장면·시점에 이미 그린 것(또는 최종 렌더)이 있으면 더 그리지 않음(한 장) */
export function rtTdStill(o: { want: boolean; hash: string; shot: { hash: string; kind: string } | null; gpu: boolean; ready: boolean; busy: boolean; building: boolean; cameraView: boolean }): 'solid' | 'material' | null {
  if (!o.want || !o.ready || o.busy || o.building || o.cameraView) return null
  // Codex FAIL C('한 장'): 같은 장면·시점의 진짜 그림이 이미 있으면 종류가 달라도 더 그리지 않음(GPU를 첫 그림 답에서야 알아 Solid만 있어도 그것을 보냄 — 다음 장면부터 EEVEE)
  if (o.shot && o.shot.hash === o.hash) return null
  return o.gpu ? 'material' : 'solid'
}

export type RtTdNote = 'playing' | 'camera' | 'drawing' | 'failed-render' | 'waiting' | EmbeddedToTdStatus
/** RT 켬 장면의 TD 보내기 상태 한 줄(연결이 있을 때만 — 없으면 null: 보낼 곳이 없으니 아무것도 안 함) */
export function rtTdNote(o: { rtOn: boolean; toTd: boolean; linked: boolean; /** 이 창에서 한 번이라도 붙었나 */ ever?: boolean; status: EmbeddedToTdStatus; playing: boolean; cameraView: boolean; drawing: boolean; renderFailed: boolean; fresh: boolean; last: EmbeddedToTd['last'] }): { status: RtTdNote; text: string } | null {
  if (!o.rtOn || !o.toTd || !(o.linked || o.ever || o.status === 'not-connected')) return null
  const done = o.last ? ` (${o.last.width}×${o.last.height})` : ''
  if (!o.linked) return { status: 'not-connected', text: 'TD로: TD 연결이 끊겨 진짜 그림을 못 보냄 · 다시 붙으면 지금 그림을 보냄' }
  if (o.playing) return { status: 'playing', text: 'TD로: 재생·애니메이션이 멈추면 진짜 그림 한 장 · 그동안 TD는 마지막 그림' }
  if (o.cameraView) return { status: 'camera', text: 'TD로: 장면 카메라 시점에서는 안 보냄 — 자유 시점에서 멈추면 진짜 그림 한 장' }
  if (o.drawing) return { status: 'drawing', text: 'TD로: 진짜 그림 그리는 중…' }
  if (o.renderFailed) return { status: 'failed-render', text: 'TD로: 내장 Blender가 그림을 못 그려 못 보냄' }
  if (o.fresh && o.status === 'sent') return { status: 'sent', text: `TD로: 지금 장면의 진짜 그림을 보냄${done}` }
  if (o.fresh && (o.status === 'busy' || o.status === 'failed' || o.status === 'external' || o.status === 'off')) return { status: o.status, text: `TD로: ${embeddedToTdText(o.status, o.last).replace(/^내장 장면 렌더(: | → TD )/, '')}` }
  return { status: 'waiting', text: 'TD로: 장면·시점이 멈추면 진짜 그림 한 장 · 그동안 TD는 마지막 그림' }
}

/**
 * 화면용 구독: 상태 글 + 바뀜 번호(getRev). 상태 글만 구독하면 sent → sent(다른 그림·다른 세대의 'sent')에 화면이 다시 그려지지 않아
 * 'fresh'(그 그림·그 세대의 상태인가)를 못 다시 셈 → 'waiting'에 머묾(Codex 3차 조사 · 4차 회귀 시험 blend-to-td-hook.test.tsx).
 */
export function useToTdStatus(t: EmbeddedToTd = embeddedToTd): EmbeddedToTdStatus {
  useSyncExternalStore(t.subscribe, t.getRev, t.getRev)
  return useSyncExternalStore(t.subscribe, t.get, t.get)
}

/** 앱에 하나(데스크톱 다리가 있을 때만 보냄) */
export const embeddedToTd = new EmbeddedToTd(typeof window !== 'undefined' && window.creativeConnections?.blenderToTd ? (x) => window.creativeConnections!.blenderToTd!(x) : undefined)
