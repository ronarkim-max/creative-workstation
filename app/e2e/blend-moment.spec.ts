/**
 * MOMENT-01(노션 3절·12절) 화면 길 — 가져오기 → '음악과 잇기' 아래 '순간' 칸: 지금 순간 잡기(명령 한 칸 · 장면 지문) → Blender에서 고친 파일 비교 →
 * 옮길 수 있는 것(값·물체 위치 · EXT-EDIT-IN-01 구조 고침: 노드 끄기 — 되돌리기는 사이드카 invert partial)은 받아들이고 못 옮기는 것(GN 트리에 셰이더 무늬 노드)은
 * 이유와 함께 → 실행 취소 한 번으로 셋 다 되돌림 → 저장 파일에 순간 기록.
 * 등급: e2e(진짜 Chromium · 진짜 앱 화면·명령·Undo·저장 형식) + **가짜 사이드카**(src/test/fake-blend-sidecar.ts — state 답은 정해진 모양).
 * 진짜 Blender 왕복·순간 재현은 integrations/tests/test_blender_state.py와 docs/working/evidence/MOMENT-20261118/measure.mjs.
 */
import { readFile } from 'node:fs/promises'
import { expect, type Page } from '@playwright/test'
import { test } from './fixtures.ts'
import { installFakeBlend } from '../src/test/fake-blend-sidecar.ts'

const stage = (page: Page) => page.locator('section.blend-stage')

test('MOMENT-01: 순간 잡기 → Blender에서 고친 것 받아들이기(값·위치·노드 끄기) · 새 노드는 이유와 함께 못 옮김 → 실행 취소 → 저장', async ({ page }, info) => {
  test.setTimeout(120_000)
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message))
  await page.addInitScript(installFakeBlend, {})
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '구조', exact: true }).click()
  const row = page.getByRole('button', { name: 'Blender 장면 가져오기(.blend)' })
  if (!(await row.isVisible())) await page.getByText('외부 프로그램 연결 · Max / TouchDesigner / Blender').click()
  await row.click()
  await page.getByRole('button', { name: '결과', exact: true }).click()
  await expect(stage(page)).toHaveAttribute('data-blend-state', 'ready')
  await stage(page).getByRole('group', { name: '물체 고르기(키보드)' }).getByRole('button', { name: 'Tree' }).click()
  await stage(page).getByRole('button', { name: '세부 수정' }).click()
  const box = page.getByRole('region', { name: '순간 잡기와 Blender에서 고친 것 받아들이기' })
  await expect(box).toBeVisible()
  // ① 순간 잡기 = 명령 한 칸 · 장면 지문
  await box.getByRole('button', { name: '지금 순간 잡기' }).click()
  await expect(box.locator('[data-moment]')).toHaveCount(1)
  await expect(box.getByRole('status')).toContainText('장면 지문')
  // ② 고친 파일 비교: 값(Grid 크기)·물체 위치는 옮길 수 있음 · 새 노드는 이유와 함께 못 옮김
  await box.getByText('Blender에서 고친 파일 받아들이기').click()
  await box.getByLabel('고친 .blend 경로').fill('/hand-off/edited.blend')
  await box.getByRole('button', { name: '비교' }).click()
  const changes = box.getByRole('list', { name: 'Blender에서 고친 것' })
  await expect(changes.locator('[data-adopt="yes"]')).toHaveCount(3)
  await expect(changes.locator('[data-change="node-mute"][data-adopt="yes"]')).toHaveCount(1)
  await expect(changes.locator('[data-change="node-add"][data-adopt="no"]')).toContainText('못 옮김')
  await box.screenshot({ path: info.outputPath('moment-box.png') }) // 사람 눈 확인용(시험 결과 폴더 — 저장소에 넣지 않음)
  await box.getByRole('button', { name: '옮길 수 있는 것 받아들이기' }).click()
  await expect(box.getByRole('status')).toContainText('받아들임 3 · 못 옮김 1')
  await expect.poll(() => page.evaluate(() => { const s = (globalThis as unknown as { __fakeBlend: { state: () => { loc: number[]; mute: string[]; nodes: { name: string; inputs: { value?: unknown }[] }[] } } }).__fakeBlend.state(); return [s.loc[2], s.nodes.find((n) => n.name === 'Grid')!.inputs[0]!.value, s.mute] })).toEqual([1, 3, ['Math']])
  // ③ 실행 취소 한 번 = 받아들인 세 고침이 함께 되돌아감(사이드카에도 되돌리는 짝이 감)
  await page.getByRole('button', { name: /^실행 취소/ }).first().click()
  await expect.poll(() => page.evaluate(() => { const s = (globalThis as unknown as { __fakeBlend: { state: () => { loc: number[]; mute: string[]; nodes: { name: string; inputs: { value?: unknown }[] }[] } } }).__fakeBlend.state(); return [s.loc[2], s.nodes.find((n) => n.name === 'Grid')!.inputs[0]!.value, s.mute] })).toEqual([0, 2, []])
  await expect(box.locator('[data-moment]')).toHaveCount(1) // 순간 기록은 그 앞 칸이라 그대로
  // ④ 저장 파일에 순간 기록(지문·입력)
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /^저장/ }).first().click()])
  const file = JSON.parse(await readFile((await download.path())!, 'utf8')) as { composition: { nodes: Record<string, { blend?: { moments?: { sceneHash: string; inputs: { param: string; value: number }[] }[] } }> } }
  const m = Object.values(file.composition.nodes).find((n) => n.blend)!.blend!.moments!
  expect(m).toHaveLength(1)
  expect(m[0]!.sceneHash).toMatch(/^[0-9a-f]{64}$/)
  expect(m[0]!.inputs.map((x) => x.param)).toEqual(['gn:Tree:Spread'])
  expect(errors).toEqual([])
})
