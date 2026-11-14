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
describe('CW-702 AI 구조 제안(가짜 AI)', () => {
  it('구조 제안은 검토 뒤 적용(작은 변경 아님) · 지어낸 노드면 고쳐 달라고 한 번 더 · 적용 = 실행 취소 한 칸', async () => {
    const bad = JSON.stringify({ summary: 'x', steps: [{ connect: { from: 'node-ghost.out', to: 'node-audio-fm.mod' } }] })
    // PD-02 이후: 결과에 닿지 않는 노드만 더하는 답은 앱이 돌려 보고 "닿지 않아요"로 다시 묻는다 — 그래서 고친 답은 소리까지 잇는다
    const good = JSON.stringify({ summary: '식 노드를 끼움', steps: [{ add: 'expr', as: 'e' }, { connect: { from: 'node-mapper.out', to: '$e.in' } }, { connect: { from: '$e.out', to: 'node-audio-fm.mod', replace: true } }] })
    const feedbacks: (string | null)[] = []
    const plan = vi.fn(async (input: { feedback: string | null }) => { feedbacks.push(input.feedback); return { model: 'm', content: feedbacks.length === 1 ? bad : good } })
    window.creativeConnections = { askLocalAI: vi.fn(), askLocalAIPlan: plan, sendOsc: vi.fn(), blenderRequest: vi.fn() } as unknown as typeof window.creativeConnections
    render(<App />); fireEvent.click(screen.getByRole('button', { name: '구조' }))
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: '로컬 AI에게 구조 제안 받기' })) })
    expect(plan).toHaveBeenCalledTimes(2)
    expect(feedbacks[1]).toContain('없는 노드: node-ghost')
    expect(screen.getByText(/고쳐서 2번째에 됨/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '식(글로 쓴 규칙)' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '적용' }))
    expect(screen.getByRole('button', { name: '식(글로 쓴 규칙)' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '실행 취소' }))
    expect(screen.queryByRole('button', { name: '식(글로 쓴 규칙)' })).not.toBeInTheDocument()
  })
})
describe('real AI proposal boundary', () => {
  it('설정 "늘 검토 뒤": previews without mutation then applies through document Undo', async () => {
    localStorage.setItem('cw.ai-apply.v1', 'always-review')
    try {
      const complete = installAI(); render(<App />); fireEvent.click(screen.getByRole('button', { name: '구조' }))
      fireEvent.click(screen.getByRole('button', { name: 'Mapper' }))
      fireEvent.click(screen.getByRole('button', { name: '로컬 AI에게 제안 받기' }))
      await complete()
      const value = screen.getByRole('spinbutton', { name: 'Amount 값' })
      expect(value).toHaveValue(0.6)
      fireEvent.click(screen.getByRole('button', { name: '적용' })); expect(value).toHaveValue(0.8)
      fireEvent.click(screen.getByRole('button', { name: '실행 취소' })); expect(value).toHaveValue(0.6)
    } finally { localStorage.removeItem('cw.ai-apply.v1') }
  })
  it('기본(인터뷰 7라운드): 작은 값 변경은 바로 적용되고 실행 취소 한 번으로 되돌아간다', async () => {
    const complete = installAI(); render(<App />); fireEvent.click(screen.getByRole('button', { name: '구조' }))
    fireEvent.click(screen.getByRole('button', { name: 'Mapper' }))
    fireEvent.click(screen.getByRole('button', { name: '로컬 AI에게 제안 받기' }))
    await complete()
    const value = screen.getByRole('spinbutton', { name: 'Amount 값' })
    expect(value).toHaveValue(0.8)
    expect(screen.queryByRole('button', { name: '적용' })).not.toBeInTheDocument()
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
