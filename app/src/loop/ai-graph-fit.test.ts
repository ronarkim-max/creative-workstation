/**
 * 요청표 60·61(사용자 11-18 21:21 "권장대로" → 코드로).
 *  60: AI에게 주는 식 언어 설명이 실제 검사기의 두 제한(상태 이름 개수 · 식 그림에 상태 못 씀)과 같은 값을 말하는가.
 *  61: 상한을 넘는 작품을 고른 것 둘레 + 요약으로 줄여 싣는가 · 잘린 것을 적는가 · 지어낸 노드·포트는 기존 검사가 거르는가.
 * 등급: unit(실제 파서·검사기·실제 요청 조립 함수 — 모델 호출 없음).
 */
import { describe, expect, it } from 'vitest'
import { EXPR_LANGUAGE, planFromAI } from './ai-plan.ts'
import { MAX_NAMES, parseExpr } from '../model/expr.ts'
import { PICTURE_NO_STATE } from '../model/expr-glsl.ts'
import { pictureProblem } from './expr-picture.ts'
import { around, fitGraph, fitLine, GRAPH_MAX_CHARS } from './ai-graph-fit.ts'
import { buildRequest } from './ai-build.ts'
import { aiCanvasProject } from './templates.ts'
import { createDocumentStore } from '../model/history.ts'
import { applyProposal } from '../model/session.ts'

const NONE = { td: null, blender: null, max: null, ableton: null }
/** tools/ai-r4-run.ts bigProject와 같은 짓기(실제 AI 답 길 — parse·applyProposal) */
function bigProject(n: number) {
  const store = createDocumentStore(aiCanvasProject('큰 작품')); let seq = 0
  for (let at = 0; at < n; at += 20) {
    const base = store.getCommittedState(), req = buildRequest(base, null, NONE, undefined)
    const steps = Array.from({ length: Math.min(20, n - at) }, (_, k) => { const i = at + k + 1, c = 1000 + ((i * 7919) % 9000); return { add: 'expr', as: `n${i}`, label: `law-${i}`, code: `sin(t * ${c} / 1000) + x` } })
    const out = req.parse(JSON.stringify({ summary: 'bulk', steps }), base, () => `big-${++seq}`)
    if (!out.ok) throw new Error(out.problems.join(' · ')); applyProposal(store, out.proposal)
  }
  return { store }
}

describe('요청표 60 · 식 언어 설명 = 실제 제한', () => {
  it(`상태 이름은 ${MAX_NAMES}개까지라고 적혀 있고, 실제 파서도 ${MAX_NAMES}개는 받고 ${MAX_NAMES + 1}개는 거절`, () => {
    expect(EXPR_LANGUAGE.statements).toContain(`상태 이름은 ${MAX_NAMES}개까지`)
    const lines = (n: number) => Array.from({ length: n }, (_, i) => `s${i} = ${i};`).join(' ') + ' 0'
    expect(parseExpr(lines(MAX_NAMES)).ok).toBe(true)
    const over = parseExpr(lines(MAX_NAMES + 1)); expect(over.ok).toBe(false)
    if (!over.ok) expect(over.error).toContain(`${MAX_NAMES}개까지`)
  })
  it('식 그림에는 상태 줄·prev·px·delay를 못 쓴다고 적혀 있고, 실제 그림 검사도 넷 모두 거절 · 없는 식은 받음', () => {
    for (const w of PICTURE_NO_STATE) expect(EXPR_LANGUAGE.pictures).toContain(w)
    const samples: Record<(typeof PICTURE_NO_STATE)[number], string> = {
      '이름 붙인 상태 줄(`이름 = 식;`)': 'a = a + 0.01; sin(u * 10 + a)', prev: 'prev * 0.5 + u', px: 'px + v', delay: 'delay(u, 0.1)',
    }
    for (const w of PICTURE_NO_STATE) expect(pictureProblem(samples[w]), w).not.toBeNull()
    expect(pictureProblem('sin(u * 10 + t) * v')).toBeNull()
  })
})

describe('요청표 61 · 큰 작품을 고른 것 둘레로', () => {
  const g = (n: number, pad = 400) => ({
    nodes: Array.from({ length: n }, (_, i) => ({ id: `n${i}`, label: `law-${i}`, kind: i === 0 ? 'output' : 'expr', code: 'x'.repeat(pad) })),
    edges: Array.from({ length: n - 1 }, (_, i) => ({ id: `e${i}`, from: `n${i + 1}.out`, to: `n${i}.in` })), // 사슬 n(n-1) → … → n0(output)
    world: { apps: [] },
  })
  it('상한 안이면 그대로(whole)', () => { const r = fitGraph(g(10), ['n5']); expect(r.fit).toEqual({ fit: 'whole' }); expect(r.graph).not.toHaveProperty('omitted') })
  it('넘으면 고른 것 둘레 n단계는 전문 · 나머지는 이름·종류 목록 · 연결은 둘레 안만 · 잘린 것 개수와 이유를 적음 · 상한 이하', () => {
    const big = g(400), r = fitGraph(big, ['n200'])
    expect(JSON.stringify(big).length).toBeGreaterThan(GRAPH_MAX_CHARS)
    expect(JSON.stringify(r.graph).length).toBeLessThanOrEqual(GRAPH_MAX_CHARS)
    if (r.fit.fit !== 'around') throw new Error(`줄이지 않음: ${r.fit.fit}`)
    const ids = r.graph.nodes.map((x) => x.id)
    expect(ids).toEqual(expect.arrayContaining(['n200', ...Array.from({ length: r.fit.hops }, (_, i) => [`n${199 - i}`, `n${201 + i}`]).flat()]))
    expect(ids).toHaveLength(1 + 2 * r.fit.hops)
    for (const n of r.graph.nodes) expect(n.code).toHaveLength(400) // 전문(식 그대로)
    expect(r.graph.edges.every((e) => ids.includes(e.from.split('.')[0]!) && ids.includes(e.to.split('.')[0]!))).toBe(true)
    expect(r.graph.omitted).toMatchObject({ nodes: 400 - ids.length, edges: 399 - r.graph.edges.length })
    expect(r.graph.omitted!.list).toHaveLength(400 - ids.length); expect(r.graph.omitted!.list![0]).toEqual({ id: expect.any(String), label: expect.any(String), kind: expect.any(String) })
    expect(r.graph.omitted!.note).toMatch(/전문으로|지어내지 말고/)
    expect(r.graph.world).toEqual({ apps: [] }) // 다른 칸은 손대지 않음
    expect(fitLine(r.fit)).toMatch(/둘레 \d단계/)
  })
  it('고른 것이 없으면 결과(output) 노드 둘레', () => { const r = fitGraph(g(400), []); expect(r.graph.nodes.map((x) => x.id)).toContain('n0') })
  it('목록까지 넘으면 종류별 개수만 · 그래도 넘으면 줄이지 않고 too-large(다리가 지금처럼 거절)', () => {
    const many = g(3000, 0), r = fitGraph(many, ['n1500'], 30000)
    expect(r.fit).toMatchObject({ fit: 'around', listed: false }); expect(r.graph.omitted!.byKind).toEqual({ expr: expect.any(Number), output: 1 })
    expect(JSON.stringify(r.graph).length).toBeLessThanOrEqual(30000)
    const huge = { ...g(5, 0), world: { blob: 'y'.repeat(70000) } }, t = fitGraph(huge, ['n1'])
    expect(t.fit.fit).toBe('too-large'); expect(t.graph).toBe(huge); expect(fitLine(t.fit)).toMatch(/보내지 못할 수/)
  })
  it('around: 방향 없이 단계마다 한 칸씩', () => {
    const edges = [{ from: 'a.out', to: 'b.in' }, { from: 'b.out', to: 'c.in' }, { from: 'd.out', to: 'c.in' }]
    expect([...around(edges, ['a'], 1)].sort()).toEqual(['a', 'b']); expect([...around(edges, ['a'], 2)].sort()).toEqual(['a', 'b', 'c']); expect([...around(edges, ['a'], 3)].sort()).toEqual(['a', 'b', 'c', 'd'])
  })
  it('실제 400노드 작품: 요청이 상한 이하 · 고른 노드는 전문 · 잘린 표시 · AI가 지어낸 노드·요약 노드의 지어낸 값은 기존 검사가 거절', () => {
    const { store } = bigProject(400), base = store.getCommittedState(), doc = base.document
    const pick = Object.values(doc.composition.nodes).find((x) => x.label === 'law-240')!, far = Object.values(doc.composition.nodes).find((x) => x.label === 'law-400')!
    const req = buildRequest(base, null, NONE, undefined, [pick.id])
    expect(JSON.stringify(req.graph).length).toBeLessThanOrEqual(GRAPH_MAX_CHARS); expect(req.fit).toMatchObject({ fit: 'around' })
    const sent = req.graph.nodes.find((x) => x.id === pick.id)!; expect(sent.code).toBe(pick.code!.source)
    expect(req.graph.nodes.some((x) => x.id === far.id)).toBe(false); expect(req.graph.omitted!.list!.some((x) => x.id === far.id)).toBe(true)
    const invented = planFromAI(JSON.stringify({ steps: [{ set: { node: 'law-999-invented', param: 'amount', value: 1 } }] }), base)
    expect(invented.ok).toBe(false); if (!invented.ok) expect((invented.failures ?? []).map((f) => f.code)).toContain('hallucinated-node')
    const badParam = planFromAI(JSON.stringify({ steps: [{ set: { node: far.id, param: 'made-up', value: 1 } }] }), base)
    expect(badParam.ok).toBe(false); if (!badParam.ok) expect((badParam.failures ?? []).map((f) => f.code)).toContain('hallucinated-port')
  })
})
