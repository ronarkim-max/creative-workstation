/**
 * VIEW3D-01(사용자 2026-11-21 15:26 "화질을 그 진짜 블렌더에서 봤을 때처럼"): 내장 Blender 장면의 **실시간 뷰포트**(WebGL2 — three.js 없음).
 * 사이드카가 평가한 실제 메시를 깊이 버퍼·부드러운 음영(꼭짓점 법선 — 각진 메시는 면 법선)·실제 재질 값(바탕색·금속·거칠기·투명)으로 그린다.
 * 조명은 Blender Solid/재질 보기 같은 스튜디오 빛(앱이 정한 것 — 장면의 빛이 아님: 장면 빛으로 그린 그림은 내장 Blender 렌더가 덮음). 바닥 격자·X/Y 축 · MSAA.
 * 고른 물체는 주황 테두리 · 물체마다 미리보기 행렬(G·R·S 도중). 그리기만 — 시점·고르기 계산은 blend-orbit.ts.
 */
import type { EvaluatedMesh } from '../loop/blend-sidecar.ts'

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
}
export interface GlRenderer { setMeshes(meshes: readonly EvaluatedMesh[]): void; draw(f: GlFrame): void; dispose(): void; readonly triangles: number }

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

interface Part { object: string; vao: WebGLVertexArrayObject; count: number; mat: GlMaterial; flat: boolean; bufs: WebGLBuffer[]; center: number[] }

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
  return { color: [x.color[0]!, x.color[1]!, x.color[2]!, 1], metallic: num(x.metallic, 0), roughness: num(x.roughness, 0.5), alpha: num(x.alpha, 1), transmission: num(x.transmission, 0), ...(e ? { emission: e } : {}) }
}
/** 바닥 격자 선(z = 0) — 칸 크기는 장면 크기에 맞춘 10의 거듭제곱 */
export function gridLines(radius: number): { data: Float32Array; step: number; extent: number } {
  const step = Math.pow(10, Math.floor(Math.log10(Math.max(1e-3, radius) / 2))), n = 20, ext = step * n, out: number[] = []
  const line = (x0: number, y0: number, x1: number, y1: number, c: number[]) => out.push(x0, y0, 0, ...c, x1, y1, 0, ...c)
  for (let i = -n; i <= n; i++) { if (i === 0) continue; const c = i % 10 === 0 ? [0.55, 0.57, 0.62, 0.5] : [0.45, 0.47, 0.52, 0.22]; line(i * step, -ext, i * step, ext, c); line(-ext, i * step, ext, i * step, c) }
  line(-ext, 0, ext, 0, [0.9, 0.3, 0.33, 0.85]); line(0, -ext, 0, ext, [0.5, 0.8, 0.3, 0.85])
  return { data: new Float32Array(out), step, extent: ext }
}

export function createRenderer(canvas: HTMLCanvasElement): GlRenderer | null {
  let gl: WebGL2RenderingContext | null = null
  try { gl = canvas.getContext('webgl2', { antialias: true, alpha: true, premultipliedAlpha: true, depth: true }) } catch { gl = null }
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
  const u = { view: U(prog, 'uView'), proj: U(prog, 'uProj'), model: U(prog, 'uModel'), push: U(prog, 'uPush'), color: U(prog, 'uColor'), metal: U(prog, 'uMetal'), rough: U(prog, 'uRough'), alpha: U(prog, 'uAlpha'), flat: U(prog, 'uFlat'), trans: U(prog, 'uTrans'), emit: U(prog, 'uEmit'), solid: U(prog, 'uSolid') }
  const lu = { view: U(lprog, 'uView'), proj: U(lprog, 'uProj'), fade: U(lprog, 'uFade') }
  let parts: Part[] = [], tris = 0
  let grid: { vao: WebGLVertexArrayObject; buf: WebGLBuffer; count: number; extent: number } | null = null
  const ID = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1])
  const free = () => { for (const p of parts) { g.deleteVertexArray(p.vao); for (const b of p.bufs) g.deleteBuffer(b) } parts = []; if (grid) { g.deleteVertexArray(grid.vao); g.deleteBuffer(grid.buf); grid = null } }
  return {
    get triangles() { return tris },
    setMeshes(meshes) {
      free(); tris = 0
      const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]
      for (const m of meshes) {
        if (!m.indices.length) continue
        const pos = m.positions instanceof Float32Array ? m.positions : new Float32Array(m.positions as number[])
        const idx = m.indices instanceof Uint32Array ? m.indices : new Uint32Array(m.indices as number[])
        const nor = m.normals && m.normals.length === pos.length ? (m.normals instanceof Float32Array ? m.normals : new Float32Array(m.normals as number[])) : vertexNormals(pos, idx)
        const c = [0, 0, 0]
        for (let i = 0; i + 2 < pos.length; i += 3) for (let k = 0; k < 3; k++) { const v = pos[i + k]!; lo[k] = Math.min(lo[k]!, v); hi[k] = Math.max(hi[k]!, v); c[k]! += v / (pos.length / 3) }
        const vao = g.createVertexArray()!; g.bindVertexArray(vao)
        const bp = g.createBuffer()!; g.bindBuffer(g.ARRAY_BUFFER, bp); g.bufferData(g.ARRAY_BUFFER, pos, g.STATIC_DRAW); g.enableVertexAttribArray(0); g.vertexAttribPointer(0, 3, g.FLOAT, false, 0, 0)
        const bn = g.createBuffer()!; g.bindBuffer(g.ARRAY_BUFFER, bn); g.bufferData(g.ARRAY_BUFFER, nor, g.STATIC_DRAW); g.enableVertexAttribArray(1); g.vertexAttribPointer(1, 3, g.FLOAT, false, 0, 0)
        const bi = g.createBuffer()!; g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, bi); g.bufferData(g.ELEMENT_ARRAY_BUFFER, idx, g.STATIC_DRAW)
        parts.push({ object: m.object, vao, count: idx.length, mat: materialOf(m), flat: (m as { smooth?: boolean }).smooth === false, bufs: [bp, bn, bi], center: c })
        tris += idx.length / 3
      }
      const r = Number.isFinite(lo[0]!) ? Math.max(hi[0]! - lo[0]!, hi[1]! - lo[1]!, hi[2]! - lo[2]!, Math.abs(lo[0]!), Math.abs(hi[0]!), Math.abs(lo[1]!), Math.abs(hi[1]!)) : 2
      const gl2 = gridLines(r), vao = g.createVertexArray()!; g.bindVertexArray(vao)
      const buf = g.createBuffer()!; g.bindBuffer(g.ARRAY_BUFFER, buf); g.bufferData(g.ARRAY_BUFFER, gl2.data, g.STATIC_DRAW)
      g.enableVertexAttribArray(0); g.vertexAttribPointer(0, 3, g.FLOAT, false, 28, 0); g.enableVertexAttribArray(1); g.vertexAttribPointer(1, 4, g.FLOAT, false, 28, 12)
      grid = { vao, buf, count: gl2.data.length / 7, extent: gl2.extent }
      g.bindVertexArray(null)
    },
    draw(f) {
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
    dispose() { free(); g.deleteProgram(prog); g.deleteProgram(lprog) },
  }
}
