/**
 * PK-09 조각 작업대의 "원래와 같은가"(jsdom, E1): 뜯을 때 기록한 궤적이 있는 조각을 펼쳐 돌려 보면 출력마다 구간 띠(정확·근사·달라짐·미검증)와 수치·근거,
 * 고치면 "고친 조각을 원래 입력으로" 차이, 기록이 없거나 깨졌으면 미검증이라고 말한다. 새 패널 없이 기존 작업대 안.
 */
import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { parseProject, serializeProject } from '../model/session.ts'
import { simExampleProject } from '../loop/particles.ts'
import type { AssemblyChoice } from '../loop/cut.ts'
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

/** PK-10 다른 작품 B(모든 ID가 다름)에 이식 — 작업대 안 "어디에 다시 이을까"(새 패널 없음) */
function otherWork() { const r = parseProject(serializeProject(simExampleProject()).replaceAll('"node-', '"b-node-').replaceAll('"edge-', '"b-edge-')); if (!r.ok) throw new Error(r.error.message); return { ...r.document, id: 'other' } }
describe('조각 작업대 — 다른 작품에 이식(PK-10)', () => {
  it('B의 출력을 고르면 기본 Mapping(관찰 범위 → 받던 범위)이 보이고 고칠 수 있음 · 상태 기본 = 뜯은 순간 상태(STATE-DEFAULT-01) · 미리 보기 = 기준선 vs B · 붙이기 = 고른 그대로', () => {
    const onAssemble = vi.fn<(e: unknown, c: AssemblyChoice) => void>()
    render(<FragmentBench item={item([SIM, 'node-sensor-noise', 'node-mapper', 'node-osc-beat'])} onClose={() => {}} project={otherWork()} onAssemble={onAssemble} />)
    const sec = screen.getByTestId('bench-port')
    expect(sec.textContent).toMatch(/A에서 받던 범위 -?\d/)
    expect(within(sec).getByRole('button', { name: /역할·이름이 같은 곳으로 채우기/ })).toBeTruthy()
    fireEvent.change(within(sec).getByLabelText('Push 받을 곳'), { target: { value: 'b-node-mapper.out' } })
    const map = within(sec).getAllByTestId('bench-map')[0]!
    expect(map.dataset.mode).toBe('range'); expect(map.dataset.basis).toBe('MAP-02')
    fireEvent.change(within(sec).getByLabelText(/Energy 보낼 곳/), { target: { value: 'b-node-audio-fm.mod' } })
    const st = within(sec).getByRole('checkbox', { name: /3D 형태/ }) as HTMLInputElement
    expect(st.checked).toBe(true) // PORT_STATE_DEFAULT('captured') — 사용자 결정 STATE-DEFAULT-01(2026-11-09 13:59)
    fireEvent.click(within(sec).getByRole('button', { name: '전체 작품에서 미리 돌려 보기' }))
    const pv = screen.getByTestId('bench-port-preview')
    expect(pv.textContent).toMatch(/기준선: A 기록/)
    expect(pv.querySelector('.bench-port-targets li')!.getAttribute('data-diverged')).toBe('true')
    // 사람이 고침: push는 그대로 이음
    fireEvent.change(within(sec).getByLabelText('Push 바꾸기'), { target: { value: 'none' } })
    fireEvent.click(within(sec).getByRole('button', { name: '이렇게 붙이고 잇기' }))
    const c = onAssemble.mock.calls[0]![1]
    expect(c.sockets).toEqual({ 'node-form3d.push': { nodeId: 'b-node-mapper', portId: 'out' } })
    expect(c.outlets).toEqual({ 'node-form3d.energy': { nodeId: 'b-node-audio-fm', portId: 'mod' } })
    expect(c.maps!['node-form3d.push']!.mode).toBe('none'); expect(c.maps!['node-form3d.push']!.basis).toBe('person')
    expect(c.maps!['node-form3d.energy']!.basis).toBe('MAP-02')
    expect(c.carry).toEqual({ 'node-form3d': true }); // STATE-DEFAULT-01: 기본으로 뜯은 순간 상태를 담아 붙임 expect(c.records?.length).toBeGreaterThan(0); expect(c.lineage?.projectId).toBe('artwork-1')
  })
})

describe('조각 작업대 — 값 칸의 뜻(CW-903)', () => {
  it('범위 밖·숫자 아님은 붙일 값에 들어가지 않고 이유를 보임(칸을 떠나도 남음) · 맞는 값은 바로 들어감 · Esc는 이유를 지움', () => {
    const onPaste = vi.fn()
    render(<FragmentBench item={item([])} onPaste={onPaste} onClose={() => {}} />)
    const f = screen.getAllByLabelText(/Tension/)[0]! as HTMLInputElement
    fireEvent.change(f, { target: { value: '99' } })
    expect(screen.getByTestId('number-field-why').textContent).toMatch(/Tension: 0~40 사이여야 해요 — 그대로 2\.5/)
    expect(f.getAttribute('aria-invalid')).toBe('true')
    fireEvent.blur(f)
    expect(f.value).toBe('2.5')
    expect(screen.getByTestId('number-field-why')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /고친 대로 작품에 붙이기/ }))
    expect(JSON.stringify(onPaste.mock.calls[0]![0].params ?? {})).not.toMatch(/99/)
    fireEvent.keyDown(f, { key: 'Escape' })
    expect(screen.queryByTestId('number-field-why')).toBeNull()
    fireEvent.change(f, { target: { value: '7' } })
    expect(screen.queryByTestId('number-field-why')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /고친 대로 작품에 붙이기/ }))
    expect(Object.values(onPaste.mock.calls[1]![0].params ?? {}).map((o) => Object.values(o as object)).flat()).toContain(7)
  })
})

describe('조각 작업대 — 값 칸 Esc·빈칸(CW-903 4차)', () => {
  it('맞는 값을 친 뒤 Esc = 고치기 시작 전 값으로 되돌림(붙일 값에도) · 빈칸은 "비우면 바뀌지 않아요"', () => {
    const onPaste = vi.fn()
    render(<FragmentBench item={item([])} onPaste={onPaste} onClose={() => {}} />)
    const f = screen.getAllByLabelText(/Tension/)[0]! as HTMLInputElement
    fireEvent.change(f, { target: { value: '7' } })
    fireEvent.keyDown(f, { key: 'Escape' })
    expect(f.value).toBe('2.5')
    fireEvent.click(screen.getByRole('button', { name: /고친 대로 작품에 붙이기/ }))
    expect(JSON.stringify(onPaste.mock.calls[0]![0].params ?? {})).not.toMatch(/:7\b/)
    fireEvent.change(f, { target: { value: '' } })
    expect(screen.getByTestId('number-field-why').textContent).toMatch(/비우면 바뀌지 않아요 — 그대로 2\.5/)
  })
})

