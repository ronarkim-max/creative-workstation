/**
 * D9-1 Renat → Max 물체 짓기(가짜 데스크톱 다리 — 진짜 Max 아님 · 실제 Max는 [PC]).
 * T01 짓기·잇기 목록 · T06 실행 취소 한 번 = 그 이름 물체만 지우기 · T08 답 없으면 "확인 안 됨"(다시 보내지 않음) · T09 성공으로 표시 안 함 · T05 원본 아님(앱 범위).
 */
import { describe, expect, it } from 'vitest'
import { createDocumentStore } from '../model/history.ts'
import { createSeedProject } from '../model/seed.ts'
import { buildMaxBoxes, externalHistory, makeUnifiedUndo } from './external-edits.ts'
import { planOf } from './external-tx.ts'
import { maxSpecOf } from './max-box-maker.tsx'

const W = window as unknown as { creativeConnections?: Record<string, unknown> }
const flush = () => new Promise((r) => setTimeout(r, 0))

describe('D9-1 Renat → Max 물체 짓기', () => {
  it('줄 글 → 선언형 목록: 줄마다 물체, 차례대로 잇고 첫 물체가 앱 신호를 받음', () => {
    const s = maxSpecOf('sound', 'scale 0. 1. 110 440\n\ncycle~\n*~ 0.2')
    expect(s).toEqual({ ok: true, spec: { listen: 'sound', input: 'b1', objects: [{ name: 'b1', type: 'scale', args: ['0.', '1.', 110, 440] }, { name: 'b2', type: 'cycle~', args: [] }, { name: 'b3', type: '*~', args: [0.2] }], links: [{ from: 'b1', to: 'b2' }, { from: 'b2', to: 'b3' }] } })
    expect(maxSpecOf('sound', '  \n').ok).toBe(false)
  })
  it('T01·T06: 지으면 기록 한 칸 · 실행 취소 한 번 = 이 짓기의 ai_ 이름 물체만 지우기 · 대상은 앱 범위(원본 파일 아님)', async () => {
    const calls: unknown[] = []
    W.creativeConnections = {
      mcpBuildAI: async (i: unknown) => { calls.push(['build', i]); return { status: 'applied', detail: 'ok', varnames: [] } },
      mcpUndoAI: async (i: unknown) => { calls.push(['undo', i]); return { status: 'applied', detail: 'removed' } },
    }
    const s = maxSpecOf('motion', 'cycle~ 220\ndac~'); if (!s.ok) throw new Error(s.why)
    const r = await buildMaxBoxes('abcd1234', s.spec, '시험')
    expect(r.status).toBe('applied')
    const top = externalHistory.peekUndo()
    expect(top).toMatchObject({ kind: 'max-build', tag: 'abcd1234', varnames: ['ai_abcd1234_rx', 'ai_abcd1234_route', 'ai_abcd1234_b1', 'ai_abcd1234_b2'] })
    expect(planOf(top!, true).target).toMatchObject({ engine: 'max', kind: 'own-scope' })
    expect(calls[0]).toEqual(['build', { target: 'max', tag: 'abcd1234', spec: s.spec, opId: expect.any(String) }])
    const store = createDocumentStore(createSeedProject()), u = makeUnifiedUndo(() => undefined, () => undefined)
    u.undo(store); await flush(); await flush()
    expect(calls[1]).toEqual(['undo', { target: 'max', tag: 'abcd1234', varnames: ['ai_abcd1234_rx', 'ai_abcd1234_route', 'ai_abcd1234_b1', 'ai_abcd1234_b2'] }])
    expect(calls).toHaveLength(2)
  })
  it('T08·T09: 답이 없으면 성공이 아니라 "확인 안 됨"으로 기록 · 다시 보내지 않음 · 거절이면 기록 안 함', async () => {
    let builds = 0
    W.creativeConnections = {
      mcpBuildAI: async () => { builds++; return { status: 'unknown', detail: '시간 안에 답이 없어요 — 어디까지 됐는지 몰라요' } },
      mcpUndoAI: async () => ({ status: 'applied', detail: '' }),
    }
    const s = maxSpecOf('wind', 'cycle~'); if (!s.ok) throw new Error(s.why)
    const r = await buildMaxBoxes('efgh5678', s.spec, '답 없음')
    expect(r.status).toBe('unknown'); expect(r.detail).toContain('어디까지 지었는지 몰라요')
    expect(externalHistory.peekUndo()).toMatchObject({ kind: 'max-build', tag: 'efgh5678', unconfirmed: true })
    expect(builds).toBe(1)
    W.creativeConnections = { mcpBuildAI: async () => ({ status: 'rejected', detail: 'Max build: b1 type not allowed' }), mcpUndoAI: async () => ({ status: 'applied', detail: '' }) }
    const n = externalHistory.entries().length
    const bad = await buildMaxBoxes('ijkl9012', s.spec, '거절')
    expect(bad.status).toBe('rejected'); expect(bad.detail).toContain('type not allowed'); expect(externalHistory.entries().length).toBe(n) // T10: 이유 그대로
  })
  it('T09: 되돌리기 답이 "removed 2 of 4"면 성공으로 치지 않음(확인 안 됨)', async () => {
    W.creativeConnections = {
      mcpBuildAI: async () => ({ status: 'applied', detail: 'ok' }),
      mcpUndoAI: async () => ({ status: 'applied', detail: 'removed 2 of 4 objects' }),
    }
    const s = maxSpecOf('fm', 'cycle~\ndac~'); if (!s.ok) throw new Error(s.why)
    expect((await buildMaxBoxes('mnop3456', s.spec, '일부')).status).toBe('applied')
    const errs: string[] = [], notes: string[] = []
    makeUnifiedUndo((m) => errs.push(m), (m) => notes.push(m)).undo(createDocumentStore(createSeedProject())); await flush(); await flush()
    const said = [...errs, ...notes].join(' ')
    expect(said).toContain('결과 불명: 일부만 지워졌어요(2/4)'); expect(said).toContain('성공으로 치지 않고')
  })
})
