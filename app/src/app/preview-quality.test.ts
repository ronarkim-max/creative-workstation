/** PD-12 GAP-024 가벼운 미리보기. 등급: unit(결과 바퀴와 같은 SimLive.step). */
import { describe, expect, it } from 'vitest'
import { serializeProject } from '../model/session.ts'
import { firstArtworkProject } from '../loop/artwork.ts'
import { FORM_NODE_TEMPLATE_ID as FORM } from '../loop/form3d.ts'
import { SIM_NODE_TEMPLATE_ID as SIM } from '../loop/particles.ts'
import { previewProject } from './preview-quality.ts'

const val = (p: ReturnType<typeof firstArtworkProject>, id: string, q: string) => p.composition.nodes[id]!.params.find((x) => x.id === q)!.base

describe('가벼운 미리보기 = 결과 화면 문서에만 상한', () => {
  it('둘 다 원래면 같은 문서 그대로(복사 없음)', () => {
    const p = firstArtworkProject()
    expect(previewProject(p, { d3: 'full', particles: 'full' })).toBe(p)
  })
  it('3D 가볍게 = detail 3까지 · 입자 가볍게 = 개수 1/3(최소 60) · 원래 작품은 그대로', () => {
    const p = firstArtworkProject(), before = serializeProject(p)
    const light = previewProject(p, { d3: 'light', particles: 'light' })
    expect(val(light, FORM, 'detail')).toBe(Math.min(val(p, FORM, 'detail'), 3))
    expect(val(light, SIM, 'count')).toBe(Math.max(Math.min(val(p, SIM, 'count'), 60), Math.round(val(p, SIM, 'count') / 3)))
    expect(val(light, SIM, 'count')).toBeLessThan(val(p, SIM, 'count'))
    expect(serializeProject(p)).toBe(before)
  })
  it('하나만 가볍게 고르면 그것만', () => {
    const p = firstArtworkProject(), l = previewProject(p, { d3: 'light', particles: 'full' })
    expect(val(l, SIM, 'count')).toBe(val(p, SIM, 'count'))
  })
})
