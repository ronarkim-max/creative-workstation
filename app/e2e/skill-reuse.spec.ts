/**
 * PK-17 종료 조건(e2e — 진짜 Chromium의 결과 바퀴·라이브러리 저장소·도구 자리·실행 취소, 외부 프로그램 없음):
 * A(작품 1)에서 3D 표면을 뜯어 B(입자 → 소리)에 붙이고 이은 **방법**을 도구로 저장 → 카드(받는 것·만드는 것·확인된 정도: 시연 재현) → 사람이 등록 →
 * 다른 작품 C(처음 예제)에서 미리 보기(역할을 모양으로·범위 바꾸기를 C 쪽 범위로 다시 맞춤·전후 값) → 쓰기 → 구조에 보통 노드로 → 판 고정 표시 → 실행 취소 한 번.
 */
import { expect, test } from './fixtures.ts'
import { recordedAtLeast } from './wait.ts'

test('조각 재조립 방법을 도구로: B에서 저장 · 재현 확인 · 등록 → C에서 미리 보기(범위 다시 맞춤) → 쓰기 → 실행 취소 한 번', async ({ page }) => {
  test.setTimeout(120_000)
  await page.goto('/?start=work1')
  await recordedAtLeast(page, 3)
  const c = page.getByTestId('clean-result-canvas'), box = (await c.boundingBox())!, panel = page.getByRole('complementary', { name: '고른 물체' })
  for (const [dx, dy] of [[0, 0], [8, 6], [-9, 7], [6, -10], [-12, -6]]) {
    await page.mouse.click(box.x + box.width / 2 + dx, box.y + box.height * 0.52 + dy)
    if (await panel.isVisible() && /3D 형태의 한 자리/.test(await panel.innerText())) break
  }
  await expect(panel).toContainText('3D 형태의 한 자리')
  await panel.getByText('어디서 자를까 · 상태 담기').click()
  const cut = panel.locator('details.object-cut')
  for (const name of ['Particles (실제 시뮬레이션)', '결합 발진기(박동)', 'Mapper', 'Sensor/Noise']) await cut.getByRole('checkbox', { name, exact: true }).uncheck()
  await panel.getByRole('button', { name: /^뜯기/ }).click()
  await expect(page.getByRole('status').filter({ hasText: '뜯었어요' })).toBeVisible()

  // B: 붙이고 잇기(PK-10 그대로)
  await page.goto('/?start=sim')
  await recordedAtLeast(page, 2)
  await page.getByRole('button', { name: '라이브러리', exact: true }).click()
  await page.getByRole('complementary', { name: '라이브러리' }).locator('.library-item').first().click({ button: 'right' })
  await page.getByRole('menuitem', { name: /조각 펼쳐서 고치기/ }).click()
  const asm = page.getByTestId('fragment-bench').getByTestId('bench-port')
  await asm.getByLabel('Push 받을 곳').selectOption('node-mapper.out')
  await asm.getByLabel('3D 형태 (실제 표면 계산) · Energy 보낼 곳').selectOption('node-audio-fm.mod')
  await asm.getByRole('button', { name: '이렇게 붙이고 잇기' }).click()
  await expect(page.getByRole('status').filter({ hasText: '조각을 붙이고 이었어요' })).toBeVisible()
  await page.getByRole('button', { name: '라이브러리', exact: true }).click()
  await page.getByRole('button', { name: '구조', exact: true }).click()

  // 방금 한 것(붙이고 잇기 한 번) → 도구
  await page.getByRole('button', { name: '도구로 저장' }).click()
  await expect(page.getByRole('status').filter({ hasText: '도구로 저장했어요' })).toBeVisible()
  const pick = page.getByLabel('도구 고르기')
  await pick.selectOption({ index: 1 })
  await expect(pick).toContainText('시험 통과 · 등록 전')
  const card = page.getByTestId('skill-card')
  await card.locator('summary').click()
  await expect(card.getByRole('list', { name: '도구가 받는 것' })).toContainText('mapper')
  await expect(card.getByRole('list', { name: '도구가 받는 것' })).toContainText('시연 범위')
  await expect(card.getByRole('list', { name: '도구가 만드는 것' })).toContainText('범위 바꾸기')
  await expect(card.getByRole('list', { name: '도구가 만드는 것' })).toContainText('조각')
  await expect(card.getByRole('list', { name: '도구가 확인된 정도' }).locator('li[data-grade="EXACT"]')).toHaveCount(1) // 시연 재현
  await page.getByRole('button', { name: '등록', exact: true }).click()
  await expect(pick).toContainText('등록됨')

  // C: 다른 작품(처음 예제 — Mapper → 소리 · 입자 Mock). 앱 안에서 작품을 바꿈(명령 검색) — 다시 켜기(page.goto)는 지금
  // 라이브러리 저장소에서 도구가 사라지는 기존 결함(library-backend mergeLibraries가 skills를 버림 — requests/PK-17-skill.md (0))이 있어 쓰지 않음.
  await page.getByRole('button', { name: '명령 검색' }).click()
  await page.getByRole('combobox', { name: '명령 검색' }).fill('예제로 시작')
  await page.keyboard.press('Enter')
  await page.getByRole('alertdialog', { name: '저장하지 않은 변경' }).getByRole('button', { name: '저장하지 않고 계속' }).click() // B는 저장 안 한 변경(붙이고 잇기)
  if (!(await page.locator('.react-flow').isVisible())) await page.getByRole('button', { name: '구조', exact: true }).click()
  await expect(page.locator('.react-flow__node', { hasText: '3D 형태' })).toHaveCount(0)
  await expect(page.locator('.react-flow__node', { hasText: 'Particle Motion' })).toHaveCount(1)
  const nodes = await page.locator('.react-flow__node').count()
  await page.getByLabel('도구 고르기').selectOption({ index: 1 })
  await expect(page.getByLabel('도구 역할 $1에 쓸 노드').locator('option').first()).toHaveText(/Mapper/)
  await expect(page.getByLabel('도구 역할 $2에 쓸 노드').locator('option').first()).toHaveText(/Audio FM/)
  await page.getByRole('button', { name: '미리 보기', exact: true }).click()
  const pv = page.getByTestId('skill-preview')
  await expect(pv).toHaveAttribute('data-ok', 'true')
  await expect(pv.locator('label.skill-map[data-mode="refit"]').filter({ hasText: '다시 맞춤(MAP-02)' })).toHaveCount(1) // 소리 쪽 받던 범위가 B와 달라 다시 맞춤
  await expect(pv.getByRole('list', { name: '미리 보기 전후 값' }).locator('li[data-changed="true"]').first()).toBeVisible()
  // STATE-DEFAULT-01: 붙일 조각은 기본 = 뜯은 순간 상태(라이브러리 항목에서 찾음) — 결과 바퀴에 넣는 App 연결이 있으므로 "앱 연결 전"이라고 말하지 않는다(R0-STATE-FEEDBACK-01)
  await expect(pv.locator('label.skill-state[data-from="captured"]').filter({ hasText: '뜯은 순간 상태에서' })).toHaveCount(1)
  await expect(pv.locator('label.skill-state')).not.toContainText('앱 연결 전')
  await pv.scrollIntoViewIfNeeded(); await page.screenshot({ path: 'test-results/pk17-skill-preview.png' })
  await page.getByRole('button', { name: '이 작품에 쓰기' }).click()
  await expect(page.getByRole('status').filter({ hasText: '도구를 썼어요' })).toBeVisible()
  // 쓸 때 알림: 아직 넣지 않았다 — 돌기 시작할 때 넣어 보고 안 맞으면 처음부터(단정하지 않음), "앱 연결 대기"가 아님
  await expect(page.getByRole('status').filter({ hasText: '조각 1개는 돌기 시작할 때 뜯은 순간 상태를 넣어 봐요(안 맞으면 처음부터 시작' })).toBeVisible()
  await expect(page.getByRole('status').filter({ hasText: '앱 연결 대기' })).toHaveCount(0)
  await expect(page.locator('.react-flow__node', { hasText: '3D 형태 (실제 표면 계산)' })).toHaveCount(1)
  await expect(page.locator('.react-flow__node', { hasText: '범위 바꾸기' })).toHaveCount(2) // 보통 식 노드 — 사람이 직접 고침
  await expect(page.getByTestId('skill-pin')).toContainText('지금 판')
  await page.screenshot({ path: 'test-results/pk17-skill-applied.png' })
  await page.getByRole('button', { name: '실행 취소', exact: true }).click()
  await expect(page.locator('.react-flow__node')).toHaveCount(nodes)
  await expect(page.locator('.react-flow__node', { hasText: '범위 바꾸기' })).toHaveCount(0)
})
