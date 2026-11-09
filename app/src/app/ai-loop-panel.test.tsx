// PK-12 2단계 — AI 패널이 고른 것·실제 소리 증거를 구조 제안 요청에 싣고, 구조화된 실패(멈춘 이유·실패 종류)를 사람에게 보인다. 등급: jsdom(가짜 AI·가짜 탭 호스트).
// 붙이는 자리(App이 소리 엔진·고른 그림을 aiEvidence에 알림)는 requests/PK-12-ai-evidence.md — 여기서는 그 알림을 시험이 직접 한다.
vi.mock('./result-stage.tsx', () => ({ ResultStage: () => <div>Clean result</div> }))
vi.mock('./structure.tsx', () => ({ StructureView: () => <div>Structure</div> }))
import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { App } from './App.tsx'
import { aiEvidence } from './ai-evidence.ts'
import { AudioTapStore, type TapListener } from '../loop/audio-selection.ts'

const SR = 48000
function fakeHost() {
  const st = new AudioTapStore(); st.context('app-audio:jsdom', SR); st.device('running')
  const pcm = Float32Array.from({ length: SR * 2 }, (_, i) => 0.4 * Math.sin(2 * Math.PI * 440 * i / SR))
  for (let at = 0; at < pcm.length; at += 2048) st.chunk('node-audio-fm', 48000 + at, pcm.subarray(at, at + 2048), 2048, {})
  let taps: TapListener | null = st
  return { getTaps: () => taps, setTaps: (l: TapListener | null) => { taps = l } }
}
afterEach(() => { delete window.creativeConnections; aiEvidence.reset() })
beforeEach(() => { window.history.replaceState(null, '', '/?start=example') })

describe('PK-12 AI 패널 · 증거 묶음 · 구조화된 실패', () => {
  it('소리 엔진이 알려져 있으면 graph.evidence(실제 탭 PCM)가 요청에 실리고, 사람이 끄면 안 실림', async () => {
    const graphs: { evidence?: { audio?: { voices: { nodeId: string; measured: { peaksHz: { hz: number }[] } | null }[] } } }[] = []
    const good = JSON.stringify({ summary: 'x', steps: [{ set: { node: 'node-mapper', param: 'amount', value: 0.6 } }] })
    window.creativeConnections = { askLocalAI: vi.fn(), askLocalAIPlan: vi.fn(async (x: { graph: never }) => { graphs.push(x.graph); return { model: 'fake', content: good } }), sendOsc: vi.fn(), blenderRequest: vi.fn() } as unknown as typeof window.creativeConnections
    render(<App />)
    expect(aiEvidence.has()).toBe(true) // App이 스스로 소리 엔진을 알림(requests/PK-12-ai-evidence.md 반영)
    act(() => aiEvidence.setAudioHost(fakeHost())) // jsdom엔 실제 소리가 없어 탭만 가짜로 바꿈
    fireEvent.click(screen.getByRole('button', { name: '구조' }))
    expect(screen.getByLabelText('AI에게 증거 함께 보내기')).toBeChecked()
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: '로컬 AI에게 구조 제안 받기' })) })
    const v = graphs[0]!.evidence!.audio!.voices.find((x) => x.nodeId === 'node-audio-fm')!
    expect(Math.abs(v.measured!.peaksHz[0]!.hz - 440)).toBeLessThan(15)
    expect(screen.getByText(/AI가 본 증거: 소리 최근 2초/)).toBeInTheDocument()
    const reject = screen.queryByRole('button', { name: '거부' }); if (reject) fireEvent.click(reject) // 값 하나는 바로 적용될 수 있음(설정 "상황 따라")
    fireEvent.click(screen.getByLabelText('AI에게 증거 함께 보내기'))
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: '로컬 AI에게 구조 제안 받기' })) })
    expect(graphs[1]!.evidence).toBeUndefined()
  })
  it('AI가 꺼져 있으면 한 번만 부르고 멈춘 이유·실패 종류를 보임(자동 재시도 없음)', async () => {
    const plan = vi.fn(async () => { throw new Error("Error invoking remote method 'cw:ai-plan': Error: Local AI unavailable: connect ECONNREFUSED 127.0.0.1:11434") })
    window.creativeConnections = { askLocalAI: vi.fn(), askLocalAIPlan: plan, sendOsc: vi.fn(), blenderRequest: vi.fn() } as unknown as typeof window.creativeConnections
    render(<App />); fireEvent.click(screen.getByRole('button', { name: '구조' }))
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: '로컬 AI에게 구조 제안 받기' })) })
    expect(plan).toHaveBeenCalledTimes(1)
    expect(screen.getByText(/AI를 부를 수 없음\(꺼짐·설치 안 됨\) — 다시 시도하지 않음/)).toBeInTheDocument()
  })
  it('바깥 프로그램 출력을 건드리는 답은 거절되고 실패 종류가 보임 · 같은 답이 되풀이되면 멈춤', async () => {
    const bad = JSON.stringify({ summary: 'x', steps: [{ connect: { from: 'node-mapper.out', to: 'node-ghost.in' } }] })
    const plan = vi.fn(async () => ({ model: 'fake', content: bad }))
    window.creativeConnections = { askLocalAI: vi.fn(), askLocalAIPlan: plan, sendOsc: vi.fn(), blenderRequest: vi.fn() } as unknown as typeof window.creativeConnections
    render(<App />); fireEvent.click(screen.getByRole('button', { name: '구조' }))
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: '로컬 AI에게 구조 제안 받기' })) })
    expect(plan).toHaveBeenCalledTimes(2)
    expect(screen.getByText(/같은 답·같은 문제가 되풀이돼 멈춤/)).toBeInTheDocument()
    expect(screen.getByText(/1번째: hallucinated-node/)).toBeInTheDocument()
  })
})
