/**
 * EXTERNAL-BASE-01(사용자 2026-11-16 14:5x): "mock가 존재하면 안되니까 … 작품을 외부 워크스테이션에 기반으로 만드는게 지금의 방향성" ·
 * "지금 MOCK 예제를 외부 앱 기반으로 교체".
 * 확인하는 뜻: ① 사용자에게 보이는 시작 화면·명령 검색에 MOCK 예제가 없음(시험 장면 입구가 꺼진 보통 앱) · 외부 앱 예제만 있고, 이을 앱이 없으면
 * 꺼진 단추 + 이유(가짜 값 없음) ② 가짜 데스크톱이 TD·Blender·Max 구조를 보내면 네 프로그램 그물이 외부 앱 잇기로 지어지고 진실 표시가 'MOCK'이 아니라
 * '외부 앱 대기' ③ 이을 앱 구조가 없으면 빠진 이유를 말하고 빈 작품(MOCK 아님). 등급: e2e-fake(진짜 프로그램 아님 — 실제 PC는 요청표).
 */
import type { Page } from '@playwright/test'
import { expect, test } from './fixtures.ts'
test.use({ outsideBlender: true }) // BLEND-ALL-01: 이 파일은 따로 설치한 Blender 다리 길을 본다(기본 꺼짐 — 사람이 켠 것과 같게)

/** 보통 사용자 앱: 시험 고정틀이 켠 시험 장면 입구를 끈다(고정틀의 초기 스크립트 뒤에 돎) */
const asUser = (page: Page) => page.addInitScript(() => { try { localStorage.removeItem('cw.testScenes.v1') } catch { /* 없음 */ } })

test('EXTERNAL-BASE-01 ① 사용자 시작 화면·명령 검색에 MOCK 예제 없음 · 외부 앱 예제는 이을 앱이 없으면 꺼짐 + 이유', async ({ page }) => {
  await asUser(page)
  await page.goto('/')
  const card = page.getByRole('region', { name: '시작' })
  await expect(card).toBeVisible()
  for (const name of ['예제로', '입자 → 소리 예제', '작품 1']) await expect(card.getByRole('button', { name, exact: true })).toHaveCount(0)
  await expect(card.getByRole('group', { name: '시험 장면(사용자 목록에 없음)' })).toHaveCount(0)
  const ext = card.getByRole('group', { name: '외부 앱 예제' })
  // 예제 제거(사용자 2026-11-21 19:09): 지운 예제 단추는 없음 — 외부 앱 예제는 그물 하나
  expect(await ext.getByRole('button').allInnerTexts()).toEqual(['네 프로그램 그물 · 서로 움직임'])
  await expect(card.getByRole('button', { name: /내장 Blender/ })).toHaveCount(0)
  await expect(ext.getByRole('button', { name: '네 프로그램 그물 · 서로 움직임' })).toBeDisabled()
  await expect(ext.getByRole('note')).toContainText('이을 앱이 없어요')
  expect(await card.innerText()).not.toMatch(/mock/i)
  // 명령 검색: 예전 예제 시작 명령이 없음
  await page.getByRole('button', { name: '명령 검색' }).click()
  await page.getByRole('combobox', { name: '명령 검색' }).fill('시작')
  const names = await page.getByRole('option').allInnerTexts()
  expect(names.length).toBeGreaterThan(0)
  for (const n of names) expect(n).not.toMatch(/예제로 시작|작품 1로 시작|입자 → 소리 예제로 시작|mock/i)
})

const fakeDesktop = (page: Page) => page.addInitScript(() => {
  const w = globalThis as unknown as { __cb: Record<string, (x: unknown) => void>; __calls: unknown[]; creativeConnections: unknown }
  w.__cb = {}; w.__calls = []
  const no = () => Promise.reject(new Error('not in this test'))
  const on = (k: string) => (cb: (x: unknown) => void) => { w.__cb[k] = cb; return () => undefined }
  const rec = (k: string) => (x: unknown) => { w.__calls.push([k, x]); return Promise.resolve({ status: 'sent' }) }
  w.creativeConnections = Object.freeze({
    askLocalAI: no, sendOsc: no, blenderRequest: no,
    startMax: () => Promise.resolve({ status: 'listening', port: 7424 }), stopMax: () => Promise.resolve({ status: 'stopped' }),
    onMaxStructure: on('ms'), onMaxValues: on('mv'), onMaxState: on('mst'), maxSet: rec('max'),
    tdWatch: (x: unknown) => { w.__calls.push(['tdwatch', x]); return Promise.resolve({ status: 'sent', count: 1 }) }, onTdValues: on('tv'), tdSet: rec('td'),
    blenderSet: rec('blender'),
    startTdPicture: () => Promise.resolve({ status: 'listening' }), stopTdPicture: () => Promise.resolve({}), onTdFrame: on('tf'), onTdStructure: on('ts'),
    startBlenderPicture: () => Promise.resolve({ status: 'listening' }), stopBlenderPicture: () => Promise.resolve({}), onBlenderFrame: on('bf'), onBlenderStructure: on('bs'),
  })
})

test('EXTERNAL-BASE-01 ② 네 프로그램 그물: 받은 TD·Blender·Max 구조로 외부 앱 잇기 · 진실 표시는 외부 앱 대기(MOCK 아님) · 실행 취소 한 번', async ({ page }) => {
  await asUser(page); await fakeDesktop(page)
  await page.goto('/')
  const send = (k: string, x: unknown) => page.evaluate(([k, x]) => (globalThis as unknown as { __cb: Record<string, (x: unknown) => void> }).__cb[k as string]!(x), [k, x] as const)
  const par = (name: string, value: number) => ({ name, label: name, value, mode: 'constant' })
  const op = (path: string, name: string, family: string, extra: Record<string, unknown> = {}) => ({ path, name, type: 'x', family, x: 0, y: 0, inputs: [], refs: [], pars: [], ...extra })
  await send('ts', { v: 1, root: '/cw_probe/out_picture', ops: [op('/cw_probe/motion', 'motion', 'CHOP', { chans: ['motion'], pars: [par('const0value', 1)] }), op('/cw_probe/spin', 'spin', 'CHOP', { chans: ['motion'], inputs: ['/cw_probe/motion'] })] })
  await send('bs', { v: 1, root: '/CW_Probe', ops: [op('/CW_Probe', 'CW_Probe', 'OBJ', { pars: [par('rotation_euler_z', 0.5)] })] })
  await send('mst', 'connected')
  await send('ms', { v: 1, root: '/max', ops: [op('/max/rule_in', 'flonum', 'BOX', { pars: [par('value', 0)] }), op('/max/o16', 'scale 0. 1. 48. 84.', 'BOX', { inputs: ['/max/rule_in'] }), op('/max/o17', 'mtof', 'BOX', { inputs: ['/max/o16'] }), op('/max/freq', 'flonum', 'BOX', { inputs: ['/max/o17'], pars: [par('value', 220)] })] })
  const card = page.getByRole('region', { name: '시작' })
  await expect(card.getByRole('button', { name: '예제로', exact: true })).toHaveCount(0)
  await card.getByRole('group', { name: '외부 앱 예제' }).getByRole('button', { name: '네 프로그램 그물 · 서로 움직임' }).click()
  await expect(page.getByText(/네 프로그램 그물을 지었어요 — 잇기 \d+개/)).toBeVisible()
  const badge = page.locator('.workspace-toolbar .mock-badge')
  await expect(badge).toContainText('외부 앱 대기')
  await expect(badge).not.toContainText('MOCK')
  // TD가 쌓인 돌기 2.25를 보내면 → 법칙(x % 1) → Max rule_in 0.25(앱이 지어내지 않음 — 받은 값에서)
  const calls = () => page.evaluate(() => (globalThis as unknown as { __calls: [string, Record<string, unknown>][] }).__calls)
  await expect.poll(async () => JSON.stringify((await calls()).filter(([k]) => k === 'tdwatch').at(-1)?.[1])).toContain('/cw_probe/spin')
  await send('tv', [2.25])
  await expect.poll(async () => (await calls()).some(([k, x]) => k === 'max' && x.path === '/max/rule_in' && x.value === 0.25)).toBe(true)
  await expect.poll(async () => (await calls()).some(([k]) => k === 'blender'), { timeout: 10_000 }).toBe(true)
  await page.keyboard.press('Control+z')
  await expect(badge).toContainText('빈 작품')
})

test('EXTERNAL-BASE-01 ③ 이을 앱 구조가 없으면: 빠진 이유를 말하고 빈 작품(MOCK 아님 · 가짜 값 없음)', async ({ page }) => {
  await asUser(page); await fakeDesktop(page)
  await page.goto('/')
  await page.getByRole('region', { name: '시작' }).getByRole('group', { name: '외부 앱 예제' }).getByRole('button', { name: '네 프로그램 그물 · 서로 움직임' }).click()
  const err = page.getByRole('alert').filter({ hasText: '이을 수 있는 두 프로그램이 아직 없어요' })
  await expect(err).toContainText('TD 구조를 아직 못 받았어요')
  await expect(err).toContainText('Blender 구조를 아직 못 받았어요')
  await expect(err).toContainText('Max 구조를 아직 못 받았어요')
  const badge = page.locator('.workspace-toolbar .mock-badge')
  await expect(badge).toContainText('빈 작품')
  await expect(badge).not.toContainText('MOCK')
  expect((await page.evaluate(() => (globalThis as unknown as { __calls: unknown[] }).__calls)).filter((c) => (c as string[])[0] !== 'tdwatch')).toEqual([]) // 아무것도 보내지 않음
})
