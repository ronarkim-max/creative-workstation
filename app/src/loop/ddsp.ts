/**
 * DDSP-01 — 소리를 "하모닉 + 걸러진 잡음" 구조로 뜯고 다시 합성한다(학습 없는 해석적 DDSP).
 *
 * 차용: Engel·Hantrakul·Gu·Roberts, "DDSP: Differentiable Digital Signal Processing", ICLR 2020 — 디코더 쪽 신호 구조
 * (하모닉 가산 합성기: f0·전체 진폭·하모닉 분포 / 걸러진 잡음: 프레임마다 대역 크기 / 다중 스케일 스펙트럼 손실).
 * f0는 YIN(de Cheveigné·Kawahara, JASA 2002)으로 잰다. 원리만 가져와 직접 구현 — Magenta 코드·가중치 없음, 새 의존성 없음.
 *
 * 정직한 경계(AI-STRUCT-CORE): 원 논문은 신경망 인코더/디코더가 f0·음량에서 하모닉 분포·잡음 대역을 **예측**한다.
 * 여기서는 그 신경망이 없다 — 같은 값들을 신호에서 **직접 잰다**(분석). 그래서 이것은 "학습된 DDSP 모델"이 아니고
 * "DDSP 신호 구조로의 분석·재합성"이다. 대신 결과가 블랙박스가 아니다: 프레임마다 f0·진폭·하모닉·잡음 대역이 숫자로 남아
 * 사람이 그대로 고치고(이조·기울기·잡음 양) 다시 합성할 수 있다(구조를 뜯을 수 있는 재료).
 * 음량은 RMS dB(원 논문은 A-가중 음량 — 근사라고 표시).
 */

export interface DdspParams {
  sr: number
  hop: number
  /** 프레임 수 */
  frames: number
  /** 프레임마다 f0(Hz). 무성이면 앞 값을 이어 씀(합성은 진폭 0) */
  f0: Float64Array
  /** 유성 여부(YIN 문턱을 넘었나) */
  voiced: Uint8Array
  /** 하모닉 진폭(프레임 × K, 선형) — 1번째가 기음 */
  harm: Float64Array[]
  /** 잡음 대역 크기(프레임 × B) — 그 대역만 놓고 본 흰 잡음의 시간 영역 표준편차 σ(선형) */
  noise: Float64Array[]
  /** 잡음 대역 경계(Hz, B+1개) */
  bands: Float64Array
  /** 프레임 RMS(dB) — 표시·탐색용(합성엔 하모닉·잡음 값을 씀) */
  loudnessDb: Float64Array
}

// ------------------------------------------------------------------ FFT(반복 radix-2, 제자리)
export function fft(re: Float64Array, im: Float64Array) {
  const n = re.length
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1
    for (; j & bit; bit >>= 1) j ^= bit
    j ^= bit
    if (i < j) { let t = re[i]!; re[i] = re[j]!; re[j] = t; t = im[i]!; im[i] = im[j]!; im[j] = t }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const a = (-2 * Math.PI) / len, wr = Math.cos(a), wi = Math.sin(a)
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0
      for (let k = 0; k < len / 2; k++) {
        const p = i + k, q = p + len / 2
        const tr = re[q]! * cr - im[q]! * ci, ti = re[q]! * ci + im[q]! * cr
        re[q] = re[p]! - tr; im[q] = im[p]! - ti; re[p] = re[p]! + tr; im[p] = im[p]! + ti
        const nr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = nr
      }
    }
  }
}

const hann = (n: number) => { const w = new Float64Array(n); for (let i = 0; i < n; i++) w[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n); return w }

/** 한 창의 크기 스펙트럼(0..n/2) */
export function magSpectrum(x: ArrayLike<number>, start: number, n: number, win: Float64Array): Float64Array {
  const re = new Float64Array(n), im = new Float64Array(n)
  for (let i = 0; i < n; i++) { const j = start + i; re[i] = (j >= 0 && j < x.length ? x[j]! : 0) * win[i]! }
  fft(re, im)
  const m = new Float64Array(n / 2 + 1)
  for (let k = 0; k <= n / 2; k++) m[k] = Math.hypot(re[k]!, im[k]!)
  return m
}

/** 스펙트럼 무게중심(Hz) — 밝기. 소리가 없으면 0 */
export function spectralCentroid(x: ArrayLike<number>, sr: number, n = 1024): number {
  const win = hann(n)
  let num = 0, den = 0
  for (let s = 0; s + n <= x.length; s += n / 2) {
    const m = magSpectrum(x, s, n, win)
    for (let k = 1; k < m.length; k++) { num += m[k]! * (k * sr) / n; den += m[k]! }
  }
  return den > 0 ? num / den : 0
}

// ------------------------------------------------------------------ YIN f0
/** YIN 한 프레임 — [f0(Hz) | 0, 비주기성(작을수록 확실)] */
export function yin(x: ArrayLike<number>, start: number, w: number, sr: number, fmin = 50, fmax = 1000, threshold = 0.15): [number, number] {
  const tauMax = Math.min(Math.floor(sr / fmin), w - 1), tauMin = Math.max(2, Math.floor(sr / fmax))
  const d = new Float64Array(tauMax + 1)
  for (let tau = 1; tau <= tauMax; tau++) {
    let s = 0
    for (let i = 0; i < w; i++) { const a = start + i, b = a + tau; const xa = a >= 0 && a < x.length ? x[a]! : 0, xb = b >= 0 && b < x.length ? x[b]! : 0; const df = xa - xb; s += df * df }
    d[tau] = s
  }
  // 누적 평균 정규화 차이 함수
  const cm = new Float64Array(tauMax + 1); cm[0] = 1
  let run = 0
  for (let tau = 1; tau <= tauMax; tau++) { run += d[tau]!; cm[tau] = run > 0 ? (d[tau]! * tau) / run : 1 }
  let tau = -1
  for (let t = tauMin; t <= tauMax; t++) if (cm[t]! < threshold) { while (t + 1 <= tauMax && cm[t + 1]! < cm[t]!) t++; tau = t; break }
  if (tau < 0) { // 문턱 아래가 없음 → 무성(가장 낮은 값만 보고)
    let best = tauMin; for (let t = tauMin; t <= tauMax; t++) if (cm[t]! < cm[best]!) best = t
    return [0, cm[best]!]
  }
  // 포물선 보간
  const a = cm[tau - 1] ?? cm[tau]!, b = cm[tau]!, c = cm[tau + 1] ?? cm[tau]!
  const den = a - 2 * b + c, shift = den !== 0 ? (0.5 * (a - c)) / den : 0
  return [sr / (tau + Math.max(-1, Math.min(1, shift))), b]
}

// ------------------------------------------------------------------ 분석
export interface AnalyzeOptions { hop?: number; win?: number; harmonics?: number; bandsN?: number; fmin?: number; fmax?: number }

/** 하모닉 k·f0의 진폭(창 낀 DFT를 그 주파수에서 직접 — 정수 빈에 묶이지 않음) */
function harmonicAmp(x: ArrayLike<number>, start: number, n: number, win: Float64Array, wsum: number, f: number, sr: number): number {
  const w = (2 * Math.PI * f) / sr
  let re = 0, im = 0
  for (let i = 0; i < n; i++) { const j = start + i; const v = (j >= 0 && j < x.length ? x[j]! : 0) * win[i]!; re += v * Math.cos(w * i); im -= v * Math.sin(w * i) }
  return (2 * Math.hypot(re, im)) / wsum
}

/** 신호 → DDSP 값(프레임마다 f0·하모닉·잡음). 결정적 */
export function analyze(x: Float32Array, sr: number, o: AnalyzeOptions = {}): DdspParams {
  const hop = o.hop ?? 256, n = o.win ?? 1024, K = o.harmonics ?? 32, B = o.bandsN ?? 16
  const frames = Math.max(1, Math.ceil(x.length / hop))
  const win = hann(n); let wsum = 0, w2 = 0; for (const v of win) { wsum += v; w2 += v * v }
  // 잡음 대역 값 = 그 대역이 흰 잡음이라면의 시간 영역 표준편차(σ): E|X_k| = σ·√Σw²·√π/2 (레일리 분포 평균) → σ = 평균|X| / (√Σw²·√π/2)
  const NOISE_DEN = Math.sqrt(w2) * Math.sqrt(Math.PI) / 2
  const f0 = new Float64Array(frames), voiced = new Uint8Array(frames), loud = new Float64Array(frames)
  const harm: Float64Array[] = [], noise: Float64Array[] = []
  // 대역: 40 Hz ~ 나이퀴스트, 로그 간격
  const bands = new Float64Array(B + 1); const lo = 40, hi = sr / 2
  for (let b = 0; b <= B; b++) bands[b] = lo * Math.pow(hi / lo, b / B)
  bands[0] = 0
  let last = 0
  for (let f = 0; f < frames; f++) {
    const c = f * hop, start = c - n / 2
    let e = 0; for (let i = 0; i < n; i++) { const j = start + i; const v = j >= 0 && j < x.length ? x[j]! : 0; e += v * v }
    loud[f] = 10 * Math.log10(e / n + 1e-12)
    const [p] = yin(x, start, n / 2, sr, o.fmin ?? 50, o.fmax ?? 1000)
    if (p > 0 && loud[f]! > -70) { f0[f] = p; voiced[f] = 1; last = p } else f0[f] = last
    const h = new Float64Array(K)
    if (voiced[f]) for (let k = 1; k <= K; k++) { const fk = k * f0[f]!; if (fk < sr / 2) h[k - 1] = harmonicAmp(x, start, n, win, wsum, fk, sr) }
    harm.push(h)
  }
  // 잡음 = 하모닉 사이 빈의 크기(원래 신호 스펙트럼에서 k·f0 둘레 ±2.5빈을 뺀 나머지) — 우리 합성은 원래와 위상이 달라
  // 시간 영역에서 빼면(잔차) 하모닉이 잡음으로 새어 나감. 그래서 스펙트럼에서 하모닉 자리를 비우고 잰다(Serra·Smith SMS의 잔차 대신 쓰는 단순판)
  const binHz = sr / n
  for (let f = 0; f < frames; f++) {
    const m = magSpectrum(x, f * hop - n / 2, n, win)
    const nb = new Float64Array(B)
    for (let b = 0; b < B; b++) {
      const k0 = Math.max(1, Math.floor((bands[b]! * n) / sr)), k1 = Math.min(n / 2, Math.max(k0 + 1, Math.floor((bands[b + 1]! * n) / sr)))
      let s = 0, c = 0
      for (let k = k0; k < k1; k++) {
        if (voiced[f]) { const h = (k * binHz) / f0[f]!, near = Math.abs(h - Math.round(h)) * f0[f]! / binHz; if (Math.round(h) >= 1 && Math.round(h) <= K && near < 2.5) continue }
        s += m[k]!; c++
      }
      nb[b] = c ? s / c / NOISE_DEN : 0
    }
    noise.push(nb)
  }
  return { sr, hop, frames, f0, voiced, harm, noise, bands, loudnessDb: loud }
}

// ------------------------------------------------------------------ 합성
/** 하모닉 가산 합성 — 프레임 중심 사이 선형 보간, 위상 누적(f0가 움직여도 매끄러움), 나이퀴스트 넘는 배음은 뺌 */
export function synthHarmonic(p: DdspParams, length: number): Float32Array {
  const out = new Float32Array(length), K = p.harm[0]?.length ?? 0
  const ph = new Float64Array(K)
  for (let i = 0; i < length; i++) {
    const fpos = i / p.hop, f = Math.min(p.frames - 1, Math.floor(fpos)), g = Math.min(p.frames - 1, f + 1), t = fpos - f
    const f0 = p.f0[f]! * (1 - t) + p.f0[g]! * t
    let y = 0
    for (let k = 0; k < K; k++) {
      const a = p.harm[f]![k]! * (1 - t) + p.harm[g]![k]! * t
      const fk = (k + 1) * f0
      ph[k] = (ph[k]! + fk / p.sr) % 1
      if (a > 0 && fk < p.sr / 2) y += a * Math.sin(2 * Math.PI * ph[k]!)
    }
    out[i] = y
  }
  return out
}

/** 결정적 난수(xorshift32) — 같은 시드 = 같은 잡음 */
export function rng32(seed: number) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296 } }

/** 걸러진 잡음 — 프레임마다 흰 잡음의 스펙트럼을 대역 크기로 빚어 겹쳐 더함(Hann 50% → 합 1) */
export function synthNoise(p: DdspParams, length: number, seed = 1): Float32Array {
  const n = p.hop * 2, out = new Float32Array(length), win = hann(n), rnd = rng32(seed)
  const B = p.bands.length - 1
  // 빈 크기 M(전 대역 같음)의 역 FFT는 표준편차 M/√n, Hann 50% 겹쳐 더하기는 분산을 평균 Σw²=3/4배 → σ가 되려면 M = σ·√n/√0.75
  const SCALE = Math.sqrt(n) / Math.sqrt(0.75)
  for (let f = 0; f < p.frames; f++) {
    const re = new Float64Array(n), im = new Float64Array(n)
    for (let k = 1; k < n / 2; k++) {
      const hz = (k * p.sr) / n
      let b = 0; while (b < B - 1 && hz >= p.bands[b + 1]!) b++
      // 랜덤 위상 + 대역 크기
      const mag = (p.noise[f]![b] ?? 0) * SCALE, phi = 2 * Math.PI * rnd()
      re[k] = mag * Math.cos(phi); im[k] = mag * Math.sin(phi); re[n - k] = re[k]!; im[n - k] = -im[k]!
    }
    // 역 FFT(켤레 → FFT → 켤레 / n)
    for (let k = 0; k < n; k++) im[k] = -im[k]!
    fft(re, im)
    const start = f * p.hop - p.hop
    for (let i = 0; i < n; i++) { const j = start + i; if (j >= 0 && j < length) out[j] = out[j]! + ((re[i]! / n) * win[i]!) }
  }
  return out
}

/** 하모닉 + 잡음 */
export function synth(p: DdspParams, length: number, seed = 1): Float32Array {
  const h = synthHarmonic(p, length), z = synthNoise(p, length, seed)
  for (let i = 0; i < length; i++) h[i] = h[i]! + z[i]!
  return h
}

// ------------------------------------------------------------------ 구조 고치기(사람이 직접 — 결과가 아니라 값을 고침)
const cloneP = (p: DdspParams): DdspParams => ({ ...p, f0: p.f0.slice(), voiced: p.voiced.slice(), harm: p.harm.map((h) => h.slice()), noise: p.noise.map((z) => z.slice()), loudnessDb: p.loudnessDb.slice(), bands: p.bands.slice() })
/** 반음 단위 이조(하모닉 분포는 그대로 — 음색 유지) */
export function transpose(p: DdspParams, semitones: number): DdspParams { const q = cloneP(p), r = Math.pow(2, semitones / 12); for (let i = 0; i < q.frames; i++) q.f0[i] = q.f0[i]! * r; return q }
/** 하모닉 기울기(옥타브당 dB — 음수면 어두워짐) */
export function tilt(p: DdspParams, dbPerOct: number): DdspParams { const q = cloneP(p); for (const h of q.harm) for (let k = 0; k < h.length; k++) h[k] = h[k]! * Math.pow(10, (dbPerOct * Math.log2(k + 1)) / 20); return q }
/** 잡음 양(배) */
export function noiseGain(p: DdspParams, g: number): DdspParams { const q = cloneP(p); for (const z of q.noise) for (let b = 0; b < z.length; b++) z[b] = z[b]! * g; return q }
/** 하모닉만 남기기/빼기 등 k번째 하모닉 배율 */
export function harmonicGain(p: DdspParams, k: number, g: number): DdspParams { const q = cloneP(p); for (const h of q.harm) if (k - 1 < h.length) h[k - 1] = h[k - 1]! * g; return q }

// ------------------------------------------------------------------ 오차(다중 스케일 스펙트럼 손실, 원 논문 식 — 크기 L1 + 로그 크기 L1)
export function spectralLoss(a: ArrayLike<number>, b: ArrayLike<number>, sizes = [2048, 1024, 512, 256]): number {
  let total = 0
  for (const n of sizes) {
    const win = hann(n); let lin = 0, lg = 0, ref = 0
    for (let s = 0; s + n <= Math.min(a.length, b.length); s += n / 4) {
      const ma = magSpectrum(a, s, n, win), mb = magSpectrum(b, s, n, win)
      for (let k = 0; k < ma.length; k++) { lin += Math.abs(ma[k]! - mb[k]!); ref += ma[k]!; lg += Math.abs(Math.log(ma[k]! + 1e-5) - Math.log(mb[k]! + 1e-5)) }
    }
    total += (ref > 0 ? lin / ref : 0) + lg / Math.max(1, (Math.min(a.length, b.length) / (n / 4)) * (n / 2 + 1)) / 10
  }
  return total / sizes.length
}

/** 기준선(비교용): 잰 f0와 RMS만으로 만든 사인 — "구조 없이 음높이·음량만" */
export function sineBaseline(p: DdspParams, length: number): Float32Array {
  const out = new Float32Array(length); let ph = 0
  for (let i = 0; i < length; i++) {
    const f = Math.min(p.frames - 1, Math.floor(i / p.hop))
    const amp = p.voiced[f] ? Math.SQRT2 * Math.pow(10, p.loudnessDb[f]! / 20) : 0
    ph = (ph + p.f0[f]! / p.sr) % 1
    out[i] = amp * Math.sin(2 * Math.PI * ph)
  }
  return out
}

/** 사람이 읽는 요약(재료 카드) */
export function describe(p: DdspParams): { voicedRatio: number; medianF0: number; harmonics: number; noiseToHarmonicDb: number } {
  const v: number[] = []; let h = 0, z = 0
  for (let f = 0; f < p.frames; f++) { if (p.voiced[f]) v.push(p.f0[f]!); for (const a of p.harm[f]!) h += a * a; for (const b of p.noise[f]!) z += b * b }
  v.sort((a, b) => a - b)
  return { voicedRatio: v.length / p.frames, medianF0: v.length ? v[v.length >> 1]! : 0, harmonics: p.harm[0]?.length ?? 0, noiseToHarmonicDb: h > 0 ? 10 * Math.log10((z + 1e-20) / h) : Infinity }
}
