/**
 * #119-C 다단 연결: 합류 정책(sum/max/priority) · 게이트(닫히면 쉼 — 0을 안 보냄) · 의도한 지연(받은 값의 시각 기록) · 단계(hop)와 사건 ID가 앱을 건너 이어짐 ·
 * 끊긴 단계 뒤는 '도달 못 함'. 등급: unit(가짜 구조 · 프로그램 반응은 시험이 흉내).
 */
import { describe, expect, it } from 'vitest'
import { meshChoice, meshOps, meshPlan, readNode, writeNode } from './mesh.ts'
import { ReadHistory } from './mesh-eval.ts'
import { ChainTracker, chainRows, meshHops } from './mesh-chain.ts'
import { delayNode, gateNode, msToTicks, setDelayOps, setMergeOps } from './mesh-gate.ts'
import { exprNode } from './templates.ts'
import { aiCanvasProject } from './templates.ts'
import { createDocumentStore } from '../model/history.ts'
import { validateProject } from '../model/validate.ts'
import { parseProject, serializeProject } from '../model/session.ts'
import { controlAt } from './control-graph.ts'
import type { Op } from '../model/commands.ts'
import type { TdOp, TdStructure } from './td-structure.ts'
import type { ExternalBinding } from '../model/types.ts'

const op = (o: Partial<TdOp> & Pick<TdOp, 'path' | 'name' | 'family'>): TdOp => ({ type: 'x', x: 0, y: 0, inputs: [], refs: [], pars: [], ...o })
const par = (name: string, value: number) => ({ name, label: name, value, mode: 'constant' as const })
const td: TdStructure = { v: 1, root: '/cw_probe', ops: [op({ path: '/cw_probe/motion', name: 'motion', family: 'CHOP', chans: ['motion'], pars: [par('const0value', 1)] }), op({ path: '/cw_probe/spin', name: 'spin', family: 'CHOP', chans: ['motion'], inputs: ['/cw_probe/motion'] })] }
const max: TdStructure = { v: 1, root: '/max', ops: [op({ path: '/max/rule_in', name: 'flonum', family: 'BOX', pars: [par('value', 0)] }), op({ path: '/max/o16', name: 'scale', family: 'BOX', inputs: ['/max/rule_in'] }), op({ path: '/max/freq', name: 'flonum', family: 'BOX', inputs: ['/max/o16'], pars: [par('value', 220)] }), op({ path: '/max/gate', name: 'toggle', family: 'BOX', pars: [par('value', 0)] })] }
const blender: TdStructure = { v: 1, root: '/CW_Probe', ops: [op({ path: '/CW_Probe', name: 'CW_Probe', family: 'OBJ', pars: [par('rotation_euler_z', 0)] })] }
const S = { td, max, blender, ableton: null }
const B = { tdIn: { program: 'td', path: '/cw_probe/spin', chan: 'motion' }, tdOut: { program: 'td-par', path: '/cw_probe/motion', par: 'const0value', label: 'motion' }, maxIn: { program: 'max', path: '/max/freq', par: 'value', label: 'freq' }, maxOut: { program: 'max', path: '/max/rule_in', par: 'value', label: 'rule_in' }, maxGate: { program: 'max', path: '/max/gate', par: 'value', label: 'gate' }, blOut: { program: 'blender', path: '/CW_Probe', par: 'rotation_euler_z', label: 'z' }, blIn: { program: 'blender', path: '/CW_Probe', par: 'rotation_euler_z', label: 'z' } } satisfies Record<string, ExternalBinding>

/** TD 받기 → (게이트 · Max gate 열림) → Max 보내기 · TD 받기 → 지연 → Blender 보내기 · Blender 받기 + Max 받기 → 합류 → TD 보내기 */
function chain() {
  const p = aiCanvasProject('다단'), store = createDocumentStore(p)
  const add = (n: ReturnType<typeof readNode>, x = 0, y = 0): Op => ({ type: 'node.add', args: { node: n, position: { x, y } } })
  let e = 0
  const wire = (a: string, ap: string, b: string, bp: string): Op => ({ type: 'edge.connect', args: { edge: { id: `edge-${++e}`, source: { nodeId: a, portId: ap }, target: { nodeId: b, portId: bp } } } })
  const ops: Op[] = [
    add(readNode('r-td', B.tdIn, 'spin', 0, 1)), add(readNode('r-gate', B.maxGate, 'gate', 0, 1)), add(readNode('r-max', B.maxIn, 'freq', 0, 1)), add(readNode('r-bl', B.blIn, 'z', 0, 1)),
    add(gateNode('g1')), add(delayNode('d1', msToTicks(500))), add(exprNode('law', 'x * 2')),
    add(writeNode('w-max', B.maxOut, 'rule_in')), add(writeNode('w-bl', B.blOut, 'z')), add(writeNode('w-td', B.tdOut, 'motion')),
    wire('r-td', 'value', 'g1', 'in'), wire('r-gate', 'value', 'g1', 'open'), wire('g1', 'out', 'w-max', 'in'),
    wire('r-td', 'value', 'd1', 'in'), wire('d1', 'out', 'law', 'in'), wire('law', 'out', 'w-bl', 'in'),
    wire('r-bl', 'value', 'w-td', 'in'), wire('r-max', 'value', 'w-td', 'in'),
  ]
  const r = store.dispatch({ id: 'c', label: '다단', origin: 'user', ops }); if (!r.ok) throw new Error(r.error.message)
  return { store, doc: () => store.getSnapshot().document }
}

describe('#119-C 그물 다단 연결 · 합류 · 게이트 · 지연', () => {
  it('작품은 그대로 저장·열림 · 게이트: 닫히면 쉼(0을 안 보냄)·열리면 통과 · 소리 쪽은 닫히면 0', () => {
    const { doc } = chain(), d = doc()
    expect(validateProject(d)).toEqual([])
    const back = parseProject(serializeProject(d)); expect(back.ok && serializeProject(back.document)).toBe(serializeProject(d))
    const h = new ReadHistory()
    for (let t = 0; t <= 1; t += 0.1) { h.push('r-td', t, 0.3); h.push('r-gate', t, 0); h.push('r-bl', t, 0.2); h.push('r-max', t, 0.7) }
    let pl = meshPlan(d, (id, at) => h.at(id, at), 1)
    expect(pl.sends.find((s) => s.nodeId === 'w-max')).toBeUndefined()
    expect(pl.rests.get('w-max')).toMatchObject({ closed: true })
    expect(pl.rests.get('w-max')!.why).toMatch(/닫힘/)
    expect(pl.gates.get('g1')).toBe(false)
    h.push('r-gate', 1.1, 1)
    pl = meshPlan(d, (id, at) => h.at(id, at), 1.1)
    expect(pl.sends.find((s) => s.nodeId === 'w-max')).toMatchObject({ value: 0.3, from: ['r-td', 'r-gate'] })
    // 소리 조절 계산(controlAt)에서 닫힌 게이트 = 0
    expect(controlAt(d, 'w-max', 'in', 0, undefined, new Map([['r-td', 0.3], ['r-gate', 0]]))).toBe(0)
    expect(controlAt(d, 'w-max', 'in', 0, undefined, new Map([['r-td', 0.3], ['r-gate', 1]]))).toBeCloseTo(0.3)
  })
  it('지연: 받은 값의 시각 기록에서 그만큼 앞(500 ms) · 기록이 덜 찼으면 쉼(지연 채우는 중) · 지연 길이 바꾸기 = 실행 취소 한 칸', () => {
    const { doc, store } = chain()
    const h = new ReadHistory()
    h.push('r-td', 0, 0.1); h.push('r-td', 0.3, 0.2)
    let pl = meshPlan(doc(), (id, at) => h.at(id, at), 0.3)
    expect(pl.rests.get('w-bl')!.why).toMatch(/지연 채우는 중/)
    for (let t = 0.4; t <= 1.2001; t += 0.1) h.push('r-td', t, t)
    pl = meshPlan(doc(), (id, at) => h.at(id, at), 1.2)
    const w = pl.sends.find((s) => s.nodeId === 'w-bl')!
    expect(w.value).toBeCloseTo(2 * 0.7, 5) // 15틱 = 500 ms 앞(0.7초)의 값 × 2
    const ops = setDelayOps(doc(), 'd1', 30)!
    expect(store.dispatch({ id: 'd', label: '지연 1초', origin: 'user', ops }).ok).toBe(true)
    expect(doc().composition.nodes.d1!.delay!.amount).toBe(30)
    expect(meshPlan(doc(), (id, at) => h.at(id, at), 1.2).sends.find((s) => s.nodeId === 'w-bl')!.value).toBeCloseTo(2 * 0.1, 5) // 1초 앞(0.2초) = 0초에 받은 0.1
    store.undo(); expect(doc().composition.nodes.d1!.delay!.amount).toBe(15)
    expect(doc().composition.edgeOrder.length).toBe(8) // 선은 그대로
  })
  it('합류: 더하기(하나라도 없으면 쉼) · 가장 큰 값 · 우선순위(없는 연결 건너뜀) — 정책 바꾸기는 실행 취소 한 칸', () => {
    const { doc, store } = chain()
    const h = new ReadHistory()
    h.push('r-bl', 1, 0.2); h.push('r-max', 1, 0.7)
    const at = () => meshPlan(doc(), (id, a) => h.at(id, a), 1).sends.find((s) => s.nodeId === 'w-td')
    expect(at()!.value).toBeCloseTo(0.9)
    store.dispatch({ id: 'm', label: '큰 값', origin: 'user', ops: setMergeOps(doc(), 'w-td', 'in', 'control-max')! })
    expect(at()!.value).toBeCloseTo(0.7)
    store.dispatch({ id: 'p', label: '우선', origin: 'user', ops: setMergeOps(doc(), 'w-td', 'in', 'control-priority')! })
    expect(at()).toMatchObject({ value: 0.2, from: ['r-bl'] }) // 먼저 이은 Blender
    const h2 = new ReadHistory(); h2.push('r-max', 1, 0.7) // Blender 값이 안 옴 → 다음 연결(Max)
    expect(meshPlan(doc(), (id, a) => h2.at(id, a), 1).sends.find((s) => s.nodeId === 'w-td')).toMatchObject({ value: 0.7, from: ['r-max'] })
    store.dispatch({ id: 's', label: '더하기', origin: 'user', ops: setMergeOps(doc(), 'w-td', 'in', 'control-sum')! })
    expect(meshPlan(doc(), (id, a) => h2.at(id, a), 1).rests.get('w-td')!.why).toMatch(/값이 안 옴/)
    expect(validateProject(doc())).toEqual([])
    store.undo(); store.undo(); store.undo()
    expect(doc().composition.nodes['w-td']!.ports[0]!.combine).toBe('control-sum')
  })
  it('단계: 받기가 보내기에 이어진 근거(같은 값 되읽기 · 구조 아래 · 모름)', () => {
    const { doc } = chain()
    const hops = meshHops(doc(), S)
    const via = (w: string) => hops.find((h) => h.write === w)!.reads.map((r) => `${r.read}:${r.via}`)
    expect(via('w-td')).toEqual(['r-td:structure']) // motion → spin(TD 구조)
    expect(via('w-max')).toEqual(['r-max:structure']) // rule_in → freq(Max 구조) · gate 상자는 rule_in 아래가 아님
    expect(via('w-bl')).toEqual(['r-bl:same-value'])
  })
  it('사건 ID가 TD → Max → TD로 이어짐 · 증거(보냄·적용·관찰·되읽기) · 앞이 막히면 뒤는 도달 못 함', () => {
    const { doc } = chain()
    const hops = meshHops(doc(), S), t = new ChainTracker()
    t.setHops(hops, 'g1')
    t.observe('r-td', 0.1, 0); t.observe('r-gate', 1, 0); t.observe('r-max', 0.1, 0); t.observe('r-bl', 0.1, 0)
    t.observe('r-td', 0.3, 100) // 입력(TD 스스로 · 사람)
    const e = t.events().at(-1)!
    expect(e.origin).toMatchObject({ kind: 'read', node: 'r-td' })
    const s1 = t.send('w-max', 'max', 0.3, 130, ['r-td', 'r-gate'])
    expect(s1.event).toBe(e.id); expect(s1.appMs).toBe(30)
    t.result(s1, 'applied', 140)
    t.observe('r-max', 0.5, 160) // Max가 계산한 freq가 바뀜 → 관찰
    expect(s1.state).toBe('seen'); expect(s1.seenBy).toMatchObject({ read: 'r-max', evidence: 'observed' })
    const s2 = t.send('w-td', 'td', 0.6, 190, ['r-max'])
    expect(s2.event).toBe(e.id) // 같은 사건이 다음 앱으로
    expect(t.spansOf(s1).map((x) => `${x.from}>${x.to}:${x.ms}:${x.grade}`)).toEqual(['input>send:30:measured', 'send>applied:10:measured', 'applied>shown:20:measured'])
    expect(t.hopStats('w-max')).toMatchObject({ n: 1, p50: 30 })
    // TD로는 안 이어짐(막힘) → 그 뒤(w-max via r-td, w-bl)는 도달 못 함
    t.result(s2, 'not-connected', 200)
    const rows = chainRows(t, e, hops)
    expect(rows.map((r) => `${r.hop.write}:${r.state}`)).toEqual(['w-max:seen', 'w-td:blocked', 'w-bl:unreached'])
    expect(rows[2]!.why).toMatch(/막힘/)
    // 같은 값 되읽기(Blender) · 시간 초과 = 못 봄
    const s3 = t.send('w-bl', 'blender', 0.42, 300, ['r-td'])
    t.observe('r-bl', 0.42, 350)
    expect(s3.seenBy?.evidence).toBe('readback')
    const s4 = t.send('w-bl', 'blender', 0.9, 400, ['r-td'])
    t.expire(400 + 3100)
    expect(s4.state).toBe('not-seen'); expect(s4.why).toMatch(/도달 못 했거나 값이 같음/)
    expect(t.ledger.duplicates).toBe(0)
  })
  it('연속값: 더 새 보낸 것이 관찰되면 앞의 것은 덮임(누락으로 세지 않음) · 사람이 같은 값 되읽기 자리를 바꾸면 새 입력', () => {
    const { doc } = chain()
    const t = new ChainTracker(); t.setHops(meshHops(doc(), S), 'g')
    t.observe('r-bl', 0, 0); t.observe('r-td', 0, 0)
    t.observe('r-td', 0.5, 10)
    const a = t.send('w-bl', 'blender', 0.1, 20, ['r-td']), b = t.send('w-bl', 'blender', 0.2, 30, ['r-td'])
    t.observe('r-bl', 0.2, 50)
    expect(b.state).toBe('seen'); expect(a.state).toBe('superseded')
    t.observe('r-bl', 0.77, 900) // 보낸 적 없는 값 = Blender에서 사람이 돌림
    expect(t.events().at(-1)!.origin).toMatchObject({ kind: 'read', node: 'r-bl' })
  })
  it('첫 그물(네 프로그램)도 단계로 보임: TD → Max → Blender → TD', () => {
    const p = aiCanvasProject('g'), store = createDocumentStore(p)
    store.dispatch({ id: 'x', label: 'x', origin: 'user', ops: meshOps(p, meshChoice({ td, max, blender, ableton: null }), 's').ops })
    const hops = meshHops(store.getSnapshot().document, S)
    expect(hops.map((h) => `${h.program}<${h.reads.map((r) => r.via).join(',')}`).sort()).toEqual(['blender<same-value', 'max<structure', 'td<structure'])
  })
})
