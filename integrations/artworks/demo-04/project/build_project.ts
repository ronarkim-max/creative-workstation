/**
 * DEMO-04 「규칙·시뮬레이션 생성 — 시간에 따라 변함(ART-TIME-01)」 작품 파일 짓기(정본 = 이 글 · 결과 = demo-04.cw.json). docs/working/demos/DEMO_04.md
 *  월드 타임라인 값 레인 → 입자 무리 Coupling(0 → 1 → 1 → 0, 8마디 되풀이) → 진짜 입자 시뮬레이션이 모였다 흩어짐 → 정렬도 →
 *  식 노드 `1 + 6 * x * x`(사람이 고치는 규칙) → FM 소리의 변조. 같은 시계로 그림·소리가 함께 장을 지난다.
 * 쓰는 법(저장소 뿌리): node integrations/artworks/demo-04/project/build_project.ts
 */
import { writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { demoStore, isMain, sha256 } from '../../demo-kit.ts'
import { exprNode, template } from '../../../../app/src/loop/templates.ts'
import { defaultTimeline } from '../../../../app/src/model/timeline.ts'
import { addWorldLane, setWorldLanePoint } from '../../../../app/src/model/world-lanes.ts'

const HERE = new URL('.', import.meta.url).pathname
export const OUT = resolve(HERE, 'demo-04.cw.json')
export const SIM = 'node-d4-particles', LAW = 'node-d4-law', FM = 'node-d4-fm', LANE = 'd4-coupling', BPM = 120, BARS = 8
/** 레인 점(박 · 0..1 · 곡선): 모임 → 머묾 → 흩어짐 → 쉼 */
export const POINTS = [{ beat: 0, value: 0, curve: 'linear' }, { beat: 8, value: 1, curve: 'hold' }, { beat: 16, value: 1, curve: 'linear' }, { beat: 24, value: 0, curve: 'hold' }] as const

export function buildDemo04() {
  const d = demoStore('데모 04 — 시간을 따라 변하는 규칙')
  const sim = { ...template('sim'), id: SIM, label: '입자 무리' }
  sim.params = sim.params.map((p) => (p.id === 'noise' ? { ...p, base: 0.45 } : p))
  const law = exprNode(LAW, '1 + 6 * x * x'); law.label = '정렬도 → 소리 거칠기(식)'
  const fm = { ...template('audio'), id: FM, label: '무리 소리(FM)' }
  d.run('입자 무리 → 그림 · 정렬도 → 식 → FM 소리', [
    { type: 'node.add', args: { node: sim, position: { x: 160, y: 300 } } },
    { type: 'node.add', args: { node: law, position: { x: 440, y: 420 } } },
    { type: 'node.add', args: { node: fm, position: { x: 700, y: 420 } } },
    { type: 'edge.connect', args: { edge: { id: 'e-d4-sim-img', source: { nodeId: SIM, portId: 'out' }, target: { nodeId: 'node-result', portId: 'image' } } } },
    { type: 'edge.connect', args: { edge: { id: 'e-d4-sim-law', source: { nodeId: SIM, portId: 'coherence' }, target: { nodeId: LAW, portId: 'in' } } } },
    { type: 'edge.connect', args: { edge: { id: 'e-d4-law-fm', source: { nodeId: LAW, portId: 'out' }, target: { nodeId: FM, portId: 'mod' } } } },
    { type: 'edge.connect', args: { edge: { id: 'e-d4-fm-out', source: { nodeId: FM, portId: 'out' }, target: { nodeId: 'node-result', portId: 'audio' } } } },
  ])
  let tl = { ...defaultTimeline(d.doc()), tempo: [{ atBeat: 0, bpm: BPM }], beatsPerBar: 4, loop: { startBeat: 0, lengthBeats: BARS * 4 } }
  tl = addWorldLane(tl, { id: LANE, node: SIM, param: 'coupling', min: 0, max: 1, points: [] })
  for (const p of POINTS) tl = setWorldLanePoint(tl, LANE, p.beat, p.value, p.curve)
  d.run('월드 타임라인 120 BPM · 8마디 되풀이 · Coupling 레인', [{ type: 'timeline.set', args: { timeline: tl } }])
  return d.finish()
}

if (isMain(import.meta.url)) { const r = buildDemo04(); writeFileSync(OUT, r.json); console.log(JSON.stringify({ out: OUT, sha256: sha256(r.json), ops: r.ops })) }
