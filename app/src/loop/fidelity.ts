/**
 * Q-04 (품질 감사 P0) 포착·다시 돌리기의 보증 수준을 정직하게: 무엇을 실제로 기록했고, 무엇은 근사이며, 무엇은 복원하지 않는지.
 * 화면·메타데이터가 "그 순간을 그대로 재현"이라고 말하지 않게, 기록 내용에서만 판정한다(추측하지 않음).
 *
 * 등급
 *  - deterministic-mock: 잡는 동안 구조가 바뀌지 않았고 기록 빈틈이 없음 → 우리 MOCK 결과는 같은 seed·시각이면 같게 움직이므로 결정적 재생.
 *  - approximate: 구조가 잡는 동안 바뀌었거나(끝 순간 구조만 있음), 빈틈이 있거나, 바뀌었는지 기록이 없음 → 근사. (잘림은 표시만)
 * 언제나 복원하지 않는 것: 실제 소리 엔진·외부 프로그램(TD·Blender)의 실행 상태(위상·피드백·입력).
 */
import type { CaptureRecord } from './capture.ts'
import { replayOf } from '../model/replay.ts'
import type { GraphNode } from '../model/types.ts'

/**
 * CW-507: 잡은 작품 안에 상태를 가진 노드(실제 입자 시뮬레이션)나 바깥 입력이 있으면, 같은 seed로 다시 돌려도 **그 순간 상태**가 아니다
 * (화면의 바퀴 간격·상태 조작이 다름) — 소리·모양이 비슷해도 정확 재현이라고 하지 않는다. 노드의 effect 선언에서 계산(replay.ts).
 */
function stateNodes(projectJson: string | undefined): { state: string[]; record: string[]; undeclared: number } {
  const out = { state: [] as string[], record: [] as string[], undeclared: 0 }
  if (!projectJson) return out
  let nodes: Record<string, GraphNode> | undefined
  try { nodes = (JSON.parse(projectJson) as { composition?: { nodes?: Record<string, GraphNode> } }).composition?.nodes } catch { return out }
  for (const n of Object.values(nodes ?? {})) {
    const g = replayOf(n).grade
    if (g === 'needs-state') out.state.push(n.label)
    else if (g === 'needs-record') out.record.push(n.label)
    else if (g === 'undeclared' && !n.mock) out.undeclared++
  }
  return out
}

export type FidelityLevel = 'deterministic-mock' | 'approximate'
export interface Fidelity { level: FidelityLevel; short: string; lines: string[] }

export const NOT_RESTORED = '복원하지 않는 것: 실제 소리 엔진·외부 프로그램(TD·Blender)의 실행 상태(위상·피드백·들어오던 입력)'

export function captureFidelity(rec: Pick<CaptureRecord, 't' | 'gaps' | 'truncated' | 'revision' | 'firstRevision'> & { projectJson?: string }): Fidelity {
  const n = rec.t.length, seconds = n > 1 ? rec.t[n - 1]! - rec.t[0]! : 0
  const lines = [`관찰값 기록: 바람·빠르기 ${n}장(${seconds.toFixed(1)}초)${rec.gaps.length ? ` · 빈틈 ${rec.gaps.length}곳` : ''}${rec.truncated ? ' · 기록이 짧아 있는 만큼만' : ''}`]
  let structureSame: boolean | null
  if (rec.firstRevision === undefined) { structureSame = null; lines.push('구조: 끝 순간의 구조(잡는 동안 바뀌었는지 기록 없음 — 예전에 잡은 것)') }
  else if (rec.firstRevision === rec.revision) { structureSame = true; lines.push('구조: 잡는 동안 바뀌지 않음 — 그 구조 그대로') }
  else { structureSame = false; lines.push(`구조: 잡는 동안 바뀜(판 ${rec.firstRevision} → ${rec.revision}) — 끝 순간 구조만 있어 앞부분은 근사`) }
  // 잘림(요청한 길이보다 기록이 짧음)은 있는 만큼 그대로 다시 돌릴 수 있어 등급을 낮추지 않는다(표시만). 빈틈은 낮춘다.
  const sn = stateNodes(rec.projectJson)
  if (sn.state.length) lines.push(`상태: ${sn.state.join(', ')}의 그 순간 상태(입자 위치·방향 등)는 담지 않음 — 다시 돌리면 처음부터라 다른 모습`)
  if (sn.record.length) lines.push(`바깥 입력: ${sn.record.join(', ')}의 들어온 값은 이 기록에 없음 — 다시 돌리면 다른 값`)
  if (sn.undeclared) lines.push(`effect 선언이 없는 노드 ${sn.undeclared}개 — 비결정일 수 있음`)
  const deterministic = structureSame === true && rec.gaps.length === 0 && !sn.state.length && !sn.record.length && !sn.undeclared
  lines.push(deterministic ? '다시 돌리기: 우리 MOCK 결과는 같은 seed·시각이면 같게 움직여요(결정적 재생)' : '다시 돌리기: 근사 — 잡은 모습과 다를 수 있어요')
  lines.push(NOT_RESTORED)
  return { level: deterministic ? 'deterministic-mock' : 'approximate', short: deterministic ? '결정적 재생(MOCK)' : '근사 재생', lines }
}

/** 외부 프로그램 순간(TD·Blender 구조 기록)에서 다시: 값만 옮긴다. */
export const EXTERNAL_MOMENT_FIDELITY = '그 순간의 값만 옮겼어요(피드백·들어오던 입력·실행 상태는 복원하지 않음)'
