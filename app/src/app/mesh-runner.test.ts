/**
 * PK-03 §16.2-2·4 (앱 쪽): 그물이 보낸 값마다 trace id · 같은 값을 받기도 하는 받기 노드(loopback) 표시 · 지금 받은 값이 방금 우리가 보낸
 * 값이 돌아온 것(에코)인지. 등급: unit(가짜 작품 — 실제 프로그램 없음). 다리 쪽 근거(liveWrites/maxWrites stats.trace)는 desktop/live-writes.test.cjs.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { isEcho, loopbackReads, meshStopped, meshTrace, targetKey, ECHO_MS } from './mesh-runner.ts'
import { readNode, writeNode } from '../loop/mesh.ts'
import { aiCanvasProject } from '../loop/templates.ts'
import { createDocumentStore } from '../model/history.ts'
import type { ExternalBinding } from '../model/types.ts'

const live = (par: string): ExternalBinding => ({ program: 'ableton', path: '/live/t0/d0', par, label: par })
function doc(reads: ExternalBinding[], writes: ExternalBinding[]) {
  const p = aiCanvasProject('trace'), store = createDocumentStore(p)
  const ops = [
    ...reads.map((b, i) => ({ type: 'node.add' as const, args: { node: readNode(`r${i}`, b, `r${i}`, 0, 1), position: { x: 0, y: i * 100 } } })),
    ...writes.map((b, i) => ({ type: 'node.add' as const, args: { node: writeNode(`w${i}`, b, `w${i}`), position: { x: 400, y: i * 100 } } })),
  ]
  const r = store.dispatch({ id: 'm', label: 'm', origin: 'user', ops })
  if (!r.ok) throw new Error(r.error.message)
  return store.getSnapshot().document
}
afterEach(() => meshTrace.reset())

describe('mesh trace · loopback · echo', () => {
  it('같은 Live 노브를 받기·보내기 둘 다 하면 그 받기만 loopback(다른 노브·TD 채널은 아님)', () => {
    const d = doc([live('p1'), live('p2'), { program: 'td', path: '/cw_probe/spin', chan: 'motion' }], [live('p1'), { program: 'td-par', path: '/cw_probe/spin', par: 'motion', label: 'x' }])
    expect([...loopbackReads(d)]).toEqual(['r0'])
  })
  it('TD 값(td-par)과 Max·Blender 값은 같은 프로그램·경로·이름일 때만 같은 곳', () => {
    expect(targetKey({ program: 'td-par', path: '/a', par: 'v', label: '' })).toBe(targetKey({ program: 'td-par', path: '/a', par: 'v', label: 'y' }))
    expect(targetKey({ program: 'td', path: '/a', chan: 'v' })).toBeNull()
    expect(targetKey(live('p1'))).not.toBe(targetKey({ program: 'max', path: '/live/t0/d0', par: 'p1', label: '' }))
  })
  it('보낸 값마다 id(m1, m2 …) · 받은 값이 방금(1.5초 안) 그곳으로 보낸 값과 같으면 에코 · 다르거나 오래되면 아님', () => {
    const t = 10_000, a = meshTrace.add({ nodeId: 'w0', key: targetKey(live('p1')), program: 'ableton', path: '/live/t0/d0', par: 'p1', value: 0.3, at: t })
    const b = meshTrace.add({ nodeId: 'w0', key: targetKey(live('p1')), program: 'ableton', path: '/live/t0/d0', par: 'p1', value: 0.4, at: t + 100 })
    expect([a.id, b.id]).toEqual(['m1', 'm2'])
    expect(isEcho(live('p1'), 0.4, t + 200)).toBe(true) // 가장 최근 것(0.4)과 같음
    expect(isEcho(live('p1'), 0.3, t + 200)).toBe(false) // 앞선 값 — 그사이 바뀜
    expect(isEcho(live('p1'), 0.9, t + 200)).toBe(false) // 사람·다른 원인
    expect(isEcho(live('p2'), 0.4, t + 200)).toBe(false) // 다른 노브
    expect(isEcho(live('p1'), 0.4, t + 100 + ECHO_MS + 1)).toBe(false) // 오래됨
  })
  it('trace는 최근 256개만(메모리 고정)', () => {
    for (let i = 0; i < 300; i++) meshTrace.add({ nodeId: 'w0', key: 'k', program: 'max', path: '/max/a', par: 'value', value: i, at: i })
    expect(meshTrace.list().length).toBe(256)
    expect(meshTrace.list()[0]!.value).toBe(44)
  })
  it('그물 멈춤(검토 #3): 쓴 적 있는 프로그램의 보내기 노드가 작품에서 다 없어지면(지움·실행 취소·다른 작품) 그 프로그램만 멈춘 것', () => {
    const both = doc([], [live('p1'), { program: 'max', path: '/max/rule_in', par: 'value', label: 'x' }]), onlyMax = doc([], [{ program: 'max', path: '/max/rule_in', par: 'value', label: 'x' }])
    expect(meshStopped(both, { ableton: true, max: true })).toEqual([])
    expect(meshStopped(onlyMax, { ableton: true, max: true })).toEqual(['ableton'])
    expect(meshStopped(onlyMax, { ableton: false, max: true })).toEqual([]) // 쓴 적 없으면 되돌릴 것도 없음
    expect(meshStopped(undefined, { ableton: true, max: false })).toEqual(['ableton'])
  })
})

// 총괄 결정(2026-11-09, 사용자 결정 MESH-RESTORE-Q 전 기본): 그물이 멈춰도 자동으로 되돌려 쓰지 않음 — 사람이 고를 때만
import { MESH_AUTO_RESTORE } from './mesh-runner.ts'
import { it as it2, expect as expect2 } from 'vitest'
it2('그물 멈춤 자동 되돌리기는 꺼져 있다(PK-18 전 새 자동 쓰기 금지 · 부분 채택 보호)', () => { expect2(MESH_AUTO_RESTORE).toBe(false) })


// 사용자 결정 2026-11-09 10:54 — MESH-RESTORE-01 · AUTOMATION-WRITE-01
import { AUTOMATION_HANDOVER, keepMeshWrites, liveRefusalWords, meshWrites, noteLiveStats, noteMeshStopped, noteMeshWrite, resetMeshWrites, restoreMeshWrites } from './mesh-runner.ts'
describe('MESH-RESTORE-01 · AUTOMATION-WRITE-01 (사용자 결정 2026-11-09)', () => {
  afterEach(() => { resetMeshWrites(); delete (globalThis as { window?: unknown }).window })
  const withBridge = (answer: unknown) => {
    const calls: unknown[] = []
    ;(globalThis as { window?: unknown }).window = { creativeConnections: { abletonLiveWrites: async (i: unknown) => { calls.push(i); return answer } } }
    return calls
  }
  it('그물이 멈추면 되돌리지 않고 "N곳 그대로" 알림만 — 아무것도 보내지 않음', () => {
    const calls = withBridge({ status: 'applied' })
    noteMeshWrite('ableton', '/live/t0/d0', 'p1'); noteMeshWrite('ableton', '/live/t0/d0', 'p1'); noteMeshWrite('ableton', '/live/t0/d0', 'p2')
    noteMeshStopped('ableton')
    expect(meshWrites.pending()).toEqual(['ableton']); expect(meshWrites.count('ableton')).toBe(2); expect(calls).toEqual([])
  })
  it('그물이 아무것도 안 넣었으면 알림도 없음', () => { noteMeshStopped('max'); expect(meshWrites.pending()).toEqual([]) })
  it('"그대로 두기"는 값을 건드리지 않고 알림만 닫음', () => {
    const calls = withBridge({ status: 'applied' })
    noteMeshWrite('ableton', '/live/t0/d0', 'p1'); noteMeshStopped('ableton'); keepMeshWrites('ableton')
    expect(meshWrites.pending()).toEqual([]); expect(calls).toEqual([]); expect(meshWrites.last()?.text).toBe('그대로 두었어요')
  })
  it('"원래대로"는 사람이 누를 때만 다리 CAS 되돌리기 — 그 뒤 사람이 바꾼 곳은 둔다고 알림', async () => {
    const calls = withBridge({ status: 'applied', detail: '1 restored; …', data: { restored: 1, kept: 1 } })
    noteMeshWrite('ableton', '/live/t0/d0', 'p1'); noteMeshWrite('ableton', '/live/t0/d0', 'p2'); noteMeshStopped('ableton')
    await restoreMeshWrites('ableton')
    expect(calls).toEqual([{ action: 'restore' }])
    expect(meshWrites.last()?.text).toBe('1개 원래대로 · 1개는 그 뒤에 바뀌어서 두었어요(덮지 않음)')
    expect(meshWrites.pending()).toEqual([])
  })
  it('연결이 없으면 되돌렸다고 하지 않고 알림이 남음(다시 누를 수 있음)', async () => {
    withBridge({ status: 'not-connected', detail: '' })
    noteMeshWrite('ableton', '/live/t0/d0', 'p1'); noteMeshStopped('ableton')
    await restoreMeshWrites('ableton')
    expect(meshWrites.pending()).toEqual(['ableton']); expect(meshWrites.last()?.text).toMatch(/되돌리지 못했어요/)
  })
  it('자동화 걸린 파라미터: 다리 거절 이유를 그 자리에 사람 말로 보임 · 제어권 넘기기는 꺼져 있음', () => {
    noteLiveStats({ refusedBy: { '/live/t0/d0|p1': 'parameter p1 has automation in this Set — writing would override it; read only (delete the automation in Live or pick another knob)' } })
    const r = meshWrites.refusal('/live/t0/d0', 'p1')
    expect(r).toBeDefined(); expect(liveRefusalWords(r!)).toMatch(/자동화가 있어요 — 그물은 자동화를 덮지 않아요/)
    expect(liveRefusalWords('parameter p1 automation is overridden in Live (Re-Enable Automation is lit); read only until it is re-enabled in Live')).toMatch(/Re-Enable Automation/)
    expect(liveRefusalWords('something new')).toBe('something new')
    noteLiveStats({ refusedBy: {} }); expect(meshWrites.refusal('/live/t0/d0', 'p1')).toBeUndefined()
    expect(AUTOMATION_HANDOVER).toBe(false)
  })
})
