vi.mock('./result-stage.tsx', () => ({ ResultStage: () => <div>Clean result</div> }))
import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { App } from './App.tsx'
import { validateAIAnswer, type AIAnswer } from './connections.ts'
vi.mock('./structure.tsx', () => ({ StructureView: () => <div>Structure</div> }))
const answer: AIAnswer = { model: 'qwen3:4b-instruct', summary: 'Amount를 0.8로 제안', changes: [{ nodeId: 'node-mapper', paramId: 'amount', value: 0.8 }] }
function installAI() {
  let resolve!: (value: AIAnswer) => void
  const result = new Promise<AIAnswer>(r => { resolve = r })
  window.creativeConnections = { askLocalAI: vi.fn(() => result), sendOsc: vi.fn(), blenderRequest: vi.fn() }
  return async (value = answer) => { await act(async () => { resolve(value); await result }) }
}
afterEach(() => { delete window.creativeConnections })
// 처음 켜면 빈 시작 화면이다. 이 시험들은 예제로 바로 시작한 상태를 다룬다.
beforeEach(() => { window.history.replaceState(null, '', '/?start=example') })
describe('real AI proposal boundary', () => {
  it('previews without mutation then applies through document Undo', async () => {
    const complete = installAI(); render(<App />); fireEvent.click(screen.getByRole('button', { name: '구조' }))
    fireEvent.click(screen.getByRole('button', { name: 'Mapper' }))
    fireEvent.click(screen.getByRole('button', { name: '로컬 AI에게 제안 받기' }))
    await complete()
    const value = screen.getByRole('spinbutton', { name: 'Amount 값' })
    expect(value).toHaveValue(0.6)
    fireEvent.click(screen.getByRole('button', { name: '적용' })); expect(value).toHaveValue(0.8)
    fireEvent.click(screen.getByRole('button', { name: '실행 취소' })); expect(value).toHaveValue(0.6)
  })
  it('detects edits while waiting instead of rebasing AI silently', async () => {
    const complete = installAI(); render(<App />); fireEvent.click(screen.getByRole('button', { name: '구조' }))
    fireEvent.click(screen.getByRole('button', { name: 'Mapper' }))
    fireEvent.click(screen.getByRole('button', { name: '로컬 AI에게 제안 받기' }))
    const value = screen.getByRole('spinbutton', { name: 'Amount 값' })
    fireEvent.change(value, { target: { value: '0.3' } }); fireEvent.blur(value)
    await complete(); expect(value).toHaveValue(0.3)
    expect(screen.queryByRole('button', { name: '적용' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: '현재 변경을 확인하고 적용' })).toBeInTheDocument()
  })
  it('discards a response after switching to another document', async () => {
    const complete = installAI(); render(<App />); fireEvent.click(screen.getByRole('button', { name: '구조' }))
    fireEvent.click(screen.getByRole('button', { name: '로컬 AI에게 제안 받기' }))
    fireEvent.click(screen.getByRole('button', { name: '원본 보호 실험 만들기' }))
    await complete()
    expect(screen.queryByRole('button', { name: '적용' })).not.toBeInTheDocument()
  })
  it('rejects invented identifiers, duplicates and values outside declared scope', () => {
    const parameters = [{ nodeId: 'node-mapper', paramId: 'amount', label: 'Amount', base: 0.6, min: 0, max: 1 }]
    for (const change of [{ nodeId: 'other', paramId: 'amount', value: 0.5 }, { nodeId: 'node-mapper', paramId: 'amount', value: 2 }, { nodeId: 'node-mapper', paramId: 'amount', value: NaN }]) {
      expect(() => validateAIAnswer({ ...answer, changes: [change] }, parameters)).toThrow()
    }
    expect(() => validateAIAnswer({ ...answer, changes: [answer.changes[0]!, answer.changes[0]!] }, parameters)).toThrow()
  })
})
