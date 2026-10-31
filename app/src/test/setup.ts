import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

afterEach(() => {
  cleanup()
})

// jsdom에는 ResizeObserver가 없다. React Flow가 크기 관찰에 사용하므로 최소 stub을 둔다.
// 실제 레이아웃/렌더 검증은 jsdom이 아니라 Playwright(E2E)에서 수행한다.
class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}
globalThis.ResizeObserver ??= ResizeObserverStub as unknown as typeof ResizeObserver
