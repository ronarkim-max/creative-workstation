/**
 * BLEND-ALL-01(사용자 2026-11-18 22:07 "앞으로는 기본적으로 블렌더를 실행하지 않고 우리 앱 안에 있는 블렌더로 전부 다 하는 걸로 하자"):
 * 구조 보기 '내장 Blender' 탭 안의 **구조 고치기** — 노드 더하기·빼기·끄기·설정 · 수정자 더하기·빼기·켜고 끄기·차례 · 재질 칸 · 기본 도형 물체 · 숨김 · 부모.
 * 편집마다 되돌리기를 사이드카에 먼저 묻고(장면은 그대로) 작품 명령 한 칸으로 넣는다 → 실행 취소 한 번 · 다시 열기 재생이 정확.
 * 새 엔진·새 패널 없이 기존 GN 편집 탭 아래 한 칸(ASSUMPTION BLEND-ALL-UI: 자리·낱말은 사람 확인 전 — 요청표 62와 같은 성격).
 */
import { useState, useSyncExternalStore } from 'react'
import type { GnGroup, GnRef } from '../loop/blend-sidecar.ts'
import { isBlendNode } from '../model/blend.ts'
import { MOD_KINDS, NODE_KINDS, OBJ_KINDS, OBJ_KIND_LABEL, nodeAddable, type ObjKind, type StructEdit } from '../model/blend-struct.ts'
import type { DocumentStore } from '../model/history.ts'
import type { NodeId, Project } from '../model/types.ts'
import { blendSync, dispatchStructEdit } from './blend-client.ts'
import { blendTab } from './blend-tab.ts'

const freeName = (base: string, taken: (n: string) => boolean) => { if (!taken(base)) return base; for (let i = 1; i < 999; i++) { const n = `${base}.${String(i).padStart(3, '0')}`; if (!taken(n)) return n } return `${base}.${Date.now()}` }

export function BlendStructPanel({ project, store }: { project: Project; store: DocumentStore }) {
  const target = useSyncExternalStore(blendTab.subscribe, blendTab.get)
  useSyncExternalStore(blendSync.subscribe, blendSync.version)
  const [note, setNote] = useState(''), [pending, setPending] = useState(false)
  const [nodeType, setNodeType] = useState(NODE_KINDS[0]!.type), [modType, setModType] = useState(MOD_KINDS[0]!.type), [modGroup, setModGroup] = useState('')
  const [objKind, setObjKind] = useState<ObjKind>('cube')
  const ids = project.composition.nodeOrder.filter((id) => isBlendNode(project.composition.nodes[id]))
  const nodeId: NodeId | undefined = target && ids.includes(target.nodeId) ? target.nodeId : ids[ids.length - 1]
  const live = nodeId ? blendSync.live(nodeId) : null, scene = live?.scene
  if (!nodeId || !scene) return null
  const objects = scene.objects
  const meshes = objects.filter((o) => o.type === 'MESH')
  const objName = target?.nodeId === nodeId && objects.some((o) => o.name === target.object) ? target.object : (objects.find((o) => o.modifiers.some((m) => m.group)) ?? meshes[0] ?? objects[0])?.name
  const obj = objects.find((o) => o.name === objName)
  const gmod = obj?.modifiers.find((m) => m.group)
  const group: GnGroup | undefined = gmod ? scene.groups.find((g) => g.name === gmod.group) : undefined
  const ref: GnRef | null = obj && gmod?.group ? { object: obj.name, modifier: gmod.name, group: gmod.group } : null
  const busy = live?.state !== 'ready' || pending
  const run = (edit: StructEdit, label: string) => {
    setPending(true); setNote('')
    void dispatchStructEdit(store, nodeId, edit, label).then((r) => { setPending(false); setNote(r.ok ? `${label} — 실행 취소 한 번으로 되돌려요` : `못 했어요 · ${r.why}`) })
  }
  const nodeTaken = (n: string) => !!group?.nodes.some((q) => q.name === n)
  const objTaken = (n: string) => objects.some((o) => o.name === n)
  return <section className="blend-struct" aria-label="내장 Blender 구조 고치기" data-blend-struct={obj?.name ?? ''}>
    <h4>구조 고치기 · 내장 Blender(Blender 창 없이)</h4>
    <nav role="group" aria-label="고칠 물체" style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>{objects.map((o) => <button key={o.name} aria-pressed={o.name === obj?.name} onClick={() => blendTab.open(nodeId, o.name)}>{o.name}</button>)}</nav>
    {obj && <fieldset aria-label={`물체 ${obj.name}`}><legend>물체 {obj.name} ({obj.type}){obj.added ? ` · 앱이 더한 ${OBJ_KIND_LABEL[obj.added as ObjKind] ?? obj.added}` : ''}</legend>
      <label><input type="checkbox" checked={!!obj.hidden} disabled={busy} onChange={(e) => run({ op: 'set-hidden', object: obj.name, viewport: e.target.checked, render: !!obj.hiddenRender }, `${obj.name} ${e.target.checked ? '숨김' : '보임'}`)} />화면에서 숨김</label>
      <label style={{ marginLeft: 8 }}><input type="checkbox" checked={!!obj.hiddenRender} disabled={busy} onChange={(e) => run({ op: 'set-hidden', object: obj.name, viewport: !!obj.hidden, render: e.target.checked }, `${obj.name} 렌더 ${e.target.checked ? '숨김' : '보임'}`)} />렌더에서 숨김</label>
      <label style={{ marginLeft: 8 }}>부모 <select aria-label={`${obj.name} 부모`} value={obj.parent ?? ''} disabled={busy} onChange={(e) => run({ op: 'set-parent', object: obj.name, parent: e.target.value || null }, `${obj.name} 부모 = ${e.target.value || '없음'}`)}>
        <option value="">없음</option>{objects.filter((o) => o.name !== obj.name).map((o) => <option key={o.name} value={o.name}>{o.name}</option>)}</select></label>
      {(obj.materials ?? []).map((m, i) => <label key={i} style={{ marginLeft: 8 }}>재질 칸 {i + 1} <select aria-label={`${obj.name} 재질 칸 ${i + 1}`} value={m ?? ''} disabled={busy} onChange={(e) => run({ op: 'set-material', object: obj.name, slot: i, material: e.target.value || null }, `${obj.name} 재질 ${i + 1} = ${e.target.value || '비움'}`)}>
        <option value="">비움</option>{(scene.materials ?? []).map((x) => <option key={x} value={x}>{x}</option>)}</select></label>)}
      {obj.added && <button style={{ marginLeft: 8 }} disabled={busy} onClick={() => run({ op: 'obj-remove', object: obj.name }, `물체 빼기: ${obj.name}`)}>물체 빼기</button>}
      {obj.type === 'MESH' && <div role="group" aria-label={`${obj.name} 수정자`}>
        <b>수정자(위에서부터 차례로 계산)</b>
        <ol>{obj.modifiers.map((m, i) => <li key={m.name} data-blend-mod={m.name}>{m.name} · {MOD_KINDS.find((k) => k.type === m.type)?.label ?? m.type}{m.group ? ` · 그룹 ${m.group}` : ''}
          <label style={{ marginLeft: 6 }}><input type="checkbox" aria-label={`수정자 켜기 ${m.name}`} checked={m.on !== false} disabled={busy} onChange={(e) => run({ op: 'mod-on', object: obj.name, modifier: m.name, viewport: e.target.checked, render: e.target.checked }, `수정자 ${m.name} ${e.target.checked ? '켬' : '끔'}`)} />켜짐</label>
          <button disabled={busy || i === 0} aria-label={`위로 ${m.name}`} onClick={() => run({ op: 'mod-move', object: obj.name, modifier: m.name, index: i - 1 }, `수정자 차례: ${m.name} 위로`)}>↑</button>
          <button disabled={busy || i === obj.modifiers.length - 1} aria-label={`아래로 ${m.name}`} onClick={() => run({ op: 'mod-move', object: obj.name, modifier: m.name, index: i + 1 }, `수정자 차례: ${m.name} 아래로`)}>↓</button>
          <button disabled={busy || !MOD_KINDS.some((k) => k.type === m.type)} title={MOD_KINDS.some((k) => k.type === m.type) ? '빼기 — 실행 취소로 되살림(속성 포함)' : '이 종류는 정확히 되살릴 수 없어 빼지 않아요'} aria-label={`빼기 ${m.name}`} onClick={() => run({ op: 'mod-remove', object: obj.name, modifier: m.name }, `수정자 빼기: ${m.name}`)}>빼기</button></li>)}</ol>
        <select aria-label="더할 수정자" value={modType} onChange={(e) => setModType(e.target.value)}>{MOD_KINDS.map((k) => <option key={k.type} value={k.type}>{k.label}</option>)}</select>
        {modType === 'NODES' && <select aria-label="GN 그룹" value={modGroup} onChange={(e) => setModGroup(e.target.value)}><option value="">그룹 고르기</option>{(scene.nodeGroups ?? []).map((g) => <option key={g} value={g}>{g}</option>)}</select>}
        <button disabled={busy || (modType === 'NODES' && !modGroup)} onClick={() => { const kind = MOD_KINDS.find((k) => k.type === modType)!; const name = freeName(kind.type === 'NODES' ? 'GeometryNodes' : kind.label.split('(')[1]?.replace(')', '') ?? kind.type, (n) => obj.modifiers.some((m) => m.name === n))
          run({ op: 'mod-add', object: obj.name, type: modType, name, ...(modType === 'NODES' ? { group: modGroup } : {}) }, `수정자 더하기: ${name}`) }}>수정자 더하기</button>
      </div>}
    </fieldset>}
    {ref && group && <fieldset aria-label={`그룹 ${group.name} 노드`}><legend>그룹 {group.name} 노드 더하기·빼기·끄기·설정</legend>
      <div role="group" aria-label="노드 더하기"><select aria-label="더할 노드" value={nodeType} onChange={(e) => setNodeType(e.target.value)}>{NODE_KINDS.map((k) => <option key={k.type} value={k.type}>{k.label}</option>)}</select>
        <button disabled={busy} onClick={() => { const label = NODE_KINDS.find((k) => k.type === nodeType)!.label.replace(/\(.*\)/, '').trim(), name = freeName(label, nodeTaken)
          const xs = group.nodes.map((n) => n.location[0]), ys = group.nodes.map((n) => n.location[1])
          run({ op: 'node-add', ref, type: nodeType, name, location: [xs.length ? (Math.min(...xs) + Math.max(...xs)) / 2 : 0, ys.length ? Math.min(...ys) - 220 : 0] }, `노드 더하기: ${name}`) }}>노드 더하기</button>
        <small className="muted"> 더한 뒤 위 '소켓 연결'에서 이어요</small></div>
      <ul>{group.nodes.map((n) => <li key={n.name} data-gn-struct={n.name}>{n.label || n.name} <small className="muted">{n.type}</small>
        <label style={{ marginLeft: 6 }}><input type="checkbox" aria-label={`노드 끄기 ${n.name}`} checked={!!n.mute} disabled={busy || n.type === 'NodeGroupInput' || n.type === 'NodeGroupOutput'} onChange={(e) => run({ op: 'node-mute', ref, node: n.name, mute: e.target.checked }, `노드 ${n.name} ${e.target.checked ? '끔' : '켬'}`)} />끔</label>
        {Object.entries(n.settings ?? {}).map(([prop, s]) => s && <select key={prop} aria-label={`${n.name} ${prop}`} value={s.value} disabled={busy} onChange={(e) => run({ op: 'node-setting', ref, node: n.name, prop: prop as 'operation', value: e.target.value }, `${n.name} ${prop} = ${e.target.value}`)}>{s.choices.map((c) => <option key={c} value={c}>{c}</option>)}</select>)}
        <button disabled={busy || !nodeAddable(n.type)} title={nodeAddable(n.type) ? '빼기 — 실행 취소로 값·연결까지 되살림' : '그룹 입출력·그룹·영역 노드는 빼지 않아요'} aria-label={`노드 빼기 ${n.name}`} onClick={() => run({ op: 'node-remove', ref, node: n.name }, `노드 빼기: ${n.name}`)}>빼기</button></li>)}</ul>
    </fieldset>}
    <div role="group" aria-label="물체 더하기"><select aria-label="더할 물체" value={objKind} onChange={(e) => setObjKind(e.target.value as ObjKind)}>{OBJ_KINDS.map((k) => <option key={k} value={k}>{OBJ_KIND_LABEL[k]}</option>)}</select>
      <button disabled={busy} onClick={() => { const name = freeName(`CW_${objKind}`, objTaken); run({ op: 'obj-add', kind: objKind, name, location: [0, 0, 0] }, `물체 더하기: ${name}`) }}>물체 더하기</button>
      <small className="muted"> 사람이 만든 메시 물체는 빼지 않아요(정점 자료를 정확히 되살릴 수 없음)</small></div>
    {note && <p role="status" aria-label="구조 고치기 결과">{note}</p>}
  </section>
}
