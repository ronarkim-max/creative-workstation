/**
 * R0-PICK-TRACE-01 (PT01~PT04) — 결과에서 고른 실제 Blender 물체 → "구조에서 보기" → 구조 화면이 **그 물체**를 고르고 값을 바로 보임.
 * 진짜 App · 진짜 BlenderPickPanel · 진짜 structureTabRequest · 진짜 StructureArea/TdStructureView · 진짜 구조 보관소를 그대로 돌린다.
 * 가짜는 화면 끝단 둘뿐: 결과 canvas(ResultStage — 누른 자리를 App의 onBlenderPick으로 넘기는 단추)와 그림 받는 층(ExternalPictureLayer —
 * "Blender 그림이 보임"을 알리는 단추). 다리 답은 진짜 다리 코드가 낸 답 파일(blender-pick.fixture.json). 등급: unit(jsdom) — 진짜 Blender 아님.
 */
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ReactNode } from 'react'
import type { blenderPickAt } from '../loop/blender-pick.ts'
import fixture from '../loop/blender-pick.fixture.json'

type PickAt = ReturnType<typeof blenderPickAt>
const AT: PickAt = {
  query: { kind: 'pixel', frame: { source: 'blender', frameId: 3, width: 960, height: 540, view: { x: 0, y: 0, w: 960, h: 540 }, receivedAt: 1, session: 1 }, x: 480, y: 270 },
  request: { frameId: 3, session: 1, u: 0.5, v: 0.5 },
}
vi.mock('./result-stage.tsx', () => ({ ResultStage: (p: { onBlenderPick?: (at: PickAt) => void; children?: ReactNode }) => <div>Clean result{p.onBlenderPick && <button onClick={() => p.onBlenderPick!(AT)}>Blender 그림 누르기(시험)</button>}{p.children}</div> }))
vi.mock('./structure.tsx', () => ({ StructureView: () => <div>Structure renderer</div> }))
vi.mock('./external-picture.tsx', async (orig) => ({
  ...(await orig<typeof import('./external-picture.tsx')>()),
  ExternalPictureLayer: (p: { which: string; onShowing?: (key: 'td' | 'blender', showing: boolean) => void }) => p.which === 'blender' ? <button onClick={() => p.onShowing?.('blender', true)}>Blender 그림 보임(시험)</button> : null,
}))
import { App } from './App.tsx'
import { structureStores, structureTabRequest, type TdOp, type TdStructure } from '../loop/td-structure.ts'

const obj = (name: string, pars: TdOp['pars'] = []): TdOp => ({ path: `/${name}`, name, type: 'MESH', family: 'OBJ', x: 0, y: 0, inputs: [], refs: [], pars })
const scene = (...ops: TdOp[]): TdStructure => ({ v: 1, root: '/Scene', ops: [...ops, { path: '/Scene', name: 'Scene', type: 'SCENE', family: 'COMP', x: 300, y: 0, inputs: ops.map((o) => o.path), refs: [], pars: [] }] })
const FRONT = obj('Front', [{ name: 'location_x', label: 'Location X', value: 1.25, mode: 'constant' }])
const BACK = obj('Back', [{ name: 'location_x', label: 'Location X', value: -7.5, mode: 'constant' }])

const answers: { exact: unknown } = fixture as never
/** 다리의 쓰기 함수들(있어야 구조 화면이 값을 고칠 수 있는 칸으로 보임 — 실기기와 같은 모양). 이 시험에서는 하나도 불리면 안 된다. */
const writes = { blenderSet: vi.fn(), blenderPlug: vi.fn(), blenderUnplug: vi.fn(), blenderBranch: vi.fn(), blenderUnbranch: vi.fn(), tdSet: vi.fn() }
const blenderPick = vi.fn(async () => ({ status: 'applied', data: answers.exact }))
beforeEach(() => {
  window.history.replaceState(null, '', '/?start=example')
  window.localStorage.clear() // 앞 시험이 남긴 보기(구조)를 기억하지 않게
  structureStores.blender.set(null); structureStores.td.set(null)
  Object.values(writes).forEach((f) => f.mockClear()); blenderPick.mockClear()
  ;(window as unknown as { creativeConnections?: unknown }).creativeConnections = { blenderPick, ...writes }
})

/** 결과 화면에서 Blender 그림이 보이고 → 그 그림을 눌러 Front를 고른 상태까지 */
const pickFront = async () => {
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'Blender 그림 보임(시험)' }))
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Blender 그림 누르기(시험)' })) })
  const panel = await screen.findByTestId('blender-pick')
  expect(panel).toHaveTextContent('고른 것 · Blender Front')
  return panel
}
/** 패널에서 그 경로 줄의 "구조에서 보기" */
const showInStructure = (panel: HTMLElement, path: string) => {
  const row = panel.querySelector<HTMLElement>(`li[data-path="${path}"]`)
  expect(row).not.toBeNull()
  fireEvent.click(within(row!).getByRole('button', { name: '세부 수정' }))
}
const params = () => document.querySelector<HTMLElement>('.td-params:not(.muted)')
const structure = () => screen.getByRole('region', { name: 'Blender 구조' })

describe('R0-PICK-TRACE-01 결과에서 고른 Blender 물체 → 구조에서 보기', () => {
  it('PT01: "구조에서 보기"가 Blender 실제 구조 탭을 열고 고른 그 물체(/Front)를 골라 실제 값을 바로 보인다 — 다시 찾아 누르지 않음', async () => {
    structureStores.blender.set(scene(FRONT, BACK))
    const panel = await pickFront()
    showInStructure(panel, '/Front')
    expect(screen.getByRole('button', { name: 'Blender 실제 구조' })).toHaveAttribute('aria-pressed', 'true')
    expect(params()).not.toBeNull()
    expect(within(params()!).getByText('/Front')).toBeInTheDocument()
    expect(params()).toHaveTextContent('Location X')
    expect(params()!.querySelector('input')).toHaveValue('1.25') // CW-903 11-22: 값 칸이 공통 숫자 칸(글 칸 · spinbutton)이 되어 값은 글
    expect(params()).not.toHaveTextContent('-7.5') // 다른 물체(Back)의 값이 아님
  })

  it('PT02: 다른 경로를 다시 요청하면 그 경로로, 같은 경로를 다시 요청해도 다시 그 물체로(요청마다 번호가 바뀜)', async () => {
    structureStores.blender.set(scene(FRONT, BACK))
    const panel = await pickFront()
    showInStructure(panel, '/Front')
    expect(within(params()!).getByText('/Front')).toBeInTheDocument()
    // 패널의 다른 줄(뒤에 가려진 Back)
    fireEvent.click(screen.getByRole('button', { name: '결과' }))
    showInStructure(screen.getByTestId('blender-pick'), '/Back')
    expect(within(params()!).getByText('/Back')).toBeInTheDocument()
    expect(params()!.querySelector('input')).toHaveValue('-7.5')
    // 같은 경로를 한 번 더(요청마다 번호가 바뀜)
    const before = structureTabRequest.get()!.n
    fireEvent.click(screen.getByRole('button', { name: '결과' }))
    showInStructure(screen.getByTestId('blender-pick'), '/Back')
    expect(structureTabRequest.get()!.n).toBe(before + 1)
    expect(within(params()!).getByText('/Back')).toBeInTheDocument()
  })

  it('PT02: 탭을 오가도 지난 요청이 되살아나 선택을 덮지 않는다', async () => {
    structureStores.blender.set(scene(FRONT, BACK))
    const panel = await pickFront()
    showInStructure(panel, '/Front')
    expect(within(params()!).getByText('/Front')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '우리 구조' }))
    expect(params()).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Blender 실제 구조' }))
    expect(params()).toBeNull() // 탭을 손으로 다시 열었을 뿐 — 지난 요청으로 다시 고르지 않음
    expect(structureTabRequest.get()?.path).toBeUndefined() // 요청은 한 번 쓰고 끝
    // 구조 → 결과 → 구조(같은 요청 번호)로 돌아와도 되살아나지 않음
    fireEvent.click(screen.getByRole('button', { name: '결과' })); fireEvent.click(screen.getByRole('button', { name: '구조' }))
    expect(params()).toBeNull()
  })

  it('PT02: 받은 구조에 그 경로가 없으면 아무것도 고르지 않고(다른 물체 값을 대신 보이지 않음) 없다고 말하며, 구조가 오면 그 물체를 고른다', async () => {
    structureStores.blender.set(scene(BACK)) // 앱이 가진 구조는 아직 옛것 — Front 없음
    render(<App />)
    // 패널은 구조에 있는 경로에만 단추를 주므로(없는 경로는 단추 자체가 없음), 요청이 낡은 경우 = 요청 뒤 구조가 바뀐 경우를 보관소로 만든다
    act(() => { structureTabRequest.open('blender', '/Front') })
    fireEvent.click(screen.getByRole('button', { name: '구조' }))
    expect(screen.getByRole('button', { name: 'Blender 실제 구조' })).toHaveAttribute('aria-pressed', 'true')
    expect(params()).toBeNull()
    expect(structure()).toHaveTextContent('/Front')
    expect(structure()).toHaveTextContent('받은 Blender 구조에 아직 없어요')
    expect(structure()).not.toHaveTextContent('-7.5')
    act(() => { structureStores.blender.set(scene(FRONT, BACK)) })
    expect(within(params()!).getByText('/Front')).toBeInTheDocument()
    expect(params()!.querySelector('input')).toHaveValue('1.25') // CW-903 11-22: 값 칸이 공통 숫자 칸(글 칸 · spinbutton)이 되어 값은 글
  })

  it('PT02: 기다리던 경로가 오기 전에 사람이 다른 것을 고르거나 탭을 바꾸면 그 요청은 버린다(나중에 선택을 빼앗지 않음)', async () => {
    structureStores.blender.set(scene(BACK))
    render(<App />)
    act(() => { structureTabRequest.open('blender', '/Front') })
    fireEvent.click(screen.getByRole('button', { name: '구조' }))
    fireEvent.click(screen.getByRole('button', { name: '우리 구조' }))
    fireEvent.click(screen.getByRole('button', { name: 'Blender 실제 구조' }))
    act(() => { structureStores.blender.set(scene(FRONT, BACK)) })
    expect(params()).toBeNull()
  })

  it('PT02: 출처가 다른 요청(TD)은 Blender 구조에서 같은 이름의 경로를 고르지 않는다', async () => {
    structureStores.blender.set(scene(FRONT, BACK))
    structureStores.td.set({ v: 1, root: '/out', ops: [{ path: '/out', name: 'out', type: 'nullTOP', family: 'TOP', x: 0, y: 0, inputs: [], refs: [], pars: [] }] })
    render(<App />)
    act(() => { structureTabRequest.open('td', '/Front') })
    fireEvent.click(screen.getByRole('button', { name: '구조' }))
    expect(screen.getByRole('button', { name: 'TouchDesigner 실제 구조' })).toHaveAttribute('aria-pressed', 'true')
    expect(params()).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Blender 실제 구조' }))
    expect(params()).toBeNull()
  })

  it('PT03: 출처만 여는 기존 요청(open(source))은 탭만 열고 아무것도 고르지 않는다', async () => {
    structureStores.blender.set(scene(FRONT, BACK))
    render(<App />)
    act(() => { structureTabRequest.open('blender') })
    fireEvent.click(screen.getByRole('button', { name: '구조' }))
    expect(screen.getByRole('button', { name: 'Blender 실제 구조' })).toHaveAttribute('aria-pressed', 'true')
    expect(params()).toBeNull()
    expect(structure()).not.toHaveTextContent('아직 없어요')
  })

  it('PT03: 고르기·구조로 가기는 읽기만 — 실행 취소 기록이 안 생기고, 다리에 값 쓰기를 부르지 않으며, 구조 보관소를 바꾸지 않는다', async () => {
    const s = scene(FRONT, BACK)
    structureStores.blender.set(s)
    const moments = structureStores.blender.moments().length
    const panel = await pickFront()
    showInStructure(panel, '/Front')
    expect(within(params()!).getByText('/Front')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '실행 취소' })).toBeDisabled()
    expect(blenderPick).toHaveBeenCalledTimes(1)
    for (const f of Object.values(writes)) expect(f).not.toHaveBeenCalled()
    expect(structureStores.blender.get()!.structure).toBe(s)
    expect(structureStores.blender.moments().length).toBe(moments)
  })
})

describe('R0-PICK-TEAR-01 결과에서 고른 Blender 물체 → 그 자리에서 라이브러리로 뜯기', () => {
  const tearButton = (panel: HTMLElement, path: string) => within(panel.querySelector<HTMLElement>(`li[data-path="${path}"]`)!).queryByRole('button', { name: '라이브러리로 뜯기' })

  it('고른 물체 줄의 "라이브러리로 뜯기"가 그 구조 단계를 지금 값 그대로 외부 조각으로 넣는다 — 결과 화면을 떠나지 않고, 다리 쓰기 0번', async () => {
    structureStores.blender.set(scene(FRONT, BACK))
    const panel = await pickFront()
    fireEvent.click(tearButton(panel, '/Front')!)
    expect(await screen.findByTestId('blender-pick-torn')).toHaveTextContent('뜯었어요 · Front (MESH) · 단계 1개 · 바깥 연결 0곳')
    expect(screen.getByTestId('blender-pick')).toBeInTheDocument() // 고른 것 패널이 그대로(구조 화면으로 가지 않음)
    const saved = JSON.stringify(Object.fromEntries(Object.keys(window.localStorage).map((k) => [k, window.localStorage.getItem(k)])))
    expect(saved).toContain('location_x') // 그 단계의 실제 값이 라이브러리에 남음
    expect(saved).toContain('1.25')
    expect(saved).not.toContain('-7.5') // 고르지 않은 물체(Back)의 값은 안 들어감
    Object.values(writes).forEach((f) => expect(f).not.toHaveBeenCalled())
    expect(blenderPick).toHaveBeenCalledTimes(1) // 뜯기가 Blender에 다시 묻지 않음
  })

  it('받은 구조에 그 물체가 없으면 뜯기 단추가 없다(없는 것을 뜯은 척하지 않음)', async () => {
    structureStores.blender.set(scene(BACK))
    const panel = await pickFront()
    expect(tearButton(panel, '/Front')).toBeNull()
    expect(screen.queryByTestId('blender-pick-torn')).toBeNull()
  })
})

