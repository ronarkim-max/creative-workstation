/**
 * WAV 읽기·쓰기(MUSIC-V1). 쓰기: 스테레오 16·24비트 PCM(선택 TPDF 디더 — MUSIC-PRO-6) 또는 32비트 실수(넘친 샘플 수를 돌려줌 — 말없이 자르지 않음).
 * 읽기: RIFF/WAVE의 PCM 8·16·24·32비트 정수와 32비트 실수, 1~2채널(그 밖은 이유와 함께 거절). 읽은 PCM은 고치지 않는다(불변 자산).
 */
import type { Pcm } from './music-samples.ts'

/** 내보내기 형식(MUSIC-PRO-6). 작품에 저장하지 않는 내보내기 설정. */
export interface WavFormat {
  /** 16·24 = 정수 PCM, 32 = 32비트 실수(디더 없음 — 줄이는 게 없으니). */
  bits: 16 | 24 | 32
  /** 정수로 줄일 때 마지막에 한 번 TPDF 디더(±1 LSB 삼각 = 2 LSB 피크투피크). */
  dither: boolean
  /** 1차 오류 되먹임 노이즈 셰이핑(디더 잡음을 고역으로 밂). 기본 끔. */
  shape?: boolean
  /** 디더 난수 시드 — 같은 작품·같은 형식 = 같은 파일. */
  seed?: number
}
export const WAV_DITHER_SEED = 0x5eed_c0de
export const WAV_FORMATS: { id: string; label: string; format: WavFormat }[] = [
  { id: '16d', label: '16비트 · 디더', format: { bits: 16, dither: true } },
  { id: '16ds', label: '16비트 · 디더 + 노이즈 셰이핑', format: { bits: 16, dither: true, shape: true } },
  { id: '16', label: '16비트 · 디더 없음(예전 방식)', format: { bits: 16, dither: false } },
  { id: '24d', label: '24비트 · 디더', format: { bits: 24, dither: true } },
  { id: '24', label: '24비트 · 디더 없음', format: { bits: 24, dither: false } },
  { id: '32f', label: '32비트 실수', format: { bits: 32, dither: false } },
]

/** 시드 고정 난수(mulberry32) — [0,1). 오디오 스레드가 아닌 내보내기 끝에서만 씀. */
function rng(seed: number): () => number {
  let a = seed >>> 0
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}

/**
 * 한 채널을 정수로 양자화(디더·셰이핑 포함) — 시험이 직접 부르는 순수 함수.
 * full = 양의 최대 정수(16비트 32767 · 24비트 8388607) — 예전 16비트 쓰기와 같은 배율(디더 끄면 비트 그대로).
 * TPDF: 두 균등 난수의 차(u1−u2) = −1..+1 LSB 삼각 분포(2 LSB p-p). Lukin "Dither comparison"(audio.rightmark.org)
 *   — 2 LSB p-p TPDF가 고조파 왜곡·잡음 변조를 없애는 최소 폭. 비감산 TPDF의 전체 오차 분산 = 디더 1/6 + 반올림 1/12 = 1/4 LSB²(신호와 무관).
 * 셰이핑: 1차 오류 되먹임 x' = x − e[n−1], e = q − x' → 잡음 전달 (1 − z⁻¹)(고역으로). 일반 교과서 구조(Lipshitz·Vanderkooy·Wannamaker
 *   1991 JAES "Minimally audible noise shaping"의 가장 단순한 경우) — 계수 1은 〔추론〕 기본값.
 */
export function quantize(x: Float32Array, full: number, dither: boolean, shape: boolean, seed: number): { q: Int32Array; clipped: number } {
  const q = new Int32Array(x.length), r = rng(seed), lo = -full - 1
  let clipped = 0, e = 0
  for (let i = 0; i < x.length; i++) {
    let v = x[i]!
    if (!Number.isFinite(v)) { v = 0; clipped++ } else if (v > 1 || v < -1) { v = v > 0 ? 1 : -1; clipped++ }
    const s = v * full - (shape ? e : 0)
    const d = dither ? r() - r() : 0
    let n = Math.round(s + d)
    if (n > full) n = full; else if (n < lo) n = lo
    if (shape) e = n - s
    q[i] = n
  }
  return { q, clipped }
}

/**
 * 스테레오 WAV 쓰기. format 없으면 예전과 비트 같은 16비트 PCM(디더 없음) — 옛 부르는 곳·시험 그대로.
 * 디더는 정수로 줄이는 이 마지막 단계에서 한 번만(엔진 출력은 건드리지 않음). 넘친 샘플 수를 돌려줌(말없이 자르지 않음).
 */
export function stereoWav(L: Float32Array, R: Float32Array, sampleRate: number, format: WavFormat = { bits: 16, dither: false }): { bytes: Uint8Array; clipped: number } {
  const n = Math.min(L.length, R.length), bits = format.bits, bps = bits / 8, block = bps * 2
  const buf = new ArrayBuffer(44 + n * block), d = new DataView(buf)
  const text = (o: number, s: string) => { for (let i = 0; i < s.length; i++) d.setUint8(o + i, s.charCodeAt(i)) }
  text(0, 'RIFF'); d.setUint32(4, 36 + n * block, true); text(8, 'WAVE'); text(12, 'fmt ')
  d.setUint32(16, 16, true); d.setUint16(20, bits === 32 ? 3 : 1, true); d.setUint16(22, 2, true); d.setUint32(24, sampleRate, true)
  d.setUint32(28, sampleRate * block, true); d.setUint16(32, block, true); d.setUint16(34, bits, true); text(36, 'data'); d.setUint32(40, n * block, true)
  let clipped = 0
  if (bits === 32) {
    for (let i = 0; i < n; i++) for (let c = 0; c < 2; c++) {
      let v = (c ? R : L)[i]!
      if (!Number.isFinite(v)) { v = 0; clipped++ } else if (v > 1 || v < -1) clipped++ // 실수는 1을 넘어도 자르지 않음(세어서 알림만)
      d.setFloat32(44 + i * 8 + c * 4, v, true)
    }
    return { bytes: new Uint8Array(buf), clipped }
  }
  const full = bits === 16 ? 32767 : 8388607, seed = format.seed ?? WAV_DITHER_SEED, shape = !!format.shape && format.dither
  const qs = [quantize(L.subarray(0, n), full, format.dither, shape, seed), quantize(R.subarray(0, n), full, format.dither, shape, (seed ^ 0x9e3779b9) >>> 0)]
  clipped = qs[0]!.clipped + qs[1]!.clipped
  for (let i = 0; i < n; i++) for (let c = 0; c < 2; c++) {
    const v = qs[c]!.q[i]!, o = 44 + i * block + c * bps
    if (bits === 16) d.setInt16(o, v, true)
    else { d.setUint8(o, v & 0xff); d.setUint8(o + 1, (v >> 8) & 0xff); d.setInt8(o + 2, v >> 16) }
  }
  return { bytes: new Uint8Array(buf), clipped }
}

export function readWav(bytes: Uint8Array): Pcm {
  const d = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const tag = (o: number) => String.fromCharCode(d.getUint8(o), d.getUint8(o + 1), d.getUint8(o + 2), d.getUint8(o + 3))
  if (bytes.byteLength < 12 || tag(0) !== 'RIFF' || tag(8) !== 'WAVE') throw new Error('WAV(RIFF/WAVE) 파일이 아니에요')
  let o = 12, fmt: { format: number; ch: number; rate: number; bits: number } | null = null, data: [number, number] | null = null
  while (o + 8 <= bytes.byteLength) {
    const id = tag(o), size = d.getUint32(o + 4, true), body = o + 8
    if (id === 'fmt ') {
      let format = d.getUint16(body, true)
      if (format === 0xfffe && size >= 40) format = d.getUint16(body + 24, true) // WAVE_FORMAT_EXTENSIBLE의 하위 형식
      fmt = { format, ch: d.getUint16(body + 2, true), rate: d.getUint32(body + 4, true), bits: d.getUint16(body + 14, true) }
    } else if (id === 'data') data = [body, Math.min(size, bytes.byteLength - body)]
    o = body + size + (size & 1)
  }
  if (!fmt || !data) throw new Error('WAV에 fmt·data 조각이 없어요')
  if (fmt.ch < 1 || fmt.ch > 2) throw new Error(`채널 ${fmt.ch}개는 아직 못 읽어요(1~2채널)`)
  if (fmt.rate < 8000 || fmt.rate > 192000) throw new Error(`샘플레이트 ${fmt.rate}는 못 읽어요`)
  const bps = fmt.bits / 8, frames = Math.floor(data[1] / (bps * fmt.ch))
  if (!((fmt.format === 1 && [8, 16, 24, 32].includes(fmt.bits)) || (fmt.format === 3 && fmt.bits === 32))) throw new Error(`형식 ${fmt.format}·${fmt.bits}비트는 못 읽어요(PCM 8/16/24/32 · 실수 32)`)
  if (frames < 1) throw new Error('소리가 비어 있어요')
  const ch = Array.from({ length: fmt.ch }, () => new Float32Array(frames))
  for (let i = 0; i < frames; i++) for (let c = 0; c < fmt.ch; c++) {
    const at = data[0] + (i * fmt.ch + c) * bps
    let v: number
    if (fmt.format === 3) v = d.getFloat32(at, true)
    else if (fmt.bits === 8) v = (d.getUint8(at) - 128) / 128
    else if (fmt.bits === 16) v = d.getInt16(at, true) / 32768
    else if (fmt.bits === 24) { const x = d.getUint8(at) | (d.getUint8(at + 1) << 8) | (d.getInt8(at + 2) << 16); v = x / 8388608 }
    else v = d.getInt32(at, true) / 2147483648
    ch[c]![i] = v
  }
  return { rate: fmt.rate, ch }
}

export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const h = await crypto.subtle.digest('SHA-256', bytes as unknown as ArrayBuffer)
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, '0')).join('')
}
