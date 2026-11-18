/**
 * ① AI가 작품을 짓기(사용자 2026-11-16 21:59) — 가짜 AI 답(시험 등급: fake-answer, real-ai 아님)으로 앱 쪽 경로 전체를 확인:
 * 한 문장 → 구조 제안 → 돌려 봄(관찰·코드 컴파일) 실패 → 문제를 돌려줘 고침 → 성공 → 묶음(발명·교정) → 부분 채택 → 실행 취소.
 */
import { describe, expect, it } from 'vitest'
import { aiCanvasProject } from './templates.ts'
import { planWithRepair, type PlanOutcome } from './ai-plan.ts'
import { buildRequest } from './ai-build.ts'
import { describeWorld, planWorld, type WorldInputs } from './ai-world.ts'
import { firstPassingSignatures, planGroups, subsetProposal } from './ai-invent.ts'
import { createDocumentStore } from '../model/history.ts'
import { applyProposal, serializeProject } from '../model/session.ts'
import type { TdStructure } from './td-structure.ts'

const NONE: WorldInputs = { td: null, blender: null, max: null, ableton: null }
const live: TdStructure = { v: 1, root: '/live', ops: [
  { path: '/live/tracks/0/devices/1', name: 'Auto Filter', type: 'device', family: 'audio', x: 0, y: 0, inputs: [], refs: [], pars: [{ name: 'Frequency', label: 'Frequency', value: 0.4, mode: 'constant', range: [0, 1] }, { name: 'Device On', label: 'Device On', value: 1, mode: 'constant' }] },
] }
const td: TdStructure = { v: 1, root: '/project1', ops: [
  { path: '/project1/noise1', name: 'noise1', type: 'noiseTOP', family: 'TOP', x: 0, y: 0, inputs: [], refs: [], pars: [{ name: 'amp', label: 'Amplitude', value: 1, mode: 'constant' }, { name: 'tx', label: 'Translate', value: 0, mode: 'expression', expr: 'absTime.seconds' }] },
] }
const counter = () => { let n = 0; return () => `ai-${++n}` }
const answers = (list: object[]) => { let i = 0; const asked: (string | null)[] = []; return { asked, ask: async (fb: string | null) => { asked.push(fb); return JSON.stringify(list[Math.min(i++, list.length - 1)]) } } }
const setup = () => { const p = aiCanvasProject(), store = createDocumentStore(p), out = p.composition.nodeOrder[0]!; return { p, store, out, base: store.getCommittedState() } }
const ok = (o: PlanOutcome) => { if (!o.ok) throw new Error(o.problems.join(' / ')); return o }

describe('① AI 짓기 — 고치기 반복', () => {
  it('한 문장 → 그림이 한 색으로 멈춤(picture-flat) → 문제를 받고 고침 → 성공 · 고친 묶음은 "관찰 뒤 고침"·식은 "발명"', async () => {
    const { p, store, out, base } = setup(), id = counter()
    const flat = { summary: '빛', steps: [{ add: 'expr-picture', as: 'pic', code: '0.5' }, { connect: { from: '$pic.out', to: `${out}.image` } }] }
    const alive = { summary: '빛', steps: [{ add: 'expr-picture', as: 'pic', code: 'sin(u * 12 + t * 3) * v' }, { connect: { from: '$pic.out', to: `${out}.image` } }, { add: 'expr-voice', as: 'hum', code: '0.2 * sin(2 * pi * 110 * t)' }, { connect: { from: '$hum.out', to: `${out}.audio` } }] }
    const { ask, asked } = answers([flat, alive]), req = buildRequest(base, null, NONE, undefined)
    const r = await planWithRepair(ask, base, 3, id, req.observe, undefined, req.parse)
    expect(r.calls).toBe(2)
    expect(r.attempts[0]!.failures?.map((f) => f.code)).toContain('picture-flat')
    expect(asked[1]).toMatch(/한 색/)
    const o = ok(r.outcome)
    expect(r.attempts[1]!.observations?.join(' ')).toMatch(/식 소리 .*RMS 0\.0[1-9]\d* .*WASM/)
    const groups = planGroups(o, base, firstPassingSignatures(r.attempts, base))
    expect(groups).toHaveLength(2)
    expect(groups.every((g) => g.invented)).toBe(true)
    expect(groups.every((g) => g.corrected)).toBe(true) // 그림 식이 바뀜 · 소리는 새로 더함
    // 부분 채택: 소리 묶음만 → 그림은 안 들어감 · 실행 취소 한 칸으로 원래대로
    const voice = groups.find((g) => /식 소리/.test(g.title))!
    const part = subsetProposal(base, o, groups, new Set([voice.id]))
    if (!part.ok) throw new Error(part.why)
    expect(applyProposal(store, part.proposal).status).toBe('applied')
    const kinds = Object.values(store.getSnapshot().document.composition.nodes).map((n) => n.kind)
    expect(kinds.sort()).toEqual(['audio', 'output']) // 식 소리(kind audio)만 · 식 그림(visual) 없음
    store.undo(); expect(serializeProject(store.getSnapshot().document)).toBe(serializeProject(p))
  })

  it('CW-704: GPU 셰이더 컴파일 오류 → shader-compile로 고치기 → 다른 식으로 성공', async () => {
    const { out, base } = setup()
    const gpu = (frag: string) => (frag.includes('cos(') ? 'ERROR: 0:12: cos : no matching overloaded function' : null)
    const bad = { summary: '물결', steps: [{ add: 'expr-picture', as: 'pic', code: 'cos(u * 9 + t)' }, { connect: { from: '$pic.out', to: `${out}.image` } }] }
    const good = { summary: '물결', steps: [{ add: 'expr-picture', as: 'pic', code: 'sin(u * 9 + t)' }, { connect: { from: '$pic.out', to: `${out}.image` } }] }
    const { ask, asked } = answers([bad, good]), req = buildRequest(base, null, NONE, gpu)
    const r = await planWithRepair(ask, base, 3, counter(), req.observe, undefined, req.parse)
    expect(r.attempts[0]!.failures?.map((f) => f.code)).toContain('shader-compile')
    expect(asked[1]).toMatch(/GPU 컴파일 오류/)
    expect(r.outcome.ok).toBe(true); expect(r.calls).toBe(2)
  })

  it('CW-704: 식 소리가 잘림(dsp-clip) → 크기를 줄여 고침', async () => {
    const { out, base } = setup()
    const loud = { summary: '굉음', steps: [{ add: 'expr-voice', as: 'v', code: '4 * sin(2 * pi * 80 * t)' }, { connect: { from: '$v.out', to: `${out}.audio` } }] }
    const fine = { summary: '굉음', steps: [{ add: 'expr-voice', as: 'v', code: 'tanh(4 * sin(2 * pi * 80 * t)) * 0.5' }, { connect: { from: '$v.out', to: `${out}.audio` } }] }
    const { ask } = answers([loud, fine]), req = buildRequest(base, null, NONE, undefined)
    const r = await planWithRepair(ask, base, 3, counter(), req.observe, undefined, req.parse)
    expect(r.attempts[0]!.failures?.map((f) => f.code)).toContain('dsp-clip')
    expect(r.outcome.ok).toBe(true)
    expect(r.attempts.at(-1)!.failures?.some((f) => f.code === 'dsp-clip') ?? false).toBe(false)
  })
})

describe('① AI 짓기 — 바깥 세계(실제로 받은 구조만)', () => {
  it('AI에게 보이는 세계: 연결 상태·실제 값·범위 · 스위치·식으로 묶인 값은 보내는 자리에서 뺌', () => {
    const w = describeWorld({ ...NONE, ableton: live, td })
    const byApp = Object.fromEntries(w.apps.map((a) => [a.app, a]))
    expect(byApp.live!.connected).toBe(true); expect(byApp.blender!.connected).toBe(false)
    expect(byApp.live!.readable.map((v) => v.par)).toEqual(['Frequency']) // Device On은 스위치
    expect(byApp.td!.sendTargets.map((v) => v.par)).toEqual(['amp']) // tx는 식
    expect(w.rules.join(' ')).toMatch(/순서/)
  })
  it('Live 읽기는 실제 입력 노드가 되고 · 지어낸 경로는 거절 · 보내기는 실행 안 한 제안으로만', () => {
    const { out, base } = setup(), world = { ...NONE, ableton: live, td }
    const fake = planWorld(JSON.stringify({ summary: 's', steps: [{ read: { app: 'live', path: '/live/nope', par: 'Frequency', as: 'f' } }] }), base, world, counter())
    expect(fake.ok).toBe(false); expect(!fake.ok && fake.failures?.[0]?.code).toBe('hallucinated-node')
    const badSend = planWorld(JSON.stringify({ summary: 's', steps: [{ add: 'expr-voice', as: 'v', code: '0.1*sin(2*pi*220*t)' }, { connect: { from: '$v.out', to: `${out}.audio` } }, { send: { from: '$v.out', app: 'td', path: '/project1/ghost', par: 'amp' } }] }), base, world, counter())
    expect(badSend.ok).toBe(false)
    const r = ok(planWorld(JSON.stringify({ summary: 's', steps: [
      { read: { app: 'live', path: '/live/tracks/0/devices/1', par: 'Frequency', as: 'cut' } },
      { add: 'expr-voice', as: 'v', code: '0.2 * sin(2 * pi * (100 + 400 * x) * t)' },
      { connect: { from: '$cut.value', to: '$v.in' } }, { connect: { from: '$v.out', to: `${out}.audio` } },
      { send: { from: '$v.out', app: 'td', path: '/project1/noise1', par: 'amp', why: '소리 세기로 무늬' } },
    ] }), base, world, counter()))
    const added = r.ops.filter((o) => o.type === 'node.add').map((o) => (o.args as { node: { kind: string } }).node.kind)
    expect(added).toHaveLength(2)
    expect((r as unknown as { sends: unknown[] }).sends).toEqual([expect.objectContaining({ app: 'td', path: '/project1/noise1', par: 'amp', from: '$v.out', known: true })])
    expect(r.summary).toMatch(/실행 안 함/)
  })
  it('앱이 안 이어졌으면 그 앱 값은 못 씀(not-offered) — 지어낸 값 없음', () => {
    const { base } = setup()
    const r = planWorld(JSON.stringify({ summary: 's', steps: [{ read: { app: 'live', path: '/live/x', par: 'p', as: 'a' } }] }), base, NONE, counter())
    expect(!r.ok && r.failures?.[0]?.code).toBe('not-offered')
  })
})

describe('PD-07 묶음 표시는 앱이 정함', () => {
  it('첫 답이 바로 통과하면 "관찰 뒤 고침" 없음 · 식이 없는 노드 묶음은 발명 아님 · 묶음이 하나뿐이면 고를 것 없음', async () => {
    const { out, base } = setup()
    const { ask } = answers([{ summary: 's', steps: [{ add: 'sim', as: 'sw' }, { connect: { from: '$sw.out', to: `${out}.image` } }] }])
    const req = buildRequest(base, null, NONE, undefined)
    const r = await planWithRepair(ask, base, 3, counter(), req.observe, undefined, req.parse)
    const o = ok(r.outcome), g = planGroups(o, base, r.calls > 1 ? firstPassingSignatures(r.attempts, base) : null)
    expect(r.calls).toBe(1); expect(g).toHaveLength(1)
    expect(g[0]).toMatchObject({ invented: false, corrected: false })
    expect(subsetProposal(base, o, g, new Set()).ok).toBe(false)
  })
})
