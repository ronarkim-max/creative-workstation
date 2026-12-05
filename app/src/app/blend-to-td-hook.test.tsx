/**
 * Codex 4차 — getRev 회귀 시험(화면 쪽): 다른 화면 갱신이 없는 채로, 이미 'sent'인 그림을 새 세대로 다시 보낼 때
 * 그 답을 붙잡아 두면 화면은 'waiting'(fresh 아님) · 같은 'sent' 답만 풀면 화면이 '보냄'(fresh)으로 바뀌어야 함.
 * 등급: unit(React 구독 — 진짜 useToTdStatus · 가짜 보내기). 상태 글만 구독하던 옛 길이면 sent → sent에 다시 그려지지 않아 실패.
 */
import { act, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { EmbeddedToTd, useToTdStatus } from './blend-to-td.ts'

const pic = (url: string) => ({ width: 32, height: 18, rgba: new Uint8Array(32 * 18 * 4).fill(url.length) })

describe('useToTdStatus — 같은 sent라도 다른 세대 것이 되면 화면이 다시 셈', () => {
  it('세대 1 sent → 세대 2로 다시 보냄(답 붙잡음) = waiting · 같은 sent 답만 풀면 = sent', async () => {
    let hold: ((s: { status: string }) => void) | null = null, first = true
    const t = new EmbeddedToTd(() => (first ? (first = false, Promise.resolve({ status: 'sent' })) : new Promise((ok) => { hold = ok })), async (u) => pic(u))
    let gen = 1, renders = 0
    function Note() { renders++; const s = useToTdStatus(t); return <span data-testid="n">{s === 'sent' && t.statusFor('data:a', gen) ? 'sent' : 'waiting'}</span> }
    const view = render(<Note />)
    await act(async () => { await t.offer('data:a', true, 1) })
    expect(screen.getByTestId('n').textContent).toBe('sent')
    // 새 연결(세대 2): 화면은 세대가 바뀌어 다시 그려짐(앱에선 tdLink 구독) → 아직 그 세대 답 없음 = waiting
    gen = 2; view.rerender(<Note />)
    let p!: Promise<void>
    await act(async () => { p = t.offer('data:a', true, 2); await Promise.resolve(); await Promise.resolve() })
    expect(hold, '답을 붙잡아 둠').not.toBeNull()
    expect(screen.getByTestId('n').textContent).toBe('waiting')
    const before = renders
    await act(async () => { hold!({ status: 'sent' }); await p }) // 다른 화면 갱신 없이 같은 'sent' 답만
    expect(t.get()).toBe('sent')
    expect(renders, '같은 sent 답에도 다시 그림').toBeGreaterThan(before)
    expect(screen.getByTestId('n').textContent).toBe('sent')
  })
})
