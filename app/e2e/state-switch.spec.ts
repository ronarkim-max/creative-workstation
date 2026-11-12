/**
 * STATE-SWITCH-01(사용자 2026-11-09 14:3x "떠날 때 상태", 요청 PK-11-state) 화면 시험(E2 browser-e2e, 진짜 Chromium):
 * 원래 10초 → 버전 3초(값 바꿈) → 원래: 원래는 떠날 때와 **같은 상태**(지문 = 담은 배열·스칼라 비트 그대로)에서 이어간다.
 * 버전에서 "상태 가져가기"로 고른 노드만 버전 것을 가져가고(다른 상태 노드는 원래 것), 알림의 "되돌리기"로 가져오기 전 상태로.
 * 지문은 App이 보기를 바꾸는 순간 `<html data-state-switch>`에 적는 읽기 전용 값(adopt-state.ts stateFingerprints).
 */
import { test, expect } from './fixtures.ts'
import { appRuns, recordedAtLeast } from './wait.ts'

const SIM = 'node-particles-sim'
type Trail = { from: string; to: string; carried: string[]; left: Record<string, string>; arrived: Record<string, string>; undone?: Record<string, string> }
const trail = async (page: import('@playwright/test').Page): Promise<Trail> => JSON.parse((await page.locator('html').getAttribute('data-state-switch')) ?? 'null') as Trail

async function dragPick(page: import('@playwright/test').Page, from = [40, 40], to = [260, 220]) {
  const box = (await page.getByTestId('clean-result-canvas').boundingBox())!
  await page.mouse.move(box.x + from[0]!, box.y + from[1]!); await page.mouse.down()
  await page.mouse.move(box.x + (from[0]! + to[0]!) / 2, box.y + (from[1]! + to[1]!) / 2, { steps: 4 })
  await page.mouse.move(box.x + to[0]!, box.y + to[1]!, { steps: 4 }); await page.mouse.up()
}

test('STATE-SWITCH-01: 원래 10초 → 버전 3초(값 바꿈) → 원래 = 떠날 때와 같은 상태 · 상태 가져가기로 고른 노드만 버전 것 · 되돌리기', async ({ page }) => {
  test.setTimeout(120_000)
  await page.goto('/?start=sim')
  await recordedAtLeast(page, 10) // 원래 작품이 결과 화면에서 10초 돎
  // 버전 만들기(원본 보호 실험) — 이 순간 원래를 떠남
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByRole('button', { name: 'Mapper', exact: true }).click()
  await page.getByRole('button', { name: '원본 보호 실험 만들기' }).click()
  const leftOriginal = await trail(page)
  expect(leftOriginal.from).toBe('original')
  expect(Object.keys(leftOriginal.left)).toContain(SIM)
  // 버전에서 값 바꿈(Mapper Amount 0.6 → 0.15) 뒤 3초
  const amount = page.getByRole('spinbutton', { name: 'Amount 값' })
  await amount.fill('0.15'); await amount.press('Enter')
  await page.getByRole('button', { name: '결과', exact: true }).click()
  await appRuns(page, 3)
  const bar = page.getByRole('navigation', { name: '버전 비교' })
  await bar.getByRole('button', { name: '원래', exact: true }).click()
  const back = await trail(page)
  expect(back.from).toBe(leftOriginal.to)
  expect(back.to).toBe('original')
  expect(back.left[SIM]).not.toBe(leftOriginal.left[SIM]) // 버전은 3초 더 돌아 다른 상태
  expect(back.arrived).toEqual(leftOriginal.left) // 원래 = 떠날 때 상태 그대로(모든 상태 노드, 비트까지)
  await expect(page.getByRole('status').filter({ hasText: '되살리지 못했어요' })).toHaveCount(0)
  // 원래는 거기서 이어 움직임(결과 기록이 계속 쌓임)
  await appRuns(page, 1)

  // 다시 버전으로: 버전은 자기 떠날 때 상태로 돌아옴(보기마다 상태)
  await appRuns(page, 1)
  await bar.getByRole('button', { name: '다시', exact: true }).click()
  const toVersion = await trail(page)
  expect(toVersion.arrived[SIM]).toBe(back.left[SIM])
  await appRuns(page, 1.2)
  // 버전 화면에서 물체 고르기 → "상태 가져가기"에서 입자만 고름
  // PICK-RECT-FLAKE(2026-11-11, 재서 확인): 입자 자리는 실행마다 다르다(상태 지문이 매번 다름). 고정 사각형(40,40 → 260,220)은 150번 중 5번 비어 있었고
  // (끌기 이벤트는 150번 모두 down 1 · move 8+ · up 1로 정상 — 끌기 처리 문제 아님), 그때 화면 전체를 끌면 입자가 잡혔다. 이 시험이 보려는 것은
  // "고른 것의 상태 가져가기"이지 자리가 아니므로 화면 전체를 끌어 고른다.
  const stage = (await page.getByTestId('clean-result-canvas').boundingBox())!
  await dragPick(page, [12, 12], [Math.floor(stage.width) - 12, Math.floor(stage.height) - 12])
  const panel = page.getByRole('complementary', { name: '고른 물체' })
  const carry = panel.getByRole('group', { name: '상태 가져가기' })
  await expect(carry).toBeVisible()
  await page.screenshot({ path: 'test-results/state-switch-carry.png' })
  await carry.getByRole('checkbox', { name: /Particles \(실제 시뮬레이션\)의 지금 상태/ }).check()
  await panel.getByRole('button', { name: '고르기 지우기' }).click()
  await bar.getByRole('button', { name: '원래', exact: true }).click()
  const carried = await trail(page)
  expect(carried.carried).toEqual([SIM])
  expect(carried.arrived[SIM]).toBe(carried.left[SIM]) // 고른 입자 = 버전의 지금 상태
  expect(carried.arrived[SIM]).not.toBe(toVersion.left[SIM])
  for (const id of Object.keys(toVersion.left).filter((k) => k !== SIM)) expect(carried.arrived[id], id).toBe(toVersion.left[id]) // 고르지 않은 것 = 원래의 떠날 때 상태
  const notice = page.getByRole('status').filter({ hasText: '버전의 상태를 가져옴' })
  await expect(notice).toContainText('Particles')
  // 되돌리기: 가져오기 전(원래가 떠날 때) 입자 상태로
  await page.getByRole('button', { name: '되돌리기' }).click()
  await expect(page.getByRole('status').filter({ hasText: '가져오기 전 상태로 되돌렸어요' })).toBeVisible()
  const undone = await trail(page)
  expect(undone.undone![SIM]).toBe(toVersion.left[SIM])
  // 작품 문서는 안 바뀜(상태는 실행 취소 대상이 아님): 원래 Amount 그대로
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByRole('button', { name: 'Mapper', exact: true }).click()
  await expect(amount).toHaveValue('0.6')
})
