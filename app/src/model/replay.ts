/**
 * CW-300: 다시 돌리기 보증(Replay Contract)은 노드가 쓰지 않는다 — effect 선언에서 **계산**한다(CUT-01 정밀화·TRAJ-02, 작성형 계약 REJECTED).
 * 이 함수가 그 계산의 노드 한 개 몫. 플래너(loop/plan.ts)가 노드마다 붙이고, 포착·조각·분기의 보증 표시가 이것을 읽는다.
 */
import type { EffectKind, GraphNode, StateSlot } from './types.ts'

export type ReplayGrade =
  /** 선언 없음 — 비결정일 수 있음(TRAJ-02: 선언 없는 노드는 "비결정일 수 있음") */
  | 'undeclared'
  /** 같은 입력·같은 시각이면 같은 출력(상태가 없거나 상태를 함께 저장하면) */
  | 'deterministic'
  /** 상태 슬롯을 쓴다 — 같은 결과를 내려면 그 순간 상태 스냅샷이 필요 */
  | 'needs-state'
  /** 시드 없는 난수·바깥 입력 — 같은 결과를 내려면 출력(또는 입력) 기록이 필요 */
  | 'needs-record'

export interface Replay { grade: ReplayGrade; outward: boolean; why: string }

export function replayOf(n: Pick<GraphNode, 'effects' | 'state'>): Replay {
  const e = new Set<EffectKind>(n.effects ?? [])
  const outward = e.has('device-output') || e.has('external-write')
  const tail = outward ? ' · 바깥으로 낸 것(소리·다른 프로그램 변경)은 다시 돌려도 되돌려지지 않음' : ''
  if (n.effects === undefined) return { grade: 'undeclared', outward: false, why: 'effect 선언이 없어 비결정일 수 있음' }
  if (e.has('random') || e.has('external-read')) return { grade: 'needs-record', outward, why: `${e.has('random') ? '시드 없는 난수' : '바깥 입력'} — 같은 결과에는 기록이 필요${tail}` }
  if (e.has('stateful') || (n.state?.length ?? 0) > 0) return { grade: 'needs-state', outward, why: `상태를 씀 — 같은 결과에는 그 순간 상태가 필요${tail}` }
  return { grade: 'deterministic', outward, why: `같은 입력·같은 시각이면 같은 출력${tail}` }
}

/**
 * STATE-01 "알고리즘 교체 시 호환 슬롯 자동 이어받기": 같은 id·같은 shape·같은 version이면 이어받는다.
 * 하나라도 다르면 이어받지 않고 이유를 돌려준다(몰래 바꿔 끼우지 않음 — 사람이 보고 옮길 수 있게).
 */
export function inheritableSlots(from: readonly StateSlot[] = [], to: readonly StateSlot[] = []): { carried: string[]; dropped: { id: string; why: string }[] } {
  const carried: string[] = [], dropped: { id: string; why: string }[] = []
  for (const a of from) {
    const b = to.find((x) => x.id === a.id)
    if (!b) dropped.push({ id: a.id, why: '새 알고리즘에 같은 이름의 슬롯이 없음' })
    else if (b.shape !== a.shape) dropped.push({ id: a.id, why: `형태가 다름(${a.shape} → ${b.shape})` })
    else if (b.version !== a.version) dropped.push({ id: a.id, why: `슬롯 판이 다름(${a.version} → ${b.version}) — 옮기는 방법이 필요` })
    else if (a.shape === 'opaque') dropped.push({ id: a.id, why: '안을 모르는 상태(통째로만) — 같은 알고리즘일 때만 이어받음' })
    else carried.push(a.id)
  }
  return { carried, dropped }
}
