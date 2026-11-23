import { describe, expect, it } from 'vitest'
import { structureTabRequest, tdGraph, tdStructureStore, tdUpstream, type TdStructure } from './td-structure.ts'

const op = (name: string, family: string, inputs: string[] = [], refs: string[] = [], y = 0) =>
  ({ path: `/p/${name}`, name, type: `x${family}`, family, x: 0, y, inputs: inputs.map((n) => `/p/${n}`), refs: refs.map((n) => `/p/${n}`), pars: [] })
const sample = (): TdStructure => ({ v: 1, root: '/p/out', ops: [
  op('out', 'TOP', ['turn']), op('turn', 'TOP', ['look'], ['spin'], -260), op('look', 'TOP', [], ['amount']),
  op('spin', 'CHOP', ['motion']), op('amount', 'CHOP'), op('motion', 'CHOP'), op('lonely', 'TOP', ['gone']),
] })

describe('TD structure (read-only)', () => {
  it('turns wires and expression references into separate edge kinds, skipping ops that were not sent', () => {
    const g = tdGraph(sample())
    expect(g.nodes.find((n) => n.isRoot)?.id).toBe('/p/out')
    expect(g.edges.filter((e) => e.kind === 'wire').map((e) => `${e.source}>${e.target}`).sort()).toEqual(['/p/look>/p/turn', '/p/motion>/p/spin', '/p/turn>/p/out'])
    expect(g.edges.filter((e) => e.kind === 'ref').map((e) => `${e.source}>${e.target}`).sort()).toEqual(['/p/amount>/p/look', '/p/spin>/p/turn'])
    expect(g.edges.some((e) => e.source === '/p/gone')).toBe(false)
  })
  it('flips TD y (up) to screen y (down)', () => {
    expect(tdGraph(sample()).nodes.find((n) => n.id === '/p/turn')!.y).toBeGreaterThan(0)
  })
  it('upstream of the result is the whole real generating chain, through references too', () => {
    expect([...tdUpstream(sample(), '/p/out')].sort()).toEqual(['/p/amount', '/p/look', '/p/motion', '/p/out', '/p/spin', '/p/turn'])
    expect([...tdUpstream(sample(), '/p/spin')].sort()).toEqual(['/p/motion', '/p/spin'])
  })
  it('store keeps only the newest snapshot and notifies', () => {
    let calls = 0
    const off = tdStructureStore.subscribe(() => { calls++ })
    tdStructureStore.set(sample()); tdStructureStore.set({ ...sample(), root: '/p/turn' })
    expect(tdStructureStore.get()?.structure.root).toBe('/p/turn')
    off(); tdStructureStore.set(null)
    expect(calls).toBe(2)
    expect(tdStructureStore.get()).toBeNull()
  })
})

describe('A5 시간 기록 · 복사본 경로', () => {
  it('받은 구조를 시각과 함께 쌓고 최근 MAX_MOMENTS개만 남긴다', async () => {
    const { structureStores, MAX_MOMENTS } = await import('./td-structure.ts')
    for (let i = 0; i < MAX_MOMENTS + 5; i++) structureStores.blender.set({ v: 1 as const, root: `/p/out${i}`, ops: [] }, i)
    const m = structureStores.blender.moments()
    expect(m).toHaveLength(MAX_MOMENTS)
    expect(m[0]!.at).toBe(5)
    expect(m.at(-1)!.at).toBe(MAX_MOMENTS + 4)
    structureStores.blender.set(null)
    expect(structureStores.blender.moments()).toHaveLength(MAX_MOMENTS) // 끊겨도 기록은 남는다
  })
  it('TIMELINE-DRIVEN: 식이 정하는 지금 값만 바뀌면 새 순간이 아니다 — 고정 값·식이 바뀌면 새 순간', async () => {
    const { structureStores } = await import('./td-structure.ts')
    const store = structureStores.td
    const at = (_n: number, spin: number, expr = 'absTime.seconds', level = 1): TdStructure => ({ v: 1, root: '/p/out', ops: [
      { ...op('out', 'TOP'), pars: [{ name: 'rotate', label: 'Rotate', value: spin, mode: 'expression', expr }, { name: 'level', label: 'Level', value: level, mode: 'constant' }] }] })
    const before = store.moments().length
    store.set(at(0, 0), 1000); store.set(at(1, 1.5), 2000); store.set(at(2, 3), 3000)
    expect(store.moments().length - before).toBe(1)
    expect(store.moments().at(-1)!.at).toBe(1000) // 처음 그 모양이 된 때
    expect(store.get()!.at).toBe(3000)
    expect(store.moments().at(-1)!.structure.ops[0]!.pars[0]!.value).toBe(3) // 담긴 구조는 가장 새것
    store.set(at(3, 4, 'absTime.seconds', 2), 4000) // 사람이 고정 값을 바꿈
    store.set(at(4, 5, 'absTime.seconds * 2', 2), 5000) // 식을 바꿈
    expect(store.moments().length - before).toBe(3)
  })
  it('복사본 결과 경로는 TD가 만드는 이름과 같다', async () => {
    const { versionRoot } = await import('./td-structure.ts')
    expect(versionRoot('v1-ab', '/cw_probe/out_picture')).toBe('/cw_versions/v_v1_ab/out_picture')
  })
})

describe('버전 나무: 복사본 순간과 지금의 값 차이', () => {
  it('같은 경로·이름끼리 다른 값, 한쪽에만 있는 값을 센다', async () => {
    const { structureValueDiff } = await import('./td-structure.ts')
    const op = (path: string, pars: { name: string; value: number | string | boolean }[]) => ({ path, name: path, type: 't', family: 'TOP', x: 0, y: 0, inputs: [], refs: [], pars: pars.map((p) => ({ ...p, label: p.name, mode: 'constant' as const })) })
    const a = { v: 1 as const, root: '/a', ops: [op('/a', [{ name: 'r', value: 3 }, { name: 's', value: 1 }, { name: 'only', value: true }])] }
    const b = { v: 1 as const, root: '/a', ops: [op('/a', [{ name: 'r', value: 10 }, { name: 's', value: 1 }]), op('/b', [{ name: 'x', value: 'k' }])] }
    expect(structureValueDiff(a, b)).toBe(3)
    expect(structureValueDiff(a, a)).toBe(0)
  })
})

describe('EXT-ADOPT-Q 복사본 값 → 원래', () => {
  it('같은 경로·이름의 고정 값 중 다른 것만(식·글·타입 다름·한쪽에만 있는 단계는 빼고)', async () => {
    const { adoptableChanges } = await import('./td-structure.ts')
    const op = (path: string, pars: { name: string; value: unknown; mode?: string }[]) => ({ path, name: path.slice(1), type: 't', family: 'TOP', x: 0, y: 0, inputs: [], refs: [], pars: pars.map((p) => ({ label: p.name.toUpperCase(), mode: 'constant', ...p })) })
    const moment = { v: 1, root: '/a', ops: [op('/a', [{ name: 'r', value: 3 }, { name: 'on', value: true }, { name: 'e', value: 1, mode: 'expression' }, { name: 's', value: 'x' }, { name: 'same', value: 5 }, { name: 'typ', value: 1 }]), op('/gone', [{ name: 'r', value: 1 }])] }
    const now = { v: 1, root: '/a', ops: [op('/a', [{ name: 'r', value: 10 }, { name: 'on', value: false }, { name: 'e', value: 2, mode: 'expression' }, { name: 's', value: 'y' }, { name: 'same', value: 5 }, { name: 'typ', value: true }])] }
    expect(adoptableChanges(moment as never, now as never)).toEqual([
      { path: '/a', opName: 'a', par: 'r', label: 'R', now: 10, moment: 3 },
      { path: '/a', opName: 'a', par: 'on', label: 'ON', now: false, moment: true },
    ])
  })
})

describe('TD-PLUG-OVERLAP: 다른 COMP의 OP는 결과 COMP 아래로', () => {
  it('같은 TD 자리 값이어도 /cw_plugged 묶음은 /cw_probe 묶음 아래에 놓인다(겹치지 않음), 결과 COMP는 그대로', () => {
    const o = (path: string, x: number, y: number, inputs: string[] = []) => ({ path, name: path.split('/').pop()!, type: 'nullTOP', family: 'TOP', x, y, inputs, refs: [], pars: [] })
    const s: TdStructure = { v: 1, root: '/cw_probe/out', ops: [o('/cw_probe/out', 200, 0, ['/cw_plugged/p1/look']), o('/cw_probe/look', 0, 0), o('/cw_plugged/p1/look', 0, 0)] }
    const g = tdGraph(s, true), at = (id: string) => g.nodes.find((n) => n.id === id)!
    expect(at('/cw_probe/look').y).toBeCloseTo(0)
    expect(at('/cw_plugged/p1/look').y).toBeGreaterThanOrEqual(200)
    expect(g.edges).toHaveLength(1)
    expect(tdGraph(s).nodes.find((n) => n.id === '/cw_plugged/p1/look')!.y).toBeCloseTo(0) // 끄면 예전 그대로
  })
})

describe('TIMELINE-HAND: 순간 사이에 사람이 바꿀 수 있는 것이 무엇이 바뀌었나', () => {
  it('고정 값·식·연결·단계 더함/뺌만, 식이 정하는 지금 값은 빼고', async () => {
    const { momentChanges } = await import('./td-structure.ts')
    const o = (name: string, pars: TdStructure['ops'][number]['pars'], inputs: string[] = []) => ({ path: `/p/${name}`, name, type: 'x', family: 'TOP', x: 0, y: 0, inputs, refs: [], pars })
    const a: TdStructure = { v: 1, root: '/p/out', ops: [o('out', [], ['/p/look']), o('look', [{ name: 'period', label: 'P', value: 1, mode: 'constant' }, { name: 'tx', label: 'T', value: 5, mode: 'expression', expr: 'absTime.seconds' }]), o('gone', [])] }
    const same: TdStructure = { ...a, ops: a.ops.map((x) => x.name === 'look' ? { ...x, pars: [x.pars[0]!, { ...x.pars[1]!, value: 99 }] } : x) }
    expect(momentChanges(a, same)).toEqual([])
    const b: TdStructure = { v: 1, root: '/p/out', ops: [o('out', [], ['/p/new']), o('look', [{ name: 'period', label: 'P', value: 2, mode: 'constant' }, { name: 'tx', label: 'T', value: 5, mode: 'expression', expr: 'absTime.seconds * 2' }]), o('new', [])] }
    expect(momentChanges(a, b)).toEqual(['out 연결', 'look.period', 'look.tx 식', 'new 더함', 'gone 뺌'])
  })
})

describe('TIMELINE-DRIVEN(잇기): 켜진 잇기가 보내는 자리', () => {
  it('그 자리의 고정 값만 바뀌면 새 순간이 아니다, 다른 고정 값이 바뀌면 새 순간', async () => {
    const { structureStores, setDrivenPars, drivenKey } = await import('./td-structure.ts')
    const store = structureStores.blender
    const s = (amount: number, level: number): TdStructure => ({ v: 1, root: '/Cube', ops: [{ path: '/Cube', name: 'Cube', type: 'MESH', family: 'OBJ', x: 0, y: 0, inputs: [], refs: [],
      pars: [{ name: 'cw_amount', label: 'A', value: amount, mode: 'constant' }, { name: 'levels', label: 'L', value: level, mode: 'constant' }] }] })
    setDrivenPars('blender', () => new Set([drivenKey('/Cube', 'cw_amount')]))
    const ats = () => store.moments().slice(-3).map((m) => m.at) // 기록은 최대 300개라 길이 대신 마지막 순간들의 시각으로 본다
    store.set(s(0.1, 1), 1001); store.set(s(0.2, 1), 1002); store.set(s(0.3, 1), 1003)
    expect(ats().at(-1)).toBe(1001) // 잇기 자리 값만 바뀜: 같은 순간
    expect(store.moments().at(-1)!.structure.ops[0]!.pars[0]!.value).toBe(0.3)
    store.set(s(0.3, 2), 1004)
    expect(ats().slice(-2)).toEqual([1001, 1004]) // 다른 고정 값: 새 순간
    setDrivenPars('blender', () => new Set())
    store.set(s(0.4, 2), 1005)
    expect(ats().at(-1)).toBe(1005) // 잇기를 끄면 다시 새 순간
  })
})

describe('R0-PICK-TRACE-01 구조 탭 요청에 경로 싣기', () => {
  it('출처만 여는 기존 요청은 경로가 없다 · 경로를 실으면 그대로 · 요청마다 번호가 바뀐다(같은 경로를 다시 요청해도)', () => {
    structureTabRequest.open('td')
    const a = structureTabRequest.get()!
    expect(a.source).toBe('td'); expect('path' in a).toBe(false)
    structureTabRequest.open('blender', '/Cube')
    const b = structureTabRequest.get()!
    expect(b).toEqual({ source: 'blender', n: a.n + 1, path: '/Cube' })
    structureTabRequest.open('blender', '/Cube')
    expect(structureTabRequest.get()).toEqual({ source: 'blender', n: a.n + 2, path: '/Cube' })
  })
  it('settle은 그 번호의 경로만 지운다(출처·번호는 그대로 — 탭이 다시 열리지 않음) · 다른 번호·이미 끝난 요청에는 아무 일도 없다', () => {
    let notified = 0
    const off = structureTabRequest.subscribe(() => { notified++ })
    structureTabRequest.open('blender', '/Cube')
    const r = structureTabRequest.get()!
    structureTabRequest.settle(r.n - 1) // 옛 번호 — 새 요청을 건드리지 않음
    expect(structureTabRequest.get()).toBe(r)
    structureTabRequest.settle(r.n)
    expect(structureTabRequest.get()).toEqual({ source: 'blender', n: r.n })
    const after = notified
    structureTabRequest.settle(r.n) // 두 번째는 아무 일도 없음(알림도 없음)
    expect(notified).toBe(after)
    off()
  })
  it('빈 경로는 싣지 않는다(없는 물체를 고르라는 요청을 만들지 않음)', () => {
    structureTabRequest.open('blender', '')
    expect('path' in structureTabRequest.get()!).toBe(false)
  })
})
