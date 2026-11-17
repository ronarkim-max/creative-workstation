import { describe, expect, it } from 'vitest'
import { bulkLibrary, coverLabel, frameStats, quotaProbe, refreshBudget, searchTimes, QUOTA_JUNK, QUOTA_TEST_KEY } from './win-probe.ts'
import { createSeedProject } from '../model/seed.ts'
import { serializeProject } from '../model/format.ts'
import { AUTOSAVE_KEY } from './recovery.ts'
import { MAX_ITEMS } from '../loop/library.ts'

// WIN-KIT-01: 화면 쪽 측정 — 재기만 하고 아무것도 고치지 않음

/** 용량이 정해진 가짜 저장소(Chromium처럼 넘치면 QuotaExceededError) */
function quotaStorage(limit: number): Storage {
  const m = new Map<string, string>(), used = () => [...m].reduce((a, [k, v]) => a + k.length + v.length, 0)
  return {
    get length() { return m.size },
    key: (i: number) => [...m.keys()][i] ?? null,
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => { const before = m.get(k); const grow = k.length + v.length - (before === undefined ? 0 : k.length + before.length); if (used() + grow > limit) { const e = new Error('full'); e.name = 'QuotaExceededError'; throw e } m.set(k, v) },
    removeItem: (k: string) => { m.delete(k) },
    clear: () => m.clear(),
  }
}

describe('WIN-KIT-01 win-probe', () => {
  it('coverLabel: SVG처럼 className이 글이 아닌 요소도 class 속성으로 이름을 냄(실측에서 "[object SVGAnimatedString]"으로 찍힌 결함)', () => {
    const svgPath = { tagName: 'path', className: { baseVal: 'react-flow__edge-interaction', toString: () => '[object SVGAnimatedString]' }, getAttribute: (k: string) => (k === 'class' ? 'react-flow__edge-interaction' : null) }
    expect(coverLabel(svgPath)).toBe('path.react-flow__edge-interaction')
    expect(coverLabel({ tagName: 'DIV', getAttribute: () => null })).toBe('div.')
    expect(coverLabel({ tagName: 'BUTTON', getAttribute: () => 'x'.repeat(50) })).toBe(`button.${'x'.repeat(30)}`)
  })
  it('frameStats: 분위수·끊김(한 장 넘게 건너뜀)·비율', () => {
    const s = frameStats([...Array(95).fill(16.7), 40, 40, 40, 40, 100], 1000 / 60)
    expect(s.frames).toBe(100); expect(s.drops).toBe(5); expect(s.dropRatio).toBe(0.05); expect(s.longest).toBe(100); expect(s.p50).toBe(16.7)
    expect(frameStats([]).frames).toBe(0)
  })
  it('refreshBudget: 120Hz 화면이면 8.3ms 예산(16.7을 예산으로 잡아 끊김을 놓치지 않게)', () => {
    expect(refreshBudget(Array(50).fill(8.33))).toBeCloseTo(1000 / 120, 1)
    expect(refreshBudget(Array(50).fill(16.7))).toBeCloseTo(1000 / 60, 1)
  })
  it('quotaProbe: 가득 채우면 앱 자동 저장 함수가 정직한 경고 · 원래 자동 저장은 그대로 · 쓰레기·시험 열쇠는 모두 지움', () => {
    const st = quotaStorage(4 * 1024 * 1024)
    st.setItem(AUTOSAVE_KEY, '{"v":1,"original":true}'); st.setItem('cw.other', 'keep')
    const r = quotaProbe(st, createSeedProject(), 123)
    expect(r).toMatchObject({ kind: 'quota-probe', full: true, originalIntact: true, originalPresent: true })
    expect(r.warning).toContain('자동 저장을 하지 못했어요(QuotaExceededError)')
    const keys = Array.from({ length: st.length }, (_, i) => st.key(i)!)
    expect(keys.sort()).toEqual([AUTOSAVE_KEY, 'cw.other'])
    expect(keys.some((k) => k.startsWith(QUOTA_JUNK) || k === QUOTA_TEST_KEY)).toBe(false)
  })
  it('quotaProbe: 넉넉하면 가득 참이 아님(경고 없음) — 저장소 부족을 흉내 못 했다고 정직히', () => {
    const big: Storage = quotaStorage(Number.MAX_SAFE_INTEGER)
    const r = quotaProbe(big, createSeedProject())
    expect(r.full).toBe(false); expect(r.warning).toBeNull(); expect(big.length).toBe(0)
  })
  it('bulkLibrary → searchTimes: 라이브러리 최대 개수를 앱이 여는 검사로 다시 읽어 하나도 버리지 않음 · 검색이 실제로 찾음', () => {
    const lib = bulkLibrary(serializeProject(createSeedProject()))
    expect(lib.items).toHaveLength(MAX_ITEMS)
    expect(new Set(lib.items.map((i) => i.record.projectJson)).size).toBe(MAX_ITEMS) // 항목마다 다른 작품 글(중복 제거로 가볍게 재지 않게)
    const json = JSON.stringify(lib)
    expect(json.length).toBeGreaterThan(MAX_ITEMS * 1000)
    const s = searchTimes(json)
    expect(s).toMatchObject({ items: MAX_ITEMS, dropped: 0, broken: false, queries: 10 })
    expect(s.searchMax).toBeGreaterThanOrEqual(0)
    const broken = searchTimes('{"version":1,"items":[')
    expect(broken.items).toBe(0); expect(broken.broken).toBe(true)
  })
})
