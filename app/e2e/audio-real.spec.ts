/**
 * Q-16 실제 소리 엔진을 **진짜 브라우저 Web Audio**로(2026-11-06). 등급: 진짜 Chromium의 Web Audio + 우리 엔진 코드 그대로
 * (`src/app/audio-engine.ts`의 타입만 빼서 빈 페이지에 넣음) + OfflineAudioContext(스피커 대신 메모리에 그림).
 * 확인: FM 공식(Chowning 1973 — 옆띠 fc ± k·fm의 크기 ∝ |J_k(I)|, I = 깊이/fm)대로 소리가 나는지, 피크·클리핑·NaN,
 * 이것만 듣기·잠깐 끄기 = 그 소리 없음, 여러 목소리 1/√n 섞기.
 * 확인 못 함: 실제 스피커·오디오 장치(ASIO/WASAPI)·버퍼 크기·xrun — real-app(사람 귀·장치)에서만.
 */
import { TAP_WORKLET } from '../src/worklets/cw-tap.ts'
import { readFileSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'
import { expect, test } from './fixtures.ts'

import { EXPR_VOICE_WORKLET, programOf } from '../src/loop/expr-voice.ts'

// 엔진 파일의 import 줄은 빈 페이지에서 못 읽으므로 빼고, 식 소리 처리기 원문(PD-07)은 같은 값을 그대로 넣는다
const ENGINE = `const EXPR_VOICE_WORKLET = ${JSON.stringify(EXPR_VOICE_WORKLET)}\n` + stripTypeScriptTypes(readFileSync(new URL('../src/app/audio-engine.ts', import.meta.url), 'utf8'), { mode: 'strip' }).replace(/^import .*$/gm, '')
// real-app 2026-11-09: 화면 시험도 배포본 CSP(script-src 'self') 아래서 돈다 → 인라인 스크립트(addScriptTag) 대신 page.evaluate(CDP)로 싣고,
// 처리기는 앱이 실제로 쓰는 파일 주소(./assets/cw-*-worklet.js — vite 플러그인이 내보냄)로 올린다(blob:이면 배포본처럼 막힘).
const ENGINE_SCRIPT = `(() => { const tapWorkletSource = ${JSON.stringify(TAP_WORKLET)}; const workletUrl = (n) => './assets/' + n + '-worklet.js';\n${ENGINE.replace(/^export /gm, '')}\nwindow.FmVoice = FmVoice })()`

type Voice = { active: boolean; carrier: number; ratio: number; modFreq: number; index: number; depth: number }
interface Render { peak: number; rms: number; bad: number; amp: Record<string, number> }

/** 우리 FmVoice로 1초를 그리고, 0.5~1초(값이 자리 잡은 뒤)를 잰다. freqs마다 Hann 창 + Goertzel 크기. */
async function render(page: import('@playwright/test').Page, voices: [string, Voice][], freqs: number[], hear: { solo?: string; mute?: string[] } = {}): Promise<Render> {
  return page.evaluate(async ({ voices, freqs, hear }) => {
    // 브라우저 안에서 도는 부분(e2e 타입에는 DOM이 없어 필요한 모양만 적음)
    type Offline = { startRendering(): Promise<{ getChannelData(c: number): Float32Array }> }
    const g = globalThis as unknown as { FmVoice: new (make: () => Offline) => { start(): Promise<void>; update(v: Map<string, unknown>): void; setSolo(id: string): void; toggleMute(id: string): void }; OfflineAudioContext: new (ch: number, len: number, sr: number) => Offline }
    const FmVoice = g.FmVoice
    const sr = 48000, ctx = new g.OfflineAudioContext(1, sr, sr)
    const v = new FmVoice(() => ctx)
    await v.start()
    if (hear.solo) v.setSolo(hear.solo)
    for (const m of hear.mute ?? []) v.toggleMute(m)
    v.update(new Map(voices))
    const data = (await ctx.startRendering()).getChannelData(0)
    let peak = 0, sq = 0, bad = 0
    const from = sr / 2, n = sr / 2
    for (let i = 0; i < data.length; i++) { const x = data[i]!; if (!Number.isFinite(x)) { bad++; continue } peak = Math.max(peak, Math.abs(x)); if (i >= from) sq += x * x }
    const amp: Record<string, number> = {}
    let wsum = 0
    const w = new Float64Array(n); for (let i = 0; i < n; i++) { w[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (n - 1)); wsum += w[i]! }
    for (const f of freqs) {
      const k = 2 * Math.cos((2 * Math.PI * f) / sr)
      let s1 = 0, s2 = 0
      for (let i = 0; i < n; i++) { const s0 = data[from + i]! * w[i]! + k * s1 - s2; s2 = s1; s1 = s0 }
      amp[String(f)] = (2 * Math.sqrt(Math.max(0, s1 * s1 + s2 * s2 - k * s1 * s2))) / wsum
    }
    return { peak, rms: Math.sqrt(sq / n), bad, amp }
  }, { voices, freqs, hear })
}

/** Bessel J_n(x) — 급수(작은 x에 충분) */
function besselJ(n: number, x: number): number {
  let sum = 0, fact = (k: number) => { let r = 1; for (let i = 2; i <= k; i++) r *= i; return r }
  for (let m = 0; m < 30; m++) sum += ((m % 2 ? -1 : 1) / (fact(m) * fact(m + n))) * (x / 2) ** (2 * m + n)
  return sum
}
const voice = (carrier: number, modFreq: number, index: number, over: Partial<Voice> = {}): Voice => ({ active: true, carrier, ratio: modFreq / carrier, modFreq, index, depth: index * modFreq, ...over })

test.beforeEach(async ({ page }) => {
  await page.setContent('<!doctype html><title>audio check</title>')
  await page.evaluate(ENGINE_SCRIPT)
  await page.waitForFunction(() => 'FmVoice' in globalThis)
})

test('Q-16 실제 Web Audio: FM 옆띠 크기가 Chowning 공식(|J_k(I)|)대로, 클리핑·NaN 없음', { tag: '@realtime' }, async ({ page }) => {
  const fc = 1000, fm = 200, I = 1.5
  const side = [-3, -2, -1, 0, 1, 2, 3], freqs = [...side.map((k) => fc + k * fm), 1100, 1300]
  const r = await render(page, [['a', voice(fc, fm, I)]], freqs)
  expect(r.bad).toBe(0)
  expect(r.peak).toBeLessThanOrEqual(1) // 리미터 뒤 클리핑 없음
  expect(r.rms).toBeGreaterThan(0.01)
  const measured = side.map((k) => r.amp[String(fc + k * fm)]!), expected = side.map((k) => Math.abs(besselJ(Math.abs(k), I)))
  const total = measured.reduce((a, b) => a + b, 0), etotal = expected.reduce((a, b) => a + b, 0)
  // 엔진의 세기·리미터와 상관없이 옆띠끼리의 비율이 공식과 같아야 함(일정한 크기의 FM이라 리미터가 비율을 바꾸지 않음)
  side.forEach((k, i) => expect(Math.abs(measured[i]! / total - expected[i]! / etotal), `옆띠 k=${k}: 잰 값 ${(measured[i]! / total).toFixed(3)} / 공식 ${(expected[i]! / etotal).toFixed(3)}`).toBeLessThan(0.02))
  expect(r.amp['1100']! / total).toBeLessThan(0.005) // 옆띠 사이(1100·1300)에는 거의 없음
  expect(r.amp['1300']! / total).toBeLessThan(0.005)
})

test('Q-16 실제 Web Audio: 변조 지수 0이면 순수한 음, 이것만 듣기·잠깐 끄기는 그 소리를 실제로 없앰, NaN 설정은 그 목소리만 조용히', { tag: '@realtime' }, async ({ page }) => {
  const pure = await render(page, [['a', voice(1000, 200, 0)]], [1000, 1200, 800])
  expect(pure.amp['1200']! / pure.amp['1000']!).toBeLessThan(0.005)
  expect(pure.amp['800']! / pure.amp['1000']!).toBeLessThan(0.005)
  const two: [string, Voice][] = [['a', voice(500, 100, 0)], ['b', voice(1500, 100, 0)]]
  const both = await render(page, two, [500, 1500])
  expect(both.amp['500']! / both.amp['1500']!).toBeGreaterThan(0.9) // 같은 세기로 섞임(1/√n씩)
  expect(both.amp['500']! / both.amp['1500']!).toBeLessThan(1.1)
  const solo = await render(page, two, [500, 1500], { solo: 'b' })
  expect(solo.amp['500']! / solo.amp['1500']!).toBeLessThan(0.002)
  const muted = await render(page, two, [500, 1500], { mute: ['b'] })
  expect(muted.amp['1500']! / muted.amp['500']!).toBeLessThan(0.002)
  const broken = await render(page, [['bad', voice(Number.NaN, 100, 1)], ['ok', voice(700, 100, 0)]], [700])
  expect(broken.bad).toBe(0)
  expect(broken.amp['700']!).toBeGreaterThan(0.01)
  const off = await render(page, [['a', voice(1000, 200, 1, { active: false })]], [1000])
  expect(off.rms).toBeLessThan(1e-4) // 소리를 낼 수 없는 목소리는 조용
})

/** PD-07: 식 소리를 진짜 AudioWorklet으로 1초 그리고 0.5~1초를 잰다(0 지나기 횟수/초 · 세기 · 깨짐). */
async function renderExpr(page: import('@playwright/test').Page, source: string, x: number) {
  const prog = programOf(source)
  return page.evaluate(async ({ source, prog, x }) => {
    type Offline = { startRendering(): Promise<{ getChannelData(c: number): Float32Array }> }
    const g = globalThis as unknown as { FmVoice: new (make: () => Offline) => { start(): Promise<void>; update(v: Map<string, unknown>, c: undefined, e: Map<string, unknown>): void; exprEngine: string }; OfflineAudioContext: new (ch: number, len: number, sr: number) => Offline }
    const sr = 48000, ctx = new g.OfflineAudioContext(1, sr, sr), v = new g.FmVoice(() => ctx)
    await v.start()
    v.update(new Map(), undefined, new Map([['e', { source, prog, error: null, x, level: 0.5 }]]))
    const data = (await ctx.startRendering()).getChannelData(0)
    let bad = 0, sq = 0, zc = 0, peak = 0
    for (let i = sr / 2; i < sr; i++) { const s = data[i]!; if (!Number.isFinite(s)) { bad++; continue } sq += s * s; peak = Math.max(peak, Math.abs(s)); if ((data[i - 1]! < 0) !== (s < 0)) zc++ }
    return { engine: v.exprEngine, bad, rms: Math.sqrt(sq / (sr / 2)), peak, zcHz: zc / 2 / 0.5 }
  }, { source, prog, x })
}

test('PD-07 실제 Web Audio: 글로 쓴 식이 소리 스레드(AudioWorklet)에서 샘플마다 계산돼 실제 파형이 되고, 식 한 줄을 고치면 실제 파형이 바뀐다', { tag: '@realtime' }, async ({ page }) => {
  // AudioWorklet은 안전한 출처(https·localhost)에서만 있다 — 빈 페이지(about:blank) 대신 앱 주소의 빈 문서에서
  await page.goto('/'); await page.setContent('<!doctype html><title>audio check</title>')
  await page.evaluate(ENGINE_SCRIPT)
  await page.waitForFunction(() => 'FmVoice' in globalThis)
  const a = await renderExpr(page, 'sin(2 * pi * 220 * t + prev * x * 1.5)', 0)
  expect(a.engine).toBe('ready')
  expect(a.bad).toBe(0)
  expect(a.rms).toBeGreaterThan(0.01)
  expect(Math.abs(a.zcHz - 220)).toBeLessThan(3) // 되먹임 0 = 220Hz 사인
  const edited = await renderExpr(page, 'sin(2 * pi * 330 * t + prev * x * 1.5)', 0) // 사람이 숫자 하나 고침
  expect(Math.abs(edited.zcHz - 330)).toBeLessThan(3)
  const rough = await renderExpr(page, 'sin(2 * pi * 220 * t + prev * x * 1.5)', 1) // 같은 식, 되먹임 세기만 큼
  expect(Math.abs(rough.zcHz - a.zcHz)).toBeGreaterThan(5)
  const chaos = await renderExpr(page, 'prev * (3.5 + x * 0.49) * (1 - prev) + (t < 0.0001 ? 0.3 : 0) - 0.5', 1) // 새 계산 원리: 샘플마다 logistic 지도
  expect(chaos.bad).toBe(0)
  expect(chaos.rms).toBeGreaterThan(0.01)
})
