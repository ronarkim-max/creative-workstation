/**
 * CW-604 "도구가 원래 전용 프로젝트 경로에 하드코딩되지 않으며 원본이 없어진 경우도 고장 이유·수정 경로를 안다" — 화면에서.
 * 등급: e2e(진짜 Chromium · 진짜 앱 · 라이브러리의 진짜 도구). 단위는 skill-reuse.test.ts(끝점·역할·포트 없음의 이유).
 * 길: 작품 A(입자 → 소리)에서 값 바꾸기를 도구로 → 작품 B(예제)에서 그 도구는 A의 노드 id가 아니라 **역할(모양)**로 대상을 찾는다 →
 *     B에서 그 대상 노드를 지우면(원본이 없어짐) 미리 보기가 막고 이유를 말하며 쓰기 단추가 꺼진다 → 노드를 되살리면(실행 취소) 다시 쓸 수 있다.
 */
import { expect } from '@playwright/test'
import { test } from './fixtures.ts'

test('CW-604: 도구는 다른 작품에서 역할로 대상을 찾고 · 대상이 없어지면 막고 이유를 말하며 · 되살리면 다시 쓸 수 있다', async ({ page }) => {
  await page.goto('/?start=sim')
  await page.getByRole('button', { name: '구조', exact: true }).click()
  const list = page.getByRole('complementary', { name: '작품 구성' })
  await list.getByRole('button', { name: /Particles/ }).first().click()
  const count = page.getByRole('spinbutton', { name: 'Count 값' })
  await count.fill('250'); await count.press('Enter')
  await page.getByRole('button', { name: '도구로 저장' }).click()
  const pick = page.getByLabel('도구 고르기')
  await pick.selectOption({ index: 1 }); await page.getByRole('button', { name: '등록', exact: true }).click(); await expect(pick).toContainText('등록됨')
  // 다른 작품 B
  await page.getByRole('button', { name: '명령 검색' }).click(); await page.getByRole('combobox', { name: '명령 검색' }).fill('예제로 시작'); await page.keyboard.press('Enter')
  const dlg = page.getByRole('alertdialog', { name: '저장하지 않은 변경' }); if (await dlg.isVisible().catch(() => false)) await dlg.getByRole('button', { name: '저장하지 않고 계속' }).click()
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByLabel('도구 고르기').selectOption({ index: 1 })
  const preview = page.getByRole('button', { name: '미리 보기', exact: true }), write = page.getByRole('button', { name: '이 작품에 쓰기' }), pv = page.getByTestId('skill-preview')
  await preview.click()
  await expect(pv).toHaveAttribute('data-ok', 'true')
  await expect(pv).toContainText('Particle Motion (Mock).Count = 250') // A의 "Particles (실제 시뮬레이션)"가 아니라 B에서 같은 역할의 노드
  // 그 대상 노드를 지움(원본이 없어짐)
  await list.getByRole('button', { name: 'Particle Motion (Mock)', exact: true }).click()
  await page.getByRole('button', { name: '선택 노드 삭제', exact: true }).click()
  await preview.click()
  await expect(pv).toHaveAttribute('data-ok', 'false')
  await expect(pv).toContainText('이대로는 못 써요')
  const blocking = pv.locator('li[data-blocking="true"]')
  await expect(blocking.first()).toContainText('이 작품에 맞는 노드가 없어요'); await expect(blocking.first()).toContainText('필요한 것: visual 종류에 count 값') // 무엇이 필요한지
  await expect(blocking.first()).toContainText('시연 때는 Particles (실제 시뮬레이션)'); await expect(blocking.first()).toContainText('그런 노드를 더하거나') // 고칠 길
  await expect(page.getByLabel(/도구 역할 .*에 쓸 노드/)).toContainText('맞는 노드 없음')
  // 그래도 쓰기를 누르면: 작품은 그대로이고 이유를 말한다(몰래 다른 노드에 쓰지 않음)
  const nodes = page.getByTestId('structure-canvas').locator('.react-flow__node'), n0 = await nodes.count()
  await write.click()
  await expect(page.getByRole('alert').filter({ hasText: '이 작품에 맞는 노드가 없어 못 썼어요(작품은 그대로)' })).toBeVisible()
  await expect(nodes).toHaveCount(n0)
  // 고칠 길: 노드를 되살림(실행 취소) → 다시 쓸 수 있음 → 쓰면 그 값
  await page.getByRole('button', { name: '실행 취소', exact: true }).click()
  await preview.click()
  await expect(pv).toHaveAttribute('data-ok', 'true')
  await write.click()
  await expect(page.getByRole('status').filter({ hasText: '도구를 썼어요' })).toBeVisible()
  await list.getByRole('button', { name: 'Particle Motion (Mock)', exact: true }).click()
  await expect(page.getByRole('spinbutton', { name: 'Count 값' })).toHaveValue('250')
})
