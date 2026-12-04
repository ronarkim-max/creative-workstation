/** CM-FINAL-EMPTY-01(PC 12-04): Code Mode 후보만 남기고 Claude가 빈 단계로 답하면 — 실패·"정리 답을 못 보냈어요"가 아니라 '후보에 있어요 — 채택하면 들어가요'(자동 채택 없음) */
import { afterEach, expect, it } from 'vitest'
import { createDocumentStore } from '../model/history.ts'
import { aiCanvasProject } from '../loop/templates.ts'
import { firstBuildEnd } from './ai-first-build.ts'
import { aiBuild } from './ai-build-progress.ts'
import { cmAdopt } from './cm-adopt.ts'

afterEach(() => { cmAdopt.close('r1'); aiBuild.close() })

const run = { runId: 'r1', intent: 'kick+bass', seed: null, state: 'preview', codeSha: null, worker: null, reason: null, rolledBack: null, diff: { blender: null, app: [], appSummary: '시퀀서: 트랙 kick', pd: null }, parts: ['app' as const], wrote: [], read: [], journal: [], derived: null }

it('후보가 있고 답이 "단계가 없어요"면: 카드는 applied · 문제 없음 · 요약에 후보 수와 채택 안내 · 작품은 그대로(자동 채택 안 함)', async () => {
  const store = createDocumentStore(aiCanvasProject()), before = store.getCommittedState().document
  cmAdopt.push({ kind: 'run', run })
  await firstBuildEnd({ store, message: '단계가 없어요', model: null, calls: 3, ms: 1000, stopped: false })
  const s = aiBuild.get()
  expect(s.status).toBe('applied')
  if (s.status !== 'applied') return
  expect(s.problems).toEqual([])
  expect(s.summary).toMatch(/작품에 넣을 후보 1개 — 아래 '채택'을 누르면 들어가요/)
  expect(store.getCommittedState().document).toBe(before)
  expect(cmAdopt.get().runs[0]!.run.state).toBe('preview')
})

it('후보도 지은 것도 없으면 그대로 실패', async () => {
  const store = createDocumentStore(aiCanvasProject())
  await firstBuildEnd({ store, message: '단계가 없어요', model: null, calls: 3, ms: 1000, stopped: false })
  expect(aiBuild.get().status).toBe('failed')
})
