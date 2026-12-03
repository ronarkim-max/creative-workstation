/**
 * D7 최소 기반 시험(등급: unit — 작품 기록 DocumentStore 진짜 명령). 수용 기준 ID는 명세 D7 4절 그대로(T06·T08은 4단).
 * 명세 2절 예: 사람 필터 생성 → AI Pd 모듈 채택 → 사람 영상 색 수정. Ctrl+Z는 색 수정 취소, AI 카드 revert는 뒤 독립 변경을 지키며 Pd 변경 취소.
 */
import { describe, expect, it } from 'vitest'
import { applyPatches } from 'immer'
import { createDocumentStore, type DocumentStore } from './history.ts'
import { createSeedProject } from './seed.ts'
import { addTrack } from './music-edit.ts'
import { emptyMusic, type MusicSection } from './music.ts'
import { serializeProject } from './format.ts'
import { sha256Hex } from './pd-defs.ts'
import { withPdCandidate } from '../app/cm-candidates.ts'
import type { GraphNode, Project } from './types.ts'
import type { Op } from './commands.ts'

const fp = (d: Project) => sha256Hex(serializeProject(d)) // 정규화된 작품 지문(저장 꼴 = 파일 형식)
const ids = () => { let k = 0; return (p = 'x') => `${p}${++k}` }

function setup() {
  const p = createSeedProject()
  const store = createDocumentStore(p)
  const doc = () => store.getSnapshot().document
  const firstNode = doc().composition.nodeOrder.map((id) => doc().composition.nodes[id]!).find((n) => n.params.length > 0)!
  const param = firstNode.params[0]!
  const tx = (id: string, origin: 'user' | 'ai', ops: Op[]) => { const r = store.dispatch({ id, label: id, origin, ops }); if (!r.ok) throw new Error(`${id}: ${r.error.message}`); return r.entry }
  const newId = ids()
  const music = (): MusicSection => addTrack(doc().music ?? emptyMusic(), 'empty', newId, 'Pd 모듈').music
  return { store, doc, firstNode, param, tx, music, newId }
}
/** 사람 필터 노드(복사해 새 id) */
const filterNode = (n: GraphNode, id: string): GraphNode => ({ ...structuredClone(n), id, label: '필터' })

describe('D7 공통 기록 · 선택적 되돌리기', () => {
  it('D7-T01 사람/AI 혼합: Ctrl+Z는 누가 했든 마지막 확정 변경부터', () => {
    const s = setup()
    s.tx('human-filter', 'user', [{ type: 'node.add', args: { node: filterNode(s.firstNode, 'filter1'), position: { x: 10, y: 10 } } }])
    const m = s.music()
    s.tx('ai-pd', 'ai', [{ type: 'music.set', args: { music: { ...m, tracks: m.tracks.map((t) => ({ ...t, pd: { patch: 'obj 10 10 osc~ 220;\nobj 10 40 dac~;\nconnect 0 0 1 0;' } })) } } }])
    const before = s.param.base
    s.tx('human-color', 'user', [{ type: 'param.set', args: { nodeId: s.firstNode.id, paramId: s.param.id, base: before === 0.5 ? 0.25 : 0.5 } }])
    expect(s.store.undo().ok && s.store.getHistory().future.at(-1)!.transactionId).toBe('human-color')
    expect(s.store.undo().ok && s.store.getHistory().future.at(-1)!.transactionId).toBe('ai-pd')
    expect(s.store.undo().ok && s.store.getHistory().future.at(-1)!.transactionId).toBe('human-filter')
  })

  it('D7-T02 선택적 되돌리기: AI Pd 변경만 취소 · 앞뒤 사람 편집(필터·색) 유지 · 새 트랜잭션 한 칸', () => {
    const s = setup()
    s.tx('human-filter', 'user', [{ type: 'node.add', args: { node: filterNode(s.firstNode, 'filter1'), position: { x: 10, y: 10 } } }])
    const beforeAi = s.doc()
    const m = s.music()
    s.tx('ai-pd', 'ai', [{ type: 'music.set', args: { music: { ...m, tracks: m.tracks.map((t) => ({ ...t, pd: { patch: 'obj 10 10 osc~ 220;' } })) } } }])
    const color = s.param.base === 0.5 ? 0.25 : 0.5
    s.tx('human-color', 'user', [{ type: 'param.set', args: { nodeId: s.firstNode.id, paramId: s.param.id, base: color } }])
    const n = s.store.getHistory().past.length
    const r = s.store.revert(['ai-pd'], { id: 'rv1', label: 'AI Pd 모듈 되돌림', origin: 'user' })
    expect(r.ok).toBe(true)
    const d = s.doc()
    expect(d.music).toEqual(beforeAi.music) // AI 변경 취소
    expect(d.composition.nodes.filter1).toBeDefined() // 앞 사람 편집 유지
    expect(d.composition.nodes[s.firstNode.id]!.params.find((p) => p.id === s.param.id)!.base).toBe(color) // 뒤 사람 편집 유지
    expect(s.store.getHistory().past.length).toBe(n + 1)
    expect(s.store.getHistory().past.at(-1)!.reverts).toEqual(['ai-pd'])
    expect(s.store.getHistory().past.at(-1)!.origin).toBe('user')
    // 같은 것을 두 번 되돌리지 않음
    const again = s.store.revert(['ai-pd'], { id: 'rv2', label: 'x', origin: 'user' })
    expect(!again.ok && again.plan?.code).toBe('already-reverted')
  })

  it('D7-T03 의존·충돌: 이유를 보이고 넣지 않음 · 선택지 cancel/include-later · 함께 되돌리기를 고르면 그 뒤 변경도 함께', () => {
    const s = setup()
    s.tx('ai-node', 'ai', [{ type: 'node.add', args: { node: filterNode(s.firstNode, 'aiN'), position: { x: 0, y: 0 } } }])
    s.tx('human-rename', 'user', [{ type: 'node.rename', args: { nodeId: 'aiN', label: '사람이 이름 붙임' } }]) // AI가 만든 노드를 씀 → 의존
    s.tx('human-other', 'user', [{ type: 'param.set', args: { nodeId: s.firstNode.id, paramId: s.param.id, base: s.param.base === 0.5 ? 0.25 : 0.5 } }])
    const fp0 = fp(s.doc()), n = s.store.getHistory().past.length
    const r = s.store.revert(['ai-node'], { id: 'rv', label: 'AI 노드 되돌림', origin: 'user' })
    expect(r.ok).toBe(false)
    if (r.ok) return
    expect(r.plan!.code).toBe('conflict')
    expect(r.plan!.choices).toEqual(['cancel', 'include-later'])
    expect(r.plan!.conflicts.map((c) => [c.transactionId, c.kind])).toEqual([['human-rename', expect.stringMatching(/depends|overlap/)]])
    expect(r.plan!.conflicts[0]!.why).toMatch(/사람이|사람/)
    expect(fp(s.doc())).toBe(fp0); expect(s.store.getHistory().past.length).toBe(n) // 아무것도 안 바뀜(강제 없음)
    const both = s.store.revert(['ai-node'], { id: 'rv', label: 'AI 노드와 그 뒤 이름까지 되돌림', origin: 'user', includeLater: true })
    expect(both.ok && both.targets).toEqual(['ai-node', 'human-rename'])
    expect(s.doc().composition.nodes.aiN).toBeUndefined()
    expect(s.doc().composition.nodes[s.firstNode.id]!.params.find((p) => p.id === s.param.id)!.base).not.toBe(s.param.base) // 독립 편집은 그대로
    // 같은 값을 뒤에서 또 바꾼 경우(overlap)
    const t = setup()
    t.tx('ai-p', 'ai', [{ type: 'param.set', args: { nodeId: t.firstNode.id, paramId: t.param.id, base: 0.11 } }])
    t.tx('h-p', 'user', [{ type: 'param.set', args: { nodeId: t.firstNode.id, paramId: t.param.id, base: 0.22 } }])
    const o = t.store.revert(['ai-p'], { id: 'rvp', label: 'x', origin: 'user' })
    expect(!o.ok && o.plan!.conflicts[0]!.kind).toBe('overlap')
  })

  it('D7-T04 선택적 되돌리기 자체도 Ctrl+Z 한 칸 · 다시 실행 · D7-T07 지문 일치', () => {
    const s = setup()
    s.tx('h1', 'user', [{ type: 'node.add', args: { node: filterNode(s.firstNode, 'f1'), position: { x: 1, y: 1 } } }])
    s.tx('ai1', 'ai', [{ type: 'node.add', args: { node: filterNode(s.firstNode, 'a1'), position: { x: 2, y: 2 } } }])
    s.tx('h2', 'user', [{ type: 'node.add', args: { node: filterNode(s.firstNode, 'f2'), position: { x: 3, y: 3 } } }])
    const fpBefore = fp(s.doc())
    expect(s.store.revert(['ai1'], { id: 'rv', label: 'AI 되돌림', origin: 'user' }).ok).toBe(true)
    const fpAfter = fp(s.doc())
    expect(s.doc().composition.nodeOrder).toEqual([...s.store.getHistory().past[0]!.beforeDocument.composition.nodeOrder, 'f1', 'f2'])
    expect(s.store.undo().ok).toBe(true); expect(fp(s.doc())).toBe(fpBefore)
    expect(s.store.redo().ok).toBe(true); expect(fp(s.doc())).toBe(fpAfter)
    // 처음까지 Undo → 다시 끝까지 Redo: 지문이 각 자리에서 같음
    const marks: string[] = [fp(s.doc())]
    while (s.store.getSnapshot().canUndo) { s.store.undo(); marks.push(fp(s.doc())) }
    const back: string[] = [fp(s.doc())]
    while (s.store.getSnapshot().canRedo) { s.store.redo(); back.push(fp(s.doc())) }
    expect(back.reverse()).toEqual(marks)
    // 되돌림 칸을 실행 취소하면 대상이 다시 되돌릴 수 있는 상태
    s.store.undo()
    expect(s.store.revert(['ai1'], { id: 'rv-b', label: '다시 되돌림', origin: 'user', dryRun: true }).ok).toBe(true)
  })

  it('D7 역패치 위험: 대상의 immer 역패치를 지금 문서에 그대로 덧대면 뒤 변경을 지움 → 그래서 다시 실행 방식', () => {
    const s = setup()
    s.tx('h0', 'user', [{ type: 'node.add', args: { node: filterNode(s.firstNode, 'f0'), position: { x: 1, y: 1 } } }])
    s.tx('ai1', 'ai', [{ type: 'node.add', args: { node: filterNode(s.firstNode, 'a1'), position: { x: 2, y: 2 } } }])
    s.tx('h2', 'user', [{ type: 'node.add', args: { node: filterNode(s.firstNode, 'f2'), position: { x: 3, y: 3 } } }])
    s.tx('h3', 'user', [{ type: 'node.remove', args: { nodeId: 'f0' } }]) // 앞 노드를 지워 번호가 당겨짐 — 역패치 'nodeOrder.N 지우기'가 다른 노드를 가리킴
    const naive = applyPatches(s.doc(), [...s.store.getHistory().past.find((e) => e.transactionId === 'ai1')!.inversePatches])
    const lostOrCorrupt = !naive.composition.nodeOrder.includes('f2') || naive.composition.nodeOrder.includes('a1') || naive.composition.nodeOrder.length !== Object.keys(naive.composition.nodes).length
    expect(lostOrCorrupt).toBe(true)
    expect(s.store.revert(['ai1'], { id: 'rv', label: 'x', origin: 'user' }).ok).toBe(true)
    expect(s.doc().composition.nodeOrder.includes('f2')).toBe(true)
    expect(s.doc().composition.nodes.a1).toBeUndefined()
  })

  it('D7-T05 미채택 후보·미리 보기는 기록을 오염시키지 않음 — 채택만 한 칸, 그 뒤 되돌리기·Ctrl+Z 차례 그대로', () => {
    const s = setup()
    s.tx('h1', 'user', [{ type: 'node.add', args: { node: filterNode(s.firstNode, 'f1'), position: { x: 1, y: 1 } } }])
    const past0 = s.store.getHistory().past.map((e) => e.transactionId), fp0 = fp(s.doc())
    // 후보 만들기(Code Mode Pd 후보 — 작품 밖 계산) · 미리 보기 몸짓을 열고 취소
    const cand = withPdCandidate(s.doc().music ?? emptyMusic(), { patch: 'obj 1 1 osc~ 330;', expect: '', track: null })
    expect('music' in cand).toBe(true)
    expect(s.store.beginGesture('preview').ok).toBe(true)
    expect(s.store.updateGesture({ id: 'pv', label: '미리 보기', origin: 'ai', ops: [{ type: 'music.set', args: { music: (cand as { music: MusicSection }).music } }] }).ok).toBe(true)
    expect(s.store.cancelGesture().ok).toBe(true)
    expect(s.store.getHistory().past.map((e) => e.transactionId)).toEqual(past0)
    expect(fp(s.doc())).toBe(fp0)
    expect(s.store.getChangesSince(s.store.getSnapshot().committedRevision)).toEqual([])
    // 채택 = 한 칸 → 선택적 되돌리기로 그 칸만 되돌려도 사람 칸 그대로
    s.tx('adopt', 'ai', [{ type: 'music.set', args: { music: (cand as { music: MusicSection }).music } }])
    s.tx('h2', 'user', [{ type: 'node.rename', args: { nodeId: 'f1', label: '이름' } }])
    expect(s.store.revert(['adopt'], { id: 'rv', label: '후보 채택 되돌림', origin: 'user' }).ok).toBe(true)
    expect(s.store.getHistory().past.map((e) => e.transactionId)).toEqual([...past0, 'adopt', 'h2', 'rv'])
    expect(s.doc().composition.nodes.f1!.label).toBe('이름')
  })
})

/** AI 카드 되돌리기 길에서 쓰는 도우미(ai-first-build.ts)도 같은 기록을 씀 */
export type _Store = DocumentStore

describe('D7-T08 저장·다시 열기 — 기록 보존 정책(ASSUMPTION D7-KEEP: 기록은 열린 동안만)', () => {
  it('파일로 저장해도 기록은 그대로 · 저장한 파일을 다시 열면 빈 기록(없는 칸을 되돌리지 않음) · 작품 지문 같음', async () => {
    const { parseProject } = await import('./format.ts')
    const { store, doc, firstNode, param, tx } = setup()
    tx('h1', 'user', [{ type: 'param.set', args: { nodeId: firstNode.id, paramId: param.id, base: 0.25 } }])
    tx('a1', 'ai', [{ type: 'param.set', args: { nodeId: firstNode.id, paramId: param.id, base: 0.75 } }])
    const before = store.getHistory().past.map((e) => e.transactionId)
    const text = serializeProject(doc()) // 저장은 명령이 아님
    expect(store.getHistory().past.map((e) => e.transactionId)).toEqual(before)
    const r = parseProject(text); if (!r.ok) throw new Error('다시 열기 실패')
    const again = createDocumentStore(r.document)
    expect(again.getHistory().past).toEqual([]); expect(again.getSnapshot().canUndo).toBe(false)
    expect(fp(again.getSnapshot().document)).toBe(fp(doc()))
    expect(again.revert(['a1'], { id: 'rv', label: 'x', origin: 'user' }).ok).toBe(false) // 없는 칸은 되돌리지 않음(지어내지 않음)
  })
})
