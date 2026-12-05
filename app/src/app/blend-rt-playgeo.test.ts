/**
 * RT-PLAYGEO-01 재현(PC P37: 재생 중 25 s 넘게 "지오메트리 계산 중…" · 멈추면 ~10 s 안에 프레임 1319) — 가짜 시간으로 결정적으로.
 * 사이드카 하나(요청이 차례로): 지오메트리 평가 250 ms · tracks 조각 4 s 한 번 · 맞춤 바퀴(잇기가 박마다 노출 입력을 바꿈) 300 ms를 0.5 s마다.
 * 화면 틱 24 fps로 8 s 재생 · 0.2 s마다 열쇠를 다시 셈(blend-rt-clock) — 잇기가 값을 바꾸면 열쇠의 실시간 몫이 바뀜.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { EvaluatedMesh } from '../loop/blend-sidecar.ts'
import { GeoScheduler, sceneOf } from './blend-rt-time.ts'

const mesh = (frame: number): EvaluatedMesh[] => [{ object: 'Crystal', positions: [frame, 0, 0, 1, 0, 0, 0, 1, 0], indices: [0, 1, 2] }]

/** 가짜 시간 재생 — keyAt(ms) = 그때의 열쇠. 돌려줌: 새 지오메트리가 들어온 시각들 · 화면이 보인 (틱 프레임, 지오메트리 프레임) */
async function play(o: { keyAt: (ms: number) => string; seconds?: number; evalMs?: number; tracksAt?: number; tracksMs?: number; roundEvery?: number; roundMs?: number }) {
  const evalMs = o.evalMs ?? 250, total = (o.seconds ?? 8) * 1000
  let line: Promise<void> = Promise.resolve()
  /** 사이드카 줄(진짜 desktop/blender-sidecar.cjs처럼 한 번에 하나) */
  const sidecar = (ms: number) => { const p = line.then(() => new Promise<void>((r) => setTimeout(r, ms))); line = p; return p }
  const arrived: number[] = []
  const s = new GeoScheduler({ evaluate: async (job) => { await sidecar(evalMs); return mesh(job.frame) }, now: () => Date.now(), onFrame: () => arrived.push(Date.now() - t0) })
  s.fps = 24; s.setSpan([1, 5120])
  const t0 = Date.now(), shown: { at: number; frame: number; geo: number | null }[] = []
  let key = o.keyAt(0), lastKey = 0, lastRound = 0, tracked = false, round = false
  for (let at = 0; at <= total; at += 1000 / 24) {
    const ms = Date.now() - t0
    if (ms - lastKey >= 200) { lastKey = ms; const k = o.keyAt(ms); if (k !== key) { key = k; s.edit(k) } }
    // 맞춤 바퀴는 하나씩(blend-client: 도는 동안 온 값은 다음 바퀴로 합침)
    if (o.roundEvery && ms - lastRound >= o.roundEvery && !round) { lastRound = ms; round = true; void sidecar(o.roundMs ?? 300).then(() => { round = false }) }
    if (o.tracksAt !== undefined && !tracked && ms >= o.tracksAt) { tracked = true; void sidecar(o.tracksMs ?? 4000) }
    const frame = 1 + Math.round(ms / 1000 * 24)
    s.want(frame, key, true)
    shown.push({ at: ms, frame, geo: s.pick(frame, key)?.frame ?? null })
    await vi.advanceTimersByTimeAsync(1000 / 24)
  }
  return { arrived, shown, stats: s.stats }
}
const gaps = (xs: number[]) => xs.slice(1).map((x, i) => x - xs[i]!)
/** 첫 도착 뒤 보인 지오메트리가 지금 프레임보다 얼마나 뒤였나(프레임) */
const maxLag = (shown: { frame: number; geo: number | null }[]) => Math.max(...shown.filter((x) => x.geo !== null).map((x) => x.frame - x.geo!))

describe('RT-PLAYGEO-01 재생 중 지오메트리(가짜 시간 · 사이드카 하나)', () => {
  beforeEach(() => { vi.useFakeTimers() })
  afterEach(() => { vi.useRealTimers() })
  it('재현: 0.2 s마다 열쇠 전체가 바뀌면(예전 — 실시간 값이 장면 열쇠에 섞임) 250 ms 평가가 모두 버려져 8 s 동안 한 장도 안 옴', async () => {
    const r = await play({ keyAt: (ms) => `k${Math.floor(ms / 200)}`, roundEvery: 500 })
    expect(r.arrived).toHaveLength(0)
    expect(r.shown.every((x) => x.geo === null)).toBe(true) // 머리글 "지오메트리 계산 중…" 그대로
    expect(r.stats.dropped).toBeGreaterThan(10)
  })
  it('고침: 장면~실시간 값 — 값만 흐르면 받아 둠 · 0.5 s마다 새 지오메트리 이상 · 보인 것이 1 s(24프레임) 넘게 뒤지지 않음', async () => {
    const r = await play({ keyAt: (ms) => `scene~v${Math.floor(ms / 200)}`, roundEvery: 500 })
    const g = gaps(r.arrived)
    expect(r.arrived.length).toBeGreaterThanOrEqual(16) // 8 s ÷ 0.5 s
    expect(Math.max(...g)).toBeLessThanOrEqual(600)
    expect(r.arrived[0]!).toBeLessThan(1000)
    expect(maxLag(r.shown.filter((x) => x.at > 1000))).toBeLessThanOrEqual(24)
    expect(r.stats.dropped).toBe(0)
  })
  it('tracks 4 s 한 번이 사이드카를 잡아도 그 뒤 곧 다시 따라잡음(늦은 답도 버리지 않음 · 뒤로 가지 않음)', async () => {
    const r = await play({ keyAt: (ms) => `scene~v${Math.floor(ms / 200)}`, tracksAt: 2000, tracksMs: 4000 })
    const after = r.arrived.filter((x) => x > 6500)
    expect(after.length).toBeGreaterThanOrEqual(2)
    // 보인 지오메트리 프레임은 앞으로만(재생 방향) — 옛 답이 새 것을 덮지 않음
    const geo = r.shown.map((x) => x.geo).filter((x): x is number => x !== null)
    expect(geo.every((f, i) => i === 0 || f >= geo[i - 1]!)).toBe(true)
    expect(maxLag(r.shown.filter((x) => x.at > 7500))).toBeLessThanOrEqual(24)
  })
  it('장면이 바뀌면(편집) 여전히 줄 맨 앞 · 옛 장면 답은 버림 · 다른 장면 메시는 안 보임', async () => {
    const r = await play({ keyAt: (ms) => (ms < 3000 ? 'A~v' : 'B~v'), seconds: 5 })
    expect(r.stats.dropped).toBeLessThanOrEqual(1)
    const afterEdit = r.shown.filter((x) => x.at >= 3000)
    expect(afterEdit.some((x) => x.geo === null)).toBe(true) // B의 첫 답 전에는 A 메시를 보이지 않음
    expect(afterEdit[afterEdit.length - 1]!.geo).not.toBeNull()
    expect(sceneOf('A~v')).toBe('A'); expect(sceneOf('plain')).toBe('plain')
  })
})
