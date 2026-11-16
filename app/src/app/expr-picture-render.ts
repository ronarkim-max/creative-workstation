/**
 * EXPR-PICTURE-01 그리기: 식 그림 층들을 결과 화면(2D 캔버스)에 그린다.
 *  - GPU: WebGL2 — 앱이 식에서 만든 셰이더(loop/expr-picture.ts pictureFragment)를 픽셀마다 돈다. 받는 것은 식 글뿐.
 *  - CPU: GPU가 없거나 셰이더를 못 만들면(그 이유가 note에 남음) 낮은 해상도(CPU_W×CPU_H)로 같은 식을 `pictureRaster`로 계산해 늘려 그린다.
 *  - 그릴 수 없는 식(prev·px·이름·delay·읽기 실패)은 어느 길로도 그리지 않는다 — 이유는 호출한 쪽이 problem으로 받아 화면에 말한다.
 * 어느 길로 그렸는지는 backend로 알려 준다(정직: GPU인지 CPU 근사인지).
 */
import { pictureFragment, pictureLayers, pictureRaster, type PictureLayer } from '../loop/expr-picture.ts'
import { BLEND_CANVAS_OP, DEFAULT_LAYER } from '../model/image-layers.ts'
import type { LiveValues } from '../loop/control-graph.ts'
import type { Project } from '../model/types.ts'

export type PictureBackend = 'gpu' | 'cpu'
/** GPU 캔버스 크기 상한(그리는 픽셀 수) — 소프트웨어 GL에서도 한 바퀴가 무겁지 않게(ASSUMPTION) */
const MAX_PIXELS = 480 * 270
/** CPU 길의 격자(ASSUMPTION — 바퀴마다 약 2만 번 계산) */
export const CPU_W = 160, CPU_H = 90

const VERTEX = `#version 300 es
void main() { vec2 p = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0); gl_Position = vec4(p, 0.0, 1.0); }
`

interface GpuProgram { program: WebGLProgram; state: WebGLUniformLocation | null; res: WebGLUniformLocation | null }

export class ExprPictureRenderer {
  /** 마지막으로 그린 길(아직 안 그렸으면 null) */
  backend: PictureBackend | null = null
  /** GPU를 못 쓴 이유(쓰고 있으면 빈 글) */
  note = ''
  /** 식 글 → 이 앱이 만든 셰이더 프로그램(만들 수 없었으면 null — 이유는 note) */
  private programs = new Map<string, GpuProgram | null>()
  /** CW-309 자원 계수기: 만든·지운 셰이더 프로그램 수(식을 여러 번 고쳐도 GPU에 쌓이지 않는지 시험용) */
  /**
   * released = GPU에 지우라고 실제로 보낸 것(호출이 예외 없이 끝남) · unconfirmed = 지웠는지 확인 못 한 것(문맥을 잃음·새 문맥으로 바뀜·지우기 예외) —
   * 독립 검토(Codex 11-14): 둘을 섞어 세지 않고, unconfirmed를 "사라짐"이라고 부르지 않음(문맥이 버려졌다는 증거는 없음).
   */
  readonly counters = { created: 0, released: 0, unconfirmed: 0 }
  private dropPrograms(gl: WebGL2RenderingContext | null) {
    for (const p of this.programs.values()) if (p) {
      if (!gl || gl.isContextLost()) { this.counters.unconfirmed++; continue }
      try { gl.deleteProgram(p.program); this.counters.released++ } catch { this.counters.unconfirmed++ }
    }
    this.programs.clear()
  }
  private canvas: HTMLCanvasElement | null = null
  private gl: WebGL2RenderingContext | null = null
  private cpu: HTMLCanvasElement | null = null
  private glFailed = false

  private ensureGl(): WebGL2RenderingContext | null {
    if (this.gl && !this.gl.isContextLost()) return this.gl
    if (this.glFailed && !this.gl) { this.note = 'WebGL2를 쓸 수 없어 CPU로 그렸어요(낮은 해상도)'; return null }
    if (!this.canvas) this.canvas = document.createElement('canvas')
    const gl = this.canvas.getContext('webgl2', { alpha: false, antialias: false, preserveDrawingBuffer: true })
    if (!gl) { this.glFailed = true; this.note = 'WebGL2를 쓸 수 없어 CPU로 그렸어요(낮은 해상도)'; return null }
    this.gl = gl; this.dropPrograms(null) // 새 문맥(옛 문맥의 프로그램은 문맥과 함께 사라짐 — 장부만 비움)
    return gl
  }

  private program(gl: WebGL2RenderingContext, source: string): GpuProgram | null {
    if (this.programs.has(source)) return this.programs.get(source) ?? null
    if (this.programs.size >= 32) this.dropPrograms(gl) // 식을 계속 고치면 옛 프로그램이 쌓인다 → GPU에서 실제로 지움(CW-309)
    const made = (() => {
      const frag = pictureFragment(source)
      if (!frag.ok) { this.note = frag.why; return null }
      const sh = (type: number, text: string) => { const s = gl.createShader(type)!; gl.shaderSource(s, text); gl.compileShader(s); if (gl.getShaderParameter(s, gl.COMPILE_STATUS)) return s; this.note = `셰이더 컴파일 실패: ${String(gl.getShaderInfoLog(s)).slice(0, 160)}`; gl.deleteShader(s); return null }
      const vs = sh(gl.VERTEX_SHADER, VERTEX), fs = sh(gl.FRAGMENT_SHADER, frag.fragment)
      if (!vs || !fs) { if (vs) gl.deleteShader(vs); if (fs) gl.deleteShader(fs); return null }
      const pr = gl.createProgram()!; gl.attachShader(pr, vs); gl.attachShader(pr, fs); gl.linkProgram(pr)
      const linked = !!gl.getProgramParameter(pr, gl.LINK_STATUS)
      gl.deleteShader(vs); gl.deleteShader(fs) // 연결이 끝나면 셰이더 물체는 필요 없음(프로그램이 쥐고 있는 동안만 살아 있음)
      if (!linked) { this.note = `셰이더 연결 실패: ${String(gl.getProgramInfoLog(pr)).slice(0, 160)}`; gl.deleteProgram(pr); return null }
      this.counters.created++
      return { program: pr, state: gl.getUniformLocation(pr, 'uState'), res: gl.getUniformLocation(pr, 'uRes') }
    })()
    this.programs.set(source, made)
    return made
  }

  /** GPU로 한 층을 그린 캔버스(못 그리면 null) */
  private gpuLayer(layer: PictureLayer, t: number, dt: number, width: number, height: number, dpr: number): HTMLCanvasElement | null {
    const gl = this.ensureGl(); if (!gl || !this.canvas) return null
    const pr = this.program(gl, layer.source); if (!pr) return null
    const k = Math.min(1, Math.sqrt(MAX_PIXELS / Math.max(1, width * dpr * height * dpr)))
    const w = Math.max(1, Math.round(width * dpr * k)), h = Math.max(1, Math.round(height * dpr * k))
    if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h }
    gl.viewport(0, 0, w, h); gl.useProgram(pr.program)
    gl.uniform3f(pr.state, layer.x, t, dt); gl.uniform2f(pr.res, w, h)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    return this.canvas
  }

  private cpuLayer(layer: PictureLayer, t: number, dt: number): HTMLCanvasElement | null {
    const px = pictureRaster(layer.source, layer.x, t, dt, CPU_W, CPU_H)
    if (typeof px === 'string') { this.note = px; return null }
    if (!this.cpu) { this.cpu = document.createElement('canvas'); this.cpu.width = CPU_W; this.cpu.height = CPU_H }
    this.cpu.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(px), CPU_W, CPU_H), 0, 0)
    return this.cpu
  }

  /**
   * 층들을 ctx(CSS 픽셀 단위 변환이 이미 걸린 2D)에 아래부터 그린다 — IMAGE-LAYERS-01: 맨 아래(처음 그린) 층은 덮기, 위 층은 연결의 방식(Canvas 같은 이름 합성 ·
   * model/image-layers.ts의 식)·불투명도. 그릴 수 없는 층(problem)은 건너뛴다(그 위 층이 바탕이 됨). 돌려주는 값 = 실제로 그린 층 수.
   */
  draw(ctx: CanvasRenderingContext2D, layers: readonly PictureLayer[], t: number, dt: number, width: number, height: number, dpr: number, forceCpu = false): number {
    let drawn = 0
    this.note = ''
    for (const layer of layers) {
      if (layer.problem) continue
      let src: HTMLCanvasElement | null = null, via: PictureBackend = 'gpu'
      if (!forceCpu) { try { src = this.gpuLayer(layer, t, dt, width, height, dpr) } catch (e) { this.note = `GPU 그리기 오류: ${e instanceof Error ? e.message : String(e)}`; src = null } }
      if (!src) { via = 'cpu'; src = this.cpuLayer(layer, t, dt) }
      if (!src) continue
      ctx.save(); ctx.imageSmoothingEnabled = true
      const b = layer.blend ?? DEFAULT_LAYER
      ctx.globalCompositeOperation = drawn === 0 ? 'source-over' : BLEND_CANVAS_OP[b.mode]; ctx.globalAlpha = b.opacity
      ctx.drawImage(src, 0, 0, width, height); ctx.restore()
      this.backend = via; drawn++
    }
    return drawn
  }

  dispose() { this.dropPrograms(this.gl); this.gl?.getExtension('WEBGL_lose_context')?.loseContext(); this.gl = null; this.canvas = null }
}

/**
 * 결과 화면 한 곳이 쓰는 묶음: 이번 바퀴의 층 정하기(update) → 그리기·표시(paint). result-stage.tsx가 커지지 않게 여기에 둔다.
 * paint는 캔버스에 `data-picture`("노드:길:x" — 길 = gpu | cpu | x(그릴 수 없음))를, 안내 줄에 못 그리는 이유를 적고 어느 길로 그렸는지 돌려준다.
 */
export class StagePicture {
  private frame: { layers: PictureLayer[]; over: number; t: number; dt: number } = { layers: [], over: 0, t: 0, dt: 0 }
  private renderer: ExprPictureRenderer | null = null
  update(project: Project, t: number, dt: number, off: ReadonlySet<string> | undefined, live: LiveValues) { const p = pictureLayers(project, t, off, live); this.frame = { layers: p.layers, over: p.over, t, dt } }
  paint(ctx: CanvasRenderingContext2D, el: HTMLCanvasElement, note: HTMLElement | null, width: number, height: number, dpr: number): PictureBackend | null {
    const f = this.frame
    const r = f.layers.length ? (this.renderer ??= new ExprPictureRenderer()) : this.renderer
    const drawn = r && f.layers.length ? r.draw(ctx, f.layers, f.t, f.dt, width, height, dpr) : 0
    const info = f.layers.map((l, i) => `${l.id}:${l.problem ? 'x' : r?.backend ?? '?'}:${l.x.toFixed(3)}${i ? `:${(l.blend ?? DEFAULT_LAYER).mode}:${(l.blend ?? DEFAULT_LAYER).opacity}` : ''}`).join(',')
    if (el.dataset.picture !== info) el.dataset.picture = info
    const lines = [...f.layers.filter((l) => l.problem).map((l) => `${l.label}: 그릴 수 없어요 — ${l.problem}`), ...(drawn && r?.note ? [r.note] : [])]
    const text = lines.join(' / ')
    if (note && note.textContent !== text) { note.textContent = text; note.hidden = !text }
    return drawn ? r?.backend ?? null : null
  }
  dispose() { this.renderer?.dispose(); this.renderer = null }
}
