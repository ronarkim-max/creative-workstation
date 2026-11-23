/**
 * VIEW3D-01(사용자 2026-11-21 15:26 "화질을 그 진짜 블렌더에서 봤을 때처럼"): 내장 Blender 장면의 **실시간 뷰포트**(WebGL2 — three.js 없음).
 * 사이드카가 평가한 실제 메시를 깊이 버퍼·부드러운 음영(꼭짓점 법선 — 각진 메시는 면 법선)·실제 재질 값(바탕색·금속·거칠기·투명)으로 그린다.
 * 조명은 Blender Solid/재질 보기 같은 스튜디오 빛(앱이 정한 것 — 장면의 빛이 아님: 장면 빛으로 그린 그림은 내장 Blender 렌더가 덮음). 바닥 격자·X/Y 축 · MSAA.
 * 고른 물체는 주황 테두리 · 물체마다 미리보기 행렬(G·R·S 도중). 그리기만 — 시점·고르기 계산은 blend-orbit.ts.
 */
import type { EvaluatedMesh } from '../loop/blend-sidecar.ts'
import { createRtPipeline, rtPipelineError, type RtPart, type RtPipeline, type RtStats } from './blend-rt-renderer.ts'
import { createLadder, sureCompileError } from './blend-rt-ladder.ts'
import { rtDebug, rtDiag, type RtMode } from './blend-rt-debug.ts'
import { groupByMaterial, meshMaterialNames, type RtScene } from './blend-rt-scene.ts'

export interface GlMaterial { color: number[]; metallic: number; roughness: number; alpha: number; transmission?: number; emission?: number[] }
export const FALLBACK_MATERIAL: GlMaterial = { color: [0.8, 0.8, 0.8, 1], metallic: 0, roughness: 0.5, alpha: 1 }
export interface GlFrame {
  view: Float32Array; proj: Float32Array
  /** 물체 이름 → 미리보기 행렬(열 우선) */
  preview?: Map<string, Float32Array>
  selected?: string | null
  /** VIEW3D-04: 함께 고른 다른 물체(조금 어두운 주황 테두리) */
  also?: readonly string[]
  grid?: boolean
  /** RT-VIEW-01: 장면 시간(초 — 물결 등). 없으면 벽시계로 계속 그림(물 재질이 있을 때만) */
  time?: number
  /** RT-VIEW-01 · RT3: 지금 월드 프레임의 트랙 표본(빛 세기·색 · 재질·세계 값 · 행렬) — 그리기(RT2)가 장면 빛·재질에 씀. 없으면 평가 답의 값 그대로 */
  track?: import('./blend-rt-time.ts').RtSample | null
}
export interface GlRenderer { setMeshes(meshes: readonly EvaluatedMesh[]): void; draw(f: GlFrame): void; dispose(): void; readonly triangles: number
  /** PERF-LINK-01: 그림 칸 픽셀 크기(일꾼 스레드 그리기 — 화면 쪽 캔버스 크기는 넘긴 뒤 바꿀 수 없음) · 어느 스레드가 그리나 */
  resize?(w: number, h: number): void; readonly thread?: 'main' | 'worker'
  /** RT-VIEW-01(RT2): 장면 빛 묶음(계약 materials·lights·world) — 있으면 장면 빛 실시간 렌더(blend-rt-renderer.ts), null이면 스튜디오 빛 · 품질 단계 고정(null = 저절로) */
  setScene?(s: RtScene | null): void; setTier?(t: 'high' | 'mid' | 'low' | null): void; readonly rt?: RtStats | null
  /** RT-BLANK-01: 실시간 화면이 지금 길로 못 그려 다음 길로 넘어간 까닭(머리글 글 — 없으면 null) · 지금 길(full = 지금 · safe = 안전 길(P43 방식) · studio = 스튜디오 빛) */
  readonly rtIssue?: string | null; readonly rtMode?: RtMode }
export type { RtMode } from './blend-rt-debug.ts'
export { RT_MODE_KO } from './blend-rt-ladder.ts'

const VS = `#version 300 es
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNor;
uniform mat4 uView, uProj, uModel; uniform float uPush;
out vec3 vPos; out vec3 vNor;
void main(){ vec4 w = uModel * vec4(aPos,1.0); vec4 v = uView * w; vPos = v.xyz; vNor = mat3(uView) * mat3(uModel) * aNor;
  vec4 c = uProj * v; if (uPush > 0.0) { vec3 n = normalize(vNor); c.xy += normalize(n.xy + vec2(1e-5)) * uPush * c.w; } gl_Position = c; }`
const FS = `#version 300 es
precision highp float;
in vec3 vPos; in vec3 vNor; out vec4 o;
uniform vec4 uColor; uniform float uMetal, uRough, uAlpha, uFlat, uTrans; uniform vec3 uEmit; uniform vec4 uSolid;
vec3 env(vec3 r){ float t = r.y * 0.5 + 0.5; vec3 g = mix(vec3(0.10,0.10,0.11), vec3(0.62,0.66,0.72), smoothstep(0.0,1.0,t)); return g + vec3(1.0,0.97,0.9) * pow(max(dot(r, normalize(vec3(-0.45,0.65,0.6))),0.0), 24.0) * 1.2; }
void main(){
  if (uSolid.a > 0.0) { o = uSolid; return; }
  vec3 n = uFlat > 0.5 ? normalize(cross(dFdx(vPos), dFdy(vPos))) : normalize(vNor);
  vec3 v = normalize(-vPos); if (dot(n, v) < 0.0) n = -n;
  vec3 base = uColor.rgb; float rough = clamp(uRough, 0.04, 1.0);
  vec3 L1 = normalize(vec3(-0.45,0.65,0.6)), L2 = normalize(vec3(0.7,0.2,0.5)), L3 = normalize(vec3(0.1,-0.5,-0.8));
  float d = max(dot(n,L1),0.0) * 0.85 + max(dot(n,L2),0.0) * 0.35 + max(dot(n,L3),0.0) * 0.18;
  vec3 amb = mix(vec3(0.16,0.16,0.18), vec3(0.42,0.44,0.48), n.y * 0.5 + 0.5);
  vec3 diff = base * (amb + d) * (1.0 - uMetal);
  float sh = mix(220.0, 6.0, rough); vec3 h1 = normalize(L1 + v), h2 = normalize(L2 + v);
  float sp = (pow(max(dot(n,h1),0.0), sh) * 0.9 + pow(max(dot(n,h2),0.0), sh) * 0.4) * (1.0 - rough * 0.85);
  float fr = pow(1.0 - max(dot(n, v), 0.0), 5.0); vec3 f0 = mix(vec3(0.04), base, uMetal);
  vec3 refl = env(reflect(-v, n)) * mix(f0, vec3(1.0), fr) * (1.0 - rough * 0.8);
  vec3 col = diff + f0 * sp * 3.0 + refl + uEmit;
  float a = uAlpha;
  if (uTrans > 0.0) { col = mix(col, base * env(refract(-v, n, 0.75)) * 0.9 + refl * 1.4 + vec3(sp), uTrans); a = mix(a, clamp(0.35 + fr * 0.6 + sp, 0.0, 1.0), uTrans); }
  col = pow(col / (col + vec3(0.6)) * 1.45, vec3(1.0 / 2.2));
  o = vec4(col * a, a);
}`
const LVS = `#version 300 es
layout(location=0) in vec3 aPos; layout(location=1) in vec4 aCol; uniform mat4 uView, uProj; out vec4 vCol; out float vDist;
void main(){ vec4 v = uView * vec4(aPos,1.0); vDist = length(v.xyz); vCol = aCol; gl_Position = uProj * v; }`
const LFS = `#version 300 es
precision highp float; in vec4 vCol; in float vDist; uniform float uFade; out vec4 o;
void main(){ float a = vCol.a * clamp(1.0 - vDist / uFade, 0.0, 1.0); o = vec4(vCol.rgb * a, a); }`

interface Part { object: string; vao: WebGLVertexArrayObject; count: number; mat: GlMaterial; flat: boolean; bufs: WebGLBuffer[]; center: number[]; /** PERF-LINK-01: 이 부분을 만든 메시(같은 것이 다시 오면 GPU 버퍼를 다시 올리지 않음) · 상자 */ src: EvaluatedMesh; lo: number[]; hi: number[]; /** 버퍼 크기(바이트 — 점·법선 / 삼각형) · 올린 삼각형 — 같은 물체의 새 메시가 들어가면 버퍼를 다시 만들지 않고 내용만 바꿈 */ capP: number; capI: number; idx: Uint32Array
  /** RT-VIEW-01: 재질 이름 · 재질 칸마다 삼각형 범위(삼각형은 칸 차례로 다시 놓음) · 겉면 없는 부피(안개 상자) */ names: string[]; groups: { first: number; count: number; slot: number }[]; volumeOnly: boolean
  /** RT-Q2: 점마다 방출(위치 2)을 쓰는 재질 칸 이름 */ vemit: string | null; /** TIDE-SKILLS2-01: 겉면 층 점 속성(위치 3) */ vscalar?: boolean }

/** 꼭짓점 법선(면 법선의 넓이 가중 합) — 사이드카가 안 줄 때 */
export function vertexNormals(positions: ArrayLike<number>, indices: ArrayLike<number>): Float32Array {
  const n = new Float32Array(positions.length)
  for (let k = 0; k + 2 < indices.length; k += 3) {
    const a = Number(indices[k]) * 3, b = Number(indices[k + 1]) * 3, c = Number(indices[k + 2]) * 3
    const ux = Number(positions[b]) - Number(positions[a]), uy = Number(positions[b + 1]) - Number(positions[a + 1]), uz = Number(positions[b + 2]) - Number(positions[a + 2])
    const vx = Number(positions[c]) - Number(positions[a]), vy = Number(positions[c + 1]) - Number(positions[a + 1]), vz = Number(positions[c + 2]) - Number(positions[a + 2])
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx
    for (const i of [a, b, c]) { n[i]! += x; n[i + 1]! += y; n[i + 2]! += z }
  }
  for (let i = 0; i + 2 < n.length; i += 3) { const l = Math.hypot(n[i]!, n[i + 1]!, n[i + 2]!) || 1; n[i]! /= l; n[i + 1]! /= l; n[i + 2]! /= l }
  return n
}
/** 평가 메시의 재질(사이드카가 준 것 — 모양이 틀리면 회색) */
export function materialOf(m: EvaluatedMesh): GlMaterial {
  const x = (m as { material?: Partial<GlMaterial> }).material
  const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : d)
  if (!x || !Array.isArray(x.color) || x.color.length < 3 || !x.color.every((v) => typeof v === 'number' && Number.isFinite(v))) return FALLBACK_MATERIAL
  const e = Array.isArray(x.emission) && x.emission.length >= 3 && x.emission.every((v) => typeof v === 'number' && Number.isFinite(v)) ? x.emission.slice(0, 3) : undefined
  // TIDE-ANIM-01: 체적만 있는 재질(안개 상자)은 겉면이 없음 — 불투명 상자로 그리면 그 안의 시점에서 화면 전체가 회색(조수정 'Mist'). 아주 옅은 막으로만(있다는 것만 보임)
  if ((x as { volume?: unknown }).volume === true) return { color: [x.color[0]!, x.color[1]!, x.color[2]!, 1], metallic: 0, roughness: 1, alpha: VOLUME_ALPHA, transmission: 0 }
  return { color: [x.color[0]!, x.color[1]!, x.color[2]!, 1], metallic: num(x.metallic, 0), roughness: num(x.roughness, 0.5), alpha: num(x.alpha, 1), transmission: num(x.transmission, 0), ...(e ? { emission: e } : {}) }
}
export const VOLUME_ALPHA = 0.04
/** RT-Q2: 메시의 점마다 방출(rgb · 점 수 × 3)을 Float32Array로 — 길이가 안 맞거나 없으면 null */
export function emissionOf(m: EvaluatedMesh, n: number): Float32Array | null {
  const v = (m as { vertexEmission?: unknown }).vertexEmission
  if (!v || typeof v === 'string') return null
  const a = v instanceof Float32Array ? v : Array.isArray(v) ? new Float32Array(v as number[]) : null
  return a && a.length === n ? a : null
}
/** TIDE-SKILLS2-01: 겉면 층 점 속성(점 수 × 1)을 Float32Array로 — 길이가 안 맞거나 없으면 null */
export function scalarOf(m: EvaluatedMesh, nv: number): Float32Array | null {
  const v = (m as { vertexScalar?: unknown }).vertexScalar
  if (!v || typeof v === 'string') return null
  const a = v instanceof Float32Array ? v : Array.isArray(v) ? new Float32Array(v as number[]) : null
  return a && a.length === nv ? a : null
}
/** 바닥 격자 선(z = 0) — 칸 크기는 장면 크기에 맞춘 10의 거듭제곱 */
export function gridLines(radius: number): { data: Float32Array; step: number; extent: number } {
  const step = Math.pow(10, Math.floor(Math.log10(Math.max(1e-3, radius) / 2))), n = 20, ext = step * n, out: number[] = []
  const line = (x0: number, y0: number, x1: number, y1: number, c: number[]) => out.push(x0, y0, 0, ...c, x1, y1, 0, ...c)
  for (let i = -n; i <= n; i++) { if (i === 0) continue; const c = i % 10 === 0 ? [0.55, 0.57, 0.62, 0.5] : [0.45, 0.47, 0.52, 0.22]; line(i * step, -ext, i * step, ext, c); line(-ext, i * step, ext, i * step, c) }
  line(-ext, 0, ext, 0, [0.9, 0.3, 0.33, 0.85]); line(0, -ext, 0, ext, [0.5, 0.8, 0.3, 0.85])
  return { data: new Float32Array(out), step, extent: ext }
}

function sameU32(a: Uint32Array, b: Uint32Array): boolean { if (a === b) return true; if (a.length !== b.length) return false; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false; return true }

/** PERF-LINK-01: 그린 횟수 · GPU에 올린 메시 부분 수·바이트(시험·진단 — __cwGl) */
export const glStats = { draws: 0, uploads: 0, uploadBytes: 0, /** 메시 올리기·그리기에 걸린 시간(ms — 화면 스레드가 GL에서 기다린 것 포함) */ setMs: 0, setMaxMs: 0, drawMs: 0, drawMaxMs: 0 }
;(globalThis as unknown as { __cwGl?: unknown }).__cwGl = glStats

export function createRenderer(canvas: HTMLCanvasElement | OffscreenCanvas): GlRenderer | null {
  let gl: WebGL2RenderingContext | null = null
  try { gl = canvas.getContext('webgl2', { antialias: true, alpha: true, premultipliedAlpha: true, depth: true }) as WebGL2RenderingContext | null } catch { gl = null }
  if (!gl) return null
  const g = gl
  const compile = (vs: string, fs: string) => {
    const p = g.createProgram()!
    for (const [t, s] of [[g.VERTEX_SHADER, vs], [g.FRAGMENT_SHADER, fs]] as const) { const sh = g.createShader(t)!; g.shaderSource(sh, s); g.compileShader(sh); if (!g.getShaderParameter(sh, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(sh) ?? 'shader'); g.attachShader(p, sh) }
    g.linkProgram(p); if (!g.getProgramParameter(p, g.LINK_STATUS)) throw new Error(g.getProgramInfoLog(p) ?? 'link')
    return p
  }
  let prog: WebGLProgram, lprog: WebGLProgram
  try { prog = compile(VS, FS); lprog = compile(LVS, LFS) } catch { return null }
  const U = (p: WebGLProgram, n: string) => g.getUniformLocation(p, n)
  const locs = () => ({ u: { view: U(prog, 'uView'), proj: U(prog, 'uProj'), model: U(prog, 'uModel'), push: U(prog, 'uPush'), color: U(prog, 'uColor'), metal: U(prog, 'uMetal'), rough: U(prog, 'uRough'), alpha: U(prog, 'uAlpha'), flat: U(prog, 'uFlat'), trans: U(prog, 'uTrans'), emit: U(prog, 'uEmit'), solid: U(prog, 'uSolid') },
  lu: { view: U(lprog, 'uView'), proj: U(lprog, 'uProj'), fade: U(lprog, 'uFade') } })
  let { u, lu } = locs()
  let parts: Part[] = [], tris = 0
  let grid: { vao: WebGLVertexArrayObject; buf: WebGLBuffer; count: number; extent: number } | null = null
  const ID = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1])
  const freePart = (p: Part) => { g.deleteVertexArray(p.vao); for (const b of p.bufs) if (b) g.deleteBuffer(b) }
  const freeGrid = () => { if (grid) { g.deleteVertexArray(grid.vao); g.deleteBuffer(grid.buf); grid = null } }
  const free = () => { for (const p of parts) freePart(p); parts = []; freeGrid() }
  // RT-VIEW-01: 장면 빛 렌더(처음 장면 빛이 올 때 만듦 · 안 되면 스튜디오 빛 그대로) · 물결이 있으면 다음 그림을 예약(마지막 시점으로)
  let scene: RtScene | null = null, rt: RtPipeline | null | undefined, last: GlFrame | null = null, again: ReturnType<typeof setTimeout> | null = null
  // RT-BLANK-01(PC P44 장 IV: 머리글은 GPU ms를 재는데 3D 화면은 통째로 빔): 실시간 길이 못 그리면 까닭을 글로 남기고 한 단 낮은 길로 —
  //  full(지금) → safe(P43 방식 셰이더) → studio(스튜디오 빛). 까닭 = 셰이더 못 만듦 · 그리기 예외 · 빈 화면(가운데 화소) · GPU 문맥 잃음
  // RT-TDR-01: 내려가는 규칙은 blend-rt-ladder(잃음 한 번 = 한 단 · 잃음일 수 있는 실패는 확인 뒤) · 시작 길·끌 항은 시험 설정(blend-rt-debug — CW_RT_FORCE·CW_RT_OFF)
  let lost = false, lastMeshes: readonly EvaluatedMesh[] = [], dbg = rtDebug.get()
  const L = createLadder(dbg.force ?? 'full', { isLost: () => g.isContextLost(), later: (f, ms) => setTimeout(f, ms), cancel: (h) => clearTimeout(h as ReturnType<typeof setTimeout>) })
  const rebuild = () => { rt?.dispose(); rt = scene && !lost ? makeRt() : undefined; if (last) api.draw(last) }
  const makeRt = (): RtPipeline | null => {
    while (L.mode !== 'studio') {
      const p = createRtPipeline(g, { safe: L.mode === 'safe', off: dbg.off }); if (p) return p
      const why = rtPipelineError() || '까닭 모름'
      // 기록 없는 실패 = 문맥을 잃은 중일 수 있음(Chromium은 이 JS 일 안에선 isContextLost()가 아직 false) → 확인 뒤에만 한 단
      if (g.isContextLost() || !L.fail(`셰이더 못 만듦(${why})`, sureCompileError(why), rebuild)) return null
    }
    return null
  }
  const unsub = rtDebug.subscribe((d) => { dbg = d; L.reset(d.force ?? 'full'); rebuild() })
  // 문맥 잃음(GPU 재시작 · 드라이버 시간 초과 등): 기본 동작(되살림 안 함)을 막고 되살아나면 다 다시 만듦 — 그때 길이 원인일 수 있어 **한 단만** 낮춤
  const ev = canvas as unknown as { addEventListener?(t: string, f: (e: Event) => void): void }
  ev.addEventListener?.('webglcontextlost', (e) => { e.preventDefault(); lost = true; if (again) { clearTimeout(again); again = null }
    L.onLost(!!scene); rt = undefined })
  ev.addEventListener?.('webglcontextrestored', () => {
    lost = false; L.onRestored()
    try { prog = compile(VS, FS); lprog = compile(LVS, LFS) } catch { rtDiag.downs.push('GPU 문맥을 다시 열었지만 셰이더를 못 만듦'); return }
    ;({ u, lu } = locs()); parts = []; grid = null; rt = undefined
    api.upload(lastMeshes)
    if (scene) rt = makeRt()
    if (last) api.draw(last)
  })
  const api: GlRenderer & { upload(meshes: readonly EvaluatedMesh[]): void; paint(f: GlFrame): void } = {
    get triangles() { return tris },
    get rt() { return scene && rt ? rt.stats : null },
    get rtIssue() { return L.issue },
    get rtMode() { return L.mode },
    setScene(s) { scene = s; if (s && rt === undefined && !lost) rt = makeRt(); if (last) this.draw(last) },
    setTier(t) { rt?.setTier(t) },
    setMeshes(meshes) {
      const t0 = performance.now()
      lastMeshes = meshes
      if (lost) return
      try { this.upload(meshes) } finally { const d = performance.now() - t0; glStats.setMs += d; glStats.setMaxMs = Math.max(glStats.setMaxMs, d) }
    },
    upload(meshes: readonly EvaluatedMesh[]) {
      // PERF-LINK-01: 지난번과 같은 메시(같은 객체 — blend-client가 바뀌지 않은 물체는 그 객체를 그대로 넘김)는 GPU 버퍼를 그대로 씀 · 바뀐 것만 다시 올림
      const old = new Map(parts.map((p) => [p.src, p] as const)), next: Part[] = []
      freeGrid(); tris = 0
      const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]
      for (const m of meshes) {
        if (!m.indices.length) continue
        const kept = old.get(m)
        if (kept) {
          old.delete(m); next.push(kept); tris += kept.count / 3
          for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k]!, kept.lo[k]!); hi[k] = Math.max(hi[k]!, kept.hi[k]!) }
          continue
        }
        const plo = [Infinity, Infinity, Infinity], phi = [-Infinity, -Infinity, -Infinity]
        const pos = m.positions instanceof Float32Array ? m.positions : new Float32Array(m.positions as number[])
        const mn = meshMaterialNames(m)
        const { indices: idx, groups } = groupByMaterial(m.indices instanceof Uint32Array ? m.indices : new Uint32Array(m.indices as number[]), mn.face, mn.names.length)
        const nor = m.normals && m.normals.length === pos.length ? (m.normals instanceof Float32Array ? m.normals : new Float32Array(m.normals as number[])) : vertexNormals(pos, idx)
        const c = [0, 0, 0]
        for (let i = 0; i + 2 < pos.length; i += 3) for (let k = 0; k < 3; k++) { const v = pos[i + k]!; plo[k] = Math.min(plo[k]!, v); phi[k] = Math.max(phi[k]!, v); c[k]! += v / (pos.length / 3) }
        for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k]!, plo[k]!); hi[k] = Math.max(hi[k]!, phi[k]!) }
        // 같은 물체의 새 메시(재생 중 출렁이는 수면 · 잇기가 키우는 결정): 버퍼에 들어가면 버퍼를 그대로 두고 내용만 바꿈(새로 잡기 bufferData가 이 VM의
        // 소프트웨어 GL에서 바이트당 훨씬 느렸음) · 삼각형이 같으면 그것은 다시 안 올림 · 모자라면 1.5배로 새로 잡음(크기가 오락가락해도 자주 안 잡게)
        const twin = [...old.values()].find((q) => q.object === m.object && q.capP >= pos.byteLength && q.capI >= idx.byteLength)
        let vao: WebGLVertexArrayObject, bufs: WebGLBuffer[], capP: number, capI: number, up = pos.byteLength + nor.byteLength
        if (twin) {
          old.delete(twin.src); ({ vao, bufs, capP, capI } = twin)
          g.bindVertexArray(vao)
          g.bindBuffer(g.ARRAY_BUFFER, bufs[0]!); g.bufferSubData(g.ARRAY_BUFFER, 0, pos)
          g.bindBuffer(g.ARRAY_BUFFER, bufs[1]!); g.bufferSubData(g.ARRAY_BUFFER, 0, nor)
          if (!sameU32(twin.idx, idx)) { g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, bufs[2]!); g.bufferSubData(g.ELEMENT_ARRAY_BUFFER, 0, idx); up += idx.byteLength }
        } else {
          const same = [...old.values()].find((q) => q.object === m.object) // 모자란 옛 버퍼는 버림(새로 1.5배)
          const grow = !!same
          capP = grow ? Math.ceil(pos.byteLength * 1.5 / 4) * 4 : pos.byteLength; capI = grow ? Math.ceil(idx.byteLength * 1.5 / 4) * 4 : idx.byteLength
          vao = g.createVertexArray()!; g.bindVertexArray(vao)
          const bp = g.createBuffer()!; g.bindBuffer(g.ARRAY_BUFFER, bp); if (grow) { g.bufferData(g.ARRAY_BUFFER, capP, g.DYNAMIC_DRAW); g.bufferSubData(g.ARRAY_BUFFER, 0, pos) } else g.bufferData(g.ARRAY_BUFFER, pos, g.STATIC_DRAW)
          g.enableVertexAttribArray(0); g.vertexAttribPointer(0, 3, g.FLOAT, false, 0, 0)
          const bn = g.createBuffer()!; g.bindBuffer(g.ARRAY_BUFFER, bn); if (grow) { g.bufferData(g.ARRAY_BUFFER, capP, g.DYNAMIC_DRAW); g.bufferSubData(g.ARRAY_BUFFER, 0, nor) } else g.bufferData(g.ARRAY_BUFFER, nor, g.STATIC_DRAW)
          g.enableVertexAttribArray(1); g.vertexAttribPointer(1, 3, g.FLOAT, false, 0, 0)
          const bi = g.createBuffer()!; g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, bi); if (grow) { g.bufferData(g.ELEMENT_ARRAY_BUFFER, capI, g.DYNAMIC_DRAW); g.bufferSubData(g.ELEMENT_ARRAY_BUFFER, 0, idx) } else g.bufferData(g.ELEMENT_ARRAY_BUFFER, idx, g.STATIC_DRAW)
          bufs = [bp, bn, bi]; up += idx.byteLength
        }
        // RT-Q2: 점마다 방출(사이드카 vertexEmission — 점 속성으로 정해지는 재질 방출) → 위치 2 · 없으면 끔(셰이더는 재질 값)
        const ve = emissionOf(m, pos.length)
        if (ve) {
          if (!bufs[3]) bufs[3] = g.createBuffer()!
          g.bindBuffer(g.ARRAY_BUFFER, bufs[3]); g.bufferData(g.ARRAY_BUFFER, ve, g.DYNAMIC_DRAW); g.enableVertexAttribArray(2); g.vertexAttribPointer(2, 3, g.FLOAT, false, 0, 0); up += ve.byteLength
        } else g.disableVertexAttribArray(2)
        // TIDE-SKILLS2-01: 겉면 층 점 속성(결정 축 높이 · 동굴 볼록) → 위치 3 · 없으면 끔(셰이더 기본값 0)
        const vsc = scalarOf(m, pos.length / 3)
        if (vsc) {
          if (!bufs[4]) bufs[4] = g.createBuffer()!
          g.bindBuffer(g.ARRAY_BUFFER, bufs[4]); g.bufferData(g.ARRAY_BUFFER, vsc, g.DYNAMIC_DRAW); g.enableVertexAttribArray(3); g.vertexAttribPointer(3, 1, g.FLOAT, false, 0, 0); up += vsc.byteLength
        } else g.disableVertexAttribArray(3)
        g.bindVertexArray(null)
        glStats.uploads++; glStats.uploadBytes += up
        next.push({ object: m.object, vao, count: idx.length, mat: materialOf(m), flat: (m as { smooth?: boolean }).smooth === false, bufs, center: c, src: m, lo: plo, hi: phi, capP, capI, idx, names: mn.names, groups, volumeOnly: (m as { material?: { volume?: unknown } }).material?.volume === true, vemit: ve ? ((m as { vertexEmissionMaterial?: string }).vertexEmissionMaterial ?? null) : null, vscalar: !!vsc })
        tris += idx.length / 3
      }
      for (const p of old.values()) freePart(p)
      parts = next
      const r = Number.isFinite(lo[0]!) ? Math.max(hi[0]! - lo[0]!, hi[1]! - lo[1]!, hi[2]! - lo[2]!, Math.abs(lo[0]!), Math.abs(hi[0]!), Math.abs(lo[1]!), Math.abs(hi[1]!)) : 2
      const gl2 = gridLines(r), vao = g.createVertexArray()!; g.bindVertexArray(vao)
      const buf = g.createBuffer()!; g.bindBuffer(g.ARRAY_BUFFER, buf); g.bufferData(g.ARRAY_BUFFER, gl2.data, g.STATIC_DRAW)
      g.enableVertexAttribArray(0); g.vertexAttribPointer(0, 3, g.FLOAT, false, 28, 0); g.enableVertexAttribArray(1); g.vertexAttribPointer(1, 4, g.FLOAT, false, 28, 12)
      grid = { vao, buf, count: gl2.data.length / 7, extent: gl2.extent }
      g.bindVertexArray(null)
    },
    draw(f) {
      const t0 = performance.now()
      try { this.paint(f) } finally { const d = performance.now() - t0; glStats.drawMs += d; glStats.drawMaxMs = Math.max(glStats.drawMaxMs, d) }
    },
    paint(f: GlFrame) {
      glStats.draws++; last = f
      if (again) { clearTimeout(again); again = null }
      if (lost) return
      if (scene && rt) {
        const model = (p: RtPart) => (f.preview?.get(p.object) ?? ID)
        rt.render(parts, f, scene, model, () => {
          if (!f.selected && !f.also?.length) return
          g.useProgram(prog); g.uniformMatrix4fv(u.view, false, f.view); g.uniformMatrix4fv(u.proj, false, f.proj); g.enable(g.DEPTH_TEST); g.depthMask(false); g.enable(g.CULL_FACE); g.cullFace(g.FRONT)
          for (const p of parts) if (p.object === f.selected || f.also?.includes(p.object)) { g.uniformMatrix4fv(u.model, false, model(p)); g.uniform1f(u.push, 6 / Math.max(1, canvas.height)); g.uniform4f(u.solid, ...(p.object === f.selected ? [6, 2.2, 0.3, 1] : [4, 1.1, 0.15, 1]) as [number, number, number, number]); g.bindVertexArray(p.vao); g.drawElements(g.TRIANGLES, p.count, g.UNSIGNED_INT, 0) }
          g.disable(g.CULL_FACE); g.depthMask(true)
        })
        const h = rt.stats.health
        Object.assign(rtDiag, { passMs: rt.stats.passMs ?? {}, gpuMs: rt.stats.gpuMs, timer: rt.stats.timer ?? '', cuts: rt.stats.cuts ?? [] }) // RT-TDR-01 __cwRt.stats()
        // RT-BLANK-01 · RT-TDR-01: 이 길로는 화면이 안 나옴 → 잃음이 아닌지 잠깐 확인한 뒤 한 단 낮춰 그 장을 다시(잃음이면 잃음 한 번으로만 셈)
        if (h?.fail && !lost) L.fail(h.fail, false, rebuild)
        if (h?.glError && !h.fail) L.note(`GL 오류 ${h.glError}(그림은 나옴)`)
        if (rt.animating) again = setTimeout(() => { again = null; if (last) this.draw(last) }, 33)
        return
      }
      g.viewport(0, 0, canvas.width, canvas.height)
      g.clearColor(0, 0, 0, 0); g.clearDepth(1); g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT)
      g.enable(g.DEPTH_TEST); g.depthFunc(g.LEQUAL); g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA)
      const model = (p: Part) => f.preview?.get(p.object) ?? ID
      g.useProgram(prog); g.uniformMatrix4fv(u.view, false, f.view); g.uniformMatrix4fv(u.proj, false, f.proj)
      const drawPart = (p: Part) => {
        const m = p.mat
        g.uniformMatrix4fv(u.model, false, model(p)); g.uniform1f(u.push, 0); g.uniform4f(u.solid, 0, 0, 0, 0)
        g.uniform4f(u.color, m.color[0]!, m.color[1]!, m.color[2]!, 1); g.uniform1f(u.metal, m.metallic); g.uniform1f(u.rough, m.roughness); g.uniform1f(u.alpha, m.alpha); g.uniform1f(u.flat, p.flat ? 1 : 0); g.uniform1f(u.trans, m.transmission ?? 0)
        g.uniform3f(u.emit, m.emission?.[0] ?? 0, m.emission?.[1] ?? 0, m.emission?.[2] ?? 0)
        g.bindVertexArray(p.vao); g.drawElements(g.TRIANGLES, p.count, g.UNSIGNED_INT, 0)
      }
      const clear = (p: Part) => p.mat.alpha < 0.999 || (p.mat.transmission ?? 0) > 0.01
      g.disable(g.CULL_FACE); g.depthMask(true)
      for (const p of parts) if (!clear(p)) drawPart(p)
      // 고른 물체 테두리: 뒷면을 법선 쪽으로 조금 밀어 주황으로(깊이는 그대로 — 물체 뒤에 가려진 부분은 안 보임)
      if (f.selected || f.also?.length) {
        g.enable(g.CULL_FACE); g.cullFace(g.FRONT)
        for (const p of parts) if (p.object === f.selected || f.also?.includes(p.object)) { g.uniformMatrix4fv(u.model, false, model(p)); g.uniform1f(u.push, 6 / Math.max(1, canvas.height)); if (p.object === f.selected) g.uniform4f(u.solid, 1.0, 0.55, 0.1, 1); else g.uniform4f(u.solid, 0.9, 0.3, 0.05, 1); g.bindVertexArray(p.vao); g.drawElements(g.TRIANGLES, p.count, g.UNSIGNED_INT, 0) }
        g.disable(g.CULL_FACE)
      }
      if (f.grid !== false && grid) {
        g.useProgram(lprog); g.uniformMatrix4fv(lu.view, false, f.view); g.uniformMatrix4fv(lu.proj, false, f.proj); g.uniform1f(lu.fade, grid.extent * 1.2)
        g.depthMask(false); g.bindVertexArray(grid.vao); g.drawArrays(g.LINES, 0, grid.count); g.depthMask(true)
        g.useProgram(prog)
      }
      // 투명한 것: 먼 것부터, 깊이는 쓰지 않음
      const far = parts.filter(clear).map((p) => { const c = p.center, z = f.view[2]! * c[0]! + f.view[6]! * c[1]! + f.view[10]! * c[2]! + f.view[14]!; return { p, z } }).sort((a, b) => a.z - b.z)
      g.depthMask(false); for (const { p } of far) drawPart(p); g.depthMask(true)
      g.bindVertexArray(null)
    },
    dispose() { unsub(); if (again) clearTimeout(again); rt?.dispose(); free(); g.deleteProgram(prog); g.deleteProgram(lprog) },
  }
  return api
}
