/**
 * ONE-GRAPH-UI(사용자 2026-11-22 19:46): "우리 구조랑 터치 디자이너 구조랑 맥스 … 블렌더 구조랑 다 따로따로 있는데 이걸 하나로 합칠 수 없나?
 * 따로따로 보는 기능도 있고 하나로 합치는 기능도 있으면 좋은데 … 내가 원하는 대로 노드끼리 연결을 바꾸면서".
 * 구조 탭의 "하나로" 보기: 한 캔버스에 프로그램마다 색 틀(우리 앱 · TouchDesigner · Max · Blender · Pd · Live), 프로그램 안 연결 + 프로그램 사이 연결(강조).
 * - 출력 단자 → 입력 단자로 끌어 잇기(끄는 동안 canConnect가 되는지·왜 안 되는지 알려 줌) · 선 끝을 끌어 옮기기 · 선 고르고 Delete(또는 끊기)로 끊기.
 * - 키보드 대안(CW-906): 단자 단추에 초점 → Enter 집기 → 다른 단자 Enter 잇기 · 선 목록에서 고르고 단자 Enter = 그 끝 옮기기 · Delete 끊기 · Esc.
 * - 모든 바꿈은 planOneEdit(B1 model) → 기존 작품 기록(store.dispatch transaction) → 실행 취소 한 칸. 못 바꾸는 선은 이유를 보여 줌.
 * 새 그래프 엔진을 만들지 않음: 구조 보기와 같은 @xyflow/react + .module-node 모양.
 */
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { ReactFlow, Handle, Position, Controls, Panel, BaseEdge, EdgeLabelRenderer, getBezierPath, applyNodeChanges, useConnection, type Node, type NodeProps, type Edge, type EdgeProps, type NodeChange, type Connection, ConnectionMode } from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import type { Project } from '../model/types.ts'
import type { DocumentStore } from '../model/history.ts'
import { structureStores } from '../loop/td-structure.ts'
import { transaction } from './editing.ts'
import { appId, buildOneGraph, canConnect, planOneEdit, type End as OneEnd, type OneEdit, type OneGraph, type OneGraphInput, type OneNode, type Program } from './one-graph-model.ts'
import { tdBackValues } from './td-back-run.ts'
import { streamHub } from './stream-hub.ts'
import { layoutOneGraph, NODE_W, nodeH, PROGRAM_NAME, type FrameBox, type KnownPos } from './one-graph-layout.ts'
import { handleOf, keyStep, KEY0, portOfHandle, retargetEdit, type KeyState } from './one-graph-interact.ts'
import { EdgePan } from './one-graph-autopan.tsx'
import './one-graph.css'

type Ctx = { g: OneGraph; input: OneGraphInput; key: KeyState; onPort: (end: OneEnd, dir: 'in' | 'out') => void }
type NodeData = { n: OneNode; ctx: Ctx; picked: string | null }
type FlowNode = Node<NodeData, 'one'> | Node<{ f: FrameBox }, 'oneframe'>
type EdgeData = { label: string; editable: boolean; why?: string; cross: boolean; cut: () => void }

/** 선 끝 단자의 실제 방향(보내기 노드처럼 입력 단자에서 바깥 프로그램으로 나가는 선도 있음 — 그 단자 손잡이에 붙인다) */
const dirOf = (g: OneGraph, e: OneEnd, d: 'in' | 'out') => g.nodes.find((n) => n.id === e.node)?.ports.find((p) => p.id === e.port)?.dir ?? d
/** 선 끝 글: 프로그램 · 이름(바깥 연산자는 경로도 — Max 'flonum'처럼 이름이 같은 상자가 많음) · 단자 */
const endText = (g: OneGraph, e: OneEnd) => {
  const n = g.nodes.find((x) => x.id === e.node)
  if (!n) return `${e.node} · ${e.port}`
  const name = !n.id.startsWith('app:') && n.path && !n.path.endsWith(`/${n.label}`) ? `${n.label} (${n.path})` : n.label
  return `${PROGRAM_NAME[n.program]} · ${name} · ${n.ports.find((p) => p.id === e.port)?.name ?? e.port}`
}

function OneNodeBox({ data, selected }: NodeProps<Node<NodeData, 'one'>>) {
  const { n, ctx, picked } = data, conn = useConnection()
  const from = conn.inProgress && conn.fromHandle ? { node: conn.fromHandle.nodeId, port: portOfHandle(conn.fromHandle.id), dir: conn.fromHandle.id?.startsWith('in:') ? 'in' : 'out' } : null
  const row = (p: OneNode['ports'][number]) => {
    const end = { node: n.id, port: p.id }, me = picked === `${n.id}/${p.id}`
    const fit = from && from.dir !== p.dir ? (from.dir === 'out' ? canConnect(ctx.g, { node: from.node, port: from.port }, end, ctx.input) : canConnect(ctx.g, end, { node: from.node, port: from.port }, ctx.input)) : null
    const pickFit = ctx.key.pick && ctx.key.pick.dir !== p.dir ? (ctx.key.pick.dir === 'out' ? canConnect(ctx.g, ctx.key.pick.end, end, ctx.input) : canConnect(ctx.g, end, ctx.key.pick.end, ctx.input)) : null
    const f = fit ?? pickFit
    return <div key={`${p.dir}${p.id}`} className={`one-row one-${p.dir}`} data-kind={p.kind} data-fit={f ? (f.ok ? 'yes' : 'no') : undefined} title={f && !f.ok ? f.why : `${p.name} · ${p.kind}`}>
      <Handle type={p.dir === 'in' ? 'target' : 'source'} position={p.dir === 'in' ? Position.Left : Position.Right} id={handleOf(p.dir, p.id)} />
      <button type="button" className="nodrag nopan one-port" aria-pressed={me} data-one-port={`${n.id}/${p.dir}/${p.id}`} aria-label={`${n.label} · ${p.name} ${p.dir === 'in' ? '입력' : '출력'}${f && !f.ok ? ` — ${f.why}` : ''}`}
        onClick={(ev) => { ev.stopPropagation(); ctx.onPort(end, p.dir) }}>{p.name}</button>
    </div>
  }
  return <div className={`module-node one-node${selected ? ' selected' : ''}`} data-program={n.program} data-one-node={n.id} style={{ width: NODE_W, height: nodeH(n) }}>
    <header className="one-head"><strong title={n.path}>{n.label}</strong><small>{n.type}{n.editable ? '' : ' · 읽기만'}</small></header>
    <div className="one-ports"><div>{n.ports.filter((p) => p.dir === 'in').map(row)}</div><div>{n.ports.filter((p) => p.dir === 'out').map(row)}</div></div>
  </div>
}
function FrameBoxView({ data }: NodeProps<Node<{ f: FrameBox }, 'oneframe'>>) {
  const { f } = data
  return <div className="one-frame" data-program={f.program} data-one-frame={f.program} style={{ width: f.w, height: f.h }}>
    <span>{PROGRAM_NAME[f.program]}{f.count ? ` · ${f.count}` : ''}</span>
    {f.missing && <p className="one-missing" data-testid="one-missing"><b>연결 안 됨</b><small>{f.missing}</small></p>}
  </div>
}
function OneEdgeView({ id, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, selected, data }: EdgeProps<Edge<EdgeData>>) {
  const [path, lx, ly] = getBezierPath({ sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition })
  return <g data-one-edge={id} data-cross={data?.cross ? 'true' : 'false'} data-editable={data?.editable ? 'true' : 'false'}><title>{data ? `${data.label}${data.editable ? '' : ` — 못 바꿈: ${data.why ?? ''}`}` : id}</title>
    <BaseEdge id={id} path={path} className={`one-wire${data?.cross ? ' one-cross' : ''}${data?.editable ? '' : ' one-ro'}${selected ? ' selected' : ''}`} />
    {data?.editable && selected && <EdgeLabelRenderer><button className="nodrag nopan gn-wire-cut" style={{ transform: `translate(-50%,-50%) translate(${lx}px,${ly}px)` }} aria-label={`끊기 ${data.label}`} title={`끊기 — ${data.label}`} onClick={data.cut}>×</button></EdgeLabelRenderer>}
  </g>
}
const nodeTypes = { one: OneNodeBox, oneframe: FrameBoxView }
const edgeTypes = { one: OneEdgeView }

/** 끄는 동안: 놓으려는 단자에 이을 수 있는지 · 왜 안 되는지 */
function ConnStatus({ g, input }: { g: OneGraph; input: OneGraphInput }) {
  const c = useConnection()
  if (!c.inProgress) return null
  const a = c.fromHandle, b = c.toHandle
  if (!a || !b) return <Panel position="top-center"><p className="one-status" role="status">놓을 입력 단자로 끌어 주세요</p></Panel>
  const [o, i] = a.id?.startsWith('in:') ? [b, a] : [a, b]
  const r = canConnect(g, { node: o.nodeId, port: portOfHandle(o.id) }, { node: i.nodeId, port: portOfHandle(i.id) }, input)
  return <Panel position="top-center"><p className="one-status" role="status" data-ok={r.ok ? (r.why ? 'warn' : 'true') : 'false'}>{r.ok ? `놓으면 이어져요${r.why ? ` — ${r.why}` : ''}` : `못 이어요 — ${r.why ?? ''}`}</p></Panel>
}

function useReady() { const [ok, setOk] = useState(false); useEffect(() => { setOk(typeof ResizeObserver !== 'undefined') }, []); return ok }

export function OneGraphView({ project, store, selectedId, onSelect, onError }: { project: Project; store: DocumentStore; selectedId?: string | null; onSelect?: (id: string) => void; onError?: (m: string) => void }) {
  const td = useSyncExternalStore(structureStores.td.subscribe, structureStores.td.get)
  const blender = useSyncExternalStore(structureStores.blender.subscribe, structureStores.blender.get)
  const max = useSyncExternalStore(structureStores.max.subscribe, structureStores.max.get)
  const ableton = useSyncExternalStore(structureStores.ableton.subscribe, structureStores.ableton.get)
  const backVer = useSyncExternalStore(tdBackValues.subscribe, tdBackValues.version)
  const streamOn = streamHub.get()?.on ?? false
  // ASSUMPTION(B2): 내장 Blender GN 그룹(blendGroups)·앱 안 Pd 구조(pdGraphs)는 아직 넘기지 않음 — Pd는 모델이 패치 글에서 추정, GN 안 노드는 "내장 Blender" 탭에서
  const input: OneGraphInput = useMemo(() => ({ project, td: td?.structure ?? null, blender: blender?.structure ?? null, max: max?.structure ?? null, live: ableton?.structure ?? null, tdBackNames: tdBackValues.names(), stream: { on: streamOn } }), [project, td, blender, max, ableton, backVer, streamOn]) // eslint-disable-line react-hooks/exhaustive-deps
  const g = useMemo(() => buildOneGraph(input), [input])
  // 아는 자리: 앱 노드 = 작품의 노드 자리 · 바깥 연산자 = 그 프로그램이 준 자리(y는 위로 증가 → 뒤집음)
  const known: KnownPos = useMemo(() => {
    const ext = new Map<string, { x: number; y: number }>()
    for (const [p, s] of [['td', input.td], ['max', input.max], ['blender', input.blender], ['live', input.live]] as const) for (const o of s?.ops ?? []) ext.set(`${p}:${o.path}`, { x: o.x, y: -o.y })
    return (n) => n.id.startsWith('app:') ? project.layout.nodes[n.path] : ext.get(n.id)
  }, [project, input])
  const lay = useMemo(() => layoutOneGraph(g, known), [g, known])
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [key, setKey] = useState<KeyState>(KEY0)
  const [local, setLocal] = useState<string | null>(null)
  const gRef = useRef(g); gRef.current = g
  const inRef = useRef(input); inRef.current = input
  const keyRef = useRef(key); keyRef.current = key
  const apply = (edit: OneEdit) => {
    const p = planOneEdit(gRef.current, edit, inRef.current)
    if (!p.ok) { setMsg({ ok: false, text: p.why }); return }
    const r = store.dispatch(transaction(p.ops, p.note))
    if (!r.ok) { setMsg({ ok: false, text: r.error.message }); onError?.(r.error.message); return }
    setMsg({ ok: true, text: `${p.note} — 실행 취소(Ctrl+Z)로 되돌려요` })
  }
  const step = (a: Parameters<typeof keyStep>[2]) => { const r = keyStep(gRef.current, keyRef.current, a); setKey(r.state); keyRef.current = r.state; if (r.edit) apply(r.edit); else if (a.type === 'port' && r.state.pick) setMsg({ ok: true, text: `집음: ${endText(gRef.current, r.state.pick.end)} — 이을 ${r.state.pick.dir === 'out' ? '입력' : '출력'} 단자를 Enter(Esc 놓기)` }) }
  const ctx: Ctx = useMemo(() => ({ g, input, key, onPort: (end, dir) => step({ type: 'port', end, dir }) }), [g, input, key]) // eslint-disable-line react-hooks/exhaustive-deps
  const picked = key.pick ? `${key.pick.end.node}/${key.pick.end.port}` : null
  const built: FlowNode[] = useMemo(() => [
    ...lay.frames.map((f): FlowNode => ({ id: `frame:${f.program}`, type: 'oneframe', position: { x: f.x, y: f.y }, data: { f }, draggable: false, selectable: false, focusable: false, zIndex: -1, style: { width: f.w, height: f.h } })),
    ...g.nodes.map((n): FlowNode => ({ id: n.id, type: 'one', position: lay.pos.get(n.id) ?? { x: 0, y: 0 }, data: { n, ctx, picked }, selected: (!!selectedId && n.id === appId(selectedId)) || n.id === local, ariaLabel: `${PROGRAM_NAME[n.program]} · ${n.label}` })),
  ], [lay, g, ctx, picked, selectedId, local])
  // 보기에서 끈 자리는 보기에만(작품·외부 파일의 자리는 그대로)
  const [rf, setRf] = useState<FlowNode[]>(built)
  useEffect(() => { setRf((prev) => { const old = new Map(prev.map((n) => [n.id, n])); return built.map((n) => { const o = old.get(n.id); return o && n.type === 'one' ? { ...n, position: o.position, ...(o.measured ? { measured: o.measured } : {}) } : n }) }) }, [built])
  const onNodesChange = (ch: NodeChange<FlowNode>[]) => setRf((ns) => applyNodeChanges(ch.filter((c) => c.type !== 'select' && c.type !== 'remove'), ns))
  const edges: Edge<EdgeData>[] = useMemo(() => g.edges.map((e) => ({ id: e.id, type: 'one', source: e.from.node, sourceHandle: handleOf(dirOf(g, e.from, 'out'), e.from.port), target: e.to.node, targetHandle: handleOf(dirOf(g, e.to, 'in'), e.to.port), reconnectable: e.editable, selected: key.edge === e.id, interactionWidth: 16,
    data: { label: `${endText(g, e.from)} → ${endText(g, e.to)}`, editable: e.editable, cross: e.program === 'cross', cut: () => apply({ type: 'disconnect', edge: e.id }), ...(e.why ? { why: e.why } : {}) } })), [g, key.edge]) // eslint-disable-line react-hooks/exhaustive-deps
  const endOf = (node: string, h: string | null | undefined) => ({ node, port: portOfHandle(h) })
  // 느슨한 잇기 방식(입력에서 끌어도 됨): 손잡이 id의 방향으로 출력 → 입력 순서를 맞춘다
  const ends = (c: { source: string; sourceHandle?: string | null; target: string; targetHandle?: string | null }) => { const a = endOf(c.source, c.sourceHandle), b = endOf(c.target, c.targetHandle); return c.sourceHandle?.startsWith('in:') ? { from: b, to: a } : { from: a, to: b } }
  const onConnect = (c: Connection) => apply({ type: 'connect', ...ends(c) })
  // VCV처럼 선 끝을 다른 단자에 꽂으면 옮김, 빈 곳에 놓으면 빠짐(구조 보기 EDGE-VCV와 같게) — 한 거래 = 실행 취소 한 칸
  const moved = useRef(true)
  const onReconnect = (old: Edge, c: Connection) => { moved.current = true; const x = ends(c), ed = retargetEdit(gRef.current, old.id, x.from, x.to); if (ed) apply(ed) }
  const onReconnectEnd = (_: unknown, e: Edge, _t: unknown, s: { toHandle?: unknown }) => { if (!moved.current && !s.toHandle) apply({ type: 'disconnect', edge: e.id }); moved.current = true }
  // 고른 선: Delete/Backspace = 끊기, Esc = 놓기(글 칸에서는 건드리지 않음)
  useEffect(() => {
    const h = (ev: KeyboardEvent) => {
      const t = ev.target as HTMLElement | null
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return
      if (ev.key === 'Escape' && (keyRef.current.pick || keyRef.current.edge)) { step({ type: 'escape' }); setMsg(null); return }
      if ((ev.key === 'Delete' || ev.key === 'Backspace') && keyRef.current.edge && !ev.ctrlKey && !ev.metaKey && !ev.altKey) { ev.preventDefault(); ev.stopPropagation(); step({ type: 'delete' }) }
    }
    window.addEventListener('keydown', h, true); return () => window.removeEventListener('keydown', h, true)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const ready = useReady()
  const sel = key.edge ? g.edges.find((e) => e.id === key.edge) : undefined
  const counts = (p: Program) => g.nodes.filter((n) => n.program === p).length
  return <section className="one-graph" aria-label="하나로 · 모든 프로그램 구조">
    <p className="one-bar" data-testid="one-bar">{lay.frames.map((f) => <span key={f.program} data-program={f.program}>{PROGRAM_NAME[f.program]} {f.missing ? '연결 안 됨' : counts(f.program)}</span>)}
      <span className="muted"> · 출력 → 입력으로 끌어 잇기 · 선 끝 끌어 옮기기 · 선 고르고 Delete · 키보드: 단자 Enter 두 번</span></p>
    <div className="structure-canvas one-canvas" data-testid="one-canvas">
      {ready && <ReactFlow<FlowNode, Edge<EdgeData>> nodes={rf} edges={edges} nodeTypes={nodeTypes} edgeTypes={edgeTypes} fitView minZoom={0.05} maxZoom={2.5} colorMode="dark" connectionMode={ConnectionMode.Loose} reconnectRadius={18} autoPanOnConnect={false} deleteKeyCode={null} onlyRenderVisibleElements={g.nodes.length > 150}
        isValidConnection={(c) => { const x = ends(c); return canConnect(gRef.current, x.from, x.to, inRef.current).ok }}
        onNodesChange={onNodesChange} onConnect={onConnect} onConnectEnd={(_, s) => { if (s.fromHandle && s.toHandle && !s.isValid) { const x = ends({ source: s.fromHandle.nodeId, sourceHandle: s.fromHandle.id, target: s.toHandle.nodeId, targetHandle: s.toHandle.id }), r = canConnect(gRef.current, x.from, x.to, inRef.current); if (!r.ok) setMsg({ ok: false, text: `못 이어요 — ${r.why ?? ''}` }) } }}
        onReconnectStart={() => { moved.current = false }} onReconnect={onReconnect} onReconnectEnd={onReconnectEnd}
        onNodeClick={(_, n) => { if (n.type !== 'one') return; step({ type: 'edge', edge: null }); setLocal(n.id); const on = (n.data as NodeData).n; if (on.id.startsWith('app:')) onSelect?.(on.path) }}
        onEdgeClick={(_, e) => { step({ type: 'edge', edge: e.id }); const d = e.data as EdgeData | undefined; setMsg(d ? { ok: d.editable, text: d.editable ? `고름: ${d.label} — Delete 끊기 · 끝을 끌어 옮기기` : `${d.label} — 못 바꿈: ${d.why ?? ''}` } : null) }}
        onPaneClick={() => { if (keyRef.current.edge) step({ type: 'edge', edge: null }) }}>
        <Controls showInteractive={false} /><ConnStatus g={g} input={input} /><EdgePan />
      </ReactFlow>}
    </div>
    {msg && <p className="one-msg" role="status" data-testid="one-msg" data-ok={msg.ok ? 'true' : 'false'}>{msg.text}</p>}
    <details className="connection-editor one-edges"><summary>선 목록 · 키보드로 고르기·끊기 ({g.edges.length})</summary>
      {sel && <p className="muted">고른 선: {endText(g, sel.from)} → {endText(g, sel.to)} — 단자 Enter = 그 끝 옮기기 · Delete 끊기 · Esc</p>}
      <ul className="edge-list">{g.edges.map((e) => <li key={e.id} data-one-edge-item={e.id} data-cross={e.program === 'cross' ? 'true' : 'false'}>
        <button aria-pressed={key.edge === e.id} onClick={() => step({ type: 'edge', edge: key.edge === e.id ? null : e.id })} title={e.editable ? e.via : `못 바꿈: ${e.why ?? ''}`}>{e.program === 'cross' ? '⇄ ' : ''}{endText(g, e.from)} → {endText(g, e.to)}</button>
        {e.editable ? <button aria-label={`끊기 ${endText(g, e.from)} → ${endText(g, e.to)}`} onClick={() => apply({ type: 'disconnect', edge: e.id })}>끊기</button> : <small className="muted">{e.why ?? '읽기만'}</small>}
      </li>)}</ul>
    </details>
  </section>
}
