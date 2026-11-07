/**
 * PD-02 · CW-701/704 — AI 제안을 **실제로 돌려 본** 관찰(observe → validate). AI_PRO_01 설계의 "명령을 보낼 수 있다 ≠ 실제 수행"을 코드로:
 * 구조 검사(명령·실행 판정)를 통과해도, 바꾼 작품을 결과 바퀴와 **같은 함수**(SimLive.step)로 몇 초 돌려 실제 출력이 어떻게 됐는지 본다.
 *
 * 보는 것(기술 사실만, 취향·점수 없음 — Issue #40 "AI 미적 평가를 절대 기준으로 삼지 않음"):
 *  - 새로 더한 노드가 결과(소리·그림)에 닿는가(plan 실행자). 닿지 않으면 문제.
 *  - 식(새 계산 법칙)이 숫자를 깨뜨렸나(NaN·∞·상한 넘음 → 0/상한으로 잘림 표시). 깨지면 문제.
 *  - 실제 출력(소리 변조 지수, 3D 표면 출렁임, 입자 정렬도)이 전과 달라졌나 — 하나도 안 바뀌면 '주의' 사실로(문제 아님: 통과 자리를 끼우는 것도 정당).
 *  - 출력의 범위(최소~최대)는 사실로만 적는다(좋다·나쁘다 판단 없음).
 * 정직: 바람은 seed 신호라 결정적이지만, 바깥 입력(센서)이 있으면 0으로 돌림(지어내지 않음) — 그렇게 적는다. 화면 바퀴와 간격이 달라 **근사**.
 */
import type { NodeId, Project } from '../model/types.ts'
import { SimLive } from './sim-live.ts'
import { fmVoices } from './fm.ts'
import { plugFactor } from './fragment.ts'
import { influence, plan } from './plan.ts'
import { resultFormIds } from './form3d.ts'
import { resultSimIds } from './particles.ts'
import { isExternalInput } from './control-graph.ts'
import { executeTransaction, type CommandState } from '../model/commands.ts'
import type { Observe } from './ai-plan.ts'

export interface OutputSeries { id: string; label: string; what: string; values: number[] }
export interface Observation { facts: string[]; problems: string[]; outputs: OutputSeries[]; seconds: number; grade: 'replayed-approx' }

/** 작품을 seconds초 돌려 실제 출력 시계열(0.25초마다)과 식이 깨진 횟수를 얻는다 */
/** prime: 돌리기 전에 장부를 준비(PD-04 조각 작업대 — 담은 상태에서 시작) */
export function runOutputs(p: Project, seconds = 6, dt = 1 / 30, prime?: (book: SimLive) => void): { outputs: OutputSeries[]; broken: Map<NodeId, number> } {
  const book = new SimLive(); prime?.(book)
  const outs = new Map<string, OutputSeries>(), broken = new Map<NodeId, number>()
  const every = Math.max(1, Math.round(0.25 / dt))
  const push = (id: string, label: string, what: string, v: number) => { let s = outs.get(`${id}|${what}`); if (!s) { s = { id, label, what, values: [] }; outs.set(`${id}|${what}`, s) } s.values.push(Number.isFinite(v) ? v : 0) }
  let t = 0
  for (let k = 1; k <= Math.round(seconds / dt); k++) {
    t += dt
    const live = book.step(p, t, dt)
    for (const [id, e] of book.exprs) if (!e.finite) broken.set(id, (broken.get(id) ?? 0) + 1)
    if (k % every) continue
    const { voices } = fmVoices(p, t, (id) => plugFactor(p, id, t), undefined, live)
    for (const [id, v] of voices) push(id, p.composition.nodes[id]?.label ?? id, '소리 변조 지수', v.index)
    for (const id of resultFormIds(p)) push(id, p.composition.nodes[id]!.label, '3D 표면 출렁임', live.get(id) ?? 0)
    for (const id of resultSimIds(p)) push(id, p.composition.nodes[id]!.label, '입자 정렬도', live.get(id) ?? 0)
  }
  return { outputs: [...outs.values()], broken }
}

const range = (v: readonly number[]) => v.length ? `${Math.min(...v).toFixed(3)}~${Math.max(...v).toFixed(3)}` : '없음'
const differs = (a: readonly number[], b: readonly number[]) => a.length !== b.length || a.some((x, i) => Math.abs(x - b[i]!) > 1e-6)

/** before = 제안 전 작품, after = 제안을 적용한 작품(기존 명령으로 만든 새 문서). */
export function observeChange(before: Project, after: Project, seconds = 6): Observation {
  const facts: string[] = [], problems: string[] = []
  const added = after.composition.nodeOrder.filter((id) => !before.composition.nodes[id])
  const pl = plan(after)
  for (const id of added) {
    const n = pl.nodes.find((x) => x.id === id), reach = influence(pl, id)
    // 계산은 되어도(상태 식은 늘 돈다) 결과까지 가는 연결 길이 없으면 아무 출력도 바꾸지 않는다
    if (!n || !n.executors.length || (!reach.path && !reach.outside)) problems.push(`새 노드 ${after.composition.nodes[id]?.label ?? id}(${id})가 결과(소리·그림)에 닿지 않아요 — 아무도 읽지 않음`)
    else facts.push(`새 노드 ${after.composition.nodes[id]!.label}: ${n.executors.join('+')}가 실제로 계산 · 결과까지 ${reach.path ? reach.path.length - 1 : '?'}단계`)
  }
  if (after.composition.nodeOrder.some((id) => isExternalInput(after.composition.nodes[id]))) facts.push('바깥 입력(센서)은 이 관찰에서 0으로 돌림(지어내지 않음)')
  const a = runOutputs(before, seconds), b = runOutputs(after, seconds)
  for (const [id, count] of b.broken) problems.push(`식 ${after.composition.nodes[id]?.label ?? id}(${id})가 ${count}번 숫자를 깨뜨림(NaN·∞·상한 넘음 → 잘림) — 식을 고쳐 주세요`)
  let changed = 0
  for (const o of b.outputs) {
    const old = a.outputs.find((x) => x.id === o.id && x.what === o.what)
    const moved = !old || differs(old.values, o.values)
    if (moved) changed++
    // real-app 2026-11-07(로컬 qwen3 실제 답): 새 법칙이 입력 없이 이어져 소리 변조가 늘 0이 됨 — 전엔 움직이던 출력이 0으로 굳으면 기술 문제로(취향 판단 아님)
    const flat0 = o.values.every((v) => Math.abs(v) < 1e-9), wasAlive = !!old && old.values.some((v) => Math.abs(v) > 1e-6)
    if (flat0 && wasAlive) problems.push(`${o.label} ${o.what}가 늘 0이 됐어요 — 새 법칙의 입력(x)이 안 이어졌거나 법칙이 0만 내요`)
    facts.push(`${o.label} ${o.what}: ${old ? `${range(old.values)} → ` : '(새 출력) '}${range(o.values)}${moved ? '' : ' (안 바뀜)'}`)
  }
  for (const o of a.outputs) if (!b.outputs.some((x) => x.id === o.id && x.what === o.what)) { changed++; facts.push(`${o.label} ${o.what}: 결과에서 빠짐`) }
  const structural = added.length > 0 || after.composition.edgeOrder.length !== before.composition.edgeOrder.length || after.composition.nodeOrder.some((id) => before.composition.nodes[id]?.code?.source !== after.composition.nodes[id]?.code?.source)
  // 출력이 그대로인 것은 사실로만 알린다(문제 아님): 지금은 그대로 통과하는 자리(나중에 사람이 식을 쓸 곳)를 끼우는 것도 정당한 창작 행위
  if (structural && changed === 0 && b.outputs.length) facts.push('주의: 구조는 바뀌었지만 실제 출력(소리·3D·입자)은 이 몇 초 동안 똑같음')
  return { facts, problems, outputs: b.outputs, seconds, grade: 'replayed-approx' }
}

/** planWithRepair에 넘기는 관찰: 제안 트랜잭션을 기존 명령으로 새 문서에 적용(원래 문서는 그대로) → observeChange */
export function observerFor(base: CommandState, seconds = 6): Observe {
  return (o) => {
    const r = executeTransaction(base, o.proposal.transaction)
    if (!r.ok) return { facts: [], problems: [`적용해 보기 실패: ${r.error.message}`] }
    const seen = observeChange(base.document, r.state.document, seconds)
    return { facts: seen.facts, problems: seen.problems }
  }
}
