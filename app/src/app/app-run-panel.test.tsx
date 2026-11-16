/** APP-RUN-01 — 외부 앱 뒤에서 켜 두기 단추(진짜 AppRunPanel · 가짜 데스크톱 다리) */
import { act, fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AppRunPanel } from './app-run-panel.tsx'
import { appRunStore } from '../loop/app-run.ts'

const appRunStart = vi.fn(async () => ({ status: 'launching', state: 'launching' })), appRunStop = vi.fn(async () => ({ status: 'stopped-watching', detail: 'Max는 그대로 켜져 있어요' }))
beforeEach(() => {
  appRunStart.mockClear(); appRunStop.mockClear(); appRunStore.set([])
  ;(window as unknown as { creativeConnections?: unknown }).creativeConnections = { appRunStart, appRunStop }
})
const st = (app: 'max' | 'blender' | 'touchdesigner', state: 'launching' | 'connected' | 'failed', detail = '') => ({ app, label: app, state, since: 1, tries: 1, lastOk: null, detail, ownLaunch: true, background: '최소화 창' })

describe('APP-RUN-01 뒤에서 켜 두기 단추', () => {
  it('켜기는 사람이 누를 때만 · 지키는 중이면 멈춤 단추(앱은 끄지 않는다는 알림)', async () => {
    render(<AppRunPanel />)
    expect(appRunStart).not.toHaveBeenCalled()
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Max 뒤에서 켜기' })) })
    expect(appRunStart).toHaveBeenCalledWith({ app: 'max' })
    act(() => { appRunStore.set([st('max', 'connected', '연결됨')]) })
    expect(screen.getByRole('status', { name: 'Max 실행 상태' })).toHaveTextContent('연결 유지')
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Max 지키기 멈춤' })) })
    expect(appRunStop).toHaveBeenCalledWith({ app: 'max' })
    expect(screen.getByText('Max는 그대로 켜져 있어요')).toBeInTheDocument()
  })
  it('안 됨(failed)이면 이유와 다시 켜기', () => {
    appRunStore.set([st('blender', 'failed', 'Blender 실행 파일을 못 찾았어요')])
    render(<AppRunPanel />)
    expect(screen.getByText(/실행 파일을 못 찾았어요/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Blender 뒤에서 켜기' })).toBeInTheDocument()
  })
  it('브라우저(다리 없음)에서는 안내만', () => {
    ;(window as unknown as { creativeConnections?: unknown }).creativeConnections = undefined
    render(<AppRunPanel />)
    expect(screen.getByText(/데스크톱 앱에서만/)).toBeInTheDocument()
  })
})
