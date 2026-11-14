/**
 * 외부 조각 (VISUAL-01-Q A안 A2 / LIB-EXT, 2026-11-04 사용자 승인).
 *
 * 외부 프로그램(TD·Blender)의 실제 생성 구조에서 사람이 고른 단계(+ 사람이 함께 넣기로 고른 위쪽 단계)를
 * **우리 형식**으로 라이브러리에 보관한다: 각 단계의 종류·바뀐 값·식·안쪽 연결, 그리고 조각 밖과 이어지던
 * 자리(Interface, CUT-01). 원본 파일·디컴파일 없음 — 공개 API로 읽은 스냅숏에서만 만든다.
 */
import { tdUpstream, type TdOp, type TdPar, type TdStructure } from './td-structure.ts'
import { cleanKnowledge, type KnowledgeRecord } from './blend-toe-knowledge.ts'

export const MAX_EXTERNAL_OPS = 120
export const MAX_THUMB_CHARS = 64 * 1024

/** 조각 밖과 이어지던 자리: 꽂을 때 무엇에 이어 줄지 정하는 곳. */
export interface ExternalSocket { kind: 'input' | 'ref'; from: string; to: string }

export type ExternalSource = 'td' | 'blender' | 'max' | 'ableton'
export const EXTERNAL_SOURCE_NAME: Record<ExternalSource, string> = { td: 'TouchDesigner', blender: 'Blender', max: 'Max', ableton: 'Ableton Live' }
/** 꽂을 수 있는 프로그램(다시 만드는 다리가 있는 것). Max·Live 조각은 보관·비교·값 읽기까지 */
export const PLUGGABLE_SOURCE = (s: ExternalSource): s is 'td' | 'blender' => s === 'td' || s === 'blender'
export interface ExternalItem {
  id: string
  kind: 'external'
  /** EXT-TEAR-ANY(R3): Max 상자·Live 장치/트랙/클립 단계도 뜯어 보관한다 — 꽂기는 TD·Blender만(그 밖은 이유를 말함) */
  source: ExternalSource
  name: string
  nameEdited: boolean
  folder: string
  tags: string[]
  createdAt: number
  /** 사람이 고른 단계(이 조각의 출력) */
  rootPath: string
  ops: TdOp[]
  sockets: ExternalSocket[]
  /** 뜯을 때 그 단계가 그리던 작은 그림(data:image/jpeg) */
  thumb?: string
  /** CUT-01 Lineage: 뜯은 때의 원본 — 어느 구조의 어떤 단계였고, 그때 내용의 지문. 옛 조각에는 없음. */
  lineage?: ExternalLineage
  /**
   * PK-16 EPL-01(요청 PK-16-source-analysis (c)): 이 구조에서 찾은 원리(근거 등급·대안·권리). 선택 칸 — 옛 항목에는 없고 저장 형식은 그대로 읽힘.
   * 다시 읽을 때 cleanKnowledge로 하나씩 확인(실험 기록 없는 EXPERIMENT_SUPPORTED 등 모양이 틀린 기록은 버림), 최대 MAX_KNOWLEDGE개.
   */
  knowledge?: KnowledgeRecord[]
}
export const MAX_KNOWLEDGE = 16

/** CUT-01 정밀화의 Lineage(추출 당시 원본 revision·노드 ID·해시). TD·Blender에는 revision 번호가 없어 내용 지문으로 대신한다. */
export interface ExternalLineage {
  /** 뜯을 때 구조 화면의 뿌리(TD COMP·Blender 장면). 다리가 알려 주지 않았으면 '' */
  structureRoot: string
  /** 고른 단계들의 원래 경로(= 조각 안 ops의 path — 꽂아도 바뀌지 않는 원본 ID) */
  paths: string[]
  /** 고른 단계들의 내용 지문(종류·값·식·연결, 위치는 뺌) */
  hash: string
  tornAt: number
}

/** 고른 단계 + 함께 넣을 위쪽 단계(고른 단계를 만드는 것만 허용)로 조각을 만든다. */
export function tearExternal(s: TdStructure, source: ExternalSource, rootPath: string, include: readonly string[], opts: { id: string; now: number; thumb?: string }): ExternalItem {
  const root = s.ops.find((o) => o.path === rootPath)
  if (!root) throw new Error('고른 단계가 지금 구조에 없어요. 구조가 바뀌었으면 다시 골라 주세요.')
  const upstream = tdUpstream(s, rootPath)
  const keep = new Set([rootPath, ...include.filter((p) => upstream.has(p))])
  if (keep.size > MAX_EXTERNAL_OPS) throw new Error(`한 조각에는 단계 ${MAX_EXTERNAL_OPS}개까지 넣을 수 있어요.`)
  const ops = s.ops.filter((o) => keep.has(o.path)).map((o) => structuredClone(o))
  const sockets: ExternalSocket[] = []
  for (const o of ops) {
    for (const from of o.inputs) if (!keep.has(from)) sockets.push({ kind: 'input', from, to: o.path })
    for (const from of o.refs) if (!keep.has(from)) sockets.push({ kind: 'ref', from, to: o.path })
  }
  const thumb = opts.thumb && opts.thumb.startsWith('data:image/jpeg;base64,') && opts.thumb.length <= MAX_THUMB_CHARS ? opts.thumb : undefined
  const lineage: ExternalLineage = { structureRoot: isPath(s.root) ? s.root : '', paths: ops.map((o) => o.path), hash: contentHash(ops), tornAt: opts.now }
  return {
    id: opts.id, kind: 'external', source, name: `${root.name} (${root.type})`.slice(0, 120), nameEdited: false, folder: '',
    tags: [EXTERNAL_SOURCE_NAME[source]], createdAt: opts.now, rootPath, ops, sockets, ...(thumb ? { thumb } : {}), lineage,
  }
}

// ---- 저장된 것을 다시 읽을 때: 손상·조작된 항목은 버린다(작업은 막지 않음) ----
const isStr = (v: unknown, max: number): v is string => typeof v === 'string' && v.length >= 1 && v.length <= max
const isPath = (v: unknown): v is string => isStr(v, 256) && /^\/[\w./-]*$/.test(v)
const isFiniteNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

function cleanPar(v: unknown): TdPar | null {
  if (typeof v !== 'object' || v === null) return null
  const p = v as Record<string, unknown>
  if (!isStr(p.name, 64) || !isStr(p.label, 128)) return null
  if (!(typeof p.value === 'boolean' || isFiniteNum(p.value) || (typeof p.value === 'string' && p.value.length <= 256))) return null
  if (p.mode !== 'constant' && p.mode !== 'expression' && p.mode !== 'export' && p.mode !== 'bind') return null
  const range = Array.isArray(p.range) && p.range.length === 2 && isFiniteNum(p.range[0]) && isFiniteNum(p.range[1]) && p.range[0] < p.range[1] ? { range: [p.range[0], p.range[1]] as [number, number] } : {}
  // TEAR-SEPARATE-01: 움직임 곡선 표본은 조각과 함께 남는다(저장·다시 열기 뒤에도) — 모양이 틀리면 표본만 버린다
  const keys = Array.isArray(p.keys) && p.keys.length >= 2 && p.keys.length <= 32 && p.keys.every((k, i, all) => Array.isArray(k) && k.length === 2 && isFiniteNum(k[0]) && isFiniteNum(k[1]) && (i === 0 || (all[i - 1] as number[])[0]! < k[0]))
    ? { keys: p.keys.map((k) => [k[0], k[1]] as [number, number]) } : {}
  return { name: p.name, label: p.label, value: p.value, mode: p.mode, ...(typeof p.expr === 'string' && p.expr.length <= 512 ? { expr: p.expr } : {}), ...range, ...keys }
}

function cleanOp(v: unknown): TdOp | null {
  if (typeof v !== 'object' || v === null) return null
  const o = v as Record<string, unknown>
  if (!isPath(o.path) || !isStr(o.name, 128) || !isStr(o.type, 64) || !isStr(o.family, 8) || !isFiniteNum(o.x) || !isFiniteNum(o.y)) return null
  if (!Array.isArray(o.inputs) || !o.inputs.every(isPath) || !Array.isArray(o.refs) || !o.refs.every(isPath) || !Array.isArray(o.pars)) return null
  const pars = o.pars.map(cleanPar)
  if (pars.some((p) => p === null)) return null
  return { path: o.path, name: o.name, type: o.type, family: o.family, x: o.x, y: o.y, inputs: o.inputs as string[], refs: o.refs as string[], pars: pars as TdPar[] }
}

export function cleanExternal(v: unknown): ExternalItem | null {
  if (typeof v !== 'object' || v === null) return null
  const o = v as Record<string, unknown>
  if (o.kind !== 'external' || !isStr(o.id, 128) || (o.source !== 'td' && o.source !== 'blender' && o.source !== 'max' && o.source !== 'ableton') || !isStr(o.name, 120) || !isFiniteNum(o.createdAt) || !isPath(o.rootPath)) return null
  if (!Array.isArray(o.ops) || o.ops.length < 1 || o.ops.length > MAX_EXTERNAL_OPS || !Array.isArray(o.sockets)) return null
  const ops = o.ops.map(cleanOp)
  if (ops.some((x) => x === null) || !ops.some((x) => x!.path === o.rootPath)) return null
  const sockets = o.sockets.filter((x): x is ExternalSocket => typeof x === 'object' && x !== null && ((x as ExternalSocket).kind === 'input' || (x as ExternalSocket).kind === 'ref') && isPath((x as ExternalSocket).from) && isPath((x as ExternalSocket).to))
  const thumb = typeof o.thumb === 'string' && o.thumb.startsWith('data:image/jpeg;base64,') && o.thumb.length <= MAX_THUMB_CHARS ? o.thumb : undefined
  return {
    id: o.id, kind: 'external', source: o.source, name: o.name, nameEdited: o.nameEdited === true,
    folder: typeof o.folder === 'string' ? o.folder.slice(0, 40) : '',
    tags: Array.isArray(o.tags) ? o.tags.filter((t): t is string => typeof t === 'string').map((t) => t.slice(0, 40)).slice(0, 16) : [],
    createdAt: o.createdAt, rootPath: o.rootPath, ops: ops as TdOp[], sockets, ...(thumb ? { thumb } : {}),
    ...(cleanLineage(o.lineage) ? { lineage: cleanLineage(o.lineage)! } : {}),
    ...(Array.isArray(o.knowledge) ? { knowledge: o.knowledge.map(cleanKnowledge).filter((k): k is KnowledgeRecord => k !== null).slice(0, MAX_KNOWLEDGE) } : {}),
  }
}

function cleanLineage(v: unknown): ExternalLineage | null {
  if (typeof v !== 'object' || v === null) return null
  const l = v as Record<string, unknown>
  if (!(l.structureRoot === '' || isPath(l.structureRoot)) || !Array.isArray(l.paths) || !l.paths.every(isPath) || l.paths.length > MAX_EXTERNAL_OPS || !isStr(l.hash, 32) || !isFiniteNum(l.tornAt)) return null
  return { structureRoot: l.structureRoot, paths: l.paths as string[], hash: l.hash, tornAt: l.tornAt }
}

/** 단계들의 내용 지문(FNV-1a 32비트) — 종류·값·모드·식·연결. 화면 위치(x·y)는 작품 의미가 아니라서 뺀다. */
export function contentHash(ops: readonly TdOp[]): string {
  const text = JSON.stringify([...ops].sort((a, b) => (a.path < b.path ? -1 : 1)).map((o) => [o.path, o.type, o.family, o.inputs, o.refs, o.pars.map((p) => p.keys ? [p.name, p.mode, p.value, p.expr ?? null, p.keys] : [p.name, p.mode, p.value, p.expr ?? null])]))
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0 }
  return h.toString(16).padStart(8, '0')
}

/**
 * Q-10 (품질 감사): 외부 조각이 무엇을 담고 무엇을 담지 않았는지(관찰한 것만 담았다는 사실을 숨기지 않음).
 * 포착의 보증 표시(Q-04 captureFidelity)와 같은 생각: 조각은 공개 API로 읽은 구조 스냅숏이지 완전한 원본(Closure)이 아니다.
 */
export interface FragmentFidelity {
  /** 담긴 것(관찰해서 그대로 옮긴 것) */
  captured: string[]
  /** 담지 않은 것·근사(꽂았을 때 원본과 다를 수 있는 이유) */
  missing: string[]
  /** 조각 밖에 기대는 곳(꽂은 뒤 원래 프로젝트에 의존) */
  outside: string[]
}
/** TD·Blender 다리가 한 단계에서 읽는 값·식 길이 상한(integrations/*: pars[:80], expr[:512]) */
export const SNAPSHOT_PAR_CAP = 80
export const SNAPSHOT_EXPR_CAP = 512

export function fragmentFidelity(item: ExternalItem): FragmentFidelity {
  const keep = new Set(item.ops.map((o) => o.path))
  const pars = item.ops.reduce((n, o) => n + o.pars.length, 0)
  const exprs = item.ops.reduce((n, o) => n + o.pars.filter((p) => p.mode === 'expression').length, 0)
  const wires = item.ops.reduce((n, o) => n + o.inputs.filter((i) => keep.has(i)).length + o.refs.filter((r) => keep.has(r)).length, 0)
  const captured = [`단계 ${item.ops.length}개(종류·이름·자리)`, `바꾼 값 ${pars}개`, ...(exprs ? [`식 ${exprs}개(꽂으면 실행됨)`] : []), `안쪽 연결 ${wires}개`]
  const missing: string[] = []
  if (item.source === 'td') {
    missing.push('실행 중 상태(피드백·누적·시뮬레이션의 지금 값) — 꽂으면 처음부터 다시 계산')
    missing.push('기본값과 같은 값 — 꽂는 TD의 기본값을 씀')
    if (item.ops.some((o) => o.family === 'DAT')) missing.push('DAT 안의 글(스크립트·표 내용)')
  } else if (item.source === 'blender') {
    missing.push('메시 모양 자체 — 꽂을 때 고른 물체의 모양을 같이 씀')
    missing.push('재질·애니메이션 키(드라이버 식만 담김)')
  } else if (item.source === 'max') {
    missing.push('상자 안의 계산 자체(Max 물체의 코드) — 종류·인자·지금 값만 담김')
    missing.push('실행 중 상태(지연선·버퍼·누적) · 하위 패치 안 · 소리 파일')
    missing.push('다시 만드는 길 — Max에 꽂기는 아직 없음(보관·비교만)')
  } else {
    missing.push('장치 안의 소리 처리(플러그인·Max for Live 장치의 속) — 이름·파라미터 값만 담김')
    missing.push('클립의 음표·오디오 · 자동화 곡선 · 라우팅')
    missing.push('다시 만드는 길 — Live에 꽂기는 아직 없음(보관·비교만)')
  }
  if (!item.thumb) missing.push(`작은 그림(받지 못했거나 ${MAX_THUMB_CHARS / 1024}KiB 넘어 뺌)`)
  if (item.ops.some((o) => o.pars.length >= SNAPSHOT_PAR_CAP)) missing.push(`값이 ${SNAPSHOT_PAR_CAP}개 넘는 단계는 앞 ${SNAPSHOT_PAR_CAP}개만`)
  if (item.ops.some((o) => o.pars.some((p) => (p.expr?.length ?? 0) >= SNAPSHOT_EXPR_CAP))) missing.push(`${SNAPSHOT_EXPR_CAP}자 넘는 식은 잘렸을 수 있음`)
  const inputs = item.sockets.filter((s) => s.kind === 'input'), refs = item.sockets.filter((s) => s.kind === 'ref')
  const outside: string[] = []
  if (inputs.length && !PLUGGABLE_SOURCE(item.source)) outside.push(`밖에서 이어지던 자리 ${inputs.length}곳(기억만 함)`)
  else if (inputs.length) outside.push(item.source === 'td' ? `밖에서 들어오던 입력 ${inputs.length}곳 — 꽂으면 첫 그림 입력은 지금 결과, 나머지는 원래 자리의 단계를 그대로 읽음(그 단계가 없어지면 비어 있음)` : `부모 물체 ${inputs.length}개 — 꽂은 새 물체에는 이어지지 않음`)
  if (refs.length) outside.push(`식이 가리키던 밖의 단계 ${refs.length}곳 — 원래 자리를 그대로 가리킴`)
  return { captured, missing, outside }
}

/**
 * Q-10 · CUT-01 정밀화: 외부 조각을 Closure로 본다 — Fragment(담긴 단계) + Interface(조각이 바깥에 요구하는 것)
 * + Bindings(지금 놓을 자리에서 그 요구를 무엇으로 채우나) + Lineage(원본). 유효성은 편집 가능 / 실행 가능 / 재현 가능을 나눈다.
 * 새 저장소·새 엔진이 아니라 라이브러리의 외부 조각을 읽는 방법이다(OPEN-CREATIVE: 이름마다 새 시스템을 만들지 않음).
 * 종류 이름으로 짐작한 것(상태를 쌓는 단계·장치·파일)은 "짐작"으로 표시한다 — 다리가 상태 여부를 알려 주지 않기 때문.
 */
export interface ClosureNeed { what: 'input' | 'ref' | 'state' | 'effect' | 'resource'; at: string; detail: string; guessed: boolean; /** input·ref: 원래 바깥 자리 */ from?: string; /** input: 그 단계의 몇 번째 입력인가(BIND-EDIT-01 열쇠) */ index?: number }
/** BIND-EDIT-01: 사람이 고른 채우기. 열쇠 = `${단계 경로}|${입력 번호}`, 값 = 'result'(지금 결과) | 'none'(비워 둠) | 연산자 경로 */
export type PlugBind = Record<string, string>
export const bindKey = (n: ClosureNeed) => `${n.at}|${n.index ?? 0}`
/** 우리 출력 줄(고를 수 없는 자리 — 그림이 자기 자신을 읽게 됨) */
export const isOwnChain = (path: string) => path === '/cw_probe/out_picture' || path.startsWith('/cw_probe/plug_') || path.startsWith('/cw_plugged')
export interface ClosureBinding { need: ClosureNeed; filledBy: string; ok: boolean }
export interface Validity { ok: boolean | 'unverified'; reasons: string[] }
export interface ExternalClosure {
  interface: ClosureNeed[]
  /** 지금 구조(있으면) 기준으로 각 요구를 무엇으로 채우나 — 없으면 빈 목록 */
  bindings: ClosureBinding[]
  lineage: { known: boolean; changedSince: boolean | null; note: string }
  editable: Validity
  runnable: Validity
  reproducible: Validity
}

const TD_STATEFUL = /feedback|cache|trail|lag|filter|speed|timer|count|record|hold|spring|particle|timemachine|accum/i
const BL_STATEFUL = /^(CLOTH|SOFT_BODY|FLUID|DYNAMIC_PAINT|OCEAN|PARTICLE_SYSTEM|COLLISION|SMOKE)$/
const DEVICE = /audiodevice|videodevice|midi|osc(in|out)|dmx|artnet|serial|tcpip|udp|websocket|ndi|spout|syphon|kinect|realsense|leap|webserver/i
const PLUG_FAMILIES_TD = new Set(['TOP', 'CHOP', 'SOP'])

export function externalClosure(item: ExternalItem, now?: TdStructure | null, bind: PlugBind = {}): ExternalClosure {
  const name = (path: string) => item.ops.find((o) => o.path === path)?.name ?? path
  const needs: ClosureNeed[] = []
  for (const k of item.sockets) needs.push({ what: k.kind, at: k.to, from: k.from, ...(k.kind === 'input' ? { index: Math.max(0, item.ops.find((o) => o.path === k.to)?.inputs.indexOf(k.from) ?? 0) } : {}), detail: k.kind === 'input' ? `${name(k.to)}의 입력 ← ${k.from}` : `${name(k.to)}의 식이 ${k.from}을(를) 읽음`, guessed: false })
  for (const o of item.ops) {
    if (item.source === 'td' ? TD_STATEFUL.test(o.type) : BL_STATEFUL.test(o.type)) needs.push({ what: 'state', at: o.path, detail: `${o.name}(${o.type})는 시간에 따라 상태를 쌓는 종류로 보임 — 뜯을 때의 상태는 담지 않음`, guessed: true })
    if (DEVICE.test(o.type)) needs.push({ what: 'effect', at: o.path, detail: `${o.name}(${o.type})는 장치·통신을 쓰는 종류로 보임`, guessed: true })
    if (o.family === 'DAT') needs.push({ what: 'effect', at: o.path, detail: `${o.name}(DAT) — 스크립트·표 내용은 담지 않음`, guessed: false })
    const exprs = o.pars.filter((p) => p.mode === 'expression').length
    if (exprs) needs.push({ what: 'effect', at: o.path, detail: `${o.name}의 식 ${exprs}개 — 꽂으면 ${item.source === 'td' ? 'TD' : 'Blender 드라이버'}가 실행`, guessed: false })
    for (const p of o.pars) if (typeof p.value === 'string' && /^(file|filepath|folder|path|movie|image)/i.test(p.name) && p.value) needs.push({ what: 'resource', at: o.path, detail: `${o.name}.${p.name} = ${p.value} — 그 파일이 꽂는 컴퓨터에 있어야 함`, guessed: false })
  }

  const here = now ? new Set(now.ops.map((o) => o.path)) : null
  const bindings: ClosureBinding[] = []
  if (here) {
    let firstInput = true
    for (const n of needs) {
      const from = n.from ?? ''
      const chosen = n.what === 'input' && item.source === 'td' ? bind[bindKey(n)] : undefined
      if (chosen === 'result') bindings.push({ need: n, filledBy: '지금 결과(사람이 고름)', ok: true })
      else if (chosen === 'none') bindings.push({ need: n, filledBy: '비워 둠(사람이 고름)', ok: true })
      else if (chosen) bindings.push({ need: n, filledBy: isOwnChain(chosen) ? `${chosen} — 우리 출력 줄이라 고를 수 없음` : here.has(chosen) ? `${chosen}(사람이 고름, 지금 있음)` : `${chosen}(사람이 고름) — 지금 없음 → 비어 있음`, ok: !isOwnChain(chosen) && here.has(chosen) })
      else if (n.what === 'input') {
        const family = item.ops.find((o) => o.path === n.at)?.family
        if (item.source === 'td' && firstInput && family === 'TOP') { bindings.push({ need: n, filledBy: '지금 결과(우리 out_picture 앞)', ok: true }); firstInput = false }
        else if (item.source === 'blender') bindings.push({ need: n, filledBy: '이어지지 않음(꽂은 새 물체는 부모 없음)', ok: true })
        else bindings.push({ need: n, filledBy: here.has(from) ? `원래 자리 ${from}(지금 있음)` : `원래 자리 ${from} — 지금 없음 → 비어 있음`, ok: here.has(from) })
      } else if (n.what === 'ref') {
        bindings.push({ need: n, filledBy: here.has(from) ? `원래 자리 ${from}(지금 있음)` : `원래 자리 ${from} — 지금 없음 → 식이 실패할 수 있음`, ok: here.has(from) })
      }
    }
  }

  const l = item.lineage
  let changedSince: boolean | null = null
  if (l && now) {
    const cur = now.ops.filter((o) => l.paths.includes(o.path))
    changedSince = cur.length === l.paths.length ? contentHash(cur) !== l.hash : null
  }
  const lineage = !l ? { known: false, changedSince: null, note: '계보 없음(2026-11-06 이전에 뜯은 조각)' }
    : { known: true, changedSince, note: `${new Date(l.tornAt).toLocaleString('ko-KR')}에 ${l.structureRoot || '(뿌리 모름)'}에서 뜯음 · 지문 ${l.hash}${changedSince === true ? ' · 원본이 그 뒤 바뀜' : changedSince === false ? ' · 원본 그대로' : now ? ' · 원본 단계 일부가 지금 구조에 없음' : ''}` }

  const runReasons: string[] = []
  if (!PLUGGABLE_SOURCE(item.source)) runReasons.push(`${EXTERNAL_SOURCE_NAME[item.source]} 조각은 아직 꽂지 못함 — 다시 만드는 다리가 없음(보관·비교·값 읽기까지)`)
  else if (item.source === 'td') {
    const root = item.ops.find((o) => o.path === item.rootPath)
    if (!root || root.family !== 'TOP') runReasons.push('그림(TOP)으로 끝나지 않아 결과 화면에 꽂을 수 없음')
    for (const o of item.ops) if (!PLUG_FAMILIES_TD.has(o.family)) runReasons.push(`${o.name}(${o.family})는 다시 만들지 못함 — TOP·CHOP·SOP만`)
    if (new Set(item.ops.map((o) => o.name)).size !== item.ops.length) runReasons.push('이름이 같은 단계가 있음')
  } else if (!item.ops.some((o) => o.family === 'MOD' || o.family === 'LIGHT' || (o.family === 'ANIM' && o.pars.some((p) => p.keys)))) runReasons.push('모디파이어도 움직임도 빛도 없어 꽂을 것이 없음')
  for (const b of bindings) if (!b.ok) runReasons.push(b.filledBy)
  const runnable: Validity = runReasons.length ? { ok: false, reasons: runReasons } : { ok: now ? true : 'unverified', reasons: now ? [] : ['지금 구조를 받지 않아 바깥 자리를 확인 못 함'] }

  const repro = [
    ...needs.filter((n) => n.what === 'state').map((n) => n.detail),
    ...(item.sockets.length ? [`바깥 ${item.sockets.length}곳에 기대어, 바깥이 달라지면 결과도 달라짐`] : []),
    ...(item.source === 'td' ? ['기본값과 같은 값은 담지 않아 꽂는 TD 판의 기본값을 씀'] : item.source === 'blender' ? ['메시 모양·재질은 꽂는 물체 것을 씀'] : ['다시 만드는 길이 없어 재현은 원본 파일에 기댐']),
    '같은지 재 본 적 없음(재현 여부는 측정으로만 정함 — TRAJ-01)',
  ]
  return {
    interface: needs, bindings, lineage,
    editable: { ok: true, reasons: [] },
    runnable,
    reproducible: { ok: 'unverified', reasons: repro },
  }
}

/** PLUG-HONEST(real-app 2026-11-12): 물체만 뜯은 Blender 조각은 꽂을 모디파이어가 없다 — 고른 뒤에야 거절하지 않고 처음부터 단추 대신 이유를 보인다(loop-ui.tsx에서 옮김 — 조각만 보는 순수 판정) */
export const motionOnly = (item: ExternalItem) => item.source === 'blender' && !item.ops.some((o) => o.family === 'MOD') && item.ops.some((o) => o.family === 'ANIM' && o.pars.some((p) => p.keys))
export const lightOnly = (item: ExternalItem) => item.source === 'blender' && !item.ops.some((o) => o.family === 'MOD') && item.ops.some((o) => o.family === 'LIGHT')
export const bareObject = (item: ExternalItem) => item.source === 'blender' && !item.ops.some((o) => o.family === 'MOD') && !motionOnly(item) && !lightOnly(item)
