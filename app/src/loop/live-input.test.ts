/**
 * PD-08A A3: Live 값 → 작품 입력. 등급: unit(결과 바퀴와 같은 SimLive.step). Live 쪽 watch는 desktop/bridges.test.cjs(가짜 Live).
 */
import { afterEach, describe, expect, it } from 'vitest'
import { executeTransaction, type Op } from '../model/commands.ts'
import { analyzeExecution } from '../model/execution.ts'
import { validateProject } from '../model/validate.ts'
import { parseProject, serializeProject } from '../model/session.ts'
import type { Project } from '../model/types.ts'
import { firstArtworkProject } from './artwork.ts'
import { FORM_NODE_TEMPLATE_ID as FORM } from './form3d.ts'
import { SimLive } from './sim-live.ts'
import { liveInputNode, liveInputTargets, liveInputs, normalized } from './live-input.ts'
import { replayOf } from '../model/replay.ts'

const IN = 'node-live-input-a'
const edge = (id: string, s: string, sp: string, t: string, tp: string): Op => ({ type: 'edge.connect', args: { edge: { id, source: { nodeId: s, portId: sp }, target: { nodeId: t, portId: tp } } } })
function apply(p: Project, ops: Op[]): Project { const r = executeTransaction({ document: p, revision: 0 }, { id: 'x', label: 'Live 값', origin: 'user', ops }); if (!r.ok) throw new Error(r.error.message); return r.state.document }
const withInput = () => apply(firstArtworkProject(), [{ type: 'node.add', args: { node: liveInputNode(IN, { path: '/live/t0/d0', par: 'p1', label: 'Operator · Filter Freq' }, 0, 1), position: { x: 0, y: 900 } } }, edge('e-in', IN, 'value', FORM, 'push')])

afterEach(() => liveInputs.reset())

describe('Live 값은 작품의 입력(읽기만) — 값이 오면 3D가 그 값으로 움직이고, 안 오면 0', () => {
  it('구조 검사·실행 판정 통과 · 저장/다시 열기 그대로 · 다시 돌리기엔 기록이 필요하다고 말함', () => {
    const p = withInput()
    expect(validateProject(p)).toEqual([])
    const ex = analyzeExecution(p.composition); expect(ex.ok && ex.executable).toBe(true)
    const back = parseProject(serializeProject(p)); if (!back.ok) throw new Error(back.error.message)
    expect(back.document.composition.nodes[IN]!.external).toEqual({ program: 'ableton', path: '/live/t0/d0', par: 'p1', label: 'Operator · Filter Freq' })
    expect(replayOf(p.composition.nodes[IN]!).grade).toBe('needs-record')
    expect(liveInputTargets(p)).toEqual([{ id: IN, path: '/live/t0/d0', par: 'p1' }])
  })
  it('받은 값이 있으면 결과 바퀴가 그 값을 읽어 3D 표면이 달라짐 · 판이 틀린 값·오래된 값은 버림', () => {
    const p = withInput(), run = (feed: number | null) => {
      const book = new SimLive(), e: number[] = []
      book.externalInput = (id) => liveInputs.valueFor(p, id)
      liveInputs.reset(); const rev = liveInputs.setOrder(liveInputTargets(p))
      let t = 0
      for (let k = 0; k < 90; k++) { t += 1 / 30; if (feed !== null) liveInputs.values({ rev, values: [feed] }); e.push(book.step(p, t, 1 / 30).get(`${FORM}:energy`) ?? 0) }
      return e
    }
    const none = run(null), high = run(0.9)
    expect(none.some((v, i) => Math.abs(v - high[i]!) > 1e-6)).toBe(true)
    liveInputs.reset(); const rev = liveInputs.setOrder(liveInputTargets(p))
    liveInputs.values({ rev: rev + 1, values: [0.5] }) // 다른 판
    expect(liveInputs.valueFor(p, IN)).toBeUndefined()
    liveInputs.values({ rev, values: [0.5] }, 1000)
    expect(liveInputs.valueFor(p, IN, 1500)).toBe(0.5)
    expect(liveInputs.valueFor(p, IN, 4000)).toBeUndefined() // 2초 넘게 안 옴
  })
  it('0..1 범위는 사람이 바꾸는 값(잘라 내지 않음)', () => {
    const n = liveInputNode('x', { path: '/live', par: 'tempo', label: '템포' }, 20, 999)
    expect(normalized(n, 509.5)).toBeCloseTo(0.5, 9)
    n.params[0]!.base = 100; n.params[1]!.base = 140
    expect(normalized(n, 160)).toBeCloseTo(1.5, 9)
  })
  it('Live 입력이 아닌 source가 external을 가지면 여전히 거절(TD·Blender 값은 external 노드에서만)', () => {
    const p = withInput(), bad = structuredClone(p)
    bad.composition.nodes[IN]!.effects = ['pure']
    expect(validateProject(bad).some((x) => x.code === 'invalid-links')).toBe(true)
  })
})
