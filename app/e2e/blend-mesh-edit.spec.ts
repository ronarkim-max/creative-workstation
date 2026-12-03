/**
 * D8-B·C(승인 명세 D8 · 사용자 2026-12-03 "명세상 막힌 것은 적용해"): 내장 Blender 3D 뷰포트 편집 모드 — Tab → 점·변·면 고르기 → G(숫자 입력) →
 * 다시 읽은 실제 메시 → 실행 취소 한 칸 → 면 밀어내기(E) · 합치기(M) · 나누기 → 위상 바뀜 표시(T06) → 셰이프 키 메시 거절(T07) · 끌기 중 사이드카 부름 0(T08).
 * 등급: e2e(진짜 Chromium · 진짜 앱 명령·Undo) + **가짜 사이드카**(진짜 Blender 아님 — 진짜 bmesh는 integrations/tests/test_blender_mesh_edit.py).
 */
import { expect, type Page } from '@playwright/test'
import { test } from './fixtures.ts'
import { installFakeBlend } from '../src/test/fake-blend-sidecar.ts'
import { installFakeBlendMesh } from '../src/test/fake-blend-mesh.ts'

const stage = (page: Page) => page.locator('section.blend-stage')
type Log = { type: string; edits?: { op: string; co?: number[] }[] }[]
const log = (page: Page) => page.evaluate(() => (globalThis as unknown as { __fakeBlend: { log: Log } }).__fakeBlend.log.map((r) => ({ type: r.type, edits: r.edits?.map((e) => ({ op: e.op, co: e.co })) })))

async function open(page: Page, opts: { meshShapeKeys?: boolean } = {}) {
  await page.addInitScript(installFakeBlend, {})
  await page.addInitScript(installFakeBlendMesh, opts)
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '구조', exact: true }).click()
  const row = page.getByRole('button', { name: 'Blender 장면 가져오기(.blend)' })
  if (!(await row.isVisible())) await page.getByText('외부 프로그램 연결 · Max / TouchDesigner / Blender').click()
  await row.click()
  await page.getByRole('button', { name: '결과', exact: true }).click()
  await expect(stage(page)).toHaveAttribute('data-blend-state', 'ready')
  const vp = page.getByTestId('blend-viewport'), box = (await vp.boundingBox())!
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
  await expect(stage(page)).toHaveAttribute('data-blend-chosen', 'Tree')
  await vp.focus()
  return { vp, box }
}

test('D8-B·C 편집 모드: Tab → 점 G(숫자) → 실제 메시 다시 읽기 → 실행 취소 한 칸 → 면 밀어내기 · 합치기 · 나누기 → 위상 바뀜 표시', async ({ page }) => {
  test.setTimeout(120_000)
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message))
  const { vp, box } = await open(page)
  await page.keyboard.press('Tab')
  const cage = page.getByTestId('blend-mesh-cage')
  await expect(cage).toHaveAttribute('data-mesh-object', 'Tree')
  await expect(cage).toHaveAttribute('data-mesh-counts', '8,12,6') // 사이드카가 읽어 준 기본 메시(지어내지 않음)
  await expect(page.getByTestId('blend-mesh-bar')).toBeVisible()
  // 점 모드 · 상자 고르기(B) = 화면 전체 → 8점
  await page.keyboard.press('b')
  await page.mouse.move(box.x + 4, box.y + 4); await page.mouse.down(); await page.mouse.move(box.x + box.width - 4, box.y + box.height - 4, { steps: 4 }); await page.mouse.up()
  await expect(cage).toHaveAttribute('data-mesh-sel', '8')
  await page.keyboard.press('Alt+a'); await expect(cage).toHaveAttribute('data-mesh-sel', '0')
  // 면 모드: 위 면 하나를 눌러 고름(앞에서 보이는 면 — 4점)
  await page.keyboard.press('3'); await expect(cage).toHaveAttribute('data-mesh-mode', 'face')
  await page.keyboard.press('a'); await expect(cage).toHaveAttribute('data-mesh-sel-faces', '6')
  await page.keyboard.press('1'); await page.keyboard.press('Alt+a')
  // 점 모드 · A = 모두
  await page.keyboard.press('a')
  const co0 = (await cage.getAttribute('data-mesh-sel-co'))!
  expect(co0.split(';')).toHaveLength(8)
  // G → Z → 0.5 → Enter (끌기 중 마우스를 많이 움직여도 사이드카 부름 0 — T08)
  const n0 = (await log(page)).length
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.keyboard.press('g')
  await expect(vp).toHaveAttribute('data-blend-transform', /^G · /)
  for (let i = 0; i < 30; i++) await page.mouse.move(box.x + box.width / 2 + i * 3, box.y + box.height / 2 - i * 2)
  await page.keyboard.press('z'); await page.keyboard.type('0.5')
  await expect(vp).toHaveAttribute('data-blend-transform', /^G Z · 0\.000, 0\.000, 0\.500/)
  expect((await log(page)).slice(n0)).toEqual([]) // 미리 보기는 앱 안 계산만
  await page.keyboard.press('Enter')
  // T02: 다시 읽은 값(사이드카가 가진 값)이 z + 0.5
  const want = co0.split(';').map((p) => { const [x, y, z] = p.split(',').map(Number); return [x!.toFixed(4), y!.toFixed(4), (z! + 0.5).toFixed(4)].join(',') }).join(';')
  await expect(cage).toHaveAttribute('data-mesh-sel-co', want)
  const after = (await log(page)).slice(n0)
  expect(after.filter((r) => r.type === 'edit').flatMap((r) => r.edits ?? []).map((e) => e.op)).toEqual(['mesh-verts']) // 확정 쓰기 1번
  expect(after.filter((r) => r.type === 'mesh').length).toBeLessThanOrEqual(1) // 다시 읽기 1번
  // T04: 실행 취소 한 칸 = 전 메시
  await page.keyboard.press('Control+z')
  await expect(cage).toHaveAttribute('data-mesh-sel-co', co0)
  // 면 밀어내기: 3 → A → E → Z 0.5 → Enter → 점 16(가짜 — 고른 점 복사) · 위상 바뀜 표시(T06)
  await vp.focus()
  await page.keyboard.press('3'); await page.keyboard.press('a')
  await page.keyboard.press('e'); await page.keyboard.press('z'); await page.keyboard.type('0.5'); await page.keyboard.press('Enter')
  await expect(cage).toHaveAttribute('data-mesh-counts', /^16,/)
  await expect(page.getByTestId('blend-mesh-note')).toContainText('위상이 바뀜')
  await expect(cage).toHaveAttribute('data-mesh-sel', '8') // 밀어낸 새 점이 골라짐(Blender처럼)
  const ops = (await log(page)).filter((r) => r.type === 'edit').flatMap((r) => r.edits ?? []).map((e) => e.op)
  expect(ops.at(-1)).toBe('mesh-op')
  await page.keyboard.press('Control+z')
  await expect(cage).toHaveAttribute('data-mesh-counts', '8,12,6')
  expect((await log(page)).filter((r) => r.type === 'edit').flatMap((r) => r.edits ?? []).map((e) => e.op).at(-1)).toBe('mesh-restore') // 실행 취소 = 체크포인트로
  // 합치기(M) · 나누기(단추)
  await vp.focus(); await page.keyboard.press('1'); await page.keyboard.press('a'); await page.keyboard.press('m')
  await expect(cage).toHaveAttribute('data-mesh-counts', /^1,/)
  await page.keyboard.press('Control+z'); await expect(cage).toHaveAttribute('data-mesh-counts', '8,12,6')
  await vp.focus(); await page.keyboard.press('a')
  await page.getByTestId('blend-mesh-bar').getByRole('button', { name: '나누기' }).click()
  await expect(cage).toHaveAttribute('data-mesh-counts', /^20,/)
  await page.screenshot({ path: 'test-results/mesh-edit-subdivide.png' })
  // Tab = 끝(케이지 사라짐)
  await vp.focus(); await page.keyboard.press('Tab')
  await expect(cage).toHaveCount(0)
  expect(errors).toEqual([])
})

test('D8-T07 셰이프 키가 있는 메시: 편집 모드가 이유와 거절(아무것도 안 보냄)', async ({ page }) => {
  await open(page, { meshShapeKeys: true })
  await page.keyboard.press('Tab')
  await expect(page.getByTestId('blend-note')).toContainText('셰이프 키')
  await expect(page.getByTestId('blend-mesh-cage')).toHaveCount(0)
  expect((await log(page)).filter((r) => r.type === 'edit').flatMap((r) => r.edits ?? []).filter((e) => e.op.startsWith('mesh-'))).toEqual([])
})
