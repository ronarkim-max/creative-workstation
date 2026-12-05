import { useEffect, useMemo, useState } from 'react'
import { AskAIButton } from './ai-collab-host.tsx'
import { nodeContext } from '../loop/ai-collab.ts'
import { aiCollabBus, externalMaker } from './ai-collab-bus.ts'
import { replyForPick, replyLines, type ThroughFrame } from '../loop/result-selection.ts'
import type { Project } from '../model/types.ts'
import type { TraceRecorder } from '../loop/trace.ts'
import { describeSelection, extractRule, objectMotion, rulesFor, type ObjectSelection } from '../loop/object.ts'
import { closureLine, closureOf } from '../loop/closure.ts'
import { stateKey, type CutChoice } from '../loop/cut.ts'
import { downsample } from '../loop/capture.ts'
import { Sparkline } from './sparkline.tsx'
import type { PickedItem, Version } from '../loop/branch.ts'
import { BringSection, type BringResult } from './adopt-ui.tsx'
import { simSelectionValid, type SimLive } from '../loop/sim-live.ts'
import { formSelectionValid } from '../loop/form3d.ts'
import { PushPickSection } from './push-pick-ui.tsx'
import { controlAt } from '../loop/control-graph.ts'
import { KIND_GROUP, type BlenderPickItem, type BlenderPickResult } from '../loop/blender-pick.ts'
import { mergeTdIntoAppReply, type TdSelection } from '../loop/td-pick.ts'

/**
 * CW-501(CORE 아키텍처 §2-B): 고른 실제 입자에 할 수 있는 두 가지는 **다른 일**이다 — 섞지 않고 나란히 보인다.
 *  - 지금 한 번만: 그 입자들의 지금 방향을 뒤집음(상태). 작품 문서는 그대로 → 실행 취소가 아니라 상태 기록에 남음. 처음부터 다시 돌리면 없음.
 *  - 앞으로의 규칙: 이 입자들을 만드는 규칙(결합·잡음·force 연결) — 구조·값 편집, 실행 취소 됨. 고른 몇 개만이 아니라 모든 입자에 적용.
 */
function SimEditSection({ project, selection, simLive, onShowNode, onMakeControl }: { project: Project; selection: ObjectSelection; simLive: SimLive; onShowNode: (id: string) => void; onMakeControl?: (nodeId: string) => void }) {
  const [done, setDone] = useState('')
  const valid = (selection.sim ?? []).filter((x) => simSelectionValid(project, x))
  const stale = (selection.sim ?? []).length - valid.length
  const nudge = () => {
    let n = 0
    for (const x of valid) n += simLive.nudge(x, 'reverse', 0, simLive.lastT, simLive.lastRevision)
    setDone(n ? `입자 ${n}개의 지금 방향을 뒤집었어요 · 상태 기록 ${simLive.events.length}번째(작품은 그대로)` : '바꾼 입자가 없어요(시뮬레이션이 새로 시작됐을 수 있어요)')
  }
  return <section className="object-sim-edit" aria-label="실제 입자 바꾸기">
    <h3>바꾸기 <span className="muted">둘은 다른 일이에요</span></h3>
    {stale > 0 && <p className="muted" role="status">입자 수·seed가 바뀌어 시뮬레이션이 새로 시작됐어요 — 전에 고른 입자는 이제 다른 입자라 뺐어요. 다시 골라 주세요.</p>}
    <div className="object-sim-ops">
      <button disabled={!valid.length} onClick={nudge} title="지금 도는 입자 상태만 바꿔요. 작품 문서는 안 바뀌고(실행 취소 대상 아님) 상태 기록에 남아요. 처음부터 다시 돌리면 사라져요.">지금 한 번만 · 방향 뒤집기</button>
      {onMakeControl && valid.map((x) => <button key={`ctl-${x.nodeId}`} onClick={() => onMakeControl(x.nodeId)} title="결과 화면에서 끄는 손짓을 이 노드의 값에 묶어요(가로 → Coupling, 세로 → Noise, 바꿀 수 있음). 끌기 한 번 = 실행 취소 한 칸">끌어서 조절하기 만들기</button>)}
      {valid.map((x) => <button key={x.nodeId} onClick={() => onShowNode(x.nodeId)} title="이 입자들을 만드는 규칙(결합·잡음·바깥 힘 연결)을 구조에서 고쳐요 — 모든 입자에 앞으로 적용, 실행 취소 됨">앞으로의 규칙 · {project.composition.nodes[x.nodeId]?.label} 열기</button>)}
    </div>
    {done && <p className="muted" role="status">{done}</p>}
  </section>
}

/**
 * PD-03: 고른 3D 형태 — 원인(입력마다 지금 무엇이 얼마나 들어오나, 실제 그래프)과 두 가지 바꾸기(지금 한 번만 = 상태 / 앞으로의 규칙 = 구조).
 * 숫자는 결과 바퀴가 지금 쓰는 값(controlAt + live) — 추정 아님. field는 이어진 실제 입자 수.
 */
const FORM_PORTS: { port: string; what: string }[] = [{ port: 'push', what: '한 자리를 누르는 힘' }, { port: 'pulse', what: '표면 전체 숨쉬기' }, { port: 'twist', what: '도는 빠르기에 더함' }, { port: 'field', what: '입자들이 껍질에서 누름' }]
function FormEditSection({ project, selection, simLive, onShowNode }: { project: Project; selection: ObjectSelection; simLive: SimLive; onShowNode: (id: string) => void }) {
  const [done, setDone] = useState(''), [, setTick] = useState(0)
  useEffect(() => { const t = setInterval(() => setTick((v) => v + 1), 300); return () => clearInterval(t) }, [])
  const valid = (selection.form ?? []).filter((x) => formSelectionValid(project, x))
  const live = new Map<string, number>()
  for (const [id, e] of simLive.forms) { live.set(`${id}:energy`, e.form.energy()); live.set(id, e.form.energy()) }
  for (const [id, e] of simLive.entries) live.set(id, e.sim.coherence())
  for (const [id, e] of simLive.oscs) { const { r, psi } = e.osc.order(); live.set(`${id}:order`, r); live.set(`${id}:beat`, Math.sin(psi)); live.set(id, r) }
  for (const [id, e] of simLive.exprs) live.set(id, e.prev)
  const { nodes, edges, edgeOrder } = project.composition
  const poke = (amount: number) => {
    let n = 0
    for (const x of valid) n += simLive.pokeForm(x, 'poke', amount, simLive.lastT, simLive.lastRevision)
    setDone(n ? `표면 ${n}개 꼭짓점을 ${amount > 0 ? '밖으로 밀었어요' : '안으로 눌렀어요'} · 상태 기록 ${simLive.events.length}번째(작품은 그대로)` : '바꾼 곳이 없어요(형태가 새로 시작됐을 수 있어요)')
  }
  return <section className="object-sim-edit" aria-label="3D 형태 바꾸기">
    {valid.map((x) => {
      const node = nodes[x.nodeId]!, e = simLive.forms.get(x.nodeId)
      return <div key={x.nodeId}>
        <h3>원인 <span className="muted">지금 들어오는 것 · 실제 그래프</span></h3>
        <ul className="object-rules" aria-label="3D 형태의 원인">{FORM_PORTS.map(({ port, what }) => {
          const ins = edgeOrder.map((id) => edges[id]).filter((ed) => ed && ed.target.nodeId === x.nodeId && ed.target.portId === port && nodes[ed.source.nodeId])
          const value = port === 'field' ? null : controlAt(project, x.nodeId, port, simLive.lastT, undefined, live)
          return <li key={port} data-port={port}><span>{port} <span className="muted">{what}</span></span>
            {ins.length ? ins.map((ed) => <button key={ed!.id} className="link" onClick={() => onShowNode(ed!.source.nodeId)} title="구조에서 보기">{nodes[ed!.source.nodeId]!.label}</button>) : <span className="muted">안 이어짐</span>}
            <span className="muted" data-value={value === null ? '' : value.toFixed(3)}>{value === null ? (ins.length ? `입자 ${simLive.entries.get(ins[0]!.source.nodeId)?.sim.count ?? 0}개` : '') : `지금 ${value.toFixed(3)}`}</span></li>
        })}</ul>
        <p className="muted" data-testid="form-state">표면 출렁임 {e ? e.form.energy().toFixed(3) : '-'} · 이 자리 변위 {e ? e.form.d[x.vertex]!.toFixed(3) : '-'} · 꼭짓점 {e?.form.vertexCount ?? 0}개 중 {x.vertex}번 {node.label}</p>
      </div>
    })}
    <h3>바꾸기 <span className="muted">둘은 다른 일이에요</span></h3>
    <div className="object-sim-ops">
      <button disabled={!valid.length} onClick={() => poke(6)} title="고른 자리 둘레의 표면을 지금 한 번 밖으로 밀어요(상태). 작품 문서는 안 바뀌고 상태 기록에 남아요. 고른 형태 위에서 끌면 돌려요.">지금 한 번만 · 이 자리 밀기</button>
      <button disabled={!valid.length} onClick={() => poke(-6)} title="고른 자리 둘레를 지금 한 번 안으로 눌러요(상태)">지금 한 번만 · 이 자리 누르기</button>
      {valid.map((x) => <button key={x.nodeId} onClick={() => onShowNode(x.nodeId)} title="표면 파동 법칙(Tension·Stiffness·Damping)과 입력 연결을 구조에서 고쳐요 — 앞으로 계속 적용, 실행 취소 됨">앞으로의 규칙 · {nodes[x.nodeId]?.label} 열기</button>)}
    </div>
    <p className="muted">고른 형태 위에서 끌면 돌아가요(상태, 끌기 한 번 = 기록 하나).</p>
    {done && <p className="muted" role="status">{done}</p>}
  </section>
}

/** PK-11: 이것만 가져오기(부분 채택)는 adopt-ui.tsx — 여기서는 BringResult 모양만 다시 내보냄(App이 이 파일에서 읽음) */
export type { BringResult } from './adopt-ui.tsx'

const paramText = (project: Project, id: string) => {
  const n = project.composition.nodes[id]
  if (!n) return ''
  return n.params.slice(0, 3).map((p) => `${p.label} ${Math.round(p.base * 100) / 100}`).join(' · ')
}

/**
 * 고른 물체 패널: 실제로 움직인 모습 + 만드는 규칙 + 같이 움직이는 것(사람이 고름) → 뜯기.
 */
export function ObjectPanel({ project, selection, recorder, onTear, onClear, onShowNode, version, onBring, simLive, onMakeControl, through, tdPick, original, onCarryState, carried }: {
  /** STATE-SWITCH-01: BringSection "상태 가져가기"(App StateShelf로) */
  onCarryState?: (ids: string[]) => void
  carried?: readonly string[]
  project: Project
  /** PK-05: TD 합성 그림 위에서 골랐으면 그 장(앱 쪽 물체는 정확, TD 기여는 추정으로 표시) */
  through?: ThroughFrame | null
  /** PK-07: 같은 누름에 TD가 답한 실제 TD 후보(있으면 TD 자리표시를 그것으로 바꿈 — '누가 만들었나' 줄 모양은 그대로) */
  tdPick?: TdSelection | null
  /** CW-805 끌기 조작기 만들기 */
  onMakeControl?: (nodeId: string) => void
  /** P5 CW-501: 실제 입자에 한 번의 힘(상태)을 거는 장부 */
  simLive?: SimLive
  selection: ObjectSelection
  recorder: TraceRecorder
  onTear: (includedIds: string[], choice?: CutChoice) => void
  onClear: () => void
  onShowNode: (id: string) => void
  /** 지금 버전을 보고 있으면: 그 버전과 "원래 작품으로 이것만 가져오기" */
  version?: Version
  onBring?: (picks: PickedItem[], confirm: boolean) => BringResult
  /** PK-11: 지금 원래 작품(있으면 이것만 가져오기가 3-way · 채택 전후 비교의 "채택 전") */
  original?: Project
}) {
  const rules = useMemo(() => rulesFor(project, selection), [project, selection])
  // AI-COLLAB-01: 결과에서 고른 것 → 그것을 만든 첫 노드가 Ctrl+I의 대상
  const firstRule = rules.ruleNodes.find((id) => project.composition.nodes[id]?.params.length)
  useEffect(() => { aiCollabBus.setFocus('result', firstRule ? (doc) => nodeContext(doc, firstRule, 'result') : null); return () => aiCollabBus.setFocus('result', null) }, [firstRule])
  const whoMade = useMemo(() => { const app = replyForPick(project, selection, through ?? undefined); return replyLines(tdPick ? mergeTdIntoAppReply(app, tdPick) : app) }, [project, selection, through, tdPick])
  const [included, setIncluded] = useState<string[]>([])
  const [tick, setTick] = useState(0)
  useEffect(() => { const t = setInterval(() => setTick((v) => v + 1), 500); return () => clearInterval(t) }, [])
  const preview = useMemo(() => downsample(objectMotion(recorder.window(10).frames, selection, project).speed, 48), [recorder, selection, project, tick]) // eslint-disable-line react-hooks/exhaustive-deps
  const toggle = (id: string) => setIncluded((l) => l.includes(id) ? l.filter((x) => x !== id) : [...l, id])
  const live = included.filter((id) => rules.connected.some((c) => c.nodeId === id))
  // PD-04 어디서 자를까(기본: 안 자름 = 고를 것 없음, BIND-01) · 그 순간 상태 담기(기본: 안 담음 — Closure가 그렇다고 말함)
  const [cutOut, setCutOut] = useState<string[]>([]), [carry, setCarry] = useState<string[]>([])
  const kept = rules.ruleNodes.filter((id) => !cutOut.includes(id) || rules.producers.includes(id))
  const stateful = kept.filter((id) => { const n = project.composition.nodes[id]; return !!n && stateKey(n) !== null })
  // CW-506 최소: 뜯기 전에 "다른 곳에서 돌리려면 무엇이 필요한지" 한 줄(잘린 입력·담지 않는 상태·장치). 자세한 것은 라이브러리 항목에 저장
  const closureIds = [...kept, ...live], closure = closureOf(project, closureIds, extractRule(project, closureIds), 0, new Set(carry.filter((id) => stateful.includes(id)).map((id) => `${id}/${project.composition.nodes[id]!.state?.[0]?.id ?? ''}`))) // 노드 몇 개 — 매번 계산해도 가벼움
  return <aside className="object-panel" aria-label="고른 물체" onContextMenu={(e) => e.stopPropagation()}>
    <header><strong>고른 것 · {describeSelection(selection)}</strong><button aria-label="고르기 지우기" title="지우기 (Esc)" onClick={onClear}>×</button></header>
    {/* PK-05: 고른 결과를 실제로 만든 것 · 근거 등급(모르면 모른다고) */}
    <ul className="pick-owners" aria-label="누가 만들었나" data-testid="pick-owners">{whoMade.map((l) => <li key={l}>{l}</li>)}</ul>
    <section>
      <h3>실제로 움직인 모습 <span className="muted">방금 10초</span></h3>
      {preview.length > 1 ? <Sparkline values={preview} width={240} height={34} label="고른 물체의 빠르기" /> : <p className="muted">아직 기록이 없어요.</p>}
    </section>
    <section>
      <h3>이 움직임을 만드는 규칙 <span className="muted">실제 구조에서 거슬러 찾음</span></h3>
      <ul className="object-rules">{rules.ruleNodes.map((id) => <li key={id}><button className="link" onClick={() => onShowNode(id)} title="구조에서 보기">{project.composition.nodes[id]?.label}</button>{!!project.composition.nodes[id]?.params.length && <AskAIButton where={`결과 요소 ${project.composition.nodes[id]?.label}`} make={(doc) => nodeContext(doc, id, 'result')} label="AI" />}<span className="muted">{paramText(project, id)}</span></li>)}</ul>
    </section>
    <section>
      <h3>같이 움직이는 것 <span className="muted">넣을 것만 골라요</span></h3>
      {rules.connected.length === 0 ? <p className="muted">같은 신호로 움직이는 다른 것이 없어요.</p> :
        <ul className="object-connected">{rules.connected.map((c) => <li key={c.nodeId}><label><input type="checkbox" checked={live.includes(c.nodeId)} onChange={() => toggle(c.nodeId)} />{c.label}</label><span className="muted">{c.via}에서 같이 받음</span></li>)}</ul>}
    </section>
    {simLive && !!selection.form?.length && <FormEditSection project={project} selection={selection} simLive={simLive} onShowNode={onShowNode} />}
    {simLive && !!selection.push?.length && <PushPickSection project={project} selection={selection} simLive={simLive} onShowNode={onShowNode} />}
    {simLive && !!selection.sim?.length && <SimEditSection project={project} selection={selection} simLive={simLive} onShowNode={onShowNode} {...(onMakeControl ? { onMakeControl } : {})} />}
    {version && onBring && <BringSection version={version} producers={rules.producers} included={live} project={project} onBring={onBring} {...(original ? { original } : {})} {...(simLive ? { simLive } : {})} {...(onCarryState ? { onCarryState } : {})} {...(carried ? { carried } : {})} />}
    <details className="object-cut" aria-label="어디서 자를까">
      <summary>어디서 자를까 · 상태 담기 <span className="muted">{cutOut.length ? `${cutOut.length}개 자름` : '안 자름'}{carry.length ? ` · 상태 ${carry.filter((id) => stateful.includes(id)).length}개 담음` : ''}</span></summary>
      <ul className="object-connected">{rules.ruleNodes.map((id) => {
        const n = project.composition.nodes[id], locked = rules.producers.includes(id), inside = !cutOut.includes(id) || locked
        return <li key={id}><label><input type="checkbox" checked={inside} disabled={locked} onChange={(e) => setCutOut((l) => e.target.checked ? l.filter((x) => x !== id) : [...l, id])} />{n?.label}</label>
          <span className="muted">{locked ? '고른 것 자체' : inside ? '조각 안에' : '잘라서 바깥 입력으로'}</span>
          {inside && stateful.includes(id) && <label className="muted"><input type="checkbox" checked={carry.includes(id)} onChange={(e) => setCarry((l) => e.target.checked ? [...l, id] : l.filter((x) => x !== id))} />그 순간 상태도 담기</label>}</li>
      })}</ul>
    </details>
    <p className="muted object-closure" data-testid="object-closure" data-runnable={closure.runnable} data-replay={closure.replay.grade}>뜯으면 · {closureLine(closure)}</p>
    <footer><button className="primary" onClick={() => onTear(live, { cutOut, carry: carry.filter((id) => stateful.includes(id)) })} title="뜯어서 라이브러리에 넣기 (C)">뜯기{live.length ? ` · ${live.length}개 같이` : ''}</button></footer>
  </aside>
}

const GRADE: Record<string, string> = { SOURCE_VERIFIED: '코드 확인', RUNTIME_OBSERVED: '실행 중 관찰', EXPERIMENT_SUPPORTED: '실험 근거', RECONSTRUCTED: '재구성', HYPOTHESIS: '추정', UNAVAILABLE: '근거 없음' }
const GROUPS: { key: 'hit' | 'lineage' | 'cause' | 'behind'; title: string; hint: string }[] = [
  { key: 'hit', title: '맞은 것', hint: '그 장의 그 자리' },
  { key: 'lineage', title: '복제의 계보', hint: '누가 만들었고 무엇의 복제인가' },
  { key: 'cause', title: '이 모양을 만든 것', hint: '실행 중인 Blender에서 읽음' },
  { key: 'behind', title: '뒤에 가려진 것', hint: '이 픽셀의 주인이라고 하지 않음' },
]
const xyz = (v: [number, number, number]) => v.map((x) => (Math.round(x * 1000) / 1000).toString()).join(', ')

/**
 * PK-06: 결과 화면의 Blender 그림 위에서 고른 실제 Blender 물체 — 맞은 물체·복제의 계보·그 모양을 만든 것(모디파이어·Geometry Nodes 입력·
 * 드라이버·부모·제약·키프레임·재질)·뒤에 가려진 것을 근거 등급과 함께. 고르기는 읽기만(Blender를 바꾸지 않음) — 그렇게 답했는지 보인다.
 * "누가 만들었나" 줄은 고른 물체 패널(PK-05)과 같은 모양. 구조에 있는 경로면 "구조에서 보기"(실제 값 고치기는 구조 화면 — 기존 확인·되돌리기 길).
 */
export function BlenderPickPanel({ result, onClear, onShowPath, structurePaths, onTearPath }: { result: BlenderPickResult; onClear: () => void; onShowPath?: (path: string) => void; /** 앱이 받은 Blender 구조의 경로들(있으면 그 줄에 "구조에서 보기") */ structurePaths?: ReadonlySet<string>; /** R0-PICK-TEAR-01: 그 구조 단계를 결과 화면에서 바로 라이브러리로(읽기만 — Blender를 바꾸지 않음). 돌려주는 글 = 한 일 또는 못 한 이유 */ onTearPath?: (path: string) => string }) {
  // TORN-NOTE-STALE(독립 검토 11-12): 뜯었다는 줄은 그 고르기의 것 — 다른 것을 고르면 따라가지 않는다
  const [torn, setTorn] = useState<{ of: unknown; note: string } | null>(null)
  const tornNote = torn?.of === result ? torn.note : null, setTornNote = (note: string) => setTorn({ of: result, note })
  const { reply, items, hit, frame } = result
  const lines = replyLines(reply)
  const show = (it: BlenderPickItem) => {
    if (it.kind === 'material') return null // 재질은 구조 목록에 없음 — 물체로 데려가 재질을 본 것처럼 하지 않음
    const base = it.path?.split('#')[0] // 인스턴스 계보(…#instance:번호)는 만든 물체로
    return base && onShowPath && (!structurePaths || structurePaths.has(base)) ? base : null
  }
  return <aside className="object-panel blender-pick" aria-label="고른 Blender 물체" data-testid="blender-pick" onContextMenu={(e) => e.stopPropagation()}>
    <header><strong>고른 것 · Blender {hit ? hit.object : '— 모름'}</strong><button aria-label="고르기 지우기" title="지우기 (Esc)" onClick={onClear}>×</button></header>
    <p className="muted" data-testid="blender-pick-readonly" data-read-only={result.readOnly}>{result.readOnly ? '읽기만 · 고르기는 Blender를 바꾸지 않았어요' : 'Blender 다리가 읽기만이라고 답하지 않았어요(옛 판일 수 있어요)'}</p>
    <ul className="pick-owners" aria-label="누가 만들었나" data-testid="pick-owners">{lines.map((l) => <li key={l}>{l}</li>)}</ul>
    {tornNote && <p aria-live="polite" className="muted" data-testid="blender-pick-torn">{tornNote}</p>}
    {frame && <p className="muted" data-testid="blender-pick-frame">그 장 · {Math.round(frame.ageMs)}ms 전 · 프레임 {frame.sceneFrame}{frame.nowFrame !== frame.sceneFrame ? `(지금 ${frame.nowFrame})` : ''} · {frame.view === 'CAMERA' ? `카메라 ${frame.camera ?? '?'}${frame.cameraNow && frame.cameraNow !== frame.camera ? `(지금 ${frame.cameraNow})` : ''}` : frame.view === 'ORTHO' ? '직교 보기' : '원근 보기'}{hit ? ` · 맞은 자리 (${xyz(hit.location)})` : ''}</p>}
    {GROUPS.map((g) => {
      const rows = items.filter((it) => KIND_GROUP[it.kind] === g.key)
      if (!rows.length) return null
      return <section key={g.key} data-group={g.key}>
        <h3>{g.title} <span className="muted">{g.hint}</span></h3>
        <ul className="object-rules">{rows.map((it, i) => {
          const at = show(it)
          return <li key={`${it.kind}-${it.path ?? ''}-${it.name}-${i}`} data-kind={it.kind} data-evidence={it.candidate.evidence} data-path={it.path ?? ''} data-write={it.candidate.owner.writePermission}>
            <span>{it.candidate.why} <span className="muted">· {GRADE[it.candidate.evidence] ?? it.candidate.evidence}{it.candidate.owner.writePermission ? '' : ' · 앱에서 못 고침'}</span></span>
            {at && <AskAIButton where={`Blender 단계 ${at}`} make={externalMaker('blender', at)} label="AI" />}{at && <button className="link" onClick={() => onShowPath!(at)} title="이 Blender 구조 단계의 편집 탭 열기(구조 화면 · 값 고치기는 거기서 — 확인·되돌리기). Blender는 뒤에서 계속 실행·연결">세부 수정</button>}
            {at && onTearPath && <button className="link" onClick={() => setTornNote(onTearPath(at))} title="이 Blender 구조 단계 하나를 지금 값 그대로 라이브러리로(위쪽 단계를 함께 넣으려면 구조 화면의 뜯기에서 고르기) — 읽기만, Blender를 바꾸지 않아요">라이브러리로 뜯기</button>}
          </li>
        })}</ul>
      </section>
    })}
  </aside>
}

/**
 * PK-07: 결과 화면의 TD 그림만 앞일 때(앱 물체 없음) 그 점을 만든 실제 TD 단계들 — '누가 만들었나' 줄은 PK-05 모양 그대로.
 * 고르기는 읽기만(TD를 바꾸지 않음). 한 점에 여러 단계가 섞이면 하나로 정하지 않는다(td-pick.ts가 ambiguous로).
 * "구조에서 보기" = TD 구조 탭. "Blender에서 이어 고르기" = 그 점이 Blender 그림(from_blender)에서 왔을 때만, PK-06 고르기로.
 */
export function TdPickPanel({ result, onClear, onShowStructure, onFollowBlender, onShowPath, structurePaths, onTearPath }: { result: TdSelection; onClear: () => void; onShowStructure?: () => void; onFollowBlender?: (u: number, v: number) => void; /** R0-PICK-TRACE-02: 그 단계를 구조 화면에서 골라 보임(Blender 고르기와 같은 길) */ onShowPath?: (path: string) => void; /** 앱이 받은 TD 구조의 경로들 — 거기 있는 단계에만 단추(없는 것을 있는 척하지 않음) */ structurePaths?: ReadonlySet<string>; /** R0-PICK-TEAR-01: 그 TD 단계 하나를 그 자리에서 라이브러리로(읽기만) */ onTearPath?: (path: string) => string }) {
  // TORN-NOTE-STALE(독립 검토 11-12): 뜯었다는 줄은 그 고르기의 것 — 다른 것을 고르면 따라가지 않는다
  const [torn, setTorn] = useState<{ of: unknown; note: string } | null>(null)
  const tornNote = torn?.of === result ? torn.note : null, setTornNote = (note: string) => setTorn({ of: result, note })
  const lines = replyLines(result)
  const bl = result.follow.find((f) => f.engine === 'blender')
  return <aside className="object-panel td-pick" aria-label="고른 TD 점" data-testid="td-pick" onContextMenu={(e) => e.stopPropagation()}>
    <header><strong>고른 것 · TouchDesigner 그림의 한 점</strong><button aria-label="고르기 지우기" title="지우기 (Esc)" onClick={onClear}>×</button></header>
    <p className="muted" data-testid="td-pick-readonly">읽기만 · 고르기는 TD를 바꾸지 않아요{result.answeredLateMs ? ` · 답이 ${Math.round(result.answeredLateMs)}ms 걸림` : ''}</p>
    <ul className="pick-owners" aria-label="누가 만들었나" data-testid="pick-owners">{lines.map((l) => <li key={l}>{l}</li>)}</ul>
    {/* TD-TORN-VISIBLE(실제 TD 11-12): 뜯은 결과 글이 긴 단계 목록 아래(화면 밖)에 있어 눌러도 아무 일 없어 보였다 — 단계 목록 위로 */}
    {tornNote && <p aria-live="polite" className="muted" data-testid="td-pick-torn">{tornNote}</p>}
    {result.chain.length > 0 && <section data-group="chain"><h3>그 점까지의 TD 단계 <span className="muted">실제 연결 순서</span></h3>
      <ul className="object-rules">{result.chain.map((st, i) => <li key={`${st.path}-${i}`} data-path={st.path} data-role={st.role}><span>{st.path} <span className="muted">· {st.type ?? ''}{st.role ? ` · ${st.role}` : ''}</span></span>
        {structurePaths?.has(st.path) && <AskAIButton where={`TD 단계 ${st.path}`} make={externalMaker('td', st.path)} label="AI" />}{onShowPath && structurePaths?.has(st.path) && <button className="link" onClick={() => onShowPath(st.path)} title="이 TD 단계의 편집 탭 열기(구조 화면 · 값 고치기는 거기서 — 확인·되돌리기). TouchDesigner는 뒤에서 계속 실행·연결">세부 수정</button>}
        {onTearPath && structurePaths?.has(st.path) && <button className="link" onClick={() => setTornNote(onTearPath(st.path))} title="이 TD 단계 하나를 지금 값 그대로 라이브러리로(위쪽 단계를 함께 넣으려면 구조 화면의 뜯기에서 고르기) — 읽기만, TD를 바꾸지 않아요">라이브러리로 뜯기</button>}</li>)}</ul></section>}
    <div className="four-actions">
      {onShowStructure && <button className="link" onClick={onShowStructure} title="TouchDesigner 편집 탭 열기(구조 화면) — TD는 뒤에서 계속 실행·연결">세부 수정</button>}
      {bl && onFollowBlender && <button className="link" onClick={() => onFollowBlender(bl.u, bl.v)} title="이 점이 Blender 그림에서 왔어요 — 그 자리를 Blender에 묻기(읽기만)">Blender에서 이어 고르기</button>}
    </div>
  </aside>
}

/** 말로 고르기: 지금은 글로 입력하는 규칙 기반(실제 AI·음성 인식 아님). */
export function SpeakPick({ onSpeak }: { onSpeak: (text: string) => boolean }) {
  const [text, setText] = useState('')
  const [miss, setMiss] = useState(false)
  return <form className="speak-pick" onSubmit={(e) => { e.preventDefault(); if (!text.trim()) return; const ok = onSpeak(text); setMiss(!ok); if (ok) setText('') }}>
    <input aria-label="말로 고르기" placeholder="말로 고르기 · 예: 느린 입자, 정육면체" value={text} onChange={(e) => { setText(e.target.value); setMiss(false) }} aria-invalid={miss || undefined} title="규칙 기반 · 실제 AI 아님 · 음성 입력은 다음 단계" />
    {miss && <span className="speak-miss" role="status">못 알아들었어요. 고르지 않았어요.</span>}
  </form>
}

