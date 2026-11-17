/** ref-real-run: 가짜 답(실제 모델 아님)으로 도구의 비교·기록 모양만 확인 — 실제 모델 종단은 사용자 PC에서(근거는 진짜 분석기 출력 파일) */
import { describe, expect, it } from 'vitest'
import { compareDrafts, draftWith, REF_REAL_PROMPT } from './ref-real-run.ts'
import { VARIANT_A, VARIANT_B, refsFor, fakePlanAnswer } from '../src/loop/ref-fixtures.ts'

describe('ref-real-run', () => {
  it('같은 프롬프트 · 근거 두 벌 → 근거가 닿은 노드 값·식이 다르다고 셈 · 모델이 못 하면 사실대로', async () => {
    const ra = refsFor(VARIANT_A), rb = refsFor(VARIANT_B)
    const ask = async () => ({ model: 'fake', content: fakePlanAnswer() })
    const a = await draftWith('a', ra, ask, REF_REAL_PROMPT, 2), b = await draftWith('b', rb, ask, REF_REAL_PROMPT, 2)
    expect(a.ok && b.ok, `${a.summary} | ${b.summary}`).toBe(true)
    expect(a.directives).toBe(3); expect(a.uses.length).toBeGreaterThanOrEqual(3)
    const cmp = compareDrafts(a, b)
    expect(cmp).toMatchObject({ bothOk: true, allDirectivesUsed: true, sameShape: true })
    expect(cmp.featuresChanged).toBe(cmp.features.length); expect(cmp.features.map((f) => f.feature)).toEqual(expect.arrayContaining(['image-1:palette', 'video-1:period', 'project-1:modulation']))
    const broken = await draftWith('a', ra, async () => { throw new Error('connect ECONNREFUSED 127.0.0.1:11434') }, REF_REAL_PROMPT, 2)
    expect(broken.ok).toBe(false); expect(broken.stop).not.toBe('ok')
  })
})
