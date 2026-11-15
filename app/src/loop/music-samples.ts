/**
 * 앱이 만드는 생성음(MUSIC-V1 · 카탈로그 1절 "모든 샘플·테스트 소리는 직접 만든 생성음"). 이름이 같으면 언제나 같은 PCM(시드 고정 xorshift).
 * 상용·공개 샘플을 쓰지 않는다. 소리는 작품 파일에 넣지 않고(이름만) 열 때마다 다시 만든다.
 * break(4박, 120 BPM = 2초)는 슬라이스 시험용: 박마다 다른 타격(킥·햇·스네어·킥+햇)이라 슬라이스 번호가 들리고 보인다.
 */
import type { BuiltinSample } from '../model/music-edit.ts'

export const BUILTIN_RATE = 48000
export interface Pcm { rate: number; ch: Float32Array[] }

function xorshift(seed: number) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return (s / 4294967296) * 2 - 1 } }

function kick(out: Float32Array, at: number, gain = 1) {
  const sr = BUILTIN_RATE, n = Math.min(out.length - at, Math.round(sr * 0.45))
  let ph = 0
  for (let i = 0; i < n; i++) {
    const t = i / sr, f = 45 + 110 * Math.exp(-t / 0.035)
    ph += f / sr
    const env = Math.min(1, i / 48) * Math.exp(-t / 0.18)
    out[at + i] = out[at + i]! + Math.sin(2 * Math.PI * ph) * env * 0.95 * gain
  }
}
function noiseHit(out: Float32Array, at: number, seed: number, dur: number, decay: number, hp: number, tone = 0, toneHz = 180, gain = 1) {
  const sr = BUILTIN_RATE, n = Math.min(out.length - at, Math.round(sr * dur)), r = xorshift(seed)
  let lp = 0, ph = 0
  const a = Math.exp((-2 * Math.PI * hp) / sr)
  for (let i = 0; i < n; i++) {
    const t = i / sr, x = r()
    lp = a * lp + (1 - a) * x
    const high = x - lp
    ph += toneHz / sr
    const env = Math.min(1, i / 24) * Math.exp(-t / decay)
    out[at + i] = out[at + i]! + (high * (1 - tone) + Math.sin(2 * Math.PI * ph) * tone) * env * gain
  }
}
function clap(out: Float32Array, at: number) { for (let k = 0; k < 3; k++) noiseHit(out, at + Math.round(k * 0.011 * BUILTIN_RATE), 900 + k, 0.03, 0.008, 900, 0, 0, 0.6); noiseHit(out, at + Math.round(0.033 * BUILTIN_RATE), 931, 0.25, 0.07, 900, 0, 0, 0.7) }

const cache = new Map<string, Pcm>()
/** 생성음 PCM(같은 이름 → 같은 배열 — 바꾸지 말 것) */
export function builtinPcm(name: BuiltinSample | string): Pcm | null {
  const have = cache.get(name)
  if (have) return have
  const sr = BUILTIN_RATE
  let mono: Float32Array
  switch (name) {
    case 'kick': mono = new Float32Array(Math.round(sr * 0.45)); kick(mono, 0); break
    case 'snare': mono = new Float32Array(Math.round(sr * 0.3)); noiseHit(mono, 0, 77, 0.3, 0.06, 1200, 0.35, 185, 0.9); break
    case 'hat': mono = new Float32Array(Math.round(sr * 0.09)); noiseHit(mono, 0, 4242, 0.09, 0.018, 7000, 0, 0, 0.8); break
    case 'clap': mono = new Float32Array(Math.round(sr * 0.3)); clap(mono, 0); break
    case 'break': {
      mono = new Float32Array(sr * 2) // 4박 @120
      const beat = sr / 2
      kick(mono, 0); noiseHit(mono, Math.round(beat * 0.5), 11, 0.08, 0.02, 7000, 0, 0, 0.5)
      noiseHit(mono, beat, 12, 0.09, 0.02, 7000, 0, 0, 0.7); noiseHit(mono, Math.round(beat * 1.5), 13, 0.09, 0.02, 7000, 0, 0, 0.4)
      noiseHit(mono, beat * 2, 77, 0.3, 0.06, 1200, 0.35, 185, 0.9)
      kick(mono, beat * 3, 0.8); noiseHit(mono, beat * 3, 14, 0.09, 0.02, 7000, 0, 0, 0.6); kick(mono, Math.round(beat * 3.5), 0.6)
      break
    }
    default: return null
  }
  // 왼쪽·오른쪽을 조금 다르게(좌우 순서 바뀜 시험) — 오른쪽은 0.9배
  const right = mono.map((x) => x * 0.9)
  const pcm = { rate: sr, ch: [mono, right] }
  cache.set(name, pcm)
  return pcm
}
