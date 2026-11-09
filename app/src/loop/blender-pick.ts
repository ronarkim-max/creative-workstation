/**
 * PK-06 결과 화면의 Blender 그림 위에서 실제 Blender 물체 고르기(읽기만 — Blender를 바꾸지 않음).
 * 다리(integrations/blender_bridge.py, PK-06 블록)가 **그 장**을 그린 3D 화면의 실제 보기·투영 행렬로 광선을 쏘고, 평가된 모양(depsgraph)에
 * 물체마다 로컬 공간으로 맞춘 뒤, 맞은 물체의 원래 경로와 그 모양을 만든 것(모디파이어·Geometry Nodes 입력·드라이버·부모·제약·키프레임·재질)을
 * 원인 후보로 답한다. 이 파일은 ① 클릭 → 다리에 보낼 요청 ② 다리 답(믿지 않는 입력) → SelectionReply(PK-05 계약)와 사람이 읽는 문장.
 * 다리는 코드만 보내고(언어 없음) 문장은 여기서 — 모르면 모른다고, 추정은 추정이라고.
 *
 * 장 번호: 앱 화면이 센 번호(data-frame-id)는 데스크톱이 렌더러로 넘기기 전에 버린 장(latestOnly)을 세지 않아 다리 번호와 다를 수 있다.
 * 그래서 다리 번호와 같은 데스크톱 쪽 번호(data-frame-bridge-id — 그 연결의 CWR1 순서)가 있을 때만 묻는다(없으면 모른다고).
 * 데스크톱이 그 번호를 넘기는 길·묻는 IPC는 총괄 파일 → `docs/working/parallel/requests/PK-06-blender-pick.md`.
 */
import type { Access, EvidenceGrade } from './executor-contract.ts'
import type { Project } from '../model/types.ts'
import { framePixel, type FrameManifest, type SelectionCandidate, type SelectionQuery, type SelectionReply } from './selection-contract.ts'

/**
 * PK-06: 데스크톱이 그 연결에서 받은 CWR1 순서(= Blender 다리가 보낸 장 번호, 데스크톱이 렌더러로 넘기기 전에 버린 장도 셈)와 데스크톱 연결 번호.
 * 앱이 센 frameId는 데스크톱이 버린 장을 세지 않아 다리 번호와 다를 수 있다 — 고르기는 이 번호로 "그 장"을 묻는다. 데스크톱이 안 넘기면 없음
 * (요청 PK-06-blender-pick: connections.cjs onRaw에 seq·session).
 */
export interface FrameMeta { bridgeId: number; session: number }
export function frameMeta(frame: unknown): FrameMeta | undefined {
  const f = frame as { seq?: unknown; session?: unknown } | null
  const bridgeId = f?.seq, session = f?.session
  return typeof bridgeId === 'number' && Number.isInteger(bridgeId) && bridgeId > 0 && typeof session === 'number' && Number.isInteger(session) && session > 0 ? { bridgeId, session } : undefined
}
/** 다리에 보낼 고르기 요청(CWC1 {"pick": …}) + 그 장이 어느 데스크톱 연결의 것인가(연결이 바뀌면 데스크톱이 묻지 않고 거절) */
export interface BlenderPickRequest { frameId: number; session: number; u: number; v: number }

/** Blender 그림 canvas의 data-*(external-picture.tsx가 장마다 씀) */
export interface BlenderFrameData { frameSize?: string; frameId?: string; frameAt?: string; frameView?: string; frameBridgeId?: string; frameDesktopSession?: string }

/** 클릭 한 번: 묻을 수 있으면 request, 아니면 unknown(이유). query는 언제나(계약 모양) */
export function blenderPickAt(data: BlenderFrameData, W: number, H: number, x: number, y: number): { query: SelectionQuery; request?: BlenderPickRequest; unknown?: string } {
  const fs = data.frameSize?.split('x').map(Number)
  const empty: SelectionQuery = { kind: 'pixel', frame: { source: 'blender', frameId: 0, width: 0, height: 0, view: { x: 0, y: 0, w: 0, h: 0 }, receivedAt: 0 }, x, y }
  if (!fs || fs.length !== 2 || !(fs[0]! > 0 && fs[1]! > 0) || !(W > 0 && H > 0)) return { query: empty, unknown: 'Blender 그림이 아직 없어요' }
  const [fw, fh] = fs as [number, number]
  // 그림 영역: external-picture가 쓴 실제 영역(CSS px)을 먼저, 없으면 같은 contain 계산
  const v = data.frameView?.split(',').map(Number)
  const s = Math.min(W / fw, H / fh)
  const view = v && v.length === 4 && v.every(Number.isFinite) && v[2]! > 0 && v[3]! > 0 ? { x: v[0]!, y: v[1]!, w: v[2]!, h: v[3]! } : { x: (W - fw * s) / 2, y: (H - fh * s) / 2, w: fw * s, h: fh * s }
  const at = Number(data.frameAt)
  const frame: FrameManifest = { source: 'blender', frameId: Number(data.frameId) || 0, width: fw, height: fh, view, receivedAt: Number.isFinite(at) && data.frameAt ? at : 0 }
  const session = Number(data.frameDesktopSession)
  if (Number.isInteger(session) && session > 0) frame.session = session
  const query: SelectionQuery = { kind: 'pixel', frame, x, y }
  if (!framePixel(frame, x, y)) return { query, unknown: '그림 밖(빈 테두리)을 골랐어요' }
  const bridgeId = Number(data.frameBridgeId)
  if (!(Number.isInteger(bridgeId) && bridgeId > 0 && Number.isInteger(session) && session > 0)) {
    return { query, unknown: '이 그림이 Blender의 몇 번째 장인지 앱이 몰라 그 장을 고를 수 없어요(데스크톱이 장 번호를 아직 넘기지 않음)' }
  }
  return { query, request: { frameId: bridgeId, session, u: (x - view.x) / view.w, v: (y - view.y) / view.h } }
}

export type BlenderPickKind = 'object' | 'instance' | 'instance-host' | 'instance-source' | 'modifier' | 'gn-input' | 'gn-object' | 'driver' | 'driver-reads' | 'animation' | 'parent' | 'constraint' | 'shape-keys' | 'material' | 'behind'
const KINDS: ReadonlySet<string> = new Set<BlenderPickKind>(['object', 'instance', 'instance-host', 'instance-source', 'modifier', 'gn-input', 'gn-object', 'driver', 'driver-reads', 'animation', 'parent', 'constraint', 'shape-keys', 'material', 'behind'])
const GRADES: ReadonlySet<string> = new Set<EvidenceGrade>(['SOURCE_VERIFIED', 'RUNTIME_OBSERVED', 'EXPERIMENT_SUPPORTED', 'RECONSTRUCTED', 'HYPOTHESIS', 'UNAVAILABLE'])
const ACCESS: ReadonlySet<string> = new Set<Access>(['NATIVE_EDITABLE', 'ADAPTER_ADDRESSABLE', 'OBSERVABLE_ONLY', 'BAKED_ONLY'])

/** 패널이 묶어 보이는 한 줄(무엇 · 이름 · 경로 · 계약 후보) */
export interface BlenderPickItem { kind: BlenderPickKind; name: string; path?: string; candidate: SelectionCandidate }
export interface BlenderPickResult {
  reply: SelectionReply
  items: BlenderPickItem[]
  /** 맞은 자리(세계 좌표·면·거리 — 다리가 잰 것) */
  hit?: { object: string; path?: string; face: number; location: [number, number, number]; normal: [number, number, number]; distance: number; basis: string }
  /** 그 장: 몇 ms 전·장면 프레임·보기 종류·카메라(그때/지금) */
  frame?: { ageMs: number; sceneFrame: number; nowFrame: number; view: string; camera: string | null; cameraNow: string | null }
  /** 다리가 아무것도 바꾸지 않았다고 답했나 */
  readOnly: boolean
}

type Rec = Record<string, unknown>
const isRec = (v: unknown): v is Rec => typeof v === 'object' && v !== null && !Array.isArray(v)
const str = (v: unknown, max = 200): string => (typeof v === 'string' ? v.slice(0, max) : typeof v === 'number' && Number.isFinite(v) ? String(v) : '')
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null)
const vec = (v: unknown): [number, number, number] | null => (Array.isArray(v) && v.length === 3 && v.every((x) => typeof x === 'number' && Number.isFinite(x)) ? [v[0], v[1], v[2]] : null)
const fmt = (v: unknown): string => {
  if (typeof v === 'number') return String(Math.round(v * 1e4) / 1e4)
  if (typeof v === 'boolean') return v ? '켬' : '끔'
  if (typeof v === 'string') return `'${v.slice(0, 60)}'`
  if (isRec(v) && typeof v.id === 'string') return `${v.id.slice(0, 60)}(${str(v.kind, 24) || 'ID'})`
  if (Array.isArray(v)) return `(${v.slice(0, 4).map(fmt).join(', ')})`
  return ''
}

const TYPE_NAMES: Record<string, string> = { CURVE: '곡선', SURFACE: 'NURBS 면', FONT: '글자', META: '메타볼', CURVES: '털(Curves)', POINTCLOUD: '점 구름', VOLUME: '볼륨', GPENCIL: '그리스 펜슬', GREASEPENCIL: '그리스 펜슬' }

/** 다리가 모른다고 한 이유(코드) → 문장 */
export function unknownText(u: Rec, frameId?: number): string {
  const code = str(u.code, 40)
  switch (code) {
    case 'bad-request': return '고르기 요청 모양이 맞지 않아요(앱과 Blender 다리의 판이 다를 수 있어요)'
    case 'not-sent': return `Blender가 아직 그 장${frameId ? `(${frameId})` : ''}을 보내지 않았어요(마지막 ${num(u.latest) ?? 0}장)`
    case 'too-old': return `너무 오래된 장이에요 — Blender는 최근 ${num(u.kept) ?? '?'}장(${num(u.oldest) ?? '?'}~${num(u.latest) ?? '?'})만 기억해요. 다시 눌러 주세요`
    case 'file': return 'Blender에서 다른 파일을 연 뒤라 그 장의 물체는 지금 파일에 없어요 — 새 그림에서 다시 눌러 주세요'
    case 'scene': return `그 장 뒤에 장면이 바뀌었어요(${str(u.then, 64)} → ${str(u.now, 64)}) — 그 장의 물체가 아니어서 고르지 않았어요`
    case 'record-failed': return `Blender가 그 장을 고르기용으로 기억하지 못했어요(${str(u.error, 120)})`
    case 'view-matrix': return '그 장의 보기 행렬을 되돌릴 수 없어요(크기 0인 보기 등)'
    case 'no-depsgraph': return '이 Blender에서 평가된 장면(depsgraph)을 읽을 수 없어요'
    case 'nothing-hit': return '그 자리에는 Blender 표면이 없어요(배경·빛·카메라·빈 곳)'
    case 'unsupported': return `그 자리의 ${TYPE_NAMES[str(u.type, 24)] ?? str(u.type, 24)} ${str(u.object, 80)}은(는) 아직 고를 수 없어요(지금은 메시 표면만) — 구조에서 직접 보세요`
    default: return `Blender가 고르지 못했어요(${code || '이유 없음'})`
  }
}

const BASIS: Record<string, string> = {
  'same-frame': '그 장과 같은 장면에서 쏨',
  'rigid-replay': '그 장 뒤에 자리만 바뀌어 그 장의 자리로 되돌려 쏨(모양은 지금 것 — 모양이 시간에 따라 안 바뀌는 물체)',
  'now-shape': '그 장 뒤에 모양이 바뀌었을 수 있어 지금 모양으로 쏨 — 그 장에 보이던 것과 다를 수 있음',
  'new-since': '그 장 뒤에 생긴 물체 — 그 장에는 없었음',
  'removed-since': '그 장에 있던 물체가 지금은 없어 그것이 앞을 가렸는지 모름',
}
const SHAPE_WHY: Record<string, string> = { modifiers: '모디파이어', drivers: '드라이버', 'shape-keys': '모양 키', armature: '뼈대', instance: '인스턴스 자리는 장마다 기록하지 않음' }

function noteText(n: Rec): { text: string; uncertain: boolean } | null {
  const code = str(n.code, 40)
  switch (code) {
    case 'scene-renamed': return { text: `장면 이름이 그 장 뒤에 바뀜(${str(n.then, 64)} → ${str(n.now, 64)})`, uncertain: false }
    case 'paths-fresh': return { text: '경로는 앱이 곧 받을 새 구조 기준(파일을 연 직후)', uncertain: false }
    case 'instances-truncated': return { text: `인스턴스 ${num(n.limit) ?? '?'}개까지만 봤어요 — 그 뒤의 것이 앞에 있었을 수 있어요`, uncertain: true }
    case 'objects-truncated': return { text: `물체 ${num(n.limit) ?? '?'}개가 넘는 장면 — 그 뒤 물체는 그 장의 자리를 기록하지 않았어요`, uncertain: true }
    case 'see-through': return { text: '엑스레이·와이어프레임 보기라 앞 물체 뒤의 것도 보였을 수 있어요', uncertain: true }
    case 'unsupported-in-front': return { text: `앞에 ${TYPE_NAMES[str(n.type, 24)] ?? str(n.type, 24)} ${str(n.object, 80)}이(가) 있어 그것이 가렸을 수 있어요(곡선 등은 아직 못 맞춤)`, uncertain: true }
    case 'now-shape': case 'new-since': case 'removed-since': case 'rigid-replay': {
      const parts: string[] = []
      if (n.time === true) parts.push('장면 프레임이 바뀜')
      if (num(n.moved)) parts.push(`물체 ${n.moved}개 움직임`)
      if (num(n.added)) parts.push(`물체 ${n.added}개 생김`)
      if (num(n.removed)) parts.push(`물체 ${n.removed}개 없어짐`)
      if (num(n.edits)) parts.push(`앱이 Blender를 ${n.edits}번 고침`)
      if (num(n.shapes)) parts.push('값·모디파이어가 바뀜')
      const why = Array.isArray(n.why) ? n.why.map((w) => SHAPE_WHY[str(w, 20)] ?? str(w, 20)).filter(Boolean) : []
      return { text: `그 장 뒤에 ${parts.join(' · ') || '장면이 바뀜'}${why.length ? ` (모양이 바뀔 수 있는 까닭: ${why.join('·')})` : ''}`, uncertain: code !== 'rigid-replay' }
    }
    default: return null
  }
}

function whyOf(kind: BlenderPickKind, name: string, f: Rec): string {
  switch (kind) {
    case 'object': {
      const ro = f.readOnly === 'linked' ? ' · 다른 파일에서 링크한 물체라 이 파일에서 못 고쳐요(읽기만)' : f.readOnly === 'override' ? ' · 라이브러리 재정의 물체' : ''
      return `맞은 물체 ${name} · 면 ${num(f.face) ?? '?'}(${f.faceOf === 'evaluated' ? '모디파이어 뒤 모양의 면 — 원래 메시 면 번호와 다를 수 있음' : '원래 메시 면'}) · ${BASIS[str(f.basis, 20)] ?? ''}${ro}`
    }
    case 'instance': {
      const pid = Array.isArray(f.persistentId) ? f.persistentId.filter((x) => typeof x === 'number').join('.') : ''
      const src = str(f.source, 80)
      return `인스턴스(복제) · ${src ? `원본 물체 ${src}` : '이름 없는 모양 — 인스턴스라 원래 물체를 정확히 모름'} · 만든 물체 ${str(f.host, 80) || '모름'}${pid ? ` · 번호 ${pid}` : ''} · 복제 하나는 직접 못 고쳐요(만든 쪽을 고침)`
    }
    case 'instance-host': return `${name} — 이 복제를 만든 물체(Geometry Nodes·입자). 고치려면 여기`
    case 'instance-source': return `${name} — 복제의 원본 모양 물체`
    case 'modifier': return `모디파이어 ${num(f.index) ?? '?'}/${num(f.of) ?? '?'} ${name}(${str(f.type, 32)})${f.enabled === false ? ' · 보기에서 꺼짐(이 그림에는 안 쓰임)' : ' — 이 면의 모양을 바꿈'}`
    case 'gn-input': {
      if (f.group === null) return `Geometry Nodes ${str(f.modifier, 64)}에 노드 그룹이 없어요`
      const value = 'value' in f ? fmt(f.value) : ''
      return `Geometry Nodes 입력 ${name}${value ? ` = ${value}` : ''}${f.attribute ? ` · 속성 '${str(f.attribute, 64)}'에서 읽음` : ''} (${str(f.group, 64)} · ${str(f.modifier, 64)}) — 앱에서는 아직 못 고쳐요, Blender에서 직접`
    }
    case 'gn-object': return `${name} — Geometry Nodes 입력 ${str(f.input, 64)}이(가) 쓰는 물체`
    case 'driver': {
      const reads = Array.isArray(f.reads) ? f.reads.map((r) => str(r, 64)).filter(Boolean) : []
      return `드라이버 ${str(f.expression, 120)} → ${name}${reads.length ? ` (읽는 것: ${reads.join(', ')})` : ''} — 식은 Blender에서 고쳐요`
    }
    case 'driver-reads': return `${name} — 드라이버 ${str(f.driver, 80)}이(가) 읽는 물체`
    case 'animation': {
      const ch = Array.isArray(f.channels) ? f.channels.map((c) => str(c, 40)).filter(Boolean) : []
      return `키프레임 움직임: ${ch.length ? ch.join(', ') : '있음(채널은 못 읽음)'}`
    }
    case 'parent': return `부모 ${name}${(num(f.depth) ?? 1) > 1 ? `(${f.depth}단계 위)` : ''} — 이 물체의 자리를 함께 정함`
    case 'constraint': return `제약 ${name}(${str(f.type, 32)})${f.target ? ` · 대상 ${str(f.target, 64)}` : ''} — 자리·방향을 정함`
    case 'shape-keys': return `모양 키 ${num(f.count) ?? '?'}개 — 모양을 섞음`
    case 'material': return `이 면의 재질 ${name}${num(f.nodes) ? ` · 셰이더 노드 ${f.nodes}개` : ''} — 어느 노드가 이 색을 만들었는지는 아직 몰라요`
    case 'behind': return `${name} — 그 뒤에 가려짐(${num(f.distance)?.toFixed(2) ?? '?'}) · 재질이 투명하면 보였을 수 있음(투명도는 확인 안 함)`
  }
}

/** 묻지 못했을 때(빈 테두리·장 번호 없음·이 실행본에 고르기 IPC 없음): 이유만 있는 결과 */
export function blenderPickUnknown(query: SelectionQuery, why: string): BlenderPickResult {
  return { reply: { query, candidates: [], unknown: why }, items: [], readOnly: true }
}

/** 데스크톱 답(EXT-ACK: status·detail·data) → 결과. data는 Blender 다리가 보낸 것 — 모양을 하나씩 확인(믿지 않음) */
export function blenderPickResult(query: SelectionQuery, answer: { status: string; detail?: string; data?: unknown }, project?: Project): BlenderPickResult {
  const fail = (why: string): BlenderPickResult => blenderPickUnknown(query, why)
  if (answer.status === 'not-connected') return fail('Blender가 이어져 있지 않아요')
  if (answer.status !== 'applied') return fail(answer.detail ? `Blender가 답하지 않았어요 · ${answer.detail.slice(0, 200)}` : `Blender가 답하지 않았어요(${answer.status})`)
  const d = answer.data
  if (!isRec(d) || d.v !== 1) return fail('Blender 다리가 고르기를 모르는 옛 판이에요(설치 스크립트를 다시 실행)')
  const readOnly = d.readOnly === true
  const frameId = num(d.frameId) ?? undefined
  if (isRec(d.unknown)) return { ...fail(unknownText(d.unknown, frameId)), readOnly }
  const raw = Array.isArray(d.candidates) ? d.candidates.slice(0, 80) : []
  const items: BlenderPickItem[] = []
  for (const c of raw) {
    if (!isRec(c) || typeof c.kind !== 'string' || !KINDS.has(c.kind)) continue
    const kind = c.kind as BlenderPickKind, name = str(c.name, 128), path = typeof c.path === 'string' && c.path ? c.path.slice(0, 256) : undefined
    const evidence = (typeof c.evidence === 'string' && GRADES.has(c.evidence) ? c.evidence : 'UNAVAILABLE') as EvidenceGrade
    const access = (typeof c.access === 'string' && ACCESS.has(c.access) ? c.access : 'OBSERVABLE_ONLY') as Access
    const candidate: SelectionCandidate = { owner: { engineId: 'blender', access, readPermission: true, writePermission: c.write === true && access !== 'OBSERVABLE_ONLY' }, evidence, why: whyOf(kind, name, isRec(c.facts) ? c.facts : {}) }
    if (path) candidate.owner.objectPath = path
    const w = num(c.weight)
    if (w !== null && w >= 0 && w <= 1) candidate.weight = w
    // 작품 그래프에 그 Blender 경로를 받는/보내는 노드가 있으면 그 노드(앱 안에서 바로 고칠 곳)
    const node = path && project ? project.composition.nodeOrder.find((id) => { const e = project.composition.nodes[id]?.external; return e?.program === 'blender' && e.path === path }) : undefined
    if (node) candidate.nodeId = node
    items.push({ kind, name, ...(path ? { path } : {}), candidate })
  }
  const notes = (Array.isArray(d.notes) ? d.notes : []).filter(isRec).map(noteText).filter((n): n is { text: string; uncertain: boolean } => n !== null)
  if (!items.length) return { ...fail('Blender가 후보 없이 답했어요(다리 판을 확인)'), readOnly }
  const info = notes.filter((n) => !n.uncertain).map((n) => n.text)
  if (info.length) items[0]!.candidate.why += ` · ${info.join(' · ')}`
  const candidates = items.map((i) => i.candidate)
  const reply: SelectionReply = { query, candidates }
  const doubts = notes.filter((n) => n.uncertain).map((n) => n.text)
  if (doubts.length) reply.ambiguous = doubts.join(' · ')
  else if (candidates.length > 1 && candidates.every((c) => c.weight === undefined)) reply.ambiguous = '맞은 물체를 하나로 확정하지 못했어요(근거 등급을 보세요)'
  const result: BlenderPickResult = { reply, items, readOnly }
  if (isRec(d.hit)) {
    const h = d.hit, location = vec(h.location), normal = vec(h.normal)
    if (location && normal) result.hit = { object: str(h.object, 128), ...(typeof h.path === 'string' ? { path: h.path.slice(0, 256) } : {}), face: num(h.face) ?? -1, location, normal, distance: num(h.distance) ?? 0, basis: str(h.basis, 20) }
  }
  if (isRec(d.frame)) {
    const f = d.frame
    result.frame = { ageMs: num(f.ageMs) ?? 0, sceneFrame: num(f.sceneFrame) ?? 0, nowFrame: num(f.nowFrame) ?? 0, view: str(f.view, 16), camera: typeof f.camera === 'string' ? f.camera.slice(0, 64) : null, cameraNow: typeof f.cameraNow === 'string' ? f.cameraNow.slice(0, 64) : null }
  }
  return result
}

export const KIND_GROUP: Record<BlenderPickKind, 'hit' | 'lineage' | 'cause' | 'behind'> = {
  object: 'hit', instance: 'hit', 'instance-host': 'lineage', 'instance-source': 'lineage', modifier: 'cause', 'gn-input': 'cause', 'gn-object': 'cause',
  driver: 'cause', 'driver-reads': 'cause', animation: 'cause', parent: 'cause', constraint: 'cause', 'shape-keys': 'cause', material: 'cause', behind: 'behind',
}
