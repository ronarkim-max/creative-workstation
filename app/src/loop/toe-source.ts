/**
 * PK-16 (EPL-01) TouchDesigner `.toe` 분석 답 해석 — TD 안에서 돈 읽기 전용 분석(integrations/td_pick.py `analyze`, TD 공식 OP·Par·
 * CHOP·DAT 멤버만)이 보낸 실제 네트워크를 믿지 않는 입력으로 확인하고, 그 안의 계산 규칙을 우리 식으로 옮긴다.
 * `.toe` 파일 자체는 읽지 않는다(공개 형식 근거 없음 — BUILD_SPEC §15 "실제 TD에서 열고 API로 조사").
 *
 * 옮기는 것:
 *  - **되먹임 고리**(Feedback TOP의 Target TOP → … → Feedback TOP): 고리 안 단계(Level·Composite/합성 TOP·Null)를 화소 하나의 값 관계로 —
 *    y = f(x, prev), prev = 앞 장의 결과(Feedback TOP이 주는 것). 자리를 옮기거나 번지는 단계(Transform·Blur…)는 값 관계에서 빠지므로
 *    'approximate'라고 적는다. TD 기본 그림 형식(8비트 고정)은 0~1로 잘리므로 같은 잘림을 넣고 그렇다고 적는다.
 *  - **Filter CHOP**: 지난 값만 보는 거르기(halfbox·halfgauss)와 앞뒤를 보는 것(box·gauss)을 한 극 저역 통과(상태 이름 lp)로 — 창 평균이
 *    아니므로 늘 'approximate', 입력·출력 표본이 있으면 실제 오차를 잰다. 다른 종류(edge·despike·oneeuro…)는 옮기지 않고 이유.
 * ASSUMPTION A-PK16-LEVEL: Level TOP opacity는 네 채널 모두에 곱해짐, brightness1은 색에 곱해짐(TD 문서 직접 확인 못 함 — real-app).
 */
import type { TdOp, TdPar, TdStructure } from './td-structure.ts'
import type { Evidence, PrincipleCandidate } from './blend-toe-knowledge.ts'
import { compareObserved, type Fidelity } from './blend-toe-knowledge.ts'
import type { Boundary } from './blend-source.ts'

export interface ToePar { name: string; label: string; mode: 'constant' | 'expression' | 'export' | 'bind'; value: unknown; default?: boolean; expr?: string; bind?: string }
export interface ToeOp {
  path: string; name: string; type: string; family: string; x: number; y: number; private?: boolean
  inputs: string[]; refs: string[]; pars: ToePar[]; flags?: { bypass?: boolean; lock?: boolean }; cook?: { total?: number; cpuMs?: number; frame?: number }
  errors?: string; warnings?: string; chans?: { name: string; n?: number; vals?: (number | null)[] }[]; rate?: number; samples?: number; start?: number
  text?: string; textCut?: number; rows?: number; cols?: number; files?: { par: string; value: string; found: boolean }[]
}
export interface ToeAnalysis { v: 1; kind: 'toe'; adapter: string; readOnly: true; root: string; folder: string; /** PK-16 (b): 열린 .toe 이름(project.name, 옛 다리는 없음) */ file?: string; ops: ToeOp[]; protected: string[]; skipped: string[]; unsupported: { code: string; [k: string]: unknown }[]; limits: Record<string, unknown> }
export type ToeReply = { ok: true; analysis: ToeAnalysis } | { ok: false; unknown: string }

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const isStr = (v: unknown, max: number): v is string => typeof v === 'string' && v.length <= max
const isPath = (v: unknown): v is string => isStr(v, 256) && /^\/[\w./-]*$/.test(v)
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const MODES = new Set(['constant', 'expression', 'export', 'bind'])

export function parseToeReply(v: unknown): ToeReply {
  if (!isObj(v) || v.v !== 1 || v.kind !== 'toe' || v.readOnly !== true) return { ok: false, unknown: 'bad-shape' }
  if (isObj(v.unknown)) return { ok: false, unknown: isStr(v.unknown.code, 40) ? v.unknown.code : 'unknown' }
  if (!isPath(v.root) || !Array.isArray(v.ops)) return { ok: false, unknown: 'bad-shape' }
  const ops: ToeOp[] = []
  for (const o of v.ops.slice(0, 400)) {
    if (!isObj(o) || !isPath(o.path) || !isStr(o.name, 128) || !isStr(o.type, 64) || !isStr(o.family, 8)) continue
    if (o.private === true) { ops.push({ path: o.path, name: o.name, type: o.type, family: o.family, x: 0, y: 0, private: true, inputs: [], refs: [], pars: [] }); continue }
    const pars = (Array.isArray(o.pars) ? o.pars : []).filter((p): p is ToePar => isObj(p) && isStr(p.name, 64) && MODES.has(String(p.mode)))
    ops.push({ ...(o as unknown as ToeOp), x: finite(o.x) ? o.x : 0, y: finite(o.y) ? o.y : 0, inputs: (Array.isArray(o.inputs) ? o.inputs : []).filter(isPath), refs: (Array.isArray(o.refs) ? o.refs : []).filter(isPath), pars })
  }
  return { ok: true, analysis: { ...(v as unknown as ToeAnalysis), ops, protected: (Array.isArray(v.protected) ? v.protected : []).filter(isPath), skipped: (Array.isArray(v.skipped) ? v.skipped : []).filter(isPath), unsupported: (Array.isArray(v.unsupported) ? v.unsupported : []).filter((u): u is ToeAnalysis['unsupported'][number] => isObj(u) && isStr(u.code, 40)), limits: isObj(v.limits) ? v.limits : {} } }
}

const parOf = (o: ToeOp, name: string) => o.pars.find((p) => p.name === name)
const parVal = (o: ToeOp, name: string, d?: unknown) => { const p = parOf(o, name); return p === undefined ? d : p.value }
const refPath = (v: unknown) => (isObj(v) && isPath(v.op) ? v.op : isPath(v) ? v : null)
const num = (v: number) => (Number.isInteger(v) ? String(v) : String(Number(v.toPrecision(12))))

// ---------------------------------------------------------------- 되먹임 고리
const BLEND_TYPES: Record<string, string> = { addTOP: 'add', multiplyTOP: 'multiply', screenTOP: 'screen', subtractTOP: 'subtract', overTOP: 'over', underTOP: 'under', differenceTOP: 'difference' }
const PASS = new Set(['nullTOP', 'outTOP', 'inTOP', 'selectTOP', 'resolutionTOP'])
const SPATIAL = new Set(['transformTOP', 'blurTOP', 'lumablurTOP', 'flipTOP', 'cropTOP', 'fitTOP', 'displaceTOP', 'edgeTOP', 'convolveTOP', 'bloomTOP', 'mirrorTOP', 'tileTOP'])
const FOLD: Record<string, (a: string, b: string) => string | null> = {
  add: (a, b) => `(${a} + ${b})`, multiply: (a, b) => `(${a} * ${b})`, screen: (a, b) => `(1 - (1 - ${a}) * (1 - ${b}))`, subtract: (a, b) => `(${a} - ${b})`,
  maximum: (a, b) => `max(${a}, ${b})`, minimum: (a, b) => `min(${a}, ${b})`, difference: (a, b) => `abs(${a} - ${b})`, average: (a, b) => `((${a} + ${b}) / 2)`,
}

interface LoopCtx { byPath: Map<string, ToeOp>; fb: string; fresh: string | null; notes: string[]; approx: boolean; ops: string[]; depth: number }

function topExpr(path: string, c: LoopCtx): string {
  if (++c.depth > 48) throw new Error('고리가 너무 깊음')
  if (path === c.fb) { c.ops.push(path); return 'prev' }
  const o = c.byPath.get(path)
  if (!o) throw new Error(`${path}: 분석에 없음`)
  if (o.private) throw new Error(`${o.name}: 보호된 COMP 안 — 계산을 모름`)
  c.ops.push(path)
  if (o.flags?.bypass) { c.notes.push(`${o.name}: 우회(bypass) 중 — 입력을 그대로`); return topExpr(o.inputs[0] ?? '', c) }
  const onLoop = (p: string) => reaches(c.byPath, p, c.fb)
  if (!o.inputs.some(onLoop)) { // 고리 밖에서 들어오는 새 그림 = x
    if (c.fresh && c.fresh !== path) throw new Error(`고리 밖 입력이 둘 이상(${c.fresh}, ${path}) — 하나만 x로 옮김`)
    c.fresh = path; c.ops.pop(); return 'x'
  }
  if (PASS.has(o.type)) return topExpr(o.inputs[0]!, c)
  if (SPATIAL.has(o.type)) { c.approx = true; c.notes.push(`${o.name}(${o.type})는 자리를 옮기거나 번지게 함 — 값 관계에서 빠짐(공간 성분은 옮기지 않음)`); return topExpr(o.inputs[0]!, c) }
  if (o.type === 'levelTOP') {
    const op = parVal(o, 'opacity', 1), br = parVal(o, 'brightness1', 1)
    const other = o.pars.filter((p) => !p.default && !['opacity', 'brightness1'].includes(p.name) && p.mode === 'constant')
    if (other.length) { c.approx = true; c.notes.push(`${o.name}: ${other.map((p) => p.name).join(', ')}는 옮기지 않음(밝기·불투명도만)`) }
    const k = (finite(op) ? op : 1) * (finite(br) ? br : 1)
    if (!finite(op) || !finite(br)) c.notes.push(`${o.name}: 불투명도·밝기가 식이라 읽은 때 값 ${num(k)}`)
    return `(${topExpr(o.inputs[0]!, c)} * ${num(k)})`
  }
  const op = o.type === 'compositeTOP' ? String(parVal(o, 'operand', 'over')) : BLEND_TYPES[o.type]
  if (op !== undefined) {
    const f = FOLD[op]
    if (!f) throw new Error(`${o.name}: 합성 '${op}'는 한 값으로 옮기지 않음(알파 덮기 등)`)
    const ins = o.inputs.map((p) => topExpr(p, c))
    const ordered = parVal(o, 'swaporder', false) === true ? [...ins].reverse() : ins
    return ordered.slice(1).reduce((a, b) => f(a, b)!, ordered[0]!)
  }
  throw new Error(`${o.name}(${o.type}): 이 단계는 옮길 줄 모름`)
}

function reaches(byPath: Map<string, ToeOp>, from: string, to: string): boolean {
  const seen = new Set<string>(), queue = [from]
  while (queue.length) { const p = queue.pop()!; if (p === to) return true; if (seen.has(p)) continue; seen.add(p); queue.push(...(byPath.get(p)?.inputs ?? [])) }
  return false
}

export function feedbackCandidates(a: ToeAnalysis): PrincipleCandidate[] {
  const byPath = new Map(a.ops.map((o) => [o.path, o]))
  const out: PrincipleCandidate[] = []
  for (const fb of a.ops.filter((o) => o.type === 'feedbackTOP')) {
    const target = refPath(parVal(fb, 'top'))
    const base = { id: `td:feedback:${fb.path}`, app: 'touchdesigner' as const, kind: 'feedback' as const, grade: 'SOURCE_VERIFIED' as Evidence,
      claim: `${fb.name}의 되먹임 — 앞 장 결과를 다시 섞는 규칙`, alternatives: [] as string[] }
    if (!target) { out.push({ ...base, where: { path: fb.path }, translation: 'none', stops: 'Target TOP이 비어 있음', notes: [], inputs: [] }); continue }
    if (!reaches(byPath, target, fb.path)) { out.push({ ...base, where: { path: fb.path }, translation: 'none', stops: `${target}이(가) 이 Feedback을 거치지 않음 — 고리가 아님`, notes: [], inputs: [] }); continue }
    const c: LoopCtx = { byPath, fb: fb.path, fresh: null, notes: [], approx: false, ops: [], depth: 0 }
    if (parVal(fb, 'reset') === true || parVal(fb, 'reset') === 1) c.notes.push(`${fb.name}: Reset 켜짐 — 지금은 되먹임이 꺼져 입력이 그대로 지나감(TD 문서)`)
    try {
      let e = topExpr(target, c)
      const format = String(parVal(byPath.get(target)!, 'format', '') || '')
      if (!/float/.test(format)) { e = `clamp(${e}, 0, 1)`; c.notes.push('TD 기본 그림 형식(8비트 고정)은 0~1로 잘림 — 같은 잘림을 넣음(float 형식이면 빼세요)') }
      const inputs = [{ name: 'x', meaning: c.fresh ? `고리 밖에서 들어오는 새 그림 ${c.fresh}의 한 화소 값(어느 매체의 값이든)` : '없음' }, { name: 'prev', meaning: `앞 바퀴의 결과(=${fb.name}이 주는 앞 장)` }]
      const others = a.ops.filter((o) => o.path !== fb.path && o.inputs.includes(target) && !c.ops.includes(o.path)).map((o) => `${o.name}도 이 고리의 결과를 받아 바꿈(이 원리 밖)`)
      out.push({ ...base, where: { path: fb.path, ops: [...new Set(c.ops)] }, expr: e, translation: c.approx ? 'approximate' : 'exact',
        notes: [...c.notes, '화소마다의 값 관계를 한 값의 시간 관계로 — 그림의 자리·이웃 관계는 옮기지 않음'], inputs, alternatives: others })
    } catch (err) {
      out.push({ ...base, where: { path: fb.path, ops: [...new Set(c.ops)] }, translation: 'none', stops: err instanceof Error ? err.message : String(err), notes: c.notes, inputs: [] })
    }
  }
  return out
}

// ---------------------------------------------------------------- Filter CHOP
export const ASSUMED_COOK_FPS = 60 // ASSUMPTION A-PK16-FPS: 'frames' 단위 폭을 초로 바꿀 때 TD 쿡 속도(프로젝트 설정을 읽지 못함)
const LOWPASS = new Set(['halfbox', 'halfgauss', 'box', 'gauss'])

export function filterCandidates(a: ToeAnalysis): PrincipleCandidate[] {
  return a.ops.filter((o) => o.type === 'filterCHOP').map((o) => {
    const type = String(parVal(o, 'type', 'gauss')), width = parVal(o, 'width', 1), unit = String(parVal(o, 'widthunit', 'seconds')), effect = parVal(o, 'effect', 1)
    const passes = parVal(o, 'passes', 1)
    const base = { id: `td:filter:${o.path}`, app: 'touchdesigner' as const, kind: 'filter' as const, grade: 'SOURCE_VERIFIED' as Evidence,
      claim: `${o.name}(Filter CHOP '${type}') — 값을 부드럽게 거르는 규칙`, where: { path: o.path, ops: [o.path] }, alternatives: [] as string[] }
    if (!LOWPASS.has(type)) return { ...base, translation: 'none' as const, stops: `'${type}' 거르기는 옮길 줄 모름(저역 통과 종류만)`, notes: [], inputs: [] }
    if (!finite(width) || width <= 0 || !finite(effect)) return { ...base, translation: 'none' as const, stops: '폭·효과 값이 숫자가 아님(식이면 읽은 때 값이 필요)', notes: [], inputs: [] }
    const rate = finite(o.rate) && o.rate > 0 ? o.rate : ASSUMED_COOK_FPS
    const seconds = /^s(ec|$)|seconds/.test(unit) ? width : /frame/.test(unit) ? width / ASSUMED_COOK_FPS : width / rate
    const tau = Math.max(seconds / 2, 1e-6) // 창 평균의 평균 늦음(폭/2)과 같은 시간 상수
    const notes = [`창 평균(${type})을 한 극 저역 통과로 근사 — 시간 상수 ${num(tau)}초(폭 ${num(seconds)}초의 절반)`]
    if (type === 'box' || type === 'gauss') notes.push('TD의 이 종류는 앞 샘플도 봄(반 폭 늦게 나옴) — 우리 것은 지난 값만 봄')
    if (finite(passes) && passes > 1) notes.push(`TD는 ${passes}번 거름 — 한 번만 옮김`)
    if (/frame/.test(unit)) notes.push(`'frames' 폭을 ${ASSUMED_COOK_FPS}fps로 가정해 초로 바꿈`)
    const expr = `lp = on ? lp + (x - lp) * (1 - exp(-dt / ${num(tau)})) : x; on = 1; mix(x, lp, ${num(effect)})`
    const inputs = [{ name: 'x', meaning: `걸러질 값(원래 ${o.inputs[0] ?? '입력'}의 채널)` }, { name: 'dt', meaning: '한 바퀴 시간(초)' }]
    return { ...base, expr, translation: 'approximate' as const, notes, inputs }
  })
}

/** Filter CHOP의 실제 입력·출력 표본(그 TD가 계산한 값)으로 우리 근사를 잼. 표본이 없거나 길이가 다르면 null. */
export function filterFidelity(a: ToeAnalysis, cand: PrincipleCandidate): Fidelity | null {
  const o = a.ops.find((x) => x.path === cand.where.path)
  const src = o && a.ops.find((x) => x.path === o.inputs[0])
  const xs = src?.chans?.[0]?.vals, ys = o?.chans?.[0]?.vals
  if (!o || !cand.expr || !xs || !ys || xs.length !== ys.length || xs.length < 2 || xs.some((v) => v === null) || ys.some((v) => v === null)) return null
  if (parVal(o, 'timeslice', false) === true) return null // 시간 조각 CHOP: 표본이 이번 쿡 사이만 — 비교하지 않음
  const rate = finite(o.rate) && o.rate > 0 ? o.rate : ASSUMED_COOK_FPS
  return compareObserved(cand.expr, xs.map((x, i) => ({ t: i / rate, x: x as number, value: ys[i] as number })))
}

/** 열린 .toe의 전체 경로(project.folder + project.name) — 옛 다리라 이름이 없으면 null(사본 확인을 하지 않음) */
export function toeOpenPath(a: ToeAnalysis): string | null {
  if (!a.file || !a.folder) return null
  return `${a.folder.replace(/[\\/]+$/, '')}/${a.file}`
}

export function toeCandidates(a: ToeAnalysis): PrincipleCandidate[] { return [...feedbackCandidates(a), ...filterCandidates(a)] }

// ---------------------------------------------------------------- 경계
const DEVICE = /^(oscin|oscout|udpin|udpout|tcpip|websocket|serial|midiin|midiout|audiodevicein|audiodeviceout|audiostream|videodevicein|videodeviceout|videostream|ndiin|ndiout|dmxin|dmxout|artnet|sacn|keyboardin|mousein|joystick|webserver|webclient|mqtt|timecode|syphonspout|leapmotion|kinect)/i
const STATEFUL = /^(feedback|cache|cacheselect|timemachine|trail|lag|filter|speed|timer|count|record|hold|spring|particle)/i
const SCRIPTS = /^(execute|chopexecute|datexecute|opexecute|parameterexecute|panelexecute|script)/i

export function toeBoundary(a: ToeAnalysis): Boundary {
  const b: Boundary = { state: [], effects: [], resources: [], unavailable: [] }
  for (const o of a.ops) {
    if (o.private) { b.unavailable.push(`${o.path} — 보호된(개인) COMP: 안을 보지 않음`); continue }
    if (STATEFUL.test(o.type)) b.state.push(`${o.name}(${o.type}) — 앞 프레임·앞 샘플을 기억(그 상태는 담지 않음)`)
    if (DEVICE.test(o.type)) b.effects.push(`${o.name}(${o.type}) — 장치·통신을 씀`)
    if (SCRIPTS.test(o.type) || (o.family === 'DAT' && /\bdef\s+\w+\(/.test(o.text ?? ''))) b.effects.push(`${o.name}(${o.type}) — TD 안에서 파이썬이 돎(우리는 실행하지 않음, 글만 읽음${o.textCut ? `, ${o.textCut}자 중 앞부분` : ''})`)
    const exprs = o.pars.filter((p) => p.mode === 'expression' || p.mode === 'bind').length
    if (exprs) b.effects.push(`${o.name}: 식·묶음 ${exprs}개 — TD가 계산(우리는 계산하지 않음)`)
    for (const f of o.files ?? []) b.resources.push(`${o.name}.${f.par} = ${f.value} — ${f.found ? '있음' : '파일을 못 찾음'}`)
    if (o.errors) b.unavailable.push(`${o.name}: TD 오류 "${o.errors.slice(0, 120)}"`)
  }
  for (const s of a.skipped) b.unavailable.push(`${s} — 우리 것·TD 시스템이라 읽지 않음`)
  if (Array.isArray(a.limits.trimmed)) b.unavailable.push(`답이 커서 줄임: ${(a.limits.trimmed as unknown[]).join(', ')}`)
  if (finite(a.limits.ops)) b.unavailable.push(`OP가 ${a.limits.ops}개 넘음 — 나머지는 읽지 않음(root를 좁혀 다시)`)
  return b
}

/** 외부 조각(기존 ExternalItem · tearExternal)으로 담을 수 있는 TD 구조(같은 경로·모양). OP 값은 경로 글로. */
export function toeStructure(a: ToeAnalysis): TdStructure {
  const ops: TdOp[] = a.ops.filter((o) => !o.private && o.family !== 'COMP').map((o) => ({
    path: o.path, name: o.name, type: o.type, family: o.family, x: o.x, y: o.y, inputs: o.inputs, refs: o.refs,
    pars: o.pars.slice(0, 80).flatMap((p): TdPar[] => {
      const value = refPath(p.value) ?? p.value
      if (!(typeof value === 'boolean' || finite(value) || (typeof value === 'string' && value.length <= 256))) return []
      return [{ name: p.name, label: (p.label || p.name).slice(0, 128), value: value as TdPar['value'], mode: p.mode, ...(p.expr ? { expr: p.expr } : {}) }]
    }),
    ...(o.chans ? { chans: o.chans.map((ch) => ch.name) } : {}),
  }))
  return { v: 1, root: a.root, ops }
}
