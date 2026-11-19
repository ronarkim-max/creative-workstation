/**
 * TRACE-01(노션 6절) 화면 길 — 가져오기 → 물체 클릭 → 구조 보기 '원인 추적' 칸: 줄마다 등급(확정·측정·추정) → 꺼 보기 → 측정 줄 + 매체별 차이 칸 →
 * 작품에 남기기(명령 한 번) → 실행 취소·다시 실행 → 저장·다시 열기 뒤에도 기록이 남음. 꺼 보기 자체는 작품을 바꾸지 않음(편집 기록 0 · 메시 지문 그대로).
 * 등급: e2e(진짜 Chromium · 진짜 앱 화면·명령·Undo·저장 형식) + **가짜 사이드카**(src/test/fake-blend-sidecar.ts — 꺼 보기 답은 정해진 모양).
 * 진짜 Blender로 구조·꺼 보기·카메라 고르기를 확인하는 것은 e2e/blend-embed-real.spec.ts 'TRACE-01'(평소 검사 밖)과 integrations/tests/test_blender_trace.py.
 */
import { readFile } from 'node:fs/promises'
import { expect, type Page } from '@playwright/test'
import { test } from './fixtures.ts'
import { installFakeBlend } from '../src/test/fake-blend-sidecar.ts'

const stage = (page: Page) => page.locator('section.blend-stage')

test('TRACE-01: 물체 → 원인 추적 줄·등급 → 꺼 보기(작품 그대로) → 기록 남기기 → 실행 취소·다시 실행 → 저장·다시 열기', async ({ page }) => {
  test.setTimeout(120_000)
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message))
  await page.addInitScript(installFakeBlend, {})
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '구조', exact: true }).click()
  const row = page.getByRole('button', { name: 'Blender 장면 가져오기(.blend)' })
  if (!(await row.isVisible())) await page.getByText('외부 프로그램 연결 · Max / TouchDesigner / Blender').click()
  await row.click()
  await page.getByRole('button', { name: '결과', exact: true }).click()
  await expect(stage(page)).toHaveAttribute('data-blend-state', 'ready')
  const h0 = await stage(page).getAttribute('data-blend-mesh-hash')
  await stage(page).getByRole('group', { name: '물체 고르기(키보드)' }).getByRole('button', { name: 'Tree' }).click()
  await stage(page).getByRole('button', { name: '세부 수정' }).click()
  const gn = page.getByRole('region', { name: '내장 Blender Geometry Nodes 편집' })
  const tr = page.getByRole('region', { name: '내장 Blender 원인 추적' })
  await expect(tr).toHaveAttribute('data-trace-object', 'Tree')
  // 구조 줄: 사이드카가 읽은 모디파이어 + 그룹의 노드 — 꺼 보기 전에는 측정 0
  await expect(tr.locator('[data-trace-row^="obj:modifier:GeometryNodes"]')).toHaveAttribute('data-grade', 'structure')
  const grid = tr.locator('[data-trace-row="node:Grid"]')
  await expect(grid).toHaveAttribute('data-grade', 'structure')
  await expect(tr).toHaveAttribute('data-trace-measured', '0')
  await expect(tr).toContainText('확정(구조)'); await expect(tr).toContainText('추정')
  // 꺼 보기(키보드로도 닿음) → 그 줄이 측정으로 · 매체별 차이 칸 · 작품은 그대로
  const off = tr.getByRole('button', { name: '꺼 보기: 노드 Grid' })
  await off.focus(); await page.keyboard.press('Enter')
  await expect(grid).toHaveAttribute('data-grade', 'measured')
  await expect(grid).toHaveAttribute('data-changed', 'true')
  const cross = tr.getByRole('group', { name: '원인 하나를 껐을 때 매체별 차이' })
  await expect(cross).toHaveAttribute('data-cross-cause', 'node:Grid')
  await expect(cross).toContainText('소리로 가는 잇기 없음')
  await expect(gn).toContainText('편집 기록 0')
  expect(await stage(page).getAttribute('data-blend-mesh-hash')).toBe(h0)
  await expect(page.getByRole('button', { name: /^실행 취소/ }).first()).toBeEnabled() // 가져오기 한 칸만 있음(꺼 보기는 칸을 만들지 않음 — 아래에서 남기기 뒤 한 번 취소하면 기록만 사라짐)
  // 작품에 남기기 = 명령 한 번
  await tr.getByRole('button', { name: '작품에 남기기' }).click()
  const saved = tr.locator('[data-trace-saved]')
  await expect(saved).toHaveCount(1); await expect(saved).toContainText('측정 1')
  await page.getByRole('button', { name: /^실행 취소/ }).first().click()
  await expect(saved).toHaveCount(0)
  await expect(stage(page)).toHaveAttribute('data-blend-state', 'ready') // 장면은 그대로(취소된 것은 기록 남기기뿐)
  await page.getByRole('button', { name: /^다시 실행/ }).first().click()
  await expect(saved).toHaveCount(1)
  // 저장 → 다시 열기: 기록(줄·등급)이 작품 파일에 있음
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /^저장/ }).first().click()])
  const file = JSON.parse(await readFile((await download.path())!, 'utf8')) as { composition: { nodes: Record<string, { blend?: { traces?: { object: string; rows: { id: string; grade: string }[]; counts: Record<string, number> }[] } }> } }
  const traces = Object.values(file.composition.nodes).find((n) => n.blend)!.blend!.traces!
  expect(traces).toHaveLength(1)
  expect(traces[0]!.object).toBe('Tree')
  expect(traces[0]!.rows.find((r) => r.id === 'node:Grid')!.grade).toBe('measured')
  expect(traces[0]!.counts.measured).toBe(1)
  expect(new Set(traces[0]!.rows.map((r) => r.grade)).size).toBeGreaterThanOrEqual(2)
  expect(errors).toEqual([])
})
