/**
 * PK-10 붙일 때의 상태 — 뜯은 조각을 다른 작품(B)에 붙일 때 상태 노드가 **어디서 시작하나**를 한 곳에서 정한다.
 *
 * STATE-DEFAULT-Q → 답함(STATE-DEFAULT-01, 2026-11-09 13:59: 'captured'). 배경: BIND-01 원문은 "상태 → 포착 시점 스냅샷"이 기본, 그 뒤 TEAR-SEPARATE-01이
 * "BIND-01 '상태 기본 스냅샷'을 대체: 기본 = 요소별로 나눠 고르기"라고 적었다. 이 대체가 "붙일 때 상태를 담는 기본값"까지 바꿨는지 불분명하다.
 * → 지금 코드 기본("안 담음 = 처음부터")을 **바꾸지 않는다.** 답이 오면 아래 `PORT_STATE_DEFAULT` 한 줄만 바꾼다
 *   ('fresh' = 처음부터 / 'captured' = 뜯은 순간 상태에서). 나머지(작업대 기본 체크·붙이기·미리 보기)는 모두 이 값을 읽는다.
 * 사람이 뜯을 때 "그 순간 상태 담기"를 직접 골랐던 노드(옛 StateSnapshot이 있음)는 기본과 상관없이 그 선택을 따른다(사람이 고른 것).
 * 어느 쪽이든 요소(노드)마다 따로 바꿀 수 있다(TEAR-SEPARATE-01 "따로따로").
 *
 * 정확한 상태: PK-09 궤적이 뜯는 순간 상태를 반올림 없이(난수 위치 포함) 담는다(`FragmentTrajectory.end`). 없으면 옛 0.0001 반올림 스냅샷 — 그렇다고 말함.
 */
import type { NodeId } from '../model/types.ts'
import type { SimLive } from './sim-live.ts'
import type { StateRecord } from './trajectory.ts'
import { restorePushRecord } from './push-traj.ts'

/** 사용자 결정 STATE-DEFAULT-01(2026-11-09 13:59 "권장하는대로 하자" — BIND-01 문장대로): 붙일 때 기본 = 뜯은 그 순간 상태에서 시작 */
export const PORT_STATE_DEFAULT: 'fresh' | 'captured' = 'captured'

/**
 * 결과 화면(실시간)에서 붙인 조각에 정확한 상태를 넣을 때 난수 위치 되살리기 한도(뽑기 수). 화면 한 바퀴가 너무 오래 멈추지 않게 —
 * 넘으면 위치·방향·시각은 그대로 넣고 "난수 위치는 맞추지 않음(앞으로의 잡음은 원래와 다름)"으로 알린다.
 * ASSUMPTION(Claude 2026-11-09): 3e5(입자 300개면 약 17초 분량 · 이 기계 약 0.3초). 재 보고 바꿀 값.
 */
export const LIVE_RNG_BUDGET = 3e5

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

export type RestoreResult = { result: 'restored' | 'partial' | 'failed'; why: string }

/**
 * 상태 기록 하나를 장부에 넣는다(시간을 흘리지 않음). 숨은 난수 위치는 같은 seed로 다시 뽑아 맞춘다(공개 step만 씀).
 * nodeId: 장부에서 넣을 노드(붙이면 ID가 바뀜 — 기본은 기록의 노드). 열쇠(크기·seed)가 다르면 아무것도 바꾸지 않음.
 */
export function restoreStateRecord(book: SimLive, s: StateRecord, budget: { left: number }, nodeId: NodeId = s.nodeId): RestoreResult {
  const fit = (dst: { length: number }, src: readonly number[] | undefined) => !!src && src.length === dst.length
  if (!s.data.length && s.kind !== 'expr') return { result: 'failed', why: s.hidden.join(' · ') || '상태 배열이 없음' }
  if (s.kind === 'push') return restorePushRecord(book, s, nodeId) // #118 밀어내기 장(seed + 단계 · 또는 위치·속도 전부)
  if (s.kind === 'sim') {
    const e = book.entries.get(nodeId)
    if (!e) return { result: 'failed', why: '조각에서 이 입자 노드가 돌지 않음' }
    if (e.key !== s.key) return { result: 'failed', why: `열쇠가 다름(입자 수·seed ${s.key} → ${e.key}) — 처음부터` }
    if (!fit(e.sim.x, s.data[0]) || !fit(e.sim.y, s.data[1]) || !fit(e.sim.a, s.data[2])) return { result: 'failed', why: '상태 크기가 다름' }
    const why: string[] = [...s.hidden]
    const need = (s.scalars.draws ?? e.draws) - e.draws
    if (need < 0 || need % e.sim.count) why.push('난수 위치를 맞출 수 없음(뽑은 수가 맞지 않음)')
    else if (need > budget.left) why.push(`난수 위치를 되살리기엔 너무 김(${need}개 뽑기 > 예산 ${Math.round(budget.left)}) — 앞으로의 잡음은 원래와 다름`)
    else { budget.left -= need; const dummy = { speed: 0, coupling: 0, noise: 0 }; for (let k = need / e.sim.count; k > 0; k--) e.sim.step(1e-9, dummy, 0); e.draws += need }
    e.sim.x.set(s.data[0]!); e.sim.y.set(s.data[1]!); e.sim.a.set(s.data[2]!)
    if (isNum(s.scalars.t)) e.sim.t = s.scalars.t
    if (isNum(s.scalars.lastSpeed)) e.sim.lastSpeed = s.scalars.lastSpeed
    return why.length ? { result: 'partial', why: why.join(' · ') } : { result: 'restored', why: '위치·방향·난수 위치' }
  }
  if (s.kind === 'form') {
    const e = book.forms.get(nodeId)
    if (!e) return { result: 'failed', why: '조각에서 이 3D 형태가 돌지 않음' }
    if (e.key !== s.key) return { result: 'failed', why: `열쇠가 다름(세밀도·seed ${s.key} → ${e.key}) — 처음부터` }
    if (!fit(e.form.d, s.data[0]) || !fit(e.form.v, s.data[1])) return { result: 'failed', why: '상태 크기가 다름' }
    e.form.d.set(s.data[0]!); e.form.v.set(s.data[1]!)
    if (isNum(s.scalars.angle)) e.form.angle = s.scalars.angle
    if (isNum(s.scalars.t)) e.form.t = s.scalars.t
    return { result: 'restored', why: '변위·속도·누르는 방향 시각·각도' }
  }
  if (s.kind === 'osc') {
    const e = book.oscs.get(nodeId)
    if (!e) return { result: 'failed', why: '조각에서 이 발진기가 돌지 않음' }
    if (e.key !== s.key) return { result: 'failed', why: `열쇠가 다름(${s.key} → ${e.key}) — 처음부터` }
    if (!fit(e.osc.phase, s.data[0])) return { result: 'failed', why: '상태 크기가 다름' }
    const why: string[] = []
    const need = (s.scalars.draws ?? e.draws) - e.draws
    if (need < 0 || need % e.osc.count) why.push('난수 위치를 맞출 수 없음')
    else if (need > budget.left) why.push('난수 위치를 되살리기엔 너무 김 — 앞으로의 잡음은 원래와 다름')
    else { budget.left -= need; for (let k = need / e.osc.count; k > 0; k--) e.osc.step(1e-12, 0, 0); e.draws += need }
    e.osc.phase.set(s.data[0]!)
    return why.length ? { result: 'partial', why: why.join(' · ') } : { result: 'restored', why: '위상·난수 위치' }
  }
  return { result: 'failed', why: '식 상태는 여기서 넣지 않음(식 장부는 첫 바퀴에 생김)' }
}

/** 붙일 때 그 노드의 상태 선택지 — 무엇이 있나(정확/반올림/없음)와 기본 선택 */
export interface PortStateOption {
  nodeId: NodeId; label: string; kind: StateRecord['kind']
  /** exact = 뜯은 순간 반올림 없는 기록 · rounded = 옛 0.0001 스냅샷 · none = 담은 것 없음 */
  available: 'exact' | 'rounded' | 'none'
  /** 기본으로 담아 시작하나(PORT_STATE_DEFAULT · 사람이 뜯을 때 고른 것) */
  carry: boolean
  why: string
}

/** 기본 선택: 사람이 뜯을 때 상태를 담기로 골랐으면(옛 스냅샷이 있음) 그대로, 아니면 PORT_STATE_DEFAULT */
export function defaultCarry(available: PortStateOption['available'], chosenAtTear: boolean, def: 'fresh' | 'captured' = PORT_STATE_DEFAULT): boolean {
  if (available === 'none') return false
  if (chosenAtTear) return true
  return def === 'captured'
}
