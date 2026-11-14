/**
 * R0-STATE-REDO-01 — e2e(진짜 Chromium의 실제 결과 바퀴 · 실제 버튼, 외부 프로그램 없음).
 * 뜯은 조각을 "뜯은 순간 상태에서" 붙이고 → 실행 취소 → 다시 실행하면, 붙인 노드는 **같은 담은 상태에서** 다시 시작한다(말없이 처음부터가 아님).
 * "처음부터"를 고른 붙이기는 다시 실행해도 처음부터.
 *
 * 화면에서 보는 것 = 결과 바퀴가 실제로 낸 값: 붙인 3D 표면의 Energy → 작품 B 소리 Mod → 소리 변조 지수(data-audio-index, 그 바퀴의 값).
 * 담은 상태(작품 1에서 몇 초 출렁인 표면)는 붙이자마자 Energy가 크고, 처음부터(평평한 표면)는 0에서 시작한다.
 * 배열까지 똑같은지는 unit(src/app/fragment-state-history.test.ts)이 본다 — 여기는 화면에서 보이는 출력.
 * 시계: 재는 동안만 멈추고 96ms(여섯 바퀴)씩 감는다 → 붙인 뒤·다시 실행한 뒤 같은 바퀴 수에서 읽는다.
 */
import type { Page } from '@playwright/test'
import { expect, test } from './fixtures.ts'
import { recordedAtLeast } from './wait.ts'

const SURFACE = '3D 형태 (실제 표면 계산)'
const meterOf = (page: Page) => page.getByTestId('audio-plug-meter')
const index = async (page: Page) => Number(await meterOf(page).getAttribute('data-audio-index'))
/** 시계를 멈춘다 — 여유 250ms: 읽고 멈추는 사이에 시계가 그 시각을 지나면 멈출 수 없다(바쁜 기계에서 20ms로는 모자랐음) */
const pause = async (page: Page) => page.clock.pauseAt(new Date((await page.evaluate(() => Date.now())) + 250))
/** 멈춘 시계를 여섯 바퀴 감고 그 바퀴의 소리 변조 지수를 읽는다 */
const after6 = async (page: Page) => { await page.clock.runFor(96); return index(page) }
/**
 * 멈춘 시계를 160ms씩 감으며 읽는다 — "평소대로 흐르는가"는 한 순간이 아니라 이 흐름으로 본다(출렁이는 값은 어느 한 순간에 우연히 처음 값 가까이 올 수 있음).
 * STATE-REDO-FLOW-WAIT(2026-11-12 R4-0): 예전엔 딱 다섯 번(0.8초)만 읽었다. 담긴 표면 상태와 B의 입자 상태는 실행마다 다른데(뜯는 순간·붙이는 순간이 벽시계에 달림),
 * 잔잔한 상태가 담기면 0.8초 동안 처음 값에서 0.007~0.009만 벗어나 기준(0.01)에 못 미쳐 8번에 1번 실패했다(제품은 맞게 흐름 — 3초 뒤 값은 늘 0.019 넘게 벗어나 있었음).
 * 기준(처음 값에서 0.01 넘게 · 서로 다른 값 3개 넘게)은 그대로 두고, 기다림만 조건으로: 다섯 번은 꼭 읽고, 아직 0.01을 못 넘었으면 최대 25번(앱 시간 4초)까지 더 읽는다.
 * 매 바퀴 담은 상태로 되돌아가는 결함이면 값이 그대로라 25번을 다 읽어도 0.01을 못 넘어 실패한다.
 */
const flow = async (page: Page, from: number) => { const s: number[] = []; for (let i = 0; i < 25; i++) { await page.clock.runFor(160); s.push(await index(page)); if (i >= 4 && moved(s, from) > 0.01) break } return s }
const moved = (s: number[], from: number) => Math.max(...s.map((v) => Math.abs(v - from)))
const distinct = (s: number[]) => new Set(s.map((v) => v.toFixed(3))).size

/** 작품 1에서 3D 표면만 뜯어 라이브러리에 넣는다(입자·바람·Mapper·발진기는 잘라 냄) — port-mount.spec.ts와 같은 실제 흐름 */
async function tearSurface(page: Page) {
  await page.goto('/?start=work1')
  await recordedAtLeast(page, 3)
  const c = page.getByTestId('clean-result-canvas'), box = (await c.boundingBox())!, panel = page.getByRole('complementary', { name: '고른 물체' })
  for (const [dx, dy] of [[0, 0], [8, 6], [-9, 7], [6, -10], [-12, -6]]) {
    await page.mouse.click(box.x + box.width / 2 + dx, box.y + box.height * 0.52 + dy)
    if (await panel.isVisible() && /3D 형태의 한 자리/.test(await panel.innerText())) break
  }
  await expect(panel).toContainText('3D 형태의 한 자리')
  await panel.getByText('어디서 자를까 · 상태 담기').click()
  const cut = panel.locator('details.object-cut')
  for (const name of ['Particles (실제 시뮬레이션)', '결합 발진기(박동)', 'Mapper', 'Sensor/Noise']) await cut.getByRole('checkbox', { name, exact: true }).uncheck()
  await panel.getByRole('button', { name: /^뜯기/ }).click()
  await expect(page.getByRole('status').filter({ hasText: '뜯었어요' })).toBeVisible()
}

/** 작품 B(입자 → 소리)를 열고 소리를 켠 뒤, 라이브러리의 조각을 작업대에 펼쳐 이을 곳을 고른다. 돌려주는 것 = 작업대의 "이식" 칸 */
async function openBench(page: Page, opened = false) {
  if (!opened) {
    await page.goto('/?start=sim')
    await recordedAtLeast(page, 2)
    await page.getByRole('region', { name: '결과 전용 화면' }).hover()
    await page.getByRole('button', { name: '소리 켜기' }).click()
    await expect(meterOf(page)).toHaveAttribute('data-audio-state', 'sounding')
  }
  await page.getByRole('button', { name: '라이브러리', exact: true }).click()
  await page.getByRole('complementary', { name: '라이브러리' }).locator('.library-item').first().click({ button: 'right' })
  await page.getByRole('menuitem', { name: /조각 펼쳐서 고치기/ }).click()
  const asm = page.getByTestId('fragment-bench').getByTestId('bench-port')
  await asm.getByLabel('Push 받을 곳').selectOption('node-mapper.out')
  await asm.getByLabel(`${SURFACE} · Energy 보낼 곳`).selectOption('node-audio-fm.mod')
  return asm
}
const carryBox = (asm: ReturnType<Page['getByTestId']>) => asm.locator('fieldset.bench-port-state').getByRole('checkbox')
const pastedNodes = (page: Page) => page.locator('.react-flow__node', { hasText: `${SURFACE} · 붙임` })

test('담은 상태에서 붙이기 → 실행 취소 → 다시 실행: 같은 담은 상태에서 다시 시작(두 번 되풀이해도) · 그 뒤로는 평소대로 흐름 · 처음부터 붙이기는 처음부터', async ({ page }) => {
  test.setTimeout(120_000)
  await tearSurface(page)
  const asm = await openBench(page)
  // STATE-DEFAULT-01: 기본이 "뜯은 순간 상태에서" — 새로 고를 것 없음(이 시험은 기본 그대로 붙인다)
  await expect(carryBox(asm)).toBeChecked()
  await expect(asm.locator('fieldset.bench-port-state')).toContainText('뜯은 순간 상태에서(반올림 없음)')
  await asm.locator('fieldset.bench-port-state').scrollIntoViewIfNeeded()
  await page.screenshot({ path: 'test-results/r0-state-redo-bench-1440x900.png' })
  // 결과 화면에서는 도구 막대의 실행 취소 단추가 숨겨져 있다(기존 화면 규칙) → 여기서는 실제 단축키(Ctrl+Z · Ctrl+Shift+Z)
  const undo = { click: () => page.keyboard.press('Control+z') }, redo = { click: () => page.keyboard.press('Control+Shift+z') }

  await pause(page)
  const before = await after6(page) // 붙이기 전: 소리 Mod는 B의 입자 정렬도
  await asm.getByRole('button', { name: '이렇게 붙이고 잇기' }).click()
  const first = await after6(page)
  await expect(page.getByRole('status').filter({ hasText: '조각을 붙이고 이었어요' })).toBeVisible()
  const flowFirst = await flow(page, first) // 붙인 뒤 0.8초~: 담은 순간에서 흘러감
  await page.clock.runFor(2200)
  const later = await index(page) // 3초 뒤(적어 두기만)

  await undo.click()
  const undone = await after6(page)
  await redo.click()
  const redone = await after6(page) // 다시 실행 → 같은 담은 상태에서 여섯 바퀴
  const flowRedone = await flow(page, redone)
  await page.clock.runFor(2200)
  const laterAgain = await index(page)

  await undo.click(); await after6(page)
  await redo.click()
  const redoneTwice = await after6(page)
  const steps = await flow(page, redoneTwice) // 그 뒤 바퀴: 매번 되돌아가지 않고 흐른다

  // 견줄 것: 같은 조각을 "처음부터"로 붙이면(앞의 붙이기는 실행 취소 → 새 붙이기가 다시 실행 목록을 지움)
  await undo.click(); await after6(page)
  await page.clock.resume()
  await page.getByRole('button', { name: '라이브러리', exact: true }).click() // 서랍 닫기
  const asm2 = await openBench(page, true)
  await carryBox(asm2).uncheck()
  await expect(asm2.locator('fieldset.bench-port-state')).toContainText('처음부터')
  await pause(page)
  await asm2.getByRole('button', { name: '이렇게 붙이고 잇기' }).click()
  const fresh = await after6(page)
  await expect(page.getByRole('status').filter({ hasText: '조각을 붙이고 이었어요' }).last()).toBeVisible()
  await undo.click(); await after6(page)
  await redo.click()
  const freshRedone = await after6(page)
  await page.clock.resume()

  const seen = { before, first, flowFirst, later, undone, redone, flowRedone, laterAgain, redoneTwice, steps, fresh, freshRedone }
  test.info().annotations.push({ type: 'audio-index', description: JSON.stringify(seen) })
  console.log(`[r0-state-redo] audio index ${JSON.stringify(seen)}`)

  // 담은 상태로 시작한 것과 처음부터 시작한 것은 화면 출력에서 뚜렷이 다르다(이 시험이 구별할 수 있다는 전제)
  expect(first - fresh, JSON.stringify(seen)).toBeGreaterThan(0.2)
  expect(moved(flowFirst, first), JSON.stringify(seen)).toBeGreaterThan(0.01)
  expect(distinct(flowFirst), JSON.stringify(seen)).toBeGreaterThan(2)
  // 다시 실행 = 같은 담은 상태에서 다시(처음부터가 아님) — 두 번째도
  expect(Math.abs(redone - first), JSON.stringify(seen)).toBeLessThan(0.02)
  expect(Math.abs(redoneTwice - first), JSON.stringify(seen)).toBeLessThan(0.02)
  expect(redone - fresh, JSON.stringify(seen)).toBeGreaterThan(0.2)
  // 그 뒤로는 평소대로 흐른다(바퀴마다 담은 상태로 되돌리지 않음)
  expect(moved(flowRedone, redone), JSON.stringify(seen)).toBeGreaterThan(0.01)
  expect(distinct(flowRedone), JSON.stringify(seen)).toBeGreaterThan(2)
  expect(moved(steps, redoneTwice), JSON.stringify(seen)).toBeGreaterThan(0.01)
  expect(distinct(steps), JSON.stringify(seen)).toBeGreaterThan(2)
  // "처음부터"는 다시 실행해도 처음부터
  expect(Math.abs(freshRedone - fresh), JSON.stringify(seen)).toBeLessThan(0.05)

  // 구조: 다시 실행한 붙이기는 그래프에 하나(실행 취소한 "담은 상태" 붙이기는 되살아나지 않음)
  await page.getByRole('button', { name: '라이브러리', exact: true }).click()
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await expect(pastedNodes(page)).toHaveCount(1)
  await page.screenshot({ path: 'test-results/r0-state-redo-after-redo-1440x900.png' })
})

test('좁은 창(900×700): 같은 흐름이 그대로 — 담은 상태에서 붙이기 → 실행 취소 → 다시 실행이 같은 상태에서 다시 시작', async ({ page }) => {
  test.setTimeout(120_000)
  await page.setViewportSize({ width: 900, height: 700 })
  await tearSurface(page)
  const asm = await openBench(page)
  await expect(carryBox(asm)).toBeChecked()
  await asm.locator('fieldset.bench-port-state').scrollIntoViewIfNeeded()
  await page.screenshot({ path: 'test-results/r0-state-redo-bench-900x700.png' })
  const undo = page.getByRole('button', { name: '실행 취소' }), redo = page.getByRole('button', { name: '다시 실행' })
  await pause(page)
  await asm.getByRole('button', { name: '이렇게 붙이고 잇기' }).click()
  const first = await after6(page)
  await expect(page.getByRole('status').filter({ hasText: '조각을 붙이고 이었어요' })).toBeVisible()
  const flowFirst = await flow(page, first)
  await page.clock.runFor(2200)
  // 여기서는 실제 도구 막대 단추로: 나란히 보기에서 '실행 취소' · '다시 실행'
  await page.getByRole('button', { name: '나란히', exact: true }).click()
  await expect(undo).toBeEnabled()
  await undo.click(); await after6(page)
  await expect(redo).toBeEnabled()
  await redo.click()
  const redone = await after6(page)
  await page.clock.resume()
  const seen = { first, flowFirst, redone }
  test.info().annotations.push({ type: 'audio-index', description: JSON.stringify(seen) })
  console.log(`[r0-state-redo 900x700] audio index ${JSON.stringify(seen)}`)
  expect(moved(flowFirst, first), JSON.stringify(seen)).toBeGreaterThan(0.01)
  expect(distinct(flowFirst), JSON.stringify(seen)).toBeGreaterThan(2)
  expect(Math.abs(redone - first), JSON.stringify(seen)).toBeLessThan(0.02)
  await expect(pastedNodes(page)).toHaveCount(1)
  await page.screenshot({ path: 'test-results/r0-state-redo-after-redo-900x700.png' })
})
