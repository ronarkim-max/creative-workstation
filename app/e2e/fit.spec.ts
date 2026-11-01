import { test, expect } from '@playwright/test'

test('공유 경계는 이웃을 줄이고 앱 밖으로 나가지 않으며 취소·복원된다', async ({ page }) => {
  await page.goto('/')
  const particles = page.locator('[data-slot="particles"]'), audio = page.locator('[data-slot="audio"]')
  const beforeP = (await particles.boundingBox())!, beforeA = (await audio.boundingBox())!
  const edge = page.getByRole('button', { name: '파티클 칸 오른쪽 크기 조절', exact: true })
  await edge.press('ArrowRight')
  const p = (await particles.boundingBox())!, a = (await audio.boundingBox())!
  expect(p.width).toBeGreaterThan(beforeP.width); expect(a.width).toBeLessThan(beforeA.width)
  expect(p.width + a.width).toBeCloseTo(beforeP.width + beforeA.width, 0)
  expect(a.x - (p.x + p.width)).toBeCloseTo(4, 0)
  const bottom = page.locator('.workspace-bottom'), beforeBottom = (await bottom.boundingBox())!.height
  await page.getByRole('button', { name: '파티클 칸 아래 크기 조절', exact: true }).press('ArrowDown')
  expect((await bottom.boundingBox())!.height).toBeLessThan(beforeBottom)
  const size = (await particles.boundingBox())!, box = (await edge.boundingBox())!
  await page.mouse.move(box.x+2,box.y+20); await page.mouse.down(); await page.mouse.move(box.x+80,box.y+20,{steps:4}); await page.keyboard.press('Escape'); await page.mouse.up()
  expect((await particles.boundingBox())!.width).toBeCloseTo(size.width, 0)
  await page.reload(); expect((await particles.boundingBox())!.width).toBeCloseTo(size.width, 0)
  await expect(page.getByRole('button',{name:'실행 취소',exact:true})).toBeDisabled()
  await expect.poll(() => page.evaluate('document.documentElement.scrollWidth<=innerWidth && document.documentElement.scrollHeight<=innerHeight && document.querySelector(".workstation").scrollHeight<=innerHeight+1')).toBe(true)
  await page.screenshot({path:'test-results/fit-desktop.png'})
  for (let i=0;i<35;i++) await edge.press('ArrowRight')
  expect((await audio.boundingBox())!.width).toBeGreaterThan(80)
  await expect.poll(() => page.evaluate('document.querySelector(".workstation").scrollWidth<=innerWidth && document.querySelector(".workstation").scrollHeight<=innerHeight+1')).toBe(true)
})

test('드래그 중 패널이 포인터를 따르고 고정 라벨은 선택되지 않는다', async ({page}) => {
  await page.goto('/')
  const panel=page.locator('[data-panel-id="particles"]'), title=page.getByRole('button',{name:'파티클',exact:true})
  const before=(await panel.boundingBox())!, handle=(await title.boundingBox())!
  await page.mouse.move(handle.x+15,handle.y+12); await page.mouse.down(); await page.mouse.move(handle.x+75,handle.y+62,{steps:5})
  await expect(panel).toHaveClass(/dragging/)
  const during=(await panel.boundingBox())!; expect(during.x-before.x).toBeCloseTo(60,0);expect(during.y-before.y).toBeCloseTo(50,0)
  await page.screenshot({path:'test-results/fit-drag.png'})
  await page.keyboard.press('Escape');await page.mouse.up();await expect(panel).not.toHaveClass(/dragging/)
  expect((await panel.boundingBox())!.x).toBeCloseTo(before.x,0)
  await expect(page.getByRole('heading',{name:'Creative Workstation'})).toHaveCSS('user-select','none')
  await expect(page.getByLabel('AI에게 요청할 변경')).toHaveCSS('user-select','text')
  await page.getByLabel('AI에게 요청할 변경').fill('편집 가능'); await page.getByLabel('AI에게 요청할 변경').press('Control+a');await page.getByLabel('AI에게 요청할 변경').press('Backspace');await expect(page.getByLabel('AI에게 요청할 변경')).toHaveValue('')
  await page.getByRole('button',{name:'ⓘ 사용 안내',exact:true}).click();await expect(page.getByLabel('사용 안내', {exact:true})).toContainText('상세 매뉴얼 작성 후')
  await page.getByLabel('사용 안내',{exact:true}).getByRole('button',{name:'닫기',exact:true}).click()
  await page.getByRole('button',{name:'파티클 패널 분리'}).click()
  await expect(panel.locator('.resize-edge')).toHaveCount(8)
  const floating=(await panel.boundingBox())!
  await panel.locator('[data-edge="nw"]').press('ArrowLeft')
  const resized=(await panel.boundingBox())!
  expect(resized.width).toBeGreaterThan(floating.width)
  expect(resized.x+resized.width).toBeCloseTo(floating.x+floating.width,0)
})
