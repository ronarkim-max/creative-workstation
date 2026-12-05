/**
 * AI-FIRST-SCENE-01(PC 실측 11-19 22:19 · 22:25): 첫 짓기 — 앱 안 Blender에 열린 장면이 없으면 AI를 부르기 **전에** 예제 사본을 연다(Blender MCP가 그 장면을 씀) ·
 * 카드에 연 장면 한 줄 · 장면은 작품에 '장면 노드'로 함께 들어감 · 카드의 실행 취소 → 빈 작품 · 사이드카 사본 닫힘 · 시작 카드가 다시 보임 ·
 * 카드가 떠 있는 동안 '저장하지 않은 작업' 복구 질문은 접혀 있다가 카드를 닫으면 다시(그사이 자동 저장되면 기존 규칙대로 '직전 작업'에서 되찾음).
 * 등급: e2e-fake(진짜 앱 화면·검사·명령·Undo · 가짜 데스크톱: 모델 답·MCP 기록·사이드카 — 실제 Blender 아님 · 진짜 bpy는 integrations/tests/test_blender_close.py).
 */
import { expect, type Page } from '@playwright/test'
import { test } from './fixtures.ts'
import { installFakeBlend } from '../src/test/fake-blend-sidecar.ts'

const ANSWER = { summary: '숨 쉬는 소리', steps: [
  { add: 'audio', as: 'hum', label: 'e2e 낮은 숨' }, { connect: { from: '$hum.out', to: 'node-result.audio' } },
], intent: [{ part: '낮은 숨', by: ['$hum'], behaves: 'changes' }] }

async function fake(page: Page, answer: unknown = ANSWER, blend: { gpu?: string } = {}, mcp = false) {
  await page.addInitScript(installFakeBlend, blend)
  await page.addInitScript(([answer, mcp]) => {
    const w = globalThis as unknown as Record<string, unknown> & { creativeConnections: Record<string, unknown>; __fakeBlend: { log: { type: string }[]; mcpAdd(n: string): void }; __order: string[] }
    w.__order = []
    const boundary = { route: 'subscription-cli', paidApi: 'blocked', network: 'cli-own-service', tools: 'mcp-own-only', writes: 'own-places' }
    // 데스크톱 ai-mcp.cjs처럼: 부를 때 사이드카에 열린 장면이 있었으면 blender를 씀 — 그 순간을 기록
    let sceneAtAsk = false
    const opened = () => { const log = w.__fakeBlend.log; let o = false; for (const r of log) { if (r.type === 'open') o = true; if (r.type === 'close') o = false } return o }
    Object.assign(w.creativeConnections, {
      askLocalAI: () => Promise.reject(new Error('not in this test')),
      aiModels: () => Promise.resolve({ status: 'ok', at: 0, models: [], ollama: { status: 'off', note: '' }, laya: { status: 'off', note: '' }, roles: { plan: { pick: 'auto', model: 'cli:claude', by: 'auto', why: '시험' } } }),
      cancelLocalAI: () => Promise.resolve({ stopped: false }),
      askLocalAIPlan: () => { sceneAtAsk = opened(); if (mcp && sceneAtAsk) w.__fakeBlend.mcpAdd('AI_Tower') // AI-BLEND-KEEP-01: AI가 MCP로 장면을 고친 것처럼(메모리 장면만)
 w.__order.push(`ask:${sceneAtAsk ? 'scene' : 'none'}`); return Promise.resolve({ model: 'cli:claude', boundary, content: JSON.stringify(answer) }) },
      aiMcpLast: () => Promise.resolve(sceneAtAsk ? { used: true, servers: { blender: { ok: true, route: 'installed-mcp' } }, calls: 2, writes: { blender: mcp ? 1 : 0, td: 0, max: 0 }, undone: false } : { used: false, why: '앱 안 Blender에 열린 3D 장면이 없어요' }),
    })
  }, [answer, mcp] as const)
}
const blendLog = (page: Page) => page.evaluate(() => (globalThis as unknown as { __fakeBlend: { log: { type: string }[] } }).__fakeBlend.log.map((r) => r.type))

test('AI-FIRST-SCENE-01 장면 없이 만들게 하기 → 예제 사본이 AI 부르기 전에 열림 · MCP 줄에 Blender · 카드 실행 취소 → 빈 작품·사본 닫힘·시작 카드 다시', async ({ page }) => {
  await fake(page)
  await page.goto('/')
  await page.getByLabel('AI에게 만들게 할 작품').fill('낮게 숨 쉬는 소리')
  await page.getByRole('button', { name: '만들게 하기' }).click()
  const card = page.getByRole('region', { name: 'AI 짓기' })
  await expect(card).toContainText('Claude가 지은 작품을 화면에 띄웠어요')
  const order = await page.evaluate(() => (globalThis as unknown as { __order: string[] }).__order)
  expect(order.length).toBeGreaterThan(0); expect(order.every((x) => x === 'ask:scene')).toBe(true) // 모든 부름 전에 장면이 열려 있었음
  // 사용자 11-21 14:30(예제 장면을 없애고 "클로드가 만든 결과물을 화면에"): 첫 짓기는 빈 장면(예제 empty)에서만
  await expect(card.getByTestId('ai-build-scene')).toContainText('3D: 빈 장면 열음')
  expect(await page.evaluate(() => (globalThis as unknown as { __blendImports?: unknown[] }).__blendImports)).toEqual([{ example: 'empty' }])
  await expect(card.getByTestId('ai-mcp-line')).toContainText('MCP: 앱 안 Blender')
  // 장면이 작품에 장면 노드로(실행 취소 한 칸에 함께) — 같은 사본을 다시 열지 않음(그사이 MCP로 고친 장면 보존)
  const doc = () => page.evaluate(() => (globalThis as unknown as { __cwStore?: { getSnapshot(): { document: { composition: { nodeOrder: string[]; nodes: Record<string, { blend?: unknown }> } } } } }).__cwStore?.getSnapshot().document.composition)
  const kinds = async () => { const c = await doc(); return c ? c.nodeOrder.map((id) => (c.nodes[id]!.blend ? 'blend' : 'other')) : null }
  if (await doc()) expect(await kinds()).toContain('blend')
  await expect.poll(async () => (await blendLog(page)).filter((t) => t === 'open').length).toBe(1)
  await page.screenshot({ path: 'test-results/ai-first-scene-applied.png' })
  await card.getByRole('button', { name: /실행 취소/ }).click()
  await expect(card).toHaveCount(0)
  await expect.poll(async () => (await blendLog(page)).at(-1)).toBe('close') // 빈 작품 = 빈 Blender
  if (await doc()) expect(await kinds()).not.toContain('blend')
  await expect(page.getByRole('region', { name: '시작' })).toBeVisible() // 시작 카드가 다시
  await expect(page.getByLabel('AI에게 만들게 할 작품')).toBeVisible()
})

test('AI-FIRST-SCENE-01 짓기 카드가 떠 있는 동안 \'저장하지 않은 작업\' 복구 질문은 접힘 · 닫으면 다시', async ({ page }) => {
  await fake(page)
  // 지난번 저장 안 한 작업(자동 저장 기록)을 남겨 복구 질문이 뜨게
  await page.goto('/')
  await page.getByLabel('AI에게 만들게 할 작품').fill('낮게 숨 쉬는 소리')
  await page.getByRole('button', { name: '만들게 하기' }).click()
  const card = page.getByRole('region', { name: 'AI 짓기' })
  await expect(card).toContainText('Claude가 지은 작품을 화면에 띄웠어요')
  await card.getByRole('button', { name: '닫기' }).click()
  await expect.poll(() => page.evaluate(() => (JSON.parse(localStorage.getItem('cw.autosave.v1') ?? 'null') as { dirty: boolean } | null)?.dirty), { timeout: 8000 }).toBe(true) // 자동 저장이 '저장 안 함'으로 남음
  await page.reload()
  const recovery = page.getByRole('alertdialog', { name: '저장하지 않은 작업 복구' })
  await expect(recovery).toBeVisible()
  await page.getByLabel('AI에게 만들게 할 작품').fill('낮게 숨 쉬는 소리 다시')
  await page.getByRole('button', { name: '만들게 하기' }).click()
  await expect(card).toBeVisible()
  await expect(recovery).toHaveCount(0) // 카드 위에 겹치지 않음
  await expect(card).toContainText('Claude가 지은 작품을 화면에 띄웠어요')
  await card.getByRole('button', { name: '닫기' }).click()
  // 카드를 닫으면 다시 — 단, 그사이 새 작품이 자동 저장되면 기존 규칙(PROJECT-RECOVERY-01)대로 복구 작업은 '직전 작업'으로 옮겨져 거기서 되찾음(어느 쪽이든 잃지 않음)
  // LIVE-BUILD-01: 짓는 동안 장면이 먼저 작품에 들어가 자동 저장이 그사이 일어나므로 보통 '직전 작업' 쪽 — 그 단추는 결과 보기에서 도구 띠와 함께 숨으므로 구조 보기에서 확인
  const prev = page.getByRole('button', { name: '직전 작업', exact: true })
  await expect.poll(async () => (await recovery.isVisible()) || !!(await page.evaluate(() => localStorage.getItem('cw.autosave.previous.v1')))).toBe(true)
  if (!(await recovery.isVisible())) { await page.getByRole('navigation', { name: '보기 방식' }).getByRole('button', { name: '구조', exact: true }).click(); await expect(prev).toBeVisible() }
})

test('AI-SHOW-BLEND-01 Blender 단계가 실패해도 미리 연 장면은 작품에 · 결과 화면 전체가 내장 Blender(MOCK 아님) · 저절로 실제 그림(Solid · 칸 픽셀 크기) · 최종 렌더(Cycles) · 작게', async ({ page }) => {
  // 사용자 11-20 23:03 "클로드가 블렌더로 만든 거 안 떠 … 결과창에 그냥 그 MOCK만 떠": 전에는 Blender 단계가 장면을 가져간 뒤 실패하면 장면을 잃었고, 장면은 오른쪽 아래 작은 칸이었음
  const bad = { ...ANSWER, steps: [...ANSWER.steps, { blender: { edits: [{ op: 'mod-add', object: 'Tree', type: 'WAVE', name: 'GeometryNodes' }] } }] }
  await fake(page, bad)
  await page.goto('/')
  await page.getByLabel('AI에게 만들게 할 작품').fill('나무가 숨 쉬는 소리')
  await page.getByRole('button', { name: '만들게 하기' }).click()
  const card = page.getByRole('region', { name: 'AI 짓기' })
  await expect(card).toContainText('Claude가 지은 작품을 화면에 띄웠어요')
  await expect(card.locator('li[data-status="failed"]')).toContainText('구조 편집을 못 지어요') // 실패 이유는 그대로
  const stage = page.locator('section.blend-stage')
  await expect(stage).toHaveClass(/\bbig\b/)
  await expect(stage).toHaveAttribute('data-blend-state', 'ready')
  const [s, p] = [(await stage.boundingBox())!, (await page.locator('.stage-picture').first().boundingBox())!]
  expect(s.width).toBeGreaterThan(p.width - 2); expect(s.height).toBeGreaterThan(p.height - 2) // 결과 화면 전체
  await expect(page.locator('.mock-badge')).toContainText('내장 Blender 실제 장면')
  await expect(page.locator('.mock-badge')).not.toContainText('MOCK')
  await card.getByRole('button', { name: '닫기' }).click()
  // BLEND-QUALITY-01(사용자 11-21 09:22 "일반 블렌더에서 보는 것처럼"): 장면이 멈추면 저절로 내장 Blender 실제 그림(Solid) — 칸의 실제 픽셀 크기로
  await expect(stage).toHaveAttribute('data-blend-picture', 'render', { timeout: 15_000 })
  const kind = page.getByTestId('blend-picture-kind')
  const [cw, ch] = (await stage.getAttribute('data-blend-size'))!.split('x').map(Number), dpr = await page.evaluate(() => Math.min(3, (globalThis as unknown as { devicePixelRatio?: number }).devicePixelRatio || 1))
  await expect(kind).toHaveAttribute('data-blend-engine', 'BLENDER_WORKBENCH')
  await expect(kind).toHaveAttribute('data-blend-shot', `solid:${Math.round(cw! * dpr)}x${Math.round(ch! * dpr)}`)
  await expect(kind).toContainText(`Solid ${Math.round(cw! * dpr)}×${Math.round(ch! * dpr)}`)
  await page.waitForTimeout(1500)
  await expect(kind).toHaveAttribute('data-blend-engine', 'BLENDER_WORKBENCH') // 소프트웨어 그리기(가짜 = SOFTWARE)면 EEVEE를 저절로 이어 하지 않음
  const renders = await page.evaluate(() => (globalThis as unknown as { __fakeBlend: { log: { type: string; out?: string; engine?: string }[] } }).__fakeBlend.log.filter((r) => r.type === 'render').map((r) => `${r.engine}:${r.out!.split('-')[0]}`))
  expect(renders).toEqual(['WORKBENCH:view']) // 한 번만(같은 장면을 되풀이해 그리지 않음)
  await stage.getByRole('button', { name: '최종 렌더', exact: true }).click()
  await expect(kind).toHaveAttribute('data-blend-engine', 'CYCLES', { timeout: 15_000 })
  await expect(kind).toContainText('최종 Cycles')
  expect(await page.evaluate(() => (globalThis as unknown as { __fakeBlend: { log: { type: string; engine?: string; samples?: number }[] } }).__fakeBlend.log.filter((r) => r.type === 'render').at(-1))).toMatchObject({ engine: 'CYCLES', samples: 128 })
  await page.screenshot({ path: 'test-results/ai-show-blend-big.png' })
  await stage.getByRole('button', { name: '메시 보기' }).click()
  await expect(stage).toHaveAttribute('data-blend-picture', 'mesh')
  await stage.getByRole('button', { name: '작게' }).click()
  await expect(stage).not.toHaveClass(/\bbig\b/)
  expect((await stage.boundingBox())!.width).toBeLessThan(400)
  await stage.getByRole('button', { name: '크게' }).click()
  await expect(stage).toHaveClass(/\bbig\b/)
})

test('BLEND-QUALITY-01 GPU로 그리는 PC: Solid 다음 저절로 재질 보기(EEVEE) · 칸 크기가 바뀌면 그 크기로 Solid부터 다시', async ({ page }) => {
  await fake(page, ANSWER, { gpu: 'NVIDIA' })
  await page.goto('/')
  await page.getByLabel('AI에게 만들게 할 작품').fill('나무가 숨 쉬는 소리')
  await page.getByRole('button', { name: '만들게 하기' }).click()
  const card = page.getByRole('region', { name: 'AI 짓기' })
  await expect(card).toContainText('Claude가 지은 작품을 화면에 띄웠어요')
  await card.getByRole('button', { name: '닫기' }).click()
  const stage = page.locator('section.blend-stage'), kind = page.getByTestId('blend-picture-kind')
  await expect(kind).toHaveAttribute('data-blend-engine', 'BLENDER_EEVEE', { timeout: 15_000 })
  await expect(kind).toContainText('EEVEE')
  const engines = () => page.evaluate(() => (globalThis as unknown as { __fakeBlend: { log: { type: string; engine?: string }[] } }).__fakeBlend.log.filter((r) => r.type === 'render').map((r) => r.engine))
  expect(await engines()).toEqual(['WORKBENCH', 'EEVEE'])
  // 창 크기가 바뀌면 새 크기로 다시(옛 그림을 늘려 보이지 않음) · 같은 장면·같은 크기는 다시 그리지 않음
  const before = await stage.getAttribute('data-blend-size'), vp = page.viewportSize()!
  await page.setViewportSize({ width: vp.width - 160, height: vp.height - 60 })
  await expect(stage).not.toHaveAttribute('data-blend-size', before!)
  await expect.poll(engines, { timeout: 15_000 }).toEqual(['WORKBENCH', 'EEVEE', 'WORKBENCH', 'EEVEE'])
})

test('AI-BLEND-KEEP-01 AI가 MCP로 고친 장면 → 짓기 끝에 새 사본으로 떠 둬 작품에(다시 켜져도 남음) · 카드 실행 취소 → 빈 작품·사본 닫힘', async ({ page }) => {
  await fake(page, ANSWER, {}, true)
  await page.goto('/')
  await page.getByLabel('AI에게 만들게 할 작품').fill('어둠 속 탑')
  await page.getByRole('button', { name: '만들게 하기' }).click()
  const card = page.getByRole('region', { name: 'AI 짓기' })
  await expect(card).toContainText('작품에 남김')
  type F = { log: { type: string; snapshot?: boolean; path?: string }[]; state(): { added: { name: string }[] }; restart(): void; files: Map<string, unknown> }
  const saves = await page.evaluate(() => (globalThis as unknown as { __fakeBlend: F }).__fakeBlend.log.filter((r) => r.type === 'save').map((r) => r.snapshot ?? false))
  expect(saves).toEqual([true]) // 떠 두기 한 번(열린 사본에 저장하지 않음)
  // 작품이 떠 둔 사본을 엶 → 다시 켜져도(마지막으로 연 사본 다시 열기) AI_Tower가 남음
  await expect.poll(() => page.evaluate(() => (globalThis as unknown as { __fakeBlend: F }).__fakeBlend.log.filter((r) => r.type === 'open').at(-1)?.path ?? '')).toMatch(/^[0-9a-f]{64}\.blend$/)
  await page.evaluate(() => (globalThis as unknown as { __fakeBlend: F }).__fakeBlend.restart())
  await expect.poll(() => page.evaluate(() => (globalThis as unknown as { __fakeBlend: F }).__fakeBlend.state().added.map((a) => a.name))).toContain('AI_Tower')
  await expect(card.getByRole('button', { name: /실행 취소/ })).toBeVisible() // 카드 판 번호가 떠 두기 뒤로 맞춰져 단추가 그대로
  await card.getByRole('button', { name: /실행 취소/ }).click()
  await expect(card).toHaveCount(0)
  await expect.poll(async () => (await blendLog(page)).at(-1)).toBe('close') // 빈 작품 = 빈 Blender(떠 두기까지 함께 되돌림)
  await expect(page.getByRole('region', { name: '시작' })).toBeVisible()
})
