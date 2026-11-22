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
  private working = false
  private pending: { url: string; on: boolean } | null = null
  private lastUrl: string | null = null
  private readonly subs = new Set<() => void>()
  private readonly send: Send | undefined
  private readonly decode: Decode
  constructor(send: Send | undefined, decode: Decode = decodeBottomUp) { this.send = send; this.decode = decode }
  subscribe = (f: () => void) => { this.subs.add(f); return () => { this.subs.delete(f) } }
  get = () => this.status
  private set(s: EmbeddedToTdStatus) { this.status = s; this.subs.forEach((f) => f()) }
  /** 새 렌더(또는 스위치가 바뀜) — 같은 그림을 같은 스위치로 다시 주면 아무것도 안 함 */
  offer(url: string | null, on: boolean): Promise<void> {
    const rule = embeddedToTdRule({ on, hasSender: !!this.send, url })
    if (rule === 'unavailable') { this.set('unavailable'); return Promise.resolve() }
    if (rule === 'off') { this.lastUrl = null; this.pending = null; this.set('off'); return Promise.resolve() }
    if (rule === 'nothing' || !url || url === this.lastUrl) return Promise.resolve()
    this.pending = { url, on }
    return this.working ? Promise.resolve() : this.pump()
  }
  private async pump(): Promise<void> {
    this.working = true
    try {
      while (this.pending) {
        const { url, on } = this.pending; this.pending = null
        const pic = await this.decode(url)
        if (!pic) { this.set('failed'); continue }
        if (this.pending) continue // 그사이 더 새 그림이 옴 — 옛것은 보내지 않음
        try {
          const r = await this.send!({ on, picture: pic })
          const s = (['sent', 'busy', 'not-connected', 'off', 'external'] as const).find((k) => k === r.status) ?? 'failed'
          if (s === 'sent') this.last = { width: pic.width, height: pic.height, at: Date.now() }
          // 'busy'·'not-connected'면 같은 그림을 다음 바꿈 때 다시 보낼 수 있게 기억하지 않음
          this.lastUrl = s === 'sent' || s === 'external' || s === 'off' ? url : null
          this.set(s)
        } catch { this.lastUrl = null; this.set('failed') }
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

/** 앱에 하나(데스크톱 다리가 있을 때만 보냄) */
export const embeddedToTd = new EmbeddedToTd(typeof window !== 'undefined' && window.creativeConnections?.blenderToTd ? (x) => window.creativeConnections!.blenderToTd!(x) : undefined)
