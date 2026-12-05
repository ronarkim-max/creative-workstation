/** Codex 7차: 그래프 이름과 노드 목록이 **같은 렌더에서 함께** 바뀌면 이름 바뀜의 '비움'이 노드 목록 정리에 덮이지 않음. 등급: unit(React 렌더 — GnGraph가 쓰는 useMeasuredDims 그대로). */
import { act, renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { useMeasuredDims } from './gn-measured.ts'
import type { GnNode } from '../loop/blend-sidecar.ts'

const node = (name: string): GnNode => ({ name, type: 'GeometryNodeGroup', label: '', location: [0, 0], inputs: [], outputs: [{ name: 'Geometry', index: 0, dir: 'out', type: 'GEOMETRY', linked: false, editable: false }] })
const boxes = (...ns: string[]) => ns.map((n) => ({ id: n, node: node(n) }))

describe('useMeasuredDims', () => {
  it('이름(G1 → G2)과 노드 목록을 한 번에 바꾸면: 같은 id·같은 모양이어도 G1의 크기를 G2에 안 넘김(빈 기억에서 시작)', () => {
    const { result, rerender } = renderHook(({ g, b }) => useMeasuredDims(g, b), { initialProps: { g: 'G1', b: boxes('Group Input', 'A') } })
    act(() => result.current.record([{ id: 'Group Input', width: 140, height: 80 }, { id: 'A', width: 160, height: 90 }]))
    expect(Object.keys(result.current.dims).sort()).toEqual(['A', 'Group Input'])
    rerender({ g: 'G2', b: boxes('Group Input', 'B') }) // 이름과 노드가 같은 렌더에서
    expect(result.current.dims, 'G1 기억이 남지 않음').toEqual({})
    act(() => result.current.record([{ id: 'B', width: 100, height: 50 }]))
    expect(Object.keys(result.current.dims)).toEqual(['B'])
  })
  it('같은 이름에서 노드를 빼면(측정 알림 없이) 그 노드 기억이 빠짐 · 바뀐 것 없으면 같은 물체', () => {
    const { result, rerender } = renderHook(({ g, b }) => useMeasuredDims(g, b), { initialProps: { g: 'G1', b: boxes('A', 'B') } })
    act(() => result.current.record([{ id: 'A', width: 1, height: 1 }, { id: 'B', width: 2, height: 2 }]))
    const before = result.current.dims
    rerender({ g: 'G1', b: boxes('A', 'B') }); expect(result.current.dims).toBe(before)
    rerender({ g: 'G1', b: boxes('A') }); expect(Object.keys(result.current.dims)).toEqual(['A'])
  })
})

describe('Codex 8차 — 옛 렌더의 record를 늦게 불러도 지금 기억을 안 지움', () => {
  it('G1 렌더의 record를 붙잡아 두었다가 G2에서 잰 뒤 부르면: 무시(G2 기억 그대로 · G1 것 안 섞임)', () => {
    const { result, rerender } = renderHook(({ g, b }) => useMeasuredDims(g, b), { initialProps: { g: 'G1', b: boxes('A') } })
    const old = result.current.record
    rerender({ g: 'G2', b: boxes('B') })
    act(() => result.current.record([{ id: 'B', width: 10, height: 10 }]))
    act(() => old([{ id: 'A', width: 99, height: 99 }]))
    rerender({ g: 'G2', b: boxes('B') })
    expect(result.current.dims).toEqual({ B: expect.objectContaining({ width: 10, height: 10 }) })
  })
  it('같은 그래프의 옛 노드 목록 record: 새로 잰 노드 기억은 그대로 · 옛 측정은 지금도 같은 모양인 노드에만', () => {
    const shaped = (n: string, linked: boolean) => ({ id: n, node: { ...node(n), outputs: [{ name: 'Geometry', index: 0, dir: 'out' as const, type: 'GEOMETRY', linked, editable: false }] } })
    const { result, rerender } = renderHook(({ g, b }) => useMeasuredDims(g, b), { initialProps: { g: 'G1', b: [shaped('A', false), shaped('B', false)] } })
    const old = result.current.record
    rerender({ g: 'G1', b: [shaped('A', false), shaped('B', true), shaped('C', false)] }) // B 모양 바뀜 · C 더함
    act(() => result.current.record([{ id: 'C', width: 30, height: 30 }]))
    act(() => old([{ id: 'A', width: 11, height: 11 }, { id: 'B', width: 22, height: 22 }]))
    rerender({ g: 'G1', b: [shaped('A', false), shaped('B', true), shaped('C', false)] })
    expect(Object.keys(result.current.dims).sort(), 'C 그대로 · A(같은 모양)만 · B(모양 바뀜)는 안 붙음').toEqual(['A', 'C'])
  })
})
