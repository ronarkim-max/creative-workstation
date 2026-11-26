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
