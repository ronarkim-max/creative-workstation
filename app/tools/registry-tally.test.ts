/**
 * CW-003 "완료한 작업은 재작업 목록에서 제외되고 부분 완료는 정확히 남은 검증 단위로 나뉜다" — 등록부와 집계가 어긋나지 않게(2026-11-14).
 * ① 집계 4절(남은 것)의 항목이 등록부에서 이유 없이 "완료"로 적혀 있지 않다(11-14에 낡은 줄 11개를 찾음 — 다시 생기면 실패)
 * ② 남은 항목마다 막힌 까닭 표시([혼자]·[기기]…)와 재개에 필요한 행동 칸이 비어 있지 않다 ③ 표의 개수가 머리의 숫자와 같고 합이 139.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const W = join(new URL('../../', import.meta.url).pathname, 'docs/working')
const tally = readFileSync(join(W, 'R4_TALLY_20261114.md'), 'utf8')
const registry = readFileSync(join(W, 'STATUS_REGISTRY.md'), 'utf8')
const ID = /^\| ((?:PK|PD|CW)-[0-9A-Z]+) \|/gm
const remainSec = tally.split('## 4.')[1].split('## 5.')[0]
const autoLine = tally.split('## 3.')[1].split('\n').find((l) => /CW-|PK-/.test(l))!
const remain = [...remainSec.matchAll(ID)].map((m) => m[1])
const auto = autoLine.split('·').map((s) => s.trim())
const head = (name: string) => Number(new RegExp(`\\| ${name}[^|]*\\| (\\d+) \\|`).exec(tally)![1])

describe('CW-003 등록부 ↔ 집계', () => {
  it('남은 항목이 등록부에서 이유 없이 "완료"로 적혀 있지 않다', () => {
    const stale = registry.split('\n').filter((l) => { const m = /^\|\s*\**((?:PK|PD|CW)-[0-9A-Z]+)/.exec(l); return m && remain.includes(m[1]) && /\|\s*\**완료\**\s*\|/.test(l) && !l.includes('11-14 집계') })
    expect(stale).toEqual([])
  })
  it('남은 항목마다 막힌 까닭 표시와 재개 행동이 있다', () => {
    const rows = remainSec.split('\n').filter((l) => /^\| (PK|PD|CW)-/.test(l)).map((l) => l.split('|').map((c) => c.trim()))
    expect(rows.filter((c) => !/^\[[^\]]+\]/.test(c[3]) || c[4].length < 2)).toEqual([])
  })
  it('머리의 숫자 = 표에서 센 수 · 합 139 · 겹침 없음', () => {
    expect(remain.length).toBe(head('남은 것'))
    expect(auto.length).toBe(head('자동 검증 범위만 완료'))
    expect(new Set([...remain, ...auto]).size).toBe(remain.length + auto.length)
    expect(head('원문 수용 조건 충족 — 남은 것 없음') + head('원문 수용 조건 충족 — 덧붙은 확인 남음') + auto.length + remain.length).toBe(139)
  })
})
