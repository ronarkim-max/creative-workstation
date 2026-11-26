// FX-01: 다시 켠 뒤 묶음 되돌리기 — 지금 말하는 앱만 길에 넣고, 안 붙은 앱 묶음은 기다림(한 번만 알림), 붙으면 되돌림
import { describe, expect, it } from 'vitest'
import type { Group, StepPort } from '../loop/external-group.ts'
import { GroupStore } from './external-group.ts'
import { readyPorts, recoverOnce, recoveredText } from './group-recover.ts'

const mem = (): Storage => { const m = new Map<string, string>(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { m.set(k, v) }, removeItem: (k) => { m.delete(k) }, clear: () => m.clear(), key: () => null, get length() { return m.size } } }
const old = (state: Group['state'], phase: Group['phase'] = 'running'): Group => ({ id: 'g1', label: '두 앱 값', run: 'gOLD', phase, state, log: [], steps: [
  { id: 's0', engine: 'td', label: 'TD 회전', where: { path: '/a', par: 'r' }, before: 1, after: 2 },
  { id: 's1', engine: 'max', label: 'Max 세기', where: { path: 'obj-1', par: 'v' }, before: 5, after: 6 },
] })
const fake = (vals: Record<string, number>): StepPort => ({
  async send(s, fwd) { const k = String(s.where.par), want = fwd ? s.before : s.after; if (vals[k] !== want) return { status: 'conflict', now: vals[k] }; vals[k] = (fwd ? s.after : s.before) as number; return { status: 'applied' } },
  async observe(s) { return vals[String(s.where.par)] },
})

describe('FX-01 group-recover', () => {
  it('readyPorts: 구조를 받은 앱·열린 작품·다리가 있는 Code Mode 길만', () => {
    const p = {} as StepPort
    const all = { td: p, max: p, blender: p, live: p, internal: p, 'embedded-blender': p, 'cm-blender': p, 'cm-ext': p }
    expect(Object.keys(readyPorts(all, null, (s) => s === 'td', undefined)).sort()).toEqual(['td'])
    expect(Object.keys(readyPorts(all, {} as never, (s) => s === 'ableton', { cmAdopt: () => 0 })).sort()).toEqual(['cm-ext', 'embedded-blender', 'internal', 'live'])
  })

  it('안 붙은 앱이 필요하면 보내지 않고 기다림을 한 번만 알림 → 붙으면 거꾸로 되돌림', async () => {
    const st = mem(); st.setItem('cw.externalTx.v1', JSON.stringify({ v: 1, groups: [old(['applied', 'sending'])] }))
    const groups = new GroupStore(() => st, 'gNEW'), told = new Set<string>(), said: string[] = []
    const td = { r: 2 }, max = { v: 6 }
    let r = await recoverOnce(groups, { td: fake(td) }, told, (t) => said.push(t))
    expect(r.waiting.map((g) => g.id)).toEqual(['g1']); expect(td.r).toBe(2)
    await recoverOnce(groups, { td: fake(td) }, told, (t) => said.push(t))
    expect(said.filter((t) => t.includes('Max 연결을 기다려요'))).toHaveLength(1)
    r = await recoverOnce(groups, { td: fake(td), max: fake(max) }, told, (t) => said.push(t))
    expect(r.recovered[0]!.phase).toBe('rolled-back'); expect([td.r, max.v]).toEqual([1, 5])
    expect(said.at(-1)).toMatch(/「두 앱 값」.*앞서 바뀐 2곳을 원래 값으로 되돌렸어요/)
    // 저장된 기록도 끝남 → 다음 실행에서 또 하지 않음
    const again = new GroupStore(() => st, 'gNEXT')
    expect((await again.recover({ td: fake(td), max: fake(max) })).recovered).toHaveLength(0)
  })

  it('사람이 그새 바꾼 값은 덮지 않고 걸음 이름·이유로 알림(needs-person)', async () => {
    const st = mem(); st.setItem('cw.externalTx.v1', JSON.stringify({ v: 1, groups: [old(['applied', 'applied'], 'undoing')] }))
    const td = { r: 9 }, max = { v: 6 }
    const r = await recoverOnce(new GroupStore(() => st, 'gNEW'), { td: fake(td), max: fake(max) }, new Set(), () => undefined)
    const g = r.recovered[0]!
    expect(g.phase).toBe('needs-person'); expect([td.r, max.v]).toEqual([9, 5])
    expect(recoveredText(g)).toMatch(/1\/2곳만 원래 값.* · TD 회전\(TouchDesigner\): 그새 사람·다른 쪽이 바꿔 덮지 않았어요/)
  })
})

// ---- Codex 검토(11-26) 보강 ----
import { appRunStore } from '../loop/app-run.ts'
import { structureStores } from '../loop/td-structure.ts'
import { groupPorts } from './undo-group.ts'

describe('FX-01 검토 보강', () => {
  it('① 적용 안 된 걸음(not-applied)은 되돌렸다고 세지 않음', () => {
    const g = { ...old(['not-applied', 'not-applied'], 'rolled-back') }
    expect(recoveredText(g)).not.toMatch(/되돌렸어요/)
    expect(recoveredText(g)).toMatch(/바뀐 곳이 없었어요/)
    const h = { ...old(['undone', 'not-applied'], 'rolled-back') }
    expect(recoveredText(h)).toMatch(/앞서 바뀐 1곳을 원래 값으로 되돌렸어요/)
    expect(recoveredText(h)).toMatch(/1곳은 적용되지 않았던 것으로 확인/)
  })

  it('readyPorts: 구조를 받았어도 지금 끊긴 앱(앱 실행기 reconnecting)은 길에 넣지 않음', () => {
    const p = {} as StepPort
    appRunStore.set([{ app: 'touchdesigner', label: 'TD', state: 'reconnecting', since: null, tries: 1, lastOk: null, detail: '', ownLaunch: false, background: '' }])
    try {
      expect(Object.keys(readyPorts({ td: p }, null, () => true))).toEqual([])
      appRunStore.set([{ app: 'touchdesigner', label: 'TD', state: 'connected', since: null, tries: 0, lastOk: 1, detail: '', ownLaunch: false, background: '' }])
      expect(Object.keys(readyPorts({ td: p }, null, () => true))).toEqual(['td'])
    } finally { appRunStore.set([]) }
  })

  it('실제 groupPorts(PK-18 거래·다리 CAS): 끊긴 동안은 보내지 않고, 다시 이어지면 우리 값만 되돌리고 사람 값은 덮지 않음', async () => {
    const tdVals: Record<string, number> = { rotate: 45, sx: 1 }, calls: unknown[] = []
    ;(globalThis as { creativeConnections?: unknown }).creativeConnections = { tdSet: (x: { par: string; value: number; expect: number }) => {
      calls.push(x); const now = tdVals[x.par]
      if (now !== x.expect) return Promise.resolve({ status: 'rejected', detail: `changed in TouchDesigner since the app saw it (now ${now}); not overwritten` })
      tdVals[x.par] = x.value; return Promise.resolve({ status: 'applied' })
    } }
    const st = mem()
    st.setItem('cw.externalTx.v1', JSON.stringify({ v: 1, groups: [{ id: 'g2', label: 'TD 둘', run: 'gOLD', phase: 'running', state: ['applied', 'sending'], log: [], steps: [
      { id: 's0', engine: 'td', label: 'turn · Rotate', where: { path: '/p/turn', par: 'rotate' }, before: 10, after: 3 },
      { id: 's1', engine: 'td', label: 'turn · Scale X', where: { path: '/p/turn', par: 'sx' }, before: 2, after: 1 },
    ] }] }))
    const groups = new GroupStore(() => st, 'gNEW'), told = new Set<string>()
    const snap = () => structureStores.td.set({ v: 1, root: '/p/turn', ops: [{ path: '/p/turn', name: 'turn', type: 'x', family: 'TOP', x: 0, y: 0, inputs: [], refs: [], pars: [{ name: 'rotate', label: 'R', value: tdVals.rotate!, mode: 'constant' }, { name: 'sx', label: 'S', value: tdVals.sx!, mode: 'constant' }] }] } as never)
    try {
      snap()
      appRunStore.set([{ app: 'touchdesigner', label: 'TD', state: 'reconnecting', since: null, tries: 1, lastOk: null, detail: '', ownLaunch: false, background: '' }])
      let r = await recoverOnce(groups, readyPorts(groupPorts(null), null), told, () => undefined)
      expect(r.waiting).toHaveLength(1); expect(calls).toHaveLength(0)
      appRunStore.set([{ app: 'touchdesigner', label: 'TD', state: 'connected', since: null, tries: 0, lastOk: 1, detail: '', ownLaunch: false, background: '' }])
      snap()
      r = await recoverOnce(groups, readyPorts(groupPorts(null), null), told, () => undefined)
      expect(r.recovered[0]!.phase).toBe('needs-person')
      expect(tdVals).toEqual({ rotate: 45, sx: 2 }) // 사람 값 45 그대로 · 우리 값 1만 원래 2로
    } finally { appRunStore.set([]); structureStores.td.set(null); delete (globalThis as { creativeConnections?: unknown }).creativeConnections }
  })
})
