import { expect, test } from './fixtures.ts'
// CW-906: "단축키가 텍스트 입력과 충돌하지 않으며" — 글을 쓰는 중에는 한 글자 단축키(C 포착 · L 라이브러리 · T 시간줄)·Delete·Backspace·Ctrl+Z가
// 작품을 건드리지 않고 글자로만 들어간다. 그리고 같은 키가 글 밖에서는 실제로 동작한다(막힌 것이 단축키가 죽어서가 아님을 확인).
test('CW-906 글 쓰는 중에는 단축키가 작품을 건드리지 않는다: C·L·T·Delete·Backspace·Ctrl+Z는 글자로만 들어가고, 글 밖에서는 같은 키가 동작한다', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', e => errors.push(e.message))
  await page.goto('/?start=example'); await page.getByRole('button', { name: '구조', exact: true }).click()
  await expect(page.locator('.react-flow__node')).toHaveCount(5)
  const library = page.getByRole('complementary', { name: '라이브러리' })
  const undo = page.getByRole('button', { name: '실행 취소', exact: true })
  const nodes = page.locator('.react-flow__node')
  // 1) 구조 보기: 노드를 골라 둔 채 숫자 칸에서 값 지우기(Backspace·Delete) — 새면 고른 노드가 지워진다
  await page.getByRole('button', { name: 'Mapper', exact: true }).click()
  const amount = page.getByRole('spinbutton', { name: 'Amount 값' })
  await amount.click(); await page.keyboard.press('Backspace'); await page.keyboard.press('Delete'); await page.keyboard.press('Control+z'); await page.keyboard.press('Escape')
  await expect(nodes).toHaveCount(5); await expect(undo).toBeDisabled()
  // 대조: 글 밖에서는 Delete가 고른 노드를 지우고 Ctrl+Z가 되돌린다
  await page.getByRole('region', { name: '작품 보기 영역' }).focus()
  await page.keyboard.press('Delete'); await expect(nodes).toHaveCount(4)
  await page.keyboard.press('Control+z'); await expect(nodes).toHaveCount(5)
  await page.keyboard.press('Control+Shift+z'); await expect(nodes).toHaveCount(4)
  await page.keyboard.press('Control+z'); await expect(nodes).toHaveCount(5)
  // 2) 나란히 보기: 글 칸에 c·l·t를 쓰면 글자로만 들어감(포착·라이브러리·시간줄 안 열림)
  await page.getByRole('button', { name: '나란히', exact: true }).click()
  const input = page.getByLabel('AI에게 요청할 변경')
  const before = await input.inputValue(); await input.click(); await page.keyboard.press('End'); await page.keyboard.type('clt CLT'); await expect(input).toHaveValue(before + 'clt CLT')
  await page.keyboard.press('Delete'); await page.keyboard.press('Backspace'); await expect(input).toHaveValue(before + 'clt CL')
  await expect(library).toBeHidden(); await expect(nodes).toHaveCount(5)
  await expect(page.getByRole('button', { name: '다시 실행', exact: true })).toBeEnabled() // 위의 되돌리기 기록 그대로 — 글 쓰는 동안 새 편집이 생기지 않음
  // 대조: 글 밖에서는 L이 라이브러리를 연다
  await page.getByRole('region', { name: '작품 보기 영역' }).focus()
  await page.keyboard.press('l'); await expect(library).toBeVisible()
  await page.keyboard.press('Escape'); await expect(library).toBeHidden()
  expect(errors).toEqual([])
})
