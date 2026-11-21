/**
 * TD-BACK-01(ART-TIDEWELL-01 고리 4): 가짜 데스크톱이 TD가 계산한 값 묶음({brightness, motion})을 보내면 '외부 연결' 판에 이름·값·지켜본 범위가 뜨고,
 * '받기 노드로'가 작품 구조에 TD 받기 노드를 더함(실행 취소 한 칸). 작품이 그 값을 쓰는 동안은 사람이 '받기 끄기'를 눌러도 받기가 이어지고,
 * 노드가 없어지면 받기를 닫는다. 등급: e2e-fake(진짜 TD·소켓 아님 — 소켓은 desktop/td-back.test.cjs, 진짜 TD는 PC 확인 목록).
 */
import { expect, test } from './fixtures.ts'

test('TD가 계산해 보내는 값: 목록 · 받기 노드로 · 작품이 쓰면 받기 유지 · 실행 취소로 빠지면 받기 닫힘', async ({ page }) => {
  await page.addInitScript(() => {
    const w = globalThis as unknown as { __back?: (b: unknown) => void; __listen: unknown[]; creativeConnections: unknown }
    w.__listen = []
    const no = () => Promise.reject(new Error('not in this test'))
    w.creativeConnections = Object.freeze({
      askLocalAI: no, sendOsc: no, blenderRequest: no,
      tdBackListen: (x: { on: boolean }) => { w.__listen.push(x); return Promise.resolve({ status: x.on ? 'listening' : 'stopped', port: 7414, listening: x.on, names: [], received: 0, dropped: 0 }) },
      onTdBack: (cb: (b: unknown) => void) => { w.__back = cb; return () => { w.__back = undefined } },
    })
  })
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByText('외부 프로그램 연결 · Max / TouchDesigner / Blender').click()
  const sec = page.getByRole('region', { name: 'TD가 계산해 보내는 값' })
  await expect(sec.getByTestId('td-back-status')).toHaveText('꺼짐')
  const listens = () => page.evaluate(() => (globalThis as unknown as { __listen: { on: boolean }[] }).__listen)
  expect(await listens()).toEqual([]) // 작품이 안 쓰고 사람이 안 켰으면 소켓을 열지 않음
  await sec.getByRole('button', { name: '받기 켜기' }).click()
  await expect(sec.getByTestId('td-back-status')).toHaveText('받는 중')
  expect(await listens()).toEqual([{ on: true }])

  const push = (b: unknown) => page.evaluate((x) => (globalThis as unknown as { __back: (b: unknown) => void }).__back(x), b)
  await push({ brightness: 0.25, motion: 0.4 })
  await push({ brightness: 0.1 })
  const row = sec.locator('li[data-name="brightness"]')
  await expect(row).toContainText('0.100')
  await expect(row).toContainText('지켜본 범위 0.100..0.250')
  await expect(sec.locator('li[data-name="motion"]')).toContainText('0.400')

  await row.getByRole('button', { name: '받기 노드로' }).click()
  await expect(row).toContainText('구조에 받기 노드 있음')
  await expect(page.getByText(/TouchDesigner에서 받기: brightness \(TD가 계산해 보냄/).first()).toBeAttached() // 구조의 노드 목록에 들어감
  await page.screenshot({ path: test.info().outputPath('td-back-structure.png'), fullPage: false })

  // 작품이 쓰는 동안은 사람이 꺼도 받기는 이어짐(작품이 끊기지 않게)
  await sec.getByRole('button', { name: '받기 끄기' }).click()
  await page.waitForTimeout(700)
  await expect(sec.getByTestId('td-back-status')).toHaveText('받는 중')
  expect(await listens()).toEqual([{ on: true }])

  // 실행 취소 한 칸 → 노드 빠짐 → 작품이 안 쓰고 사람도 껐으니 받기 닫힘
  await page.getByRole('button', { name: '실행 취소' }).click()
  await expect(row.getByRole('button', { name: '받기 노드로' })).toBeVisible()
  await expect(sec.getByTestId('td-back-status')).toHaveText('꺼짐')
  expect(await listens()).toEqual([{ on: true }, { on: false }])
})
