import type { Project } from './types.ts'

/**
 * 예제 작품: Sensor/Noise → Mapper → (Audio FM, Particle Motion) → Result.
 * 제어값 하나(Mapper.amount)가 두 매체를 바꾸는 구조. 모든 노드는 Mock(실제 센서·DSP 없음).
 * ID는 고정 리터럴이다(생성할 때마다 동일 → 안정 ID, UX_V0_SPEC "안정 ID 매핑").
 * 호출할 때마다 새 객체를 반환해 호출자 간 변경이 공유되지 않는다.
 */
export function createSeedProject(): Project {
  return {
    schemaVersion: 1,
    id: 'seed-sensor-mapper-two-media',
    name: 'Seed: Sensor → Mapper → Audio + Particles (MOCK)',
    nodes: [
      {
        id: 'node-sensor-noise',
        kind: 'source',
        label: 'Sensor/Noise',
        mock: true,
        position: { x: 0, y: 120 },
        ports: [{ id: 'out', label: 'Signal', direction: 'out' }],
        params: [
          { id: 'rate', label: 'Rate', value: 0.5, min: 0, max: 1 },
          { id: 'seed', label: 'Seed', value: 7, min: 0, max: 999 },
        ],
      },
      {
        id: 'node-mapper',
        kind: 'mapper',
        label: 'Mapper',
        mock: true,
        position: { x: 260, y: 120 },
        ports: [
          { id: 'in', label: 'Signal', direction: 'in' },
          { id: 'out', label: 'Control', direction: 'out' },
        ],
        params: [
          { id: 'amount', label: 'Amount', value: 0.6, min: 0, max: 1 },
          { id: 'offset', label: 'Offset', value: 0, min: -1, max: 1 },
          { id: 'smoothing', label: 'Smoothing', value: 0.2, min: 0, max: 1 },
        ],
      },
      {
        id: 'node-audio-fm',
        kind: 'audio',
        label: 'Audio FM (Mock)',
        mock: true,
        position: { x: 540, y: 20 },
        ports: [
          { id: 'mod', label: 'Mod', direction: 'in' },
          { id: 'out', label: 'Audio', direction: 'out' },
        ],
        params: [
          { id: 'carrier', label: 'Carrier', value: 220, min: 20, max: 2000, unit: 'Hz' },
          { id: 'index', label: 'FM Index', value: 2.5, min: 0, max: 10 },
        ],
      },
      {
        id: 'node-particle-motion',
        kind: 'visual',
        label: 'Particle Motion (Mock)',
        mock: true,
        position: { x: 540, y: 220 },
        ports: [
          { id: 'force', label: 'Force', direction: 'in' },
          { id: 'out', label: 'Image', direction: 'out' },
        ],
        params: [
          { id: 'count', label: 'Count', value: 400, min: 10, max: 2000 },
          { id: 'speed', label: 'Speed', value: 1, min: 0, max: 5 },
        ],
      },
      {
        id: 'node-result',
        kind: 'output',
        label: 'Result',
        mock: true,
        position: { x: 820, y: 120 },
        ports: [
          { id: 'audio', label: 'Audio', direction: 'in' },
          { id: 'image', label: 'Image', direction: 'in' },
        ],
        params: [],
      },
    ],
    edges: [
      {
        id: 'edge-sensor-mapper',
        source: { nodeId: 'node-sensor-noise', portId: 'out' },
        target: { nodeId: 'node-mapper', portId: 'in' },
      },
      {
        id: 'edge-mapper-audio',
        source: { nodeId: 'node-mapper', portId: 'out' },
        target: { nodeId: 'node-audio-fm', portId: 'mod' },
      },
      {
        id: 'edge-mapper-particle',
        source: { nodeId: 'node-mapper', portId: 'out' },
        target: { nodeId: 'node-particle-motion', portId: 'force' },
      },
      {
        id: 'edge-audio-result',
        source: { nodeId: 'node-audio-fm', portId: 'out' },
        target: { nodeId: 'node-result', portId: 'audio' },
      },
      {
        id: 'edge-particle-result',
        source: { nodeId: 'node-particle-motion', portId: 'out' },
        target: { nodeId: 'node-result', portId: 'image' },
      },
    ],
  }
}
