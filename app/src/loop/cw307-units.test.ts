/**
 * CW-307 "연결이 실제 입력 신호를 보존/변환하는 범위가 정확하고 0-delay loop·불명 단위는 침묵 속에서 정상화하지 않는다" — 단위 변환 표시.
 * 등급: unit(진짜 조절 그래프 계산 + 연결 한 줄의 말). 확인하는 뜻: 같은 차원의 다른 단위(ms → s)로 이어도 결과 바퀴는 값을 **그대로** 넘기고(몰래 ×0.001 안 함),
 * 화면이 쓰는 말(edgeUnitNote)이 그 사실과 맞는 배율을 말한다. 식 노드를 사이에 넣으면 실제로 그 배율이 곱해진다. 모르는 단위·같은 단위는 아무 말도 지어내지 않는다.
 */
import { describe, expect, it } from 'vitest'
import { executeTransaction, type Op } from '../model/commands.ts'
import { analyzeExecution } from '../model/execution.ts'
import { createSeedProject } from '../model/seed.ts'
import type { Project } from '../model/types.ts'
import { edgeUnitNote } from '../model/units.ts'
import { controlAt } from './control-graph.ts'
import { exprNode } from './templates.ts'

const apply = (p: Project, ops: Op[]) => { const r = executeTransaction({ document: p, revision: 0 }, { id: 'x', label: 'x', origin: 'user', ops }); if (!r.ok) throw new Error(r.error.message); return r.state.document }
/** 상수 300(ms라고 적힌 출력) → 받는 식 노드의 입력(s라고 적힘) */
function build(viaFactor?: number) {
  const src = exprNode('src', '300'), dst = exprNode('dst', 'x'), mid = exprNode('mid', `x * ${viaFactor ?? 1}`)
  ;(src.ports.find((q) => q.id === 'out') as { unit?: string }).unit = 'ms'
  ;(dst.ports.find((q) => q.id === 'in') as { unit?: string }).unit = 's'
  const ops: Op[] = [{ type: 'node.add', args: { node: src, position: { x: 0, y: 0 } } }, { type: 'node.add', args: { node: dst, position: { x: 200, y: 0 } } }]
  if (viaFactor === undefined) ops.push({ type: 'edge.connect', args: { edge: { id: 'e', source: { nodeId: 'src', portId: 'out' }, target: { nodeId: 'dst', portId: 'in' } } } })
  else ops.push({ type: 'node.add', args: { node: mid, position: { x: 100, y: 0 } } }, { type: 'edge.connect', args: { edge: { id: 'e1', source: { nodeId: 'src', portId: 'out' }, target: { nodeId: 'mid', portId: 'in' } } } }, { type: 'edge.connect', args: { edge: { id: 'e2', source: { nodeId: 'mid', portId: 'out' }, target: { nodeId: 'dst', portId: 'in' } } } })
  return apply(createSeedProject(), ops)
}

describe('CW-307 단위가 다른 연결', () => {
  it('ms → s 연결: 실행은 되지만 값은 그대로 넘어간다(300이 0.3이 되지 않음) — 화면의 말이 그 사실과 맞는 배율을 말한다', () => {
    const p = build()
    const ex = analyzeExecution(p.composition); if (!ex.ok) throw new Error('구조 오류')
    expect(ex.edges.find((e) => e.edgeId === 'e')!.reasons).toEqual([]) // 같은 차원 — 막지 않음
    expect(controlAt(p, 'dst', 'in', 1)).toBe(300) // 몰래 바꾸지 않음
    const note = edgeUnitNote('ms', 's')!
    expect(note.kind).toBe('convert'); expect(note.factor).toBeCloseTo(0.001, 12)
    expect(note.text).toContain('값은 그대로 넘어가요'); expect(note.text).toContain('x * 0.001')
    // 그 말대로 식 노드를 사이에 넣으면 실제로 맞는다
    expect(controlAt(build(note.factor), 'dst', 'in', 1)).toBeCloseTo(0.3, 12)
  })
  it('같은 단위·모르는 단위·한쪽이 비어 있으면 아무 말도 지어내지 않는다 · 차원이 다르면 실행되지 않는다고 말한다(실행 판정과 같음)', () => {
    expect(edgeUnitNote('s', 's')).toBeNull(); expect(edgeUnitNote('control-ticks', 's')).toBeNull(); expect(edgeUnitNote(undefined, 's')).toBeNull(); expect(edgeUnitNote('ratio', undefined)).toBeNull()
    expect(edgeUnitNote('Hz', 'm')).toMatchObject({ kind: 'mismatch' }); expect(edgeUnitNote('Hz', 'm')!.text).toContain('실행되지 않아요')
    expect(edgeUnitNote('%', 'ratio')).toMatchObject({ kind: 'convert' }); expect(edgeUnitNote('kHz', 'Hz')!.text).toContain('x * 1000')
  })
})
