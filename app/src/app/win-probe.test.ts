import { describe, expect, it, vi } from 'vitest'
import { bulkLibrary, coverLabel, reachProblems, frameStats, quotaProbe, refreshBudget, searchTimes, QUOTA_JUNK, QUOTA_TEST_KEY } from './win-probe.ts'
import { createSeedProject } from '../model/seed.ts'
import { serializeProject } from '../model/format.ts'
import { AUTOSAVE_KEY } from './recovery.ts'
import { MAX_ITEMS } from '../loop/library.ts'
import probeSource from './win-probe.ts?raw'
import e2eReachSource from '../../e2e/reach.ts?raw'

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
  it('reachProblems: 대상에 닿는 점이 있어야 통과하고 스크롤 뒤에도 다시 확인한다', () => {
    const panel = document.createElement('div')
    panel.className = 'workstation'
    panel.innerHTML = '<button>고르기<span></span></button>'
    const button = panel.querySelector('button')!
    document.body.append(panel)
    const rect = (left: number) => new DOMRect(left, 0, 100, 40)
    const bounds = vi.spyOn(button, 'getBoundingClientRect').mockReturnValue(rect(0))
    const hit = vi.fn<(x: number, y: number) => Element | null>()
    const original = Object.getOwnPropertyDescriptor(document, 'elementFromPoint')
    Object.defineProperty(document, 'elementFromPoint', { configurable: true, value: hit })
    vi.stubGlobal('SVGGeometryElement', class {})
    button.scrollIntoView = vi.fn()
    try {
      for (const el of [panel, document.body, document.documentElement]) vi.spyOn(el, 'getBoundingClientRect').mockReturnValue(rect(0))
      hit.mockReturnValue(button.firstElementChild)
      expect(reachProblems(panel)).toEqual([])
      hit.mockReturnValue(null)
      expect(reachProblems(panel)).toHaveLength(1)
      hit.mockReturnValue(panel)
      expect(reachProblems(panel)).toHaveLength(1)
      button.scrollIntoView = () => { bounds.mockReturnValue(rect(innerWidth + 1)) }
      expect(reachProblems(panel)).toHaveLength(1)
    } finally {
      if (original) Object.defineProperty(document, 'elementFromPoint', original)
      else Reflect.deleteProperty(document, 'elementFromPoint')
      panel.remove()
      vi.restoreAllMocks()
      vi.unstubAllGlobals()
    }
  })
  it('REACH-RATIO-01 맹점 ②: 사각형 3×3 격자 중 절반 이상 닿아야 통과 — 가운데만 닿으면 가려짐 · 가운데만 덮이면 통과', () => {
    const panel = document.createElement('div')
    panel.className = 'workstation'
    panel.innerHTML = '<button>고르기</button><div class="cover"></div>'
    const button = panel.querySelector('button')!, coverEl = panel.querySelector('.cover')!
    document.body.append(panel)
    vi.spyOn(button, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 120, 60))
    for (const el of [panel, document.body, document.documentElement]) vi.spyOn(el, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 120, 60))
    const original = Object.getOwnPropertyDescriptor(document, 'elementFromPoint')
    const center = (x: number, y: number) => x === 60 && y === 30
    vi.stubGlobal('SVGGeometryElement', class {})
    button.scrollIntoView = vi.fn()
    try {
      Object.defineProperty(document, 'elementFromPoint', { configurable: true, value: (x: number, y: number) => (center(x, y) ? button : coverEl) })
      const r = reachProblems(panel)
      expect(r).toEqual(['가려짐: button "고르기" ← div.cover (1/9점)'])
      Object.defineProperty(document, 'elementFromPoint', { configurable: true, value: (x: number, y: number) => (center(x, y) ? coverEl : button) })
      expect(reachProblems(panel)).toEqual([])
    } finally {
      if (original) Object.defineProperty(document, 'elementFromPoint', original)
      else Reflect.deleteProperty(document, 'elementFromPoint')
      panel.remove()
      vi.restoreAllMocks()
      vi.unstubAllGlobals()
    }
  })
  it('REACH-RULE: 앱 안 점검(win-probe.ts)과 e2e 점검(e2e/reach.ts)의 규칙 글이 똑같음 — 한쪽만 고쳐 PC 실측과 e2e가 다른 기준이 되지 않게', () => {
    const rule = (s: string, path: string) => { const m = /\/\/ REACH-RULE:BEGIN[\s\S]*?\/\/ REACH-RULE:END/.exec(s); expect(m, path).not.toBeNull(); return m![0].split('\n').map((l) => l.trim()).join('\n') }
    const a = rule(probeSource, 'win-probe.ts'), b = rule(e2eReachSource, 'e2e/reach.ts')
    expect(a).toBe(b)
    expect(a).toContain('MIN_SHARE = 0.5')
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
