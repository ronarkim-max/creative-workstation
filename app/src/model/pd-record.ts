/**
 * D1(사용자 승인 2026-12-02 17:26 · 명세 docs/working/spec/D1-D9_APPROVED_20261202.html D1): Pd 계층형 그래프의 **정본 = 손실 없는 .pd 레코드**.
 *
 * 하는 일(모델 층만 — 엔진 섬 실행은 P2/P3):
 *  - `.pd` 파일 글(또는 앱의 평평한 FUDI 글)을 레코드 목록으로 읽는다. 레코드마다 원래 바이트(앞 공백·줄바꿈 포함)를 그대로 들고 있어
 *    `printPd(parsePd(t)) === t`(미수정 원문 바이트 보존). 편집은 **바뀐 레코드만** 다시 쓰고 나머지 바이트는 그대로 둔다.
 *  - 캔버스 나무: `#N canvas` … `#X restore x y pd 이름`(하위 패치) · `#X restore x y graph`(배열 그래프·GOP) · 주석 · 좌표 · 연결 · 생성 순서(= Pd 상자 번호).
 *  - 그래프 표현(명세 3절 필드): nodeId · canvasId · kind · sourceSpan · definitionRef · instanceArgs · childCanvasId · supportStatus.
 *    nodeId = 상자 번호 경로("3", "3/1" — tools/pd-dsptest 프로브 경로와 같은 꼴). Pd 실행 때의 $0은 영구 id가 아니다(쓰지 않음).
 *  - 실행 글(runtime): 앱 안 Pd(pde_fudi)가 받는 평평한 글. 하위 패치는 `obj x y pd 이름;` 뒤 `__send pd-이름 …;`(엔진 입구와 같은 뜻 — 같은 커널).
 *    미지원은 지어내지 않는다: 원문을 남기고 이유(supportStatus.why)를 단다.
 *
 * 모르는 레코드(#X declare · 데이터 구조 #N struct·#X scalar · 모르는 머리말 …)는 원문 그대로 두고 'preserved'·이유를 단다.
 * 불명확한 레코드가 있는 캔버스는 안전한 편집(글·자리·선)만 허락하고 상자 지우기(번호 다시 매김)는 막는다(명세 "불명확한 영역은 안전한 편집만").
 */
import { PDX_HEADS } from './music-pd.ts'

// ------------------------------------------------------------------ 레코드

export type RecKind = 'canvas' | 'restore' | 'box' | 'connect' | 'coords' | 'array' | 'arraydata' | 'other'
export interface PdRecord {
  /** 원문에서의 [시작, 끝) — 앞 공백·줄바꿈 + 문장 + ';' */
  start: number
  end: number
  raw: string
  /** 앞 공백(줄바꿈 포함 — 다시 쓸 때 지킴) */
  lead: string
  /** 머리말을 뗀 원자(이스케이프 그대로 — `\$1`·`\,`·`\;`) */
  atoms: string[]
  /** '#N' · '#X' · '#A' · '' (앱 평평한 글) */
  chunk: string
  kind: RecKind
  /** 이 레코드가 속한 캔버스(canvasId) — `#N canvas`는 자기가 여는 캔버스, restore는 닫히는 캔버스 */
  canvas: string
}

const BOX_HEADS = new Set(['obj', 'msg', 'floatatom', 'symbolatom', 'listbox', 'text'])

/** 이스케이프를 지키며 원자로 나눔(`\ `는 원자 안 공백) */
export function pdAtoms(s: string): string[] {
  const out: string[] = []; let cur = '', has = false
  for (let i = 0; i < s.length; i++) {
    const c = s[i]!
    if (c === '\\' && i + 1 < s.length) { cur += c + s[i + 1]; i++; has = true; continue }
    if (/\s/.test(c)) { if (has) { out.push(cur); cur = ''; has = false } continue }
    if (c === ',' && !has) { out.push(','); continue } // `, f 40` 상자 폭 — 앞 원자와 붙지 않은 쉼표
    if (c === ',') { out.push(cur); out.push(','); cur = ''; has = false; continue }
    cur += c; has = true
  }
  if (has) out.push(cur)
  return out
}

/** 문장 경계(탈출하지 않은 ';') 그대로 자르되 앞 공백을 레코드에 붙여 원문 바이트를 하나도 잃지 않음 */
function splitRecords(text: string): { stmts: { start: number; end: number; lead: string; body: string }[]; tail: string } {
  const stmts: { start: number; end: number; lead: string; body: string }[] = []
  let at = 0
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!
    if (c === '\\' && i + 1 < text.length) { i++; continue }
    if (c !== ';') continue
    const raw = text.slice(at, i + 1), m = /^\s*/.exec(raw)!
    stmts.push({ start: at, end: i + 1, lead: m[0], body: raw.slice(m[0].length, -1) })
    at = i + 1
  }
  return { stmts, tail: text.slice(at) }
}

// ------------------------------------------------------------------캔버스·상자 그래프

export type PdNodeKind = 'obj' | 'msg' | 'floatatom' | 'symbolatom' | 'listbox' | 'text' | 'subpatch' | 'graph' | 'abstraction' | 'clone' | 'array'
export interface SupportStatus {
  /** supported = 편집·실행 의미 확인 범위 · preserved = 원문 그대로 보존(편집 안전 범위 밖) · runtime-blocked = 모델·편집은 되나 앱 안 Pd가 아직 못 돌림 */
  level: 'supported' | 'preserved' | 'runtime-blocked'
  why?: string
}
export interface PdNode {
  nodeId: string
  canvasId: string
  index: number
  kind: PdNodeKind
  head: string
  /** 상자 글(Pd 화면 글 — x y 뒤, `, f N` 앞) */
  text: string
  cls: string
  x: number
  y: number
  /** 이 상자를 정의하는 레코드 [시작, 끝) — 하위 패치면 `#N canvas` ~ `#X restore` 전체 */
  sourceSpan: [number, number]
  /** abstraction·clone: `이름@판`(판을 모르면 `이름@?`) */
  definitionRef?: string
  /** abstraction: 인자 · clone: 복제 하나하나의 인자(Pd 기준 — $1 = 복제 번호, -x면 없음) */
  instanceArgs?: string[] | string[][]
  childCanvasId?: string
  supportStatus: SupportStatus
}
export interface PdEdge { canvasId: string; from: string; outlet: number; to: string; inlet: number; sourceSpan: [number, number] }
export interface PdCanvasInfo {
  canvasId: string
  parentId?: string
  /** 하위 패치 상자(부모 안 nodeId) */
  boxNodeId?: string
  /** [pd 이름]의 이름 · 맨 위는 '' */
  name: string
  kind: 'root' | 'subpatch' | 'graph'
  /** #X coords … 마지막 GOP 깃발이 켜짐(노출 조작부 유지) */
  gop: boolean
  /** 원문 보존만 하는 레코드(이유와 함께) */
  preserved: { span: [number, number]; text: string; why: string }[]
  /** 안전한 편집만(지우기·번호 다시 매김 금지) */
  safeOnly: boolean
}
export interface PdDoc {
  text: string
  /** .pd 파일 꼴(#N canvas로 시작)인가 — 아니면 앱 평평한 글 */
  file: boolean
  records: PdRecord[]
  tail: string
  canvases: PdCanvasInfo[]
  nodes: PdNode[]
  edges: PdEdge[]
  problems: string[]
}

/** 정의 이름 → 판(작품이 고정한 것). abstraction 인지 가르는 데 씀 */
export type DefPins = Readonly<Record<string, number>>

const num = (s: string | undefined) => (s !== undefined && /^-?\d+(\.\d+)?$/.test(s) ? Number(s) : NaN)
const bodyOf = (atoms: string[]) => { const k = atoms.lastIndexOf(','); return k >= 0 && atoms[k + 1] === 'f' && atoms.length === k + 3 ? atoms.slice(0, k) : atoms }
const PRESERVE_WHY: Record<string, string> = {
  declare: '#X declare — 경로·라이브러리 선언(원문 보존 · 앱 안 Pd는 파일 경로가 없음)',
  scalar: 'Pd 데이터 구조 scalar — 원문 보존(범용 데이터 구조 UI는 범위 밖)',
  struct: 'Pd 데이터 구조 struct — 원문 보존(범용 데이터 구조 UI는 범위 밖)',
}

/**
 * clone 인자 읽기(Pd 0.47+ `[clone -s 시작 -x 이름 개수 인자…]`, x_clone.c):
 * 복제 k(시작부터)의 인자 = (-x가 없으면 k) + 나머지 인자. 모르는 깃발은 그대로 두고 이유를 단다.
 */
export function cloneSpec(args: string[]): { name: string; count: number; start: number; numbered: boolean; rest: string[]; instances: string[][]; unknownFlags: string[] } | null {
  let i = 0, start = 0, numbered = true; const unknownFlags: string[] = []
  while (i < args.length && args[i]!.startsWith('-') && Number.isNaN(num(args[i]))) {
    const f = args[i]!
    if (f === '-s') { start = num(args[i + 1]); i += 2; continue }
    if (f === '-x') { numbered = false; i++; continue }
    unknownFlags.push(f); i++
  }
  const name = args[i], count = num(args[i + 1])
  if (!name || !Number.isInteger(count) || count < 0 || !Number.isInteger(start)) return null
  const rest = args.slice(i + 2)
  const instances = Array.from({ length: count }, (_, k) => [...(numbered ? [String(start + k)] : []), ...rest])
  return { name, count, start, numbered, rest, instances, unknownFlags }
}

/**
 * clone 왼쪽 입구에 들어온 메시지가 어느 복제로 가나(Pd x_clone.c clone_in_list 뜻): 첫 원자가 수 n이면 복제 n(시작 기준) — 범위 밖이면 버림.
 * 'next'·'this'·'set'·'all'·'vis'·'resize' 같은 낱말은 Pd 쪽 상태가 필요 — 여기서는 'all'(모두)만 풀고 나머지는 null(판정 불가)로.
 */
export function cloneTarget(spec: { count: number; start: number }, msg: string[]): number[] | null {
  const a = msg[0]
  if (a === 'all') return Array.from({ length: spec.count }, (_, k) => spec.start + k)
  const n = num(a)
  if (!Number.isNaN(n)) { const k = Math.floor(n) - spec.start; return k >= 0 && k < spec.count ? [Math.floor(n)] : [] }
  return null
}

export function parsePd(text: string, pins: DefPins = {}): PdDoc {
  const { stmts, tail } = splitRecords(text)
  const file = /^\s*#N\s+canvas/.test(text)
  const records: PdRecord[] = [], canvases: PdCanvasInfo[] = [], nodes: PdNode[] = [], edges: PdEdge[] = [], problems: string[] = []
  const root: PdCanvasInfo = { canvasId: '', name: '', kind: 'root', gop: false, preserved: [], safeOnly: false }
  canvases.push(root)
  // 열린 캔버스(쌓기): 나중에 restore가 그 부모에 상자를 만들므로 시작 레코드를 기억
  const stack: { info: PdCanvasInfo; count: number; openAt: number; openRec: number }[] = [{ info: root, count: 0, openAt: 0, openRec: -1 }]
  let first = file, pending: PdCanvasInfo[] = []
  for (const s of stmts) {
    const at0 = pdAtoms(s.body)
    let chunk = '', atoms = at0
    if (/^#[A-Z]$/.test(at0[0] ?? '')) { chunk = at0[0]!; atoms = at0.slice(1) }
    const top = stack[stack.length - 1]!
    const rec: PdRecord = { start: s.start, end: s.end, raw: text.slice(s.start, s.end), lead: s.lead, atoms, chunk, kind: 'other', canvas: top.info.canvasId }
    records.push(rec)
    const head = atoms[0] ?? ''
    const preserve = (why: string) => { top.info.preserved.push({ span: [s.start, s.end], text: s.body, why }); top.info.safeOnly = true }
    if (chunk === '#N' && head === 'canvas') {
      rec.kind = 'canvas'
      if (first) { first = false; continue }
      // 하위 캔버스: id는 restore 때 정해짐(부모 번호) — 임시
      const info: PdCanvasInfo = { canvasId: `?${records.length}`, parentId: top.info.canvasId, name: '', kind: 'subpatch', gop: false, preserved: [], safeOnly: false }
      rec.canvas = info.canvasId
      stack.push({ info, count: 0, openAt: s.start, openRec: records.length - 1 }); pending.push(info)
      continue
    }
    if (chunk === '#N') { rec.kind = 'other'; preserve(PRESERVE_WHY[head] ?? `#N ${head} — 모르는 레코드(원문 보존)`); continue }
    if (chunk === '#A') { rec.kind = 'arraydata'; continue } // 배열 값 — 바로 앞 #X array에 딸림
    if (chunk === '' && file) { preserve('머리말 없는 문장 — 원문 보존'); continue }
    if (chunk !== '' && chunk !== '#X') { preserve(`${chunk} — 모르는 머리말(원문 보존)`); continue }
    if (head === 'restore') {
      rec.kind = 'restore'
      if (stack.length < 2) { problems.push(`${s.start}: 짝 없는 #X restore`); preserve('짝 없는 restore'); continue }
      const child = stack.pop()!, parent = stack[stack.length - 1]!
      const idx = parent.count++, nodeId = parent.info.canvasId ? `${parent.info.canvasId}/${idx}` : `${idx}`
      const oldId = child.info.canvasId
      child.info.canvasId = nodeId
      child.info.boxNodeId = nodeId
      child.info.parentId = parent.info.canvasId
      const what = atoms.slice(3)
      child.info.kind = what[0] === 'graph' ? 'graph' : 'subpatch'
      child.info.name = what[0] === 'pd' ? (what[1] ?? '') : ''
      for (const r of records) if (r.canvas === oldId) r.canvas = nodeId
      for (const c of canvases) if (c.parentId === oldId) c.parentId = nodeId
      for (const n of nodes) if (n.canvasId === oldId) { n.canvasId = nodeId; n.nodeId = `${nodeId}/${n.index}` }
      for (const e of edges) if (e.canvasId === oldId) { e.canvasId = nodeId; e.from = `${nodeId}/${e.from.split('/').pop()}`; e.to = `${nodeId}/${e.to.split('/').pop()}` }
      fixNested(nodes, edges, canvases, records, oldId, nodeId)
      canvases.push(child.info); pending = pending.filter((p) => p !== child.info)
      const kind: PdNodeKind = child.info.kind === 'graph' ? 'graph' : 'subpatch'
      nodes.push({ nodeId, canvasId: parent.info.canvasId, index: idx, kind, head: 'obj', text: what.join(' '), cls: what[0] ?? '', x: num(atoms[1]), y: num(atoms[2]),
        sourceSpan: [child.openAt, s.end], childCanvasId: nodeId,
        supportStatus: !child.info.name && kind === 'subpatch' ? { level: 'supported', why: '이름 없는 [pd] — 실행 글에서는 내부 이름(별칭)으로 지음' } : { level: 'supported' } })
      rec.canvas = nodeId
      continue
    }
    if (head === 'connect') {
      rec.kind = 'connect'
      const [a, o, b, i] = atoms.slice(1, 5).map(num)
      if (atoms.length !== 5 || [a, o, b, i].some((v) => !Number.isInteger(v))) { preserve('모양이 틀린 connect(원문 보존)'); continue }
      const cv = top.info.canvasId, id = (k: number) => (cv ? `${cv}/${k}` : `${k}`)
      edges.push({ canvasId: cv, from: id(a!), outlet: o!, to: id(b!), inlet: i!, sourceSpan: [s.start, s.end] })
      continue
    }
    if (head === 'coords') { rec.kind = 'coords'; top.info.gop = atoms[7] === '1' || atoms[7] === '2'; continue }
    if (head === 'array') {
      rec.kind = 'array'
      const idx = top.count++, cv = top.info.canvasId
      nodes.push({ nodeId: cv ? `${cv}/${idx}` : `${idx}`, canvasId: cv, index: idx, kind: 'array', head: 'array', text: atoms.slice(1).join(' '), cls: 'array', x: NaN, y: NaN, sourceSpan: [s.start, s.end], supportStatus: { level: 'supported', why: '배열 — 실행 글에서는 같은 이름·크기·값의 [table]로(화면 그림은 다름)' } })
      continue
    }
    if (BOX_HEADS.has(head)) {
      rec.kind = 'box'
      const body = bodyOf(atoms.slice(3)), cls = head === 'obj' ? body[0] ?? '' : head
      const idx = top.count++, cv = top.info.canvasId
      const node: PdNode = { nodeId: cv ? `${cv}/${idx}` : `${idx}`, canvasId: cv, index: idx, kind: head as PdNodeKind, head, text: head === 'obj' || head === 'msg' || head === 'text' ? body.join(' ') : atoms.slice(3).join(' '), cls, x: num(atoms[1]), y: num(atoms[2]), sourceSpan: [s.start, s.end], supportStatus: { level: 'supported' } }
      if (head === 'obj' && cls === 'clone') {
        const c = cloneSpec(body.slice(1))
        node.kind = 'clone'
        if (c) {
          node.definitionRef = `${c.name}@${pins[c.name] ?? '?'}`; node.instanceArgs = c.instances
          const fl = c.unknownFlags.length ? ` · 모르는 깃발 ${c.unknownFlags.join(' ')}(원문 보존)` : ''
          node.supportStatus = pins[c.name] !== undefined
            ? { level: 'supported', why: `[clone] ${c.count}개 — 정의 ${c.name}@${pins[c.name]}(작품 안 판) 하나 + 복제 인스턴스 · 앱 안 Pd가 작품의 정의 글에서 지음(RUE P2)${fl}` }
            : { level: 'runtime-blocked', why: `[clone] ${c.count}개 — 정의 ${c.name}이(가) 작품에 없음 · 앱 안 Pd는 파일을 찾지 않음(정의를 작품에 들이면 돎)${fl}` }
        } else node.supportStatus = { level: 'preserved', why: '[clone] 인자를 읽지 못함 — 원문 보존' }
      } else if (head === 'obj' && pins[cls] !== undefined) {
        node.kind = 'abstraction'; node.definitionRef = `${cls}@${pins[cls]}`; node.instanceArgs = body.slice(1)
        node.supportStatus = { level: 'supported', why: `abstraction — 정의 ${cls}@${pins[cls]}(작품 안 판) + 인스턴스 · 앱 안 Pd가 작품의 정의 글에서 지음(RUE P2)` }
      } else if (head === 'obj' && cls === 'declare') node.supportStatus = { level: 'preserved', why: PRESERVE_WHY.declare! }
      nodes.push(node)
      continue
    }
    if (head === 'declare' || head === 'scalar' || head === 'f') { preserve(PRESERVE_WHY[head] ?? '#X f — 옛 폭 레코드(원문 보존)'); continue }
    if (!file && (head === 'clear' || head === 'disconnect')) continue // 앱 평평한 글의 명령(pdProblems가 허락)
    preserve(`#X ${head} — 모르는 레코드(원문 보존)`)
  }
  if (stack.length > 1) problems.push(`닫히지 않은 #N canvas ${stack.length - 1}개(#X restore 없음)`)
  for (const p of pending) canvases.push(p)
  if (tail.trim()) problems.push('마지막 문장에 ; 가 없음(원문 보존)')
  return { text, file, records, tail, canvases, nodes, edges, problems }
}

/** restore로 id가 정해질 때 그 아래(이미 닫힌) 손자 캔버스 id도 앞부분을 바꿈 */
function fixNested(nodes: PdNode[], edges: PdEdge[], canvases: PdCanvasInfo[], records: PdRecord[], oldId: string, newId: string) {
  const swap = (s: string) => (s.startsWith(`${oldId}/`) ? `${newId}/${s.slice(oldId.length + 1)}` : s)
  for (const c of canvases) { c.canvasId = swap(c.canvasId); if (c.parentId) c.parentId = swap(c.parentId); if (c.boxNodeId) c.boxNodeId = swap(c.boxNodeId) }
  for (const n of nodes) { n.nodeId = swap(n.nodeId); n.canvasId = swap(n.canvasId); if (n.childCanvasId) n.childCanvasId = swap(n.childCanvasId) }
  for (const e of edges) { e.canvasId = swap(e.canvasId); e.from = swap(e.from); e.to = swap(e.to) }
  for (const r of records) r.canvas = swap(r.canvas)
}

/** 레코드를 그대로 이어 붙임 — 바꾸지 않은 원문은 바이트까지 같다 */
export const printPd = (d: PdDoc) => d.records.map((r) => r.raw).join('') + d.tail

/** 계층·연결만 뽑은 모양(왕복 비교용 — 바이트·자리와 무관) */
export function pdShape(d: PdDoc) {
  return {
    canvases: d.canvases.map((c) => ({ id: c.canvasId, parent: c.parentId ?? null, name: c.name, kind: c.kind })).sort((a, b) => a.id.localeCompare(b.id)),
    nodes: d.nodes.map((n) => ({ id: n.nodeId, kind: n.kind, text: n.text })).sort((a, b) => a.id.localeCompare(b.id)),
    edges: d.edges.map((e) => `${e.from}:${e.outlet}>${e.to}:${e.inlet}`).sort(),
  }
}

// ------------------------------------------------------------------ 편집(같은 변경 연산 — 글이든 그래프든 이 함수들을 거쳐 새 글 하나)

export interface PdEditResult { ok: true; text: string }
export interface PdEditFail { ok: false; why: string }
const fail = (why: string): PdEditFail => ({ ok: false, why })
const splice = (t: string, a: number, b: number, s: string) => t.slice(0, a) + s + t.slice(b)
const pre = (d: PdDoc) => (d.file ? '#X ' : '')
const nl = (d: PdDoc) => (d.text.includes('\n') || d.file ? '\n' : ' ')

/** 캔버스의 '상자를 더할 자리'(마지막 상자 레코드 뒤 = 첫 connect 앞)와 '선을 더할 자리'(restore 앞 · 맨 위는 끝) */
function slots(d: PdDoc, canvasId: string): { box: number; wire: number } | null {
  const c = d.canvases.find((x) => x.canvasId === canvasId)
  if (!c) return null
  const mine = d.records.filter((r) => r.canvas === canvasId)
  const close = c.kind === 'root' ? undefined : mine.find((r) => r.kind === 'restore')
  const wire = close ? close.start : d.records.length ? d.records[d.records.length - 1]!.end : 0
  const kids = d.nodes.filter((n) => n.canvasId === canvasId)
  const lastBox = kids.length ? Math.max(...kids.map((n) => n.sourceSpan[1])) : undefined
  const open = c.kind === 'root' ? (d.file ? d.records[0]?.end ?? 0 : 0) : mine.find((r) => r.kind === 'canvas')?.end ?? 0
  return { box: lastBox ?? open, wire }
}

/** 상자 하나 더함(번호 = 그 캔버스 상자 수 — 기존 번호·선은 그대로) */
export function pdAddBox(text: string, canvasId: string, head: 'obj' | 'msg' | 'text' | 'floatatom', x: number, y: number, body: string): PdEditResult | PdEditFail {
  const d = parsePd(text), s = slots(d, canvasId)
  if (!s) return fail(`캔버스 ${canvasId || '(맨 위)'}가 없음`)
  if (!Number.isInteger(x) || !Number.isInteger(y)) return fail('자리는 정수')
  if (/(^|[^\\]);/.test(body)) return fail('글에 탈출하지 않은 ; 가 있음')
  const tail = head === 'floatatom' ? ' 5 0 0 0 - - - 0' : body ? ` ${body}` : ''
  return { ok: true, text: splice(text, s.box, s.box, `${nl(d)}${pre(d)}${head} ${x} ${y}${tail};`) }
}

/** 하위 패치 [pd 이름] 하나 더함 — 평평한 앱 글이면 먼저 .pd 꼴로 바꿈(pdToFile) */
export function pdAddSubpatch(text: string, canvasId: string, name: string, x: number, y: number): PdEditResult | PdEditFail {
  if (!/^[A-Za-z_][\w.-]{0,63}$/.test(name)) return fail('하위 패치 이름: 글자로 시작, 64자까지(공백 없음)')
  const base = parsePd(text).file ? text : pdToFile(text)
  const d = parsePd(base), s = slots(d, canvasId)
  if (!s) return fail(`캔버스 ${canvasId || '(맨 위)'}가 없음`)
  return { ok: true, text: splice(base, s.box, s.box, `\n#N canvas 0 50 450 300 ${name} 0;\n#X restore ${x} ${y} pd ${name};`) }
}

export function pdConnect(text: string, canvasId: string, a: number, o: number, b: number, i: number): PdEditResult | PdEditFail {
  const d = parsePd(text), s = slots(d, canvasId)
  if (!s) return fail(`캔버스 ${canvasId || '(맨 위)'}가 없음`)
  const id = (k: number) => (canvasId ? `${canvasId}/${k}` : `${k}`)
  if (![a, b].every((k) => d.nodes.some((n) => n.nodeId === id(k)))) return fail('그 캔버스에 없는 상자 번호')
  if (d.edges.some((e) => e.from === id(a) && e.outlet === o && e.to === id(b) && e.inlet === i)) return fail('이미 있는 선')
  return { ok: true, text: splice(text, s.wire, s.wire, `${nl(d)}${pre(d)}connect ${a} ${o} ${b} ${i};`) }
}

export function pdDisconnect(text: string, canvasId: string, a: number, o: number, b: number, i: number): PdEditResult | PdEditFail {
  const d = parsePd(text), id = (k: number) => (canvasId ? `${canvasId}/${k}` : `${k}`)
  const e = d.edges.find((x) => x.canvasId === canvasId && x.from === id(a) && x.outlet === o && x.to === id(b) && x.inlet === i)
  if (!e) return fail('없는 선')
  return { ok: true, text: splice(text, e.sourceSpan[0], e.sourceSpan[1], '') }
}

/** 상자 글 바꾸기(x y 와 `, f N` 폭은 그대로). 하위 패치 상자는 restore 레코드의 `pd 이름`을 바꿈 */
export function pdSetText(text: string, nodeId: string, body: string): PdEditResult | PdEditFail {
  const d = parsePd(text), n = d.nodes.find((x) => x.nodeId === nodeId)
  if (!n) return fail(`상자 ${nodeId}가 없음`)
  if (/(^|[^\\]);/.test(body)) return fail('글에 탈출하지 않은 ; 가 있음')
  if (n.kind === 'array') return fail('배열 레코드는 글 칸으로 고침(원문 그대로)')
  if (n.kind === 'subpatch' || n.kind === 'graph') {
    const r = d.records.find((x) => x.kind === 'restore' && x.end === n.sourceSpan[1])!
    const w = r.atoms.slice(0, 3)
    if (n.kind === 'subpatch' && !/^pd(\s|$)/.test(body)) return fail('하위 패치 상자 글은 "pd 이름"')
    return { ok: true, text: splice(text, r.start, r.end, `${r.lead}${r.chunk ? r.chunk + ' ' : ''}${w.join(' ')} ${body};`) }
  }
  const r = d.records.find((x) => x.start === n.sourceSpan[0])!
  const width = (() => { const k = r.atoms.lastIndexOf(','); return k >= 0 && r.atoms[k + 1] === 'f' && r.atoms.length === k + 3 ? `, f ${r.atoms[k + 2]}` : '' })()
  if (n.head === 'floatatom' || n.head === 'symbolatom' || n.head === 'listbox') return fail('숫자·기호 상자 설정은 글 칸으로 고침(원문 그대로)')
  return { ok: true, text: splice(text, r.start, r.end, `${r.lead}${r.chunk ? r.chunk + ' ' : ''}${r.atoms.slice(0, 3).join(' ')}${body ? ' ' + body : ''}${width};`) }
}

export function pdMove(text: string, nodeId: string, x: number, y: number): PdEditResult | PdEditFail {
  const d = parsePd(text), n = d.nodes.find((q) => q.nodeId === nodeId)
  if (!n || n.kind === 'array') return fail(`자리를 옮길 수 있는 상자 ${nodeId}가 없음`)
  if (!Number.isInteger(x) || !Number.isInteger(y)) return fail('자리는 정수')
  const r = n.kind === 'subpatch' || n.kind === 'graph' ? d.records.find((q) => q.kind === 'restore' && q.end === n.sourceSpan[1])! : d.records.find((q) => q.start === n.sourceSpan[0])!
  const a = [...r.atoms]; a[1] = String(x); a[2] = String(y)
  return { ok: true, text: splice(text, r.start, r.end, `${r.lead}${r.chunk ? r.chunk + ' ' : ''}${a.join(' ')};`) }
}

/** 상자 지우기: 그 상자(하위 패치면 캔버스 전체)·그 상자에 닿은 선을 지우고 뒤 번호를 Pd처럼 하나씩 당김. 보존 레코드가 있는 캔버스에서는 거절 */
export function pdRemove(text: string, nodeId: string): PdEditResult | PdEditFail {
  const d = parsePd(text), n = d.nodes.find((q) => q.nodeId === nodeId)
  if (!n) return fail(`상자 ${nodeId}가 없음`)
  const c = d.canvases.find((q) => q.canvasId === n.canvasId)!
  if (c.safeOnly) return fail(`이 캔버스에 원문만 보존하는 레코드가 있어(${c.preserved[0]!.why}) 번호를 다시 매기는 지우기는 막아요 — 글 칸에서 직접 고치세요`)
  const cuts: [number, number, string][] = [[n.sourceSpan[0], n.sourceSpan[1], '']]
  for (const e of d.edges.filter((q) => q.canvasId === n.canvasId)) {
    const ai = Number(e.from.split('/').pop()), bi = Number(e.to.split('/').pop())
    if (ai === n.index || bi === n.index) { cuts.push([e.sourceSpan[0], e.sourceSpan[1], '']); continue }
    if (ai > n.index || bi > n.index) {
      const r = d.records.find((q) => q.start === e.sourceSpan[0])!
      cuts.push([r.start, r.end, `${r.lead}${r.chunk ? r.chunk + ' ' : ''}connect ${ai > n.index ? ai - 1 : ai} ${e.outlet} ${bi > n.index ? bi - 1 : bi} ${e.inlet};`])
    }
  }
  let out = text
  for (const [a, b, s] of cuts.sort((p, q) => q[0] - p[0])) out = splice(out, a, b, s)
  return { ok: true, text: out }
}

/** 앱 평평한 글 → .pd 파일 꼴(머리 캔버스 + 문장마다 '#X ') — 하위 패치를 처음 만들 때 한 번(명시적 바꿈) */
export function pdToFile(flat: string): string {
  const body = splitRecords(flat).stmts.map((s) => s.body.trim()).filter((s) => s && !/^(clear|disconnect)\b/.test(s)).map((s) => `#X ${s.replace(/\s*\n\s*/g, ' ')};`)
  return ['#N canvas 0 50 450 300 12;', ...body].join('\n') + '\n'
}

// ------------------------------------------------------------------ 실행 글(앱 안 Pd)

const NON_ASCII = /[^\x20-\x7e\t\n\r]/
const NON_ASCII_G = /[^\x20-\x7e\t\n\r]/gu
/**
 * 실행 글 판(작품에 rt로 기록 — 판이 바뀌면 옛 작품도 그대로 열리고, 화면이 "새 판으로 다시 만들기"를 알림. pd-defs pdStoreProblems).
 *  1 = 하위 패치를 `__send pd-별칭`으로 지음(12-02 첫 판 — 검토 E1 별칭 충돌·E3 loadbang·E4 배열 값·E5 이름 꼴이 Pd와 달랐음)
 *  2 = .pd 레코드를 그대로 엔진의 Pd 파일 읽기 길(`__pdx`, engine/puredata-lite/pd_engine.c)로 — 별칭 없음
 */
export const PD_RUNTIME_V = 2
/** 실행 글에 넣는 #X 머리말(나머지는 넣지 않음 — 이유는 notes). 엔진이 Pd 캔버스에 그대로 보낸다 */
export { PDX_HEADS }
export interface PdRuntime { text: string; notes: string[]; blocked: string[] }
/**
 * 정본 → 앱 안 Pd(pde_fudi)에 넣을 글. 앱 평평한 글이면 그대로(바이트까지).
 * .pd 정본이면(판 2): `__pdx 1;` + 레코드(맨 위 `#N canvas` 머리 빼고) + `__pdx 0;` — 엔진이 Pd 자신의 평가기(binbuf_eval)로 pd-canvas 안에
 * 파일처럼 짓고 끝에 canvas_loadbang. 그래서 하위 패치 이름·$0·쉼표(, f N)·배열 #A·[loadbang]이 파일을 연 Pd와 같다(tools/pd-d1-engine.test.ts).
 * 넣지 않는 것(번호에 들지 않는 것만 — 상자 번호가 Pd와 같게):
 *  - #X declare(경로·라이브러리 — 처리기에 파일 없음) · #N struct 등 모르는 레코드 · 모르는 #X 머리말(Pd도 상자를 만들지 않음)
 *  - #X scalar는 Pd에서 상자 번호에 들므로 같은 자리에 주석 상자(번호 유지) + 이유
 * ASCII 밖 글자: 주석은 U+XXXX(실행 글만), 다른 상자는 같은 자리 주석 + 이유. abstraction·[clone]은 원문 그대로 — 정의 글은 실행 글이 아니라 엔진 그래프를 지을 때 앞에 붙임(pd-defs-run.ts `__pdd` · RUE P2).
 */
export function pdRuntime(source: string, pins: DefPins = {}): PdRuntime {
  const d = parsePd(source, pins)
  const blocked = d.nodes.filter((n) => n.supportStatus.level === 'runtime-blocked').map((n) => `${n.nodeId}: ${n.supportStatus.why}`)
  if (!d.file) return { text: source, notes: [], blocked }
  const out: string[] = ['__pdx 1;'], notes: string[] = []
  const nodeAt = new Map(d.nodes.map((n) => [n.sourceSpan[0], n]))
  d.records.forEach((r, k) => {
    if (k === 0) return // 맨 위 캔버스 머리 = pd-canvas 자신
    const head = r.atoms[0] ?? '', where = r.canvas || '(맨 위)'
    const line = `${r.chunk ? r.chunk + ' ' : ''}${r.atoms.join(' ')}`
    if (r.chunk === '#A') { if (r.atoms.every((x) => /^-?[\d.e+-]+$/.test(x))) out.push(`${line};`); else notes.push(`${where}: 배열 값에 수 아닌 것 — 실행 글에 넣지 않음`); return }
    if (r.chunk === '#N') { if (head === 'canvas') out.push(`${line};`); else notes.push(`${where}: 실행 글에 넣지 않음 — #N ${head}(원문 보존)`); return }
    if (r.chunk !== '#X') { notes.push(`${where}: 실행 글에 넣지 않음 — 머리말 ${r.chunk || '없음'}(원문 보존)`); return }
    if (head === 'scalar') { out.push(`#X text 0 0 (scalar - app Pd runtime skips data structures);`); notes.push(`${where}: #X scalar(데이터 구조) — 같은 번호 자리에 주석(원문 보존)`); return }
    if (!PDX_HEADS.has(head)) { notes.push(`${where}: 실행 글에 넣지 않음 — #X ${head}${head === 'declare' ? '(경로·라이브러리 — 처리기에 파일 없음)' : ''}(원문 보존)`); return }
    if (!NON_ASCII.test(line)) { out.push(`${line};`); return }
    const n = nodeAt.get(r.start)
    if (head === 'text') { out.push(`${line.replace(NON_ASCII_G, (ch) => `U+${ch.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0')}`)};`); notes.push(`${n?.nodeId ?? where}: 주석의 ASCII 밖 글자는 실행 글에서 U+XXXX로(정본은 그대로)`); return }
    out.push(`#X text ${r.atoms[1]} ${r.atoms[2]} (non-ASCII box - app Pd cannot read it);`)
    blocked.push(`${n?.nodeId ?? where}: 상자 글에 ASCII 밖 글자 — 앱 안 Pd가 받지 못함(정본은 그대로)`)
  })
  out.push('__pdx 0;')
  return { text: out.join('\n'), notes, blocked }
}

// ------------------------------------------------------------------ AI·MCP·다리 길(평평한 글만 아는 도구)이 정본을 고치는 길(D1 검토 E6 · 명세 00 "사람·AI·MCP·Code Mode 동일한 구조 편집")

/** 정본 맨 위 캔버스를 평평한 앱 글로 보임(하위 패치 = `obj x y pd 이름` · 배열 그래프 = `obj x y graph`) — 도구는 이 글을 읽고 고쳐 돌려준다 */
export function pdRootView(source: string, pins: DefPins = {}): string {
  const d = parsePd(source, pins)
  if (!d.file) return source
  const recAt = new Map(d.records.map((r) => [r.end, r]))
  const lines = d.nodes.filter((n) => n.canvasId === '').sort((a, b) => a.index - b.index).map((n) => {
    if (n.kind === 'subpatch' || n.kind === 'graph') { const r = recAt.get(n.sourceSpan[1])!; return `obj ${r.atoms[1]} ${r.atoms[2]} ${r.atoms.slice(3).join(' ')};` }
    return `${d.records.find((r) => r.start === n.sourceSpan[0])!.atoms.join(' ')};`
  })
  for (const e of d.edges.filter((q) => q.canvasId === '')) lines.push(`connect ${e.from} ${e.outlet} ${e.to} ${e.inlet};`)
  // 도구 길은 ASCII FUDI만(pdProblems) — 실행 글과 같은 U+XXXX(돌려받은 같은 글은 '안 바뀜'으로 짝지어 정본 UTF-8 글자를 지킴)
  return lines.join('\n').replace(NON_ASCII_G, (ch) => `U+${ch.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0')}`)
}

type FlatBox = { head: string; x: number; y: number; body: string; st: string }
function flatParts(t: string): { boxes: FlatBox[]; wires: string[]; other: string[] } {
  const boxes: FlatBox[] = [], wires: string[] = [], other: string[] = []
  for (const s of splitRecords(t).stmts) {
    const a = pdAtoms(s.body); if (!a.length) continue
    if (a[0] === 'connect') { wires.push(a.slice(1).join(' ')); continue }
    if (BOX_HEADS.has(a[0]!)) { boxes.push({ head: a[0]!, x: num(a[1]), y: num(a[2]), body: bodyOf(a.slice(3)).join(' '), st: a.join(' ') }); continue }
    other.push(a.join(' '))
  }
  return { boxes, wires, other }
}

/**
 * 도구가 돌려준 맨 위 평평한 글(next) ← 그 도구가 읽은 글(view = pdRootView(source)) 차이를 정본 편집 연산으로(D1 변경 연산 그대로 → 실행 취소 한 칸은 부르는 쪽 music.set).
 * 짝짓기: 같은 문장은 그대로 · 사이 칸은 차례대로 짝(같은 머리말이면 글·자리 바꾸기) · 남은 옛 상자 = 지우기 · 끝에 붙은 새 상자 = 더하기(Pd처럼 번호는 끝) · 선은 차이만.
 * 도구가 구조에서 다시 지은 글(graphToFudi)이 잃는 것(상자 폭 `, f N` · 숫자 상자 설정)은 바뀐 것으로 치지 않고 정본 것을 지킴.
 * 못 옮기는 것(가운데 끼운 새 상자 · 숫자 상자 머리말 바꾸기 · 하위 캔버스 안)은 거절하고 이유.
 */
export function pdApplyRootFlat(source: string, view: string, next: string, pins: DefPins = {}): PdEditResult | PdEditFail {
  if (pdRootView(source, pins) !== view) return fail('정본이 그새 바뀌었어요 — 다시 읽고 다시')
  const a = flatParts(view), b = flatParts(next)
  if (b.other.some((s) => !/^(clear|coords)\b/.test(s))) return fail(`정본 트랙에서는 상자·선 말고는 못 옮겨요: ${b.other[0]}`)
  if (b.other.some((s) => /^clear\b/.test(s))) return fail('정본 트랙을 clear로 통째 지우지 않아요 — 지울 상자를 고르거나 Pd 구조 칸에서')
  // 같은 문장 기준 최장 공통 부분열
  const n = a.boxes.length, m = b.boxes.length, L = Array.from({ length: n + 1 }, () => new Int32Array(m + 1))
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i]![j] = a.boxes[i]!.st === b.boxes[j]!.st ? L[i + 1]![j + 1]! + 1 : Math.max(L[i + 1]![j]!, L[i]![j + 1]!)
  const pairs: [number, number][] = []
  for (let i = 0, j = 0; i < n && j < m;) { if (a.boxes[i]!.st === b.boxes[j]!.st) { pairs.push([i, j]); i++; j++ } else if (L[i + 1]![j]! >= L[i]![j + 1]!) i++; else j++ }
  const mods: [number, number][] = [], dels: number[] = [], adds: number[] = []
  const d0 = parsePd(source, pins), root = d0.nodes.filter((q) => q.canvasId === '').sort((p, q) => p.index - q.index)
  // 바뀐 구간 안에서는 **맞는 꼴끼리만** 차례대로 짝(2차 검토 N3: 하위 패치를 지우고 뒤 상자를 고치면 지운 하위 패치와 고친 상자가 짝지어져
  // "하위 패치 상자 글은 'pd 이름'"이라는 엉뚱한 이유로 거절됐음) — 하위 패치는 `pd …` 상자와만, 나머지는 같은 머리말끼리. 짝 없는 옛 상자 = 지움 · 새 상자 = 끝에 더함
  const fits = (i: number, j: number) => { const o = a.boxes[i]!, w = b.boxes[j]!, sub = root[i]?.kind === 'subpatch'; return sub ? w.head === 'obj' && /^pd(\s|$)/.test(w.body) : o.head === w.head }
  let pi = 0, pj = 0
  for (const [i, j] of [...pairs, [n, m] as [number, number]]) {
    let nk = pj
    const used = new Set<number>()
    for (let k = pi; k < i; k++) {
      let hit = -1
      for (let q = nk; q < j; q++) if (fits(k, q)) { hit = q; break }
      if (hit < 0) { dels.push(k); continue }
      mods.push([k, hit]); used.add(hit); nk = hit + 1
    }
    const extra = []; for (let q = pj; q < j; q++) if (!used.has(q)) extra.push(q)
    if (extra.length) {
      if (i !== n) return fail(`새 상자(${b.boxes[extra[0]!]!.st.slice(0, 40)})를 가운데에 끼울 수 없어요(Pd 상자 번호는 끝에 붙음) — 끝에 더하거나 Pd 구조 칸에서`)
      if (extra.some((q) => used.size && q < Math.max(...used))) return fail('지운 상자 자리에 새 상자를 넣고 그 뒤 상자도 고치는 것은 한 번에 못 해요(Pd 상자 번호는 끝에 붙음) — 나눠서 하거나 Pd 구조 칸에서')
      adds.push(...extra)
    }
    pi = i + 1; pj = j + 1
  }
  let t = source
  for (const [i, j] of mods) {
    const o = a.boxes[i]!, w = b.boxes[j]!, node = root[i]!
    const atom = ['floatatom', 'symbolatom', 'listbox'].includes(o.head)
    if (o.head !== w.head && !(node.kind === 'subpatch' && w.head === 'obj')) return fail(`상자 ${i}: ${o.head} → ${w.head}로 바꾸기는 Pd 구조 칸에서(지우고 새로)`)
    if (o.x !== w.x || o.y !== w.y) { const r = pdMove(t, node.nodeId, w.x, w.y); if (!r.ok) return r; t = r.text }
    if (!atom && o.body !== w.body) { const r = pdSetText(t, node.nodeId, w.body); if (!r.ok) return r; t = r.text }
  }
  for (const i of [...dels].sort((p, q) => q - p)) { const r = pdRemove(t, root[i]!.nodeId); if (!r.ok) return r; t = r.text }
  for (const j of adds) { const w = b.boxes[j]!; if (!['obj', 'msg', 'text', 'floatatom'].includes(w.head)) return fail(`${w.head} 상자 더하기는 Pd 구조 칸에서`); const r = pdAddBox(t, '', w.head as 'obj', w.x, w.y, w.head === 'floatatom' ? '' : w.body); if (!r.ok) return r; t = r.text }
  const want = new Set(b.wires), have = parsePd(t, pins).edges.filter((e) => e.canvasId === '').map((e) => `${e.from} ${e.outlet} ${e.to} ${e.inlet}`)
  for (const k of have) if (!want.has(k)) { const [p, o, q, i] = k.split(' ').map(Number); const r = pdDisconnect(t, '', p!, o!, q!, i!); if (!r.ok) return r; t = r.text }
  const now = new Set(parsePd(t, pins).edges.filter((e) => e.canvasId === '').map((e) => `${e.from} ${e.outlet} ${e.to} ${e.inlet}`))
  for (const k of want) if (!now.has(k)) { const [p, o, q, i] = k.split(' ').map(Number); const r = pdConnect(t, '', p!, o!, q!, i!); if (!r.ok) return fail(`선 ${k}: ${r.why}`); t = r.text }
  return { ok: true, text: t }
}
