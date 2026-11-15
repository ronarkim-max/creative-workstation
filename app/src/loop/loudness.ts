/**
 * 라우드니스·트루피크 계량(MUSIC-PRO 5) — 내보낸 전체 신호를 재는 순수 함수.
 * 방식: ITU-R BS.1770 꼴 — K-가중(셸프 + 고역통과) 평균 제곱, 400 ms 블록 · 75% 겹침(100 ms 걸음),
 *  L = −0.691 + 10·log10(Σ 채널 평균 제곱) (스테레오 L·R 가중 1).
 *  통합: 절대 게이트 −70 LUFS → 남은 블록 평균 − 10 LU 상대 게이트 → 둘 다 넘은 블록의 평균. 단기 = 3 s 창(100 ms 걸음)의 최댓값, 순간 = 400 ms 창의 최댓값.
 *  트루피크: 4배 다상 보간(표본 + 사이 세 값)의 최대 |x| → dBTP.
 * 계수·보간 필터는 처리기와 **같은 곳**(worklets/master-dsp.ts masterDsp().k·.fir)에서 꺼낸다 — 실시간 미터와 내보내기 값이 같은 식.
 * 정직: BS.1770-5 원문을 대조하지 못했다(master-dsp.ts 머리 주석). 그래서 화면 표시는 "근사"로 한다. EBU R128 수치(−23 LUFS · −1 dBTP · 400 ms · 3 s · −70/−10)는 조사에서 확인.
 */
import { masterDsp } from '../worklets/master-dsp.ts'

export interface Loudness { integrated: number; momentaryMax: number; shortTermMax: number; truePeakDb: number; samplePeakDb: number }

type Coef = number[]
function biquad(c: Coef, x: Float32Array | Float64Array): Float64Array {
  const y = new Float64Array(x.length)
  let z1 = 0, z2 = 0
  for (let i = 0; i < x.length; i++) { const v = x[i]!, o = c[0]! * v + z1; z1 = c[1]! * v - c[3]! * o + z2; z2 = c[2]! * v - c[4]! * o; y[i] = o }
  return y
}
/** K-가중한 신호(채널 하나) */
export function kWeighted(x: Float32Array | Float64Array, sampleRate: number): Float64Array {
  const k = masterDsp(sampleRate).k as { shelf: Coef; hp: Coef }
  return biquad(k.hp, biquad(k.shelf, x))
}
const toLufs = (ms: number) => (ms > 0 ? -0.691 + 10 * Math.log10(ms) : -Infinity)

/** 트루피크(선형) — 4배 보간 */
export function truePeak(chs: (Float32Array | Float64Array)[], sampleRate: number): number {
  const fir = masterDsp(sampleRate).fir as { taps: number; phases: Float64Array[] }
  const T = fir.taps
  let pk = 0
  for (const x of chs) {
    for (let i = 0; i < x.length; i++) { const a = Math.abs(x[i]!); if (a > pk) pk = a }
    // 구간 (c, c+1)의 보간: 탭 j ↔ x[c − T/2 + 1 + j] (범위 밖은 0)
    for (let c = -1; c < x.length; c++) {
      for (const ph of fir.phases) {
        let s = 0
        for (let j = 0; j < T; j++) { const k = c - T / 2 + 1 + j; if (k >= 0 && k < x.length) s += ph[j]! * x[k]! }
        const a = Math.abs(s); if (a > pk) pk = a
      }
    }
  }
  return pk
}

/** 길이 win 표본·걸음 hop 의 블록 평균 제곱(채널 합) */
function blocks(kch: Float64Array[], win: number, hop: number): number[] {
  const n = kch[0]?.length ?? 0, out: number[] = []
  if (n < win) return out
  const cum = kch.map((k) => { const c = new Float64Array(n + 1); for (let i = 0; i < n; i++) c[i + 1] = c[i]! + k[i]! * k[i]!; return c })
  for (let s = 0; s + win <= n; s += hop) { let z = 0; for (const c of cum) z += (c[s + win]! - c[s]!) / win; out.push(z) }
  return out
}

export function measureLoudness(chs: (Float32Array | Float64Array)[], sampleRate: number): Loudness {
  const k = chs.map((x) => kWeighted(x, sampleRate))
  const m = blocks(k, Math.round(0.4 * sampleRate), Math.round(0.1 * sampleRate))
  const st = blocks(k, Math.round(3 * sampleRate), Math.round(0.1 * sampleRate))
  const abs = m.filter((z) => toLufs(z) > -70)
  let integrated = -Infinity
  if (abs.length) {
    const rel = toLufs(abs.reduce((a, b) => a + b, 0) / abs.length) - 10
    const g = abs.filter((z) => toLufs(z) > rel)
    if (g.length) integrated = toLufs(g.reduce((a, b) => a + b, 0) / g.length)
  }
  let sp = 0
  for (const x of chs) for (let i = 0; i < x.length; i++) { const a = Math.abs(x[i]!); if (a > sp) sp = a }
  const tp = truePeak(chs, sampleRate)
  return {
    integrated,
    momentaryMax: m.length ? toLufs(Math.max(...m)) : -Infinity,
    shortTermMax: st.length ? toLufs(Math.max(...st)) : -Infinity,
    truePeakDb: tp > 0 ? 20 * Math.log10(tp) : -Infinity,
    samplePeakDb: sp > 0 ? 20 * Math.log10(sp) : -Infinity,
  }
}

/** 화면 글: "LUFS −14.2 · TP −1.0 dBTP (근사)" */
export const fmtDb = (x: number) => (Number.isFinite(x) ? x.toFixed(1).replace('-', '−') : '−∞')
