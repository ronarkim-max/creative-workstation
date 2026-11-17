/**
 * BLEND-EMBED-01(#112) 화면 상태: 결과에서 고른 물체의 '세부 수정' → 구조 보기의 '내장 Blender · Geometry Nodes' 탭(작품 문서 아님 · Undo 대상 아님).
 * view: 구조 보기로 넘어가 달라는 요청(App이 듣고 setView) — 탭과 보기 전환을 App.tsx를 키우지 않고 잇는다.
 */
import type { NodeId } from '../model/types.ts'

export interface BlendTarget { nodeId: NodeId; object: string; n: number }
let target: BlendTarget | null = null, n = 0
const listeners = new Set<() => void>(), viewers = new Set<(v: 'structure' | 'result') => void>()

export const blendTab = {
  get: (): BlendTarget | null => target,
  /** '세부 수정' — 그 물체의 GN 그룹을 연다(구조 보기로) */
  open(nodeId: NodeId, object: string) { target = { nodeId, object, n: ++n }; listeners.forEach((f) => f()); viewers.forEach((f) => f('structure')) },
  close() { if (!target) return; target = null; listeners.forEach((f) => f()) },
  subscribe(f: () => void) { listeners.add(f); return () => { listeners.delete(f) } },
  /** App: 보기 전환 요청 듣기 */
  onView(f: (v: 'structure' | 'result') => void) { viewers.add(f); return () => { viewers.delete(f) } },
  reset() { target = null; listeners.forEach((f) => f()) },
}
