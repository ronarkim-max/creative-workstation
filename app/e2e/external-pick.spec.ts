/**
 * PK-06·PK-07 (총괄 통합 2026-11-09, 요청 PK-06-blender-pick · PK-07-td-pick-ipc): 결과 화면에 외부 그림만 앞일 때 그 그림 위를 누르면
 * 그 프로그램에 그 장의 그 자리를 묻는다(읽기만) — Blender는 실제 물체·모양을 만든 것, TD는 그 점을 만든 실제 TD 단계.
 * 가짜 데스크톱의 답은 진짜 다리 코드가 가짜 SDK에서 낸 답 파일(blender-pick.fixture.json · td-pick.fixtures.json — python 시험이 다리와 같은지 지킴).
 * 등급: e2e-fake(진짜 Blender·TD 아님 — 실제 PC 확인은 REAL_APP_CHECKLIST 2B·PK-06/07).
 */
import { readFile } from 'node:fs/promises'
import { expect, test } from './fixtures.ts'
import { recordedAtLeast } from './wait.ts'
test.use({ outsideBlender: true }) // BLEND-ALL-01: 이 파일은 따로 설치한 Blender 다리 길을 본다(기본 꺼짐 — 사람이 켠 것과 같게)

const fixture = async (name: string) => JSON.parse(await readFile(new URL(`../src/loop/${name}`, import.meta.url), 'utf8')) as Record<string, unknown>

test.describe.configure({ timeout: 60000 })

test('Blender 그림만 앞: 누르면 그 장(다리 장 번호)의 그 자리를 묻고 실제 물체·원인을 읽기만으로 보임 · 장 번호를 모르면 묻지 않음', async ({ page }) => {
  const exact = (await fixture('blender-pick.fixture.json')).exact
  await page.addInitScript((exact) => {
    const w = globalThis as unknown as { __bl?: (f: unknown) => void; __asks: unknown[]; creativeConnections: unknown }
    w.__asks = []
    const no = () => Promise.reject(new Error('not in this test'))
    w.creativeConnections = Object.freeze({
      askLocalAI: no, sendOsc: no, blenderRequest: no,
      startBlenderPicture: () => Promise.resolve({ status: 'listening', port: 7422 }), stopBlenderPicture: () => Promise.resolve({ status: 'stopped' }),
      onBlenderFrame: (cb: (f: unknown) => void) => { w.__bl = cb; return () => { w.__bl = undefined } },
      blenderPick: (x: unknown) => { w.__asks.push(x); return Promise.resolve({ status: 'applied', detail: '', data: exact }) },
    })
  }, exact)
  await page.goto('/?start=example'); await recordedAtLeast(page, 0.6)
  const pump = (ms: number, withSeq: boolean) => page.evaluate(async ({ ms, withSeq }) => {
    const W = 64, H = 36, rgba = new Uint8Array(W * H * 4).fill(200)
    const g0 = globalThis as unknown as { __stop?: boolean }; g0.__stop = false
    const end = performance.now() + ms; let seq = 0
    while (performance.now() < end && !g0.__stop) { seq++; (globalThis as unknown as { __bl?: (f: unknown) => void }).__bl?.(withSeq ? { width: W, height: H, rgba, seq, session: 1 } : { width: W, height: H, rgba }); await new Promise((r) => setTimeout(r, 66)) }
  }, { ms, withSeq })
  const blender = page.getByTestId('blender-picture')
  const p1 = pump(30000, true)
  await expect(blender).toBeVisible()
  await expect(blender).toHaveAttribute('data-frame-bridge-id', /^\d+$/)
  await expect(page.getByText('Blender 화면을 눌러 실제 물체·그 모양을 만든 것 보기(읽기만)', { exact: false })).toBeVisible()
  const box = (await blender.boundingBox())!
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2) // 실제 마우스(맨 위 요소가 받음 — 사람이 누르는 것과 같음)
  const panel = page.getByTestId('blender-pick')
  await expect(panel).toBeVisible()
  await expect(panel.locator('header')).toContainText('Front')
  await expect(page.getByTestId('blender-pick-readonly')).toHaveAttribute('data-read-only', 'true')
  await expect(panel.locator('[data-kind="modifier"]').first()).toContainText('Subdivision')
  const asked = await page.evaluate(() => (globalThis as unknown as { __asks: { frameId: number; session: number; u: number; v: number }[] }).__asks)
  expect(asked).toHaveLength(1)
  expect(asked[0]!.session).toBe(1); expect(asked[0]!.frameId).toBeGreaterThan(0)
  expect(asked[0]!.u).toBeCloseTo(0.5, 1); expect(asked[0]!.v).toBeCloseTo(0.5, 1)
  await page.keyboard.press('Escape'); await expect(panel).toHaveCount(0)
  await page.evaluate(() => { (globalThis as unknown as { __stop: boolean }).__stop = true }); await p1
  // 장 번호(seq·session)가 없는 옛 데스크톱: 앱이 센 번호로 대신 묻지 않고 이유만
  const p2 = pump(30000, false)
  await expect(blender).not.toHaveAttribute('data-frame-bridge-id', /./)
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2) // 실제 마우스(맨 위 요소가 받음 — 사람이 누르는 것과 같음)
  await expect(page.getByTestId('blender-pick')).toContainText('몇 번째 장인지 앱이 몰라')
  expect(await page.evaluate(() => (globalThis as unknown as { __asks: unknown[] }).__asks.length)).toBe(1)
  await page.screenshot({ path: 'test-results/blender-pick.png' })
  await page.evaluate(() => { (globalThis as unknown as { __stop: boolean }).__stop = true }); await p2
})

test('TD 그림만 앞: 누르면 그 점을 만든 실제 TD 단계(몫·근거)를 읽기만으로 · Blender 그림에서 온 점이면 Blender에서 이어 고르기', async ({ page }) => {
  const composite = (await fixture('td-pick.fixtures.json')).composite
  const exact = (await fixture('blender-pick.fixture.json')).exact
  await page.addInitScript(({ composite, exact }) => {
    const w = globalThis as unknown as { __td?: (b: Uint8Array) => void; __bl?: (f: unknown) => void; __asks: unknown[]; creativeConnections: unknown }
    w.__asks = []
    const no = () => Promise.reject(new Error('not in this test'))
    w.creativeConnections = Object.freeze({
      askLocalAI: no, sendOsc: no, blenderRequest: no,
      startTdPicture: () => Promise.resolve({ status: 'listening', port: 7421 }), stopTdPicture: () => Promise.resolve({ status: 'stopped' }),
      onTdFrame: (cb: (b: Uint8Array) => void) => { w.__td = cb; return () => { w.__td = undefined } },
      startBlenderPicture: () => Promise.resolve({ status: 'listening', port: 7422 }), stopBlenderPicture: () => Promise.resolve({ status: 'stopped' }),
      onBlenderFrame: (cb: (f: unknown) => void) => { w.__bl = cb; return () => { w.__bl = undefined } },
      tdPick: (x: unknown) => { w.__asks.push(['td', x]); return Promise.resolve({ status: 'applied', detail: '', data: composite }) },
      blenderPick: (x: unknown) => { w.__asks.push(['blender', x]); return Promise.resolve({ status: 'applied', detail: '', data: exact }) },
    })
  }, { composite, exact })
  await page.goto('/?start=example'); await recordedAtLeast(page, 0.6)
  const pump = page.evaluate(async () => {
    type Canvas = { width: number; height: number; getContext(k: '2d'): { fillStyle: string; fillRect(x: number, y: number, w: number, h: number): void }; toBlob(cb: (b: Blob | null) => void, type: string, q: number): void }
    const c = (globalThis as unknown as { document: { createElement(t: 'canvas'): Canvas } }).document.createElement('canvas'); c.width = 640; c.height = 360
    c.getContext('2d').fillStyle = '#3060ff'; c.getContext('2d').fillRect(0, 0, 640, 360)
    const bytes = new Uint8Array(await (await new Promise<Blob>((ok) => c.toBlob((b: Blob | null) => ok(b!), 'image/jpeg', 0.8))).arrayBuffer())
    const rgba = new Uint8Array(64 * 36 * 4).fill(180)
    const g0 = globalThis as unknown as { __stop?: boolean }; g0.__stop = false
    const end = performance.now() + 30000; let seq = 0
    while (performance.now() < end && !g0.__stop) {
      const g = globalThis as unknown as { __td?: (b: Uint8Array) => void; __bl?: (f: unknown) => void }
      seq++; g.__td?.(bytes); g.__bl?.({ width: 64, height: 36, rgba, seq, session: 1 }); await new Promise((r) => setTimeout(r, 40))
    }
  })
  const td = page.getByTestId('td-picture'), stage = page.getByTestId('clean-result-canvas')
  await expect(td).toBeVisible()
  await expect(page.getByText('TD 화면을 눌러 그 점을 만든 실제 TD 단계 보기(읽기만)', { exact: false })).toBeVisible()
  const tb = (await td.boundingBox())!, sb = (await stage.boundingBox())!
  await page.mouse.click(tb.x + tb.width * 0.25, tb.y + tb.height * 0.5)
  const panel = page.getByTestId('td-pick')
  await expect(panel).toBeVisible()
  await expect(page.getByTestId('td-pick-readonly')).toContainText('읽기만')
  const owners = panel.getByTestId('pick-owners')
  await expect(owners).toContainText('/cw_probe/look')
  await expect(owners).toContainText('Blender 그림(from_blender)')
  const asks = () => page.evaluate(() => (globalThis as unknown as { __asks: [string, Record<string, unknown>][] }).__asks)
  const first = (await asks())[0]!
  expect(first[0]).toBe('td'); expect(first[1].u as number).toBeCloseTo(0.25, 1); expect(first[1].v as number).toBeCloseTo(0.5, 1)
  // 그 점이 Blender 그림에서 왔다 → 그 자리를 Blender에 묻기(읽기만)
  await panel.getByRole('button', { name: 'Blender에서 이어 고르기' }).click()
  await expect(page.getByTestId('blender-pick')).toContainText('Front')
  await expect(panel).toBeVisible() // TD 점 패널도 그대로(옆에 나란히 — 둘 다 근거)
  const pb = (await panel.boundingBox())!, bb = (await page.getByTestId('blender-pick').boundingBox())!
  expect(bb.x + bb.width <= pb.x + 1 || pb.x + pb.width <= bb.x + 1).toBe(true) // 겹치지 않음
  const second = (await asks())[1]!
  expect(second[0]).toBe('blender'); expect(second[1].u as number).toBeCloseTo(0.25, 2); expect(second[1].v as number).toBeCloseTo(0.5, 2)
  await page.screenshot({ path: 'test-results/td-pick.png' })
  // 빈 테두리(그림 밖)는 묻지 않음
  await page.keyboard.press('Escape')
  const n = (await asks()).length
  if (tb.y - sb.y > 4) { await page.mouse.click(sb.x + sb.width / 2, sb.y + 2); await expect(page.getByText('고를 수 없어요', { exact: false }).first()).toBeVisible(); expect((await asks()).length).toBe(n) }
  await page.evaluate(() => { (globalThis as unknown as { __stop: boolean }).__stop = true }); await pump
})
