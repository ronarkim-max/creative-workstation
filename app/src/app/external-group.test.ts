/**
 * TXN-GROUP-01 앱 쪽 길: 외부 값 걸음 = 기존 PK-18 거래(externalTx — CAS·작업 기록), 작품 값 걸음 = DocumentStore(덮지 않음),
 * 묶음 기록이 다시 켜도 남고(localStorage) 다시 켠 앱이 끝나지 않은 묶음을 되돌린다.
 * 등급: unit(가짜 데스크톱 다리 — 다리 IPC 답 모양만). 진짜 다리 코드·TCP·진짜 bpy는 tools/txn-measure.ts.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { ExternalResult } from './connections.ts'
import { createDocumentStore } from '../model/history.ts'
import { createSeedProject } from '../model/seed.ts'
import { structureStores } from '../loop/td-structure.ts'
import { externalTx } from './external-tx.ts'
import { documentPort, externalPort, GroupStore, nowOf } from './external-group.ts'
import type { GroupStep, Ports } from '../loop/external-group.ts'

type Edit = { path: string; par: string; value: number | boolean; confirm?: true; expect?: number | boolean }
function program(name: string, start: number) {
  const st = { value: start, refuse: false }
  const set = async (e: Edit): Promise<ExternalResult> => {
    if (st.refuse) return { status: 'rejected', detail: `${name}: out of range` }
    if (e.expect !== undefined && e.expect !== st.value) return { status: 'rejected', detail: `changed in ${name} since the app saw it (now ${st.value}); not overwritten` }
    st.value = e.value as number; return { status: 'applied' }
  }
  return { st, set }
}
beforeEach(() => { window.localStorage.clear(); for (const s of ['td', 'blender', 'max', 'ableton'] as const) structureStores[s].set(null) })
afterEach(() => { delete (window as unknown as { creativeConnections?: unknown }).creativeConnections })

function rig() {
  const td = program('TouchDesigner', 1280), max = program('Max', 220)
  ;(window as unknown as { creativeConnections: unknown }).creativeConnections = { tdSet: td.set, maxSet: max.set }
  const store = createDocumentStore(createSeedProject())
  const ports: Ports = { td: externalPort('td', () => td.set, 0), max: externalPort('max', () => max.set, 0), internal: documentPort(() => store) }
  const steps: GroupStep[] = [
    { id: 'a', engine: 'td', label: '해상도', where: { path: '/cw_probe/look', par: 'resolutionw' }, before: 1280, after: 800 },
    { id: 'b', engine: 'max', label: '주파수', where: { path: '/max/freq', par: 'value' }, before: 220, after: 330 },
    { id: 'c', engine: 'internal', label: 'Rate', where: { nodeId: 'node-sensor-noise', paramId: 'rate' }, before: 0.5, after: 0.8 },
  ]
  const rate = () => (store.getSnapshot().document.composition.nodes['node-sensor-noise' as never] as unknown as { params: { id: string; base: number }[] }).params.find((p) => p.id === 'rate')!.base
  return { td, max, store, ports, steps, rate }
}

describe('TXN-GROUP-01 앱 쪽', () => {
  it('세 프로그램 묶음: 모두 되면 committed · 각 외부 걸음이 PK-18 거래로 남음 · 묶음 실행 취소 = 거꾸로 원래 값', async () => {
    const { td, max, ports, steps, rate } = rig()
    const gs = new GroupStore(() => window.localStorage, 'run1')
    const before = externalTx.all().length
    const g = await gs.run('세 프로그램', steps, ports, 'g1')
    expect(g.phase).toBe('committed'); expect([td.st.value, max.st.value, rate()]).toEqual([800, 330, 0.8])
    expect(externalTx.all().length - before).toBe(2) // TD·Max 각각 거래 하나
    await gs.undo('g1', ports)
    expect(gs.get('g1')!.phase).toBe('undone'); expect([td.st.value, max.st.value, rate()]).toEqual([1280, 220, 0.5])
  })
  it('CW-006: 묶음 기록은 거래 기록과 한 자리(cw.externalTx.v1)에 — 서로의 칸을 지우지 않음', async () => {
    const { ports, steps } = rig()
    const gs = new GroupStore(() => window.localStorage, 'run1')
    await gs.run('한 자리', steps, ports, 'gk')
    const saved = JSON.parse(window.localStorage.getItem('cw.externalTx.v1') ?? '{}') as { txs?: unknown[]; groups?: { id: string }[] }
    expect(Array.isArray(saved.txs)).toBe(true); expect(saved.groups?.some((g) => g.id === 'gk')).toBe(true)
    expect(window.localStorage.getItem('cw.externalGroup.v1')).toBeNull()
    expect(new GroupStore(() => window.localStorage, 'run2').get('gk')?.phase).toBe('committed')
  })
  it('마지막(작품) 걸음이 그새 바뀜 → 앞의 TD·Max까지 되돌림 · 사람이 바꾼 작품 값은 그대로', async () => {
    const { td, max, store, ports, steps, rate } = rig()
    store.dispatch({ id: 'h', label: '사람', origin: 'user', ops: [{ type: 'param.set', args: { nodeId: 'node-sensor-noise', paramId: 'rate', base: 0.3 } as never }] })
    const g = await new GroupStore(() => window.localStorage, 'run1').run('x', steps, ports)
    expect(g.phase).toBe('rolled-back'); expect(g.state).toEqual(['undone', 'undone', 'conflict']); expect([td.st.value, max.st.value, rate()]).toEqual([1280, 220, 0.3])
  })
  it('Max가 거절 → TD만 되돌림, 작품은 보내지 않음', async () => {
    const { td, max, ports, steps, rate } = rig()
    max.st.refuse = true
    const g = await new GroupStore(() => window.localStorage, 'run1').run('x', steps, ports)
    expect(g.state).toEqual(['undone', 'refused', 'pending']); expect([td.st.value, max.st.value, rate()]).toEqual([1280, 220, 0.5])
  })
  it('묶음 실행 취소 전에 사람이 TD 값을 바꿈 → TD는 덮지 않음(그 다리가 알려 준 지금 값) · 나머지는 되돌림 · needs-person', async () => {
    const { td, max, ports, steps, rate } = rig()
    const gs = new GroupStore(() => window.localStorage, 'run1')
    await gs.run('x', steps, ports, 'g2'); td.st.value = 640
    const g = await gs.undo('g2', ports)
    expect(g!.phase).toBe('needs-person'); expect(g!.state[0]).toBe('undo-conflict'); expect([td.st.value, max.st.value, rate()]).toEqual([640, 220, 0.5])
    expect(gs.needsPerson().map((x) => x.id)).toEqual(['g2'])
  })
  it('다시 켠 앱: 지난 실행의 끝나지 않은 묶음을 localStorage에서 찾아 되돌림', async () => {
    const { td, max, ports, steps, rate } = rig()
    const crashing = new GroupStore(() => window.localStorage, 'run1')
    // 기록을 저장한 직후(Max 걸음을 '보내는 중'으로 적은 뒤, 보내기 전) 앱이 꺼짐
    crashing.subscribe(() => { if (crashing.get('g3')?.state[1] === 'sending') throw new Error('앱 꺼짐') })
    await expect(crashing.run('x', steps, ports, 'g3')).rejects.toThrow(/꺼짐/)
    expect([td.st.value, max.st.value]).toEqual([800, 220]) // TD는 됐고 Max는 적어만 두고 안 보냄
    const next = new GroupStore(() => window.localStorage, 'run2')
    const { recovered } = await next.recover(ports)
    expect(recovered.map((g) => g.phase)).toEqual(['rolled-back'])
    expect(next.get('g3')!.state).toEqual(['undone', 'not-applied', 'pending'])
    expect([td.st.value, max.st.value, rate()]).toEqual([1280, 220, 0.5])
  })
  it('다리 CAS 거절 문구에서 지금 값을 읽음(네 다리·사이드카 문구)', () => {
    expect(nowOf('changed in TouchDesigner since the app saw it (now 1280); not overwritten')).toBe(1280)
    expect(nowOf('changed in Blender since the app saw it (now True); not overwritten')).toBe(true)
    expect(nowOf('input Spread changed since the app saw it (now 0.9, expected 0.5)')).toBe(0.9)
    expect(nowOf('out of range')).toBeUndefined()
  })
})
