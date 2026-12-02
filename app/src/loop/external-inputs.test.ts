// FIX-TF-01(DEMO-05에서 찾음): TD 받기 노드(TD 되돌림 /cw/td · 그물 TD 받기) 값이 결과 바퀴의 바깥 입력 장부에 닿는가 — 예전엔 늘 undefined(→ 0)
import { describe, expect, it } from 'vitest'
import { externalValueFor } from './external-inputs.ts'
import { tdBackReadNode, tdChannelValues, tdBackKey } from './td-back.ts'
import { aiCanvasProject } from './templates.ts'

describe('externalValueFor · TD 받기', () => {
  const p = aiCanvasProject('t')
  const n = tdBackReadNode('node-touch', 'touch', 0, 2) // 이 값을 0으로 = 0 · 1로 = 2
  p.composition.nodes[n.id] = n; p.composition.nodeOrder.push(n.id)
  it('받은 값을 받기 노드의 범위로 옮겨 줌(그물과 같은 normalizedRead)', () => {
    tdChannelValues.set(tdBackKey('touch'), { value: 1.5, at: Date.now() })
    expect(externalValueFor(p, n.id)).toBeCloseTo(0.75, 9)
  })
  it('오래된 값·안 받은 값은 지어내지 않음(undefined → 결과 바퀴 0)', () => {
    tdChannelValues.set(tdBackKey('touch'), { value: 1.5, at: Date.now() - 10_000 })
    expect(externalValueFor(p, n.id)).toBeUndefined()
    tdChannelValues.delete(tdBackKey('touch'))
    expect(externalValueFor(p, n.id)).toBeUndefined()
  })
})

// RUE P1-io(Pd → 앱 안 시각): 그물 Pd 받기 노드([s cw_out_…]) 값이 결과 바퀴 장부에 닿는가 — 예전엔 늘 undefined(→ 0)
describe('externalValueFor · Pd 받기', async () => {
  const { readNode } = await import('./mesh.ts')
  const { pdOut } = await import('./pd-out.ts')
  const { pdSourcePath } = await import('../model/links.ts')
  const p = aiCanvasProject('t')
  p.music = { ...(p.music ?? { v: 1, bpm: 120, seed: 1, bars: 1, tracks: [], ret: { chain: [], level: 1 }, master: { gain: -6 } }), tracks: [{ id: 'trk', name: 'Pd', pd: { patch: 'obj 10 10 r a;\nobj 10 40 s cw_out_x;\nconnect 0 0 1 0;' } }] } as never
  const n = readNode('node-pd-read', { program: 'pd', path: pdSourcePath('trk'), chan: 'cw_out_x' } as never, 'x', 0, 4) // 0 → 0 · 4 → 1
  p.composition.nodes[n.id] = n; p.composition.nodeOrder.push(n.id)
  it('처리기 보고 trackOut의 값을 받기 노드 범위로(그물과 같은 normalizedRead)', () => {
    pdOut.receive({ trk: { cw_out_x: 3 } })
    expect(externalValueFor(p, n.id)).toBeCloseTo(0.75, 9)
  })
  it('재생이 멈춰 값이 지워지면 · 그 [s]가 패치에 없으면 지어내지 않음(undefined → 결과 바퀴 0)', () => {
    pdOut.clear()
    expect(externalValueFor(p, n.id)).toBeUndefined()
    pdOut.receive({ trk: { cw_out_x: 3 } })
    const q = { ...p, music: { ...p.music!, tracks: [{ ...p.music!.tracks[0]!, pd: { patch: 'obj 10 10 r a;' } }] } }
    expect(externalValueFor(q as never, n.id)).toBeUndefined()
    pdOut.clear()
  })
})

// RUE P1-io 검토 D3: 큰 패치(64000자 가까이)에서도 결과 바퀴 한 번 부르기가 패치 글을 다시 훑지 않음 — 글이 바뀔 때만 · 값이 없으면 글을 안 봄
describe('externalValueFor · Pd 받기 비용(큰 패치)', async () => {
  const { readNode } = await import('./mesh.ts')
  const { pdOut, pdSourceState } = await import('./pd-out.ts')
  const { pdSourcePath } = await import('../model/links.ts')
  let patch = ''; let i = 0
  while (patch.length < 63000) patch += `obj ${i} 10 osc~ ${i++};\n`
  patch += 'obj 0 0 s cw_out_x;\n'
  const p = aiCanvasProject('t')
  p.music = { v: 1, bpm: 120, seed: 1, bars: 1, tracks: [{ id: 'big', name: 'Pd', pd: { patch } }], ret: { chain: [], level: 1 }, master: { gain: -6 } } as never
  const n = readNode('node-pd-big', { program: 'pd', path: pdSourcePath('big'), chan: 'cw_out_x' } as never, 'x', 0, 1)
  p.composition.nodes[n.id] = n; p.composition.nodeOrder.push(n.id)
  const per = (f: () => unknown, N = 400) => { for (let k = 0; k < 20; k++) f(); const t0 = performance.now(); for (let k = 0; k < N; k++) f(); return (performance.now() - t0) / N }
  it('글이 그대로면 부르기당 0.05 ms 안(전에는 1.45 ms — 매번 훑음) · 값은 그대로 맞음', () => {
    pdOut.receive({ big: { cw_out_x: 0.5 } })
    expect(externalValueFor(p, n.id)).toBe(0.5)
    const scan = per(() => pdSourceState(p, pdSourcePath('big'), 'cw_out_x'), 40), cached = per(() => externalValueFor(p, n.id))
    console.log('PD_READ_COST ms', { scan: +scan.toFixed(4), cached: +cached.toFixed(4) })
    expect(cached).toBeLessThan(0.05)
    expect(cached * 10).toBeLessThan(scan) // 같은 기계에서 훑기보다 열 배 넘게 쌈(기계 속도와 무관한 비교)
  })
  it('글이 바뀌면 다시 셈([s]를 지우면 undefined) · 값이 없으면 글을 안 봐도 undefined', () => {
    const q = { ...p, music: { ...p.music!, tracks: [{ ...p.music!.tracks[0]!, pd: { patch: patch.replace('s cw_out_x', 's cw_out_y') } }] } }
    expect(externalValueFor(q as never, n.id)).toBeUndefined()
    expect(externalValueFor(p, n.id)).toBe(0.5)
    pdOut.clear()
    expect(per(() => externalValueFor(p, n.id))).toBeLessThan(0.05)
    expect(externalValueFor(p, n.id)).toBeUndefined()
  })
})
