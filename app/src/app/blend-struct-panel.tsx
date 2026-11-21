/**
 * BLEND-ALL-01(사용자 2026-11-18 22:07 "앞으로는 기본적으로 블렌더를 실행하지 않고 우리 앱 안에 있는 블렌더로 전부 다 하는 걸로 하자"):
 * 구조 보기 '내장 Blender' 탭 안의 **구조 고치기** — 노드 더하기·빼기·끄기·설정 · 수정자 더하기·빼기·켜고 끄기·차례 · 재질 칸 · 기본 도형 물체 · 숨김 · 부모.
 * 편집마다 되돌리기를 사이드카에 먼저 묻고(장면은 그대로) 작품 명령 한 칸으로 넣는다 → 실행 취소 한 번 · 다시 열기 재생이 정확.
 * 새 엔진·새 패널 없이 기존 GN 편집 탭 아래 한 칸(ASSUMPTION BLEND-ALL-UI: 자리·낱말은 사람 확인 전 — 요청표 62와 같은 성격).
 * GN-NODES-01(사용자 2026-11-21 15:26 "노드 형식으로 바꿔야 돼"): 목록·양식이 아니라 **노드 그래프** — 물체 → 수정자(계산 차례) → 평가된 결과(blend-node-graph.tsx SceneGraph).
 *   물체·수정자 값과 단추는 노드 안에 · 노드(GN) 더하기·빼기·끄기·설정은 위 그룹 그래프의 노드 안으로 옮김. 편집 명령·되돌리기는 그대로.
 */
import { useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { isBlendNode } from '../model/blend.ts'
import { MOD_KINDS, OBJ_KINDS, OBJ_KIND_LABEL, type ObjKind, type StructEdit } from '../model/blend-struct.ts'
import { SceneGraph, type SceneActions } from './blend-node-graph.tsx'
import type { DocumentStore } from '../model/history.ts'
import type { NodeId, Project } from '../model/types.ts'
import { blendSync, dispatchStructEdit } from './blend-client.ts'
import { blendTab } from './blend-tab.ts'

const freeName = (base: string, taken: (n: string) => boolean) => { if (!taken(base)) return base; for (let i = 1; i < 999; i++) { const n = `${base}.${String(i).padStart(3, '0')}`; if (!taken(n)) return n } return `${base}.${Date.now()}` }

export function BlendStructPanel({ project, store }: { project: Project; store: DocumentStore }) {
  const target = useSyncExternalStore(blendTab.subscribe, blendTab.get)
  useSyncExternalStore(blendSync.subscribe, blendSync.version)
  const [note, setNote] = useState(''), [pending, setPending] = useState(false)
  const [modType, setModType] = useState(MOD_KINDS[0]!.type), [modGroup, setModGroup] = useState('')
  const [objKind, setObjKind] = useState<ObjKind>('cube')
  const actRef = useRef<SceneActions | null>(null)
  const act = useMemo<SceneActions>(() => ({ select: (...a) => actRef.current?.select(...a), hidden: (...a) => actRef.current?.hidden(...a), parent: (...a) => actRef.current?.parent(...a), material: (...a) => actRef.current?.material(...a), removeObject: (...a) => actRef.current?.removeObject(...a), modOn: (...a) => actRef.current?.modOn(...a), modMove: (...a) => actRef.current?.modMove(...a), modRemove: (...a) => actRef.current?.modRemove(...a), openGroup: (...a) => actRef.current?.openGroup(...a), openMaterial: (...a) => actRef.current?.openMaterial?.(...a) }), [])
  const ids = project.composition.nodeOrder.filter((id) => isBlendNode(project.composition.nodes[id]))
  const nodeId: NodeId | undefined = target && ids.includes(target.nodeId) ? target.nodeId : ids[ids.length - 1]
  const live = nodeId ? blendSync.live(nodeId) : null, scene = live?.scene
  if (!nodeId || !scene) return null
  const objects = scene.objects
  const meshes = objects.filter((o) => o.type === 'MESH')
  const objName = target?.nodeId === nodeId && objects.some((o) => o.name === target.object) ? target.object : (objects.find((o) => o.modifiers.some((m) => m.group)) ?? meshes[0] ?? objects[0])?.name
  const obj = objects.find((o) => o.name === objName)
  const opened = target?.nodeId === nodeId && target.object === obj?.name ? (obj?.modifiers.find((m) => m.group && m.name === target.modifier) ?? obj?.modifiers.find((m) => m.group))?.name : obj?.modifiers.find((m) => m.group)?.name
  const busy = live?.state !== 'ready' || pending
  const run = (edit: StructEdit, label: string) => {
    setPending(true); setNote('')
    void dispatchStructEdit(store, nodeId, edit, label).then((r) => { setPending(false); setNote(r.ok ? `${label} — 실행 취소 한 번으로 되돌려요` : `못 했어요 · ${r.why}`) })
  }
  const objTaken = (n: string) => objects.some((o) => o.name === n)
  actRef.current = {
    select: (o) => blendTab.open(nodeId, o),
    hidden: (o, viewport, render) => run({ op: 'set-hidden', object: o.name, viewport, render }, `${o.name} ${viewport !== !!o.hidden ? (viewport ? '숨김' : '보임') : `렌더 ${render ? '숨김' : '보임'}`}`),
    parent: (o, parent) => run({ op: 'set-parent', object: o.name, parent }, `${o.name} 부모 = ${parent || '없음'}`),
    material: (o, slot, material) => run({ op: 'set-material', object: o.name, slot, material }, `${o.name} 재질 ${slot + 1} = ${material || '비움'}`),
    removeObject: (o) => run({ op: 'obj-remove', object: o.name }, `물체 빼기: ${o.name}`),
    modOn: (object, modifier, on) => run({ op: 'mod-on', object, modifier, viewport: on, render: on }, `수정자 ${modifier} ${on ? '켬' : '끔'}`),
    modMove: (object, modifier, index) => run({ op: 'mod-move', object, modifier, index }, `수정자 차례: ${modifier} → ${index + 1}번째`),
    modRemove: (object, modifier) => run({ op: 'mod-remove', object, modifier }, `수정자 빼기: ${modifier}`),
    openGroup: (object, modifier) => { blendTab.open(nodeId, object, modifier); document.querySelector('[data-testid="gn-graph"]')?.scrollIntoView({ block: 'center' }) },
    openMaterial: (object, material) => { blendTab.openMaterial(nodeId, object, material); setTimeout(() => document.querySelector('[data-testid="mat-graph"]')?.scrollIntoView({ block: 'center' }), 0) },
  }
  return <section className="blend-struct" aria-label="내장 Blender 구조 고치기" data-blend-struct={obj?.name ?? ''}>
    <h4>장면 그래프 · 물체 → 수정자(계산 차례) → 평가된 결과 <small className="muted">내장 Blender의 실제 구조(Blender 창 없이)</small></h4>
    <div className="gn-toolbar">
      {obj?.type === 'MESH' && <span role="group" aria-label={`${obj.name} 수정자 더하기`}>
        <select aria-label="더할 수정자" value={modType} onChange={(e) => setModType(e.target.value)}>{MOD_KINDS.map((k) => <option key={k.type} value={k.type}>{k.label}</option>)}</select>
        {modType === 'NODES' && <select aria-label="GN 그룹" value={modGroup} onChange={(e) => setModGroup(e.target.value)}><option value="">그룹 고르기</option>{(scene.nodeGroups ?? []).map((g) => <option key={g} value={g}>{g}</option>)}</select>}
        <button disabled={busy || (modType === 'NODES' && !modGroup)} title={`고른 물체 ${obj.name}의 수정자 줄 끝에 더해요`} onClick={() => { const kind = MOD_KINDS.find((k) => k.type === modType)!; const name = freeName(kind.type === 'NODES' ? 'GeometryNodes' : kind.label.split('(')[1]?.replace(')', '') ?? kind.type, (n) => obj.modifiers.some((m) => m.name === n))
          run({ op: 'mod-add', object: obj.name, type: modType, name, ...(modType === 'NODES' ? { group: modGroup } : {}) }, `수정자 더하기: ${name}`) }}>수정자 더하기</button></span>}
      <span role="group" aria-label="물체 더하기"><select aria-label="더할 물체" value={objKind} onChange={(e) => setObjKind(e.target.value as ObjKind)}>{OBJ_KINDS.map((k) => <option key={k} value={k}>{OBJ_KIND_LABEL[k]}</option>)}</select>
        <button disabled={busy} onClick={() => { const name = freeName(`CW_${objKind}`, objTaken); run({ op: 'obj-add', kind: objKind, name, location: [0, 0, 0] }, `물체 더하기: ${name}`) }}>물체 더하기</button></span>
      <small className="muted">물체 노드를 누르면 그 줄이 펼쳐져요 · 사람이 만든 메시 물체는 빼지 않아요(정점 자료를 정확히 되살릴 수 없음)</small>
    </div>
    <SceneGraph scene={scene} selected={obj?.name} busy={busy} act={act} measures={live?.measures ?? []} opened={opened} />
    {note && <p role="status" aria-label="구조 고치기 결과">{note}</p>}
  </section>
}
