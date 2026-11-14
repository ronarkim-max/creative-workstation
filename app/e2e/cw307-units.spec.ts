/**
 * CW-307 화면: 단위가 다른 연결(ms → s)이 있는 작은 시험 작품을 파일로 열면 연결 목록이 "값은 그대로 넘어가요 · 맞추려면 x * 0.001"을 말하고,
 * 그 말대로 배율 식 노드를 사이에 넣은 작품에서는 그 말이 없어진다(지어내지 않음). 같은 단위 연결에는 아무 말도 없다.
 * 작품은 이 시험이 앱의 명령(executeTransaction)으로 만들어 저장 형식 그대로(serializeProject) 연다 — 다운로드·주소 설정 없음.
 */
import { expect, test } from './fixtures.ts'
import type { Page } from '@playwright/test'
import { executeTransaction, type Op } from '../src/model/commands.ts'
import { createSeedProject } from '../src/model/seed.ts'
import { serializeProject } from '../src/model/format.ts'
import { exprNode } from '../src/loop/templates.ts'

function work(viaFactor?: number): Buffer {
  const src = exprNode('cw307-src', '300'), dst = exprNode('cw307-dst', 'x'), mid = exprNode('cw307-mid', `x * ${viaFactor ?? 1}`)
  src.label = '지연 시간(ms)'; dst.label = '받는 쪽(s)'; mid.label = '배율'
  ;(src.ports.find((q) => q.id === 'out') as { unit?: string }).unit = 'ms'
  ;(dst.ports.find((q) => q.id === 'in') as { unit?: string }).unit = 's'
  const ops: Op[] = [{ type: 'node.add', args: { node: src, position: { x: 40, y: 420 } } }, { type: 'node.add', args: { node: dst, position: { x: 420, y: 420 } } }]
  if (viaFactor === undefined) ops.push({ type: 'edge.connect', args: { edge: { id: 'cw307-e', source: { nodeId: src.id, portId: 'out' }, target: { nodeId: dst.id, portId: 'in' } } } })
  else ops.push({ type: 'node.add', args: { node: mid, position: { x: 230, y: 420 } } },
    { type: 'edge.connect', args: { edge: { id: 'cw307-e1', source: { nodeId: src.id, portId: 'out' }, target: { nodeId: mid.id, portId: 'in' } } } },
    { type: 'edge.connect', args: { edge: { id: 'cw307-e2', source: { nodeId: mid.id, portId: 'out' }, target: { nodeId: dst.id, portId: 'in' } } } })
  const r = executeTransaction({ document: createSeedProject(), revision: 0 }, { id: 'w', label: 'w', origin: 'user', ops })
  if (!r.ok) throw new Error(r.error.message)
  return Buffer.from(serializeProject(r.state.document), 'utf8')
}
async function open(page: Page, name: string, bytes: Buffer) {
  await page.getByLabel('작품 파일 열기').setInputFiles({ name, mimeType: 'application/json', buffer: bytes })
  const dlg = page.getByRole('alertdialog', { name: '저장하지 않은 변경' }); if (await dlg.isVisible().catch(() => false)) await dlg.getByRole('button', { name: '저장하지 않고 계속' }).click()
  await page.getByRole('button', { name: '구조', exact: true }).click()
  const editor = page.locator('details.connection-editor')
  if (!(await editor.getAttribute('open') !== null)) await editor.locator('summary').click()
}

test('CW-307 화면: ms → s 연결은 "값은 그대로 넘어가요 · x * 0.001"을 말하고, 배율 식을 넣은 작품에서는 그 말이 없다 · 같은 단위 연결은 말 없음', async ({ page }) => {
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/?start=example')
  await open(page, 'cw307-ms-to-s.v3.json', work())
  const row = page.locator('.edge-list li[data-edge-id="cw307-e"]')
  await expect(row).toHaveAttribute('data-unit', 'convert')
  await expect(row.getByTestId('edge-unit-note')).toContainText('ms → s')
  await expect(row.getByTestId('edge-unit-note')).toContainText('값은 그대로 넘어가요')
  await expect(row.getByTestId('edge-unit-note')).toContainText('x * 0.001')
  await row.scrollIntoViewIfNeeded(); await page.screenshot({ path: 'test-results/cw307.png' })
  await expect(page.getByTestId('edge-unit-note')).toHaveCount(1) // 예제의 다른 연결(같은 단위·단위 없음)에는 말이 없음
  // 그 말대로 배율 식을 사이에 넣은 작품: 말이 사라짐(식 노드 입력·출력에는 단위가 없어 지어내지 않음)
  await open(page, 'cw307-with-factor.v3.json', work(0.001))
  await expect(page.locator('.edge-list li[data-edge-id="cw307-e1"]')).toBeVisible()
  await expect(page.getByTestId('edge-unit-note')).toHaveCount(0)
  expect(errors).toEqual([])
})
