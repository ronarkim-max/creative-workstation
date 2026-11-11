import { describe, expect, it } from 'vitest'
import { recordedValueName, type Skill } from './skill.ts'

const par = (id: string, label: string) => ({ id, label })
const skill = (ops: unknown[]): Skill => ({ ops } as unknown as Skill)
const V = { role: 'node-form3d-99688686', paramId: 'tension' }

describe('도구 값 줄의 이름(F-7): 내부 이름 대신 노드·값 이름', () => {
  it('도구가 스스로 만드는 노드: 기록된 node.add의 이름과 값 이름으로 — 내부 이름은 exact에 그대로 남는다', () => {
    const s = skill([{ type: 'node.add', args: { node: { id: V.role, label: '3D 형태', params: [par('tension', '표면 당김'), par('damping', '잦아듦')] }, position: { x: 0, y: 0 } } }, { type: 'param.set', args: { nodeId: V.role, paramId: 'tension', base: 0.4 } }])
    expect(recordedValueName(s, V)).toEqual({ text: '3D 형태 · 표면 당김', exact: 'node-form3d-99688686.tension' })
  })
  it('만든 뒤 이름을 바꿨으면 바꾼 이름으로', () => {
    const s = skill([{ type: 'node.add', args: { node: { id: V.role, label: '3D 형태', params: [par('tension', '표면 당김')] }, position: { x: 0, y: 0 } } }, { type: 'node.rename', args: { nodeId: V.role, label: '물결 면' } }])
    expect(recordedValueName(s, V).text).toBe('물결 면 · 표면 당김')
  })
  it('이 작품에서 그 역할에 고른 노드가 있으면 그 노드의 이름이 먼저다', () => {
    expect(recordedValueName(skill([]), { role: '$1', paramId: 'amount' }, { label: 'Mapper', params: [par('amount', 'Amount')] })).toEqual({ text: 'Mapper · Amount', exact: '$1.amount' })
  })
  it('값 이름을 못 찾으면 값의 기록된 이름을 그대로 쓴다(지어내지 않음)', () => {
    expect(recordedValueName(skill([]), { role: '$1', paramId: 'unknown' }, { label: 'Mapper', params: [] }).text).toBe('Mapper · unknown')
  })
  it('노드를 어디서도 못 찾으면 기록된 글 그대로(text = exact) — 다른 노드 이름을 대신 붙이지 않는다', () => {
    const s = skill([{ type: 'node.add', args: { node: { id: 'node-other', label: '다른 것', params: [] }, position: { x: 0, y: 0 } } }])
    expect(recordedValueName(s, V)).toEqual({ text: 'node-form3d-99688686.tension', exact: 'node-form3d-99688686.tension' })
  })
})
