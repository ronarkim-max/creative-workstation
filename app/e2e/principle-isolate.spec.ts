/**
 * ISOLATE-01 — 화면 길: "Max 파일에서 원리 읽기" → 새로 지은 복잡한 패치(상자 100개 안팎) 읽기(읽기만) → "원리 하나만 잘라 내기"에서
 * 하위 패치 이름·출력 하나를 고름 → 남긴 상자 수와 목록이 지을 때 적은 정답과 같음 → 새 .maxpat 내려받기(원본 아님).
 * 등급: e2e(진짜 Chromium · 진짜 앱 · 진짜 분석기) + 새로 지은 패치 글(src/loop/principle-complex.fixture.ts — 실제 Max가 저장한 파일 아님).
 * 값이 같은지는 단위(principle-isolate.test.ts)와 측정(tools/combine-measure.ts — Blender는 진짜 bpy)이 잰다.
 */
import { expect } from '@playwright/test'
import { test } from './fixtures.ts'
import { MAX_COMPLEX } from '../src/loop/principle-complex.fixture.ts'

test('ISOLATE-01: 복잡한 Max 패치에서 원리 하나(하위 패치 이름·출력)만 잘라 새 파일로', async ({ page }) => {
  test.setTimeout(120_000)
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message))
  const c = MAX_COMPLEX()[0]!, withSub = c.outputs.find((o) => o.subpatch)!, plain = c.outputs.find((o) => !o.subpatch && o.boxes.every((p) => p.split('/').length === 2))!
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '명령 검색' }).click()
  await page.getByRole('combobox', { name: '명령 검색' }).fill('Max 파일에서 원리 읽기')
  await page.keyboard.press('Enter')
  const box = page.getByTestId('maxpat-file-taker')
  await box.getByLabel('Max 파일 읽기').setInputFiles([{ name: `${c.name}.maxpat`, mimeType: 'application/json', buffer: Buffer.from(c.text) }])
  const iso = box.getByTestId('principle-isolate')
  await iso.locator('summary').click()
  const pick = iso.getByLabel('남길 원리')
  await pick.selectOption({ label: `원리 "${withSub.subpatch}"(하위 패치)` })
  await iso.getByRole('button', { name: '잘라 내기' }).click()
  await expect(iso.locator('[data-isolate="ok"] [role="status"]')).toContainText(`중 ${withSub.subBoxes!.length}개만 남김`)
  await iso.locator('[data-isolate="ok"] summary').click()
  await expect(iso.locator('[data-isolate="ok"] li code')).toHaveText(withSub.subBoxes!)
  await pick.selectOption({ label: `출력 out-${plain.k}` })
  await iso.getByRole('button', { name: '잘라 내기' }).click()
  await expect(iso.locator('[data-isolate="ok"] [role="status"]')).toContainText(`중 ${plain.boxes.length}개만 남김`)
  const dl = page.waitForEvent('download')
  await iso.getByRole('button', { name: /isolated\.maxpat 내려받기/ }).click()
  const file = await dl, path = await file.path(), { readFileSync } = await import('node:fs')
  const text = readFileSync(path, 'utf8')
  expect(text).toContain('새 파일(원본 아님)')
  expect(JSON.parse(text).patcher.boxes.length).toBe(plain.boxes.length + 1) // 남긴 상자 + 설명 한 줄
  expect(errors).toEqual([])
})
