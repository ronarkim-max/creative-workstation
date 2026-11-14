/**
 * CW-601 "서로 다른 편집을 자동 합칠 수 있지만 같은 리소스/port/실제 외부 오브젝트 충돌은 사용자에게 보여주며 어떤 버전을 왜 채택했는지 남는다" — **같은 포트**.
 * 등급: unit(진짜 문서 기록·명령·병합 계획). 값·식·이름·외부 잇기의 충돌은 merge.test.ts에 있음 — 여기는 하나만 받는 입력을 양쪽이 다른 곳에 이은 경우.
 */
import { describe, expect, it } from 'vitest'
import { createDocumentStore } from '../model/history.ts'
import type { Op } from '../model/commands.ts'
import { simExampleProject, SIM_NODE_TEMPLATE_ID as SIM } from './particles.ts'
import { exprNode } from './templates.ts'
import { mergeOps, mergePlan, mergeRecord, type MergeExcluded } from './merge.ts'

let n = 0
const tx = (ops: Op[]) => ({ id: `t${++n}`, label: 'x', origin: 'user' as const, ops })
const add = (id: string, src: string): Op => ({ type: 'node.add', args: { node: exprNode(id, src), position: { x: 0, y: 900 } } })
const into = (edgeId: string, from: string): Op => ({ type: 'edge.connect', args: { edge: { id: edgeId, source: { nodeId: from, portId: 'out' }, target: { nodeId: 'node-audio-fm', portId: 'mod' } }, replace: true } })
const modSource = (s: ReturnType<typeof createDocumentStore>) => Object.values(s.getSnapshot().document.composition.edges).filter((e) => e.target.nodeId === 'node-audio-fm' && e.target.portId === 'mod').map((e) => e.source.nodeId)

describe('CW-601 같은 포트 충돌', () => {
  const base = simExampleProject() // 정렬도(입자) → FM mod 가 이미 이어져 있음(하나만 받는 입력)
  it('양쪽이 같은 입력을 다른 곳에 이었으면 충돌로 보이고(무엇과 부딪혔는지), 기본으로는 원래 것이 남는다 · 버전 것을 고르면 바꿔 끼우고 실행 취소 1번', () => {
    const ours = createDocumentStore(structuredClone(base)), theirs = createDocumentStore(structuredClone(base))
    expect(ours.dispatch(tx([add('n-ours', '0.2'), into('e-ours', 'n-ours')])).ok).toBe(true)
    expect(theirs.dispatch(tx([add('n-theirs', '0.8'), into('e-theirs', 'n-theirs')])).ok).toBe(true)
    const items = mergePlan(base, ours.getSnapshot().document, theirs.getSnapshot().document)
    const edge = items.find((i) => i.key === 'e+:e-theirs')!
    expect(edge.conflict).toBe(true); expect(edge.note).toContain('원래에서도 이 입력을 다른 곳에 이었어요'); expect(edge.note).toContain('바꿔 끼워요')
    // 기본(충돌 아닌 것만): 새 노드는 들어오지만 소리 입력은 원래 것 그대로
    const auto = new Set(items.filter((i) => !i.conflict).map((i) => i.key))
    const r1 = mergeOps(ours.getCommittedState(), theirs.getSnapshot().document, items, auto, new Set()); if (!r1.ok) throw new Error(r1.message)
    const keep = createDocumentStore(structuredClone(ours.getSnapshot().document)); expect(keep.dispatch(tx(r1.ops)).ok).toBe(true)
    expect(modSource(keep)).toEqual(['n-ours'])
    // 사람이 버전 것을 고름: 바꿔 끼움(둘 다 남거나 통째로 막히지 않음)
    const all = new Set(items.map((i) => i.key))
    const r2 = mergeOps(ours.getCommittedState(), theirs.getSnapshot().document, items, all, new Set()); if (!r2.ok) throw new Error(r2.message)
    const before = ours.getHistory().past.length
    expect(ours.dispatch({ ...tx(r2.ops), label: '버전에서 가져오기' }).ok).toBe(true)
    expect(modSource(ours)).toEqual(['n-theirs']); expect(ours.getHistory().past.length).toBe(before + 1)
    ours.undo(); expect(modSource(ours)).toEqual(['n-ours'])
  })
  it('버전만 바꿔 끼운 것(원래는 갈라질 때 그대로)은 충돌이 아니다 — 빼기 + 더하기가 함께 들어간다', () => {
    const ours = createDocumentStore(structuredClone(base)), theirs = createDocumentStore(structuredClone(base))
    expect(theirs.dispatch(tx([add('n-theirs', '0.8'), into('e-theirs', 'n-theirs')])).ok).toBe(true)
    const items = mergePlan(base, ours.getSnapshot().document, theirs.getSnapshot().document)
    expect(items.find((i) => i.key === 'e+:e-theirs')!.conflict).toBe(false)
    const r = mergeOps(ours.getCommittedState(), theirs.getSnapshot().document, items, new Set(items.map((i) => i.key)), new Set()); if (!r.ok) throw new Error(r.message)
    expect(ours.dispatch(tx(r.ops)).ok).toBe(true)
    expect(modSource(ours)).toEqual(['n-theirs']); expect(modSource(ours)).not.toContain(SIM)
  })
})

describe('CW-601 채택 기록(독립 검토 Codex 11-14)', () => {
  it('합치기 거래 이름에 충돌마다 사람이 고른 쪽이 남는다 — 충돌 없으면 예전 이름 그대로', () => {
    const items = [{ kind: 'param', key: 'a', label: 'Mapper Amount', conflict: true }, { kind: 'param', key: 'b', label: 'Rate', conflict: true }, { kind: 'param', key: 'c', label: 'Seed', conflict: false }] as never
    expect(mergeRecord('실험', items, new Set(['a', 'c']))).toBe('합치기: 실험 · 충돌 2개 사람이 고름 — 버전 것 1 · 원래 유지 1 (버전 것: Mapper Amount)')
    expect(mergeRecord('실험', items, new Set(['c']))).toBe('합치기: 실험 · 충돌 2개 사람이 고름 — 버전 것 0 · 원래 유지 2')
    expect(mergeRecord('실험', [] as never, new Set())).toBe('합치기: 실험')
    expect(mergeRecord('긴 이름'.repeat(40), items, new Set(['a'])).length).toBeLessThanOrEqual(120)
    // 독립 검토 2차: 기록은 실제로 들어간 것 기준 — 버전 것을 골랐지만 보호로 빠진 충돌은 따로 · 길면 라벨을 줄이고 "외 n개"(숫자는 안 자름)
    expect(mergeRecord('실험', items, new Set(['a', 'b']), new Set(['b']), [{ key: 'a', why: 'protected' }])).toBe('합치기: 실험 · 충돌 2개 사람이 고름 — 버전 것 1 · 원래 유지 0 · 버전 것을 골랐지만 보호한 노드라 뺌 1 (버전 것: Rate)')
    const many = Array.from({ length: 12 }, (_, i) => ({ kind: 'param', key: `k${i}`, label: `아주 긴 파라미터 이름 ${i}`, conflict: true })) as never
    const keys = new Set(Array.from({ length: 12 }, (_, i) => `k${i}`)), long = mergeRecord('실험', many, keys)
    expect(long.length).toBeLessThanOrEqual(120); expect(long).toContain('버전 것 12'); expect(long).toMatch(/외 \d+개\)$/)
  })
})
describe('CW-601 빠진 까닭(독립 검토 Codex 11-14 3차)', () => {
  it('보호가 아닌 까닭으로 빠진 충돌을 "보호로 뺌"이라 적지 않음 · 까닭을 모르면 "넣지 못함" · 머리글이 길어도 숫자는 자르지 않고 버전 이름을 줄임', () => {
    const items = [{ kind: 'node-add', key: 'n', label: '새 노드', conflict: true }, { kind: 'param', key: 'p', label: 'Rate', conflict: true }, { kind: 'param', key: 'q', label: 'Seed', conflict: true }] as never
    const ex: MergeExcluded[] = [{ key: 'n', why: 'conflict-node-add' }]
    const r = mergeRecord('실험', items, new Set(['n', 'p', 'q']), new Set(['p']), ex)
    expect(r).toContain('버전 것 1'); expect(r).toContain('원래에도 같은 ID의 노드가 새로 생겨 넣지 않음 1'); expect(r).not.toContain('보호'); expect(r).toContain('넣지 못함 1')
    const long = mergeRecord('아주 긴 버전 이름'.repeat(12), items, new Set(['n', 'p', 'q']), new Set(['p']), ex)
    expect(long.length).toBeLessThanOrEqual(120); expect(long).toContain('충돌 3개'); expect(long).toContain('버전 것 1'); expect(long).toContain('넣지 못함 1'); expect(long).toContain('…')
  })
  it('mergeOps가 빠진 까닭을 돌려준다: 충돌인 노드 더하기 · 보호한 노드', () => {
    const base = simExampleProject(), ours = structuredClone(base), theirs = structuredClone(base)
    const n = { ...structuredClone(base.composition.nodes['node-mapper']!), id: 'dup', label: '버전 노드' }
    ;(theirs.composition.nodes as Record<string, unknown>).dup = n; theirs.composition.nodeOrder.push('dup'); theirs.layout.nodes.dup = { x: 0, y: 0 }
    ;(ours.composition.nodes as Record<string, unknown>).dup = { ...n, label: '원래 노드' }; ours.composition.nodeOrder.push('dup'); ours.layout.nodes.dup = { x: 0, y: 0 }
    theirs.composition.nodes['node-mapper']!.params[0]!.base = 0.33
    const items = mergePlan(base, ours, theirs), store = createDocumentStore(ours)
    const add = items.find((it) => it.kind === 'node-add')!, par = items.find((it) => it.kind === 'param')!
    expect(add.conflict).toBe(true)
    const r = mergeOps(store.getCommittedState(), theirs, items, new Set([add.key, par.key]), new Set())
    if (!r.ok) throw new Error(r.message)
    expect(r.excluded).toEqual([{ key: add.key, why: 'conflict-node-add' }]); expect(r.applied).toEqual([par.key])
    const p2 = mergeOps(store.getCommittedState(), theirs, items, new Set([par.key]), new Set(['node-mapper']))
    expect(p2.ok).toBe(false) // 보호해서 넣을 것이 없음
  })
})

