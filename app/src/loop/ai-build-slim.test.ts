/** SPEED-SLIM-01(사용자 11-21 14:50 "작품 만드는 시간이 너무 느리니까"): 첫 짓기 요청이 짧아졌고(빈 작품 기준) 검사에 필요한 것은 남아 있다. 등급: unit. */
import { describe, expect, it } from 'vitest'
import { buildRequest, compactKinds, compactWorld } from './ai-build.ts'
import { aiCanvasProject } from './templates.ts'
import { createDocumentStore } from '../model/history.ts'
import { describeGraph } from './ai-plan.ts'

const W = { td: null, blender: null, max: null, ableton: null }
describe('SPEED-SLIM-01 첫 짓기 요청 줄이기', () => {
  it('빈 작품·이어진 앱 없음(Blender·Pd만): 그래프 글이 7,500자 아래(전 9,486자 — 11-21 측정) · 보통 요청은 그대로', () => {
    const s = createDocumentStore(aiCanvasProject()).getCommittedState()
    const first = buildRequest(s, null, W, undefined, [], { blender: true, td: false, max: false, pd: true }, 'x')
    const plain = buildRequest(s, null, W)
    expect(JSON.stringify(first.graph).length).toBeLessThan(7500)
    expect(JSON.stringify(plain.graph.kinds)).toBe(JSON.stringify(describeGraph(s.document).kinds)) // 첫 짓기가 아니면 손대지 않음
  })
  it('남는 것: 종류마다 포트 이름·방향·영역·값 이름 · 이어진 앱은 그대로 · 이어진 앱이 없으면 read·send 설명만 빠짐', () => {
    const k = compactKinds([{ kind: 'audio', label: 'FM', ports: [{ id: 'mod', direction: 'in', domain: 'control' }, { id: 'out', direction: 'out', domain: 'audio', unit: 'ratio' }], params: ['index'] }])
    expect(k[0]).toEqual({ kind: 'audio', label: 'FM', ports: ['in mod:control', 'out out:audio:ratio'], params: ['index'] })
    const off = compactWorld({ apps: [{ app: 'td', connected: false, readable: [], note: '긴 글' }], rules: ['r'], steps: { read: 'x' } })
    expect(off).toEqual({ apps: [{ app: 'td', connected: false }], rules: ['r'] })
    const on = { apps: [{ app: 'live', connected: true, readable: [{ path: 'p' }] }, { app: 'td', connected: false, note: 'n' }], rules: ['r'], steps: { read: 'x' } }
    expect(compactWorld(on)).toEqual({ ...on, apps: [on.apps[0], { app: 'td', connected: false }] })
  })
})
