/**
 * BLEND-ALL-01(사용자 2026-11-18 22:07): "그럼 앞으로는 기본적으로 블렌더를 실행하지 않고 우리 앱 안에 있는 블렌더로 전부 다 하는 걸로 하자."
 * ① 가짜 데스크톱: 앱을 켜도 따로 설치한 Blender의 그림 다리를 듣지 않고(붙지 않음) '뒤에서 켜기'·'Blender 잇기'가 없음 — TD는 그대로 들음.
 *    사람이 '따로 설치한 Blender도 쓰기'를 켜면 그때 듣고 단추가 생김 · 다시 켜도 그 설정이 남음.
 * ② 내장 Blender 구조 고치기: 노드 끄기 → 메시가 바뀜 → 실행 취소 · 수정자 더하기·빼기(빼면 메시 없음) → 실행 취소×2 → 처음 메시 · 물체 더하기 → 빼기.
 * 등급: e2e(진짜 Chromium · 진짜 앱 화면·명령·Undo) + 가짜 데스크톱·**가짜 사이드카**(src/test/fake-blend-sidecar.ts — 진짜 Blender 아님).
 * 진짜 Blender 5.3.0 종류별 왕복은 integrations/tests/test_blender_struct_edit.py, 진짜 묶인 앱 종단은 blend-embed-real.spec.ts(BLEND-ALL-01 줄).
 */
import { expect, type Page } from '@playwright/test'
import { test } from './fixtures.ts'
import { installFakeBlend } from '../src/test/fake-blend-sidecar.ts'

test('BLEND-ALL-01 ① 기본: 따로 설치한 Blender에 붙지 않고 켜지도 않음 · 켜기 설정을 켜야만 듣고 단추가 생김 · 설정은 남음', async ({ page }) => {
  await page.addInitScript(() => {
    const w = globalThis as unknown as { __calls: string[]; creativeConnections: unknown }
    w.__calls = []
    const call = (name: string, r: unknown = { status: 'listening', port: 7400 }) => () => { w.__calls.push(name); return Promise.resolve(r) }
    const on = () => () => () => undefined
    w.creativeConnections = Object.freeze({
      sendOsc: call('sendOsc'), blenderRequest: call('blenderRequest'),
      startTdPicture: call('startTdPicture', { status: 'listening', port: 7421 }), stopTdPicture: call('stopTdPicture'), onTdFrame: on(), onTdStructure: on(), onTdPictureState: on(),
      startBlenderPicture: call('startBlenderPicture', { status: 'listening', port: 7422 }), stopBlenderPicture: call('stopBlenderPicture'), onBlenderFrame: on(), onBlenderStructure: on(), onBlenderPictureState: on(),
      startBlenderLink: call('startBlenderLink'), stopBlenderLink: call('stopBlenderLink'), onBlenderValue: on(),
      startTdLink: call('startTdLink'), stopTdLink: call('stopTdLink'), onTdValue: on(),
      appRunStart: call('appRunStart'), appRunStop: call('appRunStop'), appRunStatus: () => Promise.resolve([]), onAppRunState: on(), onAppRunReconnect: on(),
    })
  })
  await page.goto('/?start=work1')
  const calls = () => page.evaluate(() => (globalThis as unknown as { __calls: string[] }).__calls)
  await expect.poll(calls).toContain('startTdPicture')
  await page.waitForTimeout(500)
  expect(await calls()).not.toContain('startBlenderPicture')
  await page.getByRole('button', { name: '구조', exact: true }).click()
  const panel = page.locator('details.external-panel')
  if (!(await panel.getAttribute('open'))) await panel.locator(':scope > summary').click()
  const row = page.getByTestId('outside-blender')
  await expect(row.getByRole('checkbox', { name: '따로 설치한 Blender도 쓰기' })).not.toBeChecked()
  await expect(row).toContainText('앱에 든 Blender로 해요')
  await expect(panel.getByRole('button', { name: 'Blender 뒤에서 켜기' })).toHaveCount(0)
  await expect(panel.getByRole('button', { name: 'Max 뒤에서 켜기' })).toBeVisible()
  await expect(panel.getByRole('button', { name: /Blender 잇기/ })).toHaveCount(0)
  await expect(panel.getByRole('button', { name: 'Blender로 전송' })).toHaveCount(0)
  await page.screenshot({ path: 'test-results/blend-all-outside-off.png' })
  // 사람이 켬 → 그때 그림 다리를 듣고 단추가 생김(켜기는 여전히 사람이 누를 때만)
  await row.getByRole('checkbox', { name: '따로 설치한 Blender도 쓰기' }).check()
  await expect.poll(calls).toContain('startBlenderPicture')
  await expect(panel.getByRole('button', { name: 'Blender 뒤에서 켜기' })).toBeVisible()
  await expect(panel.getByRole('button', { name: 'Blender 잇기 시작' })).toBeVisible()
  expect(await calls()).not.toContain('appRunStart')
  // 이 컴퓨터 설정이라 다시 켜도 남음 · 끄면 듣기를 멈춤
  await page.reload()
  await expect.poll(calls).toContain('startBlenderPicture')
  await page.getByRole('button', { name: '구조', exact: true }).click()
  if (!(await panel.getAttribute('open'))) await panel.locator(':scope > summary').click()
  await expect(row.getByRole('checkbox', { name: '따로 설치한 Blender도 쓰기' })).toBeChecked()
  await row.getByRole('checkbox', { name: '따로 설치한 Blender도 쓰기' }).uncheck()
  await expect.poll(calls).toContain('stopBlenderPicture')
})

const stage = (page: Page) => page.locator('section.blend-stage')
const hash = async (page: Page) => (await stage(page).getAttribute('data-blend-mesh-hash'))!
async function evalAfter(page: Page, seq: string) {
  await expect(stage(page)).not.toHaveAttribute('data-blend-eval', seq)
  await expect(stage(page)).toHaveAttribute('data-blend-state', 'ready')
  return (await stage(page).getAttribute('data-blend-eval'))!
}

test('BLEND-ALL-01 ② 내장 Blender 구조 고치기: 노드 끄기·수정자 더하기·빼기·물체 더하기·빼기 — 편집마다 실행 취소 한 칸, 처음 메시로 돌아옴', async ({ page }) => {
  test.setTimeout(120_000)
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message))
  await page.addInitScript(installFakeBlend, {})
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '구조', exact: true }).click()
  const imp = page.getByRole('button', { name: 'Blender 장면 가져오기(.blend)' })
  if (!(await imp.isVisible())) await page.getByText('외부 프로그램 연결 · Max / TouchDesigner / Blender').click()
  await imp.click()
  await expect(page.getByText(/가져왔어요/)).toBeVisible()
  await page.getByRole('navigation', { name: '구조 고르기' }).getByRole('button', { name: '내장 Blender · Geometry Nodes' }).click()
  const gn = page.getByRole('region', { name: '내장 Blender Geometry Nodes 편집' })
  const st = page.getByRole('region', { name: '내장 Blender 구조 고치기' })
  await expect(st).toBeVisible()
  await expect(stage(page)).toHaveAttribute('data-blend-state', 'ready')
  let seq = (await stage(page).getAttribute('data-blend-eval'))!
  const h0 = await hash(page)
  // 노드 끄기 → 메시가 바뀜(편집 기록 1) → 실행 취소 → 처음 메시
  await gn.getByRole('checkbox', { name: '노드 끄기 Set Position' }).click() // 체크는 장면 상태를 따라감(되돌리기를 묻고 맞춘 뒤 켜짐)
  await expect(gn.getByRole('checkbox', { name: '노드 끄기 Set Position' })).toBeChecked()
  seq = await evalAfter(page, seq)
  const h1 = await hash(page); expect(h1).not.toBe(h0)
  await expect(gn).toContainText('편집 기록 1')
  await expect(gn.getByRole('status', { name: '구조 고치기 결과' })).toContainText('실행 취소 한 번') // GN-NODES-01: 노드 끄기는 그룹 그래프의 노드 안 — 결과 줄도 그 칸에
  await page.getByRole('button', { name: /^실행 취소/ }).first().click()
  seq = await evalAfter(page, seq)
  expect(await hash(page)).toBe(h0); await expect(gn).toContainText('편집 기록 0')
  await expect(gn.getByRole('checkbox', { name: '노드 끄기 Set Position' })).not.toBeChecked()
  // 수정자 더하기(표면 나누기) → 목록에 생김 · GN 수정자 빼기 → 메시 없음 → 실행 취소×2 → 처음
  await st.getByRole('combobox', { name: '더할 수정자' }).selectOption('SUBSURF')
  await st.getByRole('button', { name: '수정자 더하기' }).click()
  seq = await evalAfter(page, seq)
  await expect(st.locator('[data-blend-mod]')).toHaveCount(2)
  await st.getByRole('button', { name: '빼기 GeometryNodes' }).click()
  seq = await evalAfter(page, seq)
  await expect(st.locator('[data-blend-mod]')).toHaveCount(1)
  expect(await hash(page)).not.toBe(h0)
  await page.screenshot({ path: 'test-results/blend-all-struct.png' })
  for (let i = 0; i < 2; i++) { await page.getByRole('button', { name: /^실행 취소/ }).first().click(); seq = await evalAfter(page, seq) }
  await expect(st.locator('[data-blend-mod]')).toHaveCount(1)
  await expect(st.locator('[data-blend-mod="GeometryNodes"]')).toHaveCount(1)
  expect(await hash(page)).toBe(h0)
  // 물체 더하기 → 그 물체 고르기 → 앱이 더한 것이라 빼기 단추 → 빼기 · 사람이 만든 Tree에는 빼기 단추가 없음
  await st.getByRole('button', { name: 'Tree', exact: true }).click()
  await expect(st.getByRole('button', { name: '물체 빼기' })).toHaveCount(0)
  await st.getByRole('button', { name: '물체 더하기' }).click()
  seq = await evalAfter(page, seq)
  await st.getByRole('button', { name: 'CW_cube', exact: true }).click()
  await st.getByRole('button', { name: '물체 빼기' }).click()
  seq = await evalAfter(page, seq)
  await expect(st.getByRole('button', { name: 'CW_cube', exact: true })).toHaveCount(0)
  await expect(gn).toContainText('편집 기록 2')
  expect(errors).toEqual([])
})
