/**
 * PD-00 첫 작품(기준 작품 fixture) — "바람이 무리를 밀고, 무리가 표면을 누르고, 표면이 박동을 흔들고, 무리의 정렬이 소리가 된다".
 *
 * 마스터 플랜 PD-00: 자연/바람 + 입자 관계 + 발진기 + 실제 시각/공간 객체로 된 **하나의 작품**, 그 안에서 뜯기/조립을 할 두 대상을 고정한다.
 * 한 그래프, 한 결과 바퀴(sim-live step), 한 실행 취소 기록 — 매체별 데모를 따로 만들지 않는다(UIR-057 "처음부터 하나로 합쳐진 작품").
 *
 *   바람(Sensor/Noise) ─→ Mapper ─┬→ 입자.force                  (바람 → 무리의 빠르기)
 *                                └→ 3D 형태.push                 (바람 → 표면의 한 지점을 누름)
 *   입자.out(입자 자리) ─────────────→ 3D 형태.field               (무리가 껍질 위 자기 자리에서 표면을 누름 — 상태 → 상태)
 *   입자.coherence ─────────────────→ FM.mod                      (무리의 정렬도 → 소리 변조)
 *   결합 발진기.beat ───────────────→ 3D 형태.pulse               (박동 → 표면 전체가 숨쉼)
 *   3D 형태.energy ─────────────────→ 결합 발진기.coupling         (표면 출렁임 → 발진기가 맞춰지는 정도: 3D가 원인인 되먹임, 상태를 거침)
 *   3D 형태.out → Result.image · FM.out → Result.audio
 *
 * 매체 동등: 소리가 그림을 따르지도, 그림이 소리를 따르지도 않는다 — 원인이 양쪽으로 흐른다(3D → 발진기 → 3D, 입자 → 소리·3D).
 *
 * **뜯기/다시 조립의 두 대상(PD-03~06에서 이 작품으로 시험):**
 *  - 대상 A: 입자 무리의 **정렬 관계**(coupling·noise가 만드는 정렬도, 지금은 소리 변조의 원인) — 뜯어서 3D 형태의 pulse에 다시 꽂기
 *  - 대상 B: 3D 형태의 **표면 파동 법칙**(tension·stiffness·damping과 표면 상태) — 뜯어서 소리 쪽 원인으로 다시 꽂기
 * 두 대상의 노드 ID는 FIRST_ARTWORK_TARGETS에 고정(시험과 문서가 같은 ID를 씀).
 *
 * 정직: 바람은 여전히 seed로 만든 MOCK 신호(녹음된 실제 바람 데이터 아님 — 바깥 입력 노드로 바꾸면 실제 센서/기록 재생이 들어감, CW-406).
 * 입자·발진기·3D 표면은 실제 상태 계산(CPU), 소리는 실제 Web Audio FM, 3D 그리기는 WebGL2(없으면 Canvas 2D).
 */
import type { Project } from '../model/types.ts'
import { SIM_NODE_TEMPLATE_ID, simExampleProject } from './particles.ts'
import { FORM_NODE_TEMPLATE_ID, formNode } from './form3d.ts'
import { oscNode } from './oscillators.ts'

export const FIRST_ARTWORK_ID = 'artwork-1'
export const FIRST_ARTWORK_OSC = 'node-osc-beat'
export const FIRST_ARTWORK_TARGETS = {
  /** 대상 A — 입자 무리의 정렬 관계 */
  a: { nodes: [SIM_NODE_TEMPLATE_ID], label: '입자 무리의 정렬 관계(정렬도)' },
  /** 대상 B — 3D 형태의 표면 파동 법칙 */
  b: { nodes: [FORM_NODE_TEMPLATE_ID], label: '3D 형태의 표면 파동 법칙' },
} as const

export function firstArtworkProject(): Project {
  const p = simExampleProject()
  const c = p.composition
  const drop = (id: string) => { delete c.edges[id]; c.edgeOrder = c.edgeOrder.filter((x) => x !== id) }
  const e = (id: string, s: string, sp: string, t: string, tp: string) => { c.edges[id] = { id, source: { nodeId: s, portId: sp }, target: { nodeId: t, portId: tp } }; c.edgeOrder.push(id) }
  drop('edge-sim-result')
  c.nodes[FORM_NODE_TEMPLATE_ID] = formNode()
  c.nodeOrder.splice(c.nodeOrder.indexOf('node-result'), 0, FORM_NODE_TEMPLATE_ID)
  const osc = oscNode(FIRST_ARTWORK_OSC); osc.label = '결합 발진기(박동)'
  for (const [id, v] of [['coupling', 0.5], ['center', 0.35], ['spread', 0.25], ['count', 48]] as const) { const q = osc.params.find((x) => x.id === id); if (q) q.base = v }
  c.nodes[FIRST_ARTWORK_OSC] = osc
  c.nodeOrder.splice(c.nodeOrder.indexOf(FORM_NODE_TEMPLATE_ID), 0, FIRST_ARTWORK_OSC)
  p.layout.nodes[FIRST_ARTWORK_OSC] = { x: 380, y: 560 }
  p.layout.nodes[FORM_NODE_TEMPLATE_ID] = { x: 640, y: 470 }
  // 예제 노드 이름의 '(Mock)'은 거짓(실제 Web Audio) — 이 작품에서는 고침. PK-04: 이름만 고치고 mock 표시는 남아 계약이 '가짜'로 보고했음 → 표시도 고침
  const fm = c.nodes['node-audio-fm']; if (fm) { fm.label = 'Audio FM'; fm.mock = false }
  e('edge-mapper-form', 'node-mapper', 'out', FORM_NODE_TEMPLATE_ID, 'push')
  e('edge-sim-form', SIM_NODE_TEMPLATE_ID, 'out', FORM_NODE_TEMPLATE_ID, 'field')
  e('edge-osc-form', FIRST_ARTWORK_OSC, 'beat', FORM_NODE_TEMPLATE_ID, 'pulse')
  e('edge-form-osc', FORM_NODE_TEMPLATE_ID, 'energy', FIRST_ARTWORK_OSC, 'coupling')
  e('edge-form-result', FORM_NODE_TEMPLATE_ID, 'out', 'node-result', 'image')
  p.id = FIRST_ARTWORK_ID
  p.name = '작품 1 · 바람 → 무리 → 표면 → 박동 → 소리'
  return p
}
