/**
 * VIEW3D-05(FINAL 3절 '직접 3D 편집 기본기' — 사용자 승인): 숫자 입력·Ctrl 눈금 · B 상자 고르기 · I 키프레임(월드 타임라인 지금 시각).
 * 등급: e2e(진짜 Chromium · 진짜 앱 명령·Undo) + **가짜 사이드카**(진짜 Blender 아님 — 진짜는 integrations/tests/test_blender_keyframe_insert.py · test_blender_view3d*.py).
 * (blend-view3d.spec.ts에서 나눔 — 40 KB 상한)
 */
import { expect, type Page } from '@playwright/test'
import { test } from './fixtures.ts'
import { installFakeBlend } from '../src/test/fake-blend-sidecar.ts'
import { moveAndSeen } from './input-sync.ts'

const stage = (page: Page) => page.locator('section.blend-stage')
const hash = async (page: Page) => (await stage(page).getAttribute('data-blend-mesh-hash'))!
const edits = (page: Page) => page.evaluate(() => (globalThis as unknown as { __fakeBlend: { log: { type: string; edits?: { op: string; object?: string; what?: string; value?: number[] }[] }[] } }).__fakeBlend.log.filter((r) => r.type === 'edit').flatMap((r) => r.edits ?? []).filter((e) => e.op === 'set-transform'))

async function open(page: Page, opts: { two?: boolean } = {}) {
  await page.addInitScript(installFakeBlend, opts)
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '구조', exact: true }).click()
  const row = page.getByRole('button', { name: 'Blender 장면 가져오기(.blend)' })
  if (!(await row.isVisible())) await page.getByText('외부 프로그램 연결 · Max / TouchDesigner / Blender').click()
  await row.click()
  await page.getByRole('button', { name: '결과', exact: true }).click()
  await expect(stage(page)).toHaveAttribute('data-blend-state', 'ready')
}

test('VIEW3D-05 숫자 입력·눈금: G Z 2 Enter = z +2 정확히(사이드카 값) · Backspace · 실행 취소 한 칸 · Ctrl을 누른 채 끌면 1 단위', async ({ page }) => {
  test.setTimeout(120_000)
  await open(page)
  const vp = page.getByTestId('blend-viewport')
  const box = (await vp.boundingBox())!, cx = box.x + box.width / 2, cy = box.y + box.height / 2
  await page.mouse.click(cx, cy); await expect(stage(page)).toHaveAttribute('data-blend-chosen', 'Tree')
  const h0 = await hash(page)
  await vp.focus()
  await page.keyboard.press('g'); await page.keyboard.press('z')
  for (const k of ['2', '5', 'Backspace']) await page.keyboard.press(k)
  await expect(vp).toHaveAttribute('data-blend-typed', '2')
  await expect(vp).toHaveAttribute('data-blend-transform', 'G Z · 0.000, 0.000, 2.000')
  await page.mouse.move(cx + 80, cy - 90, { steps: 3 }) // 입력이 있으면 마우스는 값을 안 바꿈
  await expect(vp).toHaveAttribute('data-blend-transform', 'G Z · 0.000, 0.000, 2.000')
  await page.keyboard.press('Enter')
  await expect.poll(async () => (await edits(page)).length).toBe(1)
  expect((await edits(page))[0]).toMatchObject({ op: 'set-transform', object: 'Tree', what: 'location', value: [0, 0, 2] })
  await expect(stage(page)).not.toHaveAttribute('data-blend-mesh-hash', h0)
  await page.keyboard.press('Control+z')
  await expect(stage(page)).toHaveAttribute('data-blend-mesh-hash', h0)
  expect((await edits(page)).at(-1)).toMatchObject({ what: 'location', value: [0, 0, 0] })
  // 눈금: Ctrl을 누른 채 위로 끌기 → 값이 정수 · 확정 값도 정수
  await page.mouse.move(cx, cy); await moveAndSeen(page, cx, cy); await vp.focus()
  await page.keyboard.press('g'); await page.keyboard.press('z')
  await page.keyboard.down('Control')
  await page.mouse.move(cx, cy - 150, { steps: 5 })
  await expect(vp).toHaveAttribute('data-blend-transform', /^G Z · 0\.000, 0\.000, [1-9]\.000/)
  await page.keyboard.press('Enter')
  await page.keyboard.up('Control')
  await expect.poll(async () => (await edits(page)).length).toBe(3)
  const z = (await edits(page))[2]!.value![2]!
  expect(z).toBeGreaterThanOrEqual(1); expect(Number.isInteger(z)).toBe(true)
})

test('VIEW3D-05 상자 고르기: B → 끌기 = 상자에 닿는 물체를 더 고름(시점 그대로) · Shift+끌기 = 빼기 · 고른 둘을 G 한 번 = 실행 취소 한 칸', async ({ page }) => {
  test.setTimeout(120_000)
  await open(page, { two: true })
  const vp = page.getByTestId('blend-viewport'), box = (await vp.boundingBox())!
  const origin = async (name: string) => { await stage(page).getByRole('button', { name, exact: true }).click(); await expect(stage(page)).toHaveAttribute('data-blend-picked', name); return page.locator('svg.blend-gizmo > circle').last().evaluate((c) => ({ x: Number(c.getAttribute('cx')), y: Number(c.getAttribute('cy')) })) }
  const ro = await origin('Rock'), to = await origin('Tree')
  const orbit0 = (await vp.getAttribute('data-blend-orbit'))!
  const boxDrag = async (o: { x: number; y: number }, shift = false) => {
    await vp.focus(); await page.mouse.move(box.x + o.x, box.y + o.y + 60); await page.keyboard.press('b')
    await expect(vp).toHaveAttribute('data-blend-box', 'armed')
    if (shift) await page.keyboard.down('Shift')
    await page.mouse.move(box.x + o.x - 30, box.y + o.y - 40); await page.mouse.down()
    await page.mouse.move(box.x + o.x + 30, box.y + o.y + 10, { steps: 4 })
    await expect(page.getByTestId('blend-box-select')).toBeVisible()
    await page.mouse.up(); if (shift) await page.keyboard.up('Shift')
    await expect(vp).toHaveAttribute('data-blend-box', '')
  }
  await vp.focus(); await page.keyboard.press('Alt+a'); await expect(stage(page)).toHaveAttribute('data-blend-picked', '')
  await boxDrag(ro)
  await expect(stage(page)).toHaveAttribute('data-blend-picked', 'Rock')
  await boxDrag(to)
  await expect(stage(page)).toHaveAttribute('data-blend-picked', 'Rock,Tree') // 앞(활성) 물체는 그대로
  expect(await vp.getAttribute('data-blend-orbit')).toBe(orbit0) // 상자 끌기는 둘러보기가 아님
  await page.screenshot({ path: 'test-results/view3d-box.png' })
  // 고른 둘을 G X 1 Enter → 요청 하나(둘 다) · 실행 취소 한 번에 둘 다
  const h0 = await hash(page), n0 = (await edits(page)).length
  await vp.focus(); await page.keyboard.press('g'); await page.keyboard.press('x'); await page.keyboard.press('1'); await page.keyboard.press('Enter')
  await expect.poll(async () => (await edits(page)).length).toBe(n0 + 2)
  expect((await edits(page)).slice(n0).map((e) => [e.object, e.value])).toEqual([['Rock', [4, 0, 0]], ['Tree', [1, 0, 0]]])
  await expect(stage(page)).not.toHaveAttribute('data-blend-mesh-hash', h0)
  await page.keyboard.press('Control+z')
  await expect(stage(page)).toHaveAttribute('data-blend-mesh-hash', h0)
  // Shift+상자 = 빼기
  await boxDrag(ro, true)
  await expect(stage(page)).toHaveAttribute('data-blend-picked', 'Tree')
})

test('VIEW3D-05 키프레임: 월드 타임라인 2초에서 I = 프레임 49에 위치·회전·크기 9곡선(요청 하나) · 4초에서 옮기고 I = 같은 곡선에 둘째 점 · 실행 취소 한 칸 = 그 전 곡선', async ({ page }) => {
  test.setTimeout(120_000)
  await open(page)
  type FE = { op: string; owner?: { object: string }; path?: string; index?: number; keys?: number[][] | null }
  const curves = () => page.evaluate(() => (globalThis as unknown as { __fakeBlend: { log: { type: string; edits?: unknown[] }[] } }).__fakeBlend.log.filter((r) => r.type === 'edit').map((r) => (r.edits ?? []) as FE[]).filter((es) => es.some((e) => e.op === 'fcurve-set')))
  const seek = (b: number) => page.evaluate((x) => (globalThis as unknown as { __cwWorld: { clock: { seek(b: number): void } } }).__cwWorld.clock.seek(x), b)
  const vp = page.getByTestId('blend-viewport')
  const box = (await vp.boundingBox())!, cx = box.x + box.width / 2, cy = box.y + box.height / 2
  await page.mouse.click(cx, cy); await expect(stage(page)).toHaveAttribute('data-blend-chosen', 'Tree')
  await seek(4) // 120 BPM · 4박 = 2초 → 장면 프레임 1 + 2 × 24 = 49
  await vp.focus(); await page.keyboard.press('i')
  await expect(page.getByTestId('blend-note')).toContainText('키프레임 넣음 · 프레임 49')
  await expect.poll(async () => (await curves()).length).toBe(1)
  const first = (await curves())[0]!
  expect(first.map((e) => `${e.path}[${e.index}]`)).toEqual(['location[0]', 'location[1]', 'location[2]', 'rotation_euler[0]', 'rotation_euler[1]', 'rotation_euler[2]', 'scale[0]', 'scale[1]', 'scale[2]'])
  expect(first.every((e) => e.owner?.object === 'Tree' && e.keys!.length === 1 && e.keys![0]![0] === 49)).toBe(true)
  // 4초(8박)에서 G Z 1 → I: z 곡선에 점 둘(49: 0 · 97: 1)
  await seek(8)
  await page.mouse.move(cx, cy); await vp.focus()
  await page.keyboard.press('g'); await page.keyboard.press('z'); await page.keyboard.press('1'); await page.keyboard.press('Enter')
  await expect.poll(async () => (await edits(page)).length).toBe(1)
  await expect(vp).toHaveAttribute('data-blend-held', '') // 옮긴 값의 새 평가가 왔음(지금 값 = z 1)
  await page.keyboard.press('i')
  await expect.poll(async () => (await curves()).length).toBe(2)
  const z = (await curves())[1]!.find((e) => e.path === 'location' && e.index === 2)!
  expect(z.keys!.map((k) => k.slice(0, 2))).toEqual([[49, 0], [97, 1]])
  // 실행 취소 한 번 = 키프레임 명령만 되돌림: z 곡선은 점 하나(49)로
  await page.keyboard.press('Control+z')
  await expect.poll(async () => (await curves()).length).toBe(3)
  expect((await curves())[2]!.find((e) => e.path === 'location' && e.index === 2)!.keys!.map((k) => k.slice(0, 2))).toEqual([[49, 0]])
  expect((await edits(page)).length).toBe(1) // 옮기기는 그대로
})

// FIX-TF-01(REVIEW VIEW3D05_1 D1): 물체 둘을 고르고 I — 가짜 사이드카도 진짜처럼 invert 16개 상한 → 18곡선이 명령 하나 · 실행 취소 한 칸
test('VIEW3D-05 키프레임 여러 물체: 둘을 고르고 I = 18곡선 한 명령(되돌리기 묻기는 16개 상한에 맞춰 나눔) · 실행 취소 한 칸', async ({ page }) => {
  test.setTimeout(120_000)
  await open(page, { two: true })
  type FE = { op: string; owner?: { object: string }; keys?: number[][] | null }
  const curves = () => page.evaluate(() => (globalThis as unknown as { __fakeBlend: { log: { type: string; edits?: unknown[] }[] } }).__fakeBlend.log.filter((r) => r.type === 'edit').map((r) => (r.edits ?? []) as FE[]).filter((es) => es.some((e) => e.op === 'fcurve-set')))
  const inverts = () => page.evaluate(() => (globalThis as unknown as { __fakeBlend: { log: { type: string; edits?: unknown[] }[] } }).__fakeBlend.log.filter((r) => r.type === 'invert').map((r) => r.edits?.length ?? 0))
  const vp = page.getByTestId('blend-viewport')
  await vp.focus(); await page.keyboard.press('a')
  await expect(stage(page)).toHaveAttribute('data-blend-picked', /Rock/)
  await expect(stage(page)).toHaveAttribute('data-blend-picked', /Tree/)
  const h0 = await hash(page)
  await page.keyboard.press('i')
  await expect(page.getByTestId('blend-note')).toContainText('키프레임 넣음')
  await expect.poll(async () => (await curves()).length).toBe(1)
  const first = (await curves())[0]!
  expect(first).toHaveLength(18)
  expect(new Set(first.map((e) => e.owner?.object))).toEqual(new Set(['Rock', 'Tree']))
  expect((await inverts()).every((n) => n <= 16)).toBe(true)
  await page.keyboard.press('Control+z')
  await expect.poll(async () => (await curves()).length).toBe(2)
  expect((await curves())[1]!.every((e) => e.keys === null)).toBe(true) // 곡선이 없었음 → 되돌리면 둘 다 없앰
  await expect(stage(page)).toHaveAttribute('data-blend-mesh-hash', h0)
})

