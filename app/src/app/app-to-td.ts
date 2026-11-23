/**
 * FOUR-01 (2026-11-08, 사용자 "블렌더·TD·맥스·에이블턴을 다 활용해서 하나의 작품으로 만들어서 화면에 띄우고, 그 작품에서
 * 특정 부분을 선택하고 분리하고 결합"):
 *
 * 1. 앱이 계산한 결과 그림(실제 3D 표면 + 입자)을 TD의 우리 from_app 단계로 보낸다 → TD의 out_picture가 TD·Blender·앱이
 *    함께 만든 한 그림이 된다(COMBINE-01: 우리 화면에서 겹쳐 보이기가 아니라 TD 안에서 실제로 합쳐짐).
 * 2. 그 합친 그림을 결과 화면에서 누르면, 앱이 그린 부분은 앱 그림의 같은 자리로 되돌려 고른다(TD는 모든 입력을 화면 전체에
 *    채워 섞는다 — touchdesigner_setup.py combine.prefit = fill). 그래서 TD 화면 위에서도 3D 형태·입자를 고르고 뜯을 수 있다.
 */

/** 보내는 그림 너비(높이는 앱 그림 비율). TD 쪽 한도 16..1280 */
export const APP_TO_TD_WIDTH = 640
/** 초당 장수 상한 */
export const APP_TO_TD_HZ = 12

/** 앱 그림 크기 → 보낼 크기(비율 유지, 16..1280) */
export function relaySize(w: number, h: number, width = APP_TO_TD_WIDTH): { width: number; height: number } | null {
  if (!(w > 0 && h > 0)) return null
  const height = Math.round(width * h / w)
  if (height < 16 || height > 1280) return null
  return { width, height }
}

/**
 * 결과 화면 위 한 점(TD 화면이 비율을 지켜 가운데 그려진 칸 안) → 앱 그림의 같은 자리.
 * W·H = 결과 화면 크기, fw·fh = TD 그림 크기. TD 그림 밖(검은 띠)이면 null.
 */
export function throughTd(x: number, y: number, W: number, H: number, fw: number, fh: number): [number, number] | null {
  if (!(W > 0 && H > 0 && fw > 0 && fh > 0)) return null
  const s = Math.min(W / fw, H / fh), dw = fw * s, dh = fh * s, ox = (W - dw) / 2, oy = (H - dh) / 2
  const u = (x - ox) / dw, v = (y - oy) / dh
  if (u < 0 || u > 1 || v < 0 || v > 1) return null
  return [u * W, v * H]
}

/** 앱 그림을 줄여 아래 줄부터(Blender와 같은 모양) RGBA로. 그릴 수 없으면 null */
export function grabBottomUp(src: HTMLCanvasElement, scratch: HTMLCanvasElement, width = APP_TO_TD_WIDTH): { width: number; height: number; rgba: Uint8Array } | null {
  const size = relaySize(src.width, src.height, width); if (!size) return null
  if (scratch.width !== size.width || scratch.height !== size.height) { scratch.width = size.width; scratch.height = size.height }
  const ctx = scratch.getContext('2d', { willReadFrequently: true }); if (!ctx) return null
  ctx.setTransform(1, 0, 0, -1, 0, size.height) // 위아래 뒤집어 그림 → 첫 줄이 맨 아래 줄
  ctx.drawImage(src, 0, 0, size.width, size.height)
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  const data = ctx.getImageData(0, 0, size.width, size.height).data
  return { ...size, rgba: new Uint8Array(data.buffer, data.byteOffset, data.byteLength) }
}

/** 보내기 한 줄: 앞 것이 끝나기 전엔 새 장을 버림(쌓지 않음) · 상태(보낸 장·버린 장·마지막 결과) */
export class AppToTdRelay {
  /** DEVICE-KIT-01: 가장 최근에 만든 보내기 줄(앱에 하나) — 그림 방향 시험이 그동안 앱 그림 보내기를 멈추려고 씀 */
  static current: AppToTdRelay | null = null
  private busy = false
  private last = -Infinity
  /** DEVICE-KIT-01: 그림 방향 시험 무늬를 보내는 동안 앱 그림 보내기를 멈춤(이 시각까지) */
  private holdUntil = -Infinity
  sent = 0
  skipped = 0
  status: 'idle' | 'sent' | 'busy' | 'not-connected' | 'failed' = 'idle'
  private readonly scratch: HTMLCanvasElement | null = typeof document !== 'undefined' ? document.createElement('canvas') : null
  private readonly send: ((x: { width: number; height: number; rgba: Uint8Array }) => Promise<{ status: 'sent' | 'busy' | 'not-connected' }>) | undefined
  constructor(send: ((x: { width: number; height: number; rgba: Uint8Array }) => Promise<{ status: 'sent' | 'busy' | 'not-connected' }>) | undefined) { this.send = send; AppToTdRelay.current = this }
  get available(): boolean { return !!this.send }
  /** 앱 그림을 더 보내지 않을 때 TD from_app에 남은 마지막 그림을 검게(TD는 마지막 그림을 들고 있음 — MESH-01 실제 PC) */
  clear(): void { if (this.send) void this.send({ width: 16, height: 16, rgba: new Uint8Array(16 * 16 * 4) }).catch(() => undefined) }
  hold(ms: number, now = performance.now()): void { this.holdUntil = now + ms }
  offer(src: HTMLCanvasElement, now: number): boolean {
    if (!this.send || !this.scratch) return false
    if (now < this.holdUntil) return false
    if (now - this.last < 1000 / APP_TO_TD_HZ) return false
    if (this.busy) { this.skipped++; return false }
    const frame = grabBottomUp(src, this.scratch); if (!frame) return false
    this.last = now; this.busy = true
    this.send(frame).then((r) => { this.busy = false; this.status = r.status; if (r.status === 'sent') this.sent++ }, () => { this.busy = false; this.status = 'failed' })
    return true
  }
}
