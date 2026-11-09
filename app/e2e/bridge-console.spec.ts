/**
 * SCRIPT-CONSOLE-01 화면(외부 연결 패널 안 "다리 기록 · 스크립트 콘솔"): 가짜 데스크톱(window.creativeConnections)이 다리 기록을 주면
 * 프로그램별로 줄이 보이고(글자로만 — HTML이 되지 않음), 사람이 친 스크립트는 바로 보내고, AI가 쓴 스크립트는 사람이 허락 단추를 눌러야
 * 보내며, "AI 콘솔 자유 사용"을 켜면 AI가 쓴 것을 바로 보낸다. 허락 창(데스크톱 기본 창)·서명·다리 실행은 desktop/bridge-console.test.cjs와
 * integrations/tests/test_console.py가 본다. 등급: e2e-fake(진짜 프로그램·Electron 아님).
 */
import { expect, test } from './fixtures.ts'

test('다리 기록·스크립트 콘솔: 프로그램별 기록(HTML 안 됨)·복사 · 사람 실행 · AI는 허락 단추로만 · 자유 사용 켜면 바로', async ({ page }) => {
  await page.addInitScript(() => {
    type Call = [string, unknown]
    const w = globalThis as unknown as { __calls: Call[]; __xss?: number; __free: boolean; __copied: string[]; creativeConnections: unknown }
    w.__calls = []; w.__free = false; w.__copied = []
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: (t: string) => { w.__copied.push(t); return Promise.resolve() } }, configurable: true })
    const no = () => Promise.reject(new Error('not in this test'))
    const lines: Record<string, { seq: number; t: number; src: string; level: string; text: string }[]> = {
      blender: [
        { seq: 1, t: 1762678800000, src: 'app', level: 'info', text: 'Blender 다리가 앱에 연결됨(연결 1번째)' },
        { seq: 2, t: 1762678801000, src: 'bridge', level: 'error', text: 'CW bridge: picture work in the timer failed, the bridge keeps running: OSError(22, \'Invalid argument\')' },
        { seq: 3, t: 1762678802000, src: 'bridge', level: 'warn', text: '<img src=x onerror="globalThis.__xss=1"><b>굵게</b>' },
      ],
      td: [{ seq: 1, t: 1762678800000, src: 'bridge', level: 'warn', text: "Creative Workstation: 'step pictures' switched off in this TouchDesigner" }],
      max: [], live: [],
    }
    let n = 0
    const run = (x: { program: string; code: string; by: string; limit: number }) => {
      w.__calls.push(['run', x]); n += 1
      const id = `c${String(n).padStart(10, '0')}`
      return Promise.resolve({ id, program: x.program, by: x.by, how: x.by === 'person' ? 'person' : w.__free ? 'ai-free' : 'ai-approved', at: 1, endedAt: 2, sha256: 'f'.repeat(64), limit: x.limit,
        status: 'ran', result: 'ok', out: `ran: ${x.code}\n<script>globalThis.__xss=2</script>`, err: '', ms: 4, cut: 0 })
    }
    w.creativeConnections = Object.freeze({
      askLocalAI: no, sendOsc: no, blenderRequest: no,
      bridgeLog: (x: { program: string; since: number }) => {
        w.__calls.push(['log', x])
        const all = lines[x.program] ?? []
        return Promise.resolve({ program: x.program, status: all.length ? 'ok' : 'not-connected', lines: all.filter((l) => l.seq > x.since), next: all.length, dropped: 0,
          link: { state: all.length ? 'ready' : 'disconnected', session: all.length ? 1 : null, frames: 12, lastFrameAgeMs: 30, connectedMs: 1000 },
          facts: x.program === 'blender' ? { timer: { fails: 3, error: 'OSError(22)' }, timerStale: false } : {}, replyMs: 7, answering: true })
      },
      consoleRun: run,
      consoleAiFree: (x: { on: boolean }) => { w.__calls.push(['free', x]); w.__free = x.on; return Promise.resolve({ aiFree: x.on }) },
      consoleStop: (x: unknown) => { w.__calls.push(['stop', x]); return Promise.resolve({ status: 'stopped', dropped: 0, stopping: 0, aiFree: w.__free }) },
      consoleState: () => Promise.resolve({ status: 'open', aiFree: w.__free, open: true, running: [], waiting: 0 }),
      consoleAskAI: (x: { program: string; instruction: string }) => { w.__calls.push(['ask', x]); return Promise.resolve({ status: 'written', code: 'print(len(D.objects))', model: 'fake-model' }) },
    })
  })
  const calls = (kind: string) => page.evaluate((k) => (globalThis as unknown as { __calls: [string, unknown][] }).__calls.filter((c) => c[0] === k).map((c) => c[1]), kind)
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByText('외부 프로그램 연결 · Max / TouchDesigner / Blender').click()
  await page.getByText('다리 기록 · 스크립트 콘솔 (Blender / TouchDesigner / Max / Live)').click()

  // 1단계: Blender 기록 — 콘솔 없는 Blender의 오류 줄이 보인다, 밖에서 온 HTML은 글자 그대로
  const log = page.getByRole('list', { name: '기록 줄' })
  await expect(log).toContainText("OSError(22, 'Invalid argument')")
  await expect(log).toContainText('<img src=x onerror="globalThis.__xss=1"><b>굵게</b>')
  await expect(log.locator('img, b')).toHaveCount(0)
  await expect(page.getByTestId('bridge-log-state')).toContainText('Blender · 연결됨 · 답 7 ms · 연결 1번째 · 받은 장 12')
  await expect(log.locator('li[data-level="error"]')).toHaveCount(1)
  await page.getByText('다리 상태 사실(그 프로그램이 보낸 그대로)').click()
  await expect(page.locator('pre.bridge-facts')).toContainText('"fails": 3')
  await page.getByRole('button', { name: '기록 복사' }).click()
  await expect.poll(async () => page.evaluate(() => (globalThis as unknown as { __copied: string[] }).__copied.at(-1) ?? '')).toMatch(/Blender 다리 error: CW bridge: picture work/)
  await page.getByLabel('경고·오류만').check()
  await expect(log.locator('li')).toHaveCount(2)
  await page.getByLabel('경고·오류만').uncheck()
  // 같은 줄을 두 번 붙이지 않음(2초마다 다시 물어도) — 이어 묻는 since가 앞 답의 next
  await expect.poll(async () => (await calls('log')).filter((x) => (x as { program: string }).program === 'blender').length).toBeGreaterThan(1)
  await expect(log.locator('li')).toHaveCount(3)
  expect(((await calls('log')).at(-1) as { since: number }).since).toBe(3)

  // 다른 프로그램: TD 기록, Live는 기록만(콘솔 없음)
  await page.getByRole('tab', { name: 'TouchDesigner' }).click()
  await expect(log).toContainText("'step pictures' switched off")
  await page.getByRole('tab', { name: 'Ableton Live' }).click()
  await expect(page.getByTestId('bridge-log-state')).toContainText('연결 안 됨')
  await expect(page.getByText('Ableton Live에는 아직 스크립트 콘솔이 없어요')).toBeVisible()

  // 2단계: 사람이 친 스크립트는 바로(실행 전 "되돌리기 안 됨"이 보임)
  await page.getByRole('tab', { name: 'Blender' }).click()
  await expect(page.getByRole('note')).toContainText('되돌리기 안 됨')
  await expect(page.getByRole('note')).toContainText('시험 사본')
  await page.getByRole('textbox', { name: 'Blender 스크립트' }).fill('print("hi")')
  await page.getByRole('button', { name: '실행 (되돌리기 안 됨)' }).click()
  const results = page.getByRole('list', { name: '실행 결과' })
  await expect(results).toContainText('사람 · 실행됨 · ok · 4 ms')
  await expect(results.getByLabel('출력')).toContainText('<script>globalThis.__xss=2</script>')
  expect(await calls('run')).toEqual([{ program: 'blender', code: 'print("hi")', by: 'person', limit: 20 }])

  // AI: 자유 사용이 꺼져 있으면 쓰기만 하고 실행하지 않음 → 사람이 허락 단추를 눌러야(데스크톱이 그 글자 그대로 허락 창을 띄움)
  await page.getByLabel('AI에게 시킬 일').fill('물체 수를 보여 줘')
  await page.getByRole('button', { name: 'AI에게 쓰게 하기' }).click()
  await expect(page.getByLabel('AI가 쓴 스크립트')).toContainText('print(len(D.objects))')
  await expect(page.getByLabel('AI가 쓴 스크립트')).toContainText('아직 실행 안 됨')
  expect((await calls('run')).length).toBe(1)
  await page.getByRole('button', { name: '이 글자 그대로 실행 허락…' }).click()
  await expect(results).toContainText('AI · 사람 허락 · 실행됨 · ok')
  expect((await calls('run')).at(-1)).toEqual({ program: 'blender', code: 'print(len(D.objects))', by: 'ai', limit: 20 })

  // 자유 사용: 사람이 켜면(데스크톱 허락 창 뒤) AI가 쓴 것을 바로 실행 — 결과 목록에 남음
  await page.getByLabel('AI 콘솔 자유 사용').check()
  expect(await calls('free')).toEqual([{ on: true }])
  await expect(page.getByText('켜짐 — AI가 쓴 스크립트를 허락 없이 바로 실행해요')).toBeVisible()
  await page.getByRole('button', { name: 'AI가 쓰고 바로 실행' }).click()
  await expect(results).toContainText('AI · 자유 사용 · 실행됨 · ok')
  expect((await calls('run')).length).toBe(3)
  await page.getByLabel('AI 콘솔 자유 사용').uncheck()
  expect((await calls('free')).at(-1)).toEqual({ on: false })
  await results.getByRole('button', { name: '복사', exact: true }).first().click()
  await expect.poll(async () => page.evaluate(() => (globalThis as unknown as { __copied: string[] }).__copied.at(-1) ?? '')).toMatch(/^Blender · AI\(자유 사용\) · ran · ok/)

  expect(await page.evaluate(() => (globalThis as unknown as { __xss?: number }).__xss)).toBeUndefined()
})
