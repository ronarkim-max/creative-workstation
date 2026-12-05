/**
 * CW-003 "완료한 작업은 재작업 목록에서 제외되고 부분 완료는 정확히 남은 검증 단위로 나뉜다" — 등록부와 집계가 어긋나지 않게(2026-11-14).
 * ① 집계 4절(남은 것)의 항목이 등록부에서 이유 없이 "완료"로 적혀 있지 않다(11-14에 낡은 줄 11개를 찾음 — 다시 생기면 실패)
 * ② 남은 항목마다 막힌 까닭 표시([혼자]·[기기]…)와 재개에 필요한 행동 칸이 비어 있지 않다 ③ 표의 개수가 머리의 숫자와 같고 합이 139.
 * ④ (FX-20/E-D7, 11-26) 등록부 R4 절의 갱신 칸(머리 `## YYYY-MM-DD … R4 … 갱신` · 그 절 안 `- **YYYY-MM-DD … 갱신` 줄)의 가장 새 날짜가 R4 기록 파일(`R4_*_YYYYMMDD.md`) 가운데 가장 새 것보다 앞서지 않는다
 *    — ③까지는 집계 머리 숫자만 대조해 R4 줄이 11-14에 멈춘 채 11-18 검증·11-22 남은 것 기록이 생겨도 못 잡았다(SURVEY_E_R4 E-D7).
 */
import { readFileSync, readdirSync } from 'node:fs'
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
  it('등록부 R4 절의 마지막 갱신 날짜가 가장 새 R4 기록 파일보다 앞서지 않는다', () => {
    const u = r4Updates(registry)
    expect(u.heads, 'STATUS_REGISTRY에 `## YYYY-MM-DD … R4 … 갱신` 머리가 없음 — R4 절 갱신 날짜를 그 꼴의 머리로 적기').toBeGreaterThan(0)
    expect(u.bad, 'R4 갱신 날짜가 달력에 없는 날').toEqual([])
    const files = r4Files(readdirSync(W))
    expect(files.length, `docs/working에 R4_<이름>_YYYYMMDD.md 기록 파일이 없음 — 대조할 것이 없음`).toBeGreaterThan(0)
    expect(files.filter((x) => x.d === null).map((x) => x.f), 'R4 기록 파일 이름의 날짜가 달력에 없는 날').toEqual([])
    const newest = files.reduce((a, x) => (x.d! > a.d! ? x : a))
    expect(u.last, `STATUS_REGISTRY R4 갱신이 ${u.last}에 멈춤 — 그 뒤 ${newest.f}가 생김: R4 절에 '- **YYYY-MM-DD … 갱신**' 줄(또는 '## YYYY-MM-DD R4 … 갱신' 머리)을 그 기록까지 더하기`).toBeGreaterThanOrEqual(newest.d!)
  })
  it('④의 날짜 읽기: 갱신 칸만(본문 예정 날짜 무시) · 해까지 쓴 날짜(해 넘김) · 앞뒤 글자 붙은 것·달력 없는 날 거름 · 파일 이름 숫자 섞임', () => {
    const doc = (body: string) => `# 등록부\n## 2026-11-12 R4-0 갱신 — 표\n${body}\n## 다른 절\n- **2027-05-01 R4 갱신:** 다른 절이라 안 셈\n`
    expect(r4Updates(doc('- 11-30 재검토 예정 · 2026-12-25 회의')).last).toBe(20261112) // 본문 날짜는 갱신이 아님
    expect(r4Updates(doc('- **2026-11-26 전수조사 갱신(이 절보다 이김):** …')).last).toBe(20261126)
    expect(r4Updates(doc('- **2027-01-02 해 넘김 갱신:** …')).last).toBe(20270102)
    expect(r4Updates(doc('- **v2026-11-30 갱신:** 앞 글자')).last).toBe(20261112)
    expect(r4Updates(doc('- **2026-11-301 갱신:** 뒤 숫자')).last).toBe(20261112)
    expect(r4Updates(doc('- **2026-02-30 갱신:** 없는 날')).bad).toEqual(['2026-02-30'])
    expect(r4Updates('# 등록부\n## R4 표\n').heads).toBe(0) // 머리가 없으면 0(위 시험이 이유를 말함)
    // FX-15 3차(Codex 2차): 날짜 뒤 글자 · '갱신 예정' · `#` 절 경계 · R40 같은 다른 이름
    expect(r4Updates(doc('- **2027-01-02v 갱신:** 뒤 글자')).last).toBe(20261112)
    expect(r4Updates(doc('- **2027-01-02 갱신 예정:** 아직 안 한 계획')).last).toBe(20261112)
    expect(r4Updates(doc('- **2027-01-02 예정된 R4 재검토 갱신:** 계획')).last).toBe(20261112)
    expect(r4Updates(doc('')).last).toBe(20261112)
    expect(r4Updates(`# 등록부\n## 2026-11-12 R4-0 갱신 — 표\n# 다른 큰 절\n- **2027-03-03 R4 갱신:** 다른 절\n`).last).toBe(20261112)
    expect(r4Updates(`# 등록부\n## 2026-11-12 R4-0 갱신 — 표\n### 2026-11-13 작은 머리(절 안)\n- **2026-11-20 갱신:** 같은 절\n`).last).toBe(20261120)
    expect(r4Updates(`# 등록부\n## 2027-02-02 R40 갱신 — 다른 이름\n- **2027-02-03 갱신:** …\n`).heads).toBe(0)
    expect(r4Updates(`# 등록부\n## 2027-02-02 PR4 갱신\n`).heads).toBe(0)
    expect(r4Updates(`# 등록부\n## 2027-02-02 R4X 갱신\n`).heads).toBe(0) // 4차(Codex 3차): 뒤에 글자가 붙은 다른 이름
    expect(r4Updates(`# 등록부\n## 2027-02-02 R4-0 갱신\n`).heads).toBe(1)
    expect(r4Updates(`# 등록부\n## 2027-02-02 (R4) 갱신\n`).heads).toBe(1)
    expect(r4Updates(`# 2027-02-02 R4 갱신 — 큰 머리\n`)).toMatchObject({ heads: 1, last: 20270202 })
    expect(r4Updates(`## 2027-02-02 R4 갱신 예정\n- **2027-02-03 갱신:** …\n`)).toMatchObject({ heads: 0, last: 0 })
    expect(r4Updates(`## 2027-02-02x R4 갱신\n`).heads).toBe(0)
    expect(r4Files(['R4_REMAINING_20261122.md', 'R4_PHASE2_20261126.md', 'R4_notes_20261127.md', 'R4_X_20261340.md', 'R4_20261122.md', 'XR4_A_20261122.md'])).toEqual([
      { f: 'R4_REMAINING_20261122.md', d: 20261122 }, { f: 'R4_PHASE2_20261126.md', d: 20261126 }, { f: 'R4_notes_20261127.md', d: 20261127 }, { f: 'R4_X_20261340.md', d: null }])
  })
})

/** 해까지 쓴 진짜 달력 날짜 → YYYYMMDD(없는 날이면 null) */
function ymd(y: string, m: string, d: string) { const t = new Date(Date.UTC(+y, +m - 1, +d)); return t.getUTCFullYear() === +y && t.getUTCMonth() === +m - 1 && t.getUTCDate() === +d ? Number(`${y}${m}${d}`) : null }
/**
 * 등록부 R4 절의 갱신 날짜(FX-15 2차 — Codex: 절 안 모든 날짜의 최댓값은 '예정' 날짜로 가짜 통과):
 * 갱신 칸 = ① R4 절 머리 `## YYYY-MM-DD … R4 … 갱신` ② 그 절 안에서 줄 첫머리가 굵은 날짜인 갱신 줄 `- **YYYY-MM-DD … 갱신…**`. 그 밖의 본문 날짜는 보지 않음.
 * 날짜는 해까지(해 넘김 그대로) · 앞뒤에 글자·숫자가 붙으면 날짜가 아님 · 달력에 없는 날은 bad로.
 * 3차(Codex 2차): 날짜 바로 뒤는 빈칸(머리)·빈칸/':'/'**'(갱신 줄)만 · 굵은 칸·머리에 '예정'이 있으면 세지 않음 · 절 경계는 `#`·`##` 머리 둘 다 · R4는 낱말로(R40·PR4 아님).
 */
function r4Updates(text: string): { heads: number; last: number; bad: string[] } {
  const lines = text.split('\n'), bad: string[] = [], got: number[] = []
  let heads = 0, inR4 = false
  const take = (y: string, m: string, d: string) => { const v = ymd(y, m, d); if (v === null) bad.push(`${y}-${m}-${d}`); else got.push(v) }
  const done = (s: string) => /갱신/.test(s) && !/예정/.test(s) // '갱신 예정'·'예정된 … 갱신'은 아직 안 한 계획 — 세지 않음
  const r4 = (s: string) => /(?<![\p{L}\p{N}_])R4(?![\p{L}\p{N}])/u.test(s) // R4 · R4-0 · R4_… — 앞뒤에 글자·숫자가 붙은 R40·R4X·PR4는 아님
  for (const l of lines) {
    if (/^#{1,2} /.test(l)) { // 절 경계 = `#`·`##` 머리 둘 다(`###` 이하는 절 안 작은 머리)
      const h = /^#{1,2} (\d{4})-(\d{2})-(\d{2})(?=\s)(.*)$/.exec(l) // 날짜 바로 뒤는 빈칸만(2027-01-02x는 날짜 아님)
      inR4 = !!h && r4(h[4]!) && done(h[4]!)
      if (inR4) { heads++; take(h![1]!, h![2]!, h![3]!) }
      continue
    }
    if (!inR4) continue
    const b = /^- \*\*(\d{4})-(\d{2})-(\d{2})(?=[\s*:])([^*]*)\*\*/.exec(l) // 굵은 칸 안: 날짜 바로 뒤는 빈칸·':'·'**'만(2027-01-02v는 아님)
    if (b && done(b[4]!)) take(b[1]!, b[2]!, b[3]!)
  }
  return { heads, last: got.length ? Math.max(...got) : 0, bad }
}
/** R4 기록 파일 = R4_<이름>_YYYYMMDD.md(이름은 무엇이든 — 대소문자·숫자 섞여도) */
function r4Files(names: string[]) { return names.flatMap((f) => { const m = /^R4_.+_(\d{4})(\d{2})(\d{2})\.md$/.exec(f); return m ? [{ f, d: ymd(m[1]!, m[2]!, m[3]!) }] : [] }) }
