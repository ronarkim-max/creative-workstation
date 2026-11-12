/**
 * R0-PICK-TRACE-02 — 결과에서 고른 TouchDesigner 점의 "그 점까지의 TD 단계" 줄마다 "구조에서 보기":
 * 받은 TD 구조에 있는 단계에만 단추가 있고(없는 것을 있는 척하지 않음), 누르면 **그 단계의 경로**를 넘긴다(Blender 고르기 R0-PICK-TRACE-01과 같은 길 —
 * App은 그 경로로 structureTabRequest.open('td', path)를 부르고, 구조 화면의 고르기는 pick-structure-trace.test.tsx가 같은 장치로 확인한다).
 * 등급: unit(jsdom) — 진짜 TouchDesigner 아님.
 */
import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { TdSelection } from '../loop/td-pick.ts'
import { TdPickPanel } from './object-ui.tsx'

const result = { query: { kind: 'pixel' }, candidates: [], follow: [], answeredLateMs: null,
  chain: [{ path: '/project1/noise1', type: 'noiseTOP', role: 'source' }, { path: '/project1/level1', type: 'levelTOP', role: 'through' }, { path: '/project1/out1', type: 'outTOP', role: 'output' }] } as unknown as TdSelection
const row = (path: string) => document.querySelector<HTMLElement>(`li[data-path="${path}"]`)!

describe('고른 TD 점 → 그 단계를 구조에서 보기(R0-PICK-TRACE-02)', () => {
  it('받은 구조에 있는 단계 줄에만 단추가 있고, 누르면 그 단계의 경로가 넘어간다', () => {
    const onShowPath = vi.fn()
    render(<TdPickPanel result={result} onClear={() => {}} onShowPath={onShowPath} structurePaths={new Set(['/project1/noise1', '/project1/out1'])} />)
    expect(within(row('/project1/level1')).queryByRole('button', { name: '구조에서 보기' })).toBeNull() // 구조에 아직 없는 단계
    fireEvent.click(within(row('/project1/out1')).getByRole('button', { name: '구조에서 보기' }))
    expect(onShowPath).toHaveBeenCalledTimes(1)
    expect(onShowPath).toHaveBeenCalledWith('/project1/out1')
    fireEvent.click(within(row('/project1/noise1')).getByRole('button', { name: '구조에서 보기' }))
    expect(onShowPath).toHaveBeenLastCalledWith('/project1/noise1')
  })

  it('구조를 아직 못 받았으면 줄 단추는 없고(읽기만 글·단계 목록은 그대로), 패널의 "구조에서 보기"(TD 탭 열기)는 전처럼 있다', () => {
    const onShowStructure = vi.fn()
    render(<TdPickPanel result={result} onClear={() => {}} onShowStructure={onShowStructure} onShowPath={vi.fn()} structurePaths={new Set()} />)
    expect(document.querySelectorAll('li[data-path] button').length).toBe(0)
    expect(screen.getByTestId('td-pick-readonly')).toHaveTextContent('읽기만')
    expect(document.querySelectorAll('li[data-path]').length).toBe(3)
    fireEvent.click(screen.getByRole('button', { name: '구조에서 보기' }))
    expect(onShowStructure).toHaveBeenCalledTimes(1)
  })

  it('R0-PICK-TEAR-01: 구조에 있는 단계 줄의 "라이브러리로 뜯기"는 그 경로를 넘기고, 돌아온 글(한 일·못 한 이유)을 그대로 보인다', () => {
    const onTearPath = vi.fn((path: string) => `뜯었어요 · ${path}`)
    const view = render(<TdPickPanel result={result} onClear={() => {}} onTearPath={onTearPath} structurePaths={new Set(['/project1/out1'])} />)
    expect(within(row('/project1/level1')).queryByRole('button', { name: '라이브러리로 뜯기' })).toBeNull()
    fireEvent.click(within(row('/project1/out1')).getByRole('button', { name: '라이브러리로 뜯기' }))
    expect(onTearPath).toHaveBeenCalledWith('/project1/out1')
    expect(screen.getByTestId('td-pick-torn')).toHaveTextContent('뜯었어요 · /project1/out1')
    // TD-TORN-VISIBLE: 결과 글은 긴 단계 목록보다 앞(위)에 — 목록 아래로 밀려 화면 밖에 있지 않게
    expect(screen.getByTestId('td-pick-torn').compareDocumentPosition(row('/project1/out1')) & 4).toBe(4)
    // TORN-NOTE-STALE: 다른 점을 고르면(새 결과) 앞 고르기의 "뜯었어요" 줄이 따라오지 않는다
    view.rerender(<TdPickPanel result={{ ...result }} onClear={() => {}} onTearPath={onTearPath} structurePaths={new Set(['/project1/out1'])} />)
    expect(screen.queryByTestId('td-pick-torn')).toBeNull()
  })
})
