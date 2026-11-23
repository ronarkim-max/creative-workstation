/**
 * PK-16 (EPL-01) Blender `.blend` 분석 답 해석 — 다리(integrations/blender_bridge.py PK-16 블록)가 열린 파일(사본)에서 **읽기만** 해서
 * 보낸 실제 생성 구조를 믿지 않는 입력으로 확인하고, 그 안의 계산 규칙을 우리 식으로 옮긴다.
 *
 * 옮기는 것(구조에 실제로 있는 것만 — 결과를 보고 지어내지 않음):
 *  - 드라이버(SCRIPTED 파이썬 식 · AVERAGE/SUM/MIN/MAX): 파이썬 식의 작은 부분집합을 같은 뜻으로(괄호로 우선순위 고정, `%`·`//`는 파이썬의
 *    내림 뜻 그대로, `round`는 파이썬 반올림이 달라 옮기지 않음).
 *  - Geometry Nodes 값 사슬: 어떤 노드의 숫자 입력까지 실제로 이어진 Math·Value·Map Range·Scene Time·Group Input 노드를 거꾸로 따라가
 *    식으로(Max 상자 옮기기 `max-to-expr.ts`와 같은 정직: 모르는 노드에서 멈추고 이유).
 *  - 키프레임 채널: Blender가 계산한 값 표본(FCurve.evaluate)을 궤적으로.
 * 시간: 우리 결과 시계 t=0 = 장면 시작 프레임(ASSUMPTION A-PK16-TIME), frame = start + t·fps.
 * 원인이라 하지 않는 것: 같은 때 움직이는 다른 물체(구조 연결이 없음) — 후보에 넣지 않고, 같은 시간에 움직이는 것은 "대안"으로만 적음.
 */
import { parseExpr } from '../model/expr.ts'
import type { TdOp, TdPar, TdStructure } from './td-structure.ts'
import type { Evidence, PrincipleCandidate } from './blend-toe-knowledge.ts'

// ---------------------------------------------------------------- 답 모양(다리가 보내는 것, 코드만)
export interface BlSocket { name: string | null; id: string | null; type: string | null; value?: unknown; linked?: boolean }
export interface BlNode { name: string; type: string; label?: string; mute?: boolean; group?: string; props?: Record<string, unknown>; inputs: BlSocket[]; outputs: BlSocket[] }
export interface BlLink { from: string; fromSocket: string; to: string; toSocket: string; muted?: boolean; invalid?: boolean }
export interface BlVar { name: string; type: string; targets: { id: string | null; idType: string; dataPath: string; valueNow?: unknown; transform?: string; space?: string }[] }
export interface BlDriver { prop: string; index: number; kind: string; expr: string; vars: BlVar[]; valueNow?: unknown; invalid?: boolean; curve?: boolean; useSelf?: boolean }
export interface BlTree { name: string; key: string; type: string; users: string[]; interface: { name: string; id: string; inOut: string; socket: string }[]; nodes: BlNode[]; links: BlLink[]; zones?: Record<string, number>; library?: string; drivers: BlDriver[]; truncated?: unknown }
export interface BlModifier { name: string; type: string; path: string | null; viewport: boolean; render: boolean; props?: Record<string, unknown>; group?: string | null; inputs?: { input: string; id: string | null; socket: string; value?: unknown; attribute?: string }[]; state?: { kind: string; baked?: boolean; disk?: boolean } }
export interface BlChannel { prop: string; index: number; keys: number; interp: string[]; range?: [number, number]; samples?: [number, number][] | null; curveModifiers?: string[] }
export interface BlObject { name: string; path: string | null; type: string; data?: string | null; parent?: string | null; library?: string; override?: boolean; collections?: string[]; modifiers: BlModifier[]; drivers: BlDriver[]; channels?: BlChannel[]; constraints: { name: string; type: string; target: string | null }[]; materials?: string[]; mesh?: { original: { verts: number; faces: number } | null; evaluated: { verts: number; faces: number } | null; frame: number }; instances?: number; instanceCollection?: string }
export interface BlendAnalysis {
  v: 1; kind: 'blend'; adapter: string; readOnly: true
  app: { name: 'blender'; version: string | null }
  file: { path: string; saved: boolean; dirty: boolean; version?: number[]; size?: number; mtime?: number; missing?: boolean }
  scene: { name: string; frame: number; start: number | null; end: number | null; fps: number | null; engine: string | null }
  objects: BlObject[]; trees: BlTree[]; materials: { name: string; users: string[]; tree: string | null; library?: string }[]
  collections: { name: string; children: string[]; objects: string[]; library?: string }[]
  libraries: { name: string; path: string; found: boolean }[]; images: { name: string; source: string; path: string; packed: boolean; found?: boolean; library?: string }[]
  unsupported: { code: string; [k: string]: unknown }[]; limits: Record<string, unknown>; notes?: { code: string }[]; fileLoads?: number
}
export type BlendReply = { ok: true; analysis: BlendAnalysis } | { ok: false; unknown: string }

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const isStr = (v: unknown, max = 600): v is string => typeof v === 'string' && v.length <= max
const arr = (v: unknown, max: number): unknown[] => (Array.isArray(v) ? v.slice(0, max) : [])

/** 다리 답(믿지 않는 입력): 바깥 모양이 틀리면 거절, 안쪽 항목 하나가 틀리면 그 항목만 버림(분석 전체는 살림). */
export function parseBlendReply(v: unknown): BlendReply {
  if (!isObj(v) || v.v !== 1 || v.kind !== 'blend' || v.readOnly !== true) return { ok: false, unknown: 'bad-shape' }
  if (isObj(v.unknown)) return { ok: false, unknown: isStr(v.unknown.code, 40) ? v.unknown.code : 'unknown' }
  if (!isObj(v.file) || !isObj(v.scene) || !isStr(v.adapter, 40)) return { ok: false, unknown: 'bad-shape' }
  const okSock = (s: unknown): s is BlSocket => isObj(s) && (s.name === null || isStr(s.name, 64)) && (s.id === null || isStr(s.id, 64))
  const okNode = (n: unknown): n is BlNode => isObj(n) && isStr(n.name, 64) && isStr(n.type, 64) && Array.isArray(n.inputs) && n.inputs.every(okSock) && Array.isArray(n.outputs) && n.outputs.every(okSock)
  const okLink = (l: unknown): l is BlLink => isObj(l) && isStr(l.from, 64) && isStr(l.fromSocket, 64) && isStr(l.to, 64) && isStr(l.toSocket, 64)
  const okDriver = (d: unknown): d is BlDriver => isObj(d) && isStr(d.prop, 160) && typeof d.index === 'number' && isStr(d.kind, 16) && isStr(d.expr, 256) && Array.isArray(d.vars)
  const trees = arr(v.trees, 64).filter((t): t is BlTree => isObj(t) && isStr(t.name, 64) && Array.isArray(t.nodes) && Array.isArray(t.links)).map((t) => ({
    ...t, key: isStr(t.key, 72) ? t.key : t.name, users: arr(t.users, 16).filter((u): u is string => isStr(u, 140)), interface: arr(t.interface, 64) as BlTree['interface'],
    nodes: arr(t.nodes, 200).filter(okNode), links: arr(t.links, 400).filter(okLink), drivers: arr(t.drivers, 32).filter(okDriver),
  }))
  const objects = arr(v.objects, 200).filter((o): o is BlObject => isObj(o) && isStr(o.name, 128) && isStr(o.type, 32)).map((o) => ({
    ...o, path: isStr(o.path, 256) ? o.path : null, modifiers: arr(o.modifiers, 16).filter((m): m is BlModifier => isObj(m) && isStr(m.name, 64) && isStr(m.type, 32)),
    drivers: arr(o.drivers, 32).filter(okDriver), constraints: arr(o.constraints, 8) as BlObject['constraints'],
    ...(Array.isArray(o.channels) ? { channels: arr(o.channels, 32).filter((c): c is BlChannel => isObj(c) && isStr(c.prop, 160) && typeof c.index === 'number') } : {}),
  }))
  const analysis = {
    ...(v as unknown as BlendAnalysis), objects, trees,
    materials: arr(v.materials, 200) as BlendAnalysis['materials'], collections: arr(v.collections, 200) as BlendAnalysis['collections'],
    libraries: arr(v.libraries, 200).filter((l): l is BlendAnalysis['libraries'][number] => isObj(l) && isStr(l.name, 64) && typeof l.found === 'boolean'),
    images: arr(v.images, 200).filter((i): i is BlendAnalysis['images'][number] => isObj(i) && isStr(i.name, 64)),
    unsupported: arr(v.unsupported, 200).filter((u): u is BlendAnalysis['unsupported'][number] => isObj(u) && isStr(u.code, 40)),
    limits: isObj(v.limits) ? v.limits : {},
  }
  return { ok: true, analysis }
}

// ---------------------------------------------------------------- 시간
export interface Clock { start: number; fps: number }
export const clockOf = (a: BlendAnalysis): Clock => ({ start: a.scene.start ?? 1, fps: a.scene.fps && a.scene.fps > 0 ? a.scene.fps : 24 })
const num = (v: number) => (Number.isInteger(v) ? String(v) : String(Number(v.toPrecision(12))))
const frameExpr = (c: Clock) => `(${num(c.start)} + t * ${num(c.fps)})`

// ---------------------------------------------------------------- 파이썬 식(드라이버) → 우리 식
type Tok = { k: 'num' | 'name' | 'op'; v: string }
function pyTokens(src: string): Tok[] | string {
  const out: Tok[] = []
  const re = /\s*(\d+\.?\d*(?:[eE][+-]?\d+)?|\.\d+(?:[eE][+-]?\d+)?|[A-Za-z_]\w*|\*\*|\/\/|<=|>=|==|!=|[-+*/%()<>,.])/y
  let pos = 0
  while (pos < src.length) {
    re.lastIndex = pos
    const m = re.exec(src)
    if (!m) { if (/^\s*$/.test(src.slice(pos))) break; return `읽을 수 없는 글자 "${src.slice(pos).trim()[0]}"` }
    const t = m[1]!
    out.push({ k: /^[\d.]/.test(t) && t !== '.' ? 'num' : /^[A-Za-z_]/.test(t) ? 'name' : 'op', v: t })
    pos = re.lastIndex
  }
  return out
}

export interface PyContext { clock: Clock; vars: Record<string, string> }
const PY_FUNCS: Record<string, (a: string[]) => string | null> = {
  sin: (a) => (a.length === 1 ? `sin(${a[0]})` : null), cos: (a) => (a.length === 1 ? `cos(${a[0]})` : null), tan: (a) => (a.length === 1 ? `tan(${a[0]})` : null),
  sqrt: (a) => (a.length === 1 ? `sqrt(${a[0]})` : null), exp: (a) => (a.length === 1 ? `exp(${a[0]})` : null), tanh: (a) => (a.length === 1 ? `tanh(${a[0]})` : null),
  fabs: (a) => (a.length === 1 ? `abs(${a[0]})` : null), abs: (a) => (a.length === 1 ? `abs(${a[0]})` : null),
  floor: (a) => (a.length === 1 ? `floor(${a[0]})` : null), ceil: (a) => (a.length === 1 ? `ceil(${a[0]})` : null),
  log: (a) => (a.length === 1 ? `log(${a[0]})` : a.length === 2 ? `(log(${a[0]}) / log(${a[1]}))` : null),
  pow: (a) => (a.length === 2 ? `pow(${a[0]}, ${a[1]})` : null), atan2: (a) => (a.length === 2 ? `atan2(${a[0]}, ${a[1]})` : null),
  min: (a) => (a.length >= 2 ? a.slice(1).reduce((acc, x) => `min(${acc}, ${x})`, a[0]!) : null),
  max: (a) => (a.length >= 2 ? a.slice(1).reduce((acc, x) => `max(${acc}, ${x})`, a[0]!) : null),
  radians: (a) => (a.length === 1 ? `(${a[0]} * pi / 180)` : null), degrees: (a) => (a.length === 1 ? `(${a[0]} * 180 / pi)` : null),
  int: (a) => (a.length === 1 ? `(sign(${a[0]}) * floor(abs(${a[0]})))` : null), float: (a) => (a.length === 1 ? `(${a[0]})` : null),
  // Blender 드라이버 이름 공간의 clamp·lerp(ASSUMPTION A-PK16-PYNS: Blender 2.8+ driver_namespace에 있다고 봄 — real-app에서 확인)
  clamp: (a) => (a.length === 1 ? `clamp(${a[0]}, 0, 1)` : a.length === 3 ? `clamp(${a[0]}, ${a[1]}, ${a[2]})` : null),
  lerp: (a) => (a.length === 3 ? `mix(${a[0]}, ${a[1]}, ${a[2]})` : null),
}

/** 파이썬 식 → 우리 식(괄호로 우선순위를 고정). 옮길 수 없으면 { error }. */
export function pythonToExpr(src: string, ctx: PyContext): { expr: string } | { error: string } {
  const toks = pyTokens(src)
  if (typeof toks === 'string') return { error: toks }
  let i = 0
  const peek = () => toks[i]?.v
  const fail = (m: string): never => { throw new Error(m) }
  const eat = (v: string) => { if (peek() !== v) fail(`"${v}"가 있어야 함`); i++ }
  const BIN: Record<string, number> = { or: 1, and: 2, '<': 4, '>': 4, '<=': 4, '>=': 4, '==': 4, '!=': 4, '+': 5, '-': 5, '*': 6, '/': 6, '//': 6, '%': 6 }
  const atom = (): string => {
    const t = toks[i]
    if (!t) return fail('식이 덜 끝남')
    i++
    if (t.k === 'num') return num(Number(t.v))
    if (t.v === '(') { const e = expr(0); eat(')'); return e }
    if (t.v === '-') return `(-${unary()})`
    if (t.v === '+') return unary()
    if (t.v === 'not') return `(!${expr(3)})`
    if (t.k === 'name') {
      let name = t.v
      if (name === 'math' && peek() === '.') { i++; name = toks[i]?.v ?? ''; i++ }
      if (name === 'True') return '1'
      if (name === 'False') return '0'
      if (name === 'pi') return 'pi'
      if (name === 'e') return '2.718281828459045'
      if (name === 'frame') return frameExpr(ctx.clock)
      if (peek() === '(') {
        i++
        const args: string[] = []
        if (peek() !== ')') { args.push(expr(0)); while (peek() === ',') { i++; args.push(expr(0)) } }
        eat(')')
        if (name === 'round') return fail('round(파이썬은 짝수 쪽 반올림 — 우리 round와 뜻이 달라 옮기지 않음)')
        const f = PY_FUNCS[name]
        const out = f ? f(args) : null
        if (out === null) return fail(`${name}(…)는 옮길 줄 모름`)
        return out
      }
      if (Object.hasOwn(ctx.vars, name)) return ctx.vars[name]!
      return fail(`모르는 이름 "${name}"`)
    }
    return fail(`여기에 "${t.v}"가 올 수 없음`)
  }
  const power = (): string => {
    const base = atom()
    if (peek() === '**') { i++; return `pow(${base}, ${unary()})` } // 오른쪽 결합, -x**2 = -(x**2)
    return base
  }
  const unary = (): string => {
    if (peek() === '-') { i++; return `(-${unary()})` }
    if (peek() === '+') { i++; return unary() }
    return power()
  }
  const expr = (min: number): string => {
    let a = min >= 7 ? unary() : (peek() === 'not' ? (i++, `(!${expr(3)})`) : unary())
    for (;;) {
      const op = peek()
      const p = op !== undefined ? BIN[op] : undefined
      if (p === undefined || p < min) return a
      i++
      const b = expr(p + 1)
      a = op === '//' ? `floor(${a} / ${b})` : op === '%' ? `(${a} - floor(${a} / ${b}) * ${b})` : op === 'or' ? `(${a} || ${b})` : op === 'and' ? `(${a} && ${b})` : `(${a} ${op} ${b})`
    }
  }
  try {
    if (!toks.length) return { error: '식이 비어 있음' }
    if (toks.some((t) => t.v === 'if' || t.v === 'lambda' || t.v === 'import' || t.v === 'for')) return { error: '조건·함수 정의·반복이 있는 파이썬은 옮기지 않음' }
    const e = expr(0)
    if (i < toks.length) return { error: `남은 글 "${toks[i]!.v}"` }
    const check = parseExpr(e)
    return check.ok ? { expr: e } : { error: `옮긴 식이 우리 식 언어에 맞지 않음: ${check.error}` }
  } catch (err) {
    return { error: err instanceof Error ? err.message : String(err) }
  }
}

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

/** 드라이버 → 후보. 첫 변수가 x(들어오는 값, 사람이 바꿀 수 있음), 나머지 변수는 그때 값으로 고정(그렇다고 적음). */
export function driverCandidate(d: BlDriver, owner: { name: string; path: string | null; tree?: string }, clock: Clock, inputVar?: string): PrincipleCandidate {
  const where = { path: owner.path, prop: `${d.prop}[${d.index}]`, ...(owner.tree ? { tree: owner.tree } : {}) }
  const id = `blender:driver:${owner.tree ?? owner.name}:${d.prop}:${d.index}`
  const claim = `${owner.name}의 ${d.prop}${d.index ? `[${d.index}]` : ''}를 정하는 드라이버`
  const base = { id, app: 'blender' as const, kind: 'driver' as const, claim, where, grade: 'SOURCE_VERIFIED' as Evidence, alternatives: [] as string[] }
  const vars: Record<string, string> = {}, inputs: PrincipleCandidate['inputs'] = [], notes: string[] = []
  const x = inputVar ?? d.vars[0]?.name
  for (const v of d.vars) {
    const t = v.targets[0]
    const what = t ? `${t.id ?? '?'}${t.dataPath ? '.' + t.dataPath : ''}${v.type === 'TRANSFORMS' ? ` (${t.transform ?? ''} ${t.space ?? ''})` : ''}` : '?'
    if (v.name === x) { vars[v.name] = 'x'; inputs.push({ name: 'x', meaning: `드라이버 변수 ${v.name} = ${what}`, ...(finite(t?.valueNow) ? { valueNow: t!.valueNow as number } : {}) }) }
    else if (finite(t?.valueNow)) { vars[v.name] = num(t!.valueNow as number); notes.push(`${v.name}(${what})는 읽은 때 값 ${num(t!.valueNow as number)}으로 고정`) }
  }
  if (d.invalid) return { ...base, translation: 'none', stops: 'Blender가 이 드라이버를 틀렸다고 표시함', notes, inputs }
  if (d.curve) notes.push('드라이버 값이 F-곡선(키·모디파이어)을 한 번 더 지남 — 그 부분은 옮기지 않음')
  if (d.useSelf) notes.push('self를 쓰는 드라이버 — self는 옮기지 않음')
  const names = d.vars.map((v) => vars[v.name]) as string[]
  let r: { expr: string } | { error: string }
  if (d.kind === 'SCRIPTED') r = pythonToExpr(d.expr, { clock, vars })
  else if (d.vars.some((v) => vars[v.name] === undefined)) r = { error: '변수 값을 모름' }
  else if (!names.length) r = { error: '변수가 없음' }
  else if (d.kind === 'SUM') r = { expr: `(${names.join(' + ')})` }
  else if (d.kind === 'AVERAGE') r = { expr: `((${names.join(' + ')}) / ${names.length})` }
  else if (d.kind === 'MIN' || d.kind === 'MAX') r = { expr: names.slice(1).reduce((a, n) => `${d.kind === 'MIN' ? 'min' : 'max'}(${a}, ${n})`, names[0]!) }
  else r = { error: `드라이버 종류 ${d.kind}는 옮길 줄 모름` }
  if ('error' in r) return { ...base, translation: 'none', stops: `${d.expr || d.kind}: ${r.error}`, notes, inputs }
  if (/frame/.test(d.expr)) inputs.push({ name: 't', meaning: `결과 시계(초) — frame = ${clock.start} + t × ${clock.fps}` })
  return { ...base, expr: r.expr, translation: d.curve || d.useSelf ? 'approximate' : 'exact', notes, inputs }
}

// ---------------------------------------------------------------- Geometry Nodes 값 사슬 → 우리 식
const MATH: Record<string, (a: string[]) => string | null> = {
  ADD: (a) => `(${a[0]} + ${a[1]})`, SUBTRACT: (a) => `(${a[0]} - ${a[1]})`, MULTIPLY: (a) => `(${a[0]} * ${a[1]})`,
  DIVIDE: (a) => `(${a[1]} == 0 ? 0 : ${a[0]} / ${a[1]})`, // Blender: 0으로 나누면 0
  MULTIPLY_ADD: (a) => `(${a[0]} * ${a[1]} + ${a[2]})`, POWER: (a) => `pow(${a[0]}, ${a[1]})`,
  SQRT: (a) => `sqrt(max(${a[0]}, 0))`, ABSOLUTE: (a) => `abs(${a[0]})`, EXPONENT: (a) => `exp(${a[0]})`,
  MINIMUM: (a) => `min(${a[0]}, ${a[1]})`, MAXIMUM: (a) => `max(${a[0]}, ${a[1]})`, LESS_THAN: (a) => `(${a[0]} < ${a[1]})`, GREATER_THAN: (a) => `(${a[0]} > ${a[1]})`,
  SIGN: (a) => `sign(${a[0]})`, FLOOR: (a) => `floor(${a[0]})`, CEIL: (a) => `ceil(${a[0]})`, FRACT: (a) => `(${a[0]} - floor(${a[0]}))`,
  MODULO: (a) => `(${a[1]} == 0 ? 0 : ${a[0]} % ${a[1]})`, // Blender MODULO = fmod(부호는 앞 값) = 우리 %(자바스크립트 나머지)와 같은 뜻
  FLOORED_MODULO: (a) => `(${a[1]} == 0 ? 0 : ${a[0]} - floor(${a[0]} / ${a[1]}) * ${a[1]})`,
  SINE: (a) => `sin(${a[0]})`, COSINE: (a) => `cos(${a[0]})`, TANGENT: (a) => `tan(${a[0]})`, TANH: (a) => `tanh(${a[0]})`,
  RADIANS: (a) => `(${a[0]} * pi / 180)`, DEGREES: (a) => `(${a[0]} * 180 / pi)`,
  LOGARITHM: (a) => `(log(${a[0]}) / log(${a[1]}))`,
}
const ONE_ARG = new Set(['SQRT', 'ABSOLUTE', 'EXPONENT', 'SIGN', 'FLOOR', 'CEIL', 'FRACT', 'SINE', 'COSINE', 'TANGENT', 'TANH', 'RADIANS', 'DEGREES'])
const VALUE_SOCKETS = new Set(['VALUE', 'INT', 'BOOLEAN'])

interface ChainCtx { tree: BlTree; clock: Clock; groupValues: Record<string, unknown>; inputId?: string; seen: string[]; notes: string[]; usesTime: boolean; nodes: string[] }

function linkTo(tree: BlTree, node: string, socket: string) { return tree.links.find((l) => l.to === node && l.toSocket === socket) }

function inputExpr(n: BlNode, idx: number, c: ChainCtx): string {
  const s = n.inputs[idx]
  if (!s) throw new Error(`${n.name}: ${idx + 1}번째 입력이 없음`)
  const l = s.linked ? linkTo(c.tree, n.name, s.id ?? '') : undefined
  if (l && !l.muted && !l.invalid) return socketExpr(l.from, l.fromSocket, c)
  if (l?.muted) c.notes.push(`${n.name}.${s.name}: 꺼진 연결 — 소켓 값 사용`)
  if (s.linked && !l) throw new Error(`${n.name}.${s.name}: 연결이 있다는데 연결 목록에 없음(잘린 답?)`)
  if (typeof s.value === 'boolean') return s.value ? '1' : '0'
  if (finite(s.value)) return num(s.value)
  throw new Error(`${n.name}.${s.name}: 숫자 값이 아님`)
}

function socketExpr(nodeName: string, socketId: string, c: ChainCtx): string {
  if (c.seen.length > 64 || c.seen.includes(`${nodeName}|${socketId}`)) throw new Error('사슬이 너무 길거나 되돌아옴')
  c.seen.push(`${nodeName}|${socketId}`)
  const n = c.tree.nodes.find((x) => x.name === nodeName)
  if (!n) throw new Error(`노드 ${nodeName}이 답에 없음`)
  if (n.mute) throw new Error(`${n.name}: 꺼진 노드(통과 규칙을 옮기지 않음)`)
  c.nodes.push(n.name)
  const p = n.props ?? {}
  switch (n.type) {
    case 'NodeReroute': return inputExpr(n, 0, c)
    case 'ShaderNodeValue': { const v = n.outputs[0]?.value; if (!finite(v)) throw new Error(`${n.name}: 값이 없음`); return num(v) }
    case 'FunctionNodeInputInt': { if (!finite(p.integer)) throw new Error(`${n.name}: 값이 없음`); return num(p.integer) }
    case 'GeometryNodeInputSceneTime': {
      c.usesTime = true
      if (socketId === 'Frame') return frameExpr(c.clock)
      if (socketId === 'Seconds') return `(${num(c.clock.start / c.clock.fps)} + t)`
      throw new Error(`${n.name}: ${socketId} 출력은 모름`)
    }
    case 'NodeGroupInput': {
      if (socketId === c.inputId) return 'x'
      const v = c.groupValues[socketId]
      if (finite(v)) { c.notes.push(`모디파이어 입력 ${socketId} = ${num(v)}(읽은 때 값)`); return num(v) }
      throw new Error(`그룹 입력 ${socketId}: 숫자 값이 아님(물체·속성에서 읽는 입력일 수 있음)`)
    }
    case 'ShaderNodeMath': {
      const op = String(p.operation ?? '')
      const f = MATH[op]
      if (!f) throw new Error(`${n.name}: Math ${op}는 옮길 줄 모름`)
      const arity = op === 'MULTIPLY_ADD' ? 3 : ONE_ARG.has(op) ? 1 : 2
      const args = [0, 1, 2].map((k) => (k < arity ? inputExpr(n, k, c) : '0'))
      const e = f(args)!
      return p.use_clamp === true ? `clamp(${e}, 0, 1)` : e
    }
    case 'ShaderNodeMapRange': {
      if (p.data_type !== undefined && p.data_type !== 'FLOAT') throw new Error(`${n.name}: 벡터 Map Range는 옮기지 않음`)
      if (p.interpolation_type !== undefined && p.interpolation_type !== 'LINEAR') throw new Error(`${n.name}: ${String(p.interpolation_type)} Map Range는 옮기지 않음`)
      const at = (name: string) => { const k = n.inputs.findIndex((s) => s.name === name && (s.type === 'VALUE' || s.type === null)); if (k < 0) throw new Error(`${n.name}: ${name} 입력이 없음`); return inputExpr(n, k, c) }
      const [v, a, b, lo, hi] = ['Value', 'From Min', 'From Max', 'To Min', 'To Max'].map(at) as [string, string, string, string, string]
      const e = `(${lo} + (${v} - ${a}) * (${hi} - ${lo}) / (${b} - ${a}))`
      return p.clamp === false ? e : `clamp(${e}, min(${lo}, ${hi}), max(${lo}, ${hi}))`
    }
  }
  throw new Error(`${n.name}(${n.type}): 이 노드는 옮길 줄 모름`)
}

/** 노드 하나의 숫자 입력까지 실제로 이어진 값 사슬을 식으로. */
export function gnSocketExpr(tree: BlTree, nodeName: string, socketId: string, clock: Clock, groupValues: Record<string, unknown> = {}, inputId?: string) {
  const n = tree.nodes.find((x) => x.name === nodeName)
  const idx = n ? n.inputs.findIndex((s) => s.id === socketId) : -1
  const c: ChainCtx = { tree, clock, groupValues, ...(inputId ? { inputId } : {}), seen: [], notes: [], usesTime: false, nodes: [] }
  if (!n || idx < 0) return { error: '그 소켓이 없음', notes: [], usesTime: false, nodes: [] }
  try {
    const expr = inputExpr(n, idx, c)
    // 나무 드라이버가 Value 노드 값을 정하면 그 값은 지금 값일 뿐 — 그렇다고 적음(옮긴 식에는 그때 값)
    for (const d of tree.drivers) { const m = /^nodes\["(.+)"\]/.exec(d.prop); if (m && c.nodes.includes(m[1]!)) c.notes.push(`${m[1]}의 값은 드라이버(${d.expr})가 정함 — 식에는 읽은 때 값`) }
    const check = parseExpr(expr)
    if (!check.ok) return { error: check.error, notes: c.notes, usesTime: c.usesTime, nodes: c.nodes }
    return { expr, notes: c.notes, usesTime: c.usesTime, nodes: c.nodes }
  } catch (err) {
    return { error: err instanceof Error ? err.message : String(err), notes: c.notes, usesTime: c.usesTime, nodes: c.nodes }
  }
}

const CHAIN_NODES = new Set(['ShaderNodeMath', 'ShaderNodeValue', 'GeometryNodeInputSceneTime', 'NodeGroupInput', 'NodeReroute', 'ShaderNodeMapRange', 'FunctionNodeInputInt'])

/** 나무 안에서 "값 사슬이 끝나는 곳"(값 노드가 아닌 노드의 연결된 숫자 입력)마다 후보 하나. */
export function gnCandidates(a: BlendAnalysis, tree: BlTree): PrincipleCandidate[] {
  const clock = clockOf(a)
  const user = a.objects.flatMap((o) => o.modifiers.filter((m) => m.type === 'NODES' && m.group === tree.name).map((m) => ({ o, m })))[0]
  const groupValues: Record<string, unknown> = {}
  for (const i of user?.m.inputs ?? []) if (i.id) groupValues[i.id] = i.attribute ? undefined : i.value
  const out: PrincipleCandidate[] = []
  for (const n of tree.nodes) {
    if (CHAIN_NODES.has(n.type)) continue
    n.inputs.forEach((s) => {
      if (!s.linked || !VALUE_SOCKETS.has(String(s.type))) return
      const l = linkTo(tree, n.name, s.id ?? '')
      if (!l || !CHAIN_NODES.has(tree.nodes.find((x) => x.name === l.from)?.type ?? '')) return
      const r = gnSocketExpr(tree, n.name, s.id ?? '', clock, groupValues)
      const where = { tree: tree.name, node: n.name, socket: s.id ?? '', path: user?.m.path ?? null }
      const base = { id: `blender:gn:${tree.name}:${n.name}:${s.id}`, app: 'blender' as const, kind: 'gn-chain' as const,
        claim: `${tree.name}의 ${n.name}.${s.name}을 정하는 값 사슬${r.usesTime ? '(시간에 따라 — 성장·변화 법칙)' : ''}`, where, grade: 'SOURCE_VERIFIED' as Evidence,
        alternatives: altFor(a, tree, n.name), inputs: [...(r.usesTime ? [{ name: 't', meaning: `결과 시계(초) — frame = ${clock.start} + t × ${clock.fps}` }] : [])] }
      if ('error' in r) out.push({ ...base, translation: 'none', stops: r.error!, notes: r.notes })
      else out.push({ ...base, expr: r.expr, translation: 'exact', notes: [...r.notes, `거친 노드: ${r.nodes.join(' ← ')}`] })
    })
  }
  return out
}

/** 같은 결과(모양)에 함께 영향을 주는 다른 것 — 원인이라 하지 않고 대안으로만. 구조 연결 없는 "같이 움직이는" 물체는 여기에도 안 넣음. */
function altFor(a: BlendAnalysis, tree: BlTree, node: string): string[] {
  const out: string[] = []
  const downstream = new Set<string>([node]), queue = [node]
  while (queue.length) { const x = queue.pop()!; for (const l of tree.links) if (l.from === x && !downstream.has(l.to)) { downstream.add(l.to); queue.push(l.to) } }
  for (const u of a.unsupported) if (u.code === 'custom-node' && u.tree === tree.name && downstream.has(String(u.node))) out.push(`${String(u.node)}(${String(u.type)}) — 모르는 노드가 그 뒤 모양을 더 바꿈(이 원리 밖)`)
  for (const n of tree.nodes) if (downstream.has(n.name) && n.name !== node && n.type !== 'NodeGroupOutput' && !CHAIN_NODES.has(n.type) && !out.some((s) => s.startsWith(n.name))) out.push(`${n.name}(${n.type})도 그 뒤 결과를 바꿈`)
  return out.slice(0, 8)
}

// ---------------------------------------------------------------- 모든 후보 · 경계 · 관찰
export function blendCandidates(a: BlendAnalysis): PrincipleCandidate[] {
  const clock = clockOf(a)
  const out: PrincipleCandidate[] = []
  for (const o of a.objects) for (const d of o.drivers) out.push(driverCandidate(d, { name: o.name, path: o.path }, clock))
  for (const t of a.trees) {
    for (const d of t.drivers) out.push(driverCandidate(d, { name: t.name, path: null, tree: t.name }, clock))
    if (t.type === 'GeometryNodeTree') out.push(...gnCandidates(a, t))
  }
  return out
}

export interface Boundary { state: string[]; effects: string[]; resources: string[]; unavailable: string[] }
/** 이 작품을 다른 곳에서 돌리려면 필요한 것(상태·효과·자원)과 못 읽은 것 — Closure 경계(§12)의 원본 쪽. */
export function blendBoundary(a: BlendAnalysis): Boundary {
  const b: Boundary = { state: [], effects: [], resources: [], unavailable: [] }
  for (const t of a.trees) for (const [k, n] of Object.entries(t.zones ?? {})) b.state.push(`${t.name}: ${k === 'simulation' ? '시뮬레이션 구역' : k === 'repeat' ? '반복 구역' : '굽기(Bake)'} ${n}개 — 앞 프레임 상태를 이어 씀(그 상태는 담지 않음)`)
  for (const o of a.objects) for (const m of o.modifiers) if (m.state) b.state.push(`${o.name}.${m.name}(${m.state.kind}) — 물리 상태${m.state.baked ? '(구워 둠' + (m.state.disk ? ', 디스크' : '') + ')' : '(굽지 않음 — 재생 순서에 따라 다름)'}`)
  const py = a.objects.flatMap((o) => o.drivers.filter((d) => d.kind === 'SCRIPTED').map((d) => `${o.name}.${d.prop}`)).concat(a.trees.flatMap((t) => t.drivers.filter((d) => d.kind === 'SCRIPTED').map((d) => `${t.name}.${d.prop}`)))
  if (py.length) b.effects.push(`파이썬 식 드라이버 ${py.length}개 — Blender가 파이썬을 실행(우리는 실행하지 않고 옮길 수 있는 것만 옮김): ${py.slice(0, 6).join(', ')}`)
  for (const u of a.unsupported) {
    if (u.code === 'library-missing') b.resources.push(`링크 라이브러리 ${String(u.library)} — 파일을 못 찾음`)
    else if (u.code === 'image-missing') b.resources.push(`그림 ${String(u.image)} — 파일을 못 찾음`)
    else if (u.code === 'linked-data') b.unavailable.push(`${String(u.object)} — 다른 파일(${String(u.library)})에서 링크됨: 읽기만, 이 파일에서 못 고침`)
    else if (u.code === 'custom-node') b.unavailable.push(`${String(u.tree)}의 ${String(u.node)}(${String(u.type)}) — 애드온 노드: 무엇을 계산하는지 모름`)
    else if (u.code === 'no-depsgraph') b.unavailable.push('평가된 장면을 못 읽음(평가 결과 없음)')
  }
  for (const l of a.libraries) if (l.found) b.resources.push(`링크 라이브러리 ${l.name} — 있음`)
  for (const i of a.images) if (i.found) b.resources.push(`그림 ${i.name} — 있음`)
  if (Array.isArray(a.limits.trimmed)) b.unavailable.push(`답이 커서 줄임: ${(a.limits.trimmed as unknown[]).join(', ')} — 필요한 부분만 다시 물을 수 있음`)
  return b
}

/** 여러 번 읽은 분석(사람이 재생하는 동안)에서 드라이버가 정한 값의 실제 관찰 — 원래 시간 순. t = (frame - start) / fps. */
export function driverObservations(list: readonly BlendAnalysis[], objectName: string, prop: string, index: number): { t: number; value: number; frame: number }[] {
  const out: { t: number; value: number; frame: number }[] = []
  for (const a of list) {
    const c = clockOf(a), d = a.objects.find((o) => o.name === objectName)?.drivers.find((x) => x.prop === prop && x.index === index)
    if (d && finite(d.valueNow)) out.push({ t: (a.scene.frame - c.start) / c.fps, value: d.valueNow, frame: a.scene.frame })
  }
  return out.sort((p, q) => p.t - q.t)
}

/** 평가된 메시 크기 관찰(그 프레임에서만, Blender 계산) — 성장과 "같이 보이는" 것이지 식의 확인이 아님. */
export function meshObservations(list: readonly BlendAnalysis[], objectName: string) {
  return list.flatMap((a) => { const m = a.objects.find((o) => o.name === objectName)?.mesh; return m?.evaluated ? [{ frame: m.frame, verts: m.evaluated.verts, faces: m.evaluated.faces }] : [] }).sort((p, q) => p.frame - q.frame)
}

/** 키프레임 채널 표본 → 궤적(Fragment sourceTrajectories 모양, §12.1). Blender가 계산한 값(RUNTIME_OBSERVED). */
export function channelTrajectory(a: BlendAnalysis, objectName: string, prop: string, index: number) {
  const c = clockOf(a), ch = a.objects.find((o) => o.name === objectName)?.channels?.find((x) => x.prop === prop && x.index === index)
  if (!ch?.samples) return null
  return { binding: `${objectName}.${prop}[${index}]`, samplesOrEvents: 'samples' as const, interp: ch.interp, recordedWindow: { from: (ch.range?.[0] ?? c.start) / c.fps, to: (ch.range?.[1] ?? c.start) / c.fps },
    samples: ch.samples.map(([f, v]) => ({ t: (f - c.start) / c.fps, value: v })), unknownRanges: ch.curveModifiers?.length ? ['F-곡선 모디파이어가 있음 — 표본 사이 값은 모름'] : [], grade: 'RUNTIME_OBSERVED' as Evidence }
}

/** 외부 조각(기존 ExternalItem · tearExternal)으로 담을 수 있는 구조 — 물체 + 모디파이어(구조 스냅숏과 같은 경로·모양). */
export function blendStructure(a: BlendAnalysis): TdStructure {
  const ops: TdOp[] = []
  const par = (name: string, value: unknown): TdPar | null => (typeof value === 'number' && Number.isFinite(value)) || typeof value === 'boolean' || (typeof value === 'string' && value.length <= 256) ? { name: name.slice(0, 64), label: name.slice(0, 128), value: value as TdPar['value'], mode: 'constant' } : null
  a.objects.forEach((o, row) => {
    if (!o.path) return
    const drivers: TdPar[] = o.drivers.map((d) => ({ name: d.prop.replace(/\W/g, '_').slice(0, 64) || 'driver', label: `driver ${d.prop}`.slice(0, 128), value: '', mode: 'expression', expr: d.expr }))
    ops.push({ path: o.path, name: o.name, type: o.type, family: 'OBJ', x: 0, y: -260 * row, inputs: [], refs: [], pars: drivers })
    let prev = o.path
    o.modifiers.forEach((m, col) => {
      if (!m.path) return
      const pars = [...Object.entries(m.props ?? {}).map(([k, v]) => par(k, v)), ...(m.inputs ?? []).map((i) => (i.id ? par(i.id, i.value) : null))].filter((p): p is TdPar => p !== null).slice(0, 80)
      ops.push({ path: m.path, name: m.name, type: m.type, family: 'MOD', x: 220 * (col + 1), y: -260 * row, inputs: [prev], refs: [], pars })
      prev = m.path
    })
  })
  return { v: 1, root: '/' + (a.scene.name.replace(/[^\w.-]/g, '_') || 'Scene'), ops }
}
