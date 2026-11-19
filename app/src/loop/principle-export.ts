/**
 * PRINCIPLE-EXPORT-01 (2026-11-18) — 작품의 식(글로 쓴 계산 규칙 하나: x → 값)을 **다른 대상의 실제 구조**로 내보낸다.
 *  - Blender: Geometry Nodes 수학 노드 사슬(spec) — integrations/blender-embed/gn_from_spec.py가 진짜 bpy로 새 .blend를 짓는다(원본 없음 — 새 파일).
 *    다시 읽으면(gn-rule.ts) 같은 식 구조가 나오고, 진짜 Blender가 계산한 값과 우리 식 값을 수치로 견준다(시험·측정 스크립트).
 *  - Max: `[flonum] → [expr …] → [flonum]` 새 .maxpat 글. 다시 읽어(maxpat-rule.ts) 우리 Max 뜻 모형으로 견준다 — **실제 Max 실행 확인은 아님**(RECONSTRUCTED).
 *  - TouchDesigner: .toe는 닫힌 형식이라 파일만으로 못 짓는다 — '안 됨'(이어진 TD에 짓는 길은 기존 MCP 짓기, 이 파일 범위 밖).
 *  - 내부 엔진: 식 그대로(내보낼 것 없음).
 * 받는 식: x·숫자·pi·사칙·거듭제곱·부호와 아래 함수만. 시간(t)·기억(prev·delay)·조건·반복은 대상마다 뜻이 달라 **옮기지 않고 이유를 말한다**.
 */
import { exprParsed, type Expr } from '../model/expr.ts'

export type ExportTarget = 'internal' | 'blender-gn' | 'max' | 'touchdesigner'
export const EXPORT_TEXT: Record<ExportTarget, string> = { internal: '내부 엔진', 'blender-gn': 'Blender Geometry Nodes', max: 'Max 패치', touchdesigner: 'TouchDesigner' }

/** GN 수학 노드 하나: op = ShaderNodeMath.operation, args = 숫자 | 'x'(그룹 입력) | {ref: 앞 노드 id} */
export type GnArg = number | 'x' | { ref: string }
export interface GnMathSpec { version: 1; input: string; nodes: { id: string; op: string; args: GnArg[] }[]; out: GnArg; source: string }

const GN1: Record<string, string> = { sin: 'SINE', cos: 'COSINE', tan: 'TANGENT', abs: 'ABSOLUTE', floor: 'FLOOR', ceil: 'CEIL', round: 'ROUND', sqrt: 'SQRT', exp: 'EXPONENT', tanh: 'TANH', sign: 'SIGN' }
const GN2: Record<string, string> = { min: 'MINIMUM', max: 'MAXIMUM', pow: 'POWER', atan2: 'ARCTAN2' }
const GNB: Record<string, string> = { '+': 'ADD', '-': 'SUBTRACT', '*': 'MULTIPLY', '/': 'DIVIDE', '^': 'POWER' }
const why = (e: Expr): string => e.k === 'var' ? (e.name === 't' || e.name === 'dt' ? '시간(t·dt)을 쓰는 식은 옮기지 않아요 — 대상마다 시계가 달라요' : e.name === 'prev' || e.name === 'px' ? '지난 값(prev·px)을 쓰는 식은 옮기지 않아요' : `${e.name}는 옮기지 않아요`)
  : e.k === 'delay' ? 'delay(…)는 옮기지 않아요' : e.k === 'loop' || e.k === 'local' ? '반복(sum·fold)은 옮기지 않아요' : e.k === 'if' ? '조건(?:)은 옮기지 않아요' : e.k === 'name' ? '이름 붙인 상태는 옮기지 않아요' : '이 식은 옮기지 않아요'

export function exprToGnSpec(source: string): GnMathSpec | { error: string } {
  const p = exprParsed(source)
  if (!p.ok) return { error: `식을 읽을 수 없어요: ${p.error}` }
  if (p.sets.length || p.names.length) return { error: '이름 붙인 상태가 있는 식은 옮기지 않아요' }
  const nodes: GnMathSpec['nodes'] = []
  const emit = (op: string, args: GnArg[]): GnArg => { const id = `m${nodes.length + 1}`; nodes.push({ id, op, args }); return { ref: id } }
  let used = false
  const go = (e: Expr): GnArg => {
    if (e.k === 'num') return e.v
    if (e.k === 'var') { if (e.name === 'x') { used = true; return 'x' } if (e.name === 'pi') return Math.PI; throw new Error(why(e)) }
    if (e.k === 'un') { if (e.op !== '-') throw new Error('논리 부정(!)은 옮기지 않아요'); return emit('MULTIPLY', [go(e.a), -1]) }
    if (e.k === 'bin') { const op = GNB[e.op]; if (!op) throw new Error(`${e.op} 비교·논리는 옮기지 않아요`); return emit(op, [go(e.a), go(e.b)]) }
    if (e.k === 'call') {
      if (GN1[e.fn]) return emit(GN1[e.fn]!, [go(e.args[0]!)])
      if (GN2[e.fn]) return emit(GN2[e.fn]!, [go(e.args[0]!), go(e.args[1]!)])
      if (e.fn === 'log') return emit('LOGARITHM', [go(e.args[0]!), Math.E])
      if (e.fn === 'clamp') return emit('MINIMUM', [emit('MAXIMUM', [go(e.args[0]!), go(e.args[1]!)]), go(e.args[2]!)])
      if (e.fn === 'mix') { const a = go(e.args[0]!), b = go(e.args[1]!), f = go(e.args[2]!); return emit('MULTIPLY_ADD', [emit('SUBTRACT', [b, a]), f, a]) }
      throw new Error(`${e.fn}(…)은 옮기지 않아요`)
    }
    throw new Error(why(e))
  }
  try { const out = go(p.ast); if (!used) return { error: '입력 x를 쓰지 않는 식이에요 — 옮길 관계가 없어요' }; if (nodes.length > 48) return { error: '노드가 48개를 넘어요' }; return { version: 1, input: 'x', nodes, out, source } } catch (e) { return { error: e instanceof Error ? e.message : String(e) } }
}

const MAX1 = new Set(['sin', 'cos', 'tan', 'abs', 'floor', 'ceil', 'sqrt', 'exp', 'log', 'tanh'])
const MAX2 = new Set(['min', 'max', 'pow'])
/** 우리 식 → Max [expr] 글($f1 = x · 숫자는 모두 실수로 적어 정수 나눗셈이 생기지 않게) */
export function exprToMaxExpr(source: string): { text: string } | { error: string } {
  const p = exprParsed(source)
  if (!p.ok) return { error: `식을 읽을 수 없어요: ${p.error}` }
  if (p.sets.length || p.names.length) return { error: '이름 붙인 상태가 있는 식은 옮기지 않아요' }
  const num = (v: number) => { const s = String(v); return /[.e]/i.test(s) ? (/e/i.test(s) ? v.toFixed(12).replace(/0+$/, '0') : s) : `${s}.` }
  let used = false
  const go = (e: Expr): string => {
    if (e.k === 'num') return e.v < 0 ? `(0. - ${num(-e.v)})` : num(e.v)
    if (e.k === 'var') { if (e.name === 'x') { used = true; return '$f1' } if (e.name === 'pi') return num(Math.PI); throw new Error(why(e)) }
    if (e.k === 'un') { if (e.op !== '-') throw new Error('논리 부정(!)은 옮기지 않아요'); return `(0. - ${go(e.a)})` }
    if (e.k === 'bin') { if (e.op === '^') return `pow(${go(e.a)}, ${go(e.b)})`; if (!'+-*/'.includes(e.op) || e.op.length !== 1) throw new Error(`${e.op} 비교·논리는 옮기지 않아요`); return `(${go(e.a)} ${e.op} ${go(e.b)})` }
    if (e.k === 'call') {
      if (MAX1.has(e.fn) || MAX2.has(e.fn)) return `${e.fn}(${e.args.map(go).join(', ')})`
      if (e.fn === 'clamp') return `min(max(${go(e.args[0]!)}, ${go(e.args[1]!)}), ${go(e.args[2]!)})`
      if (e.fn === 'mix') { const a = go(e.args[0]!); return `(${a} + (${go(e.args[1]!)} - ${a}) * ${go(e.args[2]!)})` }
      throw new Error(`${e.fn}(…)은 Max expr로 옮기지 않아요`)
    }
    throw new Error(why(e))
  }
  try { const text = go(p.ast); if (!used) return { error: '입력 x를 쓰지 않는 식이에요 — 옮길 관계가 없어요' }; return { text } } catch (e) { return { error: e instanceof Error ? e.message : String(e) } }
}

export const EXPORT_IN = 'cw-x', EXPORT_EXPR = 'cw-expr', EXPORT_OUT = 'cw-y'
/** 새 Max 패치 글(원본 없음 — 새 파일로만 씀). 맨 위 comment에 출처·한계를 적는다 */
export function exprToMaxpat(source: string, title = 'Renat Table 식'): { text: string; expr: string } | { error: string } {
  const r = exprToMaxExpr(source)
  if ('error' in r) return r
  const boxes = [
    { box: { id: 'cw-note', maxclass: 'comment', numinlets: 1, numoutlets: 0, patching_rect: [20, 10, 620, 20], text: `${title} — Renat Table에서 내보낸 식(x → 값). 실제 Max에서 돌려 본 것이 아니라 식을 Max expr 글로 옮긴 것.` } },
    { box: { id: EXPORT_IN, maxclass: 'flonum', numinlets: 1, numoutlets: 2, outlettype: ['', 'bang'], parameter_enable: 0, patching_rect: [20, 50, 80, 22], varname: 'x' } },
    { box: { id: EXPORT_EXPR, maxclass: 'newobj', numinlets: 1, numoutlets: 1, outlettype: [''], patching_rect: [20, 90, 600, 22], text: `expr ${r.text}` } },
    { box: { id: EXPORT_OUT, maxclass: 'flonum', numinlets: 1, numoutlets: 2, outlettype: ['', 'bang'], parameter_enable: 0, patching_rect: [20, 130, 80, 22], varname: 'y' } },
  ]
  const lines = [{ patchline: { destination: [EXPORT_EXPR, 0], source: [EXPORT_IN, 0] } }, { patchline: { destination: [EXPORT_OUT, 0], source: [EXPORT_EXPR, 0] } }]
  return { expr: r.text, text: JSON.stringify({ patcher: { fileversion: 1, appversion: { major: 9, minor: 0, revision: 0, architecture: 'x64', modernui: 1 }, classnamespace: 'box', rect: [80, 80, 700, 240], boxes, lines } }, null, '\t') + '\n' }
}

export interface ExportOffer { target: ExportTarget; ok: boolean; says: string }
/** 이 식을 어디로 내보낼 수 있나(화면이 그대로 보임 — 안 되는 것은 이유와 함께) */
export function exportOffers(source: string): ExportOffer[] {
  const gn = exprToGnSpec(source), mx = exprToMaxExpr(source)
  return [
    { target: 'internal', ok: exprParsed(source).ok, says: '지금 작품에서 그대로 돎(내보낼 것 없음)' },
    { target: 'blender-gn', ok: !('error' in gn), says: 'error' in gn ? gn.error : `수학 노드 ${gn.nodes.length}개 사슬 — Blender가 실제로 계산(한 자리 실수라 끝자리 차이가 있을 수 있음)` },
    { target: 'max', ok: !('error' in mx), says: 'error' in mx ? mx.error : '새 .maxpat 글([expr] 상자 하나) — 실제 Max에서 돌려 본 것은 아님' },
    { target: 'touchdesigner', ok: false, says: '.toe는 닫힌 형식이라 파일만으로 못 지어요 — 이어진 TouchDesigner에 짓는 기존 길을 쓰세요' },
  ]
}

import type { GnGroup, GnNode } from './blend-sidecar.ts'
/**
 * 다시 읽기: 진짜 Blender가 읽어 준 GN 그룹에서 끝 노드(end)로 들어가는 수학 사슬을 계산 나무(글)로 편다 — 내보낸 spec을 같은 방식으로 편 것과 글자까지 같아야 "같은 구조".
 * 값 소켓(VALUE)의 수학 노드·그룹 입력만 따라간다. 그 밖(형상·벡터 노드)을 만나면 null.
 */
export function gnMathTree(g: GnGroup, end: GnNode, socket: number): string | null {
  let visits = 0
  const from = (n: GnNode, index: number): string | null => {
    const s = n.inputs.find((x) => x.index === index); if (!s) return null
    const ls = g.links.filter((l) => l.to.node === n.name && l.to.index === index)
    if (!ls.length) return typeof s.value === 'number' ? fmt(s.value) : null
    const src = g.nodes.find((x) => x.name === ls[0]!.from.node); if (ls.length !== 1 || !src) return null
    return out(src)
  }
  const out = (n: GnNode): string | null => {
    if (++visits > 400) return null
    if (n.type === 'NodeGroupInput') return 'x'
    if (n.type !== 'ShaderNodeMath' || !n.operation) return null
    const arity = n.operation === 'MULTIPLY_ADD' ? 3 : GN_ONE.has(n.operation) ? 1 : 2, args: string[] = []
    for (let i = 0; i < arity; i++) { const a = from(n, i); if (a === null) return null; args.push(a) }
    return `${n.operation}(${args.join(',')})`
  }
  return from(end, socket)
}
const GN_ONE = new Set(Object.values(GN1))
/** Blender 값은 한 자리 실수 — 견줄 때는 한 자리 실수로 만든 뒤 적는다 */
const fmt = (v: number) => String(Math.fround(v))
export function specTree(s: GnMathSpec): string {
  const by = new Map(s.nodes.map((n) => [n.id, n]))
  const go = (a: GnArg): string => typeof a === 'number' ? fmt(a) : a === 'x' ? 'x' : (() => { const n = by.get(a.ref)!; return `${n.op}(${n.args.map(go).join(',')})` })()
  return go(s.out)
}

import type { Project } from '../model/types.ts'
/**
 * 작품 안에서 이어 붙인 식 사슬(재조합한 구조)을 식 하나로: 끝 노드에서 거슬러, 들어오는 연결이 **식 노드 하나뿐**인 동안 그 식을 x 자리에 넣는다.
 * 사슬의 머리(입력이 여럿이거나 식이 아닌 것에서 받는 노드)의 x가 내보낸 구조의 입력 x. 상태 줄(이름 = …;)이 있는 식에서 멈춘다.
 */
export function composeChain(p: Project, nodeId: string): { source: string; nodes: string[] } | { error: string } {
  const c = p.composition, nodes: string[] = []
  let cur = c.nodes[nodeId]
  if (!cur?.code || cur.kind !== 'mapper') return { error: '식 노드(글로 쓴 규칙)를 골라 주세요' }
  let source = cur.code.source
  for (let guard = 0; guard < 32; guard++) {
    nodes.unshift(cur.id)
    const ins = c.edgeOrder.map((id) => c.edges[id]).filter((e) => e && e.target.nodeId === cur!.id)
    const up = ins.length === 1 ? c.nodes[ins[0]!.source.nodeId] : undefined
    if (!up?.code || up.kind !== 'mapper' || nodes.includes(up.id) || /[;=]/.test(up.code.source.replace(/[<>!=]=/g, '')) || !exprParsed(up.code.source).ok) break
    source = source.replace(/\bx\b/g, `(${up.code.source})`); cur = up
  }
  return exprParsed(source).ok ? { source, nodes } : { error: '이어 붙인 식을 읽을 수 없어요' }
}
