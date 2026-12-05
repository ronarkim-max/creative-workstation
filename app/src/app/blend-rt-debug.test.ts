// RT-TDR-01: 시험 손잡이 해석(CW_RT_OFF·CW_RT_FORCE) · 끈 항 → 셰이더 정의 · 길 사다리(잃음 한 번 = 한 단) · 그림자 탭 P43 상한 · 차례별 GPU 시간.
import { describe, expect, it, vi } from 'vitest'
import { NO_DEBUG, P44_KEYS, parseRtDebug, rtCuts, rtDebug, rtDebugLabel, rtDiag } from './blend-rt-debug.ts'
import { CONFIRM_MS, createLadder, sureCompileError } from './blend-rt-ladder.ts'
import { capPcf, workOf } from './blend-rt-budget.ts'
import { passTimer } from './blend-rt-timer.ts'
import { withRtDefines } from './blend-rt-shaders.ts'

describe('RT-TDR-01 환경 변수 해석', () => {
  it('기본값 = 아무것도 안 끔', () => { expect(parseRtDebug({})).toEqual(NO_DEBUG); expect(parseRtDebug(null)).toEqual(NO_DEBUG); expect(rtDebugLabel(NO_DEBUG)).toBe(''); expect(rtCuts(false).defines).toEqual([]) })
  it('쉼표 목록 · 대소문자 · 빈칸 · 같은 이름 한 번 · 모르는 이름은 따로', () => {
    const d = parseRtDebug({ CW_RT_OFF: ' VPL, water;vpl  relief,shadow9', CW_RT_FORCE: 'Safe' })
    expect(d.off).toEqual(['vpl', 'water', 'relief']); expect(d.force).toBe('safe'); expect(d.unknown).toEqual(['shadow9'])
    expect(rtDebugLabel(d)).toBe('시험: 끔 vpl,water,relief · 길 safe · 모르는 이름 shadow9')
    expect(parseRtDebug({ CW_RT_FORCE: 'fast' })).toEqual({ off: [], force: null, unknown: ['CW_RT_FORCE=fast'] })
    expect(parseRtDebug({ CW_RT_OFF: 'p44' }).off).toEqual([...P44_KEYS])
  })
  it('끈 항 → 셰이더 정의(파이프라인 셰이더 머리에 들어감) · 차례에서 빼는 것', () => {
    const c = rtCuts(false, ['vpl', 'water', 'fog', 'hires'])
    expect(c.defines).toEqual(['RT_NO_VPL', 'RT_NO_WATER']); expect(c.vpl).toBe(false); expect(c.water).toBe(false); expect(c.fog).toBe(false); expect(c.maxPx).toBe(1280 * 720); expect(c.lut).toBe(true)
    expect(withRtDefines('#version 300 es\nvoid main(){}', c.defines)).toBe('#version 300 es\n#define RT_NO_VPL 1\n#define RT_NO_WATER 1\nvoid main(){}')
    const s = rtCuts(true); expect(s.defines[0]).toBe('RT_SAFE'); expect(s.keys).toEqual([...P44_KEYS]); expect(s.sh5 && !s.vpl && !s.water && !s.lut).toBe(true); expect(s.fog).toBe(true)
  })
  it('설정 바뀜 알림(같으면 안 알림)', () => {
    const f = vi.fn(), un = rtDebug.subscribe(f)
    rtDebug.set(parseRtDebug({ CW_RT_OFF: 'vpl' })); rtDebug.set(parseRtDebug({ CW_RT_OFF: 'vpl' })); expect(f).toHaveBeenCalledTimes(1)
    rtDebug.set(NO_DEBUG); un(); expect(f).toHaveBeenCalledTimes(2)
  })
})

describe('RT-TDR-01 길 사다리(문맥 잃음 뒤 규칙)', () => {
  const env = (lost = { v: false }) => ({ lost, isLost: () => lost.v, later: (f: () => void, ms: number) => setTimeout(f, ms), cancel: (h: unknown) => clearTimeout(h as ReturnType<typeof setTimeout>) })
  it('한 번 잃으면 안전 길에서 멈춤 · 그 길에서 또 잃으면 스튜디오 · 스튜디오는 그대로', () => {
    rtDiag.lost = 0
    const L = createLadder('full', env())
    L.onLost(true); expect(L.mode).toBe('safe'); expect(L.issue).toBe('실시간 길 그리는 중 GPU 문맥 잃음(다시 여는 중) → 안전 길(P43 방식)으로 그림')
    L.onLost(true); expect(L.mode).toBe('safe') // 같은 잃음 알림이 두 번 와도 한 단
    L.onRestored(); expect(L.issue).toContain('(다시 열었음)'); expect(L.mode).toBe('safe')
    L.onLost(true); expect(L.mode).toBe('studio'); expect(L.issue).toMatch(/^안전 길\(P43 방식\) 그리는 중 GPU 문맥 잃음\(다시 여는 중\) · 문맥 잃음 2번 → 스튜디오 빛으로 그림$/)
    L.onRestored(); L.onLost(true); expect(L.mode).toBe('studio'); expect(rtDiag.lost).toBe(3); expect(rtDiag.lostMode).toBe('studio')
  })
  it('PC P45 모양: 잃은 그 JS 일 안의 실패(기록 없는 셰이더 실패·빈 화면)는 바로 안 내림 → 잃음 알림이 오면 한 단만', () => {
    vi.useFakeTimers()
    const e = env(), L = createLadder('full', e)
    expect(sureCompileError('셰이더 컴파일 실패')).toBe(false); expect(sureCompileError('셰이더 컴파일 실패 ERROR: 0:3: x')).toBe(true)
    expect(L.fail('셰이더 못 만듦(셰이더 컴파일 실패)', false)).toBe(false); expect(L.mode).toBe('full'); expect(L.pending).toBe(true)
    expect(L.fail('빈 화면(가운데 화소 알파 0)', false)).toBe(false) // 확인 중엔 하나만
    e.lost.v = true; L.onLost(true); vi.advanceTimersByTime(CONFIRM_MS * 3)
    expect(L.mode).toBe('safe'); expect(L.pending).toBe(false)
    vi.useRealTimers()
  })
  it('잃음이 아닌 빈 화면은 확인 뒤 한 단 + 다시 그림 · 기록 있는 셰이더 실패는 바로 한 단', () => {
    vi.useFakeTimers()
    const L = createLadder('full', env()), again = vi.fn()
    L.fail('빈 화면(가운데 화소 알파 0)', false, again); expect(L.mode).toBe('full'); vi.advanceTimersByTime(CONFIRM_MS + 1)
    expect(L.mode).toBe('safe'); expect(again).toHaveBeenCalledTimes(1); expect(L.issue).toBe('실시간 길 빈 화면(가운데 화소 알파 0) → 안전 길(P43 방식)으로 그림')
    expect(L.fail('셰이더 못 만듦(ERROR: 0:1: bad)', true)).toBe(true); expect(L.mode).toBe('studio')
    vi.useRealTimers()
  })
  it('시작 길(CW_RT_FORCE) · 다시 처음부터', () => { const L = createLadder('safe', env()); expect(L.mode).toBe('safe'); L.onLost(true); expect(L.mode).toBe('studio'); L.reset('full'); expect(L.mode).toBe('full'); expect(L.issue).toBeNull() })
})

describe('RT-TDR-01 화소당 그림자 탭 ≤ P43', () => {
  it('조수정(그림자 빛 6) — 단계 탭 그대로(P43과 같은 일) · 빛 8이면 줄임', () => {
    expect(capPcf(0, 12, 6)).toBe(10) // 높음: P43 5 × 12 = 60 → 6 × 10
    expect(capPcf(1, 8, 6)).toBe(8); expect(capPcf(2, 6, 6)).toBe(6) // 중간 4 × 12 = 48 = 6 × 8 · 낮음 3 × 12 = 36 = 6 × 6
    expect(capPcf(1, 8, 8)).toBe(6); expect(capPcf(2, 6, 3)).toBe(6); expect(capPcf(1, 8, 0)).toBe(8); expect(capPcf(2, 6, 40)).toBe(2)
    expect(workOf({ w: 100, h: 50, fogSteps: 20, boxes: 2, fog: true, nShadow: 6, pcf: 8 })).toEqual({ fogTaps: 20 * 3 * 6 * 8, opaqueTaps: 48, px: 5000, fogPx: 50 * 25 })
  })
})

describe('RT-TDR-01 차례별 GPU 시간', () => {
  it('차례마다 물음 하나 · 한 장 = 합 · 결과가 오면 passMs', () => {
    let id = 0; const res = new Map<number, number>(), ext = { TIME_ELAPSED_EXT: 1, GPU_DISJOINT_EXT: 2 }
    const g = { getExtension: () => ext, createQuery: () => ({ id: ++id }), beginQuery: vi.fn(), endQuery: vi.fn(), deleteQuery: vi.fn(), QUERY_RESULT_AVAILABLE: 10, QUERY_RESULT: 11,
      getQueryParameter: (q: { id: number }, p: number) => (p === 10 ? true : res.get(q.id) ?? 0), getParameter: () => false } as unknown as WebGL2RenderingContext
    const push = vi.fn(), stats: { fps: number; passMs?: Record<string, number> } = { fps: 0 }, t = passTimer(g, push, stats)
    t.begin(); t.pass('그림자'); t.pass('불투명'); t.end()
    res.set(1, 2e6); res.set(2, 5e6); res.set(3, 1e6)
    t.watch(0)
    expect(stats.passMs).toEqual({ 그림자: 2, 불투명: 5, FXAA: 1 }); expect(push).toHaveBeenCalledWith(8)
  })
})
