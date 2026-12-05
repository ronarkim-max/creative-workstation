/**
 * GN-NODES-01(사용자 2026-11-21 15:26 "내장 블렌더 구조 편집 … 노드 형식으로 안 돼 있는데 노드 형식으로 돼 있게 만들어줘. 왜 여기만 노드 형식이 아닌지
 * 모르겠는데 노드 형식으로 바꿔야 돼."): 내장 Blender 구조를 **노드 그래프**로 보이기 위한 모양 계산(화면 없음 · 시험: blend-graph.test.ts).
 * - 그룹 그래프: 사이드카가 읽은 실제 Geometry Nodes 노드·소켓·연결·Frame. 자리는 Blender의 노드 자리(at = 절대, 없으면 location)에서 —
 *   우리 상자가 Blender 상자보다 커서(값 칸·단추가 노드 안에) 같은 비율로 벌리고, 그래도 겹치면 아래로만 민다(왼→오른 흐름은 그대로).
 * - 장면 그래프: 물체 → 수정자(위에서부터 계산 차례) → 평가된 결과. 부모 관계는 점선.
 * 지어내지 않는다: 읽은 구조에 없는 노드·연결은 만들지 않음. 그래프는 보기·고치기의 모양일 뿐 — 편집은 기존 명령(blend.edit·구조 편집)을 그대로 쓴다.
 */
import type { BlendObject, BlendScene, GnGroup, GnLink, GnNode, GnSocketRef, GnZoneKind } from './blend-sidecar.ts'

export const GN_W = 230, GN_HEAD = 34, GN_TOOLS = 30, GN_ROW = 26, GN_PAD = 14
const SX = 1.3, SY = 1.3, GAP = 18

export interface GnBox { id: string; node: GnNode; x: number; y: number; w: number; h: number; kind: 'node' | 'io' | 'reroute' }
export interface GnFrame { id: string; label: string; x: number; y: number; w: number; h: number; /** VIEW3D-05: 존 칸이면 그 종류와 든 노드(차례 = 그룹의 노드 차례) */ zone?: GnZoneKind; members?: string[] }
const ZONE_KO: Record<GnZoneKind, string> = { simulation: '시뮬레이션 존', repeat: '반복 존', foreach: '요소마다 존' }
export interface GnWire { id: string; link: GnLink; source: string; target: string; sourceHandle: string; targetHandle: string; label: string }
export interface GnLayout { boxes: GnBox[]; frames: GnFrame[]; wires: GnWire[] }

export const sockKey = (r: GnSocketRef) => `${r.node}\u0000${r.dir}\u0000${r.index}`
export const sockLabel = (r: GnSocketRef) => `${r.node} · ${r.socket}`
export const handleId = (dir: 'in' | 'out', index: number) => `${dir}:${index}`
export const wireId = (l: GnLink) => `${sockKey(l.from)}>${sockKey(l.to)}`
export const isIo = (type: string) => type === 'NodeGroupInput' || type === 'NodeGroupOutput'

/** 상자 높이(어림 — 화면이 실제 높이를 다시 잼): 머리 + 도구 줄 + 소켓 줄 */
export function gnBoxHeight(n: GnNode): number {
  if (n.type === 'NodeReroute') return 30
  const ins = n.inputs.filter((s) => !s.off), outs = n.outputs.filter((s) => !s.off) // MAT-NODES-01: Blender가 안 보이는 소켓은 줄이 없음
  const vec = ins.filter((s) => Array.isArray(s.value) && s.editable && !s.linked).length
  return GN_HEAD + (isIo(n.type) ? 0 : GN_TOOLS) + (ins.length + outs.length + vec) * GN_ROW + GN_PAD
}

/** 그룹 → 그래프 모양. Frame 노드는 상자가 아니라 그 안 노드를 감싸는 바탕(라벨) */
export function gnLayout(group: GnGroup): GnLayout {
  const real = group.nodes.filter((n) => n.type !== 'NodeFrame')
  const raw = real.map((n) => { const p = n.at ?? n.location; return { n, x: p[0] * SX, y: -p[1] * SY } })
  const x0 = raw.length ? Math.min(...raw.map((r) => r.x)) : 0, y0 = raw.length ? Math.min(...raw.map((r) => r.y)) : 0
  const boxes: GnBox[] = raw.map(({ n, x, y }) => ({ id: n.name, node: n, x: Math.round(x - x0), y: Math.round(y - y0), w: n.type === 'NodeReroute' ? 60 : GN_W, h: gnBoxHeight(n), kind: n.type === 'NodeReroute' ? 'reroute' : isIo(n.type) ? 'io' : 'node' }))
  // 겹침 풀기: 위에서부터 차례로 놓고, 가로로 겹치는 앞 상자와 세로로도 겹치면 그 아래로(결정적 — 같은 입력이면 같은 자리)
  const placed: GnBox[] = []
  for (const b of [...boxes].sort((a, c) => a.y - c.y || a.x - c.x || a.id.localeCompare(c.id))) {
    for (let moved = true, guard = 0; moved && guard < 200; guard++) {
      moved = false
      for (const p of placed) if (b.x < p.x + p.w + GAP && p.x < b.x + b.w + GAP && b.y < p.y + p.h + GAP && p.y < b.y + b.h + GAP) { b.y = p.y + p.h + GAP; moved = true }
    }
    placed.push(b)
  }
  const by = new Map(boxes.map((b) => [b.id, b]))
  const groups = new Map<string, GnBox[]>()
  for (const b of boxes) if (b.node.frame) groups.set(b.node.frame, [...(groups.get(b.node.frame) ?? []), b])
  const frames: GnFrame[] = [...groups.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([label, bs]) => {
    const x = Math.min(...bs.map((b) => b.x)) - 16, y = Math.min(...bs.map((b) => b.y)) - 34
    return { id: `frame:${label}`, label, x, y, w: Math.max(...bs.map((b) => b.x + b.w)) + 16 - x, h: Math.max(...bs.map((b) => b.y + b.h)) + 16 - y }
  })
  // VIEW3D-05: 존 = 입력·짝 출력 + 존 입력에서 링크를 따라 닿는 노드(출력에서 멈춤 — Blender: 존 입력 값을 쓰는 노드는 존 안). 짝이 그래프에 없으면 안 그림
  for (const zi of real) {
    const z = zi.zone, out = z && by.get(z.output); if (!z || !out || !by.has(zi.name)) continue
    const seen = new Set([zi.name]), q = [zi.name]
    while (q.length) { const c = q.shift()!; if (c === z.output) continue; for (const l of group.links) if (l.from.node === c && !seen.has(l.to.node) && by.has(l.to.node)) { seen.add(l.to.node); q.push(l.to.node) } }
    seen.add(z.output)
    const members = real.map((n) => n.name).filter((n) => seen.has(n)), bs = members.map((n) => by.get(n)!)
    const x = Math.min(...bs.map((b) => b.x)) - 20, y = Math.min(...bs.map((b) => b.y)) - 38
    frames.push({ id: `zone:${zi.name}`, label: `${ZONE_KO[z.kind]} · ${zi.name} → ${z.output}`, x, y, w: Math.max(...bs.map((b) => b.x + b.w)) + 20 - x, h: Math.max(...bs.map((b) => b.y + b.h)) + 20 - y, zone: z.kind, members })
  }
  const shown = (r: GnSocketRef) => { const n = by.get(r.node)?.node; return !!n && !(r.dir === 'out' ? n.outputs : n.inputs)[r.index]?.off }
  const wires: GnWire[] = group.links.filter((l) => shown(l.from) && shown(l.to)).map((l) => ({ id: wireId(l), link: l, source: l.from.node, target: l.to.node, sourceHandle: handleId('out', l.from.index), targetHandle: handleId('in', l.to.index), label: `${sockLabel(l.from)} → ${sockLabel(l.to)}` }))
  return { boxes, frames, wires }
}

// ---------- 장면 그래프: 물체 → 수정자 → 평가된 결과
export const SC_OBJ_W = 250, SC_MOD_W = 230, SC_GAP_X = 60, SC_ROW = 96, SC_MAX_OBJECTS = 60
export type SceneBox =
  | { kind: 'obj'; id: string; object: BlendObject; selected: boolean; x: number; y: number }
  | { kind: 'mod'; id: string; object: string; index: number; count: number; modifier: BlendObject['modifiers'][number]; selected: boolean; x: number; y: number }
  | { kind: 'out'; id: string; object: string; selected: boolean; x: number; y: number }
export interface SceneWire { id: string; source: string; target: string; kind: 'flow' | 'parent' }
export interface SceneLayout { boxes: SceneBox[]; wires: SceneWire[]; hidden: number }

export const objId = (o: string) => `obj:${o}`, modId = (o: string, m: string) => `mod:${o}\u0000${m}`, outId = (o: string) => `out:${o}`

/** 고른 물체의 줄은 넓게(값·단추가 노드 안에), 나머지는 낮게. 물체가 아주 많으면 고른 것 + 앞에서부터(hidden = 안 보인 수) */
export function sceneLayout(scene: Pick<BlendScene, 'objects'>, selected: string | undefined, selectedHeight = 230): SceneLayout {
  const all = scene.objects
  const shown = all.length <= SC_MAX_OBJECTS ? all : [...all.filter((o) => o.name === selected), ...all.filter((o) => o.name !== selected).slice(0, SC_MAX_OBJECTS - 1)]
  const boxes: SceneBox[] = [], wires: SceneWire[] = []
  let y = 0
  for (const o of shown) {
    const sel = o.name === selected
    boxes.push({ kind: 'obj', id: objId(o.name), object: o, selected: sel, x: 0, y })
    let prev = objId(o.name), x = SC_OBJ_W + SC_GAP_X
    o.modifiers.forEach((m, i) => {
      const id = modId(o.name, m.name)
      boxes.push({ kind: 'mod', id, object: o.name, index: i, count: o.modifiers.length, modifier: m, selected: sel, x, y })
      wires.push({ id: `${prev}>${id}`, source: prev, target: id, kind: 'flow' }); prev = id; x += SC_MOD_W + SC_GAP_X
    })
    boxes.push({ kind: 'out', id: outId(o.name), object: o.name, selected: sel, x, y })
    wires.push({ id: `${prev}>${outId(o.name)}`, source: prev, target: outId(o.name), kind: 'flow' })
    y += sel ? selectedHeight : SC_ROW
  }
  const names = new Set(shown.map((o) => o.name))
  for (const o of shown) if (o.parent && names.has(o.parent)) wires.push({ id: `parent:${o.parent}>${o.name}`, source: objId(o.parent), target: objId(o.name), kind: 'parent' })
  return { boxes, wires, hidden: all.length - shown.length }
}
