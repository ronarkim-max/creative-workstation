/**
 * 8차(사용자 결정 11-27 "코드로: 짧은 입력도 보장"): 지연 끼우기가 바뀐 값을 바뀐 시각과 함께 사건으로 적고 지연 뒤 같은 순서·간격으로 내보냄.
 * 등급: unit(그물 계산 meshPlan · 시각 기록 ReadHistory · 사건 장부 ChainTracker — 중계기 타이머는 시험이 흉내). e2e는 e2e/i119-delay.spec.ts.
 */
import { describe, expect, it } from 'vitest'
import { meshPlan, readNode, writeNode } from './mesh.ts'
import { ReadHistory } from './mesh-eval.ts'
import { ChainTracker } from './mesh-chain.ts'
import { delayNode, msToTicks } from './mesh-gate.ts'
import { DelayQueue, changed, delayPaths } from './mesh-delay.ts'
import { aiCanvasProject, exprNode } from './templates.ts'
import { createDocumentStore } from '../model/history.ts'
import type { Op } from '../model/commands.ts'
import type { ExternalBinding } from '../model/types.ts'

const B = { a: { program: 'max', path: '/max/freq', par: 'value', label: 'freq' }, b: { program: 'max', path: '/max/x', par: 'value', label: 'x' }, w: { program: 'blender', path: '/CW_Probe', par: 'rotation_euler_z', label: 'z' }, w2: { program: 'blender', path: '/CW_Probe', par: 'location_x', label: 'x' } } satisfies Record<string, ExternalBinding>
/** r-a → 지연 d1(500 ms) → 법칙 ×2 → w · r-b → w2(지연 없음) · r-a → 지연 d2(200 ms) → 지연 d3(100 ms) → w2(합류 sum) */
function doc() {
  const store = createDocumentStore(aiCanvasProject('지연'))
  const add = (n: ReturnType<typeof readNode>): Op => ({ type: 'node.add', args: { node: n, position: { x: 0, y: 0 } } })
  let e = 0
  const wire = (a: string, b: string, bp = 'in', ap = a.startsWith('r-') ? 'value' : 'out'): Op => ({ type: 'edge.connect', args: { edge: { id: `edge-${++e}`, source: { nodeId: a, portId: ap }, target: { nodeId: b, portId: bp } } } })
  const ops: Op[] = [add(readNode('r-a', B.a, 'freq', 0, 1)), add(readNode('r-b', B.b, 'x', 0, 1)), add(delayNode('d1', msToTicks(500))), add(exprNode('law', 'x * 2')), add(writeNode('w', B.w, 'z')),
    add(writeNode('w2', B.w2, 'x')), add(delayNode('d2', msToTicks(200))), add(delayNode('d3', msToTicks(100))),
    wire('r-a', 'd1'), wire('d1', 'law'), wire('law', 'w'), wire('r-b', 'w2'), wire('r-a', 'd2'), wire('d2', 'd3'), wire('d3', 'w2')]
  const r = store.dispatch({ id: 'c', label: '지연', origin: 'user', ops }); if (!r.ok) throw new Error(r.error.message)
  return store.getSnapshot().document
}

describe('mesh-delay: 지연 길 · 사건 줄', () => {
  it('지연 길: 받기마다 보내기까지의 지연 합(> 0) · 지연을 거치는 보내기', () => {
    const p = delayPaths(doc())
    expect(p.lags.get('r-a')!.map((x) => Math.round(x * 1000))).toEqual([300, 500]) // d2+d3 · d1
    expect(p.lags.has('r-b')).toBe(false) // 지연 없는 길
    expect([...p.writes].sort()).toEqual(['w', 'w2'])
  })
  it('사건 줄: 시각 순서로 꺼냄 · 같은 시각은 하나 · 이미 계산한 시각 이하는 받지 않음(그물 시각은 앞으로만)', () => {
    const q = new DelayQueue()
    expect(q.add(1.5)).toBe(true); expect(q.add(1.2)).toBe(true); expect(q.add(1.5 + 1e-9)).toBe(false); expect(q.add(2)).toBe(true)
    expect(q.take(1.6)).toEqual([1.2, 1.5])
    expect(q.add(1.55)).toBe(false) // 1.6까지 계산함
    expect(q.next()).toBe(2); expect(q.take(3)).toEqual([2]); expect(q.size).toBe(0)
    expect(changed(undefined, 1)).toBe(true); expect(changed(NaN, 1)).toBe(true); expect(changed(1, 1)).toBe(false); expect(changed(1, 1.01)).toBe(true)
  })
  it('짧은 펄스(한 표본) + 바쁜 바퀴: 늦춰 읽는 표본만으로는 건너뜀(고치기 전 재현) · 사건 시각으로 계산하면 빠짐없이 같은 순서·간격', () => {
    const d = doc(), h = new ReadHistory(), lag = delayPaths(d).lags.get('r-a')!.at(-1)!
    // 바퀴: 0.1초마다 · 1.0에 펄스 0.9(한 표본) · 1.1에 되돌림 0.2 · 1.45~1.85 바쁨(바퀴 없음) — 지연 뒤 펄스 자리 1.5~1.6을 덮음
    const ticks = [...Array.from({ length: 15 }, (_, i) => +(i * 0.1).toFixed(3)), 1.85, 1.95, 2.05, 2.15]
    const val = (t: number) => (Math.abs(t - 1) < 1e-9 ? 0.9 : 0.2)
    const outOld: { t: number; v: number }[] = [], outNew: { t: number; v: number; at?: number }[] = []
    const q = new DelayQueue(), prev = new Map<string, number>()
    const emit = (out: { t: number; v: number; at?: number }[], t: number, evalAt: number) => { const s = meshPlan(d, (id, x) => h.at(id, x), evalAt).sends.find((x) => x.nodeId === 'w'); if (s && (!out.length || Math.abs(out.at(-1)!.v - s.value) > 1e-9)) out.push({ t, v: s.value, at: s.fromAt?.['r-a'] }) }
    for (const t of ticks) {
      h.push('r-a', t, val(t)); h.push('r-b', t, 0)
      if (changed(prev.get('r-a'), val(t))) q.add(t + lag)
      prev.set('r-a', val(t))
      emit(outOld, t, t) // 고치기 전: 바퀴 시각 − 지연의 표본만
      for (const at of q.take(t)) emit(outNew, t, at) // 고친 뒤: 그 사이 사건 시각마다 먼저(순서대로)
      emit(outNew, t, t)
    }
    expect(outOld.map((x) => x.v)).toEqual([0.4]) // 0.2×2 — 펄스(1.8)는 한 번도 안 나감: 재현
    expect(outNew.map((x) => x.v)).toEqual([0.4, 1.8, 0.4]) // 펄스 → 되돌림(같은 순서 · 빠짐없음)
    expect(outNew[1]!.at).toBeCloseTo(1.0, 9) // 그 값을 읽은 그물 시각 = 펄스가 바뀐 때(장부 원인)
    expect(outNew[2]!.at).toBeCloseTo(1.1, 9)
  })
  it('안 바쁠 때: 사건 시각(바뀐 때 + 지연)으로 계산 — 펄스·되돌림 간격(0.1초)이 그대로', () => {
    const d = doc(), h = new ReadHistory(), lag = 0.5
    for (let i = 0; i <= 20; i++) { const t = +(i * 0.1).toFixed(3); h.push('r-a', t, Math.abs(t - 1) < 1e-9 ? 0.9 : 0.2); h.push('r-b', t, 0) }
    const at = (x: number) => meshPlan(d, (id, y) => h.at(id, y), x).sends.find((s) => s.nodeId === 'w')!.value
    expect([at(1 + lag), at(1.1 + lag)]).toEqual([1.8, 0.4]) // 부동소수로 (1+0.5)−0.5가 1보다 조금 작아도 그 표본(ReadHistory 1e-9)
  })
  it('장부: 지연된 보내기는 그 값을 읽은 때의 원인을 이어받음(지금 원인 아님) — 앞은 늦게 바뀐 값의 사건에 붙였음', () => {
    const c = new ChainTracker()
    c.observe('r-a', 0.2, 0); c.observe('r-a', 0.9, 1000); c.observe('r-a', 0.2, 1100) // 사건 둘(펄스 1000 · 되돌림 1100)
    const [e1, e2] = c.events()
    const old = c.send('w', 'blender', 1.8, 1500, ['r-a'])
    expect(old.event).toBe(e2!.id) // 고치기 전 길(fromAt 없음): 펄스 값을 되돌림 사건에 붙임 · 앱 안 400 ms
    expect(old.appMs).toBe(400)
    const s = c.send('w', 'blender', 1.8, 1500, ['r-a'], { fromAt: { 'r-a': 1000 } })
    expect(s.event).toBe(e1!.id); expect(s.appMs).toBe(500)
    expect(c.send('w', 'blender', 0.4, 1600, ['r-a'], { fromAt: { 'r-a': 1100 } }).event).toBe(e2!.id)
    expect(c.causeAt('r-a', 999)).toBeUndefined() // 그때 원인 없음(처음 값은 변화 아님)
  })
})
