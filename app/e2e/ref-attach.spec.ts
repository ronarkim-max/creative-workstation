/**
 * REF-ATTACH-01(GitHub #111, 사용자 2026-11-17 08:24) 갈래 A — 시작 카드에서 글 + 참고 자료(사진·영상·프로젝트) 여러 개를 붙이고,
 * 하나 빼고, 실패·미지원을 파일별로 보고, 빠지는 자료를 확인한 뒤 만들기 → 생성 요청에는 읽은 자료만 들어감 · 글만 경로 회귀.
 * 등급: e2e-fake(실제 앱·실제 파일 해독 — 갈래 B 분석기 · 모델 답은 가짜 다리). 자산은 갈래 B의 통제된 실제 입력(app/e2e/assets/ref).
 */
import { readFileSync } from 'node:fs'
import { expect, type Page } from '@playwright/test'
import { test } from './fixtures.ts'

const fakeBridge = async (page: Page) => page.addInitScript(() => {
  const w = globalThis as unknown as { __asks: { instruction: string }[]; creativeConnections: unknown }
  w.__asks = []
  const no = () => Promise.reject(new Error('not in this test'))
  const answer = { summary: '숨', steps: [{ add: 'expr-voice', as: 'hum', label: 'e2e 숨', code: '0.2 * sin(2 * pi * 110 * t)' }, { connect: { from: '$hum.out', to: 'node-result.audio' } }] }
  w.creativeConnections = Object.freeze({ askLocalAI: no, sendOsc: no, blenderRequest: no,
    askLocalAIPlan: (x: { instruction: string }) => { w.__asks.push(x); return Promise.resolve({ model: 'fake-test-model', content: JSON.stringify(answer) }) } })
})

const ASSET = new URL('./assets/ref/', import.meta.url).pathname
const bytes = (f: string) => [...readFileSync(ASSET + f)]

test('REF-ATTACH-01: 사진·영상·프로젝트를 붙임(고르기 + 끌어 놓기) → 하나 빼기 → 실패·미지원 파일별 → 빠지는 자료 확인 → 읽은 것만 생성 요청에', async ({ page }) => {
  test.setTimeout(120_000) // 진짜 분석기(갈래 B): 영상 12초를 초당 12장 해독
  await fakeBridge(page)
  await page.goto('/')
  const card = page.getByRole('region', { name: '시작' })
  await expect(card.getByLabel('AI에게 만들게 할 작품')).toBeVisible()
  // 파일 고르기로 둘 — 통제된 실제 자료(갈래 B 자산 a: 따뜻한 사진 · 4~10초 0.5초 떨림 영상)
  await card.getByLabel('참고 자료 파일 고르기').setInputFiles([ASSET + 'a/photo.png', ASSET + 'a/clip.webm'])
  // 끌어 놓기로 넷(같은 이름 사진 하나(자산 b) · 맞는 르네트 작품 · 깨진 작품 · 파일만으로는 못 읽는 TouchDesigner)
  const dt = await page.evaluateHandle(([b, work]) => {
    const g = globalThis as unknown as { DataTransfer: new () => { items: { add(f: unknown): void } }; File: new (b: unknown[], n: string, o: { type: string }) => unknown }
    const d = new g.DataTransfer()
    d.items.add(new g.File([new Uint8Array(b as number[])], 'photo.png', { type: 'image/png' }))
    d.items.add(new g.File([new Uint8Array(work as number[])], 'work.cw.json', { type: 'application/json' }))
    d.items.add(new g.File(['{ 깨진'], 'broken.cw.json', { type: 'application/json' }))
    d.items.add(new g.File([new Uint8Array([0, 1, 2, 3])], 'scene.toe', { type: 'application/octet-stream' }))
    return d
  }, [bytes('b/photo.png'), bytes('work.cw.json')] as const)
  const drop = card.getByTestId('ref-drop')
  await drop.dispatchEvent('dragover', { dataTransfer: dt })
  await drop.dispatchEvent('drop', { dataTransfer: dt })
  const list = card.getByRole('list', { name: '붙인 참고 자료' })
  await expect(list.getByRole('listitem')).toHaveCount(6)
  await expect(list.getByRole('listitem').nth(2)).toHaveAccessibleName('사진 2 photo.png (2)') // 같은 이름은 구분
  const item = (n: string) => list.getByRole('listitem', { name: n })
  await expect(item('사진 1 photo.png')).toContainText(/읽음 · 근거 \d+개/, { timeout: 30_000 })
  await expect(item('영상 1 clip.webm')).toContainText(/읽음 · 근거 \d+개/, { timeout: 90_000 })
  await expect(item('프로젝트 1 · 르네트 테이블 work.cw.json')).toContainText(/읽음 · 근거 \d+개/, { timeout: 30_000 })
  await expect(item('프로젝트 2 · 르네트 테이블 broken.cw.json')).toContainText('못 읽음')
  await expect(item('프로젝트 3 · TouchDesigner scene.toe').getByRole('alert')).toContainText('쓸 수 없음') // 파일별 이유(실앱 필요)
  // 생성 전에 빼기: 두 번째 사진(b) → 남은 사진은 그대로 '사진 1'
  await list.getByRole('button', { name: '사진 2 빼기' }).click()
  await expect(list.getByRole('listitem')).toHaveCount(5)
  await card.getByLabel('AI에게 만들게 할 작품').fill('사진 1의 색감은 입자에, 영상 1 4~10초의 떨림은 리듬에 써줘')
  await card.getByRole('button', { name: '만들게 하기' }).click()
  // 빠지는 자료 확인(수용 조건 3) — 아직 요청 안 감
  const confirm = card.getByRole('alertdialog', { name: '빠지는 참고 자료' })
  await expect(confirm).toContainText('broken.cw.json'); await expect(confirm).toContainText('scene.toe')
  expect(await page.evaluate(() => (globalThis as unknown as { __asks: unknown[] }).__asks.length)).toBe(0)
  await confirm.getByRole('button', { name: '빼고 만들기' }).click()
  await expect.poll(() => page.evaluate(() => (globalThis as unknown as { __asks: unknown[] }).__asks.length), { timeout: 90_000 }).toBeGreaterThan(0) // 적은 구간(영상 4~10초)을 다시 해독한 뒤 보냄 — 첫 해독과 같은 기다림
  const ins = await page.evaluate(() => (globalThis as unknown as { __asks: { instruction: string }[] }).__asks[0]!.instruction)
  expect(ins).toContain('요청: 사진 1의 색감은 입자에, 영상 1 4~10초의 떨림은 리듬에 써줘')
  expect(ins).toContain('[image 1 · photo.png]'); expect(ins).toMatch(/\[image 1 · photo\.png\] \S+ palette/) // 사진에서 실제로 잰 색
  expect(ins).toContain('[video 1 · clip.webm]'); expect(ins).toContain('[project 1 · work.cw.json]')
  expect(ins).not.toContain('broken.cw.json'); expect(ins).not.toContain('scene.toe'); expect(ins).not.toContain('photo.png (2)')
  expect(ins.length).toBeLessThanOrEqual(2000) // 데스크톱 다리 지시 상한
  // C: 붙일 때는 구간을 몰랐음 → 만들 때 프롬프트의 '영상 1 4~10초'로 그 영상만 다시 읽어 그 구간 근거가 계획 graph.refs에 들어감
  const graph = await page.evaluate(() => JSON.stringify((globalThis as unknown as { __asks: { graph?: unknown }[] }).__asks[0]!.graph ?? null))
  expect(graph).toMatch(/:period:ask4-10"/)
})

test('REF-ATTACH-01: 빼면 진행 중 분석을 끊고 늦은 결과가 다른 요청에 섞이지 않음', async ({ page }) => {
  test.setTimeout(120_000)
  await fakeBridge(page)
  await page.goto('/')
  const card = page.getByRole('region', { name: '시작' })
  const list = card.getByRole('list', { name: '붙인 참고 자료' })
  await card.getByLabel('참고 자료 파일 고르기').setInputFiles([ASSET + 'a/clip.webm'])
  await expect(list.getByRole('listitem', { name: '영상 1 clip.webm' })).toContainText('읽는 중')
  await list.getByRole('button', { name: '영상 1 빼기' }).click() // 읽는 중에 뺌 → 끊김
  await expect(list).toHaveCount(0)
  await card.getByLabel('AI에게 만들게 할 작품').fill('바람')
  await card.getByRole('button', { name: '만들게 하기' }).click()
  await expect.poll(() => page.evaluate(() => (globalThis as unknown as { __asks: unknown[] }).__asks.length)).toBeGreaterThan(0)
  await page.waitForTimeout(3000) // 영상 분석이 끝났을 만한 시간 — 늦은 결과가 요청을 바꾸거나 더하지 않음
  const asks = await page.evaluate(() => (globalThis as unknown as { __asks: { instruction: string }[] }).__asks.map((a) => a.instruction))
  expect(asks.length).toBe(1); expect(asks[0]).not.toContain('clip.webm'); expect(asks[0]).not.toContain('참고 자료')
})

test('REF-ATTACH-01: 글만으로 시작하는 경로 그대로(자료 없이 — 근거 글 없음)', async ({ page }) => {
  await fakeBridge(page)
  await page.goto('/')
  const card = page.getByRole('region', { name: '시작' })
  await card.getByLabel('AI에게 만들게 할 작품').fill('바람에 흩날리는 입자')
  await card.getByRole('button', { name: '만들게 하기' }).click()
  await expect.poll(() => page.evaluate(() => (globalThis as unknown as { __asks: unknown[] }).__asks.length)).toBeGreaterThan(0)
  const ins = await page.evaluate(() => (globalThis as unknown as { __asks: { instruction: string }[] }).__asks[0]!.instruction)
  expect(ins).toMatch(/^빈 작품이에요\(Result 노드만 있음\)\..*요청: 바람에 흩날리는 입자$/s)
  expect(ins).not.toContain('참고 자료')
})
