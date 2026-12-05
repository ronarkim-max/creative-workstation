/**
 * CW-305 실제 입자 시뮬레이션 첫 조각 (마스터 플랜 P3, CORE 아키텍처 "우선 1: 실제 한 바퀴").
 *
 * MOCK 그림(view.ts deriveMock)은 고정 노드 이름을 읽어 정해진 궤도를 그렸다. 이것은 **진짜 상태를 가진 시뮬레이션**이다:
 * 입자마다 위치·방향이 있고, 매 단계 이웃과 방향을 맞추려는 결합(coupling)과 흩뜨리는 잡음(noise)이 겨룬다.
 * 기법: 국소 정렬 모형(Vicsek et al., "Novel type of phase transition in a system of self-driven particles", PRL 75, 1995)을
 * 차용·변형 — 이웃 평균 방향으로 coupling만큼 돌고, noise만큼 흔들리며, 바깥 힘(force, 그래프로 들어오는 바람 등)이 빠르기를 바꾼다.
 * 고른 이유: 결합↔잡음이 겨루면 "모였다 흩어짐" 같은 질서 변화가 생기고, 그 질서를 **측정 가능한 한 숫자**(정렬도 = 평균 방향 벡터의 길이)로
 * 꺼낼 수 있어 다른 매체(소리)로 실제 상태를 잇기 좋다. 다른 규칙으로 바꾸고 싶으면 이 노드 대신 새 노드(코드 노드, P7)를 쓴다 — 고정 메뉴가 아님.
 *
 * 정직: CPU 계산 + Canvas 2D 그리기(GPU 아님). 결정적(같은 seed·같은 입력열이면 같은 상태). 그래프의 force 입력을 실제로 읽는다.
 */
import type { GraphNode, NodeId, Project } from '../model/types.ts'
import { seededRandom, seededRandomAt } from './signal.ts'
import { SIM_RELATION_PORTS } from '../model/relation-ports.ts'
import { createSeedProject } from '../model/seed.ts'
import { fieldSource, resultFormIds } from './form3d.ts'

export const SIM_NODE_TEMPLATE_ID = 'node-particles-sim'

/** 실제 시뮬레이션 노드인가: 그림 종류 + coupling 값 + coherence 출력(모양으로 판단 — 이름 고정 아님). */
export const isSimNode = (n: GraphNode | undefined): boolean =>
  !!n && n.kind === 'visual' && !n.mock && n.params.some((p) => p.id === 'coupling') && n.ports.some((p) => p.id === 'coherence' && p.direction === 'out')

export function simNode(id: string = SIM_NODE_TEMPLATE_ID): GraphNode {
  const p = (pid: string, label: string, base: number, min: number, max: number) => ({ id: pid, label, base, min, max })
  return {
    id, kind: 'visual', label: 'Particles (실제 시뮬레이션)', mock: false,
    effects: ['stateful', 'reads-time'],
    state: [{ id: 'particles', label: '입자 위치·방향', shape: 'buffer', version: 1 }],
    ports: [
      { id: 'force', label: 'Force', direction: 'in', domain: 'control', accepts: 'multi', combine: 'control-sum' },
      { id: 'out', label: 'Image', direction: 'out', domain: 'image' },
      { id: 'coherence', label: 'Coherence', direction: 'out', domain: 'control', unit: 'ratio', tags: ['입자 정렬도'] },
      // PD-08 관계 잇기(값 하나가 아니라 상태의 구조): 지금 누가 누구의 이웃인가 · 다른 노드의 위상들 쪽으로 방향을 끌림
      ...SIM_RELATION_PORTS.map((q) => structuredClone(q)),
    ],
    // 기본 결합 0.1·잡음 0.5 = 질서가 생겼다 무너지기를 되풀이하는 경계 근처(실측: 정렬도 0.24~0.44를 오감). 결합을 올리면 모이고, 잡음을 올리면 흩어짐.
    // CW-801 관계 규칙(이웃끼리 어떻게 영향을 주나): Attract(+모임/−흩어짐) · Lag(이웃의 몇 단계 전 방향에 반응 — 관계의 시간 지연) · Radius(이웃 거리, 칸)
    params: [p('count', 'Count', 300, 10, 2000), p('speed', 'Speed', 1, 0, 5), p('coupling', 'Coupling', 0.1, 0, 1), p('noise', 'Noise', 0.5, 0, 1), p('seed', 'Seed', 11, 0, 999), p('attract', 'Attract', 0, -1, 1), p('lag', 'Lag', 0, 0, 8), p('radius', 'Radius', 1, 1, 3), p('entrain', 'Entrain', 0.3, 0, 1)],
    feedthrough: [], // 상태를 거친다 — 같은 순간 즉시 통과 없음(되먹임 고리를 만들어도 숨은 0-지연이 아님)
  }
}

export interface SimSettings { count: number; speed: number; coupling: number; noise: number; seed: number; attract: number; lag: number; radius: number; entrain: number }
const param = (n: GraphNode, id: string, fallback: number) => { const v = n.params.find((x) => x.id === id)?.base; return typeof v === 'number' && Number.isFinite(v) ? v : fallback }
export const simSettings = (n: GraphNode): SimSettings => ({
  count: Math.round(Math.min(2000, Math.max(10, param(n, 'count', 300)))), speed: Math.min(5, Math.max(0, param(n, 'speed', 1))),
  coupling: Math.min(1, Math.max(0, param(n, 'coupling', 0.5))), noise: Math.min(1, Math.max(0, param(n, 'noise', 0.3))), seed: Math.round(param(n, 'seed', 11)),
  attract: Math.min(1, Math.max(-1, param(n, 'attract', 0))), lag: Math.round(Math.min(8, Math.max(0, param(n, 'lag', 0)))), radius: Math.round(Math.min(3, Math.max(1, param(n, 'radius', 1)))), entrain: Math.min(1, Math.max(0, param(n, 'entrain', 0.3))),
})

const GRID = 12 // 이웃 찾기 칸(한 변). 반경 = 1/GRID
const TAU = Math.PI * 2
const MAX_LAG = 8
/** 칸 감기 표: WRAP[c + o + 3] = (c + o + GRID*4) % GRID (o ∈ −3..3) */
const WRAP = Int32Array.from({ length: GRID + 6 }, (_, k) => (k - 3 + GRID * 4) % GRID)
/** d − Math.round(d) — 위치가 [0,1]이라 d ∈ [−1,1]이면 비교 셋으로(값 같음), 밖이면 원래 식 */
const wrapDelta = (d: number) => (d >= 0.5 ? (d <= 1 ? d - 1 : d - Math.round(d)) : d < -0.5 ? (d >= -1 ? d + 1 : d - Math.round(d)) : d)

/** RUST-ON-01: 판을 옮길 때 넘기는 숨은 상태 */
export interface ParticleHidden { drawn: number; ring: Float32Array[] }
export interface ParticleResume extends ParticleHidden { x: ArrayLike<number>; y: ArrayLike<number>; a: ArrayLike<number>; t: number; lastSpeed: number }
export const PARTICLE_MAX_LAG = MAX_LAG

export class ParticleSim {
  readonly count: number
  readonly seed: number
  readonly x: Float32Array
  readonly y: Float32Array
  readonly a: Float32Array
  private rand: () => number
  /** RUST-ON-01: 지금까지 뽑은 난수 수(생성 3n + 단계마다 n) — 판을 옮길 때 난수 위치를 잇는 데 */
  private drawn: number
  /** 지금까지 지난 시뮬레이션 시간(초) */
  t = 0
  /** 마지막 단계의 입자 빠르기(화면 너비/초). 이 모형에선 모든 입자가 같다 */
  lastSpeed = 0

  constructor(count: number, seed: number) {
    this.count = count; this.seed = seed
    this.rand = seededRandom(seed * 7919 + 1); this.drawn = 3 * count
    this.x = new Float32Array(count); this.y = new Float32Array(count); this.a = new Float32Array(count)
    for (let i = 0; i < count; i++) { this.x[i] = this.rand(); this.y[i] = this.rand(); this.a[i] = this.rand() * TAU }
    this.nx = new Float32Array(count); this.cs = new Float64Array(count); this.sn = new Float64Array(count)
    this.cellList = new Int32Array(count); this.cellOf = new Int32Array(count); this.ring = new Float32Array(count * (MAX_LAG + 1))
  }

  /**
   * RUST-PART-01 Q-RUST-2('코드로', 11-25): Rust 판과 같은 구조로 — 바퀴마다 새 배열을 만들지 않음(칸 나누기 = 미리 잡은 CSR, next·cos·sin·lag 고리 미리) ·
   * 칸 감기 표(입자·칸마다 % 두 번 대신) · 감싼 거리 d − round(d)를 비교 셋으로(d ∈ [−1,1]: round = −1·0·1, d − (−0) = d · d − (−1) = d + 1 — IEEE에서 같은 연산).
   * 더하는 순서(칸 ox→oy, 칸 안은 입자 번호 순)·난수 뽑는 순서·f32/f64 자리는 그대로라 상태가 비트까지 같다(CW-408 지문 · tools/perf/particles-diff.ts 차등).
   */
  private readonly nx: Float32Array
  private readonly cs: Float64Array
  private readonly sn: Float64Array
  private readonly cellStart = new Int32Array(GRID * GRID + 1)
  private readonly cellFill = new Int32Array(GRID * GRID)
  private readonly cellList: Int32Array
  private readonly cellOf: Int32Array
  /** CW-801 lag: 이웃의 몇 단계 전 방향에 반응하나(관계의 시간 지연). 지난 방향 고리(칸 MAX_LAG+1개 — 앞 = 가장 오래된 것) */
  private readonly ring: Float32Array
  private ringStart = 0
  private ringLen = 0

  /** 한 단계. force = 그래프의 force 입력(바람 등, 0 이상 권장). 비정상 값은 0으로(조용히 퍼지지 않게). */
  step(dt: number, s: Pick<SimSettings, 'speed' | 'coupling' | 'noise'> & Partial<Pick<SimSettings, 'attract' | 'lag' | 'radius'>>, force: number): void {
    if (!(dt > 0) || !Number.isFinite(dt)) return
    const f = Number.isFinite(force) ? Math.max(0, Math.min(4, force)) : 0
    const n = this.count, { x, y, a, cs, sn, cellStart, cellFill, cellList, cellOf, nx } = this
    this.drawn += n // 아래 입자마다 난수 하나
    // 칸 나누기(CSR) — 칸 안은 입자 번호 순(전의 buckets[c].push(i)와 같은 순서)
    cellFill.fill(0)
    for (let i = 0; i < n; i++) { const c = (Math.floor(x[i]! * GRID) % GRID) * GRID + (Math.floor(y[i]! * GRID) % GRID); cellOf[i] = c; cellFill[c]!++ }
    let acc = 0
    for (let c = 0; c < GRID * GRID; c++) { cellStart[c] = acc; acc += cellFill[c]!; cellFill[c] = cellStart[c]! }
    cellStart[GRID * GRID] = acc
    for (let i = 0; i < n; i++) cellList[cellFill[cellOf[i]!]!++] = i
    // CW-408(실측 병목: 2000개에서 바퀴당 6~8ms): 이웃마다 cos/sin을 다시 계산하던 것을 입자마다 한 번으로. 같은 입력·같은 함수라 결과는 비트까지 같다(시험).
    // CW-801 관계 규칙: lag(이웃의 lag단계 전 방향에 맞춤) · radius(이웃 칸 반경) · attract(+ 이웃 무게중심 쪽으로, − 멀어짐). 기본(0·0·1)이면 예전 계산 그대로(비트 동일 시험)
    const lag = Math.max(0, Math.min(8, Math.round(s.lag ?? 0))), R = Math.max(1, Math.min(3, Math.round(s.radius ?? 1))), attract = s.attract ?? 0
    if (lag > 0) {
      if (this.ringLen === MAX_LAG + 1) { this.ringStart = (this.ringStart + 1) % (MAX_LAG + 1); this.ringLen-- }
      this.ring.set(a, ((this.ringStart + this.ringLen) % (MAX_LAG + 1)) * n); this.ringLen++
      while (this.ringLen > lag + 1) { this.ringStart = (this.ringStart + 1) % (MAX_LAG + 1); this.ringLen-- }
    } else if (this.ringLen) { this.ringLen = 0; this.ringStart = 0 }
    const seen = lag > 0 ? this.ring.subarray(this.ringStart * n, this.ringStart * n + n) : a
    for (let i = 0; i < n; i++) { cs[i] = Math.cos(seen[i]!); sn[i] = Math.sin(seen[i]!) }
    for (let i = 0; i < n; i++) {
      const xi = x[i]!, yi = y[i]!, ai = a[i]!, cx = (cellOf[i]! / GRID) | 0, cy = cellOf[i]! % GRID
      let sx = 0, sy = 0, px = 0, py = 0, m = 0
      for (let ox = -R; ox <= R; ox++) for (let oy = -R; oy <= R; oy++) {
        const c = WRAP[cx + ox + 3]! * GRID + WRAP[cy + oy + 3]!
        for (let k = cellStart[c]!, e = cellStart[c + 1]!; k < e; k++) {
          const j = cellList[k]!
          sx += cs[j]!; sy += sn[j]!
          if (attract !== 0 && j !== i) { px += wrapDelta(x[j]! - xi); py += wrapDelta(y[j]! - yi); m++ }
        }
      }
      const mean = Math.atan2(sy, sx)
      let d = mean - ai; d = Math.atan2(Math.sin(d), Math.cos(d))
      let turn = s.coupling * d
      if (attract !== 0 && m > 0) { let dc = Math.atan2(py, px) - ai; dc = Math.atan2(Math.sin(dc), Math.cos(dc)); turn += attract * dc }
      nx[i] = ai + turn + s.noise * (this.rand() - 0.5) * Math.PI
    }
    const v = s.speed * (0.15 + 0.6 * f) * 0.12 // 화면 너비/초 — 모든 입자가 같은 빠르기(방향만 다름)
    this.lastSpeed = v
    for (let i = 0; i < n; i++) {
      a[i] = nx[i]!
      x[i] = (((x[i]! + Math.cos(a[i]!) * v * dt) % 1) + 1) % 1
      y[i] = (((y[i]! + Math.sin(a[i]!) * v * dt) % 1) + 1) % 1
    }
    this.t += dt
  }

  /**
   * RUST-ON-01 숨은 상태(판을 옮길 때 — particles-rs.ts): 뽑은 난수 수 + lag 고리(앞 = 가장 오래된 것, 복사본).
   * 보이는 상태(x·y·a·t·lastSpeed)와 이것을 합치면 다음 단계가 비트까지 같다.
   */
  hidden(): ParticleHidden {
    const n = this.count, ring: Float32Array[] = []
    for (let k = 0; k < this.ringLen; k++) { const s0 = ((this.ringStart + k) % (MAX_LAG + 1)) * n; ring.push(this.ring.slice(s0, s0 + n)) }
    return { drawn: this.drawn, ring }
  }
  /** RUST-ON-01: 보이는 상태 + 숨은 상태에서 JS 판을 다시 만듦(값은 복사) — 다음 단계가 원래 시뮬레이션과 비트까지 같다 */
  static resume(count: number, seed: number, s: ParticleResume): ParticleSim {
    const sim = new ParticleSim(count, seed), n = count
    if (s.x.length !== n || s.y.length !== n || s.a.length !== n || s.ring.length > MAX_LAG + 1 || s.ring.some((r) => r.length !== n)) throw new Error('이어받을 상태 크기가 다름')
    sim.x.set(s.x); sim.y.set(s.y); sim.a.set(s.a); sim.t = s.t; sim.lastSpeed = s.lastSpeed
    sim.rand = seededRandomAt(seed * 7919 + 1, s.drawn); sim.drawn = s.drawn
    s.ring.forEach((r, k) => sim.ring.set(r, k * n)); sim.ringStart = 0; sim.ringLen = s.ring.length
    return sim
  }

  /**
   * PD-08 이웃 그래프(실제 상태에서): members[i] = i번째 꼭짓점이 따라가는 입자 번호. 두 입자가 같은 칸 또는 R칸 안(시뮬레이션과 같은 이웃 규칙)이면 이웃.
   * 돌려줌: CSR(start[i]..start[i+1] 사이 list = i의 이웃 꼭짓점 번호). 자기 자신은 뺌.
   */
  neighbourGraph(members: ArrayLike<number>, R: number): { start: Int32Array; list: Int32Array } {
    const m = members.length, cell = new Int32Array(m), buckets = new Map<number, number[]>()
    for (let i = 0; i < m; i++) { const k = members[i]! % this.count, c = (Math.floor(this.x[k]! * GRID) % GRID) * GRID + (Math.floor(this.y[k]! * GRID) % GRID); cell[i] = c; let b = buckets.get(c); if (!b) buckets.set(c, b = []); b.push(i) }
    const start = new Int32Array(m + 1), out: number[] = []
    for (let i = 0; i < m; i++) {
      start[i] = out.length
      const cx = Math.floor(cell[i]! / GRID), cy = cell[i]! % GRID
      for (let ox = -R; ox <= R; ox++) for (let oy = -R; oy <= R; oy++) for (const j of buckets.get(((cx + ox + GRID * 4) % GRID) * GRID + ((cy + oy + GRID * 4) % GRID)) ?? []) if (j !== i) out.push(j)
    }
    start[m] = out.length
    return { start, list: Int32Array.from(out) }
  }

  /** PD-08 끌림: 입자 k의 방향이 위상 phases[k mod n] 쪽으로 strength만큼(한 바퀴 비율) 돈다 — 원 위의 각도끼리(값 복사가 아니라 상태끼리). */
  entrain(phases: ArrayLike<number>, strength: number): void {
    const n = phases.length
    if (!n || !(strength > 0)) return
    for (let k = 0; k < this.count; k++) { const d = phases[k % n]! - this.a[k]!; this.a[k] = this.a[k]! + strength * Math.atan2(Math.sin(d), Math.cos(d)) }
  }

  /** 정렬도(order parameter): 입자 방향 단위 벡터 평균의 길이, 0(제각각) ~ 1(모두 같은 방향). 실제 상태에서 계산. */
  coherence(): number {
    let sx = 0, sy = 0
    for (let i = 0; i < this.count; i++) { sx += Math.cos(this.a[i]!); sy += Math.sin(this.a[i]!) }
    const c = Math.hypot(sx, sy) / Math.max(1, this.count)
    return Number.isFinite(c) ? c : 0
  }
}

/** 시험·비교용: 입자를 w×h 흑백 점으로 찍은 RGBA(화면 그리기와 같은 위치). */
export function rasterize(sim: ParticleSim, w: number, h: number): Uint8ClampedArray {
  const px = new Uint8ClampedArray(w * h * 4)
  for (let i = 0; i < sim.count; i++) {
    const X = Math.min(w - 1, Math.floor(sim.x[i]! * w)), Y = Math.min(h - 1, Math.floor(sim.y[i]! * h)), k = (Y * w + X) * 4
    px[k] = 255; px[k + 1] = 255; px[k + 2] = 255; px[k + 3] = 255
  }
  return px
}

/** 결과(Result)의 그림 입력에 바로 이어진 실제 시뮬레이션 노드들(작품 순서) — 결과 화면이 2D로 그리는 것. */
export function directResultSimIds(p: Project): NodeId[] {
  const { nodes, edges, nodeOrder } = p.composition
  const into = new Set(Object.values(edges).filter((e) => { const t = nodes[e.target.nodeId]; return t?.kind === 'output' && t.ports.some((q) => q.id === e.target.portId && q.domain === 'image') }).map((e) => e.source.nodeId))
  return nodeOrder.filter((id) => into.has(id) && isSimNode(nodes[id]))
}
/**
 * 결과에 실제로 닿는 시뮬레이션 전부(작품 순서): 결과 그림 입력에 바로 이어진 것 + 결과에 이어진 **실제 3D 형태의 field 입력**에 이어진 것(PD-01 —
 * 입자가 형태를 둘러싼 껍질에서 움직이며 표면을 누름). 결과 바퀴가 돌리는 것은 이 목록(닿지 않는 시뮬레이션은 돌리지 않음 — 지어내지 않음).
 */
export function resultSimIds(p: Project): NodeId[] {
  const { nodes, nodeOrder } = p.composition
  const direct = new Set(directResultSimIds(p))
  for (const f of resultFormIds(p)) { const s = fieldSource(p, f); if (s && isSimNode(nodes[s])) direct.add(s) }
  return nodeOrder.filter((id) => direct.has(id))
}

/**
 * 시험 A(마스터 플랜 CW-306) 예제 작품: 바람(seed 신호) → Mapper → **입자의 force** · 입자의 **정렬도 → FM 변조** · 입자 그림 → Result.
 * 예제 작품에서 MOCK 입자 노드를 실제 시뮬레이션으로 바꾼 것(소리는 바람을 직접 읽지 않고 **입자 상태를 거쳐** 듣는다).
 */
export function simExampleProject(): Project {
  const p = createSeedProject()
  const c = p.composition
  for (const id of ['edge-mapper-particle', 'edge-particle-result', 'edge-mapper-audio']) { delete c.edges[id]; c.edgeOrder.splice(c.edgeOrder.indexOf(id), 1) }
  delete c.nodes['node-particle-motion']; c.nodeOrder.splice(c.nodeOrder.indexOf('node-particle-motion'), 1)
  p.layout.nodes[SIM_NODE_TEMPLATE_ID] = p.layout.nodes['node-particle-motion'] ?? { x: 520, y: 260 }
  delete p.layout.nodes['node-particle-motion']
  c.nodes[SIM_NODE_TEMPLATE_ID] = simNode(); c.nodeOrder.splice(2, 0, SIM_NODE_TEMPLATE_ID)
  const e = (id: string, s: string, sp: string, t: string, tp: string) => { c.edges[id] = { id, source: { nodeId: s, portId: sp }, target: { nodeId: t, portId: tp } }; c.edgeOrder.push(id) }
  e('edge-mapper-sim', 'node-mapper', 'out', SIM_NODE_TEMPLATE_ID, 'force')
  e('edge-sim-result', SIM_NODE_TEMPLATE_ID, 'out', 'node-result', 'image')
  e('edge-sim-fm', SIM_NODE_TEMPLATE_ID, 'coherence', 'node-audio-fm', 'mod')
  p.id = 'example-sim'; p.name = '시험 A · 바람 → 입자(실제) → 소리'
  return p
}
