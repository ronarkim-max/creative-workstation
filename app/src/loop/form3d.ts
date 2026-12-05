/**
 * PD-01 · CW-305 확장 — **실제 3D 형태**(표면이 상태를 가진 막). MOCK 와이어 큐브(isShape: 회전만, 그래프와 무관한 그림)와 다른 것.
 *
 * 무엇: 정이십면체를 나눈 구면 메시(icosphere). 꼭짓점마다 반지름 방향 변위 d와 속도 v를 가진다(상태 슬롯 'surface').
 * 매 단계 메시 위 파동 방정식(그래프 라플라시안)으로 변위가 이웃에 퍼지고, 복원력(stiffness)·감쇠(damping)가 겨룬다.
 *   a_i = tension · Σ_j∈N(i) (d_j − d_i) / |N(i)|  −  stiffness · d_i  −  damping · v_i  +  구동(i)
 * 구동은 모두 **그래프에서** 온다(고정 노드 이름 없음):
 *  - push(control): 바람 같은 힘 — 천천히 떠도는 한 지점(seed로 정한 경로)을 누른다
 *  - pulse(control): 표면 전체를 고르게 부풀리거나 오므림(숨쉬기)
 *  - twist(control): 회전 빠르기에 더함(보는 각도, 상태 아님)
 *  - field(image): 이어진 **실제 입자 시뮬레이션의 입자들**이 껍질 위 자기 자리의 표면을 누른다(입자 상태 → 3D 상태, 값 복사 아님)
 * 출력: out(image, 결과 그림) · energy(표면 변위 RMS, 0~1 근처) · ripple(평균 속도) — 다른 매체(소리·발진기)의 원인이 될 수 있다(매체 동등).
 *
 * 기법(차용·변형, 원리만 — 코드 복사 없음):
 *  - 메시 위 이산 라플라시안으로 파동 퍼뜨리기: 그래프 라플라시안(우산 연산자, Taubin 1995 "A signal processing approach to fair surface design")의
 *    균등 가중 판을 변위 스칼라장에 쓴다. 매끈하게 하는 대신 질량-용수철 파동(Provot 1995식 질량-용수철 천 모형의 변위 1차원 판)으로 진동하게 바꿈.
 *  - 정이십면체 분할(icosphere): 널리 쓰이는 구 분할법(꼭짓점 균일).
 * 안정성: 명시적 오일러 반-암시(semi-implicit Euler, 속도 먼저) + 하위 단계(substep, dt ≤ 1/240s). 비정상 값은 0으로(조용히 퍼지지 않게, 표시).
 *
 * 정직: 계산은 CPU(결정적: 같은 seed·같은 입력열이면 같은 상태), 그리기는 WebGL2(없으면 Canvas 2D 선 그림 — 화면이 그렇게 말함).
 * GPU 계산 아님. 결과 바퀴마다 한 번(오디오 샘플 단위 아님).
 */
import type { GraphNode, NodeId, Project } from '../model/types.ts'
import { seededRandom } from './signal.ts'
import { edgesInto } from '../model/graph-index.ts'

export const FORM_NODE_TEMPLATE_ID = 'node-form3d'

/** 실제 3D 형태 노드인가: 그림 종류 + mock 아님 + tension 값 + energy 출력(모양으로 판단 — 이름 고정 아님). */
export const isFormNode = (n: GraphNode | undefined): boolean =>
  !!n && n.kind === 'visual' && !n.mock && n.params.some((p) => p.id === 'tension') && n.ports.some((p) => p.id === 'energy' && p.direction === 'out')

export function formNode(id: string = FORM_NODE_TEMPLATE_ID): GraphNode {
  const p = (pid: string, label: string, base: number, min: number, max: number, unit?: string) => ({ id: pid, label, base, min, max, ...(unit ? { unit } : {}) })
  return {
    id, kind: 'visual', label: '3D 형태 (실제 표면 계산)', mock: false,
    effects: ['stateful', 'reads-time'],
    state: [{ id: 'surface', label: '표면 변위·속도(꼭짓점마다)', shape: 'buffer', version: 1 }],
    tags: ['3D', '표면 파동'],
    ports: [
      { id: 'push', label: 'Push', direction: 'in', domain: 'control', accepts: 'multi', combine: 'control-sum' },
      { id: 'pulse', label: 'Pulse', direction: 'in', domain: 'control', accepts: 'multi', combine: 'control-sum' },
      { id: 'twist', label: 'Twist', direction: 'in', domain: 'control', accepts: 'multi', combine: 'control-sum' },
      { id: 'field', label: 'Swarm field', direction: 'in', domain: 'image', accepts: 'single', shape: 'buffer', tags: ['입자 자리'] },
      { id: 'out', label: 'Image', direction: 'out', domain: 'image' },
      { id: 'energy', label: 'Energy', direction: 'out', domain: 'control', unit: 'ratio', tags: ['표면 출렁임'] },
      { id: 'ripple', label: 'Ripple', direction: 'out', domain: 'control', tags: ['표면 빠르기'] },
    ],
    // 기본값 실측(form3d.test): 바람만으로 energy 0.05~0.2를 오가고, 입자가 누르면 더 거칠어진다. tension↑ = 물결이 멀리·빨리, stiffness↑ = 빨리 제자리, damping↑ = 빨리 잦아듦
    params: [
      p('detail', 'Detail', 4, 1, 5), p('radius', 'Radius', 0.62, 0.2, 1), p('tension', 'Tension', 2.5, 0, 40), p('stiffness', 'Stiffness', 3, 0, 40),
      p('damping', 'Damping', 1.2, 0, 20), p('pushGain', 'Push gain', 1.2, 0, 8), p('swarmGain', 'Swarm gain', 1.8, 0, 8), p('spin', 'Spin', 0.06, -2, 2, 'Hz'), p('seed', 'Seed', 5, 0, 999),
    ],
    feedthrough: [], // 상태를 거친다 — 되먹임 고리를 만들어도 숨은 0-지연이 아님(입자·발진기와 같음)
  }
}

export interface FormSettings { detail: number; radius: number; tension: number; stiffness: number; damping: number; pushGain: number; swarmGain: number; spin: number; seed: number }
const num = (n: GraphNode, id: string, f: number) => { const v = n.params.find((x) => x.id === id)?.base; return typeof v === 'number' && Number.isFinite(v) ? v : f }
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
export const formSettings = (n: GraphNode): FormSettings => ({
  detail: Math.round(clamp(num(n, 'detail', 4), 1, 5)), radius: clamp(num(n, 'radius', 0.62), 0.2, 1), tension: clamp(num(n, 'tension', 2.5), 0, 40), stiffness: clamp(num(n, 'stiffness', 3), 0, 40),
  damping: clamp(num(n, 'damping', 1.2), 0, 20), pushGain: clamp(num(n, 'pushGain', 1.2), 0, 8), swarmGain: clamp(num(n, 'swarmGain', 1.8), 0, 8), spin: clamp(num(n, 'spin', 0.06), -2, 2), seed: Math.round(num(n, 'seed', 5)),
})
/** 상태를 처음부터 다시 만들어야 하는 값(메시 모양·seed). 나머지 값은 상태를 이어받는다(STATE-01: 같은 슬롯). */
export const formKey = (s: FormSettings) => `${s.detail}|${s.seed}`

// ---------- icosphere ----------
export interface Mesh { pos: Float32Array; tris: Uint32Array; nbr: Int32Array; nbrStart: Int32Array }
const meshCache = new Map<number, Mesh>()
export function icosphere(detail: number): Mesh {
  const hit = meshCache.get(detail); if (hit) return hit
  const t = (1 + Math.sqrt(5)) / 2
  const v: number[][] = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map((p) => { const l = Math.hypot(p[0]!, p[1]!, p[2]!); return [p[0]! / l, p[1]! / l, p[2]! / l] })
  let f: number[][] = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]]
  for (let s = 1; s < detail; s++) {
    const mid = new Map<string, number>(), next: number[][] = []
    const m = (a: number, b: number) => { const k = a < b ? `${a}_${b}` : `${b}_${a}`; let i = mid.get(k); if (i === undefined) { const p = v[a]!, q = v[b]!, x = p[0]! + q[0]!, y = p[1]! + q[1]!, z = p[2]! + q[2]!, l = Math.hypot(x, y, z); i = v.length; v.push([x / l, y / l, z / l]); mid.set(k, i) } return i }
    for (const [a, b, c] of f) { const ab = m(a!, b!), bc = m(b!, c!), ca = m(c!, a!); next.push([a!, ab, ca], [b!, bc, ab], [c!, ca, bc], [ab, bc, ca]) }
    f = next
  }
  const nv = v.length, sets: Set<number>[] = Array.from({ length: nv }, () => new Set())
  for (const [a, b, c] of f) { sets[a!]!.add(b!).add(c!); sets[b!]!.add(a!).add(c!); sets[c!]!.add(a!).add(b!) }
  const nbrStart = new Int32Array(nv + 1); for (let i = 0; i < nv; i++) nbrStart[i + 1] = nbrStart[i]! + sets[i]!.size
  const nbr = new Int32Array(nbrStart[nv]!); for (let i = 0; i < nv; i++) { let k = nbrStart[i]!; for (const j of sets[i]!) nbr[k++] = j }
  const mesh: Mesh = { pos: Float32Array.from(v.flat()), tris: Uint32Array.from(f.flat()), nbr, nbrStart }
  meshCache.set(detail, mesh)
  return mesh
}

/** 입자 자리(토러스 [0,1)²)를 형태를 둘러싼 껍질 위 방향으로. 경도 = x·2π, 위도 = (y−½)·0.9π (극 근처 조금 비움). 그리기와 누르기가 같은 함수. */
export function shellDir(x: number, y: number): [number, number, number] {
  const lon = x * Math.PI * 2, lat = (y - 0.5) * Math.PI * 0.9, c = Math.cos(lat)
  return [c * Math.cos(lon), Math.sin(lat), c * Math.sin(lon)]
}
const LON = 72, LAT = 36
/** 방향 → 가장 가까운 꼭짓점(경위도 칸으로 미리 계산 — 입자 수천 개를 매 바퀴 찾는 비용을 줄임) */
const lookupCache = new Map<number, Int32Array>()
function vertexLookup(detail: number): Int32Array {
  const hit = lookupCache.get(detail); if (hit) return hit
  const { pos } = icosphere(detail), nv = pos.length / 3, out = new Int32Array(LON * LAT)
  for (let a = 0; a < LON; a++) for (let b = 0; b < LAT; b++) {
    const [x, y, z] = shellDir((a + 0.5) / LON, (b + 0.5) / LAT)
    let best = 0, bd = -2
    for (let i = 0; i < nv; i++) { const d = pos[i * 3]! * x + pos[i * 3 + 1]! * y + pos[i * 3 + 2]! * z; if (d > bd) { bd = d; best = i } }
    out[a * LAT + b] = best
  }
  lookupCache.set(detail, out)
  return out
}
export const vertexAt = (detail: number, x: number, y: number): number => vertexLookup(detail)[(Math.min(LON - 1, Math.floor(((x % 1) + 1) % 1 * LON))) * LAT + Math.min(LAT - 1, Math.floor(((y % 1) + 1) % 1 * LAT))]!

/** 입자 자리 묶음(field 입력). 이어진 시뮬레이션의 실제 상태를 그대로 읽는다(복사·추정 없음). */
export interface FieldInput { x: Float32Array; y: Float32Array; count: number }
export interface FormInputs { push: number; pulse: number; twist: number; field?: FieldInput | null }

export class SurfaceForm {
  readonly detail: number
  readonly seed: number
  readonly mesh: Mesh
  /** 상태 슬롯 'surface': 변위·속도 */
  readonly d: Float32Array
  readonly v: Float32Array
  /** 누르는 자리(바람)의 지금 방향 — seed로 정한 경로를 천천히 떠돎 */
  t = 0
  angle = 0
  /** 마지막 단계에서 비정상 값을 0으로 바꾼 횟수(0이 아니면 화면에 표시) */
  nonFinite = 0
  private readonly wander: [number, number, number, number]
  private readonly press: Float32Array
  constructor(detail: number, seed: number) {
    this.detail = detail; this.seed = seed; this.mesh = icosphere(detail)
    const n = this.mesh.pos.length / 3
    this.d = new Float32Array(n); this.v = new Float32Array(n); this.press = new Float32Array(n)
    const r = seededRandom(seed * 104729 + 17)
    this.wander = [r() * 6.283, r() * 6.283, 0.11 + r() * 0.2, 0.07 + r() * 0.17]
  }
  get vertexCount() { return this.d.length }
  /** 바람이 누르는 지금 방향(단위 벡터) */
  pushDir(t = this.t): [number, number, number] {
    const [p0, q0, wp, wq] = this.wander, lon = p0 + t * wp * 6.283, lat = Math.sin(q0 + t * wq * 6.283) * 1.1, c = Math.cos(lat)
    return [c * Math.cos(lon), Math.sin(lat), c * Math.sin(lon)]
  }
  step(dt: number, s: FormSettings, inp: FormInputs): void {
    if (!(dt > 0) || !Number.isFinite(dt)) return
    const fin = (x: number) => (Number.isFinite(x) ? x : 0)
    const push = clamp(fin(inp.push), -4, 4), pulse = clamp(fin(inp.pulse), -4, 4), twist = clamp(fin(inp.twist), -4, 4)
    const { pos, nbr, nbrStart } = this.mesh, n = this.d.length, d = this.d, v = this.v
    // 입자 누르기: 꼭짓점마다 그 자리에 있는 입자 수(이번 바퀴) — 입자 상태 → 표면 힘
    // RUST-FORM-01(11-25 '코드로' — Rust 판과 같은 구조): 누르기 칸은 미리 잡아 비움(바퀴마다 새 배열 없음) · 자리 찾기 표는 한 번 꺼냄(vertexAt과 같은 식)
    const press = this.press; press.fill(0)
    if (inp.field && s.swarmGain > 0) {
      const f = inp.field, k = s.swarmGain * 2400 / Math.max(1, f.count), lk = vertexLookup(this.detail) // 입자 수가 달라도 전체 세기는 비슷하게
      for (let i = 0; i < f.count; i++) { const x = f.x[i]!, y = f.y[i]!; press[lk[(Math.min(LON - 1, Math.floor(((x % 1) + 1) % 1 * LON))) * LAT + Math.min(LAT - 1, Math.floor(((y % 1) + 1) % 1 * LAT))]!]! += k }
    }
    const steps = Math.max(1, Math.ceil(dt * 240)), h = dt / steps
    let bad = 0
    for (let st = 0; st < steps; st++) {
      const [px, py, pz] = this.pushDir(this.t)
      for (let i = 0; i < n; i++) {
        const a0 = nbrStart[i]!, a1 = nbrStart[i + 1]!
        let lap = 0; for (let k = a0; k < a1; k++) lap += d[nbr[k]!]!
        lap = lap / (a1 - a0) - d[i]!
        const dot = pos[i * 3]! * px + pos[i * 3 + 1]! * py + pos[i * 3 + 2]! * pz
        // max(0, dot)이 +0이면 (+0)**6 = +0 — 거듭제곱을 부르지 않고 같은 값(곱셈 식은 그대로라 0의 부호까지 같음). 표면의 약 절반이 바람 반대쪽
        const m0 = Math.max(0, dot), w6 = m0 === 0 ? 0 : m0 ** 6
        const drive = s.pushGain * push * w6 * 6 + pulse * 0.8 - press[i]! * 0.12
        let acc = s.tension * lap * 60 - s.stiffness * d[i]! * 4 - s.damping * v[i]! * 2 + drive
        if (!Number.isFinite(acc)) { acc = 0; bad++ }
        let vi = v[i]! + acc * h; if (!Number.isFinite(vi)) { vi = 0; bad++ }
        v[i] = clamp(vi, -20, 20)
      }
      for (let i = 0; i < n; i++) { let di = d[i]! + v[i]! * h; if (!Number.isFinite(di)) { di = 0; bad++ } d[i] = clamp(di, -0.6, 0.6) }
      this.t += h
    }
    this.nonFinite = bad
    this.angle += (s.spin + twist * 0.25) * dt * Math.PI * 2
  }
  /** 표면 출렁임(변위 RMS를 0~1 근처로) — 소리·발진기 등 다른 매체가 읽는 실제 상태 특징 */
  energy(): number { let s = 0; for (let i = 0; i < this.d.length; i++) s += this.d[i]! * this.d[i]!; const e = Math.sqrt(s / this.d.length) * 8; return Number.isFinite(e) ? Math.min(2, e) : 0 }
  ripple(): number { let s = 0; for (let i = 0; i < this.v.length; i++) s += Math.abs(this.v[i]!); const r = s / this.v.length; return Number.isFinite(r) ? Math.min(4, r) : 0 }
}

/** 결과(Result) 그림 입력에서 거슬러 올라가 닿는 실제 3D 형태 노드들(작품 순서). */
export function resultFormIds(p: Project): NodeId[] {
  const { nodes, edges, nodeOrder } = p.composition
  const into = new Set(Object.values(edges).filter((e) => { const t = nodes[e.target.nodeId]; return t?.kind === 'output' && t.ports.some((q) => q.id === e.target.portId && q.domain === 'image') }).map((e) => e.source.nodeId))
  return nodeOrder.filter((id) => into.has(id) && isFormNode(nodes[id]))
}
/** 형태의 field 입력에 이어진 노드(첫 연결) */
export function fieldSource(p: Project, formId: NodeId): NodeId | null {
  return edgesInto(p.composition, formId, 'field')[0]?.source.nodeId ?? null // PERF-WORKER-01 색인(같은 첫 연결)
}

/** 화면 좌표로 투영(그리기·고르기 공통). 회전 angle(y축) + 약간 내려다봄. 돌려준 값: 화면 x·y(px), 깊이(작을수록 앞) */
export function project3d(x: number, y: number, z: number, angle: number, cx: number, cy: number, scale: number): [number, number, number] {
  const ca = Math.cos(angle), sa = Math.sin(angle)
  const x1 = x * ca + z * sa, z1 = -x * sa + z * ca
  const tilt = 0.32, ct = Math.cos(tilt), st = Math.sin(tilt)
  const y2 = y * ct - z1 * st, z2 = y * st + z1 * ct
  const k = 3 / (3 + z2)
  return [cx + x1 * scale * k, cy - y2 * scale * k, z2]
}
/** 꼭짓점 i의 실제 자리(반지름 × (1 + 변위)) */
export function vertexWorld(form: SurfaceForm, radius: number, i: number): [number, number, number] {
  const r = radius * (1 + form.d[i]!), p = form.mesh.pos
  return [p[i * 3]! * r, p[i * 3 + 1]! * r, p[i * 3 + 2]! * r]
}

// ---------- PD-03: 결과 화면에서 3D 형태·껍질 위 입자 고르기 (그리기와 같은 투영) ----------

/** 형태 여러 개를 가로로 나눠 놓는 자리(그리기·고르기 공통, CSS px 또는 장치 px 어느 쪽이든 같은 비율) */
export function formLayout(n: number, width: number, height: number): { cx: number; cy: number; scale: number }[] {
  const out: { cx: number; cy: number; scale: number }[] = []
  for (let i = 0; i < n; i++) out.push({ cx: width * (i + 0.5) / n, cy: height * 0.52, scale: Math.min(width / n, height) * 0.36 })
  return out
}
/** 입자가 도는 껍질 반지름 = 형태 반지름 × 이것(그리기·고르기·누르기 공통) */
export const SHELL = 1.35

/** 결과 화면에서 고른 3D 형태의 한 자리(꼭짓점). key = formKey(detail|seed) — 바뀌면 다른 메시라 버림 */
export interface FormSelection { nodeId: NodeId; key: string; vertex: number }
export const formSelectionValid = (p: Project, s: FormSelection) => { const n = p.composition.nodes[s.nodeId]; return isFormNode(n) && formKey(formSettings(n!)) === s.key && resultFormIds(p).includes(s.nodeId) }

/** 한 장면(그리기·고르기가 같이 씀) */
export interface FormSceneView { id: NodeId; form: SurfaceForm; key: string; radius: number; fieldId: NodeId | null; field: (FieldInput & { key: string }) | null }

/** 고르기 결과: 껍질 위 실제 입자 하나 또는 표면 한 자리 */
export type FormPick = { kind: 'particle'; simId: NodeId; simKey: string; index: number } | { kind: 'surface'; sel: FormSelection } | null

/** 화면 좌표(x,y — width·height와 같은 단위)에서 가장 가까운 것: 앞쪽 입자(반경 안) → 형태 표면(앞쪽 꼭짓점) */
export function pickInForms(scenes: readonly FormSceneView[], x: number, y: number, width: number, height: number, radiusPx = 9, surfaceOnly = false): FormPick {
  const lay = formLayout(scenes.length, width, height)
  let best: FormPick = null, bestD = radiusPx * radiusPx
  // surfaceOnly: 껍질 위 입자를 건너뛰고 그 아래 표면만 본다(잡아 돌리기의 "고른 형태 위에서 시작했나" — 입자는 계속 움직여서 같은 자리에도 있다가 없다가 함)
  if (!surfaceOnly) scenes.forEach((s, i) => {
    const l = lay[i]!, f = s.field; if (!f) return
    for (let k = 0; k < f.count; k++) {
      const d = shellDir(f.x[k]!, f.y[k]!), R = s.radius * SHELL, [px, py, pz] = project3d(d[0] * R, d[1] * R, d[2] * R, s.form.angle, l.cx, l.cy, l.scale)
      if (pz > 0) continue // 뒤쪽 입자는 형태에 가려 고르지 않음
      const dd = (px - x) ** 2 + (py - y) ** 2
      if (dd <= bestD) { bestD = dd; best = { kind: 'particle', simId: s.fieldId!, simKey: f.key, index: k } }
    }
  })
  if (best) return best
  scenes.forEach((s, i) => {
    if (best) return
    const l = lay[i]!
    let bv = -1, bd = Infinity
    for (let v = 0; v < s.form.vertexCount; v++) {
      const w = vertexWorld(s.form, s.radius, v), [px, py, pz] = project3d(w[0], w[1], w[2], s.form.angle, l.cx, l.cy, l.scale)
      if (pz > 0) continue
      const dd = (px - x) ** 2 + (py - y) ** 2
      if (dd < bd) { bd = dd; bv = v }
    }
    if (bv >= 0 && bd <= (l.scale * s.radius * 0.25) ** 2) best = { kind: 'surface', sel: { nodeId: s.id, key: s.key, vertex: bv } }
  })
  return best
}
/** 끌어서 영역: 앞쪽 껍질 입자(이어진 시뮬레이션별) + 가운데가 영역 안인 형태 */
export function formsInRect(scenes: readonly FormSceneView[], x0: number, y0: number, x1: number, y1: number, width: number, height: number): { sim: { simId: NodeId; simKey: string; indices: number[] }[]; forms: NodeId[] } {
  const lx = Math.min(x0, x1), hx = Math.max(x0, x1), ly = Math.min(y0, y1), hy = Math.max(y0, y1), lay = formLayout(scenes.length, width, height)
  const sim: { simId: NodeId; simKey: string; indices: number[] }[] = [], forms: NodeId[] = []
  scenes.forEach((s, i) => {
    const l = lay[i]!
    if (l.cx >= lx && l.cx <= hx && l.cy >= ly && l.cy <= hy) forms.push(s.id)
    const f = s.field; if (!f) return
    const idx: number[] = []
    for (let k = 0; k < f.count; k++) {
      const d = shellDir(f.x[k]!, f.y[k]!), R = s.radius * SHELL, [px, py, pz] = project3d(d[0] * R, d[1] * R, d[2] * R, s.form.angle, l.cx, l.cy, l.scale)
      if (pz <= 0 && px >= lx && px <= hx && py >= ly && py <= hy) idx.push(k)
    }
    if (idx.length) sim.push({ simId: s.fieldId!, simKey: f.key, indices: idx })
  })
  return { sim, forms }
}
/** 고른 입자·자리의 화면 위치(강조 그리기용, 앞뒤 z 포함) */
export function shellParticleScreen(s: FormSceneView, l: { cx: number; cy: number; scale: number }, k: number): [number, number, number] | null {
  const f = s.field; if (!f || k < 0 || k >= f.count) return null
  const d = shellDir(f.x[k]!, f.y[k]!), R = s.radius * SHELL
  return project3d(d[0] * R, d[1] * R, d[2] * R, s.form.angle, l.cx, l.cy, l.scale)
}
export function surfaceScreen(s: FormSceneView, l: { cx: number; cy: number; scale: number }, v: number): [number, number, number] | null {
  if (v < 0 || v >= s.form.vertexCount) return null
  const w = vertexWorld(s.form, s.radius, v)
  return project3d(w[0], w[1], w[2], s.form.angle, l.cx, l.cy, l.scale)
}
/** 꼭짓점 v와 그 이웃(n단계)의 번호 — 누르기 범위 */
export function vertexRing(mesh: Mesh, v: number, rings = 2): number[] {
  const seen = new Set([v]); let frontier = [v]
  for (let r = 0; r < rings; r++) { const next: number[] = []; for (const a of frontier) for (let k = mesh.nbrStart[a]!; k < mesh.nbrStart[a + 1]!; k++) { const b = mesh.nbr[k]!; if (!seen.has(b)) { seen.add(b); next.push(b) } } frontier = next }
  return [...seen]
}
