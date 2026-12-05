/**
 * D9-1 화면(등급 e2e-fake: 진짜 Chromium · 가짜 데스크톱 다리 — 진짜 Max 아님): Max 실제 구조 칸에서 물체 줄 글 → Max에 짓기 → 다리가 받은 목록 · Ctrl+Z 한 번 = 그 이름 물체만 지우기.
 */
import { expect, test } from './fixtures.ts'

test('D9-1: Max 칸에서 물체 짓기 → 실행 취소 한 번이면 그것만 지움', async ({ page }) => {
  await page.addInitScript(() => {
    const w = globalThis as unknown as { __cb: Record<string, (x: unknown) => void>; __calls: unknown[]; creativeConnections: unknown }
    w.__cb = {}; w.__calls = []
    const no = () => Promise.reject(new Error('not in this test'))
    const on = (k: string) => (cb: (x: unknown) => void) => { w.__cb[k] = cb; return () => undefined }
    w.creativeConnections = Object.freeze({
      askLocalAI: no, sendOsc: no, blenderRequest: no,
      startMax: () => Promise.resolve({ status: 'listening', port: 7424 }), stopMax: () => Promise.resolve({ status: 'stopped' }),
      onMaxStructure: on('ms'), onMaxValues: on('mv'), onMaxState: on('mst'), maxSet: () => Promise.resolve({ status: 'sent' }),
      mcpBuildAI: (x: unknown) => { w.__calls.push(['build', x]); return Promise.resolve({ status: 'applied', detail: 'built' }) },
      mcpUndoAI: (x: unknown) => { w.__calls.push(['undo', x]); return Promise.resolve({ status: 'applied', detail: 'removed' }) },
    })
  })
  await page.goto('/?start=sim')
  await page.waitForFunction(() => typeof (globalThis as unknown as { __cb: Record<string, unknown> }).__cb.ms === 'function')
  const send = (k: string, x: unknown) => page.evaluate(([k, x]) => (globalThis as unknown as { __cb: Record<string, (x: unknown) => void> }).__cb[k as string]!(x), [k, x] as const)
  await send('mst', 'connected')
  await send('ms', { v: 1, root: '/max', ops: [{ path: '/max/freq', name: 'flonum', type: 'flonum', family: 'BOX', x: 0, y: 0, inputs: [], refs: [], pars: [{ name: 'value', label: '값', value: 220, mode: 'constant' }] }] })
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByRole('button', { name: /Max 실제 구조|세부 수정/ }).filter({ hasText: 'Max' }).first().click()
  const maker = page.getByTestId('max-box-maker')
  await maker.locator('summary').click()
  await maker.getByLabel('받을 앱 신호').selectOption('sound')
  await maker.getByLabel('Max 물체(한 줄에 하나)').fill('cycle~ 220\n*~ 0.2')
  await maker.getByRole('button', { name: 'Max에 짓기(실행 취소 한 번)' }).click()
  await expect(maker.getByRole('status')).toContainText('지었어요')
  await maker.screenshot({ path: 'test-results/d9-max-box.png' })
  const calls = () => page.evaluate(() => (globalThis as unknown as { __calls: [string, { tag: string; varnames?: string[]; spec?: { objects: { type: string }[] } }][] }).__calls)
  const c1 = await calls()
  expect(c1).toHaveLength(1); expect(c1[0]![1].spec!.objects.map((o) => o.type)).toEqual(['cycle~', '*~'])
  await page.locator('body').click({ position: { x: 5, y: 5 } })
  await page.keyboard.press('Control+z')
  await expect.poll(async () => (await calls()).length).toBe(2)
  const c2 = await calls()
  expect(c2[1]![0]).toBe('undo'); expect(c2[1]![1].varnames).toEqual([`ai_${c1[0]![1].tag}_rx`, `ai_${c1[0]![1].tag}_route`, `ai_${c1[0]![1].tag}_b1`, `ai_${c1[0]![1].tag}_b2`])
  // D9-2: 바깥 창에서 사람이 물체를 더하고, 우리 ai_ 물체도 구조에 보임 → 관측 묶음에는 사람 것만
  const box = (path: string, value = 220) => ({ path, name: path.split('/').at(-1), type: 'flonum', family: 'BOX', x: 0, y: 0, inputs: [], refs: [], pars: [{ name: 'value', label: '값', value, mode: 'constant' }] })
  await send('ms', { v: 1, root: '/max', ops: [box('/max/freq'), box('/max/human_gain'), box(`/max/ai_${c1[0]![1].tag}_b1`)] })
  const seen = page.getByTestId('ext-observed-max')
  await expect(seen).toBeVisible()
  await seen.locator('summary').click()
  await expect(seen).toContainText('human_gain'); await expect(seen).not.toContainText(`ai_${c1[0]![1].tag}`)
  await seen.screenshot({ path: 'test-results/d9-observed.png' })
})

