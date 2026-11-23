import { test, expect } from './fixtures.ts'
import { expectNoNotice, recordedAtLeast } from './wait.ts'
import { dragPick, storedLibrary, tearSomething } from './loop-helpers.ts'

// 잡기·물체 고르기·뜯기·꽂기·여기서부터 다시·시작 카드·미리 보기 — 예전 loop.spec.ts(2776줄)를 주제별로 나눈 것 중 하나(시험 내용·이름 그대로, STRUCT-WIRING-01)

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
  // 기록이 결과를 그대로 담는가(2026-11-06, 결함 M2를 어떤 시험도 못 잡던 빈 곳). MOCK-REMOVE-01: 궤도 입자 빠르기 = 기본 빠르기(1) × (0.25 + 1.5 × force),
  // force = 바람 × Mapper 세기(연결대로) → 프레임마다 (빠르기 − 0.25)/바람이 같은 값이고, 바람은 실제로 변한다(빠르기를 상수로 기록하면 여기서 실패)
  await expect.poll(async () => (await storedLibrary(page)) !== null).toBe(true)
  const rec = (JSON.parse((await storedLibrary(page)) ?? '{}') as { items: { record: { wind: number[]; speed: number[] } }[] }).items[0]!.record
  const ratios = rec.speed.map((v, i) => (v - 0.25) / rec.wind[i]!).filter(Number.isFinite)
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
  const sound = panel.getByRole('checkbox', { name: 'Audio FM' })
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
  await expectNoNotice(page, '뜯었어요')
  await page.getByRole('button', { name: '결과', exact: true }).click()
  await page.getByRole('button', { name: '라이브러리', exact: true }).click()
  const search = page.getByRole('searchbox', { name: '라이브러리 검색' })
  await search.fill('c')
  await expect(search).toHaveValue('c')
  await expectNoNotice(page, '뜯었어요')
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
  await expect(page.getByRole('button', { name: '3D Shape', exact: true })).toBeVisible()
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
  await expect(page.getByRole('status').filter({ hasText: '새 버전' })).toContainText('결정적 재생')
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
  await expect(card).toContainText('취향으로 거르지 않아요')
  await expect(card).toContainText('MOCK 노드 없음') // EXT-RANDOM-01: 랜덤은 실제 계산 노드로만(예전 MOCK 바람·입자 대신 — 바람 data-wind는 이제 없음)
  // 구조(노드 목록)를 읽고 결과로 돌아옴 — 시작 카드는 결과 화면에만 뜸
  const outline = async () => { await page.getByRole('button', { name: '구조', exact: true }).click(); const t = await page.getByRole('complementary', { name: '작품 구성' }).textContent(); await page.getByRole('button', { name: '결과', exact: true }).click(); return t }
  const first = await outline()
  let changed = false
  for (let i = 0; i < 5 && !changed; i++) {
    await card.getByRole('button', { name: '다시 굴리기' }).click()
    changed = (await outline()) !== first
  }
  expect(changed).toBe(true)
  // 일부만 다시: 식 그림만 → 연결 모양·노드는 그대로(식만 바뀜 — 단위 시험 ext-random.test가 식이 바뀌는 것까지 확인)
  const before = await outline()
  await card.getByRole('checkbox', { name: '식 그림' }).check()
  await card.getByRole('button', { name: '고른 것만 다시' }).click()
  expect(await outline()).toBe(before)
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
