/**
 * TD-BACK-01 화면 쪽: 받은 묶음이 그물 중계기가 읽는 자리(tdChannelValues)와 Pd [r cw_td_<이름>]으로 가는지. 등급: unit.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { applyTdBack, tdBackValues } from './td-back-run.ts'
import { tdChannelValues } from './route-runner.ts'
import { readRaw } from './mesh-runner.ts'
import { musicTransport } from './music-shared.ts'
import { tdBackBinding, tdBackKey } from '../loop/td-back.ts'
import type { Project } from '../model/types.ts'

afterEach(() => { tdBackValues.clear(); tdChannelValues.clear(); vi.restoreAllMocks() })

describe('TD-BACK-01 받은 값 나르기', () => {
  it('그물 받기 노드가 읽는 자리로(같은 열쇠) — readRaw가 그 값을 읽음 · 오래되면 안 읽음', () => {
    expect(applyTdBack({ brightness: 0.42, Bad: 1 }, undefined, 1000)).toEqual(['brightness'])
    expect(tdChannelValues.get(tdBackKey('brightness'))).toEqual({ value: 0.42, at: 1000 })
    expect(readRaw(tdBackBinding('brightness'), 2000)).toBe(0.42)
    expect(readRaw(tdBackBinding('brightness'), 9000)).toBeNull()
    expect(readRaw(tdBackBinding('motion'), 2000)).toBeNull()
  })
  it('Pd 트랙: 패치가 [r cw_td_<이름>]으로 듣는 이름만 그 트랙에 보냄', () => {
    const sent: unknown[] = []
    vi.spyOn(musicTransport, 'pdSend').mockImplementation((t, n, v) => { sent.push([t, n, v]); return true })
    const doc = { composition: { nodes: {}, nodeOrder: [] }, music: { tracks: [
      { id: 'pd1', pd: { patch: 'obj 10 10 r cw_td_low;\nobj 10 40 r cw_td_chapter;' } }, { id: 'pd2', pd: { patch: 'obj 1 1 r cw_time;' } }, { id: 'drums' },
    ] } } as unknown as Project
    applyTdBack({ low: 0.5, chapter: 2, motion: 0.1 }, doc, 1)
    expect(sent).toEqual([['pd1', 'cw_td_low', 0.5], ['pd1', 'cw_td_chapter', 2]])
  })
})

// W2-AI(마스터 플랜 3절 B · 사용자 12-02 "원인 사슬을 Pd·TD 받은 값까지"): 사건 장부(meshChain)가 TD 보냄 → TD가 계산해 보낸 값(/cw/td — 받기 노드 없어도)
// → 앱 안 Pd [r cw_td_…](곁길) → 같은 트랙 [s cw_out_…] 받기 → 다음 보냄을 **한 사건**으로 잇는지. 등급: unit(그물 바퀴가 부르는 장부 함수를 시험이 차례대로 부름).
describe('W2-AI 원인 사슬: TD 받은 값 → 앱 안 Pd → Pd 출력(cw_out) → 다음 보냄', () => {
  it('한 사건으로 이어짐 · Pd 곁길은 Pd 출력 받기가 바뀌는 것으로 관찰(시각 순서 짝 · 구조로 닿는 [s]만)', async () => {
    const { aiCanvasProject } = await import('../loop/templates.ts')
    const { readNode, writeNode } = await import('../loop/mesh.ts')
    const { createDocumentStore } = await import('../model/history.ts')
    const { hopsNow, meshChain, resetChain } = await import('./mesh-chain-run.ts')
    vi.spyOn(musicTransport, 'pdSend').mockImplementation(() => true)
    const store = createDocumentStore(aiCanvasProject('W2 사슬'))
    const r = store.dispatch({ id: 'w2', label: 'Pd 받기 → TD', origin: 'user', ops: [
      { type: 'node.add', args: { node: readNode('r-pd', { program: 'pd', path: '/pd/pd1', chan: 'cw_out_y' }, 'Pd y', 0, 1), position: { x: 0, y: 0 } } },
      { type: 'node.add', args: { node: readNode('r-pd-z', { program: 'pd', path: '/pd/pd1', chan: 'cw_out_z' }, 'Pd z', 0, 1), position: { x: 0, y: 80 } } },
      { type: 'node.add', args: { node: writeNode('w-td', { program: 'td-par', path: '/cw_probe/motion', par: 'const0value', label: 'motion' }, 'motion'), position: { x: 200, y: 0 } } },
      { type: 'edge.connect', args: { edge: { id: 'e-w2', source: { nodeId: 'r-pd', portId: 'value' }, target: { nodeId: 'w-td', portId: 'in' } } } },
    ] })
    expect(r.ok).toBe(true)
    // [r cw_td_bright] → [* 2] → [s cw_out_y] · [osc~ 1]…[s cw_out_z]는 TD 값과 선이 없음(짝짓지 않아야 함)
    const patch = 'obj 10 10 r cw_td_bright;\nobj 10 40 * 2;\nobj 10 70 s cw_out_y;\nobj 200 10 loadbang;\nobj 200 40 s cw_out_z;\nconnect 0 0 1 0;\nconnect 1 0 2 0;\nconnect 3 0 4 0;\n'
    const doc = { ...store.getSnapshot().document, music: { tracks: [{ id: 'pd1', name: 'Pd', pd: { patch } }] } } as unknown as Project
    resetChain(); hopsNow(doc)
    const now = () => performance.now()
    meshChain.observe('r-pd', 0.2, now()); meshChain.observe('r-pd-z', 0.5, now()) // 기준(처음 값은 변화 아님)
    applyTdBack({ bright: 0.1 }, doc) // TD 값 기준
    const first = meshChain.send('w-td', 'td', 0.2, now(), ['r-pd'])
    applyTdBack({ bright: 0.3 }, doc) // TD가 그 값으로 계산해 돌려보냄(받기 노드 없음)
    meshChain.observe('r-pd-z', 0.7, now()) // 다른 원천([s cw_out_z])의 변화 — Pd 곁길과 짝짓지 않음
    meshChain.observe('r-pd', 0.6, now()) // Pd가 [r cw_td_bright] 값으로 계산한 [s cw_out_y]
    meshChain.send('w-td', 'td', 0.6, now(), ['r-pd'])
    const ev = meshChain.event(first.event)!
    expect(ev.steps.map((s) => [s.program, s.state])).toEqual([['td', 'seen'], ['pd', 'seen'], ['td', 'sent']])
    expect(ev.steps[0]!.seenBy).toMatchObject({ read: 'tdback:bright', value: 0.3, evidence: 'observed' })
    expect(ev.steps[1]!.seenBy).toMatchObject({ read: 'r-pd', value: 0.6, evidence: 'observed' })
    expect(ev.steps[1]!.write).toBe('pd-in:pd1:cw_td_bright')
    // 다른 원천의 변화는 새 사건(입력)
    expect(meshChain.events().find((e) => e.origin.node === 'r-pd-z')?.steps ?? []).toEqual([])
    expect(meshChain.events().some((e) => e.origin.node === 'r-pd-z')).toBe(true)
  })
})
