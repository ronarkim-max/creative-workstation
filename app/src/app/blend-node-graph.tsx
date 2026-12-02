/**
 * GN-NODES-01(사용자 2026-11-21 15:26 "내장 블렌더 구조 편집 … 노드 형식으로 돼 있게 만들어줘. 왜 여기만 노드 형식이 아닌지 모르겠는데"):
 * 내장 Blender 구조를 우리 구조 보기와 **같은 노드 캔버스**(@xyflow/react · .module-node)로 — 새 그래프 엔진을 만들지 않음.
 * - GnGraph: 실제 Geometry Nodes 그룹. 노드 = 상자(소켓이 손잡이) · 연결 = 선(끌어 잇기 · 선 위 ×로 끊기) · 값·끄기·설정·빼기는 노드 안에서.
 * - SceneGraph: 물체 → 수정자(계산 차례) → 평가된 결과. GN 수정자의 '그룹 열기'로 그 그룹 그래프가 열림.
 * 편집은 모두 부모가 준 기존 명령으로(되돌리는 짝·실행 취소 한 칸 그대로). 읽기만인 그래프(안쪽 그룹)는 조작 손잡이가 없다.
 * 노드 자리: Blender의 자리에서 계산(loop/blend-graph.ts). 끌어 옮기기는 이 화면에서만(파일의 자리는 그대로 — 정직하게 표시).
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { ReactFlow, Handle, Position, Controls, BaseEdge, EdgeLabelRenderer, getBezierPath, applyNodeChanges, type Node, type NodeProps, type Edge, type EdgeProps, type NodeChange, type Connection } from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import type { BlendObject, BlendScene, GnGroup, GnLink, GnNode, GnSocket, GnSocketRef, Measure } from '../loop/blend-sidecar.ts'
import { gnLayout, handleId, isIo, sceneLayout, type SceneBox } from '../loop/blend-graph.ts'
import { MOD_KINDS, OBJ_KIND_LABEL, nodeAddable, type CurvePoint, type ObjKind, type RampState } from '../model/blend-struct.ts'
import { ColorField, NumberField, OUT_VALUE_NODES } from './blend-mat-fields.tsx'
import { CurveField, PropFields, RampField } from './blend-mat-curves.tsx'
import { MEASURE_LABEL } from '../model/blend.ts'
import { measuredFor, useMeasuredDims } from './gn-measured.ts'
import './blend-node-graph.css'

const shortType = (t: string) => t.replace(/^(GeometryNode|ShaderNode|FunctionNode|Node)/, '')
const fmt = (v: unknown) => (typeof v === 'number' ? (Number.isInteger(v) ? String(v) : v.toFixed(3)) : typeof v === 'boolean' ? (v ? '켬' : '끔') : Array.isArray(v) ? `(${v.map((x) => (typeof x === 'number' ? Number(x.toFixed(2)) : x)).join(', ')})` : '')

/** 캔버스 준비: React Flow는 칸 크기를 잰 뒤에(시험 환경처럼 ResizeObserver가 없으면 그리지 않음 — 구조 보기와 같은 방식) */
function useReady() { const [ok, setOk] = useState(false); useEffect(() => { setOk(typeof ResizeObserver !== 'undefined') }, []); return ok }

// ---------------------------------------------------------------- 그룹 그래프
export interface GnActions {
  /** 값(이어지지 않은 입력) */
  setInput(node: GnNode, s: GnSocket, value: number | number[] | boolean): void
  mute(node: GnNode, mute: boolean): void
  setting(node: GnNode, prop: string, value: string): void
  /** MAT-NODES-01: 출력 소켓에 든 값(Value·RGB 노드) — 재질 그래프만 */
  setOutput?(node: GnNode, s: GnSocket, value: number | number[]): void
  remove(node: GnNode): void
  /** MAT-NODES-02: 재질 노드의 숫자·참거짓 설정 · 색 램프 통째 · 곡선 점 통째 — 재질 그래프만(없으면 칸을 읽기만으로) */
  prop?(node: GnNode, prop: string, value: number | boolean): void
  ramp?(node: GnNode, ramp: RampState): void
  curves?(node: GnNode, curves: CurvePoint[][]): void
  link(from: GnSocketRef, to: GnSocketRef): void
  unlink(l: GnLink): void
  /** 그룹 노드 안 보기(읽은 장면에 그 그룹이 있을 때만 단추가 보임) */
  open?(group: string): void
}
type GnData = { n: GnNode; ro: boolean; busy: boolean; act: GnActions; canOpen: boolean; /** MAT-NODES-01: 재질(셰이더) 노드 트리 */ mat: boolean }
/** Frame 칸 · VIEW3D-05 존 칸(시뮬레이션·반복·요소마다 — 든 노드 이름) */
type FrameData = { label: string; w: number; h: number; zone?: string; members?: string[] }
type GnFlowNode = Node<GnData, 'gn'> | Node<FrameData, 'gnframe'>
type WireData = { label: string; ro: boolean; busy: boolean; cut: () => void }

function GnNodeBox({ data }: NodeProps<Node<GnData, 'gn'>>) {
  const { n, ro, busy, act, canOpen, mat } = data, io = isIo(n.type), reroute = n.type === 'NodeReroute', addable = nodeAddable(n.type, mat)
  return <div className={`module-node gn-node${n.mute ? ' gn-muted' : ''}${io ? ' gn-io' : ''}${reroute ? ' gn-reroute' : ''}`} data-gn-node={n.name} data-gn-type={n.type} data-gn-mute={n.mute ? 'true' : 'false'}>
    <header className="gn-node-head"><strong title={n.name}>{n.label || n.name}</strong><small>{io ? (n.type === 'NodeGroupInput' ? '그룹 입력' : '그룹 출력') : shortType(n.type)}{n.frame ? ` · ${n.frame}` : ''}</small></header>
    {!io && !reroute && <div className="gn-node-tools nodrag nopan">
      <label title="끄면 이 노드를 건너뛰고 계산해요(Blender의 Mute)"><input type="checkbox" aria-label={`노드 끄기 ${n.name}`} checked={!!n.mute} disabled={ro || busy} onChange={(e) => act.mute(n, e.target.checked)} />끔</label>
      {Object.entries(n.settings ?? {}).map(([prop, s]) => s && <select key={prop} aria-label={`${n.name} ${prop}`} value={s.value} disabled={ro || busy} onChange={(e) => act.setting(n, prop, e.target.value)}>{s.choices.map((c) => <option key={c} value={c}>{c}</option>)}</select>)}
      {mat && act.prop && <PropFields n={n} disabled={ro || busy} onCommit={(k, v) => act.prop!(n, k, v)} />}
      {n.group && canOpen && act.open && <button aria-label={`그룹 안 보기 ${n.group}`} title="이 그룹 노드 안의 노드 그래프 보기" onClick={() => act.open!(n.group!)}>안 보기</button>}
      {!ro && <button disabled={busy || !addable} title={addable ? '빼기 — 실행 취소로 값·연결까지 되살림' : mat ? '이미지·색 램프·곡선·그룹 노드는 값만으로 되살릴 수 없어 빼지 않아요' : '그룹·영역 노드는 빼지 않아요'} aria-label={`노드 빼기 ${n.name}`} onClick={() => act.remove(n)}>빼기</button>}
    </div>}
    {mat && n.ramp && <RampField n={n} ramp={n.ramp} disabled={ro || busy || !act.ramp} onCommit={(r) => act.ramp?.(n, r)} />}
    {mat && n.curves && <CurveField n={n} data={n.curves} disabled={ro || busy || !act.curves} onCommit={(c) => act.curves?.(n, c)} />}
    {n.outputs.filter((s) => !s.off).map((s) => <div key={`o${s.index}`} className={`gn-row gn-out${mat && OUT_VALUE_NODES.includes(n.type) && Array.isArray(s.value) && !ro ? ' gn-vec' : ''}`}><span>{s.name}</span>
      {mat && !ro && act.setOutput && OUT_VALUE_NODES.includes(n.type) && (typeof s.value === 'number' ? <NumberField label={`${n.name} ${s.name} 값`} value={s.value} disabled={busy} onCommit={(v) => act.setOutput!(n, s, v)} />
        : s.type === 'RGBA' && Array.isArray(s.value) && s.value.length === 4 ? <ColorField label={`${n.name} ${s.name} 값`} value={s.value as number[]} disabled={busy} onCommit={(v) => act.setOutput!(n, s, v)} /> : null)}
      <Handle type="source" position={Position.Right} id={handleId('out', s.index)} isConnectable={!ro && !busy} data-gn-socket={`${n.name}:out:${s.index}`} title={`${n.name} · ${s.name}`} /></div>)}
    {n.inputs.filter((s) => !s.off).map((s) => { const free = s.editable && !s.linked && !ro, lab = `${n.name} ${s.name}`
      return <div key={`i${s.index}`} className={`gn-row gn-in${Array.isArray(s.value) && free ? ' gn-vec' : ''}`}>
        <Handle type="target" position={Position.Left} id={handleId('in', s.index)} isConnectable={!ro && !busy} data-gn-socket={`${n.name}:in:${s.index}`} title={`${n.name} · ${s.name}`} />
        <span>{s.name}</span>
        {s.linked ? <small className="muted">이어짐</small>
          : free && typeof s.value === 'number' ? <NumberField label={lab} value={s.value} disabled={busy} int={s.type === 'INT'} onCommit={(v) => act.setInput(n, s, v)} />
          : free && typeof s.value === 'boolean' ? <input className="nodrag nopan" type="checkbox" aria-label={lab} checked={s.value} disabled={busy} onChange={(e) => act.setInput(n, s, e.target.checked)} />
          : free && s.type === 'RGBA' && Array.isArray(s.value) && s.value.length === 4 && s.value.every((x) => typeof x === 'number') ? <ColorField label={lab} value={s.value as number[]} disabled={busy} onCommit={(v) => act.setInput(n, s, v)} />
          : free && Array.isArray(s.value) && s.value.length <= 4 && s.value.every((x) => typeof x === 'number') ? <span className="gn-vec-fields">{s.value.map((x, i) => <NumberField key={i} label={`${lab} ${'XYZW'[i]}`} value={x} disabled={busy} onCommit={(v) => act.setInput(n, s, (s.value as number[]).map((q, k) => (k === i ? v : q)))} />)}</span>
          : s.value !== undefined && s.value !== null ? <small className="muted">{fmt(s.value)}</small> : null}
      </div> })}
  </div>
}
function GnFrameBox({ data }: NodeProps<Node<FrameData, 'gnframe'>>) {
  return <div className={data.zone ? `gn-frame gn-zone gn-zone-${data.zone}` : 'gn-frame'} style={{ width: data.w, height: data.h }} data-gn-frame={data.label} {...(data.zone ? { 'data-gn-zone': data.zone, 'data-gn-zone-members': data.members?.join('|') } : {})}><span>{data.label}</span></div>
}
function GnWireEdge({ id, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, data, selected }: EdgeProps<Edge<WireData, 'gnwire'>>) {
  const [path] = getBezierPath({ sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition })
  // 끊기 ×는 선의 가운데가 아니라 **들어가는 소켓 바로 앞**에(가운데는 다른 노드 상자에 가려질 수 있음 — 진짜 장면 12노드에서 가려졌음) · 노드보다 위 층
  const lx = targetX - 16, ly = targetY
  return <>
    <BaseEdge id={id} path={path} className={selected ? 'gn-wire selected' : 'gn-wire'} />
    {data && !data.ro && <EdgeLabelRenderer><button className="nodrag nopan gn-wire-cut" style={{ transform: `translate(-50%,-50%) translate(${lx}px,${ly}px)` }} disabled={data.busy} aria-label={`끊기 ${data.label}`} title={`끊기 — ${data.label}`} onClick={data.cut}>×</button></EdgeLabelRenderer>}
  </>
}
const gnNodeTypes = { gn: GnNodeBox, gnframe: GnFrameBox }, gnEdgeTypes = { gnwire: GnWireEdge }

/** 실제 Geometry Nodes 그룹의 노드 그래프. ro = 읽기만(안쪽 그룹) */
export function GnGraph({ group, ro, busy, act, known, mat = false }: { group: GnGroup; ro: boolean; busy: boolean; act: GnActions; /** 읽은 장면에 있는 그룹 이름들(안 보기) */ known: readonly string[]; /** MAT-NODES-01: 재질(셰이더) 노드 트리 — 같은 캔버스, 색 칸·셰이더 노드 규칙 */ mat?: boolean }) {
  const ready = useReady()
  const lay = useMemo(() => gnLayout(group), [group])
  // 이 화면에서만 옮긴 자리(Blender 파일의 자리는 그대로) — 그룹이 바뀌면 처음부터
  const [moved, setMoved] = useState<Record<string, { x: number; y: number }>>({})
  const { dims, record } = useMeasuredDims(group.name, lay.boxes) // 같은 id·같은 모양일 때만 넘김 · 지운 노드·다른 그래프는 버림(gn-measured.ts · Codex 5~7차)
  const seen = useRef(group.name)
  if (seen.current !== group.name) { seen.current = group.name; setMoved({}) }
  // 7단계 조사(11-26): React Flow가 잰 노드 크기를 id마다 기억해 다시 만든 노드에 넘김 — 안 넘기면 다시 읽을 때마다(busy·lay가 바뀜) 모든 노드가
  // '아직 안 잼'이 되어 visibility:hidden으로 그려지고, 다시 재는 알림이 겹치면 숨은 채 남을 수 있었음(blend-mat-real 7단계 · e2e blend-mat-graph '숨지 않음')
  const nodes: GnFlowNode[] = useMemo(() => [
    ...lay.frames.map((f): GnFlowNode => ({ id: f.id, type: 'gnframe', position: { x: f.x, y: f.y }, data: { label: f.label, w: f.w, h: f.h, ...(f.zone ? { zone: f.zone, members: f.members } : {}) }, draggable: false, selectable: false, zIndex: -1 })),
    ...lay.boxes.map((b): GnFlowNode => ({ id: b.id, type: 'gn', position: moved[b.id] ?? { x: b.x, y: b.y }, ...((m) => (m ? { measured: m } : {}))(measuredFor(dims, b.id, b.node)), data: { n: b.node, ro, busy, act, canOpen: !!b.node.group && known.includes(b.node.group), mat } })),
  ], [lay, moved, ro, busy, act, known, mat, dims])
  const edges: Edge<WireData, 'gnwire'>[] = useMemo(() => lay.wires.map((w) => ({ id: w.id, type: 'gnwire' as const, source: w.source, target: w.target, sourceHandle: w.sourceHandle, targetHandle: w.targetHandle, data: { label: w.label, ro, busy, cut: () => act.unlink(w.link) } })), [lay, ro, busy, act])
  const onNodesChange = (ch: NodeChange<GnFlowNode>[]) => {
    const dm = ch.flatMap((c) => (c.type === 'dimensions' && c.dimensions ? [{ id: c.id, d: c.dimensions }] : []))
    if (dm.length) record(dm.map(({ id, d }) => ({ id, width: d.width, height: d.height })))
    const pos = ch.filter((c) => c.type === 'position' && c.position)
    if (!pos.length) return
    const next = applyNodeChanges(pos, nodes)
    setMoved((m) => { const o = { ...m }; for (const c of pos) { if (c.type !== 'position') continue; const n = next.find((q) => q.id === c.id); if (n && n.type === 'gn') o[n.id] = n.position } return o })
  }
  const sock = (nodeName: string | null, handle: string | null | undefined): GnSocketRef | null => {
    const n = group.nodes.find((q) => q.name === nodeName), m = /^(in|out):(\d+)$/.exec(handle ?? ''); if (!n || !m) return null
    const s = (m[1] === 'out' ? n.outputs : n.inputs).find((q) => q.index === Number(m[2])); return s ? { node: n.name, socket: s.name, dir: s.dir, index: s.index } : null
  }
  const onConnect = (c: Connection) => { const a = sock(c.source, c.sourceHandle), b = sock(c.target, c.targetHandle); if (a && b) act.link(a, b) }
  return <div className="structure-canvas gn-canvas" data-testid={mat ? 'mat-graph' : 'gn-graph'} data-gn-nodes={lay.boxes.length} data-gn-wires={lay.wires.length} data-gn-frames={lay.frames.length} data-gn-zones={lay.frames.filter((f) => f.zone).length} data-gn-measured={Object.keys(dims).length} data-gn-readonly={ro ? 'true' : 'false'}
    aria-label={`${group.name} 노드 그래프 — 출력 소켓(오른쪽)에서 입력 소켓(왼쪽)으로 끌어 잇기 · 선 위 ×로 끊기${ro ? ' · 읽기만' : ''}`}>
    {ready && <ReactFlow<GnFlowNode, Edge<WireData, 'gnwire'>> key={`${group.name}/${lay.boxes.length}`} nodes={nodes} edges={edges} nodeTypes={gnNodeTypes} edgeTypes={gnEdgeTypes} fitView fitViewOptions={{ padding: 0.12 }} minZoom={0.1} maxZoom={2.5} colorMode="dark"
      nodesDraggable nodesConnectable={!ro && !busy} deleteKeyCode={ro || busy ? null : ['Delete', 'Backspace']} onNodesChange={onNodesChange} onConnect={onConnect}
      onEdgesDelete={(es) => { for (const e of es) e.data?.cut() }} onBeforeDelete={async ({ edges: es }) => ({ nodes: [], edges: es })} proOptions={{ hideAttribution: false }}>
      <Controls showInteractive={false} /></ReactFlow>}
    {Object.keys(moved).length > 0 && <button className="gn-reset" onClick={() => setMoved({})} title="끌어 옮긴 자리는 이 화면에서만이에요 — Blender 파일의 노드 자리는 그대로">Blender 자리로</button>}
  </div>
}

// ---------------------------------------------------------------- 장면 그래프
export interface SceneActions {
  select(object: string): void
  hidden(o: BlendObject, viewport: boolean, render: boolean): void
  parent(o: BlendObject, parent: string | null): void
  material(o: BlendObject, slot: number, material: string | null): void
  removeObject(o: BlendObject): void
  modOn(object: string, modifier: string, on: boolean): void
  modMove(object: string, modifier: string, index: number): void
  modRemove(object: string, modifier: string): void
  openGroup(object: string, modifier: string): void
  /** MAT-NODES-01: 그 재질의 셰이더 노드 그래프 열기 */
  openMaterial?(object: string, material: string): void
}
type SceneData = { box: SceneBox; busy: boolean; act: SceneActions; objects: BlendObject[]; materials: string[]; measures: Measure[]; opened?: string; /** 노드 트리를 읽은 재질 이름들 */ matTrees: readonly string[] }
type SceneFlowNode = Node<SceneData, 'bl'>

function SceneNodeBox({ data }: NodeProps<SceneFlowNode>) {
  const { box, busy, act, objects, materials, measures, opened, matTrees } = data
  if (box.kind === 'obj') { const o = box.object
    return <div className={`module-node bl-node bl-obj${box.selected ? ' selected' : ''}`} data-blend-obj={o.name}>
      <Handle type="target" position={Position.Top} id="parent-in" isConnectable={false} />
      <header className="gn-node-head nodrag nopan"><button aria-pressed={box.selected} onClick={() => act.select(o.name)} title="이 물체 고르기(값·수정자 고치기)">{o.name}</button><small>물체 · {o.type}{o.added ? ` · 앱이 더한 ${OBJ_KIND_LABEL[o.added as ObjKind] ?? o.added}` : ''}</small></header>
      {box.selected && <div className="bl-fields nodrag nopan">
        <label><input type="checkbox" checked={!!o.hidden} disabled={busy} onChange={(e) => act.hidden(o, e.target.checked, !!o.hiddenRender)} />화면에서 숨김</label>
        <label><input type="checkbox" checked={!!o.hiddenRender} disabled={busy} onChange={(e) => act.hidden(o, !!o.hidden, e.target.checked)} />렌더에서 숨김</label>
        <label>부모 <select aria-label={`${o.name} 부모`} value={o.parent ?? ''} disabled={busy} onChange={(e) => act.parent(o, e.target.value || null)}><option value="">없음</option>{objects.filter((q) => q.name !== o.name).map((q) => <option key={q.name} value={q.name}>{q.name}</option>)}</select></label>
        {(o.materials ?? []).map((m, i) => <label key={i}>재질 칸 {i + 1} <select aria-label={`${o.name} 재질 칸 ${i + 1}`} value={m ?? ''} disabled={busy} onChange={(e) => act.material(o, i, e.target.value || null)}><option value="">비움</option>{materials.map((x) => <option key={x} value={x}>{x}</option>)}</select>
          {m && matTrees.includes(m) && act.openMaterial && <button aria-label={`재질 노드 열기 ${m}`} title="이 재질의 셰이더 노드 그래프 열기" onClick={() => act.openMaterial!(o.name, m)}>노드</button>}</label>)}
        {o.added && <button disabled={busy} onClick={() => act.removeObject(o)}>물체 빼기</button>}
      </div>}
      <Handle type="source" position={Position.Right} id="flow" isConnectable={false} /><Handle type="source" position={Position.Bottom} id="parent-out" isConnectable={false} />
    </div> }
  if (box.kind === 'mod') { const m = box.modifier, known = MOD_KINDS.some((k) => k.type === m.type), sel = box.selected
    return <div className={`module-node bl-node bl-mod${m.on === false ? ' gn-muted' : ''}${opened === m.name && sel ? ' selected' : ''}`} {...(sel ? { 'data-blend-mod': m.name } : { 'data-blend-mod-other': m.name })}>
      <Handle type="target" position={Position.Left} id="flow" isConnectable={false} />
      <header className="gn-node-head"><strong>{m.name}</strong><small>수정자 {box.index + 1}/{box.count} · {MOD_KINDS.find((k) => k.type === m.type)?.label ?? m.type}{m.group ? ` · 그룹 ${m.group}` : ''}</small></header>
      {sel && <div className="bl-fields nodrag nopan">
        <label><input type="checkbox" aria-label={`수정자 켜기 ${m.name}`} checked={m.on !== false} disabled={busy} onChange={(e) => act.modOn(box.object, m.name, e.target.checked)} />켜짐</label>
        <span><button disabled={busy || box.index === 0} aria-label={`위로 ${m.name}`} title="계산 차례를 앞으로" onClick={() => act.modMove(box.object, m.name, box.index - 1)}>←</button>
          <button disabled={busy || box.index === box.count - 1} aria-label={`아래로 ${m.name}`} title="계산 차례를 뒤로" onClick={() => act.modMove(box.object, m.name, box.index + 1)}>→</button>
          <button disabled={busy || !known} title={known ? '빼기 — 실행 취소로 되살림(속성 포함)' : '이 종류는 정확히 되살릴 수 없어 빼지 않아요'} aria-label={`빼기 ${m.name}`} onClick={() => act.modRemove(box.object, m.name)}>빼기</button></span>
        {m.group && <button aria-label={`그룹 열기 ${m.name}`} aria-pressed={opened === m.name} onClick={() => act.openGroup(box.object, m.name)} title="이 Geometry Nodes 수정자의 노드 그래프 열기">노드 그래프 열기</button>}
      </div>}
      <Handle type="source" position={Position.Right} id="flow" isConnectable={false} />
    </div> }
  const ms = measures.filter((q) => q.object === box.object)
  return <div className="module-node bl-node bl-out" data-blend-out={box.object}>
    <Handle type="target" position={Position.Left} id="flow" isConnectable={false} />
    <header className="gn-node-head"><strong>평가된 결과</strong><small>{box.object} — 결과 화면에 보이는 것</small></header>
    {box.selected && ms.length > 0 && <small className="muted">{ms.map((q) => `${MEASURE_LABEL[q.name]} ${q.value.toFixed(3)}`).join(' · ')}</small>}
  </div>
}
const sceneNodeTypes = { bl: SceneNodeBox }

/** 물체 → 수정자(계산 차례) → 평가된 결과 */
export function SceneGraph({ scene, selected, busy, act, measures, opened }: { scene: BlendScene; selected: string | undefined; busy: boolean; act: SceneActions; measures: Measure[]; /** 그래프가 열려 있는 수정자 */ opened?: string }) {
  const ready = useReady()
  const sel = scene.objects.find((o) => o.name === selected)
  const lay = useMemo(() => sceneLayout(scene, selected, 150 + ((sel?.materials?.length ?? 0) + (sel?.added ? 1 : 0)) * 40 + 110), [scene, selected, sel])
  const mats = scene.materials ?? []
  const matTrees = useMemo(() => (scene.matTrees ?? []).map((g) => g.name), [scene.matTrees])
  const nodes: SceneFlowNode[] = useMemo(() => lay.boxes.map((b) => ({ id: b.id, type: 'bl' as const, position: { x: b.x, y: b.y }, draggable: false, data: { box: b, busy, act, objects: scene.objects, materials: mats, measures, opened, matTrees } })), [lay, busy, act, scene.objects, mats, measures, opened, matTrees])
  const edges: Edge[] = useMemo(() => lay.wires.map((w) => (w.kind === 'parent'
    ? { id: w.id, source: w.source, target: w.target, sourceHandle: 'parent-out', targetHandle: 'parent-in', type: 'smoothstep', label: '부모', className: 'bl-parent-wire', selectable: false }
    : { id: w.id, source: w.source, target: w.target, sourceHandle: 'flow', targetHandle: 'flow', className: 'gn-wire', selectable: false })), [lay])
  return <div className="structure-canvas gn-canvas bl-canvas" data-testid="blend-scene-graph" data-bl-objects={lay.boxes.filter((b) => b.kind === 'obj').length} data-bl-hidden={lay.hidden}
    aria-label="장면 노드 그래프 — 물체에서 수정자를 차례로 지나 평가된 결과로">
    {ready && <ReactFlow<SceneFlowNode, Edge> key={`${selected ?? ''}/${lay.boxes.length}`} nodes={nodes} edges={edges} nodeTypes={sceneNodeTypes} fitView fitViewOptions={{ padding: 0.1, maxZoom: 1 }} minZoom={0.1} maxZoom={2} colorMode="dark" nodesDraggable={false} nodesConnectable={false} deleteKeyCode={null}>
      <Controls showInteractive={false} /></ReactFlow>}
    {lay.hidden > 0 && <p className="gn-reset muted" role="note">물체가 많아 {lay.hidden}개는 그리지 않았어요 — 결과 화면에서 물체를 고르면 그 줄이 맨 위에 와요</p>}
  </div>
}
