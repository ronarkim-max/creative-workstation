/**
 * CW-406 센서·외부 입력 첫 계약 + CW-407 샘플 기록 계약(TRAJ-01/02 확정 결정의 입력 부분).
 *
 * 지금 "바람"은 seed로 만든 MOCK 신호다. 실제 장치(아두이노·MIDI·카메라 특징)를 같은 작품에 꽂으려면, 장치가 보낸 **원래 값·원래 시각**을
 * 그대로 남기고, 그래프가 읽는 값(편집·계산용)은 그것에서 **따로** 만든다. 원본을 고쳐 쓰지 않는다.
 *
 *  - RawSample: 장치가 보낸 값 + 장치 시각(Stamp, 시계 이름 포함) + 받은 때의 앱 시각(monotonic). 범위 밖 값도 그대로 저장(표시만).
 *  - 끊김: 뽑힘(unplug)·다시 꽂힘(replug)·보내는 빠르기 변화는 epoch/gap으로 남는다 — 작품 정의(노드·연결)는 그대로.
 *  - 읽기(valueAt): 'hold'(마지막 값 유지) 또는 'linear'(두 샘플 사이 직선). 고른 방식과 **그 값이 얼마나 원본에 가까운지(grade)**를 같이 낸다:
 *      exact(그 시각의 원본 샘플) · interpolated(사이를 채움) · held(마지막 값 유지 — 새 값이 늦음) · gap(끊긴 구간 — 값 없음, 0이 아니라 null) · unrecorded(기록 밖)
 *  - 기록 상한: 최근 capacity개만(링). 넘쳐 버린 수를 센다 — 소급 포착이 장치 메모리 한계를 숨기지 않게.
 *  - 재생: 기록을 같은 순서로 다시 넣으면 같은 값(record/replay parity). 장치 없는 컴퓨터는 이것으로 진행.
 *
 * 정직: 이 파일은 계약·계산이다. 실제 장치 연결(Web Serial·Web MIDI·카메라 권한)은 사용자 승인·사용자 PC 뒤(G4). 시험의 "장치"는 기록 재생이다.
 */
import type { Stamp } from './time.ts'

export interface RawSample { device: Stamp; receivedMs: number; value: number }
export type ReadMode = 'hold' | 'linear'
export type ReadGrade = 'exact' | 'interpolated' | 'held' | 'gap' | 'unrecorded'
export interface Reading { value: number | null; grade: ReadGrade; outOfRange: boolean }

export interface SensorSpec { id: string; label: string; unit?: string; min: number; max: number; /** 이보다 긴 샘플 사이 간격은 끊김 */ gapAfter: number }

export class SensorInput {
  readonly spec: SensorSpec
  readonly capacity: number
  private buf: RawSample[] = []
  /** 넘쳐 버린 원본 수 */
  dropped = 0
  /** 뽑힘·다시 꽂힘 등 명시적 끊김 [시작, 끝] (장치 시각) */
  readonly gaps: [number, number][] = []
  connected = true
  private unpluggedAt: number | null = null
  epoch = 0
  /** 시각이 거꾸로 온 샘플(버림, 셈) */
  outOfOrder = 0

  constructor(spec: SensorSpec, capacity = 30 * 120) { this.spec = spec; this.capacity = capacity }

  push(s: RawSample): void {
    if (!Number.isFinite(s.device.value) || !Number.isFinite(s.receivedMs)) return
    if (!this.connected) this.replug(s.device.value)
    const last = this.buf[this.buf.length - 1]
    if (last && last.device.epoch === s.device.epoch && s.device.value <= last.device.value) { this.outOfOrder++; return }
    this.buf.push({ device: { ...s.device }, receivedMs: s.receivedMs, value: s.value }) // 값이 NaN이어도 원본으로 남김(읽을 때 gap)
    if (this.buf.length > this.capacity) { const n = this.buf.length - this.capacity; this.buf.splice(0, n); this.dropped += n }
  }
  unplug(at: number): void { if (this.connected) { this.connected = false; this.unpluggedAt = at } }
  replug(at: number): void {
    if (this.connected) return
    this.connected = true
    this.gaps.push([this.unpluggedAt ?? at, at]); this.unpluggedAt = null
  }

  get samples(): readonly RawSample[] { return this.buf }
  /** 가진 원본의 시간 범위 */
  span(): [number, number] | null { return this.buf.length ? [this.buf[0]!.device.value, this.buf[this.buf.length - 1]!.device.value] : null }

  /** 장치 시각 t의 값. 원본은 바꾸지 않는다. */
  valueAt(t: number, mode: ReadMode = 'hold'): Reading {
    const b = this.buf
    const none = (grade: ReadGrade): Reading => ({ value: null, grade, outOfRange: false })
    if (!b.length || t < b[0]!.device.value) return none('unrecorded')
    if (this.gaps.some(([a, z]) => t > a && t < z)) return none('gap')
    if (!this.connected && this.unpluggedAt !== null && t > this.unpluggedAt) return none('gap')
    // 이분 탐색: t 이하 마지막 샘플
    let lo = 0, hi = b.length - 1
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (b[mid]!.device.value <= t) lo = mid; else hi = mid - 1 }
    const a = b[lo]!, z = b[lo + 1]
    const mark = (v: number, grade: ReadGrade): Reading => Number.isFinite(v) ? { value: v, grade, outOfRange: v < this.spec.min || v > this.spec.max } : none('gap')
    if (a.device.value === t) return mark(a.value, 'exact')
    if (!z) return t - a.device.value > this.spec.gapAfter ? none('gap') : mark(a.value, 'held')
    if (z.device.value - a.device.value > this.spec.gapAfter) return none('gap')
    if (mode === 'hold') return mark(a.value, 'held')
    const f = (t - a.device.value) / (z.device.value - a.device.value)
    return mark(a.value + (z.value - a.value) * f, 'interpolated')
  }

  /** 그래프가 읽는 값: 범위 안으로 자르고 null은 null 그대로(0을 지어내지 않음 — 호출하는 쪽이 정함) */
  graphValue(t: number, mode: ReadMode = 'hold'): number | null {
    const r = this.valueAt(t, mode)
    return r.value === null ? null : Math.min(this.spec.max, Math.max(this.spec.min, r.value))
  }

  /** 기록 꺼내기(원본 그대로, 파일로 남길 수 있는 모양) */
  record(): SensorRecording { return { spec: { ...this.spec }, samples: this.buf.map((s) => ({ device: { ...s.device }, receivedMs: s.receivedMs, value: s.value })), gaps: this.gaps.map((g) => [g[0], g[1]] as [number, number]), dropped: this.dropped } }
}

export interface SensorRecording { spec: SensorSpec; samples: RawSample[]; gaps: [number, number][]; dropped: number }

/** 기록을 처음부터 다시 넣는다(장치 없는 재생). 같은 기록 → 같은 SensorInput 상태. */
export function replay(rec: SensorRecording, capacity?: number): SensorInput {
  const s = new SensorInput(rec.spec, capacity ?? Math.max(1, rec.samples.length))
  const gaps = [...rec.gaps].sort((a, b) => a[0] - b[0])
  let g = 0
  for (const x of rec.samples) {
    while (g < gaps.length && gaps[g]![1] <= x.device.value) { s.unplug(gaps[g]![0]); s.replug(gaps[g]![1]); g++ }
    s.push(x)
  }
  for (; g < gaps.length; g++) { s.unplug(gaps[g]![0]); s.replug(gaps[g]![1]) }
  s.dropped += rec.dropped
  return s
}
