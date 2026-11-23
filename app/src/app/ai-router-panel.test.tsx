// AI-ROUTER-01 화면: 요청 → 라우터 → (LLM 도구는 기존 경로로 넘김 · MAP-Elites 후보 → 제안 → 적용 → 실행 취소 · DDSP 구조 표시 · 재료 목록). 등급: jsdom(실제 음악 엔진 렌더, 가짜 Laya).
import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AIRouterPanel } from './ai-router-panel.tsx'
import { createDocumentStore } from '../model/history.ts'
import { firstArtworkProject } from '../loop/artwork.ts'
import { musicExample } from '../model/music-examples.ts'
import { applyProposal, type Proposal } from '../model/session.ts'

afterEach(() => { delete window.creativeConnections })

function setup(instruction: string, extra: Partial<Parameters<typeof AIRouterPanel>[0]> = {}) {
  let n = 0
  const p = { ...firstArtworkProject(), music: musicExample('drums-fm', () => `m-${n++}`) }
  const store = createDocumentStore(p)
  const proposals: { proposal: Proposal; description: string }[] = []
  const onLLM = vi.fn(), onError = vi.fn()
  render(<AIRouterPanel store={store} instruction={instruction} canRoute={false} busy={false} onLLM={onLLM} onError={onError} onProposal={(proposal, description) => proposals.push({ proposal, description })} {...extra} />)
  return { store, proposals, onLLM, onError }
}
const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 0)) })

describe('AI-ROUTER-01 라우터 화면', () => {
  it('규칙 라우터 답에 "Laya 아님" · 열린 창작은 LLM 구조·식 도구를 기존 경로로 부름', async () => {
    const { onLLM } = setup('아무도 들어본 적 없는 소리 법칙을 발명해 줘')
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: '라우터로 도구 고르기' })) })
    expect(screen.getByRole('status')).toHaveTextContent('열린 창작·코드 작성')
    expect(screen.getByRole('status')).toHaveTextContent('규칙 라우터 · Laya 아님')
    fireEvent.click(screen.getByRole('button', { name: 'LLM 구조·식 제안 실행' }))
    expect(onLLM).toHaveBeenCalledWith('llm-plan')
  })

  it('PC에 Laya가 있으면 Laya 답을 씀(가짜 실행기)', async () => {
    window.creativeConnections = { layaClassify: vi.fn(async () => ({ status: 'ok' as const, id: 'resynth', score: 0.88, model: 'laya-fake' })) } as unknown as typeof window.creativeConnections
    setup('아무 말')
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: '라우터로 도구 고르기' })) })
    expect(screen.getByRole('status')).toHaveTextContent('DDSP 분석·재합성')
    expect(screen.getByRole('status')).toHaveTextContent('Laya(laya-fake)')
    expect(screen.getByRole('status')).not.toHaveTextContent('Laya 아님')
    // AI-MODELS-02: 같은 글에 대한 규칙 라우터 답이 나란히(이득 비교 — 사람이 보고 도구를 바꿀 수 있음)
    expect(screen.getByLabelText('규칙 라우터 답(나란히)')).toHaveTextContent('앱 안 규칙 라우터는 열린 창작·코드 작성 — 다르게 봄')
  })

  it('탐색 → MAP-Elites가 실제 렌더로 칸을 채움 → 후보 하나를 제안으로 → 적용하면 음악 값이 바뀌고 실행 취소 한 번으로 되돌아옴', async () => {
    const { store, proposals } = setup('이 비트로 여러 가지 버전 막 해 봐')
    const before = JSON.stringify(store.getCommittedState().document.music)
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: '라우터로 도구 고르기' })) })
    expect(screen.getByRole('status')).toHaveTextContent('MAP-Elites 탐색')
    fireEvent.click(screen.getByRole('button', { name: '탐색 실행' }))
    await flush()
    const region = screen.getByLabelText('MAP-Elites 후보')
    expect(region).toHaveTextContent(/잰 횟수 48/)
    expect(region).toHaveTextContent('점수로 거르지 않음')
    const cand = screen.getAllByRole('button', { name: /→ 제안으로/ }).find((b) => !/값 0개/.test(b.textContent ?? ''))!
    fireEvent.click(cand)
    expect(proposals).toHaveLength(1)
    expect(JSON.stringify(store.getCommittedState().document.music)).toBe(before) // 제안만 — 아직 안 바뀜
    const r = applyProposal(store, proposals[0]!.proposal)
    expect(r.status).toBe('applied')
    expect(JSON.stringify(store.getCommittedState().document.music)).not.toBe(before)
    store.undo()
    expect(JSON.stringify(store.getCommittedState().document.music)).toBe(before)
  }, 60_000)

  it('DDSP: 트랙 소리를 뜯어 f0·하모닉·잡음 구조를 보이고 값을 고칠 칸이 있음 · 재료는 "설치 전"', async () => {
    setup('녹음한 샘플을 하모닉이랑 잡음으로 분해해')
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: '라우터로 도구 고르기' })) })
    fireEvent.change(screen.getByLabelText('대상 트랙'), { target: { value: screen.getByLabelText('대상 트랙').querySelectorAll('option')[4]!.getAttribute('value') } }) // 베이스(4번째 트랙)
    fireEvent.click(screen.getByRole('button', { name: '소리 뜯기(DDSP)' }))
    await flush()
    const d = screen.getByLabelText('DDSP 구조')
    expect(d).toHaveTextContent(/중앙 f0 \d+/); expect(d).toHaveTextContent('신경망 예측 아님')
    expect(screen.getByLabelText('DDSP 이조')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('쓸 도구'), { target: { value: 'material' } })
    expect(screen.getByLabelText('재료 모델')).toHaveTextContent('ACE-Step')
    expect(screen.getByLabelText('재료 모델')).toHaveTextContent('설치 전')
  }, 60_000)
})
