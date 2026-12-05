/**
 * AI-FIRST-SCENE-01 (PC 실측 11-19 22:19 · 사용자 결정 '항상 MCP'(11-18 23:06)·'앱 안 Blender로 전부'(11-18 22:07)):
 * 시작 화면 첫 짓기에서 앱 안 Blender에 열린 장면이 없으면, AI를 부르기 **전에** 배포본 예제 장면의 사본을 연다 —
 * 그래야 AI 부름에 붙는 Blender MCP(9876)와 짓기의 Blender 단계가 그 장면을 읽고 고친다.
 * - 사본은 데스크톱이 앱 관리 폴더에 만든다(blendImport { example }) — 원본·사용자 파일은 건드리지 않음.
 * - 연 장면은 작품의 첫 짓기 명령에 '장면 노드'로 함께 들어간다 → 실행 취소 한 칸에 빠지고, 빠지면 blend-client가 사이드카의 사본을 닫는다(빈 작품 = 빈 Blender).
 * - 짓기가 실패·멈춤으로 작품에 아무것도 넣지 않으면 연 사본을 닫는다 — 단 LIVE-BUILD-01부터는 시작 때 작품에 넣으므로(placeFirstScene) 장면은 남는다.
 * 사용자 11-21 14:30(원문은 DECISION_REQUESTS): 예제 장면을 화면에서 없애고 "클로드가 만든 결과물을 화면에 띄워야지": 첫 짓기는 늘 **빈 장면**(카메라·빛만 · 배포본 empty.blend의 사본)에서
 *   시작한다 — 예제 장면도, 전에 열려 있던 장면도 다시 쓰지 않음(사람이 붙인 .blend만 예외). 결과 화면에는 Claude가 지은 것만 보인다.
 */
import { aiApps } from './ai-apps-state.ts'
import type { GraphNode } from '../model/types.ts'
import type { BlendSpec } from '../model/blend.ts'
import type { BlendScene, Gen } from '../loop/blend-sidecar.ts'
import type { DocumentStore } from '../model/history.ts'
import { adoptOpened, blendBridge, closeOpenedScene, openBlendNode } from './blend-client.ts'
import { attachedBlend } from './ai-attach.ts'

export const FIRST_SCENE_EXAMPLE = 'empty'
/** 카드에 쓰는 짧은 장면 이름(11-19 PC: 앱이 관리하는 사본은 지문 이름 c6b0a4e7….blend라 카드가 길고 가로로 넘쳤음) */
export function shortSceneName(file: string, copyOf = '3D 장면'): string {
  const base = file.replace(/^.*[\\/]/, '').replace(/\.blend$/i, '')
  // 앱이 만든 사본 파일은 해시 이름(숫자 섞인 16진 24자 이상) — 사람에게는 무엇의 사본인지만
  if (/^[0-9a-f]{24,}$/i.test(base) && /\d/.test(base)) return `${copyOf} 사본`
  return base.length > 32 ? `${base.slice(0, 31)}…` : base
}
/** placed: LIVE-BUILD-01 — 짓기 시작 때 이미 작품에 장면 노드로 넣었음(짓기 단계는 node.add 없이 · 실패해도 장면은 작품에) */
type Opened = { node: GraphNode & { blend: BlendSpec }; scene: BlendScene; gen: Gen; placed?: boolean }
let pre: Opened | null = null
/** 이번 첫 짓기가 작품에 넣은 장면 노드(없으면 null) */
let placedId: string | null = null
export const scenePlaced = () => placedId !== null
export const placedScene = () => placedId

/** 카드에 보일 한 줄(짧게) — 열지 않았으면 null */
export type FirstScene = { text: string | null }

/** 첫 짓기 시작 때 한 번: 열린 장면이 없으면 예제 사본을 연다. 실패해도 짓기는 계속(이유만 돌려줌) */
export async function ensureFirstScene(): Promise<FirstScene> {
  pre = null; placedId = null
  if (!blendBridge()?.blendImport) return { text: null }
  // AI-ATTACH-01: 사람이 .blend를 붙였으면 그 장면(첨부 사본의 사본)을 연다 — 예제 대신 · 이미 열린 장면보다 먼저
  const attached = attachedBlend()
  // SCENE-PICK-01(PC 12-04: Blender를 빼고 골랐는데도 빈 장면을 열어 결과 화면이 TD 그림 대신 빈 3D 장면을 보였음): 사람이 Blender를 뺐고 붙인 장면도 없으면 열지 않음
  const picked = aiApps.picked()
  if (!attached && picked && !picked.includes('blender')) return { text: null }
  const o = await openBlendNode(attached ? { attachment: attached.id } : { example: FIRST_SCENE_EXAMPLE }).catch((e: unknown) => ({ ok: false as const, why: e instanceof Error ? e.message : String(e) }))
  if (o.ok !== true) return { text: `3D 못 엶 · ${o.ok === 'cancel' ? '취소' : o.why.slice(0, 60)}` }
  pre = { node: o.node, scene: o.scene, gen: o.gen }
  return { text: `3D: ${attached ? `붙인 장면 ${shortSceneName(attached.name)}` : '빈 장면'} 열음` }
}

/**
 * LIVE-BUILD-01(사용자 11-21 09:17 "만드는 도중에 … 내 프로그램 위에서 뭔가 생기고" · 09:20 "둘 다 하는 걸로 하자"): 미리 연 장면을 AI를 부르기 전에
 * 작품에 '장면 노드'로 넣는다(실행 취소 한 칸) — 결과 화면이 짓는 동안 그 장면을 보이고, 짓기가 끊기거나 실패해도 그때까지 지은 장면이 작품에 남는다.
 * 같은 사본을 그 노드가 맡음(다시 열지 않음 — MCP로 고친 장면을 지우지 않게). 돌려줌: 넣은 노드 id(못 넣으면 null — 예전처럼 짓기 끝에 함께)
 */
export function placeFirstScene(store: DocumentStore): string | null {
  if (!pre || pre.placed) return pre?.placed ? pre.node.id : null
  adoptOpened(pre.node.id, pre.node.blend.asset.copy)
  const r = store.dispatch({ id: `ai-first-scene-${Date.now().toString(36)}`, label: '3D 장면(AI 첫 짓기 — 짓는 동안 결과 화면에)', origin: 'ai', ops: [{ type: 'node.add', args: { node: pre.node, position: { x: 80, y: 1200 } } }] })
  if (!r.ok) return null
  pre = { ...pre, placed: true }; placedId = pre.node.id
  return placedId
}
/** 짓기가 미리 연 장면을 가져감(한 번만) */
export function takeFirstScene(): Opened | null { const p = pre; pre = null; return p }
/**
 * AI-SHOW-BLEND-01(사용자 11-20 23:03 "클로드가 블렌더로 만든 거 안 떠 … 결과창에 그냥 그 MOCK만 떠"): Blender 단계가 장면을 가져간 뒤 실패하면(AI 구조 편집을 못 지음 등)
 * 그 장면을 돌려놓는다 — 전에는 여기서 장면을 잃어 작품에 장면 노드가 안 들어갔고(그사이 MCP로 고친 장면까지), 결과 화면에는 MOCK만 남았다.
 */
export function giveBackFirstScene(o: Opened): void { if (!pre) pre = o }
/** 아직 아무도 안 가져갔는가 */
export const hasFirstScene = () => pre !== null

/** 작품에 넣지 못했으면 연 사본을 닫음 */
export async function dropFirstScene(): Promise<void> {
  if (!pre) return
  const placed = pre.placed
  pre = null
  if (placed) return // LIVE-BUILD-01: 작품에 이미 있는 장면은 그대로(실행 취소로 빠지면 blend-client가 닫음)
  await closeOpenedScene()
}
