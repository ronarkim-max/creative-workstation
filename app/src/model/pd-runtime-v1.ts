/**
 * D1 실행 글 **판 1** 생성기(12-02 첫 판 — 288bf51b의 pdRuntime 그대로 · 바꾸지 않음). 지금 실행 글은 판 2(pd-record.ts pdRuntime · `__pdx`).
 * 쓰는 곳: 옛 판(rt 없음·1) 작품의 patch를 정본과 대조(pd-defs pdStoreProblems — 2차 검토 N1: 대조 없이 받으면 `__send pd-host …`로
 * 엔진의 숨은 host 캔버스에 지울 수 없는 상자를 지을 수 있었음). 판 1 글을 새로 만들지 않는다(옛 작품 확인만 — 열면 새 판으로 다시 만들기 알림).
 */
import { parsePd, type DefPins, type PdNode, type PdRuntime } from './pd-record.ts'

const bodyOf = (atoms: string[]) => { const k = atoms.lastIndexOf(','); return k >= 0 && atoms[k + 1] === 'f' && atoms.length === k + 3 ? atoms.slice(0, k) : atoms }
// oxlint-disable-next-line no-control-regex -- 판 1 그대로(ASCII 검사)
const NON_ASCII = /[^\x20-\x7e\t\n\r]/
// oxlint-disable-next-line no-control-regex -- 판 1 그대로
const NON_ASCII_G = /[^\x20-\x7e\t\n\r]/gu
/** 판 1이 하위 패치 이름으로 쓰면 엔진의 숨은 캔버스(pd-host)·사용자 캔버스(pd-canvas)에 묶이는 이름 — 판 1 정본에서 막음 */
export const PD_V1_RESERVED = new Set(['host', 'host.pd', 'canvas'])

export function pdRuntimeV1(source: string, pins: DefPins = {}): PdRuntime {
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
