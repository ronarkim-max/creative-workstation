/**
 * W1 결함 물결 · 시각(FINAL_COMPLETION_MASTER_PLAN 2절 FX-13 · FX-16 — 사용자 11-26 13:3x "코드로"):
 *  FX-13  장면 빛(RT)이 켜진 내장 Blender 장면: TD로 보내는 연결(스위치 켜짐 + TD 붙음)이 있을 때만, 멈추면 진짜 사이드카 그림 한 장을 그려 TD로 보냄.
 *         RT 화면은 그대로(그 그림이 결과 화면을 덮지 않음) · 연결이 없으면 그리지 않음(실행기를 붙잡지 않음) · 못 보내면 이유 글.
 *  FX-16  결과 안내 글이 내장 Blender 화면의 실제 조작(끌기 = 둘러보기)과 맞음 · 음악 보기에서 '나란히'가 눌린 채 남지 않음 ·
 *         'TD 보내기' 판이 3D 도구 단추(옮기기·돌리기·크기·모두)를 가리지 않음.
 * 등급: e2e(진짜 Chromium · 진짜 앱 그리기·명령) + **가짜 사이드카·가짜 TD 다리**(진짜 Blender·TD 아님 — 진짜 종단은 blend-to-td-real · blend-mat-real).
 */
import { expect, type Page } from '@playwright/test'
import { test } from './fixtures.ts'
import { installFakeBlend } from '../src/test/fake-blend-sidecar.ts'

type Any = any // eslint-disable-line @typescript-eslint/no-explicit-any
const stage = (page: Page) => page.locator('section.blend-stage')
const renders = (page: Page) => page.evaluate(() => ((globalThis as Any).__fakeBlend.log as { type: string; width?: number; engine?: string }[]).filter((r) => r.type === 'render'))

/** 가짜 TD 다리: blenderToTd가 받은 그림을 모음 · onTdPictureState로 'connected'/'waiting'을 밂 · 사이드카 그림 = 64×40 PNG(1×1은 TD 하한 16 밑이라) */
function fakeTdBridge(o: { status?: string } = {}) {
  const g = globalThis as Any
  const heard = new Set<(s: string) => void>()
  const got: { on: boolean; width?: number; height?: number }[] = []
  g.__td = { got, state: (s: string) => { for (const f of heard) f(s) }, status: o.status ?? 'sent' }
  const png = () => { const c = (g.document as { createElement(t: string): Any }).createElement('canvas'); c.width = 64; c.height = 40; const x = c.getContext('2d')!; x.fillStyle = '#3070c0'; x.fillRect(0, 0, 64, 40); return c.toDataURL('image/png') }
  g.creativeConnections = {
    ...(g.creativeConnections ?? {}),
    streamMotion: async () => ({ ok: true }), streamSignals: async () => ({ ok: true }), // 데스크톱처럼 'TD 보내기' 판이 뜸
    blendRenderImage: async () => png(),
    onTdPictureState: (f: (s: string) => void) => { heard.add(f); return () => { heard.delete(f) } },
    blenderToTd: async (x: { on: boolean; picture?: { width: number; height: number } }) => {
      if (x.picture && g.__td.delay) await new Promise((ok) => setTimeout(ok, g.__td.delay)) // 답을 늦춤(화면이 다시 그린 뒤에 답이 오게)
      if (x.picture) got.push({ on: x.on, width: x.picture.width, height: x.picture.height })
      return { on: x.on, sent: got.length, dropped: 0, ...(x.picture ? { status: g.__td.status } : {}) }
    },
  }
}

async function open(page: Page, rtScene = true, td: { status?: string } = {}) {
  await page.addInitScript(installFakeBlend, { rtScene })
  await page.addInitScript(fakeTdBridge, td)
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '구조', exact: true }).click()
  const row = page.getByRole('button', { name: 'Blender 장면 가져오기(.blend)' })
  if (!(await row.isVisible())) await page.getByText('외부 프로그램 연결 · Max / TouchDesigner / Blender').click()
  await row.click()
  await page.getByRole('button', { name: '결과', exact: true }).click()
  await expect(stage(page)).toHaveAttribute('data-blend-state', 'ready')
  await expect(stage(page)).toHaveAttribute('data-blend-rt', rtScene ? 'on' : '')
}

test('FX-13 RT 켬 장면: TD 연결이 없으면 그리지 않고 · 붙으면 멈춘 장면의 진짜 그림 한 장이 TD로(RT 화면은 그대로) · 재생 중엔 이유 글', async ({ page }) => {
  test.setTimeout(120_000)
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message))
  await open(page)
  // 연결 없음: 멈춰 있어도 사이드카에 그리기를 묻지 않음(예전 RT-NO-AUTO-STILL 그대로) · 안내 글도 없음
  await page.waitForTimeout(2500)
  expect(await renders(page)).toHaveLength(0)
  await expect(stage(page)).toHaveAttribute('data-blend-picture', 'mesh')
  await expect(page.getByTestId('blend-td-note')).toHaveCount(0)
  // TD가 붙음 → 멈춘 장면 그대로 진짜 그림 한 장(GPU 없는 기계 = Solid · 긴 변 1280) → TD가 그 그림을 받음
  await page.evaluate(() => (globalThis as Any).__td.state('connected'))
  await expect.poll(() => page.evaluate(() => (globalThis as Any).__td.got.length), { timeout: 20_000 }).toBe(1)
  const r = await renders(page)
  expect(r).toHaveLength(1)
  expect(r[0]).toMatchObject({ engine: 'WORKBENCH' })
  expect(Math.max((r[0] as Any).width, (r[0] as Any).height)).toBe(1280)
  await expect(page.getByTestId('blend-td-note')).toHaveAttribute('data-status', 'sent')
  await expect(page.getByTestId('blend-td-note')).toContainText('TD')
  // RT 화면은 그대로: 그 그림이 결과 화면을 덮지 않음 · '메시 보기' 바꾸기 단추도 없음(덮인 그림이 없으니)
  await expect(stage(page)).toHaveAttribute('data-blend-picture', 'mesh')
  await expect(stage(page).getByRole('button', { name: /메시 보기|그림 보기/ })).toHaveCount(0)
  // 같은 장면이면 더 그리지 않음(한 장)
  await page.waitForTimeout(2000)
  expect(await renders(page)).toHaveLength(1)
  // 재생 중: 그리지 않고 이유 글
  await page.getByRole('button', { name: '타임라인' }).click()
  await page.getByRole('button', { name: '타임라인 재생' }).click()
  await expect(page.getByTestId('blend-td-note')).toHaveAttribute('data-status', 'playing')
  await expect(page.getByTestId('blend-td-note')).toContainText('멈추면')
  await page.getByRole('button', { name: '타임라인 멈추기' }).click()
  await page.screenshot({ path: test.info().outputPath('fx13-rt-td.png') })
  expect(errors).toEqual([])
})

test('FX-13 TD 쪽이 못 받으면(앞 장 받는 중) 이유 글 · 연결이 끊기면 다시 그리지 않음', async ({ page }) => {
  test.setTimeout(120_000)
  await open(page, true, { status: 'busy' })
  await page.evaluate(() => (globalThis as Any).__td.state('connected'))
  await expect(page.getByTestId('blend-td-note')).toHaveAttribute('data-status', 'busy', { timeout: 20_000 })
  await expect(page.getByTestId('blend-td-note')).toContainText('버림')
  // Codex FAIL A: 끊기면 이유 글이 사라지면 안 됨 — 끊김 이유가 남음 · 끊긴 동안은 그리지 않음
  await page.evaluate(() => (globalThis as Any).__td.state('waiting'))
  await expect(page.getByTestId('blend-td-note')).toHaveAttribute('data-status', 'not-connected')
  await expect(page.getByTestId('blend-td-note')).toContainText('끊겨')
  const n = (await renders(page)).length; await page.waitForTimeout(2000); expect(await renders(page)).toHaveLength(n)
})

test('FX-13 Codex FAIL B·D: 같은 장면 그대로 다시 연결 → 새 TD에 지금 그림을 다시 보냄(새로 그리지 않음 · 보냄은 새 연결 것) · 그리기가 한 번 실패해도 다시 연결·편집 때 다시 시도', async ({ page }) => {
  test.setTimeout(120_000)
  await open(page)
  await page.evaluate(() => (globalThis as Any).__td.state('connected'))
  await expect.poll(() => page.evaluate(() => (globalThis as Any).__td.got.length), { timeout: 20_000 }).toBe(1)
  // Codex 3차 P2: 끊긴 구간(waiting만)을 따로 — 끊긴 동안은 보내지 않음 · 다시 붙을 때 한 번
  await page.evaluate(() => (globalThis as Any).__td.state('waiting'))
  await expect(page.getByTestId('blend-td-note')).toHaveAttribute('data-status', 'not-connected')
  await page.waitForTimeout(2000)
  expect(await page.evaluate(() => (globalThis as Any).__td.got.length), '끊긴 동안 다시 보내지 않음').toBe(1)
  await page.evaluate(() => { const g = globalThis as Any; g.__td.delay = 800; g.__td.state('connected') }) // 다시 보낸 답이 늦게 와도(상태 글은 그대로 'sent') 화면이 '보냄'을 봄(Codex 3차 조사)
  await expect.poll(() => page.evaluate(() => (globalThis as Any).__td.got.length), { timeout: 20_000 }).toBe(2)
  await page.evaluate(() => { (globalThis as Any).__td.delay = 0 })
  await page.waitForTimeout(1000); expect(await page.evaluate(() => (globalThis as Any).__td.got.length), '붙을 때 한 번만').toBe(2)
  expect(await renders(page)).toHaveLength(1) // 같은 장면 — 있는 그림을 다시 보냄(한 장)
  await expect(page.getByTestId('blend-td-note')).toHaveAttribute('data-status', 'sent')
  // D: 사이드카 그림이 한 번 실패 → 이유 글 · 같은 연결·같은 장면에선 다시 묻지 않음(끝없는 반복 막음) → 다시 연결되면 다시 시도
  await page.evaluate(() => { const g = globalThis as Any; g.__failRender = 1; const cc = g.creativeConnections, inner = cc.blendRequest
    cc.blendRequest = async (r: { type: string; id: number; gen: unknown }) => (r.type === 'render' && g.__failRender-- > 0 ? { id: r.id, gen: r.gen, ok: false, error: 'render failed (시험)', code: 'failed' } : inner(r)) })
  await stage(page).getByRole('button', { name: 'Tree' }).click() // 고르기만(장면 지문 그대로)
  const vp = page.getByTestId('blend-viewport'), box = (await vp.boundingBox())!
  await page.mouse.move(box.x + 300, box.y + 200); await page.mouse.down(); await page.mouse.move(box.x + 360, box.y + 220, { steps: 4 }); await page.mouse.up() // 시점을 바꿈 → 새 지문 → 그림 요청(실패)
  await expect(page.getByTestId('blend-td-note')).toHaveAttribute('data-status', 'failed-render', { timeout: 20_000 })
  const n = (await renders(page)).length; await page.waitForTimeout(2500); expect(await renders(page)).toHaveLength(n)
  await page.evaluate(() => { const g = globalThis as Any; g.__td.state('waiting'); g.__td.state('connected') })
  await expect(page.getByTestId('blend-td-note')).toHaveAttribute('data-status', 'sent', { timeout: 20_000 })
  expect((await renders(page)).length).toBe(n + 1)
  // Codex 2차 P2: 그리는 중에 다시 연결되고 그 옛 그리기가 실패해도 → 실패는 옛 세대 것 → 새 연결에서 다시 그림
  await page.evaluate(() => { const g = globalThis as Any; g.__failRender = 1; const cc = g.creativeConnections, inner = cc.blendRequest
    cc.blendRequest = async (r: { type: string; id: number; gen: unknown }) => { if (r.type === 'render' && g.__failRender-- > 0) { await new Promise((ok) => setTimeout(ok, 1500)); return { id: r.id, gen: r.gen, ok: false, error: 'render failed (시험)', code: 'failed' } } return inner(r) } })
  await page.mouse.move(box.x + 300, box.y + 200); await page.mouse.down(); await page.mouse.move(box.x + 250, box.y + 260, { steps: 4 }); await page.mouse.up()
  await expect(page.getByTestId('blend-td-note')).toHaveAttribute('data-status', 'drawing', { timeout: 20_000 })
  const m = (await renders(page)).length
  await page.evaluate(() => { const g = globalThis as Any; g.__td.state('waiting'); g.__td.state('connected') }) // 그리는 중에 다시 연결
  await expect(page.getByTestId('blend-td-note')).toHaveAttribute('data-status', 'sent', { timeout: 20_000 })
  expect((await renders(page)).length, '옛 세대의 실패가 새 연결의 다시 그리기를 막지 않음').toBe(m + 1)
})

test('FX-13 장면 빛이 없는 장면은 예전 그대로(멈추면 결과 화면에 진짜 그림)', async ({ page }) => {
  test.setTimeout(120_000)
  await open(page, false)
  await expect(stage(page)).toHaveAttribute('data-blend-picture', 'render', { timeout: 20_000 })
  await expect(page.getByTestId('blend-td-note')).toHaveCount(0)
})

test('FX-16 안내 글 = 내장 Blender 화면의 실제 조작 · 음악 보기에서 나란히가 안 눌림 · TD 보내기 판이 3D 도구를 안 가림', async ({ page }) => {
  test.setTimeout(120_000)
  await open(page)
  const hint = page.locator('.pick-hint')
  await expect(hint).not.toContainText('끌어서 고르기')
  await expect(hint).toContainText('끌기 = 둘러보기')
  // 3D 도구(옮기기·돌리기·크기·모두)와 TD 보내기 판이 겹치지 않음
  const tools = (await page.locator('.blend-tools3d').boundingBox())!, panel = (await page.getByRole('complementary', { name: 'TouchDesigner로 보내기' }).boundingBox())!
  const overlap = !(tools.x + tools.width <= panel.x || panel.x + panel.width <= tools.x || tools.y + tools.height <= panel.y || panel.y + panel.height <= tools.y)
  expect(overlap, `3D 도구 ${JSON.stringify(tools)} · TD 보내기 ${JSON.stringify(panel)}`).toBe(false)
  await page.getByRole('button', { name: '옮기기', exact: true }).click({ trial: true }) // 가려지면 실패(다른 칸이 누름을 받음)
  await page.screenshot({ path: test.info().outputPath('fx16-result.png') })
  // 작은 칸으로 바꾸면 앱 그림 안내(끌어서 고르기)로 돌아옴
  await stage(page).getByRole('button', { name: '작게' }).click()
  await expect(hint).toContainText('끌어서 고르기')
  // 나란히 → 음악: 보기 막대에서 음악만 눌림
  const bar = page.getByRole('navigation', { name: '보기 방식' })
  await bar.getByRole('button', { name: '나란히', exact: true }).click()
  await page.getByRole('button', { name: '음악', exact: true }).click()
  await expect(bar.getByRole('button', { name: '나란히', exact: true })).toHaveAttribute('aria-pressed', 'false')
  await expect(page.getByRole('button', { name: '음악', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await page.screenshot({ path: test.info().outputPath('fx16-music.png') })
  // 음악을 닫으면 원래 보기(나란히)가 다시 눌림
  await page.keyboard.press('Alt+4')
  await expect(bar.getByRole('button', { name: '나란히', exact: true })).toHaveAttribute('aria-pressed', 'true')
})
