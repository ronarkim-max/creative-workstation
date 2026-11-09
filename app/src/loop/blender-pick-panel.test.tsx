/** @vitest-environment jsdom */
// PK-06 고른 Blender 물체 패널(object-ui.tsx BlenderPickPanel) — 진짜 다리 답 파일로 그린다. loop 묶음(node)에 있지만 화면이라 jsdom.
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { BlenderPickPanel } from '../app/object-ui.tsx'
import { blenderPickResult } from './blender-pick.ts'
import type { SelectionQuery } from './selection-contract.ts'
import fixtureText from './blender-pick.fixture.json?raw'

const FIXTURE = JSON.parse(fixtureText) as Record<string, unknown>
const Q: SelectionQuery = { kind: 'pixel', frame: { source: 'blender', frameId: 3, width: 960, height: 540, view: { x: 0, y: 0, w: 960, h: 540 }, receivedAt: 0 }, x: 480, y: 270 }
const result = (name: string) => blenderPickResult(Q, { status: 'applied', detail: '', data: FIXTURE[name] })
afterEach(cleanup)

describe('PK-06 고른 Blender 물체 패널', () => {
  it('맞은 물체 · 이 모양을 만든 것 · 뒤에 가려진 것을 나눠 보이고, 누가 만들었나 줄과 읽기만 표시를 지킨다', () => {
    const onShow = vi.fn()
    render(<BlenderPickPanel result={result('exact')} onClear={() => undefined} onShowPath={onShow} structurePaths={new Set(['/Front', '/Front/Subdivision', '/Back'])} />)
    const panel = screen.getByTestId('blender-pick')
    expect(within(panel).getByText(/고른 것 · Blender Front/)).toBeTruthy()
    expect(screen.getByTestId('blender-pick-readonly').textContent).toBe('읽기만 · 고르기는 Blender를 바꾸지 않았어요')
    expect(within(screen.getByTestId('pick-owners')).getAllByRole('listitem')[0]!.textContent).toMatch(/^Blender · 실행 중 관찰 · 맞은 물체 Front/)
    expect([...panel.querySelectorAll('section')].map((s) => s.dataset.group)).toEqual(['hit', 'cause', 'behind'])
    const cause = panel.querySelector('section[data-group=cause]')!
    expect([...cause.querySelectorAll('li')].map((li) => li.dataset.kind)).toEqual(['modifier', 'material'])
    expect(cause.querySelector('li[data-kind=material]')!.textContent).toMatch(/앱에서 못 고침/)
    expect(cause.querySelector('li[data-kind=material] button')).toBeNull() // 구조에 없는 것(재질)은 "구조에서 보기" 없음
    fireEvent.click(within(cause.querySelector('li[data-kind=modifier]') as HTMLElement).getByRole('button', { name: '구조에서 보기' }))
    expect(onShow).toHaveBeenCalledWith('/Front/Subdivision')
    expect(screen.getByTestId('blender-pick-frame').textContent).toMatch(/원근 보기 · 맞은 자리 \(0, -3, 0\)/)
  })
  it('인스턴스: 계보 묶음이 따로, 복제 경로의 "구조에서 보기"는 만든 물체로', () => {
    const onShow = vi.fn()
    render(<BlenderPickPanel result={result('instance')} onClear={() => undefined} onShowPath={onShow} />)
    const panel = screen.getByTestId('blender-pick')
    expect([...panel.querySelectorAll('section')].map((s) => s.dataset.group)).toEqual(['hit', 'lineage', 'cause'])
    fireEvent.click(within(panel.querySelector('section[data-group=hit] li') as HTMLElement).getByRole('button', { name: '구조에서 보기' }))
    expect(onShow).toHaveBeenCalledWith('/Scatter')
  })
  it('모를 때는 이유 한 줄만(후보를 지어내지 않음)', () => {
    render(<BlenderPickPanel result={result('curve')} onClear={() => undefined} />)
    expect(screen.getByText(/고른 것 · Blender — 모름/)).toBeTruthy()
    expect(within(screen.getByTestId('pick-owners')).getAllByRole('listitem').map((li) => li.textContent)).toEqual([expect.stringMatching(/^모름 · 그 자리의 곡선 Path/)])
    expect(screen.getByTestId('blender-pick').querySelectorAll('section')).toHaveLength(0)
  })
})
