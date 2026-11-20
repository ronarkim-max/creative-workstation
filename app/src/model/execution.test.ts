import { describe, expect, it } from 'vitest'
import {
  analyzeExecution,
  combineControl,
  EXECUTION_LABEL,
  isCombinePolicyCompatible,
  mergeEvents,
  type BlockReason,
  type ExecutionReport,
  type TimedEvent,
} from './execution.ts'
import { createSeedProject } from './seed.ts'
import type {
  CombinePolicy,
  Composition,
  DelaySpec,
  GraphNode,
  InputPort,
  NodeKind,
  OutputPort,
  Port,
  PortDomain,
} from './types.ts'

type EdgeSpec = readonly [id: string, from: string, fromPort: string, to: string, toPort: string]

const inp = (id: string, domain: PortDomain = 'control'): InputPort => ({
  id,
  label: id,
  direction: 'in',
  domain,
  accepts: 'single',
})

function multiIn(id: string, domain: PortDomain, combine?: CombinePolicy): InputPort {
  const port: InputPort = { id, label: id, direction: 'in', domain, accepts: 'multi' }
  return combine === undefined ? port : { ...port, combine }
}

const out = (id: string, domain: PortDomain = 'control'): OutputPort => ({ id, label: id, direction: 'out', domain })

function mk(
  id: string,
  kind: NodeKind,
  ports: Port[],
  extra: Partial<Pick<GraphNode, 'label' | 'feedthrough' | 'delay'>> = {},
): GraphNode {
  return { id, kind, label: id, mock: true, ports, params: [], ...extra }
}

/** control 1입력/1출력, 입력이 같은 시각 출력에 영향을 준다고 선언한 처리 노드 */
const pass = (id: string): GraphNode => mk(id, 'mapper', [inp('in'), out('out')], { feedthrough: [['in', 'out']] })
const source = (id: string, domain: PortDomain = 'control'): GraphNode =>
  mk(id, 'source', [out('out', domain)], { feedthrough: [] })
const sink = (id: string, ports: Port[] = [inp('in')]): GraphNode => mk(id, 'output', ports, { feedthrough: [] })
const ticks = (amount: number): DelaySpec => ({ amount, unit: 'control-ticks' })

function delayNode(
  id: string,
  spec?: DelaySpec,
  ports: Port[] = [inp('in'), out('out')],
  feedthrough: [string, string][] = [],
): GraphNode {
  const node = mk(id, 'delay', ports, { feedthrough })
  return spec === undefined ? node : { ...node, delay: spec }
}

function compose(nodes: GraphNode[], edges: readonly EdgeSpec[]): Composition {
  return {
    nodes: Object.fromEntries(nodes.map((n) => [n.id, n])),
    nodeOrder: nodes.map((n) => n.id),
    edges: Object.fromEntries(
      edges.map(([id, from, fromPort, to, toPort]) => [
        id,
        { id, source: { nodeId: from, portId: fromPort }, target: { nodeId: to, portId: toPort } },
      ]),
    ),
    edgeOrder: edges.map(([id]) => id),
  }
}

function report(c: Composition): ExecutionReport {
  const r = analyzeExecution(c)
  if (!r.ok) throw new Error(`예상치 못한 구조 오류: ${r.structureIssues.map((i) => i.code).join(', ')}`)
  expect(r.edges.filter((e) => (e.status === 'blocked') !== (e.reasons.length > 0))).toEqual([])
  return r
}

const byEdge = (r: ExecutionReport): Record<string, BlockReason[]> =>
  Object.fromEntries(r.edges.map((e) => [e.edgeId, e.reasons]))
const reasons = (c: Composition): Record<string, BlockReason[]> => byEdge(report(c))

function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null) {
    for (const child of Object.values(value)) deepFreeze(child)
    Object.freeze(value)
  }
  return value
}

/** ARCH §3.1 반례: A→B→A(즉시) + A→Delay→A. 노드 단위 SCC {A, B, D}에 Delay가 있어도 A↔B는 0-지연 루프다. */
function mixedBypass(): Composition {
  return compose(
    [
      mk('A', 'mapper', [inp('in'), inp('fb'), out('out')], {
        feedthrough: [
          ['in', 'out'],
          ['fb', 'out'],
        ],
      }),
      pass('B'),
      delayNode('D', ticks(1)),
      sink('R'),
    ],
    [
      ['a-b', 'A', 'out', 'B', 'in'],
      ['b-a', 'B', 'out', 'A', 'in'],
      ['a-d', 'A', 'out', 'D', 'in'],
      ['d-a', 'D', 'out', 'A', 'fb'],
      ['a-r', 'A', 'out', 'R', 'in'],
    ],
  )
}

/** pass 노드 A와 노드 d 사이의 2-엣지 루프 */
const loopThrough = (d: GraphNode): Composition =>
  compose(
    [pass('A'), d],
    [
      ['a-d', 'A', 'out', d.id, 'in'],
      ['d-a', d.id, 'out', 'A', 'in'],
    ],
  )

const fanIn = (domain: PortDomain, combine: CombinePolicy | undefined, count: number): Composition =>
  compose(
    [...Array.from({ length: count }, (_, i) => source(`S${i}`, domain)), sink('R', [multiIn('in', domain, combine)])],
    Array.from({ length: count }, (_, i): EdgeSpec => [`e${i}`, `S${i}`, 'out', 'R', 'in']),
  )

function seedWithMapperFeedback(): Composition {
  const c = createSeedProject().composition
  delete c.edges['edge-sensor-mapper']
  c.edgeOrder = c.edgeOrder.filter((id) => id !== 'edge-sensor-mapper')
  c.edges['edge-feedback'] = {
    id: 'edge-feedback',
    source: { nodeId: 'node-mapper', portId: 'out' },
    target: { nodeId: 'node-mapper', portId: 'in' },
  }
  c.edgeOrder.push('edge-feedback')
  return c
}

describe('analyzeExecution: 0-지연 순환 (포트 단위 즉시 의존 그래프)', () => {
  it('seed 작품은 모든 엣지가 executable이고 구조 판정 라벨을 붙인다(MOCK-REMOVE-01: Mock 글자 없음)', () => {
    const c = createSeedProject().composition
    const r = report(c)
    expect(EXECUTION_LABEL).toBe('구조 판정')
    expect(r.label).toBe(EXECUTION_LABEL)
    expect(r.executable).toBe(true)
    expect(r.edges).toEqual(c.edgeOrder.map((edgeId) => ({ edgeId, status: 'executable', reasons: [] })))
    expect(r.info).toEqual([])
  })

  it('반례 A→B→A + A→Delay→A: A↔B만 blocked, Delay 경로와 출력은 executable', () => {
    const r = report(mixedBypass())
    expect(byEdge(r)).toEqual({
      'a-b': ['zero-delay-cycle'],
      'b-a': ['zero-delay-cycle'],
      'a-d': [],
      'd-a': [],
      'a-r': [],
    })
    expect(r.executable).toBe(false)
  })

  it('자기 루프(seed Mapper 피드백)만 blocked, 나머지 seed 엣지는 executable', () => {
    const r = report(seedWithMapperFeedback())
    expect(byEdge(r)).toEqual({
      'edge-mapper-audio': [],
      'edge-mapper-particle': [],
      'edge-audio-result': [],
      'edge-particle-result': [],
      'edge-feedback': ['zero-delay-cycle'],
    })
    expect(r.info.map((i) => i.nodeId)).toEqual(['node-sensor-noise'])
  })

  it('3노드 순환은 고리 엣지만 blocked, 순환 밖으로 나가는 엣지는 executable', () => {
    const c = compose(
      [pass('A'), pass('B'), pass('C'), sink('R')],
      [
        ['a-b', 'A', 'out', 'B', 'in'],
        ['b-c', 'B', 'out', 'C', 'in'],
        ['c-a', 'C', 'out', 'A', 'in'],
        ['c-r', 'C', 'out', 'R', 'in'],
      ],
    )
    expect(reasons(c)).toEqual({
      'a-b': ['zero-delay-cycle'],
      'b-c': ['zero-delay-cycle'],
      'c-a': ['zero-delay-cycle'],
      'c-r': [],
    })
  })

  it('유효한 Delay를 거치는 순환과 Delay만으로 된 순환은 executable', () => {
    expect(reasons(loopThrough(delayNode('D', ticks(1))))).toEqual({ 'a-d': [], 'd-a': [] })
    const delaysOnly = compose(
      [delayNode('D1', ticks(1)), delayNode('D2', ticks(3))],
      [
        ['d1-d2', 'D1', 'out', 'D2', 'in'],
        ['d2-d1', 'D2', 'out', 'D1', 'in'],
      ],
    )
    expect(reasons(delaysOnly)).toEqual({ 'd1-d2': [], 'd2-d1': [] })
  })

  it('feedthrough 미선언 노드는 모든 입력→모든 출력으로 보수적 간주, 선언이 있으면 포트 단위로 정확히 판정', () => {
    const x = (extra: Partial<Pick<GraphNode, 'feedthrough'>>): Composition =>
      compose([mk('X', 'mapper', [inp('a'), inp('b'), out('p'), out('q')], extra)], [['q-a', 'X', 'q', 'X', 'a']])
    expect(reasons(x({}))).toEqual({ 'q-a': ['zero-delay-cycle'] })
    expect(
      reasons(
        x({
          feedthrough: [
            ['a', 'p'],
            ['b', 'q'],
          ],
        }),
      ),
    ).toEqual({ 'q-a': [] })
  })

  it('상태처럼 보이는 이름과 delay 메타데이터가 있어도 kind가 delay가 아니면 보수적으로 차단한다', () => {
    const history = mk('H', 'mapper', [inp('in'), out('out')], { label: 'History (stateful)', delay: ticks(1) })
    expect(reasons(loopThrough(history))).toEqual({ 'a-d': ['zero-delay-cycle'], 'd-a': ['zero-delay-cycle'] })
  })
})

describe('Delay 시간 경계 검증', () => {
  const cases: [string, GraphNode, BlockReason][] = [
    ['지연량 0', delayNode('D', ticks(0)), 'invalid-delay'],
    ['음수 지연량', delayNode('D', ticks(-1)), 'invalid-delay'],
    ['NaN 지연량', delayNode('D', ticks(Number.NaN)), 'invalid-delay'],
    ['Infinity 지연량', delayNode('D', ticks(Number.POSITIVE_INFINITY)), 'invalid-delay'],
    ['정수가 아닌 지연량', delayNode('D', ticks(1.5)), 'invalid-delay'],
    ['delay 메타데이터 없음', delayNode('D'), 'invalid-delay'],
    ['control 포트에 samples 단위', delayNode('D', { amount: 1, unit: 'samples' }), 'delay-unit-mismatch'],
    ['즉시 통과를 선언한 모순된 Delay', delayNode('D', ticks(1), undefined, [['in', 'out']]), 'invalid-delay'],
  ]
  for (const [name, d, reason] of cases) {
    it(`${name}: 경계로 인정하지 않고 즉시 의존을 유지해 incident 엣지를 막는다`, () => {
      expect(reasons(loopThrough(d))).toEqual({
        'a-d': ['zero-delay-cycle', reason],
        'd-a': ['zero-delay-cycle', reason],
      })
    })
  }

  it('입력·출력 도메인이 다른 Delay는 delay-unit-mismatch, 경계가 되지 못한다', () => {
    const c = compose(
      [
        mk('A', 'mapper', [inp('in'), inp('fb', 'audio'), out('out')], {
          feedthrough: [
            ['in', 'out'],
            ['fb', 'out'],
          ],
        }),
        delayNode('D', ticks(1), [inp('in'), out('out', 'audio')]),
      ],
      [
        ['a-d', 'A', 'out', 'D', 'in'],
        ['d-a', 'D', 'out', 'A', 'fb'],
      ],
    )
    expect(reasons(c)).toEqual({
      'a-d': ['zero-delay-cycle', 'delay-unit-mismatch'],
      'd-a': ['zero-delay-cycle', 'delay-unit-mismatch'],
    })
  })

  it('순환 밖의 무효한 Delay도 incident 엣지를 막는다', () => {
    const c = compose(
      [source('S'), delayNode('D', ticks(0)), sink('R')],
      [
        ['s-d', 'S', 'out', 'D', 'in'],
        ['d-r', 'D', 'out', 'R', 'in'],
      ],
    )
    expect(reasons(c)).toEqual({ 's-d': ['invalid-delay'], 'd-r': ['invalid-delay'] })
  })
})

describe('도메인과 다중 입력 결합 정책', () => {
  it('서로 다른 도메인 직결은 domain-mismatch로 막고 자동 변환하지 않는다', () => {
    const c = compose(
      [source('S', 'control'), source('E', 'event'), sink('R', [inp('a', 'audio'), inp('c', 'control')])],
      [
        ['s-r', 'S', 'out', 'R', 'a'],
        ['e-r', 'E', 'out', 'R', 'c'],
      ],
    )
    const before = structuredClone(c)
    expect(reasons(c)).toEqual({ 's-r': ['domain-mismatch'], 'e-r': ['domain-mismatch'] })
    expect(c).toEqual(before)
  })

  const cases: [string, PortDomain, CombinePolicy | undefined, number, BlockReason[]][] = [
    ['control 2개, 정책 없음', 'control', undefined, 2, ['combine-policy-required']],
    ['control 3개 + control-sum', 'control', 'control-sum', 3, []],
    ['event 2개 + event-merge', 'event', 'event-merge', 2, []],
    ['control에 event-merge', 'control', 'event-merge', 2, ['combine-policy-incompatible']],
    ['event에 control-sum', 'event', 'control-sum', 2, ['combine-policy-incompatible']],
    ['audio 2개, 정책 없음', 'audio', undefined, 2, ['combine-policy-required']],
    ['audio에 control-sum (오디오 결합 미정의)', 'audio', 'control-sum', 2, ['combine-policy-incompatible']],
    ['audio 3개 + audio-sum', 'audio', 'audio-sum', 3, []],
    ['control에 audio-sum', 'control', 'audio-sum', 2, ['combine-policy-incompatible']],
    ['image에 event-merge (영상 합성 미정의)', 'image', 'event-merge', 2, ['combine-policy-incompatible']],
    ['multi 입력에 엣지 1개는 정책 없이 통과', 'audio', undefined, 1, []],
  ]
  for (const [name, domain, combine, count, expected] of cases) {
    it(name, () => {
      const expectedByEdge = Object.fromEntries(Array.from({ length: count }, (_, i) => [`e${i}`, expected]))
      expect(reasons(fanIn(domain, combine, count))).toEqual(expectedByEdge)
    })
  }

  it('정책-도메인 호환표: audio·image는 어떤 정책도 허용하지 않는다', () => {
    expect(isCombinePolicyCompatible('control-sum', 'control')).toBe(true)
    expect(isCombinePolicyCompatible('event-merge', 'event')).toBe(true)
    for (const domain of ['audio', 'image'] as const) {
      expect(isCombinePolicyCompatible('control-sum', domain)).toBe(false)
      expect(isCombinePolicyCompatible('event-merge', domain)).toBe(false)
    }
  })
})

describe('결합 helper: combineControl / mergeEvents', () => {
  const ev = (timestamp: number, value: string): TimedEvent<string> => ({ timestamp, value })

  function merged(streams: TimedEvent<string>[][], policy?: CombinePolicy): string[] {
    const r = mergeEvents(streams, policy)
    if (!r.ok) throw new Error(r.code)
    return r.value.map((e) => e.value)
  }

  it('control-sum은 입력 순서대로 합산하고, 입력 1개는 정책 없이 그대로 통과한다', () => {
    expect(combineControl([0.25, 0.5, -0.25], 'control-sum')).toEqual({ ok: true, value: 0.5 })
    expect(combineControl([0.3])).toEqual({ ok: true, value: 0.3 })
  })

  it('control: 정책 없음·잘못된 도메인 정책·빈 입력을 거부한다', () => {
    expect(combineControl([1, 2])).toMatchObject({ ok: false, code: 'combine-policy-required' })
    expect(combineControl([1, 2], 'event-merge')).toMatchObject({ ok: false, code: 'combine-policy-incompatible' })
    expect(combineControl([], 'control-sum')).toMatchObject({ ok: false, code: 'no-input' })
  })

  it('control: NaN·Infinity·유한하지 않은 합을 clamp 없이 거부한다', () => {
    const bad: number[][] = [
      [1, Number.NaN],
      [Number.POSITIVE_INFINITY, 1],
      [Number.MAX_VALUE, Number.MAX_VALUE],
    ]
    for (const values of bad) {
      expect(combineControl(values, 'control-sum')).toMatchObject({ ok: false, code: 'invalid-number' })
    }
    expect(combineControl([Number.NaN])).toMatchObject({ ok: false, code: 'invalid-number' })
  })

  it('event-merge는 timestamp 안정 정렬: 같은 시각은 입력(엣지) 순서와 입력 내부 순서를 유지한다', () => {
    const s0 = [ev(1, 'a'), ev(2, 'b'), ev(2, 'c')]
    const s1 = [ev(0, 'x'), ev(2, 'y')]
    const s2 = [ev(2, 'z'), ev(0.5, 'w')]
    const before = structuredClone([s0, s1, s2])
    expect(merged([s0, s1, s2], 'event-merge')).toEqual(['x', 'w', 'a', 'b', 'c', 'y', 'z'])
    expect(merged([s2, s1, s0], 'event-merge')).toEqual(['x', 'w', 'a', 'z', 'y', 'b', 'c'])
    expect([s0, s1, s2]).toEqual(before)
  })

  it('event: 입력 1개는 정책 없이 순서 그대로 통과한다', () => {
    expect(merged([[ev(3, 'late'), ev(1, 'early')]])).toEqual(['late', 'early'])
  })

  it('event: 유한하지 않은 timestamp와 정책 누락·불일치를 거부한다', () => {
    for (const bad of [Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(mergeEvents([[ev(1, 'a')], [ev(bad, 'b')]], 'event-merge')).toMatchObject({
        ok: false,
        code: 'invalid-timestamp',
      })
      expect(mergeEvents([[ev(bad, 'a')]])).toMatchObject({ ok: false, code: 'invalid-timestamp' })
    }
    expect(mergeEvents([[ev(1, 'a')], [ev(2, 'b')]])).toMatchObject({ ok: false, code: 'combine-policy-required' })
    expect(mergeEvents([[ev(1, 'a')], [ev(2, 'b')]], 'control-sum')).toMatchObject({
      ok: false,
      code: 'combine-policy-incompatible',
    })
  })
})

describe('정보성 unreachable', () => {
  it('Result로 가는 경로가 끊긴 노드를 정보로만 보고하고 실행을 막지 않는다', () => {
    const c = createSeedProject().composition
    delete c.edges['edge-audio-result']
    c.edgeOrder = c.edgeOrder.filter((id) => id !== 'edge-audio-result')
    const r = report(c)
    expect(r.executable).toBe(true)
    expect(r.info.map((i) => [i.code, i.nodeId])).toEqual([['unreachable', 'node-audio-fm']])
  })

  it('output 노드가 없으면 모든 노드가 unreachable', () => {
    const r = report(compose([source('S'), pass('A')], [['s-a', 'S', 'out', 'A', 'in']]))
    expect(r.executable).toBe(true)
    expect(r.info.map((i) => i.nodeId)).toEqual(['S', 'A'])
  })
})

describe('순수성·구조 실패·식별자·규모', () => {
  it('문서를 변경하지 않으며(동결 객체 허용) 같은 입력에 같은 결과를 낸다', () => {
    for (const c of [createSeedProject().composition, mixedBypass(), fanIn('control', undefined, 2)]) {
      const before = structuredClone(c)
      const first = analyzeExecution(deepFreeze(c))
      expect(c).toEqual(before)
      expect(analyzeExecution(c)).toEqual(first)
    }
  })

  it('구조 검사 실패는 실행 분석 없이 validateStructure issue로 반환한다', () => {
    const c = createSeedProject().composition
    const e = c.edges['edge-sensor-mapper']
    if (!e) throw new Error('no edge')
    e.target.nodeId = 'node-ghost'
    const r = analyzeExecution(c)
    expect(r.label).toBe(EXECUTION_LABEL)
    if (r.ok) throw new Error('구조 실패여야 함')
    expect(r.structureIssues.map((i) => i.code)).toContain('unknown-node')
    expect(r).not.toHaveProperty('edges')
  })

  it('구분자를 포함한 노드/포트 ID도 정점이 섞이지 않는다', () => {
    for (const sep of ['.', ':', '/', '|', '#', ' ', '\u0000']) {
      const inner = `b${sep}c`
      const other = `a${sep}b`
      const nodes = [
        mk('a', 'mapper', [inp(inner), out('out')], { feedthrough: [[inner, 'out']] }),
        mk(other, 'mapper', [inp('in'), out('c')], { feedthrough: [['in', 'c']] }),
      ]
      // 단순 문자열 결합이면 (a, b?c)와 (a?b, c)가 같은 정점이 되어 거짓 순환이 생긴다.
      expect(reasons(compose(nodes, [['e1', 'a', 'out', other, 'in']]))).toEqual({ e1: [] })
      const loop: EdgeSpec[] = [
        ['e1', 'a', 'out', other, 'in'],
        ['e2', other, 'c', 'a', inner],
      ]
      expect(reasons(compose(nodes, loop))).toEqual({ e1: ['zero-delay-cycle'], e2: ['zero-delay-cycle'] })
    }
  })

  it('2만 노드 체인과 그 순환을 재귀 없이(스택 넘침 없이) 분석한다', () => {
    const N = 20_000
    const chain = (closeLoop: boolean, delayAt = -1): Composition => {
      const nodes = Array.from({ length: N }, (_, i) => (i === delayAt ? delayNode(`n${i}`, ticks(1)) : pass(`n${i}`)))
      const edges: EdgeSpec[] = []
      for (let i = 1; i < N; i++) edges.push([`e${i}`, `n${i - 1}`, 'out', `n${i}`, 'in'])
      if (closeLoop) edges.push(['back', `n${N - 1}`, 'out', 'n0', 'in'])
      return compose(nodes, edges)
    }
    const kinds = (c: Composition): Set<string> => new Set(report(c).edges.map((e) => e.reasons.join(',')))
    expect(kinds(chain(false))).toEqual(new Set(['']))
    expect(kinds(chain(true))).toEqual(new Set(['zero-delay-cycle']))
    expect(kinds(chain(true, N / 2))).toEqual(new Set(['']))
  }, 30_000)
})
