/**
 * FX-01 Codex 검토 보강: 훅(useGroupRecovery)이 연결 사건(구조 도착·앱 실행기 상태)에 반응하고, 사건이 몰려도 복구가 겹쳐 돌지 않는지.
 * 등급: 단위(진짜 훅 · 진짜 묶음 기록·엔진 · 실제 groupPorts(PK-18 거래) · 가짜 TD 다리 — 답을 늦게 줌).
 */
import { act, render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

describe('FX-01 useGroupRecovery', () => {
  afterEach(() => { delete (window as { creativeConnections?: unknown }).creativeConnections; localStorage.clear(); vi.resetModules() })

  it('연결 전엔 안 보냄 → 구조가 오면 복구 · 구조가 몰려 와도 tdSet이 겹치지 않고 묶음 하나는 한 번만', async () => {
    localStorage.setItem('cw.externalTx.v1', JSON.stringify({ v: 1, txs: [], meta: {}, groups: [{ id: 'g1', label: 'TD 둘', run: 'gOLD', phase: 'running', state: ['applied', 'applied'], log: [], steps: [
      { id: 's0', engine: 'td', label: 'a', where: { path: '/p/x', par: 'a' }, before: 1, after: 2 },
      { id: 's1', engine: 'td', label: 'b', where: { path: '/p/x', par: 'b' }, before: 5, after: 6 },
    ] }] }))
    const td: Record<string, number> = { a: 2, b: 6 }
    let inFlight = 0, maxInFlight = 0, calls = 0
    ;(window as { creativeConnections?: unknown }).creativeConnections = { tdSet: async (x: { par: string; value: number; expect: number }) => {
      calls++; inFlight++; maxInFlight = Math.max(maxInFlight, inFlight)
      await new Promise((r) => setTimeout(r, 30))
      inFlight--
      if (td[x.par] !== x.expect) return { status: 'rejected', detail: `changed since the app saw it (now ${td[x.par]})` }
      td[x.par] = x.value; return { status: 'applied' }
    } }
    const notes: string[] = []
    window.addEventListener('cw-app-notice', (e) => notes.push((e as CustomEvent<string>).detail))
    const { useGroupRecovery } = await import('./group-recover.ts')
    const { structureStores } = await import('../loop/td-structure.ts')
    const { externalGroups } = await import('./external-group.ts')
    function Probe() { useGroupRecovery(null); return null }
    render(<Probe />)
    await act(async () => { await new Promise((r) => setTimeout(r, 20)) })
    expect(calls).toBe(0)
    expect(notes.some((n) => /TouchDesigner 연결을 기다려요/.test(n))).toBe(true)
    const snap = () => structureStores.td.set({ v: 1, root: '/p/x', ops: [{ path: '/p/x', name: 'x', type: 't', family: 'CHOP', x: 0, y: 0, inputs: [], refs: [], pars: [{ name: 'a', label: 'a', value: td.a!, mode: 'constant' }, { name: 'b', label: 'b', value: td.b!, mode: 'constant' }] }] } as never)
    await act(async () => { for (let i = 0; i < 6; i++) snap(); await new Promise((r) => setTimeout(r, 400)) })
    expect(maxInFlight).toBe(1)
    expect(td).toEqual({ a: 1, b: 5 })
    expect(calls).toBe(2) // 걸음마다 한 번 — 몰린 사건으로 두 번 되돌리지 않음
    expect(externalGroups.get('g1')?.phase).toBe('rolled-back')
    expect(notes.filter((n) => /앞서 바뀐 2곳을 원래 값으로 되돌렸어요/.test(n))).toHaveLength(1)
  })
})
