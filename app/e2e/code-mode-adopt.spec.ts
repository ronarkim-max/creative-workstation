/**
 * CODE-MODE-HYBRID-01 CM-06 — 사람 채택 화면: Code Mode run의 미리 보기(실제 diff·쓴 곳·journal)가 **기존 AI 카드 꼴**에 뜨고,
 * 사람이 부분 채택(작품만) → 작품 실행 취소 한 칸 → Ctrl+Z 한 번에 원래 · 실험(seed 3개 + 실패 1개)의 lineage·이유가 같은 카드에.
 * 등급: e2e-fake — 진짜 앱 화면·카드·planFromAI·DocumentStore·runGrouped·Ctrl+Z / 가짜 데스크톱(cm-adopt IPC와 run 상태 기계의 commit 차례를
 * 시험이 흉내: parts에 Blender가 없으면 사이드카 revert → 'cm-commit' 질문 → 채택 결과 보내기). 진짜 bpy·진짜 Pd로 같은 차례는 desktop/cm-create.test.cjs.
 */
import { expect, type Page } from '@playwright/test'
import { test } from './fixtures.ts'
import { installFakeBlend } from '../src/test/fake-blend-sidecar.ts'

type A = { ok: boolean; text?: string; error?: string }
type Act = { action: string; runId?: string; parts?: string[]; jobId?: string; candidateId?: string }
type W = { creativeConnections: Record<string, unknown>; __ask: (q: unknown) => Promise<A>; __scene: { hash: string; reverts: number[] }; __push: (x: unknown) => void; __acts: Act[]; __runs: Record<string, { steps: unknown[]; base: string; view: Record<string, unknown> }> }

async function fake(page: Page) {
  await page.addInitScript(installFakeBlend, {})
  await page.addInitScript(() => {
    const w = globalThis as unknown as W
    let listener: ((q: unknown) => void) | null = null, cmListener: ((x: unknown) => void) | null = null, n = 0
    const waiting = new Map<number, (a: A) => void>()
    w.__ask = (q) => new Promise((res) => { const id = ++n; waiting.set(id, res); listener!({ id, ...(q as object) }) })
    w.__scene = { hash: 'H0', reverts: [] }
    w.__acts = []; w.__runs = {}
    w.__push = (x) => cmListener?.(x)
    const cc = w.creativeConnections as { blendRequest?: (r: { type: string; action?: string; entry?: number; id: number; gen: unknown }) => Promise<unknown> }
    const inner = cc.blendRequest
    Object.assign(w.creativeConnections, {
      onAppWorkAsk: (cb: (q: unknown) => void) => { listener = cb; return () => { listener = null } },
      appWorkAnswer: (a: A & { id: number }) => { waiting.get(a.id)?.(a); waiting.delete(a.id); return Promise.resolve({ status: 'ok' }) },
      onCmRun: (cb: (x: unknown) => void) => { cmListener = cb; return () => { cmListener = null } },
      // 가짜 데스크톱(cm-adopt-main → cm-run-tx commit 차례): Blender 안 고르면 사본 되돌림 → 화면에 cm-commit → 결과 보내기
      cmAdopt: async (a: Act) => {
        w.__acts.push(a)
        const run = a.runId ? w.__runs[a.runId] : undefined
        if (a.action === 'commit' && run) {
          const wantB = (a.parts ?? []).includes('blender')
          if (!wantB) { w.__scene.reverts.push(-1); w.__scene.hash = 'H0' }
          const r = await w.__ask({ op: 'cm-commit', runId: a.runId, steps: (a.parts ?? []).includes('app') ? run.steps : [], baseRevision: run.base, label: 'Code Mode e2e', blender: wantB ? { entry: 1, before: 'H0', after: 'H1' } : null })
          const result = r.ok ? { status: 'ok', state: 'committed', text: r.text } : { status: 'rejected', error: { detail: r.error } }
          cmListener?.({ kind: 'run', run: { ...run.view, state: r.ok ? 'committed' : 'rolled-back' }, result })
          return result
        }
        if (a.action === 'reproduce') return { status: 'validated', fidelity: 'exact' }
        return { status: 'ok' }
      },
      blendRequest: async (r: { type: string; action?: string; entry?: number; id: number; gen: unknown }) => {
        if (r.type === 'mcp' && r.action === 'log') return { id: r.id, gen: r.gen, ok: true, type: 'mcp', entries: [], hash: w.__scene.hash, dirty: false }
        if (r.type === 'mcp' && r.action === 'revert') { w.__scene.reverts.push(r.entry!); w.__scene.hash = 'H0'; return { id: r.id, gen: r.gen, ok: true, type: 'mcp', reverted: r.entry, hash: 'H0', expected: 'H0' } }
        return inner!(r)
      },
    })
  })
}
const ask = (page: Page, q: unknown) => page.evaluate((q) => (globalThis as unknown as W).__ask(q), q)
const push = (page: Page, x: unknown) => page.evaluate((x) => (globalThis as unknown as W).__push(x), x)

test('CM-06 화면: 기존 AI 카드에 Code Mode 미리 보기(실제 diff·쓴 곳·journal) → 부분 채택(작품만) = 실행 취소 한 칸 → Ctrl+Z 한 번 · 실험 seed lineage', async ({ page }) => {
  await fake(page)
  await page.goto('/')
  await expect.poll(async () => (await ask(page, { op: 'cm-revision' })).ok).toBe(true)
  const g = JSON.parse((await ask(page, { op: 'cm-read' })).text!) as { revision: string; nodes: { id: string; params: { id: string; min: number; max: number; value: number }[] }[] }
  const node = g.nodes.find((x) => x.params.length)!, par = node.params[0]!
  const want = Math.round((par.min + (par.max - par.min) * 0.61) * 1000) / 1000
  const valueNow = async () => (JSON.parse((await ask(page, { op: 'cm-read' })).text!) as typeof g).nodes.find((x) => x.id === node.id)!.params.find((p) => p.id === par.id)!.value
  const steps = [{ set: { node: node.id, param: par.id, value: want } }]
  const pv = JSON.parse((await ask(page, { op: 'cm-preview', steps })).text!) as { ops: unknown[]; summary: string }

  // 데스크톱이 run을 미리 보기까지 돌린 뒤(사본에 Blender 씀 → H1) 카드로 보냄 — 모양 = cm-create.cjs runView
  const view = {
    runId: 'run_e2e01', intent: '해 높이로 소음 속도 · 가지 높이', seed: 11, state: 'preview', codeSha: 'abc123', worker: { status: 'ok', error: null, logs: [] }, reason: null, rolledBack: null,
    diff: { blender: [{ object: 'Branches', change: 'location', before: [0, 0, 1], after: [0, 0, 1.8] }], app: pv.ops, appSummary: pv.summary, pd: null },
    parts: ['blender', 'app'], wrote: [{ capability: 'app.graph.set_value', app: 'app', status: 'ok' }, { capability: 'blender.object.set_transform', app: 'blender', status: 'ok' }],
    read: ['blender.object.inspect'], journal: [{ callId: 'run_e2e01.1', capability: 'blender.object.inspect', route: 'native', effect: 'read', status: 'ok' }, { callId: 'run_e2e01.2', capability: 'app.graph.set_value', route: 'native', effect: 'write-owned', status: 'ok' }, { callId: 'run_e2e01.3', capability: 'blender.object.set_transform', route: 'native', effect: 'write-owned', status: 'ok' }],
    derived: { fidelity: 'derived', value: '{"sunZ":8,"v":0.8}' },
  }
  await page.evaluate(([v, s, b]) => { const w = globalThis as unknown as W; w.__runs[(v as { runId: string }).runId] = { steps: s as unknown[], base: b as string, view: v as Record<string, unknown> }; w.__scene.hash = 'H1' }, [view, steps, g.revision] as const)
  await push(page, { kind: 'run', run: view })

  const card = page.getByRole('region', { name: 'Code Mode 후보' })
  await expect(card).toBeVisible()
  await expect(card.getByTestId('cm-run')).toHaveAttribute('data-state', 'preview')
  await expect(card.getByTestId('cm-diff')).toContainText('Branches location [0, 0, 1] → [0, 0, 1.8]')
  await expect(card.getByTestId('cm-diff')).toContainText(`${node.id}.${par.id} ${par.value} → ${want}`)
  await expect(card.getByTestId('cm-wrote')).toContainText('blender.object.set_transform(ok)')
  // CM-CARD-BRIEF-01(사용자 12-04 "너무 내용이 많아"): 앞에는 한 줄 요약 + 채택 — 계산 값·diff·기록은 '자세히' 안(열면 추정 표시가 보임)
  await expect(card.getByTestId('cm-what')).toBeVisible()
  await expect(card.getByText('프로그램이 계산한 값 — 추정·재구성(실제 생성 구조 아님)')).toBeHidden()
  await card.getByText('자세히(바뀌는 것 · 쓴 곳 · 기록)').click()
  await expect(card.getByText('프로그램이 계산한 값 — 추정·재구성(실제 생성 구조 아님)')).toBeVisible()
  expect(await valueNow()).toBe(par.value) // 미리 보기는 작품을 안 바꿈
  await page.screenshot({ path: test.info().outputPath('cm06-card-preview.png') })

  // 부분 채택: Blender를 빼고 작품만
  await card.getByRole('checkbox', { name: '앱 안 Blender' }).uncheck()
  await card.getByRole('button', { name: '고른 것만 채택' }).click()
  await expect(card.getByTestId('cm-run')).toHaveAttribute('data-state', 'committed')
  await expect(card.getByTestId('cm-note')).toContainText('작품에 넣었어요 — 실행 취소 한 칸')
  expect(await valueNow()).toBe(want)
  const acts = await page.evaluate(() => (globalThis as unknown as W).__acts)
  expect(acts).toEqual([{ action: 'commit', runId: 'run_e2e01', parts: ['app'] }])
  expect((await page.evaluate(() => (globalThis as unknown as W).__scene)).hash).toBe('H0') // 안 채택한 Blender는 되돌림
  await expect(card.locator('[data-testid="cm-diff"] li[data-part="blender"]')).toContainText('안 채택(되돌림)')
  await expect(card.locator('[data-testid="cm-diff"] li[data-part="app"]')).not.toContainText('안 채택')
  await expect(card.getByRole('button', { name: '절차 후보로 저장' })).toBeVisible() // 성공 run → 사람이 절차 후보로(자동 아님)
  await page.screenshot({ path: test.info().outputPath('cm06-card-committed.png') })

  // Ctrl+Z 한 번 = 작품 원래 · Blender는 채택 안 해서 되돌림 요청 없음
  await page.locator('body').click({ position: { x: 5, y: 5 } })
  await page.keyboard.press('Control+z')
  await expect.poll(valueNow).toBe(par.value)
  expect((await page.evaluate(() => (globalThis as unknown as W).__scene)).reverts).toEqual([-1])

  // 실험: 같은 프로그램 seed 3개 + 실패 1개 — 기술 유효성만 · 실패도 이유 · lineage(부모 → 후보)
  const base = 'a:1|b:H0|p:pd0'
  const cand = (seed: number, ok: boolean) => ({ id: `job_e2e.s${seed}.1`, parents: [`rev:${base}`], seed, baseRevision: base, planRef: 'code:abc123', branchRef: `cm-run:run_s${seed}`, previewRefs: ok ? [`cm-run:run_s${seed}/preview`] : [], evidenceRefs: [`cm-run:run_s${seed}/journal`], status: ok ? 'validated' : 'failed', fidelity: 'unknown', reason: ok ? null : '프로그램 failed: script-error — 식 거절', repro: { codeSha: 'code:abc123', seed } })
  await push(page, { kind: 'job', job: { jobId: 'job_e2e', intent: '떨림 빠르기 변형', planRef: 'code:abc123', seeds: [11, 23, 37, 99], note: '기술 유효성만 봄(미적 점수로 거르지 않음) · 실패도 이유·재현 정보와 함께 남김', candidates: [cand(11, true), cand(23, true), cand(37, true), cand(99, false)] } })
  const job = card.getByTestId('cm-job')
  await expect(job).toBeVisible()
  await expect(job.locator('tr[data-status="validated"]')).toHaveCount(3)
  await expect(job.locator('tr[data-seed="99"]')).toContainText('식 거절')
  await expect(job.locator('tr[data-seed="23"]')).toContainText(`rev:${base} → job_e2e.s23.1`)
  await job.locator('tr[data-seed="23"]').getByRole('button', { name: '다시 돌려 보기' }).click()
  await expect.poll(async () => (await page.evaluate(() => (globalThis as unknown as W).__acts)).at(-1)).toEqual({ action: 'reproduce', jobId: 'job_e2e', candidateId: 'job_e2e.s23.1' })
  await page.screenshot({ path: test.info().outputPath('cm06-card-explore.png') })
})

// CM-CARD-BRIEF-01(사용자 12-04 "카드가 겹치는 게 문제고 너무 내용이 많아 … 다 채택을 눌렀더니 아무것도 안 돼"):
// 후보 여러 개 → 앞에는 하나(한 줄 요약 + 채택) · 나머지는 접힘 · 하나를 넣으면 나머지는 채택 단추 없이 이유와 '버리기'만 · 넣은 뒤 '재생하면 움직여요'
test('CM-CARD-BRIEF-01 · CM-STACK-01 후보 3개: 앞에 하나 · 다른 후보 접힘 · 하나 채택 → 나머지는 "이것도 넣기"로 이어 넣음(stale 아님) · 음악이면 재생 안내', async ({ page }) => {
  await fake(page)
  await page.goto('/')
  await expect.poll(async () => (await ask(page, { op: 'cm-revision' })).ok).toBe(true)
  const base = JSON.parse((await ask(page, { op: 'cm-revision' })).text!).revision as string
  const mk = (id: string) => ({ runId: id, intent: `후보 ${id}`, seed: null, state: 'preview', codeSha: null, worker: null, reason: null, rolledBack: null, diff: { blender: null, app: [], appSummary: `시퀀서: 템포 120 · 트랙 kick (${id}) · 시퀀서 → touchdesigner·max 잇기`, pd: null }, parts: ['app'], wrote: [{ capability: 'app.music.apply', app: 'app', status: 'ok' }], read: [], journal: [], derived: null })
  for (const id of ['r1', 'r2', 'r3']) {
    await page.evaluate(([v, b]) => { const w = globalThis as unknown as W; w.__runs[(v as { runId: string }).runId] = { steps: [], base: b as string, view: v as Record<string, unknown> } }, [mk(id), base] as const)
    await push(page, { kind: 'run', run: mk(id) })
  }
  const card = page.getByRole('region', { name: 'Code Mode 후보' })
  await expect(card.getByRole('button', { name: '채택', exact: true })).toHaveCount(1)
  await expect(card.getByTestId('cm-what').first()).toContainText('트랙 kick (r3)')
  await expect(card.getByTestId('cm-rest')).toContainText('다른 후보 2개 — 같은 짓기의 다른 조각일 수 있어요')
  await expect(card.getByTestId('cm-wrote').first()).toBeHidden() // 기록은 '자세히' 안
  await card.getByRole('button', { name: '채택', exact: true }).click()
  await expect(card.locator('[data-testid="cm-run"][data-state="committed"]')).toBeVisible()
  await expect(card.getByTestId('cm-note')).toContainText('음악 탭에서 ▶ 재생하면 움직여요')
  await expect(card.getByRole('button', { name: '채택', exact: true })).toHaveCount(0)
  await expect(card.getByTestId('cm-rest')).toContainText('넣은 것 위에 이어 넣을 수 있어요')
  await card.getByTestId('cm-rest').locator('> summary').click()
  await expect(card.getByTestId('cm-superseded')).toHaveCount(2)
  await expect(card.getByRole('button', { name: '버리기' })).toHaveCount(2)
  // CM-STACK-01: 같은 짓기의 다른 조각을 이어 넣음 — 판이 Code Mode 채택으로만 바뀌었으니 화면이 받음(stale 아님)
  await card.getByRole('button', { name: '이것도 넣기' }).first().click()
  await expect(card.locator('[data-testid="cm-run"][data-state="committed"]')).toHaveCount(2)
  await expect(card.getByText(/stale-revision|덮지 않았어요/)).toHaveCount(0)
  await page.screenshot({ path: test.info().outputPath('cm-card-brief.png') })
})
