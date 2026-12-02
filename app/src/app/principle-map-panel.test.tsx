/** PRINCIPLE-MAP-01 화면(jsdom): 원리 지도가 역할·조각·바깥 것을 보이고, 조각만 따로 돌려 보기와 식 내보내기(.maxpat — 새 파일)가 실제 함수로 돎 */
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { renatCases } from '../loop/principle-cases.fixture.ts'
import { mapOfProject } from '../loop/principle-map.ts'
import { PrincipleMapPanel } from './principle-map-panel.tsx'

/** 사람처럼 펼침(요약 줄을 누른 것과 같음 — toggle 사건). FX-17: 닫힌 지도는 요약 줄만 그림 */
const unfold = (root: HTMLDetailsElement) => act(() => { root.open = true; root.dispatchEvent(new Event('toggle')) })

describe('원리 지도 패널', () => {
  it('역할 줄 · 제한 조각 따로 돌려 보기 · 이어 붙인 식을 .maxpat 새 파일로', async () => {
    const p = renatCases().find((c) => c.name === 'renat-fence')!.project
    const made: Blob[] = []
    Object.assign(URL, { createObjectURL: vi.fn((b: Blob) => { made.push(b); return 'blob:x' }), revokeObjectURL: vi.fn() })
    const { container } = render(<PrincipleMapPanel map={mapOfProject(p)} project={p} />)
    const root = container.querySelector('details')!; unfold(root)
    expect(root.getAttribute('data-verdict')).toBe('standalone')
    expect(container.querySelector('tr[data-role="time"]')!.textContent).toContain('식 sin(t * 2)')
    const limit = container.querySelector('li[data-piece="limit"]') as HTMLElement
    fireEvent.click(within(limit).getByRole('button', { name: '이 조각만 따로 돌려 보기' }))
    expect(within(limit).getByRole('status').textContent).toMatch(/따로 돌림 — 노드 2 · 잘린 입력 1/)
    const exp = container.querySelector('li[data-export="soft"]') as HTMLElement
    expect(exp.textContent).toContain('tanh((clamp(x * 3, 0.2, 0.8)))'); expect(exp.querySelector('li[data-target="touchdesigner"]')!.getAttribute('data-ok')).toBe('false')
    fireEvent.click(within(exp).getByRole('button', { name: '.maxpat 내려받기' }))
    expect(made.length).toBe(1); expect(await made[0]!.text()).toContain('expr tanh(min(max(($f1 * 3.), 0.2), 0.8))')
    expect(screen.getAllByText(/독립 실행 가능/).length).toBeGreaterThan(0)
  })
  it('바깥 것에 기대는 작품: 독립 실행 불가와 무엇이 필요한지', () => {
    const p = renatCases().find((c) => c.name === 'renat-outside')!.project
    const { container } = render(<PrincipleMapPanel map={mapOfProject(p)} project={p} />)
    expect(container.querySelector('details')!.getAttribute('data-verdict')).toBe('not-standalone')
    expect(container.querySelectorAll('li[data-need]').length, '닫혀 있으면 요약 줄만').toBe(0)
    unfold(container.querySelector('details')!)
    expect([...container.querySelectorAll('li[data-need="runtime"]')].map((x) => x.textContent).join('|')).toMatch(/TouchDesigner.*MIDI 장치|MIDI 장치.*TouchDesigner/)
  })
})
