/**
 * TRACE-01(노션 6절 "각 요소의 기여도와 근거 — 모든 매체") 식 그림 쪽: 결과 그림을 이루는 **레이어마다** "이 레이어를 빼면 그림이 얼마나 달라지나"를 잰다.
 * 3D(GN 꺼 보기 — loop/blend-trace.ts)·소리(주파수 대역 원인 — audio-selection)·TD와 같은 뜻: 원인을 빼고 다시 계산해 결과의 차이를 봄(등급 = 측정).
 * 계산: 화면과 같은 식(pictureRaster — CPU 기준 계산) + 같은 합성(compositeRasters)을 작은 격자에서. 몫(%)으로 나누지 않는다 — 곱하기·차이 합성은 더해지지 않는다.
 * 순서는 레이어 순서 그대로(점수 순위 아님). 그릴 수 없는 레이어는 이유와 함께(지어내지 않음).
 */
import { compositeRasters } from '../model/image-layers.ts'
import type { Project } from '../model/types.ts'
import { PICTURE_BG, pictureLayers, pictureRaster } from './expr-picture.ts'

export interface LayerContribution {
  edgeId: string; nodeId: string; label: string
  /** 뺐을 때 달라지는 정도: 화소 색 차이의 평균(0..1, 세 채널 평균 ÷ 255) — 잰 시각들의 평균 */
  meanDiff: number | null
  /** 뺐을 때 조금이라도 달라지는 화소의 비율(0..1) — 잰 시각들의 평균 */
  changedShare: number | null
  grade: 'measured'
  why: string
}
export const CONTRIBUTION_TIMES = [0, 0.5, 1] as const

export function layerContributions(p: Project, times: readonly number[] = CONTRIBUTION_TIMES, w = 48, h = 32): LayerContribution[] {
  const first = pictureLayers(p, times[0] ?? 0).layers
  const acc = first.map(() => ({ diff: 0, share: 0, n: 0, problem: null as string | null }))
  for (const t of times) {
    const layers = pictureLayers(p, t).layers
    if (layers.length !== first.length) continue
    const rasters = layers.map((l) => (l.problem ? l.problem : pictureRaster(l.source, l.x, t, 1 / 60, w, h)))
    const ok = layers.map((l, i) => ({ l, px: rasters[i]! })).filter((x): x is { l: typeof layers[number]; px: Uint8ClampedArray } => typeof x.px !== 'string')
    const comp = (skip: string | null) => compositeRasters(ok.filter((x) => x.l.edgeId !== skip).map((x) => ({ px: x.px, blend: x.l.blend ?? { mode: 'add', opacity: 1 } })), PICTURE_BG)
    const all = comp(null)
    for (const [i, l] of layers.entries()) {
      const r = rasters[i]!
      if (typeof r === 'string') { acc[i]!.problem = r; continue }
      const without = comp(l.edgeId)
      const a = all ?? bgRaster(w, h), b = without ?? bgRaster(w, h)
      let sum = 0, changed = 0
      for (let k = 0; k < a.length; k += 4) { const d = Math.abs(a[k]! - b[k]!) + Math.abs(a[k + 1]! - b[k + 1]!) + Math.abs(a[k + 2]! - b[k + 2]!); sum += d; if (d > 0) changed++ }
      acc[i]!.diff += sum / (w * h * 3 * 255); acc[i]!.share += changed / (w * h); acc[i]!.n++
    }
  }
  return first.map((l, i) => {
    const a = acc[i]!
    if (a.problem || !a.n) return { edgeId: l.edgeId, nodeId: l.id, label: l.label, meanDiff: null, changedShare: null, grade: 'measured', why: `잴 수 없음: ${a.problem ?? '레이어 구성이 시각마다 다름'}` }
    const d = a.diff / a.n, s = a.share / a.n
    return { edgeId: l.edgeId, nodeId: l.id, label: l.label, meanDiff: d, changedShare: s, grade: 'measured',
      why: s === 0 ? `빼도 그림이 그대로예요(${times.length}개 시각에서 잼) — 지금 합치는 방식·불투명도에서는 결과에 닿지 않음` : `빼면 화소의 ${(s * 100).toFixed(1)}%가 달라지고 색 차이 평균은 ${(d * 100).toFixed(2)}%(${times.length}개 시각 평균)` }
  })
}
function bgRaster(w: number, h: number): Uint8ClampedArray {
  const out = new Uint8ClampedArray(w * h * 4)
  for (let k = 0; k < out.length; k += 4) { out[k] = PICTURE_BG[0]; out[k + 1] = PICTURE_BG[1]; out[k + 2] = PICTURE_BG[2]; out[k + 3] = 255 }
  return out
}
