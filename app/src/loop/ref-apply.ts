/**
 * REF-ATTACH-01(#111) 갈래 C — 참고 자료 근거를 AI 계획에 **정확히** 넣기.
 *
 * 나눠 맡음: AI는 "어느 근거를 어느 노드(·값)에" 고르기만 하고(답의 `uses`), 숫자·식은 앱이 근거에서 직접 계산해 넣는다.
 * 그래서 같은 프롬프트로 첨부 내용만 바꾸면 관련 노드 값·식이 근거대로 달라지고(결정적), AI가 숫자를 지어내지 않는다.
 *
 * 답 모양(기존 {summary, steps}에 더해):
 *   "uses": [{"evidence": "<근거 id>", "node": "<있는 노드 id | $별명>", "param"?: "<값 id>"}]
 *   - param을 쓰면 그 값 하나, 안 쓰면 그 노드 종류에 맞는 규칙(RULES)이 정한 값·식 전부.
 *   - 식·값 안에 {ev:<근거 id>.<열쇠>}를 쓰면 그 자리에 잰 숫자가 들어감(예: "sin(2*pi*{ev:v1-period.hz}*t)").
 * 검사(틀리면 고치기 반복의 문제로 — planWithRepair): 없는 근거 · 제외된 자료 · 지시한 매체와 다른 곳 · 지시한 구간 밖 · 규칙 없는 짝 · 지시를 하나도 안 씀.
 * 채택된 노드에는 꼬리표 `참고:<근거 id> <한 줄>`을 남김(원본 파일 경로는 넣지 않음) — 구조 보기에서 보이고 사람이 지우고 고칠 수 있다.
 */
import { executeTransaction, type CommandState, type Op } from '../model/commands.ts'
import { createProposal } from '../model/session.ts'
import { parseExpr } from '../model/expr.ts'
import type { GraphNode } from '../model/types.ts'
import type { Failure, PlanOutcome } from './ai-plan.ts'
import { isCatalogKind, template, type CatalogKind } from './templates.ts'
import { evidenceDigest, type AnalyzedRef, type Evidence, type EvidenceUse, type RefDirective, type TimeSpan } from './ref-evidence.ts'
import { directiveLine, fmtSpan, KIND_KO, parseDirectives } from './ref-directives.ts'

type Medium = NonNullable<RefDirective['medium']>
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const r4 = (x: number) => Math.round(x * 1e4) / 1e4
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x))

/** #rrggbb → HSL(도·0..1·0..1) */
export function hexToHsl(hex: string): { h: number; s: number; l: number } | null {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim()); if (!m) return null
  const n = parseInt(m[1]!, 16), r = (n >> 16 & 255) / 255, g = (n >> 8 & 255) / 255, b = (n & 255) / 255
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn
  if (d === 0) return { h: 0, s: 0, l }
  const s = d / (1 - Math.abs(2 * l - 1))
  const h = mx === r ? 60 * (((g - b) / d) % 6) : mx === g ? 60 * ((b - r) / d + 2) : 60 * ((r - g) / d + 4)
  return { h: (h + 360) % 360, s, l }
}

/** 근거 → 이름 붙은 숫자({ev:id.열쇠}로 부름) */
export function evNumbers(e: Evidence): Record<string, number> {
  const d = e.data, num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined)
  const out: Record<string, number> = {}
  const put = (k: string, v: unknown) => { const x = num(v); if (x !== undefined) out[k] = r4(x) }
  if (e.feature === 'palette' && Array.isArray(d.colors)) {
    d.colors.forEach((c, i) => { const h = typeof c === 'string' ? hexToHsl(c) : null; if (h) { put(`hue${i}`, h.h); put(`sat${i}`, h.s); put(`lum${i}`, h.l) } })
    if ('hue0' in out) { out.hue = out.hue0!; out.sat = out.sat0!; out.lum = out.lum0! }
  } else if (e.feature === 'period') { put('seconds', d.seconds); put('strength', d.strength); const s = num(d.seconds); if (s && s > 0) put('hz', 1 / s) }
  else if (e.feature === 'audio-tempo') { put('bpm', d.bpm); put('confidence', d.confidence); const b = num(d.bpm); if (b) put('hz', b / 60) }
  else if (e.feature === 'onsets' && Array.isArray(d.times)) { const t = d.times.filter((x): x is number => typeof x === 'number'); put('count', t.length); const dur = e.span ? e.span.to - e.span.from : t.length > 1 ? t[t.length - 1]! - t[0]! : 0; if (dur > 0) put('rate', t.length / dur) }
  else for (const [k, v] of Object.entries(d)) put(k, v)
  if (Array.isArray(d.centroid)) { put('cx', d.centroid[0]); put('cy', d.centroid[1]) }
  return out
}

/**
 * Max 변조 사슬(예: ["cycle~ 3", "*~ 120", "+~ 220", "cycle~"]) → 식 소리 식(위상 변조로 같은 구조).
 * 읽는 것: cycle~ N(발진기) · *~ N(깊이) · +~ N(중심 주파수) · 인자 없는 cycle~(앞 신호로 주파수가 움직이는 발진기). 모르는 객체는 notRead.
 * FM(주파수 변조) Δf·sin(2π f_m t) → 위상 변조 지수 I = Δf / f_m (같은 스펙트럼 구조 — 고전 Chowning 관계).
 */
export function fmFromChains(chains: readonly (readonly string[])[]): { source: string; depth: number; notRead: string[] } | null {
  const SINK = /^(dac~|ezdac~|out~|outlet~?|plugout~|meter~|scope~|number~)$/ // 소리를 내보내기만 하는 끝(구조를 바꾸지 않음 — 못 읽은 것 아님)
  const head = (s: string) => s.trim().split(/\s+/)[0]!
  // 1) 한 사슬 안에서 발진기 → 깊이·중심 → 발진기 = 주파수(위상) 변조
  const fmChain = chains.find((c) => c.filter((s) => head(s) === 'cycle~').length >= 2)
  const chain = fmChain ?? chains.find((c) => c.some((s) => head(s) === 'cycle~')); if (!chain) return null
  let expr: string | null = null, fm = 0, amp = 1, center: number | null = null, depth = 0
  const notRead: string[] = []
  for (const raw of chain) {
    const [obj, arg] = raw.trim().split(/\s+/), n = arg !== undefined ? Number(arg) : NaN
    if (obj === 'cycle~') {
      if (expr === null) { const f = Number.isFinite(n) ? n : center ?? 220; expr = `sin(2 * pi * ${r4(f)} * t)`; fm = f; amp = 1; center = null; depth = 1; continue }
      const fc = center ?? (Number.isFinite(n) ? n : 220), I = fm > 0 ? r4(amp / fm) : 0
      expr = `sin(2 * pi * ${r4(fc)} * t + ${I} * ${expr})`; fm = fc; amp = 1; center = null; depth++
    } else if (obj === '*~' && Number.isFinite(n)) amp *= n
    else if (obj === '+~' && Number.isFinite(n)) center = (center ?? 0) + n
    else if (obj === '*~' && !fmChain) continue // 인자 없는 *~ = 두 신호 곱(아래 2)에서 다룸
    else if (!SINK.test(obj!)) notRead.push(raw)
  }
  if (!expr) return null
  // 2) 인자 없는 *~로 두 발진기 사슬이 만남 = 세기(링) 변조 — 같은 이름의 *~ 뒤가 같은 사슬끼리(ASSUMPTION: 라벨이 같고 뒤가 같으면 같은 상자)
  if (!fmChain) {
    const tail = (c: readonly string[]) => { const i = c.findIndex((s) => s.trim() === '*~'); return i < 0 ? null : c.slice(i).join('|') }
    const t0 = tail(chain)
    const other = t0 ? chains.find((c) => c[0]!.trim() !== chain[0]!.trim() && tail(c) === t0 && head(c[0]!) === 'cycle~') : undefined // 왼·오 두 출력이 같은 사슬을 두 번 줌 — 머리가 다른 사슬만
    if (other) {
      const f2 = Number(other[0]!.trim().split(/\s+/)[1]); const fr = Number.isFinite(f2) ? r4(f2) : 2
      return { source: `${expr} * sin(2 * pi * ${fr} * t)`, depth: 2, notRead }
    }
  }
  return { source: amp !== 1 && depth === 1 ? `${r4(Math.min(1, amp))} * ${expr}` : expr, depth, notRead }
}

/** 노드가 어느 목록 종류인가(있는 노드는 모양으로) */
export function catalogKindOf(n: GraphNode): CatalogKind | null {
  const ids = new Set(n.params.map((p) => p.id))
  if (n.kind === 'visual' && ids.has('entrain')) return 'sim'
  if (ids.has('center') && ids.has('spread')) return 'osc'
  if (n.kind === 'audio' && n.code?.lang === 'expr') return 'expr-voice'
  if (n.kind === 'visual' && n.code?.lang === 'expr') return 'expr-picture'
  if (n.kind === 'mapper' && n.code?.lang === 'expr') return 'expr'
  if (ids.has('swarmGain')) return 'form3d'
  return isCatalogKind(n.kind) ? n.kind : null
}

/** 근거 → 노드 규칙: 어떤 근거를 어떤 종류의 어떤 값·식에 어떻게(사람이 읽는 뜻 포함). 매체 = 이 규칙이 닿는 곳 */
interface Rule { feature: string; kinds: CatalogKind[]; mediums: Medium[]; what: string; apply: (e: Evidence, n: GraphNode) => { sets?: Record<string, number>; code?: string; note: string } | null }
const RULES: Rule[] = [
  { feature: 'palette', kinds: ['sim'], mediums: ['particles', 'picture'], what: '주된 색 → 입자 색(hue·sat·lum)', apply: (e) => { const x = evNumbers(e); return 'hue' in x ? { sets: { hue: x.hue!, sat: x.sat!, lum: x.lum! }, note: `주된 색 hsl(${x.hue!.toFixed(0)}°·${(x.sat! * 100).toFixed(0)}%·${(x.lum! * 100).toFixed(0)}%) → 입자 색` } : null } },
  { feature: 'brightness', kinds: ['sim'], mediums: ['particles', 'picture'], what: '평균 밝기 → 입자 밝기(lum)', apply: (e) => { const m = evNumbers(e).mean; return m === undefined ? null : { sets: { lum: m }, note: `평균 밝기 ${m.toFixed(2)} → 입자 밝기` } } },
  { feature: 'motion', kinds: ['sim'], mediums: ['motion', 'particles'], what: '움직임 세기 → 입자 속도(speed = 세기×5)', apply: (e) => { const m = evNumbers(e).mean; return m === undefined ? null : { sets: { speed: m * 5 }, note: `움직임 세기 ${m.toFixed(2)} → 입자 속도 ${(m * 5).toFixed(2)}` } } },
  { feature: 'motion', kinds: ['form3d'], mediums: ['motion', 'three-d'], what: '움직임 세기 → 3D 밀기(pushGain = 세기×8)', apply: (e) => { const m = evNumbers(e).mean; return m === undefined ? null : { sets: { pushGain: m * 8 }, note: `움직임 세기 ${m.toFixed(2)} → 3D 밀기 ${(m * 8).toFixed(2)}` } } },
  { feature: 'period', kinds: ['osc'], mediums: ['rhythm', 'motion', 'sound'], what: '반복 주기 → 발진기 중심 주파수(center = 1/주기 Hz)', apply: (e) => { const x = evNumbers(e); return x.hz === undefined ? null : { sets: { center: x.hz }, note: `주기 ${x.seconds!.toFixed(2)}초 → 박 ${x.hz.toFixed(2)}Hz` } } },
  { feature: 'period', kinds: ['expr', 'expr-voice'], mediums: ['rhythm', 'motion', 'sound'], what: '반복 주기 → 식의 맥박 sin(2π·t/주기)', apply: (e, n) => { const x = evNumbers(e); if (x.hz === undefined) return null; const pulse = `(0.5 + 0.5 * sin(2 * pi * ${x.hz} * t))`; return { code: n.kind === 'audio' ? `${pulse} * sin(2 * pi * 220 * t)` : `x * ${pulse}`, note: `주기 ${x.seconds!.toFixed(2)}초 → 맥박 ${x.hz.toFixed(2)}Hz` } } },
  { feature: 'audio-tempo', kinds: ['osc'], mediums: ['rhythm', 'sound'], what: '템포 → 발진기 중심 주파수(center = bpm/60)', apply: (e) => { const x = evNumbers(e); return x.hz === undefined ? null : { sets: { center: x.hz }, note: `템포 ${x.bpm!.toFixed(1)} → 박 ${x.hz.toFixed(2)}Hz` } } },
  { feature: 'onsets', kinds: ['osc'], mediums: ['rhythm', 'sound'], what: '소리 시작점 빈도 → 발진기 중심 주파수', apply: (e) => { const x = evNumbers(e); return x.rate === undefined ? null : { sets: { center: x.rate }, note: `소리 시작 ${x.count}번(${x.rate.toFixed(2)}/초) → 박 ${x.rate.toFixed(2)}Hz` } } },
  { feature: 'modulation', kinds: ['expr-voice'], mediums: ['sound'], what: '변조 사슬 → 식 소리의 위상 변조 구조(겹수·지수·주파수 그대로)', apply: (e) => { const ch = Array.isArray(e.data.chains) ? (e.data.chains as unknown[]).filter((c): c is string[] => Array.isArray(c) && c.every((s) => typeof s === 'string')) : []; const fm = fmFromChains(ch); return fm ? { code: fm.source, note: `변조 사슬 ${fm.depth}겹 → 식 소리 ${fm.source.length > 60 ? fm.source.slice(0, 60) + '…' : fm.source}${fm.notRead.length ? ` (못 옮김: ${fm.notRead.join(', ')})` : ''}` } : null } },
  { feature: 'expr', kinds: ['expr', 'expr-voice', 'expr-picture'], mediums: ['sound', 'picture', 'motion', 'rhythm', 'structure'], what: '읽은 식 → 같은 식', apply: (e, n) => { const xs = Array.isArray(e.data.exprs) ? (e.data.exprs as unknown[]).filter((s): s is string => typeof s === 'string') : []; const ok = xs.find((s) => parseExpr(s, { picture: n.kind === 'visual' }).ok); return ok ? { code: ok, note: `읽은 식 "${ok.slice(0, 50)}"` } : null } },
]
export const REF_RULES = RULES.map((r) => ({ feature: r.feature, kinds: r.kinds, mediums: r.mediums, what: r.what }))

/** 계획 graph에 넣는 참고 자료 부분 — AI가 근거 id·쓸 수 있는 규칙을 안다 */
export function refGraphSection(refs: readonly AnalyzedRef[], directives: readonly RefDirective[]) {
  const atts = refs.map((r) => r.attachment)
  const evidence = refs.flatMap((r) => r.status.state === 'ok' || r.status.state === 'partial' ? r.status.evidence.map((e) => ({ id: e.id, file: `${KIND_KO[r.attachment.kind]} ${r.attachment.ordinal}`, feature: e.feature, allowedNodeKinds: [...new Set(RULES.filter((rule) => {
    const directive = directives.find((d) => d.attachmentId === r.attachment.id && (!d.features.length || d.features.includes(e.feature)))
    return rule.feature === e.feature && (!directive?.medium || rule.mediums.includes(directive.medium)) && spanOverlap(directive?.span, e.span)
  }).flatMap((rule) => rule.kinds))], grade: e.grade, ...(e.span ? { span: fmtSpan(e.span) } : {}), summary: e.summary.slice(0, 200), numbers: evNumbers(e) })) : [])
  return {
    digest: evidenceDigest(refs),
    directives: directives.map((d) => directiveLine(d, atts)),
    evidence,
    rules: REF_RULES,
    howToUse: 'Build nodes for the request, then add top-level "uses": [{"evidence":"<id>","node":"<id or $alias>","param"?:"<param>"}] for every directive. The app writes the measured numbers into that node by the rule (do not invent numbers). In code or set values you may also write {ev:<id>.<key>} to insert a measured number (keys = evidence[].numbers). For uses, choose a node of one of that evidence item’s allowedNodeKinds. An empty list means skip it for uses. Use only listed evidence ids; respect each directive target medium and time span.',
  }
}

const spanOverlap = (a?: TimeSpan, b?: TimeSpan) => !a || !b || (a.from < b.to && b.from < a.to)

export interface RefContext { refs: readonly AnalyzedRef[]; directives: readonly RefDirective[] }
export type RefOutcome = PlanOutcome & { refUses?: EvidenceUse[] }

/**
 * 계획 답 검사를 감쌈: {ev:…} 바꾸기 → 원래 검사(inner = planWorld 등) → uses 검사 → 근거 값·식 넣기 → 꼬리표 → 한 트랜잭션으로 다시 제안.
 * refs가 비면 inner 그대로(글만으로 시작 — 예전과 같음).
 */
export function refParse(ctx: RefContext, inner: (raw: string, base: CommandState, makeId?: () => string) => PlanOutcome) {
  return (raw: string, base: CommandState, makeId: () => string = () => crypto.randomUUID()): RefOutcome => {
    const evs = new Map<string, { e: Evidence; ref: AnalyzedRef }>()
    for (const r of ctx.refs) if (r.status.state === 'ok' || r.status.state === 'partial') for (const e of r.status.evidence) evs.set(e.id, { e, ref: r })
    if (!evs.size) return inner(raw, base, makeId)
    let answer: unknown
    try { answer = JSON.parse(raw) } catch { return inner(raw, base, makeId) }
    if (!isObj(answer) || !Array.isArray(answer.steps)) return inner(raw, base, makeId)
    const failures: Failure[] = [], placeUses: { evidenceId: string; key: string }[] = []
    // {ev:id.key} → 잰 숫자(없는 근거·열쇠는 문제)
    const swap = (v: unknown): unknown => {
      if (typeof v === 'string') {
        const whole = /^\{ev:([A-Za-z0-9_:.-]+)\.([A-Za-z0-9_]+)\}$/.exec(v.trim())
        const one = (id: string, key: string): number | null => { const hit = evs.get(id); const n = hit ? evNumbers(hit.e)[key] : undefined; if (typeof n !== 'number') { failures.push({ code: 'ref-unknown-evidence', text: `{ev:${id}.${key}}: ${hit ? `그 근거에 ${key} 숫자가 없어요` : '없는 근거'}`, fix: hit ? `열쇠: ${Object.keys(evNumbers(hit.e)).join(', ')}` : `근거 id: ${[...evs.keys()].join(', ')}` }); return null } placeUses.push({ evidenceId: id, key }); return n }
        if (whole) return one(whole[1]!, whole[2]!) ?? v
        return v.replace(/\{ev:([A-Za-z0-9_:.-]+)\.([A-Za-z0-9_]+)\}/g, (m, id: string, key: string) => { const n = one(id, key); return n === null ? m : String(n) })
      }
      return Array.isArray(v) ? v.map(swap) : isObj(v) ? Object.fromEntries(Object.entries(v).map(([a, b]) => [a, swap(b)])) : v
    }
    const steps = answer.steps.map(swap)
    if (failures.length) return { ok: false, problems: failures.map((f) => f.text), failures }
    const out = inner(JSON.stringify({ ...answer, steps }), base, makeId)
    if (!out.ok) return out
    // 별명 → 새 노드 id: 답의 read 단계(Live 값) 노드가 먼저, 그다음 add 단계 순서대로(planWorld·planFromAI가 그렇게 쌓음)
    const added = out.ops.filter((o): o is Extract<Op, { type: 'node.add' }> => o.type === 'node.add')
    const reads = steps.filter((s) => isObj(s) && isObj(s.read)), adds = steps.filter((s) => isObj(s) && 'add' in s) as Record<string, unknown>[]
    const alias = new Map<string, { id: string; kind: CatalogKind | null }>()
    reads.forEach((s, i) => { const id = added[i]?.args.node.id, rd = isObj(s) && isObj(s.read) ? s.read : null; if (id && rd && typeof rd.as === 'string') alias.set(`$${rd.as}`, { id, kind: null }) })
    adds.forEach((s, i) => { const op = added[reads.length + i]; if (op && typeof s.as === 'string') alias.set(`$${s.as}`, { id: op.args.node.id, kind: isCatalogKind(s.add) ? s.add : null }) })
    const nodeOf = (ref: string): { id: string; node: GraphNode; kind: CatalogKind | null } | null => {
      const a = alias.get(ref.startsWith('$') ? ref : `$${ref}`)
      if (a) { const op = added.find((o) => o.args.node.id === a.id)!; return { id: a.id, node: op.args.node, kind: a.kind ?? catalogKindOf(op.args.node) } }
      const n = base.document.composition.nodes[ref]; return n ? { id: ref, node: n, kind: catalogKindOf(n) } : null
    }
    const usesRaw = Array.isArray(answer.uses) ? answer.uses : []
    const extra: Op[] = [], uses: EvidenceUse[] = [], tags = new Map<string, string[]>()
    const directiveFor = (attId: string, feature: string) => ctx.directives.find((d) => d.attachmentId === attId && (!d.features.length || d.features.includes(feature)))
    for (const [k, u0] of usesRaw.entries()) {
      const at = `uses ${k + 1}번째`
      if (!isObj(u0) || typeof u0.evidence !== 'string' || typeof u0.node !== 'string') { failures.push({ code: 'bad-shape', text: `${at}: {"evidence": id, "node": 노드}이어야 해요` }); continue }
      const u = { evidence: u0.evidence, node: u0.node, param: u0.param }
      const hit = evs.get(u.evidence)
      if (!hit) { const why = ctx.refs.find((r) => u.evidence.startsWith(r.attachment.id)); failures.push({ code: 'ref-unknown-evidence', text: `${at}: 없는 근거 ${u.evidence}${why && why.status.state !== 'ok' && why.status.state !== 'partial' ? ' (그 자료는 제외됨)' : ''}`, fix: `근거 id: ${[...evs.keys()].join(', ')}` }); continue }
      const target = nodeOf(u.node)
      if (!target) { failures.push({ code: 'hallucinated-node', text: `${at}: 없는 노드 ${u.node}`, fix: `이 답에서 더한 별명: ${[...alias.keys()].join(', ') || '없음'}` }); continue }
      const dir = directiveFor(hit.ref.attachment.id, hit.e.feature)
      if (dir?.span && !spanOverlap(dir.span, hit.e.span)) { failures.push({ code: 'ref-wrong-span', text: `${at}: ${u.evidence}는 ${hit.e.span ? fmtSpan(hit.e.span) : '구간 없음'} — 지시한 구간 ${fmtSpan(dir.span)} 밖이에요`, fix: `그 구간의 근거: ${[...evs.values()].filter((x) => x.ref === hit.ref && spanOverlap(dir.span, x.e.span)).map((x) => x.e.id).join(', ') || '없음'}` }); continue }
      const rules = RULES.filter((r) => r.feature === hit.e.feature && target.kind !== null && r.kinds.includes(target.kind))
      const rule = rules.find((r) => !dir?.medium || r.mediums.includes(dir.medium))
      if (!rule) {
        const all = RULES.filter((r) => r.feature === hit.e.feature)
        if (rules.length && dir?.medium) failures.push({ code: 'ref-wrong-medium', text: `${at}: 지시는 "${dir.target}"(${dir.medium})인데 ${target.node.label}(${target.kind})는 그 매체가 아니에요`, fix: `${dir.medium}에 닿는 규칙: ${all.filter((r) => r.mediums.includes(dir.medium!)).map((r) => `${r.kinds.join('/')} — ${r.what}`).join(' · ') || '없음'}` })
        else failures.push({ code: 'ref-no-rule', text: `${at}: ${hit.e.feature} 근거를 ${target.node.label}(${target.kind ?? '?'})에 넣는 규칙이 없어요`, fix: `${hit.e.feature} 규칙: ${all.map((r) => `${r.kinds.join('/')} — ${r.what}`).join(' · ') || '없음'}` })
        continue
      }
      const got = rule.apply(hit.e, target.node)
      if (!got) { failures.push({ code: 'ref-no-rule', text: `${at}: ${u.evidence}에서 이 규칙에 쓸 숫자를 못 얻었어요`, fix: `그 근거의 숫자: ${Object.keys(evNumbers(hit.e)).join(', ') || '없음'}` }); continue }
      const want = typeof u.param === 'string' ? u.param : null
      const params = target.node.params.length ? target.node.params : template(target.kind!).params
      let wrote = false
      for (const [pid, v] of Object.entries(got.sets ?? {})) {
        if (want && want !== pid) continue
        const p = params.find((x) => x.id === pid); if (!p) continue
        const value = r4(clamp(v, p.min ?? -Infinity, p.max ?? Infinity))
        extra.push({ type: 'param.set', args: { nodeId: target.id, paramId: pid, base: value } })
        uses.push({ evidenceId: hit.e.id, nodeId: target.id, param: pid, note: `${got.note}${value !== r4(v) ? ` (범위로 맞춤 ${r4(v)} → ${value})` : ''}` }); wrote = true
      }
      if (got.code && (!want || want === 'code')) {
        const r = parseExpr(got.code, { picture: target.node.kind === 'visual' })
        if (!r.ok) { failures.push({ code: 'invalid-expr', text: `${at}: 근거에서 만든 식을 읽을 수 없어요(${r.error})` }); continue }
        extra.push({ type: 'node.code.set', args: { nodeId: target.id, source: got.code } })
        uses.push({ evidenceId: hit.e.id, nodeId: target.id, param: 'code', note: got.note }); wrote = true
      }
      if (!wrote) { failures.push({ code: 'ref-no-rule', text: `${at}: ${want ? `${want} 값` : '이 노드'}에 넣을 것이 없어요`, fix: `규칙 "${rule.what}"이 쓰는 값: ${Object.keys(got.sets ?? {}).join(', ') || 'code'}` }); continue }
      const tagList = tags.get(target.id) ?? []; tagList.push(`참고:${hit.e.id} ${got.note}`.slice(0, 160)); tags.set(target.id, tagList)
    }
    for (const p of placeUses) uses.push({ evidenceId: p.evidenceId, note: `식·값 안 {ev:${p.evidenceId}.${p.key}} = ${evNumbers(evs.get(p.evidenceId)!.e)[p.key]}` })
    // 지시를 하나도 안 쓴 자료(근거가 있는데) — 고치기 반복으로 다시
    for (const d of ctx.directives) {
      if (d.target === '전체 참고' && !d.features.length) continue
      const avail = [...evs.values()].filter((x) => x.ref.attachment.id === d.attachmentId && (!d.features.length || d.features.includes(x.e.feature)) && spanOverlap(d.span, x.e.span))
      if (!avail.length) continue // 그 특성 근거를 못 읽음 — 미리보기에 "제외/못 읽음"으로
      if (!uses.some((u) => avail.some((a) => a.e.id === u.evidenceId))) failures.push({ code: 'ref-unused', text: `지시 "${directiveLine(d, ctx.refs.map((r) => r.attachment))}"를 쓰지 않았어요`, fix: `쓸 근거: ${avail.map((a) => a.e.id).join(', ')} · "uses"에 {"evidence": id, "node": 노드}로` })
    }
    if (failures.length) return { ok: false, problems: failures.map((f) => f.text), failures }
    // 꼬리표(작품에 남는 출처 한 줄)를 더한 노드에 붙이고, 근거 값·식을 같은 트랜잭션 끝에 — 다시 검사·제안
    const ops: Op[] = [...out.ops.map((o) => o.type === 'node.add' && tags.has(o.args.node.id) ? { ...o, args: { ...o.args, node: { ...o.args.node, tags: [...(o.args.node.tags ?? []), ...tags.get(o.args.node.id)!] } } } : o), ...extra]
    const tx = { id: `ai-plan-${makeId()}`, label: 'AI 구조 제안', origin: 'ai' as const, ops }
    const dry = executeTransaction(base, tx)
    if (!dry.ok) return { ok: false, problems: [`명령 검사에서 거절: ${dry.error.message}`], failures: [{ code: 'command-rejected', text: dry.error.message }] }
    const made = createProposal(base, tx, { readKeys: dry.entry.readKeys, scope: dry.entry.writeKeys })
    if (!made.ok) return { ok: false, problems: [made.error.message], failures: [{ code: 'command-rejected', text: made.error.message }] }
    return { ...out, proposal: made.proposal, ops, summary: `${out.summary}${uses.length ? ` · 참고 자료 근거 ${uses.length}곳에 넣음` : ''}`, refUses: uses }
  }
}

const GRADE_KO = { measured: '실제로 잼', structure: '원본 구조', estimated: '추정' } as const
/** 미리보기 '무엇이 어디에' — 줄마다 자료·구간·근거 → 노드·값 + 등급 · 제외된 자료 */
export function refUseLines(uses: readonly EvidenceUse[], refs: readonly AnalyzedRef[], labels: Readonly<Record<string, string>> = {}): string[] {
  const evs = new Map<string, { e: Evidence; ref: AnalyzedRef }>()
  for (const r of refs) if (r.status.state === 'ok' || r.status.state === 'partial') for (const e of r.status.evidence) evs.set(e.id, { e, ref: r })
  const lines = uses.map((u) => {
    const hit = evs.get(u.evidenceId); if (!hit) return `? ${u.note}`
    const a = hit.ref.attachment, where = u.nodeId ? `${labels[u.nodeId] ?? u.nodeId}${u.param ? `.${u.param}` : ''}` : '식 안'
    return `${KIND_KO[a.kind]} ${a.ordinal}${hit.e.span ? ` ${fmtSpan(hit.e.span)}` : ''} · ${u.note} → ${where} (${GRADE_KO[hit.e.grade]})`
  })
  for (const r of refs) {
    const s = r.status, a = r.attachment, head = `${KIND_KO[a.kind]} ${a.ordinal}(${a.name})`
    if (s.state === 'failed' || s.state === 'unsupported') lines.push(`제외 · ${head}: ${s.why}`)
    else if (s.state === 'partial') lines.push(`일부만 · ${head}: ${s.why}${s.notRead.length ? ` — 못 읽음: ${s.notRead.join(', ')}` : ''}`)
    else if (s.state === 'ok' && s.notRead.length) lines.push(`못 읽은 범위 · ${head}: ${s.notRead.join(', ')}`)
    else if (s.state === 'pending') lines.push(`아직 분석 중이라 뺌 · ${head}`)
  }
  return lines
}

/** 계획 ops에서 노드 이름(새로 더한 노드 포함) — 미리보기 줄에 씀 */
export function labelsOf(ops: readonly Op[], base: CommandState): Record<string, string> {
  const out: Record<string, string> = Object.fromEntries(Object.values(base.document.composition.nodes).map((n) => [n.id, n.label]))
  for (const o of ops) if (o.type === 'node.add') out[o.args.node.id] = o.args.node.label
  return out
}

/** REF-ATTACH-01 C: 새 작품 계획 요청에 참고 자료를 얹음 — 글만이면 req를 그대로(회귀 없음).
 *  지시는 사용자 요청 글에서만 읽음(앱이 붙인 안내문은 뺌). preview는 검토 칸에 붙일 "무엇이 어디에" 글. */
export function withRefs<R extends { graph: object; parse: (raw: string, base: CommandState, makeId?: () => string) => PlanOutcome }>(req: R, request: string, refs: readonly AnalyzedRef[] | undefined) {
  if (!refs?.length) return { graph: req.graph, parse: req.parse, preview: () => '' }
  const directives = parseDirectives(request, refs.map((r) => r.attachment))
  const parse = refParse({ refs, directives }, req.parse)
  const preview = (out: PlanOutcome, base: CommandState) => {
    if (!out.ok) return ''
    const lines = refUseLines((out as RefOutcome).refUses ?? [], refs, labelsOf(out.ops, base))
    return lines.length ? `\n참고 자료가 들어간 곳:\n${lines.map((l) => `· ${l}`).join('\n')}` : ''
  }
  return { graph: { ...req.graph, refs: refGraphSection(refs, directives) }, parse, preview }
}
