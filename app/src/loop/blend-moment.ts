/**
 * MOMENT-01 — 내장 Blender 장면에서 (1) 재생 중 "좋은 순간"을 통째로 잡고 그 순간부터 다시 여는 갈래, (2) Blender 쪽에서 사람이 직접 고친 것을
 * 우리 구조로 받아들이기(왕복). 노션 체크리스트 12절 "좋은 순간의 외부 앱 전체 상태와 입력을 동시에 포착" · 3절 "외부 앱에서 직접 한 변경이 양방향 반영".
 *
 * 새 엔진·새 저장소를 만들지 않는다:
 *  - 장면 상태는 사이드카 `state`(blend-sidecar.ts SceneState)가 Blender에서 직접 읽는다. 이 파일은 두 상태를 **비교**하고, 고친 것을
 *    이미 있는 작품 명령(`blend.edit` 되돌리는 짝 포함 · 노출 입력은 `param.set`)으로 옮길 뿐 — 실행 취소 한 칸, 원본 사본은 그대로.
 *  - 순간은 이미 도는 잇기(blend-link-run)가 그 순간 실제로 보낸 값(3D 입력·음악 연주 값)과 실제 평가에서 잰 3D 값 + 장면 상태 지문이다.
 *    "이 순간부터 갈래"는 그 값을 작품 값(param base·음악 모듈 값)으로 굳힌 작품 사본 — 다시 열면 잇기 없이도 같은 장면·같은 소리에서 시작.
 *
 * 받아들이기(상태 비교·옮기기)는 EXT-EDIT-IN-01에서 blend-edit-in.ts로 옮겨 넓힘(노드·모디파이어·재질 노드·물체·키프레임 — 그 파일 머리말).
 * 못 옮기는 고침은 이유와 함께 돌려준다(조용히 버리지 않음 · 지어내지 않음).
 */
import type { BlendMomentRecord, BlendSpec, MeasureName } from '../model/blend.ts'
import type { GraphNode, Project } from '../model/types.ts'
import { musicPerformCopy } from './blend-link.ts'
export { SUPPORTED_KINDS, adoptOps, adoptResolve, changeTally, stateDiff, type Adopt, type ChangeKind, type InvertEach, type StateChange } from './blend-edit-in.ts'

// ------------------------------------------------------------------ 순간

export interface MomentInput {
  id: string; label: string; tick: number; beat: number
  /** 그 순간 노출 입력에 실제로 들어간 값(param id → 값) */
  inputs: ReadonlyMap<string, number>
  /** 그 순간 음악에 들어간 연주 값 */
  music: readonly { trackId: string; moduleId: string; param: string; value: number }[]
  measures: readonly { object: string; name: MeasureName; value: number }[]
  sceneHash: string; edits: number; note?: string
}
/** 잡은 값을 작품 기록 모양으로(정렬해서 — 같은 순간은 같은 기록) */
export function momentRecord(m: MomentInput): BlendMomentRecord {
  return {
    id: m.id, label: m.label.slice(0, 200), tick: m.tick, beat: m.beat,
    inputs: [...m.inputs].map(([param, value]) => ({ param, value })).sort((a, b) => a.param.localeCompare(b.param)),
    music: [...m.music].sort((a, b) => `${a.trackId}:${a.moduleId}:${a.param}`.localeCompare(`${b.trackId}:${b.moduleId}:${b.param}`)),
    measures: [...m.measures].sort((a, b) => `${a.object}:${a.name}`.localeCompare(`${b.object}:${b.name}`)),
    sceneHash: m.sceneHash, edits: m.edits, ...(m.note ? { note: m.note.slice(0, 300) } : {}),
  }
}

/**
 * "이 순간부터" 갈래: 작품 사본에서 그 순간 실제로 들어간 3D 입력을 param 값으로, 음악 연주 값을 음악 모듈 값으로 굳힌다(원래 작품은 그대로).
 * 그 순간의 고친 기록 수보다 지금 기록이 길면 뒤의 기록은 뺀다(그 순간의 장면). 값이 param 범위 밖이면 굳히지 않고 이유를 돌려준다(값을 깎지 않음).
 */
export function momentBranch(project: Project, nodeId: string, m: BlendMomentRecord): { ok: true; project: Project; skipped: string[] } | { ok: false; why: string } {
  const p = structuredClone(project) as Project
  const n = p.composition.nodes[nodeId] as (GraphNode & { blend?: BlendSpec }) | undefined
  if (!n?.blend) return { ok: false, why: '내장 Blender 장면 노드가 아님' }
  if (m.edits > n.blend.edits.length) return { ok: false, why: `그 순간의 고친 기록(${m.edits})이 지금 작품(${n.blend.edits.length})보다 많아요 — 다른 갈래의 순간` }
  n.blend.edits = n.blend.edits.slice(0, m.edits)
  const skipped: string[] = []
  for (const x of m.inputs) {
    const q = n.params.find((r) => r.id === x.param)
    if (!q) { skipped.push(`${x.param}: 이 작품에 그 입력이 없음`); continue }
    if (x.value < q.min || x.value > q.max) { skipped.push(`${x.param}: ${x.value}가 범위 ${q.min}~${q.max} 밖`); continue }
    q.base = x.value
  }
  if (p.music && m.music.length) {
    const music = p.music
    const has = (o: { trackId: string; moduleId: string }) => !!(o.trackId === 'ret' ? music.ret?.chain : music.tracks.find((t) => t.id === o.trackId)?.chain)?.some((x) => x.id === o.moduleId)
    const keep = m.music.filter((o) => { if (has(o)) return true; skipped.push(`음악 ${o.trackId}·${o.moduleId}·${o.param}: 그 모듈이 없음`); return false })
    p.music = musicPerformCopy(music, new Map(keep.map((o) => [`${o.trackId}:${o.moduleId}:${o.param}`, o])))
  }
  n.blend.moments = [...(n.blend.moments ?? []).filter((x) => x.id !== m.id), m].slice(-16)
  return { ok: true, project: p, skipped }
}

/**
 * 지금 작품 안에서 "그 순간으로" — momentBranch와 같은 값을 작품 명령으로(param.set + music.set, 실행 취소 한 칸). 그 순간 뒤에 고친 기록이 더 있으면
 * 명령으로는 기록을 뺄 수 없으므로 거절하고 이유를 돌려준다(실행 취소로 그 순간까지 돌아가거나 갈래 파일로).
 */
export function momentOps(project: Project, nodeId: string, m: BlendMomentRecord): { ok: true; ops: ({ type: 'param.set'; args: { nodeId: string; paramId: string; base: number } } | { type: 'music.set'; args: { music: NonNullable<Project['music']> } })[]; skipped: string[] } | { ok: false; why: string } {
  const n = project.composition.nodes[nodeId] as (GraphNode & { blend?: BlendSpec }) | undefined
  if (!n?.blend) return { ok: false, why: '내장 Blender 장면 노드가 아님' }
  if (m.edits !== n.blend.edits.length) return { ok: false, why: `그 순간의 고친 기록은 ${m.edits}개, 지금은 ${n.blend.edits.length}개 — 실행 취소로 그 순간까지 돌아간 뒤 쓰세요` }
  const b = momentBranch(project, nodeId, m); if (!b.ok) return b
  const bn = b.project.composition.nodes[nodeId]!
  const ops: ({ type: 'param.set'; args: { nodeId: string; paramId: string; base: number } } | { type: 'music.set'; args: { music: NonNullable<Project['music']> } })[] = []
  for (const q of bn.params) { const was = n.params.find((r) => r.id === q.id); if (was && was.base !== q.base) ops.push({ type: 'param.set', args: { nodeId, paramId: q.id, base: q.base } }) }
  if (b.project.music && JSON.stringify(b.project.music) !== JSON.stringify(project.music)) ops.push({ type: 'music.set', args: { music: b.project.music } })
  return { ok: true, ops, skipped: b.skipped }
}
