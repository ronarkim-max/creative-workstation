// CM-CARD-MINI-01: AI 짓기 카드 안에서 다 정하고 넘어온 후보 카드는 결과 화면을 가리지 않게 한 줄 · 여기서 정할 것이 있으면 펼친 채
import { act, render, screen, fireEvent } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { cmAdopt, type CmRunView } from './cm-adopt.ts'
import { CmAdoptCard } from './cm-adopt-card.tsx'

const run = (id: string, state: string): CmRunView => ({ runId: id, intent: '곡', seed: 1, state, codeSha: null, worker: null, reason: null, rolledBack: null, diff: { blender: null, app: null, appSummary: '시퀀서: 트랙 kick', pd: null }, parts: ['app'], wrote: [], read: [], journal: [], derived: null })
afterEach(() => { for (const e of cmAdopt.get().runs) cmAdopt.close(e.run.runId) })

describe('CM-CARD-MINI-01', () => {
  it('넣은 것 + 이어 넣을 후보만 남은 채로 따로 뜨면 한 줄 · 열기로 펼침 · 닫기는 모두 없앰', () => {
    cmAdopt.push({ kind: 'run', run: run('b', 'preview') } as never)
    cmAdopt.push({ kind: 'run', run: run('a', 'committed'), result: { state: 'committed' } } as never)
    render(<CmAdoptCard />)
    expect(screen.getByTestId('cm-mini').textContent).toMatch(/작품에 넣었어요.*이어 넣을 수 있는 후보 1개/)
    expect(screen.queryByText('이것도 넣기')).toBeNull()
    fireEvent.click(screen.getByText('열기'))
    expect(screen.queryByTestId('cm-mini')).toBeNull()
    expect(screen.getAllByText('이것도 넣기').length).toBe(1)
  })
  it('정할 것(채택 전 후보)이 있으면 펼친 채 · 여기서 넣어도 접히지 않음', () => {
    cmAdopt.push({ kind: 'run', run: run('c', 'preview') } as never)
    render(<CmAdoptCard />)
    expect(screen.queryByTestId('cm-mini')).toBeNull()
    act(() => cmAdopt.push({ kind: 'run', run: run('c', 'committed'), result: { state: 'committed' } } as never))
    expect(screen.queryByTestId('cm-mini')).toBeNull()
  })
})
