/**
 * PERF-LINK-01: 3D 뷰포트 그리기 일꾼 스레드. 화면이 넘긴 캔버스(OffscreenCanvas)에 blend-gl.ts 그리기를 **그대로** 쓴다(같은 셰이더·같은 바뀐 것만 올리기).
 * 왜: 진짜 작품(Tidewell) 재생 중 화면 스레드를 몇 초씩 붙잡은 것이 WebGL 메시 올리기(bufferData/bufferSubData — GPU 쪽이 밀리면 그 자리에서 기다림)였음.
 * 여기서 기다리면 화면(누르기·타임라인·잇기 숫자)은 멈추지 않는다. 메시는 화면이 새것만 보냄(key로 같은 메시 객체를 다시 씀 → GPU 버퍼 재사용).
 * 받는 것: init{canvas} · meshes{list:[{key, mesh?}]} · draw{f, w, h} · dispose. 보내는 것: ready{ok} · stats{setMs, setMaxMs, drawMs, uploads, uploadBytes}.
 */
import type { EvaluatedMesh } from '../loop/blend-sidecar.ts'
import { createRenderer, glStats, type GlFrame, type GlRenderer } from './blend-gl.ts'
import type { RtScene } from './blend-rt-scene.ts'
import { rtDebug, rtDiagSnapshot, type RtDebug } from './blend-rt-debug.ts'

const scope = self as unknown as { postMessage(m: unknown): void; onmessage: ((e: { data: Msg }) => void) | null }
type Msg =
  | { t: 'init'; canvas: OffscreenCanvas }
  | { t: 'meshes'; list: { key: number; mesh?: EvaluatedMesh }[] }
  | { t: 'draw'; f: GlFrame; w: number; h: number }
  | { t: 'dispose' }
  | { t: 'scene'; scene: RtScene | null } | { t: 'tier'; tier: 'high' | 'mid' | 'low' | null }
  | { t: 'debug'; d: RtDebug } // RT-TDR-01 시험 설정(CW_RT_OFF·CW_RT_FORCE — 화면 스레드가 데스크톱에서 받은 것)
let r: GlRenderer | null = null, canvas: OffscreenCanvas | null = null
let have = new Map<number, EvaluatedMesh>()
setInterval(() => { if (r?.rt || r?.rtIssue) report() }, 1000)
let pending: GlFrame | null = null, size = { w: 1, h: 1 }, scheduled = false
// 그리기는 다음 틱에 마지막 것 하나만(메시 올리기가 밀려 있는 동안 쌓인 그리기 요청을 하나로)
const flush = () => { scheduled = false; if (!r || !canvas || !pending) return; if (canvas.width !== size.w || canvas.height !== size.h) { canvas.width = size.w; canvas.height = size.h } r.draw(pending); pending = null; report() }
const report = () => scope.postMessage({ t: 'stats', setMs: glStats.setMs, setMaxMs: glStats.setMaxMs, drawMs: glStats.drawMs, uploads: glStats.uploads, uploadBytes: glStats.uploadBytes, draws: glStats.draws, rt: r?.rt ? { ...r.rt, ...(r.rt.health ? { health: { ...r.rt.health } } : {}) } : null, rtIssue: r?.rtIssue ?? null, rtMode: r?.rtMode ?? 'full', diag: rtDiagSnapshot() })
scope.onmessage = (e) => {
  const m = e.data
  if (m.t === 'debug') { rtDebug.set(m.d); report(); return }
  if (m.t === 'init') { canvas = m.canvas; r = createRenderer(canvas); scope.postMessage({ t: 'ready', ok: !!r }); return }
  if (!r) return
  if (m.t === 'meshes') {
    const next = new Map<number, EvaluatedMesh>(), list: EvaluatedMesh[] = []
    for (const x of m.list) { const mesh = x.mesh ?? have.get(x.key); if (!mesh) continue; next.set(x.key, mesh); list.push(mesh) }
    have = next; r.setMeshes(list); report()
  } else if (m.t === 'draw') { pending = m.f; size = { w: m.w, h: m.h }; if (!scheduled) { scheduled = true; setTimeout(flush, 0) } }
  else if (m.t === 'scene') { r.setScene?.(m.scene); report() } // RT-VIEW-01: 장면 빛 묶음 · 물결이 있으면 일꾼이 스스로 다시 그림(stats는 1초마다)
  else if (m.t === 'tier') r.setTier?.(m.tier)
  else if (m.t === 'dispose') { r.dispose(); r = null; have.clear() }
}
