import { describe, expect, it } from 'vitest'
import { cleanRoutes, mapValue, watchList, type Route } from './routes.ts'

const r = (over: Partial<Route> = {}): Route => ({ id: 'r1', from: { path: '/p/level', chan: 'chan1' }, to: { path: '/Cube/Wave', par: 'height', label: 'Height' }, inMin: 0, inMax: 1, outMin: 0, outMax: 2, round: false, on: true, ...over })
describe('TD 값 → Blender 잇기', () => {
  it('범위를 바꾸고(밖도 자르지 않음), 정수 대상은 반올림', () => {
    expect(mapValue(r(), 0.25)).toBe(0.5)
    expect(mapValue(r(), 1.5)).toBe(3)
    expect(mapValue(r({ outMin: 1, outMax: 4, round: true }), 0.5)).toBe(3) // 2.5 → 3
    expect(mapValue(r({ inMin: 1, inMax: 0 }), 0.25)).toBe(1.5) // 거꾸로 범위
    expect(mapValue(r(), Number.NaN)).toBeNull()
    expect(mapValue(r({ inMax: 0 }), 0.5)).toBeNull()
  })
  it('지켜볼 채널: 켜진 것만, 같은 채널 한 번, 최대 8', () => {
    const list = [r(), r({ id: 'r2', to: { path: '/Cube', par: 'cw_amount', label: 'cw' } }), r({ id: 'r3', on: false, from: { path: '/p/x', chan: 'tx' } }), ...Array.from({ length: 10 }, (_, i) => r({ id: `k${i}`, from: { path: `/p/n${i}`, chan: 'c' } }))]
    const w = watchList(list)
    expect(w[0]).toEqual({ path: '/p/level', chan: 'chan1' })
    expect(w.some((c) => c.path === '/p/x')).toBe(false)
    expect(w).toHaveLength(8)
  })
  it('저장본이 손상·조작되면 그 항목만 버린다', () => {
    const ok = r()
    expect(cleanRoutes([ok, { ...ok, id: 'x', to: { ...ok.to, par: 'a b' } }, { ...ok, id: 'y', inMax: 0 }, { ...ok, id: 'z', from: { path: 'nope', chan: 'c' } }, 7, null])).toEqual([ok])
    expect(cleanRoutes('x')).toEqual([])
  })
})

describe('MAP-01/02 곡선·부드럽게·관찰 범위', () => {
  it('곡선을 따라가고(범위 밖은 끝 구간 기울기로 늘림), 계단도 된다', async () => {
    const { CURVE_PRESETS } = await import('./routes.ts')
    const ease = r({ curve: CURVE_PRESETS.easeIn!.points })
    expect(mapValue(ease, 0.5)).toBeCloseTo(0.3) // 0.15 * 2
    expect(mapValue(ease, 1)).toBe(2)
    expect(mapValue(ease, 1.2)).toBeCloseTo(2 + 0.2 / 0.2 * 0.5 * 2) // 마지막 구간 기울기 2.5
    expect(mapValue(r({ curve: CURVE_PRESETS.steps!.points }), 0.5)).toBe(1)
    expect(mapValue(r({ curve: CURVE_PRESETS.steps!.points }), 0.2)).toBe(0)
  })
  it('부드럽게: 따라가는 시간만큼 다가가고 0이면 바로', async () => {
    const { smoothStep } = await import('./routes.ts')
    expect(smoothStep(0, 1, 0.5, 0)).toBe(1)
    expect(smoothStep(0, 1, 1, 1)).toBeCloseTo(1 - Math.exp(-1))
    expect(smoothStep(null, 1, 1, 1)).toBe(1)
  })
  it('관찰 범위: 최소~최대, 하나뿐이면 없음', async () => {
    const { ObservedRange } = await import('./routes.ts')
    const o = new ObservedRange(); o.add(0.4); expect(o.get()).toBeNull()
    o.add(0.1); o.add(null); o.add(0.9); expect(o.get()).toEqual({ min: 0.1, max: 0.9 })
  })
})

describe('똑같이 ↔ 새롭게 NoveltyEcho', () => {
  const fill = (e: InstanceType<typeof import('./routes.ts').NoveltyEcho>, from: number, to: number) => { for (let t = from; t <= to; t += 16) e.push(Math.sin(t / 300), t) }
  it('0이면 지금 값 그대로, 기억이 짧으면 그대로', async () => {
    const { NoveltyEcho } = await import('./routes.ts')
    const e = new NoveltyEcho(); fill(e, 0, 100)
    expect(e.value(0.7, 1, 120, 's')).toBe(0.7) // 조각(0.5초)보다 짧은 기억
    fill(e, 116, 3000)
    expect(e.value(0.7, 0, 3010, 's')).toBe(0.7)
  })
  it('1이면 기억 안의 값만(어휘 유지), 사이 값은 섞임, 결정적이고 씨앗마다 다른 배열', async () => {
    const { NoveltyEcho } = await import('./routes.ts')
    const a = new NoveltyEcho(), b = new NoveltyEcho(); fill(a, 0, 3000); fill(b, 0, 3000)
    const outs = Array.from({ length: 40 }, (_, i) => a.value(5, 1, 3000 + i * 25, 'x'))
    for (const v of outs) { expect(v).toBeGreaterThanOrEqual(-1); expect(v).toBeLessThanOrEqual(1) } // 지금 값 5는 안 섞임
    expect(outs).toEqual(Array.from({ length: 40 }, (_, i) => b.value(5, 1, 3000 + i * 25, 'x'))) // 같은 입력 → 같은 결과
    const other = Array.from({ length: 40 }, (_, i) => a.value(5, 1, 3000 + i * 25, 'y'))
    expect(other).not.toEqual(outs)
    const half = a.value(5, 0.5, 3100, 'x'), full = a.value(5, 1, 3100, 'x')
    expect(half).toBeCloseTo(5 + 0.5 * (full - 5))
  })
  it('오래된 값은 잊는다(최근 4초만)', async () => {
    const { NoveltyEcho, ECHO_WINDOW_MS } = await import('./routes.ts')
    const e = new NoveltyEcho()
    for (let t = 0; t <= 3000; t += 16) e.push(100, t)
    for (let t = 3016; t <= 3016 + ECHO_WINDOW_MS + 100; t += 16) e.push(0, t)
    expect(e.value(0, 1, 8000, 'x')).toBe(0)
  })
})
