/** PD-08A A6 / S4: Max 패치의 실제 계산 상자 → 우리 식(규칙 이식). 등급: unit(가짜 Max 구조 — 모양은 cw_max_patch.js snapshot과 같음). */
import { describe, expect, it } from 'vitest'
import { boxRule, exprToMax, maxRule } from './max-to-expr.ts'
import { runExpr } from '../model/expr.ts'
import type { TdOp } from './td-structure.ts'

const box = (path: string, name: string, inputs: string[] = [], type = 'box'): TdOp => ({ path, name, type, family: 'BOX', x: 0, y: 0, inputs, refs: [], pars: [] })

describe('Max 계산 상자 → 우리 식', () => {
  it('숫자 상자 → scale → * → expr → mtof 사슬이 같은 값을 낸다', () => {
    const ops = [box('/max/n', 'flonum', [], 'flonum'), box('/max/s', 'scale 0 127 0. 1.', ['/max/n']), box('/max/m', '* 0.5', ['/max/s']), box('/max/e', 'expr $f1 * 24 + 48', ['/max/m']), box('/max/f', 'mtof', ['/max/e'])]
    const r = maxRule(ops, '/max/f'); if ('error' in r) throw new Error(r.error)
    expect(r.boxes).toEqual(['scale 0 127 0. 1.', '* 0.5', 'expr $f1 * 24 + 48', 'mtof'])
    expect(r.stopAt).toBe('flonum')
    const maxValue = (v: number) => 440 * 2 ** ((((v - 0) * (1 - 0)) / 127 * 0.5 * 24 + 48 - 69) / 12)
    for (const v of [0, 64, 127]) expect(runExpr(r.source, v, 0).value).toBeCloseTo(maxValue(v), 9)
  })
  it('정직: 모르는 상자에서 멈춤 · 두 번째 입력($f2)·정수 계산·소리 신호 상자는 그렇다고 말함', () => {
    expect(maxRule([box('/max/a', 'zl.rev')], '/max/a')).toMatchObject({ error: expect.stringContaining('옮길 줄 몰라요') })
    expect(boxRule('expr $f1 + $f2', 'x')).toMatchObject({ error: expect.stringContaining('$f2') })
    expect(boxRule('* 2', 'x')).toMatchObject({ note: expect.stringContaining('정수') })
    expect(boxRule('*~ 0.5', 'x')).toMatchObject({ note: expect.stringContaining('소리 신호 상자') })
    expect(maxRule([box('/max/n', 'flonum', [], 'flonum')], '/max/n')).toMatchObject({ error: expect.stringContaining('숫자 상자') })
  })
})

describe('MAX-FLOAT-TEXT: Max 9.0은 상자 글을 못 알려 줌 — 다리가 표시한 상자는 옮기지 않음(전에는 "* 0.5" → "x * 0")', () => {
  const chain = (mul: string) => [
    { path: '/max/a', name: 'flonum', type: 'flonum', family: 'BOX', inputs: [], refs: [], pars: [] },
    { path: '/max/b', name: mul, type: 'box', family: 'BOX', inputs: ['/max/a'], refs: [], pars: [] },
    { path: '/max/c', name: 'mtof', type: 'mtof', family: 'BOX', inputs: ['/max/b'], refs: [], pars: [] },
  ] as never
  it('저장된 글이면 그대로 옮김(0.5 살아 있음)', () => {
    expect(maxRule(chain('* 0.5'), '/max/c')).toMatchObject({ source: '(440 * pow(2, ((x * 0.5) - 69) / 12))' })
  })
  it('저장 안 된 상자·저장 전 바뀜은 이유와 함께 거절', () => {
    expect(maxRule(chain('* ⟨글 모름: 저장 안 된 상자 — 패치를 저장하면 보여요⟩'), '/max/c')).toEqual({ error: '*: 글 모름: 저장 안 된 상자 — 패치를 저장하면 보여요' })
    expect(maxRule(chain('* 0.5 ⟨저장 전 — 지금 상자와 다를 수 있음⟩'), '/max/c')).toEqual({ error: '* 0.5: 저장 전 — 지금 상자와 다를 수 있음' })
  })
})

describe('우리 식 → Max [expr] 글(같은 뜻만)', () => {
  it('x → $f1 · ^ → pow · clamp·mix·step 풀어 씀 · Max에서 그 글을 다시 우리 식으로 읽으면 같은 값', () => {
    const r = exprToMax('clamp(x ^ 2, 0, 1) + mix(x, 3, 0.5) + step(0.2, x)'); if (!r.ok) throw new Error(r.error)
    expect(r.text).toContain('$f1'); expect(r.text).toContain('pow(')
    const back = maxRule([box('/max/n', 'flonum', [], 'flonum'), box('/max/e', `expr ${r.text}`, ['/max/n'])], '/max/e'); if ('error' in back) throw new Error(back.error)
    for (const v of [-1, 0.1, 0.5, 2]) expect(runExpr(back.source, v, 0).value).toBeCloseTo(runExpr('clamp(x ^ 2, 0, 1) + mix(x, 3, 0.5) + step(0.2, x)', v, 0).value, 9)
  })
  it('시계(t)·지난 값(prev)·조건식·상태는 거절(같은 뜻을 Max expr에서 못 씀)', () => {
    expect(exprToMax('x * sin(t)')).toMatchObject({ ok: false, error: expect.stringContaining('시계') })
    expect(exprToMax('max(x, prev * 0.9)')).toMatchObject({ ok: false, error: expect.stringContaining('지난 값') })
    expect(exprToMax('x > 0 ? 1 : 0')).toMatchObject({ ok: false, error: expect.stringContaining('조건식') })
  })
})
