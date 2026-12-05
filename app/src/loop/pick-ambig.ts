/**
 * PICK-AMBIG-01(사용자 결정 2026-11-16 14:5x · 요청표 24 · CW-501 "모호할 때 사용자가 고를 대상만 묻는다"):
 * 결과 화면 한 번 누름에서 겹친 후보가 **둘 이상이고 화면 거리가 비슷할 때만** 작은 고르기 목록을 띄운다. 평소 한 번 클릭은 그대로.
 *
 * - 후보 순서 = 지금 규칙 순서(2D: 도형 > MOCK 입자 > 실제 입자 · 3D: 껍질 위 앞쪽 입자 > 형태 표면). 그래서 목록의 1번 = 누름이 이미 고른 것.
 * - 거리 = 누른 자리에서 그 후보가 **보이는 자리**까지의 화면 거리(px). 도형은 원판 안이면 0(바로 밑에 있음), 입자는 점 가운데까지,
 *   3D 표면은 가장 가까운 앞쪽 꼭짓점까지. 깊이는 쓰지 않음: 껍질 입자는 늘 표면보다 SHELL(1.35)배 바깥이라 깊이로는 절대 "비슷"하지 않지만,
 *   사람 눈에는 같은 자리에 겹쳐 보이는 것이 바로 요청표 24의 애매함이다(그래서 화면에서 보이는 거리만 비교).
 * - 문턱 AMBIG_PX = 6: 입자 표시(선택 고리) 반지름이 5px — 1등과 2등의 화면 거리 차가 점 하나 크기 안이면 "둘 다 손끝 밑"으로 본다.
 *   입자 고르기 반경(10px, 3D 9px)보다 작게 잡아 반경 끝에 살짝 걸친 입자로는 목록이 뜨지 않게 함(평소 클릭을 덜 방해).
 */
import type { NodeId, Project } from '../model/types.ts'
import type { ObjectSelection } from './object.ts'
import { particlePos, shapeLayout } from './object.ts'
import type { SimLive } from './sim-live.ts'
import { pickPushCpu } from './push-pick.ts'
import { SHELL, formLayout, project3d, shellDir, vertexWorld, type FormSceneView } from './form3d.ts'

export const AMBIG_PX = 6

export interface PickCandidate {
  /** 같은 목록 안에서 유일한 열쇠 */
  key: string
  kind: 'shape' | 'particle' | 'sim' | 'surface' | 'push'
  /** 사람이 읽는 이름(종류 · 번호) */
  label: string
  /** 그것을 만든 노드 */
  nodeId: NodeId
  nodeLabel: string
  /** 누른 자리에서 보이는 자리까지 화면 거리(px) */
  dist: number
  sel: ObjectSelection
}

const nodeLabel = (p: Project, id: NodeId) => p.composition.nodes[id]?.label ?? String(id)
const MOCK_PARTICLE_NODE = 'node-particle-motion'

/** 2D 결과(3D 형태 없음)의 한 번 누름 후보 — 지금 규칙 순서(도형 > MOCK 입자 > 실제 입자), 종류마다 가장 가까운 하나 */
export function candidates2D(project: Project, count: number, phase: number, sim: SimLive | null, x: number, y: number, width: number, height: number, radiusPx = 10): PickCandidate[] {
  const out: PickCandidate[] = []
  for (const s of shapeLayout(project, width, height)) {
    const d = Math.hypot(x - s.cx, y - s.cy)
    if (d <= s.r) { out.push({ key: `shape:${s.id}`, kind: 'shape', label: `물체 · ${nodeLabel(project, s.id)}`, nodeId: s.id, nodeLabel: nodeLabel(project, s.id), dist: 0, sel: { particles: [], shapes: [s.id] } }); break }
  }
  if (project.composition.nodes[MOCK_PARTICLE_NODE]) {
    let best = -1, bd = radiusPx
    for (let i = 0; i < count; i++) { const [px, py] = particlePos(i, phase), d = Math.hypot(px * width - x, py * height - y); if (d <= bd) { bd = d; best = i } }
    if (best >= 0) out.push({ key: `particle:${best}`, kind: 'particle', label: `입자 #${best}`, nodeId: MOCK_PARTICLE_NODE, nodeLabel: nodeLabel(project, MOCK_PARTICLE_NODE), dist: bd, sel: { particles: [best], shapes: [] } })
  }
  if (sim) {
    let best: { id: NodeId; key: string; i: number } | null = null, bd = radiusPx
    for (const [id, { sim: s, key }] of sim.entries) for (let i = 0; i < s.count; i++) { const d = Math.hypot(s.x[i]! * width - x, s.y[i]! * height - y); if (d <= bd) { bd = d; best = { id, key, i } } }
    if (best) out.push({ key: `sim:${best.id}:${best.i}`, kind: 'sim', label: `실제 입자 #${best.i}`, nodeId: best.id, nodeLabel: nodeLabel(project, best.id), dist: bd, sel: { particles: [], shapes: [], sim: [{ nodeId: best.id, key: best.key, indices: [best.i] }] } })
  }
  // #118 밀어내기 입자(CPU 길 — 장부에 배열이 있을 때만. GPU 길은 그 조각을 비동기로 읽어 따로 고름 — 목록에 안 섞음, ASSUMPTION I118-PICK-ORDER)
  const pp = sim ? pickPushCpu(sim, project, x, y, width, height, radiusPx) : null
  if (pp) out.push({ key: `push:${pp.pick.nodeId}:${pp.pick.id}`, kind: 'push', label: `밀어내기 입자 #${pp.pick.id}`, nodeId: pp.pick.nodeId, nodeLabel: nodeLabel(project, pp.pick.nodeId), dist: pp.dist, sel: { particles: [], shapes: [], push: [pp.pick] } })
  return out
}

/** 3D 형태 결과의 한 번 누름 후보 — 지금 규칙 순서(앞쪽 껍질 입자 > 형태 표면), pickInForms와 같은 투영·같은 반경 */
export function candidates3D(project: Project, scenes: readonly FormSceneView[], x: number, y: number, width: number, height: number, radiusPx = 9): PickCandidate[] {
  const lay = formLayout(scenes.length, width, height), out: PickCandidate[] = []
  let bp: PickCandidate | null = null, bpd = radiusPx
  scenes.forEach((s, i) => {
    const l = lay[i]!, f = s.field; if (!f) return
    for (let k = 0; k < f.count; k++) {
      const d = shellDir(f.x[k]!, f.y[k]!), R = s.radius * SHELL, [px, py, pz] = project3d(d[0] * R, d[1] * R, d[2] * R, s.form.angle, l.cx, l.cy, l.scale)
      if (pz > 0) continue
      const dd = Math.hypot(px - x, py - y)
      if (dd <= bpd) { bpd = dd; bp = { key: `sim:${s.fieldId}:${k}`, kind: 'sim', label: `껍질 위 실제 입자 #${k}`, nodeId: s.fieldId!, nodeLabel: nodeLabel(project, s.fieldId!), dist: dd, sel: { particles: [], shapes: [], sim: [{ nodeId: s.fieldId!, key: f.key, indices: [k] }] } } }
    }
  })
  if (bp) out.push(bp)
  for (let i = 0; i < scenes.length; i++) {
    const s = scenes[i]!, l = lay[i]!
    let bv = -1, bd = Infinity
    for (let v = 0; v < s.form.vertexCount; v++) {
      const w = vertexWorld(s.form, s.radius, v), [px, py, pz] = project3d(w[0], w[1], w[2], s.form.angle, l.cx, l.cy, l.scale)
      if (pz > 0) continue
      const dd = Math.hypot(px - x, py - y)
      if (dd < bd) { bd = dd; bv = v }
    }
    if (bv >= 0 && bd <= l.scale * s.radius * 0.25) { out.push({ key: `surface:${s.id}`, kind: 'surface', label: `형태 표면 · 꼭짓점 ${bv}`, nodeId: s.id, nodeLabel: nodeLabel(project, s.id), dist: bd, sel: { particles: [], shapes: [], form: [{ nodeId: s.id, key: s.key, vertex: bv }] } }); break }
  }
  return out
}

/** 애매함: 후보가 둘 이상이고 1번(규칙이 고른 것)과 2번의 화면 거리 차가 문턱 이하 */
export function isAmbiguous(c: readonly PickCandidate[], px = AMBIG_PX): boolean {
  return c.length >= 2 && Math.abs(c[0]!.dist - c[1]!.dist) <= px
}
/** 목록에 보일 후보: 1번과 거리 차가 문턱 안인 것만(멀리 떨어진 3번째는 빼서 목록을 짧게) */
export function ambiguousList(c: readonly PickCandidate[], px = AMBIG_PX): PickCandidate[] {
  return isAmbiguous(c, px) ? c.filter((x) => Math.abs(x.dist - c[0]!.dist) <= px) : []
}
