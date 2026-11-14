// JS-BOX-REPLAY-02 독립 검토(Codex 11-14) 반영: 다시 계산의 결과 귀속(마지막 실행만) · 실패를 숨기지 않음 · 기록 없는 바퀴를 "같음"으로 세지 않음. 등급 unit.
import { describe, expect, it } from 'vitest'
import { compareJs, latestRunner, type RunState } from './bench-js.tsx'

const deferred = <T,>() => { let res!: (v: T) => void, rej!: (e: unknown) => void; const p = new Promise<T>((a, b) => { res = a; rej = b }); return { p, res, rej } }
const tick = () => new Promise((r) => setTimeout(r, 0))

describe('자유 코드 다시 계산 — 결과 귀속', () => {
  it('A를 돌리다 B를 돌리면: A가 늦게 끝나도 B의 결과를 덮지 않고, A는 멈추라는 신호를 받는다 · B가 끝나야 busy가 풀린다', async () => {
    const states: RunState<string>[] = [], run = latestRunner<string>((s) => states.push(s))
    const a = deferred<string>(), b = deferred<string>(); let aSignal!: AbortSignal
    run.start((sig) => { aSignal = sig; return a.p }); run.start(() => b.p)
    expect(aSignal.aborted).toBe(true)
    b.res('B'); await tick(); a.res('A'); await tick()
    expect(states.at(-1)).toEqual({ r: 'B', busy: false, error: null })
    expect(states.some((s) => s.r === 'A')).toBe(false)
  })
  it('A가 먼저 끝나도 B가 도는 중이면 busy 그대로 · 실패는 이유를 보인다(지우지 않음) · 그만둔 것은 실패로 안 보임', async () => {
    const states: RunState<string>[] = [], run = latestRunner<string>((s) => states.push(s))
    const a = deferred<string>(), b = deferred<string>()
    run.start(() => a.p); run.start(() => b.p)
    a.res('A'); await tick()
    expect(states.at(-1)!.busy).toBe(true)
    b.rej(new Error('상자가 멈췄어요')); await tick()
    expect(states.at(-1)).toEqual({ r: null, busy: false, error: '상자가 멈췄어요' })
    const c = deferred<string>(); run.start(() => c.p); run.clear(); c.rej(new DOMException('그만둠', 'AbortError')); await tick()
    expect(states.at(-1)).toEqual({ r: null, busy: false, error: null })
  })
})

describe('자유 코드 다시 계산 — 기록과 견주기', () => {
  it('기록이 없는 바퀴(null)는 다시 계산이 0이어도 "같음"으로 세지 않고 따로 셈 · 바퀴 수 차이도 따로', () => {
    expect(compareJs([1, null, 0, 2], [1, 0, 0, 3, 9])).toEqual({ pairs: 3, same: 2, max: 1, noRecord: 1, extra: 1 })
    expect(compareJs([], [0, 0])).toEqual({ pairs: 0, same: 0, max: 0, noRecord: 0, extra: 2 })
    expect(compareJs([Number.NaN], [Number.NaN])).toMatchObject({ pairs: 0, noRecord: 1 })
  })
})
