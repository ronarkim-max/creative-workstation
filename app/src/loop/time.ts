/**
 * CW-400 공통 시간·타임스탬프 계약 (TIME-01 D+E 승인 DL-069 · LAT-01 D 승인 DL-070 · DOMINO-008 "여러 시간을 하나의 숫자로 오인하지 않기").
 *
 * 이 앱 안에는 서로 다른 시계가 이미 여러 개 있다. 이 파일은 그것들을 **이름 붙이고**, 같은 사건이 시계마다 언제였는지를 따로 적고,
 * 두 시계 사이를 **관측한 짝이 있을 때만** 바꿔 계산한다. 관측이 없으면 빼지 않는다("다른 시계 — 모름").
 *
 *  - monotonic : performance.now()(ms). 앱이 잰 실제 흐른 시간. 일시정지·바퀴 건너뜀과 상관없이 앞으로만 감.
 *  - result    : 결과 시계(초). 그래프(바람·Delay·입자)가 읽는 작품 실행 시간. 화면이 멈추면 멈추고, 느린 바퀴는 0.1초까지만 진행(건너뜀).
 *  - audio     : AudioContext.currentTime(초). 소리 장치 쪽 시계 — monotonic과 속도가 조금 다를 수 있음(drift).
 *  - frame     : 결과 화면 바퀴 번호.
 *  - control   : 조절 틱 번호(1틱 = 1/30초 result 시간, control-graph CONTROL_TICK_S).
 *  - external:td / external:blender : 그 앱이 보낸 시각. 이 앱 시계와의 관계는 왕복 관측 전에는 모름.
 *  - wall      : Date.now()(ms). 사람에게 보이는 날짜·이름 붙이기 전용 — 시간차 계산에 쓰지 않음(시계 조정으로 뒤로 갈 수 있음).
 *  - composition: 작품 안 위치(재생 커서). 반복(loop)·되감기 때문에 같은 위치가 여러 번 온다 → epoch(몇 번째 지나감)를 같이 적는다.
 *
 * 바꾸기 규칙: 같은 시계면 그대로. 두 시계를 함께 관측한 짝(같은 순간에 읽은 두 값)이 있으면, 끊김 없는 구간(segment) 안에서
 * 직선 맞춤(a·x + b)으로 바꾼다 — 구간 밖이나 끊긴 곳을 넘어서면 바꾸지 않는다. 몇 개 짝으로 맞췄는지·흔들림(잔차)·속도 차이(ppm)를 같이 낸다.
 * 이것은 **시계 사이 관계의 추정**이지 물리 출력 시각(DAC·모니터에서 실제로 나온 때)이 아니다 — 그것은 LAT-01 실측(사용자 PC, CW-403/404)이 따로 채운다.
 *
 * 기법 차용: GStreamer clock/base-time/running-time(재생 위치와 실제 흐른 시간의 분리), Media Foundation presentation clock,
 * TouchDesigner Time Slicing(화면 바퀴가 늦어도 시간 정보는 따로). 선형 시계 맞춤은 NTP/PTP의 offset+skew 추정과 같은 원리(최소제곱).
 */

export type ClockId = 'monotonic' | 'result' | 'audio' | 'frame' | 'control' | 'external:td' | 'external:blender' | 'wall' | 'composition'

export const CLOCKS: Record<ClockId, { unit: string; label: string; forDiff: boolean }> = {
  monotonic: { unit: 'ms', label: '앱이 잰 실제 시간', forDiff: true },
  result: { unit: 's', label: '결과 시계(작품 실행 시간)', forDiff: true },
  audio: { unit: 's', label: '소리 장치 시계', forDiff: true },
  frame: { unit: 'frame', label: '결과 화면 바퀴 번호', forDiff: true },
  control: { unit: 'tick', label: '조절 틱(1/30초)', forDiff: true },
  'external:td': { unit: 's', label: 'TouchDesigner 시계', forDiff: true },
  'external:blender': { unit: 's', label: 'Blender 시계', forDiff: true },
  wall: { unit: 'ms', label: '벽시계(표시용)', forDiff: false },
  composition: { unit: 's', label: '작품 위치(재생 커서)', forDiff: true },
}

/** 한 시계에서 읽은 한 시각. epoch = 그 시계가 끊긴(다시 시작·되감기·반복) 횟수 — 다른 epoch끼리는 같은 숫자여도 다른 순간. */
export interface Stamp { clock: ClockId; value: number; epoch: number }
/** 한 사건(조작·센서 값·바퀴·소리 갱신)이 여러 시계에서 언제였는지. 시계마다 따로 적는다(하나로 합치지 않음). */
export interface TimedEvent { id: string; what: string; stamps: Stamp[] }

export type Conversion =
  | { ok: true; value: number; grade: 'same-clock' | 'fitted'; pairs: number; residual: number; skewPpm: number }
  | { ok: false; reason: 'no-observation' | 'other-epoch' | 'outside-segment' | 'not-for-diff' | 'too-few-pairs' | 'bad-value'; text: string }

interface Pair { x: number; y: number }
interface Segment { fromEpoch: number; toEpoch: number; pairs: Pair[]; xMin: number; xMax: number }

/** 이 이상 직선에서 벗어난 짝 = 끊김(일시정지·건너뛴 바퀴·되감기·장치 재시작)으로 보고 새 구간을 시작. 단위는 to 시계 단위. */
const BREAK_TOLERANCE: Partial<Record<ClockId, number>> = { result: 0.02, audio: 0.02, composition: 0.02, frame: 1.5, control: 1.5, 'external:td': 0.05, 'external:blender': 0.05 }
const MAX_PAIRS = 600
/** 구간 끝에서 이만큼(from 단위의 비율)은 넘어 바꿔도 된다고 본다 — 그 너머는 외삽이라 거부 */
const EDGE_SLACK = 0.05

export function fitLine(pairs: readonly Pair[]): { a: number; b: number; residual: number } | null {
  const n = pairs.length
  if (n < 2) return null
  let sx = 0, sy = 0
  for (const p of pairs) { sx += p.x; sy += p.y }
  const mx = sx / n, my = sy / n
  let sxx = 0, sxy = 0
  for (const p of pairs) { sxx += (p.x - mx) ** 2; sxy += (p.x - mx) * (p.y - my) }
  if (!(sxx > 0)) return null
  const a = sxy / sxx, b = my - a * mx
  let r = 0
  for (const p of pairs) r = Math.max(r, Math.abs(a * p.x + b - p.y))
  return Number.isFinite(a) && Number.isFinite(b) ? { a, b, residual: r } : null
}

/**
 * 시계 사이 관계 장부. observe(from, x, to, y) = "같은 순간에 from은 x, to는 y였다".
 * 끊김을 알면 breakAt(clock)을 부르고(일시정지·되감기), 모르면 직선에서 크게 벗어난 짝이 끊김으로 잡힌다.
 */
export class ClockMap {
  private readonly segs = new Map<string, Segment[]>()
  private readonly epochs = new Map<ClockId, number>()
  /** 잡힌 끊김 수(시계 짝마다) — 화면 시험·진단용 */
  readonly breaks = new Map<string, number>()

  epoch(c: ClockId): number { return this.epochs.get(c) ?? 0 }
  stamp(c: ClockId, value: number): Stamp { return { clock: c, value, epoch: this.epoch(c) } }

  /** 그 시계가 끊겼다(다시 시작·되감기·반복 한 바퀴). 이후 값은 다른 epoch. */
  breakAt(c: ClockId): void { this.epochs.set(c, this.epoch(c) + 1) }

  observe(from: ClockId, x: number, to: ClockId, y: number): void {
    if (!Number.isFinite(x) || !Number.isFinite(y) || from === to || !CLOCKS[from].forDiff || !CLOCKS[to].forDiff) return
    const key = `${from}>${to}`, list = this.segs.get(key) ?? []
    const epoch = this.epoch(to)
    let seg = list[list.length - 1]
    const fresh = () => { seg = { fromEpoch: this.epoch(from), toEpoch: epoch, pairs: [], xMin: x, xMax: x }; list.push(seg); if (list.length > 8) list.shift() }
    if (!seg || seg.toEpoch !== epoch || seg.fromEpoch !== this.epoch(from) || x < seg.xMax) fresh()
    else if (seg.pairs.length >= 3) {
      const f = fitLine(seg.pairs)
      if (f && Math.abs(f.a * x + f.b - y) > (BREAK_TOLERANCE[to] ?? 0.02)) { this.breaks.set(key, (this.breaks.get(key) ?? 0) + 1); fresh() }
    }
    seg!.pairs.push({ x, y }); if (seg!.pairs.length > MAX_PAIRS) seg!.pairs.shift()
    seg!.xMin = Math.min(seg!.xMin, x); seg!.xMax = Math.max(seg!.xMax, x)
    this.segs.set(key, list)
  }

  /** s를 to 시계 값으로. 관측·같은 구간이 없으면 바꾸지 않고 이유를 낸다(빼서 지어내지 않음). */
  convert(s: Stamp, to: ClockId): Conversion {
    if (!Number.isFinite(s.value)) return { ok: false, reason: 'bad-value', text: '시각 값이 숫자가 아님' }
    if (s.clock === to) return { ok: true, value: s.value, grade: 'same-clock', pairs: 0, residual: 0, skewPpm: 0 } // 끊김 여부는 between이 epoch로 따로 봄
    if (!CLOCKS[s.clock].forDiff || !CLOCKS[to].forDiff) return { ok: false, reason: 'not-for-diff', text: '벽시계(표시용)는 시간차 계산에 쓰지 않아요' }
    const list = this.segs.get(`${s.clock}>${to}`)
    if (!list?.length) return { ok: false, reason: 'no-observation', text: `${CLOCKS[s.clock].label}와 ${CLOCKS[to].label}를 같이 잰 적이 없어 바꿀 수 없어요` }
    const seg = [...list].reverse().find((g) => g.fromEpoch === s.epoch)
    if (!seg) return { ok: false, reason: 'other-epoch', text: '그 시각은 시계가 끊기기(다시 시작·되감기) 전이라 지금 관계로 바꿀 수 없어요' }
    const span = Math.max(1e-9, seg.xMax - seg.xMin)
    if (s.value < seg.xMin - span * EDGE_SLACK || s.value > seg.xMax + span * EDGE_SLACK) return { ok: false, reason: 'outside-segment', text: '같이 잰 구간 밖이라(끊김을 넘어서) 바꾸지 않아요' }
    const f = fitLine(seg.pairs)
    if (!f) return { ok: false, reason: 'too-few-pairs', text: '같이 잰 짝이 2개보다 적어요' }
    const unitRatio = unitScale(s.clock, to)
    return { ok: true, value: f.a * s.value + f.b, grade: 'fitted', pairs: seg.pairs.length, residual: f.residual, skewPpm: unitRatio ? (f.a / unitRatio - 1) * 1e6 : NaN }
  }

  /** 두 사건 사이 시간(to 시계 단위). 둘 다 to로 바꿀 수 있을 때만 — 다른 시계 숫자를 그대로 빼지 않음. */
  between(a: Stamp, b: Stamp, to: ClockId): Conversion {
    const x = this.convert(a, to), y = this.convert(b, to)
    if (!x.ok) return x
    if (!y.ok) return y
    if (a.clock === b.clock && a.epoch !== b.epoch) return { ok: false, reason: 'other-epoch', text: '두 시각 사이에 시계가 끊겨(다시 시작·되감기) 차이를 낼 수 없어요' }
    return { ok: true, value: y.value - x.value, grade: x.grade === 'fitted' || y.grade === 'fitted' ? 'fitted' : 'same-clock', pairs: Math.max(x.pairs, y.pairs), residual: x.residual + y.residual, skewPpm: Number.isNaN(x.skewPpm) ? y.skewPpm : x.skewPpm }
  }

  segments(from: ClockId, to: ClockId): number { return this.segs.get(`${from}>${to}`)?.length ?? 0 }
}

/** 두 시계 단위의 이름상 비율(초↔ms 등). 진짜 속도 차이(ppm)를 낼 때만 씀. 모르면 null. */
function unitScale(from: ClockId, to: ClockId): number | null {
  const sec: Partial<Record<ClockId, number>> = { monotonic: 1e-3, result: 1, audio: 1, 'external:td': 1, 'external:blender': 1, composition: 1, control: 1 / 30 }
  const a = sec[from], b = sec[to]
  return a && b ? a / b : null
}

/**
 * 작품 위치(composition) — 반복·되감기에서 같은 위치가 여러 번 온다. 위치와 "몇 번째 지나감"을 같이 둔다(DOMINO-008 §3, T008-02/08).
 * loopLength 없으면 반복 없음. 되감기(seek) = epoch 증가.
 */
export class Transport {
  private pos = 0
  epoch = 0
  playing = true
  readonly loopLength: number | null
  private readonly clocks: ClockMap | undefined
  constructor(loopLength: number | null = null, clocks?: ClockMap) { this.loopLength = loopLength; this.clocks = clocks }
  get position(): number { return this.pos }
  /** 몇 번째 반복(0부터) — loop가 없으면 0 */
  get pass(): number { return this.loopLength ? Math.floor(this.pos / this.loopLength) : 0 }
  /** 반복 안의 위치 */
  get inLoop(): number { return this.loopLength ? this.pos - this.pass * this.loopLength : this.pos }
  advance(dt: number): void { if (this.playing && dt > 0 && Number.isFinite(dt)) this.pos += dt }
  seek(to: number): void { if (!Number.isFinite(to)) return; this.pos = Math.max(0, to); this.epoch++; this.clocks?.breakAt('composition') }
  /** 템포만 바뀌어 같은 박이 다른 초가 됨 — 위치를 옮기되 epoch 유지(반복·seek가 아님 · CW-302 S2 Live 템포 따라가기) */
  retime(to: number): void { if (Number.isFinite(to)) this.pos = Math.max(0, to) }
  pause(): void { this.playing = false }
  play(): void { this.playing = true }
  /** 다음에 반복 안 위치 at이 오는 작품 위치(지금 이후 첫 번째). 반복이 없고 이미 지났으면 null — 다음 반복으로 몰래 넘기지 않음. */
  nextOccurrence(at: number): number | null {
    if (!this.loopLength) return at >= this.pos ? at : null
    const base = this.pass * this.loopLength + at
    return base >= this.pos ? base : base + this.loopLength
  }
}
