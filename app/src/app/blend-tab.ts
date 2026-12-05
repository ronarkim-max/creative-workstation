/**
 * BLEND-EMBED-01(#112) 화면 상태: 결과에서 고른 물체의 '세부 수정' → 구조 보기의 '내장 Blender · Geometry Nodes' 탭(작품 문서 아님 · Undo 대상 아님).
 * view: 구조 보기로 넘어가 달라는 요청(App이 듣고 setView) — 탭과 보기 전환을 App.tsx를 키우지 않고 잇는다.
 */
import type { NodeId, Project } from '../model/types.ts'
import { isBlendNode } from '../model/blend.ts'

/**
 * PK-02(R4 · 새 장·장면 바꾸기 뒤 그림과 구조): 결과 화면이 그리는 장면 = 작품의 마지막 내장 Blender 장면 노드(BlendStageLayer). 구조 보기의 칸들
 * (장면 그래프·GN·재질·원인 추적)도 **같은 장면**을 본다 — 예전엔 전에 고른 물체(target)의 노드를 붙잡아, 다른 .blend를 가져오면 그림은 새 장면인데 구조는 옛 장면
 * (사이드카에는 이미 다른 사본이 열려 있어 그 칸의 값은 낡은 읽기)이었음. 고른 물체(target)는 그 장면 노드일 때만 쓴다.
 */
export function shownBlendNode(project: Project): NodeId | undefined {
  const order = project.composition.nodeOrder
  for (let i = order.length - 1; i >= 0; i--) if (isBlendNode(project.composition.nodes[order[i]!])) return order[i]
  return undefined
}

/** modifier·path = GN-NODES-01: 장면 그래프에서 고른 GN 수정자 · 그 그룹 안에서 들어간 그룹 노드들의 그룹 이름(빵부스러기) */
/** material·mpath = MAT-NODES-01: 열어 둔 재질의 셰이더 노드 트리 · 그 안에서 들어간 그룹 노드들(읽기만) */
export interface BlendTarget { nodeId: NodeId; object: string; n: number; modifier?: string; path?: string[]; material?: string; mpath?: string[] }
/** MAT-NODES-01: 구조 탭이 지금 보이는 노드 그래프 — Geometry Nodes 아니면 재질(셰이더) */
export type BlendGraphKind = 'gn' | 'mat'
let target: BlendTarget | null = null, n = 0, kind: BlendGraphKind = 'gn'
const listeners = new Set<() => void>(), viewers = new Set<(v: 'structure' | 'result') => void>()

export const blendTab = {
  get: (): BlendTarget | null => target,
  /** '세부 수정' — 그 물체의 GN 그룹을 연다(구조 보기로) */
  open(nodeId: NodeId, object: string, modifier?: string) { target = { nodeId, object, n: ++n, ...(modifier ? { modifier } : {}), ...(target?.nodeId === nodeId && target.material ? { material: target.material } : {}) }; kind = 'gn'; listeners.forEach((f) => f()); viewers.forEach((f) => f('structure')) },
  /** MAT-NODES-01: 그 재질의 노드 그래프를 연다(구조 보기 · 재질 쪽으로) */
  openMaterial(nodeId: NodeId, object: string, material: string) { target = { ...(target?.nodeId === nodeId && target.object === object ? target : { nodeId, object }), nodeId, object, n: ++n, material, mpath: [] }; kind = 'mat'; listeners.forEach((f) => f()); viewers.forEach((f) => f('structure')) },
  enterMat(group: string) { if (!target) return; target = { ...target, mpath: [...(target.mpath ?? []), group] }; listeners.forEach((f) => f()) },
  leaveMat(depth: number) { if (!target) return; target = { ...target, mpath: (target.mpath ?? []).slice(0, depth) }; listeners.forEach((f) => f()) },
  kind: (): BlendGraphKind => kind,
  setKind(k: BlendGraphKind) { if (kind === k) return; kind = k; listeners.forEach((f) => f()) },
  /** GN-NODES-01: 그룹 노드 안으로(보기 전환·탭 요청 없이 — n 그대로) · depth까지 되돌아가기(0 = 수정자의 그룹) */
  enter(group: string) { if (!target) return; target = { ...target, path: [...(target.path ?? []), group] }; listeners.forEach((f) => f()) },
  leave(depth: number) { if (!target) return; target = { ...target, path: (target.path ?? []).slice(0, depth) }; listeners.forEach((f) => f()) },
  close() { if (!target) return; target = null; listeners.forEach((f) => f()) },
  subscribe(f: () => void) { listeners.add(f); return () => { listeners.delete(f) } },
  /** App: 보기 전환 요청 듣기 */
  onView(f: (v: 'structure' | 'result') => void) { viewers.add(f); return () => { viewers.delete(f) } },
  reset() { target = null; kind = 'gn'; listeners.forEach((f) => f()) },
}
