/**
 * RT-VIEW-01 RT2 시험 장면: 「조수정」(integrations/artworks/tidewell/blender/tidewell.blend) 장 II 프레임 1760의 **진짜 값**으로 만든 계약 모양(RT1 데이터가 오기 전 · 그 뒤에는 대조용).
 * 빛·카메라·세계·보기 = 진짜 bpy 5.3으로 읽은 값(frame_set(1760) 뒤 — 빛 세기는 키가 몬 값). 재질 = Principled BSDF 기본값 + **이어진 입력은 그 노드의 대표값**(아래 '대표' 주석 —
 * 램프·섞기 노드 값에서 고름, RT1이 굽기 전 임시) · approx = 실시간으로 못 옮긴 노드 종류(진짜 노드 목록).
 * 메시: 진짜 평가 메시는 크다(26만 삼각형 · 6.8 MB) → 저장소에는 넣지 않음: `tools/rt-export-tidewell.py`가 /tmp에 내보냄(e2e가 있으면 씀). 없으면 아래 손으로 만든 비슷한 장면(동굴·염수·결정 다발·안개 상자).
 */
import type { BlendCamera, EvaluatedMesh } from '../loop/blend-sidecar.ts'
import type { RtLight, RtMaterial, RtScene } from '../app/blend-rt-scene.ts'

const M = (name: string, o: Partial<RtMaterial>): RtMaterial => ({ name, baseColor: [0.8, 0.8, 0.8, 1], metallic: 0, roughness: 0.5, ior: 1.5, transmission: 0, emission: [0, 0, 0], emissionStrength: 0, alpha: 1, ...o })
const BUMPY = ['Bump', 'Noise Texture', 'Voronoi Texture', 'Wave Texture', 'Displacement', 'ColorRamp']
export const TIDEWELL_MATERIALS: RtMaterial[] = [
  M('TW_CavernMat', { baseColor: [0.31, 0.27, 0.27, 1] /* 대표: Salt Colours 램프 0.42·0.66 칸 가운데 */, roughness: 0.62 /* 대표 */, subsurface: 0.12, subsurfaceColor: [0.9, 0.85, 0.8], approx: BUMPY }),
  M('TW_SaltCrustMat', { baseColor: [0.72, 0.71, 0.7, 1] /* 대표: 램프 0.4~0.7 */, roughness: 0.55, subsurface: 0.3, subsurfaceColor: [0.95, 0.93, 0.9], approx: BUMPY }),
  M('TW_HaliteMat', { baseColor: [0.93, 0.93, 0.92, 1], roughness: 0.3 /* 대표: Map Range */, ior: 1.544, transmission: 0.55, subsurface: 0.4, approx: ['Noise Texture'] }),
  M('TW_CrystalMat', { baseColor: [0.9, 0.96, 0.99, 1] /* 대표: Facet Tint 두 색 가운데 */, roughness: 0.06 /* 대표 */, ior: 1.544, transmission: 1, emission: [0.03, 0.075, 0.09] /* 대표: Age Glow 램프(대부분 늙은 결정 → 거의 검정 쪽) */, emissionStrength: 0.3,
    volume: { density: 0.2, color: [0.92, 0.97, 1], anisotropy: 0.55, absorption: [0.22, 0.088, 0.033] /* RT1 정의: 1.1 × (1 − 흡수색) */ }, approx: ['Attribute', 'Wave Texture', 'Noise Texture', 'Voronoi Texture', 'Bump', 'ColorRamp', 'Layer Weight'] }),
  M('TW_FractureMat', { baseColor: [1, 1, 1, 1], roughness: 0.04, ior: 1.3, transmission: 1, approx: ['Thin Film 420nm'] }),
  M('TW_InclusionMat', { baseColor: [0.55, 0.32, 0.12, 1], metallic: 0.7, roughness: 0.25 }),
  M('TW_BrineMat', { baseColor: [0.9, 0.98, 0.96, 1], roughness: 0.006, ior: 1.38, transmission: 1, volume: { density: 0.03, color: [0.55, 0.85, 0.82], anisotropy: 0.7, absorption: [0.21, 0.12, 0.132] /* 0.3 × (1 − 흡수색) */ }, approx: ['Noise Texture', 'Voronoi Texture', 'Bump'] }),
  // 대표: 'Mist Density' 키(장 II 0.006) — Principled Volume 기본 Density 1.0은 이어진 입력이라 쓰면 안 됨(RT1 참고)
  M('TW_MistMat', { volumeOnly: true, volume: { density: 0.006, color: [0.74, 0.86, 0.92], anisotropy: 0.7 }, approx: ['Noise Texture', 'Map Range'] }),
]
const row = (m: number[]) => m
export const TIDEWELL_LIGHTS: RtLight[] = [
  { name: 'CausticSpot', type: 'SPOT', color: [0.62, 0.95, 0.9], energy: 2772.09, radius: 0.05, spotSize: 2.00713, spotBlend: 0.6, matrix: row([-1, 0, -8.74e-8, 0, 0, 1, 0, 0, 8.74e-8, 0, -1, -1.1, 0, 0, 0, 1]) },
  { name: 'CausticDown', type: 'SPOT', color: [0.62, 0.95, 0.9], energy: 630.576, radius: 0.05, spotSize: 2.44346, spotBlend: 0.6, matrix: row([-0.601815, -0.654204, -0.458078, -2.3, 0.798635, -0.492978, -0.345187, -1.7, 0, -0.573576, 0.819152, -0.15, 0, 0, 0, 1]) },
  { name: 'PoolGlow', type: 'AREA', color: [0.3, 0.78, 0.72], energy: 394.906, radius: 0, size: [2.5, 2.5], matrix: row([0.766044, -0.55667, 0.321394, 2.6, 0, 0.5, 0.866025, 1.7, -0.642788, -0.663414, 0.383022, -1.5, 0, 0, 0, 1]) },
  { name: 'RimLight', type: 'AREA', color: [0.55, 0.72, 1], energy: 359.925, radius: 0, size: [1.2, 1.2], matrix: row([-0.848048, 0.280814, 0.449397, -2.2, -0.529919, -0.449397, -0.719186, 3.4, 0, -0.848048, 0.529919, 3.1, 0, 0, 0, 1]) },
  { name: 'CoreGlow', type: 'POINT', color: [1, 0.82, 0.62], energy: 20.745, radius: 0.7, matrix: row([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0.5, 0, 0, 0, 1]) },
]
export const TIDEWELL_SCENE: RtScene = { materials: TIDEWELL_MATERIALS, lights: TIDEWELL_LIGHTS, world: { color: [0.004, 0.006, 0.01], strength: 1, fogVolumes: [{ box: [[-7, -6, 0.02], [7, 6, 3.42]], density: 0.006, color: [0.74, 0.86, 0.92], anisotropy: 0.7 }] /* Mist 물체 상자(진짜 bpy) */ }, exposure: 0.2, look: 'AgX - Medium High Contrast' }
/** 장면 카메라 'Cam' 프레임 1760(행 우선 · view_frame 네 귀 — 렌즈 35.13 mm · 16:9) */
export const TIDEWELL_CAMERA: BlendCamera = { name: 'Cam', active: true, type: 'PERSP',
  matrix: [0.406054, -0.202382, 0.891158, 3.568081, 0.913849, 0.089925, -0.395972, -1.58542, 0, 0.975169, 0.221461, 1.58138, 0, 0, 0, 1],
  frame: [[0.5, 0.28125, -0.975917], [0.5, -0.28125, -0.975917], [-0.5, -0.28125, -0.975917], [-0.5, 0.28125, -0.975917]] }

/** 내보낸 진짜 평가 메시(tools/rt-export-tidewell.py 머리 JSON + 이진) → 계약 모양 메시 */
export function meshesFromExport(head: { meshes: { object: string; off: number; nv: number; nt: number; materials: string[]; smooth: boolean }[] }, bin: ArrayBuffer): EvaluatedMesh[] {
  return head.meshes.map((m) => {
    const pos = new Float32Array(bin, m.off, m.nv * 3), nor = new Float32Array(bin, m.off + m.nv * 12, m.nv * 3), idx = new Uint32Array(bin, m.off + m.nv * 24, m.nt * 3), face = new Uint8Array(bin, m.off + m.nv * 24 + m.nt * 12, m.nt)
    const vol = m.materials.length === 1 && m.materials[0] === 'TW_MistMat'
    return { object: m.object, positions: pos, normals: nor, indices: idx, smooth: m.smooth, materials: m.materials, faceMaterial: face,
      material: { name: m.materials[0] ?? m.object, color: [0.8, 0.8, 0.8], metallic: 0, roughness: 0.5, alpha: 1, ...(vol ? { volume: true } : {}) } } as EvaluatedMesh
  })
}

// ---- 손으로 만든 비슷한 장면(진짜 메시가 없을 때): 같은 자리·크기 — 동굴(안을 보는 납작한 공) · 염수(원판) · 결정 다발(육각 기둥 + 뾰족 끝) · 둔덕 · 안개 상자
function push(P: number[], I: number[], F: number[], slot: number, tri: number[][]) { const b = P.length / 3; for (const v of tri) P.push(...v); I.push(b, b + 1, b + 2); F.push(slot) }
function sphere(rx: number, ry: number, rz: number, cz: number, inward: boolean, seg = 48, ring = 24, bumps = 0): { P: number[]; I: number[] } {
  const P: number[] = [], I: number[] = []
  for (let j = 0; j <= ring; j++) for (let i = 0; i <= seg; i++) {
    const th = (j / ring) * Math.PI, ph = (i / seg) * Math.PI * 2, n = 1 + bumps * (Math.sin(ph * 7 + th * 3) * 0.5 + Math.sin(ph * 13 - th * 5) * 0.3)
    P.push(rx * n * Math.sin(th) * Math.cos(ph), ry * n * Math.sin(th) * Math.sin(ph), cz + rz * n * Math.cos(th))
  }
  for (let j = 0; j < ring; j++) for (let i = 0; i < seg; i++) { const a = j * (seg + 1) + i, b = a + seg + 1; if (inward) I.push(a, a + 1, b, b, a + 1, b + 1); else I.push(a, b, a + 1, b, b + 1, a + 1) }
  return { P, I }
}
export function tidewellLikeMeshes(): EvaluatedMesh[] {
  const mesh = (object: string, P: number[], I: number[], o: Partial<EvaluatedMesh> & Record<string, unknown>): EvaluatedMesh => ({ object, positions: new Float32Array(P), indices: new Uint32Array(I), ...o } as EvaluatedMesh)
  const cav = sphere(7, 6, 3.2, 1.2, true, 64, 32, 0.06)
  const face = new Uint8Array(cav.I.length / 3).map((_, t) => (cav.P[cav.I[t * 3]! * 3 + 2]! < 0.15 ? 1 : 0))
  const brine = sphere(4.2, 3.6, 0.02, -0.05, false, 64, 8)
  // 결정: 육각 기둥 13개(가운데에서 바깥으로 기울어 뻗음) + 끝 뿔 · 슬롯 0 결정 · 1 금 · 2 포유물
  const P: number[] = [], I: number[] = [], F: number[] = []
  for (let k = 0; k < 13; k++) {
    const a = k * 2.399, tilt = k === 0 ? 0 : 0.35 + (k % 4) * 0.18, L = 1.2 + (k % 5) * 0.35, r = 0.09 + (k % 3) * 0.04
    const d = [Math.sin(tilt) * Math.cos(a), Math.sin(tilt) * Math.sin(a), Math.cos(tilt)], base = [Math.cos(a) * 0.15 * (k ? 1 : 0), Math.sin(a) * 0.15 * (k ? 1 : 0), 0.05]
    const u = Math.abs(d[2]!) < 0.9 ? [0, 0, 1] : [1, 0, 0], ex = [d[1]! * u[2]! - d[2]! * u[1]!, d[2]! * u[0]! - d[0]! * u[2]!, d[0]! * u[1]! - d[1]! * u[0]!], el = Math.hypot(...ex), e1 = ex.map((x) => x / el), e2 = [d[1]! * e1[2]! - d[2]! * e1[1]!, d[2]! * e1[0]! - d[0]! * e1[2]!, d[0]! * e1[1]! - d[1]! * e1[0]!]
    const ringAt = (t: number, rr: number) => Array.from({ length: 6 }, (_, s) => { const q = s * Math.PI / 3; return [0, 1, 2].map((c) => base[c]! + d[c]! * t + (e1[c]! * Math.cos(q) + e2[c]! * Math.sin(q)) * rr) })
    const r0 = ringAt(0, r), r1 = ringAt(L, r), tip = [0, 1, 2].map((c) => base[c]! + d[c]! * (L + r * 2.2))
    for (let s = 0; s < 6; s++) { const n = (s + 1) % 6; push(P, I, F, 0, [r0[s]!, r0[n]!, r1[n]!]); push(P, I, F, 0, [r0[s]!, r1[n]!, r1[s]!]); push(P, I, F, k % 4 === 1 ? 1 : 0, [r1[s]!, r1[n]!, tip]) }
    if (k % 5 === 2) { const m = ringAt(L * 0.5, r * 0.3); for (let s = 0; s < 6; s++) push(P, I, F, 2, [m[s]!, m[(s + 1) % 6]!, [0, 1, 2].map((c) => base[c]! + d[c]! * L * 0.6)]) }
  }
  const mound = sphere(0.9, 0.9, 0.22, -0.02, false, 32, 12, 0.12)
  const box = (lo: number[], hi: number[]) => { const c = [[lo[0], lo[1], lo[2]], [hi[0], lo[1], lo[2]], [hi[0], hi[1], lo[2]], [lo[0], hi[1], lo[2]], [lo[0], lo[1], hi[2]], [hi[0], lo[1], hi[2]], [hi[0], hi[1], hi[2]], [lo[0], hi[1], hi[2]]].flat() as number[]
    return { P: c, I: [0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7] } }
  const mist = box([-7, -6, 0.02], [7, 6, 3.42])
  return [
    mesh('Cavern', cav.P, cav.I, { smooth: true, materials: ['TW_CavernMat', 'TW_SaltCrustMat', 'TW_HaliteMat'], faceMaterial: face }),
    mesh('Brine', brine.P, brine.I, { smooth: true, materials: ['TW_BrineMat'] }),
    mesh('Crystal', P, I, { smooth: false, materials: ['TW_CrystalMat', 'TW_FractureMat', 'TW_InclusionMat'], faceMaterial: new Uint8Array(F) }),
    mesh('Mound', mound.P, mound.I, { smooth: true, materials: ['TW_SaltCrustMat'] }),
    mesh('Mist', mist.P, mist.I, { materials: ['TW_MistMat'], material: { name: 'TW_MistMat', color: [0.74, 0.86, 0.92], metallic: 0, roughness: 1, alpha: 1, volume: true } }),
  ]
}
