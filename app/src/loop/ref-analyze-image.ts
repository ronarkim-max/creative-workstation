/**
 * REF-ATTACH-01(#111) 갈래 B — 사진 근거. 실제 픽셀에서 색·명암·배치·질감을 잰다(등급 measured).
 * 계산은 픽셀 배열을 받는 순수 함수(Node 단위 시험) · 브라우저 해독(decodeImage)만 따로.
 * 무엇을 재지 않는가(정직): 무엇이 그려졌는지(물체·사람 알아보기)는 재지 않는다 — 그건 모델이 필요(notRead에 적음).
 */
import type { Evidence, RefAttachment } from './ref-evidence.ts'

/** 분석할 때 줄이는 긴 변(픽셀) — 색·배치 통계에는 충분하고 빠름 */
export const IMAGE_ANALYZE_SIDE = 192
const K = 4

const hex = (r: number, g: number, b: number) => '#' + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')
const luma = (r: number, g: number, b: number) => (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255

/** 주된 색(k-means, 결정적: 밝기 순 분위수로 시작 · 고정 반복) — 투명(알파 < 16) 픽셀은 뺌 */
export function palette(px: Uint8ClampedArray, k = K, iters = 10): { colors: string[]; weights: number[] } {
  const pts: number[][] = []
  for (let i = 0; i < px.length; i += 4) if (px[i + 3]! >= 16) pts.push([px[i]!, px[i + 1]!, px[i + 2]!])
  if (!pts.length) return { colors: [], weights: [] }
  const byL = pts.map((p, i) => [luma(p[0]!, p[1]!, p[2]!), i] as const).sort((a, b) => a[0] - b[0] || a[1] - b[1])
  let cs = Array.from({ length: Math.min(k, pts.length) }, (_, j) => [...pts[byL[Math.floor(((j + 0.5) / k) * byL.length)]![1]]!])
  const asg = new Int32Array(pts.length)
  for (let it = 0; it < iters; it++) {
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i]!; let best = 0, bd = Infinity
      for (let c = 0; c < cs.length; c++) { const q = cs[c]!, d = (p[0]! - q[0]!) ** 2 + (p[1]! - q[1]!) ** 2 + (p[2]! - q[2]!) ** 2; if (d < bd) { bd = d; best = c } }
      asg[i] = best
    }
    const sum = cs.map(() => [0, 0, 0, 0])
    for (let i = 0; i < pts.length; i++) { const s = sum[asg[i]!]!, p = pts[i]!; s[0]! += p[0]!; s[1]! += p[1]!; s[2]! += p[2]!; s[3]!++ }
    cs = cs.map((c, j) => (sum[j]![3]! ? [sum[j]![0]! / sum[j]![3]!, sum[j]![1]! / sum[j]![3]!, sum[j]![2]! / sum[j]![3]!] : c))
  }
  const count = cs.map(() => 0); for (let i = 0; i < pts.length; i++) count[asg[i]!]!++
  const order = cs.map((_, j) => j).filter((j) => count[j]! > 0).sort((a, b) => count[b]! - count[a]! || a - b)
  return { colors: order.map((j) => hex(cs[j]![0]!, cs[j]![1]!, cs[j]![2]!)), weights: order.map((j) => +(count[j]! / pts.length).toFixed(4)) }
}

function lumaGrid(px: Uint8ClampedArray, w: number, h: number) {
  const L = new Float32Array(w * h)
  for (let i = 0; i < w * h; i++) L[i] = luma(px[i * 4]!, px[i * 4 + 1]!, px[i * 4 + 2]!)
  return L
}

export function brightness(L: Float32Array): { mean: number; contrast: number } {
  let s = 0; for (const v of L) s += v
  const mean = s / Math.max(1, L.length)
  let q = 0; for (const v of L) q += (v - mean) ** 2
  return { mean: +mean.toFixed(4), contrast: +Math.sqrt(q / Math.max(1, L.length)).toFixed(4) }
}

/** 배치: 밝기 무게중심(0..1) · 퍼짐(무게 표준편차) · 좌우 대칭(1 = 거울과 같음) */
export function layout(L: Float32Array, w: number, h: number): { centroid: [number, number]; spread: number; symmetry: number } {
  let s = 0, sx = 0, sy = 0
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = L[y * w + x]!; s += v; sx += v * (x + 0.5) / w; sy += v * (y + 0.5) / h }
  const cx = s ? sx / s : 0.5, cy = s ? sy / s : 0.5
  let vs = 0
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = L[y * w + x]!; vs += v * (((x + 0.5) / w - cx) ** 2 + ((y + 0.5) / h - cy) ** 2) }
  let d = 0
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) d += Math.abs(L[y * w + x]! - L[y * w + (w - 1 - x)]!)
  return { centroid: [+cx.toFixed(4), +cy.toFixed(4)], spread: +(s ? Math.sqrt(vs / s) : 0).toFixed(4), symmetry: +(1 - d / Math.max(1, w * h)).toFixed(4) }
}

/** 질감: 가장자리 밀도(밝기 기울기 > 0.1인 비율) · 결(라플라시안 절댓값 평균) */
export function texture(L: Float32Array, w: number, h: number): { edgeDensity: number; grain: number } {
  let edges = 0, lap = 0, n = 0
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x, gx = L[i + 1]! - L[i - 1]!, gy = L[i + w]! - L[i - w]!
    if (Math.hypot(gx, gy) > 0.1) edges++
    lap += Math.abs(4 * L[i]! - L[i - 1]! - L[i + 1]! - L[i - w]! - L[i + w]!); n++
  }
  return { edgeDensity: +(n ? edges / n : 0).toFixed(4), grain: +(n ? lap / n : 0).toFixed(4) }
}

/** 순수: 픽셀(RGBA, w×h) → 사진 근거 넷 */
export function imageEvidence(px: Uint8ClampedArray, w: number, h: number, a: RefAttachment, source: { w: number; h: number }): Evidence[] {
  const L = lumaGrid(px, w, h), pal = palette(px), br = brightness(L), lay = layout(L, w, h), tex = texture(L, w, h)
  const at = `${source.w}×${source.h}을 ${w}×${h}로 줄여`
  const id = (f: string) => `${a.id}:${f}`
  return [
    { id: id('palette'), attachmentId: a.id, feature: 'palette', grade: 'measured', method: `픽셀 k-means(k=${K}, 결정적) · ${at}`,
      summary: `주된 색 ${pal.colors.map((c, i) => `${c} ${Math.round(pal.weights[i]! * 100)}%`).join(' · ')}`, data: pal },
    { id: id('brightness'), attachmentId: a.id, feature: 'brightness', grade: 'measured', method: `밝기(Rec.709) 평균·표준편차 · ${at}`,
      summary: `밝기 ${br.mean.toFixed(2)} · 대비 ${br.contrast.toFixed(2)}`, data: br },
    { id: id('layout'), attachmentId: a.id, feature: 'layout', grade: 'measured', method: `밝기 무게중심·퍼짐·좌우 거울 차 · ${at}`,
      summary: `밝은 곳 중심 (${lay.centroid[0].toFixed(2)}, ${lay.centroid[1].toFixed(2)}) · 퍼짐 ${lay.spread.toFixed(2)} · 좌우 대칭 ${lay.symmetry.toFixed(2)}`, data: lay },
    { id: id('texture'), attachmentId: a.id, feature: 'texture', grade: 'measured', method: `밝기 기울기·라플라시안 · ${at}`,
      summary: `가장자리 밀도 ${tex.edgeDensity.toFixed(2)} · 결 ${tex.grain.toFixed(3)}`, data: tex },
  ]
}

/** 브라우저: 사진 파일 → 줄인 픽셀. 해독 실패는 그대로 던짐(부르는 쪽이 파일별 'failed'로) */
export async function decodeImage(file: Blob, side = IMAGE_ANALYZE_SIDE): Promise<{ px: Uint8ClampedArray; w: number; h: number; source: { w: number; h: number } }> {
  const bmp = await createImageBitmap(file)
  try {
    const s = Math.min(1, side / Math.max(bmp.width, bmp.height)), w = Math.max(1, Math.round(bmp.width * s)), h = Math.max(1, Math.round(bmp.height * s))
    const cv: OffscreenCanvas | HTMLCanvasElement = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h })
    const ctx = cv.getContext('2d') as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null
    if (!ctx) throw new Error('그림판(2D)을 쓸 수 없음')
    ctx.drawImage(bmp, 0, 0, w, h)
    return { px: ctx.getImageData(0, 0, w, h).data, w, h, source: { w: bmp.width, h: bmp.height } }
  } finally { bmp.close() }
}

/** 사진에서 읽지 않는 것(정직) */
export const IMAGE_NOT_READ = ['그려진 것의 뜻(물체·사람·글자 알아보기 — 모델이 필요)']
