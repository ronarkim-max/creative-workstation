import { test, expect } from './fixtures.ts'

test('공유 경계는 이웃을 줄이고 앱 밖으로 나가지 않으며 취소·복원된다', async ({ page }) => {
  await page.goto('/?start=example'); await page.getByRole('button', { name: '구조', exact: true }).click()
  const outline = page.locator('[data-slot="outline"]'), audio = page.locator('.workspace-canvas')
  const beforeP = (await outline.boundingBox())!, beforeA = (await audio.boundingBox())!
  const edge = page.getByRole('button', { name: '작품 목록 칸 오른쪽 크기 조절', exact: true })
  await edge.press('ArrowRight')
  const p = (await outline.boundingBox())!, a = (await audio.boundingBox())!
  expect(p.width).toBeGreaterThan(beforeP.width); expect(a.width).toBeLessThan(beforeA.width)
  expect(p.width + a.width).toBeCloseTo(beforeP.width + beforeA.width, 0)
  expect(a.x - (p.x + p.width)).toBeCloseTo(1, 0) // UX-R5-02(사용자 11-20 "딱 맞춰지게"): 칸 사이 = 1px 선(예전 4px 틈)
  const bottom = page.locator('.workspace-bottom'), beforeBottom = (await bottom.boundingBox())!.height
  await page.getByRole('button', { name: '작품 목록 칸 아래 크기 조절', exact: true }).press('ArrowDown')
  expect((await bottom.boundingBox())!.height).toBeLessThan(beforeBottom)
  const size = (await outline.boundingBox())!, box = (await edge.boundingBox())!
  await page.mouse.move(box.x+2,box.y+20); await page.mouse.down(); await page.mouse.move(box.x+80,box.y+20,{steps:4}); await page.keyboard.press('Escape'); await page.mouse.up()
  expect((await outline.boundingBox())!.width).toBeCloseTo(size.width, 0)
  await page.reload(); expect((await outline.boundingBox())!.width).toBeCloseTo(size.width, 0)
  await expect(page.getByRole('button',{name:'실행 취소',exact:true})).toBeDisabled()
  await expect.poll(() => page.evaluate('document.documentElement.scrollWidth<=innerWidth && document.documentElement.scrollHeight<=innerHeight && document.querySelector(".workstation").scrollHeight<=innerHeight+1')).toBe(true)
  await page.screenshot({path:'test-results/fit-desktop.png'})
  for (let i=0;i<35;i++) await edge.press('ArrowRight')
  expect((await audio.boundingBox())!.width).toBeGreaterThan(40)
  await expect.poll(() => page.evaluate('document.querySelector(".workstation").scrollWidth<=innerWidth && document.querySelector(".workstation").scrollHeight<=innerHeight+1')).toBe(true)
})

test('드래그 중 패널이 포인터를 따르고 고정 라벨은 선택되지 않는다', async ({page}) => {
  await page.goto('/?start=example'); await page.getByRole('button', { name: '구조', exact: true }).click()
  const panel=page.locator('[data-panel-id="outline"]'), title=page.getByRole('button',{name:'작품 목록',exact:true})
  const before=(await panel.boundingBox())!, handle=(await title.boundingBox())!
  await page.mouse.move(handle.x+15,handle.y+12); await page.mouse.down(); await page.mouse.move(handle.x+75,handle.y+62,{steps:5})
  await expect(panel).toHaveClass(/dragging/)
  const during=(await panel.boundingBox())!; expect(during.x-before.x).toBeCloseTo(60,0);expect(during.y-before.y).toBeCloseTo(50,0)
  await page.screenshot({path:'test-results/fit-drag.png'})
  await page.keyboard.press('Escape');await page.mouse.up();await expect(panel).not.toHaveClass(/dragging/)
  expect((await panel.boundingBox())!.x).toBeCloseTo(before.x,0)
  await expect(page.getByRole('heading',{name:'Renat Table'})).toHaveCSS('user-select','none')
  await expect(page.getByLabel('AI에게 요청할 변경')).toHaveCSS('user-select','text')
  await page.getByLabel('AI에게 요청할 변경').fill('편집 가능'); await page.getByLabel('AI에게 요청할 변경').press('Control+a');await page.getByLabel('AI에게 요청할 변경').press('Backspace');await expect(page.getByLabel('AI에게 요청할 변경')).toHaveValue('')
  await expect(page.getByLabel('매뉴얼',{exact:true})).toBeVisible()
  await page.getByRole('button',{name:'작품 목록 패널 분리'}).click()
  await expect(panel.locator('.resize-edge')).toHaveCount(8)
  // UX-R5-02: 칸이 틈 없이 붙으면서 떼어 낸 패널이 화면 왼쪽 끝(여백 8px)에서 시작 — 왼쪽 경계를 늘릴 자리를 먼저 만든다(제목을 끌어 오른쪽으로)
  { const t = (await title.boundingBox())!; await page.mouse.move(t.x + 15, t.y + 12); await page.mouse.down(); await page.mouse.move(t.x + 75, t.y + 12, { steps: 4 }); await page.mouse.up() }
  const floating=(await panel.boundingBox())!
  expect(floating.x, '왼쪽 경계를 늘릴 자리').toBeGreaterThan(20)
  await panel.locator('[data-edge="nw"]').press('ArrowLeft')
  const resized=(await panel.boundingBox())!
  expect(resized.width).toBeGreaterThan(floating.width)
  expect(resized.x+resized.width).toBeCloseTo(floating.x+floating.width,0)
})
