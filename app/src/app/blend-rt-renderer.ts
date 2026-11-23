/**
 * RT-VIEW-01 RT2: 장면 빛 실시간 렌더러의 **차례**(blend-gl.ts 안에서 — 새 엔진 아님: 같은 GL 문맥·같은 메시 버퍼·같은 일꾼 스레드).
 * 차례: 그림자 지도(센 빛 1~3) → 불투명 HDR(RGBA16F) → 그 그림·깊이 사본(굴절·반사가 읽음) → 투과(결정·물) → [고른 물체 테두리] → 안개·빛살(½ 해상도)
 *   → 합치기 → 블룸(내리기·올리기) → 노출·AgX·비네트 → FXAA → 캔버스. 품질 단계(blend-rt-scene TIERS)는 GPU 시간으로 저절로(33 ms 넘으면 내림).
 * 셰이더 = blend-rt-shaders.ts · 값 묶기 = blend-rt-scene.ts. 부동소수 그림(EXT_color_buffer_float)이 안 되면 null → 스튜디오 빛 그대로.
 */
import type { GlFrame } from './blend-gl.ts'
import { waterLightFlags } from './blend-rt-water.ts'
import { LIGHT_STRIDE, MAT_VEC4, TIERS, packLayers, propsAt, activeLights, renderSize, applyTrack, isWater, materialFromMesh, nextTier, packLights, packMaterial, shadowCasters, lightFrame, SHADOW_MAX, type RtLight, type RtMaterial, type RtScene } from './blend-rt-scene.ts'
import { packRelief } from './blend-rt-relief.ts'
import { COMPOSE_FS, DOWN_FS, FOG_FS, FXAA_FS, QUAD_VS, RT_FILM_FS, RT_OPAQUE_FS, RT_TRANS_FS, RT_VS, SHADOW_FS, SHADOW_VS, UP_FS, withRtDefines } from './blend-rt-shaders.ts'
import type { EvaluatedMesh } from '../loop/blend-sidecar.ts'
import { vplBinder } from './blend-rt-bounce.ts'
import { FINAL_FS, lutBinder } from './blend-rt-tone.ts'
import { firstLine, healthWatch, pipeErr, SAFE_SHADOWS, type RtHealth } from './blend-rt-health.ts'
export { rtPipelineError } from './blend-rt-health.ts'

/** blend-gl.ts가 넘기는 그릴 부분(같은 VAO) — groups = 재질 칸마다 삼각형 범위 */
export interface RtPart { object: string; vao: WebGLVertexArrayObject; count: number; flat: boolean; center: number[]; lo: number[]; hi: number[]; src: EvaluatedMesh
  names: string[]; groups: { first: number; count: number; slot: number }[]; volumeOnly: boolean
  /** RT-Q2: 점마다 방출 버퍼(위치 2)가 있는 재질 칸 이름(사이드카 vertexEmissionMaterial) */ vemit?: string | null
  /** TIDE-SKILLS2-01: 겉면 층 점 속성 버퍼(위치 3)가 있음 */ vscalar?: boolean }
export interface RtStats { /** RT-BLANK-01(blend-rt-health) */ mode?: 'full' | 'safe'; health?: RtHealth; frames: number; tier: string; scale: number; cpuMs: number; gpuMs: number; fps: number; w: number; h: number; shadows: number; lights: number; passes: number; trans: number; fogSteps: number; float: boolean; animating: boolean; /** RT-Q2: GPU 시간 재는 길 */ timer?: 'gpu' | 'fence' }
export interface RtPipeline {
  render(parts: readonly RtPart[], f: GlFrame, scene: RtScene, model: (p: RtPart) => Float32Array, overlay: () => void): void
  /** 물결처럼 시간으로 움직이는 것이 있고 시간을 받지 않았나(그러면 계속 그림) */
  readonly animating: boolean
  readonly stats: RtStats
  /** 사람이 고정한 단계(null = 저절로) */
  setTier(name: 'high' | 'mid' | 'low' | null): void
  dispose(): void
}

type M = Float32Array
const mmul = (a: M, b: M): M => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r]! * b[c * 4 + k]!; o[c * 4 + r] = s } return o }
export function minv(m: ArrayLike<number>): M {
  const a = Array.from(m), inv = new Array<number>(16)
  inv[0] = a[5]! * a[10]! * a[15]! - a[5]! * a[11]! * a[14]! - a[9]! * a[6]! * a[15]! + a[9]! * a[7]! * a[14]! + a[13]! * a[6]! * a[11]! - a[13]! * a[7]! * a[10]!
  inv[4] = -a[4]! * a[10]! * a[15]! + a[4]! * a[11]! * a[14]! + a[8]! * a[6]! * a[15]! - a[8]! * a[7]! * a[14]! - a[12]! * a[6]! * a[11]! + a[12]! * a[7]! * a[10]!
  inv[8] = a[4]! * a[9]! * a[15]! - a[4]! * a[11]! * a[13]! - a[8]! * a[5]! * a[15]! + a[8]! * a[7]! * a[13]! + a[12]! * a[5]! * a[11]! - a[12]! * a[7]! * a[9]!
  inv[12] = -a[4]! * a[9]! * a[14]! + a[4]! * a[10]! * a[13]! + a[8]! * a[5]! * a[14]! - a[8]! * a[6]! * a[13]! - a[12]! * a[5]! * a[10]! + a[12]! * a[6]! * a[9]!
  inv[1] = -a[1]! * a[10]! * a[15]! + a[1]! * a[11]! * a[14]! + a[9]! * a[2]! * a[15]! - a[9]! * a[3]! * a[14]! - a[13]! * a[2]! * a[11]! + a[13]! * a[3]! * a[10]!
  inv[5] = a[0]! * a[10]! * a[15]! - a[0]! * a[11]! * a[14]! - a[8]! * a[2]! * a[15]! + a[8]! * a[3]! * a[14]! + a[12]! * a[2]! * a[11]! - a[12]! * a[3]! * a[10]!
  inv[9] = -a[0]! * a[9]! * a[15]! + a[0]! * a[11]! * a[13]! + a[8]! * a[1]! * a[15]! - a[8]! * a[3]! * a[13]! - a[12]! * a[1]! * a[11]! + a[12]! * a[3]! * a[9]!
  inv[13] = a[0]! * a[9]! * a[14]! - a[0]! * a[10]! * a[13]! - a[8]! * a[1]! * a[14]! + a[8]! * a[2]! * a[13]! + a[12]! * a[1]! * a[10]! - a[12]! * a[2]! * a[9]!
  inv[2] = a[1]! * a[6]! * a[15]! - a[1]! * a[7]! * a[14]! - a[5]! * a[2]! * a[15]! + a[5]! * a[3]! * a[14]! + a[13]! * a[2]! * a[7]! - a[13]! * a[3]! * a[6]!
  inv[6] = -a[0]! * a[6]! * a[15]! + a[0]! * a[7]! * a[14]! + a[4]! * a[2]! * a[15]! - a[4]! * a[3]! * a[14]! - a[12]! * a[2]! * a[7]! + a[12]! * a[3]! * a[6]!
  inv[10] = a[0]! * a[5]! * a[15]! - a[0]! * a[7]! * a[13]! - a[4]! * a[1]! * a[15]! + a[4]! * a[3]! * a[13]! + a[12]! * a[1]! * a[7]! - a[12]! * a[3]! * a[5]!
  inv[14] = -a[0]! * a[5]! * a[14]! + a[0]! * a[6]! * a[13]! + a[4]! * a[1]! * a[14]! - a[4]! * a[2]! * a[13]! - a[12]! * a[1]! * a[6]! + a[12]! * a[2]! * a[5]!
  inv[3] = -a[1]! * a[6]! * a[11]! + a[1]! * a[7]! * a[10]! + a[5]! * a[2]! * a[11]! - a[5]! * a[3]! * a[10]! - a[9]! * a[2]! * a[7]! + a[9]! * a[3]! * a[6]!
  inv[7] = a[0]! * a[6]! * a[11]! - a[0]! * a[7]! * a[10]! - a[4]! * a[2]! * a[11]! + a[4]! * a[3]! * a[10]! + a[8]! * a[2]! * a[7]! - a[8]! * a[3]! * a[6]!
  inv[11] = -a[0]! * a[5]! * a[11]! + a[0]! * a[7]! * a[9]! + a[4]! * a[1]! * a[11]! - a[4]! * a[3]! * a[9]! - a[8]! * a[1]! * a[7]! + a[8]! * a[3]! * a[5]!
  inv[15] = a[0]! * a[5]! * a[10]! - a[0]! * a[6]! * a[9]! - a[4]! * a[1]! * a[10]! + a[4]! * a[2]! * a[9]! + a[8]! * a[1]! * a[6]! - a[8]! * a[2]! * a[5]!
  const det = a[0]! * inv[0]! + a[1]! * inv[4]! + a[2]! * inv[8]! + a[3]! * inv[12]!
  const k = Math.abs(det) > 1e-20 ? 1 / det : 0
  return new Float32Array(inv.map((x) => x * k))
}
/** 빛 자리에서 본 행렬(그림자) — 열 우선. 스폿: 원뿔 + 여유 · 면: 126° · 해: 장면을 덮는 직교 */
export function lightViewProj(l: RtLight, fit: { c: number[]; r: number }): M {
  const f0 = lightFrame(l), r = Math.max(0.1, fit.r)
  // 점 빛: 큐브 지도 대신 장면 가운데 쪽 한 방향(126°)만 — 가운데에 있으면 아래(−Z) (근사 표)
  const f = l.type !== 'POINT' ? f0 : (() => { const d = [fit.c[0]! - f0.pos[0], fit.c[1]! - f0.pos[1], fit.c[2]! - f0.pos[2]], k = Math.hypot(...d); const dir = (k > r * 0.15 ? d.map((x) => x / k) : [0, 0, -1]) as [number, number, number]
    const up = Math.abs(dir[2]) > 0.9 ? [0, 1, 0] : [0, 0, 1], rx = [up[1]! * -dir[2] - up[2]! * -dir[1], up[2]! * -dir[0] - up[0]! * -dir[2], up[0]! * -dir[1] - up[1]! * -dir[0]], rk = Math.hypot(...rx)
    return { ...f0, dir, right: rx.map((x) => x / rk) as [number, number, number] } })()
  const eye = l.type === 'SUN' ? [fit.c[0]! - f.dir[0] * r * 2, fit.c[1]! - f.dir[1] * r * 2, fit.c[2]! - f.dir[2] * r * 2] : f.pos
  const z = f.dir.map((x) => -x), x = f.right, y = [z[1]! * x[2]! - z[2]! * x[1]!, z[2]! * x[0]! - z[0]! * x[2]!, z[0]! * x[1]! - z[1]! * x[0]!]
  const view = new Float32Array([x[0]!, y[0]!, z[0]!, 0, x[1]!, y[1]!, z[1]!, 0, x[2]!, y[2]!, z[2]!, 0,
    -(x[0]! * eye[0]! + x[1]! * eye[1]! + x[2]! * eye[2]!), -(y[0]! * eye[0]! + y[1]! * eye[1]! + y[2]! * eye[2]!), -(z[0]! * eye[0]! + z[1]! * eye[1]! + z[2]! * eye[2]!), 1])
  const dc = Math.hypot(eye[0]! - fit.c[0]!, eye[1]! - fit.c[1]!, eye[2]! - fit.c[2]!), far = dc + r * 1.5, near = l.type === 'SUN' ? 0.01 : Math.max(0.02, Math.min(0.2, l.radius + 0.02))
  let proj: M
  if (l.type === 'SUN') { const s = 1 / (r * 1.2); proj = new Float32Array([s, 0, 0, 0, 0, s, 0, 0, 0, 0, -2 / (far - near), 0, 0, 0, -(far + near) / (far - near), 1]) }
  else { const fov = l.type === 'SPOT' ? Math.min(2.6, (l.spotSize ?? 1) + 0.15) : 2.2, t = 1 / Math.tan(fov / 2); proj = new Float32Array([t, 0, 0, 0, 0, t, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, 2 * far * near / (near - far), 0]) }
  return mmul(proj, view)
}
const LOOK: Record<string, number> = { none: 1, base: 1, 'very low contrast': 0.8, 'low contrast': 0.9, 'medium low contrast': 0.95, 'medium contrast': 1, 'medium high contrast': 1.1, 'high contrast': 1.25, 'very high contrast': 1.4, punchy: 1.2 }
export const lookContrast = (look?: string) => LOOK[String(look ?? '').toLowerCase().replace(/^agx\s*-\s*/, '')] ?? 1
/** 결정·물 두께 상한(m) — 깊이 차를 그대로 쓰면 결정 뒤 벽까지가 두께가 됨(ASSUMPTION RT-THICK) */
export const THICK = { solid: 0.25, water: 3, /** RT-Q4: 뒷면 깊이로 잰 두께 상한(겹친 결정 다발 — 사이 공기까지 셀 수 있어 자름) */ back: 0.6 }
/** 한 번 튐 근사 세기(장면 평균 반사율 근사 — Cycles 비교로 맞춤, 근사 표) */
export const BOUNCE = 0.25
/** RT-Q2: 투과 물체 바깥 빛이 그 안 부피·안쪽 반짝임을 비추는 몫(커스틱 길 근사 — Cycles 그림자 광선은 굴절 겉면을 못 지남 · 결정 속 산란은 커스틱만) · ASSUMPTION RT-Q2-CAUSTIC */
export const CAUSTIC = 0.12
/** 트랙 프레임 → 물결 시간(초) — 장면 fps를 모르면 24(ASSUMPTION RT-FPS) */
export const FPS = 24

export function createRtPipeline(g: WebGL2RenderingContext, opts: { safe?: boolean } = {}): RtPipeline | null {
  const safe = !!opts.safe, extra = safe ? ['RT_SAFE'] : []
  pipeErr.last = ''
  if (!g.getExtension('EXT_color_buffer_float')) { pipeErr.last = '부동소수 그림(EXT_color_buffer_float) 안 됨'; return null }
  g.getExtension('OES_texture_float_linear')
  const compile = (vs: string, fs: string) => {
    const p = g.createProgram()!
    for (const [t, s] of [[g.VERTEX_SHADER, vs], [g.FRAGMENT_SHADER, fs]] as const) { const sh = g.createShader(t)!; g.shaderSource(sh, withRtDefines(s, extra)); g.compileShader(sh); if (!g.getShaderParameter(sh, g.COMPILE_STATUS)) throw new Error(`셰이더 컴파일 실패 ${g.getShaderInfoLog(sh) ?? ''}`); g.attachShader(p, sh); g.deleteShader(sh) }
    g.linkProgram(p); if (!g.getProgramParameter(p, g.LINK_STATUS)) throw new Error(`셰이더 연결 실패 ${g.getProgramInfoLog(p) ?? ''}`)
    const loc = new Map<string, WebGLUniformLocation | null>()
    return { p, u: (n: string) => { if (!loc.has(n)) loc.set(n, g.getUniformLocation(p, n)); return loc.get(n)! } }
  }
  type Prog = ReturnType<typeof compile>
  let P: Record<'opaque' | 'trans' | 'film' | 'shadow' | 'fog' | 'compose' | 'down' | 'up' | 'final' | 'fxaa', Prog>
  try {
    P = { opaque: compile(RT_VS, RT_OPAQUE_FS), trans: compile(RT_VS, RT_TRANS_FS), film: compile(RT_VS, RT_FILM_FS), shadow: compile(SHADOW_VS, SHADOW_FS), fog: compile(QUAD_VS, FOG_FS), compose: compile(QUAD_VS, COMPOSE_FS),
      down: compile(QUAD_VS, DOWN_FS), up: compile(QUAD_VS, UP_FS), final: compile(QUAD_VS, FINAL_FS), fxaa: compile(QUAD_VS, FXAA_FS) }
  } catch (e) { console.warn(String(e)); pipeErr.last = g.isContextLost() ? 'GPU 문맥 잃음(셰이더 만드는 중)' : firstLine(e); return null }
  const empty = g.createVertexArray()!
  // RT-Q2 면 빛 겉면(Cycles: 면 빛은 카메라에 보임 — 물속 PoolGlow 원판이 물을 지나 빛나 보임): 단위 원판(지름 1 · 법선 −Z = 비추는 쪽)
  const disk = (() => { const n = 32, pos: number[] = [0, 0, 0], nor: number[] = [0, 0, -1], idx: number[] = []
    for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2; pos.push(Math.cos(a) * 0.5, Math.sin(a) * 0.5, 0); nor.push(0, 0, -1); if (i) idx.push(0, i, i + 1) }
    const sq = [-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], sqi = [0, 1, 2, 0, 2, 3]
    const mk = (p: number[], q: number[], ix: number[]) => { const vao = g.createVertexArray()!; g.bindVertexArray(vao)
      const b0 = g.createBuffer()!; g.bindBuffer(g.ARRAY_BUFFER, b0); g.bufferData(g.ARRAY_BUFFER, new Float32Array(p), g.STATIC_DRAW); g.enableVertexAttribArray(0); g.vertexAttribPointer(0, 3, g.FLOAT, false, 0, 0)
      const b1 = g.createBuffer()!; g.bindBuffer(g.ARRAY_BUFFER, b1); g.bufferData(g.ARRAY_BUFFER, new Float32Array(q), g.STATIC_DRAW); g.enableVertexAttribArray(1); g.vertexAttribPointer(1, 3, g.FLOAT, false, 0, 0)
      const b2 = g.createBuffer()!; g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, b2); g.bufferData(g.ELEMENT_ARRAY_BUFFER, new Uint32Array(ix), g.STATIC_DRAW); g.bindVertexArray(null); return { vao, count: ix.length, bufs: [b0, b1, b2] } }
    return { disk: mk(pos, nor, idx), square: mk(sq, [0, 0, -1, 0, 0, -1, 0, 0, -1, 0, 0, -1], sqi) } })()
  // ---- 그림 틀
  interface Tex { t: WebGLTexture; w: number; h: number }
  const texs: WebGLTexture[] = [], fbos: WebGLFramebuffer[] = []
  const tex = (w: number, h: number, kind: 'hdr' | 'ldr' | 'depth' | 'shadow', mips = false): Tex => {
    const t = g.createTexture()!; texs.push(t); g.bindTexture(g.TEXTURE_2D, t)
    const levels = mips ? Math.floor(Math.log2(Math.max(w, h))) + 1 : 1
    if (kind === 'hdr') g.texStorage2D(g.TEXTURE_2D, levels, g.RGBA16F, w, h)
    else if (kind === 'ldr') g.texStorage2D(g.TEXTURE_2D, 1, g.RGBA8, w, h)
    else g.texStorage2D(g.TEXTURE_2D, 1, g.DEPTH_COMPONENT24, w, h)
    const lin = kind !== 'depth'
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, mips ? g.LINEAR_MIPMAP_LINEAR : lin ? g.LINEAR : g.NEAREST); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, lin ? g.LINEAR : g.NEAREST)
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE)
    if (kind === 'shadow') { g.texParameteri(g.TEXTURE_2D, g.TEXTURE_COMPARE_MODE, g.COMPARE_REF_TO_TEXTURE); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_COMPARE_FUNC, g.LEQUAL) }
    return { t, w, h }
  }
  const fbo = (color: Tex | null, depth: Tex | null) => {
    const f = g.createFramebuffer()!; fbos.push(f); g.bindFramebuffer(g.FRAMEBUFFER, f)
    if (color) g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, color.t, 0)
    if (depth) g.framebufferTexture2D(g.FRAMEBUFFER, g.DEPTH_ATTACHMENT, g.TEXTURE_2D, depth.t, 0)
    g.drawBuffers(color ? [g.COLOR_ATTACHMENT0] : [g.NONE])
    return f
  }
  interface Targets { w: number; h: number; hdr: Tex; depth: Tex; main: WebGLFramebuffer; copy: Tex; copyDepth: Tex; copyF: WebGLFramebuffer; copyDF: WebGLFramebuffer; /** RT-Q4: 투과 물체 뒷면 깊이 */ back: Tex; backF: WebGLFramebuffer; fog: Tex; fogF: WebGLFramebuffer; comp: Tex; compF: WebGLFramebuffer
    bloom: { t: Tex; f: WebGLFramebuffer }[]; bloomUp: { t: Tex; f: WebGLFramebuffer }[]; ldr: Tex; ldrF: WebGLFramebuffer }
  let T: Targets | null = null, made: WebGLTexture[] = [], madeF: WebGLFramebuffer[] = []
  const freeTargets = () => { for (const t of made) g.deleteTexture(t); for (const f of madeF) g.deleteFramebuffer(f); made = []; madeF = []; T = null }
  const targets = (w: number, h: number, levels: number): Targets => {
    if (T && T.w === w && T.h === h && T.bloom.length === levels) return T
    freeTargets(); const t0 = texs.length, f0 = fbos.length
    const hdr = tex(w, h, 'hdr'), depth = tex(w, h, 'depth'), copy = tex(w, h, 'hdr', true), copyDepth = tex(w, h, 'depth'), back = tex(w, h, 'depth')
    const fw = Math.max(1, w >> 1), fh = Math.max(1, h >> 1), fog = tex(fw, fh, 'hdr'), comp = tex(w, h, 'hdr'), ldr = tex(w, h, 'ldr')
    const bloom: Targets['bloom'] = [], bloomUp: Targets['bloomUp'] = []
    for (let i = 1; i <= levels; i++) { const bw = Math.max(1, w >> i), bh = Math.max(1, h >> i); const a = tex(bw, bh, 'hdr'); bloom.push({ t: a, f: fbo(a, null) }); const b = tex(bw, bh, 'hdr'); bloomUp.push({ t: b, f: fbo(b, null) }) }
    T = { w, h, hdr, depth, main: fbo(hdr, depth), copy, copyDepth, copyF: fbo(copy, null), copyDF: fbo(null, copyDepth), back, backF: fbo(null, back), fog, fogF: fbo(fog, null), comp, compF: fbo(comp, null), bloom, bloomUp, ldr, ldrF: fbo(ldr, null) }
    made = texs.splice(t0); madeF = fbos.splice(f0)
    return T
  }
  const shadowMaps: { t: Tex; f: WebGLFramebuffer }[] = []
  const shadowAt = (i: number, size: number) => {
    const s = shadowMaps[i]
    if (s && s.t.w === size) return s
    if (s) { g.deleteTexture(s.t.t); g.deleteFramebuffer(s.f) }
    const t = tex(size, size, 'shadow'); const f = fbo(null, t); texs.splice(texs.indexOf(t.t), 1); fbos.splice(fbos.indexOf(f), 1)
    shadowMaps[i] = { t, f }; return shadowMaps[i]!
  }
  // ---- 단계·시간
  let tierIx = 1, fixed: number | null = null
  const recent: number[] = []
  const watch0 = healthWatch(g, () => stats.frames), health = watch0.health
  const stats: RtStats = { mode: safe ? 'safe' : 'full', health, frames: 0, tier: TIERS[tierIx]!.name, scale: TIERS[tierIx]!.scale, cpuMs: 0, gpuMs: 0, fps: 0, w: 0, h: 0, shadows: 0, lights: 0, passes: 0, trans: 0, fogSteps: 0, float: true, animating: false }
  let lastEnd = 0, animating = false
  const now = () => performance.now()
  const push = (ms: number) => {
    stats.gpuMs = ms; recent.push(ms); if (recent.length > 60) recent.shift()
    const want = fixed ?? nextTier(tierIx, recent)
    if (want !== tierIx) { tierIx = want; recent.length = 0 }
  }
  // RT-Q2: 진짜 GPU 시간(EXT_disjoint_timer_query_webgl2 — 있으면) · 없으면 울타리(아래 watch — 화면 합성 대기까지 들어가 실제보다 길게 잼: PC가 '낮음'으로 떨어진 까닭 후보)
  const tq = g.getExtension('EXT_disjoint_timer_query_webgl2') as { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number } | null
  const pending: WebGLQuery[] = []
  let open: WebGLQuery | null = null
  const timer = {
    begin() { if (!tq || pending.length > 3) return; open = g.createQuery(); if (open) g.beginQuery(tq.TIME_ELAPSED_EXT, open) },
    end() { if (!tq || !open) return; g.endQuery(tq.TIME_ELAPSED_EXT); pending.push(open); open = null },
    poll() { if (!tq) return false
      while (pending.length) { const q = pending[0]!; if (!g.getQueryParameter(q, g.QUERY_RESULT_AVAILABLE)) break
        pending.shift(); const disjoint = g.getParameter(tq.GPU_DISJOINT_EXT) as boolean; const ns = g.getQueryParameter(q, g.QUERY_RESULT) as number; g.deleteQuery(q)
        if (!disjoint) push(ns / 1e6) }
      return true },
  }
  const watch = (t0: number) => {
    if (timer.poll()) { if (lastEnd) stats.fps = 1000 / Math.max(1, now() - lastEnd); lastEnd = now(); stats.timer = 'gpu'; return }
    const sync = g.fenceSync(g.SYNC_GPU_COMMANDS_COMPLETE, 0); g.flush()
    if (!sync) return
    const poll = () => {
      const s = g.clientWaitSync(sync, 0, 0)
      if (s === g.TIMEOUT_EXPIRED) { setTimeout(poll, 1); return }
      g.deleteSync(sync); const ms = now() - t0
      if (lastEnd) stats.fps = 1000 / Math.max(1, now() - lastEnd)
      lastEnd = now(); stats.timer = 'fence'; push(ms)
    }
    poll()
  }
  // ---- 재질 칸
  const matCache = new WeakMap<RtScene, Map<string, { m: RtMaterial; packed: Float32Array }>>()
  const matOf = (scene: RtScene, part: RtPart, slot: number) => {
    let byName = matCache.get(scene); if (!byName) { byName = new Map(scene.materials.map((m) => [m.name, { m, packed: packMaterial(m) }] as const)); matCache.set(scene, byName) }
    const name = part.names[slot] ?? part.names[0]
    const hit = name !== undefined ? byName.get(name) : undefined
    if (hit) return hit
    const key = `\u0000mesh:${part.object}`; let k = byName.get(key)
    if (!k) { const m = materialFromMesh(part.src); k = { m, packed: packMaterial(m) }; byName.set(key, k) }
    return k
  }
  const quad = () => { g.bindVertexArray(empty); g.drawArrays(g.TRIANGLES, 0, 3) }
  // TIDE-SKILLS2-01 겉면 층: 그 물체 속성(트랙 표본 > evaluate 값) · 점 속성 버퍼가 없으면 그 몫은 끔(0이 '뿌리'로 읽히지 않게)
  const setLayers = (prog: Prog, p: RtPart, m: RtMaterial, other: ReadonlyMap<string, number[]> | undefined) => {
    const rel = packRelief(m); g.uniform1i(prog.u('uRelK'), rel ? 1 : 0); if (rel) g.uniform4fv(prog.u('uRel'), rel) // TIDE-ROCK-01
    if (!m.surfaceLayers?.length) { g.uniform1i(prog.u('uLayK'), 0); return }
    const r = packLayers(m, propsAt(p.object, (p.src as { props?: unknown }).props, other))
    if (!p.vscalar) { if (r.kind === 1) { r.data.fill(0, 0, 6) } else r.data[15] = 0 }
    g.uniform1i(prog.u('uLayK'), r.kind); g.uniform4fv(prog.u('uLay'), r.data)
  }
  const lutB = lutBinder(g), vplB = vplBinder(g) // TIDE-LIGHT-01 보기 변환 표 · 간접광 점
  const bindTex = (prog: Prog, name: string, unit: number, t: WebGLTexture) => { g.activeTexture(g.TEXTURE0 + unit); g.bindTexture(g.TEXTURE_2D, t); g.uniform1i(prog.u(name), unit) }
  const common = (prog: Prog, light: Float32Array, nl: number, shM: Float32Array, shP: Float32Array, cam: number[], world: number[], time: number) => {
    g.uniform4fv(prog.u('uL'), light); g.uniform1i(prog.u('uNL'), nl); g.uniformMatrix4fv(prog.u('uShM'), false, shM); g.uniform4fv(prog.u('uShP'), shP); g.uniform1i(prog.u('uPcf'), pcf)
    g.uniform3f(prog.u('uCam'), cam[0]!, cam[1]!, cam[2]!); g.uniform3f(prog.u('uWorld'), world[0]!, world[1]!, world[2]!); g.uniform1f(prog.u('uTime'), time); g.uniform1f(prog.u('uBounce'), BOUNCE); g.uniform1f(prog.u('uBounceR'), bounceR)
    for (let i = 0; i < SHADOW_MAX; i++) bindTex(prog, `uSh${i}`, 8 + i, shadowMaps[i]!.t.t) // 여덟 칸은 그림자 차례 앞에서 다 만들어 둠(여기서 만들면 그리던 틀이 바뀜)
  }
  let pcf = 12, bounceR = 2, lastBase: RtScene | null = null, lastTrack: unknown = undefined, lastScene: RtScene | null = null
  const api: RtPipeline & { draw(...a: [...Parameters<RtPipeline['render']>, (stage: string) => void]): void } = {
    get animating() { return animating },
    get stats() { return stats },
    setTier(name) { fixed = name ? TIERS.findIndex((t) => t.name === name) : null; if (fixed !== null && fixed >= 0) tierIx = fixed; else fixed = null },
    render(parts, f, base, model, overlay) { watch0.run((mark) => this.draw(parts, f, base, model, overlay, mark)) }, // RT-BLANK-01 건강 검사(blend-rt-health)
    draw(parts, f, base, model, overlay, mark) {
      // RT3 트랙 표본(그 프레임의 빛·재질·세계 값) — 같은 표본이면 같은 결과(재질 묶기 캐시가 맞게)
      const tr = (f as { track?: Parameters<typeof applyTrack>[1] }).track
      if (base !== lastBase || tr !== lastTrack) { lastScene = applyTrack(base, tr); lastBase = base; lastTrack = tr }
      const scene = lastScene!
      const t0 = now(), tier = TIERS[tierIx]!, cw = g.drawingBufferWidth, ch = g.drawingBufferHeight
      const { w, h, k: scaleNow } = renderSize(cw, ch, tier.scale)
      timer.begin()
      const tg = targets(w, h, tier.bloom)
      const time = f.time ?? (tr ? tr.frame / FPS : now() / 1000)
      // 장면 크기(그림자 지도 범위)
      const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]
      for (const p of parts) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k]!, p.lo[k]!); hi[k] = Math.max(hi[k]!, p.hi[k]!) }
      const fit0 = Number.isFinite(lo[0]!) ? { c: lo.map((x, k) => (x + hi[k]!) / 2), r: Math.hypot(hi[0]! - lo[0]!, hi[1]! - lo[1]!, hi[2]! - lo[2]!) / 2 } : { c: [0, 0, 0], r: 5 }
      const fit = fit0; bounceR = fit.r * 0.5; pcf = tier.pcf ?? 12
      // ---- 1. 그림자 지도
      const casters = shadowCasters(scene.lights, safe ? Math.min(tier.shadows, SAFE_SHADOWS[tierIx] ?? 3) : tier.shadows, fit), shadowIx = new Map<string, number>(), shM = new Float32Array(16 * SHADOW_MAX), shP = new Float32Array(4 * SHADOW_MAX)
      g.enable(g.DEPTH_TEST); g.depthFunc(g.LEQUAL); g.disable(g.BLEND); g.depthMask(true); g.colorMask(true, true, true, true)
      for (let i = casters.length; i < SHADOW_MAX; i++) if (!shadowMaps[i]) shadowAt(i, 16) // 안 쓰는 칸도 표본기에 묶을 그림이 있어야 함
      g.useProgram(P.shadow.p)
      casters.forEach((l, i) => {
        const sm = shadowAt(i, tier.shadowSize), vp = lightViewProj(l, fit)
        g.bindFramebuffer(g.FRAMEBUFFER, sm.f); g.viewport(0, 0, sm.t.w, sm.t.w); g.clear(g.DEPTH_BUFFER_BIT)
        g.enable(g.POLYGON_OFFSET_FILL); g.polygonOffset(1.5, 3)
        g.uniformMatrix4fv(P.shadow.u('uLVP'), false, vp)
        // 투과 재질(물·결정)도 그림자를 드리움 — Cycles도 유리 BSDF는 그림자 광선을 막음(빛은 굴절 커스틱 길로만 — 실시간은 안 그림: 근사 표)
        // 단, 빛이 그 투과 물체 상자 안에 있으면(물속 PoolGlow · 결정 사이 CoreGlow) 그 물체의 투과 칸은 그림자에서 뺌 — 안에서 바닥·둔덕을 바로 비춤(RT4 '물 아래가 검음')
        const lp = lightFrame(l).pos, inside = (p: RtPart) => [0, 1, 2].every((k) => lp[k]! >= p.lo[k]! - 1e-3 && lp[k]! <= p.hi[k]! + 1e-3)
        for (const p of parts) { if (p.volumeOnly || matOf(scene, p, 0).m.volumeOnly) continue; g.uniformMatrix4fv(P.shadow.u('uModel'), false, model(p)); g.bindVertexArray(p.vao)
          if (!inside(p)) { g.drawElements(g.TRIANGLES, p.count, g.UNSIGNED_INT, 0); continue }
          // RT-Q2: 빼는 것은 **물**만(물속 빛) — 결정(유리)은 Cycles처럼 그림자 광선을 막음(결정 사이 CoreGlow가 둔덕을 따뜻한 얼룩으로 비추던 것 — 장 II)
          for (const gr of p.groups) { const mm = matOf(scene, p, gr.slot).m; if (mm.transmission <= 0.5 || !isWater(mm)) g.drawElements(g.TRIANGLES, gr.count, g.UNSIGNED_INT, gr.first * 4) } }
        g.disable(g.POLYGON_OFFSET_FILL)
        shadowIx.set(l.name, i); shM.set(vp, i * 16); shP.set([1 / sm.t.w, 1, fit.r * 2 / sm.t.w * 1.5, 0], i * 4)
      })
      mark('그림자')
      const { data: light, count: nl } = packLights(scene.lights, shadowIx)
      const view = f.view as Float32Array, proj = f.proj as Float32Array, invView = minv(view), cam = [invView[12]!, invView[13]!, invView[14]!]
      const world = scene.world.color.map((c) => c * scene.world.strength)
      const ambient = world.map((c) => c * (scene.world.visibility ?? 1)) // TIDE-LIGHT-01: 겉면이 받는 세계 빛 = 세계 색 × 보이는 몫(사이드카 world.visibility — 닫힌 동굴 0 · 칸 없으면 1) · 배경 색은 그대로
      // ---- 2. 불투명
      g.bindFramebuffer(g.FRAMEBUFFER, tg.main); g.viewport(0, 0, w, h)
      g.clearColor(world[0]!, world[1]!, world[2]!, 1); g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT)
      const op = P.opaque; g.useProgram(op.p); g.disable(g.CULL_FACE)
      g.uniformMatrix4fv(op.u('uView'), false, view); g.uniformMatrix4fv(op.u('uProj'), false, proj); g.uniform4f(op.u('uSolid'), 0, 0, 0, 0)
      common(op, light, nl, shM, shP, cam, ambient, time)
      // TIDE-LIGHT-01 간접광 점(사이드카 bounce) — 있으면 예전 '한 번 튐' 근사(BOUNCE)는 끔(두 번 세지 않음)
      const nv = safe ? 0 : vplB.bind(scene, 7); g.uniform1i(op.u('uVpl'), 7); g.uniform1i(op.u('uNV'), nv); if (nv) g.uniform1f(op.u('uBounce'), 0)
      type Clear = { p: RtPart; first: number; count: number; mat: { m: RtMaterial; packed: Float32Array }; z: number; ve: boolean }
      const trans: Clear[] = [], films: Clear[] = []
      animating = false
      g.uniform1f(op.u('uDetail'), tier.detail)
      for (const p of parts) {
        if (p.volumeOnly || matOf(scene, p, 0).m.volumeOnly) continue
        g.uniformMatrix4fv(op.u('uModel'), false, model(p)); g.uniform1f(op.u('uFlat'), p.flat ? 1 : 0); g.bindVertexArray(p.vao)
        for (const gr of p.groups) {
          const mt = matOf(scene, p, gr.slot), ve = !!p.vemit && p.vemit === p.names[gr.slot]
          if (isWater(mt.m) && f.time === undefined && !tr) animating = true
          if (mt.m.transmission > 0.01 || mt.m.alpha < 0.999) { const c = p.center; (mt.m.thinWall ? films : trans).push({ p, first: gr.first, count: gr.count, mat: mt, z: view[2]! * c[0]! + view[6]! * c[1]! + view[10]! * c[2]! + view[14]!, ve }); continue }
          g.uniform1f(op.u('uVE'), ve ? 1 : 0); g.uniform4fv(op.u('uM'), mt.packed); setLayers(op, p, mt.m, tr?.other); g.drawElements(g.TRIANGLES, gr.count, g.UNSIGNED_INT, gr.first * 4)
        }
      }
      // 면 빛 겉면(빛 휘도 = P/(π·넓이) × 색 — 한쪽 람베르트 · blend-rt-scene lightScale과 같은 단위)
      for (const l of scene.lights) { if (l.type !== 'AREA' || l.energy <= 0 || l.visible?.camera === false) continue
        const sw = l.size?.[0] ?? 0.25, sh = l.size?.[1] ?? sw, round = l.shape === 'DISK' || l.shape === 'ELLIPSE', area = round ? Math.PI * sw * sh / 4 : sw * sh
        const L = l.energy / (Math.PI * Math.max(1e-4, area)), m = l.matrix, M = new Float32Array([m[0]! * sw, m[4]! * sw, m[8]! * sw, 0, m[1]! * sh, m[5]! * sh, m[9]! * sh, 0, m[2]!, m[6]!, m[10]!, 0, m[3]!, m[7]!, m[11]!, 1])
        const q = round ? disk.disk : disk.square
        g.uniformMatrix4fv(op.u('uModel'), false, M); g.uniform4f(op.u('uSolid'), l.color[0]! * L, l.color[1]! * L, l.color[2]! * L, 2); g.bindVertexArray(q.vao); g.drawElements(g.TRIANGLES, q.count, g.UNSIGNED_INT, 0) }
      g.uniform4f(op.u('uSolid'), 0, 0, 0, 0)
      mark('불투명')
      let passes = 2 + casters.length
      // ---- 3. 사본(굴절·반사가 읽음 — 그리는 틀과 읽는 그림이 같으면 안 되어서)
      const copyColor = () => { g.bindFramebuffer(g.READ_FRAMEBUFFER, tg.main); g.bindFramebuffer(g.DRAW_FRAMEBUFFER, tg.copyF); g.blitFramebuffer(0, 0, w, h, 0, 0, w, h, g.COLOR_BUFFER_BIT, g.NEAREST); g.bindTexture(g.TEXTURE_2D, tg.copy.t); g.generateMipmap(g.TEXTURE_2D) }
      copyColor()
      g.bindFramebuffer(g.READ_FRAMEBUFFER, tg.main); g.bindFramebuffer(g.DRAW_FRAMEBUFFER, tg.copyDF); g.blitFramebuffer(0, 0, w, h, 0, 0, w, h, g.DEPTH_BUFFER_BIT, g.NEAREST)
      // ---- 3½. RT-Q2 얇은 막(균열 막 — 굴절 없음 · 간섭 무지개 반사): 불투명 그림 위에 섞고 다시 사본 → 결정이 이 막을 굴절해 보여 줌
      if (films.length) {
        const fp = P.film; g.bindFramebuffer(g.FRAMEBUFFER, tg.main); g.viewport(0, 0, w, h); g.useProgram(fp.p)
        g.uniformMatrix4fv(fp.u('uView'), false, view); g.uniformMatrix4fv(fp.u('uProj'), false, proj); g.uniform2f(fp.u('uScreen'), w, h)
        common(fp, light, nl, shM, shP, cam, ambient, time); bindTex(fp, 'uOpaque', 0, tg.copy.t)
        g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA); g.depthMask(false)
        for (const x of films) { g.uniformMatrix4fv(fp.u('uModel'), false, model(x.p)); g.uniform4fv(fp.u('uM'), x.mat.packed); g.bindVertexArray(x.p.vao); g.drawElements(g.TRIANGLES, x.count, g.UNSIGNED_INT, x.first * 4) }
        g.disable(g.BLEND); g.depthMask(true); copyColor(); passes += 2
      }
      // ---- 4. 투과(먼 것부터 · 깊이 씀 — 가장 앞 겉면이 남음)
      if (trans.length) {
        const tp = P.trans; g.bindFramebuffer(g.FRAMEBUFFER, tg.main); g.viewport(0, 0, w, h); g.useProgram(tp.p)
        g.uniformMatrix4fv(tp.u('uView'), false, view); g.uniformMatrix4fv(tp.u('uProj'), false, proj); g.uniformMatrix4fv(tp.u('uInvProj'), false, minv(proj)); g.uniform2f(tp.u('uScreen'), w, h); g.uniform1i(tp.u('uSsr'), tier.ssrSteps)
        common(tp, light, nl, shM, shP, cam, ambient, time)
        bindTex(tp, 'uOpaque', 0, tg.copy.t); bindTex(tp, 'uDepth', 1, tg.copyDepth.t)
        trans.sort((a, b) => a.z - b.z)
        // RT-Q4: 뒷면 깊이(물 말고 단단한 투과 — 결정): 깊이 0으로 지우고 GREATER = 가장 먼 겉면 · 셰이더가 불투명 깊이로 자름 → 두께가 면·화소마다 진짜 값
        const solids = trans.filter((x) => !isWater(x.mat.m))
        if (solids.length) {
          g.bindFramebuffer(g.FRAMEBUFFER, tg.backF); g.viewport(0, 0, w, h); g.clearDepth(0); g.clear(g.DEPTH_BUFFER_BIT); g.depthFunc(g.GREATER)
          g.useProgram(P.shadow.p); g.uniformMatrix4fv(P.shadow.u('uLVP'), false, mmul(proj, view))
          for (const x of solids) { g.uniformMatrix4fv(P.shadow.u('uModel'), false, model(x.p)); g.bindVertexArray(x.p.vao); g.drawElements(g.TRIANGLES, x.count, g.UNSIGNED_INT, x.first * 4) }
          g.clearDepth(1); g.depthFunc(g.LEQUAL); g.bindFramebuffer(g.FRAMEBUFFER, tg.main); g.viewport(0, 0, w, h); g.useProgram(tp.p); passes++
        }
        bindTex(tp, 'uBack', 2, tg.back.t)
        const act = activeLights(scene.lights).map((l) => ({ lp: lightFrame(l).pos, vol: l.visible?.volume_scatter !== false }))
        for (const x of trans) {
          const lin = new Float32Array(8); act.forEach(({ lp, vol }, i) => { lin[i] = !vol ? 0 : [0, 1, 2].every((k) => lp[k]! >= x.p.lo[k]! - 1e-3 && lp[k]! <= x.p.hi[k]! + 1e-3) && isWater(x.mat.m) ? 1 : CAUSTIC })
          g.uniform1fv(tp.u('uLin'), lin); g.uniform1f(tp.u('uGlint'), CAUSTIC)
          const wOn = !safe && isWater(x.mat.m); g.uniform1f(tp.u('uWOn'), wOn ? 1 : 0); if (wOn) { g.uniform1i(tp.u('uVpl'), 7); g.uniform1i(tp.u('uNV'), vplB.bind(scene, 7)); g.uniform4fv(tp.u('uWat'), waterLightFlags(activeLights(scene.lights), x.p.lo, x.p.hi, (l) => lightFrame(l as RtLight).pos)); g.uniform3fv(tp.u('uWLo'), x.p.lo); g.uniform3fv(tp.u('uWHi'), x.p.hi) } // TIDE-WATER-01
          g.uniformMatrix4fv(tp.u('uModel'), false, model(x.p)); g.uniform1f(tp.u('uFlat'), x.p.flat ? 1 : 0); g.uniform4fv(tp.u('uM'), x.mat.packed); g.uniform1f(tp.u('uVE'), x.ve ? 1 : 0); g.uniform1f(tp.u('uThick'), isWater(x.mat.m) ? THICK.water : solids.length ? THICK.back : THICK.solid); g.uniform1f(tp.u('uBackOn'), solids.length && !isWater(x.mat.m) ? 1 : 0); setLayers(tp, x.p, x.mat.m, tr?.other)
          g.bindVertexArray(x.p.vao); g.drawElements(g.TRIANGLES, x.count, g.UNSIGNED_INT, x.first * 4) }
        passes++; mark('투과')
      }
      // 고른 물체 테두리(장면 빛 그림 위 · HDR — 톤을 거쳐도 주황이 보이게 밝게)
      g.bindFramebuffer(g.FRAMEBUFFER, tg.main); g.viewport(0, 0, w, h); overlay()
      // ---- 5. 안개·빛살
      // 부피 상자: RT1 world.fogVolumes(세계 상자) · 없으면 겉면 없는 메시 부분의 상자 · 세계 안개가 그 상자에서 온 것이면(source object:) 겹쳐 세지 않음
      const fromParts = parts.filter((p) => p.volumeOnly || matOf(scene, p, 0).m.volumeOnly).map((p) => ({ lo: p.lo, hi: p.hi, v: matOf(scene, p, 0).m.volume })).filter((b) => (b.v?.density ?? 0) > 0)
      // RT-Q2: 물 부피(물 재질의 Volume — 조수정 Brine 밀도 0.03 청록 · 물속 PoolGlow)도 같은 광선 걸음 상자로 — 물속 빛이 물 전체를 밝힘(Cycles 장 IV 오른아래 원판 모양 빛 = 빛 앞쪽 물만 산란). 높이 감쇠 없음
      const waterBoxes = parts.flatMap((p) => p.groups.map((gr) => matOf(scene, p, gr.slot).m).filter((m) => isWater(m) && (m.volume?.density ?? 0) > 0).slice(0, 1).map((m) => ({ lo: p.lo, hi: p.hi, v: m.volume!, flat: true })))
      const boxes = [...(scene.world.fogVolumes?.length ? scene.world.fogVolumes.map((f) => ({ lo: f.box[0]!, hi: f.box[1]!, v: f, flat: false })) : fromParts.map((b) => ({ ...b, flat: false }))).slice(0, 1), ...waterBoxes].slice(0, 2)
      const fog = scene.world.fog && !(boxes.length && scene.world.fog.source?.startsWith('object:')) ? scene.world.fog : undefined
      const fogOn = (fog?.density ?? 0) > 0 || boxes.length > 0
      g.disable(g.DEPTH_TEST); g.depthMask(false)
      if (fogOn) {
        const fp = P.fog; g.bindFramebuffer(g.FRAMEBUFFER, tg.fogF); g.viewport(0, 0, tg.fog.w, tg.fog.h); g.useProgram(fp.p)
        common(fp, light, nl, shM, shP, cam, ambient, time)
        bindTex(fp, 'uDepth', 1, tg.copyDepth.t) // RT-Q2: 불투명 깊이(물 겉면 아래까지 걸어야 물 부피가 보임 — 투과 겉면 깊이로 멈추면 물속 산란이 0)
        g.uniformMatrix4fv(fp.u('uInvViewProj'), false, minv(mmul(proj, view)))
        g.uniform4f(fp.u('uFog'), fog?.density ?? 0, fog?.height ?? 1e3, fog?.anisotropy ?? 0, fit.c[2]! - fit.r)
        g.uniform3f(fp.u('uFogCol'), ...((fog?.color ?? [1, 1, 1]) as [number, number, number])); g.uniform1i(fp.u('uSteps'), tier.fogSteps); g.uniform1f(fp.u('uFar'), fit.r * 4)
        const bl = new Float32Array(8), bh = new Float32Array(8), bc = new Float32Array(8)
        boxes.forEach((b, i) => { const v = b.v!; bl.set([...b.lo.slice(0, 3), v.density], i * 4); bh.set([...b.hi.slice(0, 3), v.anisotropy], i * 4); bc.set([...v.color.slice(0, 3), b.flat ? 1e4 : (b.hi[2]! - b.lo[2]!) / 2], i * 4) })
        g.uniform4fv(fp.u('uBoxLo'), bl); g.uniform4fv(fp.u('uBoxHi'), bh); g.uniform4fv(fp.u('uBoxCol'), bc)
        quad(); passes++; mark('안개')
      }
      // ---- 6. 합치기
      g.bindFramebuffer(g.FRAMEBUFFER, tg.compF); g.viewport(0, 0, w, h); g.useProgram(P.compose.p)
      bindTex(P.compose, 'uHdr', 0, tg.hdr.t); bindTex(P.compose, 'uFogT', 1, tg.fog.t); g.uniform1f(P.compose.u('uFogOn'), fogOn ? 1 : 0); quad(); passes++
      // ---- 7. 블룸
      let src = tg.comp
      g.useProgram(P.down.p)
      tg.bloom.forEach((b, i) => { g.bindFramebuffer(g.FRAMEBUFFER, b.f); g.viewport(0, 0, b.t.w, b.t.h); bindTex(P.down, 'uSrc', 0, src.t); g.uniform2f(P.down.u('uTexel'), 1 / src.w, 1 / src.h); g.uniform1f(P.down.u('uFirst'), i === 0 ? 1 : 0); g.uniform1f(P.down.u('uThresh'), 1.0); quad(); src = b.t; passes++ })
      g.useProgram(P.up.p); g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE)
      for (let i = tg.bloom.length - 1; i > 0; i--) { const dst = tg.bloom[i - 1]!; g.bindFramebuffer(g.FRAMEBUFFER, dst.f); g.viewport(0, 0, dst.t.w, dst.t.h); bindTex(P.up, 'uSrc', 0, tg.bloom[i]!.t.t); g.uniform2f(P.up.u('uTexel'), 1 / tg.bloom[i]!.t.w, 1 / tg.bloom[i]!.t.h); quad(); passes++ }
      g.disable(g.BLEND); mark('합치기·블룸')
      // ---- 8. 톤 → LDR → FXAA → 캔버스
      g.bindFramebuffer(g.FRAMEBUFFER, tg.ldrF); g.viewport(0, 0, w, h); g.useProgram(P.final.p)
      bindTex(P.final, 'uHdr', 0, tg.comp.t); bindTex(P.final, 'uBloom', 1, (tg.bloom[0] ?? { t: tg.comp }).t.t)
      g.uniform1f(P.final.u('uBloomK'), 0.04); g.uniform1f(P.final.u('uExposure'), Math.pow(2, scene.exposure ?? 0)); g.uniform1f(P.final.u('uContrast'), lookContrast(scene.look)); g.uniform1f(P.final.u('uVignette'), 0.18)
      const vl = safe ? null : lutB.of(scene) // TIDE-LIGHT-01: 장면 보기 변환 표(Blender OCIO) — 없으면 AgX 근사
      g.activeTexture(g.TEXTURE2); g.bindTexture(g.TEXTURE_3D, safe ? null : lutB.bound()); if (!safe) g.uniform1i(P.final.u('uLut'), 2) // RT-BLANK-01: 늘 완성된 3D 텍스처
      g.uniform4f(P.final.u('uLutP'), vl ? 1 : 0, vl?.lo ?? 0, vl?.hi ?? 1, vl?.n ?? 2)
      quad(); g.activeTexture(g.TEXTURE2); g.bindTexture(g.TEXTURE_3D, null); g.activeTexture(g.TEXTURE0)
      g.bindFramebuffer(g.FRAMEBUFFER, null); g.viewport(0, 0, cw, ch); g.useProgram(P.fxaa.p)
      mark('톤'); bindTex(P.fxaa, 'uLdr', 0, tg.ldr.t); g.uniform2f(P.fxaa.u('uTexel'), 1 / w, 1 / h); quad(); passes += 2
      g.bindVertexArray(null); g.enable(g.DEPTH_TEST); g.depthMask(true)
      timer.end(); Object.assign(stats, { frames: stats.frames + 1, tier: tier.name, scale: scaleNow, cpuMs: now() - t0, w, h, shadows: casters.length, lights: nl, passes, trans: trans.length + films.length, fogSteps: fogOn ? tier.fogSteps : 0, animating })
      watch(t0)
    },
    dispose() { freeTargets(); for (const s of shadowMaps) { g.deleteTexture(s.t.t); g.deleteFramebuffer(s.f) } for (const t of texs) g.deleteTexture(t); lutB.dispose(); vplB.dispose(); for (const f of fbos) g.deleteFramebuffer(f); for (const p of Object.values(P)) g.deleteProgram(p.p); g.deleteVertexArray(empty); for (const q of [disk.disk, disk.square]) { g.deleteVertexArray(q.vao); for (const b of q.bufs) g.deleteBuffer(b) } },
  }
  void LIGHT_STRIDE; void MAT_VEC4
  return api
}
