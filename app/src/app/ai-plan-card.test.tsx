// CW-701·704·706: AI 변경 전 계획 카드(그래프 변화·읽기/쓰기 키·기준 수정·사람 수정 보전·비용/권한 경계)와 실행 기록(run manifest).
// 등급: unit(jsdom, **가짜 모델 답** — real-ai 아님). 틀린 답 → 문제 목록 → 고친 답 → 카드에 시도·경계 · 적용·버림이 기록에 남음.
import { act, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { createDocumentStore } from '../model/history.ts'
import { applyProposal } from '../model/session.ts'
import { transaction } from './editing.ts'
import { firstArtworkProject } from '../loop/artwork.ts'
import { planWithRepair } from '../loop/ai-plan.ts'
import { aiRuns, attemptRows, boundaryLines, type AIBoundary } from '../loop/ai-run-log.ts'
import { AIPlanCard, AIRunLog } from './ai-plan-card.tsx'
import { opLines } from '../loop/ai-op-lines.ts'

const LOCAL: AIBoundary = { route: 'local-ollama', paidApi: 'blocked', network: 'localhost-only', tools: 'none', writes: 'none-until-human-applies' }
afterEach(() => aiRuns.reset())

async function plan() {
  const store = createDocumentStore(firstArtworkProject())
  const base = { document: store.getSnapshot().document, revision: store.getSnapshot().committedRevision }
  const answers = [
    { summary: '포트 지어냄', steps: [{ add: 'expr', as: 'law', code: 'x * 2' }, { connect: { from: 'node-mapper.nope', to: '$law.in' } }] },
    { summary: '고침', steps: [{ add: 'expr', as: 'law', label: '계획 카드 법칙', code: 'x * 2' }, { connect: { from: 'node-mapper.out', to: '$law.in' } }, { connect: { from: '$law.out', to: 'node-audio-fm.mod', replace: true } }] },
  ]
  let k = 0
  const r = await planWithRepair(async () => JSON.stringify(answers[Math.min(k++, 1)]), base as never, 3)
  const id = aiRuns.add({ at: 0, kind: 'plan', instruction: '정렬로 변조', model: 'fake-test-model', boundary: LOCAL, calls: r.calls, attempts: attemptRows(r.attempts), stop: r.stop, ms: 12, baseRevision: base.revision, writeKeys: r.outcome.ok ? r.outcome.proposal.writeKeys.length : 0, fate: 'in-review' })
  return { store, r, id }
}

describe('CW-701 변경 전 계획 카드', () => {
  it('틀린 답 → 고친 답: 카드에 그래프 변화(명령 그대로)·쓰는 곳·기준 수정·경계·시도 기록', async () => {
    const { store, r, id } = await plan()
    expect(r.outcome.ok).toBe(true)
    if (!r.outcome.ok) return
    expect(r.calls).toBe(2)
    render(<AIPlanCard proposal={r.outcome.proposal} target={store} runId={id} />)
    const card = screen.getByRole('region', { name: 'AI 변경 전 계획' })
    expect(card.textContent).toMatch(/노드 더하기: 계획 카드 법칙 \(mapper\)/)
    expect(card.textContent).toMatch(/잇기: .*계획 카드 법칙\.out → .*mod \(원래 연결 바꿈\)/) // 더하는 노드도 이름으로
    expect(card.textContent).toMatch(/기준 수정 0 · 지금 수정 0 — 그 뒤 바뀐 것 없음/)
    expect(screen.getByRole('list', { name: '쓰는 곳' }).children.length).toBe(r.outcome.proposal.writeKeys.length)
    expect(screen.getByRole('list', { name: '비용·권한 경계' }).textContent).toMatch(/종량제 API: 막힘.*127\.0\.0\.1.*AI 부름 2번/)
    expect(screen.getByRole('list', { name: '시도 기록' }).textContent).toMatch(/1번째: hallucinated-port.*2번째: 문제 없음/)
  })
  it('사람이 그 사이 작품을 고치면: 기준 수정 뒤 몇 번 바뀌었는지 · 덮어쓰지 않고 다시 검사한다고 알림', async () => {
    const { store, r, id } = await plan()
    if (!r.outcome.ok) throw new Error('plan')
    const node = store.getSnapshot().document.composition.nodes['node-mapper']!, p = node.params[0]!
    store.dispatch(transaction([{ type: 'param.set', args: { nodeId: 'node-mapper', paramId: p.id, base: p.base === p.max ? p.min : p.max } }], '사람 손'))
    render(<AIPlanCard proposal={r.outcome.proposal} target={store} runId={id} />)
    expect(screen.getByRole('region', { name: 'AI 변경 전 계획' }).textContent).toMatch(/기준 수정 0 · 지금 수정 1 — 그 뒤 1번 바뀜: .*덮어쓰지 않고/)
  })
  it('경계를 모르는 예전 다리는 "알려 주지 않음"으로(지어내지 않음) · 사용자가 종량제를 켠 경우 그대로', () => {
    expect(boundaryLines(null)[0]).toMatch(/알려 주지 않음/)
    expect(boundaryLines({ ...LOCAL, route: 'subscription-cli', paidApi: 'allowed-by-user', network: 'cli-own-service', tools: 'plan-mode-no-tools' }).join(' ')).toMatch(/구독 CLI.*사용자가 직접 켬.*계획 모드/)
  })
  it('opLines는 모든 명령을 한 줄씩(값·끊기·식)', () => {
    const lines = opLines([{ type: 'param.set', args: { nodeId: 'a', paramId: 'gain', base: 0.5 } }, { type: 'edge.disconnect', args: { edgeId: 'e1' } }, { type: 'node.code.set', args: { nodeId: 'a', source: 'x+1' } }], (x) => `#${x}`)
    expect(lines).toEqual(['값: #a · gain → 0.5', '연결 끊기: e1', '식 쓰기: #a = x+1'])
  })
})

describe('CW-706 AI 실행 기록(run manifest)', () => {
  it('요청 한 줄 · 사람이 한 일 순서 · 내보내기에 토큰은 unknown(지어내지 않음)', async () => {
    const { store, r, id } = await plan()
    if (!r.outcome.ok) throw new Error('plan')
    render(<AIRunLog />)
    expect(screen.getByRole('table', { name: 'AI 실행 기록' }).textContent).toMatch(/정렬로 변조.*fake-test-model · 로컬.*2.*accepted.*검토 중/)
    const applied = applyProposal(store, r.outcome.proposal)
    expect(applied.status).toBe('applied')
    act(() => aiRuns.mark(id, 'applied', '검토 후 적용', 5))
    expect(screen.getByRole('table', { name: 'AI 실행 기록' }).textContent).toMatch(/적용/)
    const out = JSON.parse(aiRuns.exportJson())
    expect(out.runs[0]).toMatchObject({ calls: 2, tokens: 'unknown', fate: 'applied', human: [{ what: '검토 후 적용' }], boundary: { paidApi: 'blocked' } })
    expect(out.runs[0].attempts.map((a: { failureCodes: string[] }) => a.failureCodes)).toEqual([['hallucinated-port'], []])
    expect(JSON.stringify(out)).not.toMatch(/포트 지어냄/) // 답 원문은 기록에 넣지 않음
  })
  it('기록은 60줄까지(오래된 것부터 빠짐)', () => {
    for (let i = 0; i < 65; i++) aiRuns.add({ at: i, kind: 'plan', instruction: `r${i}`, model: null, boundary: null, calls: 1, attempts: [], stop: 'accepted', ms: 1, baseRevision: 0, writeKeys: 0, fate: 'no-proposal' })
    expect(aiRuns.get().length).toBe(60)
    expect(aiRuns.get()[0]!.instruction).toBe('r64')
  })
})

describe('CW-701 계획 카드 — WORLD-LANE-TOUCH(사용자 확정 11-23 08:12)', () => {
  it('타임라인이 잡은 값을 바꾸는 제안이면 "그 자리에 점도 생김"을 보임 · 잡히지 않은 값이면 안 보임(지어내지 않음)', async () => {
    const { addWorldLane, setWorldLanePoint } = await import('../model/world-lanes.ts')
    const { defaultTimeline } = await import('../model/timeline.ts')
    const { createProposal } = await import('../model/session.ts')
    const { resourceKey } = await import('../model/commands.ts')
    const p = firstArtworkProject(), store = createDocumentStore(p)
    const n = p.composition.nodes['node-mapper']!, q = n.params.find((x) => x.max > x.min)!, key = resourceKey(['param.value', n.id, q.id])
    const mk = () => { const r = createProposal(store.getCommittedState(), transaction([{ type: 'param.set', args: { nodeId: n.id, paramId: q.id, base: q.min } }], 'AI 제안'), { readKeys: [key], scope: [key] }); if (!r.ok) throw new Error(r.error.message); return r.proposal }
    const first = render(<AIPlanCard proposal={mk()} target={store} />)
    expect(first.container.querySelector('[data-lane-touch]')).toBeNull()
    first.unmount()
    const tl = setWorldLanePoint(addWorldLane(defaultTimeline(p), { id: 'wl', node: n.id, param: q.id, min: q.min, max: q.max, points: [] }), 'wl', 0, 0.5, 'linear')
    expect(store.dispatch(transaction([{ type: 'timeline.set', args: { timeline: tl } }], 'lane')).ok).toBe(true)
    const { container } = render(<AIPlanCard proposal={mk()} target={store} />)
    expect(container.querySelector('[data-lane-touch="1"]')?.textContent).toContain(`${n.label} · ${q.id}`)
    expect(container.textContent).toContain('그 값의 타임라인 점은 따로 더함')
  })
})
