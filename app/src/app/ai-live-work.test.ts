/**
 * LIVE-BUILD-01(사용자 11-21 09:20 "둘 다 하는 걸로 하자"): 첫 짓기 동안 AI가 app_apply_steps로 앱 안 노드를 바로 넣음 — 화면 쪽 검사·적용·되돌리기.
 * 등급: unit(진짜 문서 저장소·진짜 planFromAI 검사·진짜 첫 짓기 적용). 데스크톱 다리는 desktop/app-work-main.test.cjs, 화면 전체 흐름은 e2e/ai-live-build.spec.ts.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { createDocumentStore } from '../model/history.ts'
import { aiCanvasProject } from '../loop/templates.ts'
import { buildRequest } from '../loop/ai-build.ts'
import type { RepairResult } from '../loop/ai-plan.ts'
import { aiBuild } from './ai-build-progress.ts'
import { firstBuildApply } from './ai-first-build.ts'
import { answerWork, beginLiveWork, endLiveWork, isLiveOutcome, liveFirstRequest, liveWork } from './ai-live-work.ts'

const HUM = [{ add: 'expr-voice', as: 'hum', label: '숨', code: '0.2 * sin(2 * pi * 90 * t)' }]
const order = (s: ReturnType<typeof createDocumentStore>) => s.getSnapshot().document.composition.nodeOrder
afterEach(() => endLiveWork())

describe('LIVE-BUILD-01 answerWork', () => {
  it('첫 짓기 중이 아니면 아무것도 안 함(도구가 붙지 않음)', () => {
    expect(answerWork({ op: 'ready' })).toMatchObject({ ok: false })
    expect(answerWork({ op: 'apply', steps: HUM })).toMatchObject({ ok: false })
  })
  it('넣기: 같은 검사를 통과하면 바로 작품에(한 칸) · 새 노드 진짜 id를 돌려줌 · 다음 부름이 그 id로 이음 · 실행 취소 한 칸씩', () => {
    const store = createDocumentStore(aiCanvasProject()), before = order(store).length
    beginLiveWork(store, null)
    expect(answerWork({ op: 'ready' })).toMatchObject({ ok: true })
    const a = answerWork({ op: 'apply', steps: HUM })
    expect(a.ok).toBe(true)
    const id = order(store).find((x) => !aiCanvasProject().composition.nodeOrder.includes(x))!
    expect(a.text).toContain(`"$hum":"${id}"`)
    expect(order(store).length).toBe(before + 1)
    const b = answerWork({ op: 'apply', steps: [{ connect: { from: `${id}.out`, to: 'node-result.audio' } }] })
    expect(b.ok).toBe(true)
    expect(liveWork.applied()).toBe(2)
    expect(aiBuild.live().length).toBeGreaterThan(0)
    const read = answerWork({ op: 'read' })
    expect(read.ok).toBe(true); expect(read.text).toContain(id)
    store.undo(); expect(order(store)).toContain(id) // 연결만 빠짐
    store.undo(); expect(order(store)).not.toContain(id)
  })
  it('막힌 단계 → 작품 그대로 · 이유(와 고칠 길)를 AI에게', () => {
    const store = createDocumentStore(aiCanvasProject()), doc = store.getSnapshot().document
    beginLiveWork(store, null)
    const r = answerWork({ op: 'apply', steps: [{ connect: { from: 'node-ghost.out', to: 'node-result.audio' } }] })
    expect(r.ok).toBe(false); expect(r.error).toMatch(/안 넣었어요/)
    expect(store.getSnapshot().document).toBe(doc)
    expect(liveWork.applied()).toBe(0)
    expect(answerWork({ op: 'apply', steps: [] }).ok).toBe(false)
  })
})

describe('ARRANGE-2 answerWork music(app_music)', () => {
  it('시퀀서를 바로 지음: 한 부름 = 실행 취소 한 칸 · 읽기에 지금 편곡이 보임 · 틀리면 작품 그대로 · 끝난 뒤에도 지은 것으로 셈', () => {
    const store = createDocumentStore(aiCanvasProject())
    beginLiveWork(store, null)
    const a = answerWork({ op: 'music', ops: [{ op: 'bpm', bpm: 120 }, { op: 'track', preset: 'kick', as: 'k' }, { op: 'clip', track: '$k', start: 0, length: 8, steps: 'x...x...x...x...', as: 'c' }] })
    expect(a.ok).toBe(true)
    const music = store.getSnapshot().document.music!
    expect(music.tracks[0]!.arr!.map((c) => [c.start, c.length])).toEqual([[0, 8 * 3840]])
    expect(a.text).toContain(`"$k":"${music.tracks[0]!.id}"`); expect(a.text).toContain(music.tracks[0]!.arr![0]!.id)
    const read = JSON.parse(answerWork({ op: 'read' }).text!) as { sequencer: { bpm: number; tracks: { id: string; clips: { start: number; length: number; content: string }[] }[] } }
    expect(read.sequencer.tracks[0]!.clips).toMatchObject([{ start: 0, length: 8, content: 'x...x...x...x...' }])
    const bad = answerWork({ op: 'music', ops: [{ op: 'clip', track: 'nope', start: 0, length: 4 }] })
    expect(bad.ok).toBe(false); expect(bad.error).toContain('없는 트랙'); expect(store.getSnapshot().document.music).toBe(music)
    expect(liveWork.applied()).toBe(1)
    // 두 번째 부름은 진짜 id로 — 실행 취소는 한 칸씩
    expect(answerWork({ op: 'music', ops: [{ op: 'clip', track: music.tracks[0]!.id, start: 400, length: 4 }] }).ok).toBe(true)
    expect(store.getSnapshot().document.music!.tracks[0]!.arr!.length).toBe(2)
    store.undo(); expect(store.getSnapshot().document.music!.tracks[0]!.arr!.length).toBe(1)
    store.undo(); expect(store.getSnapshot().document.music).toBeUndefined()
    store.redo(); endLiveWork()
    expect(liveWork.applied()).toBe(2); expect(liveWork.ops().some((o) => o.type === 'music.set')).toBe(true) // KEEP-BUILT-01: 끝난 뒤에도 '지은 것이 있다'
  })
  it('최종 답이 빈 단계여도 시퀀서만 지은 것이 다시 확인됨(시작 판에서 같은 명령)', () => {
    const store = createDocumentStore(aiCanvasProject())
    beginLiveWork(store, null)
    expect(answerWork({ op: 'music', ops: [{ op: 'track', preset: 'bass', as: 'b' }, { op: 'clip', track: '$b', start: 0, length: 4, notes: [{ at: 0, dur: 1, pitch: 40 }] }] }).ok).toBe(true)
    const lf = liveFirstRequest(store, (b) => buildRequest(b, null, undefined, undefined, [], undefined, '베이스'), () => undefined)
    const o = lf.parse(JSON.stringify({ steps: [], summary: '베이스 한 마디' }), store.getCommittedState())
    expect(o.ok).toBe(true); expect(isLiveOutcome(o)).toBe(true)
    if (!o.ok) return
    expect(o.summary).toContain('시퀀서 1번')
    // 대응표 없이는 고쳐 묻기 · 트랙 id로 적으면 그 트랙이 실제로 낼 음으로 확인(노드 없이도 통과) · 음이 없는 트랙·없는 id는 안 됨
    expect(lf.observe(o).failures?.map((f) => f.code)).toContain('intent-missing')
    const tid = store.getSnapshot().document.music!.tracks[0]!.id
    const withIntent = (by: string, behaves = 'changes') => lf.parse(JSON.stringify({ steps: [], summary: '베이스', intent: [{ part: '베이스', by: [by], behaves }] }), store.getCommittedState())
    const good = withIntent(tid); expect(good.ok && (lf.observe(good).failures ?? []).filter((f) => f.code.startsWith('intent'))).toEqual([])
    const once = withIntent(tid, 'periodic'); expect(once.ok && lf.observe(once).failures?.some((f) => f.code === 'intent-unmet')).toBe(true) // 12초 안에 음이 하나뿐(4박 클립 하나) → 되풀이 아님
    const ghost = withIntent('t-ghost'); expect(ghost.ok && lf.observe(ghost).failures?.some((f) => f.code === 'intent-unmet')).toBe(true)
    expect(answerWork({ op: 'music', ops: [{ op: 'track', preset: 'kick', as: 'quiet' }] }).ok).toBe(true)
    expect(answerWork({ op: 'music', ops: [{ op: 'track', preset: 'kick', as: 'k' }, { op: 'clip', track: '$k', start: 0, length: 64, steps: 'x..x..x...x.X...' }] }).ok).toBe(true)
    const beat = withIntent(`track:${store.getSnapshot().document.music!.tracks[2]!.id}`, 'periodic'); expect(beat.ok && (lf.observe(beat).failures ?? []).filter((f) => f.code.startsWith('intent'))).toEqual([]) // 고르지 않은 리듬도 마디마다 되풀이되면 됨
    const quiet = withIntent(store.getSnapshot().document.music!.tracks[1]!.id); expect(quiet.ok && lf.observe(quiet).failures?.map((f) => f.text).join()).toContain('음을 하나도 안 내요')
  })
})

describe('LIVE-BUILD-01 최종 답과 첫 짓기 적용', () => {
  const make = (store: ReturnType<typeof createDocumentStore>) => liveFirstRequest(store, (b) => buildRequest(b, null, undefined, undefined, [], undefined, '숨'), () => undefined)
  it('모두 바로 넣고 최종 답이 빈 단계 → 바로 넣은 것 전체를 다시 확인한 제안 · 첫 짓기 적용은 다시 넣지 않음(같은 작품)', () => {
    const store = createDocumentStore(aiCanvasProject())
    beginLiveWork(store, null)
    const lv = make(store)
    const a = answerWork({ op: 'apply', steps: [...HUM, { connect: { from: '$hum.out', to: 'node-result.audio' } }] })
    expect(a.ok).toBe(true)
    const id = order(store).at(-1)!
    const raw = JSON.stringify({ summary: '숨', steps: [], intent: [{ part: '숨', by: [id], behaves: 'changes' }] })
    const o = lv.parse(raw, store.getCommittedState())
    expect(o.ok).toBe(true); expect(isLiveOutcome(o)).toBe(true)
    if (!o.ok) return
    expect((o as { intent?: { parts: unknown[] } }).intent?.parts.length).toBe(1)
    const seen = lv.observe(o)
    expect(seen.facts.join(' ')).toContain('숨')
    const doc = store.getSnapshot().document
    const r: RepairResult = { outcome: o, attempts: [{ n: 1, answer: raw, problems: [], failures: [] }], calls: 1, stop: 'accepted' }
    firstBuildApply({ store, r, lastOk: null, stopped: false, model: 'cli:claude', ms: 1, runId: null, setNotice: () => undefined })
    expect(aiBuild.get().status).toBe('applied')
    expect(store.getSnapshot().document).toBe(doc) // 다시 넣지 않음
  })
  it('바로 넣은 뒤 남은 단계는 지금 판에 검사(시작 판이 아니라) — 바로 넣은 노드를 이어 마무리', () => {
    const store = createDocumentStore(aiCanvasProject())
    beginLiveWork(store, null)
    const lv = make(store)
    expect(answerWork({ op: 'apply', steps: HUM }).ok).toBe(true)
    const id = order(store).at(-1)!
    const o = lv.parse(JSON.stringify({ summary: '숨', steps: [{ connect: { from: `${id}.out`, to: 'node-result.audio' } }] }), store.getCommittedState())
    expect(o.ok).toBe(true); expect(isLiveOutcome(o)).toBe(false)
  })
  it('바로 넣은 것이 없으면 빈 단계 답은 예전처럼 거절(지어낸 완료 없음)', () => {
    const store = createDocumentStore(aiCanvasProject())
    beginLiveWork(store, null)
    const o = make(store).parse(JSON.stringify({ summary: 'x', steps: [] }), store.getCommittedState())
    expect(o.ok).toBe(false)
  })
})
