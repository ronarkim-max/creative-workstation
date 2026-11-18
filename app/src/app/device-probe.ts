/**
 * DEVICE-KIT-01 · CW-105 그림 방향 시험(2026-11-16, 사용자 "R4 … 핵심적으로 크게 있는 기능부터" — 외부 앱 실제 구조 짓기·뽑기):
 * 앱 → TD(from_app) → TD out_picture → 앱으로 돌아온 그림이 위아래·좌우·색·투명·크기를 지키는지 **실제 그림으로** 잰다.
 *
 * 무늬(위에서 본 모양): 왼위 빨강 · 오른위 초록 · 왼아래 파랑 · 오른아래 흰색, 가운데 가로 띠는 자홍이지만 알파 0.
 *  - 방향: 네 모서리 칸 색의 자리로 정함(ok / flipped-v / flipped-h / rotated(180°) / unknown).
 *  - 색: 칸 가운데 평균과 기대 색의 가장 큰 차(0..255). JPEG라 작은 차는 있음 — 판정 기준은 시험 문서에(색 차 ≤ 48).
 *  - 투명: 띠 자리가 자홍이면 'shown'(TD가 알파를 버리고 색을 씀), 검거나 둘레 색이면 'hidden'.
 *    어느 쪽이 맞는지는 TD 합치기 설정(combine)이 정하므로 시험은 **기록**하고, 기대값은 문서가 정한다(추정으로 성공 주장 안 함).
 *  - 크기: 받은 그림 비율과 보낸 비율의 차.
 * TD 안에서는 앱 그림이 다른 입력(Blender 등)과 섞이므로, 시험 때는 Blender → TD를 끄고 TD 쪽 다른 입력이 검은 상태에서 잰다(문서).
 */

export const PROBE_W = 640
export const PROBE_H = 360
export type Rgb = [number, number, number]
export const PROBE_COLOURS: { tl: Rgb; tr: Rgb; bl: Rgb; br: Rgb; stripe: Rgb } = {
  tl: [255, 0, 0], tr: [0, 255, 0], bl: [0, 0, 255], br: [255, 255, 255], stripe: [255, 0, 255],
}
/** 띠: 높이의 가운데 1/8 */
const stripeRows = (h: number): [number, number] => [Math.round(h * 7 / 16), Math.round(h * 9 / 16)]

/** 위에서 본 무늬 RGBA(첫 줄 = 맨 위 줄) */
export function probeTopDown(w = PROBE_W, h = PROBE_H): Uint8Array {
  const out = new Uint8Array(w * h * 4), [s0, s1] = stripeRows(h)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4, stripe = y >= s0 && y < s1
    const c = stripe ? PROBE_COLOURS.stripe : y < h / 2 ? (x < w / 2 ? PROBE_COLOURS.tl : PROBE_COLOURS.tr) : (x < w / 2 ? PROBE_COLOURS.bl : PROBE_COLOURS.br)
    out[i] = c[0]; out[i + 1] = c[1]; out[i + 2] = c[2]; out[i + 3] = stripe ? 0 : 255
  }
  return out
}

/** 앱 → TD로 보내는 모양(아래 줄부터 — grabBottomUp과 같음) */
export function probeBottomUp(w = PROBE_W, h = PROBE_H): { width: number; height: number; rgba: Uint8Array } {
  const top = probeTopDown(w, h), out = new Uint8Array(top.length), row = w * 4
  for (let y = 0; y < h; y++) out.set(top.subarray(y * row, (y + 1) * row), (h - 1 - y) * row)
  return { width: w, height: h, rgba: out }
}

/** (u,v) 둘레 칸의 평균 색. u·v는 0..1, 위에서 본 그림 */
function mean(rgba: ArrayLike<number>, w: number, h: number, u: number, v: number, r = 0.06): Rgb {
  const x0 = Math.max(0, Math.floor((u - r) * w)), x1 = Math.min(w, Math.ceil((u + r) * w))
  const y0 = Math.max(0, Math.floor((v - r) * h)), y1 = Math.min(h, Math.ceil((v + r) * h))
  let a = 0, b = 0, c = 0, n = 0
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const i = (y * w + x) * 4; a += rgba[i] ?? 0; b += rgba[i + 1] ?? 0; c += rgba[i + 2] ?? 0; n++ }
  return n ? [a / n, b / n, c / n] : [0, 0, 0]
}
const diff = (p: Rgb, q: Rgb) => Math.max(Math.abs(p[0] - q[0]), Math.abs(p[1] - q[1]), Math.abs(p[2] - q[2]))
const nearest = (c: Rgb): keyof typeof PROBE_COLOURS | 'black' => {
  let best: keyof typeof PROBE_COLOURS | 'black' = 'black', d = diff(c, [0, 0, 0])
  for (const k of Object.keys(PROBE_COLOURS) as (keyof typeof PROBE_COLOURS)[]) { const e = diff(c, PROBE_COLOURS[k]); if (e < d) { d = e; best = k } }
  return best
}

export type ProbeOrientation = 'ok' | 'flipped-v' | 'flipped-h' | 'rotated' | 'unknown'
export type ProbeResult = {
  kind: 'picture-probe'
  orientation: ProbeOrientation
  /** 네 칸의 (실제 자리 기준) 기대 색과의 가장 큰 차 — 방향이 unknown이면 null */
  colourError: number | null
  alphaStripe: 'shown' | 'hidden' | 'other'
  sent: { width: number; height: number }
  received: { width: number; height: number }
  /** |받은 비율 / 보낸 비율 − 1| */
  aspectError: number
  /** 칸마다 가장 가까운 색 이름(읽기 쉬운 기록) */
  seen: { tl: string; tr: string; bl: string; br: string; stripe: string }
}

/** 받은 그림(위에서 본 RGBA) 분석 */
export function analyseProbe(rgba: ArrayLike<number>, w: number, h: number, sent = { width: PROBE_W, height: PROBE_H }): ProbeResult {
  const at = { tl: mean(rgba, w, h, 0.25, 0.2), tr: mean(rgba, w, h, 0.75, 0.2), bl: mean(rgba, w, h, 0.25, 0.8), br: mean(rgba, w, h, 0.75, 0.8) }
  const stripe = mean(rgba, w, h, 0.5, 0.5, 0.02)
  const seen = { tl: nearest(at.tl), tr: nearest(at.tr), bl: nearest(at.bl), br: nearest(at.br), stripe: nearest(stripe) }
  const key = `${seen.tl},${seen.tr},${seen.bl},${seen.br}`
  const layouts: Record<string, Exclude<ProbeOrientation, 'unknown'>> = {
    'tl,tr,bl,br': 'ok', 'bl,br,tl,tr': 'flipped-v', 'tr,tl,br,bl': 'flipped-h', 'br,bl,tr,tl': 'rotated',
  }
  const orientation: ProbeOrientation = layouts[key] ?? 'unknown'
  const colourError = orientation === 'unknown' ? null
    : Math.round(Math.max(...(['tl', 'tr', 'bl', 'br'] as const).map((k) => diff(at[k], PROBE_COLOURS[seen[k] as keyof typeof PROBE_COLOURS]))))
  const alphaStripe = seen.stripe === 'stripe' ? 'shown' : seen.stripe === 'black' || diff(stripe, mean(rgba, w, h, 0.25, 0.3)) < 48 ? 'hidden' : 'other'
  const aspectError = w > 0 && h > 0 ? Math.abs((w / h) / (sent.width / sent.height) - 1) : 1
  return { kind: 'picture-probe', orientation, colourError, alphaStripe, sent, received: { width: w, height: h }, aspectError: Math.round(aspectError * 1000) / 1000, seen }
}

/**
 * 한 번 재기: 무늬를 보내고(앱 그림 보내기는 그동안 멈춤) → 잠시 기다려 그 뒤 처음 온 TD 그림을 풀어 분석 → 시험 기록에 남김.
 * deps는 시험에서 가짜로 바꿀 수 있게 밖에서 받음.
 */
export async function runPictureProbe(deps: {
  send: (x: { width: number; height: number; rgba: Uint8Array }) => Promise<{ status: string }>
  /** 다음 TD 그림 한 장(위에서 본 RGBA). 안 오면 null */
  nextFrame: (afterMs: number, timeoutMs: number) => Promise<{ width: number; height: number; rgba: ArrayLike<number> } | null>
  note: (x: object) => Promise<unknown>
  hold: (ms: number) => void
}): Promise<ProbeResult | { kind: 'picture-probe'; failed: string }> {
  deps.hold(4000)
  const pattern = probeBottomUp()
  let sent: { status: string }
  try { sent = await deps.send(pattern) } catch (e) { sent = { status: `error: ${e instanceof Error ? e.message : String(e)}` } }
  if (sent.status !== 'sent') { const r = { kind: 'picture-probe' as const, failed: `보내기 ${sent.status}` }; await deps.note(r).catch(() => undefined); return r }
  // 한 번 더 보냄: TD가 첫 장을 받기 전 들고 있던 그림이 돌아오지 않게
  await new Promise((r) => setTimeout(r, 300)); await deps.send(pattern).catch(() => undefined)
  const frame = await deps.nextFrame(700, 3000)
  const result = frame ? analyseProbe(frame.rgba, frame.width, frame.height) : { kind: 'picture-probe' as const, failed: 'TD 그림이 3초 안에 안 돌아옴' }
  // 무늬를 TD from_app에 남기지 않음(TD는 마지막 그림을 들고 있음 — relay.clear와 같은 검은 16×16)
  await deps.send({ width: 16, height: 16, rgba: new Uint8Array(16 * 16 * 4) }).catch(() => undefined)
  await deps.note(result).catch(() => undefined)
  return result
}
