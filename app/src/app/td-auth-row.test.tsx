/** TD-TOKEN-01 — TD 허가 기억 한 줄(진짜 TdAuthRow · 가짜 데스크톱 다리). 값은 화면에 오지 않음 */
import { act, fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { TdAuthRow } from './td-auth-row.tsx'

const setBridge = (tdAuth: unknown) => { (window as unknown as { creativeConnections?: unknown }).creativeConnections = tdAuth ? { tdAuth } : {} }

describe('TD-TOKEN-01 TD 허가 기억', () => {
  it('기억 중이면 상태 글 + "TD 허가 지우기" → 지우고 다음엔 한 번 허가한다고 알림', async () => {
    const tdAuth = vi.fn(async ({ action }: { action: string }) => action === 'status'
      ? { status: 'ok', mode: 'saved', text: 'TD 허가를 암호화해 기억하고 있어요(다음부터 창 없이 연결)' }
      : { status: 'applied', mode: 'none', text: '기억한 TD 허가 없음 — 처음 한 번 허가하면 기억해요', detail: 'TD 허가를 지웠어요 — 다음 연결 때 한 번 다시 허가해요' })
    setBridge(tdAuth)
    await act(async () => { render(<TdAuthRow />) })
    expect(screen.getByText(/암호화해 기억/)).toBeInTheDocument()
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'TD 허가 지우기' })) })
    expect(tdAuth).toHaveBeenLastCalledWith({ action: 'forget' })
    expect(screen.getByText(/지웠어요/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'TD 허가 지우기' })).toBeNull()
  })
  it('암호화를 못 쓰는 PC면 지우기 단추 없이 "메모리만"이라고 정직하게 · 다리가 없으면 아무것도 안 그림', async () => {
    setBridge(vi.fn(async () => ({ status: 'ok', mode: 'memory', text: '이 PC에서 암호화 저장을 쓸 수 없어 TD 허가를 기억하지 못해요(앱을 켤 때마다 한 번 허가)' })))
    const { unmount } = await act(async () => render(<TdAuthRow />))
    expect(screen.getByText(/기억하지 못해요/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'TD 허가 지우기' })).toBeNull()
    unmount()
    setBridge(null)
    const { container } = render(<TdAuthRow />)
    expect(container.textContent).toBe('')
  })
})
