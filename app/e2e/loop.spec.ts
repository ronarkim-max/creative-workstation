import { readFile } from 'node:fs/promises'
import { test, expect } from './fixtures.ts'
import { appRuns, recordedAtLeast } from './wait.ts'


/** LIB-STORE-Q: 라이브러리는 이제 브라우저에선 IndexedDB(데스크톱은 파일)에 있다 — 시험이 저장된 것을 읽는 곳 */
const storedLibrary = (page: import('@playwright/test').Page) => page.evaluate(`new Promise((resolve) => {
  const r = indexedDB.open('cw-library', 1)
  r.onupgradeneeded = () => { r.result.createObjectStore('kv') }
  r.onsuccess = () => { const q = r.result.transaction('kv').objectStore('kv').get('library.v1'); q.onsuccess = () => resolve(typeof q.result === 'string' ? q.result : null); q.onerror = () => resolve(null) }
  r.onerror = () => resolve(null)
})`) as Promise<string | null>

/** 결과 화면에서 넓게 끌어 입자 여러 개를 고른다(시간이 흘러도 영역 안에는 늘 입자가 있다). */
async function dragPick(page: import('@playwright/test').Page, shift = false, from = [40, 40], to = [260, 220]) {
  const box = (await page.getByTestId('clean-result-canvas').boundingBox())!
  if (shift) await page.keyboard.down('Shift')
  await page.mouse.move(box.x + from[0]!, box.y + from[1]!); await page.mouse.down()
  await page.mouse.move(box.x + (from[0]! + to[0]!) / 2, box.y + (from[1]! + to[1]!) / 2, { steps: 4 })
  await page.mouse.move(box.x + to[0]!, box.y + to[1]!, { steps: 4 }); await page.mouse.up()
  if (shift) await page.keyboard.up('Shift')
}
/** 물체를 골라 뜯는다(라이브러리에 하나 생긴다). */
async function tearSomething(page: import('@playwright/test').Page) {
  await dragPick(page)
  await expect(page.getByRole('complementary', { name: '고른 물체' })).toBeVisible()
  await page.getByRole('complementary', { name: '고른 물체' }).getByRole('button', { name: /^뜯기/ }).click()
  await expect(page.getByRole('status').filter({ hasText: '뜯었어요' })).toBeVisible()
}

test('보조: 우클릭 메뉴로 시간 통째로 잡기 → 라이브러리 이름·태그·지우기·되돌리기, 다시 켜도 남는다', async ({ page }) => {
  await page.goto('/?start=example')
  const stage = page.getByRole('region', { name: '결과 전용 화면' })
  await expect(stage).toBeVisible()
  await expect(page.getByTestId('clean-result-canvas')).toHaveAttribute('data-wind', /\d/)
  await recordedAtLeast(page, 1.5)
  // 시간 잡기 버튼은 화면에 없다(보조 기능은 우클릭에만)
  await expect(page.getByRole('button', { name: /잡기/ })).toHaveCount(0)

  await stage.click({ button: 'right', position: { x: 300, y: 200 } })
  const menu = page.getByRole('menu', { name: '결과 화면 메뉴' })
  await expect(menu).toBeVisible()
  await expect(menu.getByRole('menuitemradio', { name: '10초' })).toHaveAttribute('aria-checked', 'true')
  await menu.getByRole('menuitemradio', { name: '5초' }).click()
  await expect(menu).toBeHidden()
  await stage.click({ button: 'right', position: { x: 300, y: 200 } })
  await menu.getByRole('menuitem', { name: '방금 5초 통째로 잡기' }).click()
  await expect(page.getByRole('status').filter({ hasText: '잡았어요' })).toBeVisible()
  // 기록이 결과를 그대로 담는가(2026-11-06, 결함 M2를 어떤 시험도 못 잡던 빈 곳): 결과의 빠르기 = 기본 빠르기 × 바람(꽂은 것 없음)
  // → 프레임마다 빠르기/바람이 같은 값이고, 바람은 실제로 변한다(빠르기를 상수로 기록하면 여기서 실패)
  await expect.poll(async () => (await storedLibrary(page)) !== null).toBe(true)
  const rec = (JSON.parse((await storedLibrary(page)) ?? '{}') as { items: { record: { wind: number[]; speed: number[] } }[] }).items[0]!.record
  const ratios = rec.speed.map((v, i) => v / rec.wind[i]!).filter(Number.isFinite)
  expect(ratios.length).toBeGreaterThan(20)
  expect(Math.max(...rec.wind) - Math.min(...rec.wind)).toBeGreaterThan(0.05)
  expect(Math.max(...ratios) - Math.min(...ratios)).toBeLessThan(0.01 * Math.max(...ratios))

  await stage.focus()
  await page.keyboard.press('l')
  const drawer = page.getByRole('complementary', { name: '라이브러리' })
  await expect(drawer).toBeVisible()
  const items = drawer.locator('.library-item')
  await expect(items).toHaveCount(1)
  await expect(items.first()).toContainText('자동 이름')
  await items.first().hover()
  await expect(page.getByRole('tooltip')).toContainText('멈칫')
  await page.screenshot({ path: 'test-results/loop-library.png' })

  await items.first().dblclick()
  const nameInput = drawer.getByRole('textbox', { name: '이름' })
  await nameInput.fill('바람 멈칫 첫 번째')
  await nameInput.press('Enter')
  await expect(items.first()).toContainText('바람 멈칫 첫 번째')
  await expect(items.first()).not.toContainText('자동 이름')

  await items.first().click({ button: 'right' })
  await page.getByRole('menuitem', { name: '태그 붙이기' }).click()
  const tags = drawer.getByRole('textbox', { name: '태그 (쉼표로 구분)' })
  await tags.fill('리듬, 거친'); await tags.press('Enter')
  await expect(items.first()).toContainText('#리듬')
  // 상한(LIMITS.md): 이름 칸은 120자에서 막히고, 태그를 줄이면 알린다
  await items.first().click({ button: 'right' })
  await page.getByRole('menuitem', { name: '태그 붙이기' }).click()
  await tags.fill('리듬, 거친, ' + 'ㄱ'.repeat(50)); await tags.press('Enter')
  await expect(page.getByRole('status').filter({ hasText: '태그는 16개, 하나에 40자까지라 넘는 것은 줄였어요' })).toBeVisible()
  await expect(items.first()).toContainText('#' + 'ㄱ'.repeat(40))
  await drawer.getByRole('searchbox', { name: '라이브러리 검색' }).fill('거친')
  await expect(items).toHaveCount(1)
  await drawer.getByRole('searchbox', { name: '라이브러리 검색' }).fill('없는말')
  await expect(items).toHaveCount(0)
  await drawer.getByRole('searchbox', { name: '라이브러리 검색' }).fill('')

  await items.first().click({ button: 'right' })
  await page.getByRole('menuitem', { name: '지우기' }).click()
  await expect(items).toHaveCount(0)
  await page.getByRole('button', { name: '되돌리기' }).click()
  await expect(items).toHaveCount(1)

  await page.getByRole('button', { name: '구조', exact: true }).click()
  await expect(page.getByRole('button', { name: '실행 취소', exact: true })).toBeDisabled()
  await page.getByRole('button', { name: '결과', exact: true }).click()

  await page.reload()
  await page.getByRole('region', { name: '결과 전용 화면' }).click({ button: 'right', position: { x: 300, y: 200 } })
  await expect(page.getByRole('menuitemradio', { name: '5초' })).toHaveAttribute('aria-checked', 'true')
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: '라이브러리', exact: true }).click()
  await expect(page.getByRole('complementary', { name: '라이브러리' }).locator('.library-item')).toContainText('바람 멈칫 첫 번째')
})

test('물체 고르기: 끌어서 영역·Shift 더하기·말로·Esc, 만드는 규칙과 같이 움직이는 소리를 보여 주고 내가 고른 것만 같이 뜯는다', { tag: '@core' }, async ({ page }) => {
  await page.goto('/?start=example')
  const canvas = page.getByTestId('clean-result-canvas')
  await expect(page.getByText('마음에 드는 물체를 클릭하거나 끌어서 고르기')).toBeVisible()
  await recordedAtLeast(page, 1.5)
  await dragPick(page)
  const panel = page.getByRole('complementary', { name: '고른 물체' })
  await expect(panel).toBeVisible()
  await expect(panel).toContainText(/고른 것 · 입자 \d+개/)
  const first = Number((await canvas.getAttribute('data-selected'))!.split('/')[0])
  expect(first).toBeGreaterThan(0)
  // 만드는 규칙: 실제 구조에서 거슬러 찾은 노드
  await expect(panel.getByRole('button', { name: 'Mapper', exact: true })).toBeVisible()
  await expect(panel.getByRole('button', { name: 'Sensor/Noise', exact: true })).toBeVisible()
  // 같이 움직이는 소리: 보여 주되 자동으로 넣지 않는다
  const sound = panel.getByRole('checkbox', { name: 'Audio FM (Mock)' })
  await expect(sound).not.toBeChecked()
  await page.screenshot({ path: 'test-results/loop-object.png' })

  // Shift로 다른 영역 더하기
  await dragPick(page, true, [400, 40], [620, 220])
  const more = Number((await canvas.getAttribute('data-selected'))!.split('/')[0])
  expect(more).toBeGreaterThan(first)

  // 소리도 같이 넣기로 고르고 뜯기
  await sound.check()
  await panel.getByRole('button', { name: '뜯기 · 1개 같이' }).click()
  await expect(page.getByRole('status').filter({ hasText: '뜯었어요' })).toBeVisible()
  await expect(page.getByRole('status').filter({ hasText: 'Audio FM' })).toBeVisible()

  // Esc로 고르기 지우기
  await page.keyboard.press('Escape')
  await expect(panel).toBeHidden()

  // 말로 고르기(규칙 기반)
  const speak = page.getByRole('textbox', { name: '말로 고르기' })
  await speak.fill('느린 입자'); await speak.press('Enter')
  await expect(panel).toContainText('입자 40개')
  await speak.fill('아무거나 멋진 거'); await speak.press('Enter')
  await expect(page.getByText('못 알아들었어요')).toBeVisible()
  await expect(panel).toContainText('입자 40개') // 못 알아들으면 바꾸지 않는다

  // 라이브러리에 뜯은 것이 있고 규칙이 같이 저장됐다
  await expect.poll(async () => JSON.parse((await storedLibrary(page)) ?? '{"items":[]}').items.length).toBeGreaterThan(0)
  const stored = JSON.parse((await storedLibrary(page)) ?? '{}')
  expect(stored.items[0].object.ruleNodeIds).toContain('node-mapper')
  expect(stored.items[0].object.includedIds).toEqual(['node-audio-fm'])
})

test('구조 화면이나 입력 중에는 C가 뜯기로 동작하지 않고, 고른 게 없으면 알려 준다', async ({ page }) => {
  await page.goto('/?start=example')
  await recordedAtLeast(page, 0.8)
  await page.getByRole('region', { name: '결과 전용 화면' }).focus()
  await page.keyboard.press('c')
  await expect(page.getByRole('status').filter({ hasText: '먼저 결과에서' })).toBeVisible()
  await dragPick(page)
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.keyboard.press('c')
  await expect(page.getByRole('status').filter({ hasText: '뜯었어요' })).toHaveCount(0)
  await page.getByRole('button', { name: '결과', exact: true }).click()
  await page.getByRole('button', { name: '라이브러리', exact: true }).click()
  const search = page.getByRole('searchbox', { name: '라이브러리 검색' })
  await search.fill('c')
  await expect(search).toHaveValue('c')
  await expect(page.getByRole('status').filter({ hasText: '뜯었어요' })).toHaveCount(0)
})

test('잡은 것의 움직이는 방식을 끌어다 놓으면 3D 물체가 그렇게 움직이고, 세기·새롭게·끄기·빼기·Undo가 된다', { tag: '@core' }, async ({ page }) => {
  await page.goto('/?start=example')
  const stage = page.getByRole('region', { name: '결과 전용 화면' }), canvas = page.getByTestId('clean-result-canvas')
  await recordedAtLeast(page, 3)
  await tearSomething(page)
  await page.keyboard.press('Escape')
  await stage.focus(); await page.keyboard.press('l')
  const drawer = page.getByRole('complementary', { name: '라이브러리' })
  const item = drawer.locator('.library-item').first()
  await expect(canvas).toHaveAttribute('data-shape-count', '0')

  // 끌어다 놓기 → 3D 물체가 생기고 꽂힘(한 번 = Undo 1단계)
  await item.dragTo(stage, { targetPosition: { x: 300, y: 300 } })
  await expect(page.getByRole('status').filter({ hasText: '꽂았어요' })).toBeVisible()
  const plugs = page.getByRole('complementary', { name: '꽂힌 것' })
  await expect(plugs.locator('section')).toHaveCount(1)
  await expect(canvas).toHaveAttribute('data-shape-count', '1')
  const factors = new Set<string>()
  for (let i = 0; i < 12 && factors.size < 2; i++) { factors.add(await canvas.getAttribute('data-shape-factor') ?? ''); await page.waitForTimeout(150) }
  expect(factors.size).toBeGreaterThan(1) // 잡은 움직임을 따라 회전 속도가 변한다
  await page.screenshot({ path: 'test-results/loop-plug.png' })

  // 세기 0 → 움직임 영향 없음
  await plugs.getByRole('slider', { name: '세기' }).fill('0')
  await expect(plugs.locator('output').first()).toHaveText('0.00')
  await expect(canvas).toHaveAttribute('data-shape-factor', '1.000')
  await plugs.getByRole('slider', { name: '세기' }).fill('1')

  // 잠깐 끄기 / 다시 켜기
  await plugs.getByRole('button', { name: '잠깐 끄기' }).click()
  await expect(plugs.locator('section.off')).toHaveCount(1)
  await expect(canvas).toHaveAttribute('data-shape-factor', '1.000')
  await plugs.getByRole('button', { name: '다시 켜기' }).click()

  // 똑같이 ↔ 새롭게
  await plugs.getByRole('slider', { name: '똑같이 ↔ 새롭게' }).fill('0.7')
  await expect(plugs.locator('output').nth(1)).toHaveText('0.70')

  // 우클릭으로 하나 더 꽂기 → 같은 물체에 독립 복사본
  await item.click({ button: 'right' })
  await page.getByRole('menuitem', { name: /3D 물체에 꽂기/ }).click()
  await expect(plugs.locator('section')).toHaveCount(2)
  await expect(canvas).toHaveAttribute('data-shape-count', '1')
  await expect(page.getByRole('menu')).toHaveCount(0) // 고르면 메뉴는 닫힌다

  // 빼기 → Ctrl+Z로 되돌리기
  await plugs.getByRole('button', { name: '빼기' }).last().click()
  await expect(plugs.locator('section')).toHaveCount(1)
  await stage.focus(); await page.keyboard.press('Control+z')
  await expect(plugs.locator('section')).toHaveCount(2)

  // 구조 화면에도 같은 구조가 보인다(결과와 구조는 같은 작품)
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await expect(page.locator('.react-flow__node')).toHaveCount(8)
  await expect(page.getByRole('button', { name: '3D Shape (Mock)', exact: true })).toBeVisible()
})

test('잡은 순간에서 "여기서부터 다시"를 하면 새 버전이 그 순간부터 돌고 원래 작품과 나란히 비교된다', { tag: '@core' }, async ({ page }) => {
  await page.goto('/?start=example')
  const stage = page.getByRole('region', { name: '결과 전용 화면' })
  await recordedAtLeast(page, 2.5)
  await tearSomething(page)
  await page.keyboard.press('Escape')
  await stage.focus(); await page.keyboard.press('l')
  const item = page.getByRole('complementary', { name: '라이브러리' }).locator('.library-item').first()
  // Q-04: 이 기록이 얼마나 정확한지(관찰값·구조·다시 돌리기·복원 안 되는 것)
  await item.hover()
  const lines = page.getByRole('list', { name: '이 기록이 얼마나 정확한지' })
  await expect(lines).toContainText('관찰값 기록')
  await expect(lines).toContainText('잡는 동안 바뀌지 않음')
  await expect(lines).toContainText('복원하지 않는 것')
  await item.click({ button: 'right' })
  await page.getByRole('menuitem', { name: '여기서부터 다시 (새 버전)' }).click()
  await expect(page.getByRole('status').filter({ hasText: '새 버전' })).toContainText('결정적 재생(MOCK)')
  await expect(page.getByRole('status').filter({ hasText: '새 버전' })).toContainText('외부 프로그램·실제 소리 상태는 복원 안 함')
  const left = page.getByRole('region', { name: '원래 작품' }), right = page.getByRole('region', { name: '다시 돌린 버전' })
  await expect(left).toBeVisible(); await expect(right).toBeVisible()
  const bar = page.getByRole('navigation', { name: '버전 비교' })
  await expect(bar.getByRole('button', { name: '나란히' })).toHaveAttribute('aria-pressed', 'true')
  await page.screenshot({ path: 'test-results/loop-side.png' })
  // 나란히 보기에서 버전 막대와 아래 도구가 겹치지 않는다
  const boxA = (await bar.boundingBox())!, boxB = (await page.getByRole('button', { name: '라이브러리', exact: true }).boundingBox())!
  expect(boxA.y + boxA.height <= boxB.y || boxB.y + boxB.height <= boxA.y || boxA.x + boxA.width <= boxB.x || boxB.x + boxB.width <= boxA.x).toBe(true)

  // 새 버전에서 값을 바꿔도 원래 작품은 그대로
  await bar.getByRole('button', { name: '다시', exact: true }).click()
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await expect(page.getByRole('button', { name: 'B 실험' })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'Mapper', exact: true }).click()
  const amount = page.getByRole('spinbutton', { name: 'Amount 값' })
  await amount.fill('0.15'); await amount.press('Enter')
  await page.getByRole('button', { name: 'A 원본' }).click()
  await expect(amount).toHaveValue('0.6')

  // 원래로 돌아가도 버전은 지워지지 않고 우클릭 메뉴에 남는다
  await page.getByRole('button', { name: '결과', exact: true }).click()
  await page.getByRole('region', { name: '결과 전용 화면' }).click({ button: 'right', position: { x: 200, y: 200 } })
  await expect(page.getByRole('menuitemradio', { name: /다시:/ })).toBeVisible()
  await expect(page.getByRole('menuitemradio', { name: '원래 작품' })).toHaveAttribute('aria-checked', 'true')
})

test('처음 켜면 아무것도 돌지 않고 "무엇으로 시작할까요?"만 뜬다 → 랜덤·다시 굴리기·일부만 다시·추천·이걸로 시작', async ({ page }) => {
  await page.goto('/')
  const card = page.getByRole('region', { name: '시작' })
  await expect(card).toBeVisible()
  await expect(card).toContainText('무엇으로 시작할까요?')
  const canvas = page.getByTestId('clean-result-canvas')
  await expect(canvas).toHaveAttribute('data-blank', 'true')
  await expect(canvas).not.toHaveAttribute('data-wind', /./)
  await expect(page.getByRole('navigation', { name: '보기 방식' })).toBeHidden()
  await expect(page.getByRole('button', { name: '라이브러리', exact: true })).toHaveCount(0)
  await expect(page.getByRole('button', { name: '시작 카드 닫기' })).toHaveCount(0)
  await page.getByRole('region', { name: '결과 전용 화면' }).click({ button: 'right', position: { x: 30, y: 30 } })
  await expect(page.getByRole('menu', { name: '결과 화면 메뉴' })).toHaveCount(0)
  await page.screenshot({ path: 'test-results/loop-blank.png' })
  await card.getByRole('button', { name: '구조부터 랜덤 생성' }).click()
  await expect(canvas).not.toHaveAttribute('data-blank', 'true')
  await expect(canvas).toHaveAttribute('data-wind', /\d/)
  await expect(card).toContainText('취향으로 거르지 않아요')
  const speed1 = await page.getByTestId('clean-result-canvas').getAttribute('data-speed')
  let changed = false
  for (let i = 0; i < 5 && !changed; i++) {
    await card.getByRole('button', { name: '다시 굴리기' }).click()
    changed = (await page.getByTestId('clean-result-canvas').getAttribute('data-speed')) !== speed1
  }
  expect(changed).toBe(true)
  // 일부만 다시: 소리만 → 입자 속도는 그대로
  const before = await page.getByTestId('clean-result-canvas').getAttribute('data-speed')
  await card.getByRole('checkbox', { name: '소리' }).check()
  await card.getByRole('button', { name: '고른 것만 다시' }).click()
  await expect(page.getByTestId('clean-result-canvas')).toHaveAttribute('data-speed', before ?? '')
  await card.getByRole('button', { name: '추천 받기' }).click()
  await expect(card).toContainText('실제 AI 아님')
  await page.screenshot({ path: 'test-results/loop-start.png' })
  await card.getByRole('button', { name: '이걸로 시작' }).click()
  await expect(card).toBeHidden()
  // 랜덤으로 만든 구조도 구조 화면에서 그대로 편집할 수 있다
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await expect(page.locator('.react-flow__node').first()).toBeVisible()
})

test('UX-MULTISELECT 라이브러리: Shift·Ctrl로 여럿 고르고 함께 폴더 정하기·지우기, 되돌리기 한 번', async ({ page }) => {
  await page.goto('/?start=example')
  const stage = page.getByRole('region', { name: '결과 전용 화면' })
  await recordedAtLeast(page, 3)
  for (let i = 0; i < 3; i++) { await tearSomething(page); await page.keyboard.press('Escape') }
  await stage.focus(); await page.keyboard.press('l')
  const drawer = page.getByRole('complementary', { name: '라이브러리' })
  const items = drawer.locator('.library-list .library-item')
  await expect(items).toHaveCount(3)
  await items.nth(0).click()
  await items.nth(2).click({ modifiers: ['Shift'] })
  await expect(drawer.locator('.library-item[aria-pressed="true"]')).toHaveCount(3)
  await items.nth(1).click({ modifiers: ['Control'] })
  await expect(drawer.locator('.library-item[aria-pressed="true"]')).toHaveCount(2)
  const group = drawer.getByRole('group', { name: '고른 항목 함께' })
  await expect(group).toContainText('2개 고름')
  await group.getByRole('button', { name: '폴더 정하기' }).click()
  await group.getByLabel('고른 항목의 폴더').fill('묶음')
  await group.getByLabel('고른 항목의 폴더').press('Enter')
  await expect(drawer.locator('.library-meta', { hasText: '📁 묶음' })).toHaveCount(2)
  await group.getByRole('button', { name: '함께 지우기' }).click()
  await expect(items).toHaveCount(1)
  await page.getByRole('status').filter({ hasText: '2개 지웠어요' }).getByRole('button').click()
  await expect(items).toHaveCount(3)
  await items.nth(0).focus(); await page.keyboard.press('Control+a')
  await expect(drawer.locator('.library-item[aria-pressed="true"]')).toHaveCount(3)
  await page.keyboard.press('Delete')
  await expect(items).toHaveCount(0)
})

test('여러 방식 미리 보고 고르기: 보기만 할 땐 작품이 안 바뀌고, 고른 설정으로 꽂히며, Undo 1단계다', async ({ page }) => {
  await page.goto('/?start=example')
  const stage = page.getByRole('region', { name: '결과 전용 화면' }), canvas = page.getByTestId('clean-result-canvas')
  await recordedAtLeast(page, 3)
  await tearSomething(page)
  await page.keyboard.press('Escape')
  await stage.focus(); await page.keyboard.press('l')
  const drawer = page.getByRole('complementary', { name: '라이브러리' })
  await drawer.locator('.library-item').first().click({ button: 'right' })
  await expect(page.getByRole('menuitem', { name: '여러 방식 미리 보고 고르기' })).toBeEnabled()
  await page.getByRole('menuitem', { name: '여러 방식 미리 보고 고르기' }).click()

  // 네 가지 방식이 나란히 실제로 돈다. 아직 작품에는 아무것도 꽂히지 않았다.
  const picker = page.getByRole('dialog', { name: '여러 방식 미리보기' })
  await expect(picker).toBeVisible()
  await expect(picker.locator('.preview-tile')).toHaveCount(4)
  await expect(canvas).toHaveAttribute('data-shape-count', '0')
  await expect(page.getByRole('complementary', { name: '꽂힌 것' })).toHaveCount(0)
  const seen: Record<string, Set<string>> = {}
  for (let i = 0; i < 12 && (seen['same']?.size ?? 0) < 2; i++) {
    for (const id of ['same', 'near', 'far', 'big']) (seen[id] ??= new Set()).add(await page.getByTestId(`preview-canvas-${id}`).getAttribute('data-factor') ?? '')
    await page.waitForTimeout(150)
  }
  expect(seen['same']!.size).toBeGreaterThan(1) // 잡은 움직임을 따라 속도가 변한다
  await page.screenshot({ path: 'test-results/loop-preview.png' })

  // Esc로 닫으면 아무 일도 없다
  await page.keyboard.press('Escape')
  await expect(picker).toHaveCount(0)
  await expect(canvas).toHaveAttribute('data-shape-count', '0')

  // 다시 열어서 3번(많이 새롭게)을 고르면 그 설정으로 꽂힌다
  await stage.focus(); await page.keyboard.press('l')
  await drawer.locator('.library-item').first().click({ button: 'right' })
  await page.getByRole('menuitem', { name: '여러 방식 미리 보고 고르기' }).click()
  await picker.getByRole('button', { name: '꽂기: 많이 새롭게' }).click()
  await expect(picker).toHaveCount(0)
  await expect(page.getByRole('status').filter({ hasText: '꽂았어요 (많이 새롭게)' })).toBeVisible()
  const plugs = page.getByRole('complementary', { name: '꽂힌 것' })
  await expect(plugs.locator('section')).toHaveCount(1)
  await expect(plugs.locator('output').nth(0)).toHaveText('1.00')
  await expect(plugs.locator('output').nth(1)).toHaveText('0.90')
  await expect(canvas).toHaveAttribute('data-shape-count', '1')

  // Undo 1단계로 원래대로
  await stage.focus(); await page.keyboard.press('Control+z')
  await expect(page.getByRole('complementary', { name: '꽂힌 것' })).toHaveCount(0)
  await expect(canvas).toHaveAttribute('data-shape-count', '0')
})

test('STREAM-PICKER-REACH(real-app 1.10): 꽂힌 것이 없어도 TD로 보낼 것(바람 등)을 고르고 보낼 수 있다', async ({ page }) => {
  await page.addInitScript(() => {
    const w = globalThis as unknown as { __sig: unknown[]; creativeConnections: unknown }
    w.__sig = []
    const no = () => Promise.reject(new Error('not in this test'))
    w.creativeConnections = Object.freeze({ askLocalAI: no, sendOsc: no, blenderRequest: no,
      streamMotion: () => Promise.resolve({ status: 'streamed-unconfirmed' }),
      streamSignals: (x: { target: string; values: Record<string, number> }) => { if (x.target === 'touchdesigner') w.__sig.push(x.values); return Promise.resolve({ status: 'streamed-unconfirmed', count: 1 }) } })
  })
  await page.goto('/?start=example')
  await expect(page.getByRole('complementary', { name: '꽂힌 것' })).toHaveCount(0)
  const box = page.getByRole('complementary', { name: 'TouchDesigner로 보내기' })
  const pick = box.getByRole('group', { name: 'TouchDesigner로 보낼 것' })
  await pick.getByRole('checkbox', { name: /바람/ }).check()
  await pick.getByRole('checkbox', { name: /3D 물체 움직임/ }).uncheck()
  await box.getByRole('button', { name: 'TouchDesigner로 계속 보내기' }).click()
  await expect.poll(() => page.evaluate(() => (globalThis as unknown as { __sig: unknown[] }).__sig.length), { timeout: 5000 }).toBeGreaterThan(5)
  await expect(box.getByRole('button', { name: 'TouchDesigner로 보내기 멈추기' })).toBeVisible() // 꽂힌 것이 없어도 멈추지 않음
  await box.getByRole('button', { name: 'TouchDesigner로 보내기 멈추기' }).click()
})

test('꽂은 움직임을 TouchDesigner로 계속 보내기: 켜면 초당 약 30번 실제 값이 나가고, 끄거나 다 빼면 멈춘다', { tag: '@realtime' }, async ({ page }) => {
  await page.goto('/?start=example')
  const stage = page.getByRole('region', { name: '결과 전용 화면' }), canvas = page.getByTestId('clean-result-canvas')
  await recordedAtLeast(page, 3)
  await tearSomething(page)
  await page.keyboard.press('Escape')
  await stage.focus(); await page.keyboard.press('l')
  const drawer = page.getByRole('complementary', { name: '라이브러리' })
  await drawer.locator('.library-item').first().dragTo(stage, { targetPosition: { x: 300, y: 300 } })
  const plugs = page.getByRole('complementary', { name: '꽂힌 것' })
  // 브라우저(연결 다리 없음)에서는 켤 수 없고 이유를 말한다.
  await expect(plugs.getByRole('button', { name: 'TouchDesigner로 계속 보내기' })).toBeDisabled()
  await expect(plugs.getByRole('status', { name: '내보내기 상태' })).toContainText('독립 실행 프로그램에서만')

  // 독립 실행 프로그램처럼 연결 다리를 흉내 낸다(실제 TouchDesigner는 여기 없다). 라이브러리는 다시 켜도 남는다.
  await page.addInitScript(() => {
    const w = globalThis as unknown as { __motion: { t: number; value: number; target: string }[]; creativeConnections: unknown }
    w.__motion = []
    const no = () => Promise.reject(new Error('not in this test'))
    w.creativeConnections = Object.freeze({ askLocalAI: no, sendOsc: no, blenderRequest: no,
      streamMotion: (x: { target: string; value: number }) => { w.__motion.push({ t: performance.now(), ...x }); return Promise.resolve({ status: 'streamed-unconfirmed', ...x }) } })
  })
  await page.reload(); await recordedAtLeast(page, 1.5)
  await stage.focus(); await page.keyboard.press('l')
  await drawer.locator('.library-item').first().dragTo(stage, { targetPosition: { x: 300, y: 300 } })
  await expect(canvas).toHaveAttribute('data-shape-count', '1')
  const toggle = plugs.getByRole('button', { name: 'TouchDesigner로 계속 보내기' })
  await expect(toggle).toBeEnabled()
  const count = () => page.evaluate(() => (globalThis as unknown as { __motion: unknown[] }).__motion.length)
  await appRuns(page, 0.5)
  expect(await count()).toBe(0) // 켜기 전에는 하나도 안 보낸다

  await toggle.click()
  await expect(plugs.getByRole('button', { name: 'TouchDesigner로 보내기 멈추기' })).toHaveAttribute('aria-pressed', 'true')
  await expect.poll(() => page.evaluate(() => { const m = (globalThis as unknown as { __motion: { t: number }[] }).__motion; return m.length > 1 ? (m[m.length - 1]!.t - m[0]!.t) / 1000 : 0 }), { timeout: 10_000, message: '보낸 값이 2초 분량 쌓이기' }).toBeGreaterThanOrEqual(2)
  const sent = await page.evaluate(() => (globalThis as unknown as { __motion: { t: number; value: number; target: string }[] }).__motion)
  const span = (sent[sent.length - 1]!.t - sent[0]!.t) / 1000, rate = (sent.length - 1) / span
  expect(rate).toBeGreaterThan(15) // 헤드리스 화면 갱신이 느릴 수 있어 아래쪽은 넉넉히
  expect(rate).toBeLessThan(36)
  expect(sent.every((m) => m.target === 'touchdesigner' && Number.isFinite(m.value) && m.value >= 0 && m.value <= 16)).toBe(true)
  expect(new Set(sent.map((m) => m.value)).size).toBeGreaterThan(1) // 잡은 움직임을 따라 값이 변한다
  await expect(plugs.getByRole('status', { name: '내보내기 상태' })).toContainText('받았는지는 확인 못 해요')
  await page.screenshot({ path: 'test-results/loop-stream.png' })

  // 세기 0이면 물체 원래 속도(1)만 나간다 — 화면과 같은 값
  await plugs.getByRole('slider', { name: '세기' }).fill('0')
  await expect.poll(() => page.evaluate(() => (globalThis as unknown as { __motion: { value: number }[] }).__motion.slice(-5).map((m) => m.value)), { timeout: 5000, message: '세기 0 뒤 보낸 마지막 5개' }).toEqual([1, 1, 1, 1, 1])
  const lastValues = await page.evaluate(() => (globalThis as unknown as { __motion: { value: number }[] }).__motion.slice(-5).map((m) => m.value))
  expect(lastValues).toEqual([1, 1, 1, 1, 1])
  await expect(canvas).toHaveAttribute('data-shape-factor', '1.000')

  // 멈추기 → 더 안 나간다
  await plugs.getByRole('button', { name: 'TouchDesigner로 보내기 멈추기' }).click()
  const stopped = await count(); await appRuns(page, 0.6)
  expect(await count()).toBe(stopped)

  // 다시 켠 뒤 꽂은 것을 다 빼면 저절로 멈춘다(보이지 않는 채로 계속 보내지 않음)
  await plugs.getByRole('button', { name: 'TouchDesigner로 계속 보내기' }).click()
  await appRuns(page, 0.3)
  await plugs.getByRole('button', { name: '빼기' }).click()
  await expect(page.getByRole('complementary', { name: '꽂힌 것' })).toHaveCount(0)
  const afterRemove = await count(); await appRuns(page, 0.6)
  expect(await count()).toBe(afterRemove)
})

test('TouchDesigner와 실시간으로 잇기: 우리 쪽 값이 바뀌면 보내고, TD에서 받은 값은 적용만 하며 되돌려 보내지 않는다', { tag: '@core' }, async ({ page }) => {
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '구조', exact: true }).click() // 구조 화면: 외부 연결 패널과 Inspector가 함께 보인다
  await page.getByText('외부 프로그램 연결 · Max / TouchDesigner / Blender').click() // <details> 열기
  const toggle = page.getByRole('button', { name: /^TouchDesigner 잇기 (시작|멈추기)$/ })
  // 브라우저(연결 다리 없음)에서는 켤 수 없다.
  await expect(toggle).toBeDisabled()

  // 독립 실행 프로그램처럼 연결 다리를 흉내 낸다(실제 TouchDesigner는 여기 없다).
  await page.addInitScript(() => {
    const w = globalThis as unknown as { __osc: { target: string; value: number }[]; __tdValue?: (v: number) => void; creativeConnections: unknown }
    w.__osc = []
    const no = () => Promise.reject(new Error('not in this test'))
    w.creativeConnections = Object.freeze({
      askLocalAI: no, blenderRequest: no,
      sendOsc: (x: { target: string; value: number }) => { w.__osc.push(x); return Promise.resolve({ status: 'sent-unconfirmed', ...x }) },
      startTdLink: () => Promise.resolve({ status: 'listening', port: 7411 }),
      stopTdLink: () => Promise.resolve({ status: 'stopped' }),
      onTdValue: (cb: (v: number) => void) => { w.__tdValue = cb; return () => { w.__tdValue = undefined } },
    })
  })
  await page.reload(); await recordedAtLeast(page, 1)
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByText('외부 프로그램 연결 · Max / TouchDesigner / Blender').click()
  await expect(toggle).toBeEnabled()
  const osc = () => page.evaluate(() => (globalThis as unknown as { __osc: { target: string; value: number }[] }).__osc)

  await toggle.click()
  await expect(page.getByRole('button', { name: 'TouchDesigner 잇기 멈추기' })).toHaveAttribute('aria-pressed', 'true')
  // 켜는 순간 현재 Mapper Amount(0.6)가 바로 한 번 나간다.
  await expect.poll(osc).toContainEqual({ target: 'touchdesigner', value: 0.6 })

  // 우리 쪽 Mapper Amount가 바뀌면 TD로 나간다.
  await page.getByRole('button', { name: 'Mapper', exact: true }).click()
  const amount = page.getByRole('spinbutton', { name: 'Amount 값' })
  await amount.fill('0.8'); await amount.press('Enter')
  await expect.poll(osc).toContainEqual({ target: 'touchdesigner', value: 0.8 })
  await expect(page.getByText(/TouchDesigner로 보냄 · 0\.80/)).toBeVisible()

  // TD에서 값이 오면(여기서는 흉내) Mapper Amount에 적용되고, 그 즉시는 되돌려 보내지 않는다(고리 방지).
  const beforeEcho = (await osc()).length
  await page.evaluate(() => (globalThis as unknown as { __tdValue: (v: number) => void }).__tdValue(0.3))
  await expect(amount).toHaveValue('0.3')
  await expect(page.getByText(/TouchDesigner에서 받음 · 0\.30/)).toBeVisible()
  await appRuns(page, 0.3)
  expect(await osc()).toHaveLength(beforeEcho) // 받은 값 자체를 다시 내보내지 않았다

  // 멈추면 더 보내지도 받지도 않는다.
  await page.getByRole('button', { name: 'TouchDesigner 잇기 멈추기' }).click()
  await expect(page.getByRole('button', { name: 'TouchDesigner 잇기 시작' })).toHaveAttribute('aria-pressed', 'false')
  const afterStop = (await osc()).length
  await amount.fill('0.5'); await amount.press('Enter')
  await appRuns(page, 0.3)
  expect(await osc()).toHaveLength(afterStop)
})

test('EXT-LINK-ANY(R3): 외부와 주고받을 값을 Mapper가 아닌 아무 값(FM Index 0~10)으로 — 0..1로 맞춰 보내고, 받은 0..1을 그 범위로 되돌리며, 되돌려 보내지 않는다 · Mapper 없는 작품에서도 고를 값이 있다', async ({ page }) => {
  await page.addInitScript(() => {
    const w = globalThis as unknown as { __osc: { target: string; value: number }[]; __tdValue?: (v: number) => void; creativeConnections: unknown }
    w.__osc = []
    const no = () => Promise.reject(new Error('not in this test'))
    w.creativeConnections = Object.freeze({
      askLocalAI: no, blenderRequest: no,
      sendOsc: (x: { target: string; value: number }) => { w.__osc.push(x); return Promise.resolve({ status: 'sent-unconfirmed', ...x }) },
      startTdLink: () => Promise.resolve({ status: 'listening', port: 7411 }),
      stopTdLink: () => Promise.resolve({ status: 'stopped' }),
      onTdValue: (cb: (v: number) => void) => { w.__tdValue = cb; return () => { w.__tdValue = undefined } },
    })
  })
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByText('외부 프로그램 연결 · Max / TouchDesigner / Blender').click()
  const pick = page.getByLabel('외부 프로그램과 주고받을 값')
  await expect(pick).toHaveValue('node-mapper/amount') // 전부터의 기본은 그대로
  await expect(page.getByTestId('ext-link-scale')).toHaveCount(0) // 0..1 값은 맞출 것이 없음
  await pick.selectOption('node-audio-fm/index')
  await expect(page.getByTestId('ext-link-scale')).toHaveText('범위 0~10을 0..1로 맞춰 보내고, 받은 0..1을 그 범위로 되돌려요')
  const osc = () => page.evaluate(() => (globalThis as unknown as { __osc: { target: string; value: number }[] }).__osc)
  await page.getByRole('button', { name: 'TouchDesigner 잇기 시작' }).click()
  await expect(page.getByRole('button', { name: 'TouchDesigner 잇기 멈추기' })).toHaveAttribute('aria-pressed', 'true')
  await expect.poll(osc).toContainEqual({ target: 'touchdesigner', value: 0.25 }) // FM Index 2.5 → 0.25
  await expect(pick).toBeDisabled() // 잇는 중에는 대상을 못 바꿈
  const sent = (await osc()).length
  await page.evaluate(() => (globalThis as unknown as { __tdValue: (v: number) => void }).__tdValue(0.7))
  await page.getByRole('button', { name: 'Audio FM (Mock)', exact: true }).click()
  await page.getByText('상세 매개변수').click()
  await expect(page.getByRole('spinbutton', { name: 'FM Index 값' })).toHaveValue('7') // 0.7 → 0~10 범위의 7
  await expect(page.getByText(/TouchDesigner에서 받음 · 0\.70/)).toBeVisible()
  expect(await osc()).toHaveLength(sent) // 받은 값을 되돌려 보내지 않음
  const index = page.getByRole('spinbutton', { name: 'FM Index 값' })
  await index.fill('4'); await index.press('Enter')
  await expect.poll(osc).toContainEqual({ target: 'touchdesigner', value: 0.4 })
  await expect.poll(async () => (await osc()).some((x) => x.value === 0.6 || x.value === 0.8)).toBe(false) // Mapper Amount는 이제 안 나감
  // 독립 검토 #3: 숫자가 아닌 값이 오면 작품에 넣지 않는다
  await page.evaluate(() => (globalThis as unknown as { __tdValue: (v: number) => void }).__tdValue(Number.NaN))
  await expect(page.getByText('TouchDesigner에서 숫자가 아닌 값이 와서 버렸어요')).toBeVisible()
  await expect(index).toHaveValue('4')
  await page.getByRole('button', { name: 'TouchDesigner 잇기 멈추기' }).click()
  await expect(pick).toBeEnabled()
  // Mapper가 없는 작품: 전에는 "Mapper Amount 없음"으로 아무것도 못 보냈다 — 이제 남은 값 가운데 하나가 골라져 있다
  await pick.selectOption('node-mapper/amount')
  // 독립 검토 #3: 잇는 중에 그 값이 없어지면 다른 값으로 말없이 옮겨 잇지 않고 멈춘다
  await page.getByRole('button', { name: 'TouchDesigner 잇기 시작' }).click()
  await expect(page.getByRole('button', { name: 'TouchDesigner 잇기 멈추기' })).toBeVisible()
  await expect.poll(osc).toContainEqual({ target: 'touchdesigner', value: 0.6 })
  const beforeLoss = (await osc()).length
  await page.getByRole('button', { name: 'Mapper', exact: true }).click()
  await page.keyboard.press('Delete')
  await expect(page.getByText(/잇던 값이 작품에서 없어져 잇기를 멈췄어요/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'TouchDesigner 잇기 시작' })).toHaveAttribute('aria-pressed', 'false')
  expect(await osc()).toHaveLength(beforeLoss) // 새로 골라진 다른 값이 TD로 나가지 않았다
  await expect(pick.locator('option[value="node-mapper/amount"]')).toHaveCount(0)
  await expect(pick).not.toHaveValue('')
  await expect(page.getByText(/^전송할 값: [0-9.]+$/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'TouchDesigner로 전송' })).toBeEnabled()
})

test('Blender와 실시간으로 잇기: 우리 값은 set으로 보내 확인받고, Blender에서 바꾼 값은 적용만 하며 되돌려 보내지 않는다', async ({ page }) => {
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByText('외부 프로그램 연결 · Max / TouchDesigner / Blender').click()
  const toggle = page.getByRole('button', { name: /^Blender 잇기 (시작|멈추기)$/ })
  await expect(toggle).toBeDisabled()

  await page.addInitScript(() => {
    const w = globalThis as unknown as { __set: number[]; __blender?: (v: number) => void; creativeConnections: unknown }
    w.__set = []
    const no = () => Promise.reject(new Error('not in this test'))
    w.creativeConnections = Object.freeze({
      askLocalAI: no, sendOsc: no,
      blenderRequest: (x: { action: string; value: number }) => { w.__set.push(x.value); return Promise.resolve({ status: 'confirmed', object: 'CW_Probe', value: x.value }) },
      startBlenderLink: () => Promise.resolve({ status: 'listening', port: 7412 }),
      stopBlenderLink: () => Promise.resolve({ status: 'stopped' }),
      onBlenderValue: (cb: (v: number) => void) => { w.__blender = cb; return () => { w.__blender = undefined } },
    })
  })
  await page.reload(); await recordedAtLeast(page, 1)
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByText('외부 프로그램 연결 · Max / TouchDesigner / Blender').click()
  await expect(toggle).toBeEnabled()
  // TD 잇기는 이 실행본(가짜 다리)에 없으니 꺼진 채로 이유를 말한다 — 둘은 서로 독립
  await expect(page.getByRole('button', { name: /^TouchDesigner 잇기/ })).toBeDisabled()
  const sets = () => page.evaluate(() => (globalThis as unknown as { __set: number[] }).__set)

  await toggle.click()
  await expect(page.getByRole('button', { name: 'Blender 잇기 멈추기' })).toHaveAttribute('aria-pressed', 'true')
  await expect.poll(sets).toContain(0.6)
  await page.getByRole('button', { name: 'Mapper', exact: true }).click()
  const amount = page.getByRole('spinbutton', { name: 'Amount 값' })
  await amount.fill('0.8'); await amount.press('Enter')
  await expect.poll(sets).toContain(0.8)
  await expect(page.getByText(/Blender로 보냄 · 0\.80 · 받은 걸 확인했어요/)).toBeVisible()

  const before = (await sets()).length
  await page.evaluate(() => (globalThis as unknown as { __blender: (v: number) => void }).__blender(0.25))
  await expect(amount).toHaveValue('0.25')
  await expect(page.getByText(/Blender에서 받음 · 0\.25/)).toBeVisible()
  await appRuns(page, 0.3)
  expect(await sets()).toHaveLength(before)

  // 받은 변경은 '시스템' 변경으로 Undo 목록에 남고, 되돌리면 이전 값으로 돌아간다
  await page.getByRole('button', { name: '실행 취소', exact: true }).click()
  await expect(amount).toHaveValue('0.8')

  await page.getByRole('button', { name: 'Blender 잇기 멈추기' }).click()
  await expect(page.getByRole('button', { name: 'Blender 잇기 시작' })).toHaveAttribute('aria-pressed', 'false')
  await page.screenshot({ path: 'test-results/blender-link.png' })
})

test('TouchDesigner 실제 화면: 프레임이 오는 동안 MOCK을 덮고, MOCK 위 고르기를 막고, 끊기면 다시 기다린다 (VISUAL-01)', { tag: '@realtime' }, async ({ page }) => {
  await page.goto('/?start=example')
  const stage = page.getByRole('region', { name: '결과 전용 화면' })
  const status = stage.getByRole('status', { name: 'TouchDesigner 화면 상태' })
  // 연결 다리가 없는 브라우저: 임시 MOCK이라고 정직하게 말한다
  await expect(status).toHaveAttribute('data-status', 'unavailable')

  await page.addInitScript(() => {
    const w = globalThis as unknown as { __frame?: (b: Uint8Array) => void; __pictureStops: number; creativeConnections: unknown }
    w.__pictureStops = 0
    const no = () => Promise.reject(new Error('not in this test'))
    w.creativeConnections = Object.freeze({
      askLocalAI: no, sendOsc: no, blenderRequest: no,
      startTdPicture: () => Promise.resolve({ status: 'listening', port: 7421 }),
      stopTdPicture: () => { w.__pictureStops++; return Promise.resolve({ status: 'stopped' }) },
      onTdFrame: (cb: (b: Uint8Array) => void) => { w.__frame = cb; return () => { w.__frame = undefined } },
    })
  })
  await page.reload(); await recordedAtLeast(page, 0.8)
  const mock = page.getByTestId('clean-result-canvas'), picture = page.getByTestId('td-picture')
  await expect(status).toHaveAttribute('data-status', 'waiting')
  await expect(status).toContainText('지금 보이는 건 임시 MOCK')
  await expect(picture).toBeHidden()

  // TD처럼 빨간 640x360 JPEG를 초당 30장 보낸다 (실제 JPEG 인코딩)
  const pump = (ms: number, broken = false) => page.evaluate(async ({ ms, broken }) => {
    type Canvas = { width: number; height: number; getContext(k: '2d'): { fillStyle: string; fillRect(x: number, y: number, w: number, h: number): void }; toBlob(cb: (b: Blob | null) => void, type: string, q: number): void }
    const c = (globalThis as unknown as { document: { createElement(t: 'canvas'): Canvas } }).document.createElement('canvas'); c.width = 640; c.height = 360
    const g = c.getContext('2d'); g.fillStyle = '#ff0000'; g.fillRect(0, 0, 640, 360)
    const blob = await new Promise<Blob>((ok) => c.toBlob((b: Blob | null) => ok(b!), 'image/jpeg', 0.8))
    const bytes = broken ? new Uint8Array([0xff, 0xd8, 0xff, 1, 2, 3, 0xff, 0xd9]) : new Uint8Array(await blob.arrayBuffer())
    const end = performance.now() + ms
    while (performance.now() < end) { (globalThis as unknown as { __frame?: (b: Uint8Array) => void }).__frame?.(bytes); await new Promise((r) => setTimeout(r, 33)) }
  }, { ms, broken })

  await pump(400, true) // 깨진 그림은 보여 주는 중으로 치지 않는다
  await expect(status).toHaveAttribute('data-status', 'waiting')

  const pumping = pump(2500)
  await expect(status).toHaveAttribute('data-status', 'showing')
  await expect(picture).toBeVisible()
  await expect(picture).toHaveAttribute('data-frame-size', '640x360')
  await expect(mock).toHaveAttribute('data-external', 'true')
  await expect(stage.getByText('MOCK 시각 미리보기')).toHaveCount(0)
  // PK-07(총괄 통합 2026-11-09): TD 화면 위 누름은 이제 TD에 묻는다(읽기만) — 옛 "고를 수 없어요" 문장은 사실이 아니게 됨
  await expect(page.getByText('TD 화면을 눌러 그 점을 만든 실제 TD 단계 보기(읽기만)', { exact: false })).toBeVisible()
  const red = await picture.evaluate((node) => {
    const el = node as unknown as { width: number; height: number; getContext(k: '2d'): { getImageData(x: number, y: number, w: number, h: number): { data: Uint8ClampedArray } } }
    const d = el.getContext('2d').getImageData(el.width >> 1, el.height >> 1, 1, 1).data; return [d[0]!, d[1]!, d[2]!]
  })
  expect(red[0]).toBeGreaterThan(200); expect(red[1]).toBeLessThan(60); expect(red[2]).toBeLessThan(60)
  await expect.poll(async () => Number(await picture.getAttribute('data-fps')), { timeout: 5000, message: 'TD 그림 초당 장 수' }).toBeGreaterThan(15)
  expect(Number(await picture.getAttribute('data-fps'))).toBeGreaterThan(15)
  await page.screenshot({ path: 'test-results/td-picture.png' })
  // MOCK 위에서 고르기 시도: 아무것도 골라지지 않는다
  const box = (await stage.boundingBox())!
  await page.mouse.move(box.x + 60, box.y + 60); await page.mouse.down(); await page.mouse.move(box.x + 300, box.y + 250, { steps: 5 }); await page.mouse.up()
  await expect(page.getByRole('complementary', { name: '고른 물체' })).toHaveCount(0)
  await pumping

  // 끊기면 1.5초 뒤 다시 기다리는 상태, MOCK이 다시 보인다
  await expect(status).toHaveAttribute('data-status', 'waiting', { timeout: 4000 })
  await expect(picture).toBeHidden()
  await expect(mock).not.toHaveAttribute('data-external', 'true')
})

test('TouchDesigner 실제 구조: 받으면 구조 자리에 "TouchDesigner 구조" 탭이 생기고, OP를 고르면 매개변수·식과 그것을 만드는 구조가 보인다', async ({ page }) => {
  await page.addInitScript(() => {
    const w = globalThis as unknown as { __structure?: (s: unknown) => void; creativeConnections: unknown }
    const no = () => Promise.reject(new Error('not in this test'))
    w.creativeConnections = Object.freeze({
      askLocalAI: no, sendOsc: no, blenderRequest: no,
      startTdPicture: () => Promise.resolve({ status: 'listening', port: 7421 }), stopTdPicture: () => Promise.resolve({ status: 'stopped' }),
      onTdFrame: () => () => undefined,
      onTdStructure: (cb: (s: unknown) => void) => { w.__structure = cb; return () => { w.__structure = undefined } },
      onTdThumb: (cb: (t: unknown) => void) => { (w as unknown as { __thumb: (t: unknown) => void }).__thumb = cb; return () => undefined },
      tdView: (x: { path: string | null }) => { ((w as unknown as { __views: unknown[] }).__views ??= []).push(x.path); return Promise.resolve({ status: 'sent', path: x.path }) },
    })
  })
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await expect(page.getByRole('navigation', { name: '구조 고르기' })).toHaveCount(0) // 아직 TD 구조 없음: 탭도 없음
  const P = (n: string) => `/cw_probe/${n}`
  const op = (name: string, type: string, family: string, x: number, y: number, inputs: string[], refs: string[], pars: unknown[]) => ({ path: P(name), name, type, family, x, y, inputs: inputs.map(P), refs: refs.map(P), pars })
  await page.evaluate((s) => (globalThis as unknown as { __structure: (s: unknown) => void }).__structure(s), { v: 1, root: P('out_picture'), ops: [
    op('out_picture', 'nullTOP', 'TOP', 440, -260, ['turn'], [], []),
    op('turn', 'transformTOP', 'TOP', 220, -260, ['look'], ['spin'], [{ name: 'rotate', label: 'Rotate', value: 12.5, mode: 'expression', expr: "op('spin')[0] * 36" }, { name: 'extend', label: 'Extend', value: 'mirror', mode: 'constant' }]),
    op('look', 'noiseTOP', 'TOP', 0, -260, [], ['amount'], [{ name: 'period', label: 'Period', value: 2.04, mode: 'expression', expr: "0.6 + 2.4 * op('amount')[0]" }]),
    op('spin', 'speedCHOP', 'CHOP', 440, 0, ['motion'], [], []),
    op('amount', 'constantCHOP', 'CHOP', 0, 0, [], [], [{ name: 'value0', label: 'Value 0', value: 0.6, mode: 'constant' }]),
    op('motion', 'constantCHOP', 'CHOP', 220, 0, [], [], []),
  ] })
  const tabs = page.getByRole('navigation', { name: '구조 고르기' })
  await expect(tabs).toBeVisible()
  await tabs.getByRole('button', { name: /TouchDesigner 실제 구조/ }).click()
  const canvas = page.getByTestId('td-structure-canvas')
  await expect(canvas).toHaveAttribute('data-op-count', '6')
  await expect(canvas.locator('.react-flow__node')).toHaveCount(6)
  await expect(canvas.locator('.react-flow__edge')).toHaveCount(5) // 연결 3 + 식 참조 2
  // EDGE-HALO(real-app 2026-11-07): 선 모양 규칙이 잡기용 투명 굵은 길(interaction)까지 칠해 식 참조 선이 굵은 띠로 보였다
  expect(await canvas.locator('.td-ref-edge .react-flow__edge-interaction').first().evaluate((el) => (globalThis as unknown as { getComputedStyle(e: unknown): { strokeOpacity: string } }).getComputedStyle(el).strokeOpacity)).toBe('0')
  // 각 TOP이 지금 실제로 그리는 그림(작은 그림)이 OP 카드에 보인다
  await page.evaluate(async () => {
    type Canvas = { width: number; height: number; getContext(k: '2d'): { fillStyle: string; fillRect(x: number, y: number, w: number, h: number): void }; toBlob(cb: (b: Blob | null) => void, type: string, q: number): void }
    const c = (globalThis as unknown as { document: { createElement(t: 'canvas'): Canvas } }).document.createElement('canvas'); c.width = 160; c.height = 90
    const g = c.getContext('2d'); g.fillStyle = '#00ff00'; g.fillRect(0, 0, 160, 90)
    const blob = await new Promise<Blob>((ok) => c.toBlob((b: Blob | null) => ok(b!), 'image/jpeg', 0.8))
    ;(globalThis as unknown as { __thumb: (t: unknown) => void }).__thumb({ path: '/cw_probe/look', jpeg: new Uint8Array(await blob.arrayBuffer()) })
  })
  const thumb = canvas.locator('.react-flow__node', { hasText: 'look' }).getByRole('img', { name: 'look가 지금 그리는 그림' })
  await expect(thumb).toBeVisible()
  await expect.poll(() => thumb.evaluate((el) => (el as unknown as { naturalWidth: number }).naturalWidth)).toBe(160)
  await canvas.locator('.react-flow__node', { hasText: 'turn' }).click()
  const params = page.getByLabel('turn 매개변수')
  await expect(params).toContainText("op('spin')[0] * 36")
  await expect(params).toContainText('mirror')
  await expect(params.getByRole('button', { name: '라이브러리로 뜯기' })).toBeVisible()
  await expect(canvas.locator('.react-flow__node.dependency-node')).toHaveCount(5) // turn을 만드는 것: turn·look·amount·spin·motion (out_picture는 아님)
  await page.screenshot({ path: 'test-results/td-structure.png' })
  // UX-MULTISELECT(TD 구조): Ctrl+클릭 = 위쪽 단계를 함께 뜯을 것에 더하기/빼기, 아래쪽 단계를 누르면 그것이 새 기준
  await canvas.locator('.react-flow__node', { hasText: 'look' }).click({ modifiers: ['Control'] })
  await expect(params.getByRole('checkbox', { name: /look/ })).toBeChecked()
  await expect(canvas.locator('.react-flow__node.selected')).toHaveCount(2)
  await canvas.locator('.react-flow__node', { hasText: 'look' }).click({ modifiers: ['Control'] })
  await expect(params.getByRole('checkbox', { name: /look/ })).not.toBeChecked()
  await canvas.locator('.react-flow__node', { hasText: 'look' }).click({ modifiers: ['Shift'] })
  await canvas.locator('.react-flow__node', { hasText: 'out_picture' }).click({ modifiers: ['Control'] })
  const outParams = page.getByLabel('out_picture 매개변수')
  await expect(outParams.getByRole('checkbox', { name: /turn/ })).toBeChecked()
  await expect(outParams.getByRole('checkbox', { name: /look/ })).toBeChecked()
  await expect(outParams.getByRole('checkbox', { name: /spin/ })).not.toBeChecked()
  await expect(canvas.locator('.react-flow__node.selected')).toHaveCount(3)
  await canvas.locator('.react-flow__node', { hasText: 'turn' }).click() // 그냥 클릭 = 하나만
  await expect(canvas.locator('.react-flow__node.selected')).toHaveCount(1)
  await canvas.locator('.react-flow__node', { hasText: 'amount' }).click()
  await canvas.locator('.react-flow__node', { hasText: 'motion' }).click({ modifiers: ['Control'] }) // amount를 만드는 흐름에 없음
  await expect(page.getByLabel('amount 매개변수')).toContainText('한 조각으로 함께 뜯을 수 없어요')
  await canvas.locator('.react-flow__node', { hasText: 'turn' }).click()
  // 이 단계를 결과 화면에서 보기 → TD에 그 경로만 요청, 카드 표시가 옮겨 감, 원래 결과로 돌아가기
  const views = () => page.evaluate(() => (globalThis as unknown as { __views?: unknown[] }).__views ?? [])
  await params.getByRole('button', { name: '결과 화면에서 이 단계 보기' }).click()
  await expect.poll(views).toEqual(['/cw_probe/turn'])
  await expect(canvas.locator('.react-flow__node', { hasText: 'turn' }).locator('.td-root')).toHaveCount(1)
  await expect(canvas.locator('.react-flow__node', { hasText: 'out_picture' }).locator('.td-root')).toHaveCount(0)
  await expect(params).toContainText('지금 결과 화면에 이 단계가 보여요')
  await canvas.locator('.react-flow__node', { hasText: 'amount' }).click() // CHOP: 화면에 보일 수 없으니 보기 단추 없음
  await expect(page.getByLabel('amount 매개변수').getByRole('button', { name: '결과 화면에서 이 단계 보기' })).toHaveCount(0)
  await page.getByLabel('amount 매개변수').getByRole('button', { name: '원래 결과로 돌아가기' }).click()
  await expect.poll(views).toEqual(['/cw_probe/turn', null])
  // 우리 구조로 돌아가면 우리 그래프가 그대로 있다
  await tabs.getByRole('button', { name: '우리 구조' }).click()
  await expect(page.getByTestId('structure-canvas').locator('.react-flow__node')).toHaveCount(5)
})

test('Max와 실시간으로 잇기: TD·Blender와 따로 켜지고, 우리 값은 Max로, Max의 from_max 값은 적용만 한다', async ({ page }) => {
  await page.addInitScript(() => {
    const w = globalThis as unknown as { __osc: { target: string; value: number }[]; __max?: (v: number) => void; creativeConnections: unknown }
    w.__osc = []
    const no = () => Promise.reject(new Error('not in this test'))
    w.creativeConnections = Object.freeze({
      askLocalAI: no, blenderRequest: no,
      sendOsc: (x: { target: string; value: number }) => { w.__osc.push(x); return Promise.resolve({ status: 'sent-unconfirmed', ...x }) },
      startMaxLink: () => Promise.resolve({ status: 'listening', port: 7413 }), stopMaxLink: () => Promise.resolve({ status: 'stopped' }),
      onMaxValue: (cb: (v: number) => void) => { w.__max = cb; return () => { w.__max = undefined } },
    })
  })
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByText('외부 프로그램 연결 · Max / TouchDesigner / Blender').click()
  await expect(page.getByRole('button', { name: /^TouchDesigner 잇기/ })).toBeDisabled()
  await expect(page.getByRole('button', { name: /^Blender 잇기/ })).toBeDisabled()
  await page.getByRole('button', { name: 'Max 잇기 시작' }).click()
  await expect(page.getByRole('button', { name: 'Max 잇기 멈추기' })).toHaveAttribute('aria-pressed', 'true')
  const osc = () => page.evaluate(() => (globalThis as unknown as { __osc: { target: string; value: number }[] }).__osc)
  await expect.poll(osc).toContainEqual({ target: 'max', value: 0.6 })
  const before = (await osc()).length
  await page.evaluate(() => (globalThis as unknown as { __max: (v: number) => void }).__max(0.1))
  await page.getByRole('button', { name: 'Mapper', exact: true }).click()
  await expect(page.getByRole('spinbutton', { name: 'Amount 값' })).toHaveValue('0.1')
  await expect(page.getByText(/Max에서 받음 · 0\.10/)).toBeVisible()
  await appRuns(page, 0.3)
  expect(await osc()).toHaveLength(before)
  expect((await osc()).every((m) => m.target === 'max')).toBe(true) // TD로는 아무것도 안 나감
})

test('PICTURE-BADGE-WRONG(real-app): TD 결과 안에 Blender 화면이 합쳐지면 제목 줄이 그렇다고 말한다', async ({ page }) => {
  await page.addInitScript(() => {
    const w = globalThis as unknown as { __td?: (b: Uint8Array) => void; __bl?: (f: unknown) => void; __s?: (s: unknown) => void; creativeConnections: unknown }
    const no = () => Promise.reject(new Error('not in this test'))
    w.creativeConnections = Object.freeze({
      askLocalAI: no, sendOsc: no, blenderRequest: no,
      startTdPicture: () => Promise.resolve({ status: 'listening', port: 7421 }), stopTdPicture: () => Promise.resolve({ status: 'stopped' }),
      onTdFrame: (cb: (b: Uint8Array) => void) => { w.__td = cb; return () => { w.__td = undefined } },
      onTdStructure: (cb: (s: unknown) => void) => { w.__s = cb; return () => undefined },
      startBlenderPicture: () => Promise.resolve({ status: 'listening', port: 7422 }), stopBlenderPicture: () => Promise.resolve({ status: 'stopped' }),
      onBlenderFrame: (cb: (f: unknown) => void) => { w.__bl = cb; return () => { w.__bl = undefined } },
      blenderToTd: (x: { on: boolean }) => Promise.resolve({ on: x.on, sent: 0, dropped: 0 }),
    })
  })
  await page.goto('/?start=example'); await recordedAtLeast(page, 0.5)
  await page.evaluate(() => (globalThis as unknown as { __s: (s: unknown) => void }).__s({ v: 1, root: '/cw_probe/out_picture', ops: [
    { path: '/cw_probe/out_picture', name: 'out_picture', type: 'nullTOP', family: 'TOP', x: 400, y: 0, inputs: ['/cw_probe/combine'], refs: [], pars: [] },
    { path: '/cw_probe/combine', name: 'combine', type: 'compositeTOP', family: 'TOP', x: 200, y: 0, inputs: ['/cw_probe/from_blender'], refs: [], pars: [] },
    { path: '/cw_probe/from_blender', name: 'from_blender', type: 'scriptTOP', family: 'TOP', x: 0, y: 0, inputs: [], refs: [], pars: [] },
  ] }))
  const pump = page.evaluate(async () => {
    type Canvas = { width: number; height: number; getContext(k: '2d'): { fillStyle: string; fillRect(x: number, y: number, w: number, h: number): void }; toBlob(cb: (b: Blob | null) => void, type: string, q: number): void }
    const c = (globalThis as unknown as { document: { createElement(t: 'canvas'): Canvas } }).document.createElement('canvas'); c.width = 64; c.height = 36
    c.getContext('2d').fillStyle = '#00ff00'; c.getContext('2d').fillRect(0, 0, 64, 36)
    const bytes = new Uint8Array(await (await new Promise<Blob>((ok) => c.toBlob((b: Blob | null) => ok(b!), 'image/jpeg', 0.8))).arrayBuffer())
    const rgba = new Uint8Array(64 * 36 * 4).fill(255)
    const end = performance.now() + 4000
    while (performance.now() < end) {
      const g = globalThis as unknown as { __td?: (b: Uint8Array) => void; __bl?: (f: unknown) => void }
      g.__td?.(bytes); g.__bl?.({ width: 64, height: 36, rgba }); await new Promise((r) => setTimeout(r, 40))
    }
  })
  await expect(page.locator('.mock-badge')).toContainText('TouchDesigner 실제 화면(Blender 화면이 TD 안에서 합쳐짐)')
  // BACKGROUND-BUILD-01: 결과 화면은 하나 — 프로그램별로 고르는 단추 없음
  await expect(page.getByRole('navigation', { name: '앞에 보일 외부 화면' })).toHaveCount(0)
  await pump
})

test('Blender 실제 화면: 압축 없는 RGBA를 바로 세워 보여 주고, TD와 둘 다 오면 TD(합친 최종) 하나만 보인다 (VISUAL-01 → BACKGROUND-BUILD-01)', async ({ page }) => {
  await page.addInitScript(() => {
    const w = globalThis as unknown as { __td?: (b: Uint8Array) => void; __bl?: (f: unknown) => void; creativeConnections: unknown }
    const no = () => Promise.reject(new Error('not in this test'))
    w.creativeConnections = Object.freeze({
      askLocalAI: no, sendOsc: no, blenderRequest: no,
      startTdPicture: () => Promise.resolve({ status: 'listening', port: 7421 }), stopTdPicture: () => Promise.resolve({ status: 'stopped' }),
      onTdFrame: (cb: (b: Uint8Array) => void) => { w.__td = cb; return () => { w.__td = undefined } },
      startBlenderPicture: () => Promise.resolve({ status: 'listening', port: 7422 }), stopBlenderPicture: () => Promise.resolve({ status: 'stopped' }),
      onBlenderFrame: (cb: (f: unknown) => void) => { w.__bl = cb; return () => { w.__bl = undefined } },
    })
  })
  await page.goto('/?start=example'); await recordedAtLeast(page, 0.6)
  const stage = page.getByRole('region', { name: '결과 전용 화면' }), blender = page.getByTestId('blender-picture'), td = page.getByTestId('td-picture')
  // Blender: 아래 절반 파랑·위 절반 빨강을 GPU 순서(아래 줄부터)로 보낸다 → 화면에서는 위가 빨강이어야 한다
  const pumpBlender = (ms: number) => page.evaluate(async (ms) => {
    const W = 64, H = 36, rgba = new Uint8Array(W * H * 4)
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 4, top = y >= H / 2; rgba[i] = top ? 255 : 0; rgba[i + 2] = top ? 0 : 255; rgba[i + 3] = 255 }
    const end = performance.now() + ms
    while (performance.now() < end) { (globalThis as unknown as { __bl?: (f: unknown) => void }).__bl?.({ width: W, height: H, rgba }); await new Promise((r) => setTimeout(r, 66)) }
  }, ms)
  const p1 = pumpBlender(6000)
  await expect(stage.getByRole('status', { name: 'Blender 화면 상태' })).toHaveAttribute('data-status', 'showing')
  await expect(blender).toBeVisible()
  await expect(blender).toHaveAttribute('data-frame-size', '64x36')
  await expect(page.locator('.mock-badge')).toContainText('Blender 실제 화면')
  const colorAt = (fy: number) => blender.evaluate((node, fy) => {
    const el = node as unknown as { width: number; height: number; getContext(k: '2d'): { getImageData(x: number, y: number, w: number, h: number): { data: Uint8ClampedArray } } }
    const d = el.getContext('2d').getImageData(el.width >> 1, Math.round(el.height * fy), 1, 1).data; return [d[0]!, d[2]!]
  }, fy)
  // 그림이 막 바뀌는 순간을 재면 섞인 값(예: 빨강 71)이 나올 수 있어(전체 검사에서 한 번 봄) 자리 잡을 때까지 다시 잰다
  await expect.poll(async () => { const [r, b] = await colorAt(0.4); return r > 200 && b < 60 }, { timeout: 3000 }).toBe(true)   // 위 = 빨강
  await expect.poll(async () => { const [r, b] = await colorAt(0.6); return r < 60 && b > 200 }, { timeout: 3000 }).toBe(true)   // 아래 = 파랑
  // 크기가 맞지 않는 프레임은 그리지 않는다
  await page.evaluate(() => (globalThis as unknown as { __bl: (f: unknown) => void }).__bl({ width: 64, height: 36, rgba: new Uint8Array(10) }))
  // TD도 오면: 고르는 단추가 생기고 기본은 TD가 앞
  const pumpTd = page.evaluate(async () => {
    type Canvas = { width: number; height: number; getContext(k: '2d'): { fillStyle: string; fillRect(x: number, y: number, w: number, h: number): void }; toBlob(cb: (b: Blob | null) => void, type: string, q: number): void }
    const c = (globalThis as unknown as { document: { createElement(t: 'canvas'): Canvas } }).document.createElement('canvas'); c.width = 64; c.height = 36
    const g = c.getContext('2d'); g.fillStyle = '#00ff00'; g.fillRect(0, 0, 64, 36)
    const bytes = new Uint8Array(await (await new Promise<Blob>((ok) => c.toBlob((b: Blob | null) => ok(b!), 'image/jpeg', 0.8))).arrayBuffer())
    const end = performance.now() + 5000
    while (performance.now() < end) { (globalThis as unknown as { __td?: (b: Uint8Array) => void }).__td?.(bytes); await new Promise((r) => setTimeout(r, 33)) }
  })
  // BACKGROUND-BUILD-01(사용자 2026-11-08 "결과 창에는 하나의 완성된 결과물만"): TD도 오면 TD(합친 최종) 하나만 — 고르기·겹치기 단추 없음
  const sw = page.getByRole('navigation', { name: '앞에 보일 외부 화면' })
  await expect(td).toBeVisible(); await expect(blender).toBeHidden()
  await expect(sw).toHaveCount(0)
  await expect(page.locator('.mock-badge')).toContainText('TouchDesigner 실제 화면')
  await page.screenshot({ path: 'test-results/blender-picture.png' })
  await Promise.all([p1, pumpTd])
  await expect(stage.getByRole('status', { name: 'TouchDesigner 화면 상태' })).toHaveAttribute('data-status', 'waiting', { timeout: 4000 })
  await expect(sw).toHaveCount(0)
})

test('Blender 실제 구조: 물체·부모·모디파이어 순서·드라이버 참조를 TD 구조와 따로 보고, 모디파이어 숫자는 바꾸고 실행 취소한다(벡터는 읽기만)', async ({ page }) => {
  await page.addInitScript(() => {
    const w = globalThis as unknown as { __bs?: (s: unknown) => void; __sets: unknown[]; creativeConnections: unknown }
    w.__sets = []
    const no = () => Promise.reject(new Error('not in this test'))
    w.creativeConnections = Object.freeze({
      askLocalAI: no, sendOsc: no, blenderRequest: no,
      startBlenderPicture: () => Promise.resolve({ status: 'listening', port: 7422 }), stopBlenderPicture: () => Promise.resolve({ status: 'stopped' }),
      onBlenderFrame: () => () => undefined,
      onBlenderStructure: (cb: (s: unknown) => void) => { w.__bs = cb; return () => { w.__bs = undefined } },
      blenderSet: (x: { confirm?: true; expect?: unknown }) => { const { confirm, expect, ...y } = x; void expect; w.__sets.push(y); return Promise.resolve({ status: confirm ? 'applied' : 'sent' }) }, // EXT-ACK-01: 한 번 바꾸기는 TD/Blender가 적용했다고 답함
    })
  })
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '구조', exact: true }).click()
  const o = (path: string, name: string, type: string, family: string, x: number, y: number, inputs: string[], refs: string[], pars: unknown[]) => ({ path, name, type, family, x, y, inputs, refs, pars })
  await page.evaluate((s) => (globalThis as unknown as { __bs: (s: unknown) => void }).__bs(s), { v: 1, root: '/Scene', ops: [
    o('/Control_Empty', 'Control Empty', 'EMPTY', 'OBJ', 0, 0, [], [], []),
    o('/Cube.001', 'Cube.001', 'MESH', 'OBJ', 0, -260, ['/Control_Empty'], ['/Control_Empty'], [{ name: 'location', label: 'Location', value: '1, 2, 3', mode: 'constant' }, { name: 'modifiers__Wave_1___height', label: 'driver modifiers["Wave 1"].height', value: '', mode: 'expression', expr: 'var * 0.5' }]),
    o('/Cube.001/Subdivision', 'Subdivision', 'SUBSURF', 'MOD', 220, -260, ['/Cube.001'], [], [{ name: 'levels', label: 'Levels', value: 2, mode: 'constant' }]),
    o('/Cube.001/Wave_1', 'Wave 1', 'WAVE', 'MOD', 440, -260, ['/Cube.001/Subdivision'], [], []),
    o('/Scene', 'Scene', 'SCENE', 'COMP', 660, -130, ['/Control_Empty', '/Cube.001/Wave_1'], [], []),
  ] })
  const tabs = page.getByRole('navigation', { name: '구조 고르기' })
  await expect(tabs.getByRole('button', { name: /TouchDesigner 실제 구조/ })).toHaveCount(0) // TD 구조는 아직 안 왔다
  await tabs.getByRole('button', { name: 'Blender 실제 구조' }).click()
  const canvas = page.getByTestId('blender-structure-canvas')
  await expect(canvas.locator('.react-flow__node')).toHaveCount(5)
  await expect(canvas.locator('.react-flow__edge')).toHaveCount(6) // 부모 1 + 드라이버 참조 1(같은 쌍이어도 종류가 달라 따로) + 모디파이어 2 + 장면 2
  await canvas.locator('.react-flow__node', { hasText: 'Cube.001' }).first().click()
  const params = page.getByLabel('Cube.001 매개변수')
  await expect(params).toContainText('var * 0.5')
  await expect(params.getByRole('button', { name: '라이브러리로 뜯기' })).toBeVisible()
  await expect(params.getByRole('button', { name: /결과 화면/ })).toHaveCount(0) // 단계 보기는 TD만
  await page.screenshot({ path: 'test-results/blender-structure.png' })
  await expect(params.getByLabel('Location 값')).toHaveCount(0) // 벡터는 읽기만
  await canvas.locator('.react-flow__node', { hasText: 'Subdivision' }).click()
  const sub = page.getByLabel('Subdivision 매개변수')
  await sub.getByLabel('Levels 값').fill('3'); await sub.getByLabel('Levels 값').press('Enter')
  const sets = () => page.evaluate(() => (globalThis as unknown as { __sets: unknown[] }).__sets)
  await expect.poll(sets).toEqual([{ path: '/Cube.001/Subdivision', par: 'levels', value: 3 }])
  await expect(sub).toContainText('Blender가 적용했다고 답했어요')
  const undoBtn = page.getByRole('button', { name: '실행 취소' })
  await expect(undoBtn).toHaveAttribute('title', 'Blender Levels')
  await undoBtn.click()
  await expect.poll(sets).toEqual([{ path: '/Cube.001/Subdivision', par: 'levels', value: 3 }, { path: '/Cube.001/Subdivision', par: 'levels', value: 2 }])
  // real-app 2026-11-07: 되돌린 뒤 안내가 "실행 취소로 되돌리기"라고 나왔다 → 되돌린 뒤에는 다시 실행으로
  await expect(page.getByText('실행 취소: Levels · Blender가 적용했다고 답했어요 · 다시 실행으로 되돌리기')).toBeVisible()
})

test('결과 화면 → 실제 구조: TD 그림이 보일 때 "이 화면을 만드는 실제 구조 보기"로 TD 구조 탭이 바로 열린다', async ({ page }) => {
  await page.addInitScript(() => {
    const w = globalThis as unknown as { __td?: (b: Uint8Array) => void; __s?: (s: unknown) => void; creativeConnections: unknown }
    const no = () => Promise.reject(new Error('not in this test'))
    w.creativeConnections = Object.freeze({
      askLocalAI: no, sendOsc: no, blenderRequest: no,
      startTdPicture: () => Promise.resolve({ status: 'listening', port: 7421 }), stopTdPicture: () => Promise.resolve({ status: 'stopped' }),
      onTdFrame: (cb: (b: Uint8Array) => void) => { w.__td = cb; return () => undefined },
      onTdStructure: (cb: (s: unknown) => void) => { w.__s = cb; return () => undefined },
      tdView: (x: { path: string | null }) => { ((w as unknown as { __views: unknown[] }).__views ??= []).push(x.path); return Promise.resolve({ status: 'sent', path: x.path }) },
    })
  })
  await page.goto('/?start=example'); await recordedAtLeast(page, 0.5)
  await page.evaluate(() => (globalThis as unknown as { __s: (s: unknown) => void }).__s({ v: 1, root: '/cw_probe/out_picture', ops: [
    { path: '/cw_probe/out_picture', name: 'out_picture', type: 'nullTOP', family: 'TOP', x: 220, y: 0, inputs: ['/cw_probe/look'], refs: [], pars: [] },
    { path: '/cw_probe/look', name: 'look', type: 'noiseTOP', family: 'TOP', x: 0, y: 0, inputs: [], refs: [], pars: [] },
  ] }))
  const button = page.getByRole('button', { name: '이 화면을 만드는 실제 구조 보기' })
  await expect(button).toHaveCount(0) // TD 그림이 아직 안 보임
  const pump = page.evaluate(async () => {
    type Canvas = { width: number; height: number; getContext(k: '2d'): { fillStyle: string; fillRect(x: number, y: number, w: number, h: number): void }; toBlob(cb: (b: Blob | null) => void, type: string, q: number): void }
    const c = (globalThis as unknown as { document: { createElement(t: 'canvas'): Canvas } }).document.createElement('canvas'); c.width = 64; c.height = 36
    c.getContext('2d').fillStyle = '#ff00ff'; c.getContext('2d').fillRect(0, 0, 64, 36)
    const bytes = new Uint8Array(await (await new Promise<Blob>((ok) => c.toBlob((b: Blob | null) => ok(b!), 'image/jpeg', 0.8))).arrayBuffer())
    const end = performance.now() + 2000
    while (performance.now() < end) { (globalThis as unknown as { __td?: (b: Uint8Array) => void }).__td?.(bytes); await new Promise((r) => setTimeout(r, 33)) }
  })
  await expect(button).toBeVisible()
  // 단계 띠: 왼쪽→오른쪽(look → out_picture), 누르면 그 단계를 크게, 원래 결과를 누르면 돌아감
  const strip = page.getByRole('navigation', { name: 'TouchDesigner 단계 띠' })
  await expect(strip.getByRole('button')).toHaveCount(2)
  await expect(strip.getByRole('button').first()).toContainText('look')
  await expect(strip.getByRole('button', { name: /out_picture/ })).toHaveAttribute('aria-pressed', 'true')
  await strip.getByRole('button', { name: /look/ }).click()
  await expect(strip.getByRole('button', { name: /look/ })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('status', { name: 'TouchDesigner 화면 상태' })).toContainText('look 단계 보는 중')
  await page.screenshot({ path: 'test-results/td-filmstrip.png' })
  await strip.getByRole('button', { name: /out_picture/ }).click()
  await expect.poll(() => page.evaluate(() => (globalThis as unknown as { __views?: unknown[] }).__views)).toEqual(['/cw_probe/look', null])
  await button.click()
  await expect(page.getByRole('button', { name: '구조', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('button', { name: 'TouchDesigner 실제 구조' })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByTestId('td-structure-canvas').locator('.react-flow__node')).toHaveCount(2)
  await pump
})

test('TD 화면 품질: 외부 연결에서 고르면 TD로 보내고, 다시 켜도 기억한다', async ({ page }) => {
  await page.addInitScript(() => {
    const w = globalThis as unknown as { __q: string[]; creativeConnections: unknown }
    w.__q = []
    const no = () => Promise.reject(new Error('not in this test'))
    w.creativeConnections = Object.freeze({ askLocalAI: no, sendOsc: no, blenderRequest: no,
      startTdPicture: () => Promise.resolve({ status: 'listening', port: 7421 }), stopTdPicture: () => Promise.resolve({ status: 'stopped' }), onTdFrame: () => () => undefined,
      tdQuality: (x: { level: string }) => { w.__q.push(x.level); return Promise.resolve({ status: 'sent', level: x.level }) } })
  })
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByText('외부 프로그램 연결 · Max / TouchDesigner / Blender').click()
  const select = page.getByRole('combobox', { name: 'TouchDesigner 화면 품질' })
  await expect(select).toHaveValue('high') // BACKGROUND-BUILD-01: 기본 high("TD로 보면 화질이 개구려짐")
  await select.selectOption('low')
  await expect.poll(() => page.evaluate(() => (globalThis as unknown as { __q: string[] }).__q)).toEqual(['low'])
  await page.reload()
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByText('외부 프로그램 연결 · Max / TouchDesigner / Blender').click()
  await expect(page.getByRole('combobox', { name: 'TouchDesigner 화면 품질' })).toHaveValue('low')
})

test('A2 뜯기: TD 구조에서 단계를 골라 위쪽 단계를 함께 넣어 라이브러리 "외부 조각"으로, 그림·바깥 연결을 기억하고 다시 켜도 남는다', async ({ page }) => {
  await page.addInitScript(() => {
    const w = globalThis as unknown as { __s?: (s: unknown) => void; __t?: (t: unknown) => void; creativeConnections: unknown }
    const no = () => Promise.reject(new Error('not in this test'))
    w.creativeConnections = Object.freeze({
      askLocalAI: no, sendOsc: no, blenderRequest: no,
      startTdPicture: () => Promise.resolve({ status: 'listening', port: 7421 }), stopTdPicture: () => Promise.resolve({ status: 'stopped' }),
      onTdFrame: () => () => undefined,
      onTdStructure: (cb: (s: unknown) => void) => { w.__s = cb; return () => undefined },
      onTdThumb: (cb: (t: unknown) => void) => { w.__t = cb; return () => undefined },
    })
  })
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '구조', exact: true }).click()
  const P = (n: string) => `/cw_probe/${n}`
  const op = (name: string, type: string, family: string, x: number, inputs: string[], refs: string[]) => ({ path: P(name), name, type, family, x, y: 0, inputs: inputs.map(P), refs: refs.map(P), pars: [{ name: 'k', label: 'K', value: 1, mode: 'constant' }] })
  await page.evaluate(async (s) => {
    const w = globalThis as unknown as { __s: (s: unknown) => void; __t: (t: unknown) => void; document: { createElement(t: 'canvas'): { width: number; height: number; getContext(k: '2d'): { fillStyle: string; fillRect(a: number, b: number, c: number, d: number): void }; toBlob(cb: (b: Blob | null) => void, t: string, q: number): void } } }
    w.__s(s)
    const c = w.document.createElement('canvas'); c.width = 160; c.height = 90; const g = c.getContext('2d'); g.fillStyle = '#ffaa00'; g.fillRect(0, 0, 160, 90)
    const jpeg = new Uint8Array(await (await new Promise<Blob>((ok) => c.toBlob((b) => ok(b!), 'image/jpeg', 0.8))).arrayBuffer())
    w.__t({ path: '/cw_probe/turn', jpeg })
  }, { v: 1, root: P('out'), ops: [op('out', 'nullTOP', 'TOP', 440, ['turn'], []), op('turn', 'transformTOP', 'TOP', 220, ['look'], ['spin']), op('look', 'noiseTOP', 'TOP', 0, [], []), op('spin', 'speedCHOP', 'CHOP', 0, [], [])] })
  await page.getByRole('navigation', { name: '구조 고르기' }).getByRole('button', { name: /TouchDesigner 실제 구조/ }).click()
  await page.getByTestId('td-structure-canvas').locator('.react-flow__node', { hasText: 'turn' }).click()
  const params = page.getByLabel('turn 매개변수')
  await params.getByRole('checkbox', { name: /look/ }).check()
  await params.getByRole('button', { name: '라이브러리로 뜯기' }).click()
  await expect(params).toContainText('뜯었어요 · turn (transformTOP) · 단계 2개 · 바깥 연결 1곳') // spin 참조만 바깥
  // 라이브러리에 외부 조각으로
  await page.getByRole('button', { name: '결과', exact: true }).click()
  await page.getByRole('button', { name: '라이브러리', exact: true }).click()
  const drawer = page.getByRole('complementary', { name: '라이브러리' })
  const ext = drawer.getByRole('region', { name: '외부 조각' }).getByRole('button', { name: /turn \(transformTOP\) · TouchDesigner 조각 · 단계 2개/ })
  await expect(ext).toBeVisible()
  await expect(ext.locator('img.library-ext-thumb')).toHaveAttribute('src', /^data:image\/jpeg;base64,/)
  // Q-10: 담긴 것·안 담긴 것(평소 접힘)
  const fid = drawer.getByRole('region', { name: '외부 조각' }).locator('details.library-fidelity')
  await expect(fid).not.toHaveAttribute('open', '')
  await fid.locator('summary').click()
  await expect(fid).toContainText('단계 2개')
  await expect(fid).toContainText('실행 중 상태(피드백·누적·시뮬레이션의 지금 값) — 꽂으면 처음부터 다시 계산')
  await expect(fid).toContainText('식이 가리키던 밖의 단계 1곳 — 원래 자리를 그대로 가리킴')
  // Q-10 · CUT-01: Closure — 요구 → 지금 채우는 것, 원본 계보, 편집/실행/재현(재현은 측정 전엔 "확인 안 됨")
  await expect(fid.getByTestId('closure-validity')).toContainText('편집 가능 · 꽂기(실행) 지금 구조에 꽂을 수 있음 · 재현 확인 안 됨')
  await expect(fid.getByRole('list', { name: '이 조각이 바깥에 요구하는 것' })).toContainText('식이 /cw_probe/spin을(를) 읽음 → 원래 자리 /cw_probe/spin(지금 있음)')
  await expect(fid).toContainText('원본 그대로')
  await page.screenshot({ path: 'test-results/a2-library.png' })
  // 다시 켜도 남는다
  await page.reload()
  await page.getByRole('button', { name: '라이브러리', exact: true }).click()
  await expect(drawer.getByRole('button', { name: /turn \(transformTOP\) · TouchDesigner 조각/ })).toBeVisible()
  // 지우기 → 되돌리기
  await drawer.getByRole('button', { name: /turn \(transformTOP\)/ }).focus(); await page.keyboard.press('Delete')
  await expect(drawer.getByRole('region', { name: '외부 조각' })).toHaveCount(0)
  await page.getByRole('button', { name: '되돌리기' }).click()
  await expect(drawer.getByRole('button', { name: /turn \(transformTOP\)/ })).toBeVisible()
})

test('A3 TD 값 바꾸기: 고정 값만 바꿀 수 있고(식은 잠김), 바꾸기 전 값이 기록돼 앱 실행 취소·다시 실행으로 TD에 되돌려 보낸다', async ({ page }) => {
  await page.addInitScript(() => {
    const w = globalThis as unknown as { __s?: (s: unknown) => void; __sets: unknown[]; creativeConnections: unknown }
    w.__sets = []
    const no = () => Promise.reject(new Error('not in this test'))
    w.creativeConnections = Object.freeze({
      askLocalAI: no, sendOsc: no, blenderRequest: no,
      startTdPicture: () => Promise.resolve({ status: 'listening', port: 7421 }), stopTdPicture: () => Promise.resolve({ status: 'stopped' }),
      onTdFrame: () => () => undefined,
      onTdStructure: (cb: (s: unknown) => void) => { w.__s = cb; return () => undefined },
      onTdThumb: () => () => undefined,
      tdView: () => Promise.resolve({ status: 'sent' }),
      tdSet: (x: { confirm?: true; expect?: unknown }) => { const { confirm, expect, ...y } = x; void expect; w.__sets.push(y); return Promise.resolve({ status: confirm ? 'applied' : 'sent' }) }, // EXT-ACK-01: 한 번 바꾸기는 TD/Blender가 적용했다고 답함
    })
  })
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '구조', exact: true }).click()
  const P = (n: string) => `/cw_probe/${n}`
  const snap = (value0: number, on: boolean) => ({ v: 1, root: P('look'), ops: [
    { path: P('look'), name: 'look', type: 'noiseTOP', family: 'TOP', x: 0, y: 0, inputs: [], refs: [P('amount')], pars: [{ name: 'period', label: 'Period', value: 2.04, mode: 'expression', expr: "0.6 + 2.4 * op('amount')[0]" }, { name: 'mono', label: 'Monochrome', value: on, mode: 'constant' }] },
    { path: P('amount'), name: 'amount', type: 'constantCHOP', family: 'CHOP', x: 0, y: 200, inputs: [], refs: [], pars: [{ name: 'value0', label: 'Value 0', value: value0, mode: 'constant' }, { name: 'name0', label: 'Name 0', value: 'chan1', mode: 'constant' }] },
  ] })
  const send = (s: unknown) => page.evaluate((x) => (globalThis as unknown as { __s: (s: unknown) => void }).__s(x), s)
  await send(snap(0.6, false))
  await page.getByRole('navigation', { name: '구조 고르기' }).getByRole('button', { name: /TouchDesigner 실제 구조/ }).click()
  const canvas = page.getByTestId('td-structure-canvas')
  const sets = () => page.evaluate(() => (globalThis as unknown as { __sets: unknown[] }).__sets)
  // 식은 잠겨 있고 입력칸이 없다
  await canvas.locator('.react-flow__node', { hasText: 'look' }).click()
  const look = page.getByLabel('look 매개변수')
  await expect(look.getByLabel('Period 값')).toHaveCount(0)
  await expect(look).toContainText('🔒')
  // 켜고 끄는 값
  await look.getByLabel('Monochrome 값').click() // 체크 표시는 TD가 실제로 바꿔 돌려줄 때 바뀐다(진짜 값만 보여 줌)
  await expect.poll(sets).toEqual([{ path: P('look'), par: 'mono', value: true }])
  // 숫자 값 + 글자 값은 읽기 전용
  await canvas.locator('.react-flow__node', { hasText: 'amount' }).click()
  const amount = page.getByLabel('amount 매개변수')
  await expect(amount.getByLabel('Name 0 값')).toHaveCount(0)
  await amount.getByLabel('Value 0 값').fill('0.25')
  await amount.getByLabel('Value 0 값').press('Enter')
  await expect.poll(sets).toHaveLength(2)
  expect((await sets())[1]).toEqual({ path: P('amount'), par: 'value0', value: 0.25 })
  await send(snap(0.25, true)) // TD가 바꾼 뒤 새 구조
  await expect(amount.getByLabel('Value 0 값')).toHaveValue('0.25')
  // 앱 실행 취소: 나중 것(Value 0)부터 바꾸기 전 값으로
  const undoBtn = page.getByRole('button', { name: '실행 취소' })
  await expect(undoBtn).toHaveAttribute('title', 'TouchDesigner Value 0')
  await undoBtn.click()
  await expect.poll(sets).toHaveLength(3)
  expect((await sets())[2]).toEqual({ path: P('amount'), par: 'value0', value: 0.6 })
  await undoBtn.click()
  await expect.poll(sets).toHaveLength(4)
  expect((await sets())[3]).toEqual({ path: P('look'), par: 'mono', value: false })
  // 다시 실행: 가장 최근에 되돌린 것부터
  await page.getByRole('button', { name: '다시 실행' }).click()
  await expect.poll(sets).toHaveLength(5)
  expect((await sets())[4]).toEqual({ path: P('look'), par: 'mono', value: true })
})

test('A4 꽂기: 라이브러리의 TD 조각을 꽂으면 그 실제 구조를 TD로 보내고, 앱 실행 취소로 빼고 다시 실행으로 다시 꽂는다', async ({ page }) => {
  const P = (n: string) => `/cw_probe/${n}`
  const ops = [
    { path: P('turn'), name: 'turn', type: 'transformTOP', family: 'TOP', x: 220, y: 0, inputs: [P('look')], refs: [P('spin')], pars: [{ name: 'rotate', label: 'Rotate', value: 12, mode: 'expression', expr: "op('spin')[0] * 36" }] },
    { path: P('look'), name: 'look', type: 'noiseTOP', family: 'TOP', x: 0, y: 0, inputs: [], refs: [], pars: [{ name: 'mono', label: 'Monochrome', value: true, mode: 'constant' }] },
  ]
  const item = { id: 'ext-test-1', kind: 'external', source: 'td', name: 'turn (transformTOP)', nameEdited: false, folder: '', tags: ['TouchDesigner'], createdAt: 1, rootPath: P('turn'), ops, sockets: [{ kind: 'ref', from: P('spin'), to: P('turn') }] }
  const chop = { ...item, id: 'ext-test-2', name: 'amount (constantCHOP)', rootPath: P('amount'), ops: [{ path: P('amount'), name: 'amount', type: 'constantCHOP', family: 'CHOP', x: 0, y: 0, inputs: [], refs: [], pars: [] }], sockets: [] }
  await page.addInitScript(([lib]) => {
    const w = globalThis as unknown as { __calls: unknown[]; creativeConnections: unknown; localStorage: Storage }
    w.__calls = []
    if (!w.localStorage.getItem('cw.library.v1')) w.localStorage.setItem('cw.library.v1', lib)
    const no = () => Promise.reject(new Error('not in this test'))
    w.creativeConnections = Object.freeze({
      askLocalAI: no, sendOsc: no, blenderRequest: no,
      startTdPicture: () => Promise.resolve({ status: 'listening', port: 7421 }), stopTdPicture: () => Promise.resolve({ status: 'stopped' }),
      onTdFrame: () => () => undefined, onTdStructure: () => () => undefined, onTdThumb: () => () => undefined,
      tdPlug: (x: unknown) => { w.__calls.push(['plug', x]); return Promise.resolve({ status: 'applied' }) },
      tdUnplug: (x: unknown) => { w.__calls.push(['unplug', x]); return Promise.resolve({ status: 'applied' }) },
    })
  }, [JSON.stringify({ version: 1, items: [], externals: [item, chop] })])
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '라이브러리', exact: true }).click()
  const drawer = page.getByRole('complementary', { name: '라이브러리' })
  const calls = () => page.evaluate(() => (globalThis as unknown as { __calls: [string, { id: string; root?: string; ops?: unknown[] }][] }).__calls)
  // CHOP으로 끝나는 조각은 결과 화면에 끼울 수 없다고 정직하게
  await drawer.getByRole('button', { name: 'amount (constantCHOP) TouchDesigner에 꽂기' }).click()
  await expect(page.getByRole('status').filter({ hasText: '그림(TOP)으로 끝나는 조각만' })).toBeVisible()
  expect(await calls()).toEqual([])
  // 그림 조각 꽂기: 실제 구조(식 포함)를 그대로 보낸다 — Q-18: 식이 있으면 TD에서 실행될 식을 먼저 보여 주고 확인
  await drawer.getByRole('button', { name: 'turn (transformTOP) TouchDesigner에 꽂기' }).click()
  const ask = page.getByRole('alertdialog', { name: 'TD에서 실행될 식 확인' })
  await expect(ask).toContainText("turn.rotate = op('spin')[0] * 36")
  await ask.getByRole('button', { name: '꽂지 않기' }).click()
  expect(await calls()).toEqual([]) // 확인 전에는 보내지 않음
  await drawer.getByRole('button', { name: 'turn (transformTOP) TouchDesigner에 꽂기' }).click()
  await ask.getByRole('button', { name: '확인했어요 · 꽂기' }).click()
  await expect(page.getByRole('status').filter({ hasText: '끼웠어요' })).toBeVisible()
  await expect.poll(calls).toHaveLength(1)
  const [kind, sent] = (await calls())[0]
  expect(kind).toBe('plug')
  expect(sent.root).toBe(P('turn'))
  expect(sent.ops).toEqual(ops)
  expect(sent.id).toMatch(/^ext-test-1-[\w]+$/)
  // 앱 실행 취소 = 빼기, 다시 실행 = 같은 것 다시 꽂기 (결과 화면엔 도구가 숨어 있으니 구조 화면에서)
  await page.screenshot({ path: 'test-results/a4-plug.png' })
  await drawer.getByRole('button', { name: '라이브러리 닫기' }).click()
  await page.getByRole('button', { name: '구조', exact: true }).click()
  const undoBtn = page.getByRole('button', { name: '실행 취소' })
  await expect(undoBtn).toHaveAttribute('title', 'TouchDesigner turn (transformTOP) 꽂기')
  await undoBtn.click()
  await expect.poll(calls).toHaveLength(2)
  expect((await calls())[1]).toEqual(['unplug', { id: sent.id }])
  await page.getByRole('button', { name: '다시 실행' }).click()
  await expect.poll(calls).toHaveLength(3)
  expect((await calls())[2]).toEqual(['plug', sent])
})

test('BIND-EDIT-01 채우기 고르기: TD 조각의 바깥 입력을 무엇으로 채울지 라이브러리에서 고르면 그대로 TD로 보내고, 되돌리기·다시 실행도 같은 채우기', async ({ page }) => {
  const P = (n: string) => `/cw_probe/${n}`
  const op = (name: string, type: string, inputs: string[] = []) => ({ path: P(name), name, type, family: 'TOP', x: 0, y: 0, inputs, refs: [], pars: [] as unknown[] })
  const item = { id: 'ext-bind-1', kind: 'external', source: 'td', name: 'turn (transformTOP)', nameEdited: false, folder: '', tags: ['TouchDesigner'], createdAt: 1, rootPath: P('turn'),
    ops: [op('turn', 'transformTOP', [P('look')])], sockets: [{ kind: 'input', from: P('look'), to: P('turn') }] }
  const live = { v: 1, root: P('out_picture'), ops: [op('out_picture', 'nullTOP', [P('turn')]), op('turn', 'transformTOP', [P('look')]), op('look', 'noiseTOP'), op('grain', 'noiseTOP'), op('plug_p_x', 'selectTOP')] }
  await page.addInitScript(([lib]) => {
    const w = globalThis as unknown as { __s?: (s: unknown) => void; __calls: unknown[]; creativeConnections: unknown; localStorage: Storage }
    w.__calls = []
    if (!w.localStorage.getItem('cw.library.v1')) w.localStorage.setItem('cw.library.v1', lib)
    const no = () => Promise.reject(new Error('not in this test'))
    w.creativeConnections = Object.freeze({
      askLocalAI: no, sendOsc: no, blenderRequest: no,
      startTdPicture: () => Promise.resolve({ status: 'listening', port: 7421 }), stopTdPicture: () => Promise.resolve({ status: 'stopped' }),
      onTdFrame: () => () => undefined, onTdThumb: () => () => undefined,
      onTdStructure: (cb: (s: unknown) => void) => { w.__s = cb; return () => undefined },
      tdPlug: (x: unknown) => { w.__calls.push(['plug', x]); return Promise.resolve({ status: 'applied' }) },
      tdUnplug: (x: unknown) => { w.__calls.push(['unplug', x]); return Promise.resolve({ status: 'applied' }) },
    })
  }, [JSON.stringify({ version: 1, items: [], externals: [item] })])
  await page.goto('/?start=example')
  await expect.poll(() => page.evaluate(() => typeof (globalThis as unknown as { __s?: unknown }).__s)).toBe('function')
  await page.evaluate((s) => (globalThis as unknown as { __s: (s: unknown) => void }).__s(s), live)
  await page.getByRole('button', { name: '라이브러리', exact: true }).click()
  const drawer = page.getByRole('complementary', { name: '라이브러리' })
  const fid = drawer.getByRole('region', { name: '외부 조각' }).locator('details.library-fidelity')
  await fid.locator('summary').click()
  const needs = fid.getByRole('list', { name: '이 조각이 바깥에 요구하는 것' })
  await expect(needs).toContainText('turn의 입력 ← /cw_probe/look → 지금 결과(우리 out_picture 앞)') // 처음 정한 대로
  const pick = fid.getByRole('combobox', { name: 'turn의 입력 ← /cw_probe/look 채우기' })
  // 고를 수 있는 것: 처음 정한 대로·지금 결과·원래 자리·비워 두기·지금 구조의 다른 그림 단계 — 우리 출력 줄(out_picture·plug_)은 없음
  await expect(pick.locator('option')).toHaveText(['처음 정한 대로', '지금 결과', '원래 자리 /cw_probe/look', '비워 두기', 'grain (/cw_probe/grain)'])
  await pick.selectOption(P('grain'))
  await expect(needs).toContainText('→ /cw_probe/grain(사람이 고름, 지금 있음)')
  await page.screenshot({ path: 'test-results/bind-edit.png' })
  const calls = () => page.evaluate(() => (globalThis as unknown as { __calls: [string, Record<string, unknown>][] }).__calls)
  await drawer.getByRole('button', { name: 'turn (transformTOP) TouchDesigner에 꽂기' }).click()
  await expect.poll(calls).toHaveLength(1)
  const [, sent] = (await calls())[0]!
  expect(sent.bind).toEqual({ [`${P('turn')}|0`]: P('grain') })
  await drawer.getByRole('button', { name: '라이브러리 닫기' }).click()
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByRole('button', { name: '실행 취소' }).click()
  await expect.poll(calls).toHaveLength(2)
  await page.getByRole('button', { name: '다시 실행' }).click()
  await expect.poll(calls).toHaveLength(3)
  expect((await calls())[2]).toEqual(['plug', sent]) // 같은 채우기로 다시
})

test('A5 여기서부터 다시: TD 구조의 시간 기록에서 지난 순간을 골라 그 값으로 복사본을 만들고, 결과 화면에서 번갈아 보며, 실행 취소로 지운다', async ({ page }) => {
  await page.addInitScript(() => {
    const w = globalThis as unknown as { __s?: (s: unknown) => void; __calls: unknown[]; creativeConnections: unknown }
    w.__calls = []
    const no = () => Promise.reject(new Error('not in this test'))
    w.creativeConnections = Object.freeze({
      askLocalAI: no, sendOsc: no, blenderRequest: no,
      startTdPicture: () => Promise.resolve({ status: 'listening', port: 7421 }), stopTdPicture: () => Promise.resolve({ status: 'stopped' }),
      onTdFrame: () => () => undefined, onTdThumb: () => () => undefined,
      onTdStructure: (cb: (s: unknown) => void) => { w.__s = cb; return () => undefined },
      tdView: (x: unknown) => { w.__calls.push(['view', x]); return Promise.resolve({ status: 'sent' }) },
      tdBranch: (x: unknown) => { w.__calls.push(['branch', x]); return Promise.resolve({ status: 'applied' }) },
      tdUnbranch: (x: unknown) => { w.__calls.push(['unbranch', x]); return Promise.resolve({ status: 'applied' }) },
    })
  })
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '구조', exact: true }).click()
  const P = (n: string) => `/cw_probe/${n}`
  const snap = (rotate: number) => ({ v: 1, root: P('out_picture'), ops: [
    { path: P('out_picture'), name: 'out_picture', type: 'nullTOP', family: 'TOP', x: 200, y: 0, inputs: [P('turn')], refs: [], pars: [] },
    { path: P('turn'), name: 'turn', type: 'transformTOP', family: 'TOP', x: 0, y: 0, inputs: [], refs: [], pars: [{ name: 'rotate', label: 'Rotate', value: rotate, mode: 'constant' }] },
  ] })
  const send = (s: unknown) => page.evaluate((x) => (globalThis as unknown as { __s: (s: unknown) => void }).__s(x), s)
  await send(snap(3)); await send(snap(7)); await send(snap(10))
  await page.getByRole('navigation', { name: '구조 고르기' }).getByRole('button', { name: /TouchDesigner 실제 구조/ }).click()
  const bar = page.getByLabel('TouchDesigner 시간 기록')
  await expect(bar).toContainText('지금 · 기록 3개')
  const calls = () => page.evaluate(() => (globalThis as unknown as { __calls: [string, { id?: string; ops?: { pars: { value: unknown }[] }[]; path?: string | null }][] }).__calls.filter((c) => c[0] !== 'view' || c[1].path !== null))
  // 가장 처음 순간(rotate 3)을 골라 복사본
  await bar.getByRole('slider', { name: '기록된 순간' }).focus(); await page.keyboard.press('Home')
  await expect(bar).toContainText('초 전 · 기록 3개')
  await bar.getByRole('button', { name: '이 순간부터 다시 · 복사본으로' }).click()
  await expect(bar).toContainText('복사본을 만들었어요')
  await expect.poll(calls).toHaveLength(1)
  const [kind, sent] = (await calls())[0]
  expect(kind).toBe('branch')
  expect(sent.ops![1]!.pars[0]!.value).toBe(3) // 그 순간의 값
  // 결과 화면에서 복사본 ↔ 원래 번갈아 보기
  await bar.getByRole('button', { name: '결과 화면에서 이 복사본 보기' }).click()
  const root = `/cw_versions/v_${sent.id}/out_picture`
  await expect.poll(calls).toContainEqual(['view', { path: root }])
  await send(snap(11)) // 새 구조가 와도 복사본 보기는 유지
  await expect(bar.getByRole('button', { name: '원래 결과 보기' })).toBeVisible()
  await page.screenshot({ path: 'test-results/a5-branch.png' })
  // 실행 취소 = 복사본 지우기(보던 중이면 원래 결과로)
  const undoBtn = page.getByRole('button', { name: '실행 취소' })
  await expect(undoBtn).toHaveAttribute('title', /부터 다시$/)
  await undoBtn.click()
  await expect.poll(calls).toContainEqual(['unbranch', { id: sent.id }])
  await expect(bar.getByRole('list', { name: 'TD 복사본' })).toHaveCount(0)
  const all = await page.evaluate(() => (globalThis as unknown as { __calls: [string, { path?: string | null }][] }).__calls)
  expect(all.slice(-2)).toEqual([['unbranch', { id: sent.id }], ['view', { path: null }]])
})

test('TEAR-SEPARATE-01 움직임 따로·빛 따로: 움직임만·빛만 담긴 Blender 조각을 고른 물체에 꽂고(무엇을 다시 만드는지 말함) 실행 취소로 뺀다', async ({ page }) => {
  const keys = [[1, 0], [13, 2], [25, 4]]
  const ext = (id: string, name: string, op: Record<string, unknown>) => ({ id, kind: 'external', source: 'blender', name, nameEdited: false, folder: '', tags: ['Blender'], createdAt: 1, rootPath: op.path, ops: [{ x: 0, y: 0, inputs: [], refs: [], ...op }], sockets: [] })
  const motion = ext('ext-mo', 'Cube motion (ACTION)', { path: '/Cube/cw_motion', name: 'Cube motion', type: 'ACTION', family: 'ANIM', pars: [{ name: 'fps', label: 'fps', value: 24, mode: 'constant' }, { name: 'location_z', label: 'location[2]', value: 0, mode: 'constant', keys }] })
  const lamp = ext('ext-li', 'Lamp light (POINT)', { path: '/Lamp/cw_light', name: 'Lamp light', type: 'POINT', family: 'LIGHT', pars: [{ name: 'energy', label: 'Power', value: 1000, mode: 'constant' }] })
  await page.addInitScript(([lib]) => {
    const w = globalThis as unknown as { __bs?: (s: unknown) => void; __calls: unknown[]; creativeConnections: unknown; localStorage: Storage }
    w.__calls = []
    if (!w.localStorage.getItem('cw.library.v1')) w.localStorage.setItem('cw.library.v1', lib)
    const no = () => Promise.reject(new Error('not in this test'))
    w.creativeConnections = Object.freeze({
      askLocalAI: no, sendOsc: no, blenderRequest: no,
      startBlenderPicture: () => Promise.resolve({ status: 'listening', port: 7422 }), stopBlenderPicture: () => Promise.resolve({ status: 'stopped' }),
      onBlenderFrame: () => () => undefined,
      onBlenderStructure: (cb: (s: unknown) => void) => { w.__bs = cb; return () => undefined },
      blenderPlug: (x: unknown) => { w.__calls.push(['plug', x]); return Promise.resolve({ status: 'applied' }) },
      blenderUnplug: (x: unknown) => { w.__calls.push(['unplug', x]); return Promise.resolve({ status: 'applied' }) },
    })
  }, [JSON.stringify({ version: 1, items: [], externals: [motion, lamp] })])
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '라이브러리', exact: true }).click()
  const drawer = page.getByRole('complementary', { name: '라이브러리' })
  const o = (path: string, name: string) => ({ path, name, type: 'MESH', family: 'OBJ', x: 0, y: 0, inputs: [], refs: [], pars: [] })
  await page.evaluate((s) => (globalThis as unknown as { __bs: (s: unknown) => void }).__bs(s), { v: 1, root: '/Scene', ops: [o('/Cube.001', 'Cube.001'), o('/Sphere', 'Sphere'), { path: '/Scene', name: 'Scene', type: 'SCENE', family: 'COMP', x: 0, y: 0, inputs: [], refs: [], pars: [] }] })
  await expect(drawer.getByTestId('library-ext-motion')).toHaveText('움직임만 · 물체는 함께 오지 않음 — 꽂을 물체를 골라요')
  await expect(drawer.getByTestId('library-ext-light')).toHaveText('빛만 · 자리는 함께 오지 않음 — 놓을 자리의 물체를 골라요')
  await expect(drawer.getByTestId('library-ext-noplug')).toHaveCount(0)
  const calls = () => page.evaluate(() => (globalThis as unknown as { __calls: [string, { id: string; target?: string; ops?: { pars: { keys?: number[][] }[] }[] }][] }).__calls)
  await drawer.getByRole('button', { name: 'Cube motion (ACTION) Blender에 꽂기' }).click()
  const pick = drawer.getByRole('group', { name: 'Cube motion (ACTION) 꽂을 물체' })
  await expect(pick).toContainText('이 물체 모양의 새 물체에 움직임을 키로 넣어요')
  await pick.getByLabel('꽂을 물체').selectOption('Sphere')
  await pick.getByRole('button', { name: '이 물체에 꽂기' }).click()
  await expect(page.getByRole('status').filter({ hasText: '위치·회전·크기 곡선만' })).toBeVisible()
  await expect.poll(calls).toHaveLength(1)
  const sent = (await calls())[0]![1]
  expect(sent.target).toBe('Sphere'); expect(sent.ops![0]!.pars[1]!.keys).toEqual(keys) // 표본 곡선이 그대로 간다
  await drawer.getByRole('button', { name: 'Lamp light (POINT) Blender에 꽂기' }).click()
  const place = drawer.getByRole('group', { name: 'Lamp light (POINT) 꽂을 물체' })
  await expect(place).toContainText('이 물체가 선 자리에 새 빛을 만들어요')
  await place.getByRole('button', { name: '이 물체에 꽂기' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Cube.001의 자리에 새 빛으로 꽂았어요' })).toBeVisible()
  await expect.poll(calls).toHaveLength(2)
  await drawer.getByRole('button', { name: '라이브러리 닫기' }).click()
  await page.getByRole('button', { name: '구조', exact: true }).click()
  const undoBtn = page.getByRole('button', { name: '실행 취소' })
  await undoBtn.click()
  await expect.poll(calls).toContainEqual(['unplug', { id: (await calls())[1]![1].id }])
  await undoBtn.click()
  await expect.poll(calls).toContainEqual(['unplug', { id: sent.id }])
})

test('A4 Blender 꽂기: 모디파이어 조각을 장면의 다른 물체에 새 물체로 꽂고(원래 물체 그대로), 실행 취소로 뺀다', async ({ page }) => {
  const mod = (path: string, name: string, type: string, x: number, inputs: string[], pars: unknown[] = []) => ({ path, name, type, family: 'MOD', x, y: 0, inputs, refs: [], pars })
  const ops = [mod('/Cube.001/Wave_1', 'Wave 1', 'WAVE', 440, ['/Cube.001/Subdivision'], [{ name: 'height', label: 'Height', value: 0.8, mode: 'constant' }]), mod('/Cube.001/Subdivision', 'Subdivision', 'SUBSURF', 220, ['/Cube.001'], [{ name: 'levels', label: 'Levels', value: 3, mode: 'constant' }])]
  const item = { id: 'ext-bl-1', kind: 'external', source: 'blender', name: 'Wave 1 (WAVE)', nameEdited: false, folder: '', tags: ['Blender'], createdAt: 1, rootPath: '/Cube.001/Wave_1', ops, sockets: [{ kind: 'input', from: '/Cube.001', to: '/Cube.001/Subdivision' }] }
  // PLUG-HONEST: 물체만 뜯은 조각(결과에서 물체 줄을 뜯은 것 — 실기기 11-12)은 꽂을 모디파이어가 없다
  const bare = { id: 'ext-bl-2', kind: 'external', source: 'blender', name: 'Cube (MESH)', nameEdited: false, folder: '', tags: ['Blender'], createdAt: 2, rootPath: '/Cube', ops: [{ path: '/Cube', name: 'Cube', type: 'MESH', family: 'OBJ', x: 0, y: 0, inputs: [], refs: [], pars: [] }], sockets: [] }
  await page.addInitScript(([lib]) => {
    const w = globalThis as unknown as { __bs?: (s: unknown) => void; __calls: unknown[]; creativeConnections: unknown; localStorage: Storage }
    w.__calls = []
    if (!w.localStorage.getItem('cw.library.v1')) w.localStorage.setItem('cw.library.v1', lib)
    const no = () => Promise.reject(new Error('not in this test'))
    w.creativeConnections = Object.freeze({
      askLocalAI: no, sendOsc: no, blenderRequest: no,
      startBlenderPicture: () => Promise.resolve({ status: 'listening', port: 7422 }), stopBlenderPicture: () => Promise.resolve({ status: 'stopped' }),
      onBlenderFrame: () => () => undefined,
      onBlenderStructure: (cb: (s: unknown) => void) => { w.__bs = cb; return () => undefined },
      blenderPlug: (x: unknown) => { w.__calls.push(['plug', x]); return Promise.resolve({ status: 'applied' }) },
      blenderUnplug: (x: unknown) => { w.__calls.push(['unplug', x]); return Promise.resolve({ status: 'applied' }) },
    })
  }, [JSON.stringify({ version: 1, items: [], externals: [item, bare] })])
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '라이브러리', exact: true }).click()
  const drawer = page.getByRole('complementary', { name: '라이브러리' })
  // 장면을 받기 전에는 꽂을 물체를 고를 수 없으니 단추가 없다
  await expect(drawer.getByRole('button', { name: 'Wave 1 (WAVE) Blender에 꽂기' })).toHaveCount(0)
  const o = (path: string, name: string) => ({ path, name, type: 'MESH', family: 'OBJ', x: 0, y: 0, inputs: [], refs: [], pars: [] })
  await page.evaluate((s) => (globalThis as unknown as { __bs: (s: unknown) => void }).__bs(s), { v: 1, root: '/Scene', ops: [o('/Cube.001', 'Cube.001'), o('/Sphere', 'Sphere'), { path: '/Scene', name: 'Scene', type: 'SCENE', family: 'COMP', x: 0, y: 0, inputs: [], refs: [], pars: [] }] })
  await expect(drawer.getByRole('button', { name: 'Cube (MESH) Blender에 꽂기' })).toHaveCount(0) // 고른 뒤에 거절하지 않고 처음부터 이유
  await expect(drawer.getByTestId('library-ext-noplug')).toHaveText('물체만 · 꽂을 모디파이어 없음')
  await drawer.getByRole('button', { name: 'Wave 1 (WAVE) Blender에 꽂기' }).click()
  const pick = drawer.getByRole('group', { name: 'Wave 1 (WAVE) 꽂을 물체' })
  await expect(pick.getByLabel('꽂을 물체')).toHaveValue('Cube.001') // 기본 = 원래 붙어 있던 물체
  await pick.getByLabel('꽂을 물체').selectOption('Sphere')
  await page.screenshot({ path: 'test-results/a4-blender-plug.png' })
  await pick.getByRole('button', { name: '이 물체에 꽂기' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Sphere의 모양에 새 물체로 꽂았어요' })).toBeVisible()
  const calls = () => page.evaluate(() => (globalThis as unknown as { __calls: [string, { id: string; target?: string; ops?: unknown[] }][] }).__calls)
  await expect.poll(calls).toHaveLength(1)
  const [kind, sent] = (await calls())[0]!
  expect(kind).toBe('plug'); expect(sent.target).toBe('Sphere'); expect(sent.ops).toEqual(ops)
  await drawer.getByRole('button', { name: '라이브러리 닫기' }).click()
  await page.getByRole('button', { name: '구조', exact: true }).click()
  const undoBtn = page.getByRole('button', { name: '실행 취소' })
  await expect(undoBtn).toHaveAttribute('title', 'Blender Wave 1 (WAVE) → Sphere 꽂기')
  await undoBtn.click()
  await expect.poll(calls).toContainEqual(['unplug', { id: sent.id }])
})

test('A5 Blender 여기서부터 다시: 지난 순간의 값으로 물체 복사본을 원래 옆에 만들고, 실행 취소로 지운다', async ({ page }) => {
  await page.addInitScript(() => {
    const w = globalThis as unknown as { __bs?: (s: unknown) => void; __calls: unknown[]; creativeConnections: unknown }
    w.__calls = []
    const no = () => Promise.reject(new Error('not in this test'))
    w.creativeConnections = Object.freeze({
      askLocalAI: no, sendOsc: no, blenderRequest: no,
      startBlenderPicture: () => Promise.resolve({ status: 'listening', port: 7422 }), stopBlenderPicture: () => Promise.resolve({ status: 'stopped' }),
      onBlenderFrame: () => () => undefined,
      onBlenderStructure: (cb: (s: unknown) => void) => { w.__bs = cb; return () => undefined },
      blenderBranch: (x: unknown) => { w.__calls.push(['branch', x]); return Promise.resolve({ status: 'applied' }) },
      blenderUnbranch: (x: unknown) => { w.__calls.push(['unbranch', x]); return Promise.resolve({ status: 'applied' }) },
    })
  })
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '구조', exact: true }).click()
  const scene = (loc: string) => ({ v: 1, root: '/Scene', ops: [
    { path: '/Cube', name: 'Cube', type: 'MESH', family: 'OBJ', x: 0, y: 0, inputs: [], refs: [], pars: [{ name: 'location', label: 'Location', value: loc, mode: 'constant' }] },
    { path: '/Scene', name: 'Scene', type: 'SCENE', family: 'COMP', x: 220, y: 0, inputs: ['/Cube'], refs: [], pars: [] },
  ] })
  const send = (s: unknown) => page.evaluate((x) => (globalThis as unknown as { __bs: (s: unknown) => void }).__bs(x), s)
  await send(scene('1, 2, 3')); await send(scene('9, 9, 9'))
  await page.getByRole('navigation', { name: '구조 고르기' }).getByRole('button', { name: 'Blender 실제 구조' }).click()
  const bar = page.getByLabel('Blender 시간 기록')
  await bar.getByRole('slider', { name: '기록된 순간' }).focus(); await page.keyboard.press('Home')
  await bar.getByRole('button', { name: '이 순간부터 다시 · 복사본으로' }).click()
  await expect(bar).toContainText('물체 복사본을 원래 옆에 만들었어요')
  const calls = () => page.evaluate(() => (globalThis as unknown as { __calls: [string, { id: string; ops?: { pars: { value: unknown }[] }[] }][] }).__calls)
  await expect.poll(calls).toHaveLength(1)
  const [kind, sent] = (await calls())[0]!
  expect(kind).toBe('branch'); expect(sent.ops![0]!.pars[0]!.value).toBe('1, 2, 3')
  await expect(bar.getByRole('list', { name: 'Blender 복사본' })).toContainText('원래 오른쪽에 나란히')
  await expect(bar.getByRole('button', { name: /결과 화면에서/ })).toHaveCount(0) // Blender는 한 화면에 나란히라 전환 없음
  await page.getByRole('button', { name: '실행 취소' }).click()
  await expect.poll(calls).toContainEqual(['unbranch', { id: sent.id }])
  await expect(bar.getByRole('list', { name: 'Blender 복사본' })).toHaveCount(0)
})

test('COMBINE-01: "Blender 화면을 TD 안으로 보내기"는 작품 안 설정(기본 켜짐)으로 데스크톱에 알리고, 끄면 끄고, 실행 취소로 되돌리며, 보낸 장 수를 보여 준다', async ({ page }) => {
  await page.addInitScript(() => {
    const w = globalThis as unknown as { __b: boolean[]; creativeConnections: unknown }
    w.__b = []
    const no = () => Promise.reject(new Error('not in this test'))
    w.creativeConnections = Object.freeze({ askLocalAI: no, sendOsc: no, blenderRequest: no,
      blenderToTd: (x: { on: boolean }) => { w.__b.push(x.on); return Promise.resolve({ on: x.on, sent: 42, dropped: 3 }) } })
  })
  const calls = () => page.evaluate(() => (globalThis as unknown as { __b: boolean[] }).__b)
  await page.goto('/?start=example')
  await expect.poll(calls).toContainEqual(true) // 켤 때 기억한 값(기본 켜짐)을 알림
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByText('외부 프로그램 연결 · Max / TouchDesigner / Blender').click()
  const box = page.getByRole('checkbox', { name: /Blender 화면을 TD 안으로 보내기/ })
  await expect(box).toBeChecked()
  await expect(page.getByText('TD로 보낸 장 42 · 밀려서 버린 장 3')).toBeVisible()
  await box.uncheck()
  await expect.poll(async () => (await calls()).at(-1)).toBe(false)
  await expect(box).not.toBeChecked()
  // 작품 안 설정: 실행 취소 대상(저장·열기로 함께 옮겨짐은 모델 시험)
  const undoBtn = page.getByRole('button', { name: '실행 취소' })
  await expect(undoBtn).toHaveAttribute('title', 'Blender 화면을 TD로 보내기 끔')
  await undoBtn.click()
  await expect(box).toBeChecked()
  await expect.poll(async () => (await calls()).at(-1)).toBe(true)
})

test('ROUTE-SEEN(real-app 2026-11-07): TD 값이 멈춰 있어도(상수) Blender 구조에 안 보이면 TD 값 없이 다시 보내고, 보이면 멈춘다', async ({ page }) => {
  await page.addInitScript(() => {
    const w = globalThis as unknown as { __s?: (s: unknown) => void; __bs?: (s: unknown) => void; __v?: (v: unknown) => void; __sets: unknown[]; creativeConnections: unknown }
    w.__sets = []
    const no = () => Promise.reject(new Error('not in this test'))
    w.creativeConnections = Object.freeze({
      askLocalAI: no, sendOsc: no, blenderRequest: no,
      startTdPicture: () => Promise.resolve({ status: 'listening', port: 7421 }), stopTdPicture: () => Promise.resolve({ status: 'stopped' }),
      onTdFrame: () => () => undefined, onTdThumb: () => () => undefined,
      onTdStructure: (cb: (s: unknown) => void) => { w.__s = cb; return () => undefined },
      startBlenderPicture: () => Promise.resolve({ status: 'listening', port: 7422 }), stopBlenderPicture: () => Promise.resolve({ status: 'stopped' }),
      onBlenderFrame: () => () => undefined,
      onBlenderStructure: (cb: (s: unknown) => void) => { w.__bs = cb; return () => undefined },
      tdWatch: () => Promise.resolve({ status: 'sent', count: 0 }),
      onTdValues: (cb: (v: unknown) => void) => { w.__v = cb; return () => undefined },
      blenderSet: (x: unknown) => { w.__sets.push(x); return Promise.resolve({ status: 'sent' }) },
    })
  })
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '구조', exact: true }).click()
  const blender = (levels: number) => page.evaluate((levels) => (globalThis as unknown as { __bs: (s: unknown) => void }).__bs({ v: 1, root: '/Scene', ops: [
    { path: '/Cube', name: 'Cube', type: 'MESH', family: 'OBJ', x: 0, y: 0, inputs: [], refs: [], pars: [] },
    { path: '/Cube/Sub', name: 'Sub', type: 'SUBSURF', family: 'MOD', x: 220, y: 0, inputs: ['/Cube'], refs: [], pars: [{ name: 'levels', label: 'Levels', value: levels, mode: 'constant' }] },
    { path: '/Scene', name: 'Scene', type: 'SCENE', family: 'COMP', x: 440, y: 0, inputs: ['/Cube/Sub'], refs: [], pars: [] }] }), levels)
  await page.evaluate(() => (globalThis as unknown as { __s: (s: unknown) => void }).__s({ v: 1, root: '/p/out', ops: [
    { path: '/p/out', name: 'out', type: 'nullTOP', family: 'TOP', x: 200, y: 0, inputs: [], refs: ['/p/motion'], pars: [] },
    { path: '/p/motion', name: 'motion', type: 'constantCHOP', family: 'CHOP', x: 0, y: 0, inputs: [], refs: [], pars: [], chans: ['motion'] },
  ] }))
  await blender(0)
  await page.getByRole('navigation', { name: '구조 고르기' }).getByRole('button', { name: 'TouchDesigner 실제 구조' }).click()
  await page.getByTestId('td-structure-canvas').locator('.react-flow__node', { hasText: 'motion' }).click()
  const panel = page.getByLabel('motion 매개변수')
  await panel.getByLabel('Blender 범위 시작').fill('0'); await panel.getByLabel('Blender 범위 끝').fill('1')
  await panel.getByRole('button', { name: '잇기', exact: true }).click()
  const sets = () => page.evaluate(() => (globalThis as unknown as { __sets: unknown[] }).__sets.length)
  await page.evaluate(() => (globalThis as unknown as { __v: (v: unknown) => void }).__v([1])) // TD는 바뀔 때만 보냄: 이 한 번뿐
  await expect.poll(sets).toBe(1)
  await expect.poll(sets, { timeout: 6000 }).toBeGreaterThanOrEqual(2) // TD 값 없이도 다시 보냄(첫 값이 못 닿았을 때)
  await blender(1)
  const list = panel.getByRole('list', { name: 'motion에서 나가는 잇기' })
  await expect(list).toContainText('Blender 구조에 보임')
  const after = await sets()
  await page.waitForTimeout(3000)
  expect(await sets()).toBe(after) // 보이면 더 안 보냄
  // ROUTE-TARGET-MISSING(real-app 2.6): 받는 값이 장면에서 없어지면 "보내는 중"이라 하지 않고 그렇다고 말한다(잇기는 남음)
  await page.evaluate(() => (globalThis as unknown as { __bs: (s: unknown) => void }).__bs({ v: 1, root: '/Scene', ops: [
    { path: '/Cube', name: 'Cube', type: 'MESH', family: 'OBJ', x: 0, y: 0, inputs: [], refs: [], pars: [] },
    { path: '/Scene', name: 'Scene', type: 'SCENE', family: 'COMP', x: 220, y: 0, inputs: ['/Cube'], refs: [], pars: [] }] }))
  await expect(list).toContainText('Blender 장면에 이 값이 없어요')
  await expect(list.getByRole('button', { name: '끄기' })).toBeVisible()
})

test('COMBINE-01 ② TD 값 → Blender: CHOP 채널을 Blender 값에 이으면 범위를 바꿔 실시간으로 보내고(같은 값은 다시 안 보냄), 끄면 멈추며, 잇기는 작품 안이라 실행 취소된다', async ({ page }) => {
  await page.addInitScript(() => {
    const w = globalThis as unknown as { __s?: (s: unknown) => void; __bs?: (s: unknown) => void; __v?: (v: unknown) => void; __watch: unknown[]; __sets: unknown[]; creativeConnections: unknown }
    w.__watch = []; w.__sets = []
    const no = () => Promise.reject(new Error('not in this test'))
    w.creativeConnections = Object.freeze({
      askLocalAI: no, sendOsc: no, blenderRequest: no,
      startTdPicture: () => Promise.resolve({ status: 'listening', port: 7421 }), stopTdPicture: () => Promise.resolve({ status: 'stopped' }),
      onTdFrame: () => () => undefined, onTdThumb: () => () => undefined,
      onTdStructure: (cb: (s: unknown) => void) => { w.__s = cb; return () => undefined },
      startBlenderPicture: () => Promise.resolve({ status: 'listening', port: 7422 }), stopBlenderPicture: () => Promise.resolve({ status: 'stopped' }),
      onBlenderFrame: () => () => undefined,
      onBlenderStructure: (cb: (s: unknown) => void) => { w.__bs = cb; return () => undefined },
      tdWatch: (x: unknown) => { w.__watch.push(x); return Promise.resolve({ status: 'sent', count: 0 }) },
      onTdValues: (cb: (v: unknown) => void) => { w.__v = cb; return () => undefined },
      blenderSet: (x: unknown) => { w.__sets.push(x); return Promise.resolve({ status: 'sent' }) },
      onBlenderPictureState: (cb: (s: string) => void) => { (w as unknown as { __bstate: (s: string) => void }).__bstate = cb; return () => undefined },
    })
  })
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '구조', exact: true }).click()
  const g = () => page.evaluate(() => { const w = globalThis as unknown as { __watch: { channels: unknown[] }[]; __sets: unknown[] }; return { __watch: w.__watch, __sets: w.__sets } })
  await page.evaluate(() => {
    const w = globalThis as unknown as { __s: (s: unknown) => void; __bs: (s: unknown) => void }
    w.__s({ v: 1, root: '/p/out', ops: [
      { path: '/p/out', name: 'out', type: 'nullTOP', family: 'TOP', x: 200, y: 0, inputs: [], refs: ['/p/level'], pars: [] },
      { path: '/p/level', name: 'level', type: 'analyzeCHOP', family: 'CHOP', x: 0, y: 0, inputs: [], refs: [], pars: [], chans: ['chan1', 'peak'] },
    ] })
    w.__bs({ v: 1, root: '/Scene', ops: [
      { path: '/Cube', name: 'Cube', type: 'MESH', family: 'OBJ', x: 0, y: 0, inputs: [], refs: [], pars: [{ name: 'location', label: 'Location', value: '0, 0, 0', mode: 'constant' }] },
      { path: '/Cube/Wave', name: 'Wave', type: 'WAVE', family: 'MOD', x: 220, y: 0, inputs: ['/Cube'], refs: [], pars: [{ name: 'height', label: 'Height', value: 0.5, mode: 'constant' }, { name: 'speed', label: 'Speed', value: 0.25, mode: 'expression', expr: 'var' }] },
      { path: '/Cube/Sub', name: 'Sub', type: 'SUBSURF', family: 'MOD', x: 440, y: 0, inputs: ['/Cube/Wave'], refs: [], pars: [{ name: 'levels', label: 'Levels', value: 2, mode: 'constant', range: [0, 6] }] },
      { path: '/Scene', name: 'Scene', type: 'SCENE', family: 'COMP', x: 660, y: 0, inputs: ['/Cube/Sub'], refs: [], pars: [] },
    ] })
  })
  await page.getByRole('navigation', { name: '구조 고르기' }).getByRole('button', { name: 'TouchDesigner 실제 구조' }).click()
  await page.getByTestId('td-structure-canvas').locator('.react-flow__node', { hasText: 'level' }).click()
  const panel = page.getByLabel('level 매개변수')
  const target = panel.getByLabel('Blender 값')
  await expect(target.locator('option')).toHaveText(['Wave · Height (0.500)', 'Sub · Levels (2.000)']) // 드라이버 값·벡터는 고를 수 없음
  // MAP-02 기본(사용자 2026-11-08 "관찰한 범위에서 대상 범위로"): 패널을 열면 그 채널을 지켜봄 → 관찰한 범위 → 대상이 선언한 범위
  await expect.poll(async () => (await g()).__watch.at(-1)).toEqual({ channels: [{ path: '/p/level', chan: 'chan1' }] })
  await expect(panel.getByLabel('TD 범위 시작')).toHaveValue('0'); await expect(panel.getByLabel('TD 범위 끝')).toHaveValue('1') // 아직 못 봄
  await expect(panel).toContainText('값을 아직 못 봐서 0~1')
  await page.evaluate(() => { const w = globalThis as unknown as { __v: (v: unknown) => void }; w.__v([0.2]); w.__v([0.7]); w.__v([0.45]) })
  await expect(panel.getByLabel('TD 범위 시작')).toHaveValue('0.2'); await expect(panel.getByLabel('TD 범위 끝')).toHaveValue('0.7')
  await expect(panel.getByLabel('Blender 범위 시작')).toHaveValue('0.5'); await expect(panel.getByLabel('Blender 범위 끝')).toHaveValue('1') // Height는 선언 범위가 없음 → 지금 값부터
  await expect(panel).toContainText('정해진 범위가 없어 지금 값부터')
  await target.selectOption({ label: 'Sub · Levels (2.000)' })
  await expect(panel.getByLabel('Blender 범위 시작')).toHaveValue('0'); await expect(panel.getByLabel('Blender 범위 끝')).toHaveValue('6') // 선언 범위
  await target.selectOption({ label: 'Wave · Height (0.500)' })
  await panel.getByLabel('TD 범위 시작').fill('0'); await panel.getByLabel('TD 범위 끝').fill('1') // 아래 확인은 0~1 기준
  await panel.getByLabel('Blender 범위 시작').fill('0'); await panel.getByLabel('Blender 범위 끝').fill('2')
  await panel.getByRole('button', { name: '잇기', exact: true }).click()
  await expect.poll(async () => (await g()).__watch.at(-1)).toEqual({ channels: [{ path: '/p/level', chan: 'chan1' }] })
  const send = (v: (number | null)[]) => page.evaluate((v) => (globalThis as unknown as { __v: (v: unknown) => void }).__v(v), v)
  await send([0.25]); await send([0.25]); await send([0.75])
  await expect.poll(async () => (await g()).__sets).toEqual([{ path: '/Cube/Wave', par: 'height', value: 0.5 }, { path: '/Cube/Wave', par: 'height', value: 1.5 }])
  const list = panel.getByRole('list', { name: 'level에서 나가는 잇기' })
  await expect(list).toContainText('level.chan1 0.750 → Wave · Height 1.500')
  // Q-22: 보낸 것 ≠ 적용된 것 — Blender 실제 구조에 그 값이 보여야 "보임"
  await expect(list).toContainText('보내는 중(적용 확인 전)')
  const blenderAt = (h: number) => page.evaluate((h) => (globalThis as unknown as { __bs: (s: unknown) => void }).__bs({ v: 1, root: '/Scene', ops: [
    { path: '/Cube', name: 'Cube', type: 'MESH', family: 'OBJ', x: 0, y: 0, inputs: [], refs: [], pars: [] },
    { path: '/Cube/Wave', name: 'Wave', type: 'WAVE', family: 'MOD', x: 220, y: 0, inputs: ['/Cube'], refs: [], pars: [{ name: 'height', label: 'Height', value: h, mode: 'constant' }, { name: 'speed', label: 'Speed', value: 0.25, mode: 'expression', expr: 'var' }] },
    { path: '/Cube/Sub', name: 'Sub', type: 'SUBSURF', family: 'MOD', x: 440, y: 0, inputs: ['/Cube/Wave'], refs: [], pars: [{ name: 'levels', label: 'Levels', value: 2, mode: 'constant' }] },
    { path: '/Scene', name: 'Scene', type: 'SCENE', family: 'COMP', x: 660, y: 0, inputs: ['/Cube/Sub'], refs: [], pars: [] }] }), h)
  await blenderAt(1.2); await expect(list).toContainText('보내는 중(적용 확인 전)') // 다른 값이면 "보임" 아님
  await blenderAt(1.5); await expect(list).toContainText('Blender 구조에 보임')
  // Q-22: Blender가 다시 이어지면 같은 값도 다시 보냄(새 Blender가 값을 놓치지 않게)
  await page.evaluate(() => (globalThis as unknown as { __bstate: (s: string) => void }).__bstate('connected'))
  await send([0.75])
  await expect.poll(async () => (await g()).__sets).toHaveLength(3)
  await page.screenshot({ path: 'test-results/combine-route.png' })
  // 정수 값(단계 수)은 반올림
  await target.selectOption({ label: 'Sub · Levels (2.000)' })
  await panel.getByLabel('Blender 범위 시작').fill('1'); await panel.getByLabel('Blender 범위 끝').fill('4')
  await panel.getByRole('button', { name: '잇기', exact: true }).click()
  await send([0.5])
  await expect.poll(async () => (await g()).__sets).toContainEqual({ path: '/Cube/Sub', par: 'levels', value: 3 })
  // 끄면 지켜보기에서 빠지고 보내지 않는다
  await list.getByRole('button', { name: '끄기' }).first().click()
  await expect.poll(async () => (await g()).__watch.at(-1)).toEqual({ channels: [{ path: '/p/level', chan: 'chan1' }] }) // 두 번째 잇기가 같은 채널을 아직 씀
  await list.getByRole('button', { name: '끄기' }).click()
  // MAP-02(2026-11-08): 잇기 패널이 열려 있는 동안은 새 잇기의 기본 입력 범위(관찰 범위)를 모으려고 그 채널을 계속 지켜본다 — 보내기는 멈춤
  const setsAtOff = (await g()).__sets.length
  await send([0.9])
  await page.waitForTimeout(300) // 보내지 않음을 보려면 잠깐 기다릴 수밖에 없음(보낸 것이 없다는 사실)
  expect((await g()).__sets.length).toBe(setsAtOff)
  // 작품 안 잇기: 실행 취소로 마지막 끄기가 되돌아가 다시 지켜본다
  const undoBtn = page.getByRole('button', { name: '실행 취소' })
  await expect(undoBtn).toHaveAttribute('title', '잇기 끄기: Sub · Levels')
  await undoBtn.click()
  await expect.poll(async () => (await g()).__watch.at(-1)).toEqual({ channels: [{ path: '/p/level', chan: 'chan1' }] })
  await expect(list.getByRole('button', { name: '끄기' })).toHaveCount(1)
})

test('COMBINE-01 AI 잇기 제안: 실제 TD 채널·Blender 값 목록으로 로컬 AI가 제안하고, 검토 후 적용하면 잇기가 생기며 실행 취소된다', async ({ page }) => {
  await page.addInitScript(() => {
    const w = globalThis as unknown as { __s?: (s: unknown) => void; __bs?: (s: unknown) => void; __asked: unknown[]; __watch: unknown[]; creativeConnections: unknown }
    w.__asked = []; w.__watch = []
    const no = () => Promise.reject(new Error('not in this test'))
    w.creativeConnections = Object.freeze({
      askLocalAI: no, sendOsc: no, blenderRequest: no,
      startTdPicture: () => Promise.resolve({ status: 'listening', port: 7421 }), stopTdPicture: () => Promise.resolve({ status: 'stopped' }),
      onTdFrame: () => () => undefined, onTdThumb: () => () => undefined,
      onTdStructure: (cb: (s: unknown) => void) => { w.__s = cb; return () => undefined },
      startBlenderPicture: () => Promise.resolve({ status: 'listening', port: 7422 }), stopBlenderPicture: () => Promise.resolve({ status: 'stopped' }),
      onBlenderFrame: () => () => undefined,
      onBlenderStructure: (cb: (s: unknown) => void) => { w.__bs = cb; return () => undefined },
      tdWatch: (x: unknown) => { w.__watch.push(x); return Promise.resolve({ status: 'sent', count: 0 }) },
      onTdValues: () => () => undefined,
      blenderSet: () => Promise.resolve({ status: 'sent' }),
      askLocalAIRoutes: (x: { channels: { path: string; chan: string; label: string }[]; targets: { path: string; par: string; label: string; value: number }[] }) => {
        w.__asked.push(x)
        return Promise.resolve({ model: 'test', summary: '소리가 클수록 물결이 높아져요', routes: [{ from: x.channels[0], to: x.targets[0], inMin: 0, inMax: 1, outMin: 0.2, outMax: 3 }] })
      },
    })
  })
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await expect(page.getByRole('button', { name: /로컬 AI에게 잇기 제안 받기/ })).toHaveCount(0) // 구조를 받기 전엔 없음
  await page.evaluate(() => {
    const w = globalThis as unknown as { __s: (s: unknown) => void; __bs: (s: unknown) => void }
    w.__s({ v: 1, root: '/p/out', ops: [{ path: '/p/out', name: 'out', type: 'nullTOP', family: 'TOP', x: 0, y: 0, inputs: [], refs: ['/p/level'], pars: [] }, { path: '/p/level', name: 'level', type: 'analyzeCHOP', family: 'CHOP', x: 0, y: 0, inputs: [], refs: [], pars: [], chans: ['chan1'] }] })
    w.__bs({ v: 1, root: '/Scene', ops: [{ path: '/Cube/Wave', name: 'Wave', type: 'WAVE', family: 'MOD', x: 0, y: 0, inputs: [], refs: [], pars: [{ name: 'height', label: 'Height', value: 0.5, mode: 'constant' }] }, { path: '/Scene', name: 'Scene', type: 'SCENE', family: 'COMP', x: 0, y: 0, inputs: ['/Cube/Wave'], refs: [], pars: [] }] })
  })
  await page.getByLabel('AI에게 요청할 변경').fill('소리가 클수록 물결이 높아지게')
  await page.getByRole('button', { name: /로컬 AI에게 잇기 제안 받기/ }).click()
  const asked = await page.evaluate(() => (globalThis as unknown as { __asked: unknown[] }).__asked)
  expect(asked).toEqual([{ instruction: '소리가 클수록 물결이 높아지게', channels: [{ path: '/p/level', chan: 'chan1', label: 'level' }], targets: [{ path: '/Cube/Wave', par: 'height', label: 'Wave · Height', value: 0.5 }] }])
  await expect(page.getByText('TD level.chan1 0~1 → Blender Wave · Height 0.2~3')).toBeVisible()
  const watch = () => page.evaluate(() => (globalThis as unknown as { __watch: { channels: unknown[] }[] }).__watch.at(-1))
  await expect.poll(watch).toEqual({ channels: [] }) // 아직 적용 전: 작품은 그대로
  await page.getByRole('button', { name: '적용', exact: true }).click()
  await expect.poll(watch).toEqual({ channels: [{ path: '/p/level', chan: 'chan1' }] })
  const undoBtn = page.getByRole('button', { name: '실행 취소' })
  await expect(undoBtn).toHaveAttribute('title', '로컬 AI 잇기 제안')
  await undoBtn.click()
  await expect.poll(watch).toEqual({ channels: [] })
})

test('MAP-01/02 Mapping 펼치기: 곡선 모양·점 끌기·키보드·관찰한 범위로 맞추기·부드럽게가 작품에 기록되고 보내는 값에 바로 반영되며 실행 취소된다', async ({ page }) => {
  await page.addInitScript(() => {
    const w = globalThis as unknown as { __s?: (s: unknown) => void; __bs?: (s: unknown) => void; __v?: (v: unknown) => void; __sets: { value: number }[]; creativeConnections: unknown }
    w.__sets = []
    const no = () => Promise.reject(new Error('not in this test'))
    w.creativeConnections = Object.freeze({
      askLocalAI: no, sendOsc: no, blenderRequest: no,
      startTdPicture: () => Promise.resolve({ status: 'listening', port: 7421 }), stopTdPicture: () => Promise.resolve({ status: 'stopped' }),
      onTdFrame: () => () => undefined, onTdThumb: () => () => undefined,
      onTdStructure: (cb: (s: unknown) => void) => { w.__s = cb; return () => undefined },
      startBlenderPicture: () => Promise.resolve({ status: 'listening', port: 7422 }), stopBlenderPicture: () => Promise.resolve({ status: 'stopped' }),
      onBlenderFrame: () => () => undefined,
      onBlenderStructure: (cb: (s: unknown) => void) => { w.__bs = cb; return () => undefined },
      tdWatch: () => Promise.resolve({ status: 'sent', count: 0 }),
      onTdValues: (cb: (v: unknown) => void) => { w.__v = cb; return () => undefined },
      blenderSet: (x: { value: number }) => { w.__sets.push(x); return Promise.resolve({ status: 'sent' }) },
    })
  })
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.evaluate(() => {
    const w = globalThis as unknown as { __s: (s: unknown) => void; __bs: (s: unknown) => void }
    w.__s({ v: 1, root: '/p/out', ops: [{ path: '/p/out', name: 'out', type: 'nullTOP', family: 'TOP', x: 200, y: 0, inputs: [], refs: ['/p/level'], pars: [] }, { path: '/p/level', name: 'level', type: 'analyzeCHOP', family: 'CHOP', x: 0, y: 0, inputs: [], refs: [], pars: [], chans: ['chan1'] }] })
    w.__bs({ v: 1, root: '/Scene', ops: [{ path: '/Cube/Wave', name: 'Wave', type: 'WAVE', family: 'MOD', x: 0, y: 0, inputs: [], refs: [], pars: [{ name: 'height', label: 'Height', value: 0.5, mode: 'constant' }] }, { path: '/Scene', name: 'Scene', type: 'SCENE', family: 'COMP', x: 0, y: 0, inputs: ['/Cube/Wave'], refs: [], pars: [] }] })
  })
  await page.getByRole('navigation', { name: '구조 고르기' }).getByRole('button', { name: 'TouchDesigner 실제 구조' }).click()
  await page.getByTestId('td-structure-canvas').locator('.react-flow__node', { hasText: 'level' }).click()
  const panel = page.getByLabel('level 매개변수')
  await panel.getByLabel('Blender 범위 시작').fill('0'); await panel.getByLabel('Blender 범위 끝').fill('2')
  await panel.getByRole('button', { name: '잇기', exact: true }).click()
  const send = (v: number) => page.evaluate((v) => (globalThis as unknown as { __v: (v: unknown) => void }).__v([v]), v)
  const last = () => page.evaluate(() => (globalThis as unknown as { __sets: { value: number }[] }).__sets.at(-1)?.value)
  await send(0.2); await send(0.8); await expect.poll(last).toBeCloseTo(1.6)
  await panel.getByRole('button', { name: '펼치기' }).click()
  const ed = panel.getByRole('group', { name: 'Mapping Wave · Height' })
  await expect(ed.getByRole('slider', { name: /점/ })).toHaveCount(2) // 기본 직선
  // 빠른 모양: 천천히 시작 → 0.5에서 0.15 * 2 = 0.3
  await ed.getByRole('button', { name: '천천히 시작' }).click()
  await send(0.5); await expect.poll(last).toBeCloseTo(0.3)
  await expect(ed.getByRole('slider', { name: /점/ })).toHaveCount(4)
  // 관찰한 범위(0.2~0.8)로 맞추기 → 0.5는 가운데(t=0.5) → 0.3 그대로, 0.8은 끝 → 2
  await ed.getByRole('button', { name: /관찰한 범위로 맞추기 \(0\.200~0\.800\)/ }).click()
  await expect(ed.getByLabel('Mapping Wave · Height inMin')).toHaveValue('0.2')
  await send(0.8); await expect.poll(last).toBeCloseTo(2)
  // 키보드로 두 번째 점을 Shift+↑(+0.1) → 0.5(t) 위치 출력이 올라감
  await ed.getByRole('slider', { name: 'Mapping Wave · Height 점 2' }).focus(); await page.keyboard.press('Shift+ArrowUp')
  await expect(ed.getByRole('slider', { name: 'Mapping Wave · Height 점 2' })).toHaveAttribute('aria-valuenow', '0.25')
  // 마우스로 세 번째 점을 위로 끌기(놓을 때 한 번 기록)
  const p3 = ed.getByRole('slider', { name: 'Mapping Wave · Height 점 3' })
  const b = (await p3.boundingBox())!
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down()
  await page.mouse.move(b.x + b.width / 2, b.y - 20, { steps: 4 }); await page.mouse.up()
  const v3 = Number(await p3.getAttribute('aria-valuenow'))
  expect(v3).toBeGreaterThan(0.6)
  await page.screenshot({ path: 'test-results/mapping-editor.png' })
  // 실행 취소: 끌기 1번 → 원래 0.5로
  const undoBtn = page.getByRole('button', { name: '실행 취소' })
  await expect(undoBtn).toHaveAttribute('title', '곡선 고치기: Wave · Height')
  await undoBtn.click()
  await expect(ed.getByRole('slider', { name: 'Mapping Wave · Height 점 3' })).toHaveAttribute('aria-valuenow', '0.5')
  // 부드럽게 1초: 같은 목표로 가도 한 번에 가지 않고 다가감
  await ed.getByLabel('Mapping Wave · Height 부드럽게').fill('1')
  await expect(ed).toContainText('1.00초')
  await send(0.2); await page.waitForTimeout(50); await send(0.2)
  const sm = await last()
  expect(sm!).toBeGreaterThan(0.05); expect(sm!).toBeLessThan(2) // 0.2(관찰 최소, 출력 0)로 바로 떨어지지 않음
})

test('MAP 묶기: 한 TD 채널로 여러 Blender 값을 묶어 잇고(값마다 받는 범위), 곡선·켜고 끄기는 묶음 전체에 실행 취소 1번', async ({ page }) => {
  await page.addInitScript(() => {
    const w = globalThis as unknown as { __s?: (s: unknown) => void; __bs?: (s: unknown) => void; __v?: (v: unknown) => void; __sets: { par: string; value: number }[]; __watch: { channels: unknown[] }[]; creativeConnections: unknown }
    w.__sets = []; w.__watch = []
    const no = () => Promise.reject(new Error('not in this test'))
    w.creativeConnections = Object.freeze({
      askLocalAI: no, sendOsc: no, blenderRequest: no,
      startTdPicture: () => Promise.resolve({ status: 'listening', port: 7421 }), stopTdPicture: () => Promise.resolve({ status: 'stopped' }),
      onTdFrame: () => () => undefined, onTdThumb: () => () => undefined,
      onTdStructure: (cb: (s: unknown) => void) => { w.__s = cb; return () => undefined },
      startBlenderPicture: () => Promise.resolve({ status: 'listening', port: 7422 }), stopBlenderPicture: () => Promise.resolve({ status: 'stopped' }),
      onBlenderFrame: () => () => undefined,
      onBlenderStructure: (cb: (s: unknown) => void) => { w.__bs = cb; return () => undefined },
      tdWatch: (x: { channels: unknown[] }) => { w.__watch.push(x); return Promise.resolve({ status: 'sent', count: 0 }) },
      onTdValues: (cb: (v: unknown) => void) => { w.__v = cb; return () => undefined },
      blenderSet: (x: { par: string; value: number }) => { w.__sets.push(x); return Promise.resolve({ status: 'sent' }) },
    })
  })
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.evaluate(() => {
    const w = globalThis as unknown as { __s: (s: unknown) => void; __bs: (s: unknown) => void }
    w.__s({ v: 1, root: '/p/out', ops: [{ path: '/p/out', name: 'out', type: 'nullTOP', family: 'TOP', x: 200, y: 0, inputs: [], refs: ['/p/level'], pars: [] }, { path: '/p/level', name: 'level', type: 'analyzeCHOP', family: 'CHOP', x: 0, y: 0, inputs: [], refs: [], pars: [], chans: ['chan1'] }] })
    w.__bs({ v: 1, root: '/Scene', ops: [
      { path: '/Cube/Wave', name: 'Wave', type: 'WAVE', family: 'MOD', x: 0, y: 0, inputs: [], refs: [], pars: [{ name: 'height', label: 'Height', value: 0.5, mode: 'constant' }, { name: 'speed', label: 'Speed', value: 0.25, mode: 'constant' }] },
      { path: '/Cube/Sub', name: 'Sub', type: 'SUBSURF', family: 'MOD', x: 220, y: 0, inputs: ['/Cube/Wave'], refs: [], pars: [{ name: 'levels', label: 'Levels', value: 2, mode: 'constant' }] },
      { path: '/Scene', name: 'Scene', type: 'SCENE', family: 'COMP', x: 0, y: 0, inputs: ['/Cube/Sub'], refs: [], pars: [] }] })
  })
  await page.getByRole('navigation', { name: '구조 고르기' }).getByRole('button', { name: 'TouchDesigner 실제 구조' }).click()
  await page.getByTestId('td-structure-canvas').locator('.react-flow__node', { hasText: 'level' }).click()
  const panel = page.getByLabel('level 매개변수')
  await panel.getByLabel(/여러 개 묶기/).check()
  const pick = panel.getByRole('group', { name: '묶을 Blender 값' })
  for (const n of ['Wave · Height', 'Wave · Speed', 'Sub · Levels']) await pick.getByLabel(n, { exact: false }).first().check()
  await pick.getByLabel('Wave · Height 범위 시작').fill('0'); await pick.getByLabel('Wave · Height 범위 끝').fill('2')
  await pick.getByLabel('Wave · Speed 범위 시작').fill('1'); await pick.getByLabel('Wave · Speed 범위 끝').fill('0') // 거꾸로도 됨
  await pick.getByLabel('Sub · Levels 범위 시작').fill('1'); await pick.getByLabel('Sub · Levels 범위 끝').fill('5')
  await panel.getByRole('button', { name: '묶어서 잇기 (3개)' }).click()
  await expect.poll(() => page.evaluate(() => (globalThis as unknown as { __watch: { channels: unknown[] }[] }).__watch.at(-1))).toEqual({ channels: [{ path: '/p/level', chan: 'chan1' }] }) // 같은 채널은 한 번만 지켜봄
  const sets = () => page.evaluate(() => (globalThis as unknown as { __sets: { par: string; value: number }[] }).__sets)
  const send = (v: number) => page.evaluate((v) => (globalThis as unknown as { __v: (v: unknown) => void }).__v([v]), v)
  await send(0.5)
  await expect.poll(sets).toEqual(expect.arrayContaining([{ path: '/Cube/Wave', par: 'height', value: 1 }, { path: '/Cube/Wave', par: 'speed', value: 0.5 }, { path: '/Cube/Sub', par: 'levels', value: 3 }]))
  const group = panel.getByRole('listitem', { name: 'level.chan1 묶음' })
  await expect(group).toContainText('0~1 → 3개 값')
  // 묶음 곡선: 천천히 시작 → 0.5 지점 0.15 → 높이 0.3, 속도 1-0.15=0.85, 단계 1+0.6=1.6→2
  await group.getByRole('button', { name: '펼치기' }).click()
  await group.getByRole('button', { name: '천천히 시작' }).click()
  await send(0.5)
  await expect.poll(async () => (await sets()).slice(-3)).toEqual(expect.arrayContaining([{ path: '/Cube/Wave', par: 'height', value: expect.closeTo(0.3, 5) as unknown as number }, { path: '/Cube/Wave', par: 'speed', value: expect.closeTo(0.85, 5) as unknown as number }, { path: '/Cube/Sub', par: 'levels', value: 2 }]))
  await expect(group.getByRole('list', { name: '묶음 값마다 받는 범위' }).getByRole('listitem')).toHaveCount(3)
  await page.screenshot({ path: 'test-results/mapping-group.png' })
  // 실행 취소 1번 = 묶음 전체 곡선이 직선으로
  const undoBtn = page.getByRole('button', { name: '실행 취소' })
  await expect(undoBtn).toHaveAttribute('title', '곡선 천천히 시작: 묶음 3개')
  await undoBtn.click()
  await expect(group.getByRole('slider', { name: /점/ })).toHaveCount(2)
  // 묶음 끄기 1번 → 지켜보기 빈 목록, 실행 취소 1번 → 다시
  await group.getByRole('button', { name: '끄기' }).click()
  await expect(group.getByRole('button', { name: '켜기' })).toBeVisible() // 패널이 열려 있어 채널은 관찰용으로 계속 지켜봄(MAP-02)
  await undoBtn.click()
  await expect.poll(() => page.evaluate(() => (globalThis as unknown as { __watch: { channels: unknown[] }[] }).__watch.at(-1))).toEqual({ channels: [{ path: '/p/level', chan: 'chan1' }] })
})

test('MAP 결합 보기: TD와 Blender 구조를 한 화면에, 잇기는 두 프로그램 사이 선과 곡선 그림으로, Blender 화면 → TD는 점선으로 보이고, 곡선 그림을 누르면 Mapping이 펼쳐진다', async ({ page }) => {
  await page.addInitScript(() => {
    const w = globalThis as unknown as { __s?: (s: unknown) => void; __bs?: (s: unknown) => void; __v?: (v: unknown) => void; __sets: { value: number }[]; creativeConnections: unknown }
    w.__sets = []
    const no = () => Promise.reject(new Error('not in this test'))
    w.creativeConnections = Object.freeze({
      askLocalAI: no, sendOsc: no, blenderRequest: no,
      startTdPicture: () => Promise.resolve({ status: 'listening', port: 7421 }), stopTdPicture: () => Promise.resolve({ status: 'stopped' }),
      onTdFrame: () => () => undefined, onTdThumb: () => () => undefined,
      onTdStructure: (cb: (s: unknown) => void) => { w.__s = cb; return () => undefined },
      startBlenderPicture: () => Promise.resolve({ status: 'listening', port: 7422 }), stopBlenderPicture: () => Promise.resolve({ status: 'stopped' }),
      onBlenderFrame: () => () => undefined,
      onBlenderStructure: (cb: (s: unknown) => void) => { w.__bs = cb; return () => undefined },
      tdWatch: () => Promise.resolve({ status: 'sent', count: 0 }),
      onTdValues: (cb: (v: unknown) => void) => { w.__v = cb; return () => undefined },
      blenderSet: (x: { value: number }) => { w.__sets.push(x); return Promise.resolve({ status: 'sent' }) },
      blenderToTd: (x: { on: boolean }) => Promise.resolve({ on: x.on, sent: 0, dropped: 0 }),
    })
  })
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.evaluate(() => {
    const w = globalThis as unknown as { __s: (s: unknown) => void; __bs: (s: unknown) => void }
    w.__s({ v: 1, root: '/p/out', ops: [
      { path: '/p/level', name: 'level', type: 'analyzeCHOP', family: 'CHOP', x: 0, y: 200, inputs: [], refs: [], pars: [], chans: ['chan1'] },
      { path: '/p/look', name: 'look', type: 'noiseTOP', family: 'TOP', x: 0, y: 0, inputs: [], refs: ['/p/level'], pars: [] },
      { path: '/p/cw/from_blender', name: 'from_blender', type: 'scriptTOP', family: 'TOP', x: 0, y: -200, inputs: [], refs: [], pars: [] },
      { path: '/p/cw/combine', name: 'combine', type: 'compositeTOP', family: 'TOP', x: 220, y: 0, inputs: ['/p/look', '/p/cw/from_blender'], refs: [], pars: [] },
      { path: '/p/out', name: 'out', type: 'nullTOP', family: 'TOP', x: 440, y: 0, inputs: ['/p/cw/combine'], refs: [], pars: [] }] })
    w.__bs({ v: 1, root: '/Scene', ops: [{ path: '/Cube/Wave', name: 'Wave', type: 'WAVE', family: 'MOD', x: 0, y: 0, inputs: [], refs: [], pars: [{ name: 'height', label: 'Height', value: 0.5, mode: 'constant' }] }, { path: '/Scene', name: 'Scene', type: 'SCENE', family: 'COMP', x: 220, y: 0, inputs: ['/Cube/Wave'], refs: [], pars: [] }] })
  })
  const tabs = page.getByRole('navigation', { name: '구조 고르기' })
  // 잇기 하나 만들기(TD 구조 탭의 CHOP에서)
  await tabs.getByRole('button', { name: 'TouchDesigner 실제 구조' }).click()
  await page.getByTestId('td-structure-canvas').locator('.react-flow__node', { hasText: 'level' }).click()
  const panel = page.getByLabel('level 매개변수')
  await panel.getByLabel('Blender 범위 시작').fill('0'); await panel.getByLabel('Blender 범위 끝').fill('2')
  await panel.getByRole('button', { name: '잇기', exact: true }).click()
  // 결합 탭: 두 구조가 한 화면에, 잇기 선 1개 + Blender → TD 점선 1개
  await tabs.getByRole('button', { name: '결합 · TD ⇄ Blender' }).click()
  const canvas = page.getByTestId('combined-structure-canvas')
  await expect(canvas.locator('.react-flow__node')).toHaveCount(7)
  await expect(canvas).toHaveAttribute('data-route-edges', '1')
  await expect(canvas).toHaveAttribute('data-back-edge', '1')
  await expect(canvas.locator('.react-flow__edge.combined-back-edge')).toHaveCount(1)
  // 곡선 그림 누르기 → 옆에 Mapping, 모양 바꾸면 보내는 값에 반영, 실행 취소 1번
  const label = canvas.getByRole('button', { name: /잇기 Mapping 펼치기: chan1 → Wave/ })
  await label.click()
  const side = page.getByLabel('잇기 Mapping')
  await side.getByRole('button', { name: '천천히 시작' }).click()
  await page.evaluate(() => (globalThis as unknown as { __v: (v: unknown) => void }).__v([0.5]))
  await expect.poll(() => page.evaluate(() => (globalThis as unknown as { __sets: { value: number }[] }).__sets.at(-1)?.value)).toBeCloseTo(0.3, 5)
  await page.screenshot({ path: 'test-results/combined-view.png' })
  await expect(page.getByRole('button', { name: '실행 취소' })).toHaveAttribute('title', /곡선 천천히 시작/)
  await page.getByRole('button', { name: '실행 취소' }).click()
  await expect(side.getByRole('slider', { name: /점/ })).toHaveCount(2)
})

test('똑같이 ↔ 새롭게: 0이면 TD 값 그대로, 올리면 이 잇기가 최근 낸 값들을 새 순서로 다시 엮어 보내고(범위 안), 작품에 기록되며 실행 취소된다', async ({ page }) => {
  await page.addInitScript(() => {
    const w = globalThis as unknown as { __s?: (s: unknown) => void; __bs?: (s: unknown) => void; __v?: (v: unknown) => void; __sets: { value: number }[]; creativeConnections: unknown }
    w.__sets = []
    const no = () => Promise.reject(new Error('not in this test'))
    w.creativeConnections = Object.freeze({
      askLocalAI: no, sendOsc: no, blenderRequest: no,
      startTdPicture: () => Promise.resolve({ status: 'listening', port: 7421 }), stopTdPicture: () => Promise.resolve({ status: 'stopped' }),
      onTdFrame: () => () => undefined, onTdThumb: () => () => undefined,
      onTdStructure: (cb: (s: unknown) => void) => { w.__s = cb; return () => undefined },
      startBlenderPicture: () => Promise.resolve({ status: 'listening', port: 7422 }), stopBlenderPicture: () => Promise.resolve({ status: 'stopped' }),
      onBlenderFrame: () => () => undefined,
      onBlenderStructure: (cb: (s: unknown) => void) => { w.__bs = cb; return () => undefined },
      tdWatch: () => Promise.resolve({ status: 'sent', count: 0 }),
      onTdValues: (cb: (v: unknown) => void) => { w.__v = cb; return () => undefined },
      blenderSet: (x: { value: number }) => { w.__sets.push(x); return Promise.resolve({ status: 'sent' }) },
    })
  })
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.evaluate(() => {
    const w = globalThis as unknown as { __s: (s: unknown) => void; __bs: (s: unknown) => void }
    w.__s({ v: 1, root: '/p/out', ops: [{ path: '/p/out', name: 'out', type: 'nullTOP', family: 'TOP', x: 200, y: 0, inputs: [], refs: ['/p/level'], pars: [] }, { path: '/p/level', name: 'level', type: 'analyzeCHOP', family: 'CHOP', x: 0, y: 0, inputs: [], refs: [], pars: [], chans: ['chan1'] }] })
    w.__bs({ v: 1, root: '/Scene', ops: [{ path: '/Cube/Wave', name: 'Wave', type: 'WAVE', family: 'MOD', x: 0, y: 0, inputs: [], refs: [], pars: [{ name: 'height', label: 'Height', value: 0.5, mode: 'constant' }] }, { path: '/Scene', name: 'Scene', type: 'SCENE', family: 'COMP', x: 0, y: 0, inputs: ['/Cube/Wave'], refs: [], pars: [] }] })
  })
  await page.getByRole('navigation', { name: '구조 고르기' }).getByRole('button', { name: 'TouchDesigner 실제 구조' }).click()
  await page.getByTestId('td-structure-canvas').locator('.react-flow__node', { hasText: 'level' }).click()
  const panel = page.getByLabel('level 매개변수')
  await panel.getByLabel('Blender 범위 시작').fill('0'); await panel.getByLabel('Blender 범위 끝').fill('2')
  await panel.getByRole('button', { name: '잇기', exact: true }).click()
  await panel.getByRole('button', { name: '펼치기' }).click()
  // TD 값이 1.5초 동안 0 → 1로 오르내림(이 잇기가 낸 값 0~2를 기억)
  await page.evaluate(async () => {
    const w = globalThis as unknown as { __v: (v: unknown) => void }
    for (let i = 0; i < 90; i++) { w.__v([Math.abs(Math.sin(i / 9))]); await new Promise((r) => setTimeout(r, 16)) }
  })
  const sets = () => page.evaluate(() => (globalThis as unknown as { __sets: { value: number }[] }).__sets.map((x) => x.value))
  // 0(똑같이): 0.5 → 정확히 1
  await page.evaluate(() => (globalThis as unknown as { __v: (v: unknown) => void }).__v([0.5]))
  await expect.poll(async () => (await sets()).at(-1)).toBe(1)
  const knob = panel.getByLabel('Mapping Wave · Height 똑같이 ↔ 새롭게')
  await knob.fill('1')
  await expect(panel.getByText('100%')).toBeVisible()
  // 새롭게 100%: TD가 계속 0.5(→1)를 보내도 Blender로는 기억의 새 배열이 감 — 범위 0~2 안, 1이 아닌 값이 나옴
  const before = (await sets()).length
  await page.evaluate(async () => {
    const w = globalThis as unknown as { __v: (v: unknown) => void }
    for (let i = 0; i < 70; i++) { w.__v([0.5 + (i % 2) * 1e-9]); await new Promise((r) => setTimeout(r, 16)) }
  })
  const after = (await sets()).slice(before)
  expect(after.length).toBeGreaterThan(5)
  for (const v of after) { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(2) }
  expect(after.some((v) => Math.abs(v - 1) > 0.2)).toBe(true)
  const undoBtn = page.getByRole('button', { name: '실행 취소' })
  await expect(undoBtn).toHaveAttribute('title', '똑같이 ↔ 새롭게: Wave · Height')
  await undoBtn.click()
  await expect(knob).toHaveValue('0')
})

test('버전 나무: 원래 작품에서 갈라진 버전, 그 버전에서 다시 갈라진 버전이 가지로 보이고, 바뀐 값 수가 보이며, 누르면 그 버전으로 간다', async ({ page }) => {
  await page.goto('/?start=example')
  const stage = page.getByRole('region', { name: '결과 전용 화면' })
  await recordedAtLeast(page, 2.5)
  const library = page.getByRole('complementary', { name: '라이브러리' })
  const restartFirst = async () => {
    await page.keyboard.press('Escape')
    await stage.focus(); await page.keyboard.press('l')
    await library.locator('.library-item').first().click({ button: 'right' })
    await page.getByRole('menuitem', { name: '여기서부터 다시 (새 버전)' }).click()
    await expect(page.getByRole('status').filter({ hasText: '새 버전' }).last()).toBeVisible()
  }
  // 1) 원래 작품에서 뜯고 → 다시(버전 1)
  await tearSomething(page); await restartFirst()
  const bar = page.getByRole('navigation', { name: '버전 비교' })
  // 버전 1에서 값 하나 바꾸기
  await bar.getByRole('button', { name: '다시', exact: true }).click()
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByRole('button', { name: 'Mapper', exact: true }).click()
  const amount = page.getByRole('spinbutton', { name: 'Amount 값' })
  await amount.fill('0.15'); await amount.press('Enter')
  await page.getByRole('button', { name: '결과', exact: true }).click()
  // 2) 버전 1을 보면서 뜯고 → 다시(버전 2, 버전 1의 가지)
  if (await library.isVisible()) await library.getByRole('button', { name: '라이브러리 닫기' }).click()
  await appRuns(page, 1.5)
  await tearSomething(page); await restartFirst()
  await bar.getByRole('button', { name: '나무' }).click()
  const tree = page.getByRole('region', { name: '버전 나무' })
  await expect(tree).toBeVisible()
  const root = tree.locator('.version-tree-root > li')
  await expect(root.locator('> ul > li')).toHaveCount(1) // 원래 작품 아래 가지 1개(버전 1)
  const v1 = root.locator('> ul > li').first()
  await expect(v1.locator('> .version-node')).toContainText('값 1개')
  await expect(v1.locator('> ul > li')).toHaveCount(1) // 버전 1 아래 가지 1개(버전 2)
  await expect(v1.locator('> ul > li > .version-node')).toHaveAttribute('aria-current', 'true') // 지금 보는 것
  await page.screenshot({ path: 'test-results/version-tree.png' })
  // 누르면 그 버전으로: 원래 작품
  await tree.getByRole('button', { name: /^원래 작품 · 우리 구조/ }).click()
  await expect(bar.getByRole('button', { name: '원래' })).toHaveAttribute('aria-pressed', 'true')
  await expect(tree.getByRole('button', { name: /^원래 작품 · 우리 구조/ })).toHaveAttribute('aria-current', 'true')
  // 버전 1로
  await v1.locator('> .version-node').click()
  await expect(v1.locator('> .version-node')).toHaveAttribute('aria-current', 'true')
  await tree.getByRole('button', { name: '버전 나무 닫기' }).click()
  await expect(tree).toHaveCount(0)
})

test('이것만 가져오기(결과에서): 버전에서 물체를 고르면 그 물체를 만드는 규칙에서 바꾼 값만 보이고, 원래 작품으로 가져오며(원래에서도 바뀌었으면 한 번 더 확인), 원래에서 실행 취소된다', async ({ page }) => {
  await page.goto('/?start=example')
  const stage = page.getByRole('region', { name: '결과 전용 화면' })
  await recordedAtLeast(page, 2.5)
  await tearSomething(page)
  await page.keyboard.press('Escape')
  await stage.focus(); await page.keyboard.press('l')
  const library = page.getByRole('complementary', { name: '라이브러리' })
  await library.locator('.library-item').first().click({ button: 'right' })
  await page.getByRole('menuitem', { name: '여기서부터 다시 (새 버전)' }).click()
  const bar = page.getByRole('navigation', { name: '버전 비교' })
  await bar.getByRole('button', { name: '다시', exact: true }).click()
  if (await library.isVisible()) await library.getByRole('button', { name: '라이브러리 닫기' }).click()
  // 버전에서 Mapper Amount 0.6 → 0.15
  const amount = page.getByRole('spinbutton', { name: 'Amount 값' })
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByRole('button', { name: 'Mapper', exact: true }).click()
  await amount.fill('0.15'); await amount.press('Enter')
  // 원래 작품에서도 그새 같은 값을 0.3으로 바꿔 둠
  await page.getByRole('button', { name: 'A 원본' }).click()
  await amount.fill('0.3'); await amount.press('Enter')
  await page.getByRole('button', { name: 'B 실험' }).click()
  await page.getByRole('button', { name: '결과', exact: true }).click()
  // 버전 화면에서 물체 고르기 → 가져오기 칸
  await appRuns(page, 0.8)
  await dragPick(page)
  const panel = page.getByRole('complementary', { name: '고른 물체' })
  const bringBox = panel.getByRole('region', { name: '원래 작품으로 이것만 가져오기' })
  await expect(bringBox).toContainText('Mapper · Amount')
  await expect(bringBox).toContainText('0.600 → 0.150')
  await page.screenshot({ path: 'test-results/bring-only-this.png' })
  await bringBox.getByRole('button', { name: /원래 작품으로 가져오기 \(1개\)/ }).click()
  await expect(bringBox.getByRole('status')).toContainText('원래 작품에서도 그새 바뀐 값이 있어요: Mapper · Amount')
  await bringBox.getByRole('button', { name: '그래도 가져오기' }).click()
  await expect(bringBox.getByRole('status')).toContainText('원래 작품으로 가져왔어요 · 1개')
  // 원래 작품에 0.15, 실행 취소 → 0.3
  await panel.getByRole('button', { name: '고르기 지우기' }).click()
  await bar.getByRole('button', { name: '원래' }).click()
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByRole('button', { name: 'Mapper', exact: true }).click()
  await expect(amount).toHaveValue('0.15')
  await expect(page.getByRole('button', { name: '실행 취소' })).toHaveAttribute('title', /이것만 가져오기: Amount/)
  await page.getByRole('button', { name: '실행 취소' }).click()
  await expect(amount).toHaveValue('0.3')
})

test('TIMELINE-UP(사용자 2026-11-06): 구조 화면 시간 막대를 확대·옮기기·전체로, 확대해도 순간을 집을 수 있다', async ({ page }) => {
  await page.addInitScript(() => {
    const w = globalThis as unknown as { __s?: (s: unknown) => void; creativeConnections: unknown }
    const no = () => Promise.reject(new Error('not in this test'))
    w.creativeConnections = Object.freeze({
      askLocalAI: no, sendOsc: no, blenderRequest: no,
      startTdPicture: () => Promise.resolve({ status: 'listening', port: 7421 }), stopTdPicture: () => Promise.resolve({ status: 'stopped' }),
      onTdFrame: () => () => undefined, onTdThumb: () => () => undefined,
      onTdStructure: (cb: (s: unknown) => void) => { w.__s = cb; return () => undefined },
      tdBranch: () => Promise.resolve({ status: 'applied' }), tdUnbranch: () => Promise.resolve({ status: 'applied' }),
    })
  })
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '구조', exact: true }).click()
  const snap = (rotate: number) => ({ v: 1, root: '/cw_probe/out_picture', ops: [
    { path: '/cw_probe/out_picture', name: 'out_picture', type: 'nullTOP', family: 'TOP', x: 200, y: 0, inputs: ['/cw_probe/turn'], refs: [], pars: [] },
    { path: '/cw_probe/turn', name: 'turn', type: 'transformTOP', family: 'TOP', x: 0, y: 0, inputs: [], refs: [], pars: [{ name: 'rotate', label: 'Rotate', value: rotate, mode: 'constant' }] },
  ] })
  for (let k = 0; k < 6; k++) { await page.evaluate((x) => (globalThis as unknown as { __s: (s: unknown) => void }).__s(x), snap(k)); await page.waitForTimeout(150) }
  await page.getByRole('navigation', { name: '구조 고르기' }).getByRole('button', { name: /TouchDesigner 실제 구조/ }).click()
  const bar = page.getByLabel('TouchDesigner 시간 기록'), zoomBox = bar.getByRole('group', { name: '시간 막대 확대' })
  await expect(bar.locator('.td-tick')).toHaveCount(6)
  // TIMELINE-HAND: 앱이 하지 않은 변화(TD에서 rotate를 바꿈) 5번이 따로 보이고, 무엇이 바뀌었는지 말한다
  await expect(bar.locator('.td-mark-hand')).toHaveCount(5)
  await expect(bar.locator('.td-mark-hand').first()).toHaveAttribute('title', /TouchDesigner에서 바뀜 · turn\.rotate/)
  await expect(zoomBox.getByRole('button', { name: '전체' })).toBeDisabled()
  const slider = bar.getByRole('slider', { name: '기록된 순간' })
  await slider.focus()
  for (let k = 0; k < 5; k++) await page.keyboard.press('+') // 지금(오른쪽 끝) 쪽으로 크게
  await expect(zoomBox).toContainText('배')
  expect(await bar.locator('.td-tick').count()).toBeLessThan(6) // 오래된 순간은 구간 밖
  await zoomBox.getByRole('button', { name: '앞으로 옮기기' }).click()
  await expect(zoomBox.getByRole('button', { name: '뒤로 옮기기' })).toBeEnabled()
  // 확대한 채로 막대를 누르면 보이는 구간 안의 순간을 고른다
  const box = await slider.boundingBox()
  await page.mouse.click(box!.x + 2, box!.y + box!.height / 2)
  await expect(bar).toContainText('초 전')
  await page.keyboard.press('0')
  await expect(bar.locator('.td-tick')).toHaveCount(6)
  await expect(zoomBox.getByRole('button', { name: '전체' })).toBeDisabled()
})

test('버전 나무에 TD 복사본: 우리 버전이 없어도 나무가 열리고, TD 원래 → 복사본 가지에 지금과 다른 값 수가 보이며, 눌러서 결과 화면을 복사본 ↔ 원래로 바꾼다', async ({ page }) => {
  await page.addInitScript(() => {
    const w = globalThis as unknown as { __s?: (s: unknown) => void; __calls: unknown[]; creativeConnections: unknown }
    w.__calls = []
    const no = () => Promise.reject(new Error('not in this test'))
    w.creativeConnections = Object.freeze({
      askLocalAI: no, sendOsc: no, blenderRequest: no,
      startTdPicture: () => Promise.resolve({ status: 'listening', port: 7421 }), stopTdPicture: () => Promise.resolve({ status: 'stopped' }),
      onTdFrame: () => () => undefined, onTdThumb: () => () => undefined,
      onTdStructure: (cb: (s: unknown) => void) => { w.__s = cb; return () => undefined },
      tdView: (x: unknown) => { w.__calls.push(['view', x]); return Promise.resolve({ status: 'sent' }) },
      tdBranch: (x: unknown) => { w.__calls.push(['branch', x]); return Promise.resolve({ status: 'applied' }) },
      tdUnbranch: (x: unknown) => { w.__calls.push(['unbranch', x]); return Promise.resolve({ status: 'applied' }) },
    })
  })
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '구조', exact: true }).click()
  const P = (n: string) => `/cw_probe/${n}`
  const snap = (rotate: number, scale: number) => ({ v: 1, root: P('out_picture'), ops: [
    { path: P('out_picture'), name: 'out_picture', type: 'nullTOP', family: 'TOP', x: 200, y: 0, inputs: [P('turn')], refs: [], pars: [] },
    { path: P('turn'), name: 'turn', type: 'transformTOP', family: 'TOP', x: 0, y: 0, inputs: [], refs: [], pars: [{ name: 'rotate', label: 'Rotate', value: rotate, mode: 'constant' }, { name: 'sx', label: 'Scale X', value: scale, mode: 'constant' }] },
  ] })
  const send = (s: unknown) => page.evaluate((x) => (globalThis as unknown as { __s: (s: unknown) => void }).__s(x), s)
  await send(snap(3, 1)); await send(snap(10, 2))
  await page.getByRole('navigation', { name: '구조 고르기' }).getByRole('button', { name: /TouchDesigner 실제 구조/ }).click()
  const time = page.getByLabel('TouchDesigner 시간 기록')
  await time.getByRole('slider', { name: '기록된 순간' }).focus(); await page.keyboard.press('Home')
  await time.getByRole('button', { name: '이 순간부터 다시 · 복사본으로' }).click()
  await expect(time).toContainText('복사본을 만들었어요')
  const sentId = await page.evaluate(() => ((globalThis as unknown as { __calls: [string, { id: string }][] }).__calls.find((c) => c[0] === 'branch')![1].id))
  await page.getByRole('button', { name: '결과', exact: true }).click()
  const bar = page.getByRole('navigation', { name: '버전 비교' })
  await expect(bar.getByRole('button', { name: '다시', exact: true })).toBeDisabled() // 우리 버전은 없음
  await bar.getByRole('button', { name: '나무' }).click()
  const td = page.getByRole('region', { name: '버전 나무' }).getByRole('list', { name: 'TouchDesigner 버전' })
  const copy = td.getByRole('button', { name: /부터 다시 · 복사본/ })
  await expect(copy).toContainText('지금 원래와 다른 값 2개') // rotate 3→10, Scale X 1→2
  await expect(td.getByRole('button', { name: /TouchDesigner 원래 작품/ })).toHaveAttribute('aria-current', 'true')
  await page.screenshot({ path: 'test-results/version-tree-td.png' })
  const views = () => page.evaluate(() => (globalThis as unknown as { __calls: [string, { path?: string | null }][] }).__calls.filter((c) => c[0] === 'view').map((c) => c[1].path))
  await copy.click()
  await expect.poll(async () => (await views()).at(-1)).toBe(`/cw_versions/v_${sentId}/out_picture`)
  await expect(copy).toHaveAttribute('aria-current', 'true')
  await td.getByRole('button', { name: /TouchDesigner 원래 작품/ }).click()
  await expect.poll(async () => (await views()).at(-1)).toBe(null)
  // COPY-DELETE(사용자 2026-11-06): 앱에서 복사본 지우기 → 실행 취소로 같은 id·같은 순간으로 되살림
  const calls = () => page.evaluate(() => (globalThis as unknown as { __calls: [string, { id?: string; ops?: unknown[] }][] }).__calls.filter((c) => c[0] !== 'view'))
  await td.getByRole('button', { name: '복사본 지우기' }).click()
  await expect.poll(async () => (await calls()).at(-1)).toEqual(['unbranch', { id: sentId }])
  await expect(copy).toHaveCount(0)
  await expect(page.getByRole('status').filter({ hasText: '복사본을 지웠어요' })).toBeVisible() // 목록 자리가 사라져도 결과는 앱 알림으로
  await page.keyboard.press('Control+z')
  await expect.poll(async () => (await calls()).at(-1)?.[0]).toBe('branch')
  const again = (await calls()).at(-1)![1]
  expect(again.id).toBe(sentId)
  expect(again.ops).toEqual((await calls()).find((c) => c[0] === 'branch')![1].ops)
  await expect(page.getByRole('region', { name: '버전 나무' }).getByRole('button', { name: /부터 다시 · 복사본/ })).toHaveCount(1) // 되살아나 나무에 다시
})

test('EXT-ADOPT-Q 복사본 값을 원래로: 그 순간 값 중 고른 것만 원래 TD로(바꾸기 전 값 = expect, 적용 확인), 실행 취소로 되돌림', async ({ page }) => {
  await page.addInitScript(() => {
    const w = globalThis as unknown as { __s?: (s: unknown) => void; __calls: unknown[]; creativeConnections: unknown }
    w.__calls = []
    const no = () => Promise.reject(new Error('not in this test'))
    w.creativeConnections = Object.freeze({
      askLocalAI: no, sendOsc: no, blenderRequest: no,
      startTdPicture: () => Promise.resolve({ status: 'listening', port: 7421 }), stopTdPicture: () => Promise.resolve({ status: 'stopped' }),
      onTdFrame: () => () => undefined, onTdThumb: () => () => undefined,
      onTdStructure: (cb: (s: unknown) => void) => { w.__s = cb; return () => undefined },
      tdView: () => Promise.resolve({ status: 'sent' }),
      tdBranch: () => Promise.resolve({ status: 'applied' }),
      tdSet: (x: unknown) => { w.__calls.push(['set', x]); return Promise.resolve({ status: 'applied', detail: '' }) },
    })
  })
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '구조', exact: true }).click()
  const P = (n: string) => `/cw_probe/${n}`
  const snap = (rotate: number, scale: number) => ({ v: 1, root: P('out_picture'), ops: [
    { path: P('out_picture'), name: 'out_picture', type: 'nullTOP', family: 'TOP', x: 200, y: 0, inputs: [P('turn')], refs: [], pars: [] },
    { path: P('turn'), name: 'turn', type: 'transformTOP', family: 'TOP', x: 0, y: 0, inputs: [], refs: [], pars: [{ name: 'rotate', label: 'Rotate', value: rotate, mode: 'constant' }, { name: 'sx', label: 'Scale X', value: scale, mode: 'constant' }] },
  ] })
  const send = (s: unknown) => page.evaluate((x) => (globalThis as unknown as { __s: (s: unknown) => void }).__s(x), s)
  await send(snap(3, 1)); await send(snap(10, 2))
  await page.getByRole('navigation', { name: '구조 고르기' }).getByRole('button', { name: /TouchDesigner 실제 구조/ }).click()
  const time = page.getByLabel('TouchDesigner 시간 기록')
  await time.getByRole('slider', { name: '기록된 순간' }).focus(); await page.keyboard.press('Home')
  await time.getByRole('button', { name: '이 순간부터 다시 · 복사본으로' }).click()
  await page.getByRole('button', { name: '결과', exact: true }).click()
  await page.getByRole('navigation', { name: '버전 비교' }).getByRole('button', { name: '나무' }).click()
  const tree = page.getByRole('region', { name: '버전 나무' })
  await tree.getByRole('button', { name: '원래로 가져오기…' }).click()
  const box = tree.getByRole('group', { name: '복사본 값을 원래로 가져오기' })
  await expect(box).toContainText('turn · Rotate 지금 10 → 3')
  await box.getByRole('checkbox', { name: /Scale X/ }).uncheck()
  await page.screenshot({ path: 'test-results/ext-adopt.png' })
  await box.getByRole('button', { name: '고른 값 원래로 (1개)' }).click()
  await expect(box.getByRole('status')).toContainText('turn · Rotate → 3')
  const sets = () => page.evaluate(() => (globalThis as unknown as { __calls: [string, unknown][] }).__calls.filter((c) => c[0] === 'set').map((c) => c[1]))
  expect(await sets()).toEqual([{ path: P('turn'), par: 'rotate', value: 3, confirm: true, expect: 10 }])
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByRole('button', { name: '실행 취소', exact: true }).click()
  await expect.poll(async () => (await sets()).at(-1)).toEqual({ path: P('turn'), par: 'rotate', value: 10, confirm: true, expect: 3 })
})

test('입자·소리에 꽂기: 라이브러리 우클릭으로 입자 빠르기·소리 FM 세기에 움직임을 꽂으면 그 움직임을 따르고(소리 쪽은 꽂은 배율을 숫자로도 보여 줌), 실행 취소로 뺀다', async ({ page }) => {
  await page.goto('/?start=example')
  const stage = page.getByRole('region', { name: '결과 전용 화면' })
  await recordedAtLeast(page, 2.5)
  await tearSomething(page)
  await page.keyboard.press('Escape')
  await stage.focus(); await page.keyboard.press('l')
  const library = page.getByRole('complementary', { name: '라이브러리' })
  const item = library.locator('.library-item').first()
  const canvas = page.getByTestId('clean-result-canvas')
  await expect(canvas).toHaveAttribute('data-particle-factor', '1.000') // 꽂기 전
  await item.click({ button: 'right' })
  await page.getByRole('menuitem', { name: /입자에 꽂기 · Particle Motion/ }).click()
  await expect(page.getByRole('status').filter({ hasText: '입자 빠르기가' })).toBeVisible()
  await expect(canvas).toHaveAttribute('data-shape-count', '0') // 3D 물체를 새로 만들지 않음
  const seen = new Set<string>()
  for (let i = 0; i < 20 && seen.size < 3; i++) { seen.add((await canvas.getAttribute('data-particle-factor')) ?? ''); await page.waitForTimeout(100) }
  expect(seen.size).toBeGreaterThan(1) // 잡은 움직임을 따라 배율이 바뀜
  // 소리
  const meter = page.getByTestId('audio-plug-meter')
  await expect(meter).toBeHidden()
  await item.click({ button: 'right' })
  await page.getByRole('menuitem', { name: /소리에 꽂기 · Audio FM/ }).click()
  await expect(meter).toBeVisible()
  await expect(meter).toContainText('소리 켜기로 들어 보기')
  await expect(meter).toContainText('소리 FM 세기')
  await page.screenshot({ path: 'test-results/plug-sound-particles.png' })
  // 실행 취소 1번 = 소리 꽂기만 빠짐, 2번 = 입자도
  await page.keyboard.press('Escape')
  await stage.focus(); await page.keyboard.press('Control+z')
  await expect(meter).toBeHidden()
  await page.keyboard.press('Control+z')
  await expect(canvas).toHaveAttribute('data-particle-factor', '1.000')
})

test('꽂을 3D 물체 고르기: 3D 물체가 둘이면 놓은 자리의 물체에 꽂히고, 우클릭 "2번째 3D 물체에 꽂기"로도 고른다', async ({ page }) => {
  await page.goto('/?start=example')
  const stage = page.getByRole('region', { name: '결과 전용 화면' }), canvas = page.getByTestId('clean-result-canvas')
  await recordedAtLeast(page, 2.5)
  await tearSomething(page)
  await page.keyboard.press('Escape')
  await stage.focus(); await page.keyboard.press('l')
  const drawer = page.getByRole('complementary', { name: '라이브러리' })
  const item = drawer.locator('.library-item').first()
  await item.click({ button: 'right' })
  await page.getByRole('menuitem', { name: /3D 물체에 꽂기 · 움직이는 방식/ }).click() // 첫 3D 물체가 생김
  await expect(canvas).toHaveAttribute('data-shape-count', '1')
  // 구조에서 3D 물체를 복제해 둘로
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByRole('button', { name: '3D Shape (Mock)', exact: true }).click()
  await page.getByRole('button', { name: '선택 노드 복제' }).click()
  await page.getByRole('button', { name: '결과', exact: true }).click()
  await expect(canvas).toHaveAttribute('data-shape-count', '2')
  const plugs = page.getByRole('complementary', { name: '꽂힌 것' })
  const first = await plugs.locator('section').first().getAttribute('data-target')
  // 2번째 물체(그림에서 왼쪽, 가로 39%·세로 50%) 위에 놓기
  if (!(await drawer.isVisible())) { await stage.focus(); await page.keyboard.press('l') }
  const box = (await canvas.boundingBox())!
  await drawer.locator('.library-item').first().dragTo(canvas, { targetPosition: { x: box.width * 0.39, y: box.height * 0.5 } })
  await expect(plugs.locator('section')).toHaveCount(2)
  const second = await plugs.locator('section').nth(1).getAttribute('data-target')
  expect(second).not.toBe(first)
  // 우클릭 "2번째 3D 물체에 꽂기"도 같은 물체로
  await drawer.locator('.library-item').first().click({ button: 'right' })
  await page.getByRole('menuitem', { name: '2번째 3D 물체에 꽂기' }).click()
  await expect(plugs.locator('section')).toHaveCount(3)
  expect(await plugs.locator('section').nth(2).getAttribute('data-target')).toBe(second)
  // 빈 곳에 놓으면 기본(첫 물체)
  await drawer.locator('.library-item').first().dragTo(canvas, { targetPosition: { x: box.width * 0.3, y: box.height * 0.85 } })
  await expect(plugs.locator('section')).toHaveCount(4)
  expect(await plugs.locator('section').nth(3).getAttribute('data-target')).toBe(first)
})

test('뜯은 규칙 붙이기: 물체를 뜯을 때 담은 만드는 규칙을 라이브러리 우클릭으로 지금 작품 구조에 새 노드로 붙이고(원래 노드 그대로), 실행 취소로 뺀다', async ({ page }) => {
  await page.goto('/?start=example')
  const stage = page.getByRole('region', { name: '결과 전용 화면' })
  await recordedAtLeast(page, 2.5)
  await tearSomething(page)
  await page.keyboard.press('Escape')
  await stage.focus(); await page.keyboard.press('l')
  const drawer = page.getByRole('complementary', { name: '라이브러리' })
  await drawer.locator('.library-item').first().click({ button: 'right' })
  await page.getByRole('menuitem', { name: /만드는 규칙 붙이기/ }).click()
  await expect(page.getByRole('status').filter({ hasText: '규칙을 붙였어요' })).toBeVisible()
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await expect(page.locator('.react-flow__node')).toHaveCount(5 + 3)
  await expect(page.getByRole('button', { name: 'Mapper · 붙임', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Mapper', exact: true })).toBeVisible() // 원래 그대로
  // Q-06: 붙인 노드는 결과가 아직 읽지 않음을 정직하게 표시(원래 노드는 표시 없음)
  await expect(page.locator('.react-flow__node .coverage-badge')).toHaveCount(3)
  await expect(page.locator('.react-flow__node', { hasText: 'Mapper · 붙임' })).toContainText('결과에 아직 반영 안 됨')
  await expect(page.locator('.react-flow__node', { hasText: 'Audio FM (Mock)' }).first()).toContainText('실제 소리(Web Audio)')
  await page.screenshot({ path: 'test-results/paste-rule.png' })
  await expect(page.getByRole('button', { name: '실행 취소' })).toHaveAttribute('title', /규칙 붙이기/)
  await page.getByRole('button', { name: '실행 취소' }).click()
  await expect(page.locator('.react-flow__node')).toHaveCount(5)
})

test('장면 그대로 붙이기: 시간 통째로 잡은 것도 우클릭으로 잡은 순간 작품 전체(결과 출력 빼고)를 새 노드로 붙이고, 실행 취소로 뺀다', async ({ page }) => {
  await page.goto('/?start=example')
  const stage = page.getByRole('region', { name: '결과 전용 화면' })
  await recordedAtLeast(page, 2)
  await stage.click({ button: 'right', position: { x: 300, y: 300 } })
  await page.getByRole('menuitem', { name: /잡기/ }).first().click()
  await expect(page.getByRole('status').filter({ hasText: '잡았어요' })).toBeVisible()
  await stage.focus(); await page.keyboard.press('l')
  const drawer = page.getByRole('complementary', { name: '라이브러리' })
  await drawer.locator('.library-item').first().click({ button: 'right' })
  await expect(page.getByRole('menuitem', { name: /만드는 규칙 붙이기/ })).toHaveCount(0) // 시간으로 잡은 것에는 뜯은 규칙이 없음
  await page.getByRole('menuitem', { name: /장면 그대로 붙이기/ }).click()
  await expect(page.getByRole('status').filter({ hasText: '장면을 붙였어요 · 노드 4개' })).toBeVisible()
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await expect(page.locator('.react-flow__node')).toHaveCount(5 + 4)
  await expect(page.getByRole('button', { name: 'Result · 붙임', exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: '실행 취소' }).click()
  await expect(page.locator('.react-flow__node')).toHaveCount(5)
})

test('pull 병합: 버전 나무에서 "원래로 합치기" → 버전에서만 바뀐 값은 골라져 있고 둘 다 바뀐 값은 충돌(기본 원래 유지)로 나란히, 합치면 원래 작품에 실행 취소 1번', async ({ page }) => {
  await page.goto('/?start=example'); await page.getByRole('button', { name: '구조', exact: true }).click(); await page.getByRole('button', { name: 'Mapper', exact: true }).click()
  await page.getByRole('button', { name: '원본 보호 실험 만들기' }).click()
  const amount = page.getByRole('spinbutton', { name: 'Amount 값' })
  await page.getByLabel('Inspector').getByText('상세 매개변수', { exact: true }).click()
  const offset = page.getByRole('spinbutton', { name: 'Offset 값' })
  // 버전(B): Amount 0.9, Offset 0.4 · 원래(A): Offset -0.2
  await amount.fill('0.9'); await amount.press('Enter'); await offset.fill('0.4'); await offset.press('Enter')
  const rename = page.getByRole('textbox', { name: '노드 이름' }); await rename.fill('바람 세기'); await rename.press('Tab') // Q-11: 이름도 합쳐진다
  await page.getByRole('button', { name: 'A 원본', exact: true }).click()
  await page.getByRole('button', { name: 'Mapper', exact: true }).click()
  await offset.fill('-0.2'); await offset.press('Enter')
  await page.getByRole('button', { name: '결과', exact: true }).click()
  await page.getByRole('navigation', { name: '버전 비교' }).getByRole('button', { name: '나무' }).click()
  await page.getByRole('button', { name: /원래 작품으로 합치기: 실험/ }).click()
  const panel = page.getByRole('dialog', { name: '원래 작품으로 합치기' })
  await expect(panel.getByRole('checkbox', { name: /값 · 바람 세기 · Amount/ })).toBeChecked() // 값 이름은 버전 쪽 이름으로 보임
  const clash = panel.getByRole('group', { name: '충돌: 바람 세기 · Offset' })
  await expect(clash.getByRole('radio', { name: /원래 유지 -0.200/ })).toBeChecked()
  await expect(clash.getByRole('radio', { name: /버전 것으로 0.400/ })).not.toBeChecked()
  await expect(panel.getByRole('checkbox', { name: /이름 · Mapper → 바람 세기/ })).toBeChecked()
  await page.screenshot({ path: 'test-results/merge-panel.png' })
  await panel.getByRole('button', { name: '원래 작품으로 합치기 (2개)' }).click()
  await expect(page.getByRole('status').filter({ hasText: '원래 작품으로 합쳤어요 · 2개' })).toBeVisible()
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByRole('button', { name: 'A 원본', exact: true }).click()
  await page.getByRole('button', { name: '바람 세기', exact: true }).click()
  await expect(amount).toHaveValue('0.9'); await expect(offset).toHaveValue('-0.2')
  await expect(page.getByRole('button', { name: '실행 취소', exact: true })).toHaveAttribute('title', /합치기: 실험/)
  await page.getByRole('button', { name: '실행 취소', exact: true }).click()
  await expect(amount).toHaveValue('0.6')
})

test('3단계 여러 신호 보내기: 보낼 것을 고르면(바람·입자·멈칫 등) 고른 채널만 한 번에 나가고, 값은 화면과 같으며 범위 안이다', async ({ page }) => {
  await page.addInitScript(() => {
    const w = globalThis as unknown as { __sig: Record<string, number>[]; __motion: number[]; creativeConnections: unknown }
    w.__sig = []; w.__motion = []
    const no = () => Promise.reject(new Error('not in this test'))
    w.creativeConnections = Object.freeze({ askLocalAI: no, sendOsc: no, blenderRequest: no,
      streamMotion: (x: { value: number }) => { w.__motion.push(x.value); return Promise.resolve({ status: 'streamed-unconfirmed' }) },
      streamSignals: (x: { target: string; values: Record<string, number> }) => { if (x.target === 'touchdesigner') w.__sig.push(x.values); return Promise.resolve({ status: 'streamed-unconfirmed', count: 1 }) } })
  })
  await page.goto('/?start=example')
  const stage = page.getByRole('region', { name: '결과 전용 화면' }), canvas = page.getByTestId('clean-result-canvas')
  await recordedAtLeast(page, 2.5)
  await tearSomething(page)
  await page.keyboard.press('Escape')
  await stage.focus(); await page.keyboard.press('l')
  const drawer = page.getByRole('complementary', { name: '라이브러리' })
  await drawer.locator('.library-item').first().dragTo(stage, { targetPosition: { x: 300, y: 300 } })
  await expect(canvas).toHaveAttribute('data-shape-count', '1')
  const plugs = page.getByRole('complementary', { name: '꽂힌 것' })
  const pick = plugs.getByRole('group', { name: 'TouchDesigner로 보낼 것' })
  await expect(pick.getByRole('checkbox', { name: /3D 물체 움직임/ })).toBeChecked()
  await expect(pick.getByRole('checkbox', { name: /3D 물체 움직임/ })).toBeDisabled() // 하나는 남아야 함
  await pick.getByRole('checkbox', { name: /바람/ }).check()
  await pick.getByRole('checkbox', { name: /입자 빠르기/ }).check()
  await pick.getByRole('checkbox', { name: /멈칫/ }).check()
  await pick.getByRole('checkbox', { name: /3D 물체 움직임/ }).uncheck()
  await plugs.getByRole('button', { name: 'TouchDesigner로 계속 보내기' }).click()
  await expect.poll(() => page.evaluate(() => (globalThis as unknown as { __sig: unknown[] }).__sig.length), { timeout: 5000, message: 'TD로 보낸 신호 10개 넘게' }).toBeGreaterThan(10)
  const sig = await page.evaluate(() => (globalThis as unknown as { __sig: Record<string, number>[] }).__sig)
  expect(sig.length).toBeGreaterThan(10)
  for (const v of sig) {
    expect(Object.keys(v).sort()).toEqual(['hesitate', 'particles', 'wind'])
    expect(v.wind).toBeGreaterThanOrEqual(0); expect(v.wind).toBeLessThanOrEqual(2)
    expect([0, 1]).toContain(v.hesitate)
    expect(v.particles).toBe(1) // 입자에는 꽂은 것이 없으니 배율 1
  }
  expect(new Set(sig.map((v) => v.wind)).size).toBeGreaterThan(1) // 바람이 실제로 변함
  expect(await page.evaluate(() => (globalThis as unknown as { __motion: number[] }).__motion.length)).toBe(0) // 움직임 채널은 안 고름
  await page.screenshot({ path: 'test-results/stream-channels.png' })
})

test('UCR-SLICE-01 두 실제 출력이 같은 구조를 따른다: TD로 보내는 "실제 소리 변조 지수"는 소리 엔진과 같은 목소리에서, 구조를 끊거나 Mapper를 바꾸면 소리와 TD 값이 함께 바뀐다', { tag: '@realtime' }, async ({ page }) => {
  await page.addInitScript(() => {
    const w = globalThis as unknown as { __sig: Record<string, number>[]; creativeConnections: unknown }
    w.__sig = []
    const no = () => Promise.reject(new Error('not in this test'))
    w.creativeConnections = Object.freeze({ askLocalAI: no, sendOsc: no, blenderRequest: no,
      streamMotion: () => Promise.resolve({ status: 'streamed-unconfirmed' }),
      streamSignals: (x: { target: string; values: Record<string, number> }) => { if (x.target === 'touchdesigner') w.__sig.push(x.values); return Promise.resolve({ status: 'streamed-unconfirmed', count: 1 }) } })
  })
  await page.goto('/?start=example')
  const stage = page.getByRole('region', { name: '결과 전용 화면' }), meter = page.getByTestId('audio-plug-meter')
  await recordedAtLeast(page, 1.5)
  await tearSomething(page)
  await page.keyboard.press('Escape')
  await stage.focus(); await page.keyboard.press('l')
  const drawer = page.getByRole('complementary', { name: '라이브러리' })
  await drawer.locator('.library-item').first().dragTo(stage, { targetPosition: { x: 300, y: 300 } })
  const plugs = page.getByRole('complementary', { name: '꽂힌 것' })
  const pick = plugs.getByRole('group', { name: 'TouchDesigner로 보낼 것' })
  await pick.getByRole('checkbox', { name: /바람/ }).check()
  await pick.getByRole('checkbox', { name: /실제 소리 변조 지수/ }).check()
  await pick.getByRole('checkbox', { name: /3D 물체 움직임/ }).uncheck()
  await plugs.getByRole('button', { name: 'TouchDesigner로 계속 보내기' }).click()
  await stage.hover(); await page.getByRole('button', { name: '소리 켜기' }).click()
  const sig = () => page.evaluate(() => (globalThis as unknown as { __sig: Record<string, number>[] }).__sig)
  const clear = () => page.evaluate(() => { (globalThis as unknown as { __sig: unknown[] }).__sig.length = 0 })
  await expect.poll(async () => (await sig()).filter((v) => (v.sound ?? 0) > 0).length, { timeout: 5000 }).toBeGreaterThan(3)
  // 소리 표시의 변조 지수와 TD로 보낸 값이 같은 계산(같은 순간은 아니라 범위만)
  for (const v of await sig()) { expect(v.sound).toBeGreaterThanOrEqual(0); expect(v.sound).toBeLessThanOrEqual(20) }
  await expect(meter).toContainText('변조 지수')

  // 구조: Mapper Amount 0 → 실제 소리 조절 0 → 변조 지수 0, TD에도 0
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByRole('button', { name: 'Mapper', exact: true }).click()
  const amount = page.getByRole('spinbutton', { name: 'Amount 값' }); await amount.fill('0'); await amount.press('Enter') // 예제의 Offset은 0
  await clear()
  await expect.poll(async () => (await sig()).length, { timeout: 5000 }).toBeGreaterThan(5)
  expect((await sig()).every((v) => v.sound === 0)).toBe(true)
  // 소리 → 결과 연결을 끊으면 소리도 조용, TD로는 소리 채널을 보내지 않음(지어내지 않음)
  await page.getByText('연결 편집 · 키보드 대안').click()
  await page.getByRole('button', { name: 'edge-audio-result 연결 해제' }).click()
  await clear()
  await expect.poll(async () => (await sig()).length, { timeout: 5000 }).toBeGreaterThan(5)
  expect((await sig()).every((v) => !('sound' in v) && 'wind' in v)).toBe(true)
  await page.getByRole('button', { name: '결과', exact: true }).click()
  await expect(meter).toHaveAttribute('data-audio-state', 'silent')
})

test('실제 소리(C7): 처음엔 꺼져 있고, "소리 켜기"를 누르면 Web Audio FM으로 실제 소리가 나며(분석기로 잰 세기 > 0), 소리 노드를 결과에서 끊으면 조용해지고 이유를 보이며, 끄면 멈춘다', { tag: '@realtime' }, async ({ page }) => {
  await page.goto('/?start=example')
  const stage = page.getByRole('region', { name: '결과 전용 화면' }), meter = page.getByTestId('audio-plug-meter')
  await expect(meter).toBeHidden() // 처음엔 꺼짐
  await stage.hover()
  await page.getByRole('button', { name: '소리 켜기' }).click()
  await expect(page.getByRole('button', { name: '소리 끄기' })).toHaveAttribute('aria-pressed', 'true')
  await expect(meter).toHaveAttribute('data-audio-state', 'sounding')
  await expect(meter).toContainText('실제 소리 · Audio FM (Mock) · Carrier 220Hz')
  await expect.poll(async () => Number(await meter.getAttribute('data-audio-level')), { timeout: 5000 }).toBeGreaterThan(0.001)
  await page.screenshot({ path: 'test-results/sound-on.png' })
  // 구조에서 소리 → 결과 연결을 끊으면 조용해짐(구조에 없는 소리를 지어내지 않음)
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByText('연결 편집 · 키보드 대안').click()
  await page.getByRole('button', { name: 'edge-audio-result 연결 해제' }).click()
  await page.getByRole('button', { name: '결과', exact: true }).click()
  await expect(meter).toHaveAttribute('data-audio-state', 'silent')
  await expect(meter).toContainText('결과(Result)의 소리 입력에 이어진 소리 노드(FM·식 소리)가 없어요')
  await expect.poll(async () => Number(await meter.getAttribute('data-audio-level')), { timeout: 5000 }).toBeLessThan(0.001)
  // 실행 취소 → 다시 소리
  await page.keyboard.press('Control+z')
  await expect(meter).toHaveAttribute('data-audio-state', 'sounding')
  await stage.hover()
  await page.getByRole('button', { name: '소리 끄기' }).click()
  await expect(meter).toBeHidden()
})

test('실제 소리 재조합: 붙인 장면의 소리 노드를 결과에 더 이으면 원래 소리와 함께 섞여 실제로 나고(목소리 2, 결과 소리 입력은 "섞기"), 실행 취소로 원래 소리만', { tag: '@realtime' }, async ({ page }) => {
  await page.goto('/?start=example')
  const stage = page.getByRole('region', { name: '결과 전용 화면' }), meter = page.getByTestId('audio-plug-meter')
  await recordedAtLeast(page, 1.5)
  await stage.click({ button: 'right', position: { x: 300, y: 300 } })
  await page.getByRole('menuitem', { name: /잡기/ }).first().click()
  await stage.focus(); await page.keyboard.press('l')
  const drawer = page.getByRole('complementary', { name: '라이브러리' })
  await drawer.locator('.library-item').first().click({ button: 'right' })
  await page.getByRole('menuitem', { name: /장면 그대로 붙이기/ }).click()
  await drawer.getByRole('button', { name: '라이브러리 닫기' }).click()
  await stage.hover(); await page.getByRole('button', { name: '소리 켜기' }).click()
  await expect(meter).toHaveAttribute('data-audio-voice', 'node-audio-fm')
  // 구조: 붙인 소리 노드 Carrier 440 → 결과 소리 입력에 교체 연결
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByRole('button', { name: 'Audio FM (Mock) · 붙임', exact: true }).click()
  const carrier = page.getByRole('spinbutton', { name: 'Carrier 값' })
  await carrier.fill('440'); await carrier.press('Enter')
  await page.getByText('연결 편집 · 키보드 대안').click()
  const out = page.getByLabel('출력 포트')
  await out.selectOption({ label: 'Audio FM (Mock) · 붙임 · Audio' })
  await page.getByLabel('입력 포트').selectOption({ label: 'Result · Audio' })
  await page.getByRole('button', { name: '연결', exact: true }).click()
  await expect(page.locator('.react-flow__node', { hasText: 'Result' }).first()).toContainText('audio · 섞기')
  await page.screenshot({ path: 'test-results/sound-mix-structure.png' })
  await page.getByRole('button', { name: '결과', exact: true }).click()
  await expect(meter).toHaveAttribute('data-audio-voices', '2')
  await expect(meter).toContainText('외 1개')
  await expect.poll(async () => Number(await meter.getAttribute('data-audio-level')), { timeout: 5000 }).toBeGreaterThan(0.001)
  await page.keyboard.press('Control+z')
  await expect(meter).toHaveAttribute('data-audio-voices', '1')
  await expect(meter).toHaveAttribute('data-audio-voice', 'node-audio-fm')
})

test('고른 소리만 듣기: 소리가 둘 이상이면 "지금 나는 소리" 목록에서 이것만 듣기·잠깐 끄기(작품은 안 바뀜)', { tag: '@realtime' }, async ({ page }) => {
  await page.goto('/?start=example')
  const stage = page.getByRole('region', { name: '결과 전용 화면' }), meter = page.getByTestId('audio-plug-meter')
  await recordedAtLeast(page, 1.5)
  await stage.click({ button: 'right', position: { x: 300, y: 300 } })
  await page.getByRole('menuitem', { name: /잡기/ }).first().click()
  await stage.focus(); await page.keyboard.press('l')
  const drawer = page.getByRole('complementary', { name: '라이브러리' })
  await drawer.locator('.library-item').first().click({ button: 'right' })
  await page.getByRole('menuitem', { name: /장면 그대로 붙이기/ }).click()
  await drawer.getByRole('button', { name: '라이브러리 닫기' }).click()
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByText('연결 편집 · 키보드 대안').click()
  await page.getByLabel('출력 포트').selectOption({ label: 'Audio FM (Mock) · 붙임 · Audio' })
  await page.getByLabel('입력 포트').selectOption({ label: 'Result · Audio' })
  await page.getByRole('button', { name: '연결', exact: true }).click()
  await page.getByRole('button', { name: '결과', exact: true }).click()
  await stage.hover(); await page.getByRole('button', { name: '소리 켜기' }).click()
  const list = page.getByRole('group', { name: '지금 나는 소리' })
  await expect(list.locator('.sound-voice')).toHaveCount(2)
  const pasted = list.locator('.sound-voice', { hasText: '붙임' })
  const pastedId = await meter.getAttribute('data-audio-heard').then((h) => h!.split(',').find((x) => x !== 'node-audio-fm')!)
  await pasted.getByRole('button', { name: '이것만' }).click()
  await expect(meter).toHaveAttribute('data-audio-heard', pastedId)
  await expect.poll(async () => Number(await meter.getAttribute('data-audio-level')), { timeout: 5000 }).toBeGreaterThan(0.001)
  await page.screenshot({ path: 'test-results/sound-solo.png' })
  await pasted.getByRole('button', { name: '이것만' }).click() // 다시 누르면 모두
  await expect(meter).toHaveAttribute('data-audio-heard', `node-audio-fm,${pastedId}`)
  await list.locator('.sound-voice', { hasNotText: '붙임' }).getByRole('button', { name: '끄기' }).click()
  await expect(meter).toHaveAttribute('data-audio-heard', pastedId)
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await expect(page.getByRole('button', { name: '실행 취소' })).toHaveAttribute('title', /연결 변경/) // 듣기 설정은 작품 기록이 아님
})

test('소리에서 움직임 뜯기(매체 동등성): 지금 나는 소리의 "뜯기" → 그 소리가 밝아지고 어두워진 움직임이 라이브러리에 들어가고, 3D 물체에 꽂으면 그대로 움직이며, 만드는 규칙도 함께', { tag: '@realtime' }, async ({ page }) => {
  await page.goto('/?start=example')
  const stage = page.getByRole('region', { name: '결과 전용 화면' }), canvas = page.getByTestId('clean-result-canvas')
  await stage.hover(); await page.getByRole('button', { name: '소리 켜기' }).click()
  await appRuns(page, 2.5)
  const list = page.getByRole('group', { name: '지금 나는 소리' })
  await list.getByRole('button', { name: '뜯기' }).click()
  await expect(page.getByRole('status').filter({ hasText: '소리에서 뜯었어요' })).toBeVisible()
  await stage.focus(); await page.keyboard.press('l')
  const drawer = page.getByRole('complementary', { name: '라이브러리' })
  const item = drawer.locator('.library-item').first()
  await expect(item).toContainText('소리 Audio FM (Mock)')
  await item.click({ button: 'right' })
  await expect(page.getByRole('menuitem', { name: /만드는 규칙 붙이기/ })).toBeVisible() // 소리를 만드는 규칙도 담김
  await page.getByRole('menuitem', { name: /3D 물체에 꽂기 · 움직이는 방식/ }).click()
  await expect(canvas).toHaveAttribute('data-shape-count', '1')
  const factors = new Set<string>()
  for (let i = 0; i < 12 && factors.size < 3; i++) { factors.add((await canvas.getAttribute('data-shape-factor')) ?? ''); await page.waitForTimeout(120) }
  expect(factors.size).toBeGreaterThan(2) // 소리의 움직임대로 3D 물체 속도가 변함
})

test('EXT-ACK-01/UNDO-01: TD가 거절하면 기록하지 않고 이유를 보이며, 답이 없으면 "확인 안 됨"으로 남겼다가 새 구조에서 값이 보이면 확인되고, 되돌리기가 거절되면 기록은 그대로', async ({ page }) => {
  await page.addInitScript(() => {
    const w = globalThis as unknown as { __s?: (s: unknown) => void; __answer: string; __sets: unknown[]; creativeConnections: unknown }
    w.__answer = 'rejected'; w.__sets = []
    const no = () => Promise.reject(new Error('not in this test'))
    w.creativeConnections = Object.freeze({
      askLocalAI: no, sendOsc: no, blenderRequest: no,
      startTdPicture: () => Promise.resolve({ status: 'listening', port: 7421 }), stopTdPicture: () => Promise.resolve({ status: 'stopped' }),
      onTdFrame: () => () => undefined, onTdThumb: () => () => undefined,
      onTdStructure: (cb: (s: unknown) => void) => { w.__s = cb; return () => undefined },
      tdView: () => Promise.resolve({ status: 'sent' }),
      tdSet: (x: unknown) => { w.__sets.push(x); return Promise.resolve(w.__answer === 'rejected' ? { status: 'rejected', detail: 'TouchDesigner kept a different value (1.0), e.g. the parameter clamps its range' } : { status: w.__answer, detail: w.__answer === 'unknown' ? 'TouchDesigner가 3초 안에 답하지 않았어요' : '' }) },
    })
  })
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '구조', exact: true }).click()
  const snap = (value0: number) => ({ v: 1, root: '/cw_probe/amount', ops: [{ path: '/cw_probe/amount', name: 'amount', type: 'constantCHOP', family: 'CHOP', x: 0, y: 0, inputs: [], refs: [], pars: [{ name: 'value0', label: 'Value 0', value: value0, mode: 'constant' }] }] })
  const send = (s: unknown) => page.evaluate((x) => (globalThis as unknown as { __s: (s: unknown) => void }).__s(x), s)
  const answer = (a: string) => page.evaluate((a) => { (globalThis as unknown as { __answer: string }).__answer = a }, a)
  await send(snap(0.6))
  await page.getByRole('navigation', { name: '구조 고르기' }).getByRole('button', { name: /TouchDesigner 실제 구조/ }).click()
  await page.getByTestId('td-structure-canvas').locator('.react-flow__node', { hasText: 'amount' }).click()
  const panel = page.getByLabel('amount 매개변수'), field = panel.getByLabel('Value 0 값')
  const undoBtn = page.getByRole('button', { name: '실행 취소' })
  await expect(undoBtn).toBeDisabled()
  // 1) 거절 → 기록 없음 + 이유
  await field.fill('5'); await field.press('Enter')
  await expect(panel).toContainText('TouchDesigner가 거절했어요: TouchDesigner kept a different value')
  await expect(undoBtn).toBeDisabled()
  // 2) 답 없음 → "확인 안 됨"으로 남김(성공이라 말하지 않음)
  await answer('unknown')
  await field.fill('0.25'); await field.press('Enter')
  await expect(panel).toContainText('결과 불명: TouchDesigner가 3초 안에 답하지 않았어요')
  await expect(undoBtn).toHaveAttribute('title', 'TouchDesigner Value 0 (적용 확인 안 됨)')
  // 새 구조에서 바꾼 값이 보이면 확인됨으로 정리
  await send(snap(0.25))
  await expect(undoBtn).toHaveAttribute('title', 'TouchDesigner Value 0')
  // 3) 되돌리기를 TD가 거절 → 기록은 그대로(되돌렸다고 하지 않음)
  await answer('rejected')
  await undoBtn.click()
  await expect(page.getByRole('alert')).toContainText('실행 취소: Value 0 못 했어요')
  await expect(undoBtn).toHaveAttribute('title', 'TouchDesigner Value 0')
  // 4) 되돌리기 적용됨 → 기록이 다시 실행 쪽으로
  await answer('applied')
  await undoBtn.click()
  // Q-01 전제 조건: 되돌리기는 "우리가 넣은 값(0.25)이 지금 그대로일 때만" 바꾸기 전 값(0.6)으로
  await expect.poll(() => page.evaluate(() => (globalThis as unknown as { __sets: unknown[] }).__sets.at(-1))).toEqual({ path: '/cw_probe/amount', par: 'value0', value: 0.6, confirm: true, expect: 0.25 })
  await expect(undoBtn).toBeDisabled()
  await expect(page.getByRole('button', { name: '다시 실행' })).toBeEnabled()
})

test('Q-05 깨진 라이브러리: 읽지 못한 기록은 따로 보관하고 알리며, 새로 잡아도 원래 기록을 잃지 않는다', async ({ page }) => {
  await page.addInitScript(() => { const w = globalThis as unknown as { localStorage: Storage; sessionStorage: Storage }; if (!w.sessionStorage.getItem('seeded')) { w.sessionStorage.setItem('seeded', '1'); w.localStorage.setItem('cw.library.v1', '{"version":1,"items":[{"id":"broken-1"}],"externals":[]}') } })
  await page.goto('/?start=example')
  const stage = page.getByRole('region', { name: '결과 전용 화면' })
  await stage.focus(); await page.keyboard.press('l')
  await expect(page.getByRole('complementary', { name: '라이브러리' }).getByRole('alert')).toContainText('라이브러리 항목 1개를 읽지 못했어요')
  await page.keyboard.press('Escape')
  await appRuns(page, 1.5)
  await stage.click({ button: 'right', position: { x: 300, y: 300 } })
  await page.getByRole('menuitem', { name: /잡기/ }).first().click()
  await expect(page.getByRole('status').filter({ hasText: '잡았어요' })).toBeVisible()
  const kept = await page.evaluate(() => localStorage.getItem('cw.library.v1.unreadable'))
  expect(kept).toBe('{"version":1,"items":[{"id":"broken-1"}],"externals":[]}')
})

test('Q-23 결과 계산이 느리면 보인다: 평소엔 숨김, 바퀴마다 70ms씩 막히면 "결과 계산이 느려요"', { tag: '@realtime' }, async ({ page }) => {
  await page.goto('/?start=example')
  const note = page.getByTestId('stage-perf'), canvas = page.getByTestId('clean-result-canvas')
  await expect(canvas).toHaveAttribute('data-frame-p95', /\d/, { timeout: 5000 })
  await expect(note).toBeHidden()
  await page.evaluate(() => { const raf = (globalThis as unknown as { requestAnimationFrame: (f: () => void) => number }).requestAnimationFrame; const spin = () => { const t = performance.now(); while (performance.now() - t < 70) { /* 일부러 막음 */ } raf(spin) }; raf(spin) })
  await expect(note).toBeVisible({ timeout: 20000 })
  await expect(note).toContainText('결과 계산이 느려요')
  await expect(note).toHaveAttribute('title', /p95 \d+ms/) // 숫자는 title에만(화면 읽기 프로그램이 1초마다 읽지 않게)
  await expect(page.getByTestId('audio-plug-meter')).toHaveAttribute('aria-live', 'off')
  expect(Number(await canvas.getAttribute('data-frame-p95'))).toBeGreaterThan(50)
})

test('Q-20 Inspector: 고른 노드를 실제로 누가 읽고 결과까지 어떤 길로 가는지, 연결을 끊으면 바로 바뀐다', async ({ page }) => {
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByRole('button', { name: 'Mapper', exact: true }).click()
  const reach = page.getByRole('complementary', { name: 'Inspector' }).locator('.inspector-reach')
  await expect(reach).toContainText('실제 소리(Web Audio)')
  await expect(reach).toContainText('MOCK 그림')
  await expect(reach).toContainText('Mapper → Audio FM (Mock) → Result')
  await page.screenshot({ path: 'test-results/inspector-reach.png' })
  await page.getByText('연결 편집 · 키보드 대안').click()
  await page.getByRole('button', { name: 'edge-mapper-audio 연결 해제' }).click()
  await page.getByRole('button', { name: 'Mapper', exact: true }).click()
  await expect(reach).toContainText('Mapper → Particle Motion (Mock) → Result')
  await expect(reach).not.toContainText('실제 소리(Web Audio)')
})

test('Q-05/Q-29 라이브러리 파일로 내보내기 → 지운 뒤 가져오기로 되살림, 같은 것은 건너뜀', async ({ page }) => {
  await page.goto('/?start=example')
  const stage = page.getByRole('region', { name: '결과 전용 화면' })
  await recordedAtLeast(page, 1.5)
  await stage.click({ button: 'right', position: { x: 300, y: 300 } })
  await page.getByRole('menuitem', { name: /잡기/ }).first().click()
  await stage.focus(); await page.keyboard.press('l')
  const drawer = page.getByRole('complementary', { name: '라이브러리' }), items = drawer.locator('.library-item')
  await expect(items).toHaveCount(1)
  const [dl] = await Promise.all([page.waitForEvent('download'), drawer.getByRole('button', { name: '파일로 내보내기' }).click()])
  const file = { name: 'lib.json', mimeType: 'application/json', buffer: await readFile((await dl.path())!) }
  await items.first().click({ button: 'right' }); await page.getByRole('menuitem', { name: '지우기' }).click()
  await expect(items).toHaveCount(0)
  await drawer.getByLabel('라이브러리 파일에서 가져오기').setInputFiles(file)
  await expect(page.getByRole('status').filter({ hasText: '라이브러리에 1개 가져왔어요' })).toBeVisible()
  await expect(items).toHaveCount(1)
  await drawer.getByLabel('라이브러리 파일에서 가져오기').setInputFiles(file)
  await expect(page.getByRole('status').filter({ hasText: '이미 있는 것 1개 건너뜀' })).toBeVisible()
  await expect(items).toHaveCount(1)
})

test('결과 계산 중 오류가 나도 멈추지 않는다: 한 바퀴를 건너뛰고 이유를 보이며 그림·바람은 계속', async ({ page }) => {
  await page.addInitScript(() => {
    const w = globalThis as unknown as { creativeConnections: unknown }
    const no = () => Promise.reject(new Error('not in this test'))
    w.creativeConnections = Object.freeze({ askLocalAI: no, sendOsc: no, blenderRequest: no,
      streamMotion: () => Promise.resolve({ status: 'streamed-unconfirmed' }),
      streamSignals: () => { throw new Error('일부러 낸 오류') } }) // 보내는 쪽이 바로 예외
  })
  await page.goto('/?start=example')
  const stage = page.getByRole('region', { name: '결과 전용 화면' }), canvas = page.getByTestId('clean-result-canvas')
  await recordedAtLeast(page, 1.5)
  await tearSomething(page)
  await page.keyboard.press('Escape')
  await stage.focus(); await page.keyboard.press('l')
  await page.getByRole('complementary', { name: '라이브러리' }).locator('.library-item').first().dragTo(stage, { targetPosition: { x: 300, y: 300 } })
  const plugs = page.getByRole('complementary', { name: '꽂힌 것' })
  await plugs.getByRole('group', { name: 'TouchDesigner로 보낼 것' }).getByRole('checkbox', { name: /바람/ }).check()
  await plugs.getByRole('button', { name: 'TouchDesigner로 계속 보내기' }).click()
  await expect(page.getByTestId('stage-error')).toContainText('결과 계산 중 오류가 나서 이 바퀴는 건너뛰었어요: 일부러 낸 오류')
  const w1 = await canvas.getAttribute('data-wind')
  await expect.poll(() => canvas.getAttribute('data-wind'), { timeout: 5000, message: '오류 뒤에도 결과 고리가 계속 돌아 바람 값이 바뀜' }).not.toBe(w1) // 고리는 계속 돈다
})

test('Q-12 Delay 없는 고리: 지우지 않고 막힌 이유를 사람 말로 보이고, "Delay 넣어 풀기" 한 번 → 실행 가능, 실행 취소로 돌아감', async ({ page }) => {
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByText('연결 편집 · 키보드 대안').click()
  await page.getByLabel('출력 포트').selectOption({ label: 'Mapper · Control' })
  await page.getByLabel('입력 포트').selectOption({ label: 'Mapper · Signal' })
  await page.getByLabel('기존 연결 교체').check() // single 입력이라 명시 교체(바람 대신 자기 출력)
  await page.getByRole('button', { name: '연결', exact: true }).click()
  const report = page.getByTestId('structure-report')
  await expect(report).toContainText('실행 차단 있음')
  const item = report.getByRole('list', { name: '막힌 연결' }).getByRole('listitem')
  await expect(item).toHaveCount(1)
  await expect(item).toContainText('Mapper → Mapper: Delay 없이 자기에게 돌아오는 고리')
  await page.screenshot({ path: 'test-results/zero-delay-loop.png' })
  await item.getByRole('button', { name: 'Delay 넣어 풀기' }).click()
  await expect(report).toContainText('실행 가능한 구조')
  await expect(page.locator('.react-flow__node', { hasText: 'Delay (고리 풀기)' })).toHaveCount(1)
  await page.screenshot({ path: 'test-results/zero-delay-loop-fixed.png' })
  await page.keyboard.press('Control+z')
  await expect(report).toContainText('실행 차단 있음')
  await expect(page.locator('.react-flow__node', { hasText: 'Delay (고리 풀기)' })).toHaveCount(0)
})

test('RANDOM-BROKEN-Q 랜덤이 남긴 Delay 없는 고리: 시작 설명·작품 이름·구조 화면에 숨기지 않고, 풀기 한 번이면 실행 가능', async ({ page }) => {
  await page.goto('/?seed=291') // seed 291 = 자라난 그물 + 남긴 고리(start.test.ts가 고리 있는 seed를 확인)
  await page.getByRole('button', { name: '구조부터 랜덤 생성' }).first().click()
  await expect(page.getByText(/Delay 없는 고리도 지우지 않고 그대로 두었어요/)).toBeVisible()
  await page.getByRole('button', { name: '구조', exact: true }).click()
  const report = page.getByTestId('structure-report')
  await expect(report).toContainText('실행 차단 있음')
  const items = report.getByRole('list', { name: '막힌 연결' }).getByRole('listitem')
  await expect(items.first()).toContainText('Delay 없이 자기에게 돌아오는 고리')
  await page.screenshot({ path: 'test-results/random-kept-loop.png' })
  // 남긴 고리 연결(…-g-loop)을 풀면 전부 풀림 — 어느 줄인지는 이름으로 찾지 않고, 버튼을 차례로 눌러 실행 가능해질 때까지(최대 줄 수)
  const n = await items.count()
  for (let i = 0; i < n && !(await report.textContent())!.includes('실행 가능한 구조'); i++) await items.first().getByRole('button', { name: 'Delay 넣어 풀기' }).click()
  await expect(report).toContainText('실행 가능한 구조')
})

test('Q-20 하나씩 꺼 보기: Inspector가 "빼면 소리가 얼마나 바뀌나"를 계산으로 보이고, 잠깐 꺼 보면 실제 소리 변조가 0 — 작품은 안 바뀌고 결과 화면에 숨기지 않음', { tag: '@realtime' }, async ({ page }) => {
  await page.goto('/?start=example')
  const stage = page.getByRole('region', { name: '결과 전용 화면' }), meter = page.getByTestId('audio-plug-meter')
  await stage.hover(); await page.getByRole('button', { name: '소리 켜기' }).click()
  await expect(meter).toHaveAttribute('data-audio-state', 'sounding')
  await expect.poll(async () => Number(await meter.getAttribute('data-audio-index')), { timeout: 5000 }).toBeGreaterThan(0.01)
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByRole('button', { name: 'Mapper', exact: true }).click()
  const cause = page.getByTestId('inspector-cause')
  await expect(cause).toContainText('빼면 소리가 조절이 0이 됨')
  await expect(cause).toHaveAttribute('data-change', '1.0000')
  await page.screenshot({ path: 'test-results/cause-probe-inspector.png' })
  await cause.getByRole('button', { name: '잠깐 꺼 보기' }).click()
  await expect(page.getByRole('button', { name: '실행 취소' })).toBeDisabled() // 작품 기록에 안 남음
  await page.getByRole('button', { name: '결과', exact: true }).click()
  await expect(meter).toHaveAttribute('data-probe-off', 'node-mapper')
  await expect(meter).toContainText('잠깐 꺼 본 것 1개(Mapper) — 작품은 그대로')
  await expect.poll(async () => Number(await meter.getAttribute('data-audio-index')), { timeout: 5000 }).toBe(0) // 실제 소리 변조가 사라짐
  await page.screenshot({ path: 'test-results/cause-probe-result.png' })
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await cause.getByRole('button', { name: '다시 켜기' }).click()
  await page.getByRole('button', { name: '결과', exact: true }).click()
  await expect(meter).toHaveAttribute('data-probe-off', '')
  await expect.poll(async () => Number(await meter.getAttribute('data-audio-index')), { timeout: 5000 }).toBeGreaterThan(0.01)
})

test('AI-ERR-TEXT(real-app): 로컬 AI가 꺼져 있으면 할 일을 말하고, AI 패널을 최대화해도 오류 띠가 가려지지 않는다', async ({ page }) => {
  await page.addInitScript(() => {
    const w = globalThis as unknown as { creativeConnections: unknown }
    const no = () => Promise.reject(new Error('not in this test'))
    w.creativeConnections = Object.freeze({ sendOsc: no, blenderRequest: no,
      askLocalAI: () => Promise.reject(new Error("Error invoking remote method 'cw:local-ai': Error: Local AI unavailable: connect ECONNREFUSED 127.0.0.1:11434")) })
  })
  await page.goto('/?start=example'); await page.getByRole('button', { name: '구조', exact: true }).click()
  const panel = page.getByRole('region', { name: 'AI 요청' })
  await panel.getByRole('button', { name: 'AI 요청 최대화' }).click()
  await panel.getByRole('button', { name: '로컬 AI에게 제안 받기' }).click()
  const alert = page.getByRole('alert').filter({ hasText: 'Ollama' })
  await expect(alert).toContainText('로컬 AI(Ollama)가 켜져 있지 않아')
  await expect(alert).not.toContainText('Error invoking remote method')
  const onTop = await alert.evaluate((el) => { const r = el.getBoundingClientRect(); const d = (globalThis as unknown as { document: { elementFromPoint(x: number, y: number): unknown } }).document; const hit = d.elementFromPoint(r.left + 20, r.top + r.height / 2) as { closest?: (s: string) => unknown } | null; return !!hit?.closest?.('[role=alert]') })
  expect(onTop).toBe(true)
})

test('TD-REFIT(real-app): 단계가 늘거나 줄면(꽂기·빼기) 직접 옮기지 않았을 때 구조를 다시 화면에 맞춘다', async ({ page }) => {
  await page.addInitScript(() => {
    const w = globalThis as unknown as { __s?: (s: unknown) => void; creativeConnections: unknown }
    const no = () => Promise.reject(new Error('not in this test'))
    w.creativeConnections = Object.freeze({ askLocalAI: no, sendOsc: no, blenderRequest: no,
      startTdPicture: () => Promise.resolve({ status: 'listening', port: 7421 }), stopTdPicture: () => Promise.resolve({ status: 'stopped' }),
      onTdFrame: () => () => undefined, onTdThumb: () => () => undefined,
      onTdStructure: (cb: (s: unknown) => void) => { w.__s = cb; return () => undefined } })
  })
  await page.goto('/?start=example'); await page.getByRole('button', { name: '구조', exact: true }).click()
  const op = (name: string, x: number, inputs: string[] = []) => ({ path: `/cw_probe/${name}`, name, type: 'nullTOP', family: 'TOP', x, y: 0, inputs: inputs.map((n) => `/cw_probe/${n}`), refs: [], pars: [] })
  const send = (ops: unknown[]) => page.evaluate((s) => (globalThis as unknown as { __s: (s: unknown) => void }).__s(s), { v: 1, root: '/cw_probe/out', ops })
  await send([op('out', 200, ['a']), op('a', 0)])
  await page.getByRole('navigation', { name: '구조 고르기' }).getByRole('button', { name: /TouchDesigner 실제 구조/ }).click()
  const canvas = page.getByTestId('td-structure-canvas')
  await expect(canvas.locator('.react-flow__node')).toHaveCount(2)
  await send([op('out', 200, ['a']), op('a', 0, ['far']), op('far', -2500)])
  const far = canvas.locator('.react-flow__node[data-id="/cw_probe/far"]')
  await expect(far).toHaveCount(1)
  await expect.poll(async () => { const c = (await canvas.boundingBox())!, b = (await far.boundingBox())!; return b.x >= c.x - 1 && b.x + b.width <= c.x + c.width + 1 }).toBe(true)
})

test('PANE-REFIT(real-app): 구조 ↔ 나란히로 칸 크기가 바뀌면 직접 옮기지 않았을 때 구조를 새 칸에 다시 맞춘다', async ({ page }) => {
  await page.addInitScript(() => {
    const w = globalThis as unknown as { __s?: (s: unknown) => void; creativeConnections: unknown }
    const no = () => Promise.reject(new Error('not in this test'))
    w.creativeConnections = Object.freeze({ askLocalAI: no, sendOsc: no, blenderRequest: no,
      startTdPicture: () => Promise.resolve({ status: 'listening', port: 7421 }), stopTdPicture: () => Promise.resolve({ status: 'stopped' }),
      onTdFrame: () => () => undefined, onTdThumb: () => () => undefined,
      onTdStructure: (cb: (s: unknown) => void) => { w.__s = cb; return () => undefined } })
  })
  await page.setViewportSize({ width: 1600, height: 900 })
  await page.goto('/?start=example'); await page.getByRole('button', { name: '구조', exact: true }).click()
  const op = (name: string, x: number, y: number, inputs: string[] = []) => ({ path: `/cw_probe/${name}`, name, type: 'nullTOP', family: 'TOP', x, y, inputs: inputs.map((n) => `/cw_probe/${n}`), refs: [], pars: [] })
  await page.evaluate((s) => (globalThis as unknown as { __s: (s: unknown) => void }).__s(s), { v: 1, root: '/cw_probe/out', ops: [
    op('out', 600, 0, ['a', 'b', 'c']), op('a', 0, 300), op('b', 0, 0), op('c', 0, -300)] })
  await page.getByRole('navigation', { name: '구조 고르기' }).getByRole('button', { name: /TouchDesigner 실제 구조/ }).click()
  const canvas = page.getByTestId('td-structure-canvas')
  await expect(canvas.locator('.react-flow__node')).toHaveCount(4)
  const inside = async () => { const c = (await canvas.boundingBox())!; for (const n of await canvas.locator('.react-flow__node').all()) { const b = (await n.boundingBox())!; if (b.x < c.x - 1 || b.y < c.y - 1 || b.x + b.width > c.x + c.width + 1 || b.y + b.height > c.y + c.height + 1) return false } return true }
  await expect.poll(inside).toBe(true)
  await page.getByRole('button', { name: '나란히', exact: true }).click()
  await expect(canvas.locator('.react-flow__node')).toHaveCount(4)
  await expect.poll(inside, { timeout: 3000 }).toBe(true)
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await expect.poll(inside, { timeout: 3000 }).toBe(true)
})

test('PANE-REFIT(real-app): 우리 구조도 구조 → 나란히로 칸이 좁아지면 모든 노드가 새 칸 안에 보인다', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 900 })
  await page.goto('/?start=example'); await page.getByRole('button', { name: '구조', exact: true }).click()
  const pane = page.locator('.react-flow').first()
  await expect(pane.locator('.react-flow__node').first()).toBeVisible()
  const inside = async () => { const c = (await pane.boundingBox())!; for (const n of await pane.locator('.react-flow__node').all()) { const b = (await n.boundingBox())!; if (b.x < c.x - 1 || b.y < c.y - 1 || b.x + b.width > c.x + c.width + 1 || b.y + b.height > c.y + c.height + 1) return false } return true }
  await expect.poll(inside).toBe(true)
  await page.getByRole('button', { name: '나란히', exact: true }).click()
  await expect.poll(inside, { timeout: 3000 }).toBe(true)
})

test('HINT-ON-PICTURE(real-app): 결과 그림 위 안내 글은 밝은 그림 위에서도 읽히도록 어두운 받침 위에 있다', async ({ page }) => {
  await page.goto('/?start=example')
  const hint = page.locator('.pick-hint').first()
  await expect(hint).toBeVisible()
  const bg = await hint.evaluate((el) => el.ownerDocument.defaultView!.getComputedStyle(el).backgroundColor)
  const m = bg.match(/rgba?\(([\d.]+), ([\d.]+), ([\d.]+)(?:, ([\d.]+))?\)/)!
  expect(Number(m[4] ?? 1)).toBeGreaterThan(0.6)
  expect(Math.max(Number(m[1]), Number(m[2]), Number(m[3]))).toBeLessThan(40)
})

test('LIBRARY-ESC(real-app): Esc로 열린 라이브러리를 닫고, 이름 입력 중 Esc는 입력만 취소한다', async ({ page }) => {
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '라이브러리', exact: true }).click()
  const drawer = page.getByRole('complementary', { name: '라이브러리' }).or(page.getByRole('dialog', { name: '라이브러리' })).or(page.locator('[aria-label="라이브러리"]'))
  await expect(drawer.first()).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(drawer).toHaveCount(0)
  await page.keyboard.press('l')
  await expect(drawer.first()).toBeVisible()
  await drawer.first().getByRole('searchbox').or(drawer.first().getByPlaceholder('이름·태그 검색')).first().focus()
  await page.keyboard.press('Escape')
  await expect(drawer.first()).toBeVisible()
})

test('LIBRARY-ESC(real-app): 버전 나무도 Esc로 닫힌다', async ({ page }) => {
  await page.goto('/?start=example')
  const stage = page.getByRole('region', { name: '결과 전용 화면' })
  await recordedAtLeast(page, 2.5)
  const library = page.getByRole('complementary', { name: '라이브러리' })
  await tearSomething(page)
  await stage.focus(); await page.keyboard.press('l')
  await library.locator('.library-item').first().click({ button: 'right' })
  await page.getByRole('menuitem', { name: '여기서부터 다시 (새 버전)' }).click()
  await page.getByRole('navigation', { name: '버전 비교' }).getByRole('button', { name: '나무' }).click()
  const tree = page.getByRole('region', { name: '버전 나무' })
  await expect(tree).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(tree).toHaveCount(0)
  // 합치기 창도 Esc로 닫힌다(닫기 = 아무것도 바꾸지 않음 — MergePanel의 닫기와 같은 길)
  await page.getByRole('navigation', { name: '버전 비교' }).getByRole('button', { name: '나무' }).click()
  await page.getByRole('button', { name: /원래 작품으로 합치기: / }).first().click()
  const panel = page.getByRole('dialog', { name: '원래 작품으로 합치기' })
  await expect(panel).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(panel).toHaveCount(0)
})

test('LIB-STORE-Q: 예전 localStorage 라이브러리는 새 저장소(브라우저 = IndexedDB)로 복사되고 예전 키는 그대로 · 어디에 저장하는지 보임', async ({ page }) => {
  const P = (n: string) => `/cw_probe/${n}`
  const item = { id: 'ext-mig-1', kind: 'external', source: 'td', name: 'look (noiseTOP)', nameEdited: false, folder: '', tags: [], createdAt: 1, rootPath: P('look'), ops: [{ path: P('look'), name: 'look', type: 'noiseTOP', family: 'TOP', x: 0, y: 0, inputs: [], refs: [], pars: [] }], sockets: [] }
  const old = JSON.stringify({ version: 1, items: [], externals: [item] })
  await page.addInitScript(([lib]) => { const w = globalThis as unknown as { localStorage: Storage }; if (!w.localStorage.getItem('cw.library.v1')) w.localStorage.setItem('cw.library.v1', lib!) }, [old])
  await page.goto('/?start=example')
  await expect.poll(async () => JSON.parse((await storedLibrary(page)) ?? '{"externals":[]}').externals.map((x: { id: string }) => x.id)).toEqual(['ext-mig-1'])
  expect(await page.evaluate(() => localStorage.getItem('cw.library.v1'))).toBe(old) // 예전 키는 지우지도 고치지도 않음
  await page.getByRole('button', { name: '라이브러리' }).first().click()
  await expect(page.getByTestId('library-where')).toContainText('IndexedDB')
  await expect(page.getByRole('complementary', { name: '라이브러리' })).toContainText('look (noiseTOP)')
})

test('CW-508 다른 원리로 다시 만들기: 잡은 것 → 후보(실제로 돌림, 재구성 후보·기준선 구분) → 고른 후보가 구조에 새 노드로 · 실행 취소', async ({ page }) => {
  await page.goto('/?start=example')
  const stage = page.getByRole('region', { name: '결과 전용 화면' })
  await recordedAtLeast(page, 3)
  await stage.click({ button: 'right', position: { x: 300, y: 200 } })
  await page.getByRole('menuitem', { name: /통째로 잡기/ }).click()
  await stage.focus(); await page.keyboard.press('l')
  const item = page.getByRole('complementary', { name: '라이브러리' }).locator('.library-item').first()
  await item.click({ button: 'right' })
  await page.getByRole('menuitem', { name: '다른 원리로 다시 만들기 · 후보 찾기' }).click()
  const panel = page.getByTestId('invent-panel')
  await expect(panel.locator('li')).toHaveCount(3)
  await expect(panel).toContainText('기준선(원리 아님)')
  await expect(panel).toContainText('원래 원리를 알 수는 없어요')
  await panel.locator('li[data-principle="flocking"]').getByRole('button', { name: '구조에 넣기' }).click()
  await expect(page.locator('.react-flow__node', { hasText: '입자 무리 후보' })).toHaveCount(1)
  await expect(page.locator('.react-flow__node', { hasText: '후보 크기 맞춤(식)' })).toHaveCount(1)
  await page.getByRole('button', { name: '실행 취소', exact: true }).click()
  await expect(page.locator('.react-flow__node', { hasText: '입자 무리 후보' })).toHaveCount(0)
})
