/**
 * R0-STATE-FEEDBACK-01 — e2e(진짜 Chromium의 실제 결과 바퀴 · 실제 단추·Inspector·구조의 연결 편집, 외부 프로그램 없음).
 * 담은 상태가 있는 조각을 붙이고 → 붙인 노드를 Inspector에서 직접 고쳐(Detail 4 → 3 = 다른 메시) → 구조에서 소리에 이으면,
 * 결과 바퀴는 담은 상태를 넣지 못하고(크기가 안 맞음) 그 노드는 처음부터 시작한다. 그때 **기존 알림 칸**이 어느 노드가 처음부터 시작했는지 말한다.
 * 붙일 때의 알림은 "그 상태에서 시작"이라고 미리 단정하지 않는다(이을 때 넣어 보고, 안 맞으면 처음부터).
 * 가짜 stateResults 없음 — 실패는 실제 엔진(applyState)이 낸 것. 고치기·실행 취소는 그대로 된다.
 */
import type { Page } from '@playwright/test'
import { expect, test } from './fixtures.ts'
import { expectNoNotice, recordedAtLeast } from './wait.ts'

const SURFACE = '3D 형태 (실제 표면 계산)'
const PASTED = `${SURFACE} · 붙임`
const status = (page: Page, text: string | RegExp) => page.getByRole('status').filter({ hasText: text })

/**
 * PK09-FIX(11-16, 사용자 "코드로 해결 — 원인 재현부터"): 알림이 **몇 번 나왔나**를 페이지 안에서 센다 — 새로 화면 구조에 들어온 알림(role=status) 칸마다 한 번.
 * 전에는 "다시 알리지 않음"을 '그 알림이 지금 하나 떠 있음'(toHaveCount(1))으로 봤다 — 알림은 2.6초 뒤 스스로 닫히므로(notices.tsx),
 * 부하로 앞 단계가 늦으면 이미 정상으로 닫힌 알림을 0개로 보고 실패했다(재현: 그 자리 앞에 2.3초를 더 기다리면 2/2 실패 — 제품은 맞게 한 번 알리고 제때 닫음).
 * 셈은 시간에 기대지 않는다: 닫힌 뒤에 같은 실패가 다시 와도 새 칸으로 잡힌다.
 */
async function countNotices(page: Page, text: string) {
  // 시험 쪽에는 DOM 형식이 없어 글로 평가(notice-swallow.spec.ts와 같은 방식)
  await page.evaluate(`(() => {
    const t = ${JSON.stringify(text)}, seen = window.__noticeSeen = { n: 0 }, counted = new WeakSet()
    const scan = () => { for (const el of document.querySelectorAll('[role=status]')) if (!counted.has(el) && (el.textContent || '').includes(t)) { counted.add(el); seen.n++ } }
    if (window.__noticeObs) window.__noticeObs.disconnect()
    window.__noticeObs = new MutationObserver(scan); window.__noticeObs.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['role'] }); scan()
  })()`)
  return async () => Number(await page.evaluate('window.__noticeSeen.n'))
}

/** 작품 1에서 3D 표면만 뜯어 라이브러리에 넣는다 — fragment-state-redo.spec.ts와 같은 실제 흐름 */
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
  await cut.locator('li', { hasText: SURFACE }).getByRole('checkbox', { name: '그 순간 상태도 담기' }).check() // 붙이기 길이 쓰는 담은 상태
  await panel.getByRole('button', { name: /^뜯기/ }).click()
  await expect(status(page, '뜯었어요')).toBeVisible()
}
/** 작품 B(입자 → 소리)에서 라이브러리의 조각을 작업대에 펼친다 */
async function openBench(page: Page) {
  await page.goto('/?start=sim')
  await recordedAtLeast(page, 2)
  await page.getByRole('button', { name: '라이브러리', exact: true }).click()
  await page.getByRole('complementary', { name: '라이브러리' }).locator('.library-item').first().click({ button: 'right' })
  await page.getByRole('menuitem', { name: /조각 펼쳐서 고치기/ }).click()
  return page.getByTestId('fragment-bench')
}
/** 구조의 기존 연결 편집(키보드 대안)으로 붙인 표면의 Energy 출력을 소리 Mod 입력에 잇는다(찬 입력이라 "기존 연결 교체") — 실제 edge.connect 명령 */
async function connectEnergyToMod(page: Page) {
  const id = await pasted(page).first().getAttribute('data-id')
  const editor = page.locator('details.connection-editor')
  await editor.locator('summary').click()
  await editor.getByLabel('출력 포트').selectOption(`${id}/energy`)
  await editor.getByLabel('입력 포트').selectOption('node-audio-fm/mod')
  await editor.getByRole('checkbox', { name: '기존 연결 교체' }).check()
  await editor.getByRole('button', { name: '연결', exact: true }).click()
  await expect(page.locator('.edge-list')).toContainText(`${PASTED} · Energy →`)
}
const pasted = (page: Page) => page.locator('.react-flow__node', { hasText: PASTED })

async function scenario(page: Page, size: string) {
  await tearSurface(page)
  const bench = await openBench(page)
  await bench.getByRole('button', { name: '고친 대로 작품에 붙이기' }).click()
  const pasteNotice = status(page, '고친 조각을 붙였어요')
  await expect(pasteNotice).toBeVisible()
  const pasteText = await pasteNotice.innerText()
  console.log(`[r0-state-feedback ${size}] paste notice: ${pasteText}`)
  // 붙일 때: 담은 상태가 "들어갈 것"이라고 단정하지 않는다 — 이을 때 넣어 보고 안 맞으면 처음부터
  expect.soft(pasteText).toContain('담은 상태 1개')
  expect.soft(pasteText).toContain('안 맞으면 처음부터')
  expect.soft(pasteText).not.toContain('그 상태에서 시작')
  const closeDrawer = page.getByRole('button', { name: '라이브러리 닫기' })
  if (await closeDrawer.isVisible()) await closeDrawer.click() // 서랍 닫기 → 구조
  await page.getByRole('navigation', { name: '편집 도구 선택' }).getByRole('button', { name: '속성', exact: true }).click() // Inspector(속성) 칸
  await expect(pasted(page)).toHaveCount(1)
  // 아직 잇지 않음: 기다리는 것은 실패가 아니다
  await page.waitForTimeout(400)
  await expectNoNotice(page, '담은 상태를 넣지 못했어요')

  // 붙인 노드를 직접 고친다: Inspector의 Detail 4 → 3(다른 메시 = 담은 상태와 크기가 다름)
  const detail = page.getByRole('spinbutton', { name: 'Detail 값' })
  await expect(detail).toHaveValue('4')
  await detail.fill('3'); await detail.press('Enter')
  await expect(detail).toHaveValue('3')
  await expectNoNotice(page, '담은 상태를 넣지 못했어요') // 고치기만으로는 시도가 아님

  const failedTimes = await countNotices(page, '담은 상태를 넣지 못했어요')
  await connectEnergyToMod(page)
  // 실제 시도가 실패 → 기존 알림 칸에 한 번: 어느 노드가 처음부터 시작했는지
  const failed = status(page, '담은 상태를 넣지 못했어요')
  await expect(failed).toBeVisible()
  expect(await failedTimes(), '실패 알림이 나온 횟수').toBe(1)
  await expect(failed).toContainText(PASTED)
  await expect(failed).toContainText('처음부터 시작')
  console.log(`[r0-state-feedback ${size}] failure notice: ${await failed.innerText()}`)
  await page.screenshot({ path: `test-results/r0-state-feedback-notice-${size}.png` })

  // 막지 않는다: 계속 고칠 수 있고(Detail 3 → 2) 실행 취소도 그대로
  await detail.fill('2'); await detail.press('Enter')
  await expect(detail).toHaveValue('2')
  await page.waitForTimeout(400)
  // 같은 시도를 다시 알리지 않음(바퀴가 계속 돌아도) — 지금 떠 있는지가 아니라 **나온 횟수**와 줄(기다리는 알림)로 본다(PK09-FIX: 시간에 기대지 않음)
  expect(await failedTimes(), '같은 시도의 실패 알림이 다시 나옴').toBe(1)
  await expect(failed).toHaveCount(0, { timeout: 15_000 }) // 제때 스스로 닫힘(그 뒤에도)
  await page.waitForTimeout(800)
  expect(await failedTimes(), '닫힌 뒤 같은 실패가 다시 나옴').toBe(1)
  await expectNoNotice(page, '담은 상태를 넣지 못했어요')
  const undo = page.getByRole('button', { name: '실행 취소', exact: true })
  await undo.click()
  await expect(detail).toHaveValue('3')
  await undo.click() // 잇기 되돌림
  await expect(page.locator('.edge-list')).not.toContainText(`${PASTED} · Energy →`)
  await undo.click() // Detail 4로
  await expect(detail).toHaveValue('4')
  await undo.click() // 붙이기 되돌림
  await expect(pasted(page)).toHaveCount(0)
}

test('붙인 조각을 고친 뒤 이으면: 담은 상태를 넣지 못한 노드를 기존 알림이 말한다 · 붙일 때는 단정하지 않음 · 고치기·실행 취소 그대로', async ({ page }) => {
  test.setTimeout(120_000)
  await scenario(page, '1440x900')
})

test('좁은 창(900×700): 같은 흐름에서 같은 알림이 보인다', async ({ page }) => {
  test.setTimeout(120_000)
  await page.setViewportSize({ width: 900, height: 700 })
  await scenario(page, '900x700')
})

// SF05 입자 수 길(인벤토리 재현과 같은 순서): 작품 B에서 실제 입자를 끌어 골라 입자만 상태와 함께 뜯고 → 붙이고 → Inspector Count 300 → 200 → Coherence를 소리에 잇는다
const PARTICLES = 'Particles (실제 시뮬레이션)'
const PASTED_P = `${PARTICLES} · 붙임`
async function tearParticles(page: Page) {
  await page.goto('/?start=sim')
  await recordedAtLeast(page, 1)
  const canvas = page.getByTestId('clean-result-canvas'), box = (await canvas.boundingBox())!
  await page.mouse.move(box.x + box.width * 0.1, box.y + box.height * 0.1); await page.mouse.down()
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.6, { steps: 5 }); await page.mouse.up()
  const panel = page.getByRole('complementary', { name: '고른 물체' })
  await expect(panel).toContainText(/실제 입자 \d+개/)
  await panel.getByText('어디서 자를까 · 상태 담기').click()
  const cut = panel.locator('details.object-cut')
  console.log(`[r0-state-feedback count] cut list: ${(await cut.innerText()).replace(/\s+/g, ' ')}`)
  await cut.locator('li', { hasText: PARTICLES }).getByRole('checkbox', { name: '그 순간 상태도 담기' }).check() // 붙이기 길이 쓰는 담은 상태
  await panel.getByRole('button', { name: /^뜯기/ }).click()
  await expect(status(page, '뜯었어요')).toBeVisible()
}

async function countScenario(page: Page, size: string) {
  await tearParticles(page)
  await page.getByRole('button', { name: '라이브러리', exact: true }).click()
  await page.getByRole('complementary', { name: '라이브러리' }).locator('.library-item').first().click({ button: 'right' })
  await page.getByRole('menuitem', { name: /조각 펼쳐서 고치기/ }).click()
  await page.getByTestId('fragment-bench').getByRole('button', { name: '고친 대로 작품에 붙이기' }).click()
  const pasteNotice = status(page, '고친 조각을 붙였어요')
  await expect(pasteNotice).toBeVisible()
  const pasteText = await pasteNotice.innerText()
  console.log(`[r0-state-feedback count ${size}] paste notice: ${pasteText}`)
  expect.soft(pasteText).toContain('담은 상태 1개')
  expect.soft(pasteText).toContain('안 맞으면 처음부터')
  expect.soft(pasteText).not.toContain('그 상태에서 시작')
  const closeDrawer = page.getByRole('button', { name: '라이브러리 닫기' })
  if (await closeDrawer.isVisible()) await closeDrawer.click()
  await page.getByRole('navigation', { name: '편집 도구 선택' }).getByRole('button', { name: '속성', exact: true }).click()
  const node = page.locator('.react-flow__node', { hasText: PASTED_P })
  await expect(node).toHaveCount(1)
  await page.waitForTimeout(400)
  await expectNoNotice(page, '담은 상태를 넣지 못했어요') // 잇기 전 기다림은 실패가 아님

  // 붙인 입자 노드를 Inspector에서 직접 고친다: Count 300 → 200(담은 상태의 열쇠 300|11과 달라짐)
  // 붙인 조각은 노드 3개(Sensor/Noise · Mapper · 입자)라 구조에서 붙인 입자 노드를 눌러 고른다
  await node.first().click()
  const count = page.getByRole('spinbutton', { name: 'Count 값' })
  await expect(count).toHaveValue('300')
  await count.fill('200'); await count.press('Enter')
  await expect(count).toHaveValue('200')
  await expectNoNotice(page, '담은 상태를 넣지 못했어요') // 고치기만으로는 시도가 아님

  const failedTimes = await countNotices(page, '담은 상태를 넣지 못했어요')
  // 구조의 기존 연결 편집으로 붙인 입자의 Coherence → 소리 Mod(기존 연결 교체) — 실제 edge.connect 명령
  const id = await node.first().getAttribute('data-id')
  const editor = page.locator('details.connection-editor')
  await editor.locator('summary').click()
  await editor.getByLabel('출력 포트').selectOption(`${id}/coherence`)
  await editor.getByLabel('입력 포트').selectOption('node-audio-fm/mod')
  await editor.getByRole('checkbox', { name: '기존 연결 교체' }).check()
  await editor.getByRole('button', { name: '연결', exact: true }).click()
  await expect(page.locator('.edge-list')).toContainText(`${PASTED_P} · Coherence →`)

  const failed = status(page, '담은 상태를 넣지 못했어요')
  await expect(failed).toBeVisible()
  expect(await failedTimes(), '실패 알림이 나온 횟수').toBe(1)
  await expect(failed).toContainText(PASTED_P)
  await expect(failed).toContainText('처음부터 시작')
  console.log(`[r0-state-feedback count ${size}] failure notice: ${await failed.innerText()}`)
  await page.screenshot({ path: `test-results/r0-state-feedback-count-notice-${size}.png` })

  // 막지 않는다: 계속 고치기(200 → 150) · 같은 시도는 다시 알리지 않음 · 실행 취소 그대로
  // 알림은 스스로 닫힌다(notices.tsx) — 닫힌 뒤 계속 고치고 바퀴가 돌아도 같은 실패가 다시 뜨지 않는지 본다(시간에 기대지 않음)
  await expect(failed).toHaveCount(0, { timeout: 15_000 })
  await count.fill('150'); await count.press('Enter')
  await expect(count).toHaveValue('150')
  await page.waitForTimeout(800)
  await expectNoNotice(page, '담은 상태를 넣지 못했어요')
  expect(await failedTimes(), '닫힌 뒤 같은 실패가 다시 나옴').toBe(1)
  const undo = page.getByRole('button', { name: '실행 취소', exact: true })
  await undo.click()
  await expect(count).toHaveValue('200')
  await undo.click() // 잇기 되돌림
  await expect(page.locator('.edge-list')).not.toContainText(`${PASTED_P} · Coherence →`)
  await undo.click() // Count 300으로
  await expect(count).toHaveValue('300')
  await undo.click() // 붙이기 되돌림
  await expect(node).toHaveCount(0)
}

test('SF05 입자 수: 붙인 입자의 Count 300 → 200을 Inspector에서 고친 뒤 이으면 기존 알림이 그 노드가 처음부터 시작했다고 말한다 · 고치기·실행 취소 그대로', async ({ page }) => {
  test.setTimeout(120_000)
  await countScenario(page, '1440x900')
})

test('SF05 입자 수 · 좁은 창(900×700): 같은 흐름에서 같은 알림이 보인다', async ({ page }) => {
  test.setTimeout(120_000)
  await page.setViewportSize({ width: 900, height: 700 })
  await countScenario(page, '900x700')
})
