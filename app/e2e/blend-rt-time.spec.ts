/**
 * RT-VIEW-01 · RT3(사용자 11-22 22:53 "렌더가 된 상태로 왔다 갔다 하면서 구경도 하고 보면서 수정하고"): 타임라인을 끌면 실시간 화면이 바로 그 프레임 —
 * 트랙(키프레임 이동) 행렬은 그 틱에 · 지오메트리(시간에 따라 바뀌는 GN)는 evaluate{frame}이 늦은 것-이김으로 · 재생 중 앞을 미리 · 고치면 그 프레임을 새로 먼저.
 * 등급: e2e(진짜 Chromium · 진짜 앱 명령·Undo · 진짜 WebGL(소프트웨어)) + **가짜 사이드카**(진짜 Blender 아님 — 진짜는 blend-rt-time-real.spec.ts).
 */
import { expect, type Page } from '@playwright/test'
import { test } from './fixtures.ts'
import { installFakeBlend } from '../src/test/fake-blend-sidecar.ts'

const stage = (page: Page) => page.locator('section.blend-stage')
const what = (page: Page) => page.getByTestId('blend-picture-kind')
type Log = { type: string; frame?: number; objects?: string[] }[]
const geoEvals = (page: Page) => page.evaluate(() => ((globalThis as unknown as { __fakeBlend: { log: Log } }).__fakeBlend.log).filter((r) => r.type === 'evaluate' && typeof r.frame === 'number').map((r) => ({ frame: r.frame!, objects: r.objects ?? [] })))
const seek = (page: Page, beats: number) => page.evaluate((b) => (globalThis as unknown as { __cwWorld: { clock: { seek(b: number): void } } }).__cwWorld.clock.seek(b), beats)
const nodeId = (page: Page) => stage(page).getAttribute('data-blend-node') as Promise<string>
const shownX = async (page: Page) => { const id = await nodeId(page); return page.evaluate((n) => (globalThis as unknown as { __cwRt: { shownX(n: string): Record<string, number> } }).__cwRt.shownX(n), id) }
/** 120 BPM: 박 b → 초 b/2 → 프레임 1 + 반올림(초 × 24) */
const frameOf = (beats: number) => 1 + Math.round(beats / 2 * 24)

async function open(page: Page, opts: Record<string, unknown>) {
  await page.addInitScript(installFakeBlend, opts)
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '구조', exact: true }).click()
  const row = page.getByRole('button', { name: 'Blender 장면 가져오기(.blend)' })
  if (!(await row.isVisible())) await page.getByText('외부 프로그램 연결 · Max / TouchDesigner / Blender').click()
  await row.click()
  await page.getByRole('button', { name: '결과', exact: true }).click()
  await expect(stage(page)).toHaveAttribute('data-blend-state', 'ready')
}

test('RT-VIEW-01 RT3 끌기: 트랙 행렬은 그 틱에 · 지오메트리 프레임은 늦은 것-이김으로 도착 · 머리글 "실시간(근사) · 지오메트리 프레임 F"', async ({ page }) => {
  test.setTimeout(90_000)
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message))
  await open(page, { two: true, anim: true, geoDelayMs: 150 })
  await expect(what(page)).toHaveAttribute('data-rt-tracks', 'ready', { timeout: 15_000 })
  await expect(what(page)).toContainText('실시간(근사)')
  // 한 번 옮김 → 바로(트랙) Rock이 그 프레임 자리 · 지오메트리 프레임도 곧
  const F = frameOf(8)
  const t0 = Date.now()
  await seek(page, 8)
  await expect(what(page)).toHaveAttribute('data-rt-frame', String(F), { timeout: 3_000 })
  await expect.poll(async () => (await shownX(page)).Rock, { timeout: 3_000 }).toBeCloseTo(2.5 + 0.02 * (F - 1), 4) // 상자 첫 꼭짓점 x = 3 − 0.5 + 이동
  await expect(what(page)).toHaveAttribute('data-rt-geo-frame', String(F), { timeout: 5_000 })
  const ms = Date.now() - t0
  expect(ms).toBeLessThan(4_000)
  await expect(what(page)).toContainText(`지오메트리 프레임 ${F}`)
  expect((await geoEvals(page)).some((e) => e.frame === F && e.objects.join() === 'Tree')).toBe(true) // 바뀌는 물체만 그 프레임으로
  await page.screenshot({ path: 'test-results/rt-time-scrub.png' })
  // 빠르게 여러 번 끌기 → 마지막 프레임이 보이고, 그 사이 프레임은 건너뜀(늦은 것-이김)
  const before = (await geoEvals(page)).length
  for (const b of [9, 10, 11, 12, 13, 14, 15, 16]) { await seek(page, b); await page.waitForTimeout(15) }
  const last = frameOf(16)
  await expect(what(page)).toHaveAttribute('data-rt-geo-frame', String(last), { timeout: 5_000 })
  expect(Math.round((await shownX(page)).Rock! * 1e4)).toBe(Math.round((2.5 + 0.02 * (last - 1)) * 1e4))
  const asked = (await geoEvals(page)).slice(before).map((e) => e.frame)
  expect(asked).toContain(last)
  expect(asked.length).toBeLessThan(8) // 8번 옮겼지만 늦은 것은 건너뜀
  // 되돌아가기(이미 받은 프레임) → 다시 묻지 않고 바로
  const n = (await geoEvals(page)).length
  await seek(page, 8)
  await expect(what(page)).toHaveAttribute('data-rt-geo-frame', String(F), { timeout: 2_000 })
  expect((await geoEvals(page)).length).toBe(n)
  expect(errors).toEqual([])
})

test('RT-VIEW-01 RT3 고치기: G로 옮기면 그 프레임의 지오메트리를 새로 먼저(줄 맨 앞) · 실행 취소 = 받아 둔 프레임 그대로', async ({ page }) => {
  test.setTimeout(90_000)
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message))
  await open(page, { two: true, anim: true, geoDelayMs: 60 })
  await expect(what(page)).toHaveAttribute('data-rt-tracks', 'ready', { timeout: 15_000 })
  await seek(page, 4)
  const F = frameOf(4)
  await expect(what(page)).toHaveAttribute('data-rt-geo-frame', String(F), { timeout: 5_000 })
  const x0 = (await shownX(page)).Tree!
  // Tree 고르기 → G X → 오른쪽으로 → Enter
  await stage(page).getByRole('group', { name: '물체 고르기(키보드)' }).getByRole('button', { name: 'Tree', exact: true }).click()
  const vp = page.getByTestId('blend-viewport'), box = (await vp.boundingBox())!, cx = box.x + box.width / 2, cy = box.y + box.height / 2
  await vp.focus(); await page.mouse.move(cx, cy)
  await page.keyboard.press('g'); await page.keyboard.press('x')
  await page.mouse.move(cx + 160, cy, { steps: 5 })
  const n0 = (await geoEvals(page)).length
  await page.keyboard.press('Enter')
  // 새 열쇠로 지금 프레임이 먼저 평가되고, 보이는 Tree가 옮겨짐
  await expect.poll(async () => (await geoEvals(page)).slice(n0).map((e) => e.frame)[0], { timeout: 5_000 }).toBe(F)
  await expect.poll(async () => (await shownX(page)).Tree!, { timeout: 5_000 }).toBeGreaterThan(x0 + 0.1)
  await page.screenshot({ path: 'test-results/rt-time-edit.png' })
  // 실행 취소 → 옛 열쇠의 그 프레임은 받아 둔 것 그대로(다시 안 물음) — 보이는 Tree는 처음 자리
  const n1 = (await geoEvals(page)).length
  await page.keyboard.press('Control+z')
  await expect.poll(async () => (await shownX(page)).Tree!, { timeout: 5_000 }).toBeCloseTo(x0, 4)
  await page.waitForTimeout(400)
  expect((await geoEvals(page)).slice(n1).filter((e) => e.frame === F)).toHaveLength(0)
  expect(errors).toEqual([])
})

test('RT-VIEW-01 RT3 재생: 앞 프레임을 미리 받음 · 머리글 fps · tracks를 모르는 옛 사이드카면 예전 글 그대로', async ({ page }) => {
  test.setTimeout(90_000)
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message))
  await open(page, { two: true, anim: true, geoDelayMs: 20 })
  await expect(what(page)).toHaveAttribute('data-rt-tracks', 'ready', { timeout: 15_000 })
  await page.evaluate(() => (globalThis as unknown as { __cwWorld: { clock: { play(): void } } }).__cwWorld.clock.play())
  await expect.poll(() => page.evaluate(() => (globalThis as unknown as { __cwWorld: { clock: { get(): { playing: boolean } } } }).__cwWorld.clock.get().playing), { timeout: 10_000 }).toBe(true)
  await expect(what(page)).toContainText(/실시간\(근사\) · \d+ fps/, { timeout: 10_000 })
  // 미리 받기: 지금 보이는 프레임보다 앞의 프레임을 이미 물었음
  await expect.poll(async () => {
    const now = Number(await what(page).getAttribute('data-rt-frame')), asked = (await geoEvals(page)).map((e) => e.frame)
    return asked.some((f) => f > now)
  }, { timeout: 10_000 }).toBe(true)
  const id = await nodeId(page)
  const st = await page.evaluate((n) => (globalThis as unknown as { __cwRt: { stats(n: string): { prefetched: number; evaluated: number } } }).__cwRt.stats(n), id)
  expect(st.prefetched).toBeGreaterThan(0)
  await page.screenshot({ path: 'test-results/rt-time-play.png' })
  await page.evaluate(() => (globalThis as unknown as { __cwWorld: { clock: { stop(): void } } }).__cwWorld.clock.stop())
  expect(errors).toEqual([])
  // 옛 사이드카(tracks 모름): 머리글은 예전 글 · 오류 없음
  const p2 = await page.context().newPage()
  const errs2: string[] = []; p2.on('pageerror', (e) => errs2.push(e.message))
  await open(p2, { two: true, anim: true, noTracks: true })
  await expect(what(p2)).toHaveAttribute('data-rt-tracks', 'unsupported', { timeout: 15_000 })
  await expect(what(p2)).not.toContainText('실시간(근사)') // 예전 글(실시간(실제 메시) 또는 저절로 그린 Solid)
  expect(errs2).toEqual([])
})

test('RT-PLAYGEO-01 재생 중 잇기가 노출 입력을 흘려도 지오메트리가 계속 옴(사이드카 한 줄 · 평가 250 ms · tracks 256프레임 4 s) · 1 s 넘게 뒤지지 않음', async ({ page }) => {
  test.setTimeout(90_000)
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message))
  await open(page, { two: true, anim: true, geoDelayMs: 250, evalDelayMs: 120, tracksDelayMs: 4000, serial: true })
  await expect(what(page)).toHaveAttribute('data-rt-tracks', 'ready', { timeout: 15_000 })
  const id = await nodeId(page)
  type G = { __cwRt: { stats(n: string): { arrived: number[]; dropped: number }; drive(n: string, v: number): boolean }; __cwWorld: { clock: { play(): void; stop(): void } } }
  expect(await page.evaluate((n) => (globalThis as unknown as G).__cwRt.drive(n, 0.5), id)).toBe(true)
  await page.evaluate(() => (globalThis as unknown as G).__cwWorld.clock.play())
  // 잇기처럼 0.15 s마다 값을 바꿈(PC: Pd 줄 → cw_growth) — 예전에는 열쇠가 매번 바뀌어 답이 모두 버려짐
  await page.evaluate((n) => { let v = 0.5; (globalThis as unknown as { __drive?: number }).__drive = setInterval(() => { v += 0.01; (globalThis as unknown as G).__cwRt.drive(n, v) }, 150) as unknown as number }, id)
  await page.waitForTimeout(1500)
  const a0 = (await page.evaluate((n) => (globalThis as unknown as G).__cwRt.stats(n).arrived.length, id))
  const lags: number[] = [], trace: string[] = []
  for (let i = 0; i < 32; i++) { // 8 s
    await page.waitForTimeout(250)
    const [fs, g] = await what(page).evaluate((e) => [e.getAttribute('data-rt-frame'), e.getAttribute('data-rt-geo-frame')]), f = Number(fs) // 한 번에(두 번 읽으면 그 사이 글이 바뀜)
    if (f <= 245) lags.push(g ? f - Number(g) : Infinity) // 장면 끝(250) 너머는 마지막 프레임 그대로가 맞음
    trace.push(`${f}/${g}`)
  }
  const st = await page.evaluate((n) => (globalThis as unknown as G).__cwRt.stats(n), id)
  const got = st.arrived.length - a0
  await page.evaluate(() => { clearInterval((globalThis as unknown as { __drive?: number }).__drive); (globalThis as unknown as G).__cwWorld.clock.stop() })
  console.log(`RT-PLAYGEO-01 e2e: 8 s 동안 지오메트리 ${got}장 · 뒤짐(프레임) 최대 ${Math.max(...lags)} · 버림 ${st.dropped} · 지금/지오메트리 ${trace.join(' ')}`)
  expect(got).toBeGreaterThanOrEqual(10) // 0.8 s에 한 장 이상(가짜 사이드카 한 줄에 맞춤 바퀴·tracks가 함께 — 목표 0.5 s)
  // 뒤짐: 1 s(24프레임)를 넘는 것은 tracks 조각(64프레임 ≈ 1 s — 가짜는 VM 실측 4.5 ms/프레임보다 3.5배 느리게)이 사이드카를 잡는 동안만 · 1.5 s는 안 넘음
  expect(lags.filter((x) => x > 24).length).toBeLessThanOrEqual(6)
  expect(Math.max(...lags)).toBeLessThanOrEqual(36)
  await expect(what(page)).toContainText('지오메트리 프레임')
  expect(errors).toEqual([])
})
