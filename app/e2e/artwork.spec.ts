/**
 * PD-00/PD-01 첫 작품: 결과 화면에 **실제 계산된 하나의 작품**(입자 무리 + 3D 표면 + 발진기 + 실제 소리)이 보이고,
 * 구조를 바꾸면 그림·소리가 실제로 바뀌며 실행 취소로 돌아온다. 등급: e2e(진짜 브라우저·WebGL2/SwiftShader·Web Audio, 장치 없음).
 */
import { expect, type Page } from '@playwright/test'
import { test } from './fixtures.ts'
import { appRuns, recordedAtLeast } from './wait.ts'
import { readFileSync } from 'node:fs'
import { readFile } from 'node:fs/promises'

const canvas = (page: Page) => page.getByTestId('clean-result-canvas')
const formEnergy = async (page: Page) => { const v = await canvas(page).getAttribute('data-form'); const m = v?.match(/node-form3d:([-\d.]+)/); return m ? Number(m[1]) : null }
/** 소리 변조 지수와 기본 2.5 × 입자 정렬도의 차이 — 두 값을 같은 순간(한 번의 페이지 계산)에 읽는다(따로 읽으면 한 바퀴 차이로 어긋남) */
const soundGap = (page: Page) => page.evaluate(() => { type El = { dataset: Record<string, string | undefined> }; const d = (globalThis as unknown as { document: { querySelector(q: string): El } }).document; const cv = d.querySelector('[data-testid=clean-result-canvas]'), m = d.querySelector('[data-testid=audio-plug-meter]'); const sim = Number(cv.dataset.sim?.split(':')[1]), idx = Number(m.dataset.audioIndex); return Number.isFinite(sim) && Number.isFinite(idx) ? Math.abs(idx - 2.5 * sim) : NaN })
/** 그림 가운데 사각형의 밝은 화소 비율과 그 화소들의 합(바뀌었는지 비교용) */
const centerPixels = (page: Page) => canvas(page).evaluate((node) => {
  const el = node as unknown as { width: number; height: number; getContext(k: '2d'): { getImageData(x: number, y: number, w: number, h: number): { data: Uint8ClampedArray } } }
  const ctx = el.getContext('2d')!, w = el.width, h = el.height, x0 = Math.floor(w * 0.4), y0 = Math.floor(h * 0.4), cw = Math.floor(w * 0.2), ch = Math.floor(h * 0.2)
  const d = ctx.getImageData(x0, y0, cw, ch).data
  let lit = 0, sum = 0
  for (let i = 0; i < d.length; i += 4) { const v = d[i]! + d[i + 1]! + d[i + 2]!; sum += v; if (v > 120) lit++ }
  return { lit: lit / (d.length / 4), sum }
})

test('PD-01 작품 1: 결과에 실제 3D 표면 + 입자 무리, 표면 출렁임이 실제로 변하고 소리는 무리의 정렬도를 따른다', async ({ page }) => {
  await page.goto('/?start=work1')
  await recordedAtLeast(page, 1.5)
  await expect(canvas(page)).toHaveAttribute('data-form-render', /^(webgl2|canvas2d)$/)
  await expect(page.locator('.mock-badge')).toContainText('앱 안 실제 3D·입자 계산 그림')
  // 그림: 가운데에 형태가 실제로 그려져 있다(바탕만이 아님)
  expect((await centerPixels(page)).lit).toBeGreaterThan(0.5)
  // 상태: 표면 출렁임이 여러 값으로 변한다(고정 그림이 아님)
  const seen = new Set<string>()
  await expect.poll(async () => { const e = await formEnergy(page); if (e !== null) seen.add(e.toFixed(2)); return seen.size }, { timeout: 8000 }).toBeGreaterThan(3)
  // 소리: 실제 Web Audio, 변조 지수 = 기본 2.5 × 입자 정렬도
  const stage = page.getByRole('region', { name: '결과 전용 화면' })
  // 도구 깨우기: 같은 자리에 hover하면 마우스가 안 움직여(움직임 사건 없음) 숨은 도구가 안 나옴 — 매번 다른 자리로 실제로 움직임
  let wakeN = 0
  const wake = async () => { wakeN++; await stage.hover({ position: { x: 40 + (wakeN % 2) * 60, y: 40 + (wakeN % 3) * 30 } }) }
  await wake(); await page.getByRole('button', { name: '소리 켜기' }).click()
  const meter = page.getByTestId('audio-plug-meter')
  await expect(meter).toHaveAttribute('data-audio-state', 'sounding')
  await expect.poll(() => soundGap(page), { timeout: 5000 }).toBeLessThan(0.02)
  await page.screenshot({ path: 'test-results/artwork-1.png' })
})

test('PD-01 작품 1: 구조에서 형태 → 결과 연결을 끊으면 그림에서 형태가 사라지고, 실행 취소로 같은 작품이 돌아온다', async ({ page }) => {
  await page.goto('/?start=work1')
  await recordedAtLeast(page, 1)
  await expect.poll(() => formEnergy(page)).not.toBeNull()
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await expect(page.locator('.react-flow__node', { hasText: '3D 형태 (실제 표면 계산)' }).first()).toContainText('실제 3D 형태')
  await page.getByText('연결 편집 · 키보드 대안').click()
  await page.getByRole('button', { name: 'edge-form-result 연결 해제' }).click()
  await page.getByRole('button', { name: '결과', exact: true }).click()
  await appRuns(page, 0.5)
  await expect.poll(() => canvas(page).getAttribute('data-form')).toBe('')
  await expect.poll(async () => (await centerPixels(page)).lit).toBeLessThan(0.05)
  await page.keyboard.press('Control+z')
  await expect.poll(() => formEnergy(page)).not.toBeNull()
  await expect.poll(async () => (await centerPixels(page)).lit).toBeGreaterThan(0.5)
})

test('PD-00 처음 화면의 "작품 1"로 시작하면 같은 작품이 돈다', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('region', { name: '시작' }).getByRole('button', { name: '작품 1' }).click()
  await recordedAtLeast(page, 1)
  await expect.poll(() => formEnergy(page)).not.toBeNull()
  await expect(canvas(page)).toHaveAttribute('data-sim', /^node-particles-sim:/)
})

test('PD-02 앱 안 AI 경로: AI가 쓴 새 계산 법칙이 결과에 안 닿으면 앱이 돌려 보고 문제를 다시 주며, 고친 답을 검토 후 적용하면 실제 소리가 그 법칙을 따르고 실행 취소로 돌아간다(모델 답은 가짜 — 실제 모델 아님)', async ({ page }) => {
  await page.addInitScript(() => {
    const w = globalThis as unknown as { __asks: unknown[]; creativeConnections: unknown }
    w.__asks = []
    const no = () => Promise.reject(new Error('not in this test'))
    const law = 'prev >= 1 ? 0 : min(1.2, prev * 0.97 + x * 0.05)'
    const answers = [
      { summary: '법칙만', steps: [{ add: 'expr', as: 'fire', label: '이완 발화 법칙', code: law }, { connect: { from: 'node-particles-sim.coherence', to: '$fire.in' } }] },
      { summary: '법칙 + 소리', steps: [{ add: 'expr', as: 'fire', label: '이완 발화 법칙', code: law }, { connect: { from: 'node-particles-sim.coherence', to: '$fire.in' } }, { connect: { from: '$fire.out', to: 'node-audio-fm.mod', replace: true } }] },
    ]
    w.creativeConnections = Object.freeze({ askLocalAI: no, sendOsc: no, blenderRequest: no,
      askLocalAIPlan: (x: unknown) => { w.__asks.push(x); return Promise.resolve({ model: 'fake-test-model', content: JSON.stringify(answers[Math.min(w.__asks.length - 1, 1)]) }) } })
  })
  await page.goto('/?start=work1')
  await recordedAtLeast(page, 0.5)
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByRole('button', { name: 'AI 요청', exact: true }).click()
  await page.getByLabel('AI에게 요청할 변경').fill('무리와 표면이 쌓였다 터지는 새 법칙으로 소리를 만들어 줘')
  await page.getByRole('button', { name: '로컬 AI에게 구조 제안 받기' }).click()
  await page.getByRole('button', { name: '변경 검토', exact: true }).click()
  const review = page.locator('.proposal-review').first()
  await expect(review).toContainText('고쳐서 2번째에 됨')
  await expect(review).toContainText('새로 쓴 계산 법칙(식) 1개')
  await expect(review).toContainText('돌려 본 결과(근사)')
  // 두 번째 요청에는 앱이 돌려 본 문제(결과에 닿지 않음)가 실려 갔다
  const asks = await page.evaluate(() => (globalThis as unknown as { __asks: { feedback: string | null; graph: { exprLanguage?: unknown } }[] }).__asks)
  expect(asks.length).toBe(2)
  expect(asks[0]!.graph.exprLanguage).toBeTruthy()
  expect(asks[1]!.feedback).toMatch(/결과\(소리·그림\)에 닿지 않아요/)
  await review.getByRole('button', { name: '적용', exact: true }).click()
  await page.getByRole('button', { name: '결과', exact: true }).click()
  await expect.poll(() => canvas(page).getAttribute('data-state-expr')).toMatch(/:/) // 상태 식(새 법칙)이 결과 바퀴에서 돈다
  await page.keyboard.press('Control+z')
  await expect.poll(() => canvas(page).getAttribute('data-state-expr')).toBe('')
})

test('PD-03 결과에서 3D 표면을 직접 고르면 원인(실제 그래프·지금 값)이 보이고, "지금 한 번만"은 작품을 안 바꾸며, 고른 형태를 끌면 돌아간다', async ({ page }) => {
  await page.goto('/?start=work1')
  await recordedAtLeast(page, 1)
  const c = canvas(page), box = (await c.boundingBox())!
  // 가운데 = 표면(입자가 없는 곳을 찾을 때까지 몇 군데)
  const panel = page.getByRole('complementary', { name: '고른 물체' })
  for (const [dx, dy] of [[0, 0], [8, 6], [-9, 7], [6, -10]]) {
    await page.mouse.click(box.x + box.width / 2 + dx, box.y + box.height * 0.52 + dy)
    if (await panel.isVisible() && /3D 형태의 한 자리/.test(await panel.innerText())) break
  }
  await expect(panel).toContainText('3D 형태의 한 자리')
  // PK-05: 누가 만들었나 · 근거(앱 그림이 이 작품의 3D 형태로 실제 계산 — 코드 확인)
  await expect(panel.getByRole('list', { name: '누가 만들었나' })).toContainText(/앱 그림\(WebGL\) · 코드 확인 · 3D 표면/)
  const causes = panel.getByRole('list', { name: '3D 형태의 원인' })
  await expect(causes.locator('li[data-port="push"]')).toContainText('Mapper')
  await expect(causes.locator('li[data-port="pulse"]')).toContainText('결합 발진기')
  await expect(causes.locator('li[data-port="field"]')).toContainText(/입자 \d+개/)
  await expect(panel).toContainText('결합 발진기') // 규칙: 실제 그래프 위쪽
  await panel.getByRole('button', { name: '지금 한 번만 · 이 자리 밀기' }).click()
  await expect(panel).toContainText(/표면 \d+개 꼭짓점을 밖으로 밀었어요/)
  // 잡아 돌리기: 고른 형태 위에서 끌기 → 상태 기록 하나 더
  const cx = box.x + box.width / 2, cy = box.y + box.height * 0.52
  await page.mouse.move(cx, cy); await page.mouse.down(); await page.mouse.move(cx + 120, cy, { steps: 6 }); await page.mouse.up()
  await expect(panel).toContainText('3D 형태의 한 자리') // 끌기는 고르기를 바꾸지 않음
  await panel.getByRole('button', { name: /앞으로의 규칙 · 3D 형태/ }).click()
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await expect(page.locator('.react-flow__node.selected', { hasText: '3D 형태 (실제 표면 계산)' })).toHaveCount(1) // 규칙은 구조에서 그 노드를 골라 고침
  await expect(page.getByRole('button', { name: '실행 취소' })).toBeDisabled() // 밀기·돌리기는 작품 문서를 바꾸지 않음(실행 취소 대상 아님)
  await page.screenshot({ path: 'test-results/pd03-form-pick.png' })
})

test('PD-04 3D 표면을 골라 입자는 잘라 바깥 입력으로, 표면 상태는 담아 뜯고 → 조각을 펼쳐 법칙(Tension)을 고쳐 돌려 보면 실제 출렁임이 달라지고 → 고친 대로 작품에 붙인다(실행 취소 한 번)', async ({ page }) => {
  test.setTimeout(90_000) // 2026-11-09 b21b23f: 다른 작업자 시험과 같은 기계에서 30.8초로 기본 30초 초과(혼자 돌리면 3/3 통과 ~17초) — 시험 내용·조건은 그대로, 시간 한도만 형제 시험(PD-06~08)과 같게
  await page.goto('/?start=work1')
  await recordedAtLeast(page, 1.5)
  const c = canvas(page), box = (await c.boundingBox())!, panel = page.getByRole('complementary', { name: '고른 물체' })
  for (const [dx, dy] of [[0, 0], [8, 6], [-9, 7], [6, -10], [-12, -6]]) {
    await page.mouse.click(box.x + box.width / 2 + dx, box.y + box.height * 0.52 + dy)
    if (await panel.isVisible() && /3D 형태의 한 자리/.test(await panel.innerText())) break
  }
  await expect(panel).toContainText('3D 형태의 한 자리')
  await panel.getByText('어디서 자를까 · 상태 담기').click()
  const cut = panel.locator('details.object-cut')
  await cut.getByRole('checkbox', { name: 'Particles (실제 시뮬레이션)' }).uncheck()
  await expect(cut).toContainText('잘라서 바깥 입력으로')
  await cut.locator('li', { hasText: '3D 형태 (실제 표면 계산)' }).getByRole('checkbox', { name: '그 순간 상태도 담기' }).check()
  await expect(panel.getByTestId('object-closure')).toContainText('바깥에서 받아야 하는 것')
  await panel.getByRole('button', { name: /^뜯기/ }).click()
  await expect(page.getByRole('status').filter({ hasText: '뜯었어요' })).toBeVisible()
  await page.getByRole('button', { name: '라이브러리' }).click()
  const drawer = page.getByRole('complementary', { name: '라이브러리' })
  await drawer.locator('.library-item').first().click({ button: 'right' })
  await page.getByRole('menuitem', { name: /조각 펼쳐서 고치기/ }).click()
  const bench = page.getByTestId('fragment-bench')
  await expect(bench).toContainText('잘린 입력')
  await expect(bench).toContainText('담은 그 순간 상태에서 시작')
  await bench.getByLabel('3D 형태 (실제 표면 계산) Tension').fill('30')
  await bench.getByRole('button', { name: /^돌려 보기/ }).click()
  await expect(bench.locator('.bench-series[data-what="3D 표면 출렁임"]')).toHaveAttribute('data-same', 'false')
  await page.screenshot({ path: 'test-results/pd04-bench.png' })
  await bench.getByRole('button', { name: '고친 대로 작품에 붙이기' }).click()
  await expect(page.getByRole('status').filter({ hasText: '고친 조각을 붙였어요' })).toBeVisible()
  await expect(page.locator('.react-flow__node', { hasText: '3D 형태 (실제 표면 계산) · 붙임' })).toHaveCount(1)
  await page.keyboard.press('Control+z')
  await expect(page.locator('.react-flow__node', { hasText: '3D 형태 (실제 표면 계산) · 붙임' })).toHaveCount(0)
})

test('PD-05 뜯은 3D 표면 법칙을 같은 작품의 소리에 다시 잇는다: 전체에서 미리 돌려 보고 → 붙이고 잇기(실행 취소 한 번) → 실제 소리 변조가 새 원인을 따름', async ({ page }) => {
  test.setTimeout(90_000) // 2026-11-09 b21b23f: 다른 작업자 시험과 같은 기계에서 30.8초로 기본 30초 초과(혼자 돌리면 3/3 통과 ~17초) — 시험 내용·조건은 그대로, 시간 한도만 형제 시험(PD-06~08)과 같게
  await page.goto('/?start=work1')
  await recordedAtLeast(page, 1.5)
  const c = canvas(page), box = (await c.boundingBox())!, panel = page.getByRole('complementary', { name: '고른 물체' })
  for (const [dx, dy] of [[0, 0], [8, 6], [-9, 7], [6, -10], [-12, -6]]) {
    await page.mouse.click(box.x + box.width / 2 + dx, box.y + box.height * 0.52 + dy)
    if (await panel.isVisible() && /3D 형태의 한 자리/.test(await panel.innerText())) break
  }
  await panel.getByText('어디서 자를까 · 상태 담기').click()
  const cut = panel.locator('details.object-cut')
  for (const name of ['Particles (실제 시뮬레이션)', '결합 발진기(박동)', 'Mapper', 'Sensor/Noise']) await cut.getByRole('checkbox', { name, exact: true }).uncheck()
  await panel.getByRole('button', { name: /^뜯기/ }).click()
  await page.getByRole('button', { name: '라이브러리', exact: true }).click()
  await page.getByRole('complementary', { name: '라이브러리' }).locator('.library-item').first().click({ button: 'right' })
  await page.getByRole('menuitem', { name: /조각 펼쳐서 고치기/ }).click()
  const bench = page.getByTestId('fragment-bench'), asm = bench.getByRole('region', { name: '어디에 다시 이을까' })
  await asm.getByLabel('Push 받을 곳').selectOption({ label: 'Mapper · Control' })
  await asm.getByLabel('3D 형태 (실제 표면 계산) · Energy 보낼 곳').selectOption({ label: 'Audio FM · Mod (지금 Particles (실제 시뮬레이션) 대신)' })
  await asm.getByRole('button', { name: '전체 작품에서 미리 돌려 보기' }).click()
  await expect(bench.getByTestId('bench-whole')).toContainText('소리 변조 지수')
  await page.screenshot({ path: 'test-results/pd05-assemble.png' })
  await asm.getByRole('button', { name: '이렇게 붙이고 잇기' }).click()
  await expect(page.getByRole('status').filter({ hasText: '조각을 붙이고 이었어요' })).toBeVisible()
  // 소리: 실제 Web Audio 변조 지수가 붙인 표면의 출렁임을 따른다(= 기본 2.5 × energy, 입자 정렬도가 아님)
  await page.getByRole('button', { name: '라이브러리 닫기' }).or(page.getByRole('button', { name: '라이브러리', exact: true })).first().click()
  await page.getByRole('button', { name: '결과', exact: true }).click()
  const stage = page.getByRole('region', { name: '결과 전용 화면' })
  // 도구 깨우기: 같은 자리에 hover하면 마우스가 안 움직여(움직임 사건 없음) 숨은 도구가 안 나옴 — 매번 다른 자리로 실제로 움직임
  let wakeN = 0
  const wake = async () => { wakeN++; await stage.hover({ position: { x: 40 + (wakeN % 2) * 60, y: 40 + (wakeN % 3) * 30 } }) }
  await wake(); await page.getByRole('button', { name: '소리 켜기' }).click()
  const meter = page.getByTestId('audio-plug-meter')
  await expect(meter).toHaveAttribute('data-audio-state', 'sounding')
  const gap = () => soundGap(page)
  await expect.poll(gap, { timeout: 5000 }).toBeGreaterThan(0.05)
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByRole('button', { name: '실행 취소' }).click()
  await expect(page.locator('.react-flow__node', { hasText: '· 붙임' })).toHaveCount(0)
  await page.getByRole('button', { name: '결과', exact: true }).click()
  await expect.poll(gap, { timeout: 5000 }).toBeLessThan(0.02)
})

test('PD-06 한 작품 한 바퀴: AI가 만든 작품(W2)을 열고 → 결과에서 3D 표면을 골라 법칙만 뜯고(상태 담음) → 원본 보호 실험(B)에서 고쳐 AI 법칙의 입력에 다시 이음 → A와 B의 실제 소리가 다르고 A는 그대로 → B를 저장·다시 열기', async ({ page }) => {
  test.setTimeout(90_000)
  const shot = (name: string) => page.screenshot({ path: `test-results/pd06-${name}.png` })
  await page.goto('/?start=work1')
  await recordedAtLeast(page, 0.5)
  // 1) AI(Claude Opus 5.5, PD-02 기록)가 만든 작품 파일 열기
  await page.getByLabel('작품 파일 열기').setInputFiles({ name: 'W2-ai-fire-law.v3.json', mimeType: 'application/json', buffer: readFileSync(new URL('../fixtures/benchmarks/W2-ai-fire-law.v3.json', import.meta.url)) })
  await page.getByRole('button', { name: '결과', exact: true }).click()
  await recordedAtLeast(page, 1.5)
  await expect(canvas(page)).toHaveAttribute('data-state-expr', /:/) // AI 법칙(상태 식)이 결과 바퀴에서 돈다
  await shot('1-ai-work')
  // 2) 원본 보호 실험 B
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByRole('button', { name: '원본 보호 실험 만들기' }).click()
  await expect(page.getByRole('button', { name: 'B 실험', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: '결과', exact: true }).click()
  await recordedAtLeast(page, 1)
  // 3) 결과에서 3D 표면 고르기 → 법칙만(다른 원인은 잘라서) + 그 순간 상태
  const c = canvas(page), box = (await c.boundingBox())!, panel = page.getByRole('complementary', { name: '고른 물체' })
  for (const [dx, dy] of [[0, 0], [8, 6], [-9, 7], [6, -10], [-12, -6]]) {
    await page.mouse.click(box.x + box.width / 2 + dx, box.y + box.height * 0.52 + dy)
    if (await panel.isVisible() && /3D 형태의 한 자리/.test(await panel.innerText())) break
  }
  await expect(panel.getByRole('list', { name: '3D 형태의 원인' })).toContainText('이완 발화 법칙(AI)') // AI가 만든 법칙이 표면의 원인으로 보임
  await panel.getByText('어디서 자를까 · 상태 담기').click()
  const cut = panel.locator('details.object-cut')
  for (const name of ['Sensor/Noise', 'Mapper', 'Particles (실제 시뮬레이션)', '결합 발진기(박동)', '이완 발화 법칙(AI)']) { const cb = cut.getByRole('checkbox', { name, exact: true }); if (await cb.count() && await cb.isChecked()) await cb.uncheck() }
  await cut.locator('li', { hasText: '3D 형태 (실제 표면 계산)' }).getByRole('checkbox', { name: '그 순간 상태도 담기' }).check()
  await shot('2-pick-cut')
  await panel.getByRole('button', { name: /^뜯기/ }).click()
  await expect(page.getByRole('status').filter({ hasText: '뜯었어요' })).toBeVisible()
  // 4) 펼쳐서 고치고(Tension·Damping) → AI 법칙의 입력(x)과 표면 push에 다시 잇기
  await page.getByRole('button', { name: '라이브러리', exact: true }).click()
  await page.getByRole('complementary', { name: '라이브러리' }).locator('.library-item').first().click({ button: 'right' })
  await page.getByRole('menuitem', { name: /조각 펼쳐서 고치기/ }).click()
  const bench = page.getByTestId('fragment-bench'), asm = bench.getByRole('region', { name: '어디에 다시 이을까' })
  await bench.getByLabel('3D 형태 (실제 표면 계산) Tension').fill('14')
  await bench.getByLabel('3D 형태 (실제 표면 계산) Damping').fill('0.5')
  await asm.getByLabel('Push 받을 곳').selectOption({ label: 'Mapper · Control' })
  await asm.getByLabel('3D 형태 (실제 표면 계산) · Energy 보낼 곳').selectOption({ label: '이완 발화 법칙(AI) · x' })
  await asm.getByRole('button', { name: '전체 작품에서 미리 돌려 보기' }).click()
  await expect(bench.getByTestId('bench-whole')).toContainText('소리 변조 지수')
  await shot('3-bench-assemble')
  await asm.getByRole('button', { name: '이렇게 붙이고 잇기' }).click()
  await expect(page.getByRole('status').filter({ hasText: '조각을 붙이고 이었어요' })).toBeVisible()
  await page.getByRole('button', { name: '라이브러리', exact: true }).click()
  // 5) A와 B의 실제 소리(Web Audio 변조 지수 · 실제 출력 세기)를 같은 길이로 잰다
  await page.getByRole('button', { name: '결과', exact: true }).click()
  const stage = page.getByRole('region', { name: '결과 전용 화면' })
  // 도구 깨우기: 같은 자리에 hover하면 마우스가 안 움직여(움직임 사건 없음) 숨은 도구가 안 나옴 — 매번 다른 자리로 실제로 움직임
  let wakeN = 0
  const wake = async () => { wakeN++; await stage.hover({ position: { x: 40 + (wakeN % 2) * 60, y: 40 + (wakeN % 3) * 30 } }) }
  await wake(); await page.getByRole('button', { name: '소리 켜기' }).click()
  const meter = page.getByTestId('audio-plug-meter')
  await expect(meter).toHaveAttribute('data-audio-state', 'sounding')
  const sample = async () => { const xs: number[] = []; for (let i = 0; i < 20; i++) { xs.push(Number(await meter.getAttribute('data-audio-index'))); await page.waitForTimeout(100) } return xs }
  const b = await sample()
  await shot('4-b-result')
  await wake() // 같은 까닭(도구 숨김) — 아래 둘째 표본 뒤와 같게
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await expect(page.locator('.react-flow__node', { hasText: '3D 형태 (실제 표면 계산) · 붙임' })).toHaveCount(1)
  await page.getByRole('button', { name: 'A 원본', exact: true }).click()
  await expect(page.locator('.react-flow__node', { hasText: '· 붙임' })).toHaveCount(0) // 원본은 그대로
  await page.getByRole('button', { name: '결과', exact: true }).click()
  const a = await sample()
  expect(a.every(Number.isFinite) && b.every(Number.isFinite)).toBe(true)
  test.info().annotations.push({ type: 'sound-index-A', description: a.join(' ') }, { type: 'sound-index-B', description: b.join(' ') })
  // 다시 이은 조각이 B의 실제 소리 원인인가 — 앱이 다시 돌려 비교한 값(같은 결과 바퀴 함수, 근사)으로 확인(짧은 소리 표본 두 개의 평균은 우연히 비슷할 수 있음)
  // 결과 화면은 가만히 있으면 도구를 숨긴다(제품 동작) — 2초 표본 동안 마우스가 안 움직여 '구조' 단추가 숨어 90초를 기다리던 것(2026-11-15 원인 확인). 사람처럼 한 번 움직여 도구를 다시 부름
  await wake()
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByRole('button', { name: 'B 실험', exact: true }).click()
  await page.getByRole('complementary', { name: '작품 구성' }).getByRole('button', { name: '3D 형태 (실제 표면 계산) · 붙임', exact: true }).click()
  const effect = page.getByLabel('Inspector').locator('p', { hasText: '빼면 소리가' })
  await expect(effect).toContainText(/조절이 (평균 ([1-9]\d*)% 달라짐|0이 됨)/)
  // 6) B를 저장 → 다시 열면 붙인 노드·연결이 있다(담은 상태는 문서 밖 — 처음부터)
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /^저장/ }).click()])
  const saved = await readFile((await download.path())!)
  expect(saved.toString()).toContain('3D 형태 (실제 표면 계산) · 붙임')
  await page.getByLabel('작품 파일 열기').setInputFiles({ name: 'pd06-b.json', mimeType: 'application/json', buffer: saved })
  const dlg = page.getByRole('alertdialog', { name: '저장하지 않은 변경' }); if (await dlg.isVisible().catch(() => false)) await dlg.getByRole('button', { name: '저장하지 않고 계속' }).click()
  await expect(page.locator('.react-flow__node', { hasText: '3D 형태 (실제 표면 계산) · 붙임' })).toHaveCount(1)
  await shot('5-reopened')
})

test('PD-07 AI가 쓴 새 소리 계산 법칙(W3 — 샘플마다 계산하는 주기 배가 혼돈 소리)이 앱의 실제 소리 스레드에서 돌고, 사람이 식 숫자 하나를 고치면 실제로 나가는 소리의 높이가 바뀌고 실행 취소로 돌아온다', async ({ page }) => {
  test.setTimeout(90_000)
  await page.goto('/?start=work1')
  await recordedAtLeast(page, 0.5)
  await page.getByLabel('작품 파일 열기').setInputFiles({ name: 'W3-ai-chaos-voice.v3.json', mimeType: 'application/json', buffer: readFileSync(new URL('../fixtures/benchmarks/W3-ai-chaos-voice.v3.json', import.meta.url)) })
  const dlg = page.getByRole('alertdialog', { name: '저장하지 않은 변경' }); if (await dlg.isVisible().catch(() => false)) await dlg.getByRole('button', { name: '저장하지 않고 계속' }).click()
  await page.getByRole('button', { name: '결과', exact: true }).click()
  const stage = page.getByRole('region', { name: '결과 전용 화면' })
  // 도구 깨우기: 같은 자리에 hover하면 마우스가 안 움직여(움직임 사건 없음) 숨은 도구가 안 나옴 — 매번 다른 자리로 실제로 움직임
  let wakeN = 0
  const wake = async () => { wakeN++; await stage.hover({ position: { x: 40 + (wakeN % 2) * 60, y: 40 + (wakeN % 3) * 30 } }) }
  await wake(); await page.getByRole('button', { name: '소리 켜기' }).click()
  await expect(canvas(page)).toHaveAttribute('data-expr-engine', 'ready') // AudioWorklet 처리기가 올라감
  await expect(canvas(page)).toHaveAttribute('data-expr-voices', /:[\d.]+:\d+\/\d+\/\d+/) // 소리 스레드가 보고함(깨진/잘린/샘플 수)
  await expect(canvas(page)).toHaveAttribute('data-expr-load', /:wasm:[\d.]+:(performance|date)/) // EXPR-WASM-01: 소리 스레드가 "우리 WebAssembly로 돌았다"고 스스로 보고(CSP가 막거나 못 올리면 closure, 해석기면 interp) — 묶인 앱(배포본 CSP)에서도 이 줄이 돈다
  const voices = page.getByRole('group', { name: '지금 나는 소리' })
  await voices.locator('span', { hasText: '주기 배가 혼돈 소리(AI)' }).getByRole('button', { name: '이것만' }).click()
  const meter = page.getByTestId('audio-plug-meter')
  await expect(meter).toHaveAttribute('data-audio-heard', /^[^,]+$/)
  // FLAKY-CAUSES-01(2026-11-11, 재서 확인): 표본 15개를 시험 쪽에서 하나씩 읽으면(기다림 80ms + 읽기 한 번씩 = 왕복 30번) 결과 화면 + 소리가 도는 동안 이 2코어 기계에서
  // 왕복 한 번이 130~240ms라(화면은 약 20fps) 높이 한 번 재는 데 4.8~8.6초, 가끔 10초를 넘었다 → 아래 poll(10초)이 **한 번도 다 재지 못하고** 시간 초과
  // (실행 취소·식·소리는 정상: 108 → 323 → 108Hz). 같은 표본(80ms 간격 15개의 가운데 값)을 페이지 안에서 한 번에 잰다(실측 약 2초) — 문턱·제한 시간은 그대로.
  const pitch = () => meter.evaluate(async (node) => { const el = node as unknown as { dataset: Record<string, string | undefined> }; const xs: number[] = []; for (let i = 0; i < 15; i++) { await new Promise((r) => setTimeout(r, 80)); xs.push(Number(el.dataset.audioZc ?? 0)) } xs.sort((a, b) => a - b); return xs[7]! })
  await expect.poll(async () => Number(await meter.getAttribute('data-audio-level'))).toBeGreaterThan(0.005)
  // PD07-POLL-BUDGET(2026-11-12 R4-0): 높이 한 번 재기(15표본의 중앙값)는 한가하면 1.2초지만 이 2코어 기계에서는 4.5~9.6초 걸린다(14회 측정 — 소리는 매번 108 → 323 → 108로 맞게 바뀜).
  // 예전 `expect.poll(pitch, { timeout: 10_000 })`는 벽시계 10초 안에 재기가 한 번밖에 못 끝나, 그 한 번이 바뀌는 순간에 걸치면 다시 잴 틈 없이 실패했다(따로 돌려 1/8).
  // 기준(1.8배 넘게 · 0.7배 밑)은 그대로 두고, 기다림만 벽시계가 아니라 "끝까지 잰 횟수"로 센다(최대 4번 — 그래도 안 바뀌면 실패, 전체 한도 90초도 그대로).
  const pitchUntil = async (ok: (hz: number) => boolean) => { let hz = Number.NaN; for (let k = 0; k < 4; k++) { hz = await pitch(); if (ok(hz)) break } return hz }
  const before = await pitch()
  // 구조에서 그 노드의 식 한 줄: 110 → 330
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByRole('complementary', { name: '작품 구성' }).getByRole('button', { name: '주기 배가 혼돈 소리(AI)', exact: true }).click()
  const code = page.getByLabel('Inspector').getByLabel('식', { exact: true })
  await expect(code).toHaveValue(/110 \* dt/)
  await code.fill((await code.inputValue()).replace('110 * dt', '330 * dt'))
  await page.getByLabel('Inspector').getByRole('button', { name: '식 적용' }).click()
  await page.getByRole('button', { name: '결과', exact: true }).click()
  const after = await pitchUntil((hz) => hz > before * 1.8)
  expect(after).toBeGreaterThan(before * 1.8)
  test.info().annotations.push({ type: 'zero-cross-Hz', description: `before ${before} → after ${after}` })
  await page.keyboard.press('Control+z')
  expect(await pitchUntil((hz) => hz < after * 0.7)).toBeLessThan(after * 0.7)
  await page.screenshot({ path: 'test-results/pd07-w3-sound.png' })
})

test('PD-08 관계 고리(W4): 구조에 값 선과 다른 "상태 관계" 점선 2줄 · 결과 바퀴가 입자 이웃 그래프로 발진기를 결합하고 발진기 위상이 입자를 끌어당김 · 선 하나를 끊으면 그 관계만 사라지고 실행 취소로 돌아옴', async ({ page }) => {
  test.setTimeout(90_000)
  await page.goto('/?start=work1')
  await recordedAtLeast(page, 0.5)
  await page.getByLabel('작품 파일 열기').setInputFiles({ name: 'W4-relation-loop.v3.json', mimeType: 'application/json', buffer: readFileSync(new URL('../fixtures/benchmarks/W4-relation-loop.v3.json', import.meta.url)) })
  const dlg = page.getByRole('alertdialog', { name: '저장하지 않은 변경' }); if (await dlg.isVisible().catch(() => false)) await dlg.getByRole('button', { name: '저장하지 않고 계속' }).click()
  await page.getByRole('button', { name: '결과', exact: true }).click()
  await expect(canvas(page)).toHaveAttribute('data-relations', /node-osc-beat<node-particles-sim:\d+\.\d\d\/\d+/)
  await expect(canvas(page)).toHaveAttribute('data-relations', /node-particles-sim<node-osc-beat:0\.0\d\d/)
  await page.screenshot({ path: 'test-results/pd08-w4-result.png' })
  await page.getByRole('button', { name: '구조', exact: true }).click()
  const state = page.locator('.react-flow__edge.edge-domain-state')
  await expect(state).toHaveCount(2)
  await page.getByRole('complementary', { name: '작품 구성' }).getByRole('button', { name: /결합 발진기/ }).click()
  await expect(page.getByLabel('Inspector')).toContainText('관계 잇기')
  await page.screenshot({ path: 'test-results/pd08-w4-structure.png' })
  // 발진기 → 입자 끌림 선만 끊기(연결 편집 · 키보드 대안의 "해제" — 같은 명령 edge.disconnect)
  await page.getByText('연결 편집 · 키보드 대안').click()
  await page.getByRole('button', { name: /— rel-steer 연결 해제$/ }).click()
  await expect(page.locator('.react-flow__node', { hasText: '결합 발진기' })).toHaveCount(1) // 노드는 그대로
  await expect(state).toHaveCount(1)
  await page.getByRole('button', { name: '결과', exact: true }).click()
  await expect(canvas(page)).not.toHaveAttribute('data-relations', /node-particles-sim<node-osc-beat/)
  await expect(canvas(page)).toHaveAttribute('data-relations', /node-osc-beat<node-particles-sim/)
  await page.keyboard.press('Control+z')
  await expect(canvas(page)).toHaveAttribute('data-relations', /node-particles-sim<node-osc-beat/)
})

test('PD-09 작품 1 → 법칙이 다른 후보(소리·3D·관계) → 버전 나란히 재기(같은 시계, 점수 없음) → 3D 후보에서 고른 것만 원래로 → 실행 취소', async ({ page }) => {
  test.setTimeout(120000) // 버전 6개를 같은 시계로 다시 돌리고 소리를 그림(무거움)
  await page.goto('/?start=work1')
  await recordedAtLeast(page, 0.5)
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByRole('button', { name: '법칙이 다른 후보 만들기' }).click()
  await expect(page.locator('.loop-toast')).toContainText('를 버전으로 만들었어요(원래 작품 그대로)')
  await page.getByRole('button', { name: '결과', exact: true }).click()
  await page.getByRole('navigation', { name: '버전 비교' }).getByRole('button', { name: '나무' }).click()
  const box = page.getByRole('region', { name: '버전 나란히 재기' })
  await box.getByRole('button', { name: '버전 나란히 재기(같은 시계로)' }).click()
  await expect(box).toContainText('처음부터 같은 시계·같은 seed로 다시 돌림')
  await expect(box.locator('thead th', { hasText: '3D: 문턱 넘을 때만 밀기' })).toBeVisible()
  await expect(box.locator('thead th', { hasText: '관계: 입자 이웃 → 발진기 결합 구조' })).toContainText('연결 1')
  await expect(box.locator('tbody tr', { hasText: '3D 표면 출렁임' }).locator('td[data-differs]').first()).toBeVisible()
  await expect(box.getByText('1위')).toHaveCount(0) // 순위·점수 없음
  // CW-602: 버전마다 어느 매체의 출력이 달라졌는지(다시 돌린 실제 출력에서) — 기준 칸에는 없음, 값은 다섯 가지 중 하나, 3D 후보는 그림 쪽을 바꿈
  const affects = box.getByTestId('compare-affects')
  await expect(affects.first()).toBeVisible()
  for (const a of await affects.all()) expect(['sound', 'picture', 'both', 'control', 'none']).toContain(await a.getAttribute('data-affects'))
  await expect(box.locator('thead th', { hasText: '3D: 문턱 넘을 때만 밀기' }).getByTestId('compare-affects')).toHaveAttribute('data-affects', /^(picture|both)$/)
  await expect(box.locator('thead th', { hasText: '원래 작품' }).getByTestId('compare-affects')).toHaveCount(0)
  await box.getByRole('button', { name: /소리 듣기: 법칙 · 놀람/ }).click()
  await expect(box.getByRole('status')).toContainText('재생 중(6초', { timeout: 30000 })
  await page.screenshot({ path: 'test-results/pd09-compare.png', fullPage: false })
  await box.getByRole('button', { name: /이 버전에서 고른 것만 원래로: 값 · 3D: 문턱|이 버전에서 고른 것만 원래로: 법칙 · 3D: 문턱/ }).click()
  const panel = page.getByRole('dialog', { name: '원래 작품으로 합치기' })
  await expect(panel).toBeVisible()
  // 필수 의존성: 새 식 노드를 빼면 "필수"로 알려 주고, 함께 고르기 한 번
  await panel.getByRole("checkbox", { name: /노드 더함 · 3D: 문턱/ }).uncheck()
  await expect(panel.getByRole('note', { name: '함께 와야 하는 것' })).toContainText('필수:')
  await panel.getByRole('button', { name: '필요한 것 함께 고르기' }).click()
  await expect(panel.getByRole('note', { name: '함께 와야 하는 것' })).toHaveCount(0)
  await panel.getByRole('button', { name: '합치면 바뀌는 결과 보기(같은 시계 3초)' }).click()
  await expect(panel.getByRole('list', { name: '합치면 바뀌는 결과' })).toContainText('3D 표면 출렁임: 바뀜')
  await panel.getByRole('button', { name: /원래 작품으로 합치기 \(\d+개\)/ }).click()
  await page.getByRole('navigation', { name: '버전 비교' }).getByRole('button', { name: '원래', exact: true }).click()
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await expect(page.locator('.react-flow__node', { hasText: '3D: 문턱 넘을 때만 밀기' })).toHaveCount(1)
  await page.getByRole('button', { name: '실행 취소', exact: true }).click()
  await expect(page.locator('.react-flow__node', { hasText: '3D: 문턱 넘을 때만 밀기' })).toHaveCount(0)
})

test('PD-09 DL-063 AI 보정안: 합치기에서 "보정안 받기" → AI(가짜 답)가 원래의 복사본에서 고친 안 → 앱이 돌려 보고 새 버전으로 남김 · 원래 작품은 그대로', async ({ page }) => {
  test.setTimeout(120000)
  await page.addInitScript(() => {
    const w = globalThis as unknown as { __asks: { instruction: string }[]; creativeConnections: unknown }
    w.__asks = []
    const no = () => Promise.reject(new Error('not in this test'))
    const answer = { summary: '문턱 법칙을 3D Push 앞에', steps: [{ add: 'expr', as: 'gate', label: 'AI 보정: 문턱', code: 'step(0.45, x) * (x - 0.45) * 4' }, { connect: { from: 'node-particles-sim.coherence', to: '$gate.in' } }, { connect: { from: '$gate.out', to: 'node-form3d.push' } }] }
    w.creativeConnections = Object.freeze({ askLocalAI: no, sendOsc: no, blenderRequest: no,
      askLocalAIPlan: (x: { instruction: string }) => { w.__asks.push(x); return Promise.resolve({ model: 'fake-test-model', content: JSON.stringify(answer) }) } })
  })
  await page.goto('/?start=work1')
  await recordedAtLeast(page, 0.5)
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByRole('button', { name: '법칙이 다른 후보 만들기' }).click()
  await page.getByRole('button', { name: '결과', exact: true }).click()
  await page.getByRole('navigation', { name: '버전 비교' }).getByRole('button', { name: '나무' }).click()
  await page.getByRole('button', { name: /원래 작품으로 합치기: 법칙 · 3D: 문턱/ }).click()
  const panel = page.getByRole('dialog', { name: '원래 작품으로 합치기' })
  await panel.getByRole('button', { name: '로컬 AI에게 보정안 받기(새 버전으로)' }).click()
  await expect(panel.getByRole('status')).toContainText('새 버전으로 남겼어요(원래 그대로)', { timeout: 60000 })
  const asks = await page.evaluate(() => (globalThis as unknown as { __asks: { instruction: string }[] }).__asks)
  expect(asks[0]!.instruction).toMatch(/In the ORIGINAL work, bring in what the person picked from version "법칙 · 3D: 문턱/)
  await page.getByRole('button', { name: '합치기 닫기' }).click()
  await page.getByRole('navigation', { name: '버전 비교' }).getByRole('button', { name: '나무' }).click()
  await expect(page.getByRole('region', { name: '버전 나무' })).toContainText('AI 보정안 · 법칙 · 3D: 문턱')
  // 원래 작품에는 AI 노드가 없음
  await page.getByRole('navigation', { name: '버전 비교' }).getByRole('button', { name: '원래', exact: true }).click()
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await expect(page.locator('.react-flow__node', { hasText: 'AI 보정: 문턱' })).toHaveCount(0)
})
