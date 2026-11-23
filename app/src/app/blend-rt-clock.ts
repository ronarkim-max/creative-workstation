/**
 * RT-VIEW-01 · RT3: 3D 뷰포트가 월드 시간을 매 화면 틱마다 따라가게 하는 고리(React 다시 그리기 없이 — 그리기만 다시).
 * 틱마다: 월드 시계의 지금 초 → blendRt.view(트랙 표본 · 지오메트리 프레임 메시 · 시간 미리보기 행렬) → 바뀌었으면 apply(뷰포트가 GPU에 넣고 다시 그림).
 * 작품이 바뀌면(편집·실행 취소) 열쇠를 다시 셈(blendRt.ensure) — 실시간 잇기 값은 작품을 바꾸지 않으니 0.2 s마다도 셈.
 */
import { useEffect, useRef, useSyncExternalStore } from 'react'
import type { EvaluatedMesh } from '../loop/blend-sidecar.ts'
import type { DocumentStore } from '../model/history.ts'
import type { NodeId } from '../model/types.ts'
import { worldClock } from '../loop/world-clock.ts'
import { blendRt, type RtStatus } from './blend-rt-run.ts'
import type { RtSample } from './blend-rt-time.ts'
import { rtGpu, TIER_KO, type RtGpu } from './blend-rt-view.ts'

export interface RtLayer { frame: number | null; geoFrame: number | null; meshes: readonly EvaluatedMesh[]; preview: Map<string, Float32Array>; sample: RtSample | null }

const sameList = (a: readonly EvaluatedMesh[], b: readonly EvaluatedMesh[]) => a.length === b.length && a.every((m, i) => m === b[i])
const sameMap = (a: Map<string, Float32Array>, b: Map<string, Float32Array>) => {
  if (a.size !== b.size) return false
  for (const [k, v] of a) { const w = b.get(k); if (!w || !v.every((x, i) => x === w[i])) return false }
  return true
}
const sameSample = (a: RtSample | null, b: RtSample | null) => a === b || (!!a && !!b && a.frame === b.frame)

/** 뷰포트가 부름: base = 맞춤 바퀴의 평가 메시 · apply = 바뀐 것 넣고 다시 그리기(meshesChanged면 GPU에 메시도) */
export function useRtTimeLayer(o: { nodeId: NodeId; store: DocumentStore | null | undefined; base: readonly EvaluatedMesh[]; apply: (l: RtLayer, meshesChanged: boolean) => void }) {
  const layer = useRef<RtLayer>({ frame: null, geoFrame: null, meshes: o.base, preview: new Map(), sample: null })
  const live = useRef(o)
  useEffect(() => { live.current = o })
  useEffect(() => {
    let raf = 0, stop = false, lastDoc: unknown = null, lastEnsure = 0, lastStatus = 0, lastBase: readonly EvaluatedMesh[] | null = null
    const hasRaf = typeof requestAnimationFrame === 'function'
    const tick = () => {
      if (stop) return
      const { nodeId, store, base, apply } = live.current
      const now = performance.now()
      const doc = store?.getSnapshot().document ?? null
      if (doc && (doc !== lastDoc || now - lastEnsure > 200)) { lastDoc = doc; lastEnsure = now; blendRt.ensure(doc, nodeId) }
      const w = worldClock.get()
      const v = blendRt.view(nodeId, w.positionSeconds, w.playing, base)
      const prev = layer.current
      const meshesChanged = !sameList(prev.meshes, v.meshes) || base !== lastBase
      lastBase = base
      if (meshesChanged || !sameMap(prev.preview, v.preview) || !sameSample(prev.sample, v.sample) || prev.geoFrame !== v.geoFrame) {
        layer.current = v
        apply(v, meshesChanged)
        blendRt.noteDraw(nodeId, now)
      } else layer.current = { ...prev, frame: v.frame }
      if (now - lastStatus > 250) { lastStatus = now; blendRt.refresh(nodeId, v.frame, v.geoFrame, now) }
      raf = hasRaf ? requestAnimationFrame(tick) : (setTimeout(tick, 33) as unknown as number)
    }
    tick()
    return () => { stop = true; if (hasRaf) cancelAnimationFrame(raf); else clearTimeout(raf) }
  }, [o.nodeId])
  return layer
}

/** 머리글 한 줄: "실시간(근사) · NN fps · 높음 · GPU x ms · 지오메트리 프레임 F" — 트랙을 받았을 때만(못 받으면 null — 예전 글 그대로). fps = 시간 때문에 다시 그린 횟수/초(재생 중) */
export function rtLabel(s: RtStatus | null, playing: boolean, gpu: RtGpu | null = null): string | null {
  if (!s || s.tracks !== 'ready') return null
  // fps: 렌더러가 재면 실제로 그린 장 수/초(RT-PC-A11Y-01 — 느린 GPU에서 요청 수가 더 큼), 못 재면 시간 때문에 다시 그리라 한 횟수/초(RT3)
  const parts = ['실시간(근사)', playing ? `${gpu ? gpu.fps : s.fps} fps` : '멈춤']
  // RT-PC-A11Y-01: 렌더러 품질 단계·GPU 한 장 시간(재지 못하면 뺌 — 지어내지 않음)도 글로
  if (gpu?.tier) parts.push(`${TIER_KO[gpu.tier] ?? gpu.tier}${gpu.gpuMs > 0 ? ` · GPU ${gpu.gpuMs} ms` : ''}`)
  if (s.geoTargets) parts.push(s.geoFrame !== null ? `지오메트리 프레임 ${s.geoFrame}${s.frame !== null && s.geoFrame !== s.frame ? `(지금 ${s.frame})` : ''}` : '지오메트리 계산 중…')
  if (gpu?.issue) parts.push(`화면 문제: ${gpu.issue}`) // RT-BLANK-01 — 빈 화면만 보는 일 없게 까닭을 글로
  if (gpu?.note) parts.push(gpu.note) // RT-TDR-01 시험으로 끈 항 · 줄인 것
  return parts.join(' · ')
}
/** RT-BLANK-01: 트랙이 아직 없어 rtLabel이 null일 때도 머리글 끝에 붙이는 까닭 */
export const rtIssueSuffix = (gpu: RtGpu | null) => `${gpu?.issue ? ` · 화면 문제: ${gpu.issue}` : ''}${gpu?.note ? ` · ${gpu.note}` : ''}`
export function useRtStatus(nodeId: NodeId): { status: RtStatus | null; playing: boolean; gpu: RtGpu | null } {
  const status = useSyncExternalStore(blendRt.subscribe, () => blendRt.status(nodeId))
  const playing = useSyncExternalStore(worldClock.subscribe, () => worldClock.get().playing)
  const gpu = useSyncExternalStore(rtGpu.subscribe, () => rtGpu.get(nodeId))
  return { status, playing, gpu }
}
