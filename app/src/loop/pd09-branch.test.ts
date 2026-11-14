/**
 * PD-09 완료 조건(마스터 플랜): "완성된 한 작품을 세 가지 다른 생성법으로 분기, 실제 결과를 비교 후 한 성질만 원본 작품에 가져와 Undo/Redo 가능."
 * + GAP-009(RANDOM-BROKEN-Q): 실행이 막힌 구조도 지우지 않고 정확한 이유와 함께 남김. 등급: unit(결과 바퀴와 같은 계산). 화면은 e2e.
 */
import { describe, expect, it } from 'vitest'
import { firstArtworkProject } from './artwork.ts'
import { lawVariants } from './law-variants.ts'
import { compareVersions } from './branch-compare.ts'
import { mergeNeeds, mergeOps, mergePlan } from './merge.ts'
import { createDocumentStore } from '../model/history.ts'
import { executeTransaction } from '../model/commands.ts'
import { serializeProject } from '../model/session.ts'

let n = 0
const ids = () => `id-${++n}`

describe('PD-09 한 작품 → 세 가지 다른 생성법(매체마다) → 같은 시계로 나란히 → 한 성질만 원래로 → 실행 취소·다시 실행', () => {
  const original = firstArtworkProject()
  const vs = lawVariants(original, 5, ids)
  const law = vs.filter((v) => v.kind === 'law' && v.ok)
  it('법칙이 다른 후보가 소리·3D·관계(입자 → 발진기 구조) 세 매체에 걸쳐 있다 · 원래 작품은 그대로', () => {
    const names = law.map((v) => v.name)
    expect(names.some((x) => /변조|최고점/.test(x))).toBe(true)
    expect(names.some((x) => x.startsWith('3D:'))).toBe(true)
    expect(names.some((x) => x.startsWith('관계:'))).toBe(true)
    expect(serializeProject(original)).toBe(serializeProject(firstArtworkProject()))
  })
  it('나란히 재기: 각 후보는 자기가 바꾼 매체의 실제 출력에서 원래와 다르고, 바꾼 구조 수를 말한다 · 점수·순위 없음', () => {
    const pick = (re: RegExp) => law.find((v) => re.test(v.name))!
    const chosen = [pick(/^놀람/), pick(/^3D:/), pick(/^관계:/)]
    const c = compareVersions({ name: '원래', document: original }, chosen.map((v, i) => ({ id: `v${i}`, name: v.name, base: original, document: v.document! })), 4)
    expect(c.columns.map((x) => x.executable)).toEqual([true, true, true, true])
    const row = (what: string) => c.rows.find((r) => r.what === what)!
    expect(row('소리 변조 지수').differs[1]).toBe(true) // 소리 법칙
    expect(row('3D 표면 출렁임').differs[2]).toBe(true) // 3D 법칙
    expect(row('발진기 질서도').differs[3]).toBe(true) // 관계
    expect(c.columns[3]!.changes.edges).toBe(1)
    expect(c.note).toMatch(/점수·순위 없음/)
    expect(JSON.stringify(c)).not.toMatch(/score|rank/i)
  })
  it('한 성질만: 3D 후보에서 그 식 노드와 연결만 골라 원래로 — 다른 후보의 것은 안 옴 · 실행 취소 한 칸 · 다시 실행', () => {
    const v = law.find((x) => x.name.startsWith('3D:'))!
    const store = createDocumentStore(original)
    const items = mergePlan(original, store.getSnapshot().document, v.document!)
    expect(items.length).toBeGreaterThan(0)
    const take = new Set(items.map((i) => i.key))
    const r = mergeOps(store.getCommittedState(), v.document!, items, take, new Set())
    if (!r.ok) throw new Error(r.message)
    const res = store.dispatch({ id: 'pull', label: '3D 법칙만 가져오기', origin: 'user', ops: r.ops })
    expect(res.ok).toBe(true)
    const after = store.getSnapshot().document
    expect(after.composition.nodeOrder.some((id) => after.composition.nodes[id]!.label.startsWith('3D:'))).toBe(true)
    expect(after.composition.nodeOrder.some((id) => /변조|최고점/.test(after.composition.nodes[id]!.label))).toBe(false)
    store.undo(); expect(serializeProject(store.getSnapshot().document)).toBe(serializeProject(original))
    store.redo(); expect(serializeProject(store.getSnapshot().document)).toBe(serializeProject(after))
  })
  it('DL-063 필수 의존성: 3D 후보의 새 연결만 고르고 새 식 노드를 빼면 "필수"로 알려 줌(몰래 넣지 않음) · 함께 고르면 합쳐짐', () => {
    const v = law.find((x) => x.name.startsWith('3D:'))!
    const items = mergePlan(original, original, v.document!)
    const nodeAdd = items.find((i) => i.kind === 'node-add')!
    const take = new Set(items.filter((i) => i.key !== nodeAdd.key).map((i) => i.key))
    const needs = mergeNeeds(original, items, take)
    expect(needs.length).toBeGreaterThan(0)
    expect(needs.every((n) => n.needs.key === nodeAdd.key)).toBe(true)
    expect(mergeOps({ document: original, revision: 0 }, v.document!, items, take, new Set()).ok).toBe(false)
    take.add(nodeAdd.key)
    expect(mergeNeeds(original, items, take)).toEqual([])
    expect(mergeOps({ document: original, revision: 0 }, v.document!, items, take, new Set()).ok).toBe(true)
  })
  it('GAP-009: 실행이 막힌 버전(0-지연 고리)도 지우지 않고 "실행 안 됨 + 어느 연결이 왜"를 남기고, 다른 버전 비교는 계속', () => {
    // 식 노드 출력을 자기 입력으로 — 지연 없는 고리(구조 판정이 막음)
    const v = law.find((x) => x.name.startsWith('3D:'))!, doc = v.document!
    const exprId = doc.composition.nodeOrder.find((id) => doc.composition.nodes[id]!.label.startsWith('3D:'))!
    const r = executeTransaction({ document: doc, revision: 0 }, { id: 'loop', label: '고리', origin: 'user', ops: [{ type: 'edge.connect', args: { edge: { id: 'self', source: { nodeId: exprId, portId: 'out' }, target: { nodeId: exprId, portId: 'in' } } } }] })
    if (!r.ok) throw new Error(r.error.message)
    const c = compareVersions({ name: '원래', document: original }, [{ id: 'broken', name: '고리', base: original, document: r.state.document }, { id: 'ok', name: v.name, base: original, document: doc }], 2)
    expect(c.columns[1]).toMatchObject({ executable: false })
    expect(c.columns[1]!.blocked.join(' ')).toMatch(/self: .*zero-delay-cycle/)
    expect(c.columns[2]!.executable).toBe(true)
    expect(c.rows.every((row) => row.series[1] === null)).toBe(true) // 지어내지 않음
  })
})

describe('PD-09 코드 일부만 3-way(전에는 식 바뀜이 말없이 빠졌음)', () => {
  const withExpr = () => {
    const r = executeTransaction({ document: firstArtworkProject(), revision: 0 }, { id: 'x', label: 'x', origin: 'user', ops: [{ type: 'node.add', args: { node: { id: 'node-law', kind: 'mapper', label: '법칙', mock: false, effects: ['pure'], code: { lang: 'expr', source: 'x' }, ports: [{ id: 'in', label: 'x', direction: 'in', domain: 'control', accepts: 'multi', combine: 'control-sum' }, { id: 'out', label: 'Value', direction: 'out', domain: 'control' }], params: [], feedthrough: [['in', 'out']] }, position: { x: 0, y: 0 } } }] })
    if (!r.ok) throw new Error(r.error.message); return r.state.document
  }
  const setCode = (p: ReturnType<typeof withExpr>, src: string) => { const r = executeTransaction({ document: p, revision: 0 }, { id: 'c', label: 'c', origin: 'user', ops: [{ type: 'node.code.set', args: { nodeId: 'node-law', source: src } }] }); if (!r.ok) throw new Error(r.error.message); return r.state.document }
  it('버전에서만 식을 바꾸면 자동으로 골라져 가져오고 · 둘 다 바꾸면 충돌(기본 원래 유지, 섞지 않음)', () => {
    const base = withExpr(), theirs = setCode(base, 'x * x')
    const items = mergePlan(base, base, theirs)
    const code = items.find((i) => i.kind === 'code')!
    expect(code).toMatchObject({ conflict: false, base: 'x', theirs: 'x * x' })
    const r = mergeOps({ document: base, revision: 0 }, theirs, items, new Set([code.key]), new Set()); if (!r.ok) throw new Error(r.message)
    expect(r.ops).toContainEqual({ type: 'node.code.set', args: { nodeId: 'node-law', source: 'x * x' } })
    const ours = setCode(base, 'x + 1')
    expect(mergePlan(base, ours, theirs).find((i) => i.kind === 'code')).toMatchObject({ conflict: true, ours: 'x + 1', theirs: 'x * x' })
  })
})
