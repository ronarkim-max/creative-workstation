// REF-ATTACH-01(#111) 갈래 C: 지시 읽기 · 근거 → 계획 · 같은 프롬프트 + 다른 첨부 → 다른 초안 · 검토 → 채택 → 직접 편집 → Undo → 저장·다시 열기
import { describe, expect, it } from 'vitest'
import { parseDirectives, parseSpan } from './ref-directives.ts'
import { fmFromChains, labelsOf, refParse, refUseLines, refGraphSection } from './ref-apply.ts'
import { REF_ATTACHMENTS, REF_PROMPT, VARIANT_A, VARIANT_B, fakePlanAnswer, refsFor } from './ref-fixtures.ts'
import { aiCanvasProject } from './templates.ts'
import { createDocumentStore } from '../model/history.ts'
import { planFromAI, planWithRepair } from './ai-plan.ts'
import { applyProposal } from '../model/session.ts'
import { parseProject, serializeProject } from '../model/format.ts'
import { simColor } from './particles.ts'
import { parseExpr } from '../model/expr.ts'
import type { Op } from '../model/commands.ts'

let n = 0
const ids = () => `id${++n}`
function plan(variant = VARIANT_A, answer = fakePlanAnswer(), refs = refsFor(variant)) {
  n = 0
  const store = createDocumentStore(aiCanvasProject()), base = store.getCommittedState()
  const parse = refParse({ refs, directives: parseDirectives(REF_PROMPT, refs.map((r) => r.attachment)) }, planFromAI)
  return { store, base, out: parse(answer, base, ids) }
}
const sets = (ops: readonly Op[]) => ops.flatMap((o) => o.type === 'param.set' ? [[o.args.paramId, o.args.base] as const] : [])
const code = (ops: readonly Op[]) => ops.flatMap((o) => o.type === 'node.code.set' ? [o.args.source] : [])

describe('REF-ATTACH-01 지시 읽기', () => {
  it('한 요청에서 사진 색감 → 입자 · 영상 4~10초 떨림 → 리듬 · Max 변조 → 소리', () => {
    const d = parseDirectives(REF_PROMPT, REF_ATTACHMENTS)
    expect(d).toEqual([
      { attachmentId: 'a1', features: ['palette'], target: '입자', medium: 'particles' },
      { attachmentId: 'a2', features: ['motion', 'period'], span: { from: 4, to: 10 }, target: '리듬', medium: 'rhythm' },
      { attachmentId: 'a3', features: ['modulation', 'graph'], target: '소리', medium: 'sound' },
    ])
  })
  it('구간 표기 여러 가지 · 순번 · 영어 · 지시 없는 자료는 전체 참고', () => {
    expect(parseSpan('0:04–0:10')).toEqual({ from: 4, to: 10 })
    expect(parseSpan('4s-10s')).toEqual({ from: 4, to: 10 })
    expect(parseSpan('1:02~1:05.5')).toEqual({ from: 62, to: 65.5 })
    const atts = [...REF_ATTACHMENTS, { id: 'a4', kind: 'image' as const, name: 'b.png', bytes: 1, mime: 'image/png', ordinal: 2 }]
    const d = parseDirectives('두 번째 사진의 밝기는 그림에. use the video\'s motion for the particles', atts)
    expect(d.find((x) => x.attachmentId === 'a4')).toMatchObject({ features: ['brightness'], medium: 'picture' })
    expect(d.find((x) => x.attachmentId === 'a1')).toMatchObject({ features: [], target: '전체 참고' }) // 순번이 2라 1번 사진은 지시 없음
    expect(d.find((x) => x.attachmentId === 'a2')).toMatchObject({ features: ['motion'], medium: 'particles' })
    expect(d.find((x) => x.attachmentId === 'a3')).toMatchObject({ target: '전체 참고' })
  })
})

describe('REF-ATTACH-01 근거 → 계획(앱이 숫자를 넣음)', () => {
  it('세 근거가 각각 입자 색 · 발진기 박 · 식 소리 구조로 들어가고, 꼬리표가 남음', () => {
    const { out } = plan()
    expect(out.ok).toBe(true); if (!out.ok) return
    const s = Object.fromEntries(sets(out.ops))
    expect(s.hue).toBeCloseTo(7.5429, 3); expect(s.center).toBeCloseTo(1 / 0.42, 3) // #d9402a(217,64,42) → 60·(64−42)/(217−42) = 7.54° · 1/0.42 Hz
    expect(code(out.ops)).toEqual(['sin(2 * pi * 220 * t + 40 * sin(2 * pi * 3 * t))']) // Δf 120 / f_m 3 = 지수 40
    expect(out.refUses?.map((u) => [u.evidenceId, u.param])).toEqual([['a1-palette', 'hue'], ['a1-palette', 'sat'], ['a1-palette', 'lum'], ['a2-period-4', 'center'], ['a3-mod', 'code']])
    const added = out.ops.filter((o) => o.type === 'node.add')
    const ours = added.map((o) => o.type === 'node.add' ? (o.args.node.tags ?? []).filter((t) => t.startsWith('참고:')) : [])
    expect(ours.map((t) => t.map((x) => x.split(' ')[0]))).toEqual([['참고:a1-palette'], ['참고:a2-period-4'], ['참고:a3-mod']]) // 노드 원래 꼬리표는 그대로 두고 덧붙임
    expect(ours[2]![0]).toMatch(/변조 사슬 2겹 → 식 소리/) // 발진기 2개(변조 1 + 반송 1)
  })

  it('수용 조건 2: 같은 프롬프트 · 같은 파일 이름 · 같은 AI 답 — 첨부 내용만 바꾸면 관련 노드 값·연결 구조가 달라짐(관계없는 부분은 같음)', () => {
    const a = plan(VARIANT_A), b = plan(VARIANT_B)
    if (!a.out.ok || !b.out.ok) throw new Error('계획 실패')
    const sa = Object.fromEntries(sets(a.out.ops)), sb = Object.fromEntries(sets(b.out.ops))
    expect(sa.hue).not.toBeCloseTo(sb.hue as number, 0) // 사진 색
    expect(sa.center).not.toBeCloseTo(sb.center as number, 2) // 영상 4–10초 떨림 주기
    expect(code(a.out.ops)[0]).not.toBe(code(b.out.ops)[0]) // Max 변조 사슬 → 식 구조
    // 구조가 달라짐(사슬 겹수 1 → 2: 식 안 sin 겹이 늘어남) — 숫자만이 아니라 생성 구조
    const depth = (s: string) => (s.match(/sin\(/g) ?? []).length
    expect([depth(code(a.out.ops)[0]!), depth(code(b.out.ops)[0]!)]).toEqual([2, 3])
    // 관계없는 것(노드 종류·연결 모양)은 같음 — 바뀐 것은 근거가 닿은 곳뿐
    const shape = (ops: readonly Op[]) => ops.flatMap((o) => o.type === 'edge.connect' ? [`${o.args.edge.source.portId}>${o.args.edge.target.portId}`] : o.type === 'node.add' ? [o.args.node.label] : [])
    expect(shape(a.out.ops)).toEqual(shape(b.out.ops))
  })

  it('영상 구간이 실제로 쓰임: 지시 4~10초 밖(0–3초) 근거는 거절 · 지시 안 쓰면 거절 · 없는 근거 · 맞지 않는 매체', () => {
    const span = plan(VARIANT_A, fakePlanAnswer({ videoEvidence: 'a2-motion-0' })).out
    expect(span.ok).toBe(false); if (span.ok) return
    expect(span.failures?.map((f) => f.code)).toContain('ref-wrong-span')
    const unused = plan(VARIANT_A, fakePlanAnswer({ uses: false })).out
    expect(unused.ok).toBe(false); if (unused.ok) return
    expect(unused.failures?.filter((f) => f.code === 'ref-unused')).toHaveLength(3)
    const ghost = plan(VARIANT_A, JSON.stringify({ ...JSON.parse(fakePlanAnswer()), uses: [{ evidence: 'a9-x', node: '$parts' }] })).out
    expect(!ghost.ok && ghost.failures?.[0]?.code).toBe('ref-unknown-evidence')
    const medium = plan(VARIANT_A, JSON.stringify({ ...JSON.parse(fakePlanAnswer()), uses: [{ evidence: 'a1-palette', node: '$voice' }] })).out
    expect(!medium.ok && medium.failures?.[0]?.code).toBe('ref-no-rule')
  })

  it('식·값 안 {ev:id.열쇠} = 잰 숫자(지어낸 숫자 아님) · 없는 열쇠는 문제', () => {
    const ans = JSON.parse(fakePlanAnswer())
    ans.steps.push({ add: 'expr', as: 'law', code: 'x * {ev:a2-period-4.hz}' }, { connect: { from: '$beat.order', to: '$law.in' } })
    const { out } = plan(VARIANT_A, JSON.stringify(ans))
    expect(out.ok).toBe(true); if (!out.ok) return
    expect(code(out.ops)).toContain(`x * ${Math.round(1e4 / 0.42) / 1e4}`)
    const measuredId = 'video-1:period:ask4-10'
    const measured = JSON.parse(JSON.stringify(refsFor(VARIANT_A)).replaceAll('a2-period-4', measuredId))
    expect(plan(VARIANT_A, JSON.stringify(ans).replaceAll('a2-period-4', measuredId), measured).out.ok).toBe(true)
    ans.steps[7].code = 'x * {ev:a2-period-4.nope}'
    expect(plan(VARIANT_A, JSON.stringify(ans)).out.ok).toBe(false)
  })

  it('수용 조건 3: 한 자료 분석 실패 → 그 자료는 제외 줄로 알리고 나머지로 계속(그 지시는 요구하지 않음)', () => {
    const refs = refsFor(VARIANT_A, { failVideo: true })
    const ans = JSON.parse(fakePlanAnswer()); ans.uses = ans.uses.filter((u: { evidence: string }) => !u.evidence.startsWith('a2'))
    const { out, base } = plan(VARIANT_A, JSON.stringify(ans), refs)
    expect(out.ok).toBe(true); if (!out.ok) return
    const lines = refUseLines(out.refUses ?? [], refs, labelsOf(out.ops, base))
    expect(lines.at(-1)).toBe('제외 · 영상 1(ref.mp4): 이 컴퓨터에서 영상 코덱을 읽을 수 없어요')
    expect(lines[0]).toMatch(/^사진 1 · 주된 색 hsl\(8°·70%·51%\) → 입자 색 → 참고 색 입자\.hue \(실제로 잼\)$/)
  })

  it('고치기 반복: 근거를 안 쓴 첫 답 → 문제(ref-unused)를 받아 고친 둘째 답이 채택됨', async () => {
    const store = createDocumentStore(aiCanvasProject()), base = store.getCommittedState(), refs = refsFor(VARIANT_A)
    const parse = refParse({ refs, directives: parseDirectives(REF_PROMPT, refs.map((r) => r.attachment)) }, planFromAI)
    const seen: (string | null)[] = []
    const r = await planWithRepair(async (fb) => { seen.push(fb); return fakePlanAnswer({ uses: seen.length > 1 }) }, base, 3, ids, undefined, undefined, parse)
    expect(r.calls).toBe(2); expect(r.outcome.ok).toBe(true)
    expect(seen[1]).toMatch(/쓰지 않았어요/)
  })

  it('AI에게 가는 graph 부분: 근거 id·숫자·지시·규칙(입자 색이 들어갈 값 이름까지)', () => {
    const refs = refsFor(VARIANT_A), g = refGraphSection(refs, parseDirectives(REF_PROMPT, REF_ATTACHMENTS))
    expect(g.evidence.map((e) => e.id)).toEqual(['a1-palette', 'a1-brightness', 'a2-motion-0', 'a2-period-4', 'a2-motion-4', 'a3-mod'])
    expect(g.evidence[3]).toMatchObject({ allowedNodeKinds: ['osc', 'expr', 'expr-voice'], span: '0:04–0:10', numbers: { seconds: 0.42, hz: 2.381 } })
    expect(g.directives[1]).toBe('영상 1(ref.mp4) 0:04–0:10 · motion·period → 리듬')
    expect(JSON.stringify(g).length).toBeLessThan(12_000)
  })
})

describe('REF-ATTACH-01 변조 사슬 → 식 소리', () => {
  it('Chowning 관계(지수 = Δf/f_m) · 겹 · 모르는 객체는 못 옮긴 것으로', () => {
    expect(fmFromChains([['cycle~ 2', '*~ 10', '+~ 100', 'cycle~']])?.source).toBe('sin(2 * pi * 100 * t + 5 * sin(2 * pi * 2 * t))')
    const two = fmFromChains(VARIANT_B.chains)!
    expect(two.depth).toBe(3); expect(parseExpr(two.source).ok).toBe(true)
    expect(fmFromChains([['phasor~ 2', 'lores~ 300', 'cycle~ 440']])).toMatchObject({ source: 'sin(2 * pi * 440 * t)', notRead: ['phasor~ 2', 'lores~ 300'] })
    expect(fmFromChains([['noise~']])).toBeNull()
  })
})

describe('REF-ATTACH-01 수용 조건 4: 검토 → 채택 → 직접 편집 → Undo → 저장·다시 열기', () => {
  it('채택한 초안의 값·연결을 사람이 고치고 되돌리고, 꼬리표(출처 한 줄)가 저장·다시 열기에도 남음 · 입자 색이 실제 그리는 색으로', () => {
    const { store, out } = plan()
    if (!out.ok) throw new Error('계획 실패')
    expect(applyProposal(store, out.proposal).status).toBe('applied')
    const doc = store.getCommittedState().document
    const parts = Object.values(doc.composition.nodes).find((x) => x.label === '참고 색 입자')!
    expect(simColor(parts)).toBe('hsla(7.5,69.7%,50.8%,0.85)')
    expect(simColor(undefined)).toBe('rgba(255,178,92,0.85)') // 옛 작품(값 없음)은 예전 색 그대로
    // 사람이 직접 값 고치기(구조 보기와 같은 명령) → Undo
    const r = store.dispatch({ id: 'h1', label: '색 고치기', origin: 'user', ops: [{ type: 'param.set', args: { nodeId: parts.id, paramId: 'hue', base: 200 } }] })
    expect(r.ok).toBe(true)
    expect(store.getCommittedState().document.composition.nodes[parts.id]!.params.find((p) => p.id === 'hue')!.base).toBe(200)
    store.undo()
    expect(store.getCommittedState().document.composition.nodes[parts.id]!.params.find((p) => p.id === 'hue')!.base).toBeCloseTo(7.5429, 3)
    // 연결 직접 끊기 → Undo
    const edge = Object.values(doc.composition.edges).find((e) => e.target.nodeId === parts.id)!
    expect(store.dispatch({ id: 'h2', label: '끊기', origin: 'user', ops: [{ type: 'edge.disconnect', args: { edgeId: edge.id } }] }).ok).toBe(true)
    store.undo()
    expect(store.getCommittedState().document.composition.edges[edge.id]).toBeTruthy()
    // 저장 → 다시 열기
    const again = parseProject(serializeProject(store.getCommittedState().document))
    expect(again.ok).toBe(true); if (!again.ok) return
    const back = again.document.composition.nodes[parts.id]!
    expect(back.tags?.find((t) => t.startsWith('참고:'))).toMatch(/^참고:a1-palette 주된 색/)
    expect(back.tags?.join(' ')).not.toMatch(/ref\.png|\/|\\/) // 원본 파일 이름·경로는 작품에 넣지 않음
    // 채택 자체도 Undo 한 칸
    store.undo()
    expect(store.getCommittedState().document.composition.nodes[parts.id]).toBeUndefined()
  })
})

describe('fmFromChains — 진짜 Max 사슬 모양(갈래 B 분석기 출력)', () => {
  it('세기 변조(인자 없는 *~ · 왼오 출력 중복) vs 주파수 변조 → 다른 식, 둘 다 식으로 읽힘', () => {
    const am = fmFromChains([['cycle~ 220', '*~', 'dac~'], ['cycle~ 220', '*~', 'dac~'], ['cycle~ 2', '*~', 'dac~'], ['cycle~ 2', '*~', 'dac~']])!
    const fm = fmFromChains([['cycle~ 3', '*~ 100', '+~ 440', 'cycle~', 'dac~']])!
    expect(am.source).toBe('sin(2 * pi * 220 * t) * sin(2 * pi * 2 * t)')
    expect(fm.source).toMatch(/^sin\(2 \* pi \* 440 \* t \+ 33\.3+ \* sin\(2 \* pi \* 3 \* t\)\)$/)
    expect(am.notRead).toEqual([]); expect(fm.notRead).toEqual([])
    expect(parseExpr(am.source).ok && parseExpr(fm.source).ok).toBe(true)
  })
})

describe('만들 때 구간 다시 읽기(붙일 때는 구간을 모름)', () => {
  it('spansMissing: 이미 그 구간 근거가 있으면 다시 안 읽음 · 없으면 그 구간만', async () => {
    const { spansMissing } = await import('./ref-directives.ts')
    const ok = { state: 'ok' as const, evidence: [{ id: 'v:period:ask4-10', attachmentId: 'v', feature: 'period', grade: 'measured' as const, summary: '', data: {}, span: { from: 4, to: 10 }, method: '' }], notRead: [] }
    expect(spansMissing(ok, [{ from: 4, to: 10 }])).toEqual([])
    expect(spansMissing(ok, [{ from: 2, to: 6 }])).toEqual([{ from: 2, to: 6 }])
    expect(spansMissing({ state: 'ok', evidence: [], notRead: [] }, [{ from: 4, to: 10 }])).toEqual([{ from: 4, to: 10 }])
  })
  it('replaceRefStatus: 그사이 빼기·비우기·다시 읽기가 있었거나 다시 읽기가 실패하면 버림', async () => {
    const { addRefs, clearRefs, removeRef, replaceRefStatus, retryRef, setRefStatus } = await import('./ref-attach.ts')
    const f = new File([new Uint8Array([1])], 'clip.webm', { type: 'video/webm' })
    let { list } = addRefs({ items: [], gen: 0, next: 1 }, [f]); const id = list.items[0]!.attachment.id
    list = setRefStatus(list, id, 0, { state: 'ok', evidence: [], notRead: [] })
    const fresh = { state: 'ok' as const, evidence: [{ id: `${id}:period:ask4-10`, attachmentId: id, feature: 'period', grade: 'measured' as const, summary: '', data: {}, method: '' }], notRead: [] }
    expect(replaceRefStatus(list, list.gen, id, 0, fresh).items[0]!.status).toBe(fresh)
    expect(replaceRefStatus(list, list.gen, id, 0, { state: 'failed', why: 'x' })).toBe(list) // 실패 → 원래 근거 그대로
    expect(replaceRefStatus(retryRef(list, id).list, list.gen, id, 0, fresh).items[0]!.status.state).toBe('pending') // 다시 읽기 중 = 세대 다름
    expect(replaceRefStatus(removeRef(list, id), list.gen, id, 0, fresh).items).toEqual([])
    expect(replaceRefStatus(clearRefs(list), list.gen, id, 0, fresh).items).toEqual([])
  })
})
