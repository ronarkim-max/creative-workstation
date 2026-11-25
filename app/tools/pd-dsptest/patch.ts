/**
 * PD-MCP-PORT-01 6B — 패치 글(앱 FUDI 꼴 또는 .pd 파일 꼴) ↔ 캔버스 나무, 그리고 가상 프로브를 끼운 "사본" 만들기.
 * 원본 글은 절대 고치지 않는다: 모든 함수는 새 글을 돌려준다.
 * 경로(path): 맨 위 캔버스(pd-canvas)의 상자 번호 "3", 하위 패치 안이면 "3/1" (Pd의 객체 번호 = 만든 순서).
 */
import { fudiStatements } from '../../src/model/music-pd.ts'

export interface PdBox { index: number; head: string; atoms: string[]; text: string; cls: string; sub?: PdCanvas }
export interface PdCanvas { name: string; boxes: PdBox[]; connections: [number, number, number, number][]; extra: string[] }

const BOX_HEADS = new Set(['obj', 'msg', 'floatatom', 'symbolatom', 'listbox', 'text'])

/** .pd 파일 글이면 true("#N canvas"로 시작) */
export const isPdFile = (t: string) => /^\s*#N\s+canvas/.test(t)

/** 글 → 캔버스 나무. .pd 꼴의 하위 패치(#N canvas … #X restore x y pd 이름)도 받는다. */
export function parsePatch(text: string): PdCanvas {
  const root: PdCanvas = { name: 'pd-canvas', boxes: [], connections: [], extra: [] }
  const stack: PdCanvas[] = [root]
  const pdFile = isPdFile(text)
  let first = pdFile
  for (const raw of fudiStatements(text)) {
    let s = raw.replace(/\s+/g, ' ').trim()
    if (pdFile) {
      if (s.startsWith('#N canvas')) {
        if (first) { first = false; continue } // 파일 맨 위 캔버스 = pd-canvas 자신
        stack.push({ name: '', boxes: [], connections: [], extra: [] }); continue
      }
      if (s.startsWith('#X restore')) {
        const child = stack.pop()!; const parent = stack[stack.length - 1]!
        const atoms = s.split(' ').slice(4) // #X restore x y pd 이름…
        const x = s.split(' ')[2], y = s.split(' ')[3]
        child.name = atoms[0] === 'pd' && atoms[1] ? `pd-${atoms[1]}` : ''
        parent.boxes.push({ index: parent.boxes.length, head: 'obj', atoms: [x!, y!, ...atoms], text: atoms.join(' '), cls: atoms[0] ?? '', sub: child })
        continue
      }
      if (s.startsWith('#X ')) s = s.slice(3)
      else { stack[stack.length - 1]!.extra.push(s); continue } // #A 등(배열 내용) — 그대로 둠(아래 한계)
    }
    const at = s.split(' '), head = at[0]!, cv = stack[stack.length - 1]!
    if (head === 'connect' && at.length >= 5) { cv.connections.push([+at[1]!, +at[2]!, +at[3]!, +at[4]!]); continue }
    if (BOX_HEADS.has(head)) {
      const body = head === 'obj' || head === 'msg' || head === 'text' ? at.slice(3) : []
      cv.boxes.push({ index: cv.boxes.length, head, atoms: at.slice(1), text: body.join(' '), cls: head === 'obj' ? body[0] ?? '' : head })
      continue
    }
    cv.extra.push(s)
  }
  return root
}

/** 나무 → 앱 Pd 엔진(pde_fudi)에 넣을 FUDI. 하위 패치 안은 `__send pd-이름 …`(엔진 입구와 같은 뜻). */
export function toFudi(c: PdCanvas): string {
  const out: string[] = []
  const emit = (cv: PdCanvas, pre: string) => {
    for (const b of cv.boxes) {
      out.push(`${pre}${b.head} ${b.atoms.join(' ')};`)
      if (b.sub) { if (!b.sub.name) throw new Error('이름 없는 하위 패치는 FUDI로 지을 수 없음'); emit(b.sub, `__send ${b.sub.name} `) }
    }
    for (const k of cv.connections) out.push(`${pre}connect ${k.join(' ')};`)
  }
  emit(c, '')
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

const clone = (c: PdCanvas): PdCanvas => ({ name: c.name, extra: [...c.extra], connections: c.connections.map((k) => [...k] as [number, number, number, number]), boxes: c.boxes.map((b) => ({ ...b, atoms: [...b.atoms], sub: b.sub ? clone(b.sub) : undefined })) })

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
