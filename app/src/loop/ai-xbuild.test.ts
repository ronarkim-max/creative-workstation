/** AI-XBUILD-01: 답에서 세 프로그램 짓기 단계를 떼어 검사 · 이어지지 않은 앱은 짓지 않고 이유 · 앱 안 단계는 기존 검사 그대로. 등급: unit */
import { describe, expect, it } from 'vitest'
import { blenderSpec, describeXBuild, maxSpec, splitXBuild, tdPlugOps, tdSpec } from './ai-xbuild.ts'
import { withXBuild } from './ai-xbuild-plan.ts'
import { planWorld } from './ai-world.ts'
import { aiCanvasProject } from './templates.ts'
import { createDocumentStore } from '../model/history.ts'

const td = { ops: [{ name: 'n1', type: 'noiseTOP', pars: [{ name: 'amp', expr: "op('/cw_probe/sound')['sound'] / 10" }] }, { name: 'lv', type: 'levelTOP', inputs: ['n1'] }], root: 'lv', listen: ['sound'] }
const max = { name: '숨', listen: 'sound', input: 'sc', objects: [{ name: 'sc', type: 'scale', args: [0, 20, 110, 440] }, { name: 'osc', type: 'cycle~' }, { name: 'out', type: 'dac~' }], links: [{ from: 'sc', to: 'osc' }, { from: 'osc', to: 'out' }] }
const blender = { edits: [{ op: 'obj-add', kind: 'uv-sphere', name: 'Breath', location: [0, 0, 1] }, { op: 'mod-add', object: 'Breath', type: 'WAVE', name: 'Wave' }], beat: { track: 'kick', min: 0.1, max: 0.9 }, toSound: { param: 'index', min: 1, max: 10 } }

describe('AI-XBUILD-01 짓기 단계', () => {
  it('splitXBuild: blender·td·max 단계를 떼고 나머지(앱 안)는 그대로', () => {
    const raw = JSON.stringify({ summary: 's', steps: [{ add: 'expr', as: 'law', code: 'sin(t)' }, { blender }, { td }, { max }] })
    const x = splitXBuild(raw)
    expect(x.found).toBe(true); expect(x.problems).toEqual([])
    expect(JSON.parse(x.rest).steps).toEqual([{ add: 'expr', as: 'law', code: 'sin(t)' }])
    expect(x.spec.blender?.edits).toHaveLength(2); expect(x.spec.td?.root).toBe('lv'); expect(x.spec.max?.objects).toHaveLength(3)
    expect(splitXBuild('not json').found).toBe(false)
  })
  it('모양 검사: 빼기 편집·모르는 편집·TOP 아닌 끝·뒤 이름 잇기·위험한 식·모르는 Max 종류·$없는 범위 거절', () => {
    expect(blenderSpec({ edits: [{ op: 'obj-remove', object: 'Branches' }] })).toMatch(/빼기/)
    expect(blenderSpec({ edits: [{ op: 'run-python', code: 'x' }] })).toMatch(/구조 편집이 아니에요/)
    expect(blenderSpec({ beat: { track: 'kick', min: 0.9, max: 0.1 } })).toMatch(/beat/)
    expect(tdSpec({ ops: [{ name: 'l', type: 'lfoCHOP' }] })).toMatch(/TOP/)
    expect(tdSpec({ ops: [{ name: 'a', type: 'noiseTOP', inputs: ['b'] }, { name: 'b', type: 'levelTOP' }] })).toMatch(/앞에 나온/)
    expect(tdSpec({ ops: [{ name: 'a', type: 'noiseTOP', pars: [{ name: 'amp', expr: "__import__('os')" }] }] })).toMatch(/식/)
    expect(maxSpec({ name: 'x', listen: 'sound', objects: [{ name: 'j', type: 'js' }] })).toMatch(/type/)
    expect(maxSpec({ name: 'x', listen: 'nope', objects: [{ name: 'f', type: 'flonum' }] })).toMatch(/listen/)
  })
  it('tdPlugOps: 다리 꽂기 모양(우리 이름 공간 /cw_ai/ · 식은 expression)', () => {
    const t = tdSpec(td); if (typeof t === 'string') throw new Error(t)
    const p = tdPlugOps(t)
    expect(p.root).toBe('/cw_ai/lv'); expect(p.ops[1]!.inputs).toEqual(['/cw_ai/n1']); expect(p.ops[0]!.pars[0]).toMatchObject({ mode: 'expression', expr: "op('/cw_probe/sound')['sound'] / 10" })
  })
  it('describeXBuild: 이어지지 않은 앱은 ready:false와 이유(지어내지 않음)', () => {
    const d = describeXBuild({ blender: true, td: false, max: false })
    expect(d.apps.find((a) => a.app === 'td')).toMatchObject({ ready: false }); expect(d.apps.find((a) => a.app === 'blender')!.ready).toBe(true)
    expect(Object.keys(d.steps)).toEqual(['blender', 'td', 'pd', 'max']) // PD-LITE-01: 앱 안 Pd 단계 더함
    expect(d.apps.find((a) => a.app === 'pd')!.ready).toBe(true)
  })
  it('withXBuild parse: 앱 안 단계는 planWorld 검사 · 이어지지 않은 앱은 짓지 않고 xskipped · 앱 안 단계가 없으면 고쳐 묻기', () => {
    const base = createDocumentStore(aiCanvasProject()).getCommittedState()
    const world = { td: null, blender: null, max: null, ableton: null }
    const parse = (raw: string, b: typeof base) => planWorld(raw, b, world)
    const x = withXBuild({}, parse, { blender: true, td: true, max: false })
    expect(x.graph.build.apps.map((a) => a.app)).toEqual(['blender', 'td', 'max', 'pd']) // PD-LITE-01: 앱 안 Pd 더함
    const result = 'node-result'
    const ok = x.parse(JSON.stringify({ summary: 's', steps: [{ add: 'expr-voice', as: 'v', code: 'sin(2*pi*110*t)' }, { connect: { from: '$v.out', to: `${result}.audio` } }, { blender }, { td }, { max }] }), base)
    if (!ok.ok) throw new Error(ok.problems.join(' / '))
    expect(ok.xbuild?.blender).toBeTruthy(); expect(ok.xbuild?.td).toBeTruthy(); expect(ok.xbuild?.max).toBeNull()
    expect(ok.xskipped?.map((s) => s.app)).toEqual(['max']); expect(ok.summary).toMatch(/함께 지을 앱/)
    const only = x.parse(JSON.stringify({ summary: 's', steps: [{ td }] }), base)
    expect(only.ok).toBe(false); if (!only.ok) expect(only.problems[0]).toMatch(/앱 안 노드/)
    const bad = x.parse(JSON.stringify({ summary: 's', steps: [{ add: 'expr', as: 'a' }, { td: { ops: [{ name: 'x', type: 'scriptDAT' }] } }] }), base)
    expect(bad.ok).toBe(false); if (!bad.ok) expect(bad.problems[0]).toMatch(/TouchDesigner 짓기/)
  })
})
