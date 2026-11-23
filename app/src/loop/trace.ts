/**
 * 결과 화면의 연속 기록(링버퍼). 포착(잡기)은 이미 지나간 순간을 대상으로 하므로
 * 결과가 흐르는 동안 항상 최근 기록을 유지한다 (CAP-01, TRAJ-01의 MOCK 축소판).
 *
 * 기록 손실도 기록한다: 프레임 간격이 비정상적으로 벌어지면 gap으로 표시한다.
 */

export interface TraceFrame {
  /** 결과 시계(초). 단조 증가. */
  t: number
  /** 바람 세기 (MOCK 신호). */
  wind: number
  /** 그 순간 입자 속도 = 기본 속도 × 바람. */
  speed: number
  /** 누적 위상(입자 위치 계산용). */
  phase: number
  /** 제어값(Mapper 결과). */
  amount: number
  /** 작품 revision (구조가 바뀌었는지 추적). */
  revision: number
  /** P5: 결과의 첫 실제 입자 시뮬레이션 — 정렬도와 입자 빠르기(화면 너비/초). 없으면 빠짐 */
  sim?: { id: string; coherence: number; speed: number }
  /** PD-03: 결과에 이어진 첫 실제 3D 형태의 표면 출렁임(실제 상태 값) */
  form?: { id: string; energy: number }
}

export const SAMPLE_INTERVAL = 1 / 30
/** 기록 보존 길이(초). 포착 최대 길이보다 길어야 한다. */
export const TRACE_SECONDS = 70
/** 이 이상 벌어진 프레임 간격은 gap(기록 손실)으로 본다. */
export const GAP_SECONDS = 0.25

export interface TraceWindow {
  frames: TraceFrame[]
  /** 요청한 길이보다 기록이 짧았는지 */
  truncated: boolean
  /** 구간 안의 기록 손실 [시작t, 끝t] */
  gaps: [number, number][]
}

export class TraceRecorder {
  private readonly buf: TraceFrame[] = []
  private lastSampleT = -Infinity
  readonly capacity: number

  constructor(seconds = TRACE_SECONDS, interval = SAMPLE_INTERVAL) {
    this.capacity = Math.ceil(seconds / interval) + 1
  }

  /** 렌더 루프에서 매 프레임 호출. 샘플 간격보다 촘촘한 프레임은 건너뛴다. */
  push(frame: TraceFrame): void {
    if (!Number.isFinite(frame.t)) return
    const last = this.buf[this.buf.length - 1]
    if (last && frame.t <= last.t) return
    if (frame.t - this.lastSampleT < SAMPLE_INTERVAL * 0.95) return
    this.lastSampleT = frame.t
    this.buf.push(frame)
    if (this.buf.length > this.capacity) this.buf.splice(0, this.buf.length - this.capacity)
  }

  get size(): number {
    return this.buf.length
  }

  /** 지금 들고 있는 기록의 길이(초, 첫 표본 → 마지막 표본). 화면 시험이 "기록이 이만큼 쌓였나"를 고정 대기 대신 확인한다. */
  span(): number {
    return this.buf.length > 1 ? this.buf[this.buf.length - 1]!.t - this.buf[0]!.t : 0
  }

  latestT(): number | null {
    return this.buf.length ? this.buf[this.buf.length - 1]!.t : null
  }

  /** 가장 최근 seconds초 구간의 복사본. */
  window(seconds: number): TraceWindow {
    const end = this.latestT()
    if (end === null || !(seconds > 0)) return { frames: [], truncated: true, gaps: [] }
    const start = end - seconds
    const frames = this.buf.filter((f) => f.t >= start).map((f) => ({ ...f }))
    const first = frames[0]
    const truncated = !first || first.t - start > SAMPLE_INTERVAL * 2
    const gaps: [number, number][] = []
    for (let i = 1; i < frames.length; i++) {
      const a = frames[i - 1]!, b = frames[i]!
      if (b.t - a.t > GAP_SECONDS) gaps.push([a.t, b.t])
    }
    return { frames, truncated, gaps }
  }
}
