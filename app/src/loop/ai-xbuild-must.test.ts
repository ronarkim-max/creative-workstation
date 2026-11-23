/**
 * AI-XBUILD-MUST-01(11-20 PC 9판 "Max ✓ · 도구 0번 · Max 없음"): 요청이 부른 이어진 앱 = 요청 글·graph.build에 '꼭' · 빠지면 app-step-missing:<앱>으로 고쳐 묻기
 * (planWithRepair 같은 상한 — 마지막 답은 그래도 줌) · 첫 짓기에서 Max가 이어지면 Max로 보내기를 그물 보내기 노드로 같은 한 칸에. 등급: unit(실제 검사·실제 명령·실제 고치기 반복)
 */
import { describe, expect, it } from 'vitest'
import { mcpBuiltApps, missingAppFailures, mustInstruction, namedApps, requiredApps, runMaxSends, withAppCheck } from './ai-xbuild-must.ts'
import { buildRequest } from './ai-build.ts'
import { planWithRepair, type PlanOutcome } from './ai-plan.ts'
import { planWorld, type WorldInputs } from './ai-world.ts'
import { withXBuild } from './ai-xbuild-plan.ts'
import { APP_FED_TAG, isMeshWrite, meshStep } from './mesh.ts'
import { aiCanvasProject } from './templates.ts'
import { createDocumentStore } from '../model/history.ts'
import { executeTransaction } from '../model/commands.ts'
import type { TdStructure } from './td-structure.ts'

const REQUEST = '숨 쉬는 3D 표면의 면적이 Max의 낮은 사인파 소리 높이를 움직이는 작품'
const MAX_STRUCT: TdStructure = { v: 1, root: '/', ops: [{ path: '/obj-7', name: 'flonum', type: 'flonum', family: 'UI', x: 0, y: 0, inputs: [], refs: [], pars: [{ name: 'value', label: 'value', value: 0.5, mode: 'constant', range: [0, 1] }] }] }
const WORLD: WorldInputs = { td: null, blender: null, max: MAX_STRUCT, ableton: null }
const READY = { blender: true, td: false, max: true }
const maxStep = { max: { name: '사인', listen: 'sound', input: 'sc', objects: [{ name: 'sc', type: 'scale', args: [0, 20, 55, 110] }, { name: 'osc', type: 'cycle~' }, { name: 'out', type: 'dac~' }], links: [{ from: 'sc', to: 'osc' }, { from: 'osc', to: 'out' }] } }
const inApp = [{ add: 'expr', as: 'breath', code: '0.5+0.5*sin(t*1.2)' }, { add: 'expr-voice', as: 'v', code: 'sin(2*pi*110*t)*0.2' }, { connect: { from: '$v.out', to: 'node-result.audio' } }]
const sendStep = { send: { from: '$breath.out', app: 'max', path: '/obj-7', par: 'value', why: '숨 → Max 높이' } }
const answer = (steps: unknown[]) => JSON.stringify({ summary: 's', steps })
const base = () => createDocumentStore(aiCanvasProject()).getCommittedState()

describe('AI-XBUILD-MUST-01 요청이 부른 앱', () => {
  it('namedApps·requiredApps: 원어·한글 낱말 · 이어진 앱만 꼭(Pd는 앱 안이라 늘)', () => {
    expect(namedApps(REQUEST)).toEqual(['max'])
    expect(namedApps('맥스와 터치디자이너, 블렌더')).toEqual(['max', 'td', 'blender'])
    expect(namedApps('maximum 소리')).toEqual([]) // 낱말 안의 max는 아님
    expect(requiredApps(REQUEST, READY)).toEqual(['max'])
    expect(requiredApps(REQUEST, { ...READY, max: false })).toEqual([])
    expect(requiredApps('Pure Data로', READY)).toEqual(['pd'])
  })
  it('요청 글: Max가 이어지면 {"max"} 단계를 꼭(send는 짓기가 아님) · 안 이어지면 붙이지 않음 · graph.build.required', () => {
    const on = buildRequest(base(), null, WORLD, undefined, [], READY, REQUEST)
    expect(on.must).toMatch(/\{"max": …\}/); expect(on.must).toMatch(/send/)
    expect(on.graph).toMatchObject({ build: { required: ['max'] } })
    expect((on.graph as unknown as { build: { rules: string[]; steps: Record<string, string> } }).build.steps.max).toMatch(/"max"/) // Max 짓기 문법이 실림
    const off = buildRequest(base(), null, WORLD, undefined, [], { ...READY, max: false }, REQUEST)
    expect(off.must).toBe(''); expect(off.graph).toMatchObject({ build: { required: [] } })
    expect(mustInstruction([])).toBe('')
    expect(buildRequest(base(), null, WORLD, undefined, []).must).toBe('') // 첫 짓기가 아니면 그대로
  })
  it('missingAppFailures: 사유 app-step-missing:max(코드 app-step-missing) · 단계가 있으면 없음', () => {
    const f = missingAppFailures(['max'], undefined)
    expect(f).toHaveLength(1); expect(f[0]).toMatchObject({ code: 'app-step-missing' }); expect(f[0]!.text).toMatch(/^app-step-missing:max/)
    expect(missingAppFailures(['max'], { blender: null, td: null, max: { name: 'x', listen: 'sound', input: 'a', objects: [{ name: 'a', type: 'flonum', args: [] }], links: [] } })).toEqual([])
    const obs = withAppCheck(() => ({ facts: ['f'], problems: [] }), ['max'])
    expect(obs({ ok: true } as never).failures?.[0]?.text).toMatch(/app-step-missing:max/)
    // 그 부름이 MCP 도구로 Max 안에 실제로 지었으면(writes.max > 0) 짓기 단계가 없어도 됨 — 0번이면 여전히 고쳐 묻기(11-20 9판 '도구 0번')
    expect(withAppCheck(() => ({ facts: [], problems: [] }), ['max'], () => new Set(mcpBuiltApps({ blender: 0, max: 2, td: 0 })))({ ok: true } as never).problems).toEqual([])
    expect(mcpBuiltApps({ blender: 0, max: 0, td: 0, pd: 1 })).toEqual(['pd']); expect(mcpBuiltApps(undefined)).toEqual([])
    const r = buildRequest(base(), null, WORLD, undefined, [], READY, REQUEST)
    r.noteMcp({ max: 0 }); expect(r.observe({ ok: true, ops: [], proposal: {} } as never).problems.some((p) => /app-step-missing:max/.test(p))).toBe(true)
    r.noteMcp({ max: 3 }); expect(r.observe({ ok: true, ops: [], proposal: {} } as never).problems.some((p) => /app-step-missing/.test(p))).toBe(false)
  })
  it('고쳐 묻기: 첫 답에 Max 단계가 없으면 같은 반복이 그 사유를 주고 다시 묻고, 둘째 답(Max 단계 있음)을 받음', async () => {
    const b = base(), req = buildRequest(b, null, WORLD, undefined, [], READY, REQUEST)
    const asked: (string | null)[] = []
    const answers = [answer([...inApp, sendStep]), answer([...inApp, sendStep, maxStep])]
    const r = await planWithRepair(async (fb) => { asked.push(fb); return answers[asked.length - 1]! }, b, 3, undefined, req.observe, undefined, req.parse)
    expect(r.attempts[1]?.problems ?? []).toEqual([])
    expect(r.calls).toBe(2)
    expect(asked[1]).toMatch(/app-step-missing:max/)
    expect(r.attempts[0]!.failures!.map((x) => x.code)).toContain('app-step-missing')
    expect(r.outcome.ok).toBe(true); expect((r.outcome as PlanOutcome & { xbuild?: { max: unknown } }).xbuild?.max).toBeTruthy()
  })
  it('상한 그대로: 끝까지 Max 단계가 없으면 상한에서 멈추고 마지막 답은 그대로 줌(문제와 함께 — 첫 짓기는 띄움)', async () => {
    const b = base(), req = buildRequest(b, null, WORLD, undefined, [], READY, REQUEST)
    let n = 0
    const r = await planWithRepair(async () => { n++; return answer([...inApp, sendStep]) }, b, 3, undefined, req.observe, undefined, req.parse)
    expect(n).toBeLessThanOrEqual(3); expect(r.stop).toBe('accepted-with-problems')
    expect(r.outcome.ok).toBe(true)
    expect(r.attempts.at(-1)!.failures!.map((x) => x.code)).toContain('app-step-missing')
  })
})

describe('AI-XBUILD-MUST-01 첫 짓기의 Max로 보내기', () => {
  it('Max가 이어지면 send가 그물 보내기 노드(app-fed)·잇기로 같은 거래에 — 제안 목록에서 빠지고 실행 취소 한 칸에 함께', () => {
    const b = base(), x = withXBuild({}, (raw, s, id) => planWorld(raw, s, WORLD, id), READY, REQUEST)
    const o = x.parse(answer([...inApp, sendStep, maxStep]), b)
    if (!o.ok) throw new Error(o.problems.join(' / '))
    expect(o.sentMax).toHaveLength(1); expect(o.sentMax![0]).toMatchObject({ path: '/obj-7', par: 'value', from: '$breath.out' })
    expect((o as { sends?: unknown[] }).sends).toEqual([])
    expect(o.summary).toMatch(/Max로 보내기 1개 실행/); expect(o.summary).not.toMatch(/실행 안 함 — 사람이 승인/)
    const store = createDocumentStore(aiCanvasProject())
    const d = store.dispatch(o.proposal.transaction)
    expect(d.ok).toBe(true)
    const doc = store.getSnapshot().document, w = doc.composition.nodes[o.sentMax![0]!.nodeId]
    expect(isMeshWrite(w)).toBe(true); expect(w!.tags).toContain(APP_FED_TAG); expect(w!.external).toMatchObject({ program: 'max', path: '/obj-7', par: 'value' })
    // 그물: 받기 없이 앱 계산(숨 식)으로 보낼 값 — appLive가 없으면 쉼(지어내지 않음)
    expect(meshStep(doc, new Map(), 1)).toEqual([])
    const step = meshStep(doc, new Map(), 0, { live: new Map(), t: 1 })
    expect(step).toHaveLength(1); expect(step[0]!.value).toBeCloseTo(0.5 + 0.5 * Math.sin(1.2), 6)
    store.undo()
    expect(store.getSnapshot().document.composition.nodes[o.sentMax![0]!.nodeId]).toBeUndefined() // 한 칸에 함께 빠짐
  })
  it('Max가 안 이어졌으면 send는 지금처럼 제안 · value가 아닌 값은 제안으로 남기고 이유', () => {
    const b = base()
    const off = withXBuild({}, (raw, s, id) => planWorld(raw, s, WORLD, id), { ...READY, max: false }, REQUEST).parse(answer([...inApp, sendStep]), b)
    if (!off.ok) throw new Error(off.problems.join(' / '))
    expect(off.sentMax).toBeUndefined(); expect((off as { sends?: unknown[] }).sends).toHaveLength(1)
    const o = planWorld(answer([...inApp, sendStep]), b, WORLD)
    if (!o.ok) throw new Error(o.problems.join(' / '))
    const r = runMaxSends({ ...o, sends: o.sends.map((s) => ({ ...s, par: 'size' })) }, answer([...inApp, sendStep]), b)
    expect(r.sentMax).toBeUndefined(); expect(r.sendNotes?.[0]).toMatch(/value만/)
    expect(executeTransaction(b, r.proposal.transaction).ok).toBe(true)
  })
})
