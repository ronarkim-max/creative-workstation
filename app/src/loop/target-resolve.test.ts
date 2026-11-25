import { describe, expect, it } from 'vitest'
import { carryMaxUids, expectFrom, repickBinding, repickCandidates, resolveGnInput, resolveTarget, uidScope, writePath } from './target-resolve.ts'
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

describe('I119-B 남은 몫: 다리가 주는 안정 ID 두 갈래(세션 s: · 파일 저장) · 바로 다시 고르기 후보', () => {
  const box = (path: string, uid?: string, type = 'flonum') => op(path, type, 'BOX', [par('value', 0)], uid)
  const at = (path: string, uid: string): ExternalBinding => ({ program: 'max', path, par: 'value', label: 'x', expect: expectFrom(box(path, uid), 'value') })
  it('자리: s:<자리>: 는 그 세션 · 나머지는 파일', () => {
    expect(uidScope('s:td18a2f:42')).toBe('s:td18a2f:')
    expect(uidScope('p:max:bridge#obj-7')).toBe('file')
    expect(uidScope('op42')).toBe('file')
  })
  it('파일 ID(Max obj-N): 저장 → 이름 바꿈 → 다시 열기 → 같은 대상(옮겨짐)', () => {
    const b = at('/max/freq', 'p:max:bridge#obj-7')
    const r = resolveTarget(b, S(box('/max/bpm', 'p:max:bridge#obj-7'), box('/max/freq', 'p:max:bridge#obj-9')))
    expect(r).toMatchObject({ state: 'moved', path: '/max/bpm' }) // 같은 이름의 다른 상자(obj-9)가 아니라 obj-7로
    expect(writePath(b, r)).toEqual({ path: '/max/bpm' })
  })
  it('세션 ID(TD OP.id): 같은 세션이면 이름 바꿈을 따라감 · 다시 켠 TD(다른 자리)에서는 ID로 판단하지 않고 경로+종류로', () => {
    const b: ExternalBinding = { program: 'td', path: '/cw_probe/spin', chan: 'motion', expect: { uid: 's:tdA:5', type: 'mathCHOP', family: 'CHOP' } }
    const chop = (path: string, uid: string) => ({ ...op(path, 'mathCHOP', 'CHOP', [], uid), chans: ['motion'] })
    expect(resolveTarget(b, S(chop('/cw_probe/turnrate', 's:tdA:5')))).toMatchObject({ state: 'moved', path: '/cw_probe/turnrate' })
    expect(resolveTarget(b, S(chop('/cw_probe/spin', 's:tdA:9'))).state).toBe('unresolved') // 같은 세션 · 다른 ID = 다른 OP
    expect(resolveTarget(b, S(chop('/cw_probe/spin', 's:tdB:5')))).toEqual({ state: 'same', path: '/cw_probe/spin' }) // 다시 켬: 경로+종류
    // 다시 켠 뒤 우연히 같은 숫자(5)가 다른 경로에 있어도 옮기지 않음(자리가 다름)
    const r = resolveTarget(b, S(chop('/cw_probe/other', 's:tdB:5')))
    expect(r.state).toBe('unresolved')
  })
  it('같은 파일 ID가 둘(물체 복제 — Blender 모디파이어 persistent_uid): 원래 경로에 있으면 그것 · 없으면 미해결(고르지 않음)', () => {
    const b: ExternalBinding = { program: 'blender', path: '/Tree/Growth', par: 'levels', label: 'x', expect: { uid: 'p:bmod:77', type: 'NODES', family: 'MOD', valueType: 'number' } }
    const mod = (path: string) => op(path, 'NODES', 'MOD', [par('levels', 1)], 'p:bmod:77')
    expect(resolveTarget(b, S(mod('/Tree/Growth'), mod('/Tree_copy/Growth')))).toEqual({ state: 'same', path: '/Tree/Growth' })
    expect(resolveTarget(b, S(mod('/Oak/Growth'), mod('/Tree_copy/Growth')))).toMatchObject({ state: 'unresolved', candidates: ['/Oak/Growth', '/Tree_copy/Growth'] })
  })
  it('바로 다시 고르기 후보: 같은 종류·같은 값만 · 같은 이름 먼저 · 고른 것으로 잇기를 다시 씀(새 ID)', () => {
    const b = at('/max/freq', 'p:max:old#obj-7')
    const s = S(box('/max/gain', 'p:max:new#obj-2'), box('/max/sub/freq', 'p:max:new#obj-3'), box('/max/t', 'p:max:new#obj-4', 'toggle'), op('/max/n', 'flonum', 'BOX', [], 'p:max:new#obj-5'))
    expect(repickCandidates(b, s)).toEqual(['/max/sub/freq', '/max/gain'])
    const nb = repickBinding(b, s, '/max/gain')
    expect(nb).toEqual({ ...b, path: '/max/gain', expect: { uid: 'p:max:new#obj-2', type: 'flonum', family: 'BOX', valueType: 'number' } })
    expect(resolveTarget(nb!, s)).toEqual({ state: 'same', path: '/max/gain' })
    expect(repickBinding(b, s, '/max/t')).toBeNull() // 종류가 다른 것은 고를 수 없음
    expect(repickBinding(b, s, '/max/none')).toBeNull()
  })
})

describe('USER_ACTION_QUEUE 101 Max 상자를 지워 차례 이름(/max/oN)이 밀려도 저장 id가 같은 상자를 같은 대상으로', () => {
  const box = (path: string, x: number, uid?: string, type = 'flonum'): TdOp => ({ ...op(path, type, 'BOX', [par('value', 0)], uid), x, y: -40 })
  const saved = S(box('/max/o0', 0, 'p:max:m#obj-1'), box('/max/o1', 90, 'p:max:m#obj-2'), box('/max/o2', 180, 'p:max:m#obj-3'), box('/max/o3', 270, 'p:max:m#obj-4'))
  // 사람이 앞 상자 obj-2를 지움 → 패치가 '저장 안 됨'이라 다리는 id를 안 줌 · 뒤 상자들이 하나씩 당겨짐(o2 → o1, o3 → o2)
  const dirty = S(box('/max/o0', 0), box('/max/o1', 180), box('/max/o2', 270))
  it('자리·종류가 그대로인 상자에 앞 스냅숏의 id를 이어 붙임 → 잇기는 옮겨진 같은 상자로 · 지운 상자의 잇기는 미해결(다른 상자에 안 씀)', () => {
    const now = carryMaxUids(saved, dirty)
    expect(now.ops.map((o) => o.uid)).toEqual(['p:max:m#obj-1', 'p:max:m#obj-3', 'p:max:m#obj-4'])
    const toO2: ExternalBinding = { program: 'max', path: '/max/o2', par: 'value', label: 'x', expect: expectFrom(saved.ops[2]!, 'value') }
    expect(resolveTarget(toO2, now)).toMatchObject({ state: 'moved', path: '/max/o1' })
    expect(resolveTarget(toO2, dirty)).toEqual({ state: 'same', path: '/max/o2' }) // 고치기 전: 다른 상자(obj-4)를 같다고 봄
    const toDeleted: ExternalBinding = { program: 'max', path: '/max/o1', par: 'value', label: 'x', expect: expectFrom(saved.ops[1]!, 'value') }
    expect(resolveTarget(toDeleted, now).state).toBe('unresolved')
    // 계속 저장 안 된 채로 다음 스냅숏 — 이어 붙인 id가 이어짐
    expect(carryMaxUids(now, dirty).ops.map((o) => o.uid)).toEqual(['p:max:m#obj-1', 'p:max:m#obj-3', 'p:max:m#obj-4'])
  })
  it('id가 없던 패치(저장 안 됨) · 다리가 id를 준 스냅숏(저장됨 — 다리 답이 정본) · 다른 패치 · 옮긴 상자 · 종류 바뀐 상자 · 같은 자리 둘은 이어 붙이지 않음', () => {
    expect(carryMaxUids(null, dirty)).toBe(dirty)
    expect(carryMaxUids(S(box('/max/o0', 0), box('/max/o1', 90)), dirty)).toBe(dirty)
    const clean = S(box('/max/o0', 0, 'p:max:m#obj-1'), box('/max/o1', 180))
    expect(carryMaxUids(saved, clean)).toBe(clean)
    expect(carryMaxUids(saved, S(box('/max/o0', 500), box('/max/o1', 600), box('/max/o2', 0)))).toEqual(S(box('/max/o0', 500), box('/max/o1', 600), box('/max/o2', 0))) // 절반 넘게 안 맞음 = 다른 패치일 수 있음
    // obj-3을 옮기고(180 → 185) obj-4는 글을 바꿔 종류가 바뀜(toggle) — 절반(obj-1·obj-2)은 그대로라 이어 붙이되 두 상자는 id 없음
    const moved = carryMaxUids(saved, S(box('/max/o0', 0), box('/max/o1', 90), box('/max/o2', 185), box('/max/o3', 270, undefined, 'toggle')))
    expect(moved.ops.map((o) => o.uid)).toEqual(['p:max:m#obj-1', 'p:max:m#obj-2', undefined, undefined])
    const twin = carryMaxUids(saved, S(box('/max/o0', 0), box('/max/o1', 180), box('/max/o2', 180), box('/max/o3', 270)))
    expect(twin.ops.map((o) => o.uid)).toEqual(['p:max:m#obj-1', undefined, undefined, 'p:max:m#obj-4'])
    expect(carryMaxUids({ ...saved, root: '/other' }, dirty)).toBe(dirty)
  })
})

describe('TD-BACK-01 받기(/cw/td)는 TD 연산자 경로가 아님 — 진짜 TD 구조를 받아도 미해결로 쉬지 않음(INTERPLAY PC P53 실측)', () => {
  it('구조에 /cw/td가 없어도 같음 · 다시 고르기 후보 없음 · 그 밖의 TD 받기는 그대로 대조', async () => {
    const { TD_BACK_PATH, tdBackBinding } = await import('./td-back.ts')
    const { TD_BACK_PSEUDO } = await import('./target-resolve.ts')
    expect(TD_BACK_PSEUDO).toBe(TD_BACK_PATH)
    const real = S(op('/project1', 'container', 'COMP'), op('/interplay/from_app', 'constant', 'CHOP', [par('value0', 0)]), op('/cw_probe/out_picture', 'null', 'TOP'))
    const b = tdBackBinding('brightness')
    expect(resolveTarget(b, real)).toEqual({ state: 'same', path: '/cw/td' }) // 고치기 전: unresolved '/cw/td가 없어요'
    expect(writePath(b, resolveTarget(b, real))).not.toHaveProperty('wait')
    expect(repickCandidates(b, real)).toEqual([])
    const ordinary: ExternalBinding = { program: 'td', path: '/interplay/gone', chan: 'chan1' }
    expect(resolveTarget(ordinary, real).state).toBe('unresolved') // 진짜 연산자 받기는 여전히 대조
  })
})
