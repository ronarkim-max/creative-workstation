/**
 * PK-12 1단계(총괄): AI 고치기 반복(planWithRepair)에 주는 관찰에 **실행 계약 근거**를 더한다 — 실제로 돌려 본 출력(ai-observe)은 그대로 두고,
 * 제안이 새로 만든 계약 문제(같은 계산 두 번 · 들어오는 값 없는 보내기 · 앱 안 0-지연 고리)와 "누가 계산하나"를 사실로 붙인다.
 * 원래 있던 문제는 AI 탓으로 돌리지 않는다(앞뒤 비교로 새로 생긴 것만 문제). 취향·점수 없음(Issue #40).
 * 외부 값이 지금 없는 것(external-missing)은 AI가 고칠 수 없는 연결 상태라 문제로 세지 않고 사실로만.
 */
import type { Project } from '../model/types.ts'
import { executeTransaction, type CommandState } from '../model/commands.ts'
import type { Observe } from './ai-plan.ts'
import { executionContract, ownerSummary, type ContractIssue, type Observed } from './executor-contract.ts'

const PROBLEM_CODES = new Set<ContractIssue['code']>(['duplicate-compute', 'ownerless-write', 'zero-delay-cycle'])
const sig = (i: ContractIssue) => `${i.code}|${[...i.nodeIds].sort().join(',')}`

/** 제안 전후 계약을 비교: 새로 생긴 문제 · 사실 */
export function contractDelta(before: Project, after: Project, observed?: Observed): { facts: string[]; problems: string[] } {
  const a = executionContract(before, observed), b = executionContract(after, observed)
  const had = new Set(a.issues.map(sig))
  const fresh = b.issues.filter((i) => !had.has(sig(i)))
  const problems = fresh.filter((i) => PROBLEM_CODES.has(i.code)).map((i) => `실행 계약: ${i.text}`)
  const facts = [`계산 주인: ${ownerSummary(b)}`, ...fresh.filter((i) => !PROBLEM_CODES.has(i.code)).slice(0, 4).map((i) => `실행 계약(참고): ${i.text}`)]
  return { facts, problems }
}

/** 기존 관찰(실제로 돌려 본 출력)에 계약 근거를 더한 관찰 */
export function withContract(base: CommandState, inner: Observe, observed?: Observed): Observe {
  return (o) => {
    const seen = inner(o)
    const r = executeTransaction(base, o.proposal.transaction)
    if (!r.ok) return seen
    const d = contractDelta(base.document, r.state.document, observed)
    return { facts: [...seen.facts, ...d.facts], problems: [...seen.problems, ...d.problems] }
  }
}
