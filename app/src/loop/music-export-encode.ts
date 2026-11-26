/** FX-06 내보내기 파일 만들기(일꾼 스레드와 화면 줄 길이 같이 씀): 섞은 것 = WAV + 이벤트 로그 · 스템 = WAV 묶은 ZIP 하나 */
import type { MusicRender } from './music-render.ts'
import type { PlayMusic } from './music-player.ts'
import { stereoWav, WAV_DITHER_SEED, type WavFormat } from './music-wav.ts'
import { measureLoudness } from './loudness.ts'
import { zipStore } from './zip-store.ts'

export interface ExportEncode { format: WavFormat; name: string; stemNames: Record<string, string> }
export interface ExportFile { name: string; bytes: Uint8Array }
export interface ExportSummary { seconds: number; notes: number; lufs: number; truePeakDb: number; clipped: number; wavClipped: number; missing: number; count: number }
const safe = (s: string) => s.replace(/[\\/:*?"<>|]/g, '_').slice(0, 80)
/** 그린 결과 → 내려받을 파일(섞은 것 = WAV + 이벤트 로그 · 스템 = WAV 묶은 ZIP 하나) */
export function encodeExport(music: PlayMusic, renders: (MusicRender & { track?: string })[], e: ExportEncode, mix: boolean): { files: ExportFile[]; summary: ExportSummary } {
  if (mix) {
    const m = renders[0]!, w = stereoWav(m.L, m.R, m.sampleRate, e.format), lu = measureLoudness([m.L, m.R], m.sampleRate)
    const events = new TextEncoder().encode(JSON.stringify({ bpm: music.bpm, sampleRate: m.sampleRate, frames: m.frames, wav: { ...e.format, seed: e.format.dither ? (e.format.seed ?? WAV_DITHER_SEED) : undefined }, plan: m.plan, applied: m.applied, stats: m.stats }, null, 1))
    return { files: [{ name: `${e.name}.wav`, bytes: w.bytes }, { name: `${e.name}.events.json`, bytes: events }], summary: { seconds: m.frames / m.sampleRate, notes: m.applied.length, lufs: lu.integrated, truePeakDb: lu.truePeakDb, clipped: m.stats.clipped, wavClipped: w.clipped, missing: m.missingSamples.length, count: 1 } }
  }
  const used = new Set<string>()
  const wavs = renders.map((s) => { let n = `${e.name} - ${safe(e.stemNames[s.track ?? ''] ?? s.track ?? '트랙')}`; while (used.has(n)) n += '_'; used.add(n); return { name: `${n}.wav`, bytes: stereoWav(s.L, s.R, s.sampleRate, e.format).bytes } })
  const f = renders[0]
  return { files: [{ name: `${e.name} - stems.zip`, bytes: zipStore(wavs) }], summary: { seconds: f ? f.frames / f.sampleRate : 0, notes: 0, lufs: NaN, truePeakDb: NaN, clipped: 0, wavClipped: 0, missing: f?.missingSamples.length ?? 0, count: wavs.length } }
}


/** FX-12: 녹음한 마스터 출력(들은 그대로) → WAV 하나 + 재기 */
export function encodeRecording(L: Float32Array, R: Float32Array, sampleRate: number, e: ExportEncode): { files: ExportFile[]; summary: ExportSummary } {
  const w = stereoWav(L, R, sampleRate, e.format), lu = measureLoudness([L, R], sampleRate)
  return { files: [{ name: `${e.name} (녹음).wav`, bytes: w.bytes }], summary: { seconds: L.length / sampleRate, notes: 0, lufs: lu.integrated, truePeakDb: lu.truePeakDb, clipped: 0, wavClipped: w.clipped, missing: 0, count: 1 } }
}
