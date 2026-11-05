// E4-RESULT-Q 2안 "몰입"의 시간 규칙을 브라우저 없이(가짜 타이머) 확인 — 화면 시험(views.spec 몰입)은 실제 CSS·배치와 함께 그대로 둔다.
import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useAutoHide } from './auto-hide.ts'

describe('useAutoHide (결과 화면 도구 숨기기)', () => {
  beforeEach(() => { vi.useFakeTimers() })
  afterEach(() => { vi.useRealTimers(); document.body.innerHTML = '' })

  it('입력이 없으면 delay 뒤 숨고, 움직이면 바로 다시 보이며 그 뒤 delay만큼 다시 기다린다', () => {
    const { result } = renderHook(() => useAutoHide(true, false, 2000))
    expect(result.current).toBe(true)
    act(() => { vi.advanceTimersByTime(1999) })
    expect(result.current).toBe(true)
    act(() => { vi.advanceTimersByTime(2) })
    expect(result.current).toBe(false)
    act(() => { window.dispatchEvent(new Event('pointermove')) })
    expect(result.current).toBe(true)
    act(() => { vi.advanceTimersByTime(1990) })
    expect(result.current).toBe(true)
    act(() => { vi.advanceTimersByTime(20) })
    expect(result.current).toBe(false)
  })

  it('키·휠·누르기·초점 이동도 다시 보이게 한다', () => {
    const { result } = renderHook(() => useAutoHide(true, false, 2000))
    for (const e of ['keydown', 'wheel', 'pointerdown', 'focusin']) {
      act(() => { vi.advanceTimersByTime(2100) })
      expect(result.current).toBe(false)
      act(() => { window.dispatchEvent(new Event(e)) })
      expect(result.current, e).toBe(true)
    }
  })

  it('글자를 입력 중이면 시간이 지나도 숨지 않고, 입력을 끝내면 그다음 delay에 숨는다', () => {
    const input = document.createElement('input')
    document.body.append(input)
    const { result } = renderHook(() => useAutoHide(true, false, 2000))
    act(() => { input.focus() })
    act(() => { vi.advanceTimersByTime(2600 * 3) })
    expect(result.current).toBe(true)
    act(() => { input.blur() })
    act(() => { vi.advanceTimersByTime(2100) })
    expect(result.current).toBe(false)
  })

  it('hold(열린 창·선택 등)이거나 꺼져 있으면(구조 화면·도구 계속 보이기) 늘 보인다', () => {
    const held = renderHook(() => useAutoHide(true, true, 2000))
    const off = renderHook(() => useAutoHide(false, false, 2000))
    act(() => { vi.advanceTimersByTime(10_000) })
    expect(held.result.current).toBe(true)
    expect(off.result.current).toBe(true)
  })
})
