/**
 * LAW-TRANSFER-01 화면(e2e · 진짜 Chromium · 사용자 PC 아님): 씨앗 작품 + 식 노드(센서 → 식 → 소리 Motion)를 파일로 열고,
 * Inspector의 식 자리 안 "원리만 다른 매체에 쓰기"에서 입자(그림) Force를 고르면 원래와 다른 점이 줄마다 실제/재구성 근거와 함께 보이고,
 * "이 규칙 쓰기" = 새 식 노드(같은 글) + 범위 바꾸기 노드가 구조에 생기며, 실행 취소 한 번에 사라진다. 원래 식은 그대로.
 */
import { expect, test } from './fixtures.ts'
import { executeTransaction } from '../src/model/commands.ts'
import { createSeedProject } from '../src/model/seed.ts'
import { serializeProject } from '../src/model/format.ts'
import { exprNode } from '../src/loop/templates.ts'

function work(): Buffer {
  const law = exprNode('law', 'sin(x * 6) * 0.5 + 0.5'); law.label = '접힘 규칙'
  const r = executeTransaction({ document: createSeedProject(), revision: 0 }, { id: 'w', label: 'w', origin: 'user', ops: [
    { type: 'node.add', args: { node: law, position: { x: 260, y: 360 } } },
    { type: 'edge.connect', args: { edge: { id: 'e-in', source: { nodeId: 'node-sensor-noise', portId: 'out' }, target: { nodeId: 'law', portId: 'in' } } } },
    { type: 'edge.connect', args: { edge: { id: 'e-out', source: { nodeId: 'law', portId: 'out' }, target: { nodeId: 'node-audio-fm', portId: 'motion' } } } },
  ] })
  if (!r.ok) throw new Error(r.error.message)
  return Buffer.from(serializeProject(r.state.document), 'utf8')
}

test('LAW-TRANSFER-01: 식의 규칙만 다른 매체(입자 Force)에 쓰고 · 다른 점을 근거와 함께 보이고 · 실행 취소 한 번', async ({ page }) => {
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/?start=example')
  await page.getByLabel('작품 파일 열기').setInputFiles({ name: 'law-transfer.v3.json', mimeType: 'application/json', buffer: work() })
  const dlg = page.getByRole('alertdialog', { name: '저장하지 않은 변경' }); if (await dlg.isVisible().catch(() => false)) await dlg.getByRole('button', { name: '저장하지 않고 계속' }).click()
  await page.getByRole('button', { name: '구조', exact: true }).click()
  const area = page.getByRole('complementary', { name: '작품 구성' })
  await area.getByRole('button', { name: '접힘 규칙', exact: true }).click()
  const insp = page.getByLabel('Inspector'), box = insp.getByTestId('law-transfer')
  await box.locator('summary').first().click()
  await box.getByLabel('원리를 쓸 곳').selectOption('node-particle-motion.force')
  const table = box.getByRole('table', { name: '원래와 다른 점' })
  await expect(table.locator('tr', { hasText: '규칙(식 글)' })).toHaveAttribute('data-grade', '실제')
  await expect(table.locator('tr', { hasText: '값 범위' })).toHaveAttribute('data-grade', '재구성')
  await expect(table.locator('tr', { hasText: '규칙이 그대로 옮겨졌나' })).toContainText('차 최대 0.00e+0')
  await box.getByRole('button', { name: '이 규칙 쓰기' }).click()
  await expect(box.getByRole('status')).toContainText('그림')
  await expect(area.getByRole('button', { name: '접힘 규칙 · 원리 → Particle Motion', exact: true })).toBeVisible()
  await expect(area.getByRole('button', { name: /^범위 바꾸기 · 접힘 규칙/ })).toBeVisible()
  await page.screenshot({ path: test.info().outputPath('law-transfer.png') })
  await page.keyboard.press('Control+z')
  await expect(area.getByRole('button', { name: '접힘 규칙 · 원리 → Particle Motion', exact: true })).toHaveCount(0)
  await expect(area.getByRole('button', { name: '접힘 규칙', exact: true })).toBeVisible()
  expect(errors).toEqual([])
})
