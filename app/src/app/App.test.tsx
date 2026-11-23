vi.mock('./result-stage.tsx', () => ({ ResultStage: () => <div>Clean result</div> }))
import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
vi.mock('./structure.tsx', () => ({ StructureView: () => <div>Structure renderer</div> }))
import { App } from './App.tsx'
import { createSeedProject } from '../model/seed.ts'
import { serializeProject } from '../model/session.ts'
import { act } from '@testing-library/react'
// 처음 켜면 빈 시작 화면이다. 이 시험들은 예제로 바로 시작한 상태를 다룬다.
beforeEach(() => { window.history.replaceState(null, '', '/?start=example') })
describe('integrated editing shell', () => {
  it('labels what the picture is (no MOCK — MOCK-REMOVE-01) and starts in Result view', () => {
    render(<App />)
    expect(screen.getByRole('heading', { name: 'Renat Table' })).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('앱 그림(궤도 입자 · 연결대로)')
    expect(screen.getByRole('status')).not.toHaveTextContent(/MOCK/i)
    expect(screen.getByRole('button', { name: '결과' })).toHaveAttribute('aria-pressed', 'true')
  })
  it('edits one actual parameter and restores it with undo and redo', () => {
    render(<App />); fireEvent.click(screen.getByRole('button', { name: '구조' })); fireEvent.click(screen.getByRole('button', { name: 'Mapper' }))
    const input = screen.getByRole('spinbutton', { name: 'Amount 값' })
    fireEvent.change(input, { target: { value: '0.8' } }); fireEvent.blur(input); expect(input).toHaveValue(0.8)
    fireEvent.click(screen.getByRole('button', { name: '실행 취소' })); expect(input).toHaveValue(0.6)
    fireEvent.click(screen.getByRole('button', { name: '다시 실행' })); expect(input).toHaveValue(0.8)
  })
  it('rejects an out-of-range edit and keeps the current value', () => {
    render(<App />); fireEvent.click(screen.getByRole('button', { name: '구조' })); fireEvent.click(screen.getByRole('button', { name: 'Mapper' }))
    const input = screen.getByRole('spinbutton', { name: 'Amount 값' }); fireEvent.change(input, { target: { value: '2' } }); fireEvent.blur(input)
    expect(screen.getByRole('alert')).toBeInTheDocument(); expect(input).toHaveValue(0.6)
  })
  it('keeps the most recently selected file when reads finish out of order', async () => {
    render(<App />); fireEvent.click(screen.getByRole('button', { name: '구조' }))
    let completeFirst!: (text: string) => void
    const firstText = new Promise<string>(resolve => { completeFirst = resolve })
    const first = { size: 100, text: () => firstText }
    const doc = createSeedProject()
    const secondDoc = { ...doc, composition: { ...doc.composition, nodes: { ...doc.composition.nodes,
      'node-mapper': { ...doc.composition.nodes['node-mapper']!, label: 'Latest file Mapper' },
    } } }
    const input = screen.getByLabelText('작품 파일 열기')
    fireEvent.change(input, { target: { files: [first] } })
    await act(async () => { fireEvent.change(input, { target: { files: [{ size: 100, text: async () => serializeProject(secondDoc) }] } }) })
    expect(screen.getByRole('button', { name: 'Latest file Mapper' })).toBeInTheDocument()
    await act(async () => { completeFirst(serializeProject(doc)); await firstText })
    expect(screen.getByRole('button', { name: 'Latest file Mapper' })).toBeInTheDocument()
  })
  it('preserves edits made while a selected file is still being read', async () => {
    render(<App />); fireEvent.click(screen.getByRole('button', { name: '구조' }))
    let complete!: (text: string) => void
    const reading = new Promise<string>(resolve => { complete = resolve })
    fireEvent.change(screen.getByLabelText('작품 파일 열기'), { target: { files: [{ size: 100, text: () => reading }] } })
    fireEvent.click(screen.getByRole('button', { name: 'Mapper' }))
    const amount = screen.getByRole('spinbutton', { name: 'Amount 값' })
    fireEvent.change(amount, { target: { value: '0.8' } }); fireEvent.blur(amount)
    await act(async () => { complete(serializeProject(createSeedProject())); await reading })
    expect(amount).toHaveValue(0.8)
    expect(screen.getByRole('alert')).toHaveTextContent('변경을 보존했습니다')
    expect(screen.getByRole('button', { name: '실행 취소' })).toBeEnabled()
  })
  it('ignores a stale read failure after a newer file has opened', async () => {
    render(<App />); fireEvent.click(screen.getByRole('button', { name: '구조' }))
    let fail!: (error: Error) => void
    const reading = new Promise<string>((_, reject) => { fail = reject })
    const input = screen.getByLabelText('작품 파일 열기')
    fireEvent.change(input, { target: { files: [{ size: 100, text: () => reading }] } })
    await act(async () => { fireEvent.change(input, { target: { files: [{ size: 100, text: async () => serializeProject(createSeedProject()) }] } }) })
    await act(async () => { fail(new Error('stale file failed')); await reading.catch(() => {}) })
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Mapper' })).toBeInTheDocument()
  })
})

describe('blank launch (사용자 요청 2026-11-03)', () => {
  it('shows nothing to edit until something is chosen', () => {
    window.history.replaceState(null, '', '/')
    render(<App />)
    expect(screen.queryByRole('navigation', { name: '보기 방식' })).toBeNull()
    expect(screen.queryByRole('button', { name: '실행 취소' })).toBeNull()
    expect(screen.getByText('열기')).toBeTruthy()
  })
})
