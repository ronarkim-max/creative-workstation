/**
 * #118 남은 일(기본 실행 — 이 VM은 WebGPU 어댑터 null → CPU 대체 길): 결과 화면에서 밀어내기 입자 하나를 누름 → 고른 물체 패널(기존)에
 * 그 입자(안정 id·세대·단계)·그 순간 걸린 식의 숫자·조절 입력 → "앞으로의 규칙 · 노드 열기"로 구조에서 그 노드(값 고침 = 기존 명령) →
 * 뜯기 → 작업대 "돌려 보기"(PK-09)가 이 노드 출력을 원래와 비교(CPU 길 = EXACT). 등급: e2e(진짜 Chromium · 진짜 앱 화면).
 */
import { expect } from '@playwright/test'
import { test } from './fixtures.ts'
import { recordedAtLeast } from './wait.ts'
import { LABEL, build, canvas, clickEdgeParticle, pushNow, result, setParam } from './push-stage.ts'

test('#118 남은 일(CPU 대체): 결과에서 입자 하나 고르기 → 규칙(노드·조절 입력·식)으로 → 뜯기 → 돌려 보기가 이 노드 출력을 원래와 비교', async ({ page }) => {
  test.setTimeout(240_000)
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message))
  await build(page)
  await setParam(page, 'Count', 2000)
  await result(page); await recordedAtLeast(page, 3)
  const p = (await pushNow(page))!
  test.skip(p.backend === 'webgpu', '이 브라우저는 WebGPU가 됨 — GPU 고르기는 push-field-pick-gpu')
  expect(p.backend).toBe('cpu')
  const panel = page.getByRole('complementary', { name: '고른 물체' })
  const i = await clickEdgeParticle(page, p.id, panel)
  const sec = panel.getByTestId('push-pick')
  await expect(panel).toContainText(/밀어내기 입자 #\d+/)
  await expect(sec).toContainText('CPU 배열'); await expect(sec.locator('[data-push-live]')).toHaveAttribute('data-push-live', 'true')
  await expect(sec.getByTestId('push-pick-rule')).toContainText(/a = Strength × max\(0, 1 − d\/Radius\)²/)
  await expect(canvas(page)).toHaveAttribute('data-push-pick', new RegExp(`^${p.id}:${p.gen}:\\d+:cpu:live$`))
  // 이 움직임을 만드는 규칙(실제 구조에서 거슬러) — 그 노드가 들어 있음
  await expect(panel.getByRole('button', { name: LABEL, exact: true })).toBeVisible()
  await expect(panel.getByTestId('pick-owners')).toContainText(/밀어내기 입자 #\d+\(세대 \d+ · CPU 배열\)/)
  await page.screenshot({ path: 'test-results/i118-pick-cpu.png' })
  expect(i).toBeGreaterThanOrEqual(0)
  // 뜯기 → 작업대 돌려 보기: 이 노드 출력(반경 안 비율·전달 단계)이 원래와 같은가
  await panel.getByRole('button', { name: /^뜯기/ }).click()
  await expect(page.getByRole('status').filter({ hasText: '뜯었어요' })).toBeVisible()
  await page.getByRole('button', { name: '라이브러리' }).click()
  await page.getByRole('complementary', { name: '라이브러리' }).locator('.library-item').first().click({ button: 'right' })
  await page.getByRole('menuitem', { name: /조각 펼쳐서 고치기/ }).click()
  const bench = page.getByTestId('fragment-bench')
  await expect(bench.getByTestId('bench-fidelity-none')).toHaveCount(0)
  await bench.getByRole('button', { name: /^돌려 보기/ }).click()
  const fid = bench.getByTestId('bench-fidelity'); await expect(fid).toBeVisible()
  const worst = Object.fromEntries(await fid.locator('li[data-worst]').evaluateAll((els) => els.map((e) => { const d = (e as unknown as { dataset: Record<string, string> }).dataset; return [d.key, d.worst] })))
  expect(worst[p.id], JSON.stringify(worst)).toBe('EXACT'); expect(worst[`${p.id}:tick`]).toBe('EXACT')
  await fid.scrollIntoViewIfNeeded(); await page.screenshot({ path: 'test-results/i118-pick-bench.png' })
  await page.keyboard.press('Escape')
  // 고른 입자에서 "앞으로의 규칙" → 구조에서 그 노드(값 고침은 기존 Inspector·명령)
  await page.goto('about:blank'); await build(page); await setParam(page, 'Count', 2000); await result(page); await recordedAtLeast(page, 1)
  await clickEdgeParticle(page, (await pushNow(page))!.id, panel)
  await panel.getByTestId('push-pick').getByRole('button', { name: `앞으로의 규칙 · ${LABEL} 열기` }).click()
  await expect(page.locator('.react-flow__node.selected', { hasText: LABEL })).toHaveCount(1) // 규칙은 구조에서 그 노드를 골라 고침(기존 Inspector·명령)
  expect(errors).toEqual([])
})
