// STAB-MUSIC-185: 부하 때 음악 처리기 보고가 밀려 연달아 오면 React #185(Maximum update depth exceeded)로 화면이 멈추던 결함의 회귀 시험.
// 등급: unit(jsdom · 진짜 React 19 · 진짜 musicTransport 싱글턴의 emit — 처리기 대신 report를 직접 넣음).
// 재현 방법: 보고 120개를 setImmediate로 한꺼번에 줄 세움 = 화면 스레드가 막혀 있다 풀린 순간(밀린 port 메시지들) — React 일정 작업(setImmediate)이 그 뒤에 섬.
// 고치기 전(rack-graphs의 useEffect 안 setState): 보고마다 동기 커밋 뒤 갱신이 남아 중첩 갱신 수가 51을 넘고, emit → forceStoreRerender에서 #185를 던짐(실제 #112 기록과 같은 자리).
import { act, cleanup, render } from '@testing-library/react'
import { useSyncExternalStore } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import { musicTransport } from './music-shared.ts'
import type { MusicReport } from './music-transport.ts'
import { MasterGraph, ScopeView, TrackMeter, useAccumulate } from './rack-graphs.tsx'

const tr = musicTransport as unknown as { emit(): void; report: MusicReport | null; probeData: number[] }
/** music-rack.tsx와 같은 길: 처리기 보고의 스코프 표본을 구독해 ScopeView에 */
function RackScope() { const d = useSyncExternalStore((f) => musicTransport.subscribe(f), () => musicTransport.probeData); return <ScopeView data={d} playing label="출력" fmt={(v) => v} /> }
const report = (i: number, peak: number, lufsS = -20): MusicReport => ({ frame: i, missed: 0, late: 0, overflow: 0, clipped: 0, applied: 0, voices: 0, queued: 0, meters: [['t1', peak]], master: { lufsM: -20, lufsS, tpDb: -3, grDb: 0, latency: 0 } })
afterEach(() => { cleanup(); tr.report = null; tr.probeData = [] })

/** 밀린 보고 n개를 한꺼번에 줄 세워 흘림 · 던져진 오류(emit 안 · 잡히지 않은 것)를 모음 */
async function backlog(n: number): Promise<unknown[]> {
  const errors: unknown[] = [], onErr = (e: unknown) => { errors.push(e) }
  const proc = (globalThis as unknown as { process: { on(e: string, f: (x: unknown) => void): void; off(e: string, f: (x: unknown) => void): void } }).process
  proc.on('uncaughtException', onErr)
  try {
    await new Promise<void>((done) => {
      let left = n
      const later = (globalThis as unknown as { setImmediate: (f: () => void) => void }).setImmediate // React 일정 작업과 같은 줄(node)
      for (let i = 0; i < n; i++) later(() => {
        try { tr.report = report(i, (i % 7) / 7 + 0.01, -20 + (i % 5)); tr.probeData = Array.from({ length: 64 }, (_, k) => Math.sin(k / 4 + i)); tr.emit() } catch (e) { errors.push(e) }
        if (--left === 0) setTimeout(done, 50)
      })
    })
  } finally { proc.off('uncaughtException', onErr) }
  return errors
}

describe('STAB-MUSIC-185 밀린 처리기 보고에도 화면이 멈추지 않음', () => {
  it('마스터 LUFS 기록 + 트랙 미터 + 스코프: 보고 120개가 한꺼번에 와도 #185 없음 · 마지막 보고까지 그려짐', async () => {
    const { container } = render(<div><MasterGraph /><TrackMeter trackId="t1" label="t1" /><RackScope /></div>)
    const errors = await backlog(120)
    expect(errors.map(String)).toEqual([])
    // 마지막 보고(i=119: 피크 (119%7)/7+0.01 = 0.01 → -40dB)까지 그려졌는지 — 화면이 멈추지 않았다는 증거
    expect(container.querySelector('svg.rg-meter')?.getAttribute('aria-label')).toBe(`t1 레벨 ${(20 * Math.log10(0.01)).toFixed(1)} dB`)
    expect(container.querySelectorAll('.rg-scope polyline[data-age]').length).toBe(4)
    expect(container.querySelector('svg.rg-lufs')?.getAttribute('aria-label')).toBe(`단기 LUFS 기록 · 지금 ${(-20 + (119 % 5)).toFixed(1)}`)
  })

  it('같은 뜻 그대로: LUFS 기록은 보고 하나에 한 칸(최대 60) · 다시 그려도 늘지 않음', () => {
    const seen: number[][] = []
    function Probe({ v, tick }: { v: { lufsS: number } | undefined; tick: number }) {
      const h = useAccumulate(v, (): number[] => [], (o, x) => (x && Number.isFinite(x.lufsS) ? [...o.slice(-59), x.lufsS] : o))
      seen.push(h); return <span data-tick={tick}>{h.length}</span>
    }
    const a = { lufsS: -10 }, b = { lufsS: -12 }
    const r = render(<Probe v={a} tick={0} />)
    r.rerender(<Probe v={a} tick={1} />) // 같은 보고 — 다시 그리기만
    expect(seen.at(-1)).toEqual([-10])
    r.rerender(<Probe v={b} tick={2} />)
    expect(seen.at(-1)).toEqual([-10, -12])
    for (let i = 0; i < 80; i++) r.rerender(<Probe v={{ lufsS: i }} tick={3 + i} />)
    expect(seen.at(-1)!.length).toBe(60); expect(seen.at(-1)!.at(-1)).toBe(79)
  })

  it('미터 홀드: 더 큰 피크는 바로 잡고 작은 피크로는 내려가지 않음(1.5초 안)', async () => {
    tr.report = report(0, 0.5)
    const { container } = render(<TrackMeter trackId="t1" label="t1" />)
    const holdY = () => Number(container.querySelector('rect.rg-hold')?.getAttribute('y'))
    const y05 = holdY()
    await act(async () => { tr.report = report(1, 0.05); tr.emit() })
    expect(holdY()).toBe(y05) // 홀드는 그대로(작은 피크)
    await act(async () => { tr.report = report(2, 0.9); tr.emit() })
    expect(holdY()).toBeLessThan(y05) // 더 큰 피크 — 위로
  })

  it('스코프 잔상: 새 표본마다 한 겹 · 최대 4겹 · 같은 표본은 겹치지 않음', () => {
    const fmt = (v: number) => v
    const data = (k: number) => Array.from({ length: 64 }, (_, i) => Math.sin(i / 4 + k))
    const d0 = data(0)
    const r = render(<ScopeView data={d0} playing label="출력" fmt={fmt} />)
    r.rerender(<ScopeView data={d0} playing label="출력" fmt={fmt} />)
    expect(r.container.querySelectorAll('polyline[data-age]').length).toBe(1)
    for (let k = 1; k < 6; k++) r.rerender(<ScopeView data={data(k)} playing label="출력" fmt={fmt} />)
    expect(r.container.querySelectorAll('polyline[data-age]').length).toBe(4)
  })
})
