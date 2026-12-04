/**
 * BAND-LINK-01(사용자 2026-12-04 15:38 "소리 크기나 주파수 대역별로 해가지고 특정 대역의 소리가 커지면은 거기에 반응한다던가 이런 식으로 연결"):
 * 앱이 스피커로 내는 소리(그래프 소리 + 시퀀서 — 공용 장치 하나, shared-audio meter)의 **크기와 대역 세기**를 0..1 값 넷으로.
 *  - level = 전체 크기(RMS, −60..0 dBFS → 0..1)
 *  - low 20..250 Hz · mid 250..2000 Hz · high 2000..10000 Hz = 그 대역 칸들의 **파워 합**(−80..−20 dB → 0..1 — 넓은 대역이 칸 수로 깎이지 않게; 평균이던 첫 판은 헤드리스 실측에서 고음이 늘 0 · 앱 합성음은 고음이 약해 −60 바닥이면 거의 0)
 * 받는 쪽 이름(정해짐 — 따로 지은 프로그램도 같은 이름을 들음): TD op('/cw_probe/band_low') · Max/TD OSC /cw/band/low · Pd [r cw_band_low] · 앱 안 Blender 잇기 값 band:low.
 * 순수 함수(분석기 글자를 받아 값) — 재는 것은 app/sound-bands-run.ts(화면 스레드, 약 30번/초 · 소리 스레드 코드 없음).
 * 정직하게: 섞여 나간 소리를 잰 값(트랙별 아님) · 분석기의 평활 + 화면 타이머라 수십 ms 늦을 수 있음 · 소리가 꺼져 있으면 0.
 */
export const BAND_NAMES = ['level', 'low', 'mid', 'high'] as const
export type BandName = (typeof BAND_NAMES)[number]
export type BandValues = Record<BandName, number>
export const BAND_RANGES: Record<Exclude<BandName, 'level'>, readonly [number, number]> = { low: [20, 250], mid: [250, 2000], high: [2000, 10000] }
export const BAND_LABELS: Record<BandName, string> = { level: '크기', low: '저음(20–250 Hz)', mid: '중음(250 Hz–2 kHz)', high: '고음(2–10 kHz)' }
export const SILENT: BandValues = { level: 0, low: 0, mid: 0, high: 0 }
/** 받는 쪽 주소·이름 */
export const bandAddress = (n: BandName) => `/cw/band/${n}`
export const bandPdName = (n: BandName) => `cw_band_${n}`
export const bandTdName = (n: BandName) => `band_${n}`
export const bandBlendLabel = (n: BandName) => `band:${n}`

const norm = (db: number, lo: number, hi: number) => (Number.isFinite(db) ? Math.min(1, Math.max(0, (db - lo) / (hi - lo))) : 0)
const r4 = (v: number) => Math.round(v * 10000) / 10000

/**
 * @param freqDb 분석기 getFloatFrequencyData(칸마다 dB · 칸 i = i × sampleRate / fftSize Hz)
 * @param time 분석기 getFloatTimeDomainData(−1..1)
 */
export function bandValues(freqDb: ArrayLike<number>, time: ArrayLike<number>, sampleRate: number): BandValues {
  const binHz = sampleRate / (2 * freqDb.length)
  const band = ([lo, hi]: readonly [number, number]) => {
    const a = Math.max(1, Math.ceil(lo / binHz)), b = Math.min(freqDb.length - 1, Math.floor(hi / binHz))
    if (b < a) return 0
    let p = 0
    for (let i = a; i <= b; i++) { const d = freqDb[i]!; if (Number.isFinite(d)) p += 10 ** (d / 10) }
    return norm(10 * Math.log10(p || 1e-12), -80, -20)
  }
  let s = 0
  for (let i = 0; i < time.length; i++) s += time[i]! * time[i]!
  const rms = time.length ? Math.sqrt(s / time.length) : 0
  return { level: r4(norm(20 * Math.log10(rms || 1e-9), -60, 0)), low: r4(band(BAND_RANGES.low)), mid: r4(band(BAND_RANGES.mid)), high: r4(band(BAND_RANGES.high)) }
}

export { BAND_APPS, bandsProblems, type BandApp, type BandsOut } from '../model/music-bands.ts'
