/**
 * WAV 읽기·쓰기(MUSIC-V1). 쓰기: 16비트 PCM 스테레오(넘친 샘플 수를 돌려줌 — 말없이 자르지 않음).
 * 읽기: RIFF/WAVE의 PCM 8·16·24·32비트 정수와 32비트 실수, 1~2채널(그 밖은 이유와 함께 거절). 읽은 PCM은 고치지 않는다(불변 자산).
 */
import type { Pcm } from './music-samples.ts'

export function stereoWav(L: Float32Array, R: Float32Array, sampleRate: number): { bytes: Uint8Array; clipped: number } {
  const n = Math.min(L.length, R.length), buf = new ArrayBuffer(44 + n * 4), d = new DataView(buf)
  const text = (o: number, s: string) => { for (let i = 0; i < s.length; i++) d.setUint8(o + i, s.charCodeAt(i)) }
  text(0, 'RIFF'); d.setUint32(4, 36 + n * 4, true); text(8, 'WAVE'); text(12, 'fmt ')
  d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 2, true); d.setUint32(24, sampleRate, true)
  d.setUint32(28, sampleRate * 4, true); d.setUint16(32, 4, true); d.setUint16(34, 16, true); text(36, 'data'); d.setUint32(40, n * 4, true)
  let clipped = 0
  const put = (o: number, x: number) => { let v = x; if (!Number.isFinite(v)) { v = 0; clipped++ } else if (v > 1 || v < -1) { v = v > 0 ? 1 : -1; clipped++ } d.setInt16(o, Math.round(v * 32767), true) }
  for (let i = 0; i < n; i++) { put(44 + i * 4, L[i]!); put(46 + i * 4, R[i]!) }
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
