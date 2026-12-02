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
          node.supportStatus = { level: 'runtime-blocked', why: `[clone] ${c.count}개 — 정의 하나 + 복제 인스턴스(모델·편집). 앱 안 Pd는 아직 파일 정의를 열지 못함(P2)${c.unknownFlags.length ? ` · 모르는 깃발 ${c.unknownFlags.join(' ')}(원문 보존)` : ''}` }
        } else node.supportStatus = { level: 'preserved', why: '[clone] 인자를 읽지 못함 — 원문 보존' }
      } else if (head === 'obj' && pins[cls] !== undefined) {
        node.kind = 'abstraction'; node.definitionRef = `${cls}@${pins[cls]}`; node.instanceArgs = body.slice(1)
        node.supportStatus = { level: 'runtime-blocked', why: 'abstraction — 버전 고정 정의 + 인스턴스(모델·편집). 앱 안 Pd는 아직 파일 정의를 열지 못함(P2)' }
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
export interface PdRuntime { text: string; notes: string[]; blocked: string[] }
/**
 * 정본 → 앱 안 Pd(pde_fudi)에 넣을 평평한 글. 같은 커널이 받는 글이다(엔진 변경 없음).
 *  - 하위 패치: `obj x y pd 이름;` 뒤 안쪽 문장을 `__send pd-이름 …;`. 이름이 겹치거나 없으면 별칭으로 지은 뒤 `rename`으로 원래 이름에 묶음
 *    (Pd처럼 같은 이름 [pd]가 여럿이면 pd-이름이 모두에 묶임 — 겹칠 때 뜻이 같다).
 *  - 배열 그래프: 같은 자리(상자 번호)에 [pd 별칭] 하나 + 안에 배열마다 [table 이름 크기] + 저장된 값(#A)을 시간 0에 보냄. 화면 그림은 다름(note).
 *  - 앱 평평한 글이면 그대로(바이트까지).
 *  - abstraction·clone: 원문 상자 그대로(앱 안 Pd는 깨진 상자로 보임) + blocked 이유.
 */
export function pdRuntime(source: string, pins: DefPins = {}): PdRuntime {
  const d = parsePd(source, pins)
  if (!d.file) return { text: source, notes: [], blocked: d.nodes.filter((n) => n.supportStatus.level === 'runtime-blocked').map((n) => `${n.nodeId}: ${n.supportStatus.why}`) }
  const out: string[] = [], notes: string[] = [], blocked: string[] = [], init: string[] = []
  const names = new Map<string, number>()
  for (const c of d.canvases) if (c.kind === 'subpatch') names.set(c.name, (names.get(c.name) ?? 0) + 1)
  let alias = 0
  const recOf = (n: PdNode) => d.records.find((r) => r.start === n.sourceSpan[0])!
  const emit = (canvasId: string, prefix: string) => {
    const kids = d.nodes.filter((n) => n.canvasId === canvasId).sort((a, b) => a.index - b.index)
    for (const n of kids) {
      if (n.supportStatus.level === 'runtime-blocked') blocked.push(`${n.nodeId}: ${n.supportStatus.why}`)
      if (n.kind === 'subpatch') {
        const c = d.canvases.find((q) => q.canvasId === n.childCanvasId)!
        const unique = c.name && names.get(c.name) === 1
        const nm = unique ? c.name : `cw-sub${++alias}`
        const restore = d.records.find((r) => r.kind === 'restore' && r.end === n.sourceSpan[1])!
        out.push(`${prefix}obj ${restore.atoms[1]} ${restore.atoms[2]} pd ${nm};`)
        emit(c.canvasId, `__send pd-${nm} `)
        if (!unique && c.name) { out.push(`__send pd-${nm} rename ${c.name};`); notes.push(`${n.nodeId}: 같은 이름 [pd ${c.name}]가 여럿 — 별칭으로 지은 뒤 이름을 되돌림`) }
        else if (!c.name) notes.push(`${n.nodeId}: 이름 없는 [pd] — 별칭 ${nm}`)
        continue
      }
      if (n.kind === 'graph') {
        const c = d.canvases.find((q) => q.canvasId === n.childCanvasId)!, nm = `cw-graph${++alias}`
        const restore = d.records.find((r) => r.kind === 'restore' && r.end === n.sourceSpan[1])!
        out.push(`${prefix}obj ${restore.atoms[1]} ${restore.atoms[2]} pd ${nm};`)
        const arrs = d.records.filter((r) => r.canvas === c.canvasId)
        let k = 0, last: string | null = null
        for (const r of arrs) {
          if (r.kind === 'array') { const [nmA, size] = [r.atoms[1]!, r.atoms[2]!]; out.push(`__send pd-${nm} obj 0 ${k++ * 20} table ${nmA} ${size};`); last = nmA }
          else if (r.kind === 'arraydata' && last) init.push(`__send ${last} ${r.atoms.join(' ')};`) // #A 시작번호 값… = 배열에 목록 보내기와 같은 뜻
        }
        notes.push(`${n.nodeId}: 배열 그래프 → 같은 자리 [pd ${nm}] 안 [table](이름·크기·값 같음 · 그림은 다름)`)
        continue
      }
      if (n.kind === 'array') continue // 그래프 안에서 위가 처리
      const r = recOf(n), body = bodyOf(r.atoms)
      // 상자 폭 `, f N`(화면 전용): 앱 엔진 pde_fudi는 쉼표를 상자 안 원자로 받아 [print m \, f 20]처럼 상자 뜻이 바뀜(파일 열기와 다름 — D1-T02 시험이 찾음) → 실행 글에서 뺌
      if (body.length !== r.atoms.length) notes.push(`${n.nodeId}: 상자 폭(, f ${r.atoms[r.atoms.length - 1]})은 화면 전용 — 실행 글에서 뺌(정본은 그대로)`)
      const line = body.join(' ')
      if (!NON_ASCII.test(line)) { out.push(`${prefix}${line};`); continue }
      // 앱 안 Pd(fudi)는 ASCII만 받음(11-25 결함 4와 같은 규칙): 주석은 U+XXXX로 바꾼 사본, 다른 상자는 번호 자리만 지키고 이유를 남김(지어내지 않음)
      if (n.head === 'text') { out.push(`${prefix}${line.replace(NON_ASCII_G, (ch) => `U+${ch.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0')}`)};`); notes.push(`${n.nodeId}: 주석의 ASCII 밖 글자는 실행 글에서 U+XXXX로(정본은 그대로)`); continue }
      out.push(`${prefix}text ${r.atoms[1]} ${r.atoms[2]} (ASCII 밖 글자가 있는 상자 — 앱 안 Pd가 못 받음);`)
      blocked.push(`${n.nodeId}: 상자 글에 ASCII 밖 글자 — 앱 안 Pd가 받지 못함(정본은 그대로)`)
    }
    for (const e of d.edges.filter((q) => q.canvasId === canvasId)) out.push(`${prefix}connect ${e.from.split('/').pop()} ${e.outlet} ${e.to.split('/').pop()} ${e.inlet};`)
    const coords = d.records.find((r) => r.canvas === canvasId && r.kind === 'coords')
    if (coords && canvasId) out.push(`${prefix}${coords.atoms.join(' ')};`)
  }
  emit('', '')
  for (const c of d.canvases) for (const p of c.preserved) notes.push(`${c.canvasId || '(맨 위)'}: 실행 글에 넣지 않음 — ${p.why}`)
  return { text: [...out, ...init].join('\n'), notes, blocked }
}
