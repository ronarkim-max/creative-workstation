/**
 * JS-BOX-01 등급: unit(모델·그래프 쪽 — 상자 자체는 app/js-box.test, 실제 브라우저 스레드·CSP는 e2e).
 * 자유 코드 노드는 바깥 입력처럼 다룬다: 그래프 계산은 살아 있는 값만 읽고(없으면 0), 모델은 자바스크립트를 돌리지 않는다.
 */
import { describe, expect, it } from 'vitest'
import { executeTransaction, type Op } from '../model/commands.ts'
import { parseProject, serializeProject } from '../model/session.ts'
import { JS_BOX, JS_BOX_START } from '../model/js-box.ts'
import type { Project } from '../model/types.ts'
import { firstArtworkProject } from './artwork.ts'
import { SimLive } from './sim-live.ts'
import { controlAt, soundEffectOf, traceControl } from './control-graph.ts'
import { CATALOG, exprNode, template } from './templates.ts'
import { isJsBox, jsBoxNode } from './js-box.ts'
import { FM_NODE } from './fm.ts'

const apply = (p: Project, ops: Op[]) => executeTransaction({ document: p, revision: 0 }, { id: 'x', label: '자유 코드', origin: 'user', ops })
const must = (p: Project, ops: Op[]): Project => { const r = apply(p, ops); if (!r.ok) throw new Error(r.error.message); return r.state.document }
const JS = 'node-js-t', PROBE = 'node-probe-t'
// 바람 → Mapper → [자유 코드] → [상태 식 p = x; p]  +  자유 코드 → 소리의 mod
const wired = () => must(firstArtworkProject(), [
  { type: 'node.add', args: { node: jsBoxNode(JS), position: { x: 0, y: 700 } } },
  { type: 'node.add', args: { node: exprNode(PROBE, 'p = x; p'), position: { x: 200, y: 700 } } },
  { type: 'edge.connect', args: { edge: { id: 'e-in', source: { nodeId: 'node-mapper', portId: 'out' }, target: { nodeId: JS, portId: 'in' } } } },
  { type: 'edge.connect', args: { edge: { id: 'e-out', source: { nodeId: JS, portId: 'out' }, target: { nodeId: PROBE, portId: 'in' } } } },
  { type: 'edge.connect', args: { edge: { id: 'e-mod', source: { nodeId: JS, portId: 'out' }, target: { nodeId: FM_NODE, portId: 'mod' } }, replace: true } },
])

describe('자유 코드 노드(모델·그래프)', () => {
  it('목록에 있고 새 노드는 처음 글·random 효과(다시 돌려 같다고 말하지 않음)를 가진다 · 저장·열기 왕복', () => {
    expect(CATALOG.some(([k]) => k === 'js-box')).toBe(true)
    const n = template('js-box'); expect(isJsBox(n)).toBe(true); expect(n.js?.source).toBe(JS_BOX_START); expect(n.effects).toContain('random'); expect(isJsBox(exprNode())).toBe(false)
    const p = wired(), got = parseProject(serializeProject(p)); if (!got.ok) throw new Error('열기 실패')
    expect(got.document.composition.nodes[JS]!.js).toEqual({ source: JS_BOX_START })
  })
  it('글 바꾸기 = 명령 하나(모델은 실행하지 않음 — 틀린 자바스크립트도 글로는 받아 둠) · 너무 긴 글·js 없는 노드는 거절', () => {
    const p = wired(), r = apply(p, [{ type: 'node.js.set', args: { nodeId: JS, source: 'function step( {' } }])
    expect(r.ok && r.state.document.composition.nodes[JS]!.js!.source).toBe('function step( {')
    expect(p.composition.nodes[JS]!.js!.source).toBe(JS_BOX_START) // 원래 문서는 그대로
    expect(apply(p, [{ type: 'node.js.set', args: { nodeId: JS, source: 'a'.repeat(JS_BOX.maxSource + 1) } }]).ok).toBe(false)
    expect(apply(p, [{ type: 'node.js.set', args: { nodeId: 'node-mapper', source: 'function step(){ return 1 }' } }]).ok).toBe(false)
  })
  it('파일 검사: js는 mapper에만 · code와 같이 못 씀 · 길이 상한 · 모르는 칸 거절', () => {
    const p = wired(), raw = () => JSON.parse(serializeProject(p)) as { composition: { nodes: Record<string, Record<string, unknown>> } }
    const bad = (edit: (n: Record<string, Record<string, unknown>>) => void) => { const d = raw(); edit(d.composition.nodes); expect(parseProject(JSON.stringify(d)).ok).toBe(false) }
    bad((n) => { n['node-sensor-noise']!.js = { source: 'function step(){ return 1 }' } })
    bad((n) => { n[PROBE]!.js = { source: 'function step(){ return 1 }' } })
    bad((n) => { n[JS]!.js = { source: 'a'.repeat(JS_BOX.maxSource + 1) } })
    bad((n) => { n[JS]!.js = { source: 'x', reviewed: true } }) // "검증됨"을 파일이 스스로 말할 수 없다(그런 칸이 없음)
    bad((n) => { n[JS]!.js = { source: 5 } })
  })
  it('살아 있는 계산: 바퀴 처음에 상자의 "지금 값"을 읽어 아래로 흘리고, 바퀴 끝에 입력을 그래프대로 보낸다 · 상자가 없으면 0 · 잠깐 끄면 0', () => {
    const p = wired(), book = new SimLive(), sent: number[] = []; let now = 0.25
    book.jsBox = { read: (_id, source) => { expect(source).toBe(JS_BOX_START); return now }, send: (_id, _s, x) => { sent.push(x) } }
    const live = book.step(p, 1, 1 / 60)
    expect(live.get(JS)).toBe(0.25); expect(live.get(PROBE)).toBe(0.25) // 같은 바퀴의 다른 노드가 읽음
    expect(sent.at(-1)).toBeCloseTo(controlAt(p, JS, 'in', 1, undefined, live), 12)
    expect(controlAt(p, FM_NODE, 'mod', 1, undefined, live)).toBeCloseTo(0.25, 12)
    expect(book.step(p, 1.1, 1 / 60, new Set([JS])).get(JS)).toBe(0); expect(sent.at(-1)).toBe(0)
    // 검토가 찾은 것: 사람이 다시 막거나 글이 바뀌면(상자가 0을 줌) 바로 다음 바퀴부터 0 — 여기에 남아 있는 값이 없다. 걸음이 아닌 바퀴(dt 0)도 같음
    now = 0; expect(book.step(p, 1.2, 1 / 60).get(JS)).toBe(0); expect(book.step(p, 1.2, 0).get(JS)).toBe(0); expect(book.step(p, 1.3, 1 / 60).get(PROBE)).toBe(0)
    const n = sent.length; now = 0.5; expect(book.step(p, 1.3, 0).get(JS)).toBe(0.5); expect(sent.length).toBe(n) // 걸음이 아니면 읽기만(보내지 않음)
    now = Number.NaN; expect(book.step(p, 1.4, 1 / 60).get(JS)).toBe(0) // 숫자가 아닌 것은 0
    const none = new SimLive(); none.step(p, 1, 1 / 60); expect(none.step(p, 1.02, 1 / 60).get(JS) ?? 0).toBe(0)
    expect(controlAt(p, FM_NODE, 'mod', 1)).toBe(0) // 살아 있는 값 없이(미리 계산·내보내기)는 0 — 자바스크립트를 여기서 돌리지 않음
  })
  it('원인 따라가기: 자유 코드를 거쳐 위쪽(Mapper·바람)까지 닿고, 영향 계산은 "다시 계산할 수 없음(상태·바깥을 거침)"으로 정직하게', () => {
    const p = wired(), tr = traceControl(p, FM_NODE, 'mod', true)
    expect(tr.nodes).toEqual(expect.arrayContaining([JS, 'node-mapper', 'node-sensor-noise']))
    expect(soundEffectOf(p, 'node-mapper', [FM_NODE])).toMatchObject({ reaches: true, viaState: true })
  })
})
