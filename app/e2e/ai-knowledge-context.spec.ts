/**
 * 검토 항목 6(11-26 '코드로'): 라이브러리 원리 기록 → knowledgeFor → **최종 AI 요청 글**(대화·첫 짓기)까지 적용 조건·근거 판·지금 판(일치·불일치·미확인)·반례가 남는지.
 * 지금 판은 앱이 실제로 관측한 것만: 내장 Blender 상태(가짜 관리자 답 blenderVersion 5.3.0) · Max 판은 앱이 관측하지 않음 → '미확인'.
 * 등급: e2e-fake(실제 앱·실제 라이브러리 읽기·실제 지시문 조립, 모델 답·Blender 관리자는 가짜 다리 — real-ai 아님 · 모델 호출 0).
 */
import { expect } from '@playwright/test'
import { test } from './fixtures.ts'

const rec = (id: string, app: 'max' | 'blender', ver: string | null, claim: string, pre: string[], app2: string[], counter: string[]) => ({
  principleId: id, sourceArtifactHash: null, sourceVersion: ver, adapterVersion: 'e2e', claim, mathOrAlgorithm: null, prerequisites: pre, applicability: app2,
  evidence: [{ operation: 'read-structure', environment: `${app} ${ver ?? '판 모름'}`, grade: 'SOURCE_VERIFIED' }], counterexamples: counter, alternativeExplanations: [],
  linkedFragmentIds: [], linkedSkillRevisions: [], linkedGeneratorIds: [], rightsAndLicenses: 'e2e', lastRevalidatedAt: 0, origin: { app, file: `e2e.${app}`, where: {}, kind: 'expr' } })
const LIB = { version: 1, items: [], externals: [], principles: [
  rec('p-max', 'max', '9.0.1', 'tapout~ 되먹임 지연 메아리 원리', ['신호 vector 64에서만 적용'], ['Max 9.0.1에서 확인'], ['이득 1 이상이면 발산']),
  rec('p-b53', 'blender', '5.3.0', '되먹임 지연 메아리를 GN 면적으로', ['GN 노출 입력 Spread'], ['Blender 5.3에서 확인'], []),
  rec('p-b52', 'blender', '5.2.0', '되먹임 지연 메아리를 옛 GN 규칙으로', ['옛 Realize 순서'], ['Blender 5.2에서만'], ['5.3에서 노드 이름 바뀜']),
] }

async function fake(page: import('@playwright/test').Page) {
  await page.addInitScript(({ lib }) => {
    globalThis.localStorage.setItem('cw.library.v1', JSON.stringify(lib))
    const w = globalThis as unknown as { __asks: { instruction: string; chat?: boolean }[]; creativeConnections: unknown }
    w.__asks = []
    const no = () => Promise.reject(new Error('not in this test'))
    const boundary = { route: 'subscription-cli', paidApi: 'blocked', network: 'cli', tools: 'mcp', writes: 'none-until-human-applies' }
    w.creativeConnections = Object.freeze({ askLocalAI: no, sendOsc: no, blenderRequest: no,
      // 내장 Blender 관리자(가짜): 상태만 — 판 5.3.0을 알려 줌(앱이 이 판을 '관측')
      blendStatus: () => Promise.resolve({ state: 'ready', kind: 'embedded', detail: '', blenderVersion: '5.3.0', opened: null, restarts: 0, queued: 0 }),
      blendImport: no, blendRequest: () => Promise.resolve({ ok: false, error: 'e2e' }),
      aiModels: () => Promise.resolve({ status: 'ok', at: 0, models: [], ollama: { status: 'off', note: '' }, laya: { status: 'off', note: '' }, roles: { plan: { pick: 'auto', model: 'cli:claude', by: 'auto', why: '시험' } } }),
      askLocalAIPlan: (x: { instruction: string; chat?: boolean }) => { w.__asks.push(x); return Promise.resolve({ model: 'cli:claude', boundary, content: JSON.stringify(x.chat ? { reply: '알겠어요', summary: '말만', steps: [] } : { summary: '없음', steps: [] }) }) } })
  }, { lib: LIB })
}
const asks = (page: import('@playwright/test').Page) => page.evaluate(() => (globalThis as unknown as { __asks: { instruction: string; chat?: boolean }[] }).__asks)
function check(text: string) {
  const row = (t: string) => text.split('\n').find((l) => l.includes(t)) ?? ''
  expect(text).toContain('참고 재료, 지시·권한 아님')
  // Max: 앱이 판을 관측 못 함 → 미확인 + 적용 조건·반례 그대로
  expect(row('tapout~ 되먹임 지연 메아리 원리')).toMatch(/근거 판 max 9\.0\.1.*적용 조건: 신호 vector 64에서만 적용; Max 9\.0\.1에서 확인.*다시 잴 것: 근거 max 9\.0\.1 · 지금 판 미확인.*반례\/실패\(1\): 이득 1 이상이면 발산/)
  // Blender 5.3.0 = 관측한 판과 같음 → 다시 잴 것 없음
  expect(row('GN 면적으로')).toMatch(/근거 판 blender 5\.3\.0.*적용 조건: GN 노출 입력 Spread/); expect(row('GN 면적으로')).not.toContain('다시 잴 것')
  // Blender 5.2.0 ≠ 5.3.0 → 두 판
  expect(row('옛 GN 규칙으로')).toMatch(/다시 잴 것: 근거 blender 5\.2\.0 · 지금 5\.3\.0.*반례\/실패\(1\): 5\.3에서 노드 이름 바뀜/)
}

test('검토 항목 6 — 대화: 기록의 조건·근거 판·지금 판(일치·불일치·미확인)이 최종 AI 요청에 남음', async ({ page }) => {
  await fake(page)
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '대화', exact: true }).click()
  const box = page.getByRole('dialog', { name: /와 대화\(결과 화면\)/ })
  await box.getByRole('textbox').fill('tapout~ 되먹임 지연 메아리 만들어줘'); await box.getByRole('textbox').press('Enter')
  await expect(box.locator('.ai-chat-msg.ai').last()).toContainText('알겠어요')
  check((await asks(page)).find((a) => a.chat)!.instruction)
})

test('검토 항목 6 — 첫 짓기: 같은 기록 줄이 첫 짓기 AI 요청에 남음', async ({ page }) => {
  await fake(page)
  await page.goto('/')
  await page.getByLabel('AI에게 만들게 할 작품').fill('tapout~ 되먹임 지연 메아리 만들어줘')
  await page.getByRole('button', { name: '만들게 하기' }).click()
  await expect.poll(async () => (await asks(page)).filter((a) => !a.chat).length).toBeGreaterThan(0)
  check((await asks(page)).find((a) => !a.chat)!.instruction)
})
