/**
 * PD-05 첫 조각(인수 시험 B의 계산 부분): 작품 1에서 3D 표면 파동 법칙을 뜯어(입자는 잘라서) → 법칙을 고쳐 → 같은 작품의 **소리**에 다시 잇는다.
 * 전체 작품의 실제 소리 변조가 새 원인(붙인 표면의 출렁임)을 따르고, 원래 작품은 그대로. 등급: unit(같은 결과 바퀴 함수).
 */
import { describe, expect, it } from 'vitest'
import { executeTransaction } from '../model/commands.ts'
import { serializeProject } from '../model/session.ts'
import { firstArtworkProject } from './artwork.ts'
import { FORM_NODE_TEMPLATE_ID as FORM } from './form3d.ts'
import { SIM_NODE_TEMPLATE_ID as SIM } from './particles.ts'
import { SimLive, liveFormIds } from './sim-live.ts'
import { rulesFor } from './object.ts'
import { assemblyTargets, buildAssembly, cutFragment, fragmentOutlets } from './cut.ts'
import { runOutputs, observeChange } from './ai-observe.ts'
import { traceControl } from './control-graph.ts'

const warm = () => { const p = firstArtworkProject(), book = new SimLive(); let t = 0; for (let i = 0; i < 120; i++) { t += 1 / 60; book.step(p, t, 1 / 60) } book.lastT = t; return { p, book } }
const sel = { particles: [], shapes: [], form: [{ nodeId: FORM, key: '4|5', vertex: 0 }] }

describe('뜯은 표면 법칙을 소리에 다시 잇기', () => {
  const { p, book } = warm(), r = rulesFor(p, sel)
  const frag = cutFragment(p, r.producers, r.ruleNodes, [], { cutOut: [SIM, 'node-sensor-noise', 'node-mapper', 'node-osc-beat'], carry: [FORM] }, 0, book)
  it('조각 = 표면 노드 하나 + 잘린 입력(push·pulse·field), 내보낼 수 있는 출력 energy·ripple', () => {
    expect(frag.nodes).toEqual([FORM])
    expect(frag.closure.sockets.map((s) => s.portId).sort()).toEqual(['field', 'pulse', 'push'])
    expect(fragmentOutlets(frag.ruleJson).map((o) => o.portId)).toEqual(['energy', 'ripple'])
    expect(assemblyTargets(p).some((t) => t.nodeId === 'node-audio-fm' && t.portId === 'mod')).toBe(true)
  })
  it('붙이고 잇기(실행 취소 한 번): 바람 → 붙인 표면.push, 붙인 표면.energy → 소리 mod. 전체 작품의 소리가 실제로 바뀌고 새 원인을 따른다', () => {
    const a = buildAssembly(p, frag.ruleJson, { params: { [FORM]: { tension: 12, damping: 0.6 } } }, frag.closure,
      { sockets: { [`${FORM}.push`]: { nodeId: 'node-mapper', portId: 'out' } }, outlets: { [`${FORM}.energy`]: { nodeId: 'node-audio-fm', portId: 'mod' } } }, 'x1', frag.state)
    const pasted = a.idOf.get(FORM)!
    expect(a.after.composition.nodes[pasted]!.params.find((q) => q.id === 'tension')!.base).toBe(12)
    expect(liveFormIds(a.after)).toContain(pasted) // 그림에 안 이어도 소리로 결과에 닿으므로 돈다
    expect(traceControl(a.after, 'node-audio-fm', 'mod', true).nodes).toContain(pasted)
    const before = runOutputs(p, 4).outputs.find((o) => o.what === '소리 변조 지수')!.values, after = runOutputs(a.after, 4).outputs.find((o) => o.what === '소리 변조 지수')!.values
    expect(after).not.toEqual(before)
    const seen = observeChange(p, a.after, 4)
    expect(seen.problems).toEqual([])
    expect(a.stateFor.get(pasted)?.kind).toBe('form') // 담은 상태는 붙인 노드에 넣을 준비
    // 실행 취소 한 번 = 한 트랜잭션, 원래 작품은 그대로
    const tx = executeTransaction({ document: p, revision: 0 }, { id: 'asm', label: 'asm', origin: 'user', ops: a.ops })
    expect(tx.ok).toBe(true)
    expect(serializeProject(p)).toBe(serializeProject(firstArtworkProject()))
  })
  it('담은 상태가 붙인 노드에 실제로 들어간다(장부가 생긴 다음 바퀴)', async () => {
    const { applyState } = await import('./cut.ts')
    const a = buildAssembly(p, frag.ruleJson, {}, frag.closure, { outlets: { [`${FORM}.energy`]: { nodeId: 'node-audio-fm', portId: 'mod' } } }, 'x2', frag.state)
    const pasted = a.idOf.get(FORM)!, b2 = new SimLive()
    b2.pendingState.set(pasted, { snap: a.stateFor.get(pasted)!, apply: applyState as never })
    b2.step(a.after, 1 / 60, 1 / 60)
    expect(b2.stateResults).toEqual([{ nodeId: pasted, ok: true }])
    const snapD = frag.state[0]!.data[0]!
    expect(Math.abs(b2.forms.get(pasted)!.form.d[11]! - snapD[11]!)).toBeLessThan(1e-3)
  })
})
