/**
 * PERF-LINK-01: 화면 쪽 손잡이 — 3D 뷰포트 그리기를 일꾼 스레드(blend-gl-worker.ts)로. 모양은 blend-gl.ts GlRenderer 그대로(뷰포트는 몰라도 됨).
 * 메시는 처음 보는 객체만 보냄(형식 배열은 복사 — 화면의 메시는 고르기·원인 추적이 계속 씀) · 같은 객체는 번호만 → 일꾼이 그 메시 그대로 → GPU 버퍼 재사용.
 * 일꾼·OffscreenCanvas WebGL2가 안 되는 곳(시험 환경 jsdom 등)은 null → 뷰포트가 예전처럼 화면 스레드에서 그림(blend-gl.ts).
 */
import type { EvaluatedMesh } from '../loop/blend-sidecar.ts'
import { glStats, type GlFrame, type GlRenderer, type RtMode } from './blend-gl.ts'
import type { RtStats } from './blend-rt-renderer.ts'
import { rtDebug, rtDiag, type RtDiag } from './blend-rt-debug.ts'
import { boxWorkerUrl } from './js-box.ts'
import workerFile from './blend-gl-worker.ts?worker&url'

const dev = !!(import.meta as { env?: { DEV?: boolean } }).env?.DEV
/** 일꾼 쪽 수(진단 — __cwGl.worker) */
export const glWorkerStats: { setMs: number; setMaxMs: number; drawMs: number; uploads: number; uploadBytes: number; draws: number; /** RT-VIEW-01: 장면 빛 렌더 수(일꾼이 잰 것) */ rt: RtStats | null; /** RT-BLANK-01 */ rtIssue: string | null; rtMode: RtMode } = { setMs: 0, setMaxMs: 0, drawMs: 0, uploads: 0, uploadBytes: 0, draws: 0, rt: null, rtIssue: null, rtMode: 'full' }

/** 보기 전환 멈춤 4단계(11-26 프로파일): 됨/안 됨은 창에서 한 번만 잼 — 잴 때마다 OffscreenCanvas WebGL2 문맥을 새로 만들었음(GPU 프로세스와 동기 · 버리지도 않음) */
let probed: boolean | undefined
/** 됨·안 됨이 분명하면 기억 · 재다가 예외가 나면(잠깐의 GPU 문제일 수 있음) 기억하지 않고 다음에 다시 잼(Codex 5차) */
function canOffscreen(): boolean { if (probed !== undefined) return probed; const r = probeOffscreen(); if (r !== null) probed = r; return !!r }
function probeOffscreen(): boolean | null {
  try {
    if (typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined' || typeof HTMLCanvasElement === 'undefined' || !('transferControlToOffscreen' in HTMLCanvasElement.prototype)) return false
    return !!new OffscreenCanvas(1, 1).getContext('webgl2')
  } catch { return null }
}

/** 일꾼 그리기 손잡이 · 안 되면 null(이때 캔버스는 그대로 — 화면 스레드 그리기를 쓸 수 있음). ready = 일꾼이 WebGL2를 열었나 */
export function createRemoteRenderer(canvas: HTMLCanvasElement, onReady: (ok: boolean) => void): GlRenderer | null {
  if (!canOffscreen()) return null
  let w: Worker
  try { w = new Worker(boxWorkerUrl(workerFile), { name: 'cw-blend-gl', type: dev ? 'module' : 'classic' }) } catch { return null }
  let off: OffscreenCanvas
  try { off = canvas.transferControlToOffscreen() } catch { w.terminate(); return null }
  w.onmessage = (e: MessageEvent<{ t: string; ok?: boolean; diag?: RtDiag } & Partial<typeof glWorkerStats>>) => {
    const m = e.data
    if (m.t === 'ready') onReady(!!m.ok)
    else if (m.t === 'stats') Object.assign(glWorkerStats, { setMs: m.setMs, setMaxMs: m.setMaxMs, drawMs: m.drawMs, uploads: m.uploads, uploadBytes: m.uploadBytes, draws: m.draws, rt: m.rt ?? null, rtIssue: m.rtIssue ?? null, rtMode: m.rtMode ?? 'full' })
    if (m.t === 'stats' && m.diag) { const { debug: _d, ...rest } = m.diag; Object.assign(rtDiag, rest) } // RT-TDR-01 일꾼 쪽 진단 수 → 화면 스레드(__cwRt.stats())
  }
  w.onerror = () => onReady(false)
  w.postMessage({ t: 'debug', d: rtDebug.get() }) // RT-TDR-01: 처음 길을 만들기 전에 시험 설정 · 늦게 오면 바뀔 때마다
  w.postMessage({ t: 'init', canvas: off }, [off])
  const unsub = rtDebug.subscribe((d) => w.postMessage({ t: 'debug', d }))
  const keys = new WeakMap<EvaluatedMesh, number>()
  let next = 1, tris = 0, size = { w: canvas.width, h: canvas.height }
  return {
    thread: 'worker',
    get triangles() { return tris },
    setMeshes(meshes) {
      const t0 = performance.now()
      const list: { key: number; mesh?: EvaluatedMesh }[] = []
      let bytes = 0
      tris = 0
      for (const m of meshes) {
        tris += m.indices.length / 3
        let k = keys.get(m)
        if (k !== undefined) { list.push({ key: k }); continue }
        k = next++; keys.set(m, k)
        // 일꾼이 그릴 것만(점·삼각형·법선·재질·부드러움 · RT-VIEW-01 재질 칸·삼각형마다 칸·점마다 방출) — 변환·출처 등은 화면이 씀
        // RT-Q2: 예전엔 materials·faceMaterial을 빠뜨려 PC(일꾼 스레드)에서 물체마다 재질 하나로 그림(결정 속 금·균열도 결정 재질) — VM 대조(화면 스레드)와 달랐음
        const mesh: EvaluatedMesh = { object: m.object, positions: m.positions, indices: m.indices, ...(m.normals ? { normals: m.normals } : {}), ...(m.material ? { material: m.material } : {}), ...(m.smooth !== undefined ? { smooth: m.smooth } : {}),
          ...(m.materials ? { materials: m.materials } : {}), ...(m.faceMaterial ? { faceMaterial: m.faceMaterial } : {}), ...(m.vertexEmission ? { vertexEmission: m.vertexEmission, ...(m.vertexEmissionMaterial ? { vertexEmissionMaterial: m.vertexEmissionMaterial } : {}) } : {}),
          ...(m.vertexScalar ? { vertexScalar: m.vertexScalar, ...(m.vertexScalarName ? { vertexScalarName: m.vertexScalarName } : {}) } : {}), ...(m.props ? { props: m.props } : {}) } // TIDE-SKILLS2-01
        bytes += (m.positions.length + m.indices.length + (m.normals?.length ?? 0)) * 4
        list.push({ key: k, mesh })
      }
      w.postMessage({ t: 'meshes', list })
      const d = performance.now() - t0
      glStats.uploads += list.filter((x) => x.mesh).length; glStats.uploadBytes += bytes; glStats.setMs += d; glStats.setMaxMs = Math.max(glStats.setMaxMs, d)
    },
    resize(pw, ph) { size = { w: pw, h: ph } },
    get rt() { return glWorkerStats.rt },
    get rtIssue() { return glWorkerStats.rtIssue },
    get rtMode() { return glWorkerStats.rtMode },
    setScene(s) { w.postMessage({ t: 'scene', scene: s }) },
    setTier(t) { w.postMessage({ t: 'tier', tier: t }) },
    draw(f: GlFrame) {
      const t0 = performance.now()
      glStats.draws++
      w.postMessage({ t: 'draw', f: { view: f.view, proj: f.proj, ...(f.preview?.size ? { preview: f.preview } : {}), selected: f.selected ?? null, also: f.also ? [...f.also] : [], grid: f.grid, ...(f.time !== undefined ? { time: f.time } : {}), ...(f.track ? { track: f.track } : {}) }, w: size.w, h: size.h })
      const d = performance.now() - t0; glStats.drawMs += d; glStats.drawMaxMs = Math.max(glStats.drawMaxMs, d)
    },
    dispose() { unsub(); w.postMessage({ t: 'dispose' }); setTimeout(() => w.terminate(), 100) },
  }
}
;(globalThis as unknown as { __cwGl?: Record<string, unknown> }).__cwGl!.worker = glWorkerStats
