/**
 * #119-C 그물 판 안의 "다단 사건" 칸(새 패널 아님 — mesh-panel 안): 한 사건이 앱을 건너 간 단계마다 상태·증거·구간 지연, 끊긴 단계 뒤는 '도달 못 함',
 * 쉬는 보내기는 이유(게이트 닫힘·지연 채우는 중·값 없음). 단계마다 고치기: 합치기 정책 · 박마다 보내기(공통 시간표 예약) · 게이트·지연 끼우기 · 지연 길이.
 * 모든 고치기 = 기존 명령 한 거래(실행 취소 한 칸). 앱이 대신 고르지 않음.
 */
import { useState, useSyncExternalStore } from 'react'
import type { DocumentStore } from '../model/history.ts'
import type { CombinePolicy, Project } from '../model/types.ts'
import { MESH_NAMES, type MeshProgram } from '../loop/mesh.ts'
import { chainRows, chainSummary, chainVisits, correlationOf, EVENT_KEEP, type ChainStep, type Correlation, type RowState } from '../loop/mesh-chain.ts'
import { spanText } from '../loop/latency-events.ts'
import { MERGE_POLICIES, insertBeforeOps, isGateNode, replaceNodeOps, setDelayOps, setMergeOps, ticksToMs, msToTicks, upstreamControls } from '../loop/mesh-gate.ts'
import { beatsOf, hopsNow, meshChain, meshChainLive, withBeats } from './mesh-chain-run.ts'
import { transaction } from './editing.ts'
import { NumberField } from './number-field.tsx'
import { parseBlendReadKey, parseDriveId } from '../loop/mesh-embed.ts'
/** MESH-EMBED-01: 앱 안 Blender 장면 입력 몰기·잰 값 받기의 읽을 이름(작품 노드가 아니라서 노드 이름이 없음) */
const embedLabel = (id: string): string | null => { const d = parseDriveId(id); if (d) return `앱 안 Blender ${d.port.replace(/^gn:/, '').replace(':', ' · ')}(GN 입력)`; const r = parseBlendReadKey(id); return r ? `앱 안 Blender ${r.port.slice(2).replace(':', ' ')}(평가 값)` : null }

const STATE: Record<RowState, string> = { scheduled: '예약됨', sent: '보냄(적용 확인 없음)', applied: '적용 확인', seen: '다음 입력에서 관찰', 'not-seen': '못 봄', superseded: '덮임', blocked: '막힘', resting: '쉼', unreached: '도달 못 함', waiting: '앞 단계 기다림' }
const EVID: Record<string, string> = { readback: '되읽기', observed: '관찰' }
/** D4-T08: 짝짓기 등급 글 — 추정을 확정 인과로 보이지 않음 */
const CORR: Record<Correlation, string> = { confirmed: '적용 확인(다리 답 — 다음 단계 인과는 아님)', inferred: '짝짓기 추정(시각 순서 — 바깥 앱이 사건 ID를 안 돌려줌)', unknown: '짝짓기 모름' }
const progName = (p: string) => (p in MESH_NAMES ? MESH_NAMES[p as MeshProgram] : p === 'pd' ? '앱 안 Pd' : p)

function StepFacts({ s }: { s: ChainStep }) {
  const sp = meshChain.spansOf(s)
  return <small className="muted" data-testid="chain-spans">
    {s.appMs !== undefined && <>{s.sched ? '원인 관찰 → 예약 박' : '앱 안(법칙·게이트·지연)'} {s.appMs.toFixed(0)} ms · </>}
    {sp.map((x) => spanText(x)).join(' · ')}
    {s.seenBy && <> · {EVID[s.seenBy.evidence]} {s.seenBy.value.toFixed(3)}(시각 순서로 짝지음)</>}
    {s.sched && <> · 박 {s.sched.beat} 예약 {s.sched.requestId} · {s.sched.status}{s.sched.accuracy ? ` · ${s.sched.accuracy}` : ''}{s.sched.within === false ? ' · 허용 오차 넘음' : s.sched.within ? ' · 허용 오차 안' : ''}</>}
  </small>
}

export function MeshChainSection({ project, store }: { project: Project; store?: DocumentStore }) {
  useSyncExternalStore(meshChainLive.subscribe, meshChainLive.version)
  const [pick, setPick] = useState<string | null>(null)
  const [all, setAll] = useState(false) // D4-T01: 전체 단계 보기(기본은 짧게 — 보내기마다 최신 단계)
  const [msg, setMsg] = useState('')
  const hops = hopsNow(project), c = project.composition
  if (!hops.length) return null
  const evs = meshChain.events().filter((e) => e.steps.length > 0)
  const ev = (pick && evs.find((e) => e.id === pick)) || evs.at(-1)
  const rows = ev ? chainRows(meshChain, ev, hops) : []
  const run = (ops: ReturnType<typeof replaceNodeOps>, label: string) => { if (!store || !ops) return; const r = store.dispatch(transaction(ops, label)); setMsg(r.ok ? '' : r.error.message) }
  const notSeen = evs.flatMap((e) => e.steps).filter((s) => s.state === 'not-seen').length
  return <section className="mesh-chain" aria-label="다단 사건" data-testid="mesh-chain">
    <p><b>다단 사건</b> <small className="muted">앱 시계 하나로 잼(바깥 앱 안 구간은 못 나눔 · 받은 값은 그물 바퀴 100 ms마다 봐서 관찰 시각은 바퀴 단위) · 바깥 앱이 사건 ID를 돌려주지 않아 다음 입력의 변화와 시각 순서로 짝지어요 · 중복 {meshChain.ledger.duplicates} · 덮임 {meshChain.superseded} · 못 봄 {notSeen}</small></p>
    {evs.length > 1 && <p className="mesh-chain-events" role="group" aria-label="사건 고르기">{evs.slice(-6).map((e) => <button key={e.id} aria-pressed={e === ev} onClick={() => setPick(e.id)}>{e.id} · {e.origin.label}</button>)}
      {/* D4-T03: 최근 6개 밖 사건도 고름 · 고른 것을 풀면 최신 따라가기 */}
      {evs.length > 6 && <select aria-label="모든 사건 찾기" value={pick && evs.some((e) => e.id === pick) ? pick : ''} onChange={(e) => setPick(e.target.value || null)}><option value="">모든 사건({evs.length})에서 고르기</option>{[...evs].reverse().map((e) => <option key={e.id} value={e.id}>{e.id} · {e.origin.label}</option>)}</select>}
      <button aria-pressed={!pick || !evs.some((e) => e.id === pick)} onClick={() => setPick(null)} title="고른 사건을 풀고 가장 최근 사건을 따라가요">최신 따라가기</button></p>}
    <p className="muted" data-testid="chain-keep"><small>보관 사건 {evs.length}/{EVENT_KEEP}{meshChain.dropped ? ` · 오래돼 지운 사건 ${meshChain.dropped}` : ''}{ev?.cut ? ` · 이 사건에서 지운 오래된 단계 ${ev.cut}(단계 상한)` : ''}</small></p>
    {ev ? <p data-testid="chain-origin">사건 {ev.id} · 시작: {ev.origin.kind === 'read' ? '바뀐 입력' : ev.origin.kind === 'beat' ? '박 예약' : '앱'} {ev.origin.label}{ev.joins.length ? ` · 합류한 사건 ${ev.joins.join(', ')}` : ''}</p> : <p className="muted">아직 사건 없음 — 받는 값이 바뀌면 그 사건이 단계마다 어디까지 갔는지 보여요</p>}
    {ev && <p data-testid="chain-summary"><small>{chainSummary(ev).map((x) => `${progName(x.program)} ${x.steps}단계${x.errors.map((e) => ` · ${e.state === 'blocked' ? '막힘' : '못 봄'} ${e.n}`).join('')}`).join(' / ')}</small></p>}
    <ol aria-label="단계">{rows.map((r) => {
      const w = c.nodes[r.hop.write], ins = c.edgeOrder.filter((e) => c.edges[e]!.target.nodeId === r.hop.write && c.edges[e]!.target.portId === 'in').length
      const policy = w?.ports.find((p) => p.id === 'in' && p.direction === 'in')?.combine
      const ctl = w ? upstreamControls(project, w.id) : []
      return <li key={r.hop.write} data-testid="chain-row" data-state={r.state} data-write={r.hop.write} data-program={r.hop.program}>
        <b>{progName(r.hop.program)}</b> {w?.label.replace(/^.*보내기: /, '') ?? embedLabel(r.hop.write) ?? r.hop.write.replace(/^side:/, '')} · <span data-testid="chain-state">{STATE[r.state]}</span>
        {r.step && <> · {r.step.value.toFixed(3)}</>}
        {r.visits > 1 && <small data-testid="chain-visits"> · 이 사건에서 {r.visits}번 지남(최신 단계)</small>}
        {r.step && correlationOf(r.step) !== 'unknown' && <small className="muted" data-correlation={correlationOf(r.step)}> · {CORR[correlationOf(r.step)]}</small>}
        {r.why && <small className="mesh-refusal" role="note"> {r.why}</small>}
        {r.step && <StepFacts s={r.step} />}
        {r.hop.reads.length > 0 && <small className="muted"> · 다음 입력: {r.hop.reads.map((x) => `${c.nodes[x.read]?.label.replace(/^.*받기: /, '') ?? embedLabel(x.read) ?? x.read}(${x.via === 'same-value' ? '같은 값' : x.via === 'structure' ? '구조 아래' : '이어짐 모름'})`).join(', ')}</small>}
        {(() => { const st = meshChain.hopStats(r.hop.write); return st.n ? <small className="muted" data-testid="chain-stats"> · 송신→관찰 p50 {st.p50!.toFixed(0)} ms · p95 {st.p95!.toFixed(0)} ms · 지터 {(st.jitter ?? 0).toFixed(0)} ms (n={st.n})</small> : null })()}
        {store && w && <span className="mesh-chain-edit">
          {ins > 1 && <label> 합치기 <select aria-label={`${w.label} 합치기`} value={policy ?? ''} onChange={(e) => run(setMergeOps(project, w.id, 'in', e.target.value as CombinePolicy), `합치기: ${e.target.value}`)}>
            {MERGE_POLICIES.map((m) => <option key={m.id} value={m.id} title={m.why}>{m.label}</option>)}</select></label>}
          <label> 보내기 <select aria-label={`${w.label} 보내는 때`} value={String(beatsOf(w))} onChange={(e) => run(replaceNodeOps(project, withBeats(w, Number(e.target.value))), Number(e.target.value) ? `${e.target.value}박마다 보내기` : '바로 보내기')}>
            {[0, 1, 2, 4, 8].map((k) => <option key={k} value={k}>{k ? `${k}박마다(공통 시간표 예약)` : '바로(10번/초)'}</option>)}</select></label>
          {(['gate', 'delay'] as const).map((k) => <button key={k} onClick={() => { const r2 = insertBeforeOps(project, w.id, k, `node-${k}-${Date.now().toString(36)}`); if ('why' in r2) setMsg(r2.why); else run(r2.ops, k === 'gate' ? '게이트 끼우기' : '지연 끼우기') }}>{k === 'gate' ? '게이트 끼우기' : '지연 끼우기'}</button>)}
          {ctl.map((id) => { const n = c.nodes[id]!; return isGateNode(n)
            ? <small key={id} data-testid="chain-gate"> · {n.label.split('(')[0]} {meshChain.gates.get(id) === undefined ? '(아직 계산 안 됨)' : meshChain.gates.get(id) ? '열림' : '닫힘'}{c.edgeOrder.some((e) => c.edges[e]!.target.nodeId === id && c.edges[e]!.target.portId === 'open') ? '' : ' — 열림 입력을 구조에서 이으세요'}</small>
            : <span key={id} data-testid="chain-delay"> · 지연 <NumberField style={{ width: '5em', display: 'inline-block' }} label={`${n.label} ms`} min={34} max={10000} step={33} value={Math.round(ticksToMs(n.delay?.amount ?? 1))} onCommit={(v) => run(setDelayOps(project, id, msToTicks(v)), `지연 ${v} ms`)} /> ms</span> })}
        </span>}
      </li>
    })}</ol>
    {ev && ev.steps.length > rows.filter((r) => r.step).length && <button aria-pressed={all} onClick={() => setAll(!all)}>{all ? '전체 단계 접기' : `전체 단계 보기(${ev.steps.length})`}</button>}
    {ev && all && <ol aria-label="모든 단계">{chainVisits(ev).map((v) => <li key={v.step.key} data-testid="chain-visit" data-program={v.step.program} data-visit={v.visit} data-state={v.step.state} data-correlation={v.correlation}>
      <b>{progName(v.step.program)}</b> {v.visit}번째 · {STATE[v.step.state]} · {v.step.value.toFixed(3)}{v.step.why ? <small className="mesh-refusal" role="note"> {v.step.why}</small> : null}{v.correlation !== 'unknown' && <small className="muted"> · {CORR[v.correlation]}</small>}</li>)}</ol>}
    {msg && <p role="alert">{msg}</p>}
  </section>
}
