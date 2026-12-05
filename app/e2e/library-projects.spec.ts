/**
 * LIB-PROJECTS-01(사용자 2026-12-04 15:38 "라이브러리에서 프로젝트 선택할 수 있게 하자 … 일단 예시작품 5개 넣어놓고"):
 * 라이브러리 맨 위 '프로젝트'에 예시 작품 5개 → 하나를 누르면 그 작품이 열림(작품 파일 열기와 같은 길 · 지금 작업은 직전 작업으로) · 다리가 준 장면 알림.
 * 등급: e2e-fake(진짜 앱 화면·열기 길 · 가짜 데스크톱 다리: 목록·글은 저장소의 진짜 예시 파일). 진짜 데스크톱 읽기·장면 사본은 desktop/example-works.test.cjs.
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { expect } from '@playwright/test'
import { test } from './fixtures.ts'

const art = (n: number) => readFileSync(fileURLToPath(new URL(`../../integrations/artworks/demo-0${n}/project/demo-0${n}.cw.json`, import.meta.url)), 'utf8')

test('LIB-PROJECTS-01 라이브러리 프로젝트: 예시 작품 5개 · 누르면 그 작품이 열리고 라이브러리가 닫힘 · 장면 가져온 알림', async ({ page }) => {
  const texts = [1, 2, 3, 4, 5].map(art)
  await page.addInitScript((texts) => {
    const items = texts.map((t, i) => ({ id: `demo-0${i + 1}`, name: (JSON.parse(t) as { name: string }).name, about: `예시 ${i + 1}` }))
    const w = globalThis as unknown as { creativeConnections: Record<string, unknown>; __opened: string[] }
    w.__opened = []
    w.creativeConnections = { ...(w.creativeConnections ?? {}),
      exampleList: () => Promise.resolve({ status: 'ok', items }),
      exampleOpen: (id: string) => { w.__opened.push(id); const i = Number(id.slice(-1)) - 1; return Promise.resolve({ status: 'ok', name: `${id}.cw.json`, text: texts[i], near: i === 0 ? { status: 'ok', results: [{ copy: 'dc0f57d9f1b5bb1c921d93eb1dff58ac09c669da5737d58d795c194d0bd4c40d.blend', state: 'imported', from: 'blender/demo-01.blend' }] } : null }) },
    }
  }, texts)
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '라이브러리', exact: true }).click()
  const projects = page.getByRole('region', { name: '프로젝트' })
  await expect(projects.getByRole('button')).toHaveCount(5)
  await expect(projects).toContainText('데모 03 — AI와 사람이 같은 작품')
  await page.screenshot({ path: 'test-results/library-projects.png' })
  await projects.getByRole('button', { name: /데모 04/ }).click()
  await expect(page.getByRole('complementary', { name: '라이브러리' })).toHaveCount(0)
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await expect(page.getByText('정렬도 → 소리 거칠기(식)').first()).toBeVisible() // 데모 04의 노드
  await page.getByRole('button', { name: '결과', exact: true }).click()
  // 장면이 든 작품: 데스크톱이 가져온 결과를 같은 알림 글로
  await page.getByRole('button', { name: '라이브러리', exact: true }).click()
  await page.getByRole('region', { name: '프로젝트' }).getByRole('button', { name: /데모 01/ }).click()
  await expect(page.getByText('작품 파일 옆 blender/demo-01.blend에서 장면을 가져왔어요(지문 같음)')).toBeVisible()
  expect(await page.evaluate(() => (globalThis as unknown as { __opened: string[] }).__opened)).toEqual(['demo-04', 'demo-01'])
})
