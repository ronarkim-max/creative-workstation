/**
 * AI-CHAT-01(사용자 11-21 08:53 "클로드랑 채팅하고 대화하면서 작품 만드는 거" · "그 칸의 기본 메인 설정 자체를 AI랑 채팅 … 그 대화하는 창도 우리 결과창에서 띄워가지고"):
 * 결과 화면 '대화' → 말만(바꿀 것 없음) → 바꿔 달라는 말 → 앱 검사 통과한 작은 변경은 바로 + 실행 취소 · 앞 대화가 다음 부름에 같이 감 ·
 * 작업 칸 'AI 요청' 맨 위가 같은 대화 · 지어낸 노드는 앱이 받지 않고 작품 그대로.
 * 등급: e2e-fake(실제 앱·실제 검사, 모델 답은 가짜 다리 — real-ai 아님).
 */
import { expect } from '@playwright/test'
import { test } from './fixtures.ts'

test('AI-CHAT-01 결과 화면에서 Claude와 대화 → 말만 / 바꿔 줘(바로 + 실행 취소) / 지어낸 노드는 거절 · 작업 칸 맨 위도 같은 대화', async ({ page }) => {
  await page.addInitScript(() => {
    const w = globalThis as unknown as { __asks: { instruction: string; chat?: boolean; feedback: string | null }[]; creativeConnections: unknown }
    w.__asks = []
    const no = () => Promise.reject(new Error('not in this test'))
    const answers = [
      { reply: '안녕하세요! 지금 작품은 바람 신호가 Mapper를 거쳐 소리와 궤도 입자를 움직여요.', summary: '말만', steps: [] },
      { reply: 'Mapper 세기를 0.3으로 낮췄어요 — 더 잔잔해져요.', summary: '세기 낮춤', steps: [{ set: { node: 'node-mapper', param: 'amount', value: 0.3 } }] },
      { reply: '새 노드를 이었어요', summary: '지어냄', steps: [{ set: { node: 'node-nope', param: 'amount', value: 0.5 } }] },
      { reply: '식 노드를 하나 더할게요', summary: '구조', steps: [{ add: 'expr', as: 'law', label: '대화 법칙', code: 'x * 1.4' }, { connect: { from: 'node-mapper.out', to: '$law.in' } }, { connect: { from: '$law.out', to: 'node-audio-fm.mod', replace: true } }] },
    ]
    const boundary = { route: 'subscription-cli', paidApi: 'blocked', network: 'cli', tools: 'mcp', writes: 'none-until-human-applies' }
    w.creativeConnections = Object.freeze({ askLocalAI: no, sendOsc: no, blenderRequest: no,
      askLocalAIPlan: (x: { instruction: string; chat?: boolean; feedback: string | null }) => {
        w.__asks.push(x)
        // 고쳐 묻기(feedback)에도 같은 지어낸 답 — 앱이 끝까지 받지 않아야 함
        const k = w.__asks.filter((a) => !a.feedback).length - 1
        return Promise.resolve({ model: 'cli:claude', boundary, content: JSON.stringify(answers[k === 2 || w.__asks[w.__asks.length - 1]!.feedback ? 2 : Math.min(k, 3)]) })
      } })
  })
  await page.goto('/?start=example')
  const canvas = page.getByTestId('clean-result-canvas'), speed0 = await canvas.getAttribute('data-speed')
  await page.getByRole('button', { name: '대화', exact: true }).click()
  const box = page.getByRole('dialog', { name: /와 대화\(결과 화면\)/ })
  const say = async (t: string) => { await box.getByRole('textbox').fill(t); await box.getByRole('textbox').press('Enter') }
  await say('안녕, 지금 작품 뭐 하고 있어?')
  await expect(box.locator('.ai-chat-msg.ai').last()).toContainText('바람 신호가 Mapper를 거쳐')
  await expect(box.locator('.ai-chat-msg.note')).toHaveCount(0) // 말만 — 바꾼 것 없음
  await say('좀 더 잔잔하게 해 줘')
  await expect(box.locator('.ai-chat-msg.note').last()).toContainText('바꿨어요')
  await expect(box.locator('.ai-chat-msg.note').last()).toContainText('실행 취소')
  await expect(canvas).not.toHaveAttribute('data-speed', speed0!) // Mapper 세기 0.6 → 0.3 → 궤도 입자 빠르기가 실제로 바뀜
  const asks = await page.evaluate(() => (globalThis as unknown as { __asks: { instruction: string; chat?: boolean }[] }).__asks)
  expect(asks[0]!.chat).toBe(true)
  expect(asks[1]!.instruction).toContain('사람: 안녕, 지금 작품 뭐 하고 있어?') // 앞 대화가 같이 감
  expect(asks[1]!.instruction).toContain('AI: 안녕하세요!')
  expect(asks[1]!.instruction).toContain('사람(지금): 좀 더 잔잔하게 해 줘')
  // 지어낸 노드 → 앱 검사가 받지 않음(고쳐 물어도 같으면 작품 그대로)
  await say('새 노드 하나 이어 줘')
  await expect(box.locator('.ai-chat-msg.note').last()).toContainText('앱 검사가 받지 못했어요', { timeout: 15_000 })
  await expect(box.locator('.ai-chat-msg.note').last()).toContainText('작품은 그대로')
  // 큰 변경(노드 더하기) → 먼저 보여 줌 → 대화 안 '적용'
  await say('식 노드 하나 더해 줘')
  await expect(box.locator('.ai-chat-msg.note').last()).toContainText('먼저 보여 드려요', { timeout: 20_000 })
  await box.getByRole('group', { name: '먼저 보여 드린 변경' }).getByRole('button', { name: '적용' }).click()
  await expect(box.getByRole('group', { name: '먼저 보여 드린 변경' })).toHaveCount(0)
  await page.evaluate(() => { const d = (globalThis as unknown as { document: { activeElement: { blur?: () => void } | null } }).document; d.activeElement?.blur?.() })
  await page.keyboard.press('Control+z') // 노드 더한 것 되돌림
  // 실행 취소 한 번 더 = 대화로 바꾼 값 되돌림
  await page.evaluate(() => { const d = (globalThis as unknown as { document: { activeElement: { blur?: () => void } | null } }).document; d.activeElement?.blur?.() }) // 대화 입력 칸 밖에서(입력 칸의 Ctrl+Z는 글자 되돌리기)
  await page.keyboard.press('Control+z')
  await expect(canvas).toHaveAttribute('data-speed', speed0!)
  // 작업 칸 맨 위도 같은 대화(같은 기록)
  await page.getByRole('button', { name: /^나란히/ }).first().click()
  const panel = page.getByRole('region', { name: 'AI 요청' })
  if (!(await panel.isVisible())) await page.getByRole('button', { name: 'AI 요청', exact: true }).click()
  await expect(panel.getByRole('heading', { name: 'AI 대화' })).toBeVisible()
  await expect(panel.locator('.ai-chat-msg.me')).toHaveCount(4)
})
