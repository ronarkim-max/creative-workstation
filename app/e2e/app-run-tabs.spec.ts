/**
 * APP-RUN-01(사용자 2026-11-16 07:41): "앱은 백그라운드에서 실행·연결을 유지해. 평소에는 결과만 보여주고, 해당 요소에서 '세부 수정'을 눌렀을 때만
 * 관련 편집 탭을 열어. 탭을 닫아도 실행과 연결은 유지해."
 * 등급: e2e-fake(가짜 데스크톱 다리 — 진짜 Max·TD·Blender를 최소화로 켜 두는 것은 실기기, USER_ACTION_QUEUE).
 */
import { expect, test } from './fixtures.ts'

test('APP-RUN-01 가짜 데스크톱: Max가 이어져도 편집 탭은 없음 → 세부 수정으로 열고 값이 흐름 → 닫아도 연결·값 흐름 유지 · 실행·연결 함수는 안 불림', async ({ page }) => {
  await page.addInitScript(() => {
    const w = globalThis as unknown as { __cb: Record<string, (x: unknown) => void>; __calls: unknown[]; creativeConnections: unknown }
    w.__cb = {}; w.__calls = []
    const no = () => Promise.reject(new Error('not in this test'))
    const on = (k: string) => (cb: (x: unknown) => void) => { w.__cb[k] = cb; return () => undefined }
    const call = (name: string) => (x?: unknown) => { w.__calls.push([name, x]); return Promise.resolve({ status: 'stopped' }) }
    w.creativeConnections = Object.freeze({
      askLocalAI: no, sendOsc: no, blenderRequest: no,
      startMax: () => { w.__calls.push(['startMax']); return Promise.resolve({ status: 'listening', port: 7424 }) }, stopMax: call('stopMax'),
      onMaxStructure: on('ms'), onMaxValues: on('mv'), onMaxState: on('mst'),
      maxSet: () => Promise.resolve({ status: 'applied' }),
      appRunStart: call('appRunStart'), appRunStop: call('appRunStop'),
      appRunStatus: () => Promise.resolve([{ app: 'max', label: 'Max', state: 'connected', since: 1, tries: 1, lastOk: 2, detail: '연결됨', ownLaunch: true, background: '최소화 창' }]),
      onAppRunState: on('run'), onAppRunReconnect: on('reconnect'),
    })
  })
  await page.goto('/?start=work1')
  const send = (k: string, x: unknown) => page.evaluate(([k, x]) => (globalThis as unknown as { __cb: Record<string, (x: unknown) => void> }).__cb[k as string]!(x), [k, x] as const)
  await send('mst', 'connected')
  await send('ms', { v: 1, root: '/max', ops: [{ path: '/max/freq', name: 'flonum', type: 'flonum', family: 'BOX', x: 90, y: 0, inputs: [], refs: [], pars: [{ name: 'value', label: '값', value: 220, mode: 'constant' }] }] })
  await send('mv', [0.25, 220])
  // 평소(결과 화면): 편집 탭·구조 고르기 없음
  await expect(page.getByRole('navigation', { name: '구조 고르기' })).toHaveCount(0)
  await page.getByRole('button', { name: '구조', exact: true }).click()
  const tabs = page.getByRole('navigation', { name: '구조 고르기' })
  await expect(tabs.getByRole('button', { name: 'Max 실제 구조', exact: true })).toHaveCount(0)
  await expect(page.getByRole('status', { name: 'Max 연결 유지' })).toBeVisible()
  await tabs.getByRole('button', { name: 'Max 실제 구조 · 세부 수정' }).click()
  await expect(tabs.getByRole('button', { name: 'Max 실제 구조', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByTestId('bridge-live-max')).toContainText('소리 세기 0.250')
  await page.screenshot({ path: 'test-results/app-run-tab-open.png' })
  await tabs.getByRole('button', { name: '닫기 · Max 편집' }).click()
  await expect(tabs.getByRole('button', { name: 'Max 실제 구조', exact: true })).toHaveCount(0)
  await expect(page.getByTestId('bridge-live-max')).toHaveCount(0)
  await expect(page.getByRole('status', { name: 'Max 연결 유지' })).toBeVisible()
  // 닫은 뒤에도 값이 계속 들어옴(연결 유지) — 다시 열면 새 값
  await send('mv', [0.5, 220])
  await tabs.getByRole('button', { name: 'Max 실제 구조 · 세부 수정' }).click()
  await expect(page.getByTestId('bridge-live-max')).toContainText('소리 세기 0.500')
  await page.screenshot({ path: 'test-results/app-run-tab-reopen.png' })
  const calls = await page.evaluate(() => (globalThis as unknown as { __calls: unknown[][] }).__calls.map((c) => c[0]))
  expect(calls).toEqual(['startMax']) // 앱이 켜질 때 한 번 듣기 시작 — 탭 열고 닫기로 끄거나 다시 켜지 않음
})
