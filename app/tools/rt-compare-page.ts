/**
 * RT-VIEW-01 RT4: 머리 없는 Chromium 안에서 **앱과 같은 실시간 그리기 코드**(src/app/blend-gl.ts createRenderer)로 사이드카 evaluate 답 한 장을 그린다.
 * rt-compare.ts가 rolldown으로 묶어 페이지에 넣음. 시점 = 장면 카메라(blend-orbit cameraMatrices — 앱 '카메라 보기'와 같은 함수).
 * RT2가 렌더러를 넓히면(장면 빛·재질·세계 — 계약 RtMaterial/RtLight/RtWorld) 그 손잡이가 있을 때만 부른다(setScene · 없으면 지금처럼 스튜디오 빛 — 그대로 표시).
 */
import { createRenderer } from '../src/app/blend-gl.ts'
import { setRtShaderDefines } from '../src/app/blend-rt-shaders.ts'
import { cameraMatrices } from '../src/app/blend-orbit.ts'
import { fitOf } from '../src/app/blend-view.ts'
import type { EvaluatedMesh } from '../src/loop/blend-sidecar.ts'

interface Reply { meshes: EvaluatedMesh[]; bounce?: unknown; render?: { causticsRefractive?: boolean }; cameras?: { name: string; active: boolean; type: string; matrix: number[]; frame: number[][] }[]; materials?: unknown[]; lights?: unknown[]; world?: unknown; frame?: number
  view?: { transform?: string; look?: string; exposure?: number; gamma?: number } }
/** RT2 손잡이(blend-gl.ts GlRenderer.setScene · setTier — 계약 RtScene) · 없으면 스튜디오 빛 */
type Ext = { setScene?(s: unknown): void; setTier?(t: 'high' | 'mid' | 'low' | null): void; readonly rt?: unknown }

;(globalThis as unknown as { rtRender: unknown }).rtRender = async (url: string, w: number, h: number, extra: { hide?: string[]; time?: number; tier?: 'high' | 'mid' | 'low'; normals?: boolean; albedo?: boolean; linear?: boolean; lights?: string[]; noWorld?: boolean; noFog?: boolean; defines?: string[]; noBounce?: boolean; noCaustics?: boolean; noShadow?: string[] } = {}) => {
  const res = await fetch(url), reply = await res.json() as Reply
  setRtShaderDefines([...(extra.normals ? ['RT_NORMALS'] : extra.albedo ? ['RT_ALBEDO'] : extra.linear ? ['RT_LINEAR'] : []), ...(extra.defines ?? [])]) // TIDE-ROCK-01 법선 그림(안개 없이 — 겉면 법선만)
  if ((extra.normals || extra.albedo || extra.noFog) && reply.world && typeof reply.world === 'object') reply.world = { ...(reply.world as Record<string, unknown>), fog: undefined, fogVolumes: [] }
  // TIDE-LIGHT-01 빛 나누기: 이름 목록의 빛만 남김 · noWorld = 세계 색 0(Cycles 쪽 rt-cycles-lights.py와 같은 구성)
  if (extra.lights && Array.isArray(reply.lights)) reply.lights = (reply.lights as { name?: string }[]).filter((l) => extra.lights!.includes(String(l.name)))
  // TIDE-WATER-01: 그 빛의 그림자 끔(Cycles TW_NO_SHADOW와 같은 구성 — 그림자 지도가 몫을 잘못 가리는지 나눔)
  if (extra.noShadow && Array.isArray(reply.lights)) reply.lights = (reply.lights as { name?: string }[]).map((l) => extra.noShadow!.includes(String(l.name)) ? { ...l, shadow: false } : l)
  if (extra.noWorld && reply.world && typeof reply.world === 'object') reply.world = { ...(reply.world as Record<string, unknown>), color: [0, 0, 0] }
  const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h; document.body.appendChild(canvas)
  const r = createRenderer(canvas)
  if (!r) return { error: 'webgl2 없음' }
  const meshes = reply.meshes.filter((m) => m.indices?.length && !(extra.hide ?? []).includes(m.object)).map((m) => ({ ...m, positions: new Float32Array(m.positions as number[]), indices: new Uint32Array(m.indices as number[]), ...(m.normals ? { normals: new Float32Array(m.normals as number[]) } : {}) }))
  const t0 = performance.now()
  r.setMeshes(meshes)
  const ext = r as unknown as Ext, scene = typeof ext.setScene === 'function'
  const has = Array.isArray(reply.materials) || Array.isArray(reply.lights) || !!reply.world
  if (scene && has) { ext.setScene!({ materials: reply.materials ?? [], lights: reply.lights ?? [], world: reply.world ?? { color: [0, 0, 0], strength: 0 }, ...(reply.bounce && !extra.noBounce ? { bounce: reply.bounce } : {}), ...(typeof reply.render?.causticsRefractive === 'boolean' && !extra.noCaustics ? { causticsRefractive: reply.render.causticsRefractive } : {}), ...(reply.view ? { exposure: reply.view.exposure, look: reply.view.look, view: reply.view } : {}) }); ext.setTier?.(extra.tier ?? 'high') } // 단계는 파이프라인이 생긴 뒤(setScene 안에서 만듦) — 대조는 '높음' 고정(자동 단계가 소프트웨어 GL에서 낮추지 않게)
  const cam = reply.cameras?.find((c) => c.active) ?? reply.cameras?.[0]
  if (!cam) return { error: '장면 카메라 없음' }
  const m = cameraMatrices(cam, w, h, fitOf(meshes))
  if (!m) return { error: '카메라 행렬 실패' }
  const t1 = performance.now()
  // 여러 번 그려 시간(소프트웨어 GL이라 PC 속도가 아님 — 참고만) · 마지막 그림을 읽음(같은 작업 안에서 toDataURL → 그린 버퍼가 남아 있음)
  const n = 3; let png = ''
  for (let i = 0; i < n; i++) { r.draw({ view: m.view, proj: m.proj, grid: false, ...(extra.time !== undefined ? { time: extra.time } : {}) } as Parameters<typeof r.draw>[0]); if (i === n - 1) png = canvas.toDataURL('image/png') }
  const t2 = performance.now()
  return { png, uploadMs: t1 - t0, drawMs: (t2 - t1) / n, triangles: r.triangles, sceneLights: scene && has, stats: ext.rt ?? null, camera: cam.name, objects: meshes.map((x) => x.object) }
}
