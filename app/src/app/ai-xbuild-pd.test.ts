/**
 * PD-LITE-01 AI 첫 짓기의 Pd 단계: 모양 검사 · 'Pd · AI' 트랙을 Blender 명령과 같은 한 칸에 · Blender 면적 → Pd [r 이름] 잇기 줄 ·
 * AI가 낸 패치가 진짜 앱 안 Pd(wasm)에서 그대로 지어짐. 등급: unit(Pd wasm 진짜 · Blender·데스크톱 없음).
 */
import { describe, expect, it } from 'vitest'
import { describeXBuild, pdSpec, splitXBuild } from '../loop/ai-xbuild.ts'
import { withXBuild } from '../loop/ai-xbuild-plan.ts'
import type { Op } from '../model/commands.ts'
import type { BlendLinkSpec } from '../model/blend.ts'
import type { MusicSection } from '../model/music.ts'
import { musicOrEmpty } from '../model/timeline.ts'
import { createDocumentStore } from '../model/history.ts'
import { aiCanvasProject } from '../loop/templates.ts'
import { planWorld } from '../loop/ai-world.ts'
import { withPdOps } from './ai-xbuild-run.ts'
import { probeGraph } from './pd-bridge.ts'

const pd = { statements: ['obj 20 20 r cw_area', 'obj 20 50 osc~', 'obj 20 80 *~ 0.1', 'obj 20 110 dac~', 'connect 0 0 1 0', 'connect 1 0 2 0', 'connect 2 0 3 0', 'connect 2 0 3 1'], area: { name: 'cw_area', min: 110, max: 880 } }

describe('PD-LITE-01 AI 짓기 Pd 단계', () => {
  it('splitXBuild·pdSpec: pd 단계를 떼고 모양 검사(머리말·__send·이름·범위)', () => {
    const x = splitXBuild(JSON.stringify({ summary: 's', steps: [{ add: 'expr', as: 'a', code: 'sin(t)' }, { pd }] }))
    expect(x.problems).toEqual([]); expect(x.spec.pd?.statements).toHaveLength(8); expect(x.spec.pd?.area).toEqual(pd.area)
    expect(pdSpec({ statements: [] })).toMatch(/1~400/)
    expect(pdSpec({ statements: ['__send x 1'] })).toMatch(/__send/)
    expect(pdSpec({ statements: ['rm -rf /'] })).toEqual(expect.any(String))
    expect(pdSpec({ statements: ['obj 0 0 osc~'], area: { name: '1bad', min: 0, max: 1 } })).toMatch(/pd.area/)
    expect(pdSpec({ statements: ['obj 0 0 osc~;'], area: { name: 'a', min: 2, max: 1 } })).toMatch(/min < max/)
    expect(pdSpec({ statements: ['obj 0 0 osc~;'] })).toEqual({ statements: ['obj 0 0 osc~'], area: null })
  })
  it('describeXBuild: Pd는 앱 안이라 늘 ready(따로 안 알려도) · 문법에 pd 단계', () => {
    const d = describeXBuild({ blender: false, td: false, max: false })
    expect(d.apps.find((a) => a.app === 'pd')?.ready).toBe(true); expect(d.steps.pd).toMatch(/r cw_pitch/)
    const base = createDocumentStore(aiCanvasProject()).getCommittedState()
    const world = { td: null, blender: null, max: null, ableton: null }
    const x = withXBuild({}, (raw: string, b: typeof base) => planWorld(raw, b, world), { blender: false, td: false, max: false })
    const o = x.parse(JSON.stringify({ summary: 's', steps: [{ add: 'expr-voice', as: 'v', code: 'sin(2*pi*110*t)' }, { connect: { from: '$v.out', to: 'node-result.audio' } }, { pd }] }), base)
    if (!o.ok) throw new Error(o.problems.join(' / '))
    expect(o.xbuild?.pd?.statements).toHaveLength(8); expect(o.xskipped).toBeUndefined(); expect(o.summary).toMatch(/Pure Data/)
  })
  it('withPdOps: Blender 명령의 음악에 Pd 트랙을 더하고 면적 → Pd [r 이름] 줄 · Blender 없으면 지금 음악에 music.set', async () => {
    const music: MusicSection = musicOrEmpty(createDocumentStore(aiCanvasProject()).getSnapshot().document)
    const links: BlendLinkSpec = { inputs: [], outputs: [{ id: 'o1', measure: 'area', object: 'Branches', target: { trackId: 't', moduleId: 'm', param: 'index' }, map: { inMin: 0, inMax: 10, outMin: 1, outMax: 12 } }] }
    const blender: Op[] = [{ type: 'music.set', args: { music } }, { type: 'blend.links', args: { nodeId: 'n', links } }] as Op[]
    const r = withPdOps(blender, { ...pd }, music)
    expect(r.ok).toBe(true); if (!r.ok) return
    expect(r.ops).toHaveLength(2)
    const m = (r.ops[0]!.args as { music: MusicSection }).music, t = m.tracks.find((x) => x.pd)!
    expect(t.name).toBe('Pd · AI'); expect(t.pd!.patch.split('\n').filter(Boolean)).toHaveLength(8)
    const out = (r.ops[1]!.args as { links: BlendLinkSpec }).links.outputs
    expect(out).toHaveLength(2); expect(out[1]).toMatchObject({ measure: 'area', object: 'Branches', target: { trackId: t.id, moduleId: 'pd', param: 'cw_area' }, map: { inMin: 0, inMax: 10, outMin: 110, outMax: 880 } })
    expect(r.text).toMatch(/Branches 면적 → Pd \[r cw_area\]/)
    const alone = withPdOps([], { ...pd }, music)
    expect(alone.ok && alone.ops.map((o) => o.type)).toEqual(['music.set'])
    expect(alone.ok && alone.text).toMatch(/Blender 면적이 없어/)
    // AI 패치가 진짜 앱 안 Pd에서 그대로 지어짐(상자 4 · 선 4 · 모두 만들어짐)
    const g = await probeGraph(t.pd!.patch)
    expect(g?.objects.map((o) => o.text)).toEqual(['r cw_area', 'osc~', '*~ 0.1', 'dac~'])
    expect(g?.objects.every((o) => o.ok)).toBe(true); expect(g?.connections).toHaveLength(4)
  })
})
