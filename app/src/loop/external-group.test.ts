import { describe, expect, it } from 'vitest'
import { GroupJournal, makeGroup, recover, redoGroup, rollback, runGroup, undoGroup, type GroupStep, type Ports, type StepEngine, type StepPort } from './external-group.ts'

/** CAS를 지키는 가짜 프로그램 하나(값 표) + 주입: 거절·답 잃음(적용됨/안 됨)·관찰 못 함 */
function fakeProgram() {
  const v = new Map<string, unknown>()
  const inject = new Map<string, 'refuse' | 'lose-applied' | 'lose-unsent' | 'undo-refuse' | 'undo-lose'>()
  let blind = false
  const port: StepPort = {
    async send(s, forward) {
      const k = String(s.where.k), i = inject.get(`${forward ? 'do' : 'undo'}:${s.id}`)
      if (i === 'refuse' || i === 'undo-refuse') return { status: 'refused', detail: '주입 거절' }
      if (i === 'lose-unsent') return { status: 'unknown' }
      const expect = forward ? s.before : s.after
      if (v.get(k) !== expect) return { status: 'conflict', now: v.get(k), detail: `since the app saw it (now ${String(v.get(k))})` }
      v.set(k, forward ? s.after : s.before)
      return i === 'lose-applied' || i === 'undo-lose' ? { status: 'unknown' } : { status: 'applied' }
    },
    async observe(s) { return blind ? undefined : v.get(String(s.where.k)) },
  }
  return { v, inject, port, setBlind: (b: boolean) => { blind = b } }
}
const ENGINES: StepEngine[] = ['td', 'blender', 'max', 'live', 'embedded-blender', 'internal']
function setup() {
  const progs = Object.fromEntries(ENGINES.map((e) => [e, fakeProgram()])) as Record<StepEngine, ReturnType<typeof fakeProgram>>
  const ports: Ports = Object.fromEntries(ENGINES.map((e) => [e, progs[e].port]))
  const steps: GroupStep[] = ENGINES.map((e, i) => ({ id: `s${i}`, engine: e, label: `${e} 값`, where: { k: 'x' }, before: i, after: i + 10 }))
  ENGINES.forEach((e, i) => progs[e].v.set('x', i))
  const vals = () => ENGINES.map((e) => progs[e].v.get('x'))
  return { progs, ports, steps, vals }
}

describe('TXN-GROUP-01 묶음: 앞으로·실패 뒤 거꾸로·다시 켠 뒤 복구', () => {
  it('모두 되면 committed, 묶음 실행 취소는 거꾸로 전부 원래 값, 다시 실행은 다시 전부', async () => {
    const { ports, steps, vals } = setup()
    const g = await runGroup(makeGroup('g', '여섯 프로그램', steps, 'r1'), ports)
    expect(g.phase).toBe('committed'); expect(vals()).toEqual([10, 11, 12, 13, 14, 15])
    await undoGroup(g, ports); expect(g.phase).toBe('undone'); expect(vals()).toEqual([0, 1, 2, 3, 4, 5])
    await redoGroup(g, ports); expect(g.phase).toBe('committed'); expect(vals()).toEqual([10, 11, 12, 13, 14, 15])
  })
  for (let k = 0; k < 6; k++) for (const kind of ['refuse', 'lose-unsent', 'conflict'] as const) {
    it(`${k}번째 걸음 ${kind} → 앞서 된 걸음까지 거꾸로 되돌려 모두 원래 값(rolled-back)`, async () => {
      const { progs, ports, steps, vals } = setup()
      if (kind === 'conflict') progs[ENGINES[k]!].v.set('x', 99); else progs[ENGINES[k]!].inject.set(`do:s${k}`, kind)
      const saved: string[] = []
      const g = await runGroup(makeGroup('g', 'x', steps, 'r1'), ports, (x) => saved.push(x.state.join(',')))
      const want = [0, 1, 2, 3, 4, 5]; if (kind === 'conflict') want[k] = 99 // 사람이 바꾼 값은 그대로(덮지 않음)
      expect(vals()).toEqual(want)
      expect(g.phase).toBe('rolled-back')
      expect(g.stopAt).toBe(k)
      expect(g.state.slice(k + 1).every((s) => s === 'pending')).toBe(true) // 멈춘 뒤로는 보내지 않음
      expect(saved.some((s) => s.split(',')[k] === 'sending')).toBe(true) // 보내기 전에 먼저 적음
    })
  }
  it('답을 잃었지만 실제로 됐다(lose-applied) → 관찰로 됨을 알고 계속 → committed', async () => {
    const { progs, ports, steps, vals } = setup()
    progs.max.inject.set('do:s2', 'lose-applied')
    const g = await runGroup(makeGroup('g', 'x', steps, 'r1'), ports)
    expect(g.phase).toBe('committed'); expect(vals()).toEqual([10, 11, 12, 13, 14, 15])
  })
  it('답을 잃고 관찰도 못 함 → 멈추고 되돌림: 모르는 걸음도 CAS 되돌리기로 정리(적용됐으면 되돌림)', async () => {
    const { progs, ports, steps, vals } = setup()
    progs.max.inject.set('do:s2', 'lose-applied'); progs.max.setBlind(true)
    const g = await runGroup(makeGroup('g', 'x', steps, 'r1'), ports)
    expect(g.phase).toBe('rolled-back'); expect(vals()).toEqual([0, 1, 2, 3, 4, 5]); expect(g.state[2]).toBe('undone')
  })
  it('답을 잃고 관찰도 못 하고 실제로 안 됨 → 되돌리기 CAS 거절이 알려 준 지금 값(before)으로 "안 됨"을 앎', async () => {
    const { progs, ports, steps, vals } = setup()
    progs.max.inject.set('do:s2', 'lose-unsent'); progs.max.setBlind(true)
    const g = await runGroup(makeGroup('g', 'x', steps, 'r1'), ports)
    expect(g.phase).toBe('rolled-back'); expect(vals()).toEqual([0, 1, 2, 3, 4, 5]); expect(g.state[2]).toBe('not-applied')
  })
  it('실패 뒤 되돌리는 사이 사람이 앞 걸음 값을 바꿈 → 그 값은 덮지 않고 needs-person, 나머지는 원래 값', async () => {
    const { progs, ports, steps, vals } = setup()
    progs.internal.inject.set('do:s5', 'refuse')
    const orig = progs.live.port.send
    progs.live.port.send = async (s, f) => { const r = await orig(s, f); if (f) progs.live.v.set('x', 77); return r } // 쓰고 나서 사람이 바꿈
    const g = await runGroup(makeGroup('g', 'x', steps, 'r1'), ports)
    expect(g.phase).toBe('needs-person'); expect(vals()).toEqual([0, 1, 2, 77, 4, 5]); expect(g.state[3]).toBe('undo-conflict')
  })
  it('되돌리기를 거절당함 → 아직 우리 값이라 needs-person(undo-refused)으로 이유와 함께', async () => {
    const { progs, ports, steps } = setup()
    progs.internal.inject.set('do:s5', 'refuse'); progs.td.inject.set('undo:s0', 'undo-refuse')
    const g = await runGroup(makeGroup('g', 'x', steps, 'r1'), ports)
    expect(g.phase).toBe('needs-person'); expect(g.state[0]).toBe('undo-refused'); expect(progs.td.v.get('x')).toBe(10)
    expect(g.log.at(-1)!.text).toMatch(/사람이 볼 것 1걸음/)
  })
  it('되돌리기 답을 잃고 관찰도 못 함 → 같은 되돌리기를 CAS로 한 번 더: 이미 되돌려졌다는 지금 값으로 undone(덮어쓰지 않음)', async () => {
    const { progs, ports, steps, vals } = setup()
    const g = await runGroup(makeGroup('g', 'x', steps, 'r1'), ports)
    progs.max.inject.set('undo:s2', 'undo-lose'); progs.max.setBlind(true)
    const orig = progs.max.port.send; let undoSends = 0
    progs.max.port.send = async (s, f) => { if (!f) { undoSends++; if (undoSends === 2) progs.max.inject.delete('undo:s2') } return orig(s, f) }
    await undoGroup(g, ports)
    expect(g.phase).toBe('undone'); expect(vals()).toEqual([0, 1, 2, 3, 4, 5]); expect(undoSends).toBe(2)
  })
  it('묶음 실행 취소 때 사람이 바꾼 값은 덮지 않음', async () => {
    const { progs, ports, steps, vals } = setup()
    const g = await runGroup(makeGroup('g', 'x', steps, 'r1'), ports)
    progs.blender.v.set('x', 55)
    await undoGroup(g, ports)
    expect(g.phase).toBe('needs-person'); expect(vals()).toEqual([0, 55, 2, 3, 4, 5])
  })
  it('연결 없는 프로그램 걸음 → 보내지 않고 앞서 된 것 되돌림', async () => {
    const { ports, steps, vals } = setup()
    const p = { ...ports }; delete p.live
    const g = await runGroup(makeGroup('g', 'x', steps, 'r1'), p)
    expect(g.phase).toBe('rolled-back'); expect(vals()).toEqual([0, 1, 2, 3, 4, 5])
  })
  it('다시 켠 뒤: 보내는 중 꺼진 묶음(저장된 기록만)을 찾아 거꾸로 되돌림 · 연결이 아직 없으면 기다림', async () => {
    const { ports, steps, vals } = setup()
    let snapshot: unknown = null
    const g = makeGroup('g', 'x', steps, 'r1')
    // 세 번째 걸음을 보낸 뒤(값은 바뀜) "됨"을 적기 전에 앱이 꺼짐
    const crash = new Error('crash')
    await expect(runGroup(g, ports, (x) => { if (x.state[2] === 'applied') throw crash; snapshot = JSON.parse(JSON.stringify(x)) })).rejects.toBe(crash)
    expect(vals()).toEqual([10, 11, 12, 3, 4, 5])
    const j = GroupJournal.from([snapshot])
    expect(j.open()).toHaveLength(1); expect(j.open()[0]!.state[2]).toBe('sending')
    const partial = { ...ports }; delete partial.max
    const w = await recover(j.open(), partial, 'r2'); expect(w.waiting).toHaveLength(1); expect(vals()).toEqual([10, 11, 12, 3, 4, 5])
    const r = await recover(j.open(), ports, 'r2')
    expect(r.recovered).toHaveLength(1); expect(r.recovered[0]!.phase).toBe('rolled-back'); expect(vals()).toEqual([0, 1, 2, 3, 4, 5])
    expect((await recover(j.open(), ports, 'r3')).recovered).toHaveLength(0) // 한 번만
  })
  it('같은 실행의 묶음은 recover가 건드리지 않음 · 끝난 묶음 rollback은 다시 해도 그대로', async () => {
    const { ports, steps } = setup()
    const g = makeGroup('g', 'x', steps, 'r1')
    expect((await recover([g], ports, 'r1')).recovered).toHaveLength(0)
    await runGroup(g, ports); await undoGroup(g, ports)
    const again = await rollback(g, ports, undefined, 'undo'); expect(again.phase).toBe('undone')
    expect(() => makeGroup('d', 'x', [steps[0]!, steps[0]!], 'r1')).toThrow(/겹/)
  })
})
