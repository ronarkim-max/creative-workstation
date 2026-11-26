/**
 * CW-309(자원 수명) — 식 그림의 GPU 프로그램. 등급: unit(가짜 WebGL2 — 만들고 지우는 호출을 세는 장부. 진짜 GPU 메모리는 재지 않음).
 * 확인하는 뜻: 식을 50번 고쳐도 살아 있는 프로그램 수가 상한을 넘지 않고(옛 것은 GPU에서 **실제로 지우라고** 부름), 셰이더 물체는 연결 뒤 바로 지워지며, 치우면(dispose) 남는 것이 없다.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ExprPictureRenderer, exprGlPool } from './expr-picture-render.ts'
import type { PictureLayer } from '../loop/expr-picture.ts'

function fakeGl() {
  const live = { programs: new Set<object>(), shaders: new Set<object>() }, calls = { deleteProgram: 0, deleteShader: 0, draw: 0, lose: 0 }
  const gl = {
    VERTEX_SHADER: 1, FRAGMENT_SHADER: 2, COMPILE_STATUS: 3, LINK_STATUS: 4, TRIANGLES: 5,
    isContextLost: () => false,
    createShader: () => { const s = {}; live.shaders.add(s); return s }, shaderSource: () => {}, compileShader: () => {}, getShaderParameter: () => true, getShaderInfoLog: () => '',
    deleteShader: (s: object) => { calls.deleteShader++; live.shaders.delete(s) },
    createProgram: () => { const p = {}; live.programs.add(p); return p }, attachShader: () => {}, linkProgram: () => {}, getProgramParameter: () => true, getProgramInfoLog: () => '',
    deleteProgram: (p: object) => { calls.deleteProgram++; live.programs.delete(p) },
    getUniformLocation: () => ({}), viewport: () => {}, useProgram: () => {}, uniform3f: () => {}, uniform2f: () => {}, drawArrays: () => { calls.draw++ },
    getExtension: (n: string) => (n === 'WEBGL_lose_context' ? { loseContext: () => { calls.lose++ } } : null),
  }
  return { gl, live, calls }
}
const layer = (source: string): PictureLayer => ({ id: 'n', label: '식 그림', source, x: 0 } as PictureLayer)
const ctx2d = { save() {}, restore() {}, drawImage() {}, imageSmoothingEnabled: true } as unknown as CanvasRenderingContext2D

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); exprGlPool.drain() })
describe('CW-309 식 그림 GPU 자원', () => {
  it('식을 50번 고쳐 그려도: 살아 있는 프로그램 = 만든 수 − 지운 수 ≤ 상한 · 셰이더 물체는 남지 않음 · 같은 식은 다시 만들지 않음 · 치우면 0', () => {
    const f = fakeGl()
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(((id: string) => (id === 'webgl2' ? f.gl : null)) as never)
    const r = new ExprPictureRenderer()
    for (let i = 0; i < 50; i++) {
      expect(r.draw(ctx2d, [layer(`u * ${i + 1} + v`)], 0, 0.016, 320, 180, 1)).toBe(1)
      expect(r.backend).toBe('gpu')
      expect(f.live.programs.size).toBe(r.counters.created - r.counters.released)
      expect(f.live.programs.size).toBeLessThanOrEqual(33)
      expect(f.live.shaders.size).toBe(0)
    }
    expect(r.counters.created).toBe(50); expect(r.counters.released).toBeGreaterThan(0) // 상한을 넘어 한 번은 비웠다
    const before = r.counters.created
    r.draw(ctx2d, [layer('u * 50 + v')], 0, 0.016, 320, 180, 1) // 방금 쓴 식 — 다시 만들지 않음
    expect(r.counters.created).toBe(before)
    expect(f.calls.deleteShader).toBe(2 * r.counters.created)
    r.dispose()
    // 보기 전환 멈춤(11-26): 치우면 문맥과 프로그램(≤ 상한)은 다음 그리개가 다시 쓰게 묶음으로 — 묶음을 비우면 GPU에서 실제로 지워 0
    expect(f.live.programs.size).toBe(exprGlPool.programs()); expect(exprGlPool.programs()).toBeLessThanOrEqual(33)
    exprGlPool.drain()
    expect(f.live.programs.size).toBe(0)
    // 묶음이 못 받는 때(가득)는 예전처럼 그 자리에서 지움: 만든 수 = 지운 수
    exprGlPool.max = 0
    try {
      const q = new ExprPictureRenderer(); for (let i = 0; i < 5; i++) q.draw(ctx2d, [layer(`v * ${i + 1}`)], 0, 0.016, 320, 180, 1)
      q.dispose(); expect(f.live.programs.size).toBe(0); expect(q.counters.created).toBe(q.counters.released)
    } finally { exprGlPool.max = 2 }
  })
  it('독립 검토(Codex 11-14): 문맥을 잃은 뒤 치우면 지웠다고 세지 않음(unconfirmed) · 지우기가 실패해도 unconfirmed — released는 GPU에 실제로 지우라고 보낸 것만', () => {
    const f = fakeGl()
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(((id: string) => (id === 'webgl2' ? f.gl : null)) as never)
    const r = new ExprPictureRenderer()
    for (let i = 0; i < 3; i++) r.draw(ctx2d, [layer(`u + ${i}`)], 0, 0.016, 320, 180, 1)
    expect(r.counters.created).toBe(3)
    f.gl.isContextLost = () => true
    r.dispose()
    expect(r.counters).toMatchObject({ created: 3, released: 0, unconfirmed: 3 }); expect(f.calls.deleteProgram).toBe(0)
    const g = fakeGl()
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(((id: string) => (id === 'webgl2' ? g.gl : null)) as never)
    const q = new ExprPictureRenderer()
    q.draw(ctx2d, [layer('u')], 0, 0.016, 320, 180, 1)
    g.gl.deleteProgram = () => { throw new Error('gone') }
    exprGlPool.max = 0 // 묶음이 못 받아 그 자리에서 지우는 길
    try { q.dispose() } finally { exprGlPool.max = 2 }
    expect(q.counters).toMatchObject({ created: 1, released: 0, unconfirmed: 1 })
  })
})

describe('보기 전환 멈춤(사용자 11-26 14:4x "코드로") — 문맥을 버리지 않고 다시 씀', () => {
  it('결과 화면이 100번 생겼다 치워져도(보기 전환): WebGL 문맥은 한 번만 만들고 loseContext(소프트웨어 GL에서 10 s 넘게 막던 것)는 부르지 않음 · 프로그램은 다음 그리개가 이어받아 다시 컴파일 안 함 · 남는 문맥은 상한 안', () => {
    const f = fakeGl(); let made = 0
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(((id: string) => (id === 'webgl2' ? (made++, f.gl) : null)) as never)
    for (let i = 0; i < 100; i++) {
      const r = new ExprPictureRenderer()
      expect(r.draw(ctx2d, [layer('u + v')], 0, 0.016, 320, 180, 1)).toBe(1)
      r.dispose()
      expect(f.live.programs.size).toBe(1) // 같은 식 프로그램 하나를 넘겨 씀 — 늘지 않음
    }
    expect(made).toBe(1); expect(f.calls.lose).toBe(0)
    expect(f.calls.deleteShader).toBe(2) // 셰이더는 처음 한 번만 만듦(다시 컴파일 안 함 — getShaderParameter가 막던 것)
    expect(exprGlPool.size()).toBeLessThanOrEqual(exprGlPool.max)
    exprGlPool.drain(); expect(f.live.programs.size).toBe(0)
  })
  it('동시 그리개(나란히 비교 등) — 캔버스마다 다른 문맥: 각자 자기 문맥에서만 만들고 지움 · 모두 치우면 묶음은 상한만큼 · 넘친 문맥은 그 문맥의 프로그램을 지우고 버림 · 장부가 문맥마다 맞음', () => {
    const gls = new Map<object, ReturnType<typeof fakeGl>>()
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (this: object, id: string) { if (id !== 'webgl2') return null; let g = gls.get(this); if (!g) { g = fakeGl(); gls.set(this, g) } return g.gl } as never)
    const many = Array.from({ length: 4 }, () => new ExprPictureRenderer())
    many.forEach((r, i) => { r.draw(ctx2d, [layer('u')], 0, 0.016, 320, 180, 1); r.draw(ctx2d, [layer(`v + ${i}`)], 0, 0.016, 320, 180, 1) })
    const all = [...gls.values()]
    expect(all).toHaveLength(4)
    for (const g of all) expect(g.live.programs.size).toBe(2) // 남의 문맥에 만들지 않음
    for (const r of many) r.dispose()
    expect(exprGlPool.size()).toBe(exprGlPool.max)
    const lost = all.filter((g) => g.calls.lose > 0), kept = all.filter((g) => g.calls.lose === 0)
    expect(lost).toHaveLength(4 - exprGlPool.max); expect(kept).toHaveLength(exprGlPool.max)
    for (const g of lost) { expect(g.live.programs.size).toBe(0); expect(g.calls.deleteProgram).toBe(2) } // 버린 문맥 = 그 문맥에서 지움
    for (const g of kept) { expect(g.live.programs.size).toBe(2); expect(g.calls.deleteProgram).toBe(0) } // 묶음이 든 것
    exprGlPool.drain()
    for (const g of all) expect(g.live.programs.size).toBe(0)
  })
  it('장부 이어받기(Codex 2차): A가 만든 프로그램을 B가 이어받아 치우면(묶음 가득) B의 장부로 만든 수 = 지운 수', () => {
    const f = fakeGl()
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(((id: string) => (id === 'webgl2' ? f.gl : null)) as never)
    const a = new ExprPictureRenderer(); a.draw(ctx2d, [layer('u')], 0, 0.016, 320, 180, 1); a.draw(ctx2d, [layer('v')], 0, 0.016, 320, 180, 1); a.dispose()
    expect(a.counters).toEqual({ created: 0, released: 0, unconfirmed: 0 }) // 장부는 묶음으로 넘어감
    const b = new ExprPictureRenderer(); b.draw(ctx2d, [layer('u')], 0, 0.016, 320, 180, 1)
    expect(b.counters.created).toBe(2) // A가 만든 두 개를 이어받음(다시 만들지 않음)
    b.draw(ctx2d, [layer('u * v')], 0, 0.016, 320, 180, 1)
    exprGlPool.max = 0
    try { b.dispose() } finally { exprGlPool.max = 2 }
    expect(b.counters).toMatchObject({ created: 3, released: 3 }); expect(f.live.programs.size).toBe(0)
  })
  it('잃은 문맥은 다시 쓰지 않음(버림) — 새로 만듦', () => {
    const f = fakeGl(); let made = 0
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(((id: string) => (id === 'webgl2' ? (made++, f.gl) : null)) as never)
    const a = new ExprPictureRenderer(); a.draw(ctx2d, [layer('u')], 0, 0.016, 320, 180, 1); a.dispose()
    f.gl.isContextLost = () => true
    const g = fakeGl()
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(((id: string) => (id === 'webgl2' ? (made++, g.gl) : null)) as never)
    const b = new ExprPictureRenderer(); expect(b.draw(ctx2d, [layer('u')], 0, 0.016, 320, 180, 1)).toBe(1); b.dispose()
    expect(made).toBe(2)
  })
})

describe('보기 전환 멈춤 2단계 — 셰이더 만들기를 기다리며 막지 않음(KHR_parallel_shader_compile)', () => {
  it('확장이 있으면: 만들기를 걸고 끝났는지만 묻다가(그동안 CPU 길) 끝나면 GPU · 그때까지 컴파일 결과(getShaderParameter)·연결 결과를 묻지 않음 · 치우면 걸린 것도 지움', () => {
    const f = fakeGl(); let done = false, asked = 0, linkAsked = 0
    const g = f.gl as unknown as Record<string, unknown>
    g.getExtension = (n: string) => (n === 'KHR_parallel_shader_compile' ? { COMPLETION_STATUS_KHR: 99 } : n === 'WEBGL_lose_context' ? { loseContext: () => { f.calls.lose++ } } : null)
    g.getShaderParameter = () => { asked++; return true }
    g.getProgramParameter = (_p: unknown, k: number) => (k === 99 ? done : (linkAsked++, true))
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(((id: string) => (id === 'webgl2' ? f.gl : id === '2d' ? { putImageData() {} } : null)) as never)
    vi.stubGlobal('ImageData', class { data: unknown; width: number; height: number; constructor(d: unknown, w: number, h: number) { this.data = d; this.width = w; this.height = h } })
    const r = new ExprPictureRenderer()
    for (let i = 0; i < 3; i++) { expect(r.draw(ctx2d, [layer('u + v')], 0, 0.016, 320, 180, 1)).toBe(1); expect(r.backend).toBe('cpu') }
    expect(asked).toBe(0); expect(linkAsked).toBe(0); expect(r.counters.created).toBe(0); expect(r.compiling).toBe(3)
    done = true
    r.draw(ctx2d, [layer('u + v')], 0, 0.016, 320, 180, 1)
    expect(r.backend).toBe('gpu'); expect(r.counters.created).toBe(1); expect(linkAsked).toBe(1); expect(f.live.shaders.size).toBe(0)
    // 걸어 둔 채 치움 → 걸린 프로그램·셰이더도 지움
    done = false
    r.draw(ctx2d, [layer('u * 2.0')], 0, 0.016, 320, 180, 1)
    r.dispose(); exprGlPool.drain()
    expect(f.live.programs.size).toBe(0); expect(f.live.shaders.size).toBe(0)
  })
})

describe('Codex 2차 P1 — 병렬 컴파일 길의 만드는 중에도 상한', () => {
  it('서로 다른 식 100개를 한 번씩(고쳐 가며) 그려도: 다 만든 것 + 만드는 중 ≤ 32 · 이번 바퀴에 안 그린 만드는 중은 회수 · 끝나기 전·뒤 섞여도 상한 · 치우고 비우면 0', () => {
    const f = fakeGl(); const done = new Set<object>()
    const g = f.gl as unknown as Record<string, unknown>
    g.getExtension = (n: string) => (n === 'KHR_parallel_shader_compile' ? { COMPLETION_STATUS_KHR: 99 } : n === 'WEBGL_lose_context' ? { loseContext: () => { f.calls.lose++ } } : null)
    g.getProgramParameter = (p: object, k: number) => (k === 99 ? done.has(p) : true)
    const made: object[] = []; const cp = f.gl.createProgram; g.createProgram = () => { const p = cp(); made.push(p); return p }
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(((id: string) => (id === 'webgl2' ? f.gl : id === '2d' ? { putImageData() {} } : null)) as never)
    vi.stubGlobal('ImageData', class { data: unknown; width: number; height: number; constructor(d: unknown, w: number, h: number) { this.data = d; this.width = w; this.height = h } })
    const r = new ExprPictureRenderer()
    for (let i = 0; i < 100; i++) {
      r.draw(ctx2d, [layer(`u * ${i + 1}.0`)], 0, 0.016, 320, 180, 1)
      if (i % 3 === 0) { for (const p of made) done.add(p); r.draw(ctx2d, [layer(`u * ${i + 1}.0`)], 0, 0.016, 320, 180, 1) } // 셋에 하나는 끝까지 만들어 씀
      expect(f.live.programs.size).toBeLessThanOrEqual(32)
      expect(f.live.shaders.size).toBeLessThanOrEqual(2) // 만드는 중은 그린 식 하나뿐(나머지는 회수)
    }
    // 여러 층(여러 식)을 한 바퀴에 — 만드는 중 여럿이 한꺼번에 끝나도 상한
    const many = Array.from({ length: 40 }, (_, k) => layer(`v * ${k + 1}.0`))
    r.draw(ctx2d, many, 0, 0.016, 320, 180, 1); for (const p of made) done.add(p); r.draw(ctx2d, many, 0, 0.016, 320, 180, 1)
    expect(f.live.programs.size).toBeLessThanOrEqual(32)
    r.dispose(); exprGlPool.drain()
    expect(f.live.programs.size).toBe(0); expect(f.live.shaders.size).toBe(0)
  })
})

describe('Codex 3차 — 상한을 넘는 층 · 그릴 수 없는 식의 기억', () => {
  const parallelGl = () => {
    const f = fakeGl(); const done = new Set<object>(); let used = 0
    const g = f.gl as unknown as Record<string, unknown>
    g.getExtension = (n: string) => (n === 'KHR_parallel_shader_compile' ? { COMPLETION_STATUS_KHR: 99 } : n === 'WEBGL_lose_context' ? { loseContext: () => { f.calls.lose++ } } : null)
    g.getProgramParameter = (p: object, k: number) => (k === 99 ? done.has(p) : true)
    const cp = f.gl.createProgram; g.createProgram = () => { const p = cp(); return p }
    g.useProgram = () => { used++ }
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(((id: string) => (id === 'webgl2' ? f.gl : id === '2d' ? { putImageData() {} } : null)) as never)
    vi.stubGlobal('ImageData', class { data: unknown; width: number; height: number; constructor(d: unknown, w: number, h: number) { this.data = d; this.width = w; this.height = h } })
    return { f, finish: () => { for (const p of f.live.programs) done.add(p) }, used: () => used }
  }
  it('서로 다른 식 40층을 매 바퀴 같은 순서로(병렬 컴파일 길): 이번 바퀴에 쓰는 만드는 중은 안 지움 → 결국 상한(32) 층은 GPU로 그림 · 넘친 8층은 CPU로 그리고 그렇다고 알림 · 자원은 상한 안', () => {
    const { f, finish, used } = parallelGl()
    const r = new ExprPictureRenderer()
    const many = Array.from({ length: 40 }, (_, k) => layer(`v * ${k + 1}.0`))
    for (let round = 0; round < 4; round++) { r.draw(ctx2d, many, 0, 0.016, 320, 180, 1); finish(); expect(f.live.programs.size).toBeLessThanOrEqual(32) }
    const before = used(); r.draw(ctx2d, many, 0, 0.016, 320, 180, 1)
    expect(used() - before, '상한 안의 32층은 GPU로 그림(영영 만드는 중에 머물지 않음)').toBe(32)
    expect(r.note).toContain('CPU')
    expect(f.live.programs.size).toBe(32); expect(f.live.shaders.size).toBe(0)
    r.dispose(); exprGlPool.drain(); expect(f.live.programs.size).toBe(0)
  })
  it('같은 바퀴 순서가 그대로여도 기다림 길(확장 없음)에서 40층 → 32층 GPU · 매 바퀴 다시 컴파일하지 않음', () => {
    const f = fakeGl(); let used = 0
    ;(f.gl as unknown as Record<string, unknown>).useProgram = () => { used++ }
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(((id: string) => (id === 'webgl2' ? f.gl : id === '2d' ? { putImageData() {} } : null)) as never)
    vi.stubGlobal('ImageData', class { data: unknown; width: number; height: number; constructor(d: unknown, w: number, h: number) { this.data = d; this.width = w; this.height = h } })
    const r = new ExprPictureRenderer(), many = Array.from({ length: 40 }, (_, k) => layer(`v * ${k + 1}.0`))
    r.draw(ctx2d, many, 0, 0.016, 320, 180, 1); const made = r.counters.created
    for (let i = 0; i < 3; i++) r.draw(ctx2d, many, 0, 0.016, 320, 180, 1)
    expect(r.counters.created, '다시 컴파일 안 함').toBe(made); expect(used).toBe(32 * 4)
    expect(f.live.programs.size).toBeLessThanOrEqual(32)
  })
  it('Codex 4차: 그릴 수 없는 식 하나 + 유효한 식 40개를 한 바퀴에 → 그 식의 이유와 \'N층은 CPU로\' 안내가 둘 다 보임', () => {
    const { finish } = parallelGl()
    const r = new ExprPictureRenderer()
    const ls = [layer('prev(u) + 1.0'), ...Array.from({ length: 40 }, (_, k) => layer(`v * ${k + 1}.0`))]
    for (let i = 0; i < 3; i++) { r.draw(ctx2d, ls, 0, 0.016, 320, 180, 1); finish() }
    r.draw(ctx2d, ls, 0, 0.016, 320, 180, 1)
    expect(r.note).toMatch(/9층은 CPU로/) // 32 = null 기억 1 + GPU 31 → 유효한 40 중 9층 CPU
    expect(r.note).toMatch(/식을 읽을 수 없어요/) // 그 식의 이유도 그대로
  })
  it('그릴 수 없는 식(prev)을 서로 다르게 100개 → 기억(null)도 상한 안', () => {
    const { f } = parallelGl()
    const r = new ExprPictureRenderer()
    for (let i = 0; i < 100; i++) r.draw(ctx2d, [layer(`prev(u) + ${i}.0`)], 0, 0.016, 320, 180, 1)
    expect((r as unknown as { programs: Map<string, unknown> }).programs.size).toBeLessThanOrEqual(32)
    expect(f.live.programs.size).toBe(0)
  })
})

describe('보기 전환 멈춤 3단계(11-26 프로파일: gpuLayer의 canvas.width/height 다시 잡기 ≈ 9.5 s) — 크기가 바뀔 때마다 그림판을 다시 잡지 않음', () => {
  it('결과 칸 크기가 한 픽셀씩 100번 바뀌어도 WebGL 그림판은 몇 번만 다시 잡음 · 그린 칸(뷰포트)과 옮겨 그리는 칸은 매번 그 크기 그대로(그림 같음)', () => {
    const f = fakeGl(); const vps: number[][] = []
    ;(f.gl as unknown as Record<string, unknown>).viewport = (...a: number[]) => { vps.push(a) }
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(((id: string) => (id === 'webgl2' ? f.gl : null)) as never)
    const copies: number[][] = []
    const ctx = { save() {}, restore() {}, drawImage(_s: unknown, ...a: number[]) { copies.push(a) }, imageSmoothingEnabled: true } as unknown as CanvasRenderingContext2D
    const r = new ExprPictureRenderer()
    for (let i = 0; i < 100; i++) {
      const w = 300 + i, h = 200 + (i % 7)
      r.draw(ctx, [layer('u')], 0, 0.016, w, h, 1)
      expect(vps.at(-1)).toEqual([0, 0, w, h])
      const c = copies.at(-1)!, H = (r as unknown as { canvas: HTMLCanvasElement }).canvas.height
      expect(c).toEqual([0, H - h, w, h, 0, 0, w, h]) // 그림판 아래쪽 w×h(GL은 아래에서 위) → 칸 전체
    }
    expect(r.resizes, '그림판 다시 잡기').toBeLessThanOrEqual(3)
  })
})

describe('Codex 5차 — 64 단위로 올린 뒤에도 그림판 넓이 상한', () => {
  it('아주 납작한 칸(높이 1 · 폭 큼)과 넓은 칸이 번갈아 와도: 그림판 넓이 ≤ 상한 두 배 · 그린 칸은 그 크기 그대로', () => {
    const f = fakeGl()
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(((id: string) => (id === 'webgl2' ? f.gl : null)) as never)
    const ctx = { save() {}, restore() {}, drawImage() {}, imageSmoothingEnabled: true } as unknown as CanvasRenderingContext2D
    const r = new ExprPictureRenderer(), cv = () => (r as unknown as { canvas: HTMLCanvasElement }).canvas
    const MAX2 = 480 * 270 * 2
    for (const [w, h] of [[100000, 1], [480, 270], [1, 100000], [60000, 2], [300, 200], [129000, 1]] as const) {
      r.draw(ctx, [layer('u')], 0, 0.016, w, h, 1)
      expect(cv().width * cv().height, `${w}×${h}`).toBeLessThanOrEqual(MAX2)
      expect(cv().width).toBeGreaterThanOrEqual((r as unknown as { area: { w: number } }).area.w); expect(cv().height).toBeGreaterThanOrEqual((r as unknown as { area: { h: number } }).area.h)
    }
  })
})
