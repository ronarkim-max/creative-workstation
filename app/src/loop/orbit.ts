import type { NodeId, Project } from '../model/types.ts'
import { controlAt } from './control-graph.ts'

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v))
const base = (project: Project, nodeId: NodeId, paramId: string, fallback: number): number => {
  const v = project.composition.nodes[nodeId]?.params.find((p) => p.id === paramId)?.base
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback
}

/**
 * MOCK-REMOVE-01(사용자 2026-11-20 23:26 "아예 우리 프로그램에서 MOCK를 삭제시켜" · 범위 "화면에서 전부 지우기"):
 * 궤도 입자(Particle Motion) 그림은 이제 **연결대로** 읽는다 — 그 노드의 force 입력에 이어진 것을 결과 바퀴와 같은 계산(controlAt)으로.
 * 전에는 연결과 상관없이 고정 이름 node-mapper·node-sensor-noise를 읽어 'MOCK 그림'이었다. 결과의 그림 입력에 이어졌을 때만 그린다.
 * 입자 자리는 정해진 궤도 식(particlePos) — 상태 없는 생성 규칙(다시 돌리면 같음). 실제 입자 시뮬레이션(sim)과는 다른 종류.
 */
export interface OrbitResult {
  /** 결과의 그림 입력에 이어져 그려지는가 */
  on: boolean
  /** 평균 힘(0..1) — 밝기·크기 */
  amount: number
  /** 평균 빠르기(움직임 꽂기 전) */
  speed: number
  count: number
  baseSpeed: number
}
/** 궤도 입자 노드(시험 예제 작품 하나 — 노드 추가 목록에는 없음) */
export const ORBIT_NODE = 'node-particle-motion'
const ORBIT_TIMES = [0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 5.5, 6, 6.5, 7, 7.5, 8]

/** 궤도 입자가 결과의 그림 입력에 바로 이어졌는가(연결대로) */
export function orbitOnResult(project: Project): boolean {
  const c = project.composition
  if (!c.nodes[ORBIT_NODE]) return false
  return c.edgeOrder.some((id) => { const e = c.edges[id]; return !!e && e.source.nodeId === ORBIT_NODE && c.nodes[e.target.nodeId]?.kind === 'output' && e.target.portId === 'image' })
}
/** 지금 시각의 빠르기: 기본 빠르기 × (0.25 + 1.5 × 힘) — 힘 = force 입력(연결대로) */
export function orbitSpeedAt(project: Project, t: number, baseSpeed: number): number {
  const f = clamp(controlAt(project, ORBIT_NODE, 'force', t), 0, 1.5)
  return clamp(baseSpeed * (0.25 + 1.5 * f), 0, 5)
}
export function deriveOrbit(project: Project): OrbitResult {
  const on = orbitOnResult(project)
  const baseSpeed = clamp(base(project, ORBIT_NODE, 'speed', 1), 0, 5)
  const force = on ? clamp(ORBIT_TIMES.reduce((s, t) => s + controlAt(project, ORBIT_NODE, 'force', t), 0) / ORBIT_TIMES.length, 0, 1) : 0
  return { on, amount: force, speed: clamp(baseSpeed * (0.25 + 1.5 * force), 0, 5), count: Math.round(clamp(base(project, ORBIT_NODE, 'count', 400), 10, 2000)), baseSpeed }
}

