/**
 * CMO-CAND(사용자 2026-11-26 06:0x "코드로"): Code Mode 후보에 시작 조각(recipe)·시퀀서(music)·앱 안 Pd 트랙 글이 같이 들어가고,
 * 사람이 기존 AI 카드에서 검토 → 채택 = 작품 명령 한 칸 → 결과가 바뀜(노드·시퀀서 트랙·Pd 트랙 패치) → Ctrl+Z 한 번에 모두 원래.
 * 등급: e2e-fake — 진짜 앱 화면·카드·planFromAI·applyMusicOps·pdProblems·DocumentStore·runGrouped·Ctrl+Z·화면 Pd 다리(answerAsk 'patch') /
 * 가짜 데스크톱(AI 부름·broker·appPdTx가 만든 후보를 시험이 같은 모양 질문으로 보냄). 데스크톱 제품 길(진짜 broker·worker·pd-serve 거래)은 desktop/cm-candidates.test.cjs.
 */
import { expect, type Page } from '@playwright/test'
import { test } from './fixtures.ts'
import { installFakeBlend } from '../src/test/fake-blend-sidecar.ts'

type A = { ok: boolean; text?: string; error?: string; [k: string]: unknown }
type Act = { action: string; runId?: string; parts?: string[] }
type Cand = { steps: unknown[]; music: unknown[]; pd: { patch: string; expect: string; track: string | null } | null }
type W = { creativeConnections: Record<string, unknown>; __ask: (q: unknown) => Promise<A>; __pdAsk: (q: unknown) => Promise<A>; __push: (x: unknown) => void; __acts: Act[]; __runs: Record<string, { cand: Cand; base: string; view: Record<string, unknown> }>; __pdResync?: { status: string; detail: string } }

async function fake(page: Page) {
  await page.addInitScript(installFakeBlend, {}) // 데스크톱 연결 모양(다른 Code Mode e2e와 같은 바탕)
  await page.addInitScript(() => {
    const w = globalThis as unknown as W
    let listener: ((q: unknown) => void) | null = null, cmListener: ((x: unknown) => void) | null = null, pdListener: ((q: unknown) => void) | null = null, n = 0
    const waiting = new Map<number, (a: A) => void>()
    w.__ask = (q) => new Promise((res) => { const id = ++n; waiting.set(id, res); listener!({ id, ...(q as object) }) })
    w.__pdAsk = (q) => new Promise((res) => { const id = ++n; waiting.set(id, res); pdListener!({ id, ...(q as object) }) })
    w.__acts = []; w.__runs = {}
    w.__push = (x) => cmListener?.(x)
    Object.assign(w.creativeConnections, {
      onAppWorkAsk: (cb: (q: unknown) => void) => { listener = cb; return () => { listener = null } },
      appWorkAnswer: (a: A & { id: number }) => { waiting.get(a.id)?.(a); waiting.delete(a.id); return Promise.resolve({ status: 'ok' }) },
      onPdFudi: () => () => {},
      onPdAsk: (cb: (q: unknown) => void) => { pdListener = cb; return () => { pdListener = null } },
      pdAnswer: (a: A & { id: number }) => { waiting.get(a.id)?.(a); waiting.delete(a.id); return Promise.resolve({ status: 'ok' }) },
      onCmRun: (cb: (x: unknown) => void) => { cmListener = cb; return () => { cmListener = null } },
      // 가짜 데스크톱(cm-adopt-main → cm-run-tx commit 차례): 화면에 cm-commit(후보 전부) → 결과 보내기
      cmAdopt: async (a: Act) => {
        w.__acts.push(a)
        const run = a.runId ? w.__runs[a.runId] : undefined
        if (a.action === 'commit' && run) {
          const r = await w.__ask({ op: 'cm-commit', runId: a.runId, ...run.cand, baseRevision: run.base, label: 'Code Mode e2e', blender: null })
          const result = r.ok ? { status: 'ok', state: 'committed', text: r.text, ...(w.__pdResync ? { pdResync: w.__pdResync } : {}) } : { status: 'rejected', error: { detail: r.error } } // 채택 끝 번호 맞추기(cm-run-tx와 같은 모양 — 실패는 desktop/cm-pd-resync.test.cjs가 제품 길로)
          cmListener?.({ kind: 'run', run: { ...run.view, state: r.ok ? 'committed' : 'rolled-back' }, result })
          return result
        }
        return { status: 'ok' }
      },
    })
  })
}
const ask = (page: Page, q: unknown) => page.evaluate((q) => (globalThis as unknown as W).__ask(q), q)
const pdAsk = (page: Page, q: unknown) => page.evaluate((q) => (globalThis as unknown as W).__pdAsk(q), q)
type G = { revision: string; nodes: { id: string }[]; sequencer: { tracks: { id: string; sound: string }[] } | null }
const read = async (page: Page) => JSON.parse((await ask(page, { op: 'cm-read' })).text!) as G

test('CMO-CAND 화면: AI 후보(시작 조각·시퀀서·앱 안 Pd) → 카드 검토(작품 그대로) → 채택 = 한 칸(결과 바뀜) → Ctrl+Z 한 번에 모두 원래 · stale Pd 거절', async ({ page }) => {
  await fake(page)
  await page.goto('/')
  await expect.poll(async () => (await ask(page, { op: 'cm-revision' })).ok).toBe(true)
  await expect.poll(async () => (await pdAsk(page, { op: 'patch' })).ok).toBe(true)
  const g0 = await read(page)
  const pd0 = await pdAsk(page, { op: 'patch' })
  const tracks0 = g0.sequencer?.tracks.length ?? 0

  // AI가 만든 후보(데스크톱 run이 모은 것과 같은 모양): 단계 말 + 시작 조각 · 시퀀서 연산 · Pd 트랙 후보 글(pd-app-tx 거래가 만든 글)
  const cand: Cand = {
    steps: [{ disconnect: 'edge-particle-result' }, { disconnect: 'edge-audio-result' }, { recipe: { name: 'form-breath', params: { law: '0.5 + 0.5 * sin(2 * pi * 0.5 * t)' }, as: 'a' } }],
    music: [{ op: 'track', preset: 'kick', as: 'k' }, { op: 'pattern', track: '$k', steps: 'x...x...x...x...' }],
    pd: { patch: `${pd0.patch ? `${String(pd0.patch)}\n` : ''}obj 20 20 osc~ 220;\nobj 20 60 *~ 0.1;\nobj 20 100 dac~;\nconnect 0 0 1 0;\nconnect 1 0 2 0;`, expect: String(pd0.patch ?? ''), track: (pd0.track as string | null) ?? null },
  }
  const pv = await ask(page, { op: 'cm-preview', ...cand })
  expect(pv.ok, pv.error).toBe(true)
  const p = JSON.parse(pv.text!) as { summary: string; ops: unknown[]; aliases: string[]; music: { ops: number }; pd: { track: string } }
  expect(p.aliases).toEqual(expect.arrayContaining(['$a-law', '$a-voice', '$a-form']))
  expect(p.summary).toMatch(/시퀀서:.*앱 안 Pd 패치/)
  expect(await read(page)).toEqual(g0) // 미리 보기 = 작품 그대로

  const view = {
    runId: 'run_cand01', intent: '숨 쉬는 형태 + 킥 + Pd 사인', seed: 5, state: 'preview', codeSha: 'c0ffee', worker: { status: 'ok', error: null, logs: [] }, reason: null, rolledBack: null,
    diff: { blender: null, app: p.ops, appSummary: p.summary, pd: null }, parts: ['app'],
    wrote: [{ capability: 'app.recipe.apply', app: 'app', status: 'ok' }, { capability: 'app.music.apply', app: 'app', status: 'ok' }, { capability: 'pd.patch.apply', app: 'pd', status: 'ok' }],
    read: [], journal: [], derived: null,
  }
  await page.evaluate(([v, c, b]) => { (globalThis as unknown as W).__runs[(v as { runId: string }).runId] = { cand: c as Cand, base: b as string, view: v as Record<string, unknown> } }, [view, cand, g0.revision] as const)
  await page.evaluate((v) => (globalThis as unknown as W).__push({ kind: 'run', run: v }), view)
  const card = page.getByRole('region', { name: 'Code Mode 후보' })
  await expect(card).toBeVisible()
  await expect(card).toContainText('작품 후보:')
  await expect(card).toContainText('시퀀서:')
  await expect(card).toContainText('앱 안 Pd 패치')
  await expect(card.getByTestId('cm-wrote')).toContainText('pd.patch.apply(ok)')
  await page.screenshot({ path: test.info().outputPath('cmcand-card-preview.png') })

  // 사용자 11-26 09:2x 답 4: 설치한 Pd MCP 번호 맞추기가 실패해도 채택은 그대로 · 카드에 이유(사람 조작 변화 없음 — 같은 '채택' 단추)
  await page.evaluate(() => { (globalThis as unknown as W).__pdResync = { status: 'failed', detail: '번호 맞추기 실패 — Pd MCP 답 없음' } })
  await card.getByRole('button', { name: '채택', exact: true }).click()
  await expect(card.getByTestId('cm-run')).toHaveAttribute('data-state', 'committed')
  await expect(card.getByTestId('cm-note')).toContainText('작품에 넣었어요 — 실행 취소 한 칸')
  await expect(card.getByTestId('cm-note')).toContainText('번호 맞추기 실패 — Pd MCP 답 없음')
  const g1 = await read(page)
  expect(g1.nodes.length).toBeGreaterThan(g0.nodes.length) // 시작 조각 노드
  expect(g1.sequencer!.tracks.length).toBe(tracks0 + (pd0.track ? 1 : 2)) // 킥 트랙(+ Pd 트랙이 없었으면 새 Pd 트랙)
  expect(g1.sequencer!.tracks.some((t) => t.sound === 'pd')).toBe(true)
  const pd1 = await pdAsk(page, { op: 'patch' }) // 화면 Pd 다리가 보는 트랙 = 채택한 트랙
  expect(String(pd1.patch)).toContain('osc~ 220')
  await page.screenshot({ path: test.info().outputPath('cmcand-committed.png') })

  await page.locator('body').click({ position: { x: 5, y: 5 } })
  await page.keyboard.press('Control+z')
  await expect.poll(async () => (await read(page)).nodes.length).toBe(g0.nodes.length)
  const g2 = await read(page)
  expect(g2.sequencer?.tracks.length ?? 0).toBe(tracks0)
  expect(String((await pdAsk(page, { op: 'patch' })).patch ?? '')).toBe(String(pd0.patch ?? ''))

  // stale: 후보의 시작 글과 지금 Pd 글이 다르면(사람이 그새 고침) 덮지 않음
  const stale = await ask(page, { op: 'cm-commit', runId: 'run_cand02', steps: [], music: [], pd: { patch: 'obj 0 0 osc~ 1;', expect: 'obj 0 0 다른글;', track: pd0.track ?? null }, baseRevision: null, blender: null })
  expect(stale.ok).toBe(false)
  expect(stale.error).toMatch(/stale|expect/)
  expect((await read(page)).sequencer?.tracks.length ?? 0).toBe(tracks0)
})
