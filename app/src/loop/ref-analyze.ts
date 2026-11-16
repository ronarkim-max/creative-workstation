/**
 * REF-ATTACH-01(#111) 갈래 B 진입 — 첨부 하나를 분석해 AnalysisStatus로(파일 하나가 실패해도 다른 파일은 그대로 계속).
 * - 원본은 읽기만(Blob을 읽음 · 쓰지 않음). 첨부 안 스크립트·코드는 실행하지 않는다(Max js·gen 글은 글로만 읽음).
 * - 취소: signal이 멈추면 DOMException('AbortError')를 던진다(부르는 쪽이 늦게 온 결과를 다른 요청에 섞지 않게 — 상태로 돌려주지 않음).
 * - 오류는 파일별 'failed'(이유 한 줄)로. 지원 안 하는 종류·형식은 'unsupported'.
 */
import type { AnalysisStatus, RefAttachment, TimeSpan } from './ref-evidence.ts'
import { IMAGE_NOT_READ, decodeImage, imageEvidence } from './ref-analyze-image.ts'
import { VIDEO_MAX_SEC, VIDEO_NOT_READ, audioEvidence, decodeAudio, extractFrames, videoEvidence } from './ref-analyze-video.ts'
import { analyzeProject, type ProjectDeps } from './ref-analyze-project.ts'

export const IMAGE_MAX_BYTES = 40 * 1024 * 1024
export const VIDEO_MAX_BYTES = 500 * 1024 * 1024

export interface AnalyzeDeps extends ProjectDeps {
  /** 사람이 프롬프트에 적은 영상 구간(예: 4~10초) — 그 구간 근거를 따로 냄(계획 갈래가 RefDirective에서 넘김) */
  spans?: readonly TimeSpan[]
  /** 시험·다른 환경용 바꿔 끼우기 */
  decodeImage?: typeof decodeImage
  extractFrames?: typeof extractFrames
  decodeAudio?: typeof decodeAudio
}

const abortIf = (s: AbortSignal) => { if (s.aborted) throw new DOMException('취소됨', 'AbortError') }
const isAbort = (e: unknown) => e instanceof DOMException && e.name === 'AbortError'

export async function analyzeRef(file: Blob, a: RefAttachment, signal: AbortSignal, deps: AnalyzeDeps = {}): Promise<AnalysisStatus> {
  abortIf(signal)
  try {
    if (a.kind === 'image') {
      if (file.size > IMAGE_MAX_BYTES) return { state: 'failed', why: `사진이 너무 큼(${Math.round(file.size / 1e6)}MB — ${IMAGE_MAX_BYTES / 1e6}MB까지)` }
      const d = await (deps.decodeImage ?? decodeImage)(file)
      abortIf(signal)
      return { state: 'ok', evidence: imageEvidence(d.px, d.w, d.h, a, d.source), notRead: [...IMAGE_NOT_READ] }
    }
    if (a.kind === 'video') {
      if (file.size > VIDEO_MAX_BYTES) return { state: 'failed', why: `영상이 너무 큼(${Math.round(file.size / 1e6)}MB)` }
      const { frames, duration } = await (deps.extractFrames ?? extractFrames)(file, signal)
      abortIf(signal)
      const ev = videoEvidence(a, frames, duration, undefined, deps.spans ?? [])
      const notRead = [...VIDEO_NOT_READ]
      if (duration > VIDEO_MAX_SEC) notRead.push(`${VIDEO_MAX_SEC}초 뒤(전체 ${duration.toFixed(1)}초)`)
      const au = await (deps.decodeAudio ?? decodeAudio)(file)
      abortIf(signal)
      if (au && au.x.length) ev.push(...audioEvidence(a, au.x, au.sr, deps.spans ?? []))
      else notRead.push('소리 트랙(없거나 해독 못 함)')
      return { state: 'ok', evidence: ev, notRead }
    }
    if (a.kind === 'project') return await analyzeProject(file, a, signal, deps)
    return { state: 'unsupported', why: `모르는 자료 종류(${String((a as { kind: unknown }).kind)})` }
  } catch (e) {
    if (isAbort(e)) throw e
    return { state: 'failed', why: e instanceof Error ? e.message : String(e) }
  }
}
