/**
 * D8-B·C: 사이드카 `mesh` 요청 — 물체 하나의 실제 기본 메시(지금 장면에서 읽은 값 — 지어내지 않음) · tryEdit = 위상 연산을 버릴 사본에서 미리 시험(장면은 그대로).
 * 작품 기록이 사이드카에 다 들어가고 맞춤이 쉬는 장면에서만(blendSync.steady). 부르는 때: 편집 모드에 들어갈 때 · 확정·실행 취소 뒤 새 평가에 한 번 ·
 * 위상 연산 확정 전 미리 시험 한 번 · D8-OPS 연산 칸의 미리 보기(버릴 사본 — geometry, 값을 바꿀 때 한 번씩). 끌기 중에는 부르지 않음(D8-T08 — meshReads로 셈).
 */
import type { NodeId } from '../model/types.ts'
import type { MeshEdit, MeshRead } from '../model/blend-mesh.ts'
import { blendSync } from './blend-client.ts'

let reads = 0
export const meshReads = () => reads
export type MeshTry = { ok: true; counts: [number, number, number]; co?: number[]; edges?: number[] } | { ok: false; why: string }

export async function readMesh(nodeId: NodeId, object: string, tryEdit?: Extract<MeshEdit, { op: 'mesh-op' }>, geometry = false): Promise<{ ok: true; mesh: MeshRead } | { ok: true; try: MeshTry } | { ok: false; why: string }> {
  reads++
  const a = await blendSync.steady(nodeId, { type: 'mesh', object, ...(tryEdit ? { try: tryEdit, ...(geometry ? { geometry: true as const } : {}) } : {}) }, true)
  if (!a.ok) return a
  const r = a.r
  if (r.type !== 'mesh') return { ok: false, why: '메시 답이 아니에요' }
  if (r.try) return { ok: true, try: r.try }
  const { id: _i, gen: _g, ok: _o, type: _t, try: _y, ...mesh } = r
  return { ok: true, mesh }
}
