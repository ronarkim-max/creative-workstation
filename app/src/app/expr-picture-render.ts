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

/**
 * 보기 전환 멈춤(사용자 2026-11-26 14:4x "코드로" · W1 FX-14에서 찾음): 결과 화면은 보기를 바꿀 때마다 이 그리개를 치우고(dispose) 새로 만든다.
 * 예전 dispose는 `WEBGL_lose_context.loseContext()`를 불렀는데, 이 호출은 GPU 프로세스와 동기로 맞춰서 GPU가 다른 그리기(장면 빛 실시간 화면 등)로 밀려 있으면
 * 화면 스레드를 오래 막았다(VM SwiftShader CPU 프로파일: loseContext 10.7 s · 새 getContext 1.2 s · 보기 전환 12~27 s).
 * 고침: 치울 때 **문맥(캔버스+WebGL2)과 그 문맥에서 만든 프로그램·그 장부(counters)를 버리지 않고 이 묶음에 돌려놓아 다음 그리개가 이어받는다**(아래 2단계) —
 * 보기를 몇 번 바꿔도 문맥·프로그램은 늘지 않음(새는 것 없음). 묶음이 못 받는 것(가득 — 동시에 여러 그리개가 치워짐 · 잃은 문맥)만 그때 프로그램을 GPU에서 지우고 문맥을 버린다(드묾).
 * 프로그램 수 상한은 그리개(=문맥)마다 PROGRAM_MAX — 다 만든 것 + 만드는 중(병렬 컴파일)을 합쳐 셈.
 */
type Counters = { created: number; released: number; unconfirmed: number }
type GlSlot = { canvas: HTMLCanvasElement; gl: WebGL2RenderingContext; programs: Map<string, GpuProgram | null>; counters: Counters }
const pool: GlSlot[] = []
const freeSlot = (s: GlSlot) => {
  for (const p of s.programs.values()) if (p) {
    if (s.gl.isContextLost()) { s.counters.unconfirmed++; continue }
    try { s.gl.deleteProgram(p.program); s.counters.released++ } catch { s.counters.unconfirmed++ }
  }
  s.programs.clear(); if (!s.gl.isContextLost()) s.gl.getExtension('WEBGL_lose_context')?.loseContext()
}
/** 문맥 하나가 들고 있는 프로그램(다 만든 것 + 만드는 중) 상한 */
export const PROGRAM_MAX = 32
/**
 * 2단계(같은 날 프로파일): 문맥만 다시 쓰면 새 그리개가 셰이더를 다시 만들며 `getShaderParameter`가 2~13 s 막았다(이 VM Electron은 KHR_parallel_shader_compile 없음)
 * → 묶음은 **문맥과 그 문맥에서 만든 프로그램(식 글 → 프로그램, 그리개 하나에 32개 상한 그대로)을 함께** 들고 있다가 다음 그리개에 넘긴다. 같은 식이면 다시 만들지 않음.
 * 묶음이 들고 있는 것 = 최대 max개 문맥 × PROGRAM_MAX 프로그램(늘지 않음). 장부(counters)도 같이 넘겨 '만든 수 − 지운 수 = 살아 있는 수'가 문맥 단위로 맞음.
 */
export const exprGlPool = {
  max: 2,
  size: () => pool.length,
  /** 묶음이 들고 있는 프로그램 수(시험용 — 늘지 않는지) */
  programs: () => pool.reduce((n, s) => n + [...s.programs.values()].filter(Boolean).length, 0),
  take(): GlSlot | null { while (pool.length) { const s = pool.pop()!; if (!s.gl.isContextLost()) return s; freeSlot(s) } return null },
  /** 받으면 true(프로그램은 묶음이 들고 있음) · 못 받으면 false(부른 쪽이 지움) */
  give(s: GlSlot): boolean { if (s.gl.isContextLost() || pool.length >= exprGlPool.max) return false; pool.push(s); return true },
  /** 묶음 비우기 — 들고 있던 프로그램을 GPU에서 지우고 문맥을 버림(시험·정리용) */
  drain() { while (pool.length) freeSlot(pool.pop()!) },
}

interface GpuProgram { program: WebGLProgram; state: WebGLUniformLocation | null; res: WebGLUniformLocation | null }

export class ExprPictureRenderer {
  /** 마지막으로 그린 길(아직 안 그렸으면 null) */
  backend: PictureBackend | null = null
  /** GPU를 못 쓴 이유(쓰고 있으면 빈 글) */
  note = ''
  /** 식 글 → 이 앱이 만든 셰이더 프로그램(만들 수 없었으면 null — 이유는 note) */
  private programs = new Map<string, GpuProgram | null>() // 문맥을 다시 쓰면 그 문맥의 것을 넘겨받음(exprGlPool)
  /** CW-309 자원 계수기 = **다 만든(연결까지 끝난) 프로그램의 장부**: 만든·지운 수(식을 여러 번 고쳐도 GPU에 쌓이지 않는지 시험용) — 만드는 중(pending)은 세지 않음(Codex 3차: 범위를 밝힘) */
  /**
   * released = GPU에 지우라고 실제로 보낸 것(호출이 예외 없이 끝남) · unconfirmed = 지웠는지 확인 못 한 것(문맥을 잃음·새 문맥으로 바뀜·지우기 예외) —
   * 독립 검토(Codex 11-14): 둘을 섞어 세지 않고, unconfirmed를 "사라짐"이라고 부르지 않음(문맥이 버려졌다는 증거는 없음).
   */
  counters: Counters = { created: 0, released: 0, unconfirmed: 0 } // 문맥을 이어받으면 그 문맥의 장부도 이어받음(exprGlPool)
  private dropPrograms(gl: WebGL2RenderingContext | null) {
    for (const k of [...this.programs.keys()]) this.dropOne(gl, k)
  }
  /** 다 만든 것 하나를 GPU에서 지우고 기억에서 뺌(null = 그릴 수 없던 식의 기억 — GPU 물체 없음) */
  private dropOne(gl: WebGL2RenderingContext | null, k: string) {
    const p = this.programs.get(k)
    if (p) {
      if (!gl || gl.isContextLost()) this.counters.unconfirmed++
      else { try { gl.deleteProgram(p.program); this.counters.released++ } catch { this.counters.unconfirmed++ } }
    }
    this.programs.delete(k); this.used.delete(k)
  }
  /** 식 글 → 마지막으로 쓴 draw 바퀴(이어받은 문맥의 것은 0 = 오래됨) */
  private used = new Map<string, number>()
  private canvas: HTMLCanvasElement | null = null
  private gl: WebGL2RenderingContext | null = null
  private cpu: HTMLCanvasElement | null = null
  private glFailed = false

  private ensureGl(): WebGL2RenderingContext | null {
    if (this.gl && !this.gl.isContextLost()) return this.gl
    if (this.glFailed && !this.gl) { this.note = 'WebGL2를 쓸 수 없어 CPU로 그렸어요(낮은 해상도)'; return null }
    const reuse = !this.canvas ? exprGlPool.take() : null
    if (reuse) { this.canvas = reuse.canvas; this.gl = reuse.gl; this.programs = reuse.programs; this.counters = reuse.counters; this.used.clear(); this.pending.clear(); this.parallel = undefined; return reuse.gl } // 치운 그리개의 문맥과 그 문맥에서 만든 프로그램·장부를 이어받음(다시 컴파일 안 함)
    if (!this.canvas) this.canvas = document.createElement('canvas')
    const gl = this.canvas.getContext('webgl2', { alpha: false, antialias: false, preserveDrawingBuffer: true })
    if (!gl) { this.glFailed = true; this.note = 'WebGL2를 쓸 수 없어 CPU로 그렸어요(낮은 해상도)'; return null }
    this.gl = gl; this.dropPrograms(null); this.pending.clear(); this.parallel = undefined // 새 문맥(옛 문맥의 프로그램은 문맥과 함께 사라짐 — 장부만 비움)
    return gl
  }

  /**
   * 보기 전환 멈춤(2단계 — 같은 프로파일): 문맥을 다시 써도 새 그리개는 셰이더를 다시 만드는데, `getShaderParameter(COMPILE_STATUS)`가 GPU 프로세스와 동기로 맞춰
   * 12.8 s 막았다. `KHR_parallel_shader_compile`이 있으면 만들기만 걸어 두고 **끝났는지(COMPLETION_STATUS)만 묻고**, 끝난 뒤에 성공·실패를 읽는다.
   * 그동안 그 층은 CPU 길로 그린다(어느 길인지는 backend로 정직하게). 확장이 없으면 예전처럼 그 자리에서 기다림.
   */
  private pending = new Map<string, { vs: WebGLShader; fs: WebGLShader; pr: WebGLProgram; seen: number }>()
  /** draw 바퀴 번호 — 이번 바퀴에 안 그린 식의 '만드는 중'은 바퀴 끝에 회수(Codex 2차 P1: 고친 식마다 만드는 중이 쌓였음) */
  private frame = 0
  private parallel: { COMPLETION_STATUS_KHR: number } | null | undefined
  /** 셰이더를 만드는 중이라 GPU로 못 그린 바퀴가 있었나(시험·표시용) */
  compiling = 0
  private dropPending(gl: WebGL2RenderingContext | null, only?: (w: { seen: number }) => boolean) {
    for (const [k, p] of this.pending) {
      if (only && !only(p)) continue
      if (gl && !gl.isContextLost()) { try { gl.deleteShader(p.vs); gl.deleteShader(p.fs); gl.deleteProgram(p.pr) } catch { /* 문맥을 잃음 */ } }
      this.pending.delete(k)
    }
  }
  /**
   * 하나 더 넣을 자리 — 다 만든 것(그릴 수 없던 식의 null 기억 포함) + 만드는 중 < PROGRAM_MAX.
   * **이번 바퀴에 쓴 것은 지우지 않는다**(Codex 3차: 층이 상한보다 많으면 앞 층이 뒤 층의 만드는 중을 지워 GPU 컴파일이 영영 안 끝났음):
   * 이번 바퀴에 안 쓴 만드는 중 → 이번 바퀴에 안 쓴 다 만든 것(오래 안 쓴 것부터) 순으로 지움. 그래도 자리가 없으면 false(그 층은 CPU — 부른 쪽이 그렇다고 알림).
   */
  private makeRoom(gl: WebGL2RenderingContext): boolean {
    const full = () => this.programs.size + this.pending.size >= PROGRAM_MAX
    for (const [k, p] of this.pending) { if (!full()) break; if (p.seen === this.frame) continue; try { gl.deleteShader(p.vs); gl.deleteShader(p.fs); gl.deleteProgram(p.pr) } catch { /* 문맥을 잃음 */ } this.pending.delete(k) }
    if (full()) {
      const old = [...this.programs.keys()].filter((k) => (this.used.get(k) ?? 0) !== this.frame).sort((a, b) => (this.used.get(a) ?? 0) - (this.used.get(b) ?? 0))
      for (const k of old) { if (!full()) break; this.dropOne(gl, k) }
    }
    return !full()
  }
  /** 이번 바퀴에 상한(PROGRAM_MAX)을 넘어 CPU로 그린 층 수(표시·시험용) */
  overflow = 0
  private noRoom(): null { this.overflow++; return null }
  private program(gl: WebGL2RenderingContext, source: string): GpuProgram | null {
    if (this.programs.has(source)) { this.used.set(source, this.frame); return this.programs.get(source) ?? null }
    if (this.parallel === undefined) this.parallel = (gl.getExtension('KHR_parallel_shader_compile') as { COMPLETION_STATUS_KHR: number } | null) ?? null
    const ext = this.parallel
    if (ext) {
      const w = this.pending.get(source)
      if (!w) {
        const frag = pictureFragment(source)
        if (!this.makeRoom(gl)) return this.noRoom()
        if (!frag.ok) { this.note = frag.why; this.programs.set(source, null); this.used.set(source, this.frame); return null } // 그릴 수 없던 식의 기억도 상한 안(Codex 3차)
        const vs = gl.createShader(gl.VERTEX_SHADER)!, fs = gl.createShader(gl.FRAGMENT_SHADER)!
        gl.shaderSource(vs, VERTEX); gl.compileShader(vs); gl.shaderSource(fs, frag.fragment); gl.compileShader(fs)
        const pr = gl.createProgram()!; gl.attachShader(pr, vs); gl.attachShader(pr, fs); gl.linkProgram(pr)
        this.pending.set(source, { vs, fs, pr, seen: this.frame }); this.compiling++; return null
      }
      w.seen = this.frame
      if (!gl.getProgramParameter(w.pr, ext.COMPLETION_STATUS_KHR)) { this.compiling++; return null } // 아직 — 막지 않고 다음 바퀴에
      this.pending.delete(source) // 만드는 중 → 다 만든 것(합친 수는 그대로라 상한 안 · Codex 2차 P1)
      const ok = !!gl.getProgramParameter(w.pr, gl.LINK_STATUS)
      let made: GpuProgram | null = null
      if (ok) { this.counters.created++; made = { program: w.pr, state: gl.getUniformLocation(w.pr, 'uState'), res: gl.getUniformLocation(w.pr, 'uRes') } }
      else {
        const bad = [w.vs, w.fs].find((x) => !gl.getShaderParameter(x, gl.COMPILE_STATUS))
        this.note = bad ? `셰이더 컴파일 실패: ${String(gl.getShaderInfoLog(bad)).slice(0, 160)}` : `셰이더 연결 실패: ${String(gl.getProgramInfoLog(w.pr)).slice(0, 160)}`
        gl.deleteProgram(w.pr)
      }
      gl.deleteShader(w.vs); gl.deleteShader(w.fs)
      this.programs.set(source, made); this.used.set(source, this.frame)
      return made
    }
    if (!this.makeRoom(gl)) return this.noRoom() // 식을 계속 고치면 옛 프로그램이 쌓인다 → 오래 안 쓴 것을 GPU에서 실제로 지움(CW-309) · 이번 바퀴에 쓴 것은 남김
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
    this.programs.set(source, made); this.used.set(source, this.frame)
    return made
  }

  /** WebGL 그림판을 다시 잡은 횟수(시험·진단 — 보기 전환 멈춤 3단계) */
  resizes = 0
  /** 마지막 GPU 층이 그린 칸(그림판 아래쪽 w×h) */
  private area = { w: 0, h: 0 }
  /** GPU로 한 층을 그린 캔버스(못 그리면 null) */
  private gpuLayer(layer: PictureLayer, t: number, dt: number, width: number, height: number, dpr: number): HTMLCanvasElement | null {
    const gl = this.ensureGl(); if (!gl || !this.canvas) return null
    const pr = this.program(gl, layer.source); if (!pr) return null
    const k = Math.min(1, Math.sqrt(MAX_PIXELS / Math.max(1, width * dpr * height * dpr)))
    const w = Math.max(1, Math.round(width * dpr * k)), h = Math.max(1, Math.round(height * dpr * k))
    // 보기 전환 멈춤 3단계(11-26 VM 프로파일: 이 두 줄이 ≈ 9.5 s — 그림판을 다시 잡으면 GPU 프로세스와 동기로 맞춤, 그 프로세스는 3D 실시간 일꾼과 같이 씀):
    // 칸 크기가 바뀔 때마다 다시 잡지 않고 **늘기만**(64 칸 단위로 올림) · 그린 것은 아래쪽 w×h(뷰포트) → draw가 그 칸만 옮김. 넓이가 상한 두 배를 넘으면 그때만 딱 맞게 다시 잡음.
    const cw = this.canvas.width, ch = this.canvas.height
    if (w > cw || h > ch || cw * ch > MAX_PIXELS * 2) {
      const up = (x: number) => Math.ceil(x / 64) * 64
      let nw = Math.max(up(w), cw), nh = Math.max(up(h), ch)
      if (nw * nh > MAX_PIXELS * 2) { nw = up(w); nh = up(h) }
      if (nw * nh > MAX_PIXELS * 2) { nw = w; nh = h } // 아주 납작한 칸: 올리면 넘침 → 딱 맞게(Codex 5차)
      this.canvas.width = nw; this.canvas.height = nh; this.resizes++
    }
    this.area = { w, h }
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
    this.frame++; this.overflow = 0
    for (const layer of layers) {
      if (layer.problem) continue
      let src: HTMLCanvasElement | null = null, via: PictureBackend = 'gpu'
      if (!forceCpu) { try { src = this.gpuLayer(layer, t, dt, width, height, dpr) } catch (e) { this.note = `GPU 그리기 오류: ${e instanceof Error ? e.message : String(e)}`; src = null } }
      if (!src) { via = 'cpu'; src = this.cpuLayer(layer, t, dt) }
      if (!src) continue
      ctx.save(); ctx.imageSmoothingEnabled = true
      const b = layer.blend ?? DEFAULT_LAYER
      ctx.globalCompositeOperation = drawn === 0 ? 'source-over' : BLEND_CANVAS_OP[b.mode]; ctx.globalAlpha = b.opacity
      if (via === 'gpu') ctx.drawImage(src, 0, src.height - this.area.h, this.area.w, this.area.h, 0, 0, width, height) // 그린 칸만(그림판은 늘기만 함)
      else ctx.drawImage(src, 0, 0, width, height)
      ctx.restore()
      this.backend = via; drawn++
    }
    if (this.pending.size) this.dropPending(this.gl, (w) => w.seen !== this.frame) // 이번 바퀴에 안 그린 식(고쳐서 버려진 식)의 만드는 중은 회수
    if (this.overflow) { const o = `식 그림 층이 GPU 상한(${PROGRAM_MAX})보다 많아 ${this.overflow}층은 CPU로 그렸어요(낮은 해상도)`; this.note = this.note ? `${this.note} · ${o}` : o } // 다른 이유와 함께 보임(Codex 4차)
    return drawn
  }

  dispose() {
    this.dropPending(this.gl)
    // 보기 전환 멈춤: 문맥·프로그램을 버리지 않고 다음 그리개가 다시 씀(위 exprGlPool) — 묶음이 못 받으면(가득·잃은 문맥) 예전처럼 지우고 버림
    const kept = !!this.gl && !!this.canvas && exprGlPool.give({ canvas: this.canvas, gl: this.gl, programs: this.programs, counters: this.counters })
    this.used.clear() // 묶음으로 넘긴 것은 받는 쪽이 0(오래됨)부터 셈(Codex 4차)
    if (kept) { this.programs = new Map(); this.counters = { created: 0, released: 0, unconfirmed: 0 } } // 프로그램과 그 장부는 묶음(→ 다음 그리개)의 것
    else { this.dropPrograms(this.gl); if (this.gl && !this.gl.isContextLost()) this.gl.getExtension('WEBGL_lose_context')?.loseContext() }
    this.gl = null; this.canvas = null
  }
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
