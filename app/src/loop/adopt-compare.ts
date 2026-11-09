/**
 * PK-11 채택 전후 비교 — 버전의 일부만 원래 작품에 넣었을 때 **원하는 것만 바뀌었나**를 같은 시간축 원시 수치로.
 * 새 엔진 아님: 결과 화면과 같은 결과 바퀴(SimLive.step) · 같은 조절 계산 · 같은 식 소리 계산(renderExprVoice) · PK-09 상태 기록/되살리기 · PK-09 소리 칸 대조.
 *
 * 세 작품을 **같은 바퀴(시각·간격)·같은 바깥 입력·같은 출발 상태**로 돌린다: 채택 전 원래(before) · 채택 뒤 원래(after, 사본 — 원래 작품은 안 바뀜) · 버전(version).
 *  - after vs before: "바뀌기로 한 곳"(고른 항목이 닿는 노드와 그 아래) 밖에서 달라지면 **고르지 않은 것이 바뀜**(경고).
 *  - after vs version: 바뀌기로 한 곳이 버전처럼 됐나 — 다르면 이유(고르지 않은 의존·원래에서 따로 바뀐 것)를 숨기지 않음.
 *
 * 방식(mode — 섞지 않고 따로, 스펙 §20 PK-11):
 *  - same-seed: 처음부터 같은 seed·같은 시계로 다시 그림(바깥 입력 0 — 그렇다고 말함).
 *  - recorded: 결과 화면 기록(PK-09 TrajectoryRecorder — 실제 바퀴 간격·Live/MIDI가 받은 그대로)으로 구동, 출발 상태 = 그 기록의 체크포인트.
 *    상태 있는 장면을 "처음부터·입력 0"과 같다고 하지 않는다. 기록이 끊긴 바퀴(바깥 입력이 없음)는 그 입력 아래 출력이 **미검증**.
 *  - snapshot: 시간을 흘리지 않고 채택하는 **순간** 상태만(가져오면 처음부터 다시 시작하는 노드가 있나). 출력은 재지 않음.
 *  - live-observed: 외부 프로그램(TD·Blender·Max·Live)에서 실제로 관찰한 값의 비교 — 이 앱 안에서는 못 함(실기기·PK-18 뒤) → 전부 미검증과 이유.
 *
 * 등급(출력 × 구간): EXACT(비트까지 같음) · BOUNDED(허용치 1e-6 안) · EQUIVALENT(사람이 정한 지표·허용치 안 — 정했을 때만) · DIVERGED · UNVERIFIED.
 * 점수·순위·추천 없음(무목적 실험을 거르지 않음 — CUT-02 "점수 없음").
 * 그림(픽셀)은 재지 않는다 — 그림의 원천인 입자 자리·표면 꼭짓점·위상을 **상태**로 잰다(그렇다고 말함). FM 소리는 앱 안에서 샘플로 다시 그리지 않음(변조 지수로).
 */
import type { NodeId, Project } from '../model/types.ts'
import { SimLive } from './sim-live.ts'
import { captureState, compareAudio, RNG_BUDGET, DEFAULT_TOLERANCE, type StateRecord, type TrajectoryRecorder } from './trajectory.ts'
import { restoreStateRecord } from './port-state.ts'
import { isExternalInput, isStatefulExpr } from './control-graph.ts'
import { isSimNode } from './particles.ts'
import { isFormNode } from './form3d.ts'
import { isOscNode } from './oscillators.ts'
import { exprVoices, renderExprVoice } from './expr-voice.ts'
import { fmVoices } from './fm.ts'
import { plugFactor } from './fragment.ts'
import { PCM_RATE, PCM_SECONDS } from './ai-observe.ts'
import { elapsedOf, plainGrid, valueAtElapsed } from './port-run.ts'

export type AdoptMode = 'same-seed' | 'recorded' | 'snapshot' | 'live-observed'
export type AdoptGrade = 'EXACT' | 'BOUNDED' | 'EQUIVALENT' | 'DIVERGED' | 'UNVERIFIED'
export const ADOPT_MODES: { mode: AdoptMode; label: string; hint: string }[] = [
  { mode: 'same-seed', label: '같은 seed로 처음부터', hint: '처음부터 같은 시계·같은 seed로 다시 그림 · 바깥 입력 0' },
  { mode: 'recorded', label: '결과 화면 기록으로', hint: '실제로 돈 바퀴 간격·Live/MIDI가 받은 그대로 · 출발 상태 = 그때 체크포인트' },
  { mode: 'snapshot', label: '순간 상태만', hint: '시간을 흘리지 않음 — 가져오는 순간 상태가 바뀌나(처음부터 다시 시작하나)만' },
  { mode: 'live-observed', label: '외부 프로그램 실제 관찰', hint: '이 앱 안에서는 못 함(실기기·외부 쓰기 안전장치 뒤) — 미검증' },
]
const GRADE_ORDER: AdoptGrade[] = ['EXACT', 'BOUNDED', 'EQUIVALENT', 'UNVERIFIED', 'DIVERGED']
export const worstOf = (gs: readonly AdoptGrade[]): AdoptGrade => gs.reduce<AdoptGrade>((w, g) => (GRADE_ORDER.indexOf(g) > GRADE_ORDER.indexOf(w) ? g : w), 'EXACT')

export interface AdoptSegment { from: number; to: number; ticks: number; grade: AdoptGrade; maxAbs: number | null; why: string }
export type AdoptVerdict = 'kept' | 'unexpected-change' | 'like-version' | 'not-like-version' | 'no-effect' | 'unverified'
export interface AdoptRow {
  key: string; nodeId: NodeId; label: string; what: string
  /** change = 고른 항목이 닿는 노드 또는 그 아래(바뀌어도 됨) · keep = 그 밖(바뀌면 안 됨) */
  expected: 'change' | 'keep'
  vsBefore: AdoptSegment[]; vsVersion: AdoptSegment[]
  worstBefore: AdoptGrade; worstVersion: AdoptGrade
  verdict: AdoptVerdict; why: string
  elapsed: number[]; before: (number | null)[]; after: (number | null)[]; version: (number | null)[]
}
export interface AdoptAudioRow { voiceId: NodeId; label: string; kind: 'expr' | 'fm'; expected: 'change' | 'keep'; vsBefore: AdoptSegment[]; vsVersion: AdoptSegment[]; worstBefore: AdoptGrade; worstVersion: AdoptGrade; why: string }
export interface AdoptStateRow { nodeId: NodeId; label: string; expected: 'change' | 'keep'; vsBefore: AdoptGrade; vsVersion: AdoptGrade; maxBefore: number | null; maxVersion: number | null; why: string }
export interface AdoptComparison {
  mode: AdoptMode; grid: string; seconds: number
  rows: AdoptRow[]; audio: AdoptAudioRow[]; state: AdoptStateRow[]
  /** 바뀌면 안 되는데 바뀐 출력(고르지 않은 것이 바뀜) */
  unexpected: string[]
  /** 바뀌기로 한 곳인데 버전과 다른 출력(이유와 함께) */
  missing: string[]
  /** 결과에 닿지 않아 세 작품 어디서도 돌지 않은 상태 노드 */
  idle: string[]
  start: { doc: 'before' | 'after' | 'version'; nodeId: NodeId; result: string; why: string }[]
  warnings: string[]; problems: string[]
  tolerance: number; equivalent: number | null
}

// ───────────────────────────── 돌리기 ─────────────────────────────

export interface RunSpec {
  t: number[]; dt: number[]; from: string
  /** k번째 바퀴 바깥 입력(받은 그대로). null/undefined = 그 바퀴에 값 없음(결과 바퀴처럼 0으로 계산됨) */
  ext?: (id: NodeId, k: number) => number | null | undefined
  /** k번째 바퀴에 값을 모르는 바깥 입력(기록 끊김·그때 없던 입력) */
  unknownExt?: (k: number) => ReadonlySet<NodeId>
  start?: readonly StateRecord[]
  startNote?: string
}
interface DocRun { series: Map<string, (number | null)[]>; xs: Map<NodeId, number[]>; voices: Map<NodeId, { source: string; level: number }>; fm: Set<NodeId>; end: StateRecord[]; restored: { nodeId: NodeId; result: string; why: string }[] }

const WHAT = { sim: '입자 정렬도', form: '3D 표면 출렁임', osc: '발진기 질서도', expr: '상태 식 값', fm: '소리 변조 지수' } as const
/** 잴 열쇠(결과 바퀴 live 열쇠): 상태 노드 출력 + FM 목소리 변조 지수 */
function keysOf(p: Project): { key: string; nodeId: NodeId; what: string }[] {
  const out: { key: string; nodeId: NodeId; what: string }[] = []
  for (const id of p.composition.nodeOrder) {
    const n = p.composition.nodes[id]
    if (isSimNode(n)) out.push({ key: id, nodeId: id, what: WHAT.sim })
    else if (isFormNode(n)) out.push({ key: `${id}:energy`, nodeId: id, what: WHAT.form })
    else if (isOscNode(n)) out.push({ key: `${id}:order`, nodeId: id, what: WHAT.osc })
    else if (isStatefulExpr(n)) out.push({ key: id, nodeId: id, what: WHAT.expr })
  }
  return out
}

export function runDoc(p: Project, spec: RunSpec): DocRun {
  const book = new SimLive()
  let k = 0
  if (spec.ext) book.externalInput = (id) => { const v = spec.ext!(id, k); return typeof v === 'number' ? v : undefined }
  book.prepare(p)
  const restored: DocRun['restored'] = [], budget = { left: RNG_BUDGET }
  for (const s of spec.start ?? []) {
    if (!p.composition.nodes[s.nodeId]) continue
    if (s.kind === 'expr') { restored.push({ nodeId: s.nodeId, result: 'fresh', why: '식 상태는 첫 바퀴에 생겨 넣지 않음(처음부터)' }); continue }
    const r = restoreStateRecord(book, s, budget)
    restored.push({ nodeId: s.nodeId, result: r.result, why: r.why })
  }
  const keys = keysOf(p), series = new Map<string, (number | null)[]>(keys.map((x) => [x.key, []]))
  const xs = new Map<NodeId, number[]>(), voices = new Map<NodeId, { source: string; level: number }>(), fm = new Set<NodeId>()
  for (k = 0; k < spec.t.length; k++) {
    const t = spec.t[k]!, live = book.step(p, t, spec.dt[k]!)
    book.lastT = t
    for (const x of keys) { const v = live.get(x.key); series.get(x.key)!.push(typeof v === 'number' && Number.isFinite(v) ? v : null) }
    for (const [id, v] of fmVoices(p, t, (nid) => plugFactor(p, nid, t), undefined, live).voices) {
      fm.add(id); let a = series.get(`fm:${id}`); if (!a) { a = new Array(k).fill(null); series.set(`fm:${id}`, a) }
      a.push(Number.isFinite(v.index) ? v.index : null)
    }
    for (const a of series.values()) if (a.length < k + 1) a.push(null)
    for (const [id, s] of exprVoices(p, t, undefined, live).voices) { let a = xs.get(id); if (!a) xs.set(id, a = new Array(k).fill(0)); a.push(s.x); voices.set(id, { source: s.source, level: s.level }) }
    for (const a of xs.values()) if (a.length < k + 1) a.push(0)
  }
  return { series, xs, voices, fm, end: captureState(book, p, undefined, spec.t[spec.t.length - 1] ?? 0), restored }
}

// ───────────────────────────── 등급 ─────────────────────────────

function gradeOf(a: number | null, b: number | null, tol: number, eq: number | null): { grade: AdoptGrade; d: number | null; why: string } {
  if (a === null && b === null) return { grade: 'UNVERIFIED', d: null, why: '두 쪽 다 그 바퀴에 값 없음' }
  if (a === null || b === null) return { grade: 'DIVERGED', d: null, why: '한쪽에만 값이 있음(노드가 한쪽에만 있거나 결과에 안 닿음)' }
  const d = Math.abs(a - b)
  if (a === b) return { grade: 'EXACT', d, why: '' }
  if (d <= tol) return { grade: 'BOUNDED', d, why: `허용치 ${tol} 안` }
  if (eq !== null && d <= eq) return { grade: 'EQUIVALENT', d, why: `사람이 정한 허용치 ${eq} 안(최대 차)` }
  return { grade: 'DIVERGED', d, why: '' }
}
function segments(elapsed: readonly number[], a: readonly (number | null)[], b: readonly (number | null)[], tol: number, eq: number | null, unknown?: (k: number) => string | null): AdoptSegment[] {
  const out: AdoptSegment[] = []
  for (let k = 0; k < elapsed.length; k++) {
    const u = unknown?.(k)
    const g = u ? { grade: 'UNVERIFIED' as const, d: null, why: u } : gradeOf(a[k] ?? null, b[k] ?? null, tol, eq)
    const from = k ? elapsed[k - 1]! : 0, last = out[out.length - 1]
    if (last && last.grade === g.grade && last.why === g.why) { last.to = elapsed[k]!; last.ticks++; if (g.d !== null) last.maxAbs = Math.max(last.maxAbs ?? 0, g.d) }
    else out.push({ from, to: elapsed[k]!, ticks: 1, grade: g.grade, maxAbs: g.d, why: g.why })
  }
  return out
}
const audioSegs = (a: Float32Array, b: Float32Array, rate: number, tol: number): AdoptSegment[] =>
  compareAudio(a, [], b, 0, tol).map((s) => ({ from: s.fromSample / rate, to: s.toSample / rate, ticks: s.toSample - s.fromSample, grade: s.grade, maxAbs: s.maxAbs, why: s.warnings.join(' · ') }))

function downstream(p: Project, start: Iterable<NodeId>): Set<NodeId> {
  const seen = new Set<NodeId>(start), q = [...seen]
  while (q.length) { const cur = q.shift()!; for (const eid of p.composition.edgeOrder) { const e = p.composition.edges[eid]; if (e && e.source.nodeId === cur && !seen.has(e.target.nodeId)) { seen.add(e.target.nodeId); q.push(e.target.nodeId) } } }
  return seen
}
function upstreamSet(p: Project, id: NodeId): Set<NodeId> {
  const seen = new Set<NodeId>([id]), q = [id]
  while (q.length) { const cur = q.shift()!; for (const eid of p.composition.edgeOrder) { const e = p.composition.edges[eid]; if (e && e.target.nodeId === cur && !seen.has(e.source.nodeId)) { seen.add(e.source.nodeId); q.push(e.source.nodeId) } } }
  return seen
}

// ───────────────────────────── 기록에서 바퀴 ─────────────────────────────

/** 결과 화면 기록의 끊김 없는 마지막 구간(최대 seconds초) + 출발 체크포인트. 없으면 null */
export function recordedSpec(rec: TrajectoryRecorder | null | undefined, docs: readonly Project[], seconds = 4): RunSpec | null {
  if (!rec || rec.ticks.length < 2) return null
  const ticks = rec.ticks, end = ticks[ticks.length - 1]!
  let first = ticks.length - 1
  while (first > 0 && ticks[first - 1]!.seq === ticks[first]!.seq - 1) first--
  const runStart = ticks[first]!.seq
  const cps = rec.checkpoints.filter((c) => c.seq >= runStart && c.seq < end.seq)
  const cp = cps.find((c) => c.t >= end.t - seconds - 1e-9) ?? cps[cps.length - 1]
  const take = ticks.slice(first).filter((tk) => (cp ? tk.seq > cp.seq : true)).filter((tk, _i, all) => tk.t <= (all[0]!.t - all[0]!.dt) + seconds + 1e-9)
  if (take.length < 2) return null
  const extIds = [...new Set(docs.flatMap((p) => p.composition.nodeOrder.filter((id) => isExternalInput(p.composition.nodes[id]))))]
  const unknown = take.map((tk) => new Set(extIds.filter((id) => !tk.ext.has(id) || tk.ext.get(id) === null)))
  const span = take[take.length - 1]!.t - take[0]!.t + take[0]!.dt
  return {
    t: take.map((x) => x.t), dt: take.map((x) => x.dt),
    from: `결과 화면 기록 ${span.toFixed(2)}초 · ${take.length}바퀴(실제 바퀴 간격·바깥 입력 받은 그대로)`,
    ext: (id, k) => take[k]?.ext.get(id) ?? undefined,
    unknownExt: (k) => unknown[k] ?? new Set(),
    ...(cp ? { start: cp.state, startNote: `출발 상태 = 그 기록의 체크포인트(${cp.t.toFixed(2)}초)` } : { startNote: '체크포인트가 없어 처음부터(기록과 출발이 다름 — 그 차이가 섞여 있음)' }),
  }
}

// ───────────────────────────── 비교 ─────────────────────────────

export interface AdoptCompareOptions {
  /** 고른 항목이 닿는 노드(adopt-plan touchedBy) — 그 노드와 아래가 "바뀌어도 되는 곳" */
  touched: readonly NodeId[]
  seconds?: number
  recorder?: TrajectoryRecorder | null
  tolerance?: number
  /** 사람이 정한 "같다고 볼" 최대 차(EQUIVALENT). 없으면 EQUIVALENT를 쓰지 않음 */
  equivalent?: number | null
  /** 채택 전이 지금 원래가 아니라 갈라질 때 원래이면 그렇다고 적음 */
  beforeIsFork?: boolean
}

export function compareAdoption(docs: { before: Project; after: Project; version: Project }, mode: AdoptMode, o: AdoptCompareOptions): AdoptComparison {
  const tol = o.tolerance ?? DEFAULT_TOLERANCE, eq = o.equivalent ?? null, seconds = o.seconds ?? 4
  const warnings: string[] = [], problems: string[] = []
  if (o.beforeIsFork) warnings.push('"채택 전"은 갈라질 때의 원래 작품이에요(지금 원래 작품을 아직 받지 못함) — 그새 원래에서 바꾼 것은 이 비교에 없음')
  const expected = new Set([...downstream(docs.after, o.touched), ...downstream(docs.before, o.touched)])
  const exp = (id: NodeId): 'change' | 'keep' => (expected.has(id) ? 'change' : 'keep')
  const label = (id: NodeId) => docs.after.composition.nodes[id]?.label ?? docs.version.composition.nodes[id]?.label ?? docs.before.composition.nodes[id]?.label ?? id
  const empty = (grid: string): AdoptComparison => ({ mode, grid, seconds: 0, rows: [], audio: [], state: [], unexpected: [], missing: [], idle: [], start: [], warnings, problems, tolerance: tol, equivalent: eq })

  if (mode === 'live-observed') {
    problems.push('외부 프로그램(TD·Blender·Max·Live)에서 실제로 관찰한 값의 채택 전후 비교는 이 앱 안에서 하지 않아요 — 원래 작품의 외부 원본에 쓰지 않고(외부 쓰기 안전장치 PK-18 전) 실기기에서만 잴 수 있음. 전부 미검증.')
    return empty('외부 관찰 — 미검증')
  }
  const spec: RunSpec | null = mode === 'recorded' ? recordedSpec(o.recorder, [docs.before, docs.after, docs.version], seconds)
    : mode === 'snapshot' ? (() => { const r = recordedSpec(o.recorder, [docs.before, docs.after, docs.version], seconds); return { t: [], dt: [], from: '시간을 흘리지 않음(순간)', ...(r?.start ? { start: r.start, startNote: r.startNote } : {}) } })()
    : (() => { const g = plainGrid(seconds); return { t: g.t, dt: g.dt, from: `같은 seed로 처음부터 ${seconds}초 · ${g.t.length}바퀴(1/30초)` } })()
  if (!spec) { problems.push('결과 화면 기록이 없어요(결과를 몇 초 돌린 뒤 다시) — 기록 없이 "기록으로"라고 하지 않음'); return empty('기록 없음') }
  if (mode === 'same-seed') {
    const anyExt = [docs.before, docs.after, docs.version].some((p) => p.composition.nodeOrder.some((id) => isExternalInput(p.composition.nodes[id])))
    if (anyExt) warnings.push('바깥 입력(Live·MIDI·센서)은 0으로 돌렸어요 — 실제 입력에서는 다를 수 있음("결과 화면 기록으로"는 받은 그대로)')
  }
  if (spec.startNote) warnings.push(spec.startNote)

  const runs = { before: runDoc(docs.before, spec), after: runDoc(docs.after, spec), version: runDoc(docs.version, spec) }
  const start = (['before', 'after', 'version'] as const).flatMap((d) => runs[d].restored.map((r) => ({ doc: d, ...r })))
  for (const s of start) if (s.result !== 'restored') warnings.push(`${s.doc === 'before' ? '채택 전' : s.doc === 'after' ? '채택 뒤' : '버전'} · ${label(s.nodeId)}: 출발 상태 ${s.result === 'partial' ? '일부만' : '못 넣음'} — ${s.why}`)

  // ── 순간 상태(모든 방식) ──
  const stateRows: AdoptStateRow[] = []
  const endOf = (r: DocRun) => new Map(r.end.map((s) => [s.nodeId, s]))
  const eb = endOf(runs.before), ea = endOf(runs.after), ev = endOf(runs.version)
  const stateCmp = (x?: StateRecord, y?: StateRecord): { grade: AdoptGrade; max: number | null; why: string } => {
    if (!x && !y) return { grade: 'UNVERIFIED', max: null, why: '두 쪽 다 상태 없음' }
    if (!x || !y) return { grade: 'DIVERGED', max: null, why: '한쪽에만 있음' }
    if (x.key !== y.key) return { grade: 'DIVERGED', max: null, why: `열쇠 다름(${x.key} ↔ ${y.key}) — 처음부터 다시 시작한 상태` }
    let m = 0, same = true
    for (let i = 0; i < x.data.length; i++) { const a = x.data[i]!, b = y.data[i] ?? []; if (a.length !== b.length) return { grade: 'DIVERGED', max: null, why: '상태 크기 다름' }; for (let j = 0; j < a.length; j++) { if (a[j] !== b[j]) same = false; m = Math.max(m, Math.abs(a[j]! - b[j]!)) } }
    const g = same ? 'EXACT' : m <= tol ? 'BOUNDED' : eq !== null && m <= eq ? 'EQUIVALENT' : 'DIVERGED'
    return { grade: g, max: m, why: x.hidden.length || y.hidden.length ? `숨은 상태 있음: ${[...x.hidden, ...y.hidden].join(' · ')}` : '' }
  }
  for (const id of new Set([...eb.keys(), ...ea.keys(), ...ev.keys()])) {
    const b = stateCmp(ea.get(id), eb.get(id)), v = stateCmp(ea.get(id), ev.get(id))
    stateRows.push({ nodeId: id, label: label(id), expected: exp(id), vsBefore: b.grade, vsVersion: v.grade, maxBefore: b.max, maxVersion: v.max, why: [mode === 'snapshot' ? '가져오는 순간(시간 안 흐름)' : `${spec.t.length}바퀴 뒤 끝 상태`, b.why && `전: ${b.why}`, v.why && `버전: ${v.why}`].filter(Boolean).join(' · ') })
  }
  if (mode === 'snapshot') {
    warnings.push('순간 상태만 — 출력·소리는 재지 않음(시간을 흘리지 않음). 앞으로 어떻게 움직이는지는 "같은 seed로"·"기록으로"에서')
    const unexpected = stateRows.filter((r) => r.expected === 'keep' && r.vsBefore === 'DIVERGED').map((r) => `${r.label} 상태`)
    return { ...empty(spec.from), state: stateRows, unexpected, start }
  }

  // ── 출력 ──
  const elapsed = elapsedOf(spec)
  const extReach = new Map<NodeId, Set<NodeId>>()
  const unknownFor = (nodeId: NodeId) => (k: number): string | null => {
    const u = spec.unknownExt?.(k); if (!u || !u.size) return null
    let up = extReach.get(nodeId)
    if (!up) { up = new Set([...upstreamSet(docs.before, nodeId), ...upstreamSet(docs.after, nodeId), ...upstreamSet(docs.version, nodeId)]); extReach.set(nodeId, up) }
    const hit = [...u].filter((id) => up.has(id))
    return hit.length ? `기록 끊김 — 그 바퀴에 바깥 입력(${hit.map(label).join(', ')}) 값이 없었음(0으로 계산됨 · 실제 장치 값은 모름)` : null
  }
  const metas = new Map<string, { nodeId: NodeId; what: string }>()
  for (const p of [docs.before, docs.after, docs.version]) for (const x of keysOf(p)) metas.set(x.key, { nodeId: x.nodeId, what: x.what })
  for (const r of Object.values(runs)) for (const id of r.fm) metas.set(`fm:${id}`, { nodeId: id, what: WHAT.fm })
  const rows: AdoptRow[] = [], idle: string[] = []
  const col = (r: DocRun, key: string) => r.series.get(key) ?? elapsed.map(() => null)
  for (const [key, m] of metas) {
    const before = col(runs.before, key), after = col(runs.after, key), version = col(runs.version, key)
    if ([before, after, version].every((s) => s.every((v) => v === null))) { idle.push(`${label(m.nodeId)} · ${m.what}`); continue }
    const unk = unknownFor(m.nodeId)
    const vsBefore = segments(elapsed, after, before, tol, eq, unk), vsVersion = segments(elapsed, after, version, tol, eq, unk)
    const wb = worstOf(vsBefore.map((s) => s.grade)), wv = worstOf(vsVersion.map((s) => s.grade)), expected = exp(m.nodeId)
    const firstDiv = (segs: AdoptSegment[]) => segs.find((s) => s.grade === 'DIVERGED')
    let verdict: AdoptVerdict, why: string
    if (expected === 'keep') {
      const d = firstDiv(vsBefore)
      if (d) { verdict = 'unexpected-change'; why = `고르지 않은 곳인데 ${d.from.toFixed(2)}초부터 채택 전과 달라짐(최대 차 ${d.maxAbs?.toExponential(2) ?? '?'})` }
      else if (wb === 'UNVERIFIED') { verdict = 'unverified'; why = '채택 전과 같아 보이지만 일부 구간을 모름' }
      else { verdict = 'kept'; why = '고르지 않은 곳 — 채택 전과 같음' }
    } else {
      const d = firstDiv(vsVersion)
      if (!d && wv !== 'UNVERIFIED') { verdict = 'like-version'; why = '버전처럼 됨' }
      else if (!d) { verdict = 'unverified'; why = '버전과 같아 보이지만 일부 구간을 모름' }
      else if (!firstDiv(vsBefore) && wb !== 'UNVERIFIED') { verdict = 'no-effect'; why = `바뀌기로 한 곳인데 채택 전과 같음 — 버전과는 ${d.from.toFixed(2)}초부터 다름(고르지 않은 다른 바뀜 때문)` }
      else { verdict = 'not-like-version'; why = `채택 뒤 바뀌었지만 버전과는 ${d.from.toFixed(2)}초부터 다름 — 고르지 않은 의존(값·노드·연결)이 있거나 원래에서 따로 바뀐 것` }
    }
    rows.push({ key, nodeId: m.nodeId, label: label(m.nodeId), what: m.what, expected, vsBefore, vsVersion, worstBefore: wb, worstVersion: wv, verdict, why, elapsed, before, after, version })
  }

  // ── 소리 ──
  const audio: AdoptAudioRow[] = []
  const pcmSec = Math.min(PCM_SECONDS, elapsed[elapsed.length - 1] ?? 0)
  const render = (r: DocRun, id: NodeId) => { const v = r.voices.get(id); if (!v) return null; const xs = r.xs.get(id) ?? []; return renderExprVoice(v.source, pcmSec, PCM_RATE, (tt) => valueAtElapsed(elapsed, xs, tt) ?? 0, v.level).pcm }
  for (const id of new Set([...runs.before.voices.keys(), ...runs.after.voices.keys(), ...runs.version.voices.keys()])) {
    const a = render(runs.after, id), b = render(runs.before, id), v = render(runs.version, id)
    const one = (x: Float32Array | null, y: Float32Array | null): AdoptSegment[] => !x || !y ? [{ from: 0, to: pcmSec, ticks: 0, grade: x || y ? 'DIVERGED' : 'UNVERIFIED', maxAbs: null, why: '한쪽에 이 소리가 없음' }] : audioSegs(x, y, PCM_RATE, tol)
    const vb = one(a, b), vv = one(a, v)
    audio.push({ voiceId: id, label: label(id), kind: 'expr', expected: exp(id), vsBefore: vb, vsVersion: vv, worstBefore: worstOf(vb.map((s) => s.grade)), worstVersion: worstOf(vv.map((s) => s.grade)), why: `식 소리 PCM ${PCM_RATE}Hz 앞 ${pcmSec.toFixed(2)}초 · 샘플마다(조절 입력은 바퀴 계단 — 실제 소리 장치는 부드럽게 따라감 · 처리기는 처음 상태에서)` })
  }
  for (const id of new Set([...runs.before.fm, ...runs.after.fm, ...runs.version.fm])) {
    const u: AdoptSegment[] = [{ from: 0, to: elapsed[elapsed.length - 1] ?? 0, ticks: 0, grade: 'UNVERIFIED', maxAbs: null, why: 'FM 소리는 Web Audio가 그림 — 앱 안에서 샘플로 다시 그리지 않음(변조 지수 줄을 보세요)' }]
    audio.push({ voiceId: id, label: label(id), kind: 'fm', expected: exp(id), vsBefore: u, vsVersion: u, worstBefore: 'UNVERIFIED', worstVersion: 'UNVERIFIED', why: u[0]!.why })
  }
  warnings.push('그림(픽셀)은 재지 않음 — 그림의 원천인 입자 자리·표면 꼭짓점·위상을 끝 상태로 잼')

  const unexpected = [
    ...rows.filter((r) => r.verdict === 'unexpected-change').map((r) => `${r.label} · ${r.what}`),
    ...audio.filter((r) => r.expected === 'keep' && r.worstBefore === 'DIVERGED').map((r) => `${r.label} · 소리`),
    ...stateRows.filter((r) => r.expected === 'keep' && r.vsBefore === 'DIVERGED').map((r) => `${r.label} 상태`),
  ]
  const missing = rows.filter((r) => r.verdict === 'not-like-version' || r.verdict === 'no-effect').map((r) => `${r.label} · ${r.what}: ${r.why}`)
  return { mode, grid: spec.from, seconds: elapsed[elapsed.length - 1] ?? 0, rows, audio, state: stateRows, unexpected, missing, idle, start, warnings: [...new Set(warnings)], problems, tolerance: tol, equivalent: eq }
}
