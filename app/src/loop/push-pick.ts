/**
 * #118 3단계 남은 일 — 결과 화면에서 **밀어내기 장의 입자 하나**를 고른다(CW-500 고르기와 같은 뜻: 만든 곳은 그 노드 하나 — 추정 없음).
 *  - 입자는 (노드 id, 열쇠 count|seed, 세대 gen, 안정 id)로 가리킨다. 세대가 바뀌면(입자 수·seed 변경 · GPU 장치 손실 뒤 CPU로 처음부터) 같은 번호라도 다른 입자 →
 *    고른 것을 "옛 세대"로 표시하고 그 번호로 엉뚱한 입자를 가리키지 않는다.
 *  - 위치·속도는 **고른 그 순간(단계 tick)** 값: CPU 길은 장부 배열에서 바로, GPU 길은 그때만 그 조각(id·위치·속도)을 비동기로 읽음(app/push-field-host.ts pick).
 *  - 투영(ASSUMPTION I118-VIEW, 그리기와 같음): 정면 직교 — 가로 = X, 세로 = Y(위 +), 상자 [−bound, bound]가 결과 화면 전체.
 *  - 고른 뒤 "이 입자를 움직이는 규칙"은 그 노드 + 조절 입력(식·Mapper…)으로 — object.ts rulesFor가 거슬러 찾음(새 패널 없음, 기존 고른 물체 패널).
 * ASSUMPTION I118-PICK-ORDER: 한 번 누름의 우선순위는 기존 규칙 뒤(도형 > MOCK 입자 > 실제 입자 > 밀어내기 입자). 끌어 고르기(여러 개)는 이 노드에 아직 없음.
 */
import type { NodeId, Project } from '../model/types.ts'
import type { SimLive } from './sim-live.ts'
import { isPushNode, pushNodeSettings, directResultPushIds } from './push-node.ts'
import { pushKey, type PushFieldSettings } from './push-field.ts'

export interface PushPick {
  nodeId: NodeId; key: string; gen: number
  /** 안정 입자 id(pos.w) */
  id: number
  /** 그 값을 읽은 단계 번호(그 단계까지 계산된 상태) */
  tick: number
  backend: 'webgpu' | 'cpu'
  pos: [number, number, number]; vel: [number, number, number]
}

/** 세계 좌표 → 결과 화면 픽셀(그리기와 같은 투영) */
export const pushScreen = (x: number, y: number, bound: number, w: number, h: number): [number, number] => [(x / bound * 0.5 + 0.5) * w, (0.5 - y / bound * 0.5) * h]
/** 결과 화면 픽셀·반경 → GPU 고르기의 클립 좌표·반경 */
export const pushClip = (x: number, y: number, w: number, h: number, radiusPx: number) => ({ cx: x / w * 2 - 1, cy: 1 - y / h * 2, rx: radiusPx / w * 2, ry: radiusPx / h * 2 })

/** CPU 길(장부에 실제 배열이 있음)의 가장 가까운 입자 — 결과 그림에 바로 이은 노드만, 실제로 돈 입자(ran)만 */
export function pickPushCpu(book: SimLive, p: Project, x: number, y: number, w: number, h: number, radiusPx = 10): { pick: PushPick; dist: number } | null {
  let best: { pick: PushPick; dist: number } | null = null
  for (const id of directResultPushIds(p)) {
    const e = book.pushes.get(id)
    if (!e || e.backend !== 'cpu' || !e.cpu) continue
    const b = e.settings.bound, pos = e.cpu.pos, vel = e.cpu.vel
    for (let i = 0; i < e.ran; i++) {
      const [sx, sy] = pushScreen(pos[4 * i]!, pos[4 * i + 1]!, b, w, h), d = Math.hypot(sx - x, sy - y)
      if (d <= radiusPx && (!best || d < best.dist)) best = { dist: d, pick: { nodeId: id, key: e.key, gen: e.gen, id: pos[4 * i + 3]!, tick: e.cpu.tick, backend: 'cpu', pos: [pos[4 * i]!, pos[4 * i + 1]!, pos[4 * i + 2]!], vel: [vel[4 * i]!, vel[4 * i + 1]!, vel[4 * i + 2]!] } }
    }
  }
  return best
}

/** 작품이 바뀐 뒤에도 같은 노드·같은 열쇠인가(노드가 있고 밀어내기 장이고 count|seed 같음) — 세대는 장부가 따로 봄 */
export const pushPickValid = (p: Project, s: PushPick): boolean => { const n = p.composition.nodes[s.nodeId]; return isPushNode(n) && pushKey(pushNodeSettings(n!, () => 0)) === s.key }
/** 장부의 지금 세대와 같은가(다르면 그 번호는 이제 다른 입자) */
export const pushPickLive = (book: SimLive, s: PushPick): boolean => { const e = book.pushes.get(s.nodeId); return !!e && e.gen === s.gen && e.key === s.key }

/**
 * 그 입자에 그 순간 걸린 규칙 — CPU 기준 식(loop/push-field.ts stepPushCpu)과 같은 식을 사람이 읽게 숫자로 풀어 줌(64비트로 계산 — 표시용, 비트 대조는 대조 틀이 함).
 * a = strength × max(0, 1 − d/r)² × 바깥방향 단위벡터 · d = 0이면 0(방향을 지어내지 않음) · r ≤ 0이면 0.
 */
export function pushForceAt(s: Pick<PushFieldSettings, 'cx' | 'cy' | 'cz' | 'radius' | 'strength'>, pos: readonly number[]) {
  const dx = pos[0]! - s.cx, dy = pos[1]! - s.cy, dz = pos[2]! - s.cz, d = Math.hypot(dx, dy, dz)
  const inside = s.radius > 0 && d < s.radius, q = inside ? 1 - d / s.radius : 0
  const mag = inside && d > 0 ? s.strength * q * q : 0
  return { d, inside, q, a: mag, dir: d > 0 ? [dx / d, dy / d, dz / d] as [number, number, number] : [0, 0, 0] as [number, number, number] }
}
