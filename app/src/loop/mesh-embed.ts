/**
 * MESH-EMBED-01(사용자 PC 실측 11-25 · 결정 BLEND-ALL-01 11-18 22:07 "우리 앱 안에 있는 블렌더로 전부 다"): 네 프로그램 그물의 Blender 몫 = **앱에 든 Blender**(내장 사이드카).
 * 따로 설치한 Blender 다리(CW_Probe 돌기 z)는 지우지 않고 '따로 설치한 Blender도 쓰기'를 켰을 때만 쓰는 대안으로 남는다(mesh.ts meshChoice).
 *
 * 내장 Blender는 그래프에 이미 있는 **장면 노드** 하나로 그물에 든다(새 노드 종류·새 저장 형식 없음):
 *   보내기 = 법칙 노드 → 장면 노드의 노출 GN 숫자 입력 포트(`gn:<물체>:<입력>`) — 그물 중계기가 그 값을 실시간 값으로 몬다(blendSync.driveEval · 작품 값·Undo 기록은 그대로)
 *   받기   = 장면 노드의 잰 값 포트(`m:<물체>:<값>` — BLEND-MAX-01) → 법칙 노드 — 사이드카가 **그 입력이 들어간 장면을 실제로 평가한** 값(지어내지 않음)
 * 그래서 고리 TD → Max → (앱 안 Blender 입력 → Blender 평가 → 잰 값) → TD가 프로그램을 지나 닫힌다.
 *
 * ASSUMPTION MESH-EMBED-PICK(Claude, 사용자 "구현 방식은 Claude가 정함"): 첫 그물이 고르는 짝 = 노출 숫자 입력 중 **같은 물체의 잰 값이 지금 있는** 첫 것 +
 *   그 물체의 잰 값(면적 → 높이 → 정점 수 → 위치 z 순). 같은 물체라 GN 수정자가 그 물체의 평가 메시를 바꾸는 길(구조) — 사람이 구조에서 다른 입력·값으로 다시 이음.
 * ASSUMPTION MESH-EMBED-RANGE: 잰 값의 범위는 모름 → 고를 때의 지금 값 v로 0..2v를 0..1로(법칙 식에 그대로 적힘 — 사람이 고침). 값이 아직 없으면 0..1.
 */
import { MEASURE_LABEL, isBlendNode, measurePort, type BlendSpec, type MeasureName } from '../model/blend.ts'
import type { GraphNode, NodeId, Project } from '../model/types.ts'

export type SceneNode = GraphNode & { blend: BlendSpec }
/** 그물을 지을 때 본 앱 안 Blender 장면: 작품의 장면 노드 + 사이드카가 지금 평가한 잰 값(포트 id → 값) */
export interface EmbeddedScene { node: SceneNode; measures: ReadonlyMap<string, number> }
export interface EmbeddedPick { port: string; label: string; lo: number; hi: number }
export interface EmbeddedChoice { scene: SceneNode; write?: EmbeddedPick; read?: EmbeddedPick }

export const EMBED_MEASURE_ORDER: readonly MeasureName[] = ['area', 'bbox-height', 'vertex-count', 'location-z']
export const EMBEDDED_BLENDER_MISSING = "앱 안 Blender 장면이 작품에 없어요 — 외부 연결의 'Blender 장면 가져오기(.blend)'로 장면을 넣은 뒤 이 카드를 다시 고르면 Blender 몫이 붙어요(따로 설치한 Blender는 켜지 않아요 · 사용자 결정 11-18)"

/** 그물이 장면 노드 입력 하나를 모는 자리의 id(판·사건 장부 — 작품 노드 id가 아님) */
export const driveId = (scene: NodeId, port: string) => `blend:${scene}#${port}`
export function parseDriveId(id: string): { scene: NodeId; port: string } | null {
  if (!id.startsWith('blend:')) return null
  const k = id.indexOf('#'); return k > 6 ? { scene: id.slice(6, k), port: id.slice(k + 1) } : null
}
/** 잰 값 받기의 키(mesh.ts blendKey와 같은 모양 `${장면}:${m:물체:값}`) → 장면·포트 */
export function parseBlendReadKey(key: string): { scene: NodeId; port: string } | null {
  const k = key.indexOf(':m:'); return k > 0 ? { scene: key.slice(0, k), port: key.slice(k + 1) } : null
}

/** 이 작품에서 그물이 쓸 장면 노드: 사이드카에 지금 열린 장면(주인)이 작품에 있으면 그것, 아니면 마지막 장면 노드 */
export function sceneNodeOf(doc: Project, owner: NodeId | null): SceneNode | null {
  const c = doc.composition, own = owner ? c.nodes[owner] : undefined
  if (isBlendNode(own)) return own
  const id = [...c.nodeOrder].reverse().find((x) => isBlendNode(c.nodes[x]))
  return id ? c.nodes[id] as SceneNode : null
}

const fin = (v: number | undefined): v is number => typeof v === 'number' && Number.isFinite(v)
function readPick(node: SceneNode, object: string, measures: ReadonlyMap<string, number>, needValue: boolean): EmbeddedPick | null {
  for (const m of EMBED_MEASURE_ORDER) {
    const port = measurePort(object, m)
    if (!node.ports.some((p) => p.direction === 'out' && p.id === port)) continue
    const v = measures.get(port)
    if (needValue && !fin(v)) continue
    const hi = fin(v) && v !== 0 ? Math.abs(v) * 2 : 1
    return { port, label: `${object} ${MEASURE_LABEL[m]}(앱 안 Blender가 평가한 값)`, lo: 0, hi }
  }
  return null
}

/** 장면 노드에서 그물의 Blender 짝을 고름 — 못 고른 몫은 이유(why)로 */
export function embeddedChoice(e: EmbeddedScene): { choice: EmbeddedChoice | null; why?: string } {
  const n = e.node
  for (const needValue of [true, false]) {
    for (const x of n.blend.exposed) {
      const prm = n.params.find((q) => q.id === x.param)
      if (!prm || !n.ports.some((q) => q.direction === 'in' && q.id === x.param)) continue
      const read = readPick(n, x.ref.object, e.measures, needValue)
      if (!read) continue
      const lo = fin(prm.min) ? prm.min : 0, hi = fin(prm.max) && prm.max !== lo ? prm.max : lo + 1
      return { choice: { scene: n, write: { port: x.param, label: `${x.ref.object} · ${x.input}(GN 입력)`, lo, hi }, read },
        ...(needValue ? {} : { why: `${read.label.replace(/\(.*$/, '')} 잰 값이 아직 안 왔어요 — 범위를 0..1로 두었어요(법칙 식에서 고쳐요)` }) }
    }
  }
  // 노출 숫자 입력이 없으면 받기만(잰 값 → 다른 프로그램)
  const objs = [...new Set(n.ports.filter((p) => p.direction === 'out' && p.id.startsWith('m:')).map((p) => p.id.slice(2, p.id.lastIndexOf(':'))))]
  for (const needValue of [true, false]) for (const o of objs) {
    const read = readPick(n, o, e.measures, needValue)
    if (read) return { choice: { scene: n, read }, why: '앱 안 Blender 장면에 노출된 숫자 GN 입력이 없어서 받기만 해요(그 장면 Geometry Nodes 그룹에 숫자 입력을 두면 보내기도 붙어요)' }
  }
  return { choice: null, why: '앱 안 Blender 장면에 그물이 쓸 숫자 GN 입력도, 잰 값 출력도 없어요' }
}

/** 받은 0..1을 법칙에 넣기 전에: 잰 값(원래 단위)을 0..1로 — 법칙 식의 x를 바꿔 끼움(식에 그대로 보임) */
export function normalizedLaw(law: string, lo: number, hi: number): string {
  const span = hi - lo || 1, r = (v: number) => Math.round(v * 1e6) / 1e6
  return law.replace(/\bx\b/g, `((x - ${r(lo)}) / ${r(span)})`)
}

/**
 * AIX-3(사용자 일괄 승인 11-25 21:02 → 권장안 ① 코드로): 한 노출 입력을 **음악 잇기**(blend.links inputs)와 **그래프 선**(그물·하나로 잇기 → 장면 노드 `gn:<물체>:<입력>`)이
 * 함께 몰면 나중 값이 이긴다(MESH-EMBED 기록의 ASSUMPTION — 동작은 그대로). 잇기 판이 그 줄에 알리도록 겹친 입력을 돌려줌(`<물체>\u0000<입력>`).
 */
export function graphDrivenInputs(doc: Project, sceneId: NodeId): Set<string> {
  const out = new Set<string>()
  for (const id of doc.composition.edgeOrder) {
    const e = doc.composition.edges[id]
    if (!e || e.target.nodeId !== sceneId || !e.target.portId.startsWith('gn:')) continue
    const [, object, ...rest] = e.target.portId.split(':')
    if (object && rest.length) out.add(`${object}\u0000${rest.join(':')}`)
  }
  return out
}
