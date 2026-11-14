/**
 * JS-BOX-REPLAY-01 화면 검증 (사용자 2026-11-13 20:13 "자유 JS '다시 돌려 견주기'를 실제 화면에서 눌러 검증").
 * 등급: e2e(진짜 Chromium의 실제 결과 바퀴 · 진짜 Worker 안의 QuickJS · 실제 뜯기·조각 작업대 단추 · 사용자 PC 아님).
 * 수용 조건 두 가지를 따로 본다:
 *  (A) 기록 재현 — 구현됨: 뜯을 때 그 바퀴에 실제로 나간 값을 기록해 두고 다시 돌릴 때 그 값을 넣는다(코드를 다시 실행하지 않음). 이 시험이 본다.
 *  (B) 고친 코드로 다시 계산 — JS-BOX-REPLAY-02(2026-11-14): 작업대에서 글을 고치고 읽고 승인하면 상자에서 같은 입력·같은 시간으로 다시 계산해 기록과 견준다. 승인 안 한 글은 0.
 * 흐름: 안 본 글(작품에는 0) → 뜯기 → 작업대의 "원래와 같은가"(기록이 모두 0) → 읽고 승인 → 다시 뜯기(기록에 값) → 돌려 보기 두 번 같음 →
 * 저장했다 다시 열기(승인은 파일에 없음 · 기록은 그대로 재현) → 글을 고치면 옛 조각은 옛 기록 그대로 · 새로 뜯으면 고친 글의 기록.
 * 난수를 쓰는 글이라 다시 실행하면 값이 달라진다 → EXACT 재현은 기록을 썼다는 증거다.
 */
import { expect, type Page } from '@playwright/test'
import { test } from './fixtures.ts'
import { recordedAtLeast } from './wait.ts'
import { savedProjectBytes } from './save.ts'
import { executeTransaction, type Op } from '../src/model/commands.ts'
import { serializeProject } from '../src/model/format.ts'
import type { Project } from '../src/model/types.ts'
import { firstArtworkProject } from '../src/loop/artwork.ts'
import { FORM_NODE_TEMPLATE_ID as FORM } from '../src/loop/form3d.ts'
import { jsBoxNode } from '../src/loop/js-box.ts'

const JS = 'node-js-r', JS_LABEL = '자유 코드(JS · 격리 상자)'
const SRC_A = 'function step(x, t, dt) { return 0.35 + 0.25 * Math.random() }' // 다시 실행하면 값이 달라지는 글
const SRC_B = 'function step(x, t, dt) { return 0.8 }'
const SRC_C = 'function step(x, t, dt) { return 0.55 }' // 작업대에서 고칠 글
const apply = (p: Project, ops: Op[]) => { const r = executeTransaction({ document: p, revision: 0 }, { id: 'x', label: 'x', origin: 'user', ops }); if (!r.ok) throw new Error(r.error.message); return r.state.document }
/** 바람 → Mapper → [자유 코드] → 3D 형태의 push (단위 시험 js-box-replay.test.ts와 같은 작품) */
const fixture = () => Buffer.from(serializeProject(apply(firstArtworkProject(), [
  { type: 'node.add', args: { node: jsBoxNode(JS, SRC_A), position: { x: 0, y: 700 } } },
  { type: 'edge.connect', args: { edge: { id: 'e-m-js', source: { nodeId: 'node-mapper', portId: 'out' }, target: { nodeId: JS, portId: 'in' } } } },
  { type: 'edge.connect', args: { edge: { id: 'e-js-push', source: { nodeId: JS, portId: 'out' }, target: { nodeId: FORM, portId: 'push' } }, replace: true } },
])))

const jsBox = (page: Page) => page.getByLabel('Inspector').getByTestId('js-box')
async function selectJs(page: Page) {
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByRole('complementary', { name: '작품 구성' }).getByRole('button', { name: JS_LABEL, exact: true }).click()
}
/** 3D 표면을 뜯는다(원인 전부 — 입자·발진기·Mapper·바람·자유 코드가 조각 안) */
async function tear(page: Page) {
  await page.getByRole('button', { name: '결과', exact: true }).click()
  const c = page.getByTestId('clean-result-canvas'), box = (await c.boundingBox())!, panel = page.getByRole('complementary', { name: '고른 물체' })
  for (const [dx, dy] of [[0, 0], [8, 6], [-9, 7], [6, -10], [-12, -6]]) {
    await page.mouse.click(box.x + box.width / 2 + dx, box.y + box.height * 0.52 + dy)
    if (await panel.isVisible() && /3D 형태의 한 자리/.test(await panel.innerText())) break
  }
  await expect(panel).toContainText('3D 형태의 한 자리')
  await panel.getByText('어디서 자를까 · 상태 담기').click()
  const cut = panel.locator('details.object-cut')
  // 아무것도 자르지 않는다: 형태가 받는 입자 장(image 입력)을 자르면 그 입력은 담을 수 없어 재현이 EXACT가 못 되기 때문(자유 코드와 무관한 한계) — 원인 전부를 조각 안에 둠
  await expect(cut.getByRole('checkbox', { name: JS_LABEL, exact: true })).toBeChecked() // 자유 코드는 조각 안에
  const before = await page.getByRole('status').filter({ hasText: '뜯었어요' }).count()
  await panel.getByRole('button', { name: /^뜯기/ }).click()
  await expect(page.getByRole('status').filter({ hasText: '뜯었어요' })).toHaveCount(before + 1)
}
/** 작업대의 "자유 코드로 다시 계산" 결과(JS-BOX-REPLAY-02): 끝날 때까지 기다려 숫자를 읽는다 */
async function recomputeOf(page: Page) {
  const bench = page.getByTestId('fragment-bench'), box = bench.getByTestId('bench-js-recompute')
  await expect(box).toHaveAttribute('data-state', 'done', { timeout: 60_000 })
  const row = box.getByTestId('bench-js-series').first()
  const laps = Number(await row.getAttribute('data-laps')), same = Number(await row.getAttribute('data-same')), max = Number(await row.getAttribute('data-max'))
  const outs = box.getByTestId('bench-js-output'), diffs: number[] = []
  for (let i = 0, n = await outs.count(); i < n; i++) diffs.push(Number(await outs.nth(i).getAttribute('data-diff')))
  return { laps, same, max, diffs, blocked: await box.getByTestId('bench-js-blocked').isVisible(), text: await box.innerText() }
}
/** 라이브러리 n번째 조각의 작업대에서 "돌려 보기"를 눌러 "원래와 같은가" 글을 읽는다 */
async function replayText(page: Page, nth: number) {
  await page.getByRole('button', { name: '라이브러리', exact: true }).click()
  const drawer = page.getByRole('complementary', { name: '라이브러리' })
  await drawer.locator('.library-item').nth(nth).click({ button: 'right' })
  await page.getByRole('menuitem', { name: /조각 펼쳐서 고치기/ }).click()
  const bench = page.getByTestId('fragment-bench')
  await expect(bench.getByTestId('bench-js-node')).toBeVisible()
  await bench.getByRole('button', { name: /^돌려 보기/ }).click()
  await expect(bench.getByTestId('bench-js-note')).toContainText('자유 코드로 다시 계산')
  const fid = bench.getByTestId('bench-fidelity'); await expect(fid).toBeVisible()
  const items = fid.locator('li[data-key]'), grades: string[] = []
  for (let i = 0, n = await items.count(); i < n; i++) grades.push((await items.nth(i).getAttribute('data-worst')) ?? '')
  const text = await fid.innerText()
  const re = await recomputeOf(page)
  await bench.getByRole('button', { name: '작업대 닫기' }).click()
  await drawer.getByRole('button', { name: '라이브러리 닫기' }).click()
  return { grades, text, re }
}
const nonzeroOf = (text: string) => Number(text.match(/기록 (\d+)바퀴 중 0이 아닌 값 (\d+)개/)?.[2] ?? NaN)

test('JS-BOX-REPLAY-01(화면): 안 본 글은 기록이 0 → 승인 뒤 다시 뜯으면 값이 담기고 EXACT 재현(난수 글이어도) → 두 번 돌려도 같음 → 저장·다시 열기 → 글을 고치면 옛 조각은 옛 기록 · 새로 뜯어야 고친 글의 기록', async ({ page }) => {
  test.setTimeout(480_000) // 다시 계산(상자 왕복)이 조각마다 더해짐
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/?start=work1')
  await recordedAtLeast(page, 0.5)
  await page.getByLabel('작품 파일 열기').setInputFiles({ name: 'js-replay.v3.json', mimeType: 'application/json', buffer: fixture() })
  const dlg = page.getByRole('alertdialog', { name: '저장하지 않은 변경' }); if (await dlg.isVisible().catch(() => false)) await dlg.getByRole('button', { name: '저장하지 않고 계속' }).click()
  // 1) 안 본 글: 상자 안에서는 값이 나오지만(raw) 작품에는 0
  await selectJs(page)
  await expect(jsBox(page)).toHaveAttribute('data-js-approved', 'false')
  await expect(jsBox(page)).not.toHaveAttribute('data-js-raw', '0', { timeout: 20_000 }); await expect(jsBox(page)).toHaveAttribute('data-js-value', '0')
  await page.getByRole('button', { name: '결과', exact: true }).click(); await recordedAtLeast(page, 5)
  await tear(page)
  const unreviewed = await replayText(page, 0)
  expect(unreviewed.grades.length).toBeGreaterThan(0); expect(unreviewed.grades.every((g) => g === 'EXACT'), unreviewed.text).toBe(true) // 0을 기록했고 0으로 돌려 같음
  expect(unreviewed.text).toContain('자유 코드는 다시 실행하지 않고'); expect(nonzeroOf(unreviewed.text), unreviewed.text).toBe(0); expect(unreviewed.text).toContain('안 본 글이라 모두 0')
  // 다시 계산(JS-BOX-REPLAY-02)도 승인 규칙 그대로: 안 본 글은 상자가 막아 0 — 그렇다고 말함
  expect(unreviewed.re.blocked).toBe(true); expect(unreviewed.re.laps).toBeGreaterThan(30); expect(unreviewed.re.same).toBe(unreviewed.re.laps); expect(unreviewed.re.max).toBe(0)
  // 2) 읽고 승인 → 값이 작품으로 → 다시 뜯기(이번엔 기록에 값)
  await selectJs(page); await jsBox(page).getByTestId('js-box-approve').click()
  await expect(jsBox(page)).toHaveAttribute('data-js-approved', 'true'); await expect(jsBox(page)).not.toHaveAttribute('data-js-value', '0', { timeout: 20_000 })
  await page.getByRole('button', { name: '결과', exact: true }).click(); await recordedAtLeast(page, 12)
  await tear(page)
  const texts: string[] = []
  for (let n = 0; n < 2; n++) { // 라이브러리 두 조각 중 어느 것이 새것인지는 글로 구분(0뿐 = 안 본 때, 값 있음 = 승인 뒤)
    const r = await replayText(page, n); texts.push(r.text); expect(r.grades.every((g) => g === 'EXACT'), r.text).toBe(true)
  }
  const approvedIdx = texts.findIndex((t) => nonzeroOf(t) > 0), zeroIdx = texts.findIndex((t) => nonzeroOf(t) === 0)
  expect(approvedIdx, texts.join('\n---\n')).toBeGreaterThanOrEqual(0); expect(zeroIdx).toBeGreaterThanOrEqual(0); expect(approvedIdx).not.toBe(zeroIdx)
  // 3) 재현: 같은 조각을 다시 돌려도 글이 똑같다(난수를 쓰는 글인데 — 다시 실행하지 않는다는 증거)
  const again = await replayText(page, approvedIdx)
  expect(again.text).toBe(texts[approvedIdx]); expect(again.grades.every((g) => g === 'EXACT')).toBe(true)
  // 3b) 다시 계산(JS-BOX-REPLAY-02): 승인된 글은 상자에서 **진짜로 다시 실행**된다 — 난수를 쓰는 글이라 기록과 값이 다르고(기록 재현은 위에서 EXACT 그대로), 값은 그 글의 범위(0.35~0.6) 안
  expect(again.re.blocked).toBe(false); expect(again.re.same).toBeLessThan(again.re.laps / 2); expect(again.re.max).toBeGreaterThan(0); expect(again.re.max).toBeLessThan(0.61)
  // 3c) 작업대에서 글을 고침 → 안 본 글이라 0 → 읽고 승인 → 같은 입력·같은 시간으로 다시 계산: 고친 글의 값(0.55) · 조각 출력이 원래와 달라짐 · 두 번 돌려도 같음 · 기록 재현은 그대로
  {
    await page.getByRole('button', { name: '라이브러리', exact: true }).click()
    const drawer = page.getByRole('complementary', { name: '라이브러리' })
    await drawer.locator('.library-item').nth(approvedIdx).click({ button: 'right' }); await page.getByRole('menuitem', { name: /조각 펼쳐서 고치기/ }).click()
    const bench = page.getByTestId('fragment-bench'), node = bench.getByTestId('bench-js-node')
    await expect(node).toHaveAttribute('data-js-approved', 'true') // 뜯을 때의 글은 이미 읽은 글
    await node.getByRole('textbox').fill(SRC_C)
    await expect(node).toHaveAttribute('data-js-approved', 'false'); await expect(node).toHaveAttribute('data-js-edited', 'true')
    await bench.getByRole('button', { name: /^돌려 보기 · 고친 것 1개/ }).click()
    const blocked = await recomputeOf(page)
    expect(blocked.blocked).toBe(true); expect(blocked.text).toContain('안 본 글이라 값이 0')
    await node.getByTestId('bench-js-approve').click(); await expect(node).toHaveAttribute('data-js-approved', 'true')
    await bench.getByRole('button', { name: /^돌려 보기/ }).click()
    await expect(bench.getByTestId('bench-js-blocked')).toHaveCount(0, { timeout: 60_000 })
    const fixed = await recomputeOf(page)
    expect(fixed.blocked).toBe(false); expect(fixed.text).toContain('다시 계산한 값 범위 0~0.550') // 첫 바퀴만 0(앞 바퀴 입력이 기록에 없음), 그 뒤는 고친 글의 0.55
    expect(fixed.max).toBeGreaterThan(0); expect(fixed.diffs.some((d) => d > 1e-6), '고친 글이 조각 출력에 닿아야 함').toBe(true)
    await bench.getByRole('button', { name: /^돌려 보기/ }).click()
    await expect.poll(async () => (await recomputeOf(page)).text, { timeout: 60_000 }).toBe(fixed.text) // 같은 입력·같은 시간 조건 → 같은 결과
    const items = bench.getByTestId('bench-fidelity').locator('li[data-key]')
    for (let i = 0, n = await items.count(); i < n; i++) expect(await items.nth(i).getAttribute('data-worst')).toBe('EXACT') // 기록 재현은 고친 글과 무관하게 그대로
    await bench.getByRole('button', { name: '작업대 닫기' }).click(); await drawer.getByRole('button', { name: '라이브러리 닫기' }).click()
  }
  // 4) 저장 → 다시 열기: 승인은 파일에 없다(다시 0) · 기록한 조각은 그대로 재현
  await page.getByRole('button', { name: '구조', exact: true }).click()
  const bytes = await savedProjectBytes(page); expect(bytes.toString('utf8')).toContain(SRC_A.slice(0, 30))
  // 같은 앱 안에서 다시 열면 읽어 둔 같은 글은 그대로 승인 상태(앱 세션 동안 유지 — 기존 약속). "새로 연 앱"은 페이지를 새로 불러서 본다.
  await page.goto('/?start=work1'); await recordedAtLeast(page, 0.5)
  await page.getByLabel('작품 파일 열기').setInputFiles({ name: 'js-replay-saved.json', mimeType: 'application/json', buffer: bytes })
  const dlg2 = page.getByRole('alertdialog', { name: '저장하지 않은 변경' }); if (await dlg2.isVisible().catch(() => false)) await dlg2.getByRole('button', { name: '저장하지 않고 계속' }).click()
  await selectJs(page)
  await expect(jsBox(page)).toHaveAttribute('data-js-approved', 'false'); await expect(jsBox(page)).toHaveAttribute('data-js-value', '0') // 승인은 파일에 없고 새로 연 앱에서는 다시 물음
  await page.getByRole('button', { name: '결과', exact: true }).click(); await recordedAtLeast(page, 2)
  const reopened = await replayText(page, approvedIdx)
  expect(reopened.grades.every((g) => g === 'EXACT')).toBe(true); expect(nonzeroOf(reopened.text)).toBe(nonzeroOf(texts[approvedIdx]!))
  // 5) 글을 고침(직접 적용 = 승인) → 옛 조각은 옛 기록 그대로 · 새로 뜯으면 고친 글의 기록 · "고친 글로 다시 계산"은 없다고 말함
  await selectJs(page)
  await page.getByLabel('Inspector').getByRole('textbox', { name: '자유 코드' }).fill(SRC_B)
  await page.getByLabel('Inspector').getByRole('button', { name: '코드 적용' }).click()
  await expect(jsBox(page)).toHaveAttribute('data-js-approved', 'true'); await expect(jsBox(page)).toHaveAttribute('data-js-value', '0.8', { timeout: 20_000 })
  await page.getByRole('button', { name: '결과', exact: true }).click(); await recordedAtLeast(page, 8)
  await tear(page)
  // 라이브러리 세 조각: 안 본 때(기록 0뿐) 1개 · 승인한 뒤 2개(옛 글 · 고친 글) — 모두 자기 기록으로 EXACT 재현, 어느 것도 다시 실행하지 않음
  const three: string[] = []
  for (let n = 0; n < 3; n++) { const r = await replayText(page, n); three.push(r.text); expect(r.grades.every((g) => g === 'EXACT'), r.text).toBe(true); expect(r.text).toContain('자유 코드는 다시 실행하지 않고') }
  expect(three.filter((t) => nonzeroOf(t) === 0)).toHaveLength(1); expect(three.filter((t) => nonzeroOf(t) > 0)).toHaveLength(2)
  expect(errors).toEqual([])
})
