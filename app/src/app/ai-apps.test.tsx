/** PICK-APPS-01 — 쓸 프로그램 고르기(진짜 AppsPick·AppsAsk·precheckApps · 가짜 데스크톱 다리) */
import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { aiApps, appsField, AppsAsk, AppsPick, precheckApps } from './ai-apps.tsx'
import { aiBuild } from './ai-build-progress.ts'

const run = () => aiBuild.set({ status: 'running', ai: 'Claude', attempt: 1, phase: 'scene', startedAt: Date.now(), request: 'x', stopping: false })
afterEach(() => { aiApps.reset(); aiBuild.close() })

describe('PICK-APPS-01 쓸 프로그램 고르기', () => {
  it('기본은 "Claude가 알아서"(요청에 apps를 싣지 않음) · 끄면 고른 것만 · 이 창에 기억', () => {
    render(<AppsPick />)
    expect(screen.getByRole('checkbox', { name: 'Claude가 알아서' })).toBeChecked()
    expect(screen.getByRole('checkbox', { name: 'Max' })).toBeDisabled()
    expect(appsField()).toEqual({})
    fireEvent.click(screen.getByRole('checkbox', { name: 'Claude가 알아서' }))
    fireEvent.click(screen.getByRole('checkbox', { name: 'Max' }))
    fireEvent.click(screen.getByRole('checkbox', { name: 'TouchDesigner' }))
    expect(appsField()).toEqual({ apps: ['music', 'blender', 'pd'] }) // SEQ-LINK-01: 앱 안 시퀀서도 고르는 칸(기본 켬)
    expect(JSON.parse(sessionStorage.getItem('cw.ai-apps')!)).toEqual({ auto: false, on: ['music', 'blender', 'pd'] })
    fireEvent.click(screen.getByRole('checkbox', { name: 'Renat 음악(시퀀서)' }))
    expect(appsField()).toEqual({ apps: ['blender', 'pd'] })
  })

  it('알아서면 확인하지 않음 · 고른 앱이 다 붙으면 묻지 않고 그대로', async () => {
    const aiAppsCheck = vi.fn(async () => ({ status: 'checked', apps: { blender: { ok: true, why: '' }, td: { ok: true, why: '' } } }))
    expect(await precheckApps({ aiAppsCheck })).toEqual({})
    expect(aiAppsCheck).not.toHaveBeenCalled()
    aiApps.setAuto(false); aiApps.toggle('pd'); aiApps.toggle('max'); run()
    expect(await precheckApps({ aiAppsCheck })).toEqual({ apps: ['music', 'blender', 'td'] })
    expect(aiAppsCheck).toHaveBeenCalledWith(['blender', 'td']) // SEQ-LINK-01: 앱 안 시퀀서는 확인하지 않음
  })

  it('고른 Max가 안 붙으면 긴 부름 전에 카드에서 이유와 함께 묻고 → "빼고 계속"이면 Max만 빼고 · "멈추기"면 null', async () => {
    const aiAppsCheck = vi.fn(async () => ({ status: 'checked', apps: { blender: { ok: true, why: '' }, max: { ok: false, why: 'Max가 이어져 있지 않아요' } } }))
    aiApps.setAuto(false); aiApps.toggle('td'); aiApps.toggle('pd'); run()
    render(<AppsAsk />)
    let p = precheckApps({ aiAppsCheck })
    await act(async () => { await Promise.resolve() })
    expect(screen.getByTestId('ai-apps-ask')).toHaveTextContent('Max: Max가 이어져 있지 않아요')
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: '빼고 계속' })) })
    expect(await p).toEqual({ apps: ['music', 'blender'] })
    expect(screen.queryByTestId('ai-apps-ask')).toBeNull()
    p = precheckApps({ aiAppsCheck })
    await act(async () => { await Promise.resolve() })
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: '멈추기' })) })
    expect(await p).toBeNull()
  })

  it('묻는 동안 짓기 카드의 멈추기를 눌러도 null(기다리지 않음)', async () => {
    aiApps.setAuto(false); run()
    const p = precheckApps({ aiAppsCheck: async () => ({ status: 'checked', apps: { td: { ok: false, why: '안 붙음' } } }) })
    await act(async () => { await Promise.resolve() })
    expect(aiApps.pending()).not.toBeNull()
    act(() => aiBuild.stop())
    expect(await p).toBeNull()
    expect(aiApps.pending()).toBeNull()
  })
})
