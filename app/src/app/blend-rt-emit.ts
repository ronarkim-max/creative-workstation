/**
 * TIDE-CAUSTIC-01 방출 겉면 → 간접광 점(blend-rt-bounce의 덩이 틀 그대로). 왜(잰 값 · Cycles 160×90 16표본 · 장 II 아래 ⅓ 선형):
 *   빛을 다 끈 그림(결정 방출만 — Age Glow 등 점마다 방출)이 0.0203인데 실시간은 0.0112 — 실시간은 방출을 그 겉면의 색으로만 더하고 둘레 겉면(둔덕·소금 판)을 비추지 않았음.
 *   그 가운데 0.0044는 Cycles 굴절 커스틱 길(caustics_refractive 끄면 0.0159) = 결정 **안쪽으로** 낸 방출이 결정을 지나 둔덕에 닿는 몫.
 * 하는 것(장면 값만 — 상수 들어 올림 없음):
 *   방출 = 재질 방출(색 × 세기) 또는 점마다 방출(사이드카 vertexEmission — 같은 단위: 화면 휘도). 삼각형마다 넓이 A · 법선 · 휘도 L → 휘도 × 넓이 무게로 덩이 ≤ EMIT_K(k-평균).
 *   덩이마다 바깥으로 내는 빛 = 람베르트 겉면(복사 발산 πL) — 축 세기 I = Σ L·A(색마다) · 고른 몫 iso = 1 − |Σ A·n| / Σ A(닫힌 덩이는 투영 넓이가 겉넓이/4 — 셰이더 mix(cos, 1/4, iso)).
 *   투과 재질(결정)이고 장면 caustics_refractive가 켜졌으면 안쪽으로 낸 몫도: 빠져나가는 몫 (1 − R̄)·T/(1 − R̄·T) · R̄ = 1 − (1 − R_out)/n²(안쪽 고른 되비침 — n = 재질 IOR) ·
 *   T = 투과 × 바탕색 × exp(−σ·현) · 현 = 4V/S(그 물체 닫힌 부피 V · 방출 겉넓이 S — Cauchy 평균 현) · 투과 튐 상한 < 1이면 0.
 * 남은 근사: 그림자 없음(덩이 빛은 가림 없이 — 덩이 틀과 같음) · 덩이 자리는 메시가 바뀔 때마다 다시(같은 메시면 저장) · 덩이 안 고른 휘도 · 위상(앞쪽 산란) 없음.
 */
import type { RtCaustics } from './blend-rt-bounce.ts'
import type { RtMaterial } from './blend-rt-scene.ts'

/** 방출 덩이 상한(셰이더 고리 비용 — 덩이 틀 MAX_VPL 20 = 사이드카 12 + 이것) */
export const EMIT_K = 6
/** 재질 칸 하나에서 쓰는 삼각형 상한(넘으면 고르게 건너뛰고 넓이·부피를 그 비로 늘림 — 재생 중 결정 메시가 커도 CPU 몇 ms) */
export const EMIT_TRIS = 6000

export interface EmitPart { object: string; src: { positions: ArrayLike<number>; vertexEmission?: unknown }; idx?: Uint32Array; groups: readonly { first: number; count: number; slot: number }[]; names: readonly string[]; vemit?: string | null; volumeOnly?: boolean }

/** 방출 안쪽 몫(빠져나가는 비): 장면 커스틱 설정·재질 값 → 채널마다 */
export function innerEscape(m: Pick<RtMaterial, 'transmission' | 'ior' | 'baseColor' | 'volume'>, chord: number, c: RtCaustics | undefined): [number, number, number] {
  if (!c || !c.refractive || c.transmission < 1 || m.transmission <= 0) return [0, 0, 0]
  const n = Math.max(1.0001, m.ior), r0 = ((n - 1) / (n + 1)) ** 2, Rout = r0 + (1 - r0) / 21 // 고른 빛의 바깥 반사 평균 ≈ F0 + (1 − F0)/21(Schlick 반구 적분)
  const Rin = 1 - (1 - Rout) / (n * n), sig = m.volume?.absorption ?? [0, 0, 0]
  return [0, 1, 2].map((k) => { const T = m.transmission * (m.baseColor[k] ?? 1) * Math.exp(-(sig[k] ?? 0) * chord); return (1 - Rin) * T / Math.max(1e-6, 1 - Rin * T) }) as [number, number, number]
}

/**
 * 부분들 → 방출 덩이 자료(12칸씩 · blend-rt-bounce packBounce extra 모양): [자리, 반지름] · [법선, iso] · [축 세기 rgb, −1(물에 안 비춤)].
 * world(p) = 물체 → 세계 행렬(열 우선 16) · mat(p, 칸) = 그 칸 재질(지금 트랙 값 — 재질 방출 세기를 따름).
 */
export function emitVpls(parts: readonly EmitPart[], world: (p: EmitPart) => ArrayLike<number>, mat: (p: EmitPart, slot: number) => RtMaterial, caustics: RtCaustics | undefined, k = EMIT_K): Float32Array {
  type T = { p: number[]; n: number[]; a: number; L: number[]; w: number; esc: number[] }
  const tris: T[] = []
  for (const part of parts) {
    if (part.volumeOnly || !part.idx) continue
    const pos = part.src.positions, M = world(part), ve = part.vemit ? emissionOf(part.src.vertexEmission, pos.length) : null
    let W: Float32Array | null = null // 세계 자리(필요할 때 한 번 — 칸마다 다시 안 셈)
    const wp = () => { if (W) return W; W = new Float32Array(pos.length); for (let i = 0; i + 2 < pos.length; i += 3) { const x = pos[i]!, y = pos[i + 1]!, z = pos[i + 2]!; W[i] = M[0]! * x + M[4]! * y + M[8]! * z + M[12]!; W[i + 1] = M[1]! * x + M[5]! * y + M[9]! * z + M[13]!; W[i + 2] = M[2]! * x + M[6]! * y + M[10]! * z + M[14]! } return W }
    for (const g of part.groups) {
      const m = mat(part, g.slot), byVert = !!ve && part.vemit === part.names[g.slot]
      const me = m.emission.map((c) => c * m.emissionStrength)
      if (!byVert && me[0]! + me[1]! + me[2]! <= 0) continue
      const X = wp(), I = part.idx, nt = g.count / 3, step = Math.max(1, Math.ceil(nt / EMIT_TRIS))
      // 그 칸 닫힌 부피(발산 정리 · 부호 있는 사면체 합)와 겉넓이 → 평균 현 4V/S(고른 표본 × step)
      let V = 0, S = 0
      const local: T[] = []
      for (let t = 0; t < nt; t += step) {
        const i0 = I[g.first + t * 3]! * 3, i1 = I[g.first + t * 3 + 1]! * 3, i2 = I[g.first + t * 3 + 2]! * 3
        const ax = X[i0]!, ay = X[i0 + 1]!, az = X[i0 + 2]!, bx = X[i1]!, by = X[i1 + 1]!, bz = X[i1 + 2]!, cx = X[i2]!, cy = X[i2 + 1]!, cz = X[i2 + 2]!
        const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az
        const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, A2 = Math.sqrt(nx * nx + ny * ny + nz * nz)
        if (!(A2 > 0)) continue
        V += (ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx)) / 6 * step; S += A2 / 2 * step
        const L = byVert ? [(ve![i0]! + ve![i1]! + ve![i2]!) / 3, (ve![i0 + 1]! + ve![i1 + 1]! + ve![i2 + 1]!) / 3, (ve![i0 + 2]! + ve![i1 + 2]! + ve![i2 + 2]!) / 3] : me
        const lum = 0.2126 * L[0]! + 0.7152 * L[1]! + 0.0722 * L[2]!
        if (!(lum > 0)) continue
        const A = A2 / 2 * step
        local.push({ p: [(ax + bx + cx) / 3, (ay + by + cy) / 3, (az + bz + cz) / 3], n: [nx / A2, ny / A2, nz / A2], a: A, L, w: lum * A, esc: [0, 0, 0] })
      }
      const chord = S > 0 ? Math.min(4, 4 * Math.abs(V) / S) : 0, esc = innerEscape(m, chord, caustics)
      for (const t of local) { t.esc = esc; tris.push(t) }
    }
  }
  if (!tris.length) return new Float32Array(0)
  // k-평균(무게 = 휘도 × 넓이) — 시작은 무게 순으로 고르게
  const order = [...tris].sort((x, y) => y.w - x.w), kk = Math.min(k, tris.length)
  let cs = Array.from({ length: kk }, (_, j) => order[Math.floor(j * order.length / kk)]!.p.slice())
  let lab = new Int32Array(tris.length)
  for (let it = 0; it < 6; it++) {
    const acc = cs.map(() => [0, 0, 0, 0])
    tris.forEach((t, i) => { let b = 0, bd = Infinity; for (let j = 0; j < cs.length; j++) { const d = (t.p[0]! - cs[j]![0]!) ** 2 + (t.p[1]! - cs[j]![1]!) ** 2 + (t.p[2]! - cs[j]![2]!) ** 2; if (d < bd) { bd = d; b = j } } lab[i] = b; const s = acc[b]!; s[0]! += t.p[0]! * t.w; s[1]! += t.p[1]! * t.w; s[2]! += t.p[2]! * t.w; s[3]! += t.w })
    cs = cs.map((c, j) => (acc[j]![3]! > 0 ? [acc[j]![0]! / acc[j]![3]!, acc[j]![1]! / acc[j]![3]!, acc[j]![2]! / acc[j]![3]!] : c))
  }
  const out: number[] = []
  for (let j = 0; j < cs.length; j++) {
    let A = 0, W = 0, sp = 0; const I = [0, 0, 0], N = [0, 0, 0]
    tris.forEach((t, i) => { if (lab[i] !== j) return; A += t.a; W += t.w; for (let c = 0; c < 3; c++) { I[c]! += t.L[c]! * t.a * (1 + t.esc[c]!); N[c]! += t.n[c]! * t.a }; sp += ((t.p[0]! - cs[j]![0]!) ** 2 + (t.p[1]! - cs[j]![1]!) ** 2 + (t.p[2]! - cs[j]![2]!) ** 2) * t.w })
    if (!(W > 0)) continue
    const nl = Math.hypot(N[0]!, N[1]!, N[2]!), iso = 1 - Math.min(1, nl / A), r = Math.max(0.05, Math.sqrt(sp / W), Math.sqrt(A / Math.PI) / 2)
    const nn = nl > 1e-9 ? N.map((x) => x / nl) : [0, 0, 1]
    out.push(cs[j]![0]!, cs[j]![1]!, cs[j]![2]!, r, nn[0]!, nn[1]!, nn[2]!, iso, I[0]!, I[1]!, I[2]!, -1)
  }
  lab = new Int32Array(0)
  return new Float32Array(out)
}

function emissionOf(v: unknown, n: number): Float32Array | null {
  if (!v || typeof v === 'string') return null
  const a = v instanceof Float32Array ? v : Array.isArray(v) ? new Float32Array(v as number[]) : null
  return a && a.length === n ? a : null
}

/** 렌더러용 저장: 같은 메시 묶음(부분 원본이 같음)·같은 재질 방출·같은 커스틱 설정이면 앞 답 */
export function emitCache() {
  let key: unknown[] = [], last: Float32Array = new Float32Array(0)
  return {
    of(parts: readonly EmitPart[], world: (p: EmitPart) => ArrayLike<number>, mat: (p: EmitPart, slot: number) => RtMaterial, caustics: RtCaustics | undefined): Float32Array {
      const k: unknown[] = [caustics?.refractive, caustics?.transmission]
      for (const p of parts) { k.push(p.src, ...Array.from(world(p))); for (const g of p.groups) { const m = mat(p, g.slot); k.push(m.emissionStrength, ...m.emission) } }
      if (k.length === key.length && k.every((x, i) => x === key[i])) return last
      key = k; last = emitVpls(parts, world, mat, caustics); return last
    },
  }
}
