import { describe, expect, it } from 'vitest'
import { captureFidelity, NOT_RESTORED } from './fidelity.ts'

const rec = (over: Partial<Parameters<typeof captureFidelity>[0]> = {}) => ({ t: [0, 1, 2], gaps: [] as [number, number][], truncated: false, revision: 5, firstRevision: 5, ...over })
describe('Q-04 포착 정확도 표시', () => {
  it('구조가 그대로·빈틈 없음 → 결정적 재생(MOCK), 복원 안 되는 것도 늘 적음', () => {
    const f = captureFidelity(rec())
    expect(f.level).toBe('deterministic-mock')
    expect(f.lines.join('\n')).toContain('잡는 동안 바뀌지 않음')
    expect(f.lines).toContain(NOT_RESTORED)
  })
  it('잡는 동안 구조가 바뀜 / 빈틈 / 잘림 / 예전 기록(판 정보 없음) → 근사, 이유를 적음', () => {
    expect(captureFidelity(rec({ firstRevision: 3 })).lines.join('\n')).toContain('잡는 동안 바뀜(판 3 → 5)')
    for (const r of [rec({ firstRevision: 3 }), rec({ gaps: [[0.5, 0.7]] }), rec({ firstRevision: undefined })]) expect(captureFidelity(r).level).toBe('approximate')
    expect(captureFidelity(rec({ firstRevision: undefined })).lines.join('\n')).toContain('기록 없음')
    expect(captureFidelity(rec({ gaps: [[0.5, 0.7]] })).lines[0]).toContain('빈틈 1곳')
    expect(captureFidelity(rec({ truncated: true }))).toMatchObject({ level: 'deterministic-mock', lines: expect.arrayContaining([expect.stringContaining('있는 만큼만')]) }) // 잘림은 표시만
  })
})
