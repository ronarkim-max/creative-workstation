/**
 * PD-07 부분 채택 화면: AI 구조 제안을 묶음별로 보여 주고(발명·교정 표시), 고른 묶음만 남긴 제안으로 바꾼다.
 * 바깥 앱으로 보내기(send)는 실행하지 않은 제안으로만 보여 준다(PK-18: AI는 바깥 출력에 직접 쓰지 않음).
 */
import { useState } from 'react'
import type { CommandState } from '../model/commands.ts'
import type { Proposal } from '../model/session.ts'
import type { PlanOutcome } from '../loop/ai-plan.ts'
import { subsetProposal, type PlanGroup } from '../loop/ai-invent.ts'
import { WORLD_APP_NAMES, type SendIntent } from '../loop/ai-world.ts'
import { candidateNeeds } from '../loop/adopt-candidate.ts'

export interface PlanParts { base: CommandState; outcome: Extract<PlanOutcome, { ok: true }>; groups: PlanGroup[]; sends: SendIntent[] }

/** D6: adopted = 앞서 채택한 후보 명령(남은 후보를 다시 열 때 — 고를 수 없게 표시) · onPick의 taken = 이번에 고른 명령 번호 */
export function AIPlanGroups({ parts, onPick, onError, adopted = [] }: { parts: PlanParts; onPick: (p: Proposal, note: string, taken: number[]) => void; onError: (m: string) => void; adopted?: readonly number[] }) {
  const done = new Set(adopted), reopened = done.size > 0
  const [chosen, setChosen] = useState<Set<string>>(() => new Set(parts.groups.map((g) => g.id)))
  const [individual, setIndividual] = useState(reopened)
  const [picked, setPicked] = useState<Set<number>>(() => new Set(parts.outcome.ops.map((_, i) => i).filter((i) => !done.has(i))))
  if (!reopened && (!parts.groups.length || parts.outcome.ops.length < 2) && !parts.sends.length) return null
  const raw = individual ? candidateNeeds(parts.base, parts.outcome.ops, picked) : { need: [], missing: [] }
  // 앞서 채택한 것이 지금 작품에 없으면(그사이 지움·되돌림) 다시 넣지 않고 없는 대상으로 보임
  const needs = { need: raw.need.filter((i) => !done.has(i)), missing: [...raw.missing, ...raw.need.filter((i) => done.has(i)).map((i) => `앞서 채택한 ${i + 1}번(지금 작품에 없음)`)] }
  const toggle = (id: string) => setChosen((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n })
  const actionNames: Record<string, string> = { 'node.add': '노드 추가', 'node.code.set': '식 변경', 'edge.connect': '연결', 'edge.disconnect': '연결 해제', 'param.set': '값 변경' }
  const keep = () => {
    const units = individual ? parts.outcome.ops.map((op,i) => ({id:String(i), title:op.type, ops:[i], invented:false, corrected:false, kinds:[op.type]})) : parts.groups
    const selection = individual ? new Set([...picked].map(String)) : chosen
    const r = subsetProposal(parts.base, parts.outcome, units, selection)
    if (!r.ok) { onError(r.why); return }
    if (individual) { onPick(r.proposal, `구조 변경 ${picked.size}/${parts.outcome.ops.length}개 선택`, [...picked].sort((a, b) => a - b)); return }
    onPick(r.proposal, `고른 묶음 ${chosen.size}/${parts.groups.length}개만 남김`, parts.groups.filter((g) => chosen.has(g.id)).flatMap((g) => g.ops).sort((a, b) => a - b))
  }
  return <div className="ai-plan-groups" data-testid="ai-plan-groups">
    {!reopened && parts.groups.length>0 && parts.outcome.ops.length>1 && <label><input type="checkbox" checked={individual} onChange={e=>setIndividual(e.target.checked)}/>개별 구조 변경 고르기</label>}
    {individual && <fieldset><legend>가져올 노드·연결·값</legend>{parts.outcome.ops.map((op,i)=>{
      const a=op.args as {node?:{label:string};nodeId?:string;paramId?:string;edge?:{source:{nodeId:string;portId:string};target:{nodeId:string;portId:string}}}
      const label=a.edge ? `${a.edge.source.nodeId}.${a.edge.source.portId} → ${a.edge.target.nodeId}.${a.edge.target.portId}` : a.node?.label ?? [a.nodeId,a.paramId].filter(Boolean).join(' · ')
      return <label key={i} style={{display:'block'}} data-need={needs.need.includes(i) || undefined}><input type="checkbox" disabled={done.has(i)} checked={done.has(i) || picked.has(i)} onChange={()=>setPicked(s=>{const next=new Set(s);if(next.has(i))next.delete(i);else next.add(i);return next})}/>{actionNames[op.type] ?? op.type} · {label}{done.has(i) ? ' (채택됨)' : needs.need.includes(i) ? ' (고른 것이 기대는 것)' : ''}</label>
    })}
      {needs.need.length > 0 && <p role="status">고른 것이 기대는 것 {needs.need.length}개를 안 골랐어요 — 이대로는 깨진 채로 못 넣어요 <button onClick={() => setPicked((s) => new Set([...s, ...needs.need]))}>같이 고르기</button></p>}
      {needs.missing.length > 0 && <p role="alert">작품에도 후보에도 없는 대상: {needs.missing.join(', ')}</p>}
      <button disabled={!picked.size || (!reopened && picked.size===parts.outcome.ops.length) || needs.need.length > 0 || needs.missing.length > 0} onClick={keep}>선택한 구조 변경만 남기기</button></fieldset>}
    {!individual && parts.groups.length > 1 && <fieldset><legend>묶음별로 고르기 — 고른 것만 적용돼요</legend>
      {parts.groups.map((g) => <label key={g.id} data-testid={`ai-group-${g.id}`} style={{ display: 'block' }}>
        <input type="checkbox" checked={chosen.has(g.id)} onChange={() => toggle(g.id)} /> {g.title}
        {g.invented && <span className="ai-tag" title="사람이 쓰지 않은 새 계산 법칙(식)이나 있던 노드 사이 새 연결"> · 발명</span>}
        {g.corrected && <span className="ai-tag" title="돌려 본 결과·문제를 보고 AI가 고쳐서 더한 것"> · 관찰 뒤 고침</span>}
      </label>)}
      <button disabled={!chosen.size || chosen.size === parts.groups.length} onClick={keep}>고른 묶음만 남기기</button>
    </fieldset>}
    {parts.sends.length > 0 && <details open><summary>바깥 앱으로 보내자는 제안 {parts.sends.length}개 — 실행하지 않았어요</summary>
      <ul>{parts.sends.map((s, i) => <li key={i}>{s.from} → {WORLD_APP_NAMES[s.app]} {s.path}{s.par ? ` · ${s.par}` : ''}{s.why ? ` — ${s.why}` : ''}</li>)}</ul>
      <small className="muted">보내려면 사람이 잇기·값 넣기로 직접 만들어요(바깥 앱의 원본은 AI가 바꾸지 않음).</small></details>}
  </div>
}
