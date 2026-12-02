/**
 * D3(사용자 2026-12-02 17:26 승인 · MIC-INPUT-01 개정 — 명세 spec/D1-D9_APPROVED_20261202.html D3): 마이크 입력의 **작품에 남는 설정**.
 * 장치 권한·켜짐·모니터링 허락은 작품에 넣지 않는다(런타임 — app/mic-device.ts). 그래서 다시 열기·실행 취소가 권한을 되살리지 않는다.
 *   mode    : feature(숫자만 — 예전 동작) · live(로컬 실시간 DSP — 원음을 앱 안 Pd [adc~] '@mic'으로, 저장 없음) · capture(live + 사람이 누른 녹음만 로컬 작품 자산)
 *   rec     : capture로 남긴 녹음(작품 자산 id · DSP 전 입력 · 공통 표본 시계에 맞춘 시작 박 · 그때 템포·표본 빠르기·길이) — Pd 원천 '@mic-rec'이 실시간·WAV 같게 다시 냄
 * InputSource(명세 3절) 대응: sourceKind = 'mic' · mode · channels · sampleRate(rec) · recordedAssetRef(rec.asset) · inputTimeReference(rec.beat0·bpm) · replayPolicy(Pd 원천 '@mic' = 실시간만 · '@mic-rec' = 기록 자산).
 */
export type MicMode = 'feature' | 'live' | 'capture'
export interface MicRec { asset: string; beat0: number; bpm: number; sampleRate: number; frames: number }
export interface MicSetting { mode: MicMode; channels: 1 | 2; rec?: MicRec }
/** Pd [adc~] 원천: 마이크 실시간(권한이 있을 때만 소리 · WAV에서는 조용) */
export const PD_MIC_SOURCE = '@mic'
/** Pd [adc~] 원천: Capture로 남긴 마이크 녹음 자산(실시간 = WAV) */
export const PD_MIC_REC = '@mic-rec'

const isRec = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const fin = (v: unknown) => typeof v === 'number' && Number.isFinite(v)
export function micProblems(v: unknown, assetIds: ReadonlySet<string>): string[] {
  if (v === undefined) return []
  if (!isRec(v)) return ['music.mic: 객체가 아님']
  const out: string[] = []
  for (const k of Object.keys(v)) if (k !== 'mode' && k !== 'channels' && k !== 'rec') out.push(`music.mic.${k}: 모르는 칸`)
  if (v.mode !== 'feature' && v.mode !== 'live' && v.mode !== 'capture') out.push('music.mic.mode: feature | live | capture')
  if (v.channels !== 1 && v.channels !== 2) out.push('music.mic.channels: 1 | 2')
  if (v.rec !== undefined) {
    const r = v.rec
    if (!isRec(r) || typeof r.asset !== 'string' || !assetIds.has(r.asset) || !fin(r.beat0) || (r.beat0 as number) < 0 || !fin(r.bpm) || (r.bpm as number) < 20 || (r.bpm as number) > 400
      || !Number.isInteger(r.sampleRate) || (r.sampleRate as number) < 8000 || (r.sampleRate as number) > 192000 || !Number.isInteger(r.frames) || (r.frames as number) < 1) out.push('music.mic.rec: { 있는 자산 asset · beat0 ≥ 0 · bpm 20..400 · sampleRate · frames }')
    else if (Object.keys(r).some((k) => !['asset', 'beat0', 'bpm', 'sampleRate', 'frames'].includes(k))) out.push('music.mic.rec: 모르는 칸')
  }
  return out
}
