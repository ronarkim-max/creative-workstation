/**
 * #118 남은 일 · PK-09 — 입자 밀어내기 장의 상태를 경계 궤적(trajectory.ts)·붙일 때 상태(port-state.ts)에 넣고 되살린다.
 * 상태 기록 모양(StateRecord kind 'push') — 둘 중 하나(가벼운 쪽, ASSUMPTION I118-TRAJ):
 *  - form 2 'seed + 단계': 처음 상태(seed·count·bound)에서 실제로 걸은 단계마다의 상수 8개(pushConstants) — CPU 기준 식으로 같은 순서대로 다시 걸어 되살림.
 *    CPU 길이면 같은 함수·같은 f32 순서라 비트까지 같다. GPU 길이면 GPU가 걸은 같은 상수를 CPU로 다시 건 것 — 실제 GPU와 비트 같음은 보장하지 않음(그렇다고 말함).
 *    상한 PUSH_LOG_MAX단계(넘으면 이 모양을 못 씀).
 *  - form 1 '위치·속도 전부': CPU 길이고 입자 ≤ PUSH_TRAJ_FULL개일 때 그 순간 배열(반올림 없음).
 *  둘 다 못 하면 data 없음 + 숨은 상태 이유(처음부터 — 비교가 DIVERGED/UNVERIFIED로 말함). GPU 상태 배열을 그 순간 읽어 오지는 않는다(체크포인트가 바퀴를 막지 않게).
 * 전달 값: 요약(반경 안 비율)은 GPU 길에서 늦게 온다 — 바퀴마다 실제로 전달된 단계 번호(live "id:tick")가 원래 출력으로 기록되고, 다시 돌릴 때 같은 단계의 값을 낸다(pushAtOf).
 */
import type { GraphNode, NodeId } from '../model/types.ts'
import { PUSH_LOG_MAX, type SimLive } from './sim-live.ts'
import { PUSH_CPU_MAX, initPushState, insideRatio } from './push-field.ts'
import { stepPushCpuSel } from './push-rs.ts' // RUST-PUSH-01 스위치(기본 JS 판 — 그대로)

/** '위치·속도 전부'로 담는 입자 수 상한(8 × 2,500 = 2만 숫자 — 궤적 저장 상한 6만 안) */
export const PUSH_TRAJ_FULL = 2500
/** 되살릴 때 다시 걷는 일의 상한(입자 × 단계 · 이 VM 1만 개 한 단계 ≈ 0.5 ms → 3e7 ≈ 1.5초) */
export const PUSH_REPLAY_BUDGET = 3e7
const HIST = 1200
/** trajectory.ts StateRecord와 같은 모양(그 파일을 읽지 않음 — 형식 순환을 만들지 않으려고) */
interface StateRecord { nodeId: NodeId; slot: string; kind: string; slotVersion: number; key: string; seed?: number; clockId: 'result'; t: number; data: number[][]; scalars: Record<string, number>; rounding: 0; hidden: string[] }

export function pushRecord(book: SimLive, n: GraphNode, id: NodeId, t: number): (StateRecord & { kind: 'push' }) | null {
  const e = book.pushes.get(id); if (!e) return null
  const s = n.state?.[0], gpu = e.backend === 'webgpu' ? 1 : 0, tick = e.log?.n ?? (e.cpu?.tick ?? -1)
  const base = { nodeId: id, slot: s?.id ?? 'particles', kind: 'push' as const, slotVersion: s?.version ?? 0, key: e.key, seed: e.settings.seed, clockId: 'result' as const, t, rounding: 0 as const }
  const scalars = { count: e.settings.count, bound: e.settings.bound, tick, gpu, value: e.value, valueTick: e.valueTick, form: 0 }
  const logLen = e.log ? 8 * e.log.n : Infinity, full = !gpu && e.cpu && e.cpu.count <= PUSH_TRAJ_FULL ? 8 * e.cpu.count : Infinity
  if (e.backend === 'pending') return { ...base, data: [[]], scalars: { ...scalars, form: 2, tick: 0 }, hidden: [] } // 아직 안 걸음 = 처음 상태
  if (e.log && logLen <= full) return { ...base, data: [Array.from(e.log.data.subarray(0, logLen))], scalars: { ...scalars, form: 2 }, hidden: gpu ? ['GPU에서 돈 상태 — 같은 상수로 CPU 기준 식을 다시 걸어 되살림(실제 GPU와 비트 같음은 보장 안 함)'] : [] }
  if (full < Infinity) return { ...base, data: [Array.from(e.cpu!.pos), Array.from(e.cpu!.vel)], scalars: { ...scalars, form: 1, tick: e.cpu!.tick }, hidden: [] }
  return { ...base, data: [[]], scalars, hidden: [gpu ? `GPU 상태 — 단계 기록이 상한(${PUSH_LOG_MAX.toLocaleString()}단계)을 넘어 seed + 단계로 되살릴 수 없음(그 순간 버퍼는 읽지 않음)` : `입자 ${e.settings.count.toLocaleString()}개 > ${PUSH_TRAJ_FULL.toLocaleString()}개이고 단계 기록이 상한을 넘음 — 처음부터`] }
}

type Restore = { result: 'restored' | 'partial' | 'failed'; why: string }
export function restorePushRecord(book: SimLive, s: StateRecord, nodeId: NodeId, budget: { left: number } = { left: PUSH_REPLAY_BUDGET }): Restore {
  const e = book.pushes.get(nodeId)
  if (!e) return { result: 'failed', why: '조각에서 이 밀어내기 장이 돌지 않음' }
  if (e.key !== s.key) return { result: 'failed', why: `열쇠가 다름(입자 수·seed ${s.key} → ${e.key}) — 처음부터` }
  const count = s.scalars.count ?? e.settings.count, bound = s.scalars.bound ?? e.settings.bound, seed = s.seed ?? e.settings.seed
  const st = initPushState(count, seed, bound), hist = new Map<number, number>()
  if (s.scalars.form === 2) {
    const log = s.data[0] ?? [], n = Math.floor(log.length / 8)
    if (n * Math.min(count, PUSH_CPU_MAX) > budget.left) return { result: 'failed', why: `다시 걷기엔 너무 김(${n}단계 × 입자 ${count}) — 처음부터` }
    budget.left -= n * Math.min(count, PUSH_CPU_MAX)
    const c = new Float32Array(8), data = Float32Array.from(log)
    for (let k = 0; k < n; k++) { c.set(data.subarray(8 * k, 8 * k + 8)); stepPushCpuSel(st, c, PUSH_CPU_MAX); if (k >= n - HIST) hist.set(st.tick, insideRatio(st, Math.min(count, PUSH_CPU_MAX))) }
    e.log = { data: data.length ? data : new Float32Array(8 * 256), n }
  } else if (s.scalars.form === 1) {
    if (s.data[0]?.length !== st.pos.length || s.data[1]?.length !== st.vel.length) return { result: 'failed', why: '상태 크기가 다름' }
    st.pos.set(s.data[0]); st.vel.set(s.data[1]!); st.tick = s.scalars.tick ?? 0
    e.log = null // 단계 기록은 없음(그 순간 배열에서 시작)
  } else return { result: 'failed', why: s.hidden.join(' · ') || '상태 배열이 없음' }
  if (Number.isFinite(s.scalars.valueTick) && Number.isFinite(s.scalars.value)) hist.set(s.scalars.valueTick!, s.scalars.value!)
  e.cpu = st; e.backend = 'cpu'; e.ran = Math.min(count, PUSH_CPU_MAX); e.value = s.scalars.value ?? 0; e.valueTick = s.scalars.valueTick ?? -1; e.hist = hist; e.life = {}
  const how = s.scalars.form === 2 ? `seed + ${Math.floor((s.data[0]?.length ?? 0) / 8)}단계 다시 걸음` : '위치·속도 전부'
  return s.scalars.gpu ? { result: 'partial', why: `${how} — GPU에서 돈 상태를 CPU 기준 식으로(같은 백엔드 재생 아님 · 비트 같음 보장 안 함)` } : { result: 'restored', why: how }
}

/** 다시 돌리기의 '전달된 단계' 손잡이: 궤적에 밀어내기 장의 "id:tick" 기록이 있으면 그 바퀴의 값을 줌(k = 지금 바퀴 번호) */
export function pushAtOf(traj: { outputs: readonly { key: string; nodeId: NodeId; values: readonly (number | null)[] }[] }, k: () => number): ((id: NodeId) => number | undefined) | undefined {
  const m = new Map(traj.outputs.filter((o) => o.key.endsWith(':tick')).map((o) => [o.nodeId, o.values]))
  return m.size ? (id) => { const v = m.get(id)?.[k()]; return v === null || v === undefined ? undefined : v } : undefined
}
