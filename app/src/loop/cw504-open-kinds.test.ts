// CW-504: "어떤 새 종류의 생성 규칙도 사전에 닫힌 메뉴 때문에 잘리지 않는다" — 프로그램이 모르는 종류(kind)·분야(domain)·단위의 노드도
// 뜯은 규칙과 Closure에 그대로 남고(잘린 입력·나가던 연결·실제 값), 모르는 것은 "선언 없음"으로 드러난다(아는 척하지 않음). 등급 unit.
import { describe, expect, it } from 'vitest'
import type { GraphNode, Project } from '../model/types.ts'
import { extractRule } from './object.ts'
import { simExampleProject, SIM_NODE_TEMPLATE_ID as SIM } from './particles.ts'
import { closureOf } from './closure.ts'

const UNKNOWN = 'kind-nobody-has-seen-2099'
function withUnknown(): Project {
  const p = structuredClone(simExampleProject())
  const base = p.composition.nodes['node-mapper']!
  // 모르는 종류: 포트 분야·단위도 처음 보는 것 · effect 선언 없음 · 파라미터에 처음 보는 열쇠
  const node = { ...structuredClone(base), id: 'n-new', kind: UNKNOWN, label: '처음 보는 규칙',
    ports: [{ id: 'in', label: '들어옴', direction: 'in', domain: 'domain-x', unit: 'furlong' }, { id: 'out', label: '나감', direction: 'out', domain: 'domain-x', unit: 'furlong' }],
    params: { ...(base as unknown as { params?: Record<string, unknown> }).params, strangeKnob: 0.123 } } as unknown as GraphNode
  delete (node as { effects?: unknown }).effects
  p.composition.nodes[node.id] = node; p.composition.nodeOrder.push(node.id)
  const e1 = { id: 'e-new-in', source: { nodeId: 'node-sensor-noise', portId: p.composition.nodes['node-sensor-noise']!.ports.find((x) => x.direction === 'out')!.id }, target: { nodeId: 'n-new', portId: 'in' } }
  const e2 = { id: 'e-new-out', source: { nodeId: 'n-new', portId: 'out' }, target: { nodeId: SIM, portId: 'force' } }
  for (const e of [e1, e2]) { (p.composition.edges as Record<string, unknown>)[e.id] = e; p.composition.edgeOrder.push(e.id) }
  return p
}

describe('CW-504 모르는 종류의 규칙도 잘리지 않는다', () => {
  it('뜯은 규칙 JSON에 종류·포트·처음 보는 파라미터가 그대로 들어감(목록에 없다고 빠지지 않음)', () => {
    const p = withUnknown(), json = extractRule(p, ['n-new'])
    expect(json).toContain(UNKNOWN); expect(json).toContain('strangeKnob'); expect(json).toContain('0.123'); expect(json).toContain('furlong')
  })
  it('Closure: 잘린 입력·나가던 연결을 그래프에서 계산 · 모르는 분야·단위는 그대로 적음 · 보증은 undeclared(숨기지 않음)', () => {
    const p = withUnknown(), ids = ['n-new'], c = closureOf(p, ids, extractRule(p, ids), 1)
    expect(c.nodes).toEqual(['n-new'])
    expect(c.sockets).toEqual([expect.objectContaining({ nodeId: 'n-new', portId: 'in', domain: 'domain-x', unit: 'furlong' })])
    expect(c.outlets).toEqual([expect.objectContaining({ nodeId: 'n-new', portId: 'out', toPort: 'force' })])
    expect(c.replay.byNode['n-new']).toBe('undeclared'); expect(c.replay.grade).toBe('undeclared')
    expect(c.runnable).toBe('needs-inputs')
  })
  it('아는 노드와 함께 뜯어도 모르는 노드가 빠지지 않고, 전체 보증이 가장 약한 쪽(undeclared)으로 내려감', () => {
    const p = withUnknown(), ids = ['n-new', SIM], c = closureOf(p, ids, extractRule(p, ids), 1)
    expect(c.nodes).toEqual(expect.arrayContaining(['n-new', SIM])); expect(c.replay.grade).toBe('undeclared')
    expect(c.sockets.some((s) => s.nodeId === 'n-new' && s.portId === 'in')).toBe(true)
  })
})
