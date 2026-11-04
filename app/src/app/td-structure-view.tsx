import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { ReactFlow, Handle, Position, Controls, type Node, type NodeProps, type Edge, type ReactFlowInstance } from '@xyflow/react'
import { tearExternal, type ExternalItem } from '../loop/external-fragment.ts'
import { branchFrom, editExternalValue, externalHistory } from './external-edits.ts'
import { RoutePanel } from './route-ui.tsx'
import type { TdPar } from '../loop/td-structure.ts'
import { MAX_MOMENTS, structureStores, structureTabRequest, tdGraph, tdThumbStore, tdUpstream, tdVersionsStore, tdViewStore, type StructureSource, type TdOp } from '../loop/td-structure.ts'

const SOURCE_TEXT: Record<StructureSource, { name: string; unit: string; refs: string; empty: string }> = {
  td: { name: 'TouchDesigner', unit: 'OP', refs: '식 안의 op() 참조', empty: 'TD에서 설치 스크립트를 실행하면 결과 화면 그림을 만드는 실제 구조가 여기 보여요.' },
  blender: { name: 'Blender', unit: '물체·모디파이어', refs: '드라이버가 읽는 물체', empty: 'Blender에서 blender_bridge.py를 실행하면 장면의 실제 구조(물체·부모·모디파이어 순서·드라이버)가 여기 보여요.' },
}

/** TD 값 한 줄: 일반 숫자·켜기/끄기는 바로 바꾸기(TD-WRITE, 바꾸기 전 값 기록 → 실행 취소), 식은 잠금, 글은 읽기만. */
function ParRow({ source, path, p, editable, onNote }: { source: StructureSource; path: string; p: TdPar; editable: boolean; onNote: (m: string) => void }) {
  const [draft, setDraft] = useState<string | null>(null)
  const commit = async (after: number | boolean) => {
    if (after === p.value) return
    const r = await editExternalValue(source, { path, par: p.name, label: p.label, before: p.value as number | boolean, after })
    const name = SOURCE_TEXT[source].name
    onNote(r === 'sent' ? `${p.label} → ${String(after)} 보냄 · ${name}가 받아들이면 곧 여기에 보여요(범위 밖·드라이버 값은 거절) · 실행 취소로 되돌리기` : `${name}가 연결돼 있지 않아요`)
  }
  const lockedExpr = p.mode === 'expression'
  const canEdit = editable && p.mode === 'constant' && (typeof p.value === 'number' || typeof p.value === 'boolean')
  return <tr data-mode={p.mode}>
    <th scope="row" title={p.name}>{p.label}</th>
    <td>{canEdit && typeof p.value === 'boolean'
      ? <input type="checkbox" aria-label={`${p.label} 값`} checked={p.value} onChange={(e) => { void commit(e.target.checked) }} />
      : canEdit && typeof p.value === 'number'
        ? <input type="number" step="any" aria-label={`${p.label} 값`} value={draft ?? String(p.value)} onChange={(e) => setDraft(e.target.value)}
            onBlur={() => { if (draft !== null) { const v = Number(draft); setDraft(null); if (draft.trim() !== '' && Number.isFinite(v)) void commit(v) } }}
            onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); if (e.key === 'Escape') setDraft(null) }} />
        : String(p.value)}</td>
    <td>{lockedExpr ? <span title={source === 'blender' ? '드라이버가 정하는 값은 덮어쓰지 않아요(원래 의도를 지키려고).' : '식은 덮어쓰지 않아요(원래 의도를 지키려고). 식 편집은 따로.'}><code>{p.expr}</code> 🔒</span> : p.mode === 'constant' ? '' : p.mode}</td>
  </tr>
}

/** 사건 타임라인의 표시: 외부 기록 종류 → 이름과 매체 색(디자인 시스템 v1: 색은 의미만). */
const EVENT_KIND = { set: { name: '값 바꿈', color: 'var(--m-control)' }, plug: { name: '꽂기', color: 'var(--m-image)' }, branch: { name: '복사본', color: 'var(--m-event)' } } as const

/**
 * 여기서부터 다시(A5, TD·Blender) + 사건 타임라인(레퍼런스 174418·174423): 받은 구조의 순간(옅은 눈금), 앱에서 한 외부 쓰기(매체 색 점),
 * 고른 순간(흰 점)을 같은 시간 축에. 고른 순간의 값으로 TD 복사본을 만들고, 복사본을 결과 화면에서 번갈아 비교한다.
 */
function TimeBar({ source }: { source: StructureSource }) {
  const snap = useSyncExternalStore(structureStores[source].subscribe, structureStores[source].get)
  const moments = structureStores[source].moments()
  const allVersions = useSyncExternalStore(tdVersionsStore.subscribe, tdVersionsStore.get)
  const versions = allVersions.filter((v) => v.source === source)
  const viewing = useSyncExternalStore(tdViewStore.subscribe, tdViewStore.get)
  useSyncExternalStore(externalHistory.subscribe, externalHistory.getVersion)
  const events = externalHistory.entries().filter((e) => e.source === source)
  const [index, setIndex] = useState<number | null>(null)
  const [note, setNote] = useState('')
  if (!snap || !moments.length) return null
  const last = moments.length - 1
  const i = index === null ? last : Math.min(index, last)
  const m = moments[i]!
  const t0 = moments[0]!.at, t1 = Math.max(snap.at, ...events.map((e) => e.at), t0 + 1)
  const x = (t: number) => `${(Math.min(1, Math.max(0, (t - t0) / (t1 - t0))) * 100).toFixed(3)}%`
  const ago = Math.max(0, Math.round((snap.at - m.at) / 1000))
  const canView = source === 'td' && !!window.creativeConnections?.tdView
  const pickAt = (clientX: number, el: HTMLElement) => {
    const r = el.getBoundingClientRect(), t = t0 + ((clientX - r.left) / Math.max(1, r.width)) * (t1 - t0)
    let best = 0
    for (let k = 1; k < moments.length; k++) if (Math.abs(moments[k]!.at - t) < Math.abs(moments[best]!.at - t)) best = k
    setIndex(best === last ? null : best)
  }
  const step = (to: number) => { const k = Math.max(0, Math.min(last, to)); setIndex(k === last ? null : k) }
  return <div className="td-time" aria-label={`${SOURCE_TEXT[source].name} 시간 기록`}>
    <div className="td-time-head">
      <span className="td-time-label">여기서부터 다시</span>
      <span className="td-time-value">{new Date(m.at).toLocaleTimeString()} <small>{i === last ? '지금' : `${ago}초 전`} · 기록 {moments.length}개(바뀔 때만, 최근 {MAX_MOMENTS}개)</small></span>
      <button onClick={() => { void branchFrom(m, source).then(setNote) }}>이 순간부터 다시 · 복사본으로</button>
    </div>
    <div className="td-track" role="slider" tabIndex={0} aria-label="기록된 순간" aria-valuemin={0} aria-valuemax={last} aria-valuenow={i}
      aria-valuetext={`${new Date(m.at).toLocaleTimeString()} · ${i === last ? '지금' : `${ago}초 전`}`}
      onPointerDown={(e) => { e.currentTarget.setPointerCapture?.(e.pointerId); pickAt(e.clientX, e.currentTarget) }}
      onPointerMove={(e) => { if (e.buttons & 1) pickAt(e.clientX, e.currentTarget) }}
      onKeyDown={(e) => {
        const map: Record<string, number> = { ArrowLeft: i - 1, ArrowDown: i - 1, ArrowRight: i + 1, ArrowUp: i + 1, Home: 0, End: last, PageDown: i - 10, PageUp: i + 10 }
        if (e.key in map) { e.preventDefault(); step(map[e.key]!) }
      }}>
      <span className="td-track-line" />
      {moments.map((mo) => <span key={mo.at} className="td-tick" style={{ left: x(mo.at) }} />)}
      {versions.map((v) => <span key={`v-${v.id}`} className="td-mark td-mark-version" title={`${new Date(v.momentAt).toLocaleTimeString()} 복사본`} style={{ left: x(v.momentAt), borderColor: EVENT_KIND.branch.color }} />)}
      {events.map((e, k) => <span key={`e-${k}-${e.at}`} className="td-mark" title={`${new Date(e.at).toLocaleTimeString()} ${EVENT_KIND[e.kind].name} · ${e.label}`} style={{ left: x(e.at), background: EVENT_KIND[e.kind].color }} />)}
      <span className="td-now" style={{ left: x(m.at) }} />
    </div>
    <div className="td-time-legend" aria-hidden="true">
      <span>{new Date(t0).toLocaleTimeString()}</span>
      {(['set', 'plug', 'branch'] as const).map((k) => <span key={k}><i style={{ background: EVENT_KIND[k].color }} />{EVENT_KIND[k].name}</span>)}
      <span>{new Date(t1).toLocaleTimeString()}</span>
    </div>
    {versions.length > 0 && <ul className="td-versions" aria-label={source === 'td' ? 'TD 복사본' : 'Blender 복사본'}>
      {versions.map((v) => <li key={v.id}>
        <span>{new Date(v.momentAt).toLocaleTimeString()} 복사본{source === 'blender' ? ' · Blender 화면에서 원래 오른쪽에 나란히' : ''}</span>
        {canView && (viewing === v.root
          ? <button aria-pressed="true" onClick={() => tdViewStore.set(null)}>원래 결과 보기</button>
          : <button onClick={() => tdViewStore.set(v.root)}>결과 화면에서 이 복사본 보기</button>)}
      </li>)}
    </ul>}
    {note && <p className="muted" aria-live="polite">{note}</p>}
  </div>
}

type TdNode = Node<{ op: TdOp; isRoot: boolean; source: StructureSource }, 'tdop'>
function TdOpNode({ data, selected }: NodeProps<TdNode>) {
  useSyncExternalStore(tdThumbStore.subscribe, tdThumbStore.version)
  const td = data.source === 'td'
  const thumb = td && data.op.family === 'TOP' ? tdThumbStore.get(data.op.path) : undefined
  const tdViewing = useSyncExternalStore(tdViewStore.subscribe, tdViewStore.get)
  const viewing = td ? tdViewing : null
  return <div className={`module-node td-op family-${data.op.family} ${selected ? 'selected' : ''} ${(viewing ? viewing === data.op.path : data.isRoot) ? 'td-root' : ''}`}>
    <Handle type="target" position={Position.Left} /><small className="td-op-kind">{data.op.family} · {data.op.type}{(viewing ? viewing === data.op.path : data.isRoot) ? ' · 앱 화면' : ''}</small><strong>{data.op.name}</strong>
    {thumb && <img className="td-thumb" src={thumb} alt={`${data.op.name}가 지금 그리는 그림`} />}
    <small className="td-op-count">{data.op.pars.filter((p) => p.mode === 'expression').length ? `식 ${data.op.pars.filter((p) => p.mode === 'expression').length}개 · ` : ''}바뀐 값 {data.op.pars.length}개</small>
    <Handle type="source" position={Position.Right} />
  </div>
}
const nodeTypes = { tdop: TdOpNode }

/**
 * 결과 화면에 보이는 그림을 실제로 만드는 외부 프로그램의 구조. 값은 바꿀 수 있고(바꾸기 전 값 기록 → 실행 취소),
 * 새로 만드는 것은 우리 COMP 안에만. 우리 구조와 따로, 같은 자리에서 본다.
 * TD: OP·연결·op() 참조, 단계별 그림·단계 보기. Blender: 물체·부모·모디파이어 순서·드라이버 참조.
 */
export function TdStructureView({ source = 'td', onTear }: { source?: StructureSource; onTear?: (item: ExternalItem) => string | null }) {
  const store = structureStores[source], text = SOURCE_TEXT[source]
  const snap = useSyncExternalStore(store.subscribe, store.get)
  const container = useRef<HTMLDivElement>(null), [ready, setReady] = useState(false)
  const flow = useRef<ReactFlowInstance<TdNode> | null>(null), userMoved = useRef(false)
  const [selected, setSelected] = useState<string | null>(null)
  const [include, setInclude] = useState<string[]>([])
  const [tearNote, setTearNote] = useState('')
  const [editNote, setEditNote] = useState('')
  const pick = (id: string | null) => { setSelected(id); setInclude([]); setTearNote(''); setEditNote('') }
  useEffect(() => {
    const el = container.current; if (!el) return
    // 패널 크기가 바뀌면(사람이 칸을 넓히거나 보기를 바꾸면) 구조를 다시 화면에 맞춘다. 직접 확대/이동한 뒤에는 그대로 둔다.
    const measure = () => { if (el.clientWidth > 0 && el.clientHeight > 0) { setReady(true); if (!userMoved.current) flow.current?.fitView({ padding: 0.08 }) } }
    measure(); const observer = new ResizeObserver(measure); observer.observe(el)
    return () => observer.disconnect()
  }, [])
  const tdViewing = useSyncExternalStore(tdViewStore.subscribe, tdViewStore.get)
  const viewing = source === 'td' ? tdViewing : null
  const canView = source === 'td' && !!window.creativeConnections?.tdView
  const graph = useMemo(() => (snap ? tdGraph(snap.structure) : null), [snap])
  const related = useMemo(() => (snap && selected ? tdUpstream(snap.structure, selected) : new Set<string>()), [snap, selected])
  if (!snap || !graph) return <section className="structure-view td-structure" aria-label={`${text.name} 구조`}><p className="muted">아직 {text.name} 구조를 받지 않았어요. {text.empty}</p></section>
  const nodes: TdNode[] = graph.nodes.map((n) => ({ id: n.id, type: 'tdop', position: { x: n.x, y: n.y }, data: { op: n.op, isRoot: n.isRoot, source }, selected: n.id === selected, className: related.has(n.id) ? 'dependency-node' : '', draggable: false, width: 210 }))
  const edges: Edge[] = graph.edges.map((e) => ({ id: e.id, source: e.source, target: e.target, className: `${e.kind === 'ref' ? 'td-ref-edge' : ''} ${related.has(e.target) && related.has(e.source) ? 'dependency-edge' : ''}`, animated: e.kind === 'ref' }))
  const op = selected ? snap.structure.ops.find((o) => o.path === selected) : undefined
  return <section className="structure-view td-structure" aria-label={`${text.name} 구조`}>
    <div className="td-structure-row">
    <div ref={container} className="structure-canvas" data-testid={`${source}-structure-canvas`} data-op-count={nodes.length}>
      {ready && <ReactFlow<TdNode> nodes={nodes} edges={edges} nodeTypes={nodeTypes} fitView minZoom={0.1} maxZoom={2.5} colorMode="dark" nodesDraggable={false} nodesConnectable={false} deleteKeyCode={null}
        onNodeClick={(_, n) => pick(n.id)} onPaneClick={() => pick(null)} onInit={(i) => { flow.current = i }} onMoveStart={(e) => { if (e) userMoved.current = true }}><Controls showInteractive={false} /></ReactFlow>}
    </div>
    {op ? <div className="td-params" aria-label={`${op.name} 매개변수`}>
      <strong>{op.path}</strong> <small>{op.family} · {op.type}{source === 'td' ? ' · 기본값에서 바뀐 것만 · 숫자·켜기/끄기는 바로 바꿀 수 있어요' : ' · 사용자 속성·모디파이어의 숫자·켜기/끄기는 바로 바꿀 수 있어요'}</small>
      <table><tbody>{op.pars.map((p) => <ParRow key={`${op.path}/${p.name}/${String(p.value)}`} source={source} path={op.path} p={p} editable={source === 'td' ? !!window.creativeConnections?.tdSet : !!window.creativeConnections?.blenderSet} onNote={setEditNote} />)}</tbody></table>
      {editNote && <p aria-live="polite" className="muted">{editNote}</p>}
      {!op.pars.length && <p className="muted">{source === 'td' ? '기본값에서 바뀐 매개변수가 없어요.' : '보여 줄 값이 없어요.'}</p>}
      {op.family === 'TOP' && canView && (viewing === op.path || (op.path === snap.structure.root && !viewing)
        ? <p className="muted">{op.path === snap.structure.root ? '지금 결과 화면에 보이는 원래 결과예요.' : '지금 결과 화면에 이 단계가 보여요.'}</p>
        : <button onClick={() => tdViewStore.set(op.path === snap.structure.root ? null : op.path)}>{op.path === snap.structure.root ? '결과 화면을 원래 결과로' : '결과 화면에서 이 단계 보기'}</button>)}
      {viewing && viewing !== op.path && canView && <button onClick={() => tdViewStore.set(null)}>원래 결과로 돌아가기</button>}
      {source === 'td' && op.family === 'CHOP' && window.creativeConnections?.tdWatch && window.creativeConnections?.blenderSet && <RoutePanel key={op.path} op={op} />}
      {onTear && <details className="td-tear" open>
        <summary>뜯기 · 이 단계를 라이브러리로</summary>
        {[...related].filter((p) => p !== op.path).length > 0 && <p className="muted">함께 넣을 위쪽 단계(고르지 않으면 이 단계만, 바깥과 이어지던 자리는 기억해요):</p>}
        {[...related].filter((p) => p !== op.path).map((p) => {
          const o = snap.structure.ops.find((x) => x.path === p)
          return <label key={p} className="check"><input type="checkbox" checked={include.includes(p)} onChange={(e) => setInclude((list) => e.target.checked ? [...list, p] : list.filter((x) => x !== p))} />{o?.name ?? p} <small>{o?.type}</small></label>
        })}
        <button onClick={() => {
          try {
            const item = tearExternal(snap.structure, source, op.path, include, { id: `ext-${crypto.randomUUID()}`, now: Date.now(), thumb: source === 'td' ? tdThumbStore.dataUrl(op.path) : undefined })
            const error = onTear(item)
            setTearNote(error ?? `뜯었어요 · ${item.name} · 단계 ${item.ops.length}개 · 바깥 연결 ${item.sockets.length}곳`)
          } catch (e) { setTearNote(e instanceof Error ? e.message : '뜯지 못했어요') }
        }}>라이브러리로 뜯기</button>
        {tearNote && <p aria-live="polite" className="muted">{tearNote}</p>}
      </details>}
    </div> : <div className="td-params muted">{text.unit}를 고르면 값과 식, 그것을 만드는 구조가 보여요.</div>}
    </div>
    {(source === 'td' ? window.creativeConnections?.tdBranch : window.creativeConnections?.blenderBranch) && <TimeBar source={source} />}
    <p className="structure-report">{text.name} 실제 구조 · 값만 바꿈(식·드라이버는 잠금, 새로 만드는 건 우리 것 안에만) · {text.unit} {nodes.length}개 · 실선=연결, 움직이는 점선={text.refs} · 받은 시각 {new Date(snap.at).toLocaleTimeString()}</p>
  </section>
}

/** 구조 자리: 우리 구조와 외부 프로그램의 실제 구조를 같은 자리에서 바꿔 본다. 받은 구조가 없으면 탭도 없다. */
export function StructureArea({ ours, onTear }: { ours: ReactNode; onTear?: (item: ExternalItem) => string | null }) {
  const td = useSyncExternalStore(structureStores.td.subscribe, structureStores.td.get)
  const blender = useSyncExternalStore(structureStores.blender.subscribe, structureStores.blender.get)
  const [tab, setTab] = useState<'ours' | StructureSource>('ours')
  // 결과 화면의 "이 화면을 만드는 실제 구조 보기" 요청이 오면 그 탭으로
  const request = useSyncExternalStore(structureTabRequest.subscribe, structureTabRequest.get)
  const [seen, setSeen] = useState(0)
  if (request && request.n !== seen) { setSeen(request.n); setTab(request.source) }
  if (!td && !blender) return <>{ours}</>
  return <div className="structure-area">
    <nav className="structure-tabs" aria-label="구조 고르기">
      <button aria-pressed={tab === 'ours'} onClick={() => setTab('ours')}>우리 구조</button>
      {td && <button aria-pressed={tab === 'td'} onClick={() => setTab('td')}>TouchDesigner 실제 구조</button>}
      {blender && <button aria-pressed={tab === 'blender'} onClick={() => setTab('blender')}>Blender 실제 구조</button>}
    </nav>
    <div className="structure-area-body" hidden={tab !== 'ours'}>{ours}</div>
    {tab !== 'ours' && <div className="structure-area-body"><TdStructureView key={tab} source={tab} onTear={onTear} /></div>}
  </div>
}
