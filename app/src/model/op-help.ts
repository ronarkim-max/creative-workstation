import type { OpType } from './commands.ts'
import { meshOpHelp } from './blend-mesh-ops.ts'

/**
 * 명령 설명(품질 감사 Q-13·Q-14 capability discovery): AI·CLI가 "무엇을 할 수 있는지"를 앱과 같은 출처에서 읽는다.
 * Record<OpType, …>라서 새 명령을 더하고 설명을 빠뜨리면 빌드가 실패한다(설명과 실제가 어긋나지 않게).
 */
export const OP_HELP: Record<OpType, { args: string; does: string }> = {
  'node.add': { args: '{ node: GraphNode, position: {x,y} }', does: '노드 더하기(ID는 새것, 포트·값 범위 검사)' },
  'node.remove': { args: '{ nodeId }', does: '노드 빼기(이어진 연결도 함께 빠짐, 펼친 목록에 보임)' },
  'node.move': { args: '{ nodeId, x, y }', does: '배치 위치 바꾸기(작품 의미는 안 바뀜)' },
  'node.rename': { args: '{ nodeId, label }', does: '노드 이름 바꾸기' },
  'node.code.set': { args: '{ nodeId, source }', does: '식 노드의 식 바꾸기(x·t·pi·sin 등, 자바스크립트 아님 — 틀린 식은 거절)' },
  'node.js.set': { args: '{ nodeId, source }', does: '자유 코드 노드의 자바스크립트 바꾸기(step(x, t, dt)가 숫자 하나를 돌려줌 · 격리 상자 안에서만 돎 · 사람이 본 뒤에야 값이 나감)' },
  'blend.edit': { args: '{ nodeId, edit, inverse }', does: `내장 Blender 장면의 Geometry Nodes 편집 하나(값·연결) — 되돌리는 짝과 함께 기록. D8-OPS 메시 연산: edit = { op: 'mesh-op', object, topo(메시를 읽은 때의 위상 지문), kind, mode, verts(고른 차례), params, ckpt } · inverse = { op: 'mesh-restore', object, ckpt } — 연산 표: ${meshOpHelp()}` },
  'blend.moments': { args: '{ nodeId, moments: [{ id, label, tick, beat, inputs: [{param, value}], music: [{trackId, moduleId, param, value}], measures: [{object, name, value}], sceneHash, edits, note? }] | null }', does: '내장 Blender 장면에서 재생 중 잡은 순간(그 순간 실제 3D 입력·음악 연주 값·잰 3D 값·장면 상태 지문)을 작품에 남김 — null이면 기록 없앰' },
  'blend.traces': { args: '{ nodeId, traces: [{ id, object, rows: [{id, from, to, medium, grade: structure|measured|estimated, why}], counts, note? }] | null }', does: '내장 Blender 장면의 원인 추적 기록(줄마다 근거 등급: 확정·측정·추정)을 작품에 남김 — null이면 기록 없앰' },
  'blend.keep': { args: '{ nodeId, copy, sha256 }', does: '앱이 떠 둔 내장 Blender 장면 사본(AI가 MCP로 고친 장면)을 이 장면 노드의 사본으로 — 편집 기록은 그 사본에 들어 있어 비움(앱만 씀)' },
  'blend.links': { args: '{ nodeId, links: { inputs: [{id, source, ref, input, map}], outputs: [{id, measure, object, target, map}] } | null }', does: '내장 Blender 장면과 음악 사이 잇기 전체를 바꿈(박 → GN 입력 · 3D 계산 값 → 음악 모듈 값) — null이면 잇기 없앰' },
  'node.wek.set': { args: '{ nodeId, wek }', does: '배운 대응 노드의 예·방식·학습 결과(가중치) 바꾸기' },
  'edge.connect': { args: '{ edge: {id, source:{nodeId,portId}, target:{nodeId,portId}}, replace?: boolean, layer?: boolean }', does: 'layer: true = 결과 그림 입력에 레이어로 더함(바꿔 끼우지 않음 · IMAGE-LAYERS-01) · 연결(single 입력에 두 번째는 replace일 때만 교체)' },
  'edge.disconnect': { args: '{ edgeId }', does: '연결 끊기' },
  'edge.layer.set': { args: '{ edgeId, layer?: { mode: add|over|multiply|screen|difference, opacity: 0..1 }, move?: 1 | -1 }', does: '결과 그림 레이어의 합치는 방식·불투명도 바꾸기 · 한 칸 위(1)/아래(−1)로(IMAGE-LAYERS-01)' },
  'param.set': { args: '{ nodeId, paramId, base: number }', does: '값 바꾸기(min~max 밖은 거절)' },
  'link.route.add': { args: '{ route: LinkRoute }', does: 'TD 채널 → Blender 값 잇기 더하기(최대 개수 있음)' },
  'link.route.remove': { args: '{ routeId }', does: '잇기 빼기' },
  'link.route.update': { args: '{ routeId, changes: { on?, round?, inMin?, inMax?, outMin?, outMax?, curve?, smooth?, novelty? } }', does: '잇기 범위·곡선·켜기 바꾸기(경로는 못 바꿈 — 빼고 새로)' },
  'link.mix.set': { args: '{ mix: PictureMixSpec }', does: '우리 화면에서 겹쳐 보기 방식(보기 설정, 인과 아님)' },
  'link.blenderToTd.set': { args: '{ on: boolean }', does: 'Blender 화면을 TD 안 우리 단계로 보내기 켜기/끄기' },
  'music.set': { args: '{ music: MusicSection | null }', does: '작품 안 음악(트랙·스텝·모듈·믹서) 바꾸기 — 검사(model/music.ts musicProblems)를 지나야 함. null이면 음악을 뺌' },
  'timing.set': { args: '{ timing: { on: boolean, bpm: 20..400, beatsPerBar: 1..32 } }', does: '작품의 박자 켜기/끄기·템포(장면을 다음 박·마디에 넘기는 기준, 앱 안 시계) · 작품 시간축이 있으면 시간축 0박 템포·음악 BPM도 같이' },
  'timeline.set': { args: "{ timeline: { tempo: [{atBeat, bpm}…](첫 점 0박), beatsPerBar: 1..32, loop: null | {startBeat, lengthBeats}, leader: app-result|app-audio|td|blender|live|max|free, tempoOwner: 'app'|'live' } | null }", does: '작품 시간축(CW-302 S2) — 템포 지도·반복·박자를 이끄는 쪽 저장. 있으면 timing.bpm·music.bpm이 0박 템포를 따라감(템포 하나). null = 시간축 빼기(옛 작품처럼)' },
}
