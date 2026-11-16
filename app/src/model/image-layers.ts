/**
 * IMAGE-LAYERS-01 — 결과에 그림 여러 장을 **레이어처럼** 쌓기(사용자 결정 2026-11-16 14:5x, 요청표 26 · PK-13).
 * 사용자 원문 맥락: "레이어처럼 여러 개 겹치기 (권장)" — 질문: 줄무늬·동그라미 그림을 포토샵 레이어처럼 겹치고, 합치는 방식(더하기·덮기·곱하기…)을 연결마다 고름(기본 더하기).
 *
 * 규칙(한 곳):
 *  - 레이어 순서 = 그 그림 입력으로 들어온 연결의 edgeOrder 순서. 맨 아래(첫 연결) = 바탕 레이어: 방식과 상관없이 **덮기**로 그린다(그 아래엔 그릴 것이 없음 —
 *    옛 작품의 한 장 그림이 픽셀까지 그대로). 위 레이어마다 Edge.layer(없으면 더하기 · 100%).
 *  - 합치는 식(Canvas 2D·W3C Compositing의 같은 이름 방식 — 아래 = Cb, 레이어 = Cs, 불투명도 = a, 0..1 색):
 *      over       C = Cs
 *      add        C = min(1, Cb + Cs)            (Canvas 'lighter')
 *      multiply   C = Cb · Cs
 *      screen     C = Cb + Cs − Cb · Cs
 *      difference C = |Cb − Cs|
 *    섞기: out = (1 − a) · Cb + a · C(방식). 단 add는 Canvas 'lighter'가 불투명도를 레이어 색에만 거는 식이라 out = min(1, Cb + a · Cs).
 *  - 레이어 수 상한 없음(표현에 상한 없음 원칙) — 무거움은 측정해 기록(문서).
 * 그림 입력을 여러 개 받게 하는 것은 연결할 때 `layer: true`로만(그때 결과 그림 입력을 multi + image-layers로 바꿈 — 같은 실행 취소 한 칸).
 * 그 밖의 `replace: true`(바꿔 끼우기)는 그대로 — 지금까지 바꿔 끼우던 길(잘라 붙이기·도구·합치기)의 뜻을 바꾸지 않는다.
 */
import type { BlendMode, Edge, GraphNode, InputPort, LayerBlend, Port } from './types.ts'

export const BLEND_MODES: readonly BlendMode[] = ['add', 'over', 'multiply', 'screen', 'difference']
export const BLEND_LABEL: Readonly<Record<BlendMode, string>> = { add: '더하기', over: '덮기', multiply: '곱하기', screen: '스크린', difference: '차이' }
/** Canvas 2D globalCompositeOperation 이름 */
export const BLEND_CANVAS_OP: Readonly<Record<BlendMode, 'lighter' | 'source-over' | 'multiply' | 'screen' | 'difference'>> = { add: 'lighter', over: 'source-over', multiply: 'multiply', screen: 'screen', difference: 'difference' }
export const DEFAULT_LAYER: LayerBlend = { mode: 'add', opacity: 1 }

export function layerProblem(b: unknown): string | null {
  if (typeof b !== 'object' || b === null || Array.isArray(b)) return '레이어 설정은 { mode, opacity }'
  const r = b as Record<string, unknown>
  for (const k of Object.keys(r)) if (k !== 'mode' && k !== 'opacity') return `모르는 칸 ${JSON.stringify(k).slice(0, 40)}`
  if (!BLEND_MODES.includes(r.mode as BlendMode)) return `방식은 ${BLEND_MODES.join('·')} 중 하나`
  if (typeof r.opacity !== 'number' || !Number.isFinite(r.opacity) || r.opacity < 0 || r.opacity > 1) return '불투명도는 0..1'
  return null
}

/** 이 노드의 이 입력이 결과 그림 입력인가(출력 노드 · image) */
export const isResultImageInput = (n: GraphNode | undefined, portId: string): boolean => !!n && n.kind === 'output' && n.ports.some((p) => p.id === portId && p.direction === 'in' && p.domain === 'image')

/** 연결할 때 layer: true면 결과 그림 입력을 레이어 입력으로(바뀐 포트 — 이미 그렇거나 결과 그림 입력이 아니면 null) */
export function layeredPort(n: GraphNode, portId: string): InputPort | null {
  if (!isResultImageInput(n, portId)) return null
  const p = n.ports.find((q) => q.id === portId) as Port & InputPort
  if (p.accepts === 'multi' && p.combine === 'image-layers') return null
  return { ...p, accepts: 'multi', combine: 'image-layers' }
}

/** 한 그림 입력으로 들어온 연결들(edgeOrder 순 = 레이어 순, 맨 아래 먼저) */
export function layerEdges(edges: Readonly<Record<string, Edge>>, edgeOrder: readonly string[], nodeId: string, portId: string): Edge[] {
  return edgeOrder.map((id) => edges[id]).filter((e): e is Edge => !!e && e.target.nodeId === nodeId && e.target.portId === portId)
}

/** 레이어 한 칸 위(+1)·아래(−1)로: 같은 입력의 연결끼리만 자리를 바꾼 새 edgeOrder(다른 연결의 상대 순서는 그대로). 못 옮기면 null */
export function movedOrder(edgeOrder: readonly string[], layerIds: readonly string[], edgeId: string, dir: -1 | 1): string[] | null {
  const i = layerIds.indexOf(edgeId), j = i + dir
  if (i < 0 || j < 0 || j >= layerIds.length) return null
  const swapped = [...layerIds]; [swapped[i], swapped[j]] = [swapped[j]!, swapped[i]!]
  const slot = new Set(layerIds); let k = 0
  return edgeOrder.map((id) => (slot.has(id) ? swapped[k++]! : id))
}

/** 0..1 색 한 칸을 레이어 방식으로 섞음(위 주석의 식 — CPU 기준. GPU/Canvas가 같은 이름 방식으로 그린다) */
export function blendChannel(cb: number, cs: number, mode: BlendMode, a: number): number {
  if (mode === 'add') return Math.min(1, cb + a * cs)
  const c = mode === 'over' ? cs : mode === 'multiply' ? cb * cs : mode === 'screen' ? cb + cs - cb * cs : Math.abs(cb - cs)
  return (1 - a) * cb + a * c
}

/** RGBA(0..255, 불투명) 레이어들을 쌓은 결과 — 맨 아래는 덮기(불투명도 a면 바탕 bg와 섞음). CPU 기준·시험용 */
export function compositeRasters(layers: readonly { px: Uint8ClampedArray; blend: LayerBlend }[], bg: readonly [number, number, number]): Uint8ClampedArray | null {
  if (!layers.length) return null
  const n = layers[0]!.px.length, out = new Float64Array(n)
  for (let k = 0; k < n; k += 4) { out[k] = bg[0] / 255; out[k + 1] = bg[1] / 255; out[k + 2] = bg[2] / 255; out[k + 3] = 1 }
  layers.forEach((l, li) => {
    const mode: BlendMode = li === 0 ? 'over' : l.blend.mode
    for (let k = 0; k < n; k += 4) for (let c = 0; c < 3; c++) out[k + c] = blendChannel(out[k + c]!, l.px[k + c]! / 255, mode, l.blend.opacity)
  })
  const r = new Uint8ClampedArray(n)
  for (let k = 0; k < n; k++) r[k] = Math.round(out[k]! * 255)
  return r
}
