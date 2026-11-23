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

describe('자유 코드 다시 계산 — 어느 글로 낸 결과인가(3차)', () => {
  it('결과에는 그 실행의 표시(tag)가 붙고, 늦게 끝난 옛 실행의 표시로 바뀌지 않음', async () => {
    const states: RunState<string>[] = [], run = latestRunner<string>((s) => states.push(s))
    const a = deferred<string>(), b = deferred<string>()
    run.start(() => a.p, 'A글'); run.start(() => b.p, 'B글'); b.res('B'); await tick(); a.res('A'); await tick()
    expect(states.at(-1)).toEqual({ r: 'B', busy: false, error: null, tag: 'B글' })
  })
})

describe('자유 코드 다시 계산 — 기록과 견주기', () => {
  it('기록이 없는 바퀴(null)는 다시 계산이 0이어도 "같음"으로 세지 않고 따로 셈 · 바퀴 수 차이도 따로', () => {
    expect(compareJs([1, null, 0, 2], [1, 0, 0, 3, 9])).toEqual({ pairs: 3, same: 2, max: 1, noRecord: 1, badResult: 0, extra: 1 })
    expect(compareJs([], [0, 0])).toEqual({ pairs: 0, same: 0, max: 0, noRecord: 0, badResult: 0, extra: 2 })
    expect(compareJs([Number.NaN], [Number.NaN])).toMatchObject({ pairs: 0, noRecord: 1, badResult: 0 })
    // 3차: 기록은 있는데 다시 계산한 값이 수가 아니면 "기록 없음"이 아니라 따로
    expect(compareJs([1, 2], [Number.NaN, 2])).toEqual({ pairs: 1, same: 1, max: 0, noRecord: 0, badResult: 1, extra: 0 })
  })
})

import { executeTransaction } from '../model/commands.ts'
import { simExampleProject } from '../loop/particles.ts'
import { extractRule } from '../loop/object.ts'
import { buildFragmentPaste } from '../loop/cut.ts'
import { jsBoxNode } from '../loop/js-box.ts'
import { JsBoxClient } from './js-box-client.ts'
describe('자유 코드 다시 계산 — 붙이기 길의 승인(독립 검토 Codex 11-14)', () => {
  it('작업대에서 고친 글을 붙이면 작품의 그 노드는 고친 글 그대로 · 그 글은 승인 전(값 0 — 상자가 글 전체로 판정) · 같은 글을 승인하면 작품에서도 승인된 글', () => {
    const base = simExampleProject(), A = 'function step(x) { return 0.5 }', B = 'function step(x) { return 0.9 }'
    const r = executeTransaction({ document: base, revision: 0 }, { id: 'j', label: 'j', origin: 'user', ops: [{ type: 'node.add', args: { node: jsBoxNode('jj', A), position: { x: 0, y: 0 } } }] })
    if (!r.ok) throw new Error(r.error.message)
    const p = r.state.document, json = extractRule(p, ['jj'])
    const paste = buildFragmentPaste(p, json, { js: { jj: B } }, 'x', [])
    const done = executeTransaction({ document: p, revision: 0 }, { id: 'p', label: 'p', origin: 'user', ops: paste.ops })
    if (!done.ok) throw new Error(done.error.message)
    const pasted = done.state.document.composition.nodes[paste.idOf.get('jj')!]!
    expect(pasted.js?.source).toBe(B); expect(p.composition.nodes.jj!.js?.source).toBe(A) // 원래 노드는 그대로
    const box = new JsBoxClient(() => { throw new Error('시험에서는 스레드 없음') })
    expect(box.isApproved(B)).toBe(false); expect(box.isApproved(A)).toBe(false)
    box.approve(B); expect(box.isApproved(B)).toBe(true); expect(box.isApproved(A)).toBe(false) // 글 전체 단위 — 고친 글을 승인해도 옛 글은 별개
  })
})
