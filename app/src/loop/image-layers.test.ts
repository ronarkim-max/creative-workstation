/**
 * IMAGE-LAYERS-01(사용자 결정 2026-11-16 14:5x): 식 그림을 레이어처럼 여러 장 · 연결마다 합치는 방식(기본 더하기)·불투명도 · 순서.
 */
import { describe, expect, it } from 'vitest'
import { createSeedProject } from '../model/seed.ts'
import { executeTransaction, type Op } from '../model/commands.ts'
import { createDocumentStore } from '../model/history.ts'
import { parseProject, serializeProject } from '../model/format.ts'
import { analyzeExecution } from '../model/execution.ts'
import { blendChannel, compositeRasters, layerProblem, movedOrder } from '../model/image-layers.ts'
import { PICTURE_BG, exprPictureNode, pictureLayers, pictureRaster, resultPictureIds } from './expr-picture.ts'
import type { Project } from '../model/types.ts'

const STRIPES = '0.5 + 0.5 * sin(40 * u)'
const CIRCLE = '1 - min(1, 4 * sqrt((u - 0.5) * (u - 0.5) + (v - 0.5) * (v - 0.5)))'
const run = (d: Project, ops: Op[]) => { const r = executeTransaction({ document: d, revision: 1 }, { id: 't', label: 't', origin: 'user', ops }); if (!r.ok) throw new Error(r.error.message); return r.state.document }
const conn = (id: string, src: string, extra: { replace?: boolean; layer?: boolean } = {}): Op => ({ type: 'edge.connect', args: { edge: { id, source: { nodeId: src, portId: 'out' }, target: { nodeId: 'node-result', portId: 'image' } }, ...extra } })
function twoPictures(): Project {
  let d = createSeedProject()
  d = run(d, [{ type: 'node.add', args: { node: exprPictureNode('stripes', STRIPES), position: { x: 0, y: 600 } } }, { type: 'node.add', args: { node: exprPictureNode('circle', CIRCLE), position: { x: 0, y: 700 } } }])
  return run(d, [conn('e-stripes', 'stripes', { replace: true }), conn('e-circle', 'circle', { layer: true })])
}

describe('IMAGE-LAYERS-01 합치는 식', () => {
  it('방식마다 W3C/Canvas 같은 이름의 식 · 불투명도 섞기', () => {
    const cb = 0.6, cs = 0.5
    expect(blendChannel(cb, cs, 'over', 1)).toBeCloseTo(0.5, 12)
    expect(blendChannel(cb, cs, 'add', 1)).toBe(1) // min(1, 1.1)
    expect(blendChannel(cb, cs, 'add', 0.5)).toBeCloseTo(0.85, 12) // Canvas lighter: Cb + a·Cs
    expect(blendChannel(cb, cs, 'multiply', 1)).toBeCloseTo(0.3, 12)
    expect(blendChannel(cb, cs, 'screen', 1)).toBeCloseTo(0.8, 12)
    expect(blendChannel(cb, cs, 'difference', 1)).toBeCloseTo(0.1, 12)
    expect(blendChannel(cb, cs, 'multiply', 0.5)).toBeCloseTo(0.45, 12) // (1−a)Cb + a·B
    expect(blendChannel(cb, cs, 'screen', 0)).toBe(cb) // 불투명도 0 = 아래 그대로
  })
  it('쌓는 순서가 뜻을 바꾼다 · 맨 아래는 덮기(방식 무시) · 한 장(불투명도 1)이면 그 그림 그대로', () => {
    const a = pictureRaster(STRIPES, 0, 0, 0, 16, 9) as Uint8ClampedArray, b = pictureRaster(CIRCLE, 0, 0, 0, 16, 9) as Uint8ClampedArray
    expect(compositeRasters([{ px: a, blend: { mode: 'multiply', opacity: 1 } }], PICTURE_BG)).toEqual(a) // 옛 작품 한 장 = 픽셀 같음
    const ab = compositeRasters([{ px: a, blend: { mode: 'add', opacity: 1 } }, { px: b, blend: { mode: 'difference', opacity: 1 } }], PICTURE_BG)!
    const ba = compositeRasters([{ px: b, blend: { mode: 'add', opacity: 1 } }, { px: a, blend: { mode: 'difference', opacity: 1 } }], PICTURE_BG)!
    expect(ab).toEqual(ba) // 차이는 대칭
    const am = compositeRasters([{ px: a, blend: { mode: 'add', opacity: 1 } }, { px: b, blend: { mode: 'over', opacity: 1 } }], PICTURE_BG)!
    expect(am).toEqual(b) // 위에 불투명하게 덮으면 위 그림
    const k = (9 * 16 / 2 + 8) * 4 // 가운데 칸
    const mul = compositeRasters([{ px: a, blend: { mode: 'add', opacity: 1 } }, { px: b, blend: { mode: 'multiply', opacity: 1 } }], PICTURE_BG)!
    expect(mul[k]).toBe(Math.round((a[k]! / 255) * (b[k]! / 255) * 255))
  })
  it('설정 검사 · 순서 옮기기는 같은 입력의 연결끼리만', () => {
    expect(layerProblem({ mode: 'add', opacity: 1 })).toBeNull()
    expect(layerProblem({ mode: 'burn', opacity: 1 })).toMatch(/방식/)
    expect(layerProblem({ mode: 'add', opacity: 1.5 })).toMatch(/불투명도/)
    expect(layerProblem({ mode: 'add', opacity: 1, x: 1 })).toMatch(/모르는 칸/)
    expect(movedOrder(['a', 'L1', 'b', 'L2', 'c', 'L3'], ['L1', 'L2', 'L3'], 'L3', -1)).toEqual(['a', 'L1', 'b', 'L3', 'c', 'L2'])
    expect(movedOrder(['L1', 'L2'], ['L1', 'L2'], 'L2', 1)).toBeNull()
  })
})

describe('IMAGE-LAYERS-01 작품·명령', () => {
  it('옛 작품: 결과 그림 입력은 그대로 하나(교체 연결 규칙도 그대로) · 두 번째 식 그림을 replace로 꽂으면 바꿔 끼움', () => {
    let d = createSeedProject()
    const port = d.composition.nodes['node-result']!.ports.find((q) => q.id === 'image')!
    expect(port.accepts).toBe('single')
    d = run(d, [{ type: 'node.add', args: { node: exprPictureNode('p1', STRIPES), position: { x: 0, y: 0 } } }, { type: 'node.add', args: { node: exprPictureNode('p2', CIRCLE), position: { x: 0, y: 0 } } }, conn('e1', 'p1', { replace: true }), conn('e2', 'p2', { replace: true })])
    expect(resultPictureIds(d)).toEqual(['p2'])
  })
  it('layer: true면 결과 그림 입력이 레이어 입력(multi · image-layers)으로 바뀌고 둘 다 그려짐 · 실행 분석에 결합 문제 없음 · 실행 취소 한 칸이면 포트까지 되돌아감', () => {
    let d = createSeedProject()
    d = run(d, [{ type: 'node.add', args: { node: exprPictureNode('stripes', STRIPES), position: { x: 0, y: 600 } } }, { type: 'node.add', args: { node: exprPictureNode('circle', CIRCLE), position: { x: 0, y: 700 } } }, conn('e-stripes', 'stripes', { replace: true })])
    const store = createDocumentStore(d)
    const r = store.dispatch({ id: 'lay', label: '레이어', origin: 'user', ops: [conn('e-circle', 'circle', { layer: true })] }); expect(r.ok).toBe(true)
    const now = store.getSnapshot().document, port = now.composition.nodes['node-result']!.ports.find((q) => q.id === 'image')!
    expect(port).toMatchObject({ accepts: 'multi', combine: 'image-layers' })
    expect(resultPictureIds(now)).toEqual(['stripes', 'circle'])
    expect(pictureLayers(now, 0).layers.map((l) => [l.id, l.blend?.mode ?? 'add'])).toEqual([['stripes', 'add'], ['circle', 'add']])
    expect(JSON.stringify(analyzeExecution(now.composition))).not.toContain('combine-policy')
    store.undo()
    const back = store.getSnapshot().document
    expect(back.composition.nodes['node-result']!.ports.find((q) => q.id === 'image')!.accepts).toBe('single')
    expect(resultPictureIds(back)).toEqual(['stripes'])
  })
  it('edge.layer.set: 방식·불투명도·순서 — 한 칸씩 실행 취소 · 저장했다 열어도 같음 · 틀린 값은 거절(작품 그대로)', () => {
    const store = createDocumentStore(twoPictures())
    expect(store.dispatch({ id: 'm', label: 'm', origin: 'user', ops: [{ type: 'edge.layer.set', args: { edgeId: 'e-circle', layer: { mode: 'multiply', opacity: 0.6 } } }] }).ok).toBe(true)
    expect(store.dispatch({ id: 'o', label: 'o', origin: 'user', ops: [{ type: 'edge.layer.set', args: { edgeId: 'e-circle', move: -1 } }] }).ok).toBe(true)
    const d = store.getSnapshot().document
    expect(pictureLayers(d, 0).layers.map((l) => l.id)).toEqual(['circle', 'stripes'])
    expect(d.composition.edges['e-circle']!.layer).toEqual({ mode: 'multiply', opacity: 0.6 })
    const again = parseProject(serializeProject(d)); if (!again.ok) throw new Error(JSON.stringify(again.error))
    expect(pictureLayers(again.document, 0).layers.map((l) => [l.id, l.blend])).toEqual(pictureLayers(d, 0).layers.map((l) => [l.id, l.blend]))
    expect(store.dispatch({ id: 'x', label: 'x', origin: 'user', ops: [{ type: 'edge.layer.set', args: { edgeId: 'e-circle', move: -1 } }] }).ok).toBe(false) // 이미 맨 아래
    expect(store.dispatch({ id: 'y', label: 'y', origin: 'user', ops: [{ type: 'edge.layer.set', args: { edgeId: 'e-circle', layer: { mode: 'add', opacity: 2 } } }] }).ok).toBe(false)
    expect(store.getSnapshot().document).toBe(d)
    store.undo(); expect(pictureLayers(store.getSnapshot().document, 0).layers.map((l) => l.id)).toEqual(['stripes', 'circle'])
    store.undo(); expect(store.getSnapshot().document.composition.edges['e-circle']!.layer).toBeUndefined()
  })
  it('저장 파일의 틀린 레이어 설정은 열 때 거절', () => {
    const d = twoPictures(), raw = JSON.parse(serializeProject(d))
    raw.composition.edges['e-circle'].layer = { mode: 'burn', opacity: 1 }
    expect(parseProject(JSON.stringify(raw)).ok).toBe(false)
  })
  it('레이어 수 상한 없음(표현에 상한 없음) — 열 장', () => {
    let d = createSeedProject()
    for (let i = 0; i < 10; i++) d = run(d, [{ type: 'node.add', args: { node: exprPictureNode(`p${i}`, `${i / 10} + 0 * u`), position: { x: 0, y: i * 60 } } }, conn(`e${i}`, `p${i}`, i === 0 ? { replace: true } : { layer: true })])
    expect(pictureLayers(d, 0).layers).toHaveLength(10)
    expect(pictureLayers(d, 0).over).toBe(0)
  })
})
