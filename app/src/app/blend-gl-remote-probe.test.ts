/**
 * 보기 전환 멈춤 4단계(11-26 프로파일: 3D 화면을 만들 때마다 `canOffscreen`이 OffscreenCanvas WebGL2 문맥을 새로 만들어 됨을 봄 ≈ 350 샘플 —
 * 문맥 만들기는 GPU 프로세스와 동기로 맞추고, 그 문맥은 버리지도 않음) → 한 번만 재고 기억. 등급: unit(가짜 OffscreenCanvas·Worker).
 */
import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); vi.resetModules() })
describe('canOffscreen — 한 번만 잼', () => {
  it('3D 화면을 10번 만들어도(보기 전환) OffscreenCanvas WebGL2 문맥은 한 번만 만들어 봄', async () => {
    let made = 0
    vi.stubGlobal('OffscreenCanvas', class { getContext(id: string) { if (id === 'webgl2') { made++; return {} } return null } })
    vi.stubGlobal('Worker', class { constructor() { throw new Error('시험: 일꾼 없음') } })
    Object.defineProperty(HTMLCanvasElement.prototype, 'transferControlToOffscreen', { configurable: true, value: () => ({}) })
    const { createRemoteRenderer } = await import('./blend-gl-remote.ts')
    for (let i = 0; i < 10; i++) expect(createRemoteRenderer(document.createElement('canvas'), () => {})).toBeNull()
    expect(made).toBe(1)
    delete (HTMLCanvasElement.prototype as unknown as Record<string, unknown>).transferControlToOffscreen
  })
})
