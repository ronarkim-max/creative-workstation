import type {
  Edge,
  GraphNode,
  InputPort,
  OutputPort,
  Param,
  PortDomain,
  Project,
} from './types.ts'

const input = (id: string, label: string, domain: PortDomain): InputPort => ({
  id,
  label,
  direction: 'in',
  domain,
  accepts: 'single',
})

/** 뜯은 움직임을 꽂는 자리(여러 개, 합). 3D 물체와 같은 모양(FRAG-01 꽂기 대상 확장: 입자·소리). */
const motionIn = (): InputPort => ({ id: 'motion', label: 'Motion', direction: 'in', domain: 'control', accepts: 'multi', combine: 'control-sum' })

const output = (id: string, label: string, domain: PortDomain): OutputPort => ({
  id,
  label,
  direction: 'out',
  domain,
})

const param = (id: string, label: string, base: number, min: number, max: number, unit?: string): Param =>
  unit === undefined ? { id, label, base, min, max } : { id, label, base, min, max, unit }

const edge = (id: string, nodeId: string, portId: string, toNode: string, toPort: string): Edge => ({
  id,
  source: { nodeId, portId },
  target: { nodeId: toNode, portId: toPort },
})

/**
 * 예제 작품: Sensor/Noise → Mapper → (Audio FM, Particle Motion) → Result.
 * 제어값 하나(Mapper.amount)가 두 매체를 바꾸는 구조(시험 예제 — 사용자 목록에 없음). MOCK-REMOVE-01: 모두 연결대로 실제 계산 —
 * Sensor/Noise = 정해진 잡음 식(장치 아님) · Mapper = 실제 조절 · Audio FM = Web Audio FM · Particle Motion = 앱이 그리는 궤도 입자(force 입력대로).
 * ID는 고정 리터럴이다(생성할 때마다 동일 → 안정 ID). 좌표는 composition이 아닌 layout에 있다.
 * 호출할 때마다 새 객체를 반환해 호출자 간 변경이 공유되지 않는다.
 */
export function createSeedProject(): Project {
  const nodeList: GraphNode[] = [
    {
      id: 'node-sensor-noise',
      kind: 'source',
      label: 'Sensor/Noise',
      mock: false,
      effects: ['reads-time'],
      ports: [output('out', 'Signal', 'control')],
      params: [param('rate', 'Rate', 0.5, 0, 1), param('seed', 'Seed', 7, 0, 999)],
      feedthrough: [],
    },
    {
      id: 'node-mapper',
      kind: 'mapper',
      label: 'Mapper',
      mock: false,
      effects: ['pure'],
      ports: [input('in', 'Signal', 'control'), output('out', 'Control', 'control')],
      params: [
        param('amount', 'Amount', 0.6, 0, 1),
        param('offset', 'Offset', 0, -1, 1),
        param('smoothing', 'Smoothing', 0.2, 0, 1),
      ],
      feedthrough: [['in', 'out']],
    },
    {
      id: 'node-audio-fm',
      kind: 'audio',
      label: 'Audio FM',
      mock: false,
      effects: ['reads-time'],
      ports: [input('mod', 'Mod', 'control'), motionIn(), output('out', 'Audio', 'audio')],
      params: [param('carrier', 'Carrier', 220, 20, 2000, 'Hz'), param('index', 'FM Index', 2.5, 0, 10)],
      feedthrough: [['mod', 'out'], ['motion', 'out']],
    },
    {
      id: 'node-particle-motion',
      kind: 'visual',
      label: 'Particle Motion',
      mock: false,
      effects: ['reads-time'],
      ports: [input('force', 'Force', 'control'), motionIn(), output('out', 'Image', 'image')],
      params: [param('count', 'Count', 400, 10, 2000), param('speed', 'Speed', 1, 0, 5)],
      feedthrough: [['force', 'out'], ['motion', 'out']],
    },
    {
      id: 'node-result',
      kind: 'output',
      label: 'Result',
      mock: false,
      effects: ['device-output'],
      // 소리는 여러 개를 섞어 받는다(AUDIO-MIX-Q 승인 2026-11-05, audio-sum). 그림은 아직 하나만.
      ports: [{ ...input('audio', 'Audio', 'audio'), accepts: 'multi', combine: 'audio-sum' }, input('image', 'Image', 'image')],
      params: [],
      feedthrough: [],
    },
  ]
  const edgeList: Edge[] = [
    edge('edge-sensor-mapper', 'node-sensor-noise', 'out', 'node-mapper', 'in'),
    edge('edge-mapper-audio', 'node-mapper', 'out', 'node-audio-fm', 'mod'),
    edge('edge-mapper-particle', 'node-mapper', 'out', 'node-particle-motion', 'force'),
    edge('edge-audio-result', 'node-audio-fm', 'out', 'node-result', 'audio'),
    edge('edge-particle-result', 'node-particle-motion', 'out', 'node-result', 'image'),
  ]

  return {
    schemaVersion: 3,
    id: 'seed-sensor-mapper-two-media',
    name: 'Seed: Sensor → Mapper → Audio + Particles',
    composition: {
      nodes: Object.fromEntries(nodeList.map((n) => [n.id, n])),
      nodeOrder: nodeList.map((n) => n.id),
      edges: Object.fromEntries(edgeList.map((e) => [e.id, e])),
      edgeOrder: edgeList.map((e) => e.id),
    },
    layout: {
      nodes: {
        'node-sensor-noise': { x: 0, y: 120 },
        'node-mapper': { x: 260, y: 120 },
        'node-audio-fm': { x: 540, y: 20 },
        'node-particle-motion': { x: 540, y: 220 },
        'node-result': { x: 820, y: 120 },
      },
    },
  }
}
