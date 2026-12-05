/**
 * LIVE-BUILD-01(사용자 11-21 09:17 "만드는 도중에 계속 뭔가 조작을 하면은 내 프로그램 위에서 뭔가 생기고" · 09:20 "둘 다 하는 걸로 하자"):
 * 첫 짓기 — AI를 부르는 동안(답이 오기 전) ① 앱 안 Blender 장면이 결과 화면 전체에 떠 있고 ② AI의 MCP app_apply_steps가 앱 노드를 바로 넣고
 * 카드에 한 줄씩 보이며 ③ 최종 답은 남은 단계 없이 와도 바로 넣은 것을 확인해 띄우고 ④ 부름이 실패·끊겨도 그때까지 넣은 장면·노드가 작품에 남는다(실행 취소로 되돌림).
 * 등급: e2e-fake(진짜 앱 화면·검사·명령·Undo · 가짜 데스크톱: 모델 답·사이드카, MCP 도구 부름은 데스크톱 다리 대신 시험이 화면 듣기를 직접 부름 — real-ai 아님).
 */
import { expect, type Page } from '@playwright/test'
import { test } from './fixtures.ts'
import { installFakeBlend } from '../src/test/fake-blend-sidecar.ts'

type W = { creativeConnections: Record<string, unknown>; __release: (v: unknown) => void; __fail: (e: string) => void; __ask: (q: unknown) => Promise<{ ok: boolean; text?: string; error?: string }>; __asked: number; __fakeBlend: { log: { type: string }[] } }

async function fake(page: Page) {
  await page.addInitScript(installFakeBlend, {})
  await page.addInitScript(() => {
    const w = globalThis as unknown as W
    const boundary = { route: 'subscription-cli', paidApi: 'blocked', network: 'cli-own-service', tools: 'mcp-own-only', writes: 'own-places' }
    let listener: ((q: unknown) => void) | null = null, n = 0
    const waiting = new Map<number, (a: { ok: boolean; text?: string; error?: string }) => void>()
    w.__asked = 0
    // 데스크톱 app-work-main.cjs 대신: 화면 듣기에 묻고 답을 받음(같은 모양 { id, op, steps })
    w.__ask = (q) => new Promise((res) => { const id = ++n; waiting.set(id, res); listener!({ id, ...(q as object) }) })
    Object.assign(w.creativeConnections, {
      askLocalAI: () => Promise.reject(new Error('not in this test')),
      cancelLocalAI: () => Promise.resolve({ stopped: false }),
      onAppWorkAsk: (cb: (q: unknown) => void) => { listener = cb; return () => { listener = null } },
      appWorkAnswer: (a: { id: number; ok: boolean; text?: string; error?: string }) => { waiting.get(a.id)?.(a); waiting.delete(a.id); return Promise.resolve({ status: 'ok' }) },
      // 답은 시험이 놓을 때까지(짓는 동안을 붙잡아 둠)
      askLocalAIPlan: () => { w.__asked++; return new Promise((res, rej) => { w.__release = (v) => res({ model: 'cli:claude', boundary, content: JSON.stringify(v) }); w.__fail = (e) => rej(new Error(e)) }) },
    })
  })
}
const ask = (page: Page, q: unknown) => page.evaluate((q) => (globalThis as unknown as W).__ask(q), q)
const saved = (page: Page) => page.evaluate(() => localStorage.getItem('cw.autosave.v1') ?? '')

test('LIVE-BUILD-01 짓는 동안 장면이 결과 화면에 · AI가 앱 노드를 바로 넣음(카드에 한 줄) · 빈 단계 최종 답 → 바로 넣은 것을 띄움 · 카드 실행 취소 → 빈 작품', async ({ page }) => {
  await fake(page)
  await page.goto('/')
  await page.getByLabel('AI에게 만들게 할 작품').fill('낮게 숨 쉬는 소리')
  await page.getByRole('button', { name: '만들게 하기' }).click()
  const card = page.getByRole('region', { name: 'AI 짓기' })
  await expect(card).toContainText('작품을 짓고 있어요')
  await expect.poll(() => page.evaluate(() => (globalThis as unknown as W).__asked)).toBe(1)
  // ① 답이 오기 전인데 장면이 이미 결과 화면 전체에
  const stage = page.locator('section.blend-stage')
  await expect(stage).toHaveAttribute('data-blend-state', 'ready')
  await expect(stage).toHaveClass(/\bbig\b/)
  // ② AI의 도구 부름: 준비 → 넣기(검사 통과) → 진짜 id로 잇기 · 지어낸 노드는 거절(작품 그대로)
  expect((await ask(page, { op: 'ready' })).ok).toBe(true)
  const a = await ask(page, { op: 'apply', steps: [{ add: 'expr-voice', as: 'hum', label: 'e2e 실시간 숨', code: '0.2 * sin(2 * pi * 90 * t)' }] })
  expect(a.ok).toBe(true)
  const id = /"\$hum":"([^"]+)"/.exec(a.text ?? '')![1]!
  await expect(card.getByTestId('ai-build-live')).toContainText('앱 안: 노드 1개 더함')
  const bad = await ask(page, { op: 'apply', steps: [{ connect: { from: 'node-ghost.out', to: 'node-result.audio' } }] })
  expect(bad.ok).toBe(false); expect(bad.error).toContain('안 넣었어요')
  expect((await ask(page, { op: 'apply', steps: [{ connect: { from: `${id}.out`, to: 'node-result.audio' } }] })).ok).toBe(true)
  await expect(card.getByTestId('ai-build-live').locator('li')).toHaveCount(2)
  await expect.poll(() => saved(page), { timeout: 12_000 }).toContain('e2e 실시간 숨') // 답 전인데 작품에 들어 있음
  await page.screenshot({ path: 'test-results/ai-live-build-during.png' })
  // ③ 최종 답: 남은 단계 없음 + 요청 대응표는 진짜 id로
  await page.evaluate((id) => (globalThis as unknown as W).__release({ summary: '숨', steps: [], intent: [{ part: '낮은 숨', by: [id], behaves: 'changes' }] }), id)
  await expect(card).toContainText('Claude가 지은 작품을 화면에 띄웠어요')
  await expect(stage).toHaveAttribute('data-blend-state', 'ready')
  expect((await ask(page, { op: 'ready' })).ok).toBe(false) // 짓기가 끝나면 도구가 닫힘
  const opens = (await page.evaluate(() => (globalThis as unknown as W).__fakeBlend.log.map((r) => r.type))).filter((t) => t === 'open').length
  expect(opens).toBe(1) // 같은 사본을 다시 열지 않음(그사이 MCP로 고친 장면 보존)
  await card.getByRole('button', { name: /실행 취소/ }).click()
  await expect(card).toHaveCount(0)
  await expect(stage).toHaveCount(0)
  await expect.poll(async () => (await page.evaluate(() => (globalThis as unknown as W).__fakeBlend.log.map((r) => r.type))).at(-1)).toBe('close')
})

test('LIVE-BUILD-01 부름이 끊겨도(시간 초과) 그때까지 넣은 장면·노드가 작품에 남음 · 카드는 실패 이유', async ({ page }) => {
  await fake(page)
  await page.goto('/')
  await page.getByLabel('AI에게 만들게 할 작품').fill('끊기는 짓기')
  await page.getByRole('button', { name: '만들게 하기' }).click()
  const card = page.getByRole('region', { name: 'AI 짓기' })
  await expect.poll(() => page.evaluate(() => (globalThis as unknown as W).__asked)).toBe(1)
  await expect(page.locator('section.blend-stage')).toHaveAttribute('data-blend-state', 'ready')
  expect((await ask(page, { op: 'apply', steps: [{ add: 'expr-voice', as: 'hum', label: 'e2e 끊겨도 남는 숨', code: '0.1 * sin(2 * pi * 60 * t)' }] })).ok).toBe(true)
  await page.evaluate(() => (globalThis as unknown as W).__fail('Claude … 2700초 안에 답하지 않았어요'))
  await expect(card).toContainText('2700초')
  await expect(page.locator('section.blend-stage')).toHaveAttribute('data-blend-state', 'ready') // 장면은 그대로
  const log = await page.evaluate(() => (globalThis as unknown as W).__fakeBlend.log.map((r) => r.type))
  expect(log).not.toContain('close')
  await expect.poll(() => saved(page), { timeout: 12_000 }).toContain('e2e 끊겨도 남는 숨')
})

// ARRANGE-2(사용자 11-21 19:09 "아직 안된것 일단 구현하고" — Claude가 시퀀서 클립을 직접 놓음). 도구 부름은 화면의 진짜 듣기(answerWork)·진짜 편집 함수·진짜 명령을 거침(데스크톱 다리는 desktop/app-work-main.test.cjs).
test('ARRANGE-2 짓는 동안 AI가 app_music으로 트랙·클립을 놓음 → 음악 탭 편곡에 그 클립이 보임 · 틀린 부름은 거절 · 빈 단계 최종 답 → 지은 것으로 띄움 · 실행 취소로 사라짐', async ({ page }) => {
  await fake(page)
  await page.goto('/')
  await page.getByLabel('AI에게 만들게 할 작품').fill('킥과 베이스가 8마디 뒤에 바뀌는 곡')
  await page.getByRole('button', { name: '만들게 하기' }).click()
  const card = page.getByRole('region', { name: 'AI 짓기' })
  await expect.poll(() => page.evaluate(() => (globalThis as unknown as W).__asked)).toBe(1)
  expect((await ask(page, { op: 'ready' })).ok).toBe(true)
  const a = await ask(page, { op: 'music', ops: [
    { op: 'bpm', bpm: 120 }, { op: 'track', preset: 'kick', name: 'e2e 킥', as: 'k' }, { op: 'track', preset: 'bass', name: 'e2e 베이스', as: 'b' },
    { op: 'clip', track: '$k', start: 0, length: 32, steps: 'x...x...x...x...', as: 'a' },
    { op: 'clip', track: '$b', start: 16, length: 16, notes: [{ at: 0, dur: 1, pitch: 36 }, { at: 2, dur: 1, pitch: 43 }], content: 4 },
    { op: 'clip', track: '$k', start: 160, length: 8, steps: 'x.x.x.x.x.x.x.x.' },
  ] })
  expect(a.ok, a.error).toBe(true)
  await expect(card.getByTestId('ai-build-live')).toContainText('시퀀서:')
  const bad = await ask(page, { op: 'music', ops: [{ op: 'clip', track: 'ghost', start: 0, length: 4 }] })
  expect(bad.ok).toBe(false); expect(bad.error).toContain('없는 트랙')
  const read = JSON.parse((await ask(page, { op: 'read' })).text!) as { sequencer: { end: number; tracks: { name: string; clips: { start: number; length: number }[] }[] } }
  expect(read.sequencer.end).toBe(168) // 42마디 — 16스텝을 넘어 길게
  expect(read.sequencer.tracks.map((t) => [t.name, t.clips.map((c) => [c.start, c.length])])).toEqual([['e2e 킥', [[0, 32], [160, 8]]], ['e2e 베이스', [[16, 16]]]])
  await expect.poll(() => saved(page), { timeout: 12_000 }).toContain('e2e 베이스')
  // 최종 답: 남은 단계 없음 + 요청 대응표는 시퀀서 트랙 id로(앱이 그 트랙이 실제로 낼 음으로 확인)
  const ids = JSON.parse(/새 id: (\{[^\n]+\})/.exec(a.text ?? '')![1]!) as Record<string, string>
  await page.evaluate((ids) => (globalThis as unknown as W).__release({ summary: '킥과 베이스', steps: [], intent: [{ part: '킥', by: [ids.$k], behaves: 'periodic' }, { part: '베이스', by: [`track:${ids.$b}`], behaves: 'changes' }] }), ids)
  await expect(card).toContainText('Claude가 지은 작품을 화면에 띄웠어요')
  // 사람이 음악 탭에서 그 클립을 그대로 봄(직접 고칠 수 있는 같은 편곡)
  await page.getByRole('button', { name: '음악', exact: true }).click()
  await expect(page.locator('[data-arr-clip]')).toHaveCount(3)
  await expect(page.locator('.arr')).toHaveAttribute('data-end-tick', String(168 * 3840))
  await page.screenshot({ path: 'test-results/ai-music-build.png' })
})

test('AI-MUSIC-KEEP-01 AI가 app_music으로 지은 시퀀서는 최종 답에 Blender 단계가 있어도 예제 음악으로 덮이지 않음(그 음악에 박 → 장면 입력을 이음)', async ({ page }) => {
  await fake(page)
  await page.goto('/')
  await page.getByLabel('AI에게 만들게 할 작품').fill('킥에 맞춰 벌어지는 가지')
  await page.getByRole('button', { name: '만들게 하기' }).click()
  const card = page.getByRole('region', { name: 'AI 짓기' })
  await expect.poll(() => page.evaluate(() => (globalThis as unknown as W).__asked)).toBe(1)
  const a = await ask(page, { op: 'music', ops: [{ op: 'track', preset: 'kick', name: 'e2e 킥', as: 'k' }, { op: 'clip', track: '$k', start: 0, length: 32, steps: 'x...x...x...x...' }, { op: 'clip', track: '$k', start: 64, length: 16, steps: 'x.x.x.x.x.x.x.x.' }] })
  expect(a.ok, a.error).toBe(true)
  const ids = JSON.parse(/새 id: (\{[^\n]+\})/.exec(a.text ?? '')![1]!) as Record<string, string>
  await page.evaluate((ids) => (globalThis as unknown as W).__release({ summary: '킥과 가지', steps: [{ blender: { edits: [{ op: 'mod-add', object: 'Tree', type: 'SUBSURF', name: 'Smooth' }], beat: { track: 'kick', min: 0.1, max: 0.9 } } }], intent: [{ part: '킥', by: [ids.$k], behaves: 'periodic' }] }), ids)
  await expect(card).toContainText('화면에 띄웠어요')
  await expect.poll(() => saved(page), { timeout: 12_000 }).toContain('Smooth')
  const doc = await saved(page)
  expect(doc).toContain('e2e 킥') // AI가 지은 트랙이 그대로
  await page.getByRole('button', { name: '음악', exact: true }).click()
  await expect(page.locator('[data-arr-clip]')).toHaveCount(2) // 예제 음악(여러 트랙)으로 바뀌지 않음
})

test('SEQ-LINK-01 시작 카드에 "Renat 음악(시퀀서)" 고르기 · AI가 app_music으로 지은 시퀀서의 박·음이 끝나면 TD·Max로 이어짐(beat·note) · 시퀀서 화면에 그 출력 · 실행 취소 한 번에 짓기 전으로', async ({ page }) => {
  await fake(page)
  await page.goto('/')
  const pick = page.getByRole('group', { name: '쓸 프로그램' })
  await pick.getByRole('checkbox', { name: 'Claude가 알아서' }).uncheck()
  await expect(pick.getByRole('checkbox', { name: 'Renat 음악(시퀀서)' })).toBeChecked()
  await pick.getByRole('checkbox', { name: 'Blender' }).uncheck(); await pick.getByRole('checkbox', { name: 'Pure Data' }).uncheck()
  await page.getByLabel('AI에게 만들게 할 작품').fill('킥에 맞춰 번쩍이고 베이스 음을 따라가는 작품')
  await page.getByRole('button', { name: '만들게 하기' }).click()
  const card = page.getByRole('region', { name: 'AI 짓기' })
  await expect.poll(() => page.evaluate(() => (globalThis as unknown as W).__asked)).toBe(1)
  expect((await ask(page, { op: 'ready' })).ok).toBe(true)
  const a = await ask(page, { op: 'music', ops: [{ op: 'bpm', bpm: 120 }, { op: 'track', preset: 'bass', name: 'bass', as: 'b' }, { op: 'track', preset: 'kick', name: 'kick', as: 'k' }, { op: 'pattern', track: '$k', steps: 'x...x...x...x...' }, { op: 'pattern', track: '$b', steps: { hits: [0, 8], length: 16, pitch: { '0': 36, '8': 43 } } }] })
  expect(a.ok, a.error).toBe(true)
  const ids = JSON.parse(/새 id: (\{[^\n]+\})/.exec(a.text ?? '')![1]!) as Record<string, string>
  await page.evaluate((ids) => (globalThis as unknown as W).__release({ summary: '킥과 베이스', steps: [], intent: [{ part: '킥', by: [ids.$k], behaves: 'periodic' }, { part: '베이스', by: [ids.$b], behaves: 'periodic' }] }), ids)
  await expect(card).toContainText('Claude가 지은 작품을 화면에 띄웠어요')
  const outs = () => page.evaluate(() => { const r = JSON.parse(localStorage.getItem('cw.autosave.v1') ?? '{}') as { project?: string }; const m = (r.project ? JSON.parse(r.project) : {}).music as { outs?: unknown[]; tracks?: { id: string; name: string }[] } | undefined; return { outs: (m?.outs ?? []) as { app: string; name: string; what: string; track: string }[], tracks: m?.tracks ?? [] } })
  await expect.poll(async () => (await outs()).outs.map((o) => `${o.app}:${o.name}:${o.what}`).sort(), { timeout: 12_000 }).toEqual(['max:beat:gate', 'max:note:pitch', 'touchdesigner:beat:gate', 'touchdesigner:note:pitch'])
  const o = await outs(), name = (id: string) => o.tracks.find((t) => t.id === id)?.name
  expect(o.outs.filter((x) => x.name === 'beat').every((x) => name(x.track) === 'kick')).toBe(true)
  expect(o.outs.filter((x) => x.name === 'note').every((x) => name(x.track) === 'bass')).toBe(true)
  await expect(card).toContainText('시퀀서 → touchdesigner·max (beat·note · 소리 크기·대역)')
  expect(await page.evaluate(() => { const r = JSON.parse(localStorage.getItem('cw.autosave.v1') ?? '{}') as { project?: string }; return (JSON.parse(r.project ?? '{}') as { music?: { bands?: unknown } }).music?.bands })).toEqual({ to: ['touchdesigner', 'max'] }) // BAND-LINK-01: 같은 프로그램으로 소리 크기·대역도
  // 사람이 시퀀서 화면에서 그 출력을 그대로 봄(고치고 끌 수 있는 같은 출력 — SEQ-OUT-01 화면)
  await page.getByRole('button', { name: '음악', exact: true }).click()
  const seqOuts = page.getByRole('region', { name: 'Seq outputs' }).locator('code')
  await expect(seqOuts).toHaveCount(4)
  await expect(seqOuts.filter({ hasText: '/cw/seq/beat' })).toHaveCount(2)
  await page.screenshot({ path: 'test-results/seq-link.png' })
  // 카드의 실행 취소 = 짓기 전(빈 작품) — 잇기 칸까지 함께(판 번호가 잇기 칸까지 맞춰져야 이 단추가 보임)
  await page.getByRole('button', { name: '결과', exact: true }).click()
  await card.getByRole('button', { name: '실행 취소(빈 작품으로)' }).click()
  await expect(card).toHaveCount(0)
  await expect(page.getByRole('region', { name: '시작' })).toBeVisible()
  await page.getByRole('button', { name: '음악', exact: true }).click()
  await expect(page.getByRole('region', { name: 'Seq outputs' }).locator('code')).toHaveCount(0) // 잇기 칸도 함께 되돌아감(화면의 작품 — 자동 저장 글은 늦게 쓰일 수 있음)
})
