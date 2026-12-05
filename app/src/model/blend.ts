import { validScore, type LinkScore } from './link-performance.ts'
/**
 * BLEND-EMBED-01(GitHub #112) 앱 쪽 작품 모양: 앱에 넣은 Blender 실행기(사이드카)가 연 **장면 사본**과 그 위에 사람이 한 편집 기록.
 * 사용자 원문(2026-11-17 08:52): ".blend를 가져와 결과 화면의 물체를 클릭하면 실제 Geometry Nodes 그룹 내부를 열고, 노드 값과 소켓 연결을 직접 바꿔서
 * 결과가 달라지는 걸 확인 … 가져오기 → 내부 노드 편집 → 음악과 양방향 연결 → Undo → 저장·재열기 → 최종 렌더까지".
 *
 * 원칙(이슈 #112 "구현 기준"):
 *  - .blend는 Blender 그래프의 **원본 데이터**로 둔다. 앱 작품은 사본을 가리키는 칸(BlendAsset)과 **편집 기록**(SidecarEdit 순서대로 · 각각 되돌리는 짝)만 가진다.
 *    사본은 손대지 않는다(늘 처음 그대로) — 다시 열면 사본을 열고 기록을 차례로 다시 적용. 그래서 Undo·Redo·다시 열기가 모두 "기록 = 진실"로 맞는다.
 *  - 편집 하나 = 작품 명령 `blend.edit` 한 번 = 실행 취소 한 칸. 기록에 "되돌리는 편집"을 같이 둔다(Undo 때 사이드카에 그 편집을 보냄 — 다시 열지 않아도 됨).
 *  - 노출된 GN 입력(그룹 인터페이스 숫자 입력)은 노드의 **값(param)**과 **입력 포트**가 된다 — 빠른 조절은 기존 값 칸 그대로, 매체 잇기(시퀀서 박 → 이 값)는 기존 연결.
 *  - 3D에서 실제로 계산한 대표 값(Measure)은 **출력 포트** — 음악 값으로 잇는다(값 흐름은 매체 잇기 갈래).
 */
import type { GraphNode, Param, Port } from './types.ts'
import { isStructEdit, structInverseProblem, structProblem, type StructEdit } from './blend-struct.ts'
import { isMeshEdit, meshEditProblem, meshInverseProblem, type MeshEdit } from './blend-mesh.ts'

/*
 * 사이드카 계약(loop/blend-sidecar.ts — 정본, 바꾸지 않음)과 **같은 모양**의 작품 쪽 형식. 층 규칙(model은 아래층 — loop를 보지 않음) 때문에 여기 다시 적고,
 * 두 쪽이 서로 들어맞는지는 app/blend-client.ts의 형식 검사(BlendContractCheck)가 컴파일 때 확인한다 — 계약이 바뀌면 거기서 빌드가 깨짐.
 */
export interface GnRef { object: string; modifier: string; group: string; /** MAT-NODES-01: 재질의 셰이더 노드 트리(modifier는 '') */ material?: string }
export interface GnSocketRef { node: string; socket: string; dir: 'in' | 'out'; index: number }
export interface GnGroupInterface { name: string; index: number; type: string; dir: 'in' | 'out'; value?: number | number[] | boolean | null; min?: number; max?: number }
export type SidecarEdit =
  | { op: 'set-input'; ref: GnRef; node: string; socket: number; value: number | number[] | boolean; /** MAT-NODES-01: 출력 소켓의 값(Value·RGB 노드는 값이 출력에 있음) */ out?: true }
  | { op: 'set-interface'; ref: GnRef; input: string; value: number | number[] | boolean }
  | { op: 'link'; ref: GnRef; from: GnSocketRef; to: GnSocketRef }
  | { op: 'unlink'; ref: GnRef; from: GnSocketRef; to: GnSocketRef }
  | { op: 'set-transform'; object: string; what: 'location' | 'rotation' | 'scale'; value: [number, number, number] }
  /** BLEND-ALL-01: 구조 편집(노드·수정자·재질·물체·숨김·부모) — model/blend-struct.ts */
  | StructEdit
  /** D8-B·C: 메시 점·위상 편집 — model/blend-mesh.ts */
  | MeshEdit
export type MeasureName = 'area' | 'volume' | 'vertex-count' | 'bbox-height' | 'location-x' | 'location-y' | 'location-z'
type Measure = { name: MeasureName }
export interface BlendAsset { copy: string; source: { name: string; sha256: string }; blenderVersion: string; /** AI-BLEND-KEEP-01(loop/blend-sidecar.ts 정본 설명) */ kept?: { sha256: string; from: string } }

export interface BlendJournalEntry { edit: SidecarEdit; inverse: SidecarEdit }
export interface BlendSpec {
  asset: BlendAsset
  /** 사본 위에 차례로 적용한 편집(되돌리는 짝과 함께) */
  edits: BlendJournalEntry[]
  /** 노출 입력이 어느 GN 그룹 인터페이스인가(param id → 참조) — 다시 열어도 같은 것을 가리키게 이름으로 */
  exposed: { param: string; ref: GnRef; input: string }[]
  /** 선택: 이 장면과 음악 사이 잇기(박 → GN 입력 · 3D 계산 값 → 음악 모듈 값). 없으면 잇기 없음(옛 작품 그대로). 정본 형식은 loop/blend-link.ts BlendLinks */
  links?: BlendLinkSpec
  /** 선택(TRACE-01): 사람이 남긴 원인 추적 기록 — 줄마다 근거 등급(확정·측정·추정). 없으면 기록 없음(옛 작품 그대로). 정본 형식은 loop/blend-trace.ts TraceRecord */
  traces?: BlendTraceRecord[]
  /** 선택(MOMENT-01): 재생 중 잡은 순간 — 그 순간 실제로 들어간 3D 입력·음악 연주 값·잰 3D 값·장면 상태 지문. 없으면 기록 없음(옛 작품 그대로). 정본 형식은 loop/blend-moment.ts */
  moments?: BlendMomentRecord[]
}
/** loop/blend-moment.ts가 만드는 순간 기록(층 규칙 때문에 여기 적음) */
export interface BlendMomentRecord {
  id: string; label: string; tick: number; beat: number
  /** 그 순간 노출 입력(param id)에 실제로 들어간 값 — 작품 값이 아닌 연주 값 포함 */
  inputs: { param: string; value: number }[]
  /** 그 순간 음악 모듈에 들어간 연주 값(3D → 음악) */
  music: { trackId: string; moduleId: string; param: string; value: number }[]
  /** 그 순간 실제 평가에서 잰 3D 값 */
  measures: { object: string; name: MeasureName; value: number }[]
  /** 사이드카 state 해시(장면 상태 전체 — 고친 기록 + 그 순간 입력이 들어간 상태) · 들어간 고친 기록 수 */
  sceneHash: string; edits: number
  /** 이 순간을 잡을 때 쓰던 시퀀서 씨앗 등 재현 근거·한계 한 줄 */
  note?: string
}
export type BlendTraceGrade = 'structure' | 'measured' | 'estimated'
export interface BlendTraceRecord { id: string; object: string; rows: { id: string; from: string; to: string; medium: string; grade: BlendTraceGrade; why: string }[]; counts: Record<BlendTraceGrade, number>; note?: string }
/** loop/blend-link.ts의 RangeMap·BlendLinks와 같은 모양(층 규칙 때문에 다시 적음 — blend-client.ts가 컴파일 때 대조) */
export interface BlendRangeMap { inMin: number; inMax: number; outMin: number; outMax: number; curve?: number }
export const BEAT_MATERIALS = ['envelope', 'rate-of-change', 'accumulation', 'period', 'density'] as const
export type BeatMaterial = typeof BEAT_MATERIALS[number]
export interface BlendLinkSpec {
  inputs: { id: string; source: { kind: 'step-envelope'; trackId: string; score?: LinkScore; material?: BeatMaterial; decayTicks?: number; chance?: number; fadeBeats?: number; rate?: number; gateLoop?: boolean[] } | { kind: 'value'; label: string }; ref: GnRef; input: string; /** I119-B: Blender 소켓 identifier(있으면 이름보다 먼저 — 이름이 바뀌어도 같은 입력) */ inputId?: string; map: BlendRangeMap }[]
  outputs: { id: string; measure: MeasureName; object: string; target: { trackId: string; moduleId: string; param: string }; map: BlendRangeMap }[]
}

export const BLEND_LIMITS = { edits: 5000, exposed: 32, links: 32, traces: 8, traceRows: 96, moments: 16, momentValues: 64 } as const
export const BLEND_MEASURES: readonly Measure['name'][] = ['area', 'bbox-height', 'location-z', 'vertex-count']
export const MEASURE_LABEL: Record<Measure['name'], string> = { area: '면적', volume: '부피', 'vertex-count': '정점 수', 'bbox-height': '높이', 'location-x': '위치 x', 'location-y': '위치 y', 'location-z': '위치 z' }
/** 출력 포트 id: 대표 값마다 하나(물체 이름까지 — 여러 물체) */
export const measurePort = (object: string, name: Measure['name']) => `m:${object}:${name}`
export const isBlendNode = (n: GraphNode | undefined): n is GraphNode & { blend: BlendSpec } => !!n?.blend

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const isText = (v: unknown, max = 200): v is string => typeof v === 'string' && v.length > 0 && v.length <= max
const refOk = (r: unknown): r is GnRef => !!r && typeof r === 'object' && isText((r as GnRef).object) && isText((r as GnRef).group) && ((r as GnRef).material === undefined ? isText((r as GnRef).modifier) : isText((r as GnRef).material) && (r as GnRef).modifier === '')
const sockOk = (s: unknown): s is GnSocketRef => !!s && typeof s === 'object' && isText((s as GnSocketRef).node) && isText((s as GnSocketRef).socket) && ((s as GnSocketRef).dir === 'in' || (s as GnSocketRef).dir === 'out') && Number.isInteger((s as GnSocketRef).index) && (s as GnSocketRef).index >= 0
const valueOk = (v: unknown) => typeof v === 'boolean' || isNum(v) || (Array.isArray(v) && v.length >= 1 && v.length <= 4 && v.every(isNum))

/** 편집 하나의 모양 검사(값·참조만 — 그 노드·소켓이 장면에 정말 있는지는 사이드카가 답함) */
export function editProblem(e: unknown): string | null {
  if (!e || typeof e !== 'object') return '편집이 객체가 아님'
  const x = e as SidecarEdit
  if (isStructEdit(x)) return structProblem(x)
  if (isMeshEdit(x)) return meshEditProblem(x)
  if (x.op === 'set-transform') return isText(x.object) && (x.what === 'location' || x.what === 'rotation' || x.what === 'scale') && Array.isArray(x.value) && x.value.length === 3 && x.value.every(isNum) ? null : 'set-transform: object·what(location·rotation·scale)·value[3]'
  if (!refOk((x as { ref?: unknown }).ref)) return '그룹 참조(object·modifier·group)가 없음'
  switch (x.op) {
    case 'set-input': return isText(x.node) && Number.isInteger(x.socket) && x.socket >= 0 && valueOk(x.value) && (x.out === undefined || x.out === true) ? null : 'set-input: node·socket·value'
    case 'set-interface': return isText(x.input) && valueOk(x.value) ? null : 'set-interface: input·value'
    case 'link': case 'unlink': return sockOk(x.from) && sockOk(x.to) && x.from.dir === 'out' && x.to.dir === 'in' ? null : `${x.op}: 나가는 소켓 → 들어오는 소켓`
    default: return `모르는 편집 ${(x as { op?: unknown }).op}`
  }
}

/** 되돌리는 짝이 맞는가(값 편집은 같은 자리 · 잇기는 반대 동작) */
export function inverseProblem(edit: SidecarEdit, inverse: SidecarEdit): string | null {
  if (isMeshEdit(edit) || isMeshEdit(inverse)) return isMeshEdit(edit) ? meshInverseProblem(edit, inverse) : '되돌리기가 같은 종류가 아님'
  if (isStructEdit(edit) || isStructEdit(inverse)) return isStructEdit(edit) ? structInverseProblem(edit, inverse) : '되돌리기가 같은 종류가 아님'
  const bad = editProblem(inverse); if (bad) return `되돌리기: ${bad}`
  if (edit.op === 'set-transform' || inverse.op === 'set-transform') return edit.op === 'set-transform' && inverse.op === 'set-transform' && inverse.object === edit.object && inverse.what === edit.what ? null : '되돌리기가 같은 물체의 같은 변환이 아님'
  const same = (a: GnRef, b: GnRef) => a.object === b.object && a.modifier === b.modifier && a.group === b.group && a.material === b.material
  if (!same(edit.ref, inverse.ref)) return '되돌리기가 다른 그룹을 가리킴'
  const s = (a: GnSocketRef, b: GnSocketRef) => a.node === b.node && a.socket === b.socket && a.index === b.index && a.dir === b.dir
  if (edit.op === 'set-input') return inverse.op === 'set-input' && inverse.node === edit.node && inverse.socket === edit.socket && inverse.out === edit.out ? null : '되돌리기가 같은 소켓 값이 아님'
  if (edit.op === 'set-interface') return inverse.op === 'set-interface' && inverse.input === edit.input ? null : '되돌리기가 같은 입력 값이 아님'
  const want = edit.op === 'link' ? 'unlink' : 'link'
  return inverse.op === want && s(inverse.from, edit.from) && s(inverse.to, edit.to) ? null : `되돌리기는 같은 소켓의 ${want}`
}

const mapOk = (m: unknown): m is BlendRangeMap => !!m && typeof m === 'object' && isNum((m as BlendRangeMap).inMin) && isNum((m as BlendRangeMap).inMax) && isNum((m as BlendRangeMap).outMin) && isNum((m as BlendRangeMap).outMax) && ((m as BlendRangeMap).curve === undefined || (isNum((m as BlendRangeMap).curve) && (m as BlendRangeMap).curve! > 0 && (m as BlendRangeMap).curve! <= 16))
const MEASURE_NAMES: readonly string[] = ['area', 'volume', 'vertex-count', 'bbox-height', 'location-x', 'location-y', 'location-z']
/** 잇기 모양 검사(그 트랙·모듈·입력이 정말 있는지는 실행할 때 — 없으면 그 줄만 쉼) */
export function linksProblem(l: unknown): string | null {
  if (!l || typeof l !== 'object') return 'links가 객체가 아님'
  const x = l as BlendLinkSpec
  if (!Array.isArray(x.inputs) || !Array.isArray(x.outputs) || x.inputs.length > BLEND_LIMITS.links || x.outputs.length > BLEND_LIMITS.links) return `links.inputs·outputs(배열, 각 ${BLEND_LIMITS.links}개까지)`
  const ids = new Set<string>()
  for (const [i, a] of x.inputs.entries()) {
    if (!a || !isText(a.id) || ids.has(a.id) || !refOk(a.ref) || !isText(a.input) || !mapOk(a.map) || (a.inputId !== undefined && !isText(a.inputId, 128))) return `links.inputs[${i}]`
    ids.add(a.id)
    const src = a.source as { kind?: unknown; trackId?: unknown; score?: LinkScore; material?: unknown; decayTicks?: unknown; chance?: unknown; fadeBeats?: unknown; rate?: unknown; gateLoop?: unknown; label?: unknown } | undefined
    if (src?.kind === 'step-envelope') { if (!isText(src.trackId) || (src.score !== undefined && !validScore(src.score)) || (src.material !== undefined && !BEAT_MATERIALS.some(m => m === src.material)) || (src.rate !== undefined && !(isNum(src.rate) && src.rate >= 1 / 16 && src.rate <= 16)) || (src.gateLoop !== undefined && !(Array.isArray(src.gateLoop) && src.gateLoop.length === 4 && src.gateLoop.every((v) => typeof v === 'boolean'))) || (src.chance !== undefined && !(isNum(src.chance) && src.chance >= 0 && src.chance <= 1)) || (src.fadeBeats !== undefined && !(isNum(src.fadeBeats) && src.fadeBeats >= 0 && src.fadeBeats <= 256)) || (src.decayTicks !== undefined && !(isNum(src.decayTicks) && src.decayTicks > 0 && src.decayTicks <= 1e6))) return `links.inputs[${i}].source` }
    else if (src?.kind === 'value') { if (!isText(src.label)) return `links.inputs[${i}].source` }
    else return `links.inputs[${i}].source.kind`
  }
  for (const [i, o] of x.outputs.entries()) {
    if (!o || !isText(o.id) || ids.has(o.id) || !MEASURE_NAMES.includes(o.measure) || !isText(o.object) || !mapOk(o.map) || !o.target || !isText(o.target.trackId) || !isText(o.target.moduleId) || !isText(o.target.param)) return `links.outputs[${i}]`
    ids.add(o.id)
  }
  return null
}

/** 저장 형식 검사(format.ts가 부름) */
export function blendProblem(b: unknown): string | null {
  if (!b || typeof b !== 'object') return 'blend가 객체가 아님'
  const s = b as BlendSpec
  if (!s.asset || !isText(s.asset.copy, 400) || !s.asset.source || !isText(s.asset.source.name) || !/^[0-9a-f]{64}$/.test(s.asset.source.sha256 ?? '') || typeof s.asset.blenderVersion !== 'string') return 'asset(copy·source.name·source.sha256·blenderVersion)'
  if (/^([a-zA-Z]:[\\/]|[\\/])/.test(s.asset.copy)) return 'asset.copy는 앱 관리 폴더 기준 상대 경로(원본 경로를 저장하지 않음)'
  if (s.asset.kept !== undefined && !(s.asset.kept && /^[0-9a-f]{64}$/.test(s.asset.kept.sha256 ?? '') && isText(s.asset.kept.from, 400) && !/^([a-zA-Z]:[\\/]|[\\/])/.test(s.asset.kept.from))) return 'asset.kept(sha256·from — 앱 관리 폴더 안 이름)'
  if (!Array.isArray(s.edits) || s.edits.length > BLEND_LIMITS.edits) return `edits(배열, ${BLEND_LIMITS.edits}개까지)`
  for (const [i, e] of s.edits.entries()) { const bad = editProblem(e?.edit) ?? (e ? inverseProblem(e.edit, e.inverse) : '빈 기록'); if (bad) return `edits[${i}]: ${bad}` }
  if (!Array.isArray(s.exposed) || s.exposed.length > BLEND_LIMITS.exposed) return `exposed(배열, ${BLEND_LIMITS.exposed}개까지)`
  for (const [i, x] of s.exposed.entries()) if (!isText(x?.param) || !refOk(x?.ref) || !isText(x?.input)) return `exposed[${i}]`
  if (s.links !== undefined) { const bad = linksProblem(s.links); if (bad) return bad }
  if (s.traces !== undefined) { const bad = tracesProblem(s.traces); if (bad) return bad }
  if (s.moments !== undefined) { const bad = momentsProblem(s.moments); if (bad) return bad }
  return null
}
/** 순간 기록 모양 검사 — 수는 유한, 상한 있음, 해시는 sha256 */
export function momentsProblem(t: unknown): string | null {
  if (!Array.isArray(t) || t.length > BLEND_LIMITS.moments) return `moments(배열, ${BLEND_LIMITS.moments}개까지)`
  const ids = new Set<string>(), M = BLEND_LIMITS.momentValues
  for (const [i, m] of (t as BlendMomentRecord[]).entries()) {
    if (!m || !isText(m.id) || ids.has(m.id) || !isText(m.label) || !isNum(m.tick) || m.tick < 0 || !isNum(m.beat) || !/^[0-9a-f]{64}$/.test(m.sceneHash ?? '') || !Number.isInteger(m.edits) || m.edits < 0) return `moments[${i}]`
    ids.add(m.id)
    if (!Array.isArray(m.inputs) || m.inputs.length > M || !m.inputs.every((x) => x && isText(x.param) && isNum(x.value))) return `moments[${i}].inputs`
    if (!Array.isArray(m.music) || m.music.length > M || !m.music.every((x) => x && isText(x.trackId) && isText(x.moduleId) && isText(x.param) && isNum(x.value))) return `moments[${i}].music`
    if (!Array.isArray(m.measures) || m.measures.length > M || !m.measures.every((x) => x && isText(x.object) && MEASURE_NAMES.includes(x.name) && isNum(x.value))) return `moments[${i}].measures`
    if (m.note !== undefined && !isText(m.note, 300)) return `moments[${i}].note`
  }
  return null
}
/** 명령 `blend.moments`의 인자 — 순간 기록 전체를 바꿈(null = 없앰). 실행 취소 한 칸 */
export interface BlendMomentsArgs { nodeId: string; moments: BlendMomentRecord[] | null }
export function blendMomentsOpProblem(n: GraphNode, a: BlendMomentsArgs): string | null {
  if (!n.blend) return '내장 Blender 장면 노드가 아님'
  return a.moments === null ? null : momentsProblem(a.moments)
}
/** 명령 `blend.traces`·`blend.moments` 실행(commands.ts가 부름): 검사 후 그 기록 전체를 바꿈 — 문제가 있으면 바꾸지 않고 이유 */
export function putBlendRecords(n: GraphNode, type: 'blend.traces' | 'blend.moments' | 'blend.keep', a: BlendTracesArgs | BlendMomentsArgs | BlendKeepArgs): string | null {
  if (type === 'blend.keep') { const bad = blendKeepProblem(n, a as BlendKeepArgs); if (!bad) applyBlendKeep(n, a as BlendKeepArgs); return bad } // AI-BLEND-KEEP-01
  if (type === 'blend.traces') {
    const t = a as BlendTracesArgs, bad = blendTracesOpProblem(n, t); if (bad) return `추적 기록: ${bad}`
    if (t.traces === null) delete n.blend!.traces; else n.blend!.traces = structuredClone(t.traces)
    return null
  }
  const m = a as BlendMomentsArgs, bad = blendMomentsOpProblem(n, m); if (bad) return `순간 기록: ${bad}`
  if (m.moments === null) delete n.blend!.moments; else n.blend!.moments = structuredClone(m.moments)
  return null
}
const GRADES: readonly string[] = ['structure', 'measured', 'estimated']
/** 추적 기록 모양 검사 — 등급은 세 낱말만, 줄 수·기록 수 상한 */
export function tracesProblem(t: unknown): string | null {
  if (!Array.isArray(t) || t.length > BLEND_LIMITS.traces) return `traces(배열, ${BLEND_LIMITS.traces}개까지)`
  const ids = new Set<string>()
  for (const [i, r] of (t as BlendTraceRecord[]).entries()) {
    if (!r || !isText(r.id) || ids.has(r.id) || !isText(r.object) || !Array.isArray(r.rows) || r.rows.length > BLEND_LIMITS.traceRows) return `traces[${i}]`
    ids.add(r.id)
    for (const [k, x] of r.rows.entries()) if (!x || !isText(x.id, 400) || !isText(x.from, 400) || !isText(x.to, 400) || !isText(x.medium, 20) || !GRADES.includes(x.grade) || !isText(x.why, 300)) return `traces[${i}].rows[${k}]`
    if (!r.counts || !GRADES.every((g) => Number.isInteger(r.counts[g as BlendTraceGrade]) && r.counts[g as BlendTraceGrade] >= 0)) return `traces[${i}].counts`
    if (r.note !== undefined && !isText(r.note, 300)) return `traces[${i}].note`
  }
  return null
}
/** 명령 `blend.traces`의 인자 — 추적 기록 전체를 바꿈(null = 없앰). 실행 취소 한 칸 */
export interface BlendTracesArgs { nodeId: string; traces: BlendTraceRecord[] | null }
export function blendTracesOpProblem(n: GraphNode, a: BlendTracesArgs): string | null {
  if (!n.blend) return '내장 Blender 장면 노드가 아님'
  return a.traces === null ? null : tracesProblem(a.traces)
}

/** 가져온 장면 → 작품 노드 하나: 출력 = 대표 값들 · 입력·값 = 노출 GN 숫자 입력 */
export function blendSceneNode(id: string, asset: BlendAsset, groups: { ref: GnRef; iface: GnGroupInterface[] }[], objects: string[]): GraphNode {
  const ports: Port[] = [], params: Param[] = [], exposed: BlendSpec['exposed'] = []
  for (const g of groups) for (const f of g.iface) {
    if (f.dir !== 'in' || typeof f.value !== 'number' || exposed.length >= BLEND_LIMITS.exposed) continue
    const pid = `gn:${g.ref.object}:${f.name}`.slice(0, 120)
    if (exposed.some((x) => x.param === pid)) continue
    const lo = isNum(f.min) && f.min > -1e6 ? f.min : Math.min(0, f.value), hi = isNum(f.max) && f.max < 1e6 ? f.max : Math.max(1, f.value * 2, f.value + 1)
    params.push({ id: pid, label: `${g.ref.object} · ${f.name}`, base: f.value, min: lo, max: Math.max(hi, lo + 1e-6) })
    ports.push({ id: pid, label: `${f.name} (${g.ref.object})`, direction: 'in', domain: 'control', accepts: 'multi', combine: 'control-sum' })
    exposed.push({ param: pid, ref: g.ref, input: f.name })
  }
  for (const o of objects) for (const m of BLEND_MEASURES) ports.push({ id: measurePort(o, m), label: `${o} ${MEASURE_LABEL[m]}`, direction: 'out', domain: 'control', tags: ['3D 계산 값'] })
  ports.push({ id: 'image', label: '평가 메시', direction: 'out', domain: 'image' })
  return {
    id, kind: 'visual', label: `내장 Blender 장면 · ${asset.source.name}`, mock: false,
    effects: ['external-read', 'external-write'], tags: ['Blender', '내장', 'Geometry Nodes'],
    ports, params, feedthrough: [],
    blend: { asset: structuredClone(asset), edits: [], exposed },
  }
}

/**
 * 사이드카를 작품 기록에 맞추는 길: 지난번 보낸 기록(sent)과 지금 기록(now)을 비교해
 *  - 앞이 같고 now가 더 길면 → 새 편집만 보냄 · 앞이 같고 now가 짧으면(Undo) → 빠진 것의 되돌리기를 거꾸로 보냄
 *  - 그 밖(다른 작품·Redo 뒤 갈림 등) → 사본을 다시 열고 처음부터 다시 적용
 */
export type BlendSync = { kind: 'none' } | { kind: 'apply'; edits: SidecarEdit[] } | { kind: 'reopen'; edits: SidecarEdit[] }
export function syncPlan(sent: readonly BlendJournalEntry[], now: readonly BlendJournalEntry[]): BlendSync {
  const key = (e: BlendJournalEntry) => JSON.stringify(e.edit)
  let i = 0; while (i < sent.length && i < now.length && key(sent[i]!) === key(now[i]!)) i++
  if (i === sent.length && i === now.length) return { kind: 'none' }
  if (i === sent.length) return { kind: 'apply', edits: now.slice(i).map((e) => e.edit) }
  if (i === now.length) return { kind: 'apply', edits: sent.slice(i).map((e) => e.inverse).reverse() }
  return { kind: 'reopen', edits: now.map((e) => e.edit) }
}

/** 노출 입력 값(param base) → 사이드카 set-interface 편집(기록에 넣지 않음 — 값은 param이 진실) */
export function interfaceEdits(node: GraphNode & { blend: BlendSpec }, values: (paramId: string) => number): SidecarEdit[] {
  return node.blend.exposed.map((x) => ({ op: 'set-interface', ref: x.ref, input: x.input, value: values(x.param) }))
}

/** 명령 `blend.edit`의 인자 */
export interface BlendEditArgs { nodeId: string; edit: SidecarEdit; inverse: SidecarEdit }
/** 명령 검사: 내장 장면 노드인가 · 편집·되돌리기 모양 · 기록 상한 */
export function blendOpProblem(n: GraphNode, a: BlendEditArgs): string | null {
  if (!n.blend) return '내장 Blender 장면 노드가 아님'
  if (n.blend.edits.length >= BLEND_LIMITS.edits) return `편집 기록이 가득(${BLEND_LIMITS.edits})`
  return editProblem(a.edit) ?? inverseProblem(a.edit, a.inverse)
}

/**
 * AI-BLEND-KEEP-01(R4 남은 일 5번): 명령 `blend.keep`의 인자 — AI가 Blender MCP로 고친 장면을 앱이 떠 둔 **새 사본**을 이 장면 노드의 사본으로.
 * 그 사본에는 지금까지의 편집 기록도 이미 들어 있으므로 기록은 비운다(다시 열 때 두 번 적용하지 않게). 원본 지문(source)은 그대로.
 * 실행 취소 한 칸 = 예전 사본 + 예전 기록(사이드카가 예전 사본을 다시 열고 기록을 다시 적용 — MCP 고침 전으로).
 */
export interface BlendKeepArgs { nodeId: string; copy: string; sha256: string }
export function blendKeepProblem(n: GraphNode, a: BlendKeepArgs): string | null {
  if (!n.blend) return '내장 Blender 장면 노드가 아님'
  if (!isText(a.copy, 400) || !/^[A-Za-z0-9][A-Za-z0-9._-]*\.blend$/.test(a.copy)) return 'copy는 앱 관리 폴더 안 .blend 이름'
  if (typeof a.sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(a.sha256)) return 'sha256(64자 16진)'
  if (a.copy === n.blend.asset.copy) return '이미 그 사본이에요'
  return null
}
export function applyBlendKeep(n: GraphNode, a: BlendKeepArgs): void {
  const b = n.blend!
  b.asset = { ...b.asset, copy: a.copy, kept: { sha256: a.sha256, from: b.asset.copy } }
  b.edits = []
}

/** 명령 `blend.links`의 인자 — 잇기 전체를 바꿈(null = 잇기 없앰). 실행 취소 한 칸 */
export interface BlendLinksArgs { nodeId: string; links: BlendLinkSpec | null }
export function blendLinksOpProblem(n: GraphNode, a: BlendLinksArgs): string | null {
  if (!n.blend) return '내장 Blender 장면 노드가 아님'
  return a.links === null ? null : linksProblem(a.links)
}
