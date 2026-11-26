// CM-08 설정 한 줄(사용자 11-26 13:3x "재벤치 뒤 결정" — 그동안 켜기 한 줄, 기본 끔): 기본 끔 · 이 컴퓨터에 기억 · 데스크톱에 보냄 · 줄 글이 다음 부름의 실제 모드.
// 등급: unit(가짜 creativeConnections.codeModeSet — 데스크톱 쪽은 desktop/cm-setting.test.cjs가 진짜 createAiMcp로).
import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderHook, act, waitFor } from '@testing-library/react'

const KEY = 'cw.codeMode.v1'
afterEach(() => { localStorage.removeItem(KEY); delete (window as { creativeConnections?: unknown }).creativeConnections; vi.resetModules() })
const fakeDesk = (env: 'off' | 'hybrid-read' | 'hybrid-write' = 'off') => {
  const sent: boolean[] = []
  ;(window as unknown as { creativeConnections: unknown }).creativeConnections = { codeModeSet: async (on: boolean) => { sent.push(on); const h = on || env !== 'off'; return { on, env, effective: { hybrid: h, write: on || env === 'hybrid-write' } } } }
  return sent
}

describe('CM-08 코드 모드(하이브리드) 설정 한 줄', () => {
  it('기본 끔 · 앱 시작 때 끔을 데스크톱에 보냄 · 누르면 켬(보냄·기억) · 줄 글 = 다음 부름 모드 · 다시 누르면 끔', async () => {
    const sent = fakeDesk()
    const m = await import('./code-mode-setting.ts')
    expect(m.codeModeSetting.get()).toBe(false)
    const { result } = renderHook(() => m.useCodeModeCommand(null))
    expect(result.current.group).toBe('설정')
    await waitFor(() => expect(result.current.label).toMatch(/^코드 모드\(하이브리드\) 꺼짐 — 다음 AI 부름: 예전 길\(직접 도구만\) · 누르면 켜기$/))
    expect(sent).toEqual([false])
    act(() => result.current.run())
    await waitFor(() => expect(result.current.label).toMatch(/^코드 모드\(하이브리드\) 켜짐 — 다음 AI 부름: 하이브리드\(쓰기 후보까지\) · 누르면 끄기$/))
    expect(sent).toEqual([false, true]); expect(JSON.parse(localStorage.getItem(KEY)!)).toEqual({ on: true })
    act(() => result.current.run())
    await waitFor(() => expect(result.current.label).toMatch(/꺼짐/))
    expect(sent.at(-1)).toBe(false); expect(JSON.parse(localStorage.getItem(KEY)!)).toEqual({ on: false })
  })
  it('기억한 켬을 다음 실행에 읽고 데스크톱에 다시 보냄', async () => {
    localStorage.setItem(KEY, JSON.stringify({ on: true }))
    const sent = fakeDesk()
    const m = await import('./code-mode-setting.ts')
    expect(m.codeModeSetting.get()).toBe(true)
    renderHook(() => m.useCodeModeCommand(null))
    await waitFor(() => expect(sent).toEqual([true]))
  })
  it('환경변수로 켜져 있으면 그렇다고 말함(설정으로 못 끔) · 데스크톱이 없으면 기억만 한다고 말함', async () => {
    fakeDesk('hybrid-read')
    let m = await import('./code-mode-setting.ts')
    await m.codeModeSetting.sync()
    expect(m.codeModeText()).toBe('코드 모드(하이브리드) 꺼짐 — 다음 AI 부름: 하이브리드(읽기만) · 환경변수로 켜짐(읽기 — 설정으로 못 끔) · 누르면 켜기')
    delete (window as { creativeConnections?: unknown }).creativeConnections; vi.resetModules()
    m = await import('./code-mode-setting.ts')
    await m.codeModeSetting.sync()
    expect(m.codeModeText()).toMatch(/데스크톱 앱이 아니에요\(기억만 함\)/)
  })
})
