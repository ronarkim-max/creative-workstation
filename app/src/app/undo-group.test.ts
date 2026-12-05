/**
 * UNDO-GROUP-01: 묶음(TXN-GROUP-01)이 화면의 실행 취소(makeUnifiedUndo — Ctrl+Z·단추가 부르는 그것) 한 칸이 되는지.
 * 등급: unit(가짜 데스크톱 다리 — TD·Max 다리 IPC 답 모양만 · 작품 = 진짜 DocumentStore). 진짜 TD·Max는 PC 몫.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ExternalResult } from './connections.ts'
import { createDocumentStore } from '../model/history.ts'
import { createSeedProject } from '../model/seed.ts'
import type { Transaction } from '../model/commands.ts'

type Edit = { path: string; par: string; value: number | boolean; confirm?: true; expect?: number | boolean }
function program(name: string, start: number) {
  const st = { value: start, refuse: false, silentUndo: false, calls: [] as Edit[] }
  const set = async (e: Edit): Promise<ExternalResult> => {
    st.calls.push(e)
    if (st.refuse) return { status: 'rejected', detail: `${name}: out of range` }
    if (st.silentUndo && e.value === start) return { status: 'unknown', detail: 'no reply' }
    if (e.expect !== undefined && e.expect !== st.value) return { status: 'rejected', detail: `changed in ${name} since the app saw it (now ${st.value}); not overwritten` }
    st.value = e.value as number; return { status: 'applied' }
  }
  return { st, set }
}
const RATE = { nodeId: 'node-sensor-noise', paramId: 'rate' }
const setRate = (id: string, base: number, label = 'Rate'): Transaction => ({ id, label, origin: 'user', ops: [{ type: 'param.set', args: { ...RATE, base } as never }] })

async function rig() {
  vi.resetModules() // 실행 취소 기록(externalHistory)은 앱에 하나 — 시험마다 새로
  window.localStorage.clear()
  const td = program('TouchDesigner', 1280), max = program('Max', 220)
  ;(window as unknown as { creativeConnections: unknown }).creativeConnections = { tdSet: td.set, maxSet: max.set }
  const ee = await import('./external-edits.ts'), ug = await import('./undo-group.ts')
  const store = createDocumentStore(createSeedProject())
  const notes: string[] = [], errors: string[] = []
  const u = ee.makeUnifiedUndo((m) => errors.push(m), (m) => notes.push(m))
  const idle = async () => { await new Promise((r) => setTimeout(r, 0)); while (u.busy()) await new Promise((r) => setTimeout(r, 5)) }
  const rate = () => (store.getSnapshot().document.composition.nodes['node-sensor-noise' as never] as unknown as { params: { id: string; base: number }[] }).params.find((p) => p.id === 'rate')!.base
  const edit = (doc = true) => ({
    label: 'AI 한 번 · 세 프로그램',
    sets: [
      { source: 'td' as const, path: '/cw_probe/look', par: 'resolutionw', before: 1280, after: 800, label: '해상도' },
      { source: 'max' as const, path: '/max/freq', par: 'value', before: 220, after: 330, label: '주파수' },
    ],
    ...(doc ? { doc: setRate('grp-doc', 0.8, '앱 안 값') } : {}),
  })
  const undo = async () => { u.undo(store); await idle() }
  const redo = async () => { u.redo(store); await idle() }
  return { td, max, store, ee, ug, u, notes, errors, rate, edit, undo, redo }
}
beforeEach(() => { vi.useRealTimers() })
afterEach(() => { delete (window as unknown as { creativeConnections?: unknown }).creativeConnections })

describe('UNDO-GROUP-01 묶음 = 실행 취소 한 칸', () => {
  it('작품 + TD + Max: 한 행동 → 기록 한 칸 · Ctrl+Z 한 번에 셋 다 원래 값 · 다시 실행 한 번에 셋 다', async () => {
    const r = await rig()
    const g = await r.ug.runGrouped(r.store, r.edit())
    expect(g.ok).toBe(true); expect(g.text).toMatch(/3곳.*실행 취소 한 번/)
    expect([r.td.st.value, r.max.st.value, r.rate()]).toEqual([800, 330, 0.8])
    expect(r.ee.externalHistory.entries().map((e) => e.kind)).toEqual(['group']) // 외부 값 둘이 따로 칸을 만들지 않음
    expect(r.u.undoLabel(r.store)).toMatch(/AI 한 번 · 세 프로그램 \(한 번에 3곳: TouchDesigner·Max·작품\)/)
    await r.undo()
    expect([r.td.st.value, r.max.st.value, r.rate()]).toEqual([1280, 220, 0.5])
    expect(r.store.getSnapshot().canUndo).toBe(false); expect(r.ee.externalHistory.lastPastAt()).toBeUndefined()
    expect(r.notes.at(-1)).toMatch(/3곳.*모두 원래 값/)
    // 되돌리기는 거꾸로(작품 → Max → TD), 우리가 넣은 값일 때만(expect = 넣은 값)
    expect(r.max.st.calls.at(-1)).toMatchObject({ value: 220, expect: 330 }); expect(r.td.st.calls.at(-1)).toMatchObject({ value: 1280, expect: 800 })
    await r.redo()
    expect([r.td.st.value, r.max.st.value, r.rate()]).toEqual([800, 330, 0.8])
    await r.undo()
    expect([r.td.st.value, r.max.st.value, r.rate()]).toEqual([1280, 220, 0.5])
  })
  it('묶음 뒤의 작품 편집은 따로: 첫 Ctrl+Z = 그 편집만, 둘째 = 묶음 전체', async () => {
    const r = await rig()
    await r.ug.runGrouped(r.store, r.edit())
    await new Promise((res) => setTimeout(res, 3))
    r.store.dispatch(setRate('later', 0.9, '사람 편집'))
    await r.undo()
    expect([r.td.st.value, r.max.st.value, r.rate()]).toEqual([800, 330, 0.8])
    await r.undo()
    expect([r.td.st.value, r.max.st.value, r.rate()]).toEqual([1280, 220, 0.5])
  })
  it('일부 실패(Max 거절) → 앞서 바꾼 TD까지 원래 값 · 작품은 넣지 않음 · 실행 취소 기록 없음', async () => {
    const r = await rig()
    r.max.st.refuse = true
    const g = await r.ug.runGrouped(r.store, r.edit())
    expect(g.ok).toBe(false); expect(g.text).toMatch(/주파수\(Max\).*앞서 바꾼 1곳은 원래 값/)
    expect([r.td.st.value, r.max.st.value, r.rate()]).toEqual([1280, 220, 0.5])
    expect(r.store.getSnapshot().canUndo).toBe(false); expect(r.ee.externalHistory.entries()).toHaveLength(0)
  })
  it('그새 사람이 TD에서 바꿈 → Ctrl+Z가 TD는 덮지 않고 알림 · 나머지는 되돌림 · 다시 실행도 TD는 빼고', async () => {
    const r = await rig()
    await r.ug.runGrouped(r.store, r.edit())
    r.td.st.value = 640 // 사람이 TD 창에서
    await r.undo()
    expect([r.td.st.value, r.max.st.value, r.rate()]).toEqual([640, 220, 0.5])
    expect(r.errors.at(-1)).toMatch(/2\/3곳만 원래 값.*해상도\(TouchDesigner\): 그새 사람·다른 쪽이 바꿔 덮지 않았어요/)
    await r.redo()
    expect([r.td.st.value, r.max.st.value, r.rate()]).toEqual([640, 330, 0.8])
    expect(r.notes.at(-1)).toMatch(/사람이 바꾼 1곳은 빼고\(해상도\)/)
  })
  it('되돌리기 답이 없음 → 되돌렸다고 하지 않음(됐는지 모름) · 되돌릴 수 없는 것(once)은 되돌렸다고 말하지 않음', async () => {
    const r = await rig()
    await r.ug.runGrouped(r.store, { ...r.edit(false), once: ['이미 나간 소리 1마디'] })
    r.td.st.silentUndo = true
    await r.undo()
    expect(r.max.st.value).toBe(220); expect(r.td.st.value).toBe(800)
    expect(r.errors.at(-1)).toMatch(/1\/2곳만 원래 값.*해상도\(TouchDesigner\): 되돌리기 답이 없어 됐는지 몰라요/)
    expect(r.errors.at(-1)).toMatch(/되돌리지 않음\(되돌릴 수 없음\): 이미 나간 소리 1마디/)
  }, 20000)
})
