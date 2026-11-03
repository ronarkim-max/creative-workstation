import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { ReactFlow, Handle, Position, Controls, type Node, type NodeProps, type Edge } from '@xyflow/react'
import { tdGraph, tdStructureStore, tdThumbStore, tdUpstream, tdViewStore, type TdOp } from '../loop/td-structure.ts'

type TdNode = Node<{ op: TdOp; isRoot: boolean }, 'tdop'>
function TdOpNode({ data, selected }: NodeProps<TdNode>) {
  useSyncExternalStore(tdThumbStore.subscribe, tdThumbStore.version)
  const thumb = data.op.family === 'TOP' ? tdThumbStore.get(data.op.path) : undefined
  const viewing = useSyncExternalStore(tdViewStore.subscribe, tdViewStore.get)
  return <div className={`module-node td-op family-${data.op.family} ${selected ? 'selected' : ''} ${(viewing ? viewing === data.op.path : data.isRoot) ? 'td-root' : ''}`}>
    <Handle type="target" position={Position.Left} /><small>{data.op.family} · {data.op.type}{(viewing ? viewing === data.op.path : data.isRoot) ? ' · 앱 화면' : ''}</small><strong>{data.op.name}</strong>
    {thumb && <img className="td-thumb" src={thumb} alt={`${data.op.name}가 지금 그리는 그림`} />}
    <small>{data.op.pars.filter((p) => p.mode === 'expression').length ? `식 ${data.op.pars.filter((p) => p.mode === 'expression').length}개 · ` : ''}바뀐 값 {data.op.pars.length}개</small>
    <Handle type="source" position={Position.Right} />
  </div>
}
const nodeTypes = { tdop: TdOpNode }

/** 결과 화면에 보이는 TD 그림을 실제로 만드는 TD 구조(읽기 전용). 우리 구조와 따로, 같은 자리에서 본다. */
export function TdStructureView() {
  const snap = useSyncExternalStore(tdStructureStore.subscribe, tdStructureStore.get)
  const container = useRef<HTMLDivElement>(null), [ready, setReady] = useState(false)
  const [selected, setSelected] = useState<string | null>(null)
  useEffect(() => {
    const el = container.current; if (!el) return
    const measure = () => { if (el.clientWidth > 0 && el.clientHeight > 0) setReady(true) }
    measure(); const observer = new ResizeObserver(measure); observer.observe(el)
    return () => observer.disconnect()
  }, [])
  const viewing = useSyncExternalStore(tdViewStore.subscribe, tdViewStore.get)
  const canView = !!window.creativeConnections?.tdView
  const graph = useMemo(() => (snap ? tdGraph(snap.structure) : null), [snap])
  const related = useMemo(() => (snap && selected ? tdUpstream(snap.structure, selected) : new Set<string>()), [snap, selected])
  if (!snap || !graph) return <section className="structure-view td-structure" aria-label="TouchDesigner 구조"><p className="muted">아직 TouchDesigner 구조를 받지 않았어요. TD에서 설치 스크립트를 실행하면 결과 화면 그림을 만드는 실제 구조가 여기 보여요.</p></section>
  const nodes: TdNode[] = graph.nodes.map((n) => ({ id: n.id, type: 'tdop', position: { x: n.x, y: n.y }, data: { op: n.op, isRoot: n.isRoot }, selected: n.id === selected, className: related.has(n.id) ? 'dependency-node' : '', draggable: false, width: 210 }))
  const edges: Edge[] = graph.edges.map((e) => ({ id: e.id, source: e.source, target: e.target, className: `${e.kind === 'ref' ? 'td-ref-edge' : ''} ${related.has(e.target) && related.has(e.source) ? 'dependency-edge' : ''}`, animated: e.kind === 'ref' }))
  const op = selected ? snap.structure.ops.find((o) => o.path === selected) : undefined
  return <section className="structure-view td-structure" aria-label="TouchDesigner 구조">
    <div className="td-structure-row">
    <div ref={container} className="structure-canvas" data-testid="td-structure-canvas" data-op-count={nodes.length}>
      {ready && <ReactFlow<TdNode> nodes={nodes} edges={edges} nodeTypes={nodeTypes} fitView minZoom={0.1} maxZoom={2.5} colorMode="dark" nodesDraggable={false} nodesConnectable={false} deleteKeyCode={null}
        onNodeClick={(_, n) => setSelected(n.id)} onPaneClick={() => setSelected(null)}><Controls showInteractive={false} /></ReactFlow>}
    </div>
    {op ? <div className="td-params" aria-label={`${op.name} 매개변수`}>
      <strong>{op.path}</strong> <small>{op.family} · {op.type} · 기본값에서 바뀐 것만</small>
      <table><tbody>{op.pars.map((p) => <tr key={p.name}><th scope="row" title={p.name}>{p.label}</th><td>{String(p.value)}</td><td>{p.mode === 'expression' ? <code>{p.expr}</code> : p.mode === 'constant' ? '' : p.mode}</td></tr>)}</tbody></table>
      {!op.pars.length && <p className="muted">기본값에서 바뀐 매개변수가 없어요.</p>}
      {op.family === 'TOP' && canView && (viewing === op.path || (op.path === snap.structure.root && !viewing)
        ? <p className="muted">{op.path === snap.structure.root ? '지금 결과 화면에 보이는 원래 결과예요.' : '지금 결과 화면에 이 단계가 보여요.'}</p>
        : <button onClick={() => tdViewStore.set(op.path === snap.structure.root ? null : op.path)}>{op.path === snap.structure.root ? '결과 화면을 원래 결과로' : '결과 화면에서 이 단계 보기'}</button>)}
      {viewing && viewing !== op.path && canView && <button onClick={() => tdViewStore.set(null)}>원래 결과로 돌아가기</button>}
      <p className="muted">여기서 TD 값을 바꾸는 기능은 아직 꺼져 있어요(사용자 승인 대기).</p>
    </div> : <div className="td-params muted">OP를 고르면 매개변수와 식, 그 OP를 만드는 구조가 보여요.</div>}
    </div>
    <p className="structure-report">TouchDesigner 실제 구조 · 읽기 전용 · OP {nodes.length}개 · 실선=연결, 움직이는 점선=식 안의 op() 참조 · 받은 시각 {new Date(snap.at).toLocaleTimeString()}</p>
  </section>
}

/** 구조 자리: 우리 구조와 TD 실제 구조를 같은 자리에서 바꿔 본다. TD 구조가 아직 없으면 탭도 없다. */
export function StructureArea({ ours }: { ours: ReactNode }) {
  const snap = useSyncExternalStore(tdStructureStore.subscribe, tdStructureStore.get)
  const [tab, setTab] = useState<'ours' | 'td'>('ours')
  if (!snap) return <>{ours}</>
  return <div className="structure-area">
    <nav className="structure-tabs" aria-label="구조 고르기">
      <button aria-pressed={tab === 'ours'} onClick={() => setTab('ours')}>우리 구조</button>
      <button aria-pressed={tab === 'td'} onClick={() => setTab('td')}>TouchDesigner 구조 · 읽기 전용</button>
    </nav>
    <div className="structure-area-body" hidden={tab !== 'ours'}>{ours}</div>
    {tab === 'td' && <div className="structure-area-body"><TdStructureView /></div>}
  </div>
}
