/**
 * EXPR-PICTURE-01 등급: unit(식 언어의 u·v · 좌표 방향 · 그릴 수 없는 이유 · 노드/명령/저장 — 진짜 GPU와의 일치는 e2e expr-picture.spec · tools/expr-glsl-gpu-check).
 * 사용자 21번 (가) 확정(2026-11-13 20:13): u = 가로 0~1, v = 세로 0~1, 원점·축은 기존 결과 그림(왼쪽 위, 아래로)에 맞춤, x·t 뜻은 그대로.
 */
import { describe, expect, it } from 'vitest'
import { createSeedProject } from '../model/seed.ts'
import { executeTransaction } from '../model/commands.ts'
import { parseProject, serializeProject } from '../model/format.ts'
import { parseExpr, pictureParsed, runExpr, runPixel } from '../model/expr.ts'
import { particlePos } from './object.ts'
import { EXPR_PICTURE_START, PICTURE_BG, PICTURE_NEG, PICTURE_POS, exprPictureNode, isExprPicture, pictureColor, pictureFragment, pictureLayers, pictureProblem, pictureRaster, resultPictureIds } from './expr-picture.ts'
import { exprNode, template } from './templates.ts'
import type { Project } from '../model/types.ts'

const ok = (src: string) => { const p = pictureParsed(src); if (!p.ok) throw new Error(`${src}: ${p.error}`); return p }
const rgb = (px: Uint8ClampedArray, w: number, i: number, j: number) => [px[(j * w + i) * 4]!, px[(j * w + i) * 4 + 1]!, px[(j * w + i) * 4 + 2]!]

describe('u·v 이름은 그림 식에서만 켜진다', () => {
  it('다른 식에서는 그대로: u·v는 모르는 이름이고, 상태 이름으로 쓴 예전 작품은 예전대로 돈다', () => {
    expect(parseExpr('u + 1').ok).toBe(false)
    expect(parseExpr('v').ok).toBe(false)
    const state = parseExpr('u = u + 1; u'), plain = runExpr('u = u + 1; u', 0, 0, 0, 0, 0, new Float64Array(1))
    expect(state.ok).toBe(true); expect(plain.value).toBe(1)
    expect(runExpr('v = v + 2; v', 0, 0, 0, 0, 0, new Float64Array(1)).value).toBe(2)
  })
  it('그림 식에서는 u·v가 값이고 상태 이름으로는 못 쓴다 · x·t·pi는 그대로', () => {
    const p = pictureParsed('u * 10 + v'); expect(p.ok && p.usesPixel).toBe(true)
    expect(pictureParsed('u = 1; u').ok).toBe(false)
    expect(pictureParsed('v = 1; v').ok).toBe(false)
    expect(runPixel(ok('u * 10 + v'), 0, 0, 0, 0.25, 0.5)).toBeCloseTo(3, 12)
    expect(runPixel(ok('x + 2 * t + pi'), 3, 4, 0, 0.9, 0.9)).toBeCloseTo(3 + 8 + Math.PI, 12)
    expect(pictureParsed('x + t').ok && (pictureParsed('x + t') as { usesPixel: boolean }).usesPixel).toBe(false)
  })
  it('해석기와 닫힘 함수가 같은 값을 낸다(u·v 포함)', async () => {
    const { EXPR_COMPILED } = await import('../model/expr.ts')
    const p = ok('sin(7 * u) * cos(5 * v) + (u > v ? x : t) + u ^ 2')
    const vals: number[] = []; for (const on of [true, false]) { EXPR_COMPILED.on = on; try { vals.push(...[[0.1, 0.9], [0.5, 0.5], [0.99, 0.01]].map(([u, v]) => runPixel(p, 0.3, 1.2, 1 / 60, u!, v!))) } finally { EXPR_COMPILED.on = true } }
    expect(vals.slice(0, 3)).toEqual(vals.slice(3))
  })
})

describe('좌표: 원점은 왼쪽 위, v는 아래로 — 입자 그림과 같다', () => {
  it('칸 가운데 기준: u는 왼→오른쪽으로, v는 위→아래로 커진다', () => {
    const w = 4, h = 2
    const ru = pictureRaster('u', 0, 0, 0, w, h); if (typeof ru === 'string') throw new Error(ru)
    const rv = pictureRaster('v', 0, 0, 0, w, h); if (typeof rv === 'string') throw new Error(rv)
    const want = (val: number) => Array.from(new Uint8ClampedArray(pictureColor(val))) // 저장 칸(0~255 정수)과 같은 반올림
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      expect(rgb(ru, w, i, j), `u @${i},${j}`).toEqual(want((i + 0.5) / w))
      expect(rgb(rv, w, i, j), `v @${i},${j}`).toEqual(want((j + 0.5) / h))
    }
    expect(rgb(ru, w, 0, 0)[0]).toBeLessThan(rgb(ru, w, 3, 0)[0]!) // 왼쪽이 어둡고 오른쪽이 밝다
    expect(rgb(rv, w, 0, 0)[0]).toBeLessThan(rgb(rv, w, 0, 1)[0]!) // 위가 어둡고 아래가 밝다
  })
  it('결과 화면의 입자와 같은 축이다: 입자 (x, y)는 화면 (x·너비, y·높이) = 같은 (u, v)', () => {
    // 입자 좌표 [0,1]² → 화면 x·width, y·height(result-stage). 같은 (u, v)에서 식 그림을 읽으면 그 입자가 놓인 자리의 값이다.
    const [px, py] = particlePos(3, 0.7)
    expect(px).toBeGreaterThanOrEqual(0); expect(px).toBeLessThanOrEqual(1); expect(py).toBeGreaterThanOrEqual(0); expect(py).toBeLessThanOrEqual(1)
    expect(runPixel(ok('u - v'), 0, 0, 0, px, py)).toBeCloseTo(px - py, 12)
    // 화면 칸 (i, j) = (floor(px·W), floor(py·H))의 가운데가 입자의 (u, v)와 한 칸(1/W, 1/H) 안
    const W = 160, H = 90, i = Math.floor(px * W), j = Math.floor(py * H)
    expect(Math.abs((i + 0.5) / W - px)).toBeLessThanOrEqual(0.5 / W + 1e-12); expect(Math.abs((j + 0.5) / H - py)).toBeLessThanOrEqual(0.5 / H + 1e-12)
  })
  it('색: 0 = 바탕, 1 = 파랑, −1 = 주황, 1 넘어도 같은 색', () => {
    expect(pictureColor(0).map(Math.round)).toEqual([...PICTURE_BG]); expect(pictureColor(1).map(Math.round)).toEqual([...PICTURE_POS]); expect(pictureColor(-1).map(Math.round)).toEqual([...PICTURE_NEG])
    expect(pictureColor(7)).toEqual(pictureColor(1)); expect(pictureColor(-7)).toEqual(pictureColor(-1))
  })
  it('셰이더 글도 같은 좌표를 쓴다: 세로를 뒤집어 왼쪽 위를 0·0으로, 칸 가운데(gl_FragCoord)에서 읽는다', () => {
    const f = pictureFragment('u + v'); if (!f.ok) throw new Error(f.why)
    expect(f.fragment).toContain('float u = gl_FragCoord.x / uRes.x, v = 1.0 - gl_FragCoord.y / uRes.y;')
    expect(f.fragment).toContain('cwExpr(uState.x, uState.y, uState.z, u, v)')
  })
})

describe('그릴 수 없는 식은 이유를 말한다', () => {
  it('prev · px · 이름 줄 · delay · 읽기 실패 — 이유가 있고, 그릴 수 있는 식은 null', () => {
    expect(pictureProblem('prev * 0.9 + u')).toMatch(/prev.*셰이더로 옮길 수 없어요/)
    expect(pictureProblem('x - px + v')).toMatch(/px/)
    expect(pictureProblem('k = k + dt; sin(k + u)')).toMatch(/이름 붙인 상태/)
    expect(pictureProblem('delay(u, 0.1)')).toMatch(/delay/)
    expect(pictureProblem('sin(u +')).toMatch(/식을 읽을 수 없어요/)
    expect(pictureProblem(EXPR_PICTURE_START)).toBeNull(); expect(pictureProblem('sin(u * v * 20 + t) * x + dt')).toBeNull()
    const r = pictureRaster('delay(u, 0.1)', 0, 0, 0, 4, 4); expect(typeof r).toBe('string')
    expect(pictureFragment('prev + u')).toMatchObject({ ok: false })
  })
})

describe('노드 · 명령 · 저장', () => {
  const withNode = (src?: string): Project => {
    const base = createSeedProject(), node = exprPictureNode('pic1', src)
    const r = executeTransaction({ document: base, revision: 0 }, { id: 't', label: 't', origin: 'user', ops: [{ type: 'node.add', args: { node, position: { x: 0, y: 0 } } }] })
    if (!r.ok) throw new Error(r.error.message)
    return r.state.document
  }
  it('목록에 있고(템플릿) 영상 종류의 식 그림 노드다 — 영상 입자 노드는 그대로 식 그림이 아니다', () => {
    expect(isExprPicture(template('expr-picture'))).toBe(true); expect(isExprPicture(template('visual'))).toBe(false); expect(isExprPicture(exprNode())).toBe(false)
    const n = exprPictureNode(); expect(n.kind).toBe('visual'); expect(n.ports.find((q) => q.id === 'out')?.domain).toBe('image'); expect(n.ports.find((q) => q.id === 'in')?.domain).toBe('control')
  })
  it('식 바꾸기: 영상 노드는 u·v를 받고, 조절 식 노드는 거절한다(Undo가 되는 같은 명령)', () => {
    const doc = withNode(), set = (d: Project, id: string, source: string) => executeTransaction({ document: d, revision: 1 }, { id: 'c', label: 'c', origin: 'user', ops: [{ type: 'node.code.set', args: { nodeId: id, source } }] })
    const a = set(doc, 'pic1', 'u * v'); expect(a.ok).toBe(true)
    if (a.ok) expect(a.state.document.composition.nodes['pic1']!.code!.source).toBe('u * v')
    expect(set(doc, 'pic1', 'sin(').ok).toBe(false)
    const withMapper = executeTransaction({ document: doc, revision: 1 }, { id: 'm', label: 'm', origin: 'user', ops: [{ type: 'node.add', args: { node: exprNode('m1'), position: { x: 0, y: 0 } } }] })
    if (!withMapper.ok) throw new Error(withMapper.error.message)
    const bad = set(withMapper.state.document, 'm1', 'u * v'); expect(bad.ok).toBe(false)
    if (!bad.ok) expect(bad.error.message).toMatch(/모르는 이름 "u"/)
  })
  it('저장했다 다시 열어도 같은 식·같은 그림이다', () => {
    const doc = withNode('0.5 + 0.5 * sin(6 * u) * cos(4 * v)')
    const again = parseProject(serializeProject(doc)); if (!again.ok) throw new Error(JSON.stringify(again.error))
    const n = again.document.composition.nodes['pic1']!; expect(isExprPicture(n)).toBe(true); expect(n.code!.source).toBe('0.5 + 0.5 * sin(6 * u) * cos(4 * v)')
    expect(pictureRaster(n.code!.source, 0, 0, 0, 16, 9)).toEqual(pictureRaster(doc.composition.nodes['pic1']!.code!.source, 0, 0, 0, 16, 9))
  })
  it('결과 그림 입력에 이어졌을 때만 그린다 · 그릴 수 없으면 층에 이유가 실린다', () => {
    const doc = withNode('prev + u'), c = doc.composition
    expect(resultPictureIds(doc)).toEqual([])
    const out = Object.values(c.nodes).find((n) => n.kind === 'output')!, imageIn = out.ports.find((q) => q.domain === 'image' && q.direction === 'in')!
    const r = executeTransaction({ document: doc, revision: 1 }, { id: 'e', label: 'e', origin: 'user', ops: [{ type: 'edge.connect', args: { edge: { id: 'e-pic', source: { nodeId: 'pic1', portId: 'out' }, target: { nodeId: out.id, portId: imageIn.id } }, replace: true } }] }) // 결과의 그림 입력은 하나만 받는다 — 기존 입자 연결을 교체(기존 규칙 그대로)
    if (!r.ok) throw new Error(r.error.message)
    expect(resultPictureIds(r.state.document)).toEqual(['pic1'])
    const { layers } = pictureLayers(r.state.document, 0)
    expect(layers).toHaveLength(1); expect(layers[0]!.problem).toMatch(/prev/)
  })
})
