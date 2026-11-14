/**
 * CW-309(자원 수명) — 식 그림의 GPU 프로그램. 등급: unit(가짜 WebGL2 — 만들고 지우는 호출을 세는 장부. 진짜 GPU 메모리는 재지 않음).
 * 확인하는 뜻: 식을 50번 고쳐도 살아 있는 프로그램 수가 상한을 넘지 않고(옛 것은 GPU에서 **실제로 지우라고** 부름), 셰이더 물체는 연결 뒤 바로 지워지며, 치우면(dispose) 남는 것이 없다.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ExprPictureRenderer } from './expr-picture-render.ts'
import type { PictureLayer } from '../loop/expr-picture.ts'

function fakeGl() {
  const live = { programs: new Set<object>(), shaders: new Set<object>() }, calls = { deleteProgram: 0, deleteShader: 0, draw: 0 }
  const gl = {
    VERTEX_SHADER: 1, FRAGMENT_SHADER: 2, COMPILE_STATUS: 3, LINK_STATUS: 4, TRIANGLES: 5,
    isContextLost: () => false,
    createShader: () => { const s = {}; live.shaders.add(s); return s }, shaderSource: () => {}, compileShader: () => {}, getShaderParameter: () => true, getShaderInfoLog: () => '',
    deleteShader: (s: object) => { calls.deleteShader++; live.shaders.delete(s) },
    createProgram: () => { const p = {}; live.programs.add(p); return p }, attachShader: () => {}, linkProgram: () => {}, getProgramParameter: () => true, getProgramInfoLog: () => '',
    deleteProgram: (p: object) => { calls.deleteProgram++; live.programs.delete(p) },
    getUniformLocation: () => ({}), viewport: () => {}, useProgram: () => {}, uniform3f: () => {}, uniform2f: () => {}, drawArrays: () => { calls.draw++ },
    getExtension: () => null,
  }
  return { gl, live, calls }
}
const layer = (source: string): PictureLayer => ({ id: 'n', label: '식 그림', source, x: 0 } as PictureLayer)
const ctx2d = { save() {}, restore() {}, drawImage() {}, imageSmoothingEnabled: true } as unknown as CanvasRenderingContext2D

afterEach(() => vi.restoreAllMocks())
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
    expect(f.live.programs.size).toBe(0); expect(r.counters.created).toBe(r.counters.released)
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
    q.dispose()
    expect(q.counters).toMatchObject({ created: 1, released: 0, unconfirmed: 1 })
  })
})
