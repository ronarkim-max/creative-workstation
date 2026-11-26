/**
 * 보기 전환 멈춤 4단계(11-26 프로파일: 3D 화면을 만들 때마다 `canOffscreen`이 OffscreenCanvas WebGL2 문맥을 새로 만들어 됨을 봄 ≈ 350 샘플 —
 * 문맥 만들기는 GPU 프로세스와 동기로 맞추고, 그 문맥은 버리지도 않음) → 한 번만 재고 기억 · 예외로 못 재면 다음에 다시(Codex 5차). 등급: unit(가짜 OffscreenCanvas·Worker).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const proto = HTMLCanvasElement.prototype as unknown as Record<string, unknown>
let had: PropertyDescriptor | undefined
beforeEach(() => {
  vi.resetModules() // 모듈의 기억(probed)을 시험마다 새로
  had = Object.getOwnPropertyDescriptor(proto, 'transferControlToOffscreen')
  Object.defineProperty(proto, 'transferControlToOffscreen', { configurable: true, value: () => ({}) })
  vi.stubGlobal('Worker', class { constructor() { throw new Error('시험: 일꾼 없음') } })
})
afterEach(() => { // 단언이 실패해도 원래대로
  if (had) Object.defineProperty(proto, 'transferControlToOffscreen', had); else delete proto.transferControlToOffscreen
  vi.unstubAllGlobals(); vi.restoreAllMocks()
})
describe('canOffscreen — 한 번만 잼', () => {
  it('3D 화면을 10번 만들어도(보기 전환) OffscreenCanvas WebGL2 문맥은 한 번만 만들어 봄', async () => {
    let made = 0
    vi.stubGlobal('OffscreenCanvas', class { getContext(id: string) { if (id === 'webgl2') { made++; return {} } return null } })
    const { createRemoteRenderer } = await import('./blend-gl-remote.ts')
    for (let i = 0; i < 10; i++) expect(createRemoteRenderer(document.createElement('canvas'), () => {})).toBeNull()
    expect(made).toBe(1)
  })
  it('처음 재기가 예외로 실패하면 기억하지 않고 다음에 다시 잼 · 그 뒤 됨을 기억', async () => {
    let tries = 0
    vi.stubGlobal('OffscreenCanvas', class { getContext(id: string) { if (id !== 'webgl2') return null; tries++; if (tries === 1) throw new Error('시험: 잠깐 실패'); return {} } })
    const { createRemoteRenderer } = await import('./blend-gl-remote.ts')
    for (let i = 0; i < 5; i++) createRemoteRenderer(document.createElement('canvas'), () => {})
    expect(tries).toBe(2)
  })
})
