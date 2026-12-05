/** CM-STACK-01: 같은 짓기의 후보를 이어 넣기 — 판이 Code Mode 채택으로만 바뀌었으면 받음 · 사람 편집·실행 취소가 끼면 stale로 거절(덮지 않음) */
import { afterEach, expect, it } from 'vitest'
import { createDocumentStore } from '../model/history.ts'
import { aiCanvasProject } from '../loop/templates.ts'
import { answerCm, setCmStore } from './cm-work.ts'
import { musicOrEmpty } from '../model/timeline.ts'

afterEach(() => setCmStore(null))
const bpm = (n: number) => [{ op: 'bpm', bpm: n }]
const kick = [{ op: 'track', preset: 'kick', name: 'kick', as: 'k' }]

it('A 채택 → 같은 base의 B도 이어 넣음 · 그다음 사람이 고치면 같은 base의 C는 stale', async () => {
  const store = createDocumentStore(aiCanvasProject()); setCmStore(store)
  const base = String(store.getCommittedState().revision)
  expect((await answerCm({ op: 'cm-commit', music: kick, baseRevision: base, label: 'A' })).ok).toBe(true)
  const b = await answerCm({ op: 'cm-commit', music: bpm(100), baseRevision: base, label: 'B' })
  expect(b.ok).toBe(true)
  expect(store.getCommittedState().document.music?.bpm).toBe(100)
  expect(store.getCommittedState().document.music?.tracks.map((t) => t.name)).toEqual(['kick'])
  // 사람 편집(같은 base 고리 밖)
  const m = store.getCommittedState().document.music!
  expect(store.dispatch({ id: 'human', label: 'human', origin: 'user', ops: [{ type: 'music.set', args: { music: { ...m, bpm: 90 } } }] }).ok).toBe(true)
  const c = await answerCm({ op: 'cm-commit', music: bpm(140), baseRevision: base, label: 'C' })
  expect(c.ok).toBe(false); expect(c.error).toMatch(/stale-revision/)
  expect(store.getCommittedState().document.music?.bpm).toBe(90)
})

it('A 채택 뒤 실행 취소(판 +1, 고리 없음)하면 같은 base의 B는 stale — 사람이 되돌린 것을 덮지 않음', async () => {
  const store = createDocumentStore(aiCanvasProject()); setCmStore(store)
  const base = String(store.getCommittedState().revision)
  expect((await answerCm({ op: 'cm-commit', music: kick, baseRevision: base, label: 'A' })).ok).toBe(true)
  store.undo()
  const b = await answerCm({ op: 'cm-commit', music: bpm(100), baseRevision: base, label: 'B' })
  expect(b.ok).toBe(false); expect(b.error).toMatch(/stale-revision/)
})

it('검토: 작품 걸음 없는 채택(외부만) 사이에 사람이 고쳐도 고리가 생기지 않음 → 같은 base의 다음 후보는 stale', async () => {
  const store = createDocumentStore(aiCanvasProject()); setCmStore(store)
  const base = String(store.getCommittedState().revision)
  const m0 = store.getCommittedState().document
  expect(store.dispatch({ id: 'human', label: 'human', origin: 'user', ops: [{ type: 'music.set', args: { music: { ...musicOrEmpty(m0), bpm: 90 } } }] }).ok).toBe(true)
  // 이 채택은 작품 걸음이 없음(채택할 것 없음) — 고리를 남기면 안 됨
  await answerCm({ op: 'cm-commit', steps: [], label: 'ext-only' })
  const c = await answerCm({ op: 'cm-commit', music: bpm(140), baseRevision: base, label: 'C' })
  expect(c.ok).toBe(false); expect(c.error).toMatch(/stale-revision/)
  expect(store.getCommittedState().document.music?.bpm).toBe(90)
})
