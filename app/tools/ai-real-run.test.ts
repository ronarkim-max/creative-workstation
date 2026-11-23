/** ai-real-run: 가짜 답(등급 fake-answer)으로 도구의 계산·기록 모양만 확인 — 실제 모델 실측은 사용자 PC에서 */
import { describe, expect, it } from 'vitest'
import { runTask, totals, TASKS } from './ai-real-run.ts'
import { aiCanvasProject } from '../src/loop/templates.ts'

describe('ai-real-run', () => {
  it('고쳐서 성공한 작업과 끝내 못 한 작업을 사실대로 셈 · 같은 고치기 반복 · 돈 드는 길 없음(부르는 함수만 받음)', async () => {
    const out = aiCanvasProject().composition.nodeOrder[0]!
    const seq = [
      { summary: 'a', steps: [{ add: 'expr-picture', as: 'p', code: '0.3' }, { connect: { from: '$p.out', to: `${out}.image` } }] },
      { summary: 'a', steps: [{ add: 'expr-picture', as: 'p', code: 'sin(u * 8 + t) * v' }, { connect: { from: '$p.out', to: `${out}.image` } }] },
    ]
    let i = 0
    const good = await runTask(TASKS[0]!, 'fake', async () => ({ model: 'fake', content: JSON.stringify(seq[Math.min(i++, 1)]) }), undefined, 3, 'fake-answer')
    expect(good).toMatchObject({ ok: true, calls: 2, repairs: 1, grade: 'fake-answer', groups: 1, invented: 1, corrected: 1 })
    expect(good.firstCodes).toContain('picture-flat'); expect(good.leftCodes).toEqual([])
    const bad = await runTask(TASKS[1]!, 'fake', async () => ({ model: 'fake', content: '{"summary":"x","steps":[{"add":"nope","as":"a"}]}' }), undefined, 2, 'fake-answer')
    expect(bad.ok).toBe(false); expect(bad.calls).toBe(2); expect(bad.firstCodes).toContain('unknown-kind')
    const broken = await runTask(TASKS[2]!, 'fake', async () => { throw new Error('connect ECONNREFUSED 127.0.0.1:11434') }, undefined, 2, 'fake-answer')
    expect(broken.ok).toBe(false); expect(broken.stop).not.toBe('ok')
    expect(totals([good, bad, broken])).toMatchObject({ tasks: 3, succeeded: 1, repairsTotal: 2, fixedByRepair: 1 })
  })
})
