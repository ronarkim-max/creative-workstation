/**
 * EXPR-PICTURE-01 — **식 그림**: 사람·AI가 글로 쓴 식이 결과 화면의 **픽셀마다** 값을 계산해 그림이 된다(ADR-02 ②의 그림 쪽, 사용자 승인 2026-11-13 07:2x · 21번 (가) 확정 2026-11-13 20:13).
 *
 * 같은 식 언어(model/expr.ts)를 쓴다 — 자바스크립트·셰이더 글을 받지 않는다(받는 것은 식 글뿐, 셰이더는 앱이 식에서 만든다 · model/expr-glsl.ts).
 *  - u = 가로 위치, v = 세로 위치(0~1, 칸의 가운데). **원점은 왼쪽 위, v는 아래로 커진다** — 결과 화면의 입자·시뮬레이션과 같은 좌표(y * height).
 *  - x = 조절 입력(연결대로 계산한 값) · t = 결과 시계 초 · dt = 한 바퀴 시간 · pi — 기존 뜻 그대로.
 *  - 값 → 색: 0 = 바탕, +1 = 파랑(입자 색), −1 = 주황(입자 색). 0~1 밖은 잘라 같은 색(ASSUMPTION — 음수가 보이게 한 방향 둘 색).
 *  - 상태(prev·px·이름·delay)는 픽셀마다 따로라 없다 → 그런 식은 **그리지 않고 이유를 말한다**(조용히 비워 두지 않음).
 * 그리기는 두 길: GPU(WebGL2 — 앱이 만든 셰이더, app/expr-picture-render.ts)와 CPU(아래 `pictureRaster` — 낮은 해상도, GPU가 없을 때·기준으로 견주는 용도).
 * 두 길은 같은 식·같은 점에서 같은 색이어야 한다(GPU는 32비트 실수라 허용 오차 안에서 — 시험이 견줌).
 */
import type { GraphNode, Project } from '../model/types.ts'
import { pictureParsed, runPixel, type ParseResult } from '../model/expr.ts'
import { emitExprGlsl, stateRefusal } from '../model/expr-glsl.ts'
import { controlAt, type LiveValues } from './control-graph.ts'

export const EXPR_PICTURE_NODE = 'node-expr-picture'
export const EXPR_PICTURE_PORT = 'in'
/** 한 화면에 그리는 식 그림 수 — 결과(Result)의 그림 입력이 하나만 받아서 1장(여러 장 겹치기는 이번 범위 밖 · 기존 "교체 연결" 규칙 그대로) */
export const MAX_EXPR_PICTURES = 1

/** 식 그림 노드: 영상 종류 + 식(+ 선택 입력 x). 입자·3D 형태와 같은 Image 출력 */
export const isExprPicture = (n: GraphNode | undefined): boolean => !!n && n.kind === 'visual' && n.code?.lang === 'expr'

/** 처음 식: u·v·t·x를 모두 쓰는 물결무늬(0~1 — x가 클수록 세로 물결이 빨라짐) */
export const EXPR_PICTURE_START = '0.5 + 0.5 * sin(12 * u + 2 * t) * cos(9 * v - 1.5 * t + 3 * x)'

export function exprPictureNode(id = EXPR_PICTURE_NODE, source = EXPR_PICTURE_START): GraphNode {
  return {
    id, kind: 'visual', label: '식 그림(픽셀마다 계산)', mock: false, effects: ['reads-time'], code: { lang: 'expr', source },
    ports: [{ id: EXPR_PICTURE_PORT, label: 'x', direction: 'in', domain: 'control', accepts: 'multi', combine: 'control-sum' }, { id: 'out', label: 'Image', direction: 'out', domain: 'image' }],
    params: [],
  }
}

/** 색(0~255): 바탕 · +1 · −1. GPU 셰이더도 이 숫자에서 만든다(한 곳) */
export const PICTURE_BG = [8, 9, 12] as const
export const PICTURE_POS = [108, 182, 255] as const
export const PICTURE_NEG = [255, 178, 92] as const
export function pictureColor(value: number): [number, number, number] {
  const a = Math.min(1, Math.abs(value)), c = value >= 0 ? PICTURE_POS : PICTURE_NEG
  return [PICTURE_BG[0] + (c[0] - PICTURE_BG[0]) * a, PICTURE_BG[1] + (c[1] - PICTURE_BG[1]) * a, PICTURE_BG[2] + (c[2] - PICTURE_BG[2]) * a]
}

/** 이 식을 그림으로 그릴 수 없는 이유(그릴 수 있으면 null) — 읽기 실패 · 상태/prev/px/delay. 화면(Inspector·결과)과 AI 고치기가 같은 글을 쓴다 */
export function pictureProblem(source: string): string | null {
  const p = pictureParsed(source)
  if (!p.ok) return `식을 읽을 수 없어요(${p.at}번째 글자 근처): ${p.error}`
  return stateRefusal(p)
}

/** 결과(Result)의 그림 입력에 바로 이어진 식 그림 노드(작품 순서, 상한 전) */
export function resultPictureIds(p: Project): string[] {
  const { nodes, edges, nodeOrder } = p.composition
  const into = new Set(Object.values(edges).filter((e) => { const t = nodes[e.target.nodeId]; return t?.kind === 'output' && t.ports.some((q) => q.id === e.target.portId && q.domain === 'image') }).map((e) => e.source.nodeId))
  return nodeOrder.filter((id) => into.has(id) && isExprPicture(nodes[id]))
}

export interface PictureLayer { id: string; label: string; source: string; x: number; /** 그릴 수 없으면 이유 */ problem: string | null }
/** 지금 그릴 식 그림들(최대 MAX_EXPR_PICTURES) — x는 연결대로(control-graph). over = 상한 넘어 안 그린 수 */
export function pictureLayers(p: Project, t: number, off?: ReadonlySet<string>, live?: LiveValues): { layers: PictureLayer[]; over: number } {
  const ids = resultPictureIds(p), layers: PictureLayer[] = []
  for (const id of ids.slice(0, MAX_EXPR_PICTURES)) {
    const n = p.composition.nodes[id]!, x = controlAt(p, id, EXPR_PICTURE_PORT, t, off, live)
    layers.push({ id, label: n.label, source: n.code!.source, x: Number.isFinite(x) ? x : 0, problem: pictureProblem(n.code!.source) })
  }
  return { layers, over: Math.max(0, ids.length - MAX_EXPR_PICTURES) }
}

/**
 * CPU로 그린 RGBA(w×h, 위 줄부터) — 기준 계산. 칸 (i, j)의 u = (i + 0.5) / w, v = (j + 0.5) / h (j = 0이 맨 위).
 * 그릴 수 없는 식이면 문자열(이유).
 */
export function pictureRaster(source: string, x: number, t: number, dt: number, w: number, h: number): Uint8ClampedArray | string {
  const p = pictureParsed(source)
  if (!p.ok) return `식을 읽을 수 없어요(${p.at}번째 글자 근처): ${p.error}`
  const why = stateRefusal(p); if (why) return why
  return rasterOf(p, x, t, dt, w, h)
}
function rasterOf(p: Extract<ParseResult, { ok: true }>, x: number, t: number, dt: number, w: number, h: number): Uint8ClampedArray {
  const out = new Uint8ClampedArray(w * h * 4)
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const c = pictureColor(runPixel(p, x, t, dt, (i + 0.5) / w, (j + 0.5) / h)), k = (j * w + i) * 4
    out[k] = c[0]; out[k + 1] = c[1]; out[k + 2] = c[2]; out[k + 3] = 255
  }
  return out
}

/** GPU로 갈 셰이더 글(식 → 앱이 만든 GLSL + 색 + main). 못 만들면 이유 */
export function pictureFragment(source: string): { ok: true; fragment: string } | { ok: false; why: string } {
  const p = pictureParsed(source)
  if (!p.ok) return { ok: false, why: `식을 읽을 수 없어요(${p.at}번째 글자 근처): ${p.error}` }
  const g = emitExprGlsl(p)
  if (!g.ok) return { ok: false, why: g.why }
  const f = (c: readonly number[]) => `vec3(${c.map((v) => (v / 255).toFixed(9)).join(', ')})`
  return { ok: true, fragment: `#version 300 es
precision highp float;
uniform vec3 uState; // x, t, dt
uniform vec2 uRes;
out vec4 cwOut;
${g.body}
vec3 cwColor(float val) {
  float a = min(1.0, abs(val));
  return mix(${f(PICTURE_BG)}, val >= 0.0 ? ${f(PICTURE_POS)} : ${f(PICTURE_NEG)}, a);
}
void main() {
  // 원점 = 왼쪽 위, v는 아래로: gl_FragCoord는 왼쪽 아래 기준이라 세로를 뒤집는다
  float u = gl_FragCoord.x / uRes.x, v = 1.0 - gl_FragCoord.y / uRes.y;
  cwOut = vec4(cwColor(cwExpr(uState.x, uState.y, uState.z, u, v)), 1.0);
}
` }
}
