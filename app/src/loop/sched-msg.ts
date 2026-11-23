/**
 * EXP-SAMPLE-SCHED-01 메시지 v1 — 예약 요청(ScheduleRequest) / 실행 결과(ScheduleResult). 명세 `docs/working/EXP_SAMPLE_SCHED_20261114.md`.
 * 버전 있는 스키마(`experiments/sample-sched/contract/schedule.v1.schema.json`)와 같은 뜻을 손으로 쓴 형 + 검사기.
 * .contract 생성기를 이 환경에서 빌드·실행할 수 없어(실패 증거는 contract/REPORT.md) 대신 이 길 — Rust 쪽 serde 형과 **같은 견본 파일**로 시험한다.
 * 검사기는 받는 쪽(처리기·Electron)에서 쓴다: 모르는 판·틀린 값은 조용히 고치지 않고 이유와 함께 거절.
 */
export const SCHED_V = 1 as const
export type SchedParam = 'modRatio' | 'index'
export type SchedLate = 'defer' | 'cancel' | 'asap'
export const SCHED_STATUSES = ['applied', 'deferred-applied', 'cancelled', 'late-cancelled', 'duplicate', 'stale-epoch', 'stale-graph', 'rejected'] as const
export type SchedStatus = (typeof SCHED_STATUSES)[number]

export interface ScheduleRequestSchedule {
  v: 1; kind: 'schedule'; requestId: string; graphVersion: number; clockEpoch: number; targetFrame: number
  nodeId: string; change: { param: SchedParam; value: number }; late: SchedLate; boundaryFrames?: number
}
export interface ScheduleRequestCancel { v: 1; kind: 'cancel'; requestId: string; graphVersion: number; clockEpoch: number }
export type ScheduleRequest = ScheduleRequestSchedule | ScheduleRequestCancel
export interface ScheduleResult {
  v: 1; requestId: string; graphVersion: number; clockEpoch: number; status: SchedStatus
  targetFrame: number; actualFrame: number | null; deferred: number; reason: string | null
}

type Check<T> = { ok: true; value: T } | { ok: false; reason: string }
const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)
const nat = (x: unknown) => typeof x === 'number' && Number.isSafeInteger(x) && x >= 0
const id = (x: unknown) => typeof x === 'string' && x.length > 0 && x.length <= 64
const extra = (o: Record<string, unknown>, keys: readonly string[]) => Object.keys(o).filter((k) => !keys.includes(k))

export function checkRequest(x: unknown): Check<ScheduleRequest> {
  if (!isObj(x)) return { ok: false, reason: 'not-object' }
  if (x.v !== SCHED_V) return { ok: false, reason: `schema-version: 모르는 판 ${String(x.v)}` }
  if (!id(x.requestId)) return { ok: false, reason: 'requestId' }
  if (!nat(x.graphVersion)) return { ok: false, reason: 'graphVersion' }
  if (!nat(x.clockEpoch)) return { ok: false, reason: 'clockEpoch' }
  if (x.kind === 'cancel') {
    const bad = extra(x, ['v', 'kind', 'requestId', 'graphVersion', 'clockEpoch']); if (bad.length) return { ok: false, reason: `unknown-field: ${bad.join(',')}` }
    return { ok: true, value: x as unknown as ScheduleRequestCancel }
  }
  if (x.kind !== 'schedule') return { ok: false, reason: 'kind' }
  const bad = extra(x, ['v', 'kind', 'requestId', 'graphVersion', 'clockEpoch', 'targetFrame', 'nodeId', 'change', 'late', 'boundaryFrames']); if (bad.length) return { ok: false, reason: `unknown-field: ${bad.join(',')}` }
  if (!nat(x.targetFrame)) return { ok: false, reason: 'targetFrame: 0 이상의 정수' }
  if (!id(x.nodeId)) return { ok: false, reason: 'nodeId' }
  const c = x.change
  if (!isObj(c) || (c.param !== 'modRatio' && c.param !== 'index') || typeof c.value !== 'number' || !Number.isFinite(c.value) || extra(c, ['param', 'value']).length) return { ok: false, reason: 'change: param은 modRatio|index, value는 유한한 수' }
  if (x.late !== 'defer' && x.late !== 'cancel' && x.late !== 'asap') return { ok: false, reason: 'late: defer|cancel|asap 중 하나(TIME-01 — 명시적으로)' }
  if (x.boundaryFrames !== undefined && !(nat(x.boundaryFrames) && (x.boundaryFrames as number) > 0)) return { ok: false, reason: 'boundaryFrames: 1 이상의 정수' }
  return { ok: true, value: x as unknown as ScheduleRequestSchedule }
}

export function checkResult(x: unknown): Check<ScheduleResult> {
  if (!isObj(x)) return { ok: false, reason: 'not-object' }
  if (x.v !== SCHED_V) return { ok: false, reason: `schema-version: 모르는 판 ${String(x.v)}` }
  const bad = extra(x, ['v', 'requestId', 'graphVersion', 'clockEpoch', 'status', 'targetFrame', 'actualFrame', 'deferred', 'reason']); if (bad.length) return { ok: false, reason: `unknown-field: ${bad.join(',')}` }
  if (!id(x.requestId) || !nat(x.graphVersion) || !nat(x.clockEpoch) || !nat(x.targetFrame) || !nat(x.deferred)) return { ok: false, reason: 'id·판·세대·목표·미룬 수' }
  if (!(SCHED_STATUSES as readonly unknown[]).includes(x.status)) return { ok: false, reason: `status: 모르는 값 ${String(x.status)}` }
  if (!(x.actualFrame === null || nat(x.actualFrame))) return { ok: false, reason: 'actualFrame: 정수 또는 null(빠뜨리지 않음)' }
  if (!(x.reason === null || typeof x.reason === 'string')) return { ok: false, reason: 'reason: 글 또는 null(빠뜨리지 않음)' }
  const applied = x.status === 'applied' || x.status === 'deferred-applied'
  if (applied !== (x.actualFrame !== null)) return { ok: false, reason: '적용했으면 actualFrame이 있고, 적용 안 했으면 null' }
  if (x.status === 'deferred-applied' && !((x.deferred as number) > 0)) return { ok: false, reason: 'deferred-applied면 미룬 수 ≥ 1' }
  return { ok: true, value: x as unknown as ScheduleResult }
}
