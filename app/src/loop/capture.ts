/**
 * 포착(잡기): 결과 기록의 최근 구간 + 그때의 작품 구조를 하나의 덩어리로 보존한다.
 * 잡은 덩어리와 뜯어낸 조각은 같은 라이브러리 항목이며 크기만 다르다(사용자 요구, #40 21라운드).
 */
import type { TraceFrame, TraceWindow } from './trace.ts'

export const CAPTURE_LENGTHS = [5, 10, 30, 60] as const
export type CaptureLength = (typeof CAPTURE_LENGTHS)[number]
/** ASSUMPTION: 기본 잡는 길이. 사용자가 그때그때 바꾼다. 측정 후 재결정(#40 D1). */
export const DEFAULT_CAPTURE_LENGTH: CaptureLength = 10

/** 바람이 이 값 아래로 이만큼 이어지면 "멈칫" 1회로 센다. */
export const HESITATION_WIND = 0.35
export const HESITATION_MIN_SECONDS = 0.15

export interface MotionTraits {
  /** 멈칫 횟수 */
  hesitations: number
  /** 평균 속도 */
  meanSpeed: number
  /** 속도 변화의 불규칙성(변동계수, 0 이상) */
  irregularity: number
}

export function measureTraits(frames: readonly Pick<TraceFrame, 't' | 'wind' | 'speed'>[]): MotionTraits {
  if (frames.length === 0) return { hesitations: 0, meanSpeed: 0, irregularity: 0 }
  let hesitations = 0
  let runStart: number | null = null
  let counted = false
  for (const f of frames) {
    if (f.wind < HESITATION_WIND) {
      if (runStart === null) { runStart = f.t; counted = false }
      if (!counted && f.t - runStart >= HESITATION_MIN_SECONDS) { hesitations++; counted = true }
    } else runStart = null
  }
  const mean = frames.reduce((s, f) => s + f.speed, 0) / frames.length
  const variance = frames.reduce((s, f) => s + (f.speed - mean) ** 2, 0) / frames.length
  return {
    hesitations,
    meanSpeed: mean,
    irregularity: mean > 1e-9 ? Math.sqrt(variance) / mean : 0,
  }
}

/** 미리보기용으로 곡선을 points개로 줄인다(구간 평균). */
export function downsample(values: readonly number[], points: number): number[] {
  if (values.length === 0 || points <= 0) return []
  if (values.length <= points) return values.map((v) => round4(v))
  const out: number[] = []
  for (let i = 0; i < points; i++) {
    const a = Math.floor((i * values.length) / points)
    const b = Math.max(a + 1, Math.floor(((i + 1) * values.length) / points))
    let s = 0
    for (let j = a; j < b; j++) s += values[j]!
    out.push(round4(s / (b - a)))
  }
  return out
}

const round4 = (v: number) => Math.round(v * 10000) / 10000

/**
 * 자동 이름. 지금은 규칙 기반이며 실제 AI가 아니다(UI에 그렇게 표시한다).
 * 사용자가 언제든 고칠 수 있다.
 */
export function autoName(traits: MotionTraits, seconds: number, media: readonly string[], at: Date): string {
  const hh = String(at.getHours()).padStart(2, '0'), mm = String(at.getMinutes()).padStart(2, '0')
  const motion = traits.hesitations > 0 ? `멈칫 ${traits.hesitations}회` : traits.irregularity > 0.25 ? '불규칙한 흐름' : '고른 흐름'
  return `${motion} · ${Math.round(seconds)}초 · ${media.join('+')} · ${hh}:${mm}`
}

export interface CaptureRecord {
  /** 기록 프레임(결과 시계 기준). 재생과 특성 추출에 쓴다. */
  t: number[]
  wind: number[]
  speed: number[]
  gaps: [number, number][]
  truncated: boolean
  /** 잡은 순간의 작품(직렬화 JSON). "여기서부터 다시"의 출발점. */
  projectJson: string
  revision: number
  /** 잡기 시작한 순간의 작품 판(Q-04: 잡는 동안 구조가 바뀌었는지). 예전 항목에는 없다. */
  firstRevision?: number
}

export function recordFromWindow(win: TraceWindow, projectJson: string, revision: number): CaptureRecord {
  return {
    t: win.frames.map((f) => round4(f.t)),
    wind: win.frames.map((f) => round4(f.wind)),
    speed: win.frames.map((f) => round4(f.speed)),
    gaps: win.gaps.map(([a, b]) => [round4(a), round4(b)]),
    truncated: win.truncated,
    projectJson,
    revision,
    ...(win.frames.length ? { firstRevision: win.frames[0]!.revision } : {}),
  }
}

export function recordFrames(rec: CaptureRecord): { t: number; wind: number; speed: number }[] {
  return rec.t.map((t, i) => ({ t, wind: rec.wind[i] ?? 0, speed: rec.speed[i] ?? 0 }))
}
