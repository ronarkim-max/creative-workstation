/**
 * REF-ATTACH-01(GitHub #111 · 사용자 2026-11-17 08:24) 갈래 A — 시작 카드에 붙인 참고 자료 목록의 상태 기계(화면 없이 시험됨).
 * "르네트테이블 첫 시작 화면에서 글과 함께 사진·영상·기존 프로젝트를 여러 개 첨부하면, AI가 각 자료의 실제 내용을 참고해서 새 작품 초안을 만들게 해줘. 글만으로 시작하는 것도 유지해."
 * - 붙인 순서대로 종류마다 순번(사진 1·사진 2·영상 1 …) — 프롬프트의 "첫 사진"과 맞춤. 빼면 남은 것으로 다시 매김(목록에 보이는 이름 = 요청에 들어가는 이름).
 * - 같은 이름 파일도 id로 구분하고, 보이는 이름에 "(2)"를 붙임.
 * - 분석 결과는 (id, 세대)가 맞을 때만 들어감 — 뺀 자료·비운 목록의 늦은 결과가 다른 요청에 섞이지 않음(수용 조건 3).
 * - 원본 파일은 읽기만(분석 갈래 B). 이 모듈은 파일 내용을 만지지 않는다.
 */
import type { AnalysisStatus, AnalyzedRef, ProjectFormat, RefAttachment, RefKind } from './ref-evidence.ts'

/** 한 파일 상한(읽기 전에 거름 — 너무 큰 영상은 분석기가 멈추지 않게). 바꾸면 화면 글도 같이 바뀜 */
export const REF_MAX_BYTES = 512 * 1024 * 1024
/** 한 요청 첨부 개수 상한 — 근거 글이 프롬프트 상한(evidenceDigest)을 넘지 않게 하는 여유 */
export const REF_MAX_COUNT = 12

export const KIND_LABEL: Record<RefKind, string> = { image: '사진', video: '영상', project: '프로젝트' }
export const FORMAT_LABEL: Record<ProjectFormat, string> = { renat: '르네트 테이블', max: 'Max', td: 'TouchDesigner', blender: 'Blender', other: '기타' }

const PROJECT_EXT: [RegExp, ProjectFormat][] = [
  [/\.cw\.json$|\.renat(\.json)?$/i, 'renat'],
  [/\.(maxpat|maxhelp|amxd)$/i, 'max'],
  [/\.(toe|tox)$/i, 'td'],
  [/\.blend\d*$/i, 'blender'],
]
const IMAGE_EXT = /\.(png|jpe?g|gif|webp|bmp|avif|tiff?)$/i
const VIDEO_EXT = /\.(mp4|m4v|mov|webm|mkv|avi|ogv)$/i

/** 파일 이름·MIME으로 종류 — 모르면 null(목록에 '미지원'으로 남겨 사람이 봄) */
export function kindOf(name: string, mime: string): { kind: RefKind; format?: ProjectFormat } | null {
  for (const [re, format] of PROJECT_EXT) if (re.test(name)) return { kind: 'project', format }
  if (mime.startsWith('image/') || IMAGE_EXT.test(name)) return { kind: 'image' }
  if (mime.startsWith('video/') || VIDEO_EXT.test(name)) return { kind: 'video' }
  if (/\.json$/i.test(name)) return { kind: 'project', format: 'renat' } // 르네트 테이블 저장 파일은 보통 .json — 내용이 아니면 분석기가 실패로 알림
  return null
}

export interface RefItem {
  attachment: RefAttachment
  status: AnalysisStatus
  /** 이 항목 분석 세대 — 다시 시도하면 +1, 늦게 온 옛 결과는 버림 */
  gen: number
  /** 보이는 이름(같은 이름이면 "(2)") */
  display: string
}

export interface RefList {
  items: RefItem[]
  /** 목록 세대 — 모두 비우면 +1 */
  gen: number
  next: number
}

export const emptyRefList = (): RefList => ({ items: [], gen: 0, next: 1 })

function renumber(items: RefItem[]): RefItem[] {
  const seen: Record<string, number> = {}, names: Record<string, number> = {}
  return items.map((it) => {
    const k = it.attachment.kind
    seen[k] = (seen[k] ?? 0) + 1
    const n = (names[it.attachment.name] = (names[it.attachment.name] ?? 0) + 1)
    return { ...it, attachment: { ...it.attachment, ordinal: seen[k]! }, display: n > 1 ? `${it.attachment.name} (${n})` : it.attachment.name }
  })
}

export interface IncomingFile { name: string; size: number; type: string }

/** 파일 붙이기 — 새로 들어간 항목(분석할 것)과 바뀐 목록. 모르는 형식·너무 큰 파일·개수 초과도 목록에 남겨 이유를 보임 */
export function addRefs(list: RefList, files: readonly IncomingFile[]): { list: RefList; added: RefItem[] } {
  let next = list.next
  const fresh: RefItem[] = []
  for (const f of files) {
    const k = kindOf(f.name, f.type)
    const id = `ref-${list.gen}-${next++}`
    const attachment: RefAttachment = { id, kind: k?.kind ?? 'project', name: f.name, bytes: f.size, mime: f.type || 'application/octet-stream', ordinal: 0, ...(k?.format ? { format: k.format } : k ? {} : { format: 'other' as const }) }
    const over = list.items.length + fresh.length >= REF_MAX_COUNT
    const status: AnalysisStatus = !k ? { state: 'unsupported', why: '사진·영상·프로젝트(르네트 테이블 .cw.json · Max .maxpat · TouchDesigner .toe · Blender .blend) 중 무엇인지 알 수 없는 형식' }
      : f.size > REF_MAX_BYTES ? { state: 'unsupported', why: `파일이 너무 커요(${mb(f.size)} — 한 파일 ${mb(REF_MAX_BYTES)}까지)` }
      : over ? { state: 'unsupported', why: `한 요청에 ${REF_MAX_COUNT}개까지 붙일 수 있어요` }
      : { state: 'pending' }
    fresh.push({ attachment, status, gen: 0, display: f.name })
  }
  const items = renumber([...list.items, ...fresh])
  const ids = new Set(fresh.map((x) => x.attachment.id))
  return { list: { ...list, items, next }, added: items.filter((x) => ids.has(x.attachment.id) && x.status.state === 'pending') }
}

/** 빼기 — 진행 중 분석은 부르는 쪽이 끊고(AbortController), 늦은 결과는 setStatus가 버림 */
export function removeRef(list: RefList, id: string): RefList {
  return { ...list, items: renumber(list.items.filter((x) => x.attachment.id !== id)) }
}

/** 모두 비우기 — 세대 +1(옛 세대 id는 다시 쓰이지 않음) */
export function clearRefs(list: RefList): RefList {
  return { items: [], gen: list.gen + 1, next: 1 }
}

/** 다시 분석 — 항목 세대 +1, 상태 pending */
export function retryRef(list: RefList, id: string): { list: RefList; item: RefItem | null } {
  let item: RefItem | null = null
  const items = list.items.map((x) => x.attachment.id === id && x.status.state !== 'pending' ? (item = { ...x, gen: x.gen + 1, status: { state: 'pending' } }) : x)
  return { list: { ...list, items }, item }
}

/** 분석 결과 넣기 — (id, 세대)가 지금 목록과 맞을 때만. 맞지 않으면 그대로(버림) */
export function setRefStatus(list: RefList, id: string, gen: number, status: AnalysisStatus): RefList {
  const at = list.items.findIndex((x) => x.attachment.id === id)
  if (at < 0 || list.items[at]!.gen !== gen || list.items[at]!.status.state !== 'pending') return list
  const items = list.items.slice(); items[at] = { ...items[at]!, status }
  return { ...list, items }
}

/** 구간 다시 읽기 결과로 바꾸기(REF-ATTACH-01 C) — 그동안 빼기·비우기·다시 읽기가 없었을 때만((id, 세대)가 같음). 읽은 상태(ok·partial)만 바꿈: 다시 읽기가 실패하면 원래 근거를 그대로 둠 */
export function replaceRefStatus(list: RefList, listGen: number, id: string, gen: number, status: AnalysisStatus): RefList {
  if (list.gen !== listGen || (status.state !== 'ok' && status.state !== 'partial')) return list
  const at = list.items.findIndex((x) => x.attachment.id === id)
  if (at < 0 || list.items[at]!.gen !== gen || (list.items[at]!.status.state !== 'ok' && list.items[at]!.status.state !== 'partial')) return list
  const items = list.items.slice(); items[at] = { ...items[at]!, status }
  return { ...list, items }
}

export const refPending = (list: RefList) => list.items.some((x) => x.status.state === 'pending')
/** 생성 요청에 들어가는 것(ok·partial) */
export const usableRefs = (list: RefList): AnalyzedRef[] => list.items.filter((x) => x.status.state === 'ok' || x.status.state === 'partial').map((x) => ({ attachment: x.attachment, status: x.status }))
/** 빠지는 것(failed·unsupported) — 만들기 전에 사람이 확인 */
export const excludedRefs = (list: RefList): RefItem[] => list.items.filter((x) => x.status.state === 'failed' || x.status.state === 'unsupported')

export const refTitle = (a: RefAttachment) => `${KIND_LABEL[a.kind]} ${a.ordinal}${a.kind === 'project' && a.format && a.format !== 'other' ? ` · ${FORMAT_LABEL[a.format]}` : ''}`

export function statusText(s: AnalysisStatus): string {
  switch (s.state) {
    case 'pending': return '읽는 중…'
    case 'ok': return `읽음 · 근거 ${s.evidence.length}개${s.notRead.length ? ` · 못 읽은 것: ${s.notRead.join(', ')}` : ''}`
    case 'partial': return `일부만 읽음 · 근거 ${s.evidence.length}개 · ${s.why}${s.notRead.length ? ` · 못 읽은 것: ${s.notRead.join(', ')}` : ''}`
    case 'failed': return `못 읽음 · ${s.why}`
    case 'unsupported': return `쓸 수 없음 · ${s.why}`
  }
}

export function mb(n: number): string { return n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)}MB` : `${Math.max(1, Math.round(n / 1024))}KB` }

/** 만들기 전에: 읽는 중이면 기다림 · 빠지는 자료가 있으면 한 번 확인 */
export function refGate(list: RefList): { wait: boolean; excluded: RefItem[] } {
  return { wait: refPending(list), excluded: excludedRefs(list) }
}
