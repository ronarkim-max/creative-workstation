/**
 * PK-09 조각 작업대의 "원래와 같은가"(jsdom, E1): 뜯을 때 기록한 궤적이 있는 조각을 펼쳐 돌려 보면 출력마다 구간 띠(정확·근사·달라짐·미검증)와 수치·근거,
 * 고치면 "고친 조각을 원래 입력으로" 차이, 기록이 없거나 깨졌으면 미검증이라고 말한다. 새 패널 없이 기존 작업대 안.
 */
import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { FragmentBench } from './fragment-bench.tsx'
import type { LibraryItem } from '../loop/library.ts'
import { firstArtworkProject } from '../loop/artwork.ts'
import { FORM_NODE_TEMPLATE_ID as FORM } from '../loop/form3d.ts'
import { SIM_NODE_TEMPLATE_ID as SIM } from '../loop/particles.ts'
import { SimLive } from '../loop/sim-live.ts'
import { rulesFor } from '../loop/object.ts'
import { cutFragment } from '../loop/cut.ts'
import { TrajectoryRecorder, tearTrajectory } from '../loop/trajectory.ts'

function item(cutOut: string[], withTrajectory = true): LibraryItem {
  const p = firstArtworkProject(), book = new SimLive(); book.recorder = new TrajectoryRecorder()
  let t = 0
  for (let k = 0; k < 150; k++) { const dt = 1 / 60 + ((k % 5) - 2) * 0.001; t += dt; book.step(p, t, dt); book.lastT = t }
  const r = rulesFor(p, { particles: [], shapes: [], form: [{ nodeId: FORM, key: '4|5', vertex: 0 }] })
  const frag = cutFragment(p, r.producers, r.ruleNodes, [], { cutOut, carry: [] }, 0)
  const got = tearTrajectory(book, p, frag, { seconds: 1.5 })!
  return { id: 'obj-1', kind: 'capture', name: '표면 조각', nameEdited: false, folder: '', tags: [], createdAt: 1, seconds: 1.5, media: [], traits: { speed: 0, smoothness: 0, energy: 0 } as never, preview: [],
    record: { t: [0, 1], wind: [0, 0], speed: [0, 0], gaps: [], truncated: false, projectJson: '{}', revision: 0 },
    object: { particles: [], shapes: [], path: [], ruleNodeIds: frag.nodes, includedIds: [], ruleJson: frag.ruleJson, closure: got.closure, ...(withTrajectory ? { trajectory: got.trajectory } : {}) } }
}

describe('조각 작업대 — 원래와 같은가(구간별)', () => {
  it('궤적 있는 조각: 돌려 보면 출력마다 "전 구간 정확 재현" + 구간 띠 · 고치면 "고친 조각을 원래 입력으로" 차이', () => {
    render(<FragmentBench item={item([])} onClose={() => {}} />)
    expect(screen.queryByTestId('bench-fidelity')).toBeNull() // 평소엔 검증을 띄우지 않음
    fireEvent.click(screen.getByRole('button', { name: /돌려 보기/ }))
    const box = screen.getByTestId('bench-fidelity')
    const rows = box.querySelectorAll('li[data-worst]')
    expect(rows.length).toBeGreaterThanOrEqual(5)
    rows.forEach((li) => expect(li.getAttribute('data-worst')).toBe('EXACT'))
    expect(within(box).getAllByText(/전 구간 정확 재현/).length).toBe(rows.length)
    expect(box.querySelector('[data-grade="EXACT"]')).not.toBeNull()
    expect(screen.queryByTestId('bench-fidelity-drive')).toBeNull()
    fireEvent.change(screen.getAllByLabelText(/Tension/)[0]!, { target: { value: '3' } })
    fireEvent.click(screen.getByRole('button', { name: /돌려 보기/ }))
    const drive = screen.getByTestId('bench-fidelity-drive')
    expect(drive.textContent).toMatch(/초부터 달라짐/)
    expect(drive.textContent).toMatch(/재현 검사 아님/)
  })
  it('입자를 잘라 낸 조각: 그림 입력(입자 자리)은 기록 못 함 → 0 대체 경고와 "달라짐" 시작 시각', () => {
    render(<FragmentBench item={item([SIM])} onClose={() => {}} />)
    fireEvent.click(screen.getByRole('button', { name: /돌려 보기/ }))
    const box = screen.getByTestId('bench-fidelity')
    expect(box.textContent).toMatch(/숫자 하나가 아님/)
    expect(box.querySelector(`li[data-key="${FORM}"]`)!.getAttribute('data-worst')).toBe('DIVERGED')
    expect(box.querySelector(`li[data-key="${FORM}"]`)!.textContent).toMatch(/초부터 달라짐/)
    expect(box.textContent).toMatch(/0 대체: Swarm field/)
  })
  it('궤적 없는 옛 조각 → 미검증이라고 말함 · 깨진 궤적 → 이유와 함께 미검증', () => {
    const { unmount } = render(<FragmentBench item={item([], false)} onClose={() => {}} />)
    fireEvent.click(screen.getByRole('button', { name: /돌려 보기/ }))
    expect(screen.getByTestId('bench-fidelity-none').textContent).toMatch(/미검증/)
    unmount()
    const broken = item([], false); broken.object!.trajectoryBroken = '해시가 맞지 않음(파일이 바뀌었거나 깨짐)'
    render(<FragmentBench item={broken} onClose={() => {}} />)
    fireEvent.click(screen.getByRole('button', { name: /돌려 보기/ }))
    expect(screen.getByTestId('bench-trajectory-broken').textContent).toMatch(/해시가 맞지 않음/)
  })
})
