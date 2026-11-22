/**
 * RT-VIEW-01 RT4: 머리 없는 Chromium 안에서 **앱과 같은 실시간 그리기 코드**(src/app/blend-gl.ts createRenderer)로 사이드카 evaluate 답 한 장을 그린다.
 * rt-compare.ts가 rolldown으로 묶어 페이지에 넣음. 시점 = 장면 카메라(blend-orbit cameraMatrices — 앱 '카메라 보기'와 같은 함수).
 * RT2가 렌더러를 넓히면(장면 빛·재질·세계 — 계약 RtMaterial/RtLight/RtWorld) 그 손잡이가 있을 때만 부른다(setScene · 없으면 지금처럼 스튜디오 빛 — 그대로 표시).
 */
import { createRenderer } from '../src/app/blend-gl.ts'
import { cameraMatrices } from '../src/app/blend-orbit.ts'
import { fitOf } from '../src/app/blend-view.ts'
import type { EvaluatedMesh } from '../src/loop/blend-sidecar.ts'

interface Reply { meshes: EvaluatedMesh[]; cameras?: { name: string; active: boolean; type: string; matrix: number[]; frame: number[][] }[]; materials?: unknown[]; lights?: unknown[]; world?: unknown; frame?: number }
type Ext = { setScene?(s: { materials?: unknown[]; lights?: unknown[]; world?: unknown; frame?: number; time?: number }): void; drawFrames?: number }

;(globalThis as unknown as { rtRender: unknown }).rtRender = async (url: string, w: number, h: number, extra: { hide?: string[]; time?: number } = {}) => {
  const res = await fetch(url), reply = await res.json() as Reply
  const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h; document.body.appendChild(canvas)
  const r = createRenderer(canvas)
  if (!r) return { error: 'webgl2 없음' }
  const meshes = reply.meshes.filter((m) => m.indices?.length && !(extra.hide ?? []).includes(m.object)).map((m) => ({ ...m, positions: new Float32Array(m.positions as number[]), indices: new Uint32Array(m.indices as number[]), ...(m.normals ? { normals: new Float32Array(m.normals as number[]) } : {}) }))
  const t0 = performance.now()
  r.setMeshes(meshes)
  const ext = r as unknown as Ext, scene = typeof ext.setScene === 'function'
  if (scene) ext.setScene!({ materials: reply.materials, lights: reply.lights, world: reply.world, frame: reply.frame, time: extra.time })
  const cam = reply.cameras?.find((c) => c.active) ?? reply.cameras?.[0]
  if (!cam) return { error: '장면 카메라 없음' }
  const m = cameraMatrices(cam, w, h, fitOf(meshes))
  if (!m) return { error: '카메라 행렬 실패' }
  const t1 = performance.now()
  // 여러 번 그려 시간(소프트웨어 GL이라 PC 속도가 아님 — 참고만) · 마지막 그림을 읽음(같은 작업 안에서 toDataURL → 그린 버퍼가 남아 있음)
  const n = 3; let png = ''
  for (let i = 0; i < n; i++) { r.draw({ view: m.view, proj: m.proj, grid: false }); if (i === n - 1) png = canvas.toDataURL('image/png') }
  const t2 = performance.now()
  return { png, uploadMs: t1 - t0, drawMs: (t2 - t1) / n, triangles: r.triangles, sceneLights: scene, camera: cam.name, objects: meshes.map((x) => x.object) }
}
