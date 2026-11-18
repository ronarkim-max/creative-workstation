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

/*
 * 사이드카 계약(loop/blend-sidecar.ts — 정본, 바꾸지 않음)과 **같은 모양**의 작품 쪽 형식. 층 규칙(model은 아래층 — loop를 보지 않음) 때문에 여기 다시 적고,
 * 두 쪽이 서로 들어맞는지는 app/blend-client.ts의 형식 검사(BlendContractCheck)가 컴파일 때 확인한다 — 계약이 바뀌면 거기서 빌드가 깨짐.
 */
export interface GnRef { object: string; modifier: string; group: string }
export interface GnSocketRef { node: string; socket: string; dir: 'in' | 'out'; index: number }
export interface GnGroupInterface { name: string; index: number; type: string; dir: 'in' | 'out'; value?: number | number[] | boolean | null; min?: number; max?: number }
export type SidecarEdit =
  | { op: 'set-input'; ref: GnRef; node: string; socket: number; value: number | number[] | boolean }
  | { op: 'set-interface'; ref: GnRef; input: string; value: number | number[] | boolean }
  | { op: 'link'; ref: GnRef; from: GnSocketRef; to: GnSocketRef }
  | { op: 'unlink'; ref: GnRef; from: GnSocketRef; to: GnSocketRef }
export type MeasureName = 'area' | 'volume' | 'vertex-count' | 'bbox-height' | 'location-x' | 'location-y' | 'location-z'
type Measure = { name: MeasureName }
export interface BlendAsset { copy: string; source: { name: string; sha256: string }; blenderVersion: string }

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
}
export type BlendTraceGrade = 'structure' | 'measured' | 'estimated'
export interface BlendTraceRecord { id: string; object: string; rows: { id: string; from: string; to: string; medium: string; grade: BlendTraceGrade; why: string }[]; counts: Record<BlendTraceGrade, number>; note?: string }
/** loop/blend-link.ts의 RangeMap·BlendLinks와 같은 모양(층 규칙 때문에 다시 적음 — blend-client.ts가 컴파일 때 대조) */
export interface BlendRangeMap { inMin: number; inMax: number; outMin: number; outMax: number; curve?: number }
export const BEAT_MATERIALS = ['envelope', 'rate-of-change', 'accumulation', 'period', 'density'] as const
export type BeatMaterial = typeof BEAT_MATERIALS[number]
export interface BlendLinkSpec {
  inputs: { id: string; source: { kind: 'step-envelope'; trackId: string; score?: LinkScore; material?: BeatMaterial; decayTicks?: number; chance?: number; fadeBeats?: number; rate?: number; gateLoop?: boolean[] } | { kind: 'value'; label: string }; ref: GnRef; input: string; map: BlendRangeMap }[]
  outputs: { id: string; measure: MeasureName; object: string; target: { trackId: string; moduleId: string; param: string }; map: BlendRangeMap }[]
}

export const BLEND_LIMITS = { edits: 5000, exposed: 32, links: 32, traces: 8, traceRows: 96 } as const
export const BLEND_MEASURES: readonly Measure['name'][] = ['area', 'bbox-height', 'location-z', 'vertex-count']
export const MEASURE_LABEL: Record<Measure['name'], string> = { area: '면적', volume: '부피', 'vertex-count': '정점 수', 'bbox-height': '높이', 'location-x': '위치 x', 'location-y': '위치 y', 'location-z': '위치 z' }
/** 출력 포트 id: 대표 값마다 하나(물체 이름까지 — 여러 물체) */
export const measurePort = (object: string, name: Measure['name']) => `m:${object}:${name}`
export const isBlendNode = (n: GraphNode | undefined): n is GraphNode & { blend: BlendSpec } => !!n?.blend

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const isText = (v: unknown, max = 200): v is string => typeof v === 'string' && v.length > 0 && v.length <= max
const refOk = (r: unknown): r is GnRef => !!r && typeof r === 'object' && isText((r as GnRef).object) && isText((r as GnRef).modifier) && isText((r as GnRef).group)
const sockOk = (s: unknown): s is GnSocketRef => !!s && typeof s === 'object' && isText((s as GnSocketRef).node) && isText((s as GnSocketRef).socket) && ((s as GnSocketRef).dir === 'in' || (s as GnSocketRef).dir === 'out') && Number.isInteger((s as GnSocketRef).index) && (s as GnSocketRef).index >= 0
const valueOk = (v: unknown) => typeof v === 'boolean' || isNum(v) || (Array.isArray(v) && v.length >= 1 && v.length <= 4 && v.every(isNum))

/** 편집 하나의 모양 검사(값·참조만 — 그 노드·소켓이 장면에 정말 있는지는 사이드카가 답함) */
export function editProblem(e: unknown): string | null {
  if (!e || typeof e !== 'object') return '편집이 객체가 아님'
  const x = e as SidecarEdit
  if (!refOk((x as { ref?: unknown }).ref)) return '그룹 참조(object·modifier·group)가 없음'
  switch (x.op) {
    case 'set-input': return isText(x.node) && Number.isInteger(x.socket) && x.socket >= 0 && valueOk(x.value) ? null : 'set-input: node·socket·value'
    case 'set-interface': return isText(x.input) && valueOk(x.value) ? null : 'set-interface: input·value'
    case 'link': case 'unlink': return sockOk(x.from) && sockOk(x.to) && x.from.dir === 'out' && x.to.dir === 'in' ? null : `${x.op}: 나가는 소켓 → 들어오는 소켓`
    default: return `모르는 편집 ${(x as { op?: unknown }).op}`
  }
}

/** 되돌리는 짝이 맞는가(값 편집은 같은 자리 · 잇기는 반대 동작) */
export function inverseProblem(edit: SidecarEdit, inverse: SidecarEdit): string | null {
  const bad = editProblem(inverse); if (bad) return `되돌리기: ${bad}`
  const same = (a: GnRef, b: GnRef) => a.object === b.object && a.modifier === b.modifier && a.group === b.group
  if (!same(edit.ref, inverse.ref)) return '되돌리기가 다른 그룹을 가리킴'
  const s = (a: GnSocketRef, b: GnSocketRef) => a.node === b.node && a.socket === b.socket && a.index === b.index && a.dir === b.dir
  if (edit.op === 'set-input') return inverse.op === 'set-input' && inverse.node === edit.node && inverse.socket === edit.socket ? null : '되돌리기가 같은 소켓 값이 아님'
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
    if (!a || !isText(a.id) || ids.has(a.id) || !refOk(a.ref) || !isText(a.input) || !mapOk(a.map)) return `links.inputs[${i}]`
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
  if (!Array.isArray(s.edits) || s.edits.length > BLEND_LIMITS.edits) return `edits(배열, ${BLEND_LIMITS.edits}개까지)`
  for (const [i, e] of s.edits.entries()) { const bad = editProblem(e?.edit) ?? (e ? inverseProblem(e.edit, e.inverse) : '빈 기록'); if (bad) return `edits[${i}]: ${bad}` }
  if (!Array.isArray(s.exposed) || s.exposed.length > BLEND_LIMITS.exposed) return `exposed(배열, ${BLEND_LIMITS.exposed}개까지)`
  for (const [i, x] of s.exposed.entries()) if (!isText(x?.param) || !refOk(x?.ref) || !isText(x?.input)) return `exposed[${i}]`
  if (s.links !== undefined) { const bad = linksProblem(s.links); if (bad) return bad }
  if (s.traces !== undefined) { const bad = tracesProblem(s.traces); if (bad) return bad }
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

/** 명령 `blend.links`의 인자 — 잇기 전체를 바꿈(null = 잇기 없앰). 실행 취소 한 칸 */
export interface BlendLinksArgs { nodeId: string; links: BlendLinkSpec | null }
export function blendLinksOpProblem(n: GraphNode, a: BlendLinksArgs): string | null {
  if (!n.blend) return '내장 Blender 장면 노드가 아님'
  return a.links === null ? null : linksProblem(a.links)
}
