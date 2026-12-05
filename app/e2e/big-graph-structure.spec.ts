/**
 * FX-17(E-07 — 1000노드 구조 끌기가 초 단위): 큰 작품(400개 넘게)은 화면 밖 노드·선을 그리지 않는다(React Flow onlyRenderVisibleElements).
 * 부하에 안 흔들리는 문턱: 그려진 노드 수(화면 안 것만 — 1000개 전부가 아님) · 끌기가 실제로 들어가고 실행 취소 한 칸 · 화면 밖으로 옮겨 가면(목록에서 고르기) 그 노드가 그려짐.
 * 시간 문턱은 perf-graph.spec.ts(CW_PERF_UI — 측정 판).
 */
import { readFileSync } from 'node:fs'
import { expect, test } from './fixtures.ts'
import { bigGraphProject } from '../src/test/big-graph.ts'
import { serializeProject } from '../src/model/format.ts'
import type { Project } from '../src/model/types.ts'

const SOUND = JSON.parse(readFileSync(new URL('../../integrations/artworks/sound-test/project/sound-test.cw.json', import.meta.url), 'utf8')) as Project
test.use({ trace: 'off' })

test('FX-17 1000노드 구조: 화면 안 노드만 그림 · 끌기 20걸음이 들어가고 실행 취소 한 칸 · 화면 밖 노드는 명령 검색·작품 목록으로 찾으면 그려지고 골라짐', async ({ page }) => {
  test.setTimeout(240_000)
  const n = 1000, work = { ...bigGraphProject(n, 'light'), music: SOUND.music, timeline: SOUND.timeline }
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByLabel('작품 파일 열기').first().setInputFiles({ name: 'big.cw.json', mimeType: 'application/json', buffer: Buffer.from(serializeProject(work)) })
  const dlg = page.getByRole('alertdialog', { name: '저장하지 않은 변경' }); if (await dlg.isVisible({ timeout: 2000 }).catch(() => false)) await dlg.getByRole('button', { name: '저장하지 않고 계속' }).click()
  const canvas = page.getByTestId('structure-canvas')
  await expect(canvas).toHaveAttribute('data-nodes', String(n), { timeout: 120_000 })
  await expect(canvas).toHaveAttribute('data-visible-only', 'true')
  await page.getByRole('button', { name: 'Mapper g0-map', exact: true }).click()
  const node = page.locator('.react-flow__node[data-id="node-g0-map"]')
  await expect(node).toBeVisible({ timeout: 30_000 }) // 옮겨 간 뒤 화면 안이 되면 그림
  await page.waitForTimeout(600) // 옮겨 보여 주기(200 ms) 끝
  const drawn = await page.locator('.react-flow__node').count()
  expect(drawn, '화면 안 노드만 그림').toBeLessThan(n / 2); expect(drawn).toBeGreaterThan(0)
  const b0 = (await node.boundingBox())!
  const x = b0.x + b0.width / 2, y = b0.y + Math.min(10, b0.height / 4)
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + 200, y + 120, { steps: 20 }); await page.mouse.up()
  await expect.poll(async () => (await node.boundingBox())!.x - b0.x).toBeGreaterThan(100)
  expect(await page.locator('.react-flow__node').count(), '끄는 동안에도 화면 안만').toBeLessThan(n / 2)
  await page.keyboard.press('Control+z')
  await expect.poll(async () => Math.abs((await node.boundingBox())!.x - b0.x)).toBeLessThan(2)
  // BIG-GRAPH-CULL 찾기 길: 화면 밖 노드는 접근성 트리에 없음(그리지 않음) → ① 명령 검색(이름) ② 작품 목록 단추로 찾으면 그 자리로 옮겨 그리고 골라짐
  const far = (g: number) => page.locator(`.react-flow__node[data-id="node-g${g}-map"]`)
  await expect(far(80)).toHaveCount(0) // 마지막 줄(83묶음 중) — 처음 화면 밖이라 DOM·접근성 트리에 없음
  await expect(page.getByRole('group', { name: 'Mapper g0-map · node-g0-map' })).toHaveCount(1) // 화면 안 노드는 접근성 트리에 이름으로 있음(같은 찾기 방식의 대조)
  await expect(page.getByRole('group', { name: 'Mapper g80-map · node-g80-map' })).toHaveCount(0)
  await page.getByRole('button', { name: '명령 검색' }).click()
  await page.getByRole('combobox', { name: '명령 검색' }).fill('g80-map')
  await expect(page.getByRole('dialog', { name: '명령 검색' }).getByRole('option', { name: /^Mapper g80-map · / })).toBeVisible() // 첫 후보 — Enter가 고름
  await page.getByRole('combobox', { name: '명령 검색' }).press('Enter')
  await expect(far(80)).toBeVisible({ timeout: 30_000 })
  await expect(far(80)).toHaveClass(/selected/)
  await expect(page.getByRole('button', { name: 'Mapper g80-map', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(far(81)).toHaveCount(0)
  await page.getByRole('button', { name: 'Mapper g81-map', exact: true }).click()
  await expect(far(81)).toBeVisible({ timeout: 30_000 })
})
