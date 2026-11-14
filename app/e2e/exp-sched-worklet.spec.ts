/**
 * EXP-SAMPLE-SCHED-01 ② 기준선: 기존 AudioWorklet에 샘플 번호 예약(cw-sched-fm). 진짜 Chromium · 앱 빌드본이 내보내는 처리기 파일(assets/cw-sched-fm-worklet.js, CSP 'self').
 * A. OfflineAudioContext(샘플 단위로 확인 가능): 그린 소리 전체를 같은 식의 기준 계산(renderSchedFm)과 **샘플마다 같은지** 견줌 + 결과 메시지(v1 검사기 통과).
 *    늦은 도착은 렌더를 그 샘플에서 멈춘(suspend) 뒤 보내서 만든다.
 * B. 실시간 AudioContext + 화면 버벅임(메인 스레드 막기): 매 박 예약 → actualFrame − targetFrame.
 * C. 같은 부하 비교: 목소리 N개(0·16·64) 30초 오프라인 렌더 시간(블록당) — Rust 벤치와 같은 조건(48kHz · 블록 128 · 120BPM 매 박).
 * 결과 JSON = experiments/sample-sched/bench/worklet-*.json
 */
import { expect, type Page } from '@playwright/test'
import { writeFileSync } from 'node:fs'
import { test } from './fixtures.ts'
import { renderSchedFm } from '../src/worklets/cw-sched-fm.ts'
import { checkResult, type ScheduleRequest } from '../src/loop/sched-msg.ts'

const SR = 48000, INIT = { carrier: 220, modRatio: 1, index: 2.5 }
const bench = (name: string, data: unknown) => writeFileSync(new URL(`../../experiments/sample-sched/bench/${process.env.CW_PACKAGED_APP ? 'packaged-' : ''}${name}`, import.meta.url), JSON.stringify({ when: new Date().toISOString(), grade: process.env.CW_PACKAGED_APP ? 'packaged e2e 실험(묶인 앱 Electron · file:// · 배포본 CSP · 이 기계)' : 'e2e 실험(Chromium · 이 기계)', ...(data as object) }, null, 1))
const req = (id: string, targetFrame: number, value: number, more: Partial<ScheduleRequest> & Record<string, unknown> = {}) => ({ v: 1, kind: 'schedule', requestId: id, graphVersion: 1, clockEpoch: 0, targetFrame, nodeId: 'fm', change: { param: 'modRatio', value }, late: 'defer', boundaryFrames: SR / 2, ...more })

/** 오프라인 한 번: steps = [보낼 샘플(그 렌더 단위에서 멈추고 보냄, 0 = 시작 전), 보낼 것]. 돌려줌 = 그린 소리 + 결과 메시지 */
async function offline(page: Page, frames: number, steps: [number, unknown][], opts: Record<string, unknown> = {}) {
  return page.evaluate(async ({ frames, steps, opts, SR, INIT }) => {
    type Node = { port: { onmessage: ((m: { data: unknown }) => void) | null; postMessage(x: unknown): void }; connect(d: unknown): void }
    type Ctx = { audioWorklet: { addModule(u: string): Promise<void> }; destination: unknown; suspend(t: number): Promise<void>; resume(): Promise<void>; startRendering(): Promise<{ getChannelData(i: number): Float32Array }> }
    const g = globalThis as unknown as { OfflineAudioContext: new (c: number, n: number, sr: number) => Ctx; AudioWorkletNode: new (c: Ctx, name: string, o: unknown) => Node; setTimeout(f: () => void, ms: number): void }
    const ctx = new g.OfflineAudioContext(1, frames, SR)
    await ctx.audioWorklet.addModule('./assets/cw-sched-fm-worklet.js')
    const node = new g.AudioWorkletNode(ctx, 'cw-sched-fm', { numberOfInputs: 0, outputChannelCount: [1], processorOptions: { ...INIT, clockEpoch: 0, graphVersion: 0, ...opts } })
    const got: unknown[] = []; node.port.onmessage = (m) => got.push(m.data); node.connect(ctx.destination)
    const wait = (ms: number) => new Promise<void>((r) => g.setTimeout(r, ms))
    for (const [at, msg] of steps) {
      if (at === 0) { node.port.postMessage(msg); continue }
      void ctx.suspend(at / SR).then(async () => { node.port.postMessage(msg); await wait(60) /* 메시지가 처리기에 닿게(오프라인은 시간이 멈춰 있음) */; await ctx.resume() })
    }
    await wait(60)
    const buf = await ctx.startRendering()
    await wait(200)
    return { samples: Array.from(buf.getChannelData(0)), results: got }
  }, { frames, steps, opts, SR, INIT })
}
const firstDiff = (a: readonly number[], b: Float32Array) => { for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return i; return -1 }

test.describe('EXP ② AudioWorklet 샘플 번호 예약', () => {
  test.beforeEach(async ({ page }) => { await page.goto('/?start=example') })

  test('A 오프라인: 정시(블록 가운데·블록 경계) = 그 샘플에서 한 번 · 늦음 defer/cancel/asap · 겹친 요청 · 취소 전/후 · 옛 세대 · 옛 판 · 모르는 판 — 그린 소리가 기준 계산과 샘플마다 같음', async ({ page }) => {
    test.setTimeout(180_000)
    const N = SR * 2, cases: Record<string, unknown>[] = []
    const run = async (name: string, steps: [number, unknown][], changes: { frame: number; param: 'modRatio' | 'index'; value: number }[], expectRes: (r: Record<string, unknown>[]) => void, opts: Record<string, unknown> = {}) => {
      const o = await offline(page, N, steps, opts), ref = renderSchedFm(N, SR, INIT, changes)
      const res = o.results as Record<string, unknown>[]
      for (const r of res) expect(checkResult(r).ok, `${name}: v1 결과 검사 ${JSON.stringify(r)}`).toBe(true)
      // 같은지: 처리기(Chrome V8)와 기준 계산(Node V8)의 Math.sin 끝자리 차이가 0 근처 샘플에서 1e-15 크기로 남는다(11-14 확인: 최대 2e-15) → 1e-12 안이면 같음.
      // 이 기준이 샘플 하나 차이를 가려내는지: 바뀌는 샘플을 하나 앞·뒤로 옮긴 기준과는 1e-6보다 크게 달라야 한다.
      const maxDiff = (r: Float32Array) => { let m = 0; for (let i = 0; i < r.length; i++) m = Math.max(m, Math.abs(o.samples[i]! - r[i]!)); return m }
      expect(maxDiff(ref), `${name}: 기준 계산과의 최대 차`).toBeLessThan(1e-12)
      for (const dx of changes.length ? [-1, 1] : []) expect(maxDiff(renderSchedFm(N, SR, INIT, changes.map((c) => ({ ...c, frame: c.frame + dx })))), `${name}: 한 샘플 ${dx > 0 ? '뒤' : '앞'}로 옮긴 기준과는 달라야 함`).toBeGreaterThan(1e-6)
      void firstDiff
      expectRes(res); cases.push({ name, results: res })
    }
    // 정시 — 블록 가운데(24000 = 187.5블록) · 블록 경계(25600 = 200블록) · 같은 샘플에 index도
    await run('정시 블록 가운데', [[0, req('a', 24000, 2.5)]], [{ frame: 24000, param: 'modRatio', value: 2.5 }],
      (r) => expect(r).toEqual([expect.objectContaining({ requestId: 'a', status: 'applied', targetFrame: 24000, actualFrame: 24000 })]))
    await run('정시 블록 경계 + 같은 샘플 index', [[0, req('b', 25600, 3)], [0, { ...req('c', 25600, 7), change: { param: 'index', value: 7 } }]],
      [{ frame: 25600, param: 'modRatio', value: 3 }, { frame: 25600, param: 'index', value: 7 }],
      (r) => expect(r.map((x) => [x.requestId, x.status, x.actualFrame])).toEqual([['b', 'applied', 25600], ['c', 'applied', 25600]]))
    // 늦음: 렌더를 28800(225블록)에서 멈추고 목표 24000을 보냄 — 박(24000) 경계
    await run('늦음 defer → 다음 경계 48000', [[28800, req('d', 24000, 2.5)]], [{ frame: 48000, param: 'modRatio', value: 2.5 }],
      (r) => expect(r).toEqual([expect.objectContaining({ status: 'deferred-applied', targetFrame: 24000, actualFrame: 48000, deferred: 1 })]))
    await run('늦음 cancel → 원본 그대로', [[28800, req('e', 24000, 2.5, { late: 'cancel' })]], [],
      (r) => expect(r).toEqual([expect.objectContaining({ status: 'late-cancelled', actualFrame: null })]))
    await run('늦음 asap → 닿은 첫 샘플', [[28800, req('f', 24000, 2.5, { late: 'asap' })]], [{ frame: 28800, param: 'modRatio', value: 2.5 }],
      (r) => expect(r).toEqual([expect.objectContaining({ status: 'applied', targetFrame: 24000, actualFrame: 28800 })]))
    await run('늦음 defer인데 경계 없음 → 취소', [[28800, { ...req('g', 24000, 2.5), boundaryFrames: undefined }]], [],
      (r) => expect(r).toEqual([expect.objectContaining({ status: 'late-cancelled' })]))
    await run('겹친 요청 → 한 번만', [[0, req('h', 30000, 2.5)], [0, req('h', 31000, 9)]], [{ frame: 30000, param: 'modRatio', value: 2.5 }],
      (r) => expect(r.map((x) => x.status)).toEqual(['duplicate', 'applied']))
    await run('적용 전 취소', [[0, req('i', 60000, 2.5)], [12800, { v: 1, kind: 'cancel', requestId: 'i', graphVersion: 1, clockEpoch: 0 }]], [],
      (r) => expect(r).toEqual([expect.objectContaining({ requestId: 'i', status: 'cancelled', actualFrame: null })]))
    await run('적용 뒤 취소 → 거절(이미 적용)', [[0, req('j', 12800, 2.5)], [25600, { v: 1, kind: 'cancel', requestId: 'j', graphVersion: 1, clockEpoch: 0 }]], [{ frame: 12800, param: 'modRatio', value: 2.5 }],
      (r) => expect(r.map((x) => [x.status, String(x.reason ?? '').split(':')[0]])).toEqual([['applied', ''], ['rejected', 'already-applied']]))
    await run('옛 세대(장치 다시 시작 뒤 처리기 세대 1)', [[0, req('k', 30000, 2.5)]], [],
      (r) => expect(r).toEqual([expect.objectContaining({ status: 'stale-epoch' })]), { clockEpoch: 1 })
    await run('옛 판(지금 판 5 > 예약 판 1)', [[0, { kind: 'graph', graphVersion: 5 }], [0, req('l', 30000, 2.5)]], [],
      (r) => expect(r).toEqual([expect.objectContaining({ status: 'stale-graph' })]))
    await run('모르는 판 v2 → 거절', [[0, { ...req('m', 30000, 2.5), v: 2 }]], [],
      (r) => expect(r).toEqual([expect.objectContaining({ status: 'rejected', reason: expect.stringMatching(/^schema-version/) })]))
    bench('worklet-offline-cases.json', { sampleRate: SR, frames: N, cases: cases.map((c) => ({ name: c.name, results: c.results })) })
  })

  test('B 실시간 + 화면 버벅임: 매 박 예약(앞 300ms) → 모두 목표 샘플 · 앞 5ms로 정한 뒤 40ms 막혀 늦게 보내면 늦음이 생기고 정책대로', async ({ page }) => {
    test.setTimeout(180_000)
    const r = await page.evaluate(async ({ SR, INIT }) => {
      type Node = { port: { onmessage: ((m: { data: Record<string, unknown> }) => void) | null; postMessage(x: unknown): void }; connect(d: unknown): void }
      type Ctx = { audioWorklet: { addModule(u: string): Promise<void> }; destination: unknown; currentTime: number; sampleRate: number; resume(): Promise<void>; close(): Promise<void> }
      const g = globalThis as unknown as { AudioContext: new (o: unknown) => Ctx; AudioWorkletNode: new (c: Ctx, name: string, o: unknown) => Node; setTimeout(f: () => void, ms: number): void; setInterval(f: () => void, ms: number): unknown; clearInterval(t: unknown): void; performance: { now(): number } }
      const ctx = new g.AudioContext({ sampleRate: SR }); await ctx.resume()
      await ctx.audioWorklet.addModule('./assets/cw-sched-fm-worklet.js')
      const node = new g.AudioWorkletNode(ctx, 'cw-sched-fm', { numberOfInputs: 0, outputChannelCount: [1], processorOptions: { ...INIT, clockEpoch: 0, graphVersion: 0 } })
      const got: Record<string, unknown>[] = []; node.port.onmessage = (m) => got.push(m.data); node.connect(ctx.destination)
      const wait = (ms: number) => new Promise<void>((res) => g.setTimeout(res, ms))
      const stutter = (on: boolean) => on ? g.setInterval(() => { const t = g.performance.now(); while (g.performance.now() - t < 70) { /* 버벅임 */ } }, 100) : null
      const beat = SR / 2
      const round = async (label: string, leadMs: number, late: string, n: number, stut: boolean, holdMs = 0) => {
        const timer = stutter(stut), sent: { id: string; target: number }[] = []
        for (let k = 0; k < n; k++) {
          // 다음 박 경계(오디오 시계) 중 앞 leadMs 이상 남은 것 — 그 순간 메인 스레드가 아는 오디오 시각으로 정함
          const now = Math.round(ctx.currentTime * SR), target = holdMs ? now + Math.round(leadMs * SR / 1000) /* 늦음 시험: 곧 올 순간을 목표로 */ : Math.ceil((now + leadMs * SR / 1000) / beat) * beat, id = `${label}-${k}`
          // 늦은 도착 만들기: 목표를 정한 뒤 보내기 전에 메인 스레드가 holdMs 막힘(버벅임이 정하기와 보내기 사이에 끼는 경우)
          if (holdMs) { const t = g.performance.now(); while (g.performance.now() - t < holdMs) { /* 막힘 */ } }
          node.port.postMessage({ v: 1, kind: 'schedule', requestId: id, graphVersion: 1, clockEpoch: 0, targetFrame: target, nodeId: 'fm', change: { param: 'modRatio', value: 1 + (k % 5) }, late, boundaryFrames: beat })
          sent.push({ id, target })
          // 목표가 지날 때까지 기다림(버벅임 중엔 늦게 깸)
          while (Math.round(ctx.currentTime * SR) < target + (late === 'defer' && holdMs ? beat : 0) + 2048) await wait(20) // 미뤄지면 다음 박까지
        }
        if (timer) g.clearInterval(timer)
        await wait(300)
        return sent.map((s) => { const x = got.find((y) => y.requestId === s.id); return { id: s.id, target: s.target, status: x?.status ?? 'none', actual: x?.actualFrame ?? null, deferred: x?.deferred ?? 0 } })
      }
      const out = {
        calm: await round('calm', 300, 'defer', 6, false),
        stutter300: await round('st300', 300, 'defer', 6, true),
        stutter5defer: await round('st5d', 5, 'defer', 8, true, 40),
        stutter5cancel: await round('st5c', 5, 'cancel', 8, true, 40),
        stutter5asap: await round('st5a', 5, 'asap', 8, true, 40),
      }
      await ctx.close()
      return out
    }, { SR, INIT })
    bench('worklet-realtime.json', { sampleRate: SR, note: '실시간 = Chromium 가짜 출력 장치(이 기계). 버벅임 = 100ms마다 70ms 메인 스레드 막기', ...r })
    console.log(JSON.stringify(Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v.map((x) => `${x.status}:${x.actual === null ? '-' : Number(x.actual) - x.target}`)]))))
    // 앞 300ms로 보낸 것은 버벅여도 모두 목표 샘플에 정확히(실제 = 목표)
    for (const k of ['calm', 'stutter300'] as const) for (const x of r[k]) expect([k, x.status, x.actual]).toEqual([k, 'applied', x.target])
    // 앞 5ms + 버벅임: 정책대로만 — defer는 경계(목표 + k박)에 · cancel은 적용 안 함 · asap은 목표 이후. 결과 없는 것(none) 없음
    expect(r.stutter5defer.filter((x) => x.status === 'deferred-applied').length, '늦음이 실제로 생겨야 시험의 뜻이 있음').toBeGreaterThan(0)
    expect(r.stutter5cancel.filter((x) => x.status === 'late-cancelled').length).toBeGreaterThan(0)
    expect(r.stutter5asap.filter((x) => Number(x.actual) > x.target).length).toBeGreaterThan(0)
    for (const x of r.stutter5defer) { expect(['applied', 'deferred-applied']).toContain(x.status); expect((Number(x.actual) - x.target) % (SR / 2)).toBe(0) }
    for (const x of r.stutter5cancel) { expect(['applied', 'late-cancelled']).toContain(x.status); if (x.status === 'applied') expect(x.actual).toBe(x.target) }
    for (const x of r.stutter5asap) { expect(x.status).toBe('applied'); expect(Number(x.actual)).toBeGreaterThanOrEqual(x.target) }
  })

  test('C 같은 부하: 목소리 N개(0·16·64) · 30초 · 매 박 예약 — 블록당 렌더 시간과 정확히 한 번', async ({ page }) => {
    test.setTimeout(300_000)
    const rows: Record<string, unknown>[] = []
    for (const N of [0, 16, 64]) {
      const r = await page.evaluate(async ({ N, SR, INIT }) => {
        type Node = { port: { onmessage: ((m: { data: Record<string, unknown> }) => void) | null; postMessage(x: unknown): void }; connect(d: unknown): void }
        type Ctx = { audioWorklet: { addModule(u: string): Promise<void> }; destination: unknown; startRendering(): Promise<unknown> }
        const g = globalThis as unknown as { OfflineAudioContext: new (c: number, n: number, sr: number) => Ctx; AudioWorkletNode: new (c: Ctx, name: string, o: unknown) => Node; setTimeout(f: () => void, ms: number): void; performance: { now(): number } }
        const frames = SR * 30, ctx = new g.OfflineAudioContext(1, frames, SR)
        await ctx.audioWorklet.addModule('./assets/cw-sched-fm-worklet.js')
        const mk = () => { const n = new g.AudioWorkletNode(ctx, 'cw-sched-fm', { numberOfInputs: 0, outputChannelCount: [1], processorOptions: { ...INIT, clockEpoch: 0, graphVersion: 0 } }); n.connect(ctx.destination); return n }
        const main = mk(); for (let i = 0; i < N; i++) mk()
        const got: Record<string, unknown>[] = []; main.port.onmessage = (m) => got.push(m.data)
        const beat = SR / 2; let sent = 0
        for (let f = beat; f < frames; f += beat) { main.port.postMessage({ v: 1, kind: 'schedule', requestId: `b${f}`, graphVersion: 1, clockEpoch: 0, targetFrame: f, nodeId: 'fm', change: { param: 'modRatio', value: 1 + ((f / beat) % 7) * 0.5 }, late: 'defer', boundaryFrames: beat }); sent++ }
        await new Promise<void>((res) => g.setTimeout(res, 100))
        const t0 = g.performance.now(); await ctx.startRendering(); const ms = g.performance.now() - t0
        await new Promise<void>((res) => g.setTimeout(res, 300))
        const exact = got.filter((x) => x.status === 'applied' && x.actualFrame === x.targetFrame).length
        return { N, sent, results: got.length, exact, renderMs: ms, perBlockUs: (ms * 1000) / (frames / 128), budgetUs: (128 / SR) * 1e6 }
      }, { N, SR, INIT })
      rows.push(r)
    }
    bench('worklet-load.json', { note: '오프라인 렌더 = 실시간보다 빠르게 그림 · 블록당 시간 = 전체/블록 수(평균만 — p99·최대는 이 방식으로 못 잼)', rows })
    console.log(JSON.stringify(rows))
    for (const r of rows) expect([r.N, r.exact]).toEqual([r.N, r.sent])
  })
})
