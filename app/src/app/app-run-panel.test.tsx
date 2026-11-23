/** APP-RUN-01 — 외부 앱 뒤에서 켜 두기 단추(진짜 AppRunPanel · 가짜 데스크톱 다리) */
import { act, fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AppRunPanel } from './app-run-panel.tsx'
import { appRunStore } from '../loop/app-run.ts'
import { externalBlender } from '../loop/external-blender.ts'

const appRunStart = vi.fn(async () => ({ status: 'launching', state: 'launching' })), appRunStop = vi.fn(async () => ({ status: 'stopped-watching', detail: 'Max는 그대로 켜져 있어요' }))
beforeEach(() => {
  appRunStart.mockClear(); appRunStop.mockClear(); appRunStore.set([]); externalBlender.set(false)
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
  it('BLEND-ALL-01: 따로 설치한 Blender는 기본으로 켜기 단추가 없음(TD·Max는 그대로) — 사람이 "따로 설치한 Blender도 쓰기"를 켜면 생김', () => {
    render(<AppRunPanel />)
    expect(screen.queryByRole('button', { name: 'Blender 뒤에서 켜기' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Max 뒤에서 켜기' })).toBeInTheDocument(); expect(screen.getByRole('button', { name: 'TouchDesigner 뒤에서 켜기' })).toBeInTheDocument()
    act(() => externalBlender.set(true))
    expect(screen.getByRole('button', { name: 'Blender 뒤에서 켜기' })).toBeInTheDocument()
  })
  it('안 됨(failed)이면 이유와 다시 켜기', () => {
    externalBlender.set(true) // 따로 설치한 Blender를 켠 사람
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

describe('AUTO-OPEN-01 앱 켤 때 TD·Max도 켜기', () => {
  it('기본 켬을 보이고, 끄면 저장(다음 실행부터)', async () => {
    const appAutoSet = vi.fn(async ({ on }: { on: boolean }) => ({ status: 'saved', on }))
    ;(window as unknown as { creativeConnections?: unknown }).creativeConnections = { appRunStart, appRunStop, appAutoGet: async () => ({ on: true }), appAutoSet }
    render(<AppRunPanel />)
    const box = await screen.findByRole('checkbox', { name: '앱 켤 때 TD·Max도 켜기' })
    expect(box).toBeChecked()
    await act(async () => { fireEvent.click(box) })
    expect(appAutoSet).toHaveBeenCalledWith({ on: false })
    expect(box).not.toBeChecked()
    expect(screen.getByText('TD·Max는 직접 켤 때만')).toBeInTheDocument()
    expect(appRunStart).not.toHaveBeenCalled()
  })
})
