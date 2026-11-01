import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
vi.mock('./result.tsx', () => ({ ResultView: () => <div>Result mock renderer</div> }))
vi.mock('./structure.tsx', () => ({ StructureView: () => <div>Structure renderer</div> }))
import { App } from './App.tsx'
describe('integrated editing shell', () => {
  it('labels the mock boundary and starts in Result view', () => {
    render(<App />)
    expect(screen.getByRole('heading', { name: 'Creative Workstation' })).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('MOCK')
    expect(screen.getByRole('button', { name: '결과' })).toHaveAttribute('aria-pressed', 'true')
  })
  it('edits one actual parameter and restores it with undo and redo', () => {
    render(<App />); fireEvent.click(screen.getByRole('button', { name: 'Mapper' }))
    const input = screen.getByRole('spinbutton', { name: 'Amount 값' })
    fireEvent.change(input, { target: { value: '0.8' } }); fireEvent.blur(input); expect(input).toHaveValue(0.8)
    fireEvent.click(screen.getByRole('button', { name: '실행 취소' })); expect(input).toHaveValue(0.6)
    fireEvent.click(screen.getByRole('button', { name: '다시 실행' })); expect(input).toHaveValue(0.8)
  })
  it('rejects an out-of-range edit and keeps the current value', () => {
    render(<App />); fireEvent.click(screen.getByRole('button', { name: 'Mapper' }))
    const input = screen.getByRole('spinbutton', { name: 'Amount 값' }); fireEvent.change(input, { target: { value: '2' } }); fireEvent.blur(input)
    expect(screen.getByRole('alert')).toBeInTheDocument(); expect(input).toHaveValue(0.6)
  })
})
