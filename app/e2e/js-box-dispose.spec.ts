/**
 * JS-BOX-DISPOSE-01 (R4 Codex 4차 남은 것 "멈춘 뒤 상자 스레드가 실제로 끝났는지 보는 시험 없음 — Worker 종료는 jsdom에 없음").
 * 등급: e2e(진짜 Chromium의 진짜 Worker 스레드 · 실제 뜯기·조각 작업대 단추 · 사용자 PC 아님).
 * 무엇을 보나: 자유 코드 다시 계산(recomputeJs)이 (a) 새 "돌려 보기"에 밀려나거나 (b) 작업대를 닫아 도중에 멈출 때,
 *  그 실행이 띄운 상자 스레드(이름 cw-js-box-render)가
 *   1) 앱이 terminate()를 불렀고(감싼 Worker로 앎) 그 뒤로 앱이 말을 하나도 보내지 않으며,
 *   2) 브라우저에서 실제로 끝났다(Playwright의 Worker 'close' — 스레드 대상이 사라졌다는 브라우저 신호, 앱이 꾸밀 수 없음),
 *   3) 끝까지 돈 같은 실행보다 답을 적게 받았다(도중에 끊김 — 다 끝난 뒤에 치운 것이 아님),
 *   4) 한참 기다려도 받은 답 수가 늘지 않는다(멈춘 뒤 계산이 이어지지 않음).
 *  화면의 상자(cw-js-box)는 그대로 살아 있어야 한다(작품 계산은 영향 없음).
 * 감싼 Worker는 시험이 넣은 관찰용(원래 Worker를 그대로 부르고 세기만 함) — 앱 코드는 바꾸지 않는다.
 */
import { expect, type Page, type Worker as PwWorker } from '@playwright/test'
import { test } from './fixtures.ts'
import { recordedAtLeast } from './wait.ts'
import { executeTransaction, type Op } from '../src/model/commands.ts'
import { serializeProject } from '../src/model/format.ts'
import type { Project } from '../src/model/types.ts'
import { firstArtworkProject } from '../src/loop/artwork.ts'
import { FORM_NODE_TEMPLATE_ID as FORM } from '../src/loop/form3d.ts'
import { jsBoxNode } from '../src/loop/js-box.ts'

const JS = 'node-js-d', JS_LABEL = '자유 코드(JS · 격리 상자)'
// 한 걸음에 조금 시간이 드는 글(걸음 상한 20ms보다 한참 아래) — 다시 계산이 몇 바퀴에 걸쳐 돌아 "도중"이 생기게
const SRC = 'function step(x, t, dt) { let s = 0; for (let i = 0; i < 800; i++) s += Math.sin(i * x + t); return 0.5 + s * 1e-6 }'
const apply = (p: Project, ops: Op[]) => { const r = executeTransaction({ document: p, revision: 0 }, { id: 'x', label: 'x', origin: 'user', ops }); if (!r.ok) throw new Error(r.error.message); return r.state.document }
const fixture = () => Buffer.from(serializeProject(apply(firstArtworkProject(), [
  { type: 'node.add', args: { node: jsBoxNode(JS, SRC), position: { x: 0, y: 700 } } },
  { type: 'edge.connect', args: { edge: { id: 'e-m-js', source: { nodeId: 'node-mapper', portId: 'out' }, target: { nodeId: JS, portId: 'in' } } } },
  { type: 'edge.connect', args: { edge: { id: 'e-js-push', source: { nodeId: JS, portId: 'out' }, target: { nodeId: FORM, portId: 'push' } }, replace: true } },
])))

interface Rec { name: string; msgs: number; msgsAfter: number; posts: number; postsAfter: number; terminated: boolean }
/** 페이지가 만드는 Worker를 감싸 센다(원래 동작 그대로 — 원래 Worker를 만들고 그 메서드를 불러 줄 뿐) */
const watchWorkers = () => {
  type W = { addEventListener(t: string, f: () => void): void; postMessage(...a: unknown[]): void; terminate(): void }
  const g = globalThis as unknown as { Worker: new (url: unknown, opts?: { name?: string }) => W; __cwWorkers: Rec[] }
  const Orig = g.Worker, log: Rec[] = []
  g.__cwWorkers = log
  g.Worker = function Watched(url: unknown, opts?: { name?: string }) {
    const w = new Orig(url, opts)
    const rec: Rec = { name: opts?.name ?? '', msgs: 0, msgsAfter: 0, posts: 0, postsAfter: 0, terminated: false }; log.push(rec)
    w.addEventListener('message', () => { rec.msgs++; if (rec.terminated) rec.msgsAfter++ })
    const post = w.postMessage.bind(w), end = w.terminate.bind(w)
    w.postMessage = (...a: unknown[]) => { rec.posts++; if (rec.terminated) rec.postsAfter++; post(...a) }
    w.terminate = () => { rec.terminated = true; end() }
    return w
  } as unknown as typeof g.Worker
}
const recs = (page: Page) => page.evaluate(() => (globalThis as unknown as { __cwWorkers: Rec[] }).__cwWorkers.map((r) => ({ ...r })))
const renders = async (page: Page) => (await recs(page)).filter((r) => r.name === 'cw-js-box-render')

async function tear(page: Page) {
  await page.getByRole('button', { name: '결과', exact: true }).click()
  const c = page.getByTestId('clean-result-canvas'), box = (await c.boundingBox())!, panel = page.getByRole('complementary', { name: '고른 물체' })
  for (const [dx, dy] of [[0, 0], [8, 6], [-9, 7], [6, -10], [-12, -6]]) {
    await page.mouse.click(box.x + box.width / 2 + dx, box.y + box.height * 0.52 + dy)
    if (await panel.isVisible() && /3D 형태의 한 자리/.test(await panel.innerText())) break
  }
  await expect(panel).toContainText('3D 형태의 한 자리')
  await panel.getByText('어디서 자를까 · 상태 담기').click()
  await expect(panel.locator('details.object-cut').getByRole('checkbox', { name: JS_LABEL, exact: true })).toBeChecked()
  await panel.getByRole('button', { name: /^뜯기/ }).click()
  await expect(page.getByRole('status').filter({ hasText: '뜯었어요' })).toHaveCount(1)
}
async function openBench(page: Page) {
  await page.getByRole('button', { name: '라이브러리', exact: true }).click()
  await page.getByRole('complementary', { name: '라이브러리' }).locator('.library-item').first().click({ button: 'right' })
  await page.getByRole('menuitem', { name: /조각 펼쳐서 고치기/ }).click()
  const bench = page.getByTestId('fragment-bench')
  await expect(bench.getByTestId('bench-js-node')).toHaveAttribute('data-js-approved', 'true')
  return bench
}
/** n번째 다시 계산 상자가 생겨 답을 몇 개(올리기 답 + 걸음 답) 받을 때까지 — "도중"인지 확인하려고 */
const runningRender = (page: Page, n: number) => expect.poll(async () => (await renders(page))[n]?.msgs ?? 0, { timeout: 30_000, intervals: [5] }).toBeGreaterThanOrEqual(3)

test('JS-BOX-DISPOSE-01(화면): 다시 계산이 새 실행에 밀리거나 작업대를 닫아 도중에 멈추면 그 상자 스레드가 브라우저에서 실제로 끝나고 더 계산하지 않는다', async ({ page }) => {
  test.setTimeout(240_000)
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message))
  await page.addInitScript(watchWorkers)
  // 브라우저 쪽 신호: 스레드가 생기고 끝남(Playwright Worker 'close'). 이름은 생길 때 스레드 안에서 읽는다
  const pw: { w: PwWorker; name: string | null; closed: boolean }[] = []
  page.on('worker', (w) => { const e = { w, name: null as string | null, closed: false }; pw.push(e); w.on('close', () => { e.closed = true }); w.evaluate(() => (globalThis as unknown as { name: string }).name).then((n) => { e.name = n }, () => {}) })

  await page.goto('/?start=work1')
  await recordedAtLeast(page, 0.5)
  await page.getByLabel('작품 파일 열기').setInputFiles({ name: 'js-dispose.v3.json', mimeType: 'application/json', buffer: fixture() })
  const dlg = page.getByRole('alertdialog', { name: '저장하지 않은 변경' }); if (await dlg.isVisible().catch(() => false)) await dlg.getByRole('button', { name: '저장하지 않고 계속' }).click()
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByRole('complementary', { name: '작품 구성' }).getByRole('button', { name: JS_LABEL, exact: true }).click()
  const inspectorBox = page.getByLabel('Inspector').getByTestId('js-box')
  await inspectorBox.getByTestId('js-box-approve').click(); await expect(inspectorBox).toHaveAttribute('data-js-approved', 'true')
  await page.getByRole('button', { name: '결과', exact: true }).click(); await recordedAtLeast(page, 12)
  await tear(page)
  expect(await renders(page)).toHaveLength(0) // 뜯기까지는 다시 계산 상자가 없음

  // (a) 밀려남: 돌려 보기 → 도는 중에 다시 돌려 보기
  let bench = await openBench(page)
  const status = bench.getByTestId('bench-js-recompute')
  await bench.getByRole('button', { name: /^돌려 보기/ }).click()
  await runningRender(page, 0)
  await expect(status).toHaveAttribute('data-state', 'busy')
  await bench.getByRole('button', { name: /^돌려 보기/ }).click()
  await runningRender(page, 1)
  // (b) 닫음: 둘째 실행이 도는 중에 작업대 닫기
  await expect(status).toHaveAttribute('data-state', 'busy')
  await bench.getByRole('button', { name: '작업대 닫기' }).click()
  await expect(page.getByTestId('fragment-bench')).toHaveCount(0)
  // 기준: 같은 조각을 끝까지 돌린 실행(셋째) — 끝까지 돌면 받는 답 수
  await page.getByRole('complementary', { name: '라이브러리' }).getByRole('button', { name: '라이브러리 닫기' }).click()
  bench = await openBench(page)
  await bench.getByRole('button', { name: /^돌려 보기/ }).click()
  await expect(bench.getByTestId('bench-js-recompute')).toHaveAttribute('data-state', 'done', { timeout: 90_000 })
  const laps = Number(await bench.getByTestId('bench-js-series').first().getAttribute('data-laps'))
  expect(laps).toBeGreaterThan(30)

  const r = await renders(page)
  expect(r, JSON.stringify(r)).toHaveLength(3)
  const [superseded, closed, full] = r as [Rec, Rec, Rec]
  test.info().annotations.push({ type: 'counts', description: JSON.stringify(r) })
  console.log('JS-BOX-DISPOSE counts', JSON.stringify(r))
  for (const x of r) { expect(x.terminated, JSON.stringify(x)).toBe(true); expect(x.postsAfter, JSON.stringify(x)).toBe(0); expect(x.msgsAfter).toBe(0) } // 끝난 실행(셋째 포함)은 앱이 스레드를 끝내고 그 뒤로 말을 보내지 않음
  // 도중에 끊긴 것: 끝까지 돈 실행보다 답을 적게 받음(다 끝난 뒤에 치운 게 아님)
  expect(superseded.msgs, JSON.stringify(r)).toBeLessThan(full.msgs)
  expect(closed.msgs, JSON.stringify(r)).toBeLessThan(full.msgs)
  // 브라우저에서 실제로 끝났나: 다시 계산 스레드 셋 모두 'close' · 화면의 상자(cw-js-box)는 살아 있음
  await expect.poll(() => pw.filter((e) => e.name === 'cw-js-box-render').map((e) => e.closed), { timeout: 10_000 }).toEqual([true, true, true])
  expect(pw.filter((e) => e.name === 'cw-js-box').map((e) => e.closed)).toEqual([false])
  // 멈춘 뒤 계산이 이어지지 않음: 한참 뒤에도 받은 답 수·보낸 말 수 그대로(벽시계 3초 — 상자 기다림 상한 1.5초의 두 배)
  const before = JSON.stringify(await renders(page))
  await page.waitForTimeout(3000)
  expect(JSON.stringify(await renders(page))).toBe(before)
  // 결과는 마지막 실행 것(끝까지 돈 셋째) — 화면 상자는 계속 돎
  await bench.getByRole('button', { name: '작업대 닫기' }).click()
  await page.getByRole('complementary', { name: '라이브러리' }).getByRole('button', { name: '라이브러리 닫기' }).click()
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByRole('complementary', { name: '작품 구성' }).getByRole('button', { name: JS_LABEL, exact: true }).click()
  await expect(inspectorBox).toHaveAttribute('data-js-approved', 'true'); await expect(inspectorBox).toHaveAttribute('data-js-status', 'running'); await expect(inspectorBox).not.toHaveAttribute('data-js-value', '0', { timeout: 20_000 })
  expect(errors).toEqual([])
})
