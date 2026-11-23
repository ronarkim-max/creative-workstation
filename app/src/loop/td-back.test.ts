/**
 * TD-BACK-01: TD가 계산한 이름 붙은 값(/cw/td/<이름>)을 기존 TD 받기 노드로 — 작품 형식·그물 계산·Pd 이름·받은 값 기억.
 * 등급: unit(진짜 TD·소켓 아님 — 소켓은 desktop/td-back.test.cjs, TD 글은 integrations/tests/test_tidewell_td.py).
 */
import { describe, expect, it } from 'vitest'
import { TD_BACK_PATH, TdBackValues, isTdBackRead, pdTdNames, tdBackBinding, tdBackNodeFor, tdBackReadNode, usesTdBack } from './td-back.ts'
import { VALUE_PORT, isMeshRead, meshStep, writeNode } from './mesh.ts'
import { aiCanvasProject, exprNode } from './templates.ts'
import { createDocumentStore } from '../model/history.ts'
import { validateProject } from '../model/validate.ts'
import { parseProject, serializeProject } from '../model/session.ts'
import type { Op } from '../model/commands.ts'

/** 작품 고리 4: TD 밝기(받기) → 법칙 → Max 잔향 크기 숫자 상자(보내기) */
function loop4() {
  const p = aiCanvasProject('Tidewell 고리 4'), store = createDocumentStore(p)
  const law = exprNode('node-law-tw', '0.3 + 0.6 * x'); law.label = '밝기 → 잔향 크기'
  const ops: Op[] = [
    { type: 'node.add', args: { node: tdBackReadNode('node-tdb', 'brightness', 0, 0.5), position: { x: 40, y: 60 } } },
    { type: 'node.add', args: { node: law, position: { x: 300, y: 60 } } },
    { type: 'node.add', args: { node: writeNode('node-max-size', { program: 'max', path: '/max/fdn_size', par: 'value', label: 'FDN 크기' }, 'FDN 크기'), position: { x: 600, y: 60 } } },
    { type: 'edge.connect', args: { edge: { id: 'e-tdb-1', source: { nodeId: 'node-tdb', portId: VALUE_PORT }, target: { nodeId: 'node-law-tw', portId: 'in' } } } },
    { type: 'edge.connect', args: { edge: { id: 'e-tdb-2', source: { nodeId: 'node-law-tw', portId: 'out' }, target: { nodeId: 'node-max-size', portId: 'in' } } } },
  ]
  const r = store.dispatch({ id: 'tdb', label: 'TD 값 받기', origin: 'user', ops })
  if (!r.ok) throw new Error(r.error.message)
  return { p, store, doc: store.getSnapshot().document }
}

describe('TD-BACK-01 TD가 계산한 값 → 작품', () => {
  it('받기 노드는 기존 TD 받기와 같은 노드·형식(/cw/td 경로) — 검사 통과 · 저장·열기 그대로 · 실행 취소 한 칸', () => {
    const { p, store, doc } = loop4()
    expect(validateProject(doc)).toEqual([])
    const n = doc.composition.nodes['node-tdb']!
    expect(isMeshRead(n)).toBe(true); expect(isTdBackRead(n)).toBe(true)
    expect(n.external).toEqual({ program: 'td', path: TD_BACK_PATH, chan: 'brightness' })
    expect(n.params.map((x) => [x.id, x.base])).toEqual([['lo', 0], ['hi', 0.5]])
    const back = parseProject(serializeProject(doc)); expect(back.ok && serializeProject(back.document)).toBe(serializeProject(doc))
    store.undo(); expect(serializeProject(store.getSnapshot().document)).toBe(serializeProject(p))
  })
  it('그물 계산: TD 밝기 0.25 → (0.25-0)/(0.5-0) = 0.5 → 법칙 0.3 + 0.6·0.5 = 0.6 → Max FDN 크기 · 값이 안 오면 보내지 않음(지어내지 않음)', () => {
    const { doc } = loop4()
    expect(meshStep(doc, new Map(), 0)).toEqual([])
    const out = meshStep(doc, new Map([['node-tdb', 0.25]]), 0)
    expect(out).toHaveLength(1)
    expect(out[0]!.binding).toMatchObject({ program: 'max', path: '/max/fdn_size' })
    expect(out[0]!.value).toBeCloseTo(0.6, 9)
  })
  it('작품이 쓰는지: 받기 노드 또는 Pd [r cw_td_<이름>] — 둘 다 없으면 받기를 켜지 않음', () => {
    expect(usesTdBack(undefined)).toBe(false)
    const plain = aiCanvasProject('빈 작품'); expect(usesTdBack(plain)).toBe(false)
    expect(usesTdBack(loop4().doc)).toBe(true)
    expect([...pdTdNames('obj 10 10 r cw_td_brightness;\nobj 10 40 receive cw_td_low;\nobj 1 1 r cw_time;\nobj 1 1 r cw_td_Bad;')].sort()).toEqual(['brightness', 'low'])
    const withPd = { ...plain, music: { tracks: [{ id: 't1', pd: { patch: 'obj 10 10 r cw_td_motion;' } }] } } as unknown as typeof plain
    expect(usesTdBack(withPd)).toBe(true)
  })
  it('받기 노드로: 이미 있으면 그 노드 · 없으면 지켜본 범위로(범위가 한 점이면 0..1)', () => {
    const { doc } = loop4()
    expect(tdBackNodeFor(doc, 'brightness', undefined, 'x')).toEqual({ existing: 'node-tdb' })
    const r = tdBackNodeFor(doc, 'motion', { value: 0.2, at: 0, min: 0.05, max: 0.4, count: 9 }, 's1')
    expect('node' in r && r.node.external).toEqual(tdBackBinding('motion'))
    expect('node' in r && r.node.params.map((x) => x.base)).toEqual([0.05, 0.4])
    const one = tdBackNodeFor(doc, 'chapter', { value: 2, at: 0, min: 2, max: 2, count: 1 }, 's2')
    expect('node' in one && one.node.params.map((x) => x.base)).toEqual([0, 1])
  })
  it('받은 값 기억: 이름 규칙 · 유한한 수 · 32개까지 · 지켜본 범위 · 오래된 값은 지금 값 아님', () => {
    const v = new TdBackValues(); let calls = 0; v.subscribe(() => { calls++ })
    expect(v.offer({ brightness: 0.4, Bad: 1, motion: Number.NaN, x: '1' }, 1000)).toEqual(['brightness'])
    v.offer({ brightness: 0.1 }, 2000)
    expect(v.get('brightness')).toEqual({ value: 0.1, at: 2000, min: 0.1, max: 0.4, count: 2 })
    expect(v.fresh('brightness', 3000)).toBe(0.1); expect(v.fresh('brightness', 9000)).toBeNull()
    expect(v.offer(null, 1)).toEqual([]); expect(v.offer([1], 1)).toEqual([])
    v.offer(Object.fromEntries(Array.from({ length: 40 }, (_, i) => [`n${i}`, i])), 3000)
    expect(v.names()).toHaveLength(32)
    expect(calls).toBe(3)
  })
})
