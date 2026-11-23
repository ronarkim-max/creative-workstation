/**
 * RT-VIEW-01 RT4 · TIDE-PHOTO-01: 사진 스캔 지도(사이드카 material.maps + mapProjection)를 실시간 화면에서 **Blender와 같은 상자(BOX) 투영**으로 읽는 식.
 * Blender Image Texture 'Box' 투영(Cycles svm 이미지 노드의 상자 투영 — 원리를 옮김: 물체 좌표 · |법선|으로 세 면 무게 · 섞기 폭 blend)을 TS(시험·CPU)와 GLSL(RT2 셰이더에 넣을 조각)로 같은 식으로 둔다.
 * 지도가 없으면 null → 렌더러는 지금처럼 절차 근사(평균색·범프)를 씀(절차 대체 길 유지).
 * 정직: 식은 Cycles 원리를 옮긴 것(코드를 복사하지 않음) — 면 무게는 시험으로 확인, 그림 방향(뒤집기)은 실제 사진으로 Cycles와 나란히 대조해야 함(미검증 — 이 VM은 사진을 못 받음).
 */
export interface MapSet { baseColor?: string; roughness?: string; normal?: string; height?: string }
export interface MapProjection { type: 'box'; space: 'object'; tiles: number; mix: number; blend: number }

/** 재질 답에서 지도·투영(모양이 틀리면 null) */
export function mapsOf(m: unknown): { maps: MapSet; projection: MapProjection } | null {
  const x = m as { maps?: Record<string, unknown>; mapProjection?: Partial<MapProjection> } | null
  if (!x || !x.maps || typeof x.maps !== 'object') return null
  const maps: MapSet = {}
  for (const k of ['baseColor', 'roughness', 'normal', 'height'] as const) if (typeof x.maps[k] === 'string' && x.maps[k]) maps[k] = x.maps[k] as string
  if (!Object.keys(maps).length) return null
  const p = x.mapProjection ?? {}, fin = (v: unknown, d: number, lo: number, hi: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d)
  return { maps, projection: { type: 'box', space: 'object', tiles: fin(p.tiles, 1, 1e-3, 1e4), mix: fin(p.mix, 1, 0, 1), blend: fin(p.blend, 0, 0, 1) } }
}

/** 상자 투영 세 면 무게(x·y·z 면) — 합 1. n = 물체 공간 법선(길이 무관) */
export function boxWeights(n: readonly number[], blend: number): [number, number, number] {
  let x = Math.abs(n[0]!), y = Math.abs(n[1]!), z = Math.abs(n[2]!)
  const s = x + y + z || 1; x /= s; y /= s; z /= s
  const lim = 0.5 * (1 + blend), sat = (v: number) => Math.max(0, Math.min(1, v)), edge = (w: number) => sat((w - 0.5 * (1 - blend)) / blend)
  if (x > lim * (x + y) && x > lim * (x + z)) return [1, 0, 0]
  if (y > lim * (x + y) && y > lim * (y + z)) return [0, 1, 0]
  if (z > lim * (x + z) && z > lim * (y + z)) return [0, 0, 1]
  if (!(blend > 0)) return x >= y && x >= z ? [1, 0, 0] : y >= z ? [0, 1, 0] : [0, 0, 1]
  if (z < (1 - lim) * (y + x)) { const w = edge(x / (x + y)); return [w, 1 - w, 0] }
  if (x < (1 - lim) * (y + z)) { const w = edge(y / (y + z)); return [0, w, 1 - w] }
  if (y < (1 - lim) * (x + z)) { const w = edge(x / (x + z)); return [w, 0, 1 - w] }
  const k = (v: number) => ((2 - lim) * v + (lim - 1)) / (2 * lim - 1)
  const a = Math.max(0, k(x)), b = Math.max(0, k(y)), c = Math.max(0, k(z)), t = a + b + c || 1
  return [a / t, b / t, c / t]
}
/** 세 면의 그림 좌표(물체 좌표 p × tiles · 법선 부호로 뒤집기 — Blender 상자 투영의 면 배치) */
export function boxUv(p: readonly number[], n: readonly number[], tiles: number): [[number, number], [number, number], [number, number]] {
  const x = p[0]! * tiles, y = p[1]! * tiles, z = p[2]! * tiles
  return [[n[0]! < 0 ? 1 - y : y, z], [n[1]! > 0 ? 1 - x : x, z], [n[2]! > 0 ? 1 - y : y, x]]
}

/** GLSL 조각(RT2 셰이더에 넣음) — 위 두 함수와 같은 식. 쓰기: vec4 c = rtBox(uMap, objPos, objNor, tiles, blend); */
export const RT_BOX_GLSL = `
vec3 rtBoxW(vec3 n, float blend){
  vec3 a = abs(n); a /= max(1e-6, a.x + a.y + a.z); float lim = 0.5 * (1.0 + blend);
  if (a.x > lim * (a.x + a.y) && a.x > lim * (a.x + a.z)) return vec3(1,0,0);
  if (a.y > lim * (a.x + a.y) && a.y > lim * (a.y + a.z)) return vec3(0,1,0);
  if (a.z > lim * (a.x + a.z) && a.z > lim * (a.y + a.z)) return vec3(0,0,1);
  if (blend <= 0.0) return a.x >= a.y && a.x >= a.z ? vec3(1,0,0) : (a.y >= a.z ? vec3(0,1,0) : vec3(0,0,1));
  float h = 0.5 * (1.0 - blend);
  if (a.z < (1.0 - lim) * (a.y + a.x)) { float w = clamp((a.x / (a.x + a.y) - h) / blend, 0.0, 1.0); return vec3(w, 1.0 - w, 0); }
  if (a.x < (1.0 - lim) * (a.y + a.z)) { float w = clamp((a.y / (a.y + a.z) - h) / blend, 0.0, 1.0); return vec3(0, w, 1.0 - w); }
  if (a.y < (1.0 - lim) * (a.x + a.z)) { float w = clamp((a.x / (a.x + a.z) - h) / blend, 0.0, 1.0); return vec3(w, 0, 1.0 - w); }
  vec3 k = max(vec3(0.0), ((2.0 - lim) * a + (lim - 1.0)) / (2.0 * lim - 1.0)); return k / max(1e-6, k.x + k.y + k.z);
}
vec4 rtBox(sampler2D t, vec3 p, vec3 n, float tiles, float blend){
  vec3 w = rtBoxW(n, blend), q = p * tiles; vec4 c = vec4(0.0);
  if (w.x > 0.0) c += w.x * texture(t, vec2(n.x < 0.0 ? 1.0 - q.y : q.y, q.z));
  if (w.y > 0.0) c += w.y * texture(t, vec2(n.y > 0.0 ? 1.0 - q.x : q.x, q.z));
  if (w.z > 0.0) c += w.z * texture(t, vec2(n.z > 0.0 ? 1.0 - q.y : q.y, q.x));
  return c;
}`
