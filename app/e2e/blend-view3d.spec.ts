/**
 * VIEW3D-01(사용자 2026-11-21 15:26 "그 공간을 내가 자유자재로 이동하면서 볼 수 있잖아 … 진짜 그 공간에서 내가 직접 수정하고 왔다 갔다 … 오른쪽 아래 작게 뜨잖아
 * … 이거 수정할 때도 진짜 블렌더 안에서 수정하는 것처럼"): 실시간 3D 화면(WebGL) → 끌어서 돌면 그림이 달라짐 → 물체 고르기 → G로 옮기기 → 평가 메시가 달라짐 → 실행 취소 →
 * 화살(마우스만)로 옮기기 → 작은 칸에서도 같은 조작.
 * 등급: e2e(진짜 Chromium · 진짜 WebGL(소프트웨어) · 진짜 앱 명령·Undo) + **가짜 사이드카**(진짜 Blender 아님 — 진짜는 integrations/tests/test_blender_view3d.py).
 */
import { expect, type Page } from '@playwright/test'
import { test } from './fixtures.ts'
import { installFakeBlend } from '../src/test/fake-blend-sidecar.ts'

const stage = (page: Page) => page.locator('section.blend-stage')
const hash = async (page: Page) => (await stage(page).getAttribute('data-blend-mesh-hash'))!
const edits = (page: Page) => page.evaluate(() => (globalThis as unknown as { __fakeBlend: { log: { type: string; edits?: { op: string; object?: string; what?: string; value?: number[] }[] }[] } }).__fakeBlend.log.filter((r) => r.type === 'edit').flatMap((r) => r.edits ?? []).filter((e) => e.op === 'set-transform'))

async function open(page: Page) {
  await page.addInitScript(installFakeBlend, {})
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '구조', exact: true }).click()
  const row = page.getByRole('button', { name: 'Blender 장면 가져오기(.blend)' })
  if (!(await row.isVisible())) await page.getByText('외부 프로그램 연결 · Max / TouchDesigner / Blender').click()
  await row.click()
  await page.getByRole('button', { name: '결과', exact: true }).click()
  await expect(stage(page)).toHaveAttribute('data-blend-state', 'ready')
}

test('VIEW3D-01 큰 화면: 실시간 WebGL → 끌어서 돌기·밀기·휠 → 고르기 → G 옮기기(축 묶기) → 평가 메시가 달라짐 → 실행 취소 → 화살 끌기', async ({ page }) => {
  test.setTimeout(120_000)
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message))
  await open(page)
  const vp = page.getByTestId('blend-viewport')
  await expect(vp).toHaveAttribute('data-blend-gl', 'webgl2') // 진짜 WebGL2로 그림(예전 Canvas 2D 아님)
  await expect(stage(page)).toHaveAttribute('data-blend-view', 'free')
  const box = (await vp.boundingBox())!, cx = box.x + box.width / 2, cy = box.y + box.height / 2
  // 1) 그림이 실제로 그려짐(바탕만이 아님) · 끌면 시점이 돌고 그림이 달라짐
  const shot0 = await vp.screenshot()
  const orbit0 = (await vp.getAttribute('data-blend-orbit'))!
  await page.mouse.move(cx + 200, cy - 150); await page.mouse.down(); await page.mouse.move(cx + 320, cy - 90, { steps: 6 }); await page.mouse.up()
  const orbit1 = (await vp.getAttribute('data-blend-orbit'))!
  expect(orbit1).not.toBe(orbit0)
  expect(Number(orbit1.split(',')[0])).toBeGreaterThan(Number(orbit0.split(',')[0])) // 오른쪽으로 끌면 옆 각이 늘어남
  expect(Buffer.compare(await vp.screenshot(), shot0)).not.toBe(0)
  await page.screenshot({ path: 'test-results/view3d-orbit.png' })
  // 휠 = 다가가기(거리 줄어듦) · Shift+끌기 = 밀기(각도 그대로)
  await page.mouse.move(cx, cy); await page.mouse.wheel(0, -300)
  await expect.poll(async () => Number((await vp.getAttribute('data-blend-orbit'))!.split(',')[2])).toBeLessThan(Number(orbit1.split(',')[2]))
  const before = (await vp.getAttribute('data-blend-orbit'))!
  await page.keyboard.down('Shift'); await page.mouse.move(cx + 200, cy - 150); await page.mouse.down(); await page.mouse.move(cx + 240, cy - 120, { steps: 4 }); await page.mouse.up(); await page.keyboard.up('Shift')
  expect(await vp.getAttribute('data-blend-orbit')).toBe(before) // 밀기는 각·거리를 안 바꿈(과녁만)
  await stage(page).getByRole('button', { name: '전체 보기' }).click()
  await expect(vp).toHaveAttribute('data-blend-orbit', orbit0)
  // 2) 눌러 고르기(끌지 않음) → 화살 세 개
  await page.mouse.click(cx, cy)
  await expect(stage(page)).toHaveAttribute('data-blend-chosen', 'Tree')
  await expect(page.getByTestId('blend-gizmo-x')).toBeVisible(); await expect(page.getByTestId('blend-gizmo-z')).toBeVisible()
  // 3) G → Z(축 묶기) → 마우스를 위로 → Enter: 사이드카에 set-transform(위치 z만) · 평가 메시가 달라짐
  const h0 = await hash(page), seq0 = (await stage(page).getAttribute('data-blend-eval'))!
  await vp.focus(); await page.mouse.move(cx, cy)
  await page.keyboard.press('g')
  await expect(vp).toHaveAttribute('data-blend-transform', /^G · /)
  await page.keyboard.press('z')
  await page.mouse.move(cx, cy - 120, { steps: 5 })
  await expect(vp).toHaveAttribute('data-blend-transform', /^G Z · 0\.000, 0\.000, \d/)
  await expect(page.getByTestId('blend-note')).toContainText('G Z') // 띠에 숫자
  await expect(stage(page)).toHaveAttribute('data-blend-picture', 'mesh') // 고치는 동안은 실시간 화면(큰 그림이 덮지 않음)
  await page.screenshot({ path: 'test-results/view3d-move.png' })
  await page.keyboard.press('Enter')
  await expect(stage(page)).not.toHaveAttribute('data-blend-eval', seq0)
  await expect(stage(page)).not.toHaveAttribute('data-blend-mesh-hash', h0)
  const sent = await edits(page)
  expect(sent).toHaveLength(1)
  expect(sent[0]).toMatchObject({ op: 'set-transform', object: 'Tree', what: 'location' })
  expect(sent[0]!.value![0]).toBe(0); expect(sent[0]!.value![1]).toBe(0); expect(sent[0]!.value![2]).toBeGreaterThan(0.1)
  // 4) 실행 취소 한 번 = 처음 메시(되돌리는 값이 사이드카로)
  await page.keyboard.press('Control+z')
  await expect(stage(page)).toHaveAttribute('data-blend-mesh-hash', h0)
  expect((await edits(page)).at(-1)).toMatchObject({ what: 'location', value: [0, 0, 0] })
  // 5) Esc = 취소(아무것도 안 보냄) · R·S도 같은 길
  await vp.focus(); await page.mouse.move(cx + 60, cy)
  await page.keyboard.press('s'); await page.mouse.move(cx + 160, cy, { steps: 3 })
  await expect(vp).toHaveAttribute('data-blend-transform', /^S · ×/)
  await page.keyboard.press('Escape')
  await expect(vp).toHaveAttribute('data-blend-transform', '')
  expect(await edits(page)).toHaveLength(2)
  await page.mouse.move(cx + 150, cy, { steps: 2 }) // Esc 뒤에도 마우스가 올라와 있으면 글쇠를 다시 받음
  await page.keyboard.press('r'); await page.keyboard.press('z'); await page.mouse.move(cx, cy + 80, { steps: 4 }); await page.keyboard.press('Enter')
  await expect.poll(async () => (await edits(page)).at(-1)).toMatchObject({ what: 'rotation' })
  expect(Math.abs((await edits(page)).at(-1)!.value![2]!)).toBeGreaterThan(0.2)
  await page.keyboard.press('Control+z')
  await expect(stage(page)).toHaveAttribute('data-blend-mesh-hash', h0)
  // 6) 마우스만: X 화살을 끌어 옮기기 → 놓으면 확정
  const tip = (await page.getByTestId('blend-gizmo-x').getAttribute('data-tip'))!.split(',').map(Number)
  const n0 = (await edits(page)).length
  await page.mouse.move(box.x + tip[0]!, box.y + tip[1]!); await page.mouse.down(); await page.mouse.move(box.x + tip[0]! + 90, box.y + tip[1]! + 30, { steps: 5 }); await page.mouse.up()
  await expect.poll(async () => (await edits(page)).length).toBe(n0 + 1)
  const last = (await edits(page)).at(-1)!
  expect(last.what).toBe('location'); expect(Math.abs(last.value![0]!)).toBeGreaterThan(0.05); expect(last.value![1]).toBe(0); expect(last.value![2]).toBe(0)
  await expect(stage(page)).not.toHaveAttribute('data-blend-mesh-hash', h0)
  await page.keyboard.press('Control+z')
  await expect(stage(page)).toHaveAttribute('data-blend-mesh-hash', h0)
  expect(errors).toEqual([])
})

test('VIEW3D-01 작은 칸: 무엇인지 이름이 있고, 같은 3D 화면에서 둘러보고 고르고 옮긴다 · 자유 시점 그림은 지금 시점으로 요청', async ({ page }) => {
  test.setTimeout(120_000)
  await open(page)
  // 큰 화면: 시점이 멈추면 내장 Blender 그림을 **지금 자유 시점**(view 행렬)으로 요청 → 덮음 · 끌면 다시 실시간 화면
  await expect(stage(page)).toHaveAttribute('data-blend-picture', 'render', { timeout: 15_000 })
  const req = await page.evaluate(() => (globalThis as unknown as { __fakeBlend: { log: { type: string; view?: { matrix: number[]; fov: number } }[] } }).__fakeBlend.log.filter((r) => r.type === 'render').at(-1))
  expect(req!.view!.matrix).toHaveLength(16); expect(req!.view!.fov).toBeGreaterThan(0.3)
  const big = page.getByTestId('blend-viewport'), bb = (await big.boundingBox())!
  await page.mouse.move(bb.x + 200, bb.y + 300); await page.mouse.down(); await page.mouse.move(bb.x + 260, bb.y + 330, { steps: 4 })
  await expect(stage(page)).toHaveAttribute('data-blend-picture', 'mesh') // 움직이는 동안은 실시간 화면
  await page.mouse.up()
  await expect(stage(page)).toHaveAttribute('data-blend-picture', 'render', { timeout: 15_000 }) // 멈추면 새 시점으로 다시
  const renders = await page.evaluate(() => (globalThis as unknown as { __fakeBlend: { log: { type: string; view?: { matrix: number[] } }[] } }).__fakeBlend.log.filter((r) => r.type === 'render').map((r) => r.view!.matrix.join(',')))
  expect(new Set(renders).size).toBe(2)
  // 작은 칸
  await stage(page).getByRole('button', { name: '작게' }).click()
  await expect(stage(page)).not.toHaveClass(/\bbig\b/)
  await expect(stage(page).locator('header strong')).toContainText('내장 Blender 장면(작게)')
  await expect(stage(page).getByRole('button', { name: '크게' })).toBeVisible()
  const vp = page.getByTestId('blend-viewport')
  await expect(vp).toHaveAttribute('data-blend-gl', 'webgl2')
  const box = (await vp.boundingBox())!, cx = box.x + box.width / 2, cy = box.y + box.height / 2
  expect(box.width).toBeLessThan(400); expect(box.height).toBeGreaterThan(150)
  const o0 = (await vp.getAttribute('data-blend-orbit'))!
  await page.mouse.move(cx - 120, cy - 80); await page.mouse.down(); await page.mouse.move(cx - 60, cy - 60, { steps: 4 }); await page.mouse.up()
  expect(await vp.getAttribute('data-blend-orbit')).not.toBe(o0)
  await stage(page).getByRole('button', { name: '전체 보기' }).click()
  const b2 = (await vp.boundingBox())!, mx = b2.x + b2.width / 2, my = b2.y + b2.height / 2 // 아래 도구 줄이 바뀌면 칸 자리가 달라짐
  await page.mouse.click(mx, my)
  await expect(stage(page)).toHaveAttribute('data-blend-chosen', 'Tree')
  const b3 = (await vp.boundingBox())!, gx = b3.x + b3.width / 2, gy = b3.y + b3.height / 2
  const h0 = (await stage(page).getAttribute('data-blend-mesh-hash'))!
  await page.mouse.move(gx, gy) // 마우스가 올라와 있으면 글쇠가 이 화면으로(Blender처럼)
  await page.keyboard.press('g'); await page.keyboard.press('x'); await page.mouse.move(gx + 50, gy + 10, { steps: 3 }); await page.mouse.click(gx + 50, gy + 10) // 왼쪽 누르기 = 확정
  await expect(stage(page)).not.toHaveAttribute('data-blend-mesh-hash', h0)
  await page.screenshot({ path: 'test-results/view3d-small.png' })
  await page.keyboard.press('Control+z')
  await expect(stage(page)).toHaveAttribute('data-blend-mesh-hash', h0)
})
