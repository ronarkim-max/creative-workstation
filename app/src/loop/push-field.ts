/**
 * #118 1~2단계 — 첫 GPU 입자 규칙 "점에서 밀어내는 힘"의 **CPU 기준 구현**(정답표). GPU 계산(app/push-field-gpu.ts, WGSL)은 이 함수와 같은 식·같은 순서로 돈다.
 *
 * 이슈 원문의 식: `a = strength × max(0, 1 − distance/radius)² × 바깥방향 단위벡터`.
 * 좌표·단위(ASSUMPTION, I118 문서 2절): 오른손 좌표 XYZ(Y 위), 단위 없는 세계 길이, 입자는 [−bound, bound]³ 상자 안. 시간 = 초, 고정 dt.
 * 경계 규칙(이슈가 "명시하라"고 한 것):
 *  - 중심과 정확히 같은 자리(distance = 0): 바깥 방향이 없으므로 힘 0(임의 방향을 지어내지 않음).
 *  - radius ≤ 0 · 값이 수가 아님(NaN·∞): 힘 0. strength 음수 = 끌어당김(식 그대로 — 막지 않음, 상한만).
 *  - 감쇠: v ← (v + a·dt)·k, k = exp(−damping·dt)를 **호스트가 한 번** 계산해 CPU·GPU가 같은 수를 씀(exp의 f32 근사 차이를 없앰).
 *  - 적분: 반-암시 오일러(속도 먼저, 그 속도로 위치). 벽: 상자 밖으로 나가면 거울 반사(위치 접기 + 그 축 속도 부호 반전) 후 상자 안으로 자름.
 * 정밀도: GPU가 f32로 계산하므로 CPU도 **연산마다 f32로 반올림**(Math.fround) — 같은 순서. 남는 차이는 WGSL의 sqrt·나눗셈 허용 오차·곱셈-덧셈 합치기(FMA)
 * 정도라 대조 틀(comparePushStates)이 그 차이를 실측 숫자로 보인다(비트 동일을 주장하지 않음).
 * 상태: 입자마다 pos = (x, y, z, id) · vel = (vx, vy, vz, 0) — id는 안정적인 입자 번호(f32로 2^24까지 정확). 세대(generation)는 count·seed가 바뀌면 새 상태.
 */
import { seededRandom } from './signal.ts'

/** 이 규칙의 값(그래프 노드의 params id와 같은 이름 — 3단계에서 구조 보기의 노드 값이 그대로 들어옴) */
export interface PushFieldSettings { count: number; seed: number; cx: number; cy: number; cz: number; radius: number; strength: number; damping: number; bound: number }

/** 값 범위(ASSUMPTION): count 상한 150,000 = 이슈의 확장 실험 규모(15만). CPU 길의 실제 상한은 PUSH_CPU_MAX(아래, 화면에 말함) */
export const PUSH_PARAMS: readonly { id: keyof PushFieldSettings; label: string; base: number; min: number; max: number }[] = [
  { id: 'count', label: 'Count', base: 10000, min: 1, max: 150000 },
  { id: 'seed', label: 'Seed', base: 11, min: 0, max: 999999 },
  { id: 'cx', label: 'Center X', base: 0, min: -1, max: 1 },
  { id: 'cy', label: 'Center Y', base: 0, min: -1, max: 1 },
  { id: 'cz', label: 'Center Z', base: 0, min: -1, max: 1 },
  { id: 'radius', label: 'Radius', base: 0.5, min: 0, max: 4 },
  { id: 'strength', label: 'Strength', base: 2, min: -50, max: 50 },
  { id: 'damping', label: 'Damping', base: 1, min: 0, max: 20 },
  { id: 'bound', label: 'Bound', base: 1, min: 0.05, max: 10 },
]
/**
 * CPU 대체 길의 입자 수 상한(ASSUMPTION): 이 VM(2코어, 소프트웨어)에서 1만 개 한 단계 실측이 수 ms라 1만까지는 CPU로도 돈다(I118 문서 4절 수치).
 * 넘으면 앞쪽 PUSH_CPU_MAX개만 돌리고 **그렇다고 말한다** — 저장된 count 값은 바꾸지 않는다.
 */
export const PUSH_CPU_MAX = 10000

/** 노드 params(또는 같은 모양의 목록)에서 값 읽기: 없거나 수가 아니면 기본, 범위 밖이면 자름(저장된 값은 바꾸지 않음 — 읽을 때만) */
export function pushFieldSettings(params: readonly { id: string; base: unknown }[]): PushFieldSettings {
  const out = {} as PushFieldSettings
  for (const d of PUSH_PARAMS) {
    const v = params.find((p) => p.id === d.id)?.base
    const n = typeof v === 'number' && Number.isFinite(v) ? Math.min(d.max, Math.max(d.min, v)) : d.base
    out[d.id] = d.id === 'count' || d.id === 'seed' ? Math.round(n) : n
  }
  return out
}

export const pushKey = (s: Pick<PushFieldSettings, 'count' | 'seed'>): string => `${s.count}|${s.seed}`

/** 입자 상태(CPU·GPU 공통 배치: 입자 i의 pos는 [4i..4i+3]) */
export interface PushState { count: number; seed: number; pos: Float32Array; vel: Float32Array; tick: number; /** 마지막 단계에서 반경 안(단계 시작 위치 기준)이었던 입자 수 */ inside: number }

/** 같은 seed → 같은 처음 상태. 위치는 상자 [−bound, bound]³ 안 고르게, 속도 0. GPU도 이 배열을 그대로 올림(난수를 GPU에서 따로 만들지 않음) */
export function initPushState(count: number, seed: number, bound = 1): PushState {
  const n = Math.max(0, Math.floor(count)), r = seededRandom(Math.floor(seed) * 7919 + 3), f = Math.fround
  const pos = new Float32Array(4 * n), vel = new Float32Array(4 * n)
  for (let i = 0; i < n; i++) { pos[4 * i] = f((r() * 2 - 1) * bound); pos[4 * i + 1] = f((r() * 2 - 1) * bound); pos[4 * i + 2] = f((r() * 2 - 1) * bound); pos[4 * i + 3] = i }
  return { count: n, seed, pos, vel, tick: 0, inside: 0 }
}

/**
 * 한 단계에 쓰는 상수(호스트가 계산 — CPU·GPU 같은 값). GPU 균일 버퍼 배치와 같다:
 * [cx, cy, cz, radius,  strength, k, dt, bound]. 비정상 입력은 힘 0이 되게 정리(radius·strength가 수가 아니면 0).
 */
export function pushConstants(s: PushFieldSettings, dt: number): Float32Array {
  const fin = (v: number, d = 0) => (Number.isFinite(v) ? v : d)
  const k = Math.exp(-Math.max(0, fin(s.damping)) * Math.max(0, fin(dt)))
  return Float32Array.from([fin(s.cx), fin(s.cy), fin(s.cz), Math.max(0, fin(s.radius)), fin(s.strength), k, Math.max(0, fin(dt)), Math.max(1e-6, fin(s.bound, 1))])
}

/** CPU 기준 한 단계(f32 연산 흉내, GPU WGSL과 같은 순서). limit = 이 길이 돌릴 최대 입자 수(CPU 상한). 돌린 입자 수를 돌려줌 */
export function stepPushCpu(st: PushState, c: Float32Array, limit = st.count): number {
  const f = Math.fround, [cx, cy, cz, radius, strength, k, dt, b] = c as unknown as number[]
  const n = Math.min(st.count, Math.max(0, limit)), { pos, vel } = st
  if (!(dt! > 0)) { st.inside = 0; return 0 }
  let inside = 0
  for (let i = 0; i < n; i++) {
    const o = 4 * i
    const dx = f(pos[o]! - cx!), dy = f(pos[o + 1]! - cy!), dz = f(pos[o + 2]! - cz!)
    const dist = f(Math.sqrt(f(f(f(dx * dx) + f(dy * dy)) + f(dz * dz))))
    let ax = 0, ay = 0, az = 0
    if (dist < radius!) {
      inside++
      if (dist > 0) { const q = f(1 - f(dist / radius!)), inv = f(f(f(strength! * q) * q) / dist); ax = f(dx * inv); ay = f(dy * inv); az = f(dz * inv) }
    }
    for (let a = 0; a < 3; a++) {
      const acc = a === 0 ? ax : a === 1 ? ay : az
      let v = f(f(vel[o + a]! + f(acc * dt!)) * k!), p = f(pos[o + a]! + f(v * dt!))
      if (p > b!) { p = f(f(2 * b!) - p); v = -v } else if (p < -b!) { p = f(f(-2 * b!) - p); v = -v }
      pos[o + a] = Math.min(b!, Math.max(-b!, p)); vel[o + a] = v
    }
  }
  st.inside = inside; st.tick++
  return n
}

/** 요약 출력(그래프로 보낼 첫 값): 반경 안 비율 0~1 */
export const insideRatio = (st: Pick<PushState, 'inside' | 'count'>, ran = st.count): number => (ran > 0 ? st.inside / ran : 0)

/** 대조 틀: 같은 seed로 같은 단계를 돈 두 상태의 차이(첫 n개). id가 어긋나면 idMismatch(같은 입자를 비교하지 않은 것) */
export interface PushDiff { n: number; maxPos: number; meanPos: number; maxVel: number; idMismatch: number; insideA: number; insideB: number; worst: number }
export function comparePushStates(a: { pos: ArrayLike<number>; vel: ArrayLike<number>; inside: number }, b: { pos: ArrayLike<number>; vel: ArrayLike<number>; inside: number }, n: number): PushDiff {
  let maxPos = 0, sum = 0, maxVel = 0, idMismatch = 0, worst = -1
  for (let i = 0; i < n; i++) {
    const o = 4 * i
    if (a.pos[o + 3] !== b.pos[o + 3]) idMismatch++
    const dp = Math.hypot(a.pos[o]! - b.pos[o]!, a.pos[o + 1]! - b.pos[o + 1]!, a.pos[o + 2]! - b.pos[o + 2]!)
    const dv = Math.hypot(a.vel[o]! - b.vel[o]!, a.vel[o + 1]! - b.vel[o + 1]!, a.vel[o + 2]! - b.vel[o + 2]!)
    const bad = !Number.isFinite(dp) || !Number.isFinite(dv)
    if (bad || dp > maxPos) { maxPos = bad ? Infinity : dp; worst = i }
    if (bad || dv > maxVel) maxVel = bad ? Infinity : dv
    sum += dp
  }
  return { n, maxPos, meanPos: n ? sum / n : 0, maxVel, idMismatch, insideA: a.inside, insideB: b.inside, worst }
}

/**
 * 합의 오차 상한(ASSUMPTION — 사용자 합의 전 임시, I118 문서 4절): 120단계(1/60초 고정, 2초) 뒤 위치 차이 최대 1e-4(상자 한 변 2의 0.005%) ·
 * 속도 1e-3 · 반경 안 입자 수 차이 ≤ 입자 수의 0.1%(경계에 걸친 입자가 f32 반올림으로 안/밖이 갈릴 수 있음) · id 어긋남 0.
 */
export const PUSH_TOLERANCE = { maxPos: 1e-4, maxVel: 1e-3, insideFrac: 1e-3 } as const
export const withinTolerance = (d: PushDiff): boolean =>
  d.idMismatch === 0 && d.maxPos <= PUSH_TOLERANCE.maxPos && d.maxVel <= PUSH_TOLERANCE.maxVel && Math.abs(d.insideA - d.insideB) <= Math.ceil(d.n * PUSH_TOLERANCE.insideFrac)

/** 화면에 말할 계산 길(정직한 표시) — 소프트웨어 어댑터는 실제 GPU라고 하지 않음 */
export function pushBackendLabel(b: { kind: 'webgpu' | 'cpu'; probe: { ok?: boolean; reason: string; architecture?: string; vendor?: string; fallback?: boolean }; count: number; ran: number }): string {
  if (b.kind === 'webgpu') {
    const soft = b.probe.fallback || /swiftshader/i.test(b.probe.architecture ?? '')
    return `입자 ${b.count.toLocaleString()}개 · WebGPU 계산${soft ? `(소프트웨어 ${b.probe.architecture || '대체 어댑터'} — 실제 GPU 아님)` : `(${[b.probe.vendor, b.probe.architecture].filter(Boolean).join(' ') || 'GPU'})`}`
  }
  const cut = b.ran < b.count ? ` — CPU 상한 ${PUSH_CPU_MAX.toLocaleString()}개라 ${b.ran.toLocaleString()}개만 돎(저장된 값 ${b.count.toLocaleString()}개는 그대로)` : ''
  return `입자 ${b.ran.toLocaleString()}개 · CPU 계산(WebGPU 못 씀: ${b.probe.reason || '이유 모름'})${cut}`
}

