/**
 * #118 3단계 — 밀어내기 장을 작품 그래프에 잇기(단위). 등급: 단위(Node · CPU 기준 · GPU 실행기는 가짜 — 진짜 WebGPU는 e2e push-field-stage).
 * 확인: 노드 목록에 있음 · 결과 바퀴가 실제로 돌림 · 노드 값/조절 입력이 결과를 바꿈 · 값 고침 = 실행 취소 한 칸(다시 실행) · 저장·다시 열기 그대로 ·
 * 월드 타임라인 레인이 시간에 따라 값을 바꿈 · inside 출력이 그래프 값으로 · GPU 실행기 계약(준비 중·못 씀·손실 → CPU 처음부터·세대·해제).
 */
import { describe, expect, it } from 'vitest'
import { createDocumentStore } from '../model/history.ts'
import type { Op } from '../model/commands.ts'
import { parseProject, serializeProject } from '../model/format.ts'
import { applyWorldLanes, addWorldLane, setWorldLanePoint } from '../model/world-lanes.ts'
import type { Project } from '../model/types.ts'
import { CATALOG, aiCanvasProject, exprNode, template } from './templates.ts'
import { isSimNode } from './particles.ts'
import { PUSH_CPU_MAX, PUSH_PARAMS } from './push-field.ts'
import { PUSH_NODE_TEMPLATE_ID as PF, directResultPushIds, isPushNode, pushNode } from './push-node.ts'
import { SimLive, livePushIds, type PushGpuHost, type PushGpuStep } from './sim-live.ts'
import { controlAt, controlSupport } from './control-graph.ts'
import { plan } from './plan.ts'

let n = 0
const tx = (ops: Op[], label = 'test') => ({ id: `t${++n}`, label, origin: 'user' as const, ops })
const OUT = 'node-result'
function work(params: Record<string, number> = {}): Project {
  const p = aiCanvasProject('push'), node = pushNode()
  for (const [k, v] of Object.entries(params)) node.params.find((q) => q.id === k)!.base = v
  p.composition.nodes[PF] = node; p.composition.nodeOrder.push(PF); p.layout.nodes[PF] = { x: 300, y: 300 }
  p.composition.edges['e-pf-out'] = { id: 'e-pf-out', source: { nodeId: PF, portId: 'out' }, target: { nodeId: OUT, portId: 'image' } }; p.composition.edgeOrder.push('e-pf-out')
  return p
}
const run = (p: Project, steps: number, book = new SimLive()) => { for (let k = 1; k <= steps; k++) book.step(p, k / 60, 1 / 60); return book }

describe('#118 3단계 — 밀어내기 장 노드', () => {
  it('노드 목록(화면·CLI·AI가 같이 읽음)에 있고, 모양으로 알아봄 · 기존 Vicsek 입자 노드와 섞이지 않음', () => {
    expect(CATALOG.some(([k]) => k === 'push-field')).toBe(true)
    const t = template('push-field')
    expect(isPushNode(t)).toBe(true); expect(isSimNode(t)).toBe(false); expect(isPushNode(template('sim'))).toBe(false)
    expect(t.params[0]!.id).toBe('strength'); expect([...t.params.map((q) => q.id)].sort()).toEqual(PUSH_PARAMS.map((d) => d.id).sort())
    expect(t.ports.filter((q) => q.direction === 'in').map((q) => q.id)).toEqual(['cx', 'cy', 'cz', 'radius', 'strength'])
    expect(controlSupport(work(), PF).ok).toBe(true)
  })
  it('결과 그림에 이으면 결과 바퀴가 실제로 돌림(실행기 없음 = CPU 기준, 상한 1만 · 그렇다고 글로) · 닿지 않으면 안 돎', () => {
    const p = work({ count: 20000, strength: 3, radius: 0.6 })
    expect(directResultPushIds(p)).toEqual([PF]); expect(livePushIds(p)).toEqual([PF])
    const e = run(p, 30).pushes.get(PF)!
    expect(e.backend).toBe('cpu'); expect(e.ran).toBe(PUSH_CPU_MAX); expect(e.cpu!.tick).toBe(30)
    expect(e.value).toBeGreaterThan(0); expect(e.value).toBeLessThan(1)
    expect(e.label).toMatch(/CPU 계산.*10,000개만 돎.*20,000개는 그대로/)
    expect(p.composition.nodes[PF]!.params.find((q) => q.id === 'count')!.base).toBe(20000) // 저장값 그대로
    const q = structuredClone(p); delete q.composition.edges['e-pf-out']; q.composition.edgeOrder = []
    expect(run(q, 5).pushes.size).toBe(0)
  })
  it('구조에서 고친 값(세기·중심·반경)이 결과를 바꿈 · 조절 입력(식 노드)이 값에 더해짐', () => {
    const base = run(work({ count: 500 }), 60).pushes.get(PF)!.cpu!.pos
    for (const [k, v] of [['strength', 8], ['cx', 0.4], ['radius', 1.2]] as const) {
      const other = run(work({ count: 500, [k]: v }), 60).pushes.get(PF)!.cpu!.pos
      expect(other.some((x, i) => x !== base[i]), k).toBe(true)
    }
    const p = work({ count: 500 }); p.composition.nodes.e = exprNode('e', '0.5'); p.composition.nodeOrder.push('e')
    p.composition.edges.ec = { id: 'ec', source: { nodeId: 'e', portId: 'out' }, target: { nodeId: PF, portId: 'cx' } }; p.composition.edgeOrder.push('ec')
    const e = run(p, 3).pushes.get(PF)!
    expect(e.settings.cx).toBeCloseTo(0.5, 6) // 0 + 0.5
    expect(run(work({ count: 500, cx: 0.5 }), 3).pushes.get(PF)!.cpu!.pos).toEqual(e.cpu!.pos) // 노드 값 0.5와 같은 결과
  })
  it('inside 출력은 그래프 값(소리 조절 등이 읽음) — 결과 바퀴가 센 지금 값', () => {
    const p = work({ count: 2000, radius: 0.8 }); p.composition.nodes.m = exprNode('m', 'x'); p.composition.nodeOrder.push('m')
    p.composition.edges.em = { id: 'em', source: { nodeId: PF, portId: 'inside' }, target: { nodeId: 'm', portId: 'in' } }; p.composition.edgeOrder.push('em')
    const book = new SimLive(); let live = new Map<string, number>()
    for (let k = 1; k <= 10; k++) live = book.step(p, k / 60, 1 / 60)
    expect(controlAt(p, 'm', 'in', 10 / 60, undefined, live)).toBeCloseTo(book.pushes.get(PF)!.value, 9)
    expect(plan(p).nodes.find((x) => x.id === PF)?.executors).toContain('sim')
  })
  it('값 고침 = 실행 취소 한 칸 · 다시 실행 · 결과도 같이 돌아감', () => {
    const store = createDocumentStore(work({ count: 300 }))
    const pos = () => run(store.getSnapshot().document, 40).pushes.get(PF)!.cpu!.pos
    const before = pos()
    expect(store.dispatch(tx([{ type: 'param.set', args: { nodeId: PF, paramId: 'strength', base: 9 } }], '세기')).ok).toBe(true)
    const edited = pos(); expect(edited.some((x, i) => x !== before[i])).toBe(true)
    expect(store.undo().ok).toBe(true); expect(pos()).toEqual(before)
    expect(store.redo().ok).toBe(true); expect(pos()).toEqual(edited)
  })
  it('저장 → 다시 열기: 규칙 값·연결·seed가 그대로 → 같은 계산', () => {
    const p = work({ count: 800, seed: 42, strength: -4, cz: 0.3, damping: 3 })
    const r = parseProject(serializeProject(p)); expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.document.composition.nodes[PF]).toEqual(p.composition.nodes[PF])
    expect(directResultPushIds(r.document)).toEqual([PF])
    expect(run(r.document, 50).pushes.get(PF)!.cpu!.pos).toEqual(run(p, 50).pushes.get(PF)!.cpu!.pos)
  })
  it('월드 타임라인(ART-TIME-01): 레인이 박에 따라 세기를 바꿈 → 결과 바퀴가 읽는 값이 시간에 따라 다름', () => {
    const p = work({ count: 400 }), q = PUSH_PARAMS.find((d) => d.id === 'strength')!
    let tl = addWorldLane(p.timeline ?? { tempo: [{ beat: 0, bpm: 120 }] } as never, { id: 'L', node: PF, param: 'strength', min: q.min, max: q.max, points: [] })
    tl = setWorldLanePoint(setWorldLanePoint(tl, 'L', 0, 0.5, 'linear'), 'L', 8, 1, 'linear')
    p.timeline = tl
    const at = (beat: number) => { const b = new SimLive(); b.step(applyWorldLanes(p, beat), 1 / 60, 1 / 60); return b.pushes.get(PF)!.settings.strength }
    expect(at(0)).toBeCloseTo(0, 6); expect(at(4)).toBeCloseTo(25, 6); expect(at(8)).toBeCloseTo(50, 6)
  })
})

/** 가짜 GPU 실행기(계약만 — 진짜는 app/push-field-host.ts · e2e) */
class FakeHost implements PushGpuHost {
  mode: PushGpuStep['backend'] = 'pending'; value: number | undefined; released: string[] = []; steps = 0
  step(): PushGpuStep { this.steps++; return { backend: this.mode, label: `가짜 ${this.mode}`, ...(this.value !== undefined ? { value: this.value, valueTick: 7 } : {}) } }
  release(id: string) { this.released.push(id) }
}
describe('#118 3단계 — GPU 실행기 계약(장부 쪽)', () => {
  it('준비 중엔 아무것도 안 돎(값 0 = 문서화한 기본값) · GPU 길이면 CPU 상태를 만들지 않음(GPU 상태를 CPU 배열인 척 안 함) · 받은 값만 씀', () => {
    const p = work({ count: 1000 }), book = new SimLive(), h = new FakeHost(); book.pushGpu = h
    let live = book.step(p, 1 / 60, 1 / 60)
    expect(book.pushes.get(PF)!.backend).toBe('pending'); expect(book.pushes.get(PF)!.cpu).toBeNull(); expect(live.get(PF)).toBe(0)
    h.mode = 'webgpu'; live = book.step(p, 2 / 60, 1 / 60)
    expect(live.get(PF)).toBe(0) // 아직 답이 안 옴 → 기본값 0(지어내지 않음)
    h.value = 0.25; live = book.step(p, 3 / 60, 1 / 60)
    expect(live.get(PF)).toBe(0.25); expect(live.get(`${PF}:inside`)).toBe(0.25); expect(book.pushes.get(PF)!.cpu).toBeNull(); expect(book.pushes.get(PF)!.ran).toBe(1000)
  })
  it('장치 손실 등으로 실행기가 cpu를 말하면 CPU가 seed에서 처음부터(이어받은 척 안 함) · 이유 글은 실행기 것', () => {
    const p = work({ count: 1000 }), book = new SimLive(), h = new FakeHost(); book.pushGpu = h; h.mode = 'webgpu'; h.value = 0.9
    run(p, 5, book); h.mode = 'cpu'; book.step(p, 1, 1 / 60)
    const e = book.pushes.get(PF)!
    expect(e.backend).toBe('cpu'); expect(e.cpu!.tick).toBe(1); expect(e.label).toBe('가짜 cpu'); expect(e.value).not.toBe(0.9)
  })
  it('count·seed가 바뀌면 새 세대(옛 GPU 자원 해제) · 노드를 빼면 해제 · 만든 수 = 지운 수', () => {
    const store = createDocumentStore(work({ count: 300 })), book = new SimLive(), h = new FakeHost(); book.pushGpu = h
    book.step(store.getSnapshot().document, 1 / 60, 1 / 60); const g0 = book.pushes.get(PF)!.gen
    store.dispatch(tx([{ type: 'param.set', args: { nodeId: PF, paramId: 'seed', base: 5 } }]))
    book.step(store.getSnapshot().document, 2 / 60, 1 / 60)
    expect(book.pushes.get(PF)!.gen).toBeGreaterThan(g0); expect(h.released).toEqual([PF])
    store.dispatch(tx([{ type: 'node.remove', args: { nodeId: PF } }]))
    book.step(store.getSnapshot().document, 3 / 60, 1 / 60)
    expect(book.pushes.size).toBe(0); expect(h.released).toEqual([PF, PF])
    expect(book.counters.created).toBe(book.counters.released)
  })
})
