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
import { SimLive, type RelationNow } from './sim-live.ts'
import { fmVoices } from './fm.ts'
import { plugFactor } from './fragment.ts'
import { influence, plan } from './plan.ts'
import { reachesMeshWrite } from './mesh.ts'
import { resultFormIds } from './form3d.ts'
import { resultSimIds } from './particles.ts'
import { isExternalInput } from './control-graph.ts'
import { exprVoices, pcmStats, renderExprVoice, repetition, type Rendered } from './expr-voice.ts'

/** PD-07 식 소리 관찰: 앞 몇 초만 샘플마다 그린다(소리 쪽과 같은 뜻, x는 결과 바퀴 간격 계단 — 근사) */
export const PCM_SECONDS = 6, PCM_RATE = 16000
import { executeTransaction, type CommandState } from '../model/commands.ts'
import type { Failure, FailureCode, Observe } from './ai-plan.ts'
import { reachFix } from './port-hints.ts'

export interface OutputSeries { id: string; label: string; what: string; values: number[] }
/** failures = problems와 같은 순서·같은 글 + 종류·고칠 힌트(PK-12 구조화된 실패) */
export interface Observation { facts: string[]; problems: string[]; failures: Failure[]; outputs: OutputSeries[]; seconds: number; grade: 'replayed-approx' }

/** 작품을 seconds초 돌려 실제 출력 시계열(0.25초마다)과 식이 깨진 횟수를 얻는다 */
/** prime: 돌리기 전에 장부를 준비(PD-04 조각 작업대 — 담은 상태에서 시작) */
export function runOutputs(p: Project, seconds = 6, dt = 1 / 30, prime?: (book: SimLive) => void): { outputs: OutputSeries[]; broken: Map<NodeId, number>; pcm: Map<NodeId, Rendered>; xs: Map<NodeId, number[]>; rel: Map<NodeId, RelationNow[]> } {
  const book = new SimLive(); prime?.(book)
  const outs = new Map<string, OutputSeries>(), broken = new Map<NodeId, number>()
  const every = Math.max(1, Math.round(0.25 / dt))
  const push = (id: string, label: string, what: string, v: number) => { let s = outs.get(`${id}|${what}`); if (!s) { s = { id, label, what, values: [] }; outs.set(`${id}|${what}`, s) } s.values.push(Number.isFinite(v) ? v : 0) }
  let t = 0
  const xs = new Map<NodeId, number[]>(), rel = new Map<NodeId, RelationNow[]>()
  for (let k = 1; k <= Math.round(seconds / dt); k++) {
    t += dt
    const live = book.step(p, t, dt)
    for (const [id, s] of exprVoices(p, t, undefined, live).voices) { let a = xs.get(id); if (!a) xs.set(id, a = []); a.push(s.x) }
    for (const [id, e] of book.exprs) if (!e.finite) broken.set(id, (broken.get(id) ?? 0) + 1)
    if (k % every) continue
    const { voices } = fmVoices(p, t, (id) => plugFactor(p, id, t), undefined, live)
    for (const [id, v] of voices) push(id, p.composition.nodes[id]?.label ?? id, '소리 변조 지수', v.index)
    for (const id of resultFormIds(p)) push(id, p.composition.nodes[id]!.label, '3D 표면 출렁임', live.get(id) ?? 0)
    for (const id of resultSimIds(p)) push(id, p.composition.nodes[id]!.label, '입자 정렬도', live.get(id) ?? 0)
    for (const id of book.oscs.keys()) push(id, p.composition.nodes[id]?.label ?? id, '발진기 질서도', live.get(`${id}:order`) ?? 0)
    for (const [id, r] of book.relations) { const a = rel.get(id) ?? []; a.push(r); rel.set(id, a) }
  }
  // 식 소리: 앞 PCM_SECONDS초를 샘플마다 그려 0.25초 칸마다 세기(RMS)
  const pcm = new Map<NodeId, Rendered>()
  for (const [id, s] of exprVoices(p, 0).voices) {
    const a = xs.get(id) ?? [], r = renderExprVoice(s.source, Math.min(PCM_SECONDS, seconds), PCM_RATE, (tt) => a[Math.min(a.length - 1, Math.floor(tt / dt))] ?? 0, s.level)
    pcm.set(id, r)
    const win = PCM_RATE / 4
    for (let i = 0; i + win <= r.pcm.length; i += win) { let q = 0; for (let j = i; j < i + win; j++) q += r.pcm[j]! ** 2; push(id, p.composition.nodes[id]?.label ?? id, '식 소리 세기(RMS)', Math.sqrt(q / win)) }
    // 같은 칸의 소리 높이(영점 교차 ÷ 2 ÷ 칸 길이 = Hz) — 사인파는 높이가 바뀌어도 세기가 그대로라, "소리 높이를 움직임"은 세기만으로는 못 봄(PC 11판)
    for (let i = 0; i + win <= r.pcm.length; i += win) { let z = 0; for (let j = i + 1; j < i + win; j++) if ((r.pcm[j - 1]! < 0) !== (r.pcm[j]! < 0)) z++; push(id, p.composition.nodes[id]?.label ?? id, '식 소리 높이(Hz)', z / 2 / (win / PCM_RATE)) }
  }
  return { outputs: [...outs.values()], broken, pcm, xs, rel }
}

const range = (v: readonly number[]) => v.length ? `${Math.min(...v).toFixed(3)}~${Math.max(...v).toFixed(3)}` : '없음'
const differs = (a: readonly number[], b: readonly number[]) => a.length !== b.length || a.some((x, i) => Math.abs(x - b[i]!) > 1e-6)

/** before = 제안 전 작품, after = 제안을 적용한 작품(기존 명령으로 만든 새 문서). */
export function observeChange(before: Project, after: Project, seconds = 6): Observation {
  const facts: string[] = [], problems: string[] = [], failures: Failure[] = []
  const problem = (code: FailureCode, text: string, node?: string, fix?: string) => { problems.push(text); failures.push({ code, text, ...(node ? { at: { node } } : {}), ...(fix ? { fix } : {}) }) }
  const added = after.composition.nodeOrder.filter((id) => !before.composition.nodes[id])
  const pl = plan(after)
  for (const id of added) {
    const n = pl.nodes.find((x) => x.id === id), reach = influence(pl, id)
    // 계산은 되어도(상태 식은 늘 돈다) 결과까지 가는 연결 길이 없으면 아무 출력도 바꾸지 않는다
    // AI-XBUILD-MUST-01: 그물 보내기(Max·Live 값 쓰기)로 가는 노드도 바깥으로 닿음(결과가 아니라 그 프로그램으로)
    if ((!n || !n.executors.length || (!reach.path && !reach.outside)) && !reachesMeshWrite(after, id)) problem('disconnected-output', `새 노드 ${after.composition.nodes[id]?.label ?? id}(${id})가 결과(소리·그림)에 닿지 않아요 — 아무도 읽지 않음`, id, reachFix(after, id, pl))
    else facts.push(`새 노드 ${after.composition.nodes[id]!.label}: ${n?.executors.length ? `${n.executors.join('+')}가 실제로 계산 · 결과까지 ${reach.path ? reach.path.length - 1 : '?'}단계` : '그물 보내기로 바깥 프로그램에 닿음'}`)
  }
  if (after.composition.nodeOrder.some((id) => isExternalInput(after.composition.nodes[id]))) facts.push('바깥 입력(센서)은 이 관찰에서 0으로 돌림(지어내지 않음)')
  const a = runOutputs(before, seconds), b = runOutputs(after, seconds)
  // PD-08 관계 잇기가 실제로 한 일(0.25초마다 표본의 평균)
  for (const [id, rs] of b.rel) {
    const label = after.composition.nodes[id]?.label ?? id, from = (x?: NodeId) => (x ? after.composition.nodes[x]?.label ?? x : '?')
    const topo = rs.filter((r) => r.topologyFrom), steer = rs.filter((r) => r.steerFrom)
    if (topo.length) facts.push(`관계 잇기: ${label}의 결합 구조 = ${from(topo[0]!.topologyFrom)}의 실제 이웃 그래프 · 평균 이웃 ${(topo.reduce((s, r) => s + (r.meanDegree ?? 0), 0) / topo.length).toFixed(2)}개 · 이웃 없는 발진기 평균 ${(topo.reduce((s, r) => s + (r.isolated ?? 0), 0) / topo.length).toFixed(1)}개`)
    if (steer.length) facts.push(`관계 잇기: ${label}의 방향을 ${from(steer[0]!.steerFrom)}의 위상들이 끌어당김 · 바퀴당 세기 평균 ${(steer.reduce((s, r) => s + (r.strength ?? 0), 0) / steer.length).toFixed(3)}(한 바퀴 늦음)`)
  }
  for (const [id, r] of b.pcm) {
    const st = pcmStats(r), label = after.composition.nodes[id]?.label ?? id, old = a.pcm.get(id)
    facts.push(`${label} 실제 파형(앞 ${PCM_SECONDS}초, ${PCM_RATE}Hz로 샘플마다 계산): 세기 ${st.rms.toFixed(3)} · 최대 ${st.peak.toFixed(3)} · 치우침(DC) ${st.dc.toFixed(3)} · 0 지나기 ${st.zeroCrossHz.toFixed(0)}번/초 · −1..1 넘어 잘림 ${(st.clippedShare * 100).toFixed(1)}%${old ? (old.pcm.every((v, i) => v === r.pcm[i]) ? ' (파형 안 바뀜)' : ' (파형 바뀜)') : ''}`)
    // 0.5초 칸마다: 그때 x(평균) → 반복 주기·반복성 — 입력에 따라 소리의 계산 모양이 바뀌는지 사실로
    const xs = b.xs.get(id) ?? [], dtObs = 1 / 30, half = r.sampleRate / 2, rows: string[] = []
    for (let k = 0; (k + 1) * half <= r.pcm.length; k++) {
      const xw = xs.slice(Math.floor((k * 0.5) / dtObs), Math.floor(((k + 1) * 0.5) / dtObs)), xm = xw.length ? xw.reduce((s, v) => s + v, 0) / xw.length : 0
      const rep = repetition(r.pcm, r.sampleRate, k * half, half)
      rows.push(`${(k * 0.5).toFixed(1)}초 x≈${xm.toFixed(2)} → 되풀이 ${rep.periodHz.toFixed(0)}Hz 주기·반복성 ${rep.periodicity.toFixed(2)}`)
    }
    if (rows.length) facts.push(`${label} 0.5초마다(반복성 1 = 같은 모양 되풀이, 0 = 되풀이 없음): ${rows.join(' | ')}`)
    if (st.badShare > 0) problem('numbers-broke', `식 소리 ${label}(${id})가 샘플 ${(st.badShare * 100).toFixed(1)}%에서 숫자를 깨뜨림(NaN·∞ → 0) — 식을 고쳐 주세요`, id)
    else if (st.peak < 1e-4) problem('all-zero', `식 소리 ${label}(${id})가 소리를 안 내요(파형이 늘 0) — x가 안 이어졌거나 식이 0만 내요`, id)
  }
  for (const [id, count] of b.broken) problem('numbers-broke', `식 ${after.composition.nodes[id]?.label ?? id}(${id})가 ${count}번 숫자를 깨뜨림(NaN·∞·상한 넘음 → 잘림) — 식을 고쳐 주세요`, id)
  let changed = 0
  for (const o of b.outputs) {
    const old = a.outputs.find((x) => x.id === o.id && x.what === o.what)
    const moved = !old || differs(old.values, o.values)
    if (moved) changed++
    // real-app 2026-11-07(로컬 qwen3 실제 답): 새 법칙이 입력 없이 이어져 소리 변조가 늘 0이 됨 — 전엔 움직이던 출력이 0으로 굳으면 기술 문제로(취향 판단 아님)
    const flat0 = o.values.every((v) => Math.abs(v) < 1e-9), wasAlive = !!old && old.values.some((v) => Math.abs(v) > 1e-6)
    if (flat0 && wasAlive) problem('all-zero', `${o.label} ${o.what}가 늘 0이 됐어요 — 새 법칙의 입력(x)이 안 이어졌거나 법칙이 0만 내요`, o.id)
    facts.push(`${o.label} ${o.what}: ${old ? `${range(old.values)} → ` : '(새 출력) '}${range(o.values)}${moved ? '' : ' (안 바뀜)'}`)
  }
  for (const o of a.outputs) if (!b.outputs.some((x) => x.id === o.id && x.what === o.what)) { changed++; facts.push(`${o.label} ${o.what}: 결과에서 빠짐`) }
  const structural = added.length > 0 || after.composition.edgeOrder.length !== before.composition.edgeOrder.length || after.composition.nodeOrder.some((id) => before.composition.nodes[id]?.code?.source !== after.composition.nodes[id]?.code?.source)
  // 출력이 그대로인 것은 사실로만 알린다(문제 아님): 지금은 그대로 통과하는 자리(나중에 사람이 식을 쓸 곳)를 끼우는 것도 정당한 창작 행위
  if (structural && changed === 0 && b.outputs.length) facts.push('주의: 구조는 바뀌었지만 실제 출력(소리·3D·입자)은 이 몇 초 동안 똑같음')
  return { facts, problems, failures, outputs: b.outputs, seconds, grade: 'replayed-approx' }
}

/** planWithRepair에 넘기는 관찰: 제안 트랜잭션을 기존 명령으로 새 문서에 적용(원래 문서는 그대로) → observeChange */
export function observerFor(base: CommandState, seconds = 6): Observe {
  return (o) => {
    const r = executeTransaction(base, o.proposal.transaction)
    if (!r.ok) { const text = `적용해 보기 실패: ${r.error.message}`; return { facts: [], problems: [text], failures: [{ code: 'command-rejected', text }] } }
    const seen = observeChange(base.document, r.state.document, seconds)
    return { facts: seen.facts, problems: seen.problems, failures: seen.failures }
  }
}
