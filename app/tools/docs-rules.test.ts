/**
 * CW-002 "각 Task 시작 기록에 정독 원문 경로·버전·충돌 여부와 적용 철학 판단이 있고 오래된 요약이 승인을 덮지 않는다" — 자동 검사에 묶음(2026-11-14).
 * AGENTS.md READ-STAGE-01 4항("인계·결과 보고에 그 단계에서 읽은 원문을 한 줄로")과 PHILOSOPHY-OPS-01("Philosophy fit 한 줄")을 CURRENT_STATE의 R4 작업 절마다 확인한다.
 * 확인하는 것은 **줄이 있는지**뿐이다 — 정말 읽었는지·판단이 옳은지는 사람(독립 검토)의 몫. 앞으로 쓰는 "## R4 이어 하기 …" 절에 두 줄이 없으면 전체 검사가 멈춘다.
 */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const text = readFileSync(new URL('../../docs/working/CURRENT_STATE.md', import.meta.url), 'utf8')
const sections = text.split(/\n(?=## )/).filter((s) => s.startsWith('## R4 이어 하기'))

describe('CW-002 작업 기록의 두 줄', () => {
  it('R4 작업 절이 있고(검사가 헛돌지 않음), 절마다 사용자 원문 인용이 있다', () => {
    expect(sections.length).toBeGreaterThanOrEqual(7)
    for (const s of sections) expect(/사용자 원문|사용자 결정|사용자 지시/.test(s), s.split('\n')[0]).toBe(true)
  })
  it('절마다 "읽은 원문" 줄과 "Philosophy fit" 줄이 있다', () => {
    for (const s of sections) {
      const head = s.split('\n')[0]!
      expect(s.includes('읽은 원문'), `${head} — "읽은 원문" 줄 없음`).toBe(true)
      expect(s.includes('Philosophy fit'), `${head} — "Philosophy fit" 줄 없음`).toBe(true)
    }
  })
})
