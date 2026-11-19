/**
 * PHYS-TO-MAX-01 측정 도구 — 저장된 진짜 Blender 기록(src/loop/phys-to-max.fixture.json)으로 다시 잰다. 진짜 Blender 왕복은
 * `node tools/phys2max-measure-entry.ts --blender …`(bpy 필요) — 그 기록이 docs/working/evidence/PHYS2MAX-20261118/ 에, bpy 시험은 integrations/tests/test_phys_scenes_read.py 에.
 * 등급: unit(진짜 Blender가 계산한 값 · 진짜 읽기·짓기 · Max 뜻 모형). Max 쪽은 실제 Max 실행 아님.
 */
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { FIXTURE, measure, type Capture } from './phys2max-measure.ts'

describe('PHYS-TO-MAX-01 측정', () => {
  it('장면 12개: 옮길 7개는 Blender 값과 Max 뜻 모형이 9판 모두 5e-6 안 · 거절 5개는 미리 적은 이유로', () => {
    const m = measure(JSON.parse(readFileSync(FIXTURE, 'utf8')) as Capture)
    expect(m.summary).toMatchObject({ scenes: 12, moved: 7, refused: 5, asExpected: 12, runs: 9, maxEqVsMax: 0, allMove: true })
    expect(m.summary.maxBlenderVsMax).toBeLessThan(5e-6)
    for (const c of m.cases) if (c.moved && 'kept' in c) { expect(c.kept!.length).toBeGreaterThan(0); expect(c.lost!.length).toBeGreaterThan(0); expect(c.genBoxes).toBeGreaterThan(3) }
    expect(m.reference).toContain('실제 Max 실행에서 잰 것이 아님')
  })
})
