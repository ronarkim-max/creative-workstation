/** TRACE-01 식 그림 레이어 기여(측정) — 빼고 다시 그려 차이를 봄. 가려진 레이어는 0, 몫은 만들지 않음. */
import { describe, expect, it } from 'vitest'
import { createSeedProject } from '../model/seed.ts'
import { executeTransaction, type Op } from '../model/commands.ts'
import { exprPictureNode } from './expr-picture.ts'
import { layerContributions } from './picture-contribution.ts'
import type { Project } from '../model/types.ts'

type B = { mode: 'add' | 'over' | 'multiply' | 'screen' | 'difference'; opacity: number }
const run = (d: Project, ops: Op[]) => { const r = executeTransaction({ document: d, revision: 1 }, { id: 't', label: 't', origin: 'user', ops }); if (!r.ok) throw new Error(r.error.message); return r.state.document }
function withLayers(sources: string[], blends: (B | null)[]): Project {
  let d = createSeedProject()
  d = run(d, sources.map((src, i) => ({ type: 'node.add', args: { node: exprPictureNode(`pic-${i}`, src), position: { x: 0, y: 600 + i * 100 } } })))
  sources.forEach((_, i) => { d = run(d, [{ type: 'edge.connect', args: { edge: { id: `e-${i}`, source: { nodeId: `pic-${i}`, portId: 'out' }, target: { nodeId: 'node-result', portId: 'image' } }, ...(i === 0 ? { replace: true } : { layer: true }) } }]) })
  blends.forEach((b, i) => { if (b) d = run(d, [{ type: 'edge.layer.set', args: { edgeId: `e-${i}`, layer: b } }]) })
  return d
}

describe('TRACE-01 식 그림 레이어 기여', () => {
  it('덮기 100%로 위에 덮인 아래 레이어는 빼도 그대로(0) · 위 레이어는 달라짐 — 등급은 측정', () => {
    const p = withLayers(['sin(20 * u)', '0.8 * cos(14 * v + t)'], [null, { mode: 'over', opacity: 1 }])
    const c = layerContributions(p)
    expect(c.map((x) => x.grade)).toEqual(['measured', 'measured'])
    expect(c[0]!.changedShare).toBe(0)
    expect(c[0]!.why).toContain('빼도 그림이 그대로')
    expect(c[1]!.changedShare!).toBeGreaterThan(0.5)
    expect(c[1]!.meanDiff!).toBeGreaterThan(0)
  })
  it('더하기로 쌓으면 둘 다 기여 · 불투명도 0인 레이어는 0 · 그릴 수 없는 식은 이유(지어내지 않음)', () => {
    const p = withLayers(['sin(20 * u)', '0.8 * cos(14 * v + t)', '0.5', 'sin(('], [null, { mode: 'add', opacity: 1 }, { mode: 'add', opacity: 0 }, { mode: 'add', opacity: 1 }])
    const c = layerContributions(p)
    expect(c[0]!.changedShare!).toBeGreaterThan(0); expect(c[1]!.changedShare!).toBeGreaterThan(0)
    expect(c[2]!.changedShare).toBe(0)
    expect(c[3]).toMatchObject({ meanDiff: null, changedShare: null }); expect(c[3]!.why).toContain('잴 수 없음')
    expect(JSON.stringify(c)).not.toMatch(/share":\s*1\.0*[1-9]/)
  })
})
