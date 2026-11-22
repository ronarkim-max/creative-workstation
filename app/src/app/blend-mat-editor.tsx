/**
 * MAT-NODES-01(사용자 2026-11-21 19:09 "아직 안된것 일단 구현하고" — GN-NODES-01이 '하지 않은 것'으로 적어 둔 재질 노드 그래프):
 * 내장 Blender **재질(셰이더) 노드 트리**를 Geometry Nodes와 같은 노드 그래프로 보고 고친다.
 * - 사이드카가 읽은 실제 노드·소켓·연결만 그린다(scene.matTrees — 장면 물체가 쓰는 재질). 지어내지 않음.
 * - 값(숫자·벡터·색)·잇기·끊기 = 명령 blend.edit(되돌리는 짝 = 지금 값) · 노드 더하기/빼기/끄기/설정 = 구조 편집(되돌리기를 사이드카에 먼저 물음) → 모두 실행 취소 한 칸.
 * - 새 그래프 엔진 없음: GnGraph(blend-node-graph.tsx)를 그대로 쓰고, 재질만의 것(색 칸·출력에 든 값·셰이더 노드 목록)만 더함.
 * - 안쪽 그룹(재질 안의 노드 그룹)은 읽기만. 이미지·색 램프·곡선 노드는 보이지만 빼거나 더하지 않음(값만으로 정확히 되살릴 수 없음).
 * - MAT-NODES-02: 색 램프(점·자리·색·보간)·곡선 점·숫자/참거짓 설정은 노드 상자 안에서 고침(blend-mat-curves.tsx — 구조 편집 ramp-set·curve-set·node-prop).
 * BlendGraphs = 구조 탭의 'Geometry Nodes | 재질 노드' 전환(같은 자리에서 둘 중 하나).
 */
import { useMemo, useRef, useState, useSyncExternalStore } from 'react'
import type { GnGroup, GnRef, GnSocketRef, SidecarEdit } from '../loop/blend-sidecar.ts'
import { sockKey as skey, sockLabel } from '../loop/blend-graph.ts'
import { SHADER_KINDS, type StructEdit } from '../model/blend-struct.ts'
import { isBlendNode } from '../model/blend.ts'
import type { DocumentStore } from '../model/history.ts'
import type { NodeId, Project } from '../model/types.ts'
import { blendSync, dispatchBlendEdit, dispatchStructEdit } from './blend-client.ts'
import { BlendGnEditor } from './blend-gn-editor.tsx'
import { GnGraph, type GnActions } from './blend-node-graph.tsx'
import { blendTab } from './blend-tab.ts'

const sref = (node: string, s: { name: string; index: number; dir: 'in' | 'out' }): GnSocketRef => ({ node, socket: s.name, dir: s.dir, index: s.index })
const freeName = (base: string, taken: (n: string) => boolean) => { if (!taken(base)) return base; for (let i = 1; i < 999; i++) { const n = `${base}.${String(i).padStart(3, '0')}`; if (!taken(n)) return n } return `${base}.${Date.now()}` }

/** 지금 장면의 Blender 노드와 읽은 재질 트리들(없으면 빈 목록) */
function useMatScene(project: Project) {
  const target = useSyncExternalStore(blendTab.subscribe, blendTab.get)
  useSyncExternalStore(blendSync.subscribe, blendSync.version)
  const ids = project.composition.nodeOrder.filter((id) => isBlendNode(project.composition.nodes[id]))
  const nodeId: NodeId | undefined = target && ids.includes(target.nodeId) ? target.nodeId : ids[ids.length - 1]
  const live = nodeId ? blendSync.live(nodeId) : null
  return { target, nodeId, live, scene: live?.scene, trees: live?.scene?.matTrees ?? [] }
}

/** 구조 탭: Geometry Nodes ↔ 재질 노드 전환(재질 트리를 하나도 못 읽었으면 전환 줄 없이 GN만 — 옛 화면 그대로) */
export function BlendGraphs({ project, store }: { project: Project; store: DocumentStore }) {
  const { trees } = useMatScene(project)
  const kind = useSyncExternalStore(blendTab.subscribe, blendTab.kind)
  if (!trees.length) return <BlendGnEditor project={project} store={store} />
  const show = kind === 'mat' ? 'mat' : 'gn'
  return <>
    <div role="tablist" aria-label="내장 Blender 노드 그래프 종류" className="gn-kind-tabs">
      <button role="tab" aria-selected={show === 'gn'} onClick={() => blendTab.setKind('gn')}>Geometry Nodes</button>
      <button role="tab" aria-selected={show === 'mat'} onClick={() => blendTab.setKind('mat')}>재질 노드 ({trees.length})</button>
    </div>
    {show === 'mat' ? <BlendMatEditor project={project} store={store} /> : <BlendGnEditor project={project} store={store} />}
  </>
}

export function BlendMatEditor({ project, store }: { project: Project; store: DocumentStore }) {
  const { target, nodeId, live, scene, trees } = useMatScene(project)
  const [note, setNote] = useState(''), [done, setDone] = useState(''), [pending, setPending] = useState(false)
  const [nodeType, setNodeType] = useState(SHADER_KINDS[0]!.type), [from, setFrom] = useState(''), [to, setTo] = useState('')
  const actRef = useRef<GnActions | null>(null)
  const act = useMemo<GnActions>(() => ({ setInput: (...a) => actRef.current?.setInput(...a), setOutput: (...a) => actRef.current?.setOutput?.(...a), mute: (...a) => actRef.current?.mute(...a), setting: (...a) => actRef.current?.setting(...a), remove: (...a) => actRef.current?.remove(...a), prop: (...a) => actRef.current?.prop?.(...a), ramp: (...a) => actRef.current?.ramp?.(...a), curves: (...a) => actRef.current?.curves?.(...a), link: (...a) => actRef.current?.link(...a), unlink: (...a) => actRef.current?.unlink(...a), open: (g) => actRef.current?.open?.(g) }), [])
  if (!nodeId || !scene || !trees.length) return null
  const mine = target?.nodeId === nodeId ? target : null
  // 고른 재질 → 없으면 고른 물체의 첫 재질 → 없으면 첫 재질
  const picked = trees.find((t) => t.name === mine?.material) ?? trees.find((t) => mine && t.users?.includes(mine.object)) ?? trees[0]!
  const inner = scene.matGroups ?? []
  const path = (mine?.material === picked.name ? mine.mpath ?? [] : []).filter((g) => inner.some((q) => q.name === g))
  const deep = path.length ? inner.find((g) => g.name === path[path.length - 1]) : undefined
  const tree: GnGroup = deep ?? picked, ro = !!deep
  const user = (mine && picked.users?.includes(mine.object) ? mine.object : picked.users?.[0]) ?? picked.name
  const ref: GnRef = { object: user, modifier: '', group: picked.name, material: picked.name }
  const busy = live?.state !== 'ready' || pending
  const send = (edit: SidecarEdit, inverse: SidecarEdit, label: string) => { const r = dispatchBlendEdit(store, nodeId, edit, inverse, label); setNote(r.ok ? '' : r.error.message); setDone(r.ok ? `${label} — 실행 취소 한 번으로 되돌려요` : '') }
  const run = (edit: StructEdit, label: string) => { setPending(true); setNote(''); setDone('')
    void dispatchStructEdit(store, nodeId, edit, label).then((r) => { setPending(false); setDone(r.ok ? `${label} — 실행 취소 한 번으로 되돌려요` : `못 했어요 · ${r.why}`) }) }
  const link = (a: GnSocketRef, b: GnSocketRef) => {
    if (ro) return
    const [o, i] = a.dir === 'out' ? [a, b] : [b, a]
    if (o.dir !== 'out' || i.dir !== 'in') { setNote('출력 소켓에서 입력 소켓으로 이어요'); return }
    if (tree.links.some((l) => skey(l.to) === skey(i))) { setNote('그 입력은 이미 이어져 있어요 — 먼저 끊어요(되돌리기를 정확히 한 번으로)'); return }
    send({ op: 'link', ref, from: o, to: i }, { op: 'unlink', ref, from: o, to: i }, `재질 잇기: ${o.node}.${o.socket} → ${i.node}.${i.socket}`)
  }
  const show = (v: number | number[] | boolean) => (Array.isArray(v) ? v.map((x) => Number(x.toFixed(4))).join(', ') : String(v))
  actRef.current = {
    setInput: (n, sk, value) => { if (!ro) send({ op: 'set-input', ref, node: n.name, socket: sk.index, value }, { op: 'set-input', ref, node: n.name, socket: sk.index, value: sk.value as number | number[] | boolean }, `재질 값: ${n.name}.${sk.name} = ${show(value)}`) },
    setOutput: (n, sk, value) => { if (!ro) send({ op: 'set-input', ref, node: n.name, socket: sk.index, value, out: true }, { op: 'set-input', ref, node: n.name, socket: sk.index, value: sk.value as number | number[], out: true }, `재질 값: ${n.name} = ${show(value)}`) },
    mute: (n, mute) => { if (!ro) run({ op: 'node-mute', ref, node: n.name, mute }, `재질 노드 ${n.name} ${mute ? '끔' : '켬'}`) },
    setting: (n, prop, value) => { if (!ro) run({ op: 'node-setting', ref, node: n.name, prop, value }, `${n.name} ${prop} = ${value}`) },
    remove: (n) => { if (!ro) run({ op: 'node-remove', ref, node: n.name }, `재질 노드 빼기: ${n.name}`) },
    // MAT-NODES-02: 숫자·참거짓 설정 · 색 램프 · 곡선 — 모두 구조 편집(사이드카가 그 전 상태 통째를 되돌리기로 먼저 줌) = 실행 취소 한 칸
    prop: (n, prop, value) => { if (!ro) run({ op: 'node-prop', ref, node: n.name, prop, value }, `${n.name} ${prop} = ${typeof value === 'boolean' ? (value ? '켬' : '끔') : value}`) },
    ramp: (n, ramp) => { if (!ro) run({ op: 'ramp-set', ref, node: n.name, ramp }, `${n.name} 색 램프(점 ${ramp.points.length} · ${ramp.interp})`) },
    curves: (n, curves) => { if (!ro) run({ op: 'curve-set', ref, node: n.name, curves }, `${n.name} 곡선(점 ${curves.map((c) => c.length).join('·')})`) },
    link,
    unlink: (l) => { if (!ro) send({ op: 'unlink', ref, from: l.from, to: l.to }, { op: 'link', ref, from: l.from, to: l.to }, `재질 끊기: ${sockLabel(l.from)} → ${sockLabel(l.to)}`) },
    open: (g) => blendTab.enterMat(g),
  }
  const outs = tree.nodes.flatMap((n) => n.outputs.filter((s) => !s.off).map((s) => sref(n.name, s))), ins = tree.nodes.flatMap((n) => n.inputs.filter((s) => !s.off).map((s) => sref(n.name, s)))
  const open = (t: GnGroup) => blendTab.openMaterial(nodeId, (mine && t.users?.includes(mine.object) ? mine.object : t.users?.[0]) ?? mine?.object ?? t.name, t.name)

  return <section className="blend-gn blend-mat" aria-label="내장 Blender 재질 노드 편집" data-blend-material={picked.name} data-blend-state={live?.state ?? 'idle'}>
    <header className="blend-gn-head" role="status"><strong>내장 Blender · 재질 노드</strong> · 장면 물체가 쓰는 재질 {trees.length}개의 실제 셰이더 노드 트리{scene.matSkipped ? ` · 너무 많아 ${scene.matSkipped}개는 안 읽음` : ''} · {live?.state === 'ready' ? '준비됨' : live?.state === 'error' ? `오류: ${live.error}` : '계산 중…'}</header>
    <nav role="group" aria-label="재질" style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>{trees.map((t) => <button key={t.name} aria-pressed={t.name === picked.name} title={`쓰는 물체: ${(t.users ?? []).join(', ') || '없음'}`} onClick={() => open(t)}>{t.name}</button>)}</nav>
    <p>재질 <b>{picked.name}</b> · 쓰는 물체 {(picked.users ?? []).join(', ') || '없음'} (노드 {tree.nodes.length} · 연결 {tree.links.length})</p>
    <nav className="gn-crumbs" aria-label="지금 보는 곳(장면 › 물체 › 재질 › 그룹)">
      <button onClick={() => document.querySelector('[data-testid="blend-scene-graph"]')?.scrollIntoView({ block: 'center' })} title="아래 장면 그래프(물체 → 수정자 → 결과)로">장면</button>›<span>{user}</span>›
      <button aria-current={path.length ? undefined : 'location'} disabled={!path.length} onClick={() => blendTab.leaveMat(0)}>{picked.name}</button>
      {path.map((g, i) => <span key={`${g}/${i}`}>›<button aria-current={i === path.length - 1 ? 'location' : undefined} disabled={i === path.length - 1} onClick={() => blendTab.leaveMat(i + 1)}>{g}</button></span>)}
      {ro && <b title="재질이 직접 가진 노드 트리만 여기서 고쳐요 — 안쪽 그룹은 읽기만">읽기만</b>}
    </nav>
    {!ro && <div className="gn-toolbar" role="group" aria-label="재질 노드 더하기"><select aria-label="더할 재질 노드" value={nodeType} onChange={(e) => setNodeType(e.target.value)}>{SHADER_KINDS.map((k) => <option key={k.type} value={k.type}>{k.label}</option>)}</select>
      <button disabled={busy} onClick={() => { const lab = SHADER_KINDS.find((k) => k.type === nodeType)!.label.replace(/\(.*\)/, '').trim(), name = freeName(lab, (q) => tree.nodes.some((x) => x.name === q))
        const xs = tree.nodes.map((n) => n.location[0]), ys = tree.nodes.map((n) => n.location[1])
        run({ op: 'node-add', ref, type: nodeType, name, location: [xs.length ? (Math.min(...xs) + Math.max(...xs)) / 2 : 0, ys.length ? Math.min(...ys) - 320 : 0] }, `재질 노드 더하기: ${name}`) }}>재질 노드 더하기</button>
      <small className="muted">더한 노드는 그래프 아래쪽에 생겨요 — 소켓을 끌어 이어요 · 색은 Blender의 선형 값(숫자 칸이 정확한 값)</small></div>}
    <GnGraph group={tree} ro={ro} busy={busy} act={act} known={inner.map((g) => g.name)} mat />
    {done && <p role="status" aria-label="재질 고치기 결과">{done}</p>}
    {!ro && <fieldset><legend>키보드로 잇기(끌기의 대안)</legend>
      <div role="group" aria-label="키보드로 재질 잇기" style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
        <select aria-label="이을 재질 출력" value={from} onChange={(e) => setFrom(e.target.value)}><option value="">출력 고르기</option>{outs.map((r) => <option key={skey(r)} value={skey(r)}>{sockLabel(r)}</option>)}</select>
        <select aria-label="이을 재질 입력" value={to} onChange={(e) => setTo(e.target.value)}><option value="">입력 고르기</option>{ins.map((r) => <option key={skey(r)} value={skey(r)}>{sockLabel(r)}</option>)}</select>
        <button disabled={busy || !from || !to} onClick={() => { const a = outs.find((r) => skey(r) === from), b = ins.find((r) => skey(r) === to); if (a && b) link(a, b) }}>잇기</button>
      </div>
    </fieldset>}
    <small className="muted">3D 화면은 Principled·Glass BSDF의 기본 색·금속·거칠기를 따라가요(이어진 입력은 어림) — 정확한 모습은 결과 화면의 Blender 그림(EEVEE)·최종 렌더.</small>
    {note && <p role="alert">{note}</p>}
  </section>
}
