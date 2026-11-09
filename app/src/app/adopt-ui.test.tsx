/**
 * PK-11 "원래 작품으로 이것만 가져오기"(부분 채택) 화면(jsdom, E1): 3-way 충돌 표시·필요한 것·채택 전후 비교 표(같은 시간축)·궤적 구간 넣기·확인 한 번 더.
 * 넣는 것 자체는 App의 onBring(기존 길) — 여기서는 고른 그대로 넘기는지 본다.
 */
import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { createDocumentStore } from '../model/history.ts'
import { forkExperiment } from '../model/session.ts'
import type { PickedItem, Version } from '../loop/branch.ts'
import { simExampleProject, SIM_NODE_TEMPLATE_ID as SIM } from '../loop/particles.ts'
import { BringSection, type BringResult } from './adopt-ui.tsx'

function setup(conflict: boolean) {
  const original = createDocumentStore(simExampleProject())
  const experiment = forkExperiment(original)
  const v: Version = { id: 'v1', name: '버전', experiment, startT: 0, sourceId: null, parentId: null }
  experiment.store.dispatch({ id: 't1', label: 'x', origin: 'user', ops: [{ type: 'param.set', args: { nodeId: 'node-mapper', paramId: 'amount', base: 0.15 } }] })
  if (conflict) original.dispatch({ id: 't2', label: 'x', origin: 'user', ops: [{ type: 'param.set', args: { nodeId: 'node-mapper', paramId: 'amount', base: 0.3 } }] })
  return { original, v }
}

describe('이것만 가져오기 — 부분 채택 화면', () => {
  it('원래에서도 바뀐 값은 충돌로 보이고, 가져오기를 누르면 먼저 한 번 더 묻는다(덮어쓰기 확인) → 그래도 가져오기 = 고른 그대로', () => {
    const { original, v } = setup(true)
    const onBring = vi.fn((_p: PickedItem[], _c: boolean): BringResult => ({ status: 'applied', message: '원래 작품으로 가져왔어요' }))
    render(<BringSection version={v} producers={[SIM]} included={[]} project={v.experiment.store.getCommittedState().document} onBring={onBring} original={original.getCommittedState().document} />)
    const box = screen.getByRole('region', { name: '원래 작품으로 이것만 가져오기' })
    expect(within(box).getByTestId('adopt-against').dataset.against).toBe('original')
    expect(within(box).getByText('Mapper · Amount')).toBeTruthy()
    expect(within(box).getByText('0.600 → 0.150')).toBeTruthy()
    expect(within(box).getByTestId('adopt-conflict').textContent).toMatch(/원래도 바뀜: 0\.300/)
    fireEvent.click(within(box).getByRole('button', { name: /원래 작품으로 가져오기 \(1개\)/ }))
    expect(onBring).not.toHaveBeenCalled()
    expect(within(box).getByRole('status').textContent).toMatch(/원래 작품에서도 그새 바뀐 값이 있어요: Mapper · Amount/)
    fireEvent.click(within(box).getByRole('button', { name: '그래도 가져오기' }))
    expect(onBring).toHaveBeenCalledTimes(1)
    expect(onBring.mock.calls[0]![1]).toBe(true)
    expect(onBring.mock.calls[0]![0].map((p) => p.key)).toEqual(['p:node-mapper/amount'])
  })
  it('채택 전후 비교(같은 seed): 입자는 버전처럼, 표·소리·상태 줄 · 점수 없음 → 버전의 구간을 기록으로 넣으면 목록에 더해지고 가져오기에 함께 감', () => {
    const { original, v } = setup(false)
    const onBring = vi.fn((_p: PickedItem[], _c: boolean): BringResult => ({ status: 'applied', message: 'ok' }))
    render(<BringSection version={v} producers={[SIM]} included={[]} project={v.experiment.store.getCommittedState().document} onBring={onBring} original={original.getCommittedState().document} />)
    const box = screen.getByRole('region', { name: '원래 작품으로 이것만 가져오기' })
    fireEvent.click(within(box).getByRole('button', { name: '고른 것으로 비교하기' }))
    const res = within(box).getByTestId('adopt-result')
    expect(res.dataset.mode).toBe('same-seed')
    expect(res.dataset.unexpected).toBe('0')
    const row = res.querySelector(`li[data-key="${SIM}"]`) as HTMLElement
    expect(row.dataset.verdict).toBe('like-version'); expect(row.dataset.vsVersion).toBe('EXACT'); expect(row.dataset.vsBefore).toBe('DIVERGED')
    expect(res.textContent).toMatch(/점수·순위 없음/)
    expect(res.querySelector('[data-kind="fm"]')!.getAttribute('data-vs-version')).toBe('UNVERIFIED')
    expect(res.querySelector(`[data-node="${SIM}"]`)!.getAttribute('data-vs-version')).toBe('EXACT')
    fireEvent.click(within(row).getByRole('button', { name: '버전의 이 구간을 기록으로 넣기' }))
    expect(box.querySelector('li[data-kind="segment"]')).toBeTruthy()
    fireEvent.click(within(box).getByRole('button', { name: /원래 작품으로 가져오기 \(2개\)/ }))
    expect(onBring.mock.calls[0]![0].map((p) => p.kind)).toEqual(['param', 'segment'])
  })
  it('기록으로 비교인데 결과 화면 기록이 없으면 지어내지 않고 그렇다고 말함 · 지금 원래를 모르면 "갈라질 때" 기준이라고 말함', () => {
    const { v } = setup(false)
    render(<BringSection version={v} producers={[SIM]} included={[]} project={v.experiment.store.getCommittedState().document} onBring={() => ({ status: 'applied', message: '' })} />)
    const box = screen.getByRole('region', { name: '원래 작품으로 이것만 가져오기' })
    expect(within(box).getByTestId('adopt-against').dataset.against).toBe('fork')
    fireEvent.click(within(box).getByLabelText('결과 화면 기록으로'))
    fireEvent.click(within(box).getByRole('button', { name: '고른 것으로 비교하기' }))
    expect(within(box).getByTestId('adopt-problem').textContent).toMatch(/기록이 없어요/)
    expect(within(box).getByTestId('adopt-result').textContent).toMatch(/갈라질 때의 원래 작품/)
  })
  it('기여 재기: 항목마다 바뀜/그대로를 말함(순위 없음)', () => {
    const { original, v } = setup(false)
    render(<BringSection version={v} producers={[SIM]} included={[]} project={v.experiment.store.getCommittedState().document} onBring={() => ({ status: 'applied', message: '' })} original={original.getCommittedState().document} />)
    const box = screen.getByRole('region', { name: '원래 작품으로 이것만 가져오기' })
    fireEvent.click(within(box).getByRole('button', { name: '기여 재기' }))
    expect(box.querySelector('[data-effect="changes"]')!.textContent).toMatch(/고른 물체 출력이 바뀜/)
  })
})
