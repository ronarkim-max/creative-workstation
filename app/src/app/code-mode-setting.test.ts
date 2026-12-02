// D5(FC-10 · 12-02 승인 과제별 라우터): AI 길 한 줄 Auto(기본) / Direct / Code Mode · 예전 끔 기억 = Direct · 이 컴퓨터에 기억 · 데스크톱에 보냄 · AI 카드 '다음 부름 한 번' 전환.
// 등급: unit(가짜 creativeConnections.codeModeSet — 데스크톱 쪽은 desktop/cm-setting.test.cjs·cm-task-route.test.cjs가 진짜 createAiMcp로).
import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderHook, act, waitFor } from '@testing-library/react'

const KEY = 'cw.codeMode.v1'
afterEach(() => { localStorage.removeItem(KEY); delete (window as { creativeConnections?: unknown }).creativeConnections; vi.resetModules() })
type Sent = { on: boolean; mode?: string; next?: unknown }
const fakeDesk = (env: 'off' | 'hybrid-read' | 'hybrid-write' = 'off') => {
  const sent: Sent[] = []
  ;(window as unknown as { creativeConnections: unknown }).creativeConnections = {
    codeModeSet: async (on: boolean, mode?: string, next?: { mode: string } | null) => { sent.push({ on, mode, ...(next !== undefined ? { next } : {}) }); const h = on || env !== 'off'; return { on, mode, next: next ? next.mode : null, env, effective: { hybrid: h, write: on || env === 'hybrid-write' } } },
  }
  return sent
}

describe('D5 AI 길 한 줄(Auto·Direct·Code Mode)', () => {
  it('기본 Auto · 앱 시작 때 데스크톱에 보냄 · 누를 때마다 Auto → Direct → Code Mode → Auto · 기억', async () => {
    const sent = fakeDesk()
    const m = await import('./code-mode-setting.ts')
    expect(m.codeModeSetting.mode()).toBe('auto')
    const { result } = renderHook(() => m.useCodeModeCommand(null))
    expect(result.current.group).toBe('설정')
    await waitFor(() => expect(result.current.label).toBe('AI 길: Auto(과제마다 고름) — 다음 AI 부름: 과제마다 Direct 또는 Code Mode(쓰기 후보까지) · 누르면 Direct(직접 도구만)'))
    expect(sent).toEqual([{ on: true, mode: 'auto' }])
    act(() => result.current.run())
    await waitFor(() => expect(result.current.label).toBe('AI 길: Direct(직접 도구만) — 다음 AI 부름: 직접 도구만 · 누르면 Code Mode(cm_* 도구만)'))
    expect(sent.at(-1)).toEqual({ on: false, mode: 'direct' }); expect(JSON.parse(localStorage.getItem(KEY)!)).toEqual({ on: false, mode: 'direct' })
    act(() => result.current.run())
    await waitFor(() => expect(result.current.label).toMatch(/^AI 길: Code Mode\(cm_\* 도구만\) — /))
    act(() => result.current.run())
    await waitFor(() => expect(result.current.label).toMatch(/^AI 길: Auto/))
  })
  it('예전에 끔으로 기억했으면 Direct(사람이 고른 것을 덮지 않음) · 예전 켬은 Auto', async () => {
    localStorage.setItem(KEY, JSON.stringify({ on: false }))
    let sent = fakeDesk()
    let m = await import('./code-mode-setting.ts')
    expect(m.codeModeSetting.mode()).toBe('direct')
    renderHook(() => m.useCodeModeCommand(null))
    await waitFor(() => expect(sent).toEqual([{ on: false, mode: 'direct' }]))
    vi.resetModules(); localStorage.setItem(KEY, JSON.stringify({ on: true }))
    sent = fakeDesk(); m = await import('./code-mode-setting.ts')
    expect(m.codeModeSetting.mode()).toBe('auto')
  })
  it('AI 카드 전환 = 다음 부름 한 번(next) · 설정·기억은 그대로 · 줄 글에 보임', async () => {
    const sent = fakeDesk()
    const m = await import('./code-mode-setting.ts')
    await m.codeModeSetting.once('code-mode', 'sess_1', 'direct')
    expect(sent.at(-1)).toEqual({ on: true, mode: 'auto', next: { mode: 'code-mode', from: 'sess_1', fromRoute: 'direct' } })
    expect(m.codeModeText()).toMatch(/다음 부름 한 번은 Code Mode/)
    expect(localStorage.getItem(KEY)).toBeNull()
  })
  it('환경변수는 Code Mode를 쓸 수 있게 할 뿐 길은 설정이 정함 · 데스크톱이 없으면 기억만 한다고 말함', async () => {
    localStorage.setItem(KEY, JSON.stringify({ on: false }))
    fakeDesk('hybrid-read')
    let m = await import('./code-mode-setting.ts')
    await m.codeModeSetting.sync()
    expect(m.codeModeText()).toBe('AI 길: Direct(직접 도구만) — 다음 AI 부름: 직접 도구만 · 환경변수로 Code Mode 켜짐(읽기 — 길은 이 설정이 정함) · 누르면 Code Mode(cm_* 도구만)')
    delete (window as { creativeConnections?: unknown }).creativeConnections; vi.resetModules()
    m = await import('./code-mode-setting.ts')
    await m.codeModeSetting.sync()
    expect(m.codeModeText()).toMatch(/데스크톱 앱이 아니에요\(기억만 함\)/)
  })
})
