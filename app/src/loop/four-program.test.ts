/**
 * FOUR-01: 네 프로그램의 실제 구조(모양은 각 다리 snapshot과 같은 가짜) → 한 작품. 등급: unit.
 * 확인하는 뜻: 받은 구조에 있는 것만 쓴다 · Max 계산은 실제 상자 사슬 그대로 옮겨져 소리 쪽에서 계산된다 · 작품이 실행되고 소리·3D가 나온다 ·
 * TD swarm → Blender 잇기가 작품 문서에 들어간다 · 한 번에 실행 취소 · 없는 프로그램은 쓰지 않고 이유를 말한다.
 */
import { describe, expect, it } from 'vitest'
import { chooseFour, fourParts, fourProgramOps, FOUR_IDS, FOUR_VOICE } from './four-program.ts'
import { aiCanvasProject } from './templates.ts'
import { createDocumentStore } from '../model/history.ts'
import { validateProject } from '../model/validate.ts'
import { runOutputs } from './ai-observe.ts'
import { analyzeExecution } from '../model/execution.ts'
import { runExpr, exprParsed } from '../model/expr.ts'
import { linksOf } from '../model/links.ts'
import type { TdOp, TdStructure } from './td-structure.ts'

const op = (o: Partial<TdOp> & Pick<TdOp, 'path' | 'name' | 'family'>): TdOp => ({ type: o.family.toLowerCase(), x: 0, y: 0, inputs: [], refs: [], pars: [], ...o })
const ableton: TdStructure = { v: 1, root: '/live', ops: [
  op({ path: '/live/t1/d0', name: 'Producer_Pal', family: 'DEVICE', pars: [{ name: 'p0', label: 'live.button', value: 0, mode: 'constant' }] as never }), // 다른 도구의 연결 장치: 쓰지 않음
  op({ path: '/live/song', name: 'Song', family: 'SONG', pars: [{ name: 'tempo', label: 'Tempo', value: 120, mode: 'constant' }] as never }),
  op({ path: '/live/t0/d0', name: 'Auto Filter', family: 'DEVICE', pars: [{ name: 'p0', label: 'Device On', value: 1, mode: 'constant' }, { name: 'p1', label: 'Frequency', value: 64, mode: 'constant' }] as never }),
] }
// 실제 브리지 패치의 규칙 자리(integrations/live-max/creative_workstation_bridge.maxpat)와 같은 모양 + 옮길 수 없는 소리 상자
const max: TdStructure = { v: 1, root: '/max', ops: [
  op({ path: '/max/rule_in', name: 'flonum', type: 'flonum', family: 'BOX' }),
  op({ path: '/max/o9', name: 'scale 0. 1. 48. 84.', type: 'scale', family: 'BOX', inputs: ['/max/rule_in'] }),
  op({ path: '/max/o10', name: 'mtof', type: 'mtof', family: 'BOX', inputs: ['/max/o9'] }),
  op({ path: '/max/freq', name: 'flonum', type: 'flonum', family: 'BOX', inputs: ['/max/o10'] }),
  op({ path: '/max/osc', name: 'cycle~', type: 'cycle~', family: 'BOX', inputs: ['/max/freq'] }),
] }
const td: TdStructure = { v: 1, root: '/cw_probe/out_picture', ops: [
  op({ path: '/cw_probe/swarm', name: 'swarm', family: 'CHOP', chans: ['swarm'] }),
  op({ path: '/cw_probe/out_picture', name: 'out_picture', family: 'TOP' }),
] }
const blender: TdStructure = { v: 1, root: '/CW_Probe', ops: [
  op({ path: '/CW_Probe', name: 'CW_Probe', family: 'OBJ', pars: [{ name: 'scale_x', label: 'Scale X', value: 1, mode: 'constant' }, { name: 'rotation_euler_z', label: 'Rotation (rad) Z', value: 0.2, mode: 'constant' }] as never }),
] }

describe('FOUR-01 네 프로그램 한 작품', () => {
  it('넷 다 이어졌으면 넷 다 씀 — Live 노브(켜기 스위치 아님) · Max 실제 상자 사슬 · TD swarm → Blender 돌기', () => {
    const c = chooseFour({ td, blender, ableton, max })
    expect(c.live).toEqual({ path: '/live/t0/d0', par: 'p1', label: 'Auto Filter · Frequency' })
    expect(c.max).toMatchObject({ boxes: ['scale 0. 1. 48. 84.', 'mtof'], inputPath: '/max/rule_in' })
    expect(c.route).toMatchObject({ from: { path: '/cw_probe/swarm', chan: 'swarm' }, to: { path: '/CW_Probe', par: 'rotation_euler_z' }, inMin: 0, inMax: 1, outMin: 0.2 })
    expect(Object.values(c.report).every((r) => r.used)).toBe(true)
  })

  it('지은 작품: 올바르고 · 실행되고 · 3D가 나오고 · Max가 이어져 있으면 소리 계산은 Max만(앱은 같은 계산을 안 함, DEDUP) · 한 번에 실행 취소', () => {
    const p = aiCanvasProject('네 프로그램 작품'), store = createDocumentStore(p)
    const c = chooseFour({ td, blender, ableton, max })
    const { ops } = fourProgramOps(p, c, { lo: 0, hi: 127 }, 'route-four-1')
    const r = store.dispatch({ id: 'four', label: '네 프로그램 작품', origin: 'user', ops })
    if (!r.ok) throw new Error(r.error.message)
    const doc = store.getSnapshot().document
    expect(validateProject(doc)).toEqual([])
    const nodes = doc.composition.nodes
    expect(nodes[FOUR_IDS.max]).toBeUndefined() // scale → mtof는 Max 안에서만(앱이 또 계산하지 않음)
    expect(nodes[FOUR_IDS.voice]).toBeUndefined()
    expect(c.report.max.text).toContain('Max가 직접 계산')
    expect(linksOf(doc).routes.map((x) => x.id)).toEqual(['route-four-1'])
    expect(linksOf(doc).blenderToTd).toBe(true)
    const ex = analyzeExecution(doc.composition)
    expect(ex.ok && ex.executable).toBe(true)
    const seen = runOutputs(doc, 2)
    expect(seen.outputs.some((x) => x.values.some((v) => v !== x.values[0]))).toBe(true)
    expect(fourParts(doc).map((x) => x.program)).toEqual(expect.arrayContaining(['live', 'app', 'td', 'blender']))
    store.undo()
    expect(store.getSnapshot().document.composition.nodeOrder).toEqual(p.composition.nodeOrder)
    expect(linksOf(store.getSnapshot().document).routes).toEqual([])
  })

  it('Max가 없으면 그 계산은 앱이 맡음(하나뿐이라 두 번이 아님) — 소리 높이는 같은 식(scale → mtof)', () => {
    const p = aiCanvasProject(), store = createDocumentStore(p)
    const c = chooseFour({ td, blender, ableton, max: null })
    const r = store.dispatch({ id: 'x', label: 'x', origin: 'user', ops: fourProgramOps(p, c, null, 'r').ops })
    if (!r.ok) throw new Error(r.error.message)
    const nodes = store.getSnapshot().document.composition.nodes
    for (const v of [0, 0.5, 1]) expect(runExpr(nodes[FOUR_IDS.max]!.code!.source, v, 0).value).toBeCloseTo(440 * 2 ** ((48 + 36 * v - 69) / 12), 9)
    expect(exprParsed(FOUR_VOICE).ok).toBe(true)
    const seen = runOutputs(store.getSnapshot().document, 2)
    expect(seen.pcm.has(FOUR_IDS.voice)).toBe(true)
  })

  it('정직: 받은 구조가 없는 프로그램은 쓰지 않고 이유 · Max 없으면 우리 식이라고 이름에 씀', () => {
    const c = chooseFour({ td: null, blender, ableton: null, max: null })
    expect(c.live).toBeNull(); expect(c.max).toBeNull(); expect(c.route).toBeNull()
    expect(c.report.live.used).toBe(false); expect(c.report.max.text).toContain('Max 구조')
    expect(c.report.blender.text).toContain('swarm')
    const p = aiCanvasProject(), { ops } = fourProgramOps(p, c, null, 'r')
    const store = createDocumentStore(p), r = store.dispatch({ id: 'x', label: 'x', origin: 'user', ops })
    if (!r.ok) throw new Error(r.error.message)
    expect(store.getSnapshot().document.composition.nodes[FOUR_IDS.max]!.label).toContain('Max 없음')
  })
})
