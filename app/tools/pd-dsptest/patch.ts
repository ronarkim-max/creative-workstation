/**
 * PD-MCP-PORT-01 6B — 패치 글(앱 FUDI 꼴 또는 .pd 파일 꼴) ↔ 캔버스 나무, 그리고 가상 프로브를 끼운 "사본" 만들기.
 * 원본 글은 절대 고치지 않는다: 모든 함수는 새 글을 돌려준다.
 * 경로(path): 맨 위 캔버스(pd-canvas)의 상자 번호 "3", 하위 패치 안이면 "3/1" (Pd의 객체 번호 = 만든 순서).
 */
import { parsePd, type PdDoc } from '../../src/model/pd-record.ts'

export interface PdBox { index: number; head: string; atoms: string[]; text: string; cls: string; sub?: PdCanvas
  /** D1: 이 상자 뒤에 딸린 원문 레코드(배열의 #A 값 · 하위 캔버스의 #X coords) — 실행 글에 그대로 */ tail?: string[] }
export interface PdCanvas { name: string; boxes: PdBox[]; connections: [number, number, number, number][]; extra: string[]
  /** D1: 하위 캔버스의 #N canvas 머리 원자(없으면 기본) */ head?: string[] }

/** .pd 파일 글이면 true("#N canvas"로 시작) */
export const isPdFile = (t: string) => /^\s*#N\s+canvas/.test(t)

/**
 * 글 → 캔버스 나무. 읽기는 앱 정본 읽개(src/model/pd-record.ts parsePd — 손실 없는 레코드)를 그대로 쓴다(ICP: 읽개 하나 — 예전 따로 읽개는
 * 공백을 줄이고 #X coords·#A·restore 자리를 잃었음). 앱 평평한 글(FUDI)도 같은 읽개.
 */
export function parsePatch(text: string): PdCanvas {
  const d: PdDoc = parsePd(text)
  const recAt = new Map(d.records.map((r) => [r.start, r])), recEnd = new Map(d.records.map((r) => [r.end, r]))
  const build = (id: string, name: string): PdCanvas => {
    const c = d.canvases.find((q) => q.canvasId === id)!
    const cv: PdCanvas = { name, boxes: [], connections: [], extra: c.preserved.map((p) => p.text) }
    const open = id ? d.records.find((r) => r.canvas === id && r.kind === 'canvas') : undefined
    if (open) cv.head = open.atoms
    for (const n of d.nodes.filter((q) => q.canvasId === id).sort((p, q) => p.index - q.index)) {
      if (n.childCanvasId) {
        const r = recEnd.get(n.sourceSpan[1])!, ch = d.canvases.find((q) => q.canvasId === n.childCanvasId)!
        const sub = build(n.childCanvasId, ch.kind === 'subpatch' ? (ch.name ? `pd-${ch.name}` : '') : '')
        const coords = d.records.filter((q) => q.canvas === n.childCanvasId && q.kind === 'coords').map((q) => q.atoms.join(' '))
        cv.boxes.push({ index: n.index, head: 'obj', atoms: r.atoms.slice(1), text: r.atoms.slice(3).join(' '), cls: r.atoms[3] ?? '', sub, ...(coords.length ? { tail: coords } : {}) })
        continue
      }
      const r = recAt.get(n.sourceSpan[0])!
      const k = d.records.indexOf(r), tail: string[] = []
      for (let j = k + 1; j < d.records.length && d.records[j]!.kind === 'arraydata'; j++) tail.push(`#A ${d.records[j]!.atoms.join(' ')}`)
      cv.boxes.push({ index: n.index, head: r.atoms[0]!, atoms: r.atoms.slice(1), text: n.text, cls: n.kind === 'obj' || n.kind === 'clone' || n.kind === 'abstraction' ? n.cls : r.atoms[0]!, ...(tail.length ? { tail } : {}) })
    }
    cv.connections = d.edges.filter((e) => e.canvasId === id).map((e) => [Number(e.from.split('/').pop()), e.outlet, Number(e.to.split('/').pop()), e.inlet])
    return cv
  }
  return build('', 'pd-canvas')
}

const hasSub = (c: PdCanvas): boolean => c.boxes.some((b) => !!b.sub)
/**
 * 나무 → 앱 Pd 엔진(pde_fudi)에 넣을 글. 하위 캔버스가 없으면 예전 평평한 FUDI 그대로.
 * 있으면 앱 실행 글 판 2와 같은 꼴(`__pdx 1;` … .pd 레코드 … `__pdx 0;` — 엔진이 Pd 파일 읽기 길로 짓고 끝에 loadbang · src/model/pd-record.ts pdRuntime).
 * 계측 네이티브 pd-serve도 같은 C이니 engine/puredata-lite/build-serve.sh로 다시 지은 판이어야 __pdx를 안다.
 */
export function toFudi(c: PdCanvas, form: 'pdx' | 'legacy' = 'pdx'): string {
  const out: string[] = []
  if (hasSub(c) && form === 'legacy') { // __pdx를 모르는 옛 네이티브 pd-serve 판만(이름 있는 하위 패치 · 같은 이름이 둘이면 Pd와 다를 수 있음 — D1 검토 E1)
    const em = (cv: PdCanvas, pre: string) => {
      for (const b of cv.boxes) { out.push(`${pre}${b.head} ${b.atoms.join(' ')};`); if (b.sub) { if (!b.sub.name) throw new Error('이름 없는 하위 패치는 옛 판 FUDI로 지을 수 없음'); em(b.sub, `__send ${b.sub.name} `) } }
      for (const k of cv.connections) out.push(`${pre}connect ${k.join(' ')};`)
    }
    em(c, ''); return out.join('\n') + '\n'
  }
  if (!hasSub(c)) {
    for (const b of c.boxes) out.push(`${b.head} ${b.atoms.join(' ')};`)
    for (const k of c.connections) out.push(`connect ${k.join(' ')};`)
    return out.join('\n') + '\n'
  }
  const emit = (cv: PdCanvas) => {
    for (const b of cv.boxes) {
      if (b.sub) {
        out.push(`#N ${(b.sub.head ?? ['canvas', '0', '50', '450', '300', b.sub.name.replace(/^pd-/, '') || '(subpatch)', '0']).join(' ')};`)
        emit(b.sub); for (const t of b.tail ?? []) out.push(`#X ${t};`)
        out.push(`#X restore ${b.atoms.join(' ')};`)
        continue
      }
      out.push(`#X ${b.head} ${b.atoms.join(' ')};`); for (const t of b.tail ?? []) out.push(`${t};`)
    }
    for (const k of cv.connections) out.push(`#X connect ${k.join(' ')};`)
  }
  out.push('__pdx 1;'); emit(c); out.push('__pdx 0;')
  return out.join('\n') + '\n'
}

export function canvasAt(root: PdCanvas, path: string): { canvas: PdCanvas; box: PdBox } {
  const parts = path.split('/').map(Number); let cv = root
  for (let i = 0; i < parts.length; i++) {
    const b = cv.boxes[parts[i]!]
    if (!b) throw new Error(`경로 ${path}: 상자 없음`)
    if (i === parts.length - 1) return { canvas: cv, box: b }
    if (!b.sub) throw new Error(`경로 ${path}: 하위 패치 아님`)
    cv = b.sub
  }
  throw new Error('빈 경로')
}

export function allBoxes(root: PdCanvas): { path: string; box: PdBox; canvas: PdCanvas }[] {
  const r: { path: string; box: PdBox; canvas: PdCanvas }[] = []
  const go = (cv: PdCanvas, pre: string) => { for (const b of cv.boxes) { const p = pre ? `${pre}/${b.index}` : `${b.index}`; r.push({ path: p, box: b, canvas: cv }); if (b.sub) go(b.sub, p) } }
  go(root, ''); return r
}

const clone = (c: PdCanvas): PdCanvas => ({ name: c.name, extra: [...c.extra], ...(c.head ? { head: [...c.head] } : {}), connections: c.connections.map((k) => [...k] as [number, number, number, number]), boxes: c.boxes.map((b) => ({ ...b, atoms: [...b.atoms], sub: b.sub ? clone(b.sub) : undefined, ...(b.tail ? { tail: [...b.tail] } : {}) })) })

/** 프로브 = 어느 상자의 몇 번째 출구. id는 결과 이름. */
export interface Probe { id: string; path: string; outlet?: number }

/** 프로브마다 [dac~ ch]를 그 상자가 있는 캔버스 끝에 더한 사본(원본 상자 번호·연결은 그대로 — 끝에만 붙임). */
export function withProbeTaps(root: PdCanvas, probes: Probe[], firstChannel: number, silenceOriginalDac = false): PdCanvas {
  const c = clone(root)
  if (silenceOriginalDac) for (const { box } of allBoxes(c)) if (box.head === 'obj' && box.cls === 'dac~') {
    const n = Math.max(2, box.atoms.length - 3) // dac~ 인자 수 = 입구 수(없으면 2)
    box.atoms = [box.atoms[0]!, box.atoms[1]!, 'dac~', ...Array(n).fill('999')] // 범위 밖 채널 = Pd가 버림, 입구 수는 같음
    box.text = box.atoms.slice(2).join(' ')
  }
  probes.forEach((p, i) => {
    const { canvas, box } = canvasAt(c, p.path)
    const idx = canvas.boxes.length
    canvas.boxes.push({ index: idx, head: 'obj', atoms: ['0', '0', 'dac~', String(firstChannel + i)], text: `dac~ ${firstChannel + i}`, cls: 'dac~' })
    canvas.connections.push([box.index, p.outlet ?? 0, idx, 0])
  })
  return c
}

/** ASCII 밖 글자(코드 포인트 > 0x7e, 또는 제어 문자)가 있나 */
const NON_ASCII = /[^\x20-\x7e\t\n\r]/
const escapeCp = (s: string) => s.replace(/[^\x20-\x7e\t\n\r]/gu, (ch) => `U+${ch.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0')}`)

export interface AsciiPrep { tree: PdCanvas; commentsEscaped: { path: string; from: string; to: string }[]; nonAsciiBoxes: { path: string; head: string; text: string }[] }
/**
 * 엔진에 넣기 전 ASCII 정리(11-25 결함 4): 앱 wasm의 fudi()는 ASCII만 받아 −1을 돌려준다.
 * - 주석([text])의 ASCII 밖 글자는 `U+00B7` 꼴로 바꾼 **사본**을 돌려줌(주석은 소리에 영향 없음 — 무엇을 바꿨는지 목록으로).
 * - 상자·메시지·숫자 상자 글에 있으면 바꾸지 않고 목록으로(뜻이 바뀌므로 — 부르는 쪽이 명확한 오류를 냄).
 * 원본 나무는 고치지 않는다.
 */
export function asciiPrep(root: PdCanvas): AsciiPrep {
  const tree = clone(root); const commentsEscaped: AsciiPrep['commentsEscaped'] = []; const nonAsciiBoxes: AsciiPrep['nonAsciiBoxes'] = []
  for (const { path, box } of allBoxes(tree)) {
    const whole = box.atoms.join(' ')
    if (!NON_ASCII.test(whole)) continue
    if (box.head === 'text') {
      const from = box.text
      box.atoms = box.atoms.map(escapeCp); box.text = escapeCp(box.text)
      commentsEscaped.push({ path, from, to: box.text })
    } else nonAsciiBoxes.push({ path, head: box.head, text: box.text || whole })
  }
  return { tree, commentsEscaped, nonAsciiBoxes }
}
