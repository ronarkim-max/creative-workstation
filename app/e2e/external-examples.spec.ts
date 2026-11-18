/**
 * EXTERNAL-BASE-01(사용자 2026-11-16 14:5x): "mock가 존재하면 안되니까 … 작품을 외부 워크스테이션에 기반으로 만드는게 지금의 방향성" ·
 * "지금 MOCK 예제를 외부 앱 기반으로 교체".
 * 확인하는 뜻: ① 사용자에게 보이는 시작 화면·명령 검색에 MOCK 예제가 없음(시험 장면 입구가 꺼진 보통 앱) · 외부 앱 예제만 있고, 이을 앱이 없으면
 * 꺼진 단추 + 이유(가짜 값 없음) ② 가짜 데스크톱이 TD·Blender·Max 구조를 보내면 세계수가 외부 앱 잇기로 지어지고 진실 표시가 'MOCK'이 아니라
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
  await expect(ext.getByRole('button', { name: '세계수 · Blender·TD·Max' })).toBeDisabled()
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

test('EXTERNAL-BASE-01 ② 세계수: 받은 TD·Blender·Max 구조로 외부 앱 잇기 · 진실 표시는 외부 앱 대기(MOCK 아님) · 실행 취소 한 번', async ({ page }) => {
  await asUser(page); await fakeDesktop(page)
  await page.goto('/')
  const send = (k: string, x: unknown) => page.evaluate(([k, x]) => (globalThis as unknown as { __cb: Record<string, (x: unknown) => void> }).__cb[k as string]!(x), [k, x] as const)
  const par = (name: string, value: number) => ({ name, label: name, value, mode: 'constant' })
  const op = (path: string, name: string, family: string, extra: Record<string, unknown> = {}) => ({ path, name, type: 'x', family, x: 0, y: 0, inputs: [], refs: [], pars: [], ...extra })
  await send('ts', { v: 1, root: '/cw_probe/out_picture', ops: [op('/cw_probe/tree_out', 'tree_out', 'CHOP', { chans: ['growth', 'sway', 'flutter', 'orbit', 'glow', 'wind'] }), op('/cw_probe/tree_ctrl', 'tree_ctrl', 'CHOP', { pars: [par('const0value', 80), par('const1value', 1), par('const2value', 0.2)] })] })
  await send('bs', { v: 1, root: '/CW_Tree', ops: [op('/CW_Tree', 'CW_Tree', 'OBJ', { pars: ['growth', 'sway', 'flutter', 'orbit', 'glow'].map((k) => par(k, 0)) })] })
  await send('mst', 'connected')
  await send('ms', { v: 1, root: '/max', ops: [...['growth', 'sway', 'flutter', 'wind', 'glow'].map((k) => op(`/max/${k}_in`, 'flonum', 'BOX', { pars: [par('value', 0)] })), op('/max/level_out', 'flonum', 'BOX', { pars: [par('value', 0)] })] })
  const card = page.getByRole('region', { name: '시작' })
  await expect(card.getByRole('button', { name: '예제로', exact: true })).toHaveCount(0)
  await card.getByRole('group', { name: '외부 앱 예제' }).getByRole('button', { name: '세계수 · Blender·TD·Max' }).click()
  await expect(page.getByText(/세계수 잇기를 지었어요 — td→blender · td→max · max→td/)).toBeVisible()
  const badge = page.locator('.workspace-toolbar .mock-badge')
  await expect(badge).toContainText('외부 앱 대기')
  await expect(badge).not.toContainText('MOCK')
  // TD가 growth 0.42를 보내면 → Blender·Max로 같은 값(앱이 지어내지 않음 — 받은 값 그대로)
  const calls = () => page.evaluate(() => (globalThis as unknown as { __calls: [string, Record<string, unknown>][] }).__calls)
  await expect.poll(async () => JSON.stringify((await calls()).filter(([k]) => k === 'tdwatch').at(-1)?.[1])).toContain('/cw_probe/tree_out')
  await send('tv', [0.42, 0, 0, 0, 0, 0])
  await expect.poll(async () => (await calls()).some(([k, x]) => k === 'blender' && x.value === 0.42)).toBe(true)
  await expect.poll(async () => (await calls()).some(([k, x]) => k === 'max' && x.path === '/max/growth_in' && x.value === 0.42)).toBe(true)
  await page.keyboard.press('Control+z')
  await expect(badge).toContainText('빈 작품')
})

test('EXTERNAL-BASE-01 ③ 이을 앱 구조가 없으면: 빠진 이유를 말하고 빈 작품(MOCK 아님 · 가짜 값 없음)', async ({ page }) => {
  await asUser(page); await fakeDesktop(page)
  await page.goto('/')
  await page.getByRole('region', { name: '시작' }).getByRole('group', { name: '외부 앱 예제' }).getByRole('button', { name: '세계수 · Blender·TD·Max' }).click()
  const err = page.getByRole('alert').filter({ hasText: '세계수를 이을 프로그램이 아직 없어요' })
  await expect(err).toContainText('TD 구조를 아직 못 받았어요')
  await expect(err).toContainText('Blender 구조를 아직 못 받았어요')
  await expect(err).toContainText('Max 구조를 아직 못 받았어요')
  const badge = page.locator('.workspace-toolbar .mock-badge')
  await expect(badge).toContainText('빈 작품')
  await expect(badge).not.toContainText('MOCK')
  expect((await page.evaluate(() => (globalThis as unknown as { __calls: unknown[] }).__calls)).filter((c) => (c as string[])[0] !== 'tdwatch')).toEqual([]) // 아무것도 보내지 않음
})
