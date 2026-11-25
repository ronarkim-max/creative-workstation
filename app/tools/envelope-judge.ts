/**
 * envelope 판정기(AIX-2 정정 · 11-26 독립 검토 항목 4) — 두 구간 envelope(올라감 A ms → 내려감 D ms)의 녹음/엔진 PCM을
 * 원리 식과 **같은 정의로** 잰다. 옛 PC 판정기(docs/working/evidence/AIX2-20261125/aix2-judge.mjs)는 "|v| ≤ 1e-4가 되는 첫 표본"을
 * 실제 0 도달 시각(A+D)과 비교해 이상적 파형에서도 −D·1e-4 ≈ −1.79표본(44.1 kHz)이 났다(판정기 자체의 치우침 — 아래 legacyZeroAt).
 *
 * 정의(이 파일이 정본):
 *  - 표본 시각: 표본 n의 시각 = n / sr. 모든 시각은 표본 단위 실수(소수 표본 허용).
 *  - 시작 t0: 올라가는 구간에서 값이 꼭대기의 10%~90%인 표본에 맞춘 직선이 0을 지나는 시각(소수 표본). 첫 0 아닌 표본에 기대지 않음.
 *  - 꼭대기 도달 = 같은 직선이 꼭대기 값에 닿는 시각 − t0 (기대 A·sr/1000).
 *  - 0 도달 = 내려가는 구간에서 꼭대기의 90%~10%인 표본에 맞춘 직선이 0을 지나는 시각 − t0 (기대 (A+D)·sr/1000).
 *    → 문턱 근처 표본(양자화·끝 표본 처리)이 아니라 구간 전체의 기울기·자리로 잼. 16 bit 양자화(±½ LSB)는 수천 표본 맞춤에서 평균으로 사라짐.
 *  - 허용치: 시각 ±1표본(옛 판정기와 같음 — 넓히지 않음) · 모양 = 1/A_samples + 1 LSB(옛 판정기와 같음).
 *  - 정보(합불 아님): 끝 표본 = 내려간 뒤 처음으로 양자화 값이 정확히 0인 표본 − floor(t0) · 같은 식 모형이 내는 그 표본(modelLastZero).
 */

export interface EnvSpec { sr: number; attackMs: number; decayMs: number; peak?: number; lsb?: number }
export interface LineFit { slope: number; intercept: number; n: number }
export interface EnvJudge {
  onset: number; attackSlope: number; decaySlope: number
  peakTime: number; peakWant: number; passPeak: boolean
  decayStart: number
  zeroTime: number; zeroWant: number; passZero: boolean
  shapeErr: number; shapeTol: number; passShape: boolean
  firstExactZero: number; modelFirstExactZero: number
  legacyZeroAt: number; legacyZeroWantSameRule: number
  tolSamples: number
}

/** 값이 (lo, hi) 안인 표본 [from, to)에 최소제곱 직선 */
export function fitLine(x: ArrayLike<number>, from: number, to: number, lo: number, hi: number): LineFit {
  let n = 0, sx = 0, sy = 0
  for (let i = from; i < to; i++) { const v = x[i]!; if (v > lo && v < hi) { n++; sx += i; sy += v } }
  if (n < 2) throw new Error(`fitLine: 맞출 표본 ${n}개(구간 ${from}..${to}, 값 ${lo}..${hi})`)
  const mx = sx / n, my = sy / n; let sxy = 0, sxx = 0
  for (let i = from; i < to; i++) { const v = x[i]!; if (v > lo && v < hi) { sxy += (i - mx) * (v - my); sxx += (i - mx) ** 2 } }
  const slope = sxy / sxx
  return { slope, intercept: my - slope * mx, n }
}
const at = (f: LineFit, y: number) => (y - f.intercept) / f.slope

/** 원리 식(시작 t0에서의 상대 시각 u, 표본 단위) */
export const envModel = (A: number, D: number, peak = 1) => (u: number) => (u <= 0 ? 0 : u <= A ? (peak * u) / A : Math.max(0, peak * (1 - (u - A) / D)))

/** 옛 판정기의 0 시점(그대로 — 비교용): s0 = 첫 |v|>1e-6 표본 − 1, 그 뒤 A+10부터 |v| ≤ 1e-4인 첫 표본 − s0 */
export function legacyZeroAt(x: ArrayLike<number>, A: number): number {
  let s0 = -1; for (let i = 0; i < x.length; i++) if (Math.abs(x[i]!) > 1e-6) { s0 = i - 1; break }
  for (let i = s0 + Math.ceil(A) + 10; i < x.length; i++) if (Math.abs(x[i]!) <= 1e-4) return i - s0
  return -1
}

export function judgeEnvelope(x: ArrayLike<number>, spec: EnvSpec, tolSamples = 1): EnvJudge {
  const P = spec.peak ?? 1, A = (spec.attackMs * spec.sr) / 1000, D = (spec.decayMs * spec.sr) / 1000, lsb = spec.lsb ?? 0
  let first = -1; for (let i = 0; i < x.length; i++) if (Math.abs(x[i]!) > Math.max(lsb / 2, 1e-9)) { first = i; break }
  if (first < 0) throw new Error('judgeEnvelope: 무음')
  const up = fitLine(x, Math.max(0, first - 2), first + Math.ceil(A) + 2, 0.1 * P, 0.9 * P)
  const t0 = at(up, 0)
  const dFrom = Math.floor(t0 + A) + 2, dTo = Math.min(x.length, Math.ceil(t0 + A + D) + 4)
  const down = fitLine(x, dFrom, dTo, 0.1 * P, 0.9 * P)
  const f = envModel(A, D, P)
  let shapeErr = 0; const win = Math.min(x.length, Math.ceil(t0 + A + D) + Math.round(0.02 * spec.sr))
  for (let i = Math.max(0, Math.floor(t0)); i < win; i++) shapeErr = Math.max(shapeErr, Math.abs(x[i]! - f(i - t0)))
  const shapeTol = P / A + lsb
  // 정보: 처음으로 정확히 0(양자화 뒤 |v| < ½ LSB, lsb=0이면 v ≤ 0)인 표본(내려간 뒤) — 끝 표본 처리 비교용, 합불 아님
  const isZero = (v: number) => (lsb > 0 ? Math.abs(v) < lsb / 2 : v <= 0)
  let fz = -1; for (let i = dFrom; i < x.length; i++) if (isZero(x[i]!)) { fz = i; break }
  let mz = -1; for (let i = dFrom; i < dTo + 10; i++) if (isZero(f(i - t0))) { mz = i; break }
  const base = Math.floor(t0)
  const peakTime = at(up, P) - t0, zeroTime = at(down, 0) - t0
  return {
    onset: t0, attackSlope: up.slope, decaySlope: down.slope,
    peakTime, peakWant: A, passPeak: Math.abs(peakTime - A) <= tolSamples,
    decayStart: at(down, P) - t0,
    zeroTime, zeroWant: A + D, passZero: Math.abs(zeroTime - (A + D)) <= tolSamples,
    shapeErr, shapeTol, passShape: shapeErr < shapeTol,
    firstExactZero: fz < 0 ? -1 : fz - base, modelFirstExactZero: mz < 0 ? -1 : mz - base,
    legacyZeroAt: legacyZeroAt(x, A), legacyZeroWantSameRule: A + D * (1 - 1e-4 / P),
    tolSamples,
  }
}

/** 시험용 합성 파형: 시작 t0(소수 가능)·A/D ms·꼭대기·길이 · bits가 있으면 그 비트로 반올림(양자화) */
export function synthEnvelope(o: { sr: number; attackMs: number; decayMs: number; onset: number; frames: number; peak?: number; bits?: number; attackScale?: number; decayExtraSamples?: number }): Float32Array {
  const A = ((o.attackMs * o.sr) / 1000) * (o.attackScale ?? 1), D = (o.decayMs * o.sr) / 1000 + (o.decayExtraSamples ?? 0)
  const f = envModel(A, D, o.peak ?? 1), q = o.bits ? 2 ** (o.bits - 1) : 0, out = new Float32Array(o.frames)
  for (let n = 0; n < o.frames; n++) { const v = f(n - o.onset); out[n] = q ? Math.max(-q, Math.min(q - 1, Math.round(v * q))) / q : v }
  return out
}
