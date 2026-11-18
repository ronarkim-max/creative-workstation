// CW-707 — 로컬 모델이 실패로 멈추면 사람이 한 번 눌러 구독 CLI로 다시 시도(자동 아님) · 실행 기록에 두 시도가 이어짐. 등급: jsdom(가짜 AI 답 — 실제 모델 부름 없음).
vi.mock('./result-stage.tsx', () => ({ ResultStage: () => <div>Clean result</div> }))
vi.mock('./structure.tsx', () => ({ StructureView: () => <div>Structure</div> }))
import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { App } from './App.tsx'
import { aiRuns } from '../loop/ai-run-log.ts'
import { retryOfferFor } from './ai-retry.ts'

afterEach(() => { delete window.creativeConnections; aiRuns.reset() })
beforeEach(() => { window.history.replaceState(null, '', '/?start=example'); aiRuns.reset() })

describe('retryOfferFor', () => {
  it('로컬 모델이 실패로 멈출 때만 권함 · 구독 CLI·성공·모델 모름은 권하지 않음', () => {
    expect(retryOfferFor('retries-exhausted', 'qwen3:4b-instruct', 't', 'r1')).toEqual({ text: 't', failedModel: 'qwen3:4b-instruct', runId: 'r1' })
    expect(retryOfferFor('no-progress', 'gpt-oss:20b', 't', 'r1')).not.toBeNull()
    expect(retryOfferFor('retries-exhausted', 'cli:claude', 't', 'r1')).toBeNull()
    expect(retryOfferFor('accepted', 'qwen3:4b-instruct', 't', 'r1')).toBeNull()
    expect(retryOfferFor('retries-exhausted', null, 't', 'r1')).toBeNull()
  })
})

describe('CW-707 사람이 누르는 다시 시도', () => {
  it('로컬 실패 → 자동으로 다시 부르지 않음 → 사람이 누르면 retryWith로 한 번 → 기록 두 줄이 이어짐', async () => {
    const bad = JSON.stringify({ summary: 'x', steps: [{ connect: { from: 'node-mapper.out', to: 'node-ghost.in' } }] })
    const good = JSON.stringify({ summary: 'y', steps: [{ set: { node: 'node-mapper', param: 'amount', value: 0.6 } }] })
    const plan = vi.fn(async (x: { retryWith?: string }) => x.retryWith ? { model: x.retryWith, content: good } : { model: 'qwen3:4b-instruct', content: bad })
    window.creativeConnections = { askLocalAI: vi.fn(), askLocalAIPlan: plan, sendOsc: vi.fn(), blenderRequest: vi.fn() } as unknown as typeof window.creativeConnections
    render(<App />); fireEvent.click(screen.getByRole('button', { name: '구조' }))
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: '로컬 AI에게 구조 제안 받기' })) })
    const localCalls = plan.mock.calls.length
    expect(plan.mock.calls.every(([a]) => a.retryWith === undefined)).toBe(true)
    const group = screen.getByRole('group', { name: '다른 모델로 다시 시도' })
    expect(group).toHaveTextContent(/구독 사용량을 써요 · 종량제 아님 · 자동으로 하지 않음/)
    await act(async () => { await new Promise((r) => setTimeout(r, 20)) })
    expect(plan.mock.calls.length).toBe(localCalls) // 기다려도 스스로 다시 부르지 않음
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Claude Code로 다시 시도' })) })
    expect(plan.mock.calls.length).toBe(localCalls + 1)
    expect(plan.mock.calls.at(-1)![0].retryWith).toBe('cli:claude')
    expect(screen.queryByRole('group', { name: '다른 모델로 다시 시도' })).toBeNull()
    const runs = [...aiRuns.get()].reverse() // 기록은 새것이 앞
    expect(runs).toHaveLength(2)
    expect(runs[0]!.model).toBe('qwen3:4b-instruct'); expect(runs[0]!.retryOf).toBeUndefined()
    expect(runs[1]!.model).toBe('cli:claude'); expect(runs[1]!.retryOf).toBe(runs[0]!.id)
    expect(runs[1]!.stop).toBe('accepted')
  }, 20000)
  it('그만두기를 누르면 단추가 사라지고 부르지 않음', async () => {
    const bad = JSON.stringify({ summary: 'x', steps: [{ connect: { from: 'node-mapper.out', to: 'node-ghost.in' } }] })
    const plan = vi.fn(async () => ({ model: 'gpt-oss:20b', content: bad }))
    window.creativeConnections = { askLocalAI: vi.fn(), askLocalAIPlan: plan, sendOsc: vi.fn(), blenderRequest: vi.fn() } as unknown as typeof window.creativeConnections
    render(<App />); fireEvent.click(screen.getByRole('button', { name: '구조' }))
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: '로컬 AI에게 구조 제안 받기' })) })
    const n = plan.mock.calls.length
    fireEvent.click(screen.getByRole('button', { name: '그만두기' }))
    expect(screen.queryByRole('group', { name: '다른 모델로 다시 시도' })).toBeNull()
    expect(plan.mock.calls.length).toBe(n)
  }, 20000)
})
