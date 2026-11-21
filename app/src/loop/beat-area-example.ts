/**
 * BLEND-EMBED-01(#112) 갈래 C — 박 ↔ 3D ↔ 소리 잇기의 기본 모양(음악 + 잇기 한 벌).
 * 관계: 시퀀서 킥 박 → GN 그룹의 인터페이스 숫자 입력(기본 이름 'Spread') → 내장 Blender가 실제로 평가한 메시 면적 → 베이스 신스 FM '변조 지수'.
 * AI 짓기(ai-xbuild-run.ts)가 열린 장면의 진짜로 읽힌 입력에 맞춰 이 모양을 고쳐 쓰고, 시험 장면 입구(app/blend-example.ts)가 그대로 쓴다.
 * 시험 .blend(`app/e2e/assets/blend/` — make_blend.py)와 맞춘 이름: 물체 'Branches' · 모디파이어 'GeometryNodes' · 그룹 'CW_Branches' · 입력 'Spread'(0..1).
 * 시험 자산 test-gn-scene.blend(make_blend.py --variant link)는 Spread가 잎 크기도 키워 **평가된 면적이 0.49(Spread 0.05)..3.41(0.95)로 실제로 달라짐**
 * (진짜 Blender 5.3 실측 · integrations/tests LinkScene이 지킴) → 아래 범위 0.5..3.5. 배포본에는 예제 장면이 없다(빈 장면 empty.blend만).
 * 아래 GN_SCENE_SHAPE는 **시험의 가짜 사이드카만** 쓰는 간단한 모양(진짜 파일의 노드 구성과 같지 않음 — 이름만 같음).
 */
import type { MusicSection } from '../model/music.ts'
import { templateMusic, type NewId } from '../model/music-edit.ts'
import type { BlendScene, GnRef } from './blend-sidecar.ts'
import type { BlendLinks } from './blend-link.ts'

export const GN_LINK_REF: GnRef = { object: 'Branches', modifier: 'GeometryNodes', group: 'CW_Branches' }
export const GN_LINK_INPUT = 'Spread'

export const GN_SCENE_SHAPE: BlendScene = {
  file: { name: 'test-gn-scene.blend', sha256: '(시험 모양 — 진짜 지문은 사이드카가 잼)', blenderVersion: '(사이드카가 알림)' },
  objects: [{ name: 'Branches', type: 'MESH', modifiers: [{ name: 'GeometryNodes', type: 'NODES', group: 'CW_Branches' }], location: [0, 0, 0] }],
  groups: [{
    name: 'CW_Branches',
    interface: [{ name: 'Geometry', index: 0, type: 'NodeSocketGeometry', dir: 'in' }, { name: 'Spread', index: 1, type: 'NodeSocketFloat', dir: 'in', value: 0.2, min: 0, max: 1 }, { name: 'Geometry', index: 0, type: 'NodeSocketGeometry', dir: 'out' }],
    nodes: [
      { name: 'Group Input', type: 'NodeGroupInput', label: '', location: [-400, 0], inputs: [], outputs: [{ name: 'Geometry', index: 0, dir: 'out', type: 'GEOMETRY', linked: true, editable: false }, { name: 'Spread', index: 1, dir: 'out', type: 'VALUE', linked: true, editable: false }] },
      { name: 'Curve Line', type: 'GeometryNodeCurvePrimitiveLine', label: '줄기', location: [-200, 120], inputs: [], outputs: [{ name: 'Curve', index: 0, dir: 'out', type: 'GEOMETRY', linked: true, editable: false }] },
      { name: 'Math', type: 'ShaderNodeMath', label: '벌어짐 배율', location: [-200, -80], inputs: [{ name: 'Value', index: 0, dir: 'in', type: 'VALUE', value: 0, linked: true, editable: true }, { name: 'Value', index: 1, dir: 'in', type: 'VALUE', value: 1.2, linked: false, editable: true }], outputs: [{ name: 'Value', index: 0, dir: 'out', type: 'VALUE', linked: true, editable: false }] },
      { name: 'Instance on Points', type: 'GeometryNodeInstanceOnPoints', label: '가지', location: [0, 40], inputs: [{ name: 'Rotation', index: 5, dir: 'in', type: 'ROTATION', linked: true, editable: true }], outputs: [{ name: 'Instances', index: 0, dir: 'out', type: 'GEOMETRY', linked: true, editable: false }] },
      { name: 'Group Output', type: 'NodeGroupOutput', label: '', location: [200, 0], inputs: [{ name: 'Geometry', index: 0, dir: 'in', type: 'GEOMETRY', linked: true, editable: false }], outputs: [] },
    ],
    links: [
      { from: { node: 'Group Input', socket: 'Spread', dir: 'out', index: 1 }, to: { node: 'Math', socket: 'Value', dir: 'in', index: 0 } },
      { from: { node: 'Curve Line', socket: 'Curve', dir: 'out', index: 0 }, to: { node: 'Instance on Points', socket: 'Points', dir: 'in', index: 0 } },
      { from: { node: 'Math', socket: 'Value', dir: 'out', index: 0 }, to: { node: 'Instance on Points', socket: 'Rotation', dir: 'in', index: 5 } },
      { from: { node: 'Instance on Points', socket: 'Instances', dir: 'out', index: 0 }, to: { node: 'Group Output', socket: 'Geometry', dir: 'in', index: 0 } },
    ],
  }],
  missing: [],
  unsupported: [],
}

/** 기본 음악(킥·하이햇·FM 베이스 — 기존 templateMusic)과 잇기. 킥 박 → Spread 0.05..0.95 · 가지 면적 0.5..3.5 → 베이스 FM 변조 지수 1..12 */
export function beatAreaExample(newId: NewId): { music: MusicSection; links: BlendLinks } {
  const music = templateMusic(newId)
  const kick = music.tracks.find((t) => t.name.includes('킥') || /kick/i.test(t.name)) ?? music.tracks[0]!
  const bass = music.tracks.find((t) => t.chain.some((m) => m.type === 'fm'))!
  const fm = bass.chain.find((m) => m.type === 'fm')!
  return {
    music,
    links: {
      inputs: [{ id: 'kick-spread', source: { kind: 'step-envelope', trackId: kick.id, decayTicks: 1920 }, ref: GN_LINK_REF, input: GN_LINK_INPUT, map: { inMin: 0, inMax: 1, outMin: 0.05, outMax: 0.95 } }],
      outputs: [{ id: 'area-index', measure: 'area', object: 'Branches', target: { trackId: bass.id, moduleId: fm.id, param: 'index' }, map: { inMin: 0.5, inMax: 3.5, outMin: 1, outMax: 12 } }],
    },
  }
}
