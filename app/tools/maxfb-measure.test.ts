/**
 * MAX-FEEDBACK-01 측정 도구 — Blender 없이 도는 몫(그림 쪽: 실제 결과 바퀴)과 요약 숫자. 진짜 Blender 왕복은 여기서 돌지 않는다(bpy 필요) —
 * `node tools/maxfb-measure-entry.ts --blender …`이 잰 기록이 docs/working/evidence/MAXFB-20261118/ 에, bpy 시험은 integrations/tests/test_gn_feedback_from_spec.py 에 있다.
 * 등급: unit(진짜 분석기 · 진짜 결과 바퀴 · 새로 만든 패치 글).
 */
import { describe, expect, it } from 'vitest'
import { measureAll } from './maxfb-measure.ts'

describe('MAX-FEEDBACK-01 측정(그림 쪽)', () => {
  it('옮긴 9개 모두 실제 결과 바퀴 수열이 기준(Max 뜻 모형)과 같고 그림 화소가 값을 따라감 · 거절 6개는 미리 적은 이유로', () => {
    const m = measureAll(60)
    expect(m.summary).toMatchObject({ patches: 15, moved: 9, refused: 6, refusedAsExpected: 6, blender: 'Blender 없이 돌림(--blender 없음)' })
    expect(m.summary.picture.runs).toBe(21); expect(m.summary.picture.maxAbsDiff).toBeLessThan(1e-9); expect(m.summary.picture.pixelsFollow).toBe(21)
    for (const c of m.cases) if (c.moved && 'picture' in c) { expect(c.kept!.length).toBeGreaterThan(0); expect(c.lost!.length).toBeGreaterThan(0); expect(c.picture!.every((r) => r.head.some((v) => v !== 0))).toBe(true) }
    expect(m.reference).toContain('실제 Max 실행에서 잰 것이 아님')
  })
})
