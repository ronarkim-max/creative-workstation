import { useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { EventOpsField } from './event-ops-field.tsx'
import { ImageLayersPanel } from './image-layers-ui.tsx'
import { isJsBox } from '../loop/js-box.ts'
import { isExprPicture, pictureProblem } from '../loop/expr-picture.ts'
import { JsBoxEditor } from './js-box-editor.tsx'
import { WekEditor } from './wek-editor.tsx'
import { LawTransferSection } from './law-transfer-ui.tsx'
import { isWekNode } from '../loop/wek-learn.ts'
import { BarKnob, RingKnob, useValueDrag } from './param-controls.tsx'
import { knobStyle } from './knob-style.ts'
import { mediumOf } from './medium.ts'
import { soundEffectOf } from '../loop/control-graph.ts'
import { useReplayedSoundEffect } from './replay-offload.ts'
import { useSansLayout } from './sans-layout.ts'
import { planOf } from './plan-memo.ts'
import { parseExpr } from '../model/expr.ts'
import { soundingFmIds } from '../loop/fm.ts'
import { causeProbe } from './cause-probe.ts'
import { EXECUTOR_LABEL, influence } from '../loop/plan.ts'
import type { GraphNode, Param, Project } from '../model/types.ts'
import type { DocumentStore } from '../model/history.ts'
import { transaction } from './editing.ts'
import { stepParameterDraft } from './parameter-step.ts'
import { laneFocus, paramSetOps, useLaneHold, type LaneHold } from './world-lane-touch.ts'
interface ParamProps { node: GraphNode; param: Param; store: DocumentStore; onError: (message: string) => void }
/** WORLD-TIME-4: 타임라인이 잡은 값이면 노브·숫자가 '지금 자리의 타임라인 값'을 보임(손으로 고치면 그 자리에 점 — world-lane-touch.ts) */
function Parameter(props: ParamProps) {
  const doc = useSyncExternalStore(props.store.subscribe, () => props.store.getSnapshot().document)
  const hold = useLaneHold(doc, props.node.id, props.param.id)
  const live = hold?.holding && hold.value !== null ? { ...props.param, base: Math.min(props.param.max, Math.max(props.param.min, hold.value)) } : props.param
  return <ParameterBody {...props} param={live} hold={hold} />
}
function ParameterBody({ node, param, store, onError, hold }: ParamProps & { hold: LaneHold | null }) {
  const [draft, setDraft] = useState(String(param.base))
  // 바깥에서 값이 바뀌면(실행 취소·AI·다른 화면) 입력 칸도 따라감 — 효과 대신 렌더 중에 맞춰 한 번 더 그리는 일을 없앰
  const [seen, setSeen] = useState(param.base)
  if (!Object.is(seen, param.base)) { setSeen(param.base); setDraft(String(param.base)) }
  const tx = (base: number) => transaction(paramSetOps(store, node.id, param.id, base), `${param.label} 변경`)
  const numeric = () => {
    if (!draft.trim() || !Number.isFinite(Number(draft))) { onError('유효한 숫자를 입력해 주세요.'); setDraft(String(param.base)); return }
    if (Number(draft) === param.base) return
    const r = store.dispatch(tx(Number(draft))); if (!r.ok) { onError(r.error.message); setDraft(String(param.base)) }
  }
  const finish = () => { if (store.getSnapshot().gesture?.key === `param-${node.id}-${param.id}`) store.commitGesture() }
  // PD-11: 노브(A 링 / B 막대)와 숫자 칸 끌기는 같은 제스처 길(슬라이더와 같은 열쇠 → 끌기 한 번 = 실행 취소 한 칸)
  const target = { store, gestureKey: `param-${node.id}-${param.id}`, label: param.label, min: param.min, max: param.max, value: param.base, tx, onError }
  const knob = useValueDrag(target), scrub = useValueDrag(target)
  const style = useSyncExternalStore(knobStyle.subscribe, knobStyle.get)
  const numberRef = useRef<HTMLInputElement>(null)
  const ratio = param.max > param.min ? (param.base - param.min) / (param.max - param.min) : 0
  const typing = () => { const el = numberRef.current; if (!el) return; el.focus(); el.select() }
  return <div className="parameter" data-knob={style}><label htmlFor={`number-${node.id}-${param.id}`}>{param.label}<span>{param.unit ?? '기본값'}</span></label>{hold && <button type="button" className="lane-badge" data-testid="lane-badge" data-holding={hold.holding} onClick={() => laneFocus.go(node.id, param.id)} title={hold.holding ? '월드 타임라인의 값 레인이 이 값을 시간에 따라 움직여요 — 여기 보이는 값은 지금 자리의 타임라인 값. 손으로 고치면 재생 막대 자리에 점이 들어가요(레인을 쉬게 하면 손 값 그대로). 누르면 그 레인으로 가요.' : hold.lane.off ? '이 값의 레인이 쉬는 중 — 손으로 정한 값 그대로예요. 누르면 그 레인으로 가요.' : '이 값의 레인에 점이 없어요 — 손으로 정한 값 그대로예요. 누르면 그 레인으로 가요.'}>⏱ {hold.holding ? '타임라인 값' : hold.lane.off ? '쉬는 레인' : '레인(점 없음)'}</button>}
    <div className="param-controls"><span className={`knob knob-${style}`} data-active={knob.active || undefined} title="위아래·좌우로 끌기 · Shift 미세 · Alt 크게 · Esc 취소 · 키보드 ↑↓←→"
      onPointerDown={(e) => { knob.onPointerDown(e); (e.currentTarget.querySelector('input') as HTMLInputElement | null)?.focus({ preventScroll: true }) }} {...knob.handlers}>
      {style === 'ring' ? <RingKnob ratio={ratio} active={knob.active} /> : <BarKnob ratio={ratio} active={knob.active} />}
      <input className="knob-input" aria-label={`${param.label} 슬라이더`} type="range" min={param.min} max={param.max} step="any" value={param.base}
      onKeyDown={e => {
        if (e.nativeEvent.isComposing || e.altKey || e.ctrlKey || e.metaKey || !['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) return
        e.preventDefault()
        const next = stepParameterDraft(String(param.base), param.base, param.min, param.max, e.key === 'ArrowUp' || e.key === 'ArrowRight' ? 1 : -1, e.shiftKey)
        if (next === null || Number(next) === param.base) return
        const r = store.dispatch(tx(Number(next)), { coalesceKey: `${node.id}/${param.id}` })
        if (!r.ok) onError(r.error.message)
      }}
      onPointerDown={() => { const r = store.beginGesture(`param-${node.id}-${param.id}`, `${param.label} 변경`); if (!r.ok) onError(r.error.message) }}
      onChange={e => { const r = store.getSnapshot().gesture ? store.updateGesture(tx(Number(e.target.value))) : store.dispatch(tx(Number(e.target.value)), { coalesceKey: `${node.id}/${param.id}` }); if (!r.ok) onError(r.error.message) }}
      onPointerUp={finish} onBlur={finish} onPointerCancel={() => { if (store.getSnapshot().gesture) store.cancelGesture() }} /></span>
      <input ref={numberRef} className="scrub-number" data-scrubbing={scrub.active || undefined} id={`number-${node.id}-${param.id}`} aria-label={`${param.label} 값`} aria-describedby={`hint-${node.id}-${param.id}`} type="number" step="any" min={param.min} max={param.max} value={draft} onChange={e => setDraft(e.target.value)} onBlur={numeric}
        // ScrubNumber: 입력 중이 아니면 끌기 = 값(3px 넘게 움직여야 시작), 그냥 누르면 입력(전부 골라 바로 타자)
        onPointerDown={e => { if (document.activeElement === e.currentTarget) return; scrub.onPointerDown(e, { threshold: 3, onClick: typing }) }} {...scrub.handlers}
        onDoubleClick={typing} onKeyDown={e => {
        if (e.nativeEvent.isComposing || e.altKey || e.ctrlKey || e.metaKey) return
        if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
          e.preventDefault()
          const next = stepParameterDraft(draft, param.base, param.min, param.max, e.key === 'ArrowUp' ? 1 : -1, e.shiftKey)
          if (next !== null) setDraft(next)
        }
        if (e.key === 'Enter') e.currentTarget.blur()
        if (e.key === 'Escape') { e.preventDefault(); setDraft(String(param.base)); e.stopPropagation() }
      }} /></div>
    <small id={`hint-${node.id}-${param.id}`}><span className="param-range">{param.min} — {param.max}</span> · 끌기 / ↑↓ 조절 · Shift 미세 · Alt 크게 · Enter 확정 / Esc 취소<br />모듈레이션/자동화 미연결</small></div>
}
/** Q-20: 이 노드를 실제로 누가 읽고, 결과까지 어떤 길로 가는지(plan 그대로) */
function Reach({ project, nodeId }: { project: Project; nodeId: string }) {
  const p = useMemo(() => planOf(project), [project])
  const r = influence(p, nodeId), name = new Map(p.nodes.map((n) => [n.id, n.label]))
  return <div className="inspector-reach" data-reach={r.executors.join(' ') || 'none'}>
    <p><strong>읽는 곳</strong> {r.executors.length ? r.executors.map((x, i) => `${EXECUTOR_LABEL[x]}${r.why[i] ? ` — ${r.why[i]}` : ''}`).join(' · ') : `없음 — ${r.why[0] ?? '결과에 아직 반영 안 됨'}`}</p>
    <p><strong>결과까지</strong> {r.path ? r.path.map((id) => name.get(id) ?? id).join(' → ') : '이어진 길 없음'}</p>
    {r.outside && <p><strong>외부 프로그램으로</strong> {r.outside.map((id) => name.get(id) ?? id).join(' → ')}</p>}
    {project.composition.nodes[nodeId]?.kind === 'mapping' && <p className="muted">범위·곡선·부드럽게·켜기는 "외부 연결 → TD → Blender 잇기"에서 바꿔요(작품 기록·실행 취소에 남음)</p>}
  </div>
}
/** Q-20 하나씩 꺼 보기: 이 노드를 빼면 실제 소리 조절이 얼마나 바뀌나(계산) + 잠깐 꺼 보기(작품은 그대로) */
function Cause({ project, nodeId }: { project: Project; nodeId: string }) {
  const off = useSyncExternalStore(causeProbe.subscribe, causeProbe.get)
  const e = useMemo(() => soundEffectOf(project, nodeId, soundingFmIds(project)), [project, nodeId])
  // CW-503: 상태(입자)를 거치면 처음부터 다시 돌려 비교(근사 — 화면과 간격이 달라 똑같은 상태는 아님). 바깥 입력이 길에 있으면 다시 돌릴 수 없음(null)
  // PERF-WORKER-01: 그 계산은 다른 줄(Worker)에서 — 답이 올 때까지 앞 답을 흐리게(계산 중이라고 말함). 스레드가 없으면 전처럼 여기서 바로
  const voices = useMemo(() => e.viaState ? soundingFmIds(project) : null, [e.viaState, project])
  const { state: rs, stale } = useReplayedSoundEffect(project, nodeId, voices)
  const pending = rs?.status === 'pending', shown = rs?.status === 'done' ? rs : stale?.status === 'done' ? stale : null, replayed = shown?.status === 'done' ? shown.result : null
  if (!e.reaches) return null
  const pct = Math.round(e.change * 100), on = off.has(nodeId)
  return <div className="inspector-cause" data-testid="inspector-cause" data-change={e.change.toFixed(4)}>
    {e.viaState ? pending && !shown ? <p data-replay="pending"><strong>빼면 소리가</strong> <span className="muted">처음부터 다시 돌려 보는 중…(다른 줄에서 계산 — 화면은 그대로 움직여요)</span></p> : replayed ? <p data-grade="replayed-approx" data-replay={pending ? 'stale' : 'done'} style={pending ? { opacity: 0.6 } : undefined}><strong>빼면 소리가</strong> {replayed.silentWithout ? '조절이 0이 됨' : `조절이 평균 ${Math.round(replayed.change * 100)}% 달라짐`} <span className="muted" title="상태를 가진 노드(입자·상태 식)를 처음부터 다시 돌려 비교 — 화면에서 돈 것과 바퀴 간격이 달라 똑같은 상태는 아님">· 다시 돌려 본 근사{pending ? ' · 바뀐 작품으로 다시 계산 중' : ''}</span></p>
      : <p><strong>빼면 소리가</strong> 바깥 입력(장치 값)을 거쳐 닿아서 다시 계산할 수 없어요 — "잠깐 꺼 보기"로 실제 소리에서 들어 보세요</p> :
    <p><strong>빼면 소리가</strong> {e.silentWithout ? '조절이 0이 됨(이 노드 없이는 변조가 사라짐)' : pct === 0 ? '지금 값으로는 그대로(값을 바꾸면 달라질 수 있음)' : `조절이 평균 ${pct}% 달라짐`} <span className="muted" title="실제 소리 엔진과 같은 계산으로 0.5~8초를 비교 — 추정 아님">· 계산</span></p>}
    <button aria-pressed={on} onClick={() => causeProbe.toggle(nodeId)} title="실제 소리에서 이 노드만 잠깐 0으로 — 작품은 바뀌지 않아요(다시 누르면 돌아옴)">{on ? '다시 켜기' : '잠깐 꺼 보기'}</button>
  </div>
}
/**
 * CW-703 식 노드: 글로 쓴 규칙을 직접 고침(x = 들어온 값, t = 결과 시계 초). 적용 = 실행 취소 한 칸. 읽을 수 없는 식은 적용하지 않고 어디가 틀렸는지.
 * 자바스크립트가 아니라 작은 식 언어(model/expr.ts) — 바깥에 닿을 수 없음.
 */
function CodeEditor({ nodeId, source, store, onError, picture = false }: { nodeId: string; source: string; store: DocumentStore; onError: (message: string) => void; /** EXPR-PICTURE-01: 식 그림 노드 — u·v가 위치, 그릴 수 없는 식은 이유를 보임 */ picture?: boolean }) {
  const [text, setText] = useState(source)
  const parsed = parseExpr(text, { picture })
  const cannotDraw = picture && parsed.ok ? pictureProblem(text) : null
  const apply = () => { const r = store.dispatch(transaction([{ type: 'node.code.set', args: { nodeId, source: text } }], '식 바꾸기')); if (!r.ok) onError(r.error.message) }
  return <div className="inspector-code">
    <label>식 <span className="muted">{picture ? <><strong>u = 가로 위치 · v = 세로 위치</strong>(0~1, 왼쪽 위가 0·0, v는 아래로 커짐) · 값 0 = 바탕, +1 = 파랑, −1 = 주황 · prev·px·이름 줄·delay는 그림에서 쓸 수 없어요 · </> : null}x = 들어온 값 · t = 초 · dt = 한 바퀴(식 소리는 한 샘플) · prev = 앞 출력 · px = 앞 입력 · <code>이름 = 식;</code> 줄 = 이어지는 상태 · <code>delay(값, 초)</code> = 그만큼 전의 값(메아리·튕기는 현) · <code>sum(k, 16, 식)</code>·<code>fold(k, 8, a, 시작, 식)</code> = 정해진 횟수 반복 · sin cos abs min max clamp mix step …</span>
      <textarea aria-label="식" value={text} rows={3} spellCheck={false} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); if (parsed.ok && text !== source) apply() } }} /></label>
    {!parsed.ok && <p className="muted" role="status" data-testid="code-problem">읽을 수 없어요 — {parsed.error}</p>}
    {cannotDraw && <p className="muted" role="status" data-testid="picture-problem">그림으로 그릴 수 없어요 — {cannotDraw}</p>}
    <button disabled={!parsed.ok || text === source} onClick={apply} title="실행 취소 한 칸으로 되돌릴 수 있어요 (Ctrl+Enter)">식 적용</button>
  </div>
}
interface Props { project: Project; store: DocumentStore; selectedId: string | null; onError: (message: string) => void }
export function Inspector({ project, store, selectedId, onError }: Props) {
  const [pinned, setPinned] = useState<string | null>(null)
  const analysed = useSansLayout(project) // FX-17: 끌기(자리만 바뀜) 동안 Reach(plan)·Cause(소리 영향)를 다시 안 셈
  const id = pinned ?? selectedId, node = id ? project.composition.nodes[id] : undefined
  const move = (axis: 'x' | 'y', value: string) => {
    if (!node) return
    const position = project.layout.nodes[node.id]
    if (!position || !Number.isFinite(Number(value)) || !value.trim()) { onError('유효한 좌표를 입력해 주세요.'); return }
    const r = store.dispatch(transaction([{ type: 'node.move', args: { nodeId: node.id, ...position, [axis]: Number(value) } }], '노드 좌표 변경')); if (!r.ok) onError(r.error.message)
  }
  return <aside className="inspector" aria-label="Inspector" data-medium={node ? mediumOf(node) : undefined}><div className="panel-heading"><h2>Inspector</h2><button aria-pressed={pinned !== null} disabled={!id} onClick={() => setPinned(pinned ? null : selectedId)}>{pinned ? 'Pinned · 해제' : 'Follow · 고정'}</button></div>
    {!node ? <p className="inspector-empty">{pinned ? '고정한 노드가 삭제됐습니다. 고정을 해제하세요.' : '대상을 고르세요'}</p> : <><h3><span className="kind-dot" aria-hidden="true" />{node.label}</h3><p className="muted inspector-kind">{node.kind}</p>
      <Reach project={analysed} nodeId={node.id} />
      <Cause project={analysed} nodeId={node.id} />
      <label>이름<input key={`${node.id}/${node.label}`} aria-label="노드 이름" defaultValue={node.label} onBlur={e => { if (e.target.value === node.label) return; const r = store.dispatch(transaction([{ type: 'node.rename', args: { nodeId: node.id, label: e.target.value } }], '노드 이름 변경')); if (!r.ok) onError(r.error.message) }} /></label>
      {isJsBox(node) && <JsBoxEditor key={`${node.id}/${node.js.source}`} nodeId={node.id} source={node.js.source} store={store} onError={onError} />}
      {isWekNode(node) && <WekEditor node={node} project={project} store={store} onError={onError} />}
      <ImageLayersPanel project={project} node={node} store={store} onError={onError} />
      {node.code && <CodeEditor key={`${node.id}/${node.code.source}`} nodeId={node.id} source={node.code.source} store={store} onError={onError} picture={isExprPicture(node)} />}
      {node.code?.lang === 'expr' && node.kind === 'mapper' && <LawTransferSection key={node.id} project={project} store={store} nodeId={node.id} onError={onError} />}
      {node.params.slice(0, 1).map(param => <Parameter key={`${node.id}/${param.id}`} node={node} param={param} store={store} onError={onError} />)}
      <EventOpsField node={node} store={store} onError={onError} />
      <details><summary>상세 매개변수</summary>{node.params.slice(1).map(param => <Parameter key={`${node.id}/${param.id}`} node={node} param={param} store={store} onError={onError} />)}
        {node.kind === 'mapper' && !node.code && !node.js && !node.wek && <p>Curve: 선형 · 모의 고정값<br /><small>곡선 편집은 아직 미구현입니다.</small></p>}
        <div className="control-row">{(['x', 'y'] as const).map(axis => <label key={axis}>{axis.toUpperCase()} 좌표<input aria-label={`${axis.toUpperCase()} 좌표`} type="number" key={`${node.id}/${axis}/${project.layout.nodes[node.id]?.[axis]}`} defaultValue={project.layout.nodes[node.id]?.[axis]} onBlur={e => { if (Number(e.target.value) !== project.layout.nodes[node.id]?.[axis]) move(axis, e.target.value) }} /></label>)}</div></details>
      {!node.params.length && !node.code && <p>이 노드는 조절할 기본값이 없습니다.</p>}</>}
  </aside>
}
