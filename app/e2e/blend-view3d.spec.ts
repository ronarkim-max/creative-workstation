/**
 * VIEW3D-01(사용자 2026-11-21 15:26 "그 공간을 내가 자유자재로 이동하면서 볼 수 있잖아 … 진짜 그 공간에서 내가 직접 수정하고 왔다 갔다 … 오른쪽 아래 작게 뜨잖아
 * … 이거 수정할 때도 진짜 블렌더 안에서 수정하는 것처럼"): 실시간 3D 화면(WebGL) → 끌어서 돌면 그림이 달라짐 → 물체 고르기 → G로 옮기기 → 평가 메시가 달라짐 → 실행 취소 →
 * 화살(마우스만)로 옮기기 → 작은 칸에서도 같은 조작.
 * 등급: e2e(진짜 Chromium · 진짜 WebGL(소프트웨어) · 진짜 앱 명령·Undo) + **가짜 사이드카**(진짜 Blender 아님 — 진짜는 integrations/tests/test_blender_view3d.py).
 */
import { expect, type Page } from '@playwright/test'
import { test } from './fixtures.ts'
import { installFakeBlend } from '../src/test/fake-blend-sidecar.ts'
import { moveAndSeen, moveAndDrawn, valueAt } from './input-sync.ts'

const stage = (page: Page) => page.locator('section.blend-stage')
const hash = async (page: Page) => (await stage(page).getAttribute('data-blend-mesh-hash'))!
const edits = (page: Page) => page.evaluate(() => (globalThis as unknown as { __fakeBlend: { log: { type: string; edits?: { op: string; object?: string; what?: string; value?: number[] }[] }[] } }).__fakeBlend.log.filter((r) => r.type === 'edit').flatMap((r) => r.edits ?? []).filter((e) => e.op === 'set-transform'))

async function open(page: Page, opts: { two?: boolean; rtScene?: boolean } = {}) {
  await page.addInitScript(installFakeBlend, opts)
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
  await vp.focus()
  const TR = 'data-blend-transform'
  const esc = async () => { await page.keyboard.press('Escape'); await expect(vp).toHaveAttribute(TR, '') } // 취소 = 아무것도 안 보냄
  const beginG = async () => { await page.keyboard.press('g'); await expect(vp).toHaveAttribute(TR, /^G · /); await page.keyboard.press('z'); await expect(vp).toHaveAttribute(TR, /^G Z · /) }
  // FX-15 3차: 마지막 자리(cx, cy−120)의 값을 먼저 이동 하나로 잼 → 진짜 조작(5걸음)에서 그 값이 그려진 뒤 Enter(바쁠 때 앞 걸음 자리로 확정되던 흔들림)
  const wantG = await valueAt(page, vp, TR, { x: cx, y: cy }, beginG, cx, cy - 120, esc)
  expect(wantG).toMatch(/^G Z · /)
  await moveAndSeen(page, cx, cy); await beginG()
  await moveAndDrawn(page, vp, TR, cx, cy - 120, wantG, { steps: 5 })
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
  await moveAndSeen(page, cx + 150, cy, { steps: 2 }) // Esc 뒤에도 마우스가 올라와 있으면 글쇠를 다시 받음 · R의 시작점(이 이동이 앱에 닿은 뒤 글쇠)
  // FX-15(SURVEY_D_H H-D4): 부하 때 0.193667로 실패 = 4걸음 중 3걸음째 자리(cx+37.5, cy+60)에서 Enter가 처리된 값과 정확히 같음(직접 그 자리에서 확정해 확인).
  // 판정(> 0.2)은 그대로 — 글쇠마다 앱이 그 상태를 그린 것을 본 뒤 다음 입력.
  const beginR = async () => { await page.keyboard.press('r'); await expect(vp).toHaveAttribute(TR, /^R · /); await page.keyboard.press('z'); await expect(vp).toHaveAttribute(TR, /^R Z · /) }
  const wantR = await valueAt(page, vp, TR, { x: cx + 150, y: cy }, beginR, cx, cy + 80, esc) // 마지막 자리의 값(이동 하나) — 판정(> 0.2)은 그대로
  expect(wantR).toMatch(/^R Z · /)
  expect(await edits(page)).toHaveLength(2) // 잴 때의 취소는 아무것도 안 보냄
  await moveAndSeen(page, cx + 150, cy, { steps: 2 }); await beginR()
  await moveAndDrawn(page, vp, TR, cx, cy + 80, wantR, { steps: 4 })
  await page.keyboard.press('Enter')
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

/** 한 번의 사이드카 편집 요청마다 보낸 set-transform들(작품 명령 하나 = 요청 하나) */
const requests = (page: Page) => page.evaluate(() => (globalThis as unknown as { __fakeBlend: { log: { type: string; edits?: { op: string; object?: string; what?: string; value?: number[] }[] }[] } }).__fakeBlend.log.filter((r) => r.type === 'edit').map((r) => (r.edits ?? []).filter((e) => e.op === 'set-transform')).filter((r) => r.length))
const pt = async (page: Page, id: string, attr: string) => { const box = (await page.getByTestId('blend-viewport').boundingBox())!, v = (await page.getByTestId(id).getAttribute(attr))!.split(',').map(Number); return { x: box.x + v[0]!, y: box.y + v[1]! } }

test('VIEW3D-04 손잡이: 돌리기 고리 · 크기 상자 · 전체 크기 고리를 끌면 미리보기 → 놓으면 확정(실행 취소 한 번) · 끄는 중 Esc = 취소 · 고치는 중에도 머리글 제목이 안 잘림', async ({ page }) => {
  test.setTimeout(120_000)
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message))
  await open(page)
  const vp = page.getByTestId('blend-viewport'), box = (await vp.boundingBox())!, cx = box.x + box.width / 2, cy = box.y + box.height / 2
  await page.mouse.click(cx, cy)
  await expect(stage(page)).toHaveAttribute('data-blend-chosen', 'Tree')
  const h0 = await hash(page)
  // 처음 = 옮기기 화살만(예전 그대로) → '돌리기' = 고리 셋
  await expect(page.getByTestId('blend-gizmo-x')).toBeVisible(); await expect(page.getByTestId('blend-ring-z')).toHaveCount(0)
  await page.getByTestId('blend-tool-rotate').click()
  await expect(vp).toHaveAttribute('data-blend-tool', 'rotate')
  await expect(page.getByTestId('blend-ring-x')).toBeVisible(); await expect(page.getByTestId('blend-ring-z')).toBeVisible(); await expect(page.getByTestId('blend-gizmo-x')).toHaveCount(0)
  // Z 고리를 잡아 끎 → 끄는 동안 숫자(R Z · 각) · 제목은 안 잘림 → 놓으면 회전 z만
  const rz = await pt(page, 'blend-ring-z', 'data-at')
  await page.mouse.move(rz.x, rz.y); await page.mouse.down(); await page.mouse.move(rz.x + 50, rz.y + 6, { steps: 5 })
  await expect(vp).toHaveAttribute('data-blend-transform', /^R Z · -?\d/)
  await expect(page.getByTestId('blend-note')).toContainText('R Z')
  const title = stage(page).locator('header strong')
  expect(await title.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true) // 제목이 다 보임(말줄임 없음)
  await expect(title).toContainText('tree.blend')
  await page.screenshot({ path: 'test-results/view3d4-rotate-ring.png' })
  await page.mouse.up()
  await expect.poll(async () => (await requests(page)).length).toBe(1)
  let last = (await requests(page)).at(-1)!
  expect(last).toHaveLength(1); expect(last[0]).toMatchObject({ object: 'Tree', what: 'rotation' })
  expect(last[0]!.value![0]).toBe(0); expect(last[0]!.value![1]).toBe(0); expect(Math.abs(last[0]!.value![2]!)).toBeGreaterThan(0.1)
  await expect(stage(page)).not.toHaveAttribute('data-blend-mesh-hash', h0)
  await page.keyboard.press('Control+z')
  await expect(stage(page)).toHaveAttribute('data-blend-mesh-hash', h0)
  // 끄는 중 Esc = 취소(아무것도 안 보냄)
  const n1 = (await requests(page)).length
  const rz2 = await pt(page, 'blend-ring-z', 'data-at')
  await page.mouse.move(rz2.x, rz2.y); await page.mouse.down(); await page.mouse.move(rz2.x + 40, rz2.y, { steps: 3 }); await page.keyboard.press('Escape'); await page.mouse.up()
  await expect(vp).toHaveAttribute('data-blend-transform', '')
  expect((await requests(page)).length).toBe(n1)
  // '크기' = 축 상자 셋 + 흰 고리: X 상자를 바깥으로 → 크기 x만 커짐
  await page.getByTestId('blend-tool-scale').click()
  const sx = await pt(page, 'blend-scale-x', 'data-tip'), o = await page.locator('svg.blend-gizmo > circle').last().evaluate((c) => ({ x: Number(c.getAttribute('cx')), y: Number(c.getAttribute('cy')) }))
  const ux = sx.x - (box.x + o.x), uy = sx.y - (box.y + o.y)
  await page.mouse.move(sx.x, sx.y); await page.mouse.down(); await page.mouse.move(sx.x + ux * 0.5, sx.y + uy * 0.5, { steps: 5 })
  await expect(vp).toHaveAttribute('data-blend-transform', /^S X · ×1\.[45]/)
  await page.screenshot({ path: 'test-results/view3d4-scale-box.png' })
  await page.mouse.up()
  await expect.poll(async () => (await requests(page)).length).toBe(n1 + 1)
  last = (await requests(page)).at(-1)!
  expect(last[0]).toMatchObject({ object: 'Tree', what: 'scale' }); expect(last[0]!.value![0]).toBeGreaterThan(1.4); expect(last[0]!.value![1]).toBe(1); expect(last[0]!.value![2]).toBe(1)
  await page.keyboard.press('Control+z')
  await expect(stage(page)).toHaveAttribute('data-blend-mesh-hash', h0)
  // 흰 고리 = 전체 크기(안쪽으로 끌면 작아짐)
  const sa = await pt(page, 'blend-scale-all', 'data-at')
  await page.mouse.move(sa.x, sa.y); await page.mouse.down(); await page.mouse.move(sa.x - 45, sa.y, { steps: 4 }); await page.mouse.up()
  await expect.poll(async () => (await requests(page)).length).toBe(n1 + 3) // 실행 취소(되돌리는 값) 1 + 새 크기 1
  last = (await requests(page)).at(-1)!
  expect(last[0]!.what).toBe('scale'); expect(last[0]!.value![0]).toBeLessThan(0.9); expect(last[0]!.value![0]).toBe(last[0]!.value![1]); expect(last[0]!.value![1]).toBe(last[0]!.value![2])
  await page.keyboard.press('Control+z')
  await expect(stage(page)).toHaveAttribute('data-blend-mesh-hash', h0)
  // '모두' = 화살 + 고리 + 상자 한꺼번에
  await page.getByTestId('blend-tool-all').click()
  await expect(page.getByTestId('blend-gizmo-z')).toBeVisible(); await expect(page.getByTestId('blend-ring-y')).toBeVisible(); await expect(page.getByTestId('blend-scale-z')).toBeVisible()
  await page.screenshot({ path: 'test-results/view3d4-all.png' })
  expect(errors).toEqual([])
})

test('VIEW3D-04 여러 물체: Shift+누르기로 더 고르고 · A 모두 · Alt+A 없음 → G·돌리기 고리가 고른 것 모두에(중심 둘레) = 사이드카 요청 하나 · 실행 취소 한 번에 모두 돌아옴', async ({ page }) => {
  test.setTimeout(120_000)
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message))
  await open(page, { two: true })
  const vp = page.getByTestId('blend-viewport'), box = (await vp.boundingBox())!
  const h0 = await hash(page)
  // Rock의 화면 자리: 단추로 골라 손잡이 중심(= 원점)을 읽음 → 그 조금 위가 몸통
  await stage(page).getByRole('button', { name: 'Rock', exact: true }).click()
  await expect(stage(page)).toHaveAttribute('data-blend-picked', 'Rock')
  const ro = await page.locator('svg.blend-gizmo > circle').last().evaluate((c) => ({ x: Number(c.getAttribute('cx')), y: Number(c.getAttribute('cy')) }))
  await stage(page).getByRole('button', { name: 'Tree', exact: true }).click()
  const to = await page.locator('svg.blend-gizmo > circle').last().evaluate((c) => ({ x: Number(c.getAttribute('cx')), y: Number(c.getAttribute('cy')) }))
  await expect(stage(page)).toHaveAttribute('data-blend-picked', 'Tree')
  // 화면에서 Shift+누르기 = 더 고르기(새로 고른 것이 앞) · 다시 Shift+누르기 = 빼기
  await page.keyboard.down('Shift'); await page.mouse.click(box.x + ro.x, box.y + ro.y - 12); await page.keyboard.up('Shift')
  await expect(stage(page)).toHaveAttribute('data-blend-picked', 'Rock,Tree')
  await expect(stage(page).locator('.blend-stage-chosen')).toContainText('외 1개')
  await page.keyboard.down('Shift'); await page.mouse.click(box.x + ro.x, box.y + ro.y - 12); await page.keyboard.up('Shift')
  await expect(stage(page)).toHaveAttribute('data-blend-picked', 'Tree')
  // A = 모두 · Alt+A = 없음
  const gx = box.x + box.width / 2 - 300, gy = box.y + box.height / 2 + 120 // 그림 위 빈 곳(겹친 띠 없음)
  await vp.focus(); await page.mouse.move(gx, gy, { steps: 2 })
  await page.keyboard.press('a')
  await expect(stage(page)).toHaveAttribute('data-blend-picked', 'Tree,Rock')
  await page.keyboard.press('Alt+a')
  await expect(stage(page)).toHaveAttribute('data-blend-picked', '')
  await page.keyboard.press('a')
  await expect(stage(page)).toHaveAttribute('data-blend-picked', 'Tree,Rock')
  // 손잡이는 두 원점의 가운데
  const mid = await page.locator('svg.blend-gizmo > circle').last().evaluate((c) => ({ x: Number(c.getAttribute('cx')), y: Number(c.getAttribute('cy')) }))
  expect(Math.abs(mid.x - (ro.x + to.x) / 2)).toBeLessThan(12); expect(Math.abs(mid.y - (ro.y + to.y) / 2)).toBeLessThan(12)
  await page.screenshot({ path: 'test-results/view3d4-multi.png' })
  // G Z: 둘 다 같은 만큼 위로 — 사이드카 요청 하나에 둘
  await page.keyboard.press('g'); await page.keyboard.press('z'); await page.mouse.move(gx, gy - 120, { steps: 5 })
  await expect(page.getByTestId('blend-note')).toContainText('2개 함께')
  await page.keyboard.press('Enter')
  await expect.poll(async () => (await requests(page)).length).toBe(1)
  const mv = (await requests(page))[0]!
  expect(mv.map((e) => `${e.object}:${e.what}`).sort()).toEqual(['Rock:location', 'Tree:location'])
  const dz = mv.find((e) => e.object === 'Tree')!.value![2]!
  expect(dz).toBeGreaterThan(0.1); expect(mv.find((e) => e.object === 'Rock')!.value).toEqual([3, 0, dz])
  await expect(stage(page)).not.toHaveAttribute('data-blend-mesh-hash', h0)
  // 실행 취소 한 번 = 둘 다 처음 자리
  await page.keyboard.press('Control+z')
  await expect(stage(page)).toHaveAttribute('data-blend-mesh-hash', h0)
  const back = (await requests(page)).at(-1)!
  expect(back.map((e) => `${e.object}:${e.value!.join(',')}`).sort()).toEqual(['Rock:3,0,0', 'Tree:0,0,0'])
  // 돌리기 고리 Z: 둘이 중심 둘레로 — 물체마다 회전 + 위치(요청 하나에 넷)
  await page.getByTestId('blend-tool-rotate').click()
  const rz = await pt(page, 'blend-ring-z', 'data-at'), n = (await requests(page)).length
  await page.mouse.move(rz.x, rz.y); await page.mouse.down(); await page.mouse.move(rz.x + 60, rz.y + 8, { steps: 5 }); await page.mouse.up()
  await expect.poll(async () => (await requests(page)).length).toBe(n + 1)
  const rot = (await requests(page)).at(-1)!
  expect(rot.map((e) => `${e.object}:${e.what}`).sort()).toEqual(['Rock:location', 'Rock:rotation', 'Tree:location', 'Tree:rotation'])
  const a = rot.find((e) => e.object === 'Tree' && e.what === 'rotation')!.value![2]!, tl = rot.find((e) => e.object === 'Tree' && e.what === 'location')!.value!, rl = rot.find((e) => e.object === 'Rock' && e.what === 'location')!.value!
  expect(rot.find((e) => e.object === 'Rock' && e.what === 'rotation')!.value![2]).toBeCloseTo(a, 5)
  // 중심(1.5,0,0)에서 거리 1.5 그대로 · 서로 맞은편
  expect(Math.hypot(tl[0]! - 1.5, tl[1]!)).toBeCloseTo(1.5, 4); expect(Math.hypot(rl[0]! - 1.5, rl[1]!)).toBeCloseTo(1.5, 4)
  expect(tl[0]! + rl[0]!).toBeCloseTo(3, 4); expect(tl[1]! + rl[1]!).toBeCloseTo(0, 4)
  await page.screenshot({ path: 'test-results/view3d4-multi-rotated.png' })
  await page.keyboard.press('Control+z')
  await expect(stage(page)).toHaveAttribute('data-blend-mesh-hash', h0)
  expect(errors).toEqual([])
})

test('GIZMO-CAM-01 장면 카메라 시점에서는 손잡이가 없음(자유 시점 기준 손잡이가 고르기 누름을 가로채지 않음) · 자유 시점으로 나오면 다시 보임', async ({ page }) => {
  test.setTimeout(120_000)
  await page.addInitScript(installFakeBlend, { camera: true })
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '구조', exact: true }).click()
  const row = page.getByRole('button', { name: 'Blender 장면 가져오기(.blend)' })
  if (!(await row.isVisible())) await page.getByText('외부 프로그램 연결 · Max / TouchDesigner / Blender').click()
  await row.click()
  await page.getByRole('button', { name: '결과', exact: true }).click()
  await expect(stage(page)).toHaveAttribute('data-blend-state', 'ready')
  const vp = page.getByTestId('blend-viewport')
  await stage(page).getByRole('listbox', { name: '뷰포트 시점' }).selectOption('Cam.Front')
  await expect(stage(page)).toHaveAttribute('data-blend-view', 'Cam.Front')
  const box = (await vp.boundingBox())!
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2) // 카메라 시점에서 눌러 고르기
  await expect(stage(page)).toHaveAttribute('data-blend-chosen', 'Tree')
  await expect(page.getByTestId('blend-gizmo-x')).toHaveCount(0)
  await expect(page.locator('svg.blend-gizmo')).toHaveCount(0)
  // 끌어서 자유 시점으로 나오면 손잡이가 다시
  const b2 = (await vp.boundingBox())!
  await page.mouse.move(b2.x + 40, b2.y + 40); await page.mouse.down(); await page.mouse.move(b2.x + 120, b2.y + 70, { steps: 5 }); await page.mouse.up()
  await expect(stage(page)).toHaveAttribute('data-blend-view', 'free')
  await expect(page.getByTestId('blend-gizmo-x')).toBeVisible()
})

test('RT-VIEW-01 RT2: 평가 답에 장면 빛이 오면 같은 뷰포트가 장면 빛 실시간 렌더(머리글 "실시간(근사)" · data-rt 수) · 없으면 스튜디오 빛', async ({ page }) => {
  test.setTimeout(120_000)
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message))
  await open(page, { rtScene: true })
  const vp = page.getByTestId('blend-viewport')
  await expect(vp).toHaveAttribute('data-blend-gl', 'webgl2')
  await expect(stage(page)).toHaveAttribute('data-blend-rt', 'on')
  await expect(page.getByTestId('blend-picture-kind')).toContainText('실시간(근사)')
  await expect(vp).toHaveAttribute('data-rt', 'on', { timeout: 30_000 }) // 일꾼(또는 화면 스레드) 렌더러가 장면 빛으로 그렸음
  await expect.poll(async () => Number(await vp.getAttribute('data-rt-frames')), { timeout: 30_000 }).toBeGreaterThan(0)
  expect(Number(await vp.getAttribute('data-rt-lights'))).toBe(2)
  expect(await vp.getAttribute('data-rt-tier')).toMatch(/^(high|mid|low)$/)
  await page.waitForTimeout(2500)
  await vp.screenshot({ path: `${process.env.CW_RT_SHOTS ?? 'test-results'}/app-rt-fake.png` })
  console.log('RT2 app', JSON.stringify(await vp.evaluate((e) => Object.fromEntries([...e.attributes].filter((a) => a.name.startsWith('data-')).map((a) => [a.name, a.value])))))
  expect(errors).toEqual([])
})

test('RT-Q4 시점 목록: 장면이 준비되면 바로 카메라 항목이 접근성 트리에 늘 있음(펼치지 않아도) · 이름 = 보이는 글 · 이름으로 골라짐(agent-desktop select 길)', async ({ page }) => {
  test.setTimeout(120_000)
  await page.addInitScript(installFakeBlend, { camera: true })
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '구조', exact: true }).click()
  const row = page.getByRole('button', { name: 'Blender 장면 가져오기(.blend)' })
  if (!(await row.isVisible())) await page.getByText('외부 프로그램 연결 · Max / TouchDesigner / Blender').click()
  await row.click()
  await page.getByRole('button', { name: '결과', exact: true }).click()
  await expect(stage(page)).toHaveAttribute('data-blend-state', 'ready')
  // PC P38: 펼침 목록(combobox)은 Windows UIA에 닫힌 동안 항목을 안 내놓아 'No selection item matched' — 늘 펼친 목록(listbox)
  const pick = stage(page).getByRole('listbox', { name: '뷰포트 시점' })
  await expect(pick).toBeVisible()
  await expect(stage(page).getByRole('combobox', { name: '뷰포트 시점' })).toHaveCount(0)
  await expect(pick).toHaveAttribute('data-cameras', '1')
  const opt = pick.getByRole('option', { name: 'Cam.Front · 장면 카메라', exact: true })
  await expect(opt).toBeVisible() // 펼치지 않아도 보임 — 접근성 트리에 항목이 있음
  expect((await opt.textContent())?.trim()).toBe('Cam.Front · 장면 카메라') // 보이는 글 = 이름
  await expect(pick.getByRole('option', { name: '자유 시점(끌어서 둘러보기)', exact: true })).toBeVisible()
  // 접근성 트리(aria snapshot)에도 두 항목이 이름 그대로
  await expect(pick).toMatchAriaSnapshot(`- listbox "뷰포트 시점":\n  - option "자유 시점(끌어서 둘러보기)" [selected]\n  - option "Cam.Front · 장면 카메라"`)
  await opt.click() // 이름으로 찾은 항목을 고름
  await expect(stage(page)).toHaveAttribute('data-blend-view', 'Cam.Front')
  await expect(pick).toMatchAriaSnapshot(`- listbox "뷰포트 시점":\n  - option "자유 시점(끌어서 둘러보기)"\n  - option "Cam.Front · 장면 카메라" [selected]`)
  await page.screenshot({ path: 'test-results/rt-q4-viewpick.png' })
  await pick.selectOption('')
  await expect(stage(page)).toHaveAttribute('data-blend-view', 'free')
})

test('GIZMO-COMMIT-01 바쁜 화면(CPU 8배 느림)에서 G Z 이동하고 바로 Enter = 마지막 이동 자리 값으로 확정 · 사이드카에 그 값 · 실행 취소 한 칸', async ({ page }) => {
  test.setTimeout(150_000)
  await open(page)
  const vp = page.getByTestId('blend-viewport')
  const box = (await vp.boundingBox())!, cx = box.x + box.width / 2, cy = box.y + box.height / 2
  await page.mouse.click(cx, cy); await expect(stage(page)).toHaveAttribute('data-blend-chosen', 'Tree')
  const h0 = await hash(page)
  // 바른 값: 천천히(이동이 다 그려진 뒤) 같은 자리로 → 화면 글의 z → Esc(안 보냄)
  // (FX-15 3차 병합: 그 자리 값은 input-sync valueAt — 같은 시작 자리에서 G Z를 열고 그 자리로 이동 하나만 → 바뀐 값 → Esc)
  await vp.focus()
  const TR = 'data-blend-transform'
  const beginG = async () => { await page.keyboard.press('g'); await expect(vp).toHaveAttribute(TR, /^G · /); await page.keyboard.press('z'); await expect(vp).toHaveAttribute(TR, /^G Z · /) }
  const text = await valueAt(page, vp, TR, { x: cx, y: cy }, beginG, cx, cy - 140, async () => { await page.keyboard.press('Escape'); await expect(vp).toHaveAttribute(TR, '') })
  const want = Number(/^G Z · [-\d.]+, [-\d.]+, ([-\d.]+)/.exec(text)![1])
  expect(want).toBeGreaterThan(0.1)
  expect(await edits(page)).toHaveLength(0)
  // 바쁘게: CPU 8배 느림 · 같은 시작 자리에서 G Z → 같은 끝 자리로 여러 걸음 → 기다리지 않고 Enter
  await page.mouse.move(cx, cy); await moveAndSeen(page, cx, cy)
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 8 })
  try {
    await page.keyboard.press('g'); await page.keyboard.press('z')
    await page.mouse.move(cx, cy - 140, { steps: 6 })
    await page.keyboard.press('Enter')
    await expect.poll(async () => (await edits(page)).length, { timeout: 30_000 }).toBe(1)
  } finally { await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 }) }
  const e = (await edits(page))[0]!
  expect(e).toMatchObject({ op: 'set-transform', object: 'Tree', what: 'location' })
  expect(e.value![0]).toBe(0); expect(e.value![1]).toBe(0)
  expect(Math.abs(e.value![2]! - want), `확정 z ${e.value![2]} = 마지막 이동 자리 값 ${want}`).toBeLessThan(0.0015)
  await expect(stage(page)).not.toHaveAttribute('data-blend-mesh-hash', h0)
  // 실행 취소 한 칸 = 처음 메시 · 사이드카에 되돌리는 값(지금 값 = 0)
  await page.keyboard.press('Control+z')
  await expect(stage(page)).toHaveAttribute('data-blend-mesh-hash', h0)
  expect((await edits(page)).at(-1)).toMatchObject({ what: 'location', value: [0, 0, 0] })
  // 가장 바쁜 경우: 이동 여러 번과 Enter가 **한 일감 안에서** 옴(그 사이 한 번도 못 그림 — 메인 스레드가 막혔다 풀릴 때 쌓인 입력) — 옛 코드는 여기서 시작 자리 값(안 보냄)으로 확정
  await page.mouse.move(cx, cy); await moveAndSeen(page, cx, cy)
  await page.keyboard.press('g'); await page.keyboard.press('z'); await expect(vp).toHaveAttribute('data-blend-transform', /^G Z · /)
  const n = (await edits(page)).length
  await vp.evaluate((el, [x, y0, y1]) => {
    const W = globalThis as unknown as { PointerEvent: new (t: string, o: object) => object; KeyboardEvent: new (t: string, o: object) => object }
    const c = el as unknown as { dispatchEvent(e: object): void }
    for (let k = 1; k <= 6; k++) c.dispatchEvent(new W.PointerEvent('pointermove', { bubbles: true, clientX: x, clientY: y0 + (y1! - y0!) * k / 6, pointerId: 1, isPrimary: true }))
    c.dispatchEvent(new W.KeyboardEvent('keydown', { bubbles: true, key: 'Enter' }))
  }, [cx, cy, cy - 140])
  await expect.poll(async () => (await edits(page)).length, { timeout: 15_000, message: '한 일감 안 이동 + Enter도 확정을 보냄' }).toBe(n + 1)
  expect(Math.abs((await edits(page)).at(-1)!.value![2]! - want), '한 일감 안에서도 마지막 이동 자리 값').toBeLessThan(0.0015)
  await page.keyboard.press('Control+z')
  await expect(stage(page)).toHaveAttribute('data-blend-mesh-hash', h0)
})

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
