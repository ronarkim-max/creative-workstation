import { describe, expect, it } from 'vitest'
import { expectFrom, resolveGnInput, resolveTarget, writePath } from './target-resolve.ts'
import type { TdOp, TdStructure } from './td-structure.ts'
import type { ExternalBinding } from '../model/types.ts'
import type { BlendScene } from './blend-sidecar.ts'
import { parseProject, serializeProject } from '../model/format.ts'
import type { Project } from '../model/types.ts'
const parseProjectText = (t: string): Project => { const r = parseProject(t); if (!r.ok) throw new Error(r.error.message); return r.document }
import { createSeedProject } from '../model/seed.ts'
import { writeNode } from './mesh.ts'

const op = (path: string, type: string, family: string, pars: TdOp['pars'] = [], uid?: string): TdOp => ({ path, name: path.split('/').pop()!, type, family, x: 0, y: 0, inputs: [], refs: [], pars, ...(uid ? { uid } : {}) })
const par = (name: string, value: number | boolean) => ({ name, label: name, value, mode: 'constant' as const })
const S = (...ops: TdOp[]): TdStructure => ({ v: 1, root: ops[0]?.path ?? '/', ops })

describe('I119-B 다시 열 때 같은 대상에 다시 잇기 — 모호하면 미해결(고르지 않음)', () => {
  const rule = op('/max/rule_in', 'flonum', 'BOX', [par('value', 0)])
  const b: ExternalBinding = { program: 'max', path: '/max/rule_in', par: 'value', label: 'rule_in', expect: expectFrom(rule, 'value') }
  it('잇는 순간 본 모습을 적음(그 프로그램이 준 것만)', () => {
    expect(b.expect).toEqual({ type: 'flonum', family: 'BOX', valueType: 'number' })
    expect(expectFrom(op('/a', 't', 'F', [], 'u7'))).toEqual({ uid: 'u7', type: 't', family: 'F' })
  })
  it('같은 경로·같은 종류·같은 값 종류 → 같음', () => {
    expect(resolveTarget(b, S(rule))).toEqual({ state: 'same', path: '/max/rule_in' })
  })
  it('같은 경로에 다른 종류가 있으면 미해결(이름이 같다고 쓰지 않음)', () => {
    const r = resolveTarget(b, S(op('/max/rule_in', 'toggle', 'BOX', [par('value', 0)])))
    expect(r.state).toBe('unresolved'); expect(r.state === 'unresolved' && r.why).toContain('flonum')
    expect(writePath(b, r)).toEqual({ wait: expect.any(String) })
  })
  it('값 종류가 바뀌면 미해결(숫자 → 참거짓)', () => {
    expect(resolveTarget(b, S(op('/max/rule_in', 'flonum', 'BOX', [par('value', true)]))).state).toBe('unresolved')
  })
  it('경로가 없고 같은 이름 후보가 하나여도 고르지 않고 후보만 보임 · 여럿이면 여럿', () => {
    const one = resolveTarget(b, S(op('/max/sub/rule_in', 'flonum', 'BOX', [par('value', 0)])))
    expect(one).toMatchObject({ state: 'unresolved', candidates: ['/max/sub/rule_in'] })
    const two = resolveTarget(b, S(op('/max/a/rule_in', 'flonum', 'BOX', [par('value', 0)]), op('/max/b/rule_in', 'flonum', 'BOX', [par('value', 0)])))
    expect(two).toMatchObject({ state: 'unresolved', candidates: ['/max/a/rule_in', '/max/b/rule_in'] })
    expect(resolveTarget(b, S(op('/max/other', 'flonum', 'BOX')))).toMatchObject({ state: 'unresolved', candidates: [] })
  })
  it('안정 ID가 이김: 같은 ID가 다른 경로로 옮겨졌으면 그리로 · 같은 경로에 다른 ID면 미해결 · ID가 두 곳이면 미해결', () => {
    const withId: ExternalBinding = { ...b, expect: { ...b.expect, uid: 'op42' } }
    const moved = resolveTarget(withId, S(op('/max/renamed', 'flonum', 'BOX', [par('value', 0)], 'op42')))
    expect(moved).toMatchObject({ state: 'moved', path: '/max/renamed', from: '/max/rule_in' })
    expect(writePath(withId, moved)).toEqual({ path: '/max/renamed' })
    expect(resolveTarget(withId, S(op('/max/rule_in', 'flonum', 'BOX', [par('value', 0)], 'op99'))).state).toBe('unresolved')
    expect(resolveTarget(withId, S(op('/a', 'flonum', 'BOX', [], 'op42'), op('/b', 'flonum', 'BOX', [], 'op42'))).state).toBe('unresolved')
  })
  it('옛 작품(expect 없음): 경로가 있으면 예전처럼 · 구조를 아직 못 받았으면 예전처럼 보냄 · expect가 있으면 기다림', () => {
    const old: ExternalBinding = { program: 'max', path: '/max/rule_in', par: 'value', label: 'rule_in' }
    expect(resolveTarget(old, S(op('/max/rule_in', 'anything', 'BOX')))).toEqual({ state: 'same', path: '/max/rule_in' })
    expect(writePath(old, resolveTarget(old, null))).toEqual({ path: '/max/rule_in' })
    expect(writePath(b, resolveTarget(b, null))).toHaveProperty('wait')
  })
  it('TD 채널: 연산자에 그 채널이 없으면 미해결', () => {
    const ch: ExternalBinding = { program: 'td', path: '/cw_probe/spin', chan: 'motion', expect: { type: 'mathCHOP', family: 'CHOP' } }
    expect(resolveTarget(ch, S({ ...op('/cw_probe/spin', 'mathCHOP', 'CHOP'), chans: ['motion'] })).state).toBe('same')
    expect(resolveTarget(ch, S({ ...op('/cw_probe/spin', 'mathCHOP', 'CHOP'), chans: ['other'] })).state).toBe('unresolved')
  })
  it('저장·다시 열기: expect가 파일에 남고 옛 작품(expect 없음)도 열림', () => {
    const p = createSeedProject()
    const id = 'node-i119-max'
    const node = writeNode(id, b, 'rule_in')
    const doc = { ...p, layout: { ...p.layout, nodes: { ...p.layout.nodes, [id]: { x: 0, y: 0 } } }, composition: { ...p.composition, nodes: { ...p.composition.nodes, [id]: node }, nodeOrder: [...p.composition.nodeOrder, id] } }
    const again = parseProjectText(serializeProject(doc as typeof p))
    expect(again.composition.nodes[id]!.external).toEqual(b)
    const oldDoc = { ...doc, composition: { ...doc.composition, nodes: { ...doc.composition.nodes, [id]: { ...node, external: { program: 'max' as const, path: '/max/rule_in', par: 'value', label: 'rule_in' } } } } }
    expect(parseProjectText(serializeProject(oldDoc as typeof p)).composition.nodes[id]!.external).not.toHaveProperty('expect')
    const bad = { ...doc, composition: { ...doc.composition, nodes: { ...doc.composition.nodes, [id]: { ...node, external: { ...b, expect: { valueType: 'string' } } } } } }
    expect(() => parseProjectText(serializeProject(bad as unknown as typeof p))).toThrow()
  })
})

describe('I119-B 내장 Blender GN 입력 — 소켓 identifier 우선', () => {
  const scene = (iface: { name: string; id?: string }[]): BlendScene => ({ groups: [{ name: 'CW_Branches', nodes: [], links: [], interface: iface.map((x, i) => ({ ...x, index: i, type: 'NodeSocketFloat', dir: 'in' as const })) }] } as unknown as BlendScene)
  const l = { ref: { object: 'Branches', modifier: 'GeometryNodes', group: 'CW_Branches' }, input: 'Spread', inputId: 'Socket_2' }
  it('이름이 바뀌어도 같은 ID면 새 이름으로(옮겨짐)', () => {
    expect(resolveGnInput(l, scene([{ name: 'Opening', id: 'Socket_2' }]))).toMatchObject({ state: 'moved', input: 'Opening' })
    expect(resolveGnInput(l, scene([{ name: 'Spread', id: 'Socket_2' }]))).toMatchObject({ state: 'same', input: 'Spread' })
  })
  it('같은 이름이 다른 소켓이면 미해결 · ID 없는 옛 잇기에서 같은 이름이 둘이면 미해결 · 없으면 미해결 · 장면을 아직 안 읽었으면 unchecked', () => {
    expect(resolveGnInput(l, scene([{ name: 'Spread', id: 'Socket_9' }])).state).toBe('unresolved')
    const old = { ...l, inputId: undefined }
    expect(resolveGnInput(old, scene([{ name: 'Spread', id: 'a' }, { name: 'Spread', id: 'b' }]))).toMatchObject({ state: 'unresolved', candidates: ['a', 'b'] })
    expect(resolveGnInput(old, scene([{ name: 'Other' }])).state).toBe('unresolved')
    expect(resolveGnInput(old, null).state).toBe('unchecked')
  })
})
