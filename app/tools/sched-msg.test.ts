// EXP-SAMPLE-SCHED-01: 메시지 v1 견본(experiments/sample-sched/contract/fixtures — Rust 쪽도 같은 파일로 시험) — 좋은 견본은 통과·그대로 왕복, 틀린 견본은 이유와 함께 거절. 등급 unit.
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { checkRequest, checkResult } from '../src/loop/sched-msg.ts'

const DIR = join(new URL('../../', import.meta.url).pathname, 'experiments/sample-sched/contract/fixtures')
const files = readdirSync(DIR).filter((f) => f.endsWith('.json'))
const load = (f: string) => JSON.parse(readFileSync(join(DIR, f), 'utf8')) as unknown
const check = (f: string, x: unknown) => (f.includes('req-') ? checkRequest(x) : checkResult(x))

describe('메시지 v1 견본', () => {
  it('좋은 견본(req-*·res-*)은 모두 통과하고 JSON 왕복이 같음 · 틀린 견본(bad-*)은 모두 거절', () => {
    const good = files.filter((f) => !f.startsWith('bad-')), bad = files.filter((f) => f.startsWith('bad-'))
    expect(good.length).toBeGreaterThanOrEqual(11); expect(bad.length).toBeGreaterThanOrEqual(7)
    for (const f of good) { const x = load(f), r = check(f, x); expect(r.ok, `${f}: ${r.ok ? '' : r.reason}`).toBe(true); if (r.ok) expect(JSON.parse(JSON.stringify(r.value))).toEqual(x) }
    for (const f of bad) expect(check(f, load(f)).ok, f).toBe(false)
  })
  it('거절 이유가 구체적: 모르는 판 · 늦음 정책 빠짐 · PascalCase 상태(생성기 기본 출력 모양) · 적용인데 샘플 없음', () => {
    const why = (f: string) => { const r = check(f, load(f)); return r.ok ? '' : r.reason }
    expect(why('bad-req-version.json')).toMatch(/^schema-version/)
    expect(why('bad-req-missing-late.json')).toMatch(/^late/)
    expect(why('bad-res-status.json')).toMatch(/모르는 값 Applied/)
    expect(why('bad-res-applied-null-frame.json')).toMatch(/actualFrame/)
  })
})
