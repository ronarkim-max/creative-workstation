/**
 * BLEND-EMBED-01(#112) 갈래 C — 예제 '솔라펑크 가지'(이슈의 〈Solarpunk〉 창작 행위를 같은 관계의 간단한 실제 .blend로).
 * 관계: 시퀀서 킥 박 → GN 그룹 'CW_Branches'의 인터페이스 입력 'Spread'(가지가 벌어짐) → 내장 Blender가 실제로 평가한 메시 면적 → 베이스 신스 FM '변조 지수'.
 * EXTERNAL-BASE-01: MOCK 노드 없음 — 3D는 내장 Blender 실행기가, 소리는 앱 음악 엔진이 실제로 계산. 실행기가 없으면 예제 단추가 이유와 함께 꺼짐(start-card).
 * 시험 .blend(사이드카 갈래 A가 `app/e2e/assets/blend/`에 만듦)와 맞출 이름: 물체 'Branches' · 모디파이어 'GeometryNodes' · 그룹 'CW_Branches' · 입력 'Spread'(0..1).
 * 배포본에 드는 진짜 예제 파일: integrations/blender-embed/examples/solarpunk-branches.blend(make_blend.py --variant example) — 같은 이름에
 * Spread가 잎 크기도 키워 **평가된 면적이 0.49(Spread 0.05)..3.41(0.95)로 실제로 달라짐**(진짜 Blender 5.3 실측 · integrations/tests ExampleScene이 지킴) → 아래 범위 0.5..3.5.
 * 아래 SOLARPUNK_SCENE_SHAPE는 **시험의 가짜 사이드카만** 쓰는 간단한 모양(진짜 파일의 노드 구성과 같지 않음 — 이름 Branches·GeometryNodes·CW_Branches·Spread만 같음).
 * 진짜 읽기 결과와의 대조는 앱이 예제를 열 때 한다(app/blend-example.ts solarpunkOps — 이름·입력·면적 출력이 없으면 이유와 함께 멈춤).
 */
import type { MusicSection } from '../model/music.ts'
import { templateMusic, type NewId } from '../model/music-edit.ts'
import type { BlendScene, GnRef } from './blend-sidecar.ts'
import type { BlendLinks } from './blend-link.ts'

export const SOLARPUNK_REF: GnRef = { object: 'Branches', modifier: 'GeometryNodes', group: 'CW_Branches' }
export const SOLARPUNK_INPUT = 'Spread'

export const SOLARPUNK_SCENE_SHAPE: BlendScene = {
  file: { name: 'solarpunk-branches.blend', sha256: '(시험 모양 — 진짜 지문은 사이드카가 잼)', blenderVersion: '(사이드카가 알림)' },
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

/** 예제 음악(킥·하이햇·FM 베이스 — 기존 templateMusic)과 잇기. 킥 박 → Spread 0.05..0.95 · 가지 면적 0.5..3.5 → 베이스 FM 변조 지수 1..12 */
export function solarpunkExample(newId: NewId): { music: MusicSection; links: BlendLinks } {
  const music = templateMusic(newId)
  const kick = music.tracks.find((t) => t.name.includes('킥') || /kick/i.test(t.name)) ?? music.tracks[0]!
  const bass = music.tracks.find((t) => t.chain.some((m) => m.type === 'fm'))!
  const fm = bass.chain.find((m) => m.type === 'fm')!
  return {
    music,
    links: {
      inputs: [{ id: 'kick-spread', source: { kind: 'step-envelope', trackId: kick.id, decayTicks: 1920 }, ref: SOLARPUNK_REF, input: SOLARPUNK_INPUT, map: { inMin: 0, inMax: 1, outMin: 0.05, outMax: 0.95 } }],
      outputs: [{ id: 'area-index', measure: 'area', object: 'Branches', target: { trackId: bass.id, moduleId: fm.id, param: 'index' }, map: { inMin: 0.5, inMax: 3.5, outMin: 1, outMax: 12 } }],
    },
  }
}
