/**
 * AI-MAX-LINK-01(PC 11-22 13:25 대화로 Max 잔향 — "결정 면적이 Max로 자동으로 들어오지 않음"): 대화의 답 검사 = 검사하는 순간의 바깥 구조 +
 * Max가 이어지면 첫 짓기와 같은 그물 보내기 노드 · 앱이 계산 못 하는 값(내장 Blender 면적)은 짓지 않고 이유. 등급: unit(실제 검사·실제 명령·실제 그물 한 바퀴)
 */
import { describe, expect, it } from 'vitest'
import mcpBuild from '../../../desktop/mcp-ai-build.cjs?raw'
import seqCjs from '../../../desktop/connections-seq.cjs?raw'
import maxPatchJs from '../../../integrations/live-max/cw_max_patch.js?raw'
import worldRun from '../app/world-clock-run.ts?raw'
import { chatParse } from './ai-chat-sends.ts'
import type { WorldInputs } from './ai-world.ts'
import { APP_FED_TAG, isMeshWrite, meshStep } from './mesh.ts'
import { aiCanvasProject } from './templates.ts'
import { createDocumentStore } from '../model/history.ts'
import { blendSceneNode } from '../model/blend.ts'
import type { TdStructure } from './td-structure.ts'

const box = (path: string) => ({ path, name: 'flonum', type: 'flonum', family: 'BOX', x: 0, y: 0, inputs: [], refs: [], pars: [{ name: 'value', label: '값', value: 0, mode: 'constant' as const }] })
const before: TdStructure = { v: 1, root: '/max', ops: [box('/max/level')] }
const after: TdStructure = { v: 1, root: '/max', ops: [box('/max/level'), box('/max/cwai_area')] } // Claude가 그 부름 안에 MCP로 지은 숫자 상자
const world = (max: TdStructure | null): WorldInputs => ({ td: null, blender: null, max, ableton: null })
const answer = (steps: unknown[]) => JSON.stringify({ reply: '이었어요', summary: 's', steps })
const lfo = { add: 'expr', as: 'lfo', label: '결정 숨', code: '0.5 + 0.5 * sin(t * 1.2)' }
const send = (from: string) => ({ send: { from, app: 'max', path: '/max/cwai_area', par: 'value', why: '면적 → 잔향 길이' } })

describe('AI-MAX-LINK-01 대화 → Max 값 잇기', () => {
  it('부를 때 없던 숫자 상자(그 부름 안에 MCP로 지음)도 검사하는 순간의 구조로 받음 → 그물 보내기 노드 · 실행 취소 한 칸 · 그물이 앱 값을 그 상자로', () => {
    let now = before
    const parse = chatParse(() => world(now)), store = createDocumentStore(aiCanvasProject()), b = store.getCommittedState()
    now = after // 답을 검사할 때는 이미 지어짐
    const o = parse(answer([lfo, send('$lfo.out')]), b)
    if (!o.ok) throw new Error(o.problems.join(' / '))
    expect((o as { sentMax?: unknown[] }).sentMax).toHaveLength(1)
    expect(o.summary).toContain('Max로 계속 보내기 1개(그물 보내기 노드 — 적용되면 보냄')
    expect(o.summary).not.toMatch(/개 실행\(그물/)
    expect(store.dispatch(o.proposal.transaction).ok).toBe(true)
    const doc = store.getSnapshot().document, w = Object.values(doc.composition.nodes).find(isMeshWrite)!
    expect(w.tags).toContain(APP_FED_TAG); expect(w.external).toMatchObject({ program: 'max', path: '/max/cwai_area', par: 'value' })
    const step = meshStep(doc, new Map(), 0, { live: new Map(), t: 1 })
    expect(step).toEqual([{ nodeId: w.id, binding: w.external, value: expect.closeTo(0.5 + 0.5 * Math.sin(1.2), 6) }])
    store.undo()
    expect(Object.values(store.getSnapshot().document.composition.nodes).some(isMeshWrite)).toBe(false)
  })
  it('예전(부를 때 찍은 구조)이라면 거절됐을 자리 — 지금 구조에도 없으면 여전히 거절(지어낸 자리)', () => {
    const b = createDocumentStore(aiCanvasProject()).getCommittedState()
    const o = chatParse(() => world(before))(answer([lfo, send('$lfo.out')]), b)
    expect(o.ok).toBe(false)
    if (!o.ok) expect(o.problems.join(' ')).toContain('/max/cwai_area')
  })
  it('Max가 안 이어졌으면 보내기 노드 없음(바깥 구조가 없으면 send는 받지 않음 — 지금처럼)', () => {
    const b = createDocumentStore(aiCanvasProject()).getCommittedState()
    const o = chatParse(() => world(null))(answer([lfo]), b)
    expect(o.ok).toBe(true); expect((o as { sentMax?: unknown }).sentMax).toBeUndefined()
  })
  it('BLEND-MAX-01(사용자 결정 11-23 ①(가)): 내장 Blender 평가 면적에 이은 send도 그물 보내기 노드로 지음 — 사이드카 값이 오기 전엔 쉬고, 온 지금 값을 보냄', () => {
    const p = aiCanvasProject()
    const n = blendSceneNode('node-blend-c', { copy: 'c.blend', source: { name: 'c.blend', sha256: 'c'.repeat(64) }, blenderVersion: '5.3.0' }, [], ['Crystal'])
    const st = createDocumentStore(p)
    const add = st.dispatch({ id: 'add-blend', label: '장면', origin: 'user', ops: [{ type: 'node.add', args: { node: n, position: { x: 0, y: 900 } } }] })
    if (!add.ok) throw new Error(add.error.message)
    const b = st.getCommittedState()
    const o = chatParse(() => world(after))(answer([lfo, send('node-blend-c.m:Crystal:area')]), b)
    if (!o.ok) throw new Error(o.problems.join(' / '))
    expect((o as { sentMax?: unknown[] }).sentMax).toHaveLength(1)
    expect((o as { sendNotes?: string[] }).sendNotes ?? []).toEqual([])
    expect(st.dispatch(o.proposal.transaction).ok).toBe(true)
    const doc = st.getSnapshot().document, w = Object.values(doc.composition.nodes).find(isMeshWrite)!
    expect(meshStep(doc, new Map(), 0, { live: new Map(), t: 1 })).toEqual([]) // 사이드카 값이 아직 없음 → 보내지 않음(0을 지어내지 않음)
    expect(meshStep(doc, new Map(), 0, { live: new Map(), t: 1 }, new Map([['node-blend-c:m:Crystal:area', 3.25]]))).toEqual([{ nodeId: w.id, binding: w.external, value: 3.25 }])
  })
  it('Max MCP 줄(desktop): 월드 시계 주소·포트가 앱이 실제로 보내는 것과 같음 · 받는 상자는 진짜 Max 물체 이름', () => {
    const cjs = mcpBuild
    const note = cjs.slice(cjs.indexOf('const MAX_MCP_NOTE'), cjs.indexOf('module.exports'))
    const sent = worldRun
    for (const a of note.match(/\/cw\/world\/[a-z]+/g) ?? []) expect(sent).toContain(`'${a}'`)
    expect(new Set(note.match(/\/cw\/world\/[a-z]+/g))).toEqual(new Set(['/cw/world/beat', '/cw/world/playing', '/cw/world/bpm', '/cw/world/seconds']))
    expect(note).toContain('[udpreceive ${MAX_SIGNAL_PORT}] -> [route /cw/world/beat /cw/world/playing]')
    expect(cjs).toMatch(/const MAX_SIGNAL_PORT = 7405;/)
    expect(maxPatchJs).toContain("path: '/max/' + (o.varname ? word(o.varname") // 대화 줄의 /max/cwai_<name> = 다리가 보이는 경로
    expect(seqCjs).toMatch(/max: 7405/)
  })
})
