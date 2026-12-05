/**
 * EXT-STATE-01 담기·비교(순수): 마지막 값만 · 앞서 담은 것과 합침 · 작품이 쓰는 앱만 구조 사본 · 작게(lean) · 다시 열었을 때 같음/다름/없음/모름 ·
 * 이름 바뀜은 안정 ID로 · 식이 정하는 값은 덮지 않음 · 꽂은 조각 있음/빠짐 · 저장 뒤 바뀐 것(보기만). 등급: unit.
 */
import { describe, expect, it } from 'vitest'
import { appsUsedBy, captureExternal, compareExternalApp, restorable, STRUCTURE_COPY_MAX } from './ext-state.ts'
import type { ExternalChange } from './external-history.ts'
import type { TdStructure } from './td-structure.ts'
import { createSeedProject } from '../model/seed.ts'

const set = (source: ExternalChange['source'], path: string, par: string, before: number, after: number, at = 1): ExternalChange => ({ kind: 'set', source, path, par, before, after, label: `${path} ${par}`, at })
const td = (v: number, extra: Partial<TdStructure['ops'][number]> = {}, path = '/cw_probe/level'): TdStructure => ({ v: 1, root: '/cw_probe/out_picture', ops: [{ path, name: path.split('/').at(-1)!, type: 'constantCHOP', family: 'CHOP', x: 0, y: 0, inputs: [], refs: [], pars: [{ name: 'value0', label: 'v', value: v, mode: 'constant' }], uid: '412', ...extra }] })
const none = new Set<never>()

describe('EXT-STATE-01 담기', () => {
  it('같은 자리는 마지막 값 · 앱마다 나눔 · 안정 ID를 같이 · 꽂기·짓기 · 담을 것 없으면 undefined', () => {
    expect(captureExternal({ prev: undefined, entries: [], structures: {}, uses: none, now: 5 })).toBeUndefined()
    const plug: ExternalChange = { kind: 'plug', id: 'f-1', root: '/f/out', ops: [], source: 'td', label: '꽂기', at: 3 }
    const build: ExternalChange = { kind: 'build', build: 'max_resonance', source: 'max', label: '짓기', at: 4 }
    const blender = set('blender', '/obj/a', 'x', 0, 1)
    const s = captureExternal({ prev: undefined, entries: [set('td', '/cw_probe/level', 'value0', 0, 0.3), set('td', '/cw_probe/level', 'value0', 0.3, 0.7, 2), set('max', '/max/freq', 'value', 220, 440), plug, build, blender], structures: { td: { structure: td(0.7), at: 9 } }, uses: none, now: 10 })!
    expect(s.apps.td!.sets).toEqual([{ path: '/cw_probe/level', par: 'value0', value: 0.7, label: '/cw_probe/level value0', uid: '412' }])
    expect(s.apps.td!.plugs.map((p) => p.id)).toEqual(['f-1'])
    expect(s.apps.td!.structure).toEqual(td(0.7)); expect(s.apps.td!.structureAt).toBe(9)
    expect(s.apps.max!.sets[0]!.value).toBe(440); expect(s.apps.max!.builds).toEqual(['max_resonance']); expect(s.apps.max!.structure).toBeUndefined()
    expect(s.apps).not.toHaveProperty('blender') // 내장 Blender는 작품 안에 이미
    expect(s.apps).not.toHaveProperty('ableton')
  })
  it('앞서 담은 것(열었던 파일)과 합침 · 연결이 없으면 앞 구조 사본 유지 · 새 기록이 없으면 savedAt 그대로', () => {
    const prev = captureExternal({ prev: undefined, entries: [set('td', '/a', 'p', 0, 1), set('td', '/b', 'p', 0, 2)], structures: { td: { structure: td(1), at: 2 } }, uses: none, now: 3 })
    const again = captureExternal({ prev, entries: [], structures: {}, uses: none, now: 50 })!
    expect(again).toEqual(prev)
    const next = captureExternal({ prev, entries: [set('td', '/a', 'p', 1, 5, 60)], structures: {}, uses: none, now: 61 })!
    expect(next.apps.td!.sets.map((x) => [x.path, x.value])).toEqual([['/b', 2], ['/a', 5]])
    expect(next.apps.td!.savedAt).toBe(61); expect(next.apps.td!.structure).toEqual(td(1))
  })
  it('우리 몫이 없어도 작품 그래프가 쓰는 앱이면 구조 사본 · 안 쓰면 담지 않음 · lean·너무 크면 사본 뺌', () => {
    const p = createSeedProject()
    expect([...appsUsedBy(p)]).toEqual([])
    expect(captureExternal({ prev: undefined, entries: [], structures: { max: { structure: td(1), at: 1 } }, uses: none, now: 2 })).toBeUndefined()
    const used = captureExternal({ prev: undefined, entries: [], structures: { max: { structure: td(1), at: 1 } }, uses: new Set(['max'] as const), now: 2 })!
    expect(used.apps.max!.structure).toBeDefined()
    expect(captureExternal({ prev: undefined, entries: [], structures: { max: { structure: td(1), at: 1 } }, uses: new Set(['max'] as const), now: 2, lean: true })!.apps.max).toEqual({ savedAt: 2, sets: [], plugs: [], builds: [], structureOmitted: 'too-large' })
    const big = td(1, { pars: [{ name: 'value0', label: 'x'.repeat(STRUCTURE_COPY_MAX), value: 1, mode: 'constant' }] })
    expect(captureExternal({ prev: undefined, entries: [set('max', '/max/a', 'value', 0, 1)], structures: { max: { structure: big, at: 1 } }, uses: none, now: 2 })!.apps.max!.structureOmitted).toBe('too-large')
  })
})

describe('EXT-STATE-01 다시 열었을 때 비교', () => {
  const saved = captureExternal({ prev: undefined, entries: [set('td', '/cw_probe/level', 'value0', 0, 0.7), { kind: 'plug', id: 'f-1', root: '/f/out', ops: [], source: 'td', label: '꽂기', at: 2 }, { kind: 'build', build: 'td_fb', source: 'td', label: 'b', at: 3 }], structures: { td: { structure: td(0.7), at: 1 } }, uses: none, now: 4 })!.apps.td!
  it('연결 안 됨 = 모두 모름(복원할 것 0)', () => {
    const c = compareExternalApp('td', saved, null)
    expect(c.sets[0]!.status).toBe('unknown'); expect(c.plugs[0]!.status).toBe('unknown'); expect(c.changes).toBeNull(); expect(restorable(c)).toBe(0)
  })
  it('같음 · 다름(지금 값과 함께) · 꽂은 조각 빠짐 → 복원할 것 2 · 저장 뒤 바뀐 것 보임', () => {
    expect(compareExternalApp('td', saved, td(0.7)).sets[0]!.status).toBe('same')
    const c = compareExternalApp('td', saved, td(0.2))
    expect(c.sets[0]).toMatchObject({ status: 'differs', now: 0.2, path: '/cw_probe/level' })
    expect(c.plugs[0]!.status).toBe('missing'); expect(restorable(c)).toBe(2)
    expect(c.changes).toEqual(['level.value0']); expect(c.builds).toEqual(['td_fb'])
    const plugged: TdStructure = { ...td(0.7), ops: [...td(0.7).ops, { ...td(0).ops[0]!, path: '/cw_plugged/p_f_1/out', uid: undefined }] }
    expect(compareExternalApp('td', saved, plugged).plugs[0]!.status).toBe('present')
  })
  it('이름이 바뀌면 안정 ID로 새 자리 · ID도 없으면 없음 · 식이 정하는 값이면 없음(덮지 않음) · Max 토글 true = 1', () => {
    const c = compareExternalApp('td', saved, td(0.1, {}, '/cw_probe/renamed'))
    expect(c.sets[0]).toMatchObject({ status: 'differs', path: '/cw_probe/renamed', renamed: true })
    expect(compareExternalApp('td', saved, td(0.1, { uid: '999' }, '/cw_probe/other')).sets[0]!.status).toBe('missing')
    const expr = td(0.1, { pars: [{ name: 'value0', label: 'v', value: 0.1, mode: 'expression', expr: 'absTime.seconds' }] })
    expect(compareExternalApp('td', saved, expr).sets[0]).toMatchObject({ status: 'missing' })
    const max = { savedAt: 1, sets: [{ path: '/max/t', par: 'value', value: true, label: 't' }], plugs: [], builds: [] }
    const maxNow: TdStructure = { v: 1, root: '/max', ops: [{ path: '/max/t', name: 'toggle', type: 'toggle', family: 'BOX', x: 0, y: 0, inputs: [], refs: [], pars: [{ name: 'value', label: '값', value: 1, mode: 'constant' }] }] }
    expect(compareExternalApp('max', max, maxNow).sets[0]!.status).toBe('same')
  })
})

describe('USER_ACTION_QUEUE 101 다시 열었을 때 그 경로에 다른 저장 id의 상자가 있으면(차례 이름이 밀림) id로 찾음', () => {
  it('같은 경로 · 다른 id → 그 id의 상자(옮겨짐) · 그 id가 없으면 없음(다른 상자 값으로 비교하지 않음)', () => {
    const box = (path: string, uid: string, v: number): TdStructure['ops'][number] => ({ path, name: path, type: 'flonum', family: 'BOX', x: 0, y: 0, inputs: [], refs: [], pars: [{ name: 'value', label: '값', value: v, mode: 'constant' }], uid })
    const saved = { savedAt: 0, sets: [{ path: '/max/o2', par: 'value', value: 5, label: 'o2', uid: 'p:max:m#obj-3' }], plugs: [], builds: [] }
    const shifted: TdStructure = { v: 1, root: '/max', ops: [box('/max/o1', 'p:max:m#obj-3', 5), box('/max/o2', 'p:max:m#obj-4', 9)] }
    expect(compareExternalApp('max', saved, shifted).sets[0]).toMatchObject({ status: 'same', path: '/max/o1', renamed: true })
    const gone: TdStructure = { v: 1, root: '/max', ops: [box('/max/o2', 'p:max:m#obj-4', 9)] }
    expect(compareExternalApp('max', saved, gone).sets[0]!.status).toBe('missing')
  })
})
