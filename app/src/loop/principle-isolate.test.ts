/**
 * ISOLATE-01 — 복잡한 프로젝트에서 고른 원리 하나만 잘라 내기.
 * 등급: unit. Max = 새로 지은 복잡한 패치(principle-complex.fixture — 정답은 짓는 쪽이 따로 적음) + 우리 Max 뜻 모형(실제 Max 아님).
 * Blender = 손으로 적은 GN 그룹 모양(사이드카가 읽어 주는 꼴) — 진짜 bpy로 지은 복잡한 파일·값 대조는 tools/combine-measure.ts(측정)·python 시험.
 */
import { describe, expect, it } from 'vitest'
import { evalSlice, isolateGnFrame, isolateGnResult, isolateMaxOutput, isolateMaxSubpatch } from './principle-isolate.ts'
import { MAX_COMPLEX } from './principle-complex.fixture.ts'
import { intakeMaxpat } from './maxpat-capability.ts'
import { modelChain } from './maxpat-rule.ts'
import { mapOfMaxpat } from './principle-map.ts'
import type { GnGroup, GnNode } from './blend-sidecar.ts'

const xs = [-3, -1, -0.25, 0, 0.5, 1.75, 4]

describe('Max: 출력 하나·하위 패치 이름으로 고르면 그 값에 닿는 상자만(정답과 같음) · 새 패치가 혼자 돌고 값이 같음', () => {
  for (const c of MAX_COMPLEX()) {
    it(`${c.name}(상자 ${c.boxCount}개)`, () => {
      expect(c.boxCount).toBeGreaterThanOrEqual(90)
      const r = intakeMaxpat(c.text, `${c.name}.maxpat`); if (!r.ok) throw new Error(r.error)
      const kept = new Set<string>()
      for (const o of c.outputs) {
        const iso = isolateMaxOutput(r.analysis, c.text, o.output); if ('error' in iso) throw new Error(iso.error)
        expect(iso.boxes, `출력 ${o.k}`).toEqual(o.boxes)
        expect(iso.kept.boxes).toBeLessThan(iso.kept.of / 2)
        iso.boxes.forEach((b) => kept.add(b))
        const ri = intakeMaxpat(iso.text, 'iso.maxpat'); if (!ri.ok) throw new Error(ri.error)
        expect(mapOfMaxpat(ri.analysis).independence.verdict).toBe('standalone')
        for (const x of xs) expect(modelChain(ri.analysis, iso.target!, x)).toBe(modelChain(r.analysis, iso.target!, x))
        if (o.subpatch) {
          const bySub = isolateMaxSubpatch(r.analysis, c.text, o.subpatch); if ('error' in bySub) throw new Error(bySub.error)
          expect(bySub.boxes).toEqual(o.subBoxes)
        }
      }
      expect(c.dead.filter((d) => kept.has(d))).toEqual([]) // 방해 사슬·시계·셈은 어디에도 안 들어감
      expect(c.outputs.some((o) => o.viaBus) && c.outputs.some((o) => o.shared) && c.outputs.some((o) => o.subpatch)).toBe(true)
    })
  }
  it('원본 글은 그대로 · 없는 이름·없는 상자는 이유', () => {
    const c = MAX_COMPLEX()[0]!, before = c.text, r = intakeMaxpat(c.text, 'a.maxpat'); if (!r.ok) throw new Error(r.error)
    isolateMaxOutput(r.analysis, c.text, c.outputs[0]!.output)
    expect(c.text).toBe(before)
    expect(isolateMaxSubpatch(r.analysis, c.text, '없는-이름')).toHaveProperty('error')
    expect(isolateMaxOutput(r.analysis, c.text, '/obj-99999')).toHaveProperty('error')
  })
})

// ───── Blender: 사이드카가 읽어 주는 모양으로 적은 작은 그룹 ─────
const sock = (index: number, dir: 'in' | 'out', type = 'VALUE', value?: number, name = String(index)) => ({ name, index, dir, type, linked: false, editable: true, ...(value !== undefined ? { value } : {}) })
const math = (name: string, op: string, vals: [number, number, number], frame?: string): GnNode => ({ name, type: 'ShaderNodeMath', label: '', location: [0, 0], operation: op, clamped: false, inputs: vals.map((v, i) => sock(i, 'in', 'VALUE', v)), outputs: [sock(0, 'out')], ...(frame ? { frame } : {}) })
const link = (from: string, fi: number, to: string, ti: number) => ({ from: { node: from, socket: String(fi), dir: 'out' as const, index: fi }, to: { node: to, socket: String(ti), dir: 'in' as const, index: ti } })
function group(): GnGroup {
  const nodes: GnNode[] = [
    { name: 'In', type: 'NodeGroupInput', label: '', location: [0, 0], inputs: [], outputs: [sock(0, 'out', 'GEOMETRY', undefined, 'Geometry'), sock(1, 'out', 'VALUE', undefined, 'x'), sock(2, 'out', 'VALUE', undefined, 'speed')] },
    { name: 'Time', type: 'GeometryNodeInputSceneTime', label: '', location: [0, 0], inputs: [], outputs: [sock(0, 'out', 'VALUE', undefined, 'Seconds'), sock(1, 'out', 'VALUE', undefined, 'Frame')] },
    math('A1', 'MULTIPLY', [0, 1.5, 0.5], '원리 · 흔들림'), math('A2', 'SINE', [0, 0.5, 0.5], '원리 · 흔들림'),
    math('B1', 'ADD', [0, 0, 0.5], '원리 · 당김'), math('B2', 'MULTIPLY_ADD', [0, 0.3, 0], '원리 · 당김'),
    math('D1', 'TANH', [0, 0.5, 0.5]),
    { name: 'Lift_0', type: 'ShaderNodeCombineXYZ', label: '', location: [0, 0], inputs: [sock(0, 'in', 'VALUE', 0), sock(1, 'in', 'VALUE', 0), sock(2, 'in', 'VALUE', 0)], outputs: [sock(0, 'out', 'VECTOR')] },
    { name: 'Lift_1', type: 'ShaderNodeCombineXYZ', label: '', location: [0, 0], inputs: [sock(0, 'in', 'VALUE', 0), sock(1, 'in', 'VALUE', 0), sock(2, 'in', 'VALUE', 0)], outputs: [sock(0, 'out', 'VECTOR')] },
    { name: 'Noise', type: 'ShaderNodeTexNoise', label: '', location: [0, 0], inputs: [], outputs: [sock(0, 'out', 'VALUE')] },
    { name: 'Lift_2', type: 'ShaderNodeCombineXYZ', label: '', location: [0, 0], inputs: [sock(0, 'in', 'VALUE', 0), sock(1, 'in', 'VALUE', 0), sock(2, 'in', 'VALUE', 0)], outputs: [sock(0, 'out', 'VECTOR')] },
  ]
  const links = [link('In', 1, 'A1', 0), link('A1', 0, 'A2', 0), link('A2', 0, 'Lift_0', 2),
    link('A1', 0, 'B1', 0), link('In', 2, 'B1', 1), link('B1', 0, 'B2', 0), link('Time', 0, 'B2', 2), link('B2', 0, 'Lift_1', 2),
    link('A2', 0, 'D1', 0), link('Noise', 0, 'Lift_2', 2)]
  return { name: 'G', nodes, links, interface: [{ name: 'x', index: 0, type: 'NodeSocketFloat', dir: 'in' }, { name: 'speed', index: 1, type: 'NodeSocketFloat', dir: 'in' }] }
}

describe('Blender: 결과 하나·Frame 이름으로 고르면 그 값에 닿는 수학 노드만', () => {
  it('결과 하나 — 나눠 쓴 노드는 들어가고, 안 이어진 방해(D1)는 빠짐 · 입력·Scene Time까지', () => {
    const g = group(), r = isolateGnResult(g, 'Lift_1'); if ('error' in r) throw new Error(r.error)
    expect(r.nodes).toEqual(['A1', 'B1', 'B2']); expect(r.inputs).toEqual(['x', 'speed']); expect(r.time).toBe(true)
    expect(r.spec.nodes.map((n) => n.id)).toEqual(['A1', 'B1', 'B2']) // 앞 노드가 먼저
    expect(evalSlice(r.spec, { x: 2, speed: 0.5 }, 0.25)).toBeCloseTo(((2 * 1.5) + 0.5) * 0.3 + 0.25, 5)
    const r0 = isolateGnResult(g, 'Lift_0'); if ('error' in r0) throw new Error(r0.error)
    expect(r0.nodes).toEqual(['A1', 'A2']); expect(r0.time).toBe(false)
  })
  it('원리 이름(Frame) — Frame 밖에서 나눠 써도 그 원리의 끝 하나에서 거슬러 감', () => {
    const g = group(), f = isolateGnFrame(g, '원리 · 흔들림'); if ('error' in f) throw new Error(f.error)
    expect(f.nodes).toEqual(['A1', 'A2'])
    const b = isolateGnFrame(g, '원리 · 당김'); if ('error' in b) throw new Error(b.error)
    expect(b.nodes).toEqual(['A1', 'B1', 'B2'])
    expect(isolateGnFrame(g, '없는 원리')).toHaveProperty('error')
  })
  it('끝이 둘인 Frame · 수학이 아닌 노드에서 오는 값은 지어내지 않고 이유', () => {
    const g = group(); for (const n of g.nodes) if (n.name === 'D1') n.frame = '원리 · 흔들림'
    g.links = g.links.filter((l) => !(l.from.node === 'A2' && l.to.node === 'Lift_0'))
    g.links.push(link('A1', 0, 'Lift_0', 2))
    // 흔들림 Frame 안: A1 → A2 → D1 (A2의 끝은 D1) — 끝 하나(D1)
    const ok = isolateGnFrame(g, '원리 · 흔들림'); if ('error' in ok) throw new Error(ok.error)
    expect(ok.nodes).toEqual(['A1', 'A2', 'D1'])
    g.nodes.push(math('A3', 'COSINE', [0, 0.5, 0.5], '원리 · 흔들림')); g.links.push(link('A1', 0, 'A3', 0))
    expect(isolateGnFrame(g, '원리 · 흔들림')).toMatchObject({ error: expect.stringContaining('끝') })
    expect(isolateGnResult(g, 'Lift_2')).toMatchObject({ error: expect.stringContaining('수학 노드가 아닌') })
  })
})
