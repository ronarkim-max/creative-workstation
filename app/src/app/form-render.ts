/**
 * PD-01 실제 3D 형태 그리기. 계산(표면 상태)은 loop/form3d.ts가 결과 바퀴에서 하고, 여기서는 **그 상태를 그대로** 그린다(지어내지 않음).
 *
 * 방식: 화면에 안 붙은 WebGL2 캔버스에 그린 뒤 결과 화면의 2D 캔버스로 옮겨 그린다(drawImage) — 결과 화면은 캔버스 하나로 남아
 * 고르기·끌기·시험이 그대로 동작한다. WebGL2가 없으면 같은 투영(project3d)으로 Canvas 2D 점 그림(화면 글이 그렇게 말함).
 * 투영은 form3d.ts project3d와 같은 식(셰이더에 옮김) — 그리기와 고르기·시험이 같은 자리를 본다.
 *
 * 색(DESIGN_SYSTEM_V1 E3 매체 색, Claude 첫 판 — 사용자 최종 확정 아님): 3D = 하늘(#5aa9ff), 입자(그림) = 보라(#a78bfa).
 * 표면이 바깥으로 부푼 곳은 밝게, 들어간 곳은 어둡게 — 실제 변위 값.
 */
import { type FieldInput, type SurfaceForm, project3d, shellDir, vertexWorld } from '../loop/form3d.ts'

export interface FormScene { id: string; form: SurfaceForm; radius: number; field: FieldInput | null; selected?: boolean }
export type FormBackend = 'webgl2' | 'canvas2d'

/** 형태 여러 개를 가로로 나눠 놓는 자리(그리기·고르기 공통) */
export function formLayout(n: number, width: number, height: number): { cx: number; cy: number; scale: number }[] {
  const out: { cx: number; cy: number; scale: number }[] = []
  for (let i = 0; i < n; i++) out.push({ cx: width * (i + 0.5) / n, cy: height * 0.52, scale: Math.min(width / n, height) * 0.36 })
  return out
}
/** 화면 좌표가 그 형태(껍질 포함) 위인가 — 결과 화면 고르기용(대략: 투영 원) */
export function pickForm(scenes: readonly Pick<FormScene, 'id' | 'radius'>[], x: number, y: number, width: number, height: number): string | null {
  const lay = formLayout(scenes.length, width, height)
  for (let i = 0; i < scenes.length; i++) { const l = lay[i]!, r = l.scale * scenes[i]!.radius * 1.15; if (Math.hypot(x - l.cx, y - l.cy) <= r) return scenes[i]!.id }
  return null
}

const VS = `#version 300 es
in vec3 aPos; in vec3 aNor; in float aDisp;
uniform float uAngle; uniform vec2 uCenter; uniform float uScale; uniform vec2 uView; uniform float uPoint;
out vec3 vNor; out float vDisp; out float vDepth;
vec3 rot(vec3 p) { float ca = cos(uAngle), sa = sin(uAngle); float x1 = p.x*ca + p.z*sa, z1 = -p.x*sa + p.z*ca; float ct = cos(0.32), st = sin(0.32); return vec3(x1, p.y*ct - z1*st, p.y*st + z1*ct); }
void main() {
  vec3 r = rot(aPos); float k = 3.0 / (3.0 + r.z);
  vec2 s = uCenter + vec2(r.x, -r.y) * uScale * k;
  gl_Position = vec4(s.x / uView.x * 2.0 - 1.0, 1.0 - s.y / uView.y * 2.0, clamp(r.z / 4.0, -0.99, 0.99), 1.0);
  vNor = rot(aNor); vDisp = aDisp; vDepth = r.z; gl_PointSize = uPoint;
}`
const FS = `#version 300 es
precision highp float;
in vec3 vNor; in float vDisp; in float vDepth; uniform int uMode; uniform float uSel; out vec4 o;
void main() {
  if (uMode == 1) { vec2 c = gl_PointCoord - 0.5; if (dot(c, c) > 0.25) discard; float a = vDepth > 0.0 ? 0.35 : 0.95; o = vec4(vec3(0.655, 0.545, 0.98) * a, a); return; }
  vec3 n = normalize(vNor); vec3 l = normalize(vec3(-0.4, 0.7, -0.6));
  float diff = max(0.0, dot(n, l)); float rim = pow(1.0 - abs(n.z), 2.5);
  vec3 base = vec3(0.353, 0.663, 1.0); vec3 hot = vec3(0.93, 0.97, 1.0);
  float d = clamp(vDisp * 7.0, -1.0, 1.0);
  vec3 c = mix(base * 0.25, base, 0.25 + 0.75 * diff);
  c = mix(c, hot, max(0.0, d) * 0.8); c = mix(c, vec3(0.04, 0.06, 0.12), max(0.0, -d) * 0.7);
  c += base * rim * 0.55 + vec3(uSel * 0.25 * rim);
  o = vec4(c, 1.0);
}`

/** WebGL2 그리기기. 만들 수 없으면 backend = 'canvas2d'(draw가 null을 돌려줌 → 부르는 쪽이 2D로 그림) */
export class FormRenderer {
  readonly canvas: HTMLCanvasElement | null = null
  backend: FormBackend = 'canvas2d'
  private gl: WebGL2RenderingContext | null = null
  private prog: WebGLProgram | null = null
  private buf = { pos: null as WebGLBuffer | null, nor: null as WebGLBuffer | null, disp: null as WebGLBuffer | null, idx: null as WebGLBuffer | null }
  private loc: Record<string, WebGLUniformLocation | null> = {}
  private attr = { pos: -1, nor: -1, disp: -1 }
  private lastIdx: Uint32Array | null = null
  error = ''
  constructor() {
    try {
      if (typeof document === 'undefined') return
      const c = document.createElement('canvas')
      const gl = c.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: true, preserveDrawingBuffer: true })
      if (!gl) { this.error = 'WebGL2를 쓸 수 없음'; return }
      const sh = (type: number, src: string) => { const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'shader'); return s }
      const prog = gl.createProgram()!; gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog)
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) ?? 'link')
      for (const u of ['uAngle', 'uCenter', 'uScale', 'uView', 'uPoint', 'uMode', 'uSel']) this.loc[u] = gl.getUniformLocation(prog, u)
      this.attr = { pos: gl.getAttribLocation(prog, 'aPos'), nor: gl.getAttribLocation(prog, 'aNor'), disp: gl.getAttribLocation(prog, 'aDisp') }
      this.buf = { pos: gl.createBuffer(), nor: gl.createBuffer(), disp: gl.createBuffer(), idx: gl.createBuffer() }
      ;(this as { canvas: HTMLCanvasElement | null }).canvas = c
      this.gl = gl; this.prog = prog; this.backend = 'webgl2'
    } catch (e) { this.error = e instanceof Error ? e.message : String(e); this.gl = null; this.backend = 'canvas2d' }
  }
  /** 장면을 그려 캔버스를 돌려줌(WebGL2 없으면 null). width·height = CSS px, dpr = 화면 배율 */
  draw(scenes: readonly FormScene[], width: number, height: number, dpr: number): HTMLCanvasElement | null {
    const gl = this.gl, c = this.canvas; if (!gl || !c || !this.prog) return null
    const W = Math.max(1, Math.round(width * dpr)), H = Math.max(1, Math.round(height * dpr))
    if (c.width !== W || c.height !== H) { c.width = W; c.height = H }
    gl.viewport(0, 0, W, H); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    gl.enable(gl.DEPTH_TEST); gl.useProgram(this.prog)
    gl.uniform2f(this.loc.uView!, W, H)
    const lay = formLayout(scenes.length, W, H)
    scenes.forEach((s, i) => {
      const { form, radius } = s, l = lay[i]!, n = form.vertexCount, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3)
      for (let v = 0; v < n; v++) { const w = vertexWorld(form, radius, v); pos[v * 3] = w[0]; pos[v * 3 + 1] = w[1]; pos[v * 3 + 2] = w[2] }
      const tris = form.mesh.tris
      for (let t = 0; t < tris.length; t += 3) {
        const a = tris[t]! * 3, b = tris[t + 1]! * 3, cc = tris[t + 2]! * 3
        const ux = pos[b]! - pos[a]!, uy = pos[b + 1]! - pos[a + 1]!, uz = pos[b + 2]! - pos[a + 2]!, vx = pos[cc]! - pos[a]!, vy = pos[cc + 1]! - pos[a + 1]!, vz = pos[cc + 2]! - pos[a + 2]!
        const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx
        for (const k of [a, b, cc]) { nor[k] = nor[k]! + nx; nor[k + 1] = nor[k + 1]! + ny; nor[k + 2] = nor[k + 2]! + nz }
      }
      gl.uniform1f(this.loc.uAngle!, form.angle); gl.uniform2f(this.loc.uCenter!, l.cx, l.cy); gl.uniform1f(this.loc.uScale!, l.scale); gl.uniform1f(this.loc.uSel!, s.selected ? 1 : 0)
      this.attrib(this.buf.pos, pos, this.attr.pos, 3); this.attrib(this.buf.nor, nor, this.attr.nor, 3); let mean = 0; for (let v = 0; v < n; v++) mean += form.d[v]!; mean /= Math.max(1, n)
      const dev = new Float32Array(n); for (let v = 0; v < n; v++) dev[v] = form.d[v]! - mean // 색 = 평균에서 벗어난 정도(숨쉬기 전체 크기는 모양으로 보임)
      this.attrib(this.buf.disp, dev, this.attr.disp, 1)
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.buf.idx)
      if (this.lastIdx !== tris) { gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, tris, gl.STATIC_DRAW); this.lastIdx = tris }
      gl.uniform1i(this.loc.uMode!, 0); gl.drawElements(gl.TRIANGLES, tris.length, gl.UNSIGNED_INT, 0)
      // 입자: 형태를 둘러싼 껍질(반지름 × 1.35) 위 자기 자리 — 표면을 누르는 자리와 같은 함수(shellDir)
      if (s.field && s.field.count) {
        const f = s.field, pp = new Float32Array(f.count * 3), R = radius * 1.35
        for (let k = 0; k < f.count; k++) { const d = shellDir(f.x[k]!, f.y[k]!); pp[k * 3] = d[0] * R; pp[k * 3 + 1] = d[1] * R; pp[k * 3 + 2] = d[2] * R }
        this.attrib(this.buf.pos, pp, this.attr.pos, 3)
        gl.disableVertexAttribArray(this.attr.nor); gl.vertexAttrib3f(this.attr.nor, 0, 0, 1)
        gl.disableVertexAttribArray(this.attr.disp); gl.vertexAttrib1f(this.attr.disp, 0)
        gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
        gl.uniform1f(this.loc.uPoint!, Math.max(2, 2.6 * dpr)); gl.uniform1i(this.loc.uMode!, 1); gl.drawArrays(gl.POINTS, 0, f.count)
        gl.disable(gl.BLEND)
      }
    })
    return c
  }
  private attrib(b: WebGLBuffer | null, data: Float32Array, loc: number, size: number) {
    const gl = this.gl!; if (loc < 0) return
    gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW)
    gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0)
  }
}

/** WebGL2가 없을 때: 같은 투영으로 꼭짓점·입자를 점으로(Canvas 2D). 면 음영은 없다 — 화면 글이 "Canvas 2D"라고 말함. */
export function drawForms2D(ctx: CanvasRenderingContext2D, scenes: readonly FormScene[], width: number, height: number): void {
  const lay = formLayout(scenes.length, width, height)
  scenes.forEach((s, i) => {
    const l = lay[i]!
    for (let v = 0; v < s.form.vertexCount; v++) {
      const w = vertexWorld(s.form, s.radius, v), [x, y, z] = project3d(w[0], w[1], w[2], s.form.angle, l.cx, l.cy, l.scale), d = s.form.d[v]!
      ctx.fillStyle = `rgba(${Math.round(90 + d * 900)},${Math.round(169 + d * 400)},255,${z > 0 ? 0.25 : 0.85})`
      ctx.fillRect(x, y, 1.6, 1.6)
    }
    if (s.field) for (let k = 0; k < s.field.count; k++) {
      const d = shellDir(s.field.x[k]!, s.field.y[k]!), R = s.radius * 1.35, [x, y, z] = project3d(d[0] * R, d[1] * R, d[2] * R, s.form.angle, l.cx, l.cy, l.scale)
      ctx.fillStyle = z > 0 ? 'rgba(167,139,250,.3)' : 'rgba(167,139,250,.9)'; ctx.fillRect(x - 1, y - 1, 2.2, 2.2)
    }
  })
}
