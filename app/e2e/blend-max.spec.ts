/**
 * BLEND-MAX-01(사용자 결정 11-23 08:12 ①(가) "그물이 Blender 값 읽기"): 내장 Blender 장면의 잰 값(사이드카 평가) → 그물 → 기존 'Max로 보내기' 노드 → Max 숫자 상자.
 * 사람이 구조 탭 "하나로"에서 잰 값 단자 → Max 상자 단자를 직접 잇고(키보드) · 월드 재생 중 프레임마다 바뀌는 값이 Max로 계속 감 · 실행 취소 한 칸 = 끊김(보내기 멈춤) ·
 * 다시 실행 → 자동 저장 → 다시 열기 → 장면 평가 값이 오기 전엔 안 보냄 → 오면 다시 감.
 * 등급: e2e-fake(진짜 앱 화면·명령·Undo·그물·월드 시계 · **가짜 사이드카**(진짜 Blender 아님) · **가짜 Max 다리**(진짜 Max 아님 — 요청표)).
 */
import { expect, type Page } from '@playwright/test'
import { test } from './fixtures.ts'
import { installFakeBlend } from '../src/test/fake-blend-sidecar.ts'

const PORT = 'm:Tree:bbox-height'
const MAX = { v: 1, root: '/max', ops: [{ path: '/max/area_in', name: 'flonum', type: 'flonum', family: 'BOX', x: 0, y: 0, inputs: [], refs: [], pars: [{ name: 'value', label: '값', value: 0, mode: 'constant', range: [0, 10] }] }] }
type Call = [string, { path?: string; par?: string; value?: number }]

async function boot(page: Page) {
  {
    await page.addInitScript(() => {
      const w = globalThis as unknown as Record<string, unknown> & { __cb: Record<string, (x: unknown) => void>; __calls: unknown[] }
      w.__cb = {}; w.__calls = []
      const on = (k: string) => (cb: (x: unknown) => void) => { w.__cb[k] = cb; return () => undefined }
      w.creativeConnections = {
        ...((w.creativeConnections as object | undefined) ?? {}),
        startMax: () => Promise.resolve({ status: 'listening', port: 7424 }), stopMax: () => Promise.resolve({ status: 'stopped' }),
        onMaxStructure: on('ms'), onMaxValues: on('mv'), onMaxState: on('mst'),
        maxSet: (x: unknown) => { w.__calls.push(['maxSet', x]); return Promise.resolve({ status: 'sent' }) },
      }
    })
    await page.addInitScript(installFakeBlend, { anim: true })
  }
}
const send = (page: Page, k: string, x: unknown) => page.evaluate(([k, x]) => (globalThis as unknown as { __cb: Record<string, (x: unknown) => void> }).__cb[k as string]!(x), [k, x] as const)
const sentToMax = async (page: Page) => (await page.evaluate(() => (globalThis as unknown as { __calls: Call[] }).__calls)).filter(([k, x]) => k === 'maxSet' && x.path === '/max/area_in' && x.par === 'value').map(([, x]) => x.value!)
const clock = (page: Page, what: 'play' | 'stop') => page.evaluate((w) => (globalThis as unknown as { __cwWorld: { clock: Record<string, () => void> } }).__cwWorld.clock[w]!(), what)
const maxOn = async (page: Page) => {
  await expect.poll(() => page.evaluate(() => typeof (globalThis as unknown as { __cb: Record<string, unknown> }).__cb.ms)).toBe('function')
  await send(page, 'mst', 'connected'); await send(page, 'ms', MAX)
}

test('BLEND-MAX-01 내장 Blender 잰 값 → Max: 하나로 보기에서 잇기 · 재생 중 계속 감 · 실행 취소로 끊김 · 저장·다시 열기', async ({ page }) => {
  test.setTimeout(120_000)
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message))
  await boot(page)
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '구조', exact: true }).click()
  const row = page.getByRole('button', { name: 'Blender 장면 가져오기(.blend)' })
  if (!(await row.isVisible())) await page.getByText('외부 프로그램 연결 · Max / TouchDesigner / Blender').click()
  await row.click()
  await page.getByRole('button', { name: '결과', exact: true }).click()
  const stage = page.locator('section.blend-stage')
  await expect(stage).toHaveAttribute('data-blend-state', 'ready')
  const scene = (await stage.getAttribute('data-blend-node'))!
  await maxOn(page)

  // ① 사람이 구조 탭 "하나로"에서 잇기(키보드: 잰 값 단자 Enter → Max 상자 단자 Enter) — 기존 보내기 노드 한 거래
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByTestId('structure-tab-one').click()
  await page.locator(`[data-one-port="app:${scene}/out/${PORT}"]`).focus(); await page.keyboard.press('Enter')
  await expect(page.getByTestId('one-msg')).toContainText('집음')
  await page.locator('[data-one-port="max:/max/area_in/in/par:value"]').focus(); await page.keyboard.press('Enter')
  const toMax = page.locator('[data-one-edge-item^="bind:"]').filter({ hasText: /\/max\/area_in/ })
  await expect(toMax).toHaveCount(1)
  await expect(page.locator('[data-one-edge-item^="app-edge:"]').filter({ hasText: /Tree.*→.*Max로 보내기/ })).toHaveCount(1)
  await page.screenshot({ path: 'test-results/blend-max-linked.png' })

  // ② 월드 재생 → 장면 프레임이 바뀔 때마다 사이드카 평가 높이(꼭대기 +0.01/프레임)가 Max로 — 값이 여러 번 바뀌며 감
  await expect.poll(async () => (await sentToMax(page)).length, { timeout: 10_000 }).toBeGreaterThan(0) // 멈춘 장면의 지금 값도 감
  await clock(page, 'play')
  await expect.poll(async () => new Set((await sentToMax(page)).map((v) => v.toFixed(3))).size, { timeout: 20_000 }).toBeGreaterThanOrEqual(3)
  const vals = await sentToMax(page)
  expect(vals.every((v) => Number.isFinite(v) && v > 0)).toBe(true)
  expect(Math.max(...vals)).toBeGreaterThan(Math.min(...vals)) // 재생 중 커짐(가짜 장면은 프레임마다 위로)
  await clock(page, 'stop')

  // ③ 실행 취소 한 칸 → 보내기 노드·선이 빠지고 Max로 더 안 감
  await page.evaluate(() => { const d = (globalThis as unknown as { document: { activeElement: { blur?: () => void } | null } }).document; d.activeElement?.blur?.() })
  await page.keyboard.press('Control+z')
  await expect(toMax).toHaveCount(0)
  await page.waitForTimeout(400)
  const n = (await sentToMax(page)).length
  await clock(page, 'play'); await page.waitForTimeout(2000); await clock(page, 'stop')
  expect((await sentToMax(page)).length).toBe(n)

  // ④ 다시 실행 → 다시 감 · 자동 저장 → 다시 열기 → 장면 값이 오면 다시 감(그 전엔 안 보냄 — 새 페이지)
  await page.keyboard.press('Control+Shift+z')
  await expect(toMax).toHaveCount(1)
  await expect.poll(async () => (await sentToMax(page)).length, { timeout: 10_000 }).toBeGreaterThan(n)
  await expect.poll(() => page.evaluate((p) => (localStorage.getItem('cw.autosave.v1') ?? '').includes(p), '/max/area_in'), { timeout: 8000 }).toBe(true)
  await page.reload()
  await page.getByRole('alertdialog', { name: '저장하지 않은 작업 복구' }).getByRole('button', { name: '이어서 하기' }).click()
  expect((await sentToMax(page)).length).toBe(0)
  await maxOn(page)
  await expect(page.locator('section.blend-stage')).toHaveAttribute('data-blend-state', 'ready', { timeout: 15_000 })
  await expect.poll(async () => (await sentToMax(page)).length, { timeout: 10_000 }).toBeGreaterThan(0)
  expect(errors).toEqual([])
})
