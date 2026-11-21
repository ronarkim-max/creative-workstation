/**
 * MESH-01: 네 프로그램 그물 — 앱은 그림·소리를 만들지 않고, 프로그램끼리 서로 움직인다. 등급: unit(가짜 구조·가짜 프로그램 반응).
 * 확인하는 뜻: 받은 구조에 있는 것만 · 고리가 프로그램을 지나 닫힘(Live→TD→Max→Blender→Live) + 갈래(Blender→TD) · 앱 그래프 자체엔 고리 없음 ·
 * 받지 못한 값은 지어내지 않음 · 프로그램 반응을 흉내 낸 몇 바퀴에서 값이 실제로 돌며 변함 · 실행 취소 한 번.
 */
import { describe, expect, it } from 'vitest'
import { isMeshRead, isMeshWrite, meshChoice, meshLoops, meshOps, meshStep } from './mesh.ts'
import { aiCanvasProject } from './templates.ts'
import { createDocumentStore } from '../model/history.ts'
import { validateProject } from '../model/validate.ts'
import { zeroDelayCycleEdges } from './control-graph.ts'
import { parseProject, serializeProject } from '../model/session.ts'
import type { TdOp, TdStructure } from './td-structure.ts'

const op = (o: Partial<TdOp> & Pick<TdOp, 'path' | 'name' | 'family'>): TdOp => ({ type: 'x', x: 0, y: 0, inputs: [], refs: [], pars: [], ...o })
const par = (name: string, label: string, value: number) => ({ name, label, value, mode: 'constant' as const })
const td: TdStructure = { v: 1, root: '/cw_probe/out_picture', ops: [
  op({ path: '/cw_probe/motion', name: 'motion', family: 'CHOP', chans: ['motion'], pars: [par('const0name', 'Name', 0), par('const0value', 'Value', 1)] }), // 실제 TD 2025 이름
  op({ path: '/cw_probe/spin', name: 'spin', family: 'CHOP', chans: ['motion'], inputs: ['/cw_probe/motion'] }),
] }
const max: TdStructure = { v: 1, root: '/max', ops: [
  op({ path: '/max/rule_in', name: 'flonum', family: 'BOX', pars: [par('value', '값', 0)] }),
  op({ path: '/max/o16', name: 'scale 0. 1. 48. 84.', family: 'BOX', inputs: ['/max/rule_in'] }),
  op({ path: '/max/o17', name: 'mtof', family: 'BOX', inputs: ['/max/o16'] }),
  op({ path: '/max/freq', name: 'flonum', family: 'BOX', inputs: ['/max/o17'], pars: [par('value', '값', 220)] }),
] }
const blender: TdStructure = { v: 1, root: '/CW_Probe', ops: [op({ path: '/CW_Probe', name: 'CW_Probe', family: 'OBJ', pars: [par('rotation_euler_z', 'Rotation (rad) Z', 0)] })] }
const ableton: TdStructure = { v: 1, root: '/live', ops: [
  op({ path: '/live/t1/d0', name: 'Producer_Pal', family: 'DEVICE', pars: [par('p0', 'live.button', 0)] }),
  op({ path: '/live/r0/d0', name: 'Reverb', family: 'DEVICE', pars: [par('p0', 'Device On', 1), par('p1', 'Predelay', 0.3), par('p2', 'Decay Time', 0.5)] }),
] }

function built(c = meshChoice({ td, max, blender, ableton })) {
  const p = aiCanvasProject('네 프로그램 그물'), store = createDocumentStore(p)
  const { ops, links } = meshOps(p, c, 't1')
  const r = store.dispatch({ id: 'mesh', label: '그물', origin: 'user', ops })
  if (!r.ok) throw new Error(r.error.message)
  return { p, store, links, doc: store.getSnapshot().document }
}

describe('MESH-01 네 프로그램 그물', () => {
  it('받은 실제 구조로 받기·보내기 고르기: TD motion→spin · Max rule_in→freq · Blender 돌기 · Live 장치 노브(다리 장치 빼고)', () => {
    const c = meshChoice({ td, max, blender, ableton })
    expect(c.writes.td?.b).toEqual({ program: 'td-par', path: '/cw_probe/motion', par: 'const0value', label: 'motion · 돌기 빠르기', expect: { type: 'x', family: 'CHOP', valueType: 'number' } }) // I119-B: 잇는 순간 본 대상의 모습
    expect(c.reads.td?.b).toEqual({ program: 'td', path: '/cw_probe/spin', chan: 'motion', expect: { type: 'x', family: 'CHOP' } })
    expect(c.writes.max?.b.path).toBe('/max/rule_in'); expect(c.reads.max?.b.path).toBe('/max/freq')
    expect(c.reads.live?.b).toMatchObject({ path: '/live/r0/d0', par: 'p1' })
    expect(c.writes.live).toBeUndefined() // LIVE-HANG: Live는 받기만(보내면 Live가 멈춤 — 실제 PC 세 번)
    expect(c.missing).toEqual({})
  })
  it('작품: 앱 그림·소리 노드 없음 · 고리가 프로그램을 지나 닫힘 + 갈래 · 앱 그래프엔 0-지연 고리 없음 · 저장·열기 · 실행 취소 한 번', () => {
    const { p, store, links, doc } = built()
    expect(validateProject(doc)).toEqual([])
    expect(doc.composition.nodeOrder.map((id) => doc.composition.nodes[id]!.kind).filter((k) => k === 'visual' || k === 'audio')).toEqual([])
    expect(links).toEqual([['live', 'td'], ['td', 'max'], ['max', 'blender'], ['blender', 'td']])
    expect(meshLoops(doc).map((l) => l.join('>'))).toContain('blender>td>max')
    expect(zeroDelayCycleEdges(doc.composition).size).toBe(0)
    const back = parseProject(serializeProject(doc)); expect(back.ok && serializeProject(back.document)).toBe(serializeProject(doc))
    store.undo(); expect(serializeProject(store.getSnapshot().document)).toBe(serializeProject(p))
  })
  it('지어내지 않음: 받지 못한 받기가 닿는 보내기는 보내지 않음', () => {
    const { doc } = built()
    const id = (pre: string) => doc.composition.nodeOrder.find((x) => x.startsWith(pre))!
    const only = meshStep(doc, new Map([[id('node-mesh-live-in'), 0.5]]), 0)
    expect(only.map((w) => w.binding.program)).toEqual([]) // TD 보내기는 Live와 Blender 둘 다 받아야 함
    const some = meshStep(doc, new Map([[id('node-mesh-td-in'), 2.25]]), 0)
    expect(some).toEqual([{ nodeId: id('node-mesh-max-out'), binding: { program: 'max', path: '/max/rule_in', par: 'value', label: 'rule_in', expect: { type: 'x', family: 'BOX', valueType: 'number' } }, value: 0.25 }]) // spin 2.25 → 소수 0.25
  })
  it('서로 움직임: 프로그램 반응(TD는 쌓고 · Max는 scale→mtof · Blender·Live는 받은 값 그대로)을 흉내 내 20바퀴 — 값이 돌며 계속 변하고 고리를 끊으면 멈춤', () => {
    const run = (cut: boolean) => {
      const { doc } = built()
      const nodes = doc.composition.nodes, ids = doc.composition.nodeOrder
      const R = (k: string) => ids.find((x) => x.startsWith(`node-mesh-${k}-in`))!
      const state = { tdSpeed: 1, spin: 0, rule: 0, freq: 220, rot: 0, knob: 0.3 }
      const hist: number[] = []
      for (let k = 0; k < 20; k++) {
        state.spin += state.tdSpeed * 0.1
        const raw = new Map([[R('td'), state.spin], [R('max'), state.freq], [R('blender'), state.rot], [R('live'), state.knob]])
        for (const w of meshStep(doc, raw, k * 0.1)) {
          const prog = nodes[w.nodeId]!.external!.program
          if (cut && prog === 'blender') continue
          if (prog === 'td-par') state.tdSpeed = w.value
          if (prog === 'max') { state.rule = w.value; state.freq = 440 * 2 ** ((48 + 36 * w.value - 69) / 12) }
          if (prog === 'blender') state.rot = w.value
          if (prog === 'ableton') state.knob = w.value
        }
        hist.push(state.tdSpeed)
      }
      return hist
    }
    const loop = run(false)
    expect(new Set(loop.slice(5).map((v) => v.toFixed(3))).size).toBeGreaterThan(3) // TD 빠르기가 고리를 돌아 계속 바뀜
    expect(loop).not.toEqual(run(true)) // Max→Blender를 끊으면 다른 움직임
  })
  it('정직: 없는 프로그램은 빼고 이유 — 받기·보내기 노드 표시가 맞음', () => {
    const c = meshChoice({ td, max: null, blender, ableton: null })
    expect(c.missing.max).toContain('Max 구조'); expect(c.missing.live).toContain('Live 구조')
    const { doc, links } = built(c)
    expect(links).toEqual([['blender', 'td']])
    expect(doc.composition.nodeOrder.filter((id) => isMeshRead(doc.composition.nodes[id])).length).toBe(2)
    expect(doc.composition.nodeOrder.filter((id) => isMeshWrite(doc.composition.nodes[id])).length).toBe(2)
  })
})
