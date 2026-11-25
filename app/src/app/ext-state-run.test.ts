/**
 * EXT-STATE-01 실행 몫: 저장(session.serializeProject)이 이번 작품의 외부 기록 + 구조 사본을 덧붙임 · 작품을 바꿔 열면 앞 작품 기록이 안 섞임 ·
 * 다시 연 뒤 '복원' = 다른 값만 그 앱 다리(tdSet·maxSet)로 expect(지금 값)와 함께 + 빠진 조각 같은 id로 tdPlug · 앱 실행 취소에 한 칸씩 ·
 * 그 사이 사람이 바꾼 값은 덮지 않음. 등급: unit(가짜 데스크톱 다리 — 진짜 TD·Max 아님).
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { ExternalResult } from './connections.ts'
import { parseProject, serializeProject } from '../model/session.ts'
import { createDocumentStore } from '../model/history.ts'
import { createSeedProject } from '../model/seed.ts'
import { structureStores, type TdStructure } from '../loop/td-structure.ts'
import { compareExternalApp } from '../loop/ext-state.ts'
import { editExternalValue, externalHistory, makeUnifiedUndo } from './external-edits.ts'
import { bindWork, entriesFor, restoreApp, restorePick, restorePicks } from './ext-state-run.ts'

type Edit = { path: string; par: string; value: number | boolean; expect?: number | boolean }
const W = window as unknown as { creativeConnections?: Record<string, unknown> }
const flush = async () => { for (let i = 0; i < 4; i++) await new Promise((r) => setTimeout(r, 0)) }
const one = (root: string, path: string, par: string, value: number): TdStructure => ({ v: 1, root, ops: [{ path, name: path.split('/').at(-1)!, type: 'flonum', family: 'BOX', x: 0, y: 0, inputs: [], refs: [], pars: [{ name: par, label: 'v', value, mode: 'constant' }] }] })
function fake() {
  const vals = new Map<string, number>(), calls: Edit[] = [], plugs: unknown[] = []
  const set = (e: Edit): Promise<ExternalResult> => {
    calls.push(e)
    const k = `${e.path}|${e.par}`, now = vals.get(k)
    if (e.expect !== undefined && now !== undefined && now !== e.expect) return Promise.resolve({ status: 'rejected', detail: `changed since the app saw it (now ${now}); not overwritten` })
    vals.set(k, e.value as number); return Promise.resolve({ status: 'applied' })
  }
  return { vals, calls, plugs, bridge: { tdSet: set, maxSet: set, tdPlug: (p: unknown) => { plugs.push(p); return Promise.resolve({ status: 'applied' }) }, tdUnplug: () => Promise.resolve({ status: 'applied' }) } }
}
beforeEach(() => { for (const s of ['td', 'blender', 'max', 'ableton'] as const) structureStores[s].set(null) })
afterEach(() => { delete W.creativeConnections })

describe('EXT-STATE-01 저장·복원 실행', () => {
  it('저장 → 다시 열기 → 다름을 보고 복원(다른 값만 · expect 지금 값 · 실행 취소 한 칸) · 그 사이 사람이 바꾼 값은 덮지 않음', async () => {
    const f = fake(); W.creativeConnections = f.bridge
    const work = createSeedProject(); bindWork(work.id)
    f.vals.set('/max/freq|value', 220); structureStores.max.set(one('/max', '/max/freq', 'value', 220))
    expect((await editExternalValue('max', { path: '/max/freq', par: 'value', before: 220, after: 440, label: 'Max freq' })).status).toBe('applied')
    f.vals.set('/cw_probe/level|value0', 0); structureStores.td.set(one('/cw_probe/out_picture', '/cw_probe/level', 'value0', 0))
    expect((await editExternalValue('td', { path: '/cw_probe/level', par: 'value0', before: 0, after: 0.6, label: 'TD 밝기' })).status).toBe('applied')
    structureStores.max.set(one('/max', '/max/freq', 'value', 440)); structureStores.td.set(one('/cw_probe/out_picture', '/cw_probe/level', 'value0', 0.6))
    const text = serializeProject(work)
    const file = JSON.parse(text) as { external: { apps: Record<string, { sets: { value: number }[]; structure?: unknown }> } }
    expect(file.external.apps.max!.sets[0]!.value).toBe(440); expect(file.external.apps.td!.sets[0]!.value).toBe(0.6)
    expect(file.external.apps.max!.structure).toEqual(one('/max', '/max/freq', 'value', 440))

    // 모두 끄고 다시 켬: Max는 다시 220, TD는 사람이 0.9로 → 둘 다 '다름'
    const r = parseProject(text); expect(r.ok).toBe(true); if (!r.ok) return
    f.vals.set('/max/freq|value', 220); structureStores.max.set(one('/max', '/max/freq', 'value', 220))
    f.vals.set('/cw_probe/level|value0', 0.9); structureStores.td.set(one('/cw_probe/out_picture', '/cw_probe/level', 'value0', 0.9))
    const max = compareExternalApp('max', r.document.external!.apps.max!, structureStores.max.get()!.structure)
    expect(max.sets[0]!.status).toBe('differs')
    const before = externalHistory.entries().length
    const lines = await restoreApp(max)
    expect(lines[0]).toContain('되살렸어요')
    expect(f.calls.at(-1)).toMatchObject({ path: '/max/freq', par: 'value', value: 440, expect: 220 })
    expect(externalHistory.entries().length).toBe(before + 1)
    // 실행 취소 한 칸 = Max 220으로
    structureStores.max.set(one('/max', '/max/freq', 'value', 440))
    makeUnifiedUndo(() => undefined).undo(createDocumentStore(work)); await flush()
    expect(f.vals.get('/max/freq|value')).toBe(220)
    // TD: 비교한 뒤 사람이 또 바꿈(0.9 → 0.3) — 그 앱이 덮지 않고 거절, 기록 안 남음
    const tdc = compareExternalApp('td', r.document.external!.apps.td!, structureStores.td.get()!.structure)
    f.vals.set('/cw_probe/level|value0', 0.3)
    const n = externalHistory.entries().length
    const tdLines = await restoreApp(tdc)
    expect(tdLines[0]).toMatch(/거절|바뀌/)
    expect(f.vals.get('/cw_probe/level|value0')).toBe(0.3); expect(externalHistory.entries().length).toBe(n)
  })
  it('빠진 조각은 같은 id로 다시 꽂음(TD가 우리 공간 안에만) · 같은 값은 보내지 않음', async () => {
    const f = fake(); W.creativeConnections = f.bridge
    const saved = { savedAt: 1, sets: [{ path: '/cw_probe/level', par: 'value0', value: 0.5, label: 'v' }], plugs: [{ id: 'frag-7', root: '/f/out', label: '조각', ops: [{ path: '/f/out', name: 'out', type: 'nullTOP', family: 'TOP', x: 0, y: 0, inputs: [], refs: [], pars: [] }] }], builds: [] }
    structureStores.td.set(one('/cw_probe/out_picture', '/cw_probe/level', 'value0', 0.5))
    const c = compareExternalApp('td', saved, structureStores.td.get()!.structure)
    const sent = f.calls.length
    await restoreApp(c)
    expect(f.calls.length).toBe(sent)
    expect(f.plugs).toEqual([{ id: 'frag-7', root: '/f/out', ops: saved.plugs[0]!.ops }])
  })
  it('작품을 바꿔 열면 그때부터의 기록만 새 작품 몫(앞 작품에서 보낸 값이 안 섞임)', async () => {
    const f = fake(); W.creativeConnections = f.bridge
    const a = createSeedProject(); bindWork(a.id)
    structureStores.max.set(one('/max', '/max/x', 'value', 0)); f.vals.set('/max/x|value', 0)
    await editExternalValue('max', { path: '/max/x', par: 'value', before: 0, after: 1, label: 'x' })
    const b = { ...createSeedProject(), id: `${a.id}-other` }
    bindWork(b.id, Date.now() + 1)
    expect(entriesFor(b.id)).toEqual([]); expect(entriesFor(a.id)).toEqual([])
    expect(JSON.parse(serializeProject(b))).not.toHaveProperty('external')
  })
})

describe('EXT-RESTORE-01 차이 보여 주고 고르기(사용자 결정 11-25)', () => {
  const two = (a: number, b: number): TdStructure => ({ v: 1, root: '/max', ops: [
    { path: '/max/a', name: 'a', type: 'flonum', family: 'BOX', x: 0, y: 0, inputs: [], refs: [], pars: [{ name: 'value', label: 'v', value: a, mode: 'constant' }] },
    { path: '/max/b', name: 'b', type: 'flonum', family: 'BOX', x: 0, y: 0, inputs: [], refs: [], pars: [{ name: 'value', label: 'v', value: b, mode: 'constant' }] },
    { path: '/max/c', name: 'c', type: 'flonum', family: 'BOX', x: 0, y: 0, inputs: [], refs: [], pars: [{ name: 'value', label: 'v', value: 5, mode: 'constant' }] },
  ] })
  const saved = { savedAt: 1, plugs: [], builds: [], sets: [
    { path: '/max/a', par: 'value', value: 1, label: 'A' }, { path: '/max/b', par: 'value', value: 2, label: 'B' },
    { path: '/max/c', par: 'value', value: 5, label: 'C' }, { path: '/max/gone', par: 'value', value: 9, label: 'D' },
  ] }
  it('고르기 목록 = 다른 것만(같은 것·못 찾은 것 빠짐) · 하나 되살리기 = 그 하나만 씀 · 실행 취소 한 칸', async () => {
    const f = fake(); W.creativeConnections = f.bridge
    f.vals.set('/max/a|value', 10); f.vals.set('/max/b|value', 20); structureStores.max.set(two(10, 20))
    const c = compareExternalApp('max', saved, structureStores.max.get()!.structure)
    const picks = restorePicks(c)
    expect(picks.map((x) => (x.kind === 'set' ? x.s.item.label : ''))).toEqual(['A', 'B'])
    expect(c.sets.find((x) => x.item.label === 'D')!.status).toBe('missing')
    const n = externalHistory.entries().length, sent = f.calls.length
    const lines = await restorePick('max', picks[1]!)
    expect(lines[0]).toContain('되살렸어요'); expect(lines[1]).toContain('그 앱 자신의 실행 취소')
    expect(f.calls.slice(sent)).toEqual([expect.objectContaining({ path: '/max/b', par: 'value', value: 2, expect: 20 })])
    expect(f.vals.get('/max/a|value')).toBe(10)
    expect(externalHistory.entries().length).toBe(n + 1)
  })
  it('전부 되살리기 = 다른 값 둘을 거래 하나로(실행 취소 기록 한 칸 · group) · 못 찾은 자리에는 안 씀', async () => {
    const f = fake(); W.creativeConnections = f.bridge
    f.vals.set('/max/a|value', 10); f.vals.set('/max/b|value', 20); structureStores.max.set(two(10, 20))
    const c = compareExternalApp('max', saved, structureStores.max.get()!.structure)
    const n = externalHistory.entries().length, sent = f.calls.length
    const lines = await restoreApp(c, createDocumentStore(createSeedProject()))
    expect(lines[0]).toContain('실행 취소 한 번으로 모두')
    const wrote = f.calls.slice(sent).map((x) => x.path)
    expect(wrote).toEqual(['/max/a', '/max/b']); expect(wrote).not.toContain('/max/gone')
    expect(f.vals.get('/max/a|value')).toBe(1); expect(f.vals.get('/max/b|value')).toBe(2)
    expect(externalHistory.entries().length).toBe(n + 1); expect(externalHistory.entries().at(-1)!.kind).toBe('group')
  })
})
