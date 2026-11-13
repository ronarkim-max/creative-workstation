import { act, render } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Toast } from './notice-toast.tsx'

afterEach(() => { vi.useRealTimers() })

describe('TOAST-STUCK: 알림은 부모가 자주 다시 그려도 제때 닫힌다', () => {
  it('부모가 0.2초마다 새 onDone으로 다시 그려도 2.6초 뒤 닫힘(real-app: TD 그림이 올 때마다 시계가 처음부터라 영영 안 닫혔음)', () => {
    vi.useFakeTimers()
    let rerender = () => {}
    function Parent() {
      const [open, setOpen] = useState(true)
      const [, setTick] = useState(0)
      rerender = () => setTick((n) => n + 1)
      return open ? <Toast text="지웠어요" onDone={() => setOpen(false)} /> : <p>닫힘</p>
    }
    const view = render(<Parent />)
    for (let i = 0; i < 12; i++) act(() => { rerender(); vi.advanceTimersByTime(200) })
    act(() => { vi.advanceTimersByTime(300) })
    expect(view.queryByRole('status')).toBeNull()
    expect(view.getByText('닫힘')).toBeTruthy()
  })
})
