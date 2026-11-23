/**
 * CW-804 매체 사이 "값 복사"가 아니라 **관계 법칙의 이식**: 입자 무리의 정렬 법칙(Vicsek 1995) → 결합 발진기(Kuramoto 1975).
 *
 * | 입자 무리(particles.ts)              | 결합 발진기(이 파일)                       | 보존 / 바뀜 |
 * |---|---|---|
 * | 각 입자의 방향 θ                      | 각 발진기의 위상 θ                          | 보존: 원 위의 각도 |
 * | 이웃(공간 칸) 평균 방향 쪽으로 돈다    | **모든** 발진기의 위상 쪽으로 당긴다         | 바뀜: 이웃 = 공간 거리 → 전체(완전 그래프) |
 * | coupling × (평균 방향 − 내 방향)        | K × 평균 sin(θj − θi)                      | 보존: "남들 쪽으로 돌기" 크기 = 결합 |
 * | noise × 무작위                          | noise × 무작위(같은 seed 난수)              | 보존 |
 * | force → 빠르기(이동)                    | 고유 진동수 ωi(퍼짐 spread)가 서로 다름      | 바뀜: 이동 대신 제각각 도는 빠르기 |
 * | 정렬도 = |평균 방향 벡터|               | 질서도 r = |평균 위상 벡터|                  | 보존: 같은 수식 |
 * 둘 다 결합이 커지면 무질서 → 질서로 넘어간다(상전이). 이 노드의 출력은 질서도 r(0~1)과 박동 sin(평균 위상) — 소리 조절에 이으면 "맞춰지는 정도"가 들린다.
 * 업데이트 속도: 결과 바퀴마다(오디오 샘플 단위 아님). 상태(위상)는 문서에 없고 count·seed가 바뀌면 처음부터.
 */
import type { GraphNode, NodeId, Project } from '../model/types.ts'
import { seededRandom } from './signal.ts'
import { OSC_RELATION_PORTS } from '../model/relation-ports.ts'

export const isOscNode = (n: GraphNode | undefined): boolean => !!n && n.kind === 'source' && !n.mock && n.params.some((p) => p.id === 'spread') && n.ports.some((p) => p.id === 'order' && p.direction === 'out')

export function oscNode(id = 'node-osc'): GraphNode {
  const p = (pid: string, label: string, base: number, min: number, max: number) => ({ id: pid, label, base, min, max })
  return {
    id, kind: 'source', label: '결합 발진기(정렬 법칙 이식)', mock: false, effects: ['stateful', 'reads-time'],
    state: [{ id: 'phases', label: '발진기 위상', shape: 'buffer', version: 1 }],
    tags: ['관계 이식: Vicsek 정렬 → Kuramoto 결합'],
    ports: [
      { id: 'coupling', label: 'Coupling +', direction: 'in', domain: 'control', accepts: 'multi', combine: 'control-sum' },
      { id: 'order', label: 'Order r', direction: 'out', domain: 'control', unit: 'ratio', tags: ['질서도'] },
      { id: 'beat', label: 'Beat', direction: 'out', domain: 'control' },
      // PD-08 관계 잇기: 결합 그래프를 다른 노드의 실제 상태(예: 입자 이웃)에서 · 위상들을 상태로 내보냄
      ...OSC_RELATION_PORTS.map((q) => structuredClone(q)),
    ],
    params: [p('count', 'Count', 64, 2, 512), p('coupling', 'Coupling K', 0.8, 0, 6), p('spread', 'Spread(Hz)', 0.6, 0, 4), p('center', 'Center(Hz)', 1.5, 0, 20), p('noise', 'Noise', 0.05, 0, 1), p('seed', 'Seed', 3, 0, 999)],
    feedthrough: [],
  }
}

const num = (n: GraphNode, id: string, f: number) => { const v = n.params.find((x) => x.id === id)?.base; return typeof v === 'number' && Number.isFinite(v) ? v : f }
export interface OscSettings { count: number; coupling: number; spread: number; center: number; noise: number; seed: number }
export const oscSettings = (n: GraphNode): OscSettings => ({ count: Math.round(Math.min(512, Math.max(2, num(n, 'count', 64)))), coupling: Math.min(6, Math.max(0, num(n, 'coupling', 0.8))), spread: Math.min(4, Math.max(0, num(n, 'spread', 0.6))), center: Math.min(20, Math.max(0, num(n, 'center', 1.5))), noise: Math.min(1, Math.max(0, num(n, 'noise', 0.05))), seed: Math.round(num(n, 'seed', 3)) })

export class Oscillators {
  readonly phase: Float64Array
  readonly omega: Float64Array
  private readonly rand: () => number
  readonly count: number
  readonly seed: number
  constructor(count: number, seed: number, spread: number, center: number) {
    this.count = count; this.seed = seed
    this.rand = seededRandom(seed * 104729 + 7)
    this.phase = new Float64Array(count); this.omega = new Float64Array(count)
    for (let i = 0; i < count; i++) {
      this.phase[i] = this.rand() * Math.PI * 2
      // 고유 진동수: 가운데 center Hz, 코시(로렌츠) 분포 퍼짐 spread — Kuramoto의 고전 설정(임계 결합 Kc = 2·spread·2π)
      const u = Math.min(0.999, Math.max(0.001, this.rand()))
      this.omega[i] = 2 * Math.PI * (center + spread * Math.tan(Math.PI * (u - 0.5)) * 0.25)
    }
  }
  /** 한 단계: dθi = ωi + K·r·sin(ψ − θi) + 잡음(평균장 형태 — 모두와 결합한 것과 같은 식, 계산량 N) */
  step(dt: number, K: number, noise: number): void {
    if (!(dt > 0) || !Number.isFinite(dt)) return
    const { r, psi } = this.order()
    for (let i = 0; i < this.count; i++) {
      const d = this.omega[i]! + K * 2 * Math.PI * r * Math.sin(psi - this.phase[i]!) + noise * (this.rand() - 0.5) * 20
      this.phase[i] = (this.phase[i]! + d * dt) % (Math.PI * 2)
    }
  }
  /**
   * PD-08 그래프 결합(Kuramoto 1975의 네트워크 형태): dθi = ωi + K·2π·(1/deg i)·Σ_j∈이웃 sin(θj − θi) + 잡음. 이웃이 없으면 제 빠르기로만 돈다.
   * 그래프(CSR)는 다른 노드의 **실제 상태**에서 매 바퀴 새로 온다 — 평균장(모두와 결합)과 달리 무리 구조를 따라 부분 동기화가 생김.
   */
  stepGraph(dt: number, K: number, noise: number, g: { start: Int32Array; list: Int32Array }): { meanDegree: number; isolated: number } {
    if (!(dt > 0) || !Number.isFinite(dt) || g.start.length !== this.count + 1) return { meanDegree: 0, isolated: this.count }
    const next = new Float64Array(this.count)
    let deg = 0, iso = 0
    for (let i = 0; i < this.count; i++) {
      const a = g.start[i]!, b = g.start[i + 1]!, th = this.phase[i]!
      let s = 0
      for (let k = a; k < b; k++) s += Math.sin(this.phase[g.list[k]!]! - th)
      const d = b - a; deg += d; if (!d) iso++
      next[i] = th + (this.omega[i]! + (d ? K * 2 * Math.PI * s / d : 0) + noise * (this.rand() - 0.5) * 20) * dt
    }
    for (let i = 0; i < this.count; i++) this.phase[i] = next[i]! % (Math.PI * 2)
    return { meanDegree: deg / this.count, isolated: iso }
  }
  order(): { r: number; psi: number } {
    let c = 0, s = 0
    for (let i = 0; i < this.count; i++) { c += Math.cos(this.phase[i]!); s += Math.sin(this.phase[i]!) }
    return { r: Math.hypot(c, s) / this.count, psi: Math.atan2(s, c) }
  }
}

export const oscIds = (p: Project): NodeId[] => p.composition.nodeOrder.filter((id) => isOscNode(p.composition.nodes[id]))
