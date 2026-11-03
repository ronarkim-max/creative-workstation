/**
 * 외부 조각 (VISUAL-01-Q A안 A2 / LIB-EXT, 2026-11-04 사용자 승인).
 *
 * 외부 프로그램(TD·Blender)의 실제 생성 구조에서 사람이 고른 단계(+ 사람이 함께 넣기로 고른 위쪽 단계)를
 * **우리 형식**으로 라이브러리에 보관한다: 각 단계의 종류·바뀐 값·식·안쪽 연결, 그리고 조각 밖과 이어지던
 * 자리(Interface, CUT-01). 원본 파일·디컴파일 없음 — 공개 API로 읽은 스냅숏에서만 만든다.
 */
import { tdUpstream, type TdOp, type TdPar, type TdStructure } from './td-structure.ts'

export const MAX_EXTERNAL_OPS = 120
export const MAX_THUMB_CHARS = 64 * 1024

/** 조각 밖과 이어지던 자리: 꽂을 때 무엇에 이어 줄지 정하는 곳. */
export interface ExternalSocket { kind: 'input' | 'ref'; from: string; to: string }

export interface ExternalItem {
  id: string
  kind: 'external'
  source: 'td' | 'blender'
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
}

/** 고른 단계 + 함께 넣을 위쪽 단계(고른 단계를 만드는 것만 허용)로 조각을 만든다. */
export function tearExternal(s: TdStructure, source: 'td' | 'blender', rootPath: string, include: readonly string[], opts: { id: string; now: number; thumb?: string }): ExternalItem {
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
  return {
    id: opts.id, kind: 'external', source, name: `${root.name} (${root.type})`.slice(0, 120), nameEdited: false, folder: '',
    tags: [source === 'td' ? 'TouchDesigner' : 'Blender'], createdAt: opts.now, rootPath, ops, sockets, ...(thumb ? { thumb } : {}),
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
  return { name: p.name, label: p.label, value: p.value, mode: p.mode, ...(typeof p.expr === 'string' && p.expr.length <= 512 ? { expr: p.expr } : {}) }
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
  if (o.kind !== 'external' || !isStr(o.id, 128) || (o.source !== 'td' && o.source !== 'blender') || !isStr(o.name, 120) || !isFiniteNum(o.createdAt) || !isPath(o.rootPath)) return null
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
  }
}
