/**
 * APP-RUN-01 — 외부 앱 편집 탭은 '세부 수정'을 눌렀을 때만 열리고, 닫아도 앱 실행·연결은 그대로(사용자 2026-11-16 07:41).
 * 진짜 StructureArea · 진짜 structureStores · 진짜 structureTabRequest. 데스크톱 다리는 가짜(실행·연결 함수가 하나도 불리지 않아야 함).
 */
import { act, fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { StructureArea } from './structure-area.tsx'
import { structureStores, structureTabRequest, type TdStructure } from '../loop/td-structure.ts'
import { editTabs } from '../loop/edit-tabs.ts'

const td: TdStructure = { v: 1, root: '/project1/out1', ops: [{ path: '/project1/out1', name: 'out1', type: 'nullTOP', family: 'TOP', x: 0, y: 0, inputs: [], refs: [], pars: [] }] }
const bl: TdStructure = { v: 1, root: '/Scene', ops: [{ path: '/Scene', name: 'Scene', type: 'SCENE', family: 'COMP', x: 0, y: 0, inputs: [], refs: [], pars: [] }] }
/** 앱 실행·연결을 건드리는 다리 함수 — 탭을 열고 닫아도 하나도 불리면 안 됨 */
const runAndLink = { appRunStart: vi.fn(), appRunStop: vi.fn(), stopTdPicture: vi.fn(), startTdPicture: vi.fn(), stopBlenderPicture: vi.fn(), startBlenderPicture: vi.fn(), stopMaxBridge: vi.fn(), stopTdLink: vi.fn() }

beforeEach(() => {
  editTabs.reset()
  structureStores.td.set(null); structureStores.blender.set(null); structureStores.max.set(null); structureStores.ableton.set(null)
  Object.values(runAndLink).forEach((f) => f.mockClear())
  ;(window as unknown as { creativeConnections?: unknown }).creativeConnections = { ...runAndLink }
})

const tab = (name: string) => screen.queryByRole('button', { name, exact: true } as never)

describe('APP-RUN-01 편집 탭 — 세부 수정을 누를 때만 · 닫아도 연결 유지', () => {
  it('앱이 이어져도 평소엔 편집 탭이 없고, 띠에 "연결 유지"와 "세부 수정"만', () => {
    act(() => { structureStores.td.set(td) })
    render(<StructureArea ours={<p>우리 것</p>} />)
    expect(tab('TouchDesigner 실제 구조')).toBeNull()
    expect(screen.getByRole('status', { name: 'TouchDesigner 연결 유지' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'TouchDesigner 실제 구조 · 세부 수정' })).toBeInTheDocument()
    expect(screen.getByText('우리 것')).toBeVisible()
  })

  it('세부 수정 → 그 편집 탭이 열리고 골라짐 → 닫기 → 탭만 사라지고 연결 유지 표시는 그대로 · 실행·연결 함수는 안 불림', () => {
    act(() => { structureStores.td.set(td) })
    render(<StructureArea ours={<p>우리 것</p>} />)
    fireEvent.click(screen.getByRole('button', { name: 'TouchDesigner 실제 구조 · 세부 수정' }))
    expect(tab('TouchDesigner 실제 구조')).toHaveAttribute('aria-pressed', 'true')
    expect(screen.queryByRole('button', { name: 'TouchDesigner 실제 구조 · 세부 수정' })).toBeNull()
    expect(screen.getByRole('region', { name: 'TouchDesigner 구조' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '닫기 · TouchDesigner 편집' }))
    expect(tab('TouchDesigner 실제 구조')).toBeNull()
    expect(screen.queryByRole('region', { name: 'TouchDesigner 구조' })).toBeNull()
    expect(screen.getByRole('button', { name: '우리 구조' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('status', { name: 'TouchDesigner 연결 유지' })).toBeInTheDocument()
    expect(structureStores.td.get()).not.toBeNull() // 받은 구조(= 연결)도 그대로
    for (const f of Object.values(runAndLink)) expect(f).not.toHaveBeenCalled()
  })

  it('결과 요소의 세부 수정(structureTabRequest.open)이 그 앱 탭을 열고 그 단계로', () => {
    act(() => { structureStores.td.set(td); structureStores.blender.set(bl) })
    render(<StructureArea ours={<p>우리 것</p>} />)
    act(() => { structureTabRequest.open('blender', '/Scene') })
    expect(tab('Blender 실제 구조')).toHaveAttribute('aria-pressed', 'true')
    expect(tab('TouchDesigner 실제 구조')).toBeNull() // 누르지 않은 앱 탭은 안 열림
    expect(screen.getByRole('status', { name: 'TouchDesigner 연결 유지' })).toBeInTheDocument()
  })

  it('다른 탭을 보는 동안 닫아도 보던 탭은 그대로 · 결합 탭도 세부 수정으로만', () => {
    act(() => { structureStores.td.set(td); structureStores.blender.set(bl) })
    render(<StructureArea ours={<p>우리 것</p>} />)
    expect(tab('결합 · TD ⇄ Blender')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'TouchDesigner 실제 구조 · 세부 수정' }))
    fireEvent.click(screen.getByRole('button', { name: '결합 · TD ⇄ Blender · 세부 수정' }))
    expect(tab('결합 · TD ⇄ Blender')).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(screen.getByRole('button', { name: '닫기 · TouchDesigner 편집' }))
    expect(tab('결합 · TD ⇄ Blender')).toHaveAttribute('aria-pressed', 'true')
    expect(tab('TouchDesigner 실제 구조')).toBeNull()
  })

  it('연결이 끊기면(구조가 사라지면) 열어 둔 탭도 안 보이고, 다시 이어지면 다시 보임(연 것은 기억)', () => {
    act(() => { structureStores.td.set(td); structureStores.blender.set(bl) })
    render(<StructureArea ours={<p>우리 것</p>} />)
    fireEvent.click(screen.getByRole('button', { name: 'Blender 실제 구조 · 세부 수정' }))
    act(() => { structureStores.blender.set(null) })
    expect(tab('Blender 실제 구조')).toBeNull()
    act(() => { structureStores.blender.set(bl) })
    expect(tab('Blender 실제 구조')).toBeInTheDocument()
  })
})
