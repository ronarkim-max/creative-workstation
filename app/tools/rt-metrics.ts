/**
 * RT-VIEW-01 RT4 품질 대조 — 그림 비교 수치(Cycles 참조 ↔ 실시간 그림). 의존 없음(node:zlib만) — rt-compare.ts가 씀 · 단위 시험 rt-metrics.test.ts.
 * 비교는 **보이는 값**(sRGB 8비트 그대로 — 사람이 보는 그림)으로 한다. 선형 빛 양이 아님(톤 매핑 뒤 결과를 견줌).
 * - meanLuma: Rec.709 휘도 평균(0..1) · 밝은 화소 비율(> 0.2)
 * - regions: 3×3 칸마다 평균색 · ΔE76(CIELAB, D65) · 휘도 비(실시간/참조)
 * - ssim: 휘도 SSIM(8×8 창, 4칸 걸음, C1=(0.01)², C2=(0.03)²) — 모양·짜임이 얼마나 같은지(1 = 같음)
 * - detail: 평균 휘도 기울기 |∇L| — 잔 짜임(바위 결·결정 면)의 양. 비(실시간/참조) < 1 = 실시간이 밋밋함
 * - chroma: 평균 채도(Lab C*) — 색이 바랬는지/과한지
 */
import { deflateSync, inflateSync } from 'node:zlib'

export interface Img { w: number; h: number; /** RGB 8비트, 줄 우선 */ rgb: Uint8Array }

/** PNG(8비트 회색/RGB/RGBA/회색+알파 · 비월 없음) → RGB. 알파는 검정 위에 얹음(실시간 캔버스는 미리 곱한 알파 — 빈 곳 = 검정 세계) */
export function decodePng(buf: Uint8Array): Img {
  const b = Buffer.from(buf.buffer, buf.byteOffset, buf.byteLength)
  if (b.readUInt32BE(0) !== 0x89504e47) throw new Error('PNG 아님')
  let p = 8, w = 0, h = 0, ch = 0
  const idat: Buffer[] = []
  while (p < b.length) {
    const n = b.readUInt32BE(p), t = b.toString('latin1', p + 4, p + 8), d = b.subarray(p + 8, p + 8 + n)
    if (t === 'IHDR') {
      w = d.readUInt32BE(0); h = d.readUInt32BE(4)
      if (d[8] !== 8 || d[12] !== 0) throw new Error('8비트·비월 없음만')
      ch = ({ 0: 1, 2: 3, 4: 2, 6: 4 } as Record<number, number>)[d[9]!] ?? 0
      if (!ch) throw new Error('회색/RGB/RGBA만(팔레트 아님)')
    }
    if (t === 'IDAT') idat.push(d)
    if (t === 'IEND') break
    p += 12 + n
  }
  const raw = inflateSync(Buffer.concat(idat)), stride = w * ch, img = new Uint8Array(w * h * ch)
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)]!, row = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1))
    for (let x = 0; x < stride; x++) {
      const a = x >= ch ? img[y * stride + x - ch]! : 0, up = y ? img[(y - 1) * stride + x]! : 0, c = x >= ch && y ? img[(y - 1) * stride + x - ch]! : 0
      const pr = f === 0 ? 0 : f === 1 ? a : f === 2 ? up : f === 3 ? (a + up) >> 1 : (() => { const q = a + up - c, pa = Math.abs(q - a), pb = Math.abs(q - up), pc = Math.abs(q - c); return pa <= pb && pa <= pc ? a : pb <= pc ? up : c })()
      img[y * stride + x] = (row[x]! + pr) & 255
    }
  }
  const rgb = new Uint8Array(w * h * 3)
  for (let i = 0; i < w * h; i++) {
    if (ch === 1 || ch === 2) { const v = img[i * ch]!; rgb[i * 3] = rgb[i * 3 + 1] = rgb[i * 3 + 2] = v; continue }
    for (let k = 0; k < 3; k++) rgb[i * 3 + k] = img[i * ch + k]! // RGBA: 미리 곱한 알파를 읽은 값(toDataURL은 곱하지 않은 값을 줌 → 아래 블렌드)
    if (ch === 4) { const al = img[i * 4 + 3]! / 255; for (let k = 0; k < 3; k++) rgb[i * 3 + k] = Math.round(img[i * 4 + k]! * al) }
  }
  return { w, h, rgb }
}

const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0 } return t })()
function crc32(b: Uint8Array): number { let c = 0xffffffff; for (const v of b) c = CRC[(c ^ v) & 255]! ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0 }
function chunk(type: string, data: Uint8Array): Buffer {
  const out = Buffer.alloc(12 + data.length); out.writeUInt32BE(data.length, 0); out.write(type, 4, 'latin1'); Buffer.from(data).copy(out, 8)
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length); return out
}
/** RGB → PNG(필터 없음) */
export function encodePng(im: Img): Buffer {
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(im.w, 0); ihdr.writeUInt32BE(im.h, 4); ihdr[8] = 8; ihdr[9] = 2
  const raw = Buffer.alloc(im.h * (im.w * 3 + 1))
  for (let y = 0; y < im.h; y++) Buffer.from(im.rgb.subarray(y * im.w * 3, (y + 1) * im.w * 3)).copy(raw, y * (im.w * 3 + 1) + 1)
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', new Uint8Array())])
}

/** 상자 평균으로 줄이기/늘리기(가장 가까운 화소 상자) — 두 그림 크기를 맞춤 */
export function resize(im: Img, w: number, h: number): Img {
  if (im.w === w && im.h === h) return im
  const out = new Uint8Array(w * h * 3)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const x0 = Math.floor(x * im.w / w), x1 = Math.max(x0 + 1, Math.floor((x + 1) * im.w / w)), y0 = Math.floor(y * im.h / h), y1 = Math.max(y0 + 1, Math.floor((y + 1) * im.h / h))
    const s = [0, 0, 0]; let n = 0
    for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) { const i = (yy * im.w + xx) * 3; s[0]! += im.rgb[i]!; s[1]! += im.rgb[i + 1]!; s[2]! += im.rgb[i + 2]!; n++ }
    for (let k = 0; k < 3; k++) out[(y * w + x) * 3 + k] = Math.round(s[k]! / n)
  }
  return { w, h, rgb: out }
}

export function luma(im: Img): Float32Array {
  const L = new Float32Array(im.w * im.h)
  for (let i = 0; i < L.length; i++) L[i] = (0.2126 * im.rgb[i * 3]! + 0.7152 * im.rgb[i * 3 + 1]! + 0.0722 * im.rgb[i * 3 + 2]!) / 255
  return L
}
const lin = (v: number) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4) }
/** sRGB 8비트 → CIELAB(D65) */
export function toLab(r: number, g: number, b: number): [number, number, number] {
  const R = lin(r), G = lin(g), B = lin(b)
  const X = (0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.95047, Y = 0.2126 * R + 0.7152 * G + 0.0722 * B, Z = (0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.08883
  const f = (t: number) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116)
  const fx = f(X), fy = f(Y), fz = f(Z)
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)]
}

/** 휘도 SSIM 평균(창 8×8, 걸음 4) */
export function ssim(a: Float32Array, b: Float32Array, w: number, h: number, win = 8, step = 4): number {
  const C1 = 0.01 ** 2, C2 = 0.03 ** 2
  let sum = 0, n = 0
  for (let y = 0; y + win <= h; y += step) for (let x = 0; x + win <= w; x += step) {
    let ma = 0, mb = 0
    for (let yy = y; yy < y + win; yy++) for (let xx = x; xx < x + win; xx++) { ma += a[yy * w + xx]!; mb += b[yy * w + xx]! }
    const N = win * win; ma /= N; mb /= N
    let va = 0, vb = 0, cov = 0
    for (let yy = y; yy < y + win; yy++) for (let xx = x; xx < x + win; xx++) { const da = a[yy * w + xx]! - ma, db = b[yy * w + xx]! - mb; va += da * da; vb += db * db; cov += da * db }
    va /= N - 1; vb /= N - 1; cov /= N - 1
    sum += ((2 * ma * mb + C1) * (2 * cov + C2)) / ((ma * ma + mb * mb + C1) * (va + vb + C2)); n++
  }
  return n ? sum / n : 1
}
/** 평균 휘도 기울기(앞 차분 |dx|+|dy|) */
export function detail(L: Float32Array, w: number, h: number): number {
  let s = 0
  for (let y = 0; y < h - 1; y++) for (let x = 0; x < w - 1; x++) { const i = y * w + x; s += Math.abs(L[i + 1]! - L[i]!) + Math.abs(L[i + w]! - L[i]!) }
  return s / Math.max(1, (w - 1) * (h - 1))
}

export interface RegionDiff { row: number; col: number; name: string; refRgb: number[]; rtRgb: number[]; dE: number; lumaRatio: number }
export interface Compare {
  ref: { meanLuma: number; bright: number; detail: number; chroma: number }
  rt: { meanLuma: number; bright: number; detail: number; chroma: number }
  ssim: number; dE: number; lumaRatio: number; detailRatio: number; chromaRatio: number
  regions: RegionDiff[]
}
const REGION_NAMES = [['왼위', '위', '오른위'], ['왼', '가운데', '오른'], ['왼아래', '아래', '오른아래']]
function stats(im: Img, L: Float32Array) {
  let s = 0, br = 0, ch = 0
  for (let i = 0; i < L.length; i++) { s += L[i]!; if (L[i]! > 0.2) br++; const [, a, b] = toLab(im.rgb[i * 3]!, im.rgb[i * 3 + 1]!, im.rgb[i * 3 + 2]!); ch += Math.hypot(a, b) }
  return { meanLuma: s / L.length, bright: br / L.length, detail: detail(L, im.w, im.h), chroma: ch / L.length }
}
const ratio = (a: number, b: number) => (b > 1e-6 ? a / b : a > 1e-6 ? Infinity : 1)

/** 참조(ref) ↔ 실시간(rt) — rt는 ref 크기로 맞춤 */
export function compare(ref: Img, rt0: Img): Compare {
  const rt = resize(rt0, ref.w, ref.h), La = luma(ref), Lb = luma(rt), w = ref.w, h = ref.h
  const A = stats(ref, La), B = stats(rt, Lb)
  const regions: RegionDiff[] = []
  let dESum = 0
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
    const x0 = Math.floor(c * w / 3), x1 = Math.floor((c + 1) * w / 3), y0 = Math.floor(r * h / 3), y1 = Math.floor((r + 1) * h / 3)
    const sa = [0, 0, 0], sb = [0, 0, 0]; let n = 0, la = 0, lb = 0
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const i = y * w + x; for (let k = 0; k < 3; k++) { sa[k]! += ref.rgb[i * 3 + k]!; sb[k]! += rt.rgb[i * 3 + k]! } la += La[i]!; lb += Lb[i]!; n++ }
    const ma = sa.map((v) => v / n), mb = sb.map((v) => v / n)
    const [l1, a1, b1] = toLab(ma[0]!, ma[1]!, ma[2]!), [l2, a2, b2] = toLab(mb[0]!, mb[1]!, mb[2]!)
    const dE = Math.hypot(l1 - l2, a1 - a2, b1 - b2); dESum += dE
    regions.push({ row: r, col: c, name: REGION_NAMES[r]![c]!, refRgb: ma.map((v) => Math.round(v)), rtRgb: mb.map((v) => Math.round(v)), dE, lumaRatio: ratio(lb / n, la / n) })
  }
  return { ref: A, rt: B, ssim: ssim(La, Lb, w, h), dE: dESum / 9, lumaRatio: ratio(B.meanLuma, A.meanLuma), detailRatio: ratio(B.detail, A.detail), chromaRatio: ratio(B.chroma, A.chroma), regions }
}

/** 나란히: 참조 | 실시간 | 차이(|Δ| × gain, 휘도) — 같은 높이 */
export function sideBySide(ref: Img, rt0: Img, gain = 3): Img {
  const rt = resize(rt0, ref.w, ref.h), w = ref.w, h = ref.h, W = w * 3 + 8, out = new Uint8Array(W * h * 3).fill(40)
  const La = luma(ref), Lb = luma(rt)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x
    for (let k = 0; k < 3; k++) { out[(y * W + x) * 3 + k] = ref.rgb[i * 3 + k]!; out[(y * W + x + w + 4) * 3 + k] = rt.rgb[i * 3 + k]! }
    const d = (Lb[i]! - La[i]!) * gain, o = (y * W + x + 2 * w + 8) * 3 // 빨강 = 실시간이 더 밝음 · 파랑 = 더 어두움
    out[o] = Math.min(255, Math.round(Math.max(0, d) * 255)); out[o + 1] = Math.min(255, Math.round(Math.abs(d) * 60)); out[o + 2] = Math.min(255, Math.round(Math.max(0, -d) * 255))
  }
  return { w: W, h, rgb: out }
}
/** 세로로 잇기(장 I~IV 한 장에) */
export function stack(ims: readonly Img[], gap = 6): Img {
  const W = Math.max(...ims.map((i) => i.w)), H = ims.reduce((s, i) => s + i.h, 0) + gap * Math.max(0, ims.length - 1), out = new Uint8Array(W * H * 3).fill(20)
  let y0 = 0
  for (const im of ims) { for (let y = 0; y < im.h; y++) out.set(im.rgb.subarray(y * im.w * 3, (y + 1) * im.w * 3), ((y0 + y) * W) * 3); y0 += im.h + gap }
  return { w: W, h: H, rgb: out }
}
/** 같은 길에서 두 장(프레임)이 얼마나 다른가 — ART-TIME-01 확인: 1 − SSIM 과 평균 ΔE */
export function change(a: Img, b0: Img): { dissim: number; dE: number } {
  const c = compare(a, b0)
  return { dissim: 1 - c.ssim, dE: c.dE }
}

/** RT-Q4: 한 물체(예: 결정)만 덮는 가리개 안에서만 — 평균 휘도 · 휘도 퍼짐(표준편차 = 면마다 밝기 차이 · 평평한 판이면 0) · 밝은 화소 몫(> 0.6 — 모서리·반짝임) · 화소 ΔE 평균 · 잔 짜임(기울기) 비.
 *  가리개 = 그 물체만 그린 실시간 그림(검은 바탕)에서 가장 밝은 채널 > `cut`(8비트) — 가림(앞 물체)은 무시(근사). 가리개 화소가 없으면 null. */
export interface MaskedCompare { pixels: number; ref: { meanLuma: number; std: number; bright: number; detail: number }; rt: { meanLuma: number; std: number; bright: number; detail: number }; lumaRatio: number; stdRatio: number; detailRatio: number; dE: number }
export function maskOf(only: Img, cut = 6): Uint8Array { const m = new Uint8Array(only.w * only.h); for (let i = 0; i < m.length; i++) m[i] = Math.max(only.rgb[i * 3]!, only.rgb[i * 3 + 1]!, only.rgb[i * 3 + 2]!) > cut ? 1 : 0; return m }
export function compareMasked(ref: Img, rt0: Img, mask0: Img | Uint8Array): MaskedCompare | null {
  const w = ref.w, h = ref.h, rt = resize(rt0, w, h)
  const mask = mask0 instanceof Uint8Array ? mask0 : maskOf(resize(mask0, w, h))
  const La = luma(ref), Lb = luma(rt)
  const one = (L: Float32Array) => {
    let n = 0, s = 0, s2 = 0, br = 0, d = 0, nd = 0
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (!mask[i]) continue; const v = L[i]!; n++; s += v; s2 += v * v; if (v > 0.6) br++
      if (x + 1 < w && y + 1 < h && mask[i + 1] && mask[i + w]) { d += Math.abs(L[i + 1]! - v) + Math.abs(L[i + w]! - v); nd++ } }
    const mean = n ? s / n : 0
    return { n, meanLuma: mean, std: n ? Math.sqrt(Math.max(0, s2 / n - mean * mean)) : 0, bright: n ? br / n : 0, detail: nd ? d / nd : 0 }
  }
  const A = one(La), B = one(Lb)
  if (!A.n) return null
  let dE = 0
  for (let i = 0; i < mask.length; i++) if (mask[i]) { const [l1, a1, b1] = toLab(ref.rgb[i * 3]!, ref.rgb[i * 3 + 1]!, ref.rgb[i * 3 + 2]!), [l2, a2, b2] = toLab(rt.rgb[i * 3]!, rt.rgb[i * 3 + 1]!, rt.rgb[i * 3 + 2]!); dE += Math.hypot(l1 - l2, a1 - a2, b1 - b2) }
  const strip = (o: typeof A) => ({ meanLuma: o.meanLuma, std: o.std, bright: o.bright, detail: o.detail })
  return { pixels: A.n, ref: strip(A), rt: strip(B), lumaRatio: ratio(B.meanLuma, A.meanLuma), stdRatio: ratio(B.std, A.std), detailRatio: ratio(B.detail, A.detail), dE: dE / A.n }
}

/** TIDE-SALT-01 / RT-STRIPES-01 세로 결: 사각형(0..1 비율 [x0, y0, x1, y1]) 안 밝은 화소(> 0.02)에서 |가로 이웃 2차 차분| 평균 / |세로 이웃 2차 차분| 평균.
 *  세로 줄(가로로 바뀌는 무늬)이 있으면 커짐 · hf = 두 차분 합의 평균(고주파 양) · mean = 사각형 평균 휘도 */
export function hvRatio(im: Img, rect: readonly [number, number, number, number]): { ratio: number; hf: number; mean: number; n: number } {
  const L = luma(im), w = im.w, x0 = Math.max(1, Math.floor(rect[0] * w)), x1 = Math.min(w - 1, Math.ceil(rect[2] * w)), y0 = Math.max(1, Math.floor(rect[1] * im.h)), y1 = Math.min(im.h - 1, Math.ceil(rect[3] * im.h))
  let dx = 0, dy = 0, n = 0, sum = 0
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const i = y * w + x, v = L[i]!; sum += v; if (v <= 0.02) continue
    dx += Math.abs(L[i - 1]! - 2 * v + L[i + 1]!); dy += Math.abs(L[i - w]! - 2 * v + L[i + w]!); n++ }
  const all = Math.max(1, (x1 - x0) * (y1 - y0))
  return { ratio: dy > 0 ? dx / dy : 1, hf: n ? (dx + dy) / n : 0, mean: sum / all, n }
}

/** TIDE-SALT-01 소금꽃 덩이 크기 분포: 가리개(1 = 덩이 화소)의 4-이웃 이은 덩이 넓이(화소) — 큰 것부터. 화소 수가 많으면 [넓이…] 길이가 덩이 개수. */
export function blobAreas(mask: Uint8Array, w: number, _h?: number): number[] {
  const seen = new Uint8Array(mask.length), out: number[] = [], st: number[] = []
  for (let s = 0; s < mask.length; s++) {
    if (!mask[s] || seen[s]) continue
    let a = 0; st.push(s); seen[s] = 1
    while (st.length) { const i = st.pop()!, x = i % w; a++
      for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i >= w ? i - w : -1, i + w < mask.length ? i + w : -1]) if (j >= 0 && mask[j] && !seen[j]) { seen[j] = 1; st.push(j) } }
    out.push(a)
  }
  return out.sort((p, q) => q - p)
}
/** 덩이 넓이 통계: 개수 · 가장 큰 덩이가 전체 덩이 화소에서 차지하는 몫(구름 덩어리면 큼) · 넓이 가중 중앙값(화소 하나가 속한 덩이의 넓이 중앙값) */
export function blobStats(areas: readonly number[]): { count: number; total: number; largestShare: number; weightedMedian: number; p90: number } {
  const total = areas.reduce((s, a) => s + a, 0)
  if (!total) return { count: 0, total: 0, largestShare: 0, weightedMedian: 0, p90: 0 }
  const asc = [...areas].sort((p, q) => p - q), at = (q: number) => { let c = 0; for (const a of asc) { c += a; if (c >= q * total) return a } return asc[asc.length - 1]! }
  return { count: areas.length, total, largestShare: areas[0]! / total, weightedMedian: at(0.5), p90: at(0.9) }
}

/** TIDE-ROCK-01 바위 결(법선 그림 n·0.5+0.5 — rt-compare --normals · rt-cycles-normals.py): 사각형(0..1 비율) 안에서
 *  dev = 화소 법선과 둘레(반지름 r 상자) 평균 법선 사이 각(도) — 잔 모양의 기울기(부드러운 구름 = 작고 고름 · 각진 바위 = 크고 넓음): 중앙·90 %
 *  edge = 이웃(오른쪽·아래)과 법선이 10°보다 크게 꺾이는 화소 쌍 몫(날카로운 모서리 · 깎인 면 경계) · hf = 법선 2차 차분 |Δ²n| 평균(고주파 에너지)
 *  배경(검정 — 그림 없는 곳 · 결정·물을 뺀 자리)은 뺌. */
export function normalStats(im: Img, rect: readonly [number, number, number, number], r = 3): { devMedian: number; devP90: number; edge: number; hf: number; n: number } {
  const w = im.w, h = im.h, N = new Float32Array(w * h * 3), ok = new Uint8Array(w * h)
  for (let i = 0; i < w * h; i++) {
    const x = im.rgb[i * 3]! / 127.5 - 1, y = im.rgb[i * 3 + 1]! / 127.5 - 1, z = im.rgb[i * 3 + 2]! / 127.5 - 1, l = Math.hypot(x, y, z)
    if (l > 0.5 && im.rgb[i * 3]! + im.rgb[i * 3 + 1]! + im.rgb[i * 3 + 2]! > 24) { N[i * 3] = x / l; N[i * 3 + 1] = y / l; N[i * 3 + 2] = z / l; ok[i] = 1 }
  }
  const x0 = Math.max(r, Math.floor(rect[0] * w)), x1 = Math.min(w - r - 1, Math.ceil(rect[2] * w)), y0 = Math.max(r, Math.floor(rect[1] * h)), y1 = Math.min(h - r - 1, Math.ceil(rect[3] * h))
  const dev: number[] = [], deg = 180 / Math.PI, dot = (a: number, b: number) => N[a * 3]! * N[b * 3]! + N[a * 3 + 1]! * N[b * 3 + 1]! + N[a * 3 + 2]! * N[b * 3 + 2]!
  let pairs = 0, sharp = 0, hf = 0, nh = 0
  const cos10 = Math.cos(10 / deg)
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const i = y * w + x; if (!ok[i]) continue
    let mx = 0, my = 0, mz = 0
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const j = i + dy * w + dx; if (ok[j]) { mx += N[j * 3]!; my += N[j * 3 + 1]!; mz += N[j * 3 + 2]! } }
    const ml = Math.hypot(mx, my, mz) || 1
    dev.push(Math.acos(Math.max(-1, Math.min(1, (N[i * 3]! * mx + N[i * 3 + 1]! * my + N[i * 3 + 2]! * mz) / ml))) * deg)
    for (const j of [i + 1, i + w]) if (ok[j]) { pairs++; if (dot(i, j) < cos10) sharp++ }
    if (ok[i - 1] && ok[i + 1] && ok[i - w] && ok[i + w]) { let s = 0; for (let c = 0; c < 3; c++) { const v = N[i * 3 + c]!; s += Math.abs(N[(i - 1) * 3 + c]! - 2 * v + N[(i + 1) * 3 + c]!) + Math.abs(N[(i - w) * 3 + c]! - 2 * v + N[(i + w) * 3 + c]!) } hf += s; nh++ }
  }
  dev.sort((a, b) => a - b)
  const q = (p: number) => (dev.length ? dev[Math.min(dev.length - 1, Math.floor(p * dev.length))]! : 0)
  return { devMedian: q(0.5), devP90: q(0.9), edge: pairs ? sharp / pairs : 0, hf: nh ? hf / nh : 0, n: dev.length }
}
