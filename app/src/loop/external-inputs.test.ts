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
