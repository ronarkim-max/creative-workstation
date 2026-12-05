/**
 * PD-MCP-PORT-01 6B — 신호 분석(순수 함수 · 엔진과 무관 · 합성 신호로 단위 시험).
 * RMS·Peak·DC·클리핑·무음/NaN/비정상 · FFT 스펙트럼(주 성분·배음, 포물선 보간) · 트랜지언트 · 창별 시간 변화
 * · 주파수 응답(입력·출력 교차 스펙트럼 H=Sxy/Sxx, 또는 임펄스 응답) · 지연(교차 상관) · 감쇠(dB/s, T60) · 엔벨로프 어택/릴리스.
 */

export interface Stats { n: number; rms: number; peak: number; dc: number; crestDb: number; clipped: number; nan: number; inf: number; denormal: number; silent: boolean }
const DB = (x: number) => 20 * Math.log10(Math.max(x, 1e-12))
export const toDb = DB

export function stats(x: Float32Array, clipAt = 1): Stats {
  let s = 0, s2 = 0, pk = 0, clip = 0, nan = 0, inf = 0, den = 0, n = 0
  for (const v of x) {
    if (Number.isNaN(v)) { nan++; continue }
    if (!Number.isFinite(v)) { inf++; continue }
    const a = Math.abs(v)
    if (a !== 0 && a < 1.1754944e-38) den++
    if (a >= clipAt) clip++
    if (a > pk) pk = a
    s += v; s2 += v * v; n++
  }
  const rms = n ? Math.sqrt(s2 / n) : 0
  return { n: x.length, rms, peak: pk, dc: n ? s / n : 0, crestDb: rms > 0 ? DB(pk / rms) : 0, clipped: clip, nan, inf, denormal: den, silent: rms < 1e-6 && nan + inf === 0 }
}

/** 제자리 복소 FFT(radix-2). re·im 길이 = 2의 거듭제곱 */
export function fft(re: Float64Array, im: Float64Array) {
  const n = re.length
  for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j]!, re[i]!]; [im[i], im[j]] = [im[j]!, im[i]!] } }
  for (let len = 2; len <= n; len <<= 1) {
    const a = (-2 * Math.PI) / len, wr = Math.cos(a), wi = Math.sin(a)
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0
      for (let k = 0; k < len / 2; k++) {
        const ur = re[i + k]!, ui = im[i + k]!, p = i + k + len / 2
        const vr = re[p]! * cr - im[p]! * ci, vi = re[p]! * ci + im[p]! * cr
        re[i + k] = ur + vr; im[i + k] = ui + vi; re[p] = ur - vr; im[p] = ui - vi
        const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t
      }
    }
  }
}
const hann = (n: number) => Float64Array.from({ length: n }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n))
const pow2 = (n: number) => { let p = 1; while (p < n) p <<= 1; return p }

export interface Spectrum { sr: number; size: number; binHz: number; mag: Float64Array /* 선형 진폭(사인 진폭 A → 약 A) */ }
/** Welch 평균 크기 스펙트럼(Hann, 50% 겹침). 사인 진폭 A가 그 bin에서 ≈A가 되게 정규화. */
export function spectrum(x: Float32Array, sr: number, size = 8192): Spectrum {
  size = pow2(size); while (size > x.length && size > 16) size >>= 1
  const w = hann(size), wsum = w.reduce((s, v) => s + v, 0), acc = new Float64Array(size / 2 + 1)
  let frames = 0
  for (let st = 0; st + size <= x.length; st += size / 2) {
    const re = new Float64Array(size), im = new Float64Array(size)
    for (let i = 0; i < size; i++) re[i] = (x[st + i] ?? 0) * w[i]!
    fft(re, im)
    for (let k = 0; k <= size / 2; k++) acc[k]! += Math.hypot(re[k]!, im[k]!)
    frames++
  }
  for (let k = 0; k <= size / 2; k++) acc[k] = (acc[k]! / Math.max(1, frames)) * (2 / wsum)
  return { sr, size, binHz: sr / size, mag: acc }
}

export interface Peak { hz: number; amp: number; db: number }
/** 국소 최대 봉우리(포물선 보간으로 주파수 정밀화). minDb 이상, 큰 순. */
export function peaks(s: Spectrum, minDb = -60, max = 16): Peak[] {
  const m = s.mag, out: Peak[] = []
  for (let k = 2; k < m.length - 2; k++) {
    if (!(m[k]! > m[k - 1]! && m[k]! >= m[k + 1]!)) continue
    const db = DB(m[k]!); if (db < minDb) continue
    const a = DB(m[k - 1]!), b = db, c = DB(m[k + 1]!), d = 0.5 * (a - c) / (a - 2 * b + c || 1e-12)
    out.push({ hz: (k + d) * s.binHz, amp: m[k]!, db: b - 0.25 * (a - c) * d })
  }
  return out.sort((p, q) => q.amp - p.amp).slice(0, max)
}
export const dominant = (s: Spectrum): Peak | null => peaks(s, -120, 1)[0] ?? null
/** hz 근처(±tolHz) 가장 큰 bin의 크기(선형) — 포물선(dB) 보간으로 bin 사이 손실(Hann 최대 1.4dB) 보정 */
export function ampNear(s: Spectrum, hz: number, tolHz = s.binHz * 2): number {
  let mk = -1, mx = 0; const a = Math.max(1, Math.floor((hz - tolHz) / s.binHz)), b = Math.ceil((hz + tolHz) / s.binHz)
  for (let k = a; k <= b && k < s.mag.length - 1; k++) if (s.mag[k]! > mx) { mx = s.mag[k]!; mk = k }
  if (mk < 0 || mx <= 0) return 0
  const l = DB(s.mag[mk - 1]!), c = DB(mx), r = DB(s.mag[mk + 1]!), d = 0.5 * (l - r) / (l - 2 * c + r || 1e-12)
  return Math.abs(d) <= 1 ? Math.pow(10, (c - 0.25 * (l - r) * d) / 20) : mx
}
/** f0 배음 k=1..n 의 크기(dB, 기본음 기준) */
export function harmonics(s: Spectrum, f0: number, n = 8): number[] {
  const base = ampNear(s, f0); return Array.from({ length: n }, (_, i) => DB(ampNear(s, f0 * (i + 1)) / (base || 1e-12)))
}

export interface Window { t: number; rms: number; peak: number }
/** 창별 시간 변화(winSec 창, hopSec 간격) */
export function windows(x: Float32Array, sr: number, winSec = 0.01, hopSec = winSec): Window[] {
  const w = Math.max(1, Math.round(winSec * sr)), h = Math.max(1, Math.round(hopSec * sr)), out: Window[] = []
  for (let st = 0; st + w <= x.length; st += h) { let s2 = 0, pk = 0; for (let i = st; i < st + w; i++) { const v = x[i]!; s2 += v * v; pk = Math.max(pk, Math.abs(v)) } out.push({ t: st / sr, rms: Math.sqrt(s2 / w), peak: pk }) }
  return out
}

/** 트랜지언트(onset): 창 RMS가 직전 창들보다 ratioDb 이상 튀고 floorDb 위인 시점(최소 간격 minGapSec) */
export function transients(x: Float32Array, sr: number, o: { winSec?: number; ratioDb?: number; floorDb?: number; minGapSec?: number } = {}): number[] {
  const ws = windows(x, sr, o.winSec ?? 0.002), ratio = o.ratioDb ?? 9, floor = o.floorDb ?? -50, gap = o.minGapSec ?? 0.01
  const out: number[] = []; let last = -1e9
  for (let i = 3; i < ws.length; i++) {
    const prev = Math.max(ws[i - 1]!.rms, ws[i - 2]!.rms, ws[i - 3]!.rms, 1e-9), cur = ws[i]!.rms
    if (DB(cur) > floor && DB(cur / prev) >= ratio && ws[i]!.t - last >= gap) { out.push(ws[i]!.t); last = ws[i]!.t }
  }
  return out
}

/** 낟알 세기: 창 RMS 엔벨로프가 최대의 hi배를 위로 넘는 횟수(lo배 아래로 내려가야 다시 셈 — 히스테리시스). 부드러운 창(Hann) 낟알용 */
export function bursts(x: Float32Array, sr: number, winSec = 0.002, hi = 0.5, lo = 0.2): number[] {
  const ws = windows(x, sr, winSec), mx = Math.max(...ws.map((w) => w.rms), 1e-12), out: number[] = []; let armed = true
  for (const w of ws) { if (armed && w.rms >= hi * mx) { out.push(w.t); armed = false } else if (!armed && w.rms <= lo * mx) armed = true }
  return out
}

/** 엔벨로프: 창 피크 기준 어택(10%→90%)·릴리스(최대 이후 90%→10%) 초 */
export function envelopeTimes(x: Float32Array, sr: number, winSec = 0.001) {
  const ws = windows(x, sr, winSec); let mi = 0
  for (let i = 0; i < ws.length; i++) if (ws[i]!.peak > ws[mi]!.peak) mi = i
  const pk = ws[mi]?.peak ?? 0
  const first = (from: number, to: number, cond: (v: number) => boolean) => { const d = from <= to ? 1 : -1; for (let i = from; d > 0 ? i <= to : i >= to; i += d) if (cond(ws[i]!.peak)) return i; return -1 }
  const a10 = first(0, mi, (v) => v >= 0.1 * pk), a90 = first(0, mi, (v) => v >= 0.9 * pk)
  let hold = mi; while (hold + 1 < ws.length && ws[hold + 1]!.peak >= 0.9 * pk) hold++
  const r10 = first(hold, ws.length - 1, (v) => v <= 0.1 * pk)
  return { peak: pk, peakT: ws[mi]?.t ?? 0, attack: a10 >= 0 && a90 >= 0 ? ws[a90]!.t - ws[a10]!.t : NaN, release: r10 >= 0 ? ws[r10]!.t - ws[hold]!.t : NaN, onsetT: a10 >= 0 ? ws[a10]!.t : NaN }
}

/** 감쇠 기울기(dB/s)와 T60: 창 RMS(dB)를 피크 이후 floorDb 위 구간에서 직선 맞춤 */
export function decay(x: Float32Array, sr: number, winSec = 0.01, floorDb = -80) {
  const ws = windows(x, sr, winSec); let mi = 0
  for (let i = 0; i < ws.length; i++) if (ws[i]!.rms > ws[mi]!.rms) mi = i
  const pts = ws.slice(mi).filter((w) => DB(w.rms) > floorDb).map((w) => [w.t, DB(w.rms)] as const)
  if (pts.length < 3) return { slopeDbPerSec: NaN, t60: NaN, points: pts.length }
  const n = pts.length, mx = pts.reduce((s, p) => s + p[0], 0) / n, my = pts.reduce((s, p) => s + p[1], 0) / n
  const slope = pts.reduce((s, p) => s + (p[0] - mx) * (p[1] - my), 0) / pts.reduce((s, p) => s + (p[0] - mx) ** 2, 0)
  return { slopeDbPerSec: slope, t60: slope < 0 ? -60 / slope : Infinity, points: n }
}

/** 교차 상관 최대 지점 = y가 x보다 늦은 샘플 수(0..maxLag) */
export function delayBetween(x: Float32Array, y: Float32Array, maxLag: number): { lag: number; corr: number } {
  const n = pow2(x.length + maxLag + 1), xr = new Float64Array(n), xi = new Float64Array(n), yr = new Float64Array(n), yi = new Float64Array(n)
  x.forEach((v, i) => { xr[i] = v }); y.forEach((v, i) => { yr[i] = v })
  fft(xr, xi); fft(yr, yi)
  const cr = new Float64Array(n), ci = new Float64Array(n)
  for (let k = 0; k < n; k++) { cr[k] = yr[k]! * xr[k]! + yi[k]! * xi[k]!; ci[k] = -(yi[k]! * xr[k]! - yr[k]! * xi[k]!) } // conj(Y·conj X) → IFFT via FFT of conj
  fft(cr, ci)
  let best = 0, bv = -Infinity
  for (let l = 0; l <= maxLag; l++) { const v = cr[l]! / n; if (v > bv) { bv = v; best = l } }
  const ex = Math.sqrt(x.reduce((s, v) => s + v * v, 0) * y.reduce((s, v) => s + v * v, 0)) || 1
  return { lag: best, corr: bv / ex }
}

export interface Response { hz: Float64Array; db: Float64Array; binHz: number }
/** 주파수 응답 H(f)=Sxy/Sxx (Welch, Hann). x=입력(잡음·스윕·임펄스), y=출력. */
export function transfer(x: Float32Array, y: Float32Array, sr: number, size = 4096): Response {
  size = Math.min(pow2(size), pow2(x.length) >> 1); const w = hann(size)
  const sxr = new Float64Array(size / 2 + 1), sxi = new Float64Array(size / 2 + 1), sxx = new Float64Array(size / 2 + 1)
  for (let st = 0; st + size <= x.length; st += size / 2) {
    const ar = new Float64Array(size), ai = new Float64Array(size), br = new Float64Array(size), bi = new Float64Array(size)
    for (let i = 0; i < size; i++) { ar[i] = x[st + i]! * w[i]!; br[i] = y[st + i]! * w[i]! }
    fft(ar, ai); fft(br, bi)
    for (let k = 0; k <= size / 2; k++) { sxr[k]! += br[k]! * ar[k]! + bi[k]! * ai[k]!; sxi[k]! += bi[k]! * ar[k]! - br[k]! * ai[k]!; sxx[k]! += ar[k]! ** 2 + ai[k]! ** 2 }
  }
  const hz = new Float64Array(size / 2 + 1), db = new Float64Array(size / 2 + 1)
  for (let k = 0; k <= size / 2; k++) { hz[k] = (k * sr) / size; db[k] = DB(Math.hypot(sxr[k]!, sxi[k]!) / (sxx[k]! || 1e-30)) }
  return { hz, db, binHz: sr / size }
}
/** 응답에서 hz의 dB(가까운 bin 선형 보간) */
export function responseAt(r: Response, hz: number): number { const k = hz / r.binHz, a = Math.floor(k), f = k - a; return (r.db[a] ?? NaN) * (1 - f) + (r.db[a + 1] ?? NaN) * f }
/** 기준 대역(refHz) 대비 처음으로 −3dB 아래가 되는 주파수(위로 훑음) */
export function cutoff3db(r: Response, refHz = 100, dropDb = -3): number {
  const ref = responseAt(r, refHz)
  for (let k = Math.ceil(refHz / r.binHz); k < r.db.length; k++) if (r.db[k]! - ref <= dropDb) {
    const a = r.db[k - 1]! - ref, b = r.db[k]! - ref; return r.hz[k - 1]! + ((dropDb - a) / (b - a || 1e-12)) * r.binHz
  }
  return NaN
}
