// CW-506: 잘린 외부 입력을 유지(다른 곳에 이음)·제거(비움 = 0)·대체(고정 값)로 다룰 때, 작업대에서 미리 본 것과 붙인 것이 같아야 한다.
// 찾은 결함(11-14): 작업대의 고정 값이 "고친 대로 붙이기"에서 말없이 빠졌음 → 같은 "고정 값" 식 노드로 넣음. 등급 unit.
import { describe, expect, it } from 'vitest'
import { executeTransaction } from '../model/commands.ts'
import { extractRule } from './object.ts'
import { simExampleProject, SIM_NODE_TEMPLATE_ID as SIM } from './particles.ts'
import { closureOf } from './closure.ts'
import { buildAssembly, buildFragmentPaste, fragmentProject, socketKey } from './cut.ts'

const setup = () => {
  const p = simExampleProject(), ids = [SIM], json = extractRule(p, ids), closure = closureOf(p, ids, json, 1)
  return { p, json, closure, key: socketKey(SIM, 'force') }
}
const apply = (p: ReturnType<typeof simExampleProject>, ops: Parameters<typeof executeTransaction>[1]['ops']) => {
  const r = executeTransaction({ document: p, revision: 0 }, { id: 't', label: 't', origin: 'user', ops }); if (!r.ok) throw new Error(r.error.message); return r.state.document
}
const inputOf = (doc: ReturnType<typeof simExampleProject>, nodeId: string, portId: string) => {
  const e = Object.values(doc.composition.edges).find((x) => x.target.nodeId === nodeId && x.target.portId === portId)
  return e ? doc.composition.nodes[e.source.nodeId] : undefined
}

describe('CW-506 잘린 입력: 유지 · 제거 · 대체', () => {
  it('대체: 작업대에서 넣은 고정 값이 미리 보기와 붙인 것 모두에 같은 식 노드로 들어감', () => {
    const { p, json, closure, key } = setup()
    expect(closure.sockets.map((s) => socketKey(s.nodeId, s.portId))).toEqual([key])
    const preview = fragmentProject(json, closure, { sockets: { [key]: 0.7 } }).project
    expect(inputOf(preview, SIM, 'force')?.code?.source).toBe('0.7')
    const paste = buildFragmentPaste(p, json, { sockets: { [key]: 0.7 } }, 'x1', [], { closure })
    const doc = apply(p, paste.ops), to = paste.idOf.get(SIM)!
    const src = inputOf(doc, to, 'force')
    expect(src?.code?.source).toBe('0.7'); expect(src?.label).toBe('고정 값 → Force')
    expect(inputOf(doc, SIM, 'force')?.id).toBe('node-mapper') // 원래 작품의 연결은 그대로
  })
  it('제거: 비우면 붙인 것의 그 입력은 비어 있음(지어서 잇지 않음 = 0) · 옛 호출(목록 없음)도 같음', () => {
    const { p, json, closure } = setup()
    for (const how of [{ closure }, {}]) {
      const paste = buildFragmentPaste(p, json, {}, 'x2', [], how)
      expect(inputOf(apply(p, paste.ops), paste.idOf.get(SIM)!, 'force')).toBeUndefined()
    }
  })
  it('유지(다른 곳에 이음)가 고정 값보다 이김 — 남는 고정 값 노드 없음', () => {
    const { p, json, closure, key } = setup()
    const a = buildAssembly(p, json, { sockets: { [key]: 0.7 } }, closure, { sockets: { [key]: { nodeId: 'node-mapper', portId: 'out' } } }, 'x3', [])
    const doc = apply(p, a.ops)
    expect(inputOf(doc, a.idOf.get(SIM)!, 'force')?.id).toBe('node-mapper')
    expect(Object.values(doc.composition.nodes).some((n) => n.label.startsWith('고정 값'))).toBe(false)
  })
  it('숫자로 못 채우는 입력에 값을 넣으면 붙이지 않고 이유를 말함(작품 그대로)', () => {
    const { p, json, closure, key } = setup()
    const bad = { sockets: closure.sockets.map((s) => ({ ...s, domain: 'image' })) }
    expect(() => buildFragmentPaste(p, json, { sockets: { [key]: 1 } }, 'x4', [], { closure: bad })).toThrow(/고정 숫자를 넣을 수 없어요/)
    expect(() => buildFragmentPaste(p, json, { sockets: { [key]: Number.NaN } }, 'x5', [], { closure })).toThrow(/숫자가 아니에요/)
  })
})
