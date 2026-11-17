/**
 * REF-ATTACH-01(GitHub #111, 사용자 2026-11-17 08:24) 갈래 A — 시작 카드에서 글 + 참고 자료(사진·영상·프로젝트) 여러 개를 붙이고,
 * 하나 빼고, 실패·미지원을 파일별로 보고, 빠지는 자료를 확인한 뒤 만들기 → 생성 요청에는 읽은 자료만 들어감 · 글만 경로 회귀.
 * 등급: e2e-fake(실제 앱·실제 파일 읽기 — 모델 답은 가짜 다리). 사진·영상 분석기는 갈래 B(합치기 전 기본 분석기는 '분석기 없음'으로 정직하게 알림).
 */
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

const project = JSON.stringify({ schemaVersion: 3, id: 'p', name: '참고 작품', composition: { nodes: { 'n-osc': { kind: 'audio', label: '발진기' }, 'n-mod': { kind: 'mapper', label: '변조' } }, nodeOrder: ['n-osc', 'n-mod'], edges: { e1: { id: 'e1', source: { nodeId: 'n-mod', portId: 'out' }, target: { nodeId: 'n-osc', portId: 'mod' } } }, edgeOrder: ['e1'] } })
const png = Buffer.from('89504e470d0a1a0a0000000d4948445200000001000000010806000000', 'hex')

test('REF-ATTACH-01: 사진·영상·프로젝트를 붙임(고르기 + 끌어 놓기) → 하나 빼기 → 실패·미지원 파일별 → 빠지는 자료 확인 → 읽은 것만 생성 요청에', async ({ page }) => {
  await fakeBridge(page)
  await page.goto('/')
  const card = page.getByRole('region', { name: '시작' })
  await expect(card.getByLabel('AI에게 만들게 할 작품')).toBeVisible()
  // 파일 고르기로 둘
  await card.getByLabel('참고 자료 파일 고르기').setInputFiles([
    { name: 'sky.png', mimeType: 'image/png', buffer: png },
    { name: 'wind.mp4', mimeType: 'video/mp4', buffer: Buffer.from('not really a video') },
  ])
  // 끌어 놓기로 셋(같은 이름 사진 하나 · 맞는 프로젝트 · 깨진 프로젝트)
  const dt = await page.evaluateHandle(([proj]) => {
    const g = globalThis as unknown as { DataTransfer: new () => { items: { add(f: unknown): void } }; File: new (b: unknown[], n: string, o: { type: string }) => unknown }
    const d = new g.DataTransfer()
    d.items.add(new g.File([new Uint8Array([1, 2, 3])], 'sky.png', { type: 'image/png' }))
    d.items.add(new g.File([proj as string], 'patch.cw.json', { type: 'application/json' }))
    d.items.add(new g.File(['{ 깨진'], 'broken.cw.json', { type: 'application/json' }))
    return d
  }, [project] as const)
  const drop = card.getByTestId('ref-drop')
  await drop.dispatchEvent('dragover', { dataTransfer: dt })
  await drop.dispatchEvent('drop', { dataTransfer: dt })
  const list = card.getByRole('list', { name: '붙인 참고 자료' })
  await expect(list.getByRole('listitem')).toHaveCount(5)
  await expect(list.getByRole('listitem').nth(2)).toHaveAccessibleName('사진 2 sky.png (2)') // 같은 이름은 구분
  await expect(list.getByRole('listitem', { name: '프로젝트 1 · 르네트 테이블 patch.cw.json' })).toContainText('읽음 · 근거 1개')
  await expect(list.getByRole('listitem', { name: '프로젝트 2 · 르네트 테이블 broken.cw.json' })).toContainText('못 읽음 · JSON으로 읽을 수 없어요')
  await expect(list.getByRole('listitem', { name: '영상 1 wind.mp4' }).getByRole('alert')).toContainText('쓸 수 없음')
  // 생성 전에 빼기: 사진 둘 다 → 남은 것 다시 매김 없음(사진이 없어짐)
  await list.getByRole('button', { name: '사진 1 빼기' }).click()
  await list.getByRole('button', { name: '사진 1 빼기' }).click() // 남은 사진이 이제 '사진 1'
  await expect(list.getByRole('listitem')).toHaveCount(3)
  await card.getByLabel('AI에게 만들게 할 작품').fill('프로젝트 1의 변조 구조를 소리에 써줘')
  await card.getByRole('button', { name: '만들게 하기' }).click()
  // 빠지는 자료 확인(수용 조건 3) — 아직 요청 안 감
  const confirm = card.getByRole('alertdialog', { name: '빠지는 참고 자료' })
  await expect(confirm).toContainText('영상 1 wind.mp4'); await expect(confirm).toContainText('프로젝트 2 · 르네트 테이블 broken.cw.json')
  expect(await page.evaluate(() => (globalThis as unknown as { __asks: unknown[] }).__asks.length)).toBe(0)
  await confirm.getByRole('button', { name: '빼고 만들기' }).click()
  await expect.poll(() => page.evaluate(() => (globalThis as unknown as { __asks: unknown[] }).__asks.length)).toBeGreaterThan(0)
  const ins = await page.evaluate(() => (globalThis as unknown as { __asks: { instruction: string }[] }).__asks[0]!.instruction)
  expect(ins).toContain('요청: 프로젝트 1의 변조 구조를 소리에 써줘')
  expect(ins).toContain('[project 1 · patch.cw.json]')
  expect(ins).toContain('발진기')
  expect(ins).not.toContain('broken.cw.json'); expect(ins).not.toContain('wind.mp4'); expect(ins).not.toContain('sky.png')
  expect(ins.length).toBeLessThanOrEqual(2000) // 데스크톱 다리 지시 상한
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
