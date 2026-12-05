/**
 * CHAIN-01(노션 6절) 화면 길 — 가져오기 → 박 → 3D 잇기 · 3D → 음악 잇기(사람이 화면에서 만듦) → '원인 추적' 칸의 '결과에서 거꾸로':
 * 소리 값 하나를 고르면 경계(Blender → 르네트 · 르네트 → Blender)를 넘는 고리가 차례대로 → 고리마다 꺼 보며 재기(측정 · 작품 그대로) → 작품에 남기기(명령 한 번) → 실행 취소.
 * 등급: e2e(진짜 Chromium · 진짜 앱 화면·명령·Undo) + **가짜 사이드카**(src/test/fake-blend-sidecar.ts — 장면 하나 · 꺼 보기 답은 정해진 모양).
 * 진짜 Blender로 고리마다 잰 정답 대조는 docs/working/evidence/CHAIN-20261118/measure.mjs(장면 여섯 · 작품 여섯).
 */
import { expect, type Page } from '@playwright/test'
import { test } from './fixtures.ts'
import { installFakeBlend } from '../src/test/fake-blend-sidecar.ts'

const stage = (page: Page) => page.locator('section.blend-stage')

test('CHAIN-01: 잇기 만들기 → 결과에서 거꾸로 경계를 넘는 사슬 → 고리마다 꺼 보기(작품 그대로) → 남기기 → 실행 취소', async ({ page }) => {
  test.setTimeout(120_000)
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message))
  await page.addInitScript(installFakeBlend, {})
  await page.goto('/?start=example')
  // 음악: 킥(1번 칸을 켬) · FM 베이스 — 사람이 음악 화면에서 만듦
  await page.getByRole('button', { name: '음악', exact: true }).click()
  for (const preset of ['킥(원샷)', 'FM 베이스']) { await page.getByLabel('새 트랙 종류').selectOption({ label: preset }); await page.getByRole('button', { name: '트랙 추가' }).click() }
  await page.getByRole('button', { name: /^킥 1번 스텝:/ }).click()
  await page.getByRole('button', { name: '음악 편집 닫기' }).click()
  await page.getByRole('button', { name: '구조', exact: true }).click()
  const row = page.getByRole('button', { name: 'Blender 장면 가져오기(.blend)' })
  if (!(await row.isVisible())) await page.getByText('외부 프로그램 연결 · Max / TouchDesigner / Blender').click()
  await row.click()
  await page.getByRole('button', { name: '결과', exact: true }).click()
  await expect(stage(page)).toHaveAttribute('data-blend-state', 'ready')
  const h0 = await stage(page).getAttribute('data-blend-mesh-hash')
  await stage(page).getByRole('group', { name: '물체 고르기(키보드)' }).getByRole('button', { name: 'Tree' }).click()
  await stage(page).getByRole('button', { name: '세부 수정' }).click()
  // 사람이 잇기를 만듦: 첫 트랙의 박 → Spread · Tree 높이 → 첫 음악 조절값
  const lk = page.getByRole('region', { name: '내장 Blender 장면과 음악 잇기' })
  await expect(lk.locator('select[name="track"] option', { hasText: '소리 · 고음(2–10 kHz)' })).toHaveCount(1) // BAND-LINK-01: 소리 크기·대역도 3D 잇기 원천
  await lk.getByRole('button', { name: '박 → 3D 잇기' }).click()
  await lk.getByRole('button', { name: '3D → 음악 잇기' }).click()
  const ch = page.getByRole('group', { name: '결과에서 거꾸로 — 경계를 넘는 원인 사슬' })
  await expect(ch).toBeVisible()
  // 고를 결과의 첫 줄 = 3D에서 오는 소리 값 → 사슬: 소리 ← 잇기(B→르) ← 대표 값 ← 모디파이어 ← … ← 입력 Spread ← 잇기(르→B) ← 트랙
  const hops = ch.locator('[data-chain-hop]')
  await expect(hops.first()).toHaveAttribute('data-chain-hop', /^sound:/)
  await expect(ch.locator('[data-chain-hop^="link-out:"]')).toHaveAttribute('data-crosses', 'blender→renat')
  await expect(ch.locator('[data-chain-hop^="link-in:"]')).toHaveAttribute('data-crosses', 'renat→blender')
  await expect(ch.locator('[data-chain-hop="input:Tree.GeometryNodes:Spread"]')).toHaveAttribute('data-side', 'blender')
  await expect(ch.locator('[data-chain-hop^="track:"]')).toHaveAttribute('data-side', 'renat')
  await expect(ch).toHaveAttribute('data-chain-boundaries', '2')
  await expect(ch).toHaveAttribute('data-chain-measured', '0')
  await expect(ch).toContainText('⇄ 경계 르네트 → Blender'); await expect(ch).toContainText('⇄ 경계 Blender → 르네트')
  // 고리마다 꺼 보기 → 측정이 붙음 · 작품(메시 지문·편집 기록)은 그대로
  await ch.getByRole('button', { name: '고리마다 꺼 보며 재기' }).click()
  await expect(ch.locator('[data-chain-hop^="link-in:"]')).toHaveAttribute('data-grade', 'measured', { timeout: 30_000 })
  expect(Number(await ch.getAttribute('data-chain-measured'))).toBeGreaterThanOrEqual(3)
  await expect(ch.locator('[data-chain-hop^="link-in:"]')).toHaveAttribute('data-changed', /true|false/)
  await expect(page.getByRole('region', { name: '내장 Blender Geometry Nodes 편집' })).toContainText('편집 기록 0')
  await expect(stage(page)).toHaveAttribute('data-blend-mesh-hash', h0!)
  await ch.screenshot({ path: test.info().outputPath('cross-chain.png') })
  // 작품에 남기기 = 명령 한 번 → 실행 취소로 사라짐
  const tr = page.getByRole('region', { name: '내장 Blender 원인 추적' })
  await ch.getByRole('button', { name: '사슬 기록하기' }).click()
  const saved = tr.locator('[data-trace-saved^="chain-"]')
  await expect(saved).toHaveCount(1); await expect(saved).toContainText('경계를 넘는 사슬')
  await page.getByRole('button', { name: /^실행 취소/ }).first().click()
  await expect(saved).toHaveCount(0)
  expect(errors).toEqual([])
})
