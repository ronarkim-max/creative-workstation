/**
 * PD-08A A2 남은 조각 "앱이 생성한 WAV를 새 Live 오디오 클립에"(실행 정본 A2 · 심화 설계 3절 (b)): 지금 작품의 소리를
 * **화면에서 듣는 것과 같은 소리 엔진(FmVoice — FM·식 소리)**으로 OfflineAudioContext에 그려 WAV로.
 * 결과 바퀴(SimLive.step)를 1/30초마다 돌리고 그 순간 소리 설정을 넣는다(오프라인 suspend → update → resume).
 * 정직: 이것은 **파일로 굳힌 소리**(실시간 오디오 왕복 A4 아님). 바깥 입력(Live 값·센서)은 0으로 그림(지어내지 않음).
 */
import type { Project } from '../model/types.ts'
import { SimLive } from '../loop/sim-live.ts'
import { fmVoices } from '../loop/fm.ts'
import { exprVoices } from '../loop/expr-voice.ts'
import { plugFactor } from '../loop/fragment.ts'
import { FmVoice } from './audio-engine.ts'

export const RENDER_RATE = 48000
export const MAX_RENDER_SECONDS = 60

export interface RenderedWork { pcm: Float32Array; sampleRate: number; seconds: number; voices: number; peak: number; rms: number }

/** 작품을 seconds초 그림(1채널). 소리 노드가 없으면 null */
export async function renderWork(p: Project, seconds: number, sampleRate = RENDER_RATE): Promise<RenderedWork | null> {
  const secs = Math.min(MAX_RENDER_SECONDS, Math.max(0.1, seconds)), len = Math.round(secs * sampleRate)
  const ctx = new OfflineAudioContext(1, len, sampleRate), engine = new FmVoice(() => ctx)
  // 화면에서 듣는 것과 같은 볼륨(FmVoice 기본 0.2) — 전에는 1이라 5배 크게 구워졌음(real Live 2026-11-08: RMS 0.75, 거의 꽉 찬 소리)
  await engine.start()
  const book = new SimLive(), dt = 1 / 30
  let heard = 0
  const tick = (k: number) => {
    const t = (k + 1) * dt, live = book.step(p, t, dt)
    const { voices } = fmVoices(p, t, (id) => plugFactor(p, id, t), undefined, live), ev = exprVoices(p, t, undefined, live)
    heard = Math.max(heard, voices.size + ev.voices.size)
    engine.update(voices, t, ev.voices)
  }
  tick(-1) // 0초의 설정
  if (heard === 0) return null
  const steps = Math.floor(secs / dt)
  for (let k = 0; k < steps; k++) {
    const at = (k + 1) * dt
    if (at >= secs) break
    void ctx.suspend(at).then(() => { tick(k); return ctx.resume() })
  }
  const pcm = (await ctx.startRendering()).getChannelData(0)
  let peak = 0, sum = 0
  for (const v of pcm) { const a = Math.abs(v); if (a > peak) peak = a; sum += v * v }
  return { pcm, sampleRate, seconds: secs, voices: heard, peak, rms: Math.sqrt(sum / Math.max(1, pcm.length)) }
}

/** 16비트 PCM WAV(1채널). 넘는 값은 잘림 — 잘린 샘플 수를 함께 돌려줌(말없이 자르지 않음) */
export function wavBytes(pcm: Float32Array, sampleRate: number): { bytes: Uint8Array; clipped: number } {
  const n = pcm.length, buf = new ArrayBuffer(44 + n * 2), d = new DataView(buf)
  const text = (o: number, s: string) => { for (let i = 0; i < s.length; i++) d.setUint8(o + i, s.charCodeAt(i)) }
  text(0, 'RIFF'); d.setUint32(4, 36 + n * 2, true); text(8, 'WAVE'); text(12, 'fmt ')
  d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true); d.setUint32(24, sampleRate, true)
  d.setUint32(28, sampleRate * 2, true); d.setUint16(32, 2, true); d.setUint16(34, 16, true); text(36, 'data'); d.setUint32(40, n * 2, true)
  let clipped = 0
  for (let i = 0; i < n; i++) {
    let v = pcm[i]!
    if (!Number.isFinite(v)) { v = 0; clipped++ } else if (v > 1 || v < -1) { v = v > 0 ? 1 : -1; clipped++ }
    d.setInt16(44 + i * 2, Math.round(v * 32767), true)
  }
  return { bytes: new Uint8Array(buf), clipped }
}
