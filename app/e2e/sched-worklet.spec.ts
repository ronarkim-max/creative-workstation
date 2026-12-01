/**
 * 31번(11-15) 샘플 정확 "다음 박에 FM 변조 바꾸기" — 진짜 Chromium · 진짜 Web Audio · 앱이 실제로 쓰는 처리기 파일(./assets/cw-sched-fm-worklet.js).
 * A. 엔진 코드 그대로(audio-engine.ts — audio-real.spec과 같은 방식으로 빈 페이지에 실음) + OfflineAudioContext: 그 목소리만의 소리(탭 — 섞기 전)를 샘플 번호와 함께 받아
 *    "예약한 소리 vs 예약 안 한 소리"가 **처음 달라지는 샘플 = 목표 샘플**인지(한 샘플 뒤로 예약한 것과도 그 샘플에서 다름) · 늦음 defer/cancel/asap · 겹침 · 취소 · 넘겨주기·되돌리기.
 * B. 진짜 앱 화면(빌드본): 스위치를 켜고 모의 제안(변조 비 한 칸)을 "다음 박에" — 화면이 버벅여도 처리기 결과 = 목표 샘플 · 그때 작품에 적용 · 실행 취소 ·
 *    "다음 마디에" 예약 뒤 예약 취소 · 소리 장치가 닫히면(장치 재시작) 기다리던 예약 무효 → 다시 켜면 새 세대로 적용 · 스위치를 끄면 지금 길.
 * 확인 못 함: 실제 장치(WASAPI)의 출력 위치·xrun · 귀로 듣기 — 요청 표 32.
 */
import { TAP_WORKLET } from '../src/worklets/cw-tap.ts'
import { readFileSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'
import { expect, test } from './fixtures.ts'
import { EXPR_VOICE_WORKLET } from '../src/loop/expr-voice.ts'
import { checkResult } from '../src/loop/sched-msg.ts'
import { firstArtworkProject } from '../src/loop/artwork.ts'
import { serializeProject } from '../src/model/format.ts'
import { installClickable } from './actionable.ts'

const ENGINE = `const EXPR_VOICE_WORKLET = ${JSON.stringify(EXPR_VOICE_WORKLET)}\n` + stripTypeScriptTypes(readFileSync(new URL('../src/app/audio-engine.ts', import.meta.url), 'utf8'), { mode: 'strip' }).replace(/^import .*$/gm, '')
const ENGINE_SCRIPT = `(() => { const tapWorkletSource = ${JSON.stringify(TAP_WORKLET)}; const workletUrl = (n) => './assets/' + n + '-worklet.js';\n${ENGINE.replace(/^export /gm, '')}\nwindow.FmVoice = FmVoice })()`

const SR = 48000
type Step = [number, unknown] // [그 샘플에서 렌더를 멈추고(0 = 시작 전) 보낼 것] — 보낼 것: v1 요청 · { handoff: [requestId, param, value] } · { release: requestId } · { ratio: n }(앱이 작품 값을 바꿔 서서히 넣음) · { kind: 'state' }
interface Out { sig: number[]; msgs: Record<string, unknown>[] }

/** 우리 엔진(FmVoice)으로 1초를 오프라인으로 그리고, 목소리 'v'의 탭 소리(섞기 전 · 샘플 번호로 맞춤)와 처리기 메시지를 돌려줌 */
async function render(page: import('@playwright/test').Page, steps: Step[], frames = SR): Promise<Out> {
  return page.evaluate(async ({ steps, frames, SR }) => {
    type Ctx = { suspend(t: number): Promise<void>; resume(): Promise<void>; startRendering(): Promise<unknown> }
    type Eng = { start(): Promise<void>; setSampleSched(on: boolean): void; schedOn(): boolean; schedEngine: string; update(v: Map<string, unknown>): void; setTaps(l: unknown): void; onSched(f: (id: string, m: Record<string, unknown>) => void): () => void; sendSched(id: string, m: unknown): boolean; schedHandoff(id: string, req: string, p: string, v: number): void; schedRelease(id: string, req: string): boolean }
    const g = globalThis as unknown as { FmVoice: new (make: () => Ctx) => Eng; OfflineAudioContext: new (c: number, n: number, sr: number) => Ctx; setTimeout(f: () => void, ms: number): void }
    const ctx = new g.OfflineAudioContext(1, frames, SR), e = new (g.FmVoice as unknown as new (make: () => Ctx, o: unknown) => Eng)(() => ctx, { chunk: 4096, pool: 64 }) // 오프라인은 빨리 그려 덩어리를 돌려받기 전에 다 씀 — 넉넉히
    const sig = new Array<number>(frames).fill(NaN), msgs: Record<string, unknown>[] = []
    e.setTaps({ context() {}, device() {}, control() {}, chunk(id: string, frame: number, data: Float32Array, n: number) { if (id !== 'v') return; for (let i = 0; i < n; i++) if (frame + i < frames) sig[frame + i] = data[i]! } })
    e.setSampleSched(true)
    await e.start()
    if (!e.schedOn()) throw new Error('처리기 준비 안 됨: ' + e.schedEngine)
    e.onSched((_id, m) => msgs.push(m))
    const wait = (ms: number) => new Promise<void>((r) => g.setTimeout(r, ms))
    const voice = (ratio: number) => new Map([['v', { active: true, carrier: 220, ratio, modFreq: 220 * ratio, index: 2.5, indexBase: 2.5, indexMul: 1, depth: 550 * ratio }]])
    const send = (m: unknown) => {
      const x = m as { handoff?: [string, string, number]; release?: string; ratio?: number }
      if (x.handoff) e.schedHandoff('v', x.handoff[0], x.handoff[1], x.handoff[2]); else if (x.release) e.schedRelease('v', x.release); else if (x.ratio !== undefined) e.update(voice(x.ratio)); else e.sendSched('v', m)
    }
    e.update(voice(1))
    for (const [at, m] of steps) {
      if (at === 0) { send(m); continue }
      void ctx.suspend(at / SR).then(async () => { send(m); await wait(80); await ctx.resume() })
    }
    await wait(80)
    await ctx.startRendering()
    await wait(400)
    return { sig, msgs }
  }, { steps, frames, SR })
}
const req = (id: string, targetFrame: number, more: Record<string, unknown> = {}) => ({ v: 1, kind: 'schedule', requestId: id, graphVersion: 0, clockEpoch: 0, targetFrame, nodeId: 'v', change: { param: 'modRatio', value: 2.5 }, late: 'defer', boundaryFrames: SR / 2, ...more })
const firstDiff = (a: number[], b: number[], from = 0) => { for (let i = from; i < a.length; i++) if (Number.isFinite(a[i]) && Number.isFinite(b[i]) && a[i] !== b[i]) return i; return -1 }
const results = (o: Out) => o.msgs.filter((m) => m.kind !== 'state')

test.describe('A 엔진 코드 + 오프라인: 샘플 단위', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/'); await page.setContent('<!doctype html><title>sched check</title>')
    await page.evaluate(ENGINE_SCRIPT); await page.waitForFunction(() => 'FmVoice' in globalThis)
  })

  test('정시: 예약한 소리와 안 한 소리가 처음 달라지는 샘플 = 목표(블록 가운데 24000 · 블록 경계 25600) · 한 샘플 뒤 예약과도 그 샘플에서 다름 · 변조 지수도', async ({ page }) => {
    test.setTimeout(120_000)
    const base = await render(page, [])
    expect(base.sig.filter((x) => Number.isFinite(x)).length, '탭이 거의 모든 샘플을 받아야 함').toBeGreaterThan(SR * 0.9)
    for (const [T, change] of [[24000, { param: 'modRatio', value: 2.5 }], [25600, { param: 'modRatio', value: 3 }], [30000, { param: 'index', value: 6 }]] as const) {
      const a = await render(page, [[0, req(`a${T}`, T, { change })]]), c = await render(page, [[0, req(`c${T}`, T + 1, { change })]])
      expect(firstDiff(a.sig, base.sig), `${T}: 예약 안 한 소리와 처음 다른 샘플`).toBe(T)
      expect(firstDiff(a.sig, c.sig), `${T}: 한 샘플 뒤 예약과 처음 다른 샘플`).toBe(T)
      const r = results(a); expect(r).toEqual([expect.objectContaining({ status: 'applied', targetFrame: T, actualFrame: T })])
      for (const m of r) expect(checkResult(m).ok).toBe(true)
    }
  })

  test('늦음(렌더를 28800에서 멈추고 목표 24000을 보냄): defer → 다음 박 48000(1번 미룸) · cancel → 소리 그대로 · asap → 닿은 첫 샘플 28800 · 겹친 요청 한 번 · 적용 전 취소', async ({ page }) => {
    test.setTimeout(120_000)
    const base = await render(page, [], SR * 1.5)
    const d = await render(page, [[28800, req('d', 24000)]], SR * 1.5)
    expect(results(d)).toEqual([expect.objectContaining({ status: 'deferred-applied', actualFrame: 48000, deferred: 1 })]); expect(firstDiff(d.sig, base.sig)).toBe(48000)
    const c = await render(page, [[28800, req('c', 24000, { late: 'cancel' })]])
    expect(results(c)).toEqual([expect.objectContaining({ status: 'late-cancelled', actualFrame: null })]); expect(firstDiff(c.sig, base.sig)).toBe(-1)
    const a = await render(page, [[28800, req('a', 24000, { late: 'asap' })]])
    expect(results(a)).toEqual([expect.objectContaining({ status: 'applied', targetFrame: 24000, actualFrame: 28800 })]); expect(firstDiff(a.sig, base.sig)).toBe(28800)
    const dup = await render(page, [[0, req('h', 30000)], [0, req('h', 31000, { change: { param: 'modRatio', value: 9 } })]])
    expect(results(dup).map((m) => m.status)).toEqual(['duplicate', 'applied']); expect(firstDiff(dup.sig, base.sig)).toBe(30000)
    const x = await render(page, [[0, req('x', 40000)], [12800, { v: 1, kind: 'cancel', requestId: 'x', graphVersion: 0, clockEpoch: 0 }]])
    expect(results(x)).toEqual([expect.objectContaining({ status: 'cancelled' })]); expect(firstDiff(x.sig, base.sig)).toBe(-1)
    const old = await render(page, [[0, req('o', 30000, { clockEpoch: 7 })]])
    expect(results(old)).toEqual([expect.objectContaining({ status: 'stale-epoch' })]); expect(firstDiff(old.sig, base.sig)).toBe(-1)
  })

  test('넘겨주기: 적용 뒤 앱이 같은 값을 넣고 넘겨주면 덮어쓰기를 놓아도 소리가 이어짐 · 되돌리기(release)는 작품 값으로 · 주인 아닌 release는 무시 · 값이 우연히 지나가도 놓지 않음(Codex 6차)', async ({ page }) => {
    test.setTimeout(120_000)
    const keep = await render(page, [[0, req('k', 24000)], [36000, { kind: 'state', tag: 'before' }]])
    const hand = await render(page, [[0, req('k', 24000)], [33280, { handoff: ['k', 'modRatio', 2.5] }], [36000, { kind: 'state', tag: 'after' }]])
    expect(firstDiff(hand.sig, keep.sig), '넘겨준 뒤에도 소리는 덮어쓰기 그대로와 같음(float32 값이 같으면)').toBe(-1)
    expect(hand.msgs.find((m) => m.kind === 'state')).toMatchObject({ ovRatio: null, ownRatio: null, applied: 1 })
    expect(keep.msgs.find((m) => m.kind === 'state')).toMatchObject({ ovRatio: 2.5, ownRatio: 'k' })
    const rel = await render(page, [[0, req('k', 24000)], [33280, { release: 'k' }], [36000, { kind: 'state' }]])
    expect(rel.msgs.find((m) => m.kind === 'released')).toMatchObject({ requestId: 'k', released: true })
    expect(rel.msgs.find((m) => m.kind === 'state')).toMatchObject({ ovRatio: null })
    const at = firstDiff(rel.sig, keep.sig, 24000)
    expect(at, '되돌리면 놓은 블록부터 덮어쓰기 소리와 달라짐').toBeGreaterThanOrEqual(33280); expect(at).toBeLessThan(33280 + 256)
    // 같은 값에 두 예약: A(24000 → 2.5) 뒤 B(30000 → 3)가 주인 — A의 늦은 release는 무시(released false), B의 덮어쓰기 그대로
    const two = await render(page, [[0, req('A', 24000)], [0, req('B', 30000, { change: { param: 'modRatio', value: 3 } })], [33280, { release: 'A' }], [36000, { kind: 'state' }]])
    expect(two.msgs.find((m) => m.kind === 'released')).toMatchObject({ requestId: 'A', released: false })
    expect(two.msgs.find((m) => m.kind === 'state')).toMatchObject({ ovRatio: 3, ownRatio: 'B' })
    // 앱이 작품 값을 1 → 4로 서서히 옮겨 2.5를 지나가도(넘겨주기 없음) 덮어쓰기를 놓지 않음
    const pass = await render(page, [[0, req('P', 24000)], [25600, { ratio: 4 }], [40960, { kind: 'state' }]])
    expect(pass.msgs.find((m) => m.kind === 'state')).toMatchObject({ ovRatio: 2.5, ownRatio: 'P' })
  })
})

// ── B 진짜 앱 화면 ─────────────────────────────────────────────
/** 작품 1 그대로(바람 → Mapper → FM 지수가 움직임) + FM에 '변조 비' 값을 첫 값으로(모의 제안이 고른 노드의 첫 값을 한 칸 올림) */
function workWithRatio(): Buffer {
  const p = structuredClone(firstArtworkProject()), fm = p.composition.nodes['node-audio-fm']!
  fm.params = [{ id: 'ratio', label: '변조 비', base: 1, min: 0.01, max: 16 } as never, ...fm.params]
  // 느린 템포(60 BPM · 4박 = 마디 4초): 예약 취소·장치 닫기를 마디가 오기 전에 할 여유(120 BPM 마디 2초는 화면 조작 시간과 맞물려 자주 놓침 — 시험이 찾음). 박 = 1초
  // FX-15 2차(W1 11-26, Codex FAIL — 30 BPM은 시험 조건을 바꿈): 템포는 원래 60 그대로. 부하에서 놓치던 까닭은 마디가 아니라 시험 쪽 왕복
  // (expect.poll 간격 최대 1초 + innerText + 단추 찾기)이 1.2초를 넘은 것 → 예약 알림이 화면에 뜨는 순간 그 페이지 안에서 바로 취소·장치 닫기(actOnSchedule)
  p.timing = { on: true, bpm: 60, beatsPerBar: 4 } as never
  return Buffer.from(serializeProject(p), 'utf8')
}
const PROBE = () => {
  type Node = { port: { addEventListener(t: string, f: (m: { data: Record<string, unknown> }) => void): void; postMessage(x: unknown): void } }
  const g = globalThis as unknown as Record<string, unknown> & { AudioWorkletNode: new (c: unknown, n: string, o?: unknown) => Node; AudioContext: new (o?: unknown) => object; performance: { now(): number } }
  const nodes: Node[] = [], msgs: Record<string, unknown>[] = [], ctxs: { close(): Promise<void> }[] = []
  g.__schedNodes = nodes; g.__schedMsgs = msgs; g.__ctxs = ctxs
  const OrigN = g.AudioWorkletNode
  g.AudioWorkletNode = class extends (OrigN as unknown as new (c: unknown, n: string, o?: unknown) => Node) { constructor(c: unknown, n: string, o?: unknown) { super(c, n, o); if (n === 'cw-sched-fm') { nodes.push(this as unknown as Node); (this as unknown as Node).port.addEventListener('message', (m) => msgs.push(m.data)) } } } as unknown as typeof OrigN
  const OrigC = g.AudioContext
  g.AudioContext = class extends (OrigC as unknown as new (o?: unknown) => object) { constructor(o?: unknown) { super(o); ctxs.push(this as unknown as { close(): Promise<void> }) } } as unknown as typeof OrigC
  let timer: ReturnType<typeof setInterval> | null = null
  g.__stutter = (on: boolean) => { if (timer) clearInterval(timer); timer = null; if (on) timer = setInterval(() => { const t = g.performance.now(); while (g.performance.now() - t < 70) { /* 메인 막힘 = 화면 버벅임 */ } }, 100) }
}

test('B 진짜 앱: 스위치 켜고 버벅여도 "다음 박에 변조 비"가 처리기 결과 = 목표 샘플 · 그때 작품 적용 · 실행 취소 · 다음 마디 예약 취소 · 장치가 닫히면 무효 → 새 세대로 적용 · 스위치 끄면 지금 길', async ({ page }) => {
  test.setTimeout(300_000) // FX-15: 부하 17~18에서 한 번이 3분 넘게 걸림(버벅임 흉내 포함) — 실행 시간 한도만 넓힘. 판정·템포 그대로
  await page.addInitScript(PROBE)
  await installClickable(page) // 7차: 페이지 안 클릭 전 조작 가능 확인(e2e/actionable.ts)
  await page.goto('/?start=example')
  await page.getByLabel('작품 파일 열기').setInputFiles({ name: 'sched-fm.v3.json', mimeType: 'application/json', buffer: workWithRatio() })
  const dlg = page.getByRole('alertdialog', { name: '저장하지 않은 변경' }); if (await dlg.isVisible().catch(() => false)) await dlg.getByRole('button', { name: '저장하지 않고 계속' }).click()
  const stage = page.getByRole('region', { name: '결과 전용 화면' })
  await stage.hover(); await page.getByRole('button', { name: '소리 켜기' }).click()
  await expect(page.getByTestId('audio-plug-meter')).toHaveAttribute('data-audio-state', 'sounding')
  await page.getByRole('button', { name: '나란히', exact: true }).click()
  await page.locator('.react-flow__node', { hasText: 'Audio FM' }).first().click() // 모의 제안이 이 노드의 첫 값(변조 비)을 고르게
  const ai = page.getByRole('region', { name: 'AI 요청' }), review = () => page.getByRole('region', { name: '변경 검토' })
  const openAi = async () => { if (!(await ai.isVisible())) await page.getByRole('switch', { name: 'AI 요청' }).or(page.getByRole('button', { name: 'AI 요청', exact: true })).first().click() }
  const propose = async () => {
    await openAi()
    if (!(await ai.getByRole('button', { name: '선택 대상에 제안 만들기' }).isVisible())) await ai.locator('summary', { hasText: '모의 제안 시험' }).click()
    await ai.getByRole('button', { name: '선택 대상에 제안 만들기' }).click()
    if (!(await review().isVisible())) await page.getByRole('switch', { name: '변경 검토' }).or(page.getByRole('button', { name: '변경 검토', exact: true })).first().click()
  }
  const sched = () => page.getByRole('group', { name: '박자에 맞춰 적용' })
  /**
   * 다음 마디에 예약하고, 예약 알림('지금부터 Nms')이 화면에 뜨는 **그 순간 페이지 안에서** act(예약 취소 단추 누름 · 소리 장치 닫기)를 한다 — 시험 쪽 왕복이 마디 여유를 먹지 않게.
   * 그 마디가 1.2초 안이면(곧 적용됨) act하지 않고 적용을 기다렸다 다시. 돌려줌 = 그 예약 알림 글.
   */
  const actOnSchedule = async (act: 'cancel' | 'close') => {
    for (let k = 0; k < 6; k++) {
      await expect(review()).not.toContainText('지금부터', { timeout: 15_000 }) // 앞 예약의 알림을 이번 것으로 읽지 않게
      await propose(); await sched().getByLabel('적용 시점').selectOption('bar')
      const apply = sched().getByRole('button', { name: '박자에 맞춰 적용' })
      await apply.scrollIntoViewIfNeeded(); await expect(apply).toBeVisible(); await expect(apply).toBeEnabled() // Locator.click처럼 화면 안으로 · 7차: 페이지 안 click 전에 사람이 누를 수 있는 단추인지(Locator 확인) — 아래에서 그 순간 다시 확인
      const reg = await review().elementHandle(), btn = await apply.elementHandle()
      const r = await page.evaluate(([reg, btn, act]) => new Promise<{ ms: number; text: string; acted: boolean; refused?: string } | null>((res) => {
        const g = globalThis as unknown as { __cwClickable(el: unknown): string | null; __schedMsgs: Record<string, unknown>[]; __ctxs: { close(): Promise<void> }[]; setTimeout: typeof setTimeout; MutationObserver: new (f: () => void) => { observe(n: unknown, o: { subtree: boolean; childList: boolean; characterData: boolean }): void; disconnect(): void } }
        const el = reg as unknown as { innerText: string; querySelectorAll(s: string): ArrayLike<{ textContent: string | null; click(): void }> }
        const results = () => g.__schedMsgs.filter((m) => m.status).length, before = results()
        let done = false
        const finish = (v: { ms: number; text: string; acted: boolean; refused?: string } | null) => { if (done) return; done = true; obs.disconnect(); res(v) }
        const look = () => {
          const text = el.innerText, m = /지금부터 (\d+)ms/.exec(text)
          if (!m) { if (results() > before) finish({ ms: 0, text, acted: false }); return } // 마디가 너무 가까워 벌써 결과가 옴
          const ms = Number(m[1])
          if (ms < 1200) { finish({ ms, text, acted: false }); return }
          if (act === 'cancel') { const b = Array.from(el.querySelectorAll('button')).find((x) => x.textContent?.trim() === '예약 취소'); if (!b) return; const why = g.__cwClickable(b); if (why) { finish({ ms, text, acted: false, refused: `예약 취소 단추: ${why}` }); return } b.click() }
          else void g.__ctxs.at(-1)!.close()
          finish({ ms, text, acted: true })
        }
        const obs = new g.MutationObserver(look); obs.observe(reg, { subtree: true, childList: true, characterData: true })
        g.setTimeout(() => finish(null), 10_000)
        const why = g.__cwClickable(btn); if (why) { finish({ ms: 0, text: '', acted: false, refused: `박자에 맞춰 적용 단추: ${why}` }); return }
        ;(btn as unknown as { click(): void }).click()
      }), [reg, btn, act] as const)
      expect(r, '예약 알림이 10초 안에 안 뜸').not.toBeNull()
      expect(r!.refused, '페이지 안에서 누르려던 단추를 사람이 누를 수 없음(보임·켜짐·가려짐)').toBeUndefined()
      if (r!.acted) return r!.text
    }
    throw new Error('1.2초 넘게 남은 마디로 예약하지 못함')
  }
  await propose()
  if (await sched().getByRole('button', { name: /박자 켜기/ }).isVisible()) await sched().getByRole('button', { name: /박자 켜기/ }).click()
  // 스위치 켜기(기본 꺼짐) → 소리 목소리가 샘플 정확 처리기로 바뀜
  await expect(sched().getByLabel(/샘플 정확/)).not.toBeChecked()
  await sched().getByLabel(/샘플 정확/).check()
  await expect.poll(() => page.evaluate(() => (globalThis as unknown as { __schedNodes: unknown[] }).__schedNodes.length)).toBeGreaterThan(0)
  const notice = () => page.locator('body')
  // 1) 버벅임 속 다음 박에 3번
  await page.evaluate(() => (globalThis as unknown as { __stutter: (on: boolean) => void }).__stutter(true))
  for (let k = 0; k < 3; k++) {
    if (k > 0) await propose()
    await sched().getByLabel('적용 시점').selectOption('beat')
    const before = await page.evaluate(() => (globalThis as unknown as { __schedMsgs: unknown[] }).__schedMsgs.length)
    await sched().getByRole('button', { name: '박자에 맞춰 적용' }).click()
    // 다음 박은 0.5초 안 — 예약 알림은 곧 적용 알림으로 바뀜(처리기 결과가 오면). 결과 = 목표 샘플
    await expect.poll(() => page.evaluate((b) => (globalThis as unknown as { __schedMsgs: Record<string, unknown>[] }).__schedMsgs.slice(b).find((m) => m.status)?.status ?? null, before), { timeout: 15_000 }).toBe('applied')
    await expect(review()).toContainText(/적용했어요 — 오디오 샘플 \d+\(= 목표\)/)
  }
  await page.evaluate(() => (globalThis as unknown as { __stutter: (on: boolean) => void }).__stutter(false))
  const applied = await page.evaluate(() => (globalThis as unknown as { __schedMsgs: Record<string, unknown>[] }).__schedMsgs.filter((m) => m.status === 'applied'))
  expect(applied.length).toBeGreaterThanOrEqual(3)
  for (const m of applied) { expect(m.actualFrame, JSON.stringify(m)).toBe(m.targetFrame); expect(checkResult(m).ok).toBe(true) }
  await expect(page.getByRole('button', { name: '실행 취소' }).first()).toBeEnabled()
  // 2) 실행 취소 한 칸 = 마지막 적용만 되돌림 → 처리기 덮어쓰기는 이미 놓여 있음(작품 값 = AudioParam)
  await page.getByRole('button', { name: '실행 취소' }).first().click()
  await page.waitForTimeout(400)
  const st = await page.evaluate(() => new Promise<Record<string, unknown>>((res) => { const g = globalThis as unknown as { __schedNodes: { port: { postMessage(x: unknown): void } }[]; __schedMsgs: Record<string, unknown>[] }; const n = g.__schedNodes.at(-1)!, before = g.__schedMsgs.length; n.port.postMessage({ kind: 'state', tag: 'undo' }); const t = setInterval(() => { const m = g.__schedMsgs.slice(before).find((x) => x.kind === 'state'); if (m) { clearInterval(t); res(m) } }, 20) }))
  expect(st).toMatchObject({ kind: 'state', ovRatio: null })
  // 3) 다음 마디에 예약 → 예약 취소 → 작품 그대로 · 처리기는 cancelled
  await actOnSchedule('cancel') // 알림이 뜨는 순간 예약 취소 단추를 누름(처리기의 cancelled 답으로 확인)
  await expect(notice()).toContainText('예약을 취소했어요(원본 그대로)', { timeout: 10_000 })
  expect(await page.evaluate(() => (globalThis as unknown as { __schedMsgs: Record<string, unknown>[] }).__schedMsgs.filter((m) => m.status === 'cancelled').length)).toBe(1)
  // 4) 다음 마디 예약 중 소리 장치가 닫힘(장치 재시작) → 무효 · 다시 켜면 새 세대(1)로 적용
  expect(await actOnSchedule('close')).toMatch(/세대 0/) // 알림이 뜨는 순간 소리 장치를 닫음
  await expect(notice()).toContainText(/stale-epoch: 세대 0 → 1/, { timeout: 10_000 })
  await stage.hover(); await page.getByRole('button', { name: '소리 켜기' }).click()
  await expect(page.getByTestId('audio-plug-meter')).toHaveAttribute('data-audio-state', 'sounding')
  await propose()
  await sched().getByLabel('적용 시점').selectOption('beat')
  await sched().getByRole('button', { name: '박자에 맞춰 적용' }).click()
  await expect(review()).toContainText(/적용했어요 — 오디오 샘플 \d+\(= 목표\)/, { timeout: 15_000 })
  expect((await page.evaluate(() => (globalThis as unknown as { __schedMsgs: Record<string, unknown>[] }).__schedMsgs.filter((m) => m.status === 'applied'))).at(-1)).toMatchObject({ clockEpoch: 1 })
  // 5) 스위치 끄면 지금 길(화면 바퀴) — 알림에 "샘플 정확"이 없음
  await propose()
  await sched().getByLabel(/샘플 정확/).uncheck()
  await sched().getByLabel('적용 시점').selectOption('beat')
  await sched().getByRole('button', { name: '박자에 맞춰 적용' }).click()
  // 지금 길의 알림 = 결과 시계 초("목표 x초 · 실제 y초") — 샘플 번호가 아님
  await expect(review()).toContainText(/적용했어요 — 목표 [\d.]+초 · 실제 [\d.]+초/, { timeout: 15_000 })
  await expect(review()).not.toContainText('오디오 샘플')
})
