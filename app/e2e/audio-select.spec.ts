/**
 * PK-08 소리 구간 고르기를 **진짜 브라우저 Web Audio**로(E2). 우리 엔진 코드 그대로(`src/app/audio-engine.ts` — 타입만 빼서 빈 페이지에) +
 * OfflineAudioContext(스피커 대신 메모리에 그림) + 진짜 AudioWorklet 탭(TAP_WORKLET)이 currentFrame을 붙여 보낸 덩어리를
 * 시험 쪽에서 `AudioTapStore`·`selectAudio`(src/loop/audio-selection.ts)에 넣는다.
 * 확인: ① 들린 소리 탭의 샘플 번호 = 실제로 그려진 출력의 샘플 위치(한 샘플도 어긋나지 않음) ② 식 소리의 0.25초 펄스가 탭에서도 샘플 12000에
 *       ③ 두 FM 목소리를 대역으로 가름(진짜 Web Audio 옆띠) ④ 리미터 뒤 들린 소리와 목소리 합의 지연·닮음을 잼 ⑤ 덩어리가 모자라면 끊김으로 보임.
 * 확인 못 함: 실제 스피커·장치(WASAPI/ASIO)·실시간 스레드 부하·사람 귀 — real-app/human.
 */
import { TAP_WORKLET } from '../src/worklets/cw-tap.ts'
import { readFileSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'
import { expect, test } from './fixtures.ts'
import { EXPR_VOICE_WORKLET, programOf } from '../src/loop/expr-voice.ts'
import { AudioTapStore, TAP_HEARD, lagOf, selectAudio, type VoiceRule } from '../src/loop/audio-selection.ts'

const ENGINE = `const EXPR_VOICE_WORKLET = ${JSON.stringify(EXPR_VOICE_WORKLET)}\n` + stripTypeScriptTypes(readFileSync(new URL('../src/app/audio-engine.ts', import.meta.url), 'utf8'), { mode: 'strip' }).replace(/^import .*$/gm, '')
// real-app 2026-11-09: 화면 시험도 배포본 CSP(script-src 'self') 아래서 돈다 → 인라인 스크립트(addScriptTag) 대신 page.evaluate(CDP)로 싣고,
// 처리기는 앱이 실제로 쓰는 파일 주소(./assets/cw-*-worklet.js — vite 플러그인이 내보냄)로 올린다(blob:이면 배포본처럼 막힘).
const ENGINE_SCRIPT = `(() => { const tapWorkletSource = ${JSON.stringify(TAP_WORKLET)}; const workletUrl = (n) => './assets/' + n + '-worklet.js';\n${ENGINE.replace(/^export /gm, '')}\nwindow.FmVoice = FmVoice })()`
const SR = 48000

type Voice = { active: boolean; carrier: number; ratio: number; modFreq: number; index: number; depth: number }
interface Chunk { id: string; frame: number; n: number; data: number[]; dropped: number; disconnected: boolean }
interface Rendered { out: number[]; chunks: Chunk[]; clockId: string; tapEngine: string; controls: number }

async function render(page: import('@playwright/test').Page, args: { fm: [string, Voice][]; expr?: [string, { source: string; prog: unknown; error: null; x: number; level: number }][]; pool: number; volume: number }): Promise<Rendered> {
  return page.evaluate(async ({ fm, expr, pool, volume, SR }) => {
    type Offline = { startRendering(): Promise<{ getChannelData(c: number): Float32Array }> }
    type Engine = { start(): Promise<void>; update(v: Map<string, unknown>, clock?: number, e?: Map<string, unknown>): void; setVolume(v: number): void; setTaps(l: unknown): void; tapEngine: string }
    const g = globalThis as unknown as { FmVoice: new (make: () => Offline, o: { pool: number }) => Engine; OfflineAudioContext: new (ch: number, len: number, sr: number) => Offline }
    const ctx = new g.OfflineAudioContext(1, SR, SR)
    const v = new g.FmVoice(() => ctx, { pool })
    const chunks: Chunk[] = []
    let clockId = '', controls = 0
    v.setTaps({
      context: (id: string) => { clockId = id }, device: () => {},
      chunk: (id: string, frame: number, data: Float32Array, n: number, info: { dropped?: number; disconnected?: boolean }) => { chunks.push({ id, frame, n, data: Array.from(data.subarray(0, n)), dropped: info.dropped ?? 0, disconnected: !!info.disconnected }) },
      control: () => { controls++ },
    })
    v.setVolume(volume)
    await v.start()
    v.update(new Map(fm), 0, new Map(expr ?? []))
    const out = (await ctx.startRendering()).getChannelData(0)
    // 탭 덩어리는 메인 스레드로 비동기로 온다 — 개수가 멈출 때까지 기다림
    let last = -1
    for (let k = 0; k < 40 && last !== chunks.length; k++) { last = chunks.length; await new Promise((r) => setTimeout(r, 50)) }
    return { out: Array.from(out), chunks, clockId, tapEngine: v.tapEngine, controls }
  }, { ...args, SR })
}

function storeOf(r: Rendered) {
  const st = new AudioTapStore()
  st.context(r.clockId, SR); st.device('running')
  for (const c of r.chunks) st.chunk(c.id, c.frame, Float32Array.from(c.data), c.n, { dropped: c.dropped, disconnected: c.disconnected })
  return st
}
const fmVoice = (carrier: number, modFreq: number, index: number): Voice => ({ active: true, carrier, ratio: modFreq / carrier, modFreq, index, depth: index * modFreq })
const rules = (id: string): VoiceRule => ({ nodeId: id, label: id, kind: id.startsWith('e') ? 'expr' : 'fm', exists: true, mock: false, upstream: [] })

test.beforeEach(async ({ page }) => {
  // AudioWorklet은 보안 맥락(secure context)에서만 있다 — about:blank가 아니라 localhost 앱 주소에서 빈 페이지로(audio-real.spec 식 소리와 같은 방법)
  await page.goto('/'); await page.setContent('<!doctype html><title>audio select check</title>')
  await page.evaluate(ENGINE_SCRIPT)
  await page.waitForFunction(() => 'FmVoice' in globalThis)
})

test('들린 소리 탭의 샘플 번호 = 실제 출력 샘플 · 식 소리 펄스가 탭에서 샘플 12000 · 두 FM 목소리를 대역으로 가름', { tag: '@realtime' }, async ({ page }) => {
  const pulse = 'step(0.25, t) * (1 - step(0.25 + dt, t))' // 소리 시계 0.25초(= 샘플 12000)에 한 샘플
  const r = await render(page, {
    fm: [['a', fmVoice(440, 440, 0.001)], ['b', fmVoice(1500, 1500, 0.001)]],
    expr: [['e', { source: pulse, prog: programOf(pulse), error: null, x: 0, level: 1 }]],
    pool: 64, volume: 0.05,
  })
  expect(r.tapEngine).toBe('ready')
  expect(r.clockId).toMatch(/^app-audio:\d+$/)
  const st = storeOf(r)
  // ① 들린 소리(리미터 뒤 → 분석기 → 출력) 탭의 샘플 f = 실제 그려진 출력의 샘플 f
  const heard = st.rings.get(TAP_HEARD)!
  expect(heard.start).toBe(0)
  const end = heard.end!
  expect(end).toBeGreaterThanOrEqual(SR - 2048) // 마지막 덩어리(덜 찬 것)는 아직 안 보냄 — 최대 2048샘플 늦음(한계)
  const h = heard.read(0, end).pcm
  let worst = 0
  for (let f = 0; f < end; f++) worst = Math.max(worst, Math.abs(h[f]! - r.out[f]!))
  expect(worst).toBe(0)
  expect(heard.dropped).toBe(0)
  // ② 식 소리 펄스: 섞기 전 탭에서 정확히 샘플 12000
  const sel = selectAudio(st, { clockId: r.clockId, sampleRate: SR, startSample: 11000, endSample: 13000 }, rules)
  const ev = sel.events.filter((e) => e.voiceId === 'e')
  expect(ev.map((e) => e.frame)).toEqual([12000])
  // ③ 대역으로 가르기(진짜 OscillatorNode 소리)
  const hi = selectAudio(st, { clockId: r.clockId, sampleRate: SR, startSample: 14000, endSample: 40000, fMin: 1400, fMax: 1600 }, rules)
  const lo = selectAudio(st, { clockId: r.clockId, sampleRate: SR, startSample: 14000, endSample: 40000, fMin: 400, fMax: 480 }, rules)
  expect(hi.reply.candidates[0]!.nodeId).toBe('b'); expect(hi.reply.candidates[0]!.weight!).toBeGreaterThan(0.95)
  expect(lo.reply.candidates[0]!.nodeId).toBe('a'); expect(lo.reply.candidates[0]!.weight!).toBeGreaterThan(0.95)
  const both = selectAudio(st, { clockId: r.clockId, sampleRate: SR, startSample: 14000, endSample: 40000 }, rules)
  expect(both.reply.ambiguous).toMatch(/겹쳐요/)
  // ④ 리미터 뒤 들린 소리 vs 목소리 합: 잰 지연·닮음(작은 음량이라 리미터가 거의 선형 — 닮음이 높아야)
  const sum = new Float32Array(26000)
  for (const id of ['a', 'b', 'e']) { const p = st.rings.get(id)!.read(14000, 40000).pcm; for (let i = 0; i < sum.length; i++) sum[i] = sum[i]! + p[i]! }
  const lag = lagOf(heard.read(14000, 40512).pcm, sum, 512)!
  test.info().annotations.push({ type: 'limiter-lag', description: `들린 소리는 목소리 합보다 ${lag.lag}샘플 늦음 · 닮음 ${lag.correlation.toFixed(4)}` })
  expect(lag.correlation).toBeGreaterThan(0.99)
  expect(both.heard?.lagSamples).toBe(lag.lag)
})

test('탭 덩어리가 모자라면(메인이 늦음) 버리고 센다 → 고르면 끊김으로 보임, 소리 자체는 그대로', { tag: '@realtime' }, async ({ page }) => {
  // 오프라인 그리기는 실시간보다 빨라 메인이 덩어리를 돌려주기 전에 다 써 버린다 — 일부러 작은 덩어리 수로
  const r = await render(page, { fm: [['a', fmVoice(440, 440, 1)]], pool: 2, volume: 0.05 })
  expect(r.tapEngine).toBe('ready')
  const st = storeOf(r)
  const ring = st.rings.get('a')!
  const covered = ring.written.reduce((s, [x, y]) => s + (y - x), 0)
  expect(covered).toBeLessThan(SR - 2048)
  expect(ring.dropped).toBeGreaterThan(0)
  const sel = selectAudio(st, { clockId: r.clockId, sampleRate: SR, startSample: 0, endSample: SR - 2048 }, rules)
  expect(sel.gaps.length).toBeGreaterThan(0)
  expect(sel.gaps.map((g) => g.why).join(' ')).toMatch(/넘쳐 버린 샘플/)
  // 탭은 소리를 바꾸지 않음: 출력에 소리가 끝까지 있음
  let tail = 0; for (let i = SR - 4800; i < SR; i++) tail = Math.max(tail, Math.abs(r.out[i]!))
  expect(tail).toBeGreaterThan(0.001)
})
