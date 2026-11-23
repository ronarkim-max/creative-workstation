/**
 * PD-08A A2 남은 조각 "앱이 생성한 WAV를 새 Live 오디오 클립에"(실행 정본 A2 · 심화 설계 3절 (b)): 지금 작품의 소리를
 * **화면에서 듣는 것과 같은 소리 엔진(FmVoice — FM·식 소리)**으로 OfflineAudioContext에 그려 WAV로.
 * 결과 바퀴(SimLive.step)를 1/30초마다 돌리고 그 순간 소리 설정을 넣는다(오프라인 suspend → update → resume).
 * 정직: 이것은 **파일로 굳힌 소리**(실시간 오디오 왕복 A4 아님). 바깥 입력(Live 값·센서)은 0으로 그림(지어내지 않음).
 * 자유 코드(JS 상자)는 화면과 같은 약속(한 바퀴 늦음 · 확인된 글만)으로 돌려 넣는다 — 글은 처음부터 다시 돎(다른 상태 노드와 같음). 안 본 글·세워진 글은 0이고 그 사실을 결과에 적는다.
 */
import type { Project } from '../model/types.ts'
import { SimLive } from '../loop/sim-live.ts'
import { fmVoices } from '../loop/fm.ts'
import { exprVoices } from '../loop/expr-voice.ts'
import { plugFactor } from '../loop/fragment.ts'
import { FmVoice } from './audio-engine.ts'
import { isJsBox } from '../loop/js-box.ts'
import type { JsOfflineReport } from './js-box-client.ts'

export const RENDER_RATE = 48000
export const MAX_RENDER_SECONDS = 60

/** 자유 코드 노드가 내보내기에서 어떻게 됐나(JS-BOX-WAV-01): used = 값이 들어감 · blocked = 사람이 아직 안 본 글이라 0 · failed = 세워짐/틀림(0) */
export interface RenderedWork { pcm: Float32Array; sampleRate: number; seconds: number; voices: number; peak: number; rms: number; /** 0 지나기 빈도(Hz — 화면의 소리 재기와 같은 종류의 사실, 처음 0.5초는 뺌) */ zc: number; js?: JsOfflineReport }
/** 내보내기용 자유 코드 상자(app/js-box.ts의 offlineJsBox가 만든다 — 없으면 자유 코드는 0) */
export interface RenderJs { read(id: string, source: string): number; send(id: string, source: string, x: number, t: number, dt: number): void; settle(): Promise<void>; report(): JsOfflineReport; dispose(): void }

/** 작품을 seconds초 그림(1채널). 소리 노드가 없으면 null */
export async function renderWork(p: Project, seconds: number, sampleRate = RENDER_RATE, js?: RenderJs): Promise<RenderedWork | null> {
  try { return await render(p, seconds, sampleRate, js) } finally { js?.dispose() }
}
async function render(p: Project, seconds: number, sampleRate: number, js: RenderJs | undefined): Promise<RenderedWork | null> {
  const secs = Math.min(MAX_RENDER_SECONDS, Math.max(0.1, seconds)), len = Math.round(secs * sampleRate)
  const ctx = new OfflineAudioContext(1, len, sampleRate), engine = new FmVoice(() => ctx)
  // 화면에서 듣는 것과 같은 볼륨(FmVoice 기본 0.2) — 전에는 1이라 5배 크게 구워졌음(real Live 2026-11-08: RMS 0.75, 거의 꽉 찬 소리)
  await engine.start()
  const book = new SimLive(), dt = 1 / 30
  const hasJs = !!js && p.composition.nodeOrder.some((id) => isJsBox(p.composition.nodes[id]))
  if (hasJs) book.jsBox = js
  let heard = 0, failure: unknown = null
  const tick = (k: number) => {
    const t = (k + 1) * dt, live = book.step(p, t, dt)
    const { voices } = fmVoices(p, t, (id) => plugFactor(p, id, t), undefined, live), ev = exprVoices(p, t, undefined, live)
    heard = Math.max(heard, voices.size + ev.voices.size)
    engine.update(voices, t, ev.voices)
  }
  tick(-1) // 0초의 설정
  if (hasJs) await js!.settle() // 자유 코드: 이 바퀴에 보낸 입력의 답을 받아 둠(다음 바퀴가 읽음 — 화면과 같은 한 바퀴 늦음)
  if (heard === 0) return null
  const steps = Math.floor(secs / dt)
  for (let k = 0; k < steps; k++) {
    const at = (k + 1) * dt
    if (at >= secs) break
    // 이 안에서 무엇이 던져져도 그리기는 다시 이어 간다(멈춘 채 영영 안 끝나지 않게) — 던져진 것은 끝난 뒤 알린다
    void ctx.suspend(at).then(async () => { try { tick(k); if (hasJs) await js!.settle() } catch (e) { failure ??= e } finally { await ctx.resume() } }).catch((e: unknown) => { failure ??= e })
  }
  const pcm = (await ctx.startRendering()).getChannelData(0)
  if (failure) throw failure instanceof Error ? failure : new Error(String(failure))
  let peak = 0, sum = 0
  for (const v of pcm) { const a = Math.abs(v); if (a > peak) peak = a; sum += v * v }
  let cross = 0; const from = Math.min(pcm.length, Math.round(0.5 * sampleRate))
  for (let i = from + 1; i < pcm.length; i++) if ((pcm[i - 1]! < 0) !== (pcm[i]! < 0)) cross++
  const zc = pcm.length - from > 1 ? cross / 2 / ((pcm.length - from) / sampleRate) : 0
  return { pcm, sampleRate, seconds: secs, voices: heard, peak, rms: Math.sqrt(sum / Math.max(1, pcm.length)), zc, ...(hasJs ? { js: js!.report() } : {}) }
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
