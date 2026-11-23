/**
 * BLEND-EMBED-01(#112) 갈래 B: 가져오기 → 결과 화면에서 물체 클릭 → '세부 수정' → 실제 GN 그룹 탭 → 값 바꾸기 → 메시가 달라짐 → 끊기 → 달라짐
 * → 키보드로 다시 잇기 → 실행 취소 ×3 → 처음 메시 → 다시 편집·저장·다시 열기 → 같은 메시 · 원본 지문 같음 → 최종 렌더.
 * 등급: e2e(진짜 Chromium · 진짜 앱 화면·명령·Undo·저장 형식) + **가짜 사이드카**(src/test/fake-blend-sidecar.ts — 진짜 Blender 아님).
 * 진짜 내장 Blender(Windows 배포본)로 같은 길을 도는 것은 갈래 A·통합 검증 몫.
 */
import { readFile } from 'node:fs/promises'
import { expect, type Page } from '@playwright/test'
import { test } from './fixtures.ts'
import { installFakeBlend } from '../src/test/fake-blend-sidecar.ts'

const stage = (page: Page) => page.locator('section.blend-stage')
const hash = async (page: Page) => (await stage(page).getAttribute('data-blend-mesh-hash'))!
/** 평가가 한 번 더 끝나 메시 지문이 바뀔 때까지(또는 같은 값으로 돌아올 때까지) */
async function evalAfter(page: Page, seq: string) {
  await expect(stage(page)).not.toHaveAttribute('data-blend-eval', seq)
  await expect(stage(page)).toHaveAttribute('data-blend-state', 'ready')
  return (await stage(page).getAttribute('data-blend-eval'))!
}

test('BLEND-EMBED-01: .blend 가져오기 → 물체 클릭 → GN 그룹 안 값·연결 편집 → 결과가 달라짐 → Undo → 저장·다시 열기 → 렌더', async ({ page }) => {
  test.setTimeout(120_000)
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message))
  await page.addInitScript(installFakeBlend, { withMissing: true })
  await page.goto('/?start=example')
  // 1) 가져오기(외부 연결 칸) — 원본은 읽기만, 앱 관리 사본
  await page.getByRole('button', { name: '구조', exact: true }).click()
  const row = page.getByRole('button', { name: 'Blender 장면 가져오기(.blend)' })
  if (!(await row.isVisible())) await page.getByText('외부 프로그램 연결 · Max / TouchDesigner / Blender').click()
  await row.click()
  await expect(page.getByText(/가져왔어요 · 확인하지 못한 것 1개/)).toBeVisible()
  // 2) 결과 화면: 실제 평가 메시가 그려짐 → 물체 클릭 → 세부 수정
  await page.getByRole('button', { name: '결과', exact: true }).click()
  await expect(stage(page)).toHaveAttribute('data-blend-state', 'ready')
  let seq = (await stage(page).getAttribute('data-blend-eval'))!
  const h0 = await hash(page)
  const vp = page.getByTestId('blend-viewport'), box = (await vp.boundingBox())!
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
  await expect(stage(page)).toContainText('고른 물체: Tree')
  await stage(page).getByRole('button', { name: '세부 수정' }).click()
  const nav = page.getByRole('navigation', { name: '구조 고르기' })
  await expect(nav.getByRole('button', { name: '내장 Blender · Geometry Nodes' })).toHaveAttribute('aria-pressed', 'true')
  const gn = page.getByRole('region', { name: '내장 Blender Geometry Nodes 편집' })
  await expect(gn).toHaveAttribute('data-blend-group', 'Branch')
  await expect(gn).toContainText('원본 지문 같음'); await expect(gn).toContainText('없음: textures/bark.png')
  await expect(gn.locator('[data-gn-node]')).toHaveCount(5)
  // 3) 노드 값 바꾸기 → 메시가 달라짐
  const size = gn.getByRole('spinbutton', { name: 'Grid Size' })
  await size.fill('4'); await size.press('Enter')
  seq = await evalAfter(page, seq)
  const h1 = await hash(page); expect(h1).not.toBe(h0)
  await expect(gn).toContainText('편집 기록 1')
  // 4) 소켓 끊기 → 또 달라짐
  await gn.getByRole('button', { name: '끊기 Grid · Mesh → Set Position · Geometry' }).click()
  seq = await evalAfter(page, seq)
  const h2 = await hash(page); expect(h2).not.toBe(h1)
  // 5) 키보드로 다시 잇기(끌기의 대안) → h1로
  await gn.getByRole('combobox', { name: '이을 출력' }).selectOption({ label: 'Grid · Mesh' })
  await gn.getByRole('combobox', { name: '이을 입력' }).selectOption({ label: 'Set Position · Geometry' })
  await gn.getByRole('button', { name: '잇기', exact: true }).click()
  seq = await evalAfter(page, seq)
  expect(await hash(page)).toBe(h1)
  await expect(gn).toContainText('편집 기록 3')
  // 6) 실행 취소 ×3 → 처음 메시
  for (let i = 0; i < 3; i++) { await page.getByRole('button', { name: /^실행 취소/ }).first().click(); seq = await evalAfter(page, seq) }
  expect(await hash(page)).toBe(h0)
  await expect(gn).toContainText('편집 기록 0')
  // 7) 다시 값 하나 → 저장 → 다시 열기 → 같은 메시 · 지문 같음(사본을 다시 열고 기록을 처음부터 적용)
  await gn.getByRole('spinbutton', { name: 'Grid Size' }).fill('4'); await gn.getByRole('spinbutton', { name: 'Grid Size' }).press('Enter')
  seq = await evalAfter(page, seq)
  expect(await hash(page)).toBe(h1)
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /^저장/ }).first().click()])
  const saved = await readFile((await download.path())!)
  expect(saved.toString()).toContain('blend/tree-bbbbbbbb.blend') // 앱 관리 사본(상대 경로) — 원본 경로는 저장하지 않음
  await page.getByLabel('작품 파일 열기').setInputFiles({ name: 'blend-work.json', mimeType: 'application/json', buffer: saved })
  const dlg = page.getByRole('alertdialog', { name: '저장하지 않은 변경' }); if (await dlg.isVisible().catch(() => false)) await dlg.getByRole('button', { name: '저장하지 않고 계속' }).click()
  await page.getByRole('button', { name: '결과', exact: true }).click()
  await expect(stage(page)).toHaveAttribute('data-blend-state', 'ready')
  await expect.poll(() => hash(page)).toBe(h1)
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await nav.getByRole('button', { name: '내장 Blender · Geometry Nodes' }).click()
  await expect(gn).toContainText('원본 지문 같음'); await expect(gn).toContainText('편집 기록 1')
  // 8) 최종 렌더
  await gn.getByRole('button', { name: '최종 렌더' }).click()
  await expect(gn.getByTestId('blend-render')).toBeVisible()
  await expect(gn).toContainText('렌더 42ms')
  expect(errors).toEqual([])
})
