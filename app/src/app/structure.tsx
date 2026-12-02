import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { layerLabel, wantsLayer } from './image-layers-logic.ts'
import { edgeUnitNote } from '../model/units.ts'
import { loadViewports, saveViewports } from './viewport-memory.ts'
import { ReactFlow, Handle, Position, Controls, useConnection, type Node, type NodeProps, type NodeChange, type Connection, type ReactFlowInstance } from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { heldCount, laneFocus } from './world-lane-touch.ts'
import type { GraphNode, Project } from '../model/types.ts'
import type { DocumentStore } from '../model/history.ts'
import { analyzeExecution } from '../model/execution.ts'
import { BLOCK_REASON_TEXT, delayFixOps } from '../model/fixes.ts'
import { coverageOf, upstream } from './view.ts'
import { supportLine, type Executor } from '../loop/plan.ts'
import { planOf } from './plan-memo.ts'
import { transaction } from './editing.ts'
import { mediumOf } from './medium.ts'
import { watchPaneRefit } from './pane-refit'
import { ContextMenu } from './context-menu.tsx'
import { learnOps, midiInputs } from '../loop/midi-input.ts'
import { midiDevice } from './midi-device.ts'
import { micConnectOps, micInputs, MIC_PARS, type MicPar } from '../loop/mic-input.ts'
/** FX-17(E-07): 노드가 이보다 많은 큰 작품은 화면 밖 노드·선을 그리지 않음(React Flow onlyRenderVisibleElements) — 작품·연결·고르기는 그대로,
 * 화면에 들어오면 그림. 1000노드 끌기 20걸음 스크립트 시간 14 s → 3.5 s(12-02 VM · CDP ScriptDuration). 작은 작품은 예전처럼 모두 DOM에(시험·접근성 그대로) */
const BIG_GRAPH = 400
import { micDevice } from './mic-device.ts'
type PortLookup = (nodeId: string, portId: string) => GraphNode['ports'][number] | undefined
type ModuleNode = Node<{ module: GraphNode; coverage?: 'fixed' | 'wired'; executors: readonly Executor[]; connected: ReadonlySet<string>; lookup: PortLookup; onPortMenu?: (nodeId: string, portId: string, x: number, y: number) => void; /** WORLD-TIME-4: 타임라인이 잡은 값 수 */ timed: number }, 'module'>
/** 디자인 시스템의 매체 색: 노드 종류 → 매체. */
/** 노드 머리 글: 무엇이 실제로 이 노드를 실행하는가(MOCK을 실제처럼, 실제를 MOCK처럼 보이지 않게) */
// CW-208: 한 줄은 plan(GUI·CLI 공통)에서 — loop/plan.ts supportLine
/**
 * PD-11 노드 카드: 머리줄(종류 점 + 이름, 아래 실행 줄) · 단자 = 매체 색 고리(이어지면 채움) ·
 * 선을 끄는 동안 같은 종류의 반대 방향 단자만 밝게(나머지는 흐리게 + 이유 툴팁 — 이을 수는 있지만 구조 판정에서 막힘).
 * 단자 손잡이는 그 줄 안에 있어 줄 높이가 바뀌어도 선이 단자에 붙는다(React Flow가 손잡이 자리를 DOM에서 잰다).
 */
function Module({ id, data, selected }: NodeProps<ModuleNode>) {
  const off = data.coverage === undefined
  const connection = useConnection()
  const from = connection.inProgress ? connection.fromHandle : null
  const fromPort = from ? data.lookup(from.nodeId, from.id ?? '') : undefined
  return <div className={`module-node ${selected ? 'selected' : ''}`} data-medium={mediumOf(data.module)} data-coverage={data.coverage ?? 'none'} data-connecting={from ? 'true' : undefined}>
    <div className="module-head"><span className="kind-dot" aria-hidden="true" /><strong>{data.module.label}</strong>{!!data.timed && <button type="button" className="lane-mark nodrag" data-testid="lane-mark" aria-label={`${data.module.label}: 타임라인이 값 ${data.timed}개를 움직임 — 그 레인으로 가기`} title="월드 타임라인의 값 레인이 이 노드의 값을 시간에 따라 움직여요 — 누르면 그 레인으로" onClick={(e) => { e.stopPropagation(); laneFocus.go(id) }}>⏱{data.timed > 1 ? ` ${data.timed}` : ''}</button>}</div>
    <small className="module-support" title={supportLine(data.module, data.executors)}>{supportLine(data.module, data.executors)}</small>
    {off && <small className="coverage-badge" title="지금 결과 화면과 실제 소리는 이 노드를 읽지 않아요. 구조에는 그대로 남아 편집·저장할 수 있어요.">결과에 아직 반영 안 됨</small>}
    <div className="module-ports">{data.module.ports.map((p) => {
      const fit = fromPort && !(from!.nodeId === id && from!.id === p.id) ? (fromPort.direction !== p.direction && fromPort.domain === p.domain ? 'yes' : 'no') : undefined
      return <div key={p.id} className="port-row" data-domain={p.domain} data-dir={p.direction} data-fit={fit} onContextMenu={p.direction === 'in' && p.domain === 'control' && data.onPortMenu ? (e) => { e.preventDefault(); e.stopPropagation(); data.onPortMenu!(id, p.id, e.clientX, e.clientY) } : undefined} title={fit === 'no' ? (fromPort!.direction === p.direction ? '같은 방향 단자끼리는 이을 수 없어요' : `종류가 달라요(${fromPort!.domain} → ${p.domain}) — 이으면 구조 판정에서 막혀요`) : undefined}>
        <Handle id={p.id} type={p.direction === 'in' ? 'target' : 'source'} position={p.direction === 'in' ? Position.Left : Position.Right} className={`port-handle${data.connected.has(p.id) ? ' is-connected' : ''}`} />
        <span>{p.label}</span><small title={p.direction === 'in' && p.combine ? `여러 연결을 받아 ${p.combine === 'audio-sum' ? '소리를 같은 세기 합으로 섞어요(각 1/√n)' : p.combine === 'control-sum' ? '값을 더해요' : '사건을 시간 순서로 합쳐요'}` : undefined}>{p.domain}{p.direction === 'in' && p.combine ? ` · ${p.combine === 'audio-sum' ? '섞기' : p.combine === 'control-sum' ? '더하기' : '합치기'}` : ''}</small></div>
    })}</div>
  </div>
}
const nodeTypes = { module: Module }
interface Props { project: Project; store: DocumentStore; selectedId: string | null; selectedIds?: readonly string[]; onSelect: (id: string) => void; onError: (message: string) => void
  /** VIEW-POS-01(Issue #45 · 사용자 2026-11-08 "바꿔야지"): 어느 보기에서 쓰나 — 보기마다 마지막 화면 위치·확대를 따로 기억 */
  viewKey?: string }
/** 보기 이름 → 그 보기에서 마지막으로 본 화면. CW-904: 처음엔 이 컴퓨터에 기억해 둔 그 작품의 화면에서 시작(앱을 다시 열어도 그대로 — viewport-memory.ts). */
const savedViewports = new WeakMap<DocumentStore, Map<string, { x: number; y: number; zoom: number }>>()
export const viewportsOf = (store: DocumentStore) => { let m = savedViewports.get(store); if (!m) { m = loadViewports(store.getCommittedState().document.id); savedViewports.set(store, m) } return m }
const keepViewport = (store: DocumentStore, key: string, vp: { x: number; y: number; zoom: number }) => { const m = viewportsOf(store); m.set(key, vp); saveViewports(store.getCommittedState().document.id, m) }
/** EDGE-LIST-TEXT(real-app 2026-11-07): 연결 목록이 "edge-sensor-mapper"·"edge-<긴 무작위 id>" 같은 내부 id만 보여 줬다 → 사람이 읽는 이름으로. */
function edgeText(project: Project, id: string): string {
  const e = project.composition.edges[id]
  if (!e) return id
  const end = (nodeId: string, portId: string) => { const n = project.composition.nodes[nodeId]; return `${n?.label ?? nodeId} · ${n?.ports.find((p) => p.id === portId)?.label ?? portId}` }
  return `${end(e.source.nodeId, e.source.portId)} → ${end(e.target.nodeId, e.target.portId)}`
}
export function StructureView({ project, store, selectedId, selectedIds, onSelect, onError, viewKey = 'structure' }: Props) {
  const container = useRef<HTMLDivElement>(null), [ready, setReady] = useState(false), userMoved = useRef(false)
  useEffect(() => {
    const el = container.current; if (!el) return
    // PANE-REFIT(real-app 2026-11-07): 구조 ↔ 나란히로 칸이 바뀌면 아래 줄이 잘려 남았다. React Flow가 새 크기를 잰 뒤(두 프레임) 다시 맞춘다. 사람이 직접 확대·이동한 뒤에는 그대로 둔다.
    return watchPaneRefit(el, () => setReady(true), () => { if (!userMoved.current) void flow.current?.fitView({ padding: 0.1 }) })
  }, [])
  const [replace, setReplace] = useState(false), [from, setFrom] = useState(''), [to, setTo] = useState('')
  // 선 하나를 눌러 고르고 Backspace/Delete로 끊기(사용자 2026-11-06). 끊기는 연결 편집의 "연결 끊기"와 같은 명령(edge.disconnect) → 실행 취소 가능.
  const [selectedEdge, setSelectedEdge] = useState<string | null>(null)
  useEffect(() => {
    if (!selectedEdge) return
    const handler = (e: KeyboardEvent) => {
      if (e.key !== 'Backspace' && e.key !== 'Delete') return
      const t = e.target as HTMLElement | null
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return // 글자를 지우는 중이면 건드리지 않음
      if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return
      e.preventDefault(); e.stopPropagation() // 앞에 골라 둔 노드가 같이 지워지지 않게(App의 Delete 처리보다 먼저)
      const id = selectedEdge; setSelectedEdge(null)
      const r = store.dispatch(transaction([{ type: 'edge.disconnect', args: { edgeId: id } }], '연결 끊기'))
      if (!r.ok) onError(r.error.message)
    }
    window.addEventListener('keydown', handler, true); return () => window.removeEventListener('keydown', handler, true)
  }, [selectedEdge, store, onError])
  // 다른 작품을 열면(새 작품 기록 = 새 store) 새 구조 전체가 보이게 다시 맞춤(전에는 처음 그린 작품 기준이라 새로 연 작품의 노드가 화면 밖에 있을 수 있었음)
  const flow = useRef<ReactFlowInstance<ModuleNode> | null>(null)
  useEffect(() => { const f = flow.current; if (f) window.requestAnimationFrame(() => { const want = viewportsOf(store).get(shownKey.current); if (want) { userMoved.current = true; void f.setViewport(want) } else void f.fitView({ padding: 0.1 }) }) }, [store])
  // VIEW-POS-01: 보기를 바꾸면 그 보기에서 마지막으로 본 위치·확대로(처음 가는 보기면 지금 화면 그대로 시작). 사람이 옮긴 화면은 그 보기 것으로 저장.
  const shownKey = useRef(viewKey)
  // CW-904: 기억해 둔 화면이 있으면 맞춤(fitView) 대신 그 화면에서 시작 · 단추로 확대한 것도 남김(zoomed) — 프로그램이 맞춘 화면은 남기지 않음
  // (ReactFlow는 칸 크기가 정해진 뒤에야 뜬다 — 그때의 작품·보기로 봐야 해서 그릴 때마다 읽는다: 시작 화면에서 작품을 고르면 store가 바뀜)
  const remembered = viewportsOf(store).get(viewKey), zoomed = useRef(false)
  useEffect(() => {
    const f = flow.current; if (!f) { shownKey.current = viewKey; return }
    const saved = viewportsOf(store)
    if (shownKey.current !== viewKey) keepViewport(store, shownKey.current, f.getViewport())
    shownKey.current = viewKey
    const want = saved.get(viewKey)
    userMoved.current = !!want // 처음 가는 보기는 그 칸 크기에 맞춰 다시 맞춤(PANE-REFIT), 다녀온 보기는 그때 화면 그대로
    if (want) window.requestAnimationFrame(() => { void f.setViewport(want) })
  }, [viewKey, store])
  // CW-904: 앱을 닫거나 새로 고칠 때 지금 화면을 한 번 더 남긴다(옮긴 직후에 닫아도 — 옮김 끝 알림은 한 박자 늦게 옴)
  useEffect(() => {
    const save = () => { const f = flow.current; if (f && userMoved.current) keepViewport(store, shownKey.current, f.getViewport()) }
    window.addEventListener('pagehide', save); return () => window.removeEventListener('pagehide', save)
  }, [store])
  // NODE-REVEAL(real-app 2026-11-07): 고른 노드가 화면 밖이면(새로 추가한 노드, 작품 목록에서 고른 노드) 그 노드로 옮겨 보여 준다 — 확대는 그대로.
  useEffect(() => {
    if (!selectedId) return
    const id = window.setTimeout(() => {
      const f = flow.current, el = container.current, n = f?.getNode(selectedId)
      if (!f || !el || !n) return
      const { x, y, zoom } = f.getViewport(), w = n.measured?.width ?? 210, h = n.measured?.height ?? 100
      const left = n.position.x * zoom + x, top = n.position.y * zoom + y
      if (left >= 0 && top >= 0 && left + w * zoom <= el.clientWidth && top + h * zoom <= el.clientHeight) return
      void f.setCenter(n.position.x + w / 2, n.position.y + h / 2, { zoom, duration: 200 })
    }, 60)
    return () => window.clearTimeout(id)
  }, [selectedId])
  // PERF-GRAPH-01: 노드를 끄는 한 걸음은 배치(layout)만 바꾼다 — 구조에서 나오는 것(판정·실행 계획·위쪽 따라가기)은 배치 밖이 바뀔 때만 다시 계산.
  // 전에는 걸음마다 plan을 두 번(결과 반영 표시 + 실행 줄) 돌려 1000노드 작품에서 한 걸음이 수 초였다(측정 표: CURRENT_STATE PERF-GRAPH-01).
  const { composition: comp, pictures, timing, music, timeline, external } = project
  const related = useMemo(() => { const u = upstream(project, selectedId ?? ''); return { nodeIds: new Set(u.nodeIds), edgeIds: new Set(u.edgeIds) } }, [comp, selectedId]) // eslint-disable-line react-hooks/exhaustive-deps
  const report = useMemo(() => analyzeExecution(comp), [comp])
  const planNow = useMemo(() => planOf(project), [comp, pictures, timing, music, timeline, external]) // eslint-disable-line react-hooks/exhaustive-deps
  const coverage = useMemo(() => coverageOf(planNow), [planNow])
  const executorsOf = useMemo(() => new Map(planNow.nodes.map((n) => [n.id, n.executors])), [planNow])
  // 라이브러리가 잰 노드 크기를 기억해 다음에 노드 목록을 새로 만들 때 되돌려 준다(onNodesChange의 'dimensions').
  // 안 그러면 끌 때마다 크기가 지워져 느린 컴퓨터에서 "drag a node that is not initialized"(error015)가 빨간 띠로 뜬다(real-app 3.2).
  const [measured, setMeasured] = useState<Record<string, { width: number; height: number }>>({})
  const onNodesChange = (changes: NodeChange<ModuleNode>[]) => {
    const next: Record<string, { width: number; height: number } | null> = {}
    for (const c of changes) {
      if (c.type === 'dimensions' && c.dimensions) next[c.id] = { width: c.dimensions.width, height: c.dimensions.height }
      else if (c.type === 'remove') next[c.id] = null
    }
    const keys = Object.keys(next)
    if (!keys.length) return
    setMeasured((prev) => {
      let changed = false; const out = { ...prev }
      for (const k of keys) {
        const v = next[k] ?? null
        if (v === null) { if (k in out) { delete out[k]; changed = true } }
        else if (out[k]?.width !== v.width || out[k]?.height !== v.height) { out[k] = v; changed = true }
      }
      return changed ? out : prev
    })
  }
  // PD-11: 이어진 단자(고리를 채워 보임) · 선 끄는 중 맞는 단자 찾기
  const connectedPorts = useMemo(() => {
    const m = new Map<string, Set<string>>(), add = (n: string, p: string) => { let s = m.get(n); if (!s) { s = new Set(); m.set(n, s) } s.add(p) }
    for (const id of project.composition.edgeOrder) { const e = project.composition.edges[id]; if (e) { add(e.source.nodeId, e.source.portId); add(e.target.nodeId, e.target.portId) } }
    return m
  }, [comp])
  // PD-12 GAP-025: 조절 입력 우클릭 → "MIDI 노브로 움직이기"(다음에 돌린 CC 하나가 이 입력에 이어짐 · 노드 더하기 + 잇기 = 실행 취소 한 칸)
  const [portMenu, setPortMenu] = useState<{ nodeId: string; portId: string; x: number; y: number } | null>(null)
  const [learning, setLearning] = useState<{ label: string; cancel: () => void } | null>(null)
  const onPortMenu = useMemo(() => (nodeId: string, portId: string, x: number, y: number) => setPortMenu({ nodeId, portId, x, y }), [])
  const projectRef = useRef(project); projectRef.current = project
  useEffect(() => { if (!learning) return; const k = (e: KeyboardEvent) => { if (e.key === 'Escape') { learning.cancel(); setLearning(null) } }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k) }, [learning])
  useEffect(() => () => { learning?.cancel() }, [learning])
  const startLearn = (nodeId: string, portId: string) => {
    const n = project.composition.nodes[nodeId], port = n?.ports.find((q) => q.id === portId)
    if (!n || !port) return
    const label = `${n.label} · ${port.label}`
    const cancel = midiInputs.learn((m) => {
      setLearning(null)
      const p = projectRef.current, at = p.layout.nodes[nodeId] ?? { x: 0, y: 0 }
      const id = `node-midi-${m.channel}-${m.cc}-${Date.now().toString(36)}`
      const ops = learnOps(p, m, { nodeId, portId }, id, { x: at.x - 260, y: at.y })
      if (!ops.length) { onError(`이미 이어져 있어요: CC${m.cc} → ${label}`); return }
      const r = store.dispatch(transaction(ops, `MIDI 배우기: CC${m.cc} → ${label}`))
      if (!r.ok) onError(r.error.message)
    })
    setLearning({ label, cancel })
  }
  const lookup = useMemo<PortLookup>(() => (nodeId, portId) => comp.nodes[nodeId]?.ports.find((p) => p.id === portId), [comp])
  const none = useMemo(() => new Set<string>(), [])
  // PERF-GRAPH-01: 바뀌지 않은 노드는 같은 객체를 그대로 넘긴다(React Flow가 그 노드를 다시 그리지 않음) — 끄는 동안 다시 그려지는 것은 끄는 노드 하나
  const nodeCache = useRef(new Map<string, { key: readonly unknown[]; node: ModuleNode }>())
  const nodes: ModuleNode[] = useMemo(() => {
    const prev = nodeCache.current, next = new Map<string, { key: readonly unknown[]; node: ModuleNode }>(), sel = new Set(selectedIds ?? [])
    const out = comp.nodeOrder.flatMap(id => {
      const module = comp.nodes[id], position = project.layout.nodes[id]
      if (!module || !position) return []
      const key = [module, position, coverage.get(id), executorsOf.get(id), connectedPorts.get(id), lookup, onPortMenu, heldCount(project, id), id === selectedId || sel.has(id), related.nodeIds.has(id), measured[id]] as const
      const old = prev.get(id)
      if (old && old.key.length === key.length && old.key.every((v, i) => v === key[i])) { next.set(id, old); return [old.node] }
      const node: ModuleNode = { id, ariaLabel: `${module.label} · ${id}`, type: 'module' as const, position, data: { module, coverage: key[2], executors: key[3] ?? [], connected: key[4] ?? none, lookup, onPortMenu, timed: key[7] }, selected: key[8], className: key[9] ? 'dependency-node' : '', width: 210, ...(measured[id] ? { measured: measured[id] } : {}) }
      next.set(id, { key, node }); return [node]
    })
    nodeCache.current = next
    return out
  }, [comp, project.layout, timeline, coverage, executorsOf, connectedPorts, lookup, onPortMenu, selectedId, selectedIds, related, measured, none]) // eslint-disable-line react-hooks/exhaustive-deps
  const edges = useMemo(() => comp.edgeOrder.flatMap(id => {
    const e = comp.edges[id]
    // EDGE-VCV 선 색: 보내는 쪽 단자의 종류(소리·그림·값·사건)를 선에도 — 단자 글자와 같은 색(VCV처럼 선만 보고도 무엇이 흐르는지)
    const domain = e ? comp.nodes[e.source.nodeId]?.ports.find((p) => p.id === e.source.portId)?.domain : undefined
    return e ? [{ id, source: e.source.nodeId, target: e.target.nodeId, sourceHandle: e.source.portId, targetHandle: e.target.portId, className: `${related.edgeIds.has(id) ? 'dependency-edge' : ''} ${domain ? `edge-domain-${domain}` : ''}`.trim(), interactionWidth: 32, selected: id === selectedEdge, ...(layerLabel(project, id) ? { label: layerLabel(project, id) } : {}) }] : []
  }), [comp, related, selectedEdge]) // eslint-disable-line react-hooks/exhaustive-deps
  const dispatch = (ops: Parameters<typeof transaction>[0], label: string) => { const r = store.dispatch(transaction(ops, label)); if (!r.ok) onError(r.error.message) }
  const dispatchRef = useRef(dispatch); dispatchRef.current = dispatch
  const connect = (c: Connection) => {
    if (!c.sourceHandle || !c.targetHandle) return
    const layer = !replace && wantsLayer(project, c.source, c.target, c.targetHandle) // IMAGE-LAYERS-01: 식 그림 위에 식 그림 = 레이어로 더함(교체를 켜면 바꿔 끼움)
    dispatch([{ type: 'edge.connect', args: { edge: { id: `edge-${crypto.randomUUID()}`, source: { nodeId: c.source, portId: c.sourceHandle }, target: { nodeId: c.target, portId: c.targetHandle } }, ...(layer ? { layer } : { replace }) } }], layer ? '그림 레이어 더하기' : '연결 변경')
  }
  // EDGE-VCV(사용자 2026-11-06 "VCV에서 선 연결하는 방식을 훔쳐오자"): VCV Rack처럼 꽂힌 선의 끝(플러그)을 집어
  // 다른 입력에 꽂으면 옮겨지고, 빈 곳에 놓으면 빠진다. 옮기기는 한 거래(끊기+잇기) → 실행 취소 한 번.
  // 옮겨 꽂는 곳이 이미 찬 단일 입력이면 교체(끌어다 꽂은 것이 사람의 뜻 — VCV도 꽂은 자리를 차지). 차용 기록: BORROWING_LEDGER.
  const reconnected = useRef(true)
  // VCV처럼 Ctrl(⌘)을 누른 채 선 끝을 끌면 옮기지 않고 복제: 원래 선은 그대로 두고 같은 곳에서 새 선을 하나 더(빈 곳에 놓으면 아무 일 없음).
  const cloning = useRef(false)
  const reconnect = (old: { id: string }, c: Connection) => {
    reconnected.current = true
    if (!c.sourceHandle || !c.targetHandle) return
    const fresh = { type: 'edge.connect' as const, args: { edge: { id: `edge-${crypto.randomUUID()}`, source: { nodeId: c.source, portId: c.sourceHandle }, target: { nodeId: c.target, portId: c.targetHandle } }, replace: true } }
    if (cloning.current) { dispatch([fresh], '선 복제(Ctrl+끌기)'); return }
    dispatch([{ type: 'edge.disconnect', args: { edgeId: old.id } }, fresh], '선 옮기기')
  }
  const reconnectEnd = (edge: { id: string }, onHandle: boolean) => {
    // 빈 곳에 놓았을 때만 뺀다(입력 위에 놓았는데 옮겨지지 않았으면 선은 그대로 — 옮기려던 뜻이 사라지지 않게).
    if (!reconnected.current && !onHandle && !cloning.current) dispatch([{ type: 'edge.disconnect', args: { edgeId: edge.id } }], '연결 끊기(선을 빈 곳에 놓음)')
    reconnected.current = true; cloning.current = false
  }
  // MIC-INPUT-01: 마이크 값(세기·음높이)을 그 조절 입력에 잇기 — 노드 더하기 + 잇기 = 실행 취소 한 칸. 마이크는 사람이 켤 때만 켜진다
  const micOn = useSyncExternalStore(micDevice.subscribe, () => micDevice.on)
  useSyncExternalStore(micInputs.subscribe, () => `${micInputs.rawOf('level')?.value.toFixed(2) ?? ''}/${micInputs.rawOf('pitch')?.value.toFixed(0) ?? ''}`)
  const micToggle = () => { if (micDevice.on) { micDevice.stop(); return } void micDevice.connect().then((r) => { if (!r.ok) onError(r.reason) }) }
  const connectMic = (nodeId: string, portId: string, par: MicPar) => {
    const n = project.composition.nodes[nodeId], port = n?.ports.find((q) => q.id === portId)
    if (!n || !port) return
    const at = project.layout.nodes[nodeId] ?? { x: 0, y: 0 }
    const ops = micConnectOps(project, par, micDevice.fake ? 'fake' : 'device', { nodeId, portId }, `node-mic-${par}-${Date.now().toString(36)}`, { x: at.x - 260, y: at.y + (par === 'pitch' ? 110 : 0) })
    if (!ops.length) { onError(`이미 이어져 있어요: 마이크 ${MIC_PARS[par].label} → ${n.label} · ${port.label}`); return }
    const r = store.dispatch(transaction(ops, `마이크 ${MIC_PARS[par].label} → ${n.label} · ${port.label}`))
    if (!r.ok) onError(r.error.message)
  }
  const hasMicNode = project.composition.nodeOrder.some((id) => project.composition.nodes[id]?.external?.program === 'mic')
  const endpoints = (direction: 'in' | 'out') => comp.nodeOrder.flatMap(id => project.composition.nodes[id]?.ports.filter(p => p.direction === direction).map(p => <option key={`${id}/${p.id}`} value={`${id}/${p.id}`}>{project.composition.nodes[id]?.label} · {p.label}</option>) ?? [])
  // PERF-GRAPH-01: 연결 편집(키보드 대안)의 고르기 목록·연결 목록은 구성이 바뀔 때만 다시 만듦(끄는 걸음마다 수천 줄을 다시 맞추지 않게)
  const outOptions = useMemo(() => endpoints('out'), [comp]) // eslint-disable-line react-hooks/exhaustive-deps
  const inOptions = useMemo(() => endpoints('in'), [comp]) // eslint-disable-line react-hooks/exhaustive-deps
  const edgeList = useMemo(() => <ul className="edge-list">{project.composition.edgeOrder.map(id => { const t = edgeText(project, id), e = project.composition.edges[id], u = e ? edgeUnitNote(project.composition.nodes[e.source.nodeId]?.ports.find((p) => p.id === e.source.portId)?.unit, project.composition.nodes[e.target.nodeId]?.ports.find((p) => p.id === e.target.portId)?.unit) : null; return <li key={id} data-edge-id={id} data-unit={u?.kind}><span title={id}>{t}</span>{u && <small className="muted" data-testid="edge-unit-note"> {u.text}</small>}<button aria-label={`${t} — ${id} 연결 해제`} onClick={() => dispatchRef.current([{ type: 'edge.disconnect', args: { edgeId: id } }], '연결 해제')}>해제</button></li> })}</ul>, [comp]) // eslint-disable-line react-hooks/exhaustive-deps
  const menuNode = portMenu ? project.composition.nodes[portMenu.nodeId] : undefined, menuPort = menuNode?.ports.find((q) => q.id === portMenu?.portId)
  return <section className="structure-view" aria-label="작품 구조">
    {learning && <p className="midi-learn" role="status">MIDI 노브를 돌려 주세요 → {learning.label}{midiDevice.fake ? ' · 가짜 MIDI(시험) 켜짐' : midiDevice.connected ? '' : ' · MIDI 장치가 아직 안 켜졌어요(우클릭 메뉴에서 켜기)'} · Esc 취소</p>}
    {(micOn || micDevice.fake || hasMicNode) && <p className="midi-learn mic-line" role="status" data-testid="mic-status" data-mic={micOn ? 'on' : micDevice.fake ? 'fake' : 'off'}>
      {micOn ? '마이크 켜짐' : micDevice.fake ? '가짜 마이크(시험)' : '마이크 꺼짐 — 마이크 노드는 값이 없어요(0으로 채우지 않음)'}
      {(micOn || micDevice.fake) && <> · 세기 {micInputs.rawOf('level')?.value.toFixed(2) ?? '—'} · 음높이 {micInputs.rawOf('pitch') ? `${micInputs.rawOf('pitch')!.value.toFixed(0)}Hz(못 잡는 동안은 마지막 값)` : '아직 못 잡음'}</>}
      {' '}· 소리는 파일로 저장하거나 전송하지 않고, 메모리에서 세기·음높이 숫자만 뽑아 써요 {!micDevice.fake && <button onClick={micToggle} disabled={!micDevice.supported}>{micOn ? '마이크 끄기' : '마이크 켜기'}</button>}
    </p>}
    {portMenu && menuNode && menuPort && <ContextMenu x={portMenu.x} y={portMenu.y} label="단자 메뉴" onClose={() => setPortMenu(null)} entries={[
      { heading: `${menuNode.label} · ${menuPort.label}`, id: 'h' },
      { id: 'midi-learn', label: 'MIDI 노브로 움직이기(배우기)', onSelect: () => startLearn(portMenu.nodeId, portMenu.portId) },
      ...(!midiDevice.connected && !midiDevice.fake ? [{ id: 'midi-connect', label: midiDevice.supported ? 'MIDI 장치 켜기' : 'MIDI 장치 켜기(이 화면은 지원 안 함)', disabled: !midiDevice.supported, onSelect: () => { void midiDevice.connect().then((r) => { if (!r.ok) onError(r.reason); else onError(r.ports.length ? `MIDI 장치 켬: ${r.ports.join(', ')}` : 'MIDI를 켰지만 꽂힌 장치가 없어요') }) } }] : []),
      { separator: true, id: 'mic-sep' },
      { id: 'mic-level', label: '마이크 세기로 움직이기', onSelect: () => connectMic(portMenu.nodeId, portMenu.portId, 'level') },
      { id: 'mic-pitch', label: '마이크 음높이로 움직이기', onSelect: () => connectMic(portMenu.nodeId, portMenu.portId, 'pitch') },
      ...(!micDevice.fake ? [{ id: 'mic-toggle', label: micOn ? '마이크 끄기' : micDevice.supported ? '마이크 켜기(소리는 파일 저장·전송 안 함)' : '마이크 켜기(이 화면은 지원 안 함)', disabled: !micDevice.supported, onSelect: micToggle }] : []),
    ]} />}<div ref={container} className="structure-canvas" data-testid="structure-canvas" data-nodes={nodes.length} data-visible-only={nodes.length > BIG_GRAPH ? 'true' : 'false'} onPointerCancel={() => { if (store.getSnapshot().gesture) store.cancelGesture() }}>
    {ready && <ReactFlow<ModuleNode> onlyRenderVisibleElements={nodes.length > BIG_GRAPH} nodes={nodes} edges={edges} nodeTypes={nodeTypes} fitView={!remembered} defaultViewport={remembered} minZoom={0.2} maxZoom={2.5} colorMode="dark" deleteKeyCode={null} onNodesChange={onNodesChange} onConnect={connect} onReconnectStart={(e) => { reconnected.current = false; cloning.current = 'ctrlKey' in e && (e.ctrlKey || e.metaKey) }} onReconnect={reconnect} onReconnectEnd={(_, e, _type, state) => reconnectEnd(e, !!state.toHandle)} onNodeClick={(_, n) => { setSelectedEdge(null); onSelect(n.id) }} onEdgeClick={(_, e) => setSelectedEdge(e.id)} onPaneClick={() => setSelectedEdge(null)} onInit={(f) => { flow.current = f; const want = viewportsOf(store).get(shownKey.current); if (want) { userMoved.current = true; window.requestAnimationFrame(() => { void f.setViewport(want) }) } }} onMoveStart={(e) => { if (e) userMoved.current = true }} onMoveEnd={(e, vp) => { if (e || zoomed.current) keepViewport(store, shownKey.current, vp); zoomed.current = false }}
      onNodeDragStart={(_, n) => { onSelect(n.id); const r = store.beginGesture(`move-${n.id}`, '노드 이동'); if (!r.ok) onError(r.error.message) }}
      onNodeDrag={(_, n) => { const r = store.updateGesture(transaction([{ type: 'node.move', args: { nodeId: n.id, ...n.position } }], '노드 이동')); if (!r.ok) onError(r.error.message) }}
      onNodeDragStop={(_, n) => { const r = store.updateGesture(transaction([{ type: 'node.move', args: { nodeId: n.id, ...n.position } }], '노드 이동')); if (r.ok) store.commitGesture(); else onError(r.error.message) }}
      onError={(code, message) => {
        // Hidden views can briefly measure zero during responsive layout. They stay mounted
        // to preserve the viewport; report sizing errors only for a visible structure panel.
        if (code === '004' && container.current?.closest('[hidden]') && !container.current.closest('.floating')) return
        onError(message)
      }}><Controls showInteractive={false} onZoomIn={() => { userMoved.current = true; zoomed.current = true }} onZoomOut={() => { userMoved.current = true; zoomed.current = true }} onFitView={() => { userMoved.current = false }} /></ReactFlow>}
    </div><details className="connection-editor"><summary>연결 편집 · 키보드 대안</summary><div className="control-row">
      <label>출력<select aria-label="출력 포트" value={from} onChange={e => setFrom(e.target.value)}><option value="">선택</option>{outOptions}</select></label>
      <label>입력<select aria-label="입력 포트" value={to} onChange={e => setTo(e.target.value)}><option value="">선택</option>{inOptions}</select></label>
      <label className="check"><input type="checkbox" checked={replace} onChange={e => setReplace(e.target.checked)} />기존 연결 교체</label>
      <button disabled={!from || !to} onClick={() => { const [source, sourceHandle] = from.split('/'), [target, targetHandle] = to.split('/'); if (source && sourceHandle && target && targetHandle) connect({ source, sourceHandle, target, targetHandle }) }}>연결</button>
    </div>{edgeList}</details>
    <div className="structure-report" data-testid="structure-report"><p>구조 판정: {report.ok ? report.executable ? '실행 가능한 구조' : '실행 차단 있음 — 막힌 연결은 그대로 두고(지우지 않음) 그 연결만 계산하지 않아요' : '문서 구조 오류'}</p>
      {report.ok && !report.executable && <ul aria-label="막힌 연결">{report.edges.filter(e => e.status === 'blocked').map(e => {
        const edge = project.composition.edges[e.edgeId], name = (id?: string) => (id && project.composition.nodes[id]?.label) || id || '?'
        const fix = e.reasons.includes('zero-delay-cycle') ? delayFixOps(project, e.edgeId, `node-fix-${e.edgeId.slice(-24).replace(/[^\w-]/g, '')}-${project.composition.nodeOrder.length}`) : null
        return <li key={e.edgeId}><span>{name(edge?.source.nodeId)} → {name(edge?.target.nodeId)}: {e.reasons.map(r => BLOCK_REASON_TEXT[r]).join(' · ')}</span>
          {fix && <button onClick={() => dispatch(fix, 'Delay 넣어 고리 풀기')} title="이 연결 사이에 Delay(1틱)를 넣어요. 실행 취소로 돌아가요">Delay 넣어 풀기</button>}</li>
      })}</ul>}
    </div>
  </section>
}
