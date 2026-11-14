/**
 * CW-603 "원본을 보존하며 선택하지 않은 media/모듈레이션/상태는 바뀌지 않고 실패 시 전체 transaction 롤백" — 입자 말고 **다른 매체**(3D 형태 · 소리 · 발진기)로.
 * 등급: unit(진짜 버전·문서 기록·명령). 기존 p6.test의 CW-603(입자)에 더한다.
 */
import { describe, expect, it } from 'vitest'
import { createDocumentStore } from '../model/history.ts'
import { serializeProject } from '../model/format.ts'
import type { Transaction } from '../model/commands.ts'
import type { Project } from '../model/types.ts'
import { firstArtworkProject } from './artwork.ts'
import { FORM_NODE_TEMPLATE_ID as FORM } from './form3d.ts'
import { isOscNode } from './oscillators.ts'
import { objectDiff, proposalFromPicks, type Version } from './branch.ts'
import { rulesFor } from './object.ts'

const version = (doc: Project): Version => { const base = Object.freeze({ document: structuredClone(doc), revision: 0 }); return { id: 'V', name: 'V', parentId: null, experiment: { base, store: createDocumentStore(structuredClone(doc)) } } as unknown as Version }
const set = (nodeId: string, paramId: string, base: number): Transaction => ({ id: `s-${nodeId}-${paramId}`, label: 'v', origin: 'user', ops: [{ type: 'param.set', args: { nodeId, paramId, base } }] })
const value = (p: Project, nodeId: string, paramId: string) => p.composition.nodes[nodeId]!.params.find((q) => q.id === paramId)!.base

describe('CW-603 부분 채택 — 3D 형태·소리·발진기', () => {
  const base = firstArtworkProject()
  const osc = base.composition.nodeOrder.find((id) => isOscNode(base.composition.nodes[id]))!
  const audio = base.composition.nodeOrder.find((id) => base.composition.nodes[id]!.kind === 'audio')!
  const pid = (nodeId: string) => base.composition.nodes[nodeId]!.params.find((q) => q.id !== 'seed')!
  const change = (v: Version, nodeId: string) => { const q = pid(nodeId), to = q.base === (q.max ?? q.base + 1) ? (q.min ?? q.base - 1) : (q.max ?? q.base + 1); expect(v.experiment.store.dispatch(set(nodeId, q.id, to)).ok).toBe(true); return { paramId: q.id, from: q.base, to } }

  it('버전에서 형태·소리·발진기를 모두 바꿨어도 고른 것(형태 값)만 들어가고 소리·발진기 값은 그대로 · 실행 취소 1번 · 버전과 갈라진 시점 작품은 그대로', () => {
    const v = version(base)
    const f = change(v, FORM), a = change(v, audio), o = change(v, osc)
    const rules = rulesFor(v.experiment.base.document, { particles: [], shapes: [], form: [{ nodeId: FORM, key: '4|5', vertex: 0 }] })
    const items = objectDiff(v, rules.producers)
    const mine = items.filter((i) => i.key === `p:${FORM}/${f.paramId}`)
    expect(mine).toHaveLength(1)
    const prop = proposalFromPicks(v, mine, '형태만'); if (!prop.ok) throw new Error(prop.error.message)
    const store = createDocumentStore(structuredClone(base)), frozen = serializeProject(v.experiment.base.document), theirs = serializeProject(v.experiment.store.getCommittedState().document)
    expect(store.dispatch(prop.proposal.transaction).ok).toBe(true)
    const doc = store.getSnapshot().document
    expect(value(doc, FORM, f.paramId)).toBe(f.to)
    expect(value(doc, audio, a.paramId)).toBe(a.from); expect(value(doc, osc, o.paramId)).toBe(o.from) // 고르지 않은 매체는 그대로
    expect(store.getHistory().past).toHaveLength(1)
    store.undo(); expect(serializeProject(store.getSnapshot().document)).toBe(serializeProject(base))
    expect(serializeProject(v.experiment.base.document)).toBe(frozen); expect(serializeProject(v.experiment.store.getCommittedState().document)).toBe(theirs) // 원본·버전 보존
  })
  it('고른 것 중 하나라도 지금 작품에 못 넣으면(그 노드가 없어짐) 전체가 들어가지 않는다 — 넣을 수 있던 것도 반쯤 들어가지 않음', () => {
    const v = version(base)
    const f = change(v, FORM), a = change(v, audio)
    const items = objectDiff(v, [FORM, audio])
    const picks = items.filter((i) => i.key === `p:${FORM}/${f.paramId}` || i.key === `p:${audio}/${a.paramId}`)
    expect(picks).toHaveLength(2)
    // 지금 원래 작품에서는 그 사이 형태 노드가 지워졌다
    const now = createDocumentStore(structuredClone(base))
    expect(now.dispatch({ id: 'rm', label: 'rm', origin: 'user', ops: [{ type: 'node.remove', args: { nodeId: FORM } }] }).ok).toBe(true)
    const before = serializeProject(now.getSnapshot().document)
    const prop = proposalFromPicks(v, picks, '둘 다', now.getCommittedState())
    const applied = prop.ok ? now.dispatch(prop.proposal.transaction) : null
    expect(prop.ok && applied?.ok).toBeFalsy() // 제안 단계나 적용 단계 중 한 곳에서 막힘
    expect(serializeProject(now.getSnapshot().document)).toBe(before) // 소리 값만 몰래 들어가지 않음
    expect(value(now.getSnapshot().document, audio, a.paramId)).toBe(a.from)
  })
})
