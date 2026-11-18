/**
 * TRACE-01(노션 6절 "결과에서 원인 구조 추적" · R4 PK-06) — 내장 Blender 장면의 **고른 물체 → 원인 사슬**을 만드는 계산(화면 없음).
 * 철학(PROJECT_VISION 4): "렌더 결과뿐 아니라 실제 노드·연결·외부 입력의 기여 관계까지 추적 … 불투명·추정은 원본과 구분".
 *
 * 근거 등급 — 줄마다 자동으로 붙는다(#111 ref-evidence의 grade와 같은 낱말):
 *  - structure(확정 · 구조): Blender 데이터·작품 잇기에서 **직접 읽은 연결**(모디파이어 차례, 그룹 입력, 노드에서 출력까지 길, 잇기 줄).
 *  - measured(측정): 실제로 평가하거나 **꺼 보고**(사이드카 trace ablate — 한 요청 안에서 끄고 재고 되돌림) 메시·값이 바뀌는지 잰 것. 바뀌지 않았으면 "변화 없음"도 측정.
 *  - estimated(추정): 이름·개수·같이 움직임만으로 짐작한 것. 원인이라고 하지 않고 "확인 못 함"이라고 적는다. 측정이 생기면 그 줄은 측정으로 바뀐다.
 * 기여(노션 "각 요소의 기여도와 근거"): 3D에서는 "이 원인을 껐을 때 결과가 얼마나 달라지나"(정점 이동 RMS ÷ 물체 대각선 · 면적 변화율 · 정점 수 변화)를 그대로 보인다.
 * 여러 원인의 몫(%)으로 나누지 않는다 — 노드는 서로 곱해지고 이어져 있어 더해지지 않는다(PK-14 causal-intervention과 같은 원칙). 순서는 구조 순서(점수 순위 아님).
 *
 * 범위(정직): 내장 Blender 장면 노드 하나 + 그 장면과 음악 사이 잇기(blend.links). 외부 네 앱을 가로지르는 사슬은 여기서 만들지 않는다.
 * 꺼 보기 후보 = 그 모디파이어의 맨 위 그룹의 입력·노드·연결(안쪽 그룹은 그룹 노드 하나로). 재질·렌더 색은 메시 변화로는 안 잡힌다(구조 줄로만).
 */
import type { Ablation, AblationResult, BlendScene, GnGroup, GnRef, Measure, ObjectTrace, TraceGrade } from './blend-sidecar.ts'
import { mapRange, type BlendLinks } from './blend-link.ts'

export const GRADE_LABEL: Record<TraceGrade, string> = { structure: '확정(구조)', measured: '측정', estimated: '추정' }
export const GRADE_HELP: Record<TraceGrade, string> = {
  structure: '구조에서 직접 읽은 연결이에요',
  measured: '실제로 평가하거나 꺼 보고 잰 값이에요',
  estimated: '이름·개수·같이 움직임으로 짐작한 것이에요 — 원인으로 확인하지 못했어요',
}
/** 변화가 있다고 보는 바닥값(ASSUMPTION — Claude 2026-11-18, 사용자 승인 아님): 정점 이동 RMS가 물체 대각선의 1e-5 이상, 또는 정점 수·있고 없음이 달라짐, 또는 대표 값이 1e-6 이상 달라짐 */
export const TRACE_FLOOR = { rmsRel: 1e-5, value: 1e-6 } as const

export type Medium = '음악' | '3D' | '소리' | '구조'
export interface CauseEffect { changed: boolean; summary: string; rmsRel?: number; areaRel?: number; vertsFrom?: number; vertsTo?: number }
export interface CauseRow {
  /** 꺼 보기 후보 id(input:… · node:… · link:…) 또는 구조 줄 id */
  id: string
  from: string
  to: string
  medium: Medium
  grade: TraceGrade
  why: string
  /** 꺼 볼 수 있는 원인인가(사이드카 ablate 후보) */
  ablatable?: boolean
  effect?: CauseEffect
}

const relChange = (a: number, b: number) => (Math.abs(a) < 1e-12 ? (Math.abs(b) < 1e-12 ? 0 : Infinity) : (b - a) / Math.abs(a))
const pct = (v: number) => (Number.isFinite(v) ? `${v >= 0 ? '+' : ''}${(v * 100).toFixed(Math.abs(v) < 0.1 ? 1 : 0)}%` : '없던 것이 생김')

/** 꺼 보기 결과 하나 → 그 물체에 대한 효과 요약(측정). 물체가 결과에 없으면 null */
export function effectOn(r: AblationResult, object: string, base: readonly Measure[]): CauseEffect | null {
  if (r.skipped || !r.effects) return null
  const e = r.effects.find((x) => x.object === object)
  const m = (list: readonly Measure[] | undefined, name: Measure['name']) => list?.find((x) => x.object === object && x.name === name)?.value
  const a0 = m(base, 'area'), a1 = m(r.measures, 'area')
  const areaRel = a0 !== undefined && a1 !== undefined ? relChange(a0, a1) : undefined
  if (!e) return { changed: false, summary: '이 물체에는 변화 없음' }
  if (e.gone) return { changed: true, summary: '이 물체의 메시가 사라짐', ...(areaRel !== undefined ? { areaRel } : {}) }
  if (e.appeared) return { changed: true, summary: '없던 메시가 생김' }
  const parts: string[] = []
  const vertsMoved = e.vertsFrom !== e.vertsTo
  if (vertsMoved) parts.push(`정점 ${e.vertsFrom} → ${e.vertsTo}`)
  if (e.rmsRel !== undefined && e.rmsRel >= TRACE_FLOOR.rmsRel) parts.push(`정점 이동 평균 ${e.rms}(물체 크기의 ${(e.rmsRel * 100).toFixed(e.rmsRel < 0.1 ? 2 : 0)}%)`)
  const areaMoved = areaRel !== undefined && Math.abs(areaRel) >= TRACE_FLOOR.value
  if (areaMoved) parts.push(`면적 ${pct(areaRel!)}`)
  const changed = vertsMoved || (e.rmsRel ?? 0) >= TRACE_FLOOR.rmsRel || areaMoved
  return { changed, summary: changed ? parts.join(' · ') : '변화 없음(지금 값에서)', ...(e.rmsRel !== undefined ? { rmsRel: e.rmsRel } : {}), ...(areaRel !== undefined ? { areaRel } : {}),
    ...(e.vertsFrom !== undefined ? { vertsFrom: e.vertsFrom } : {}), ...(e.vertsTo !== undefined ? { vertsTo: e.vertsTo } : {}) }
}

/** 그룹 출력에서 거꾸로 따라가 닿는 노드 이름(구조상 길이 있는 것) */
export function upstreamOfOutput(g: GnGroup): Set<string> {
  const seen = new Set<string>(), queue = g.nodes.filter((n) => n.type === 'NodeGroupOutput').map((n) => n.name)
  while (queue.length) { const to = queue.pop()!; for (const l of g.links) if (l.to.node === to && !seen.has(l.from.node)) { seen.add(l.from.node); queue.push(l.from.node) } }
  return seen
}
const PASSIVE = new Set(['NodeGroupInput', 'NodeGroupOutput', 'NodeFrame', 'NodeReroute'])
const linkId = (l: GnGroup['links'][number]) => `link:${l.from.node}[${l.from.index}]>${l.to.node}[${l.to.index}]`

/** 이름만 비슷한 물체(같은 뿌리 이름 + .001 꼴, 또는 앞 5자 이상이 같음) — 구조 관계가 이미 있으면 내지 않음 */
export function similarNames(object: string, all: readonly string[], known: ReadonlySet<string>): string[] {
  const stem = (s: string) => s.replace(/\.\d{3}$/, '')
  const out: string[] = []
  for (const o of all) {
    if (o === object || known.has(o)) continue
    const a = stem(object), b = stem(o)
    let k = 0; while (k < a.length && k < b.length && a[k] === b[k]) k++
    if (a === b || k >= 5) out.push(o)
  }
  return out
}

export interface ChainInput {
  object: string
  scene: BlendScene
  /** 사이드카 trace object 답(없으면 장면 읽기만으로 — 줄이 적어짐) */
  trace?: ObjectTrace | null
  links?: BlendLinks | null
  /** 트랙 이름 찾기(없으면 id 그대로) */
  trackName?: (id: string) => string
  /** 꺼 보기 결과(같은 물체의 모디파이어 것만 쓰임) */
  ablation?: Ablation | null
}
export interface Chain { object: string; ref: GnRef | null; rows: CauseRow[]; counts: Record<TraceGrade, number>; notes: string[] }

/** 고른 물체의 원인 사슬: 음악 → (잇기) → GN 입력 → 노드·연결 → 모디파이어 → 물체 → (대표 값 잇기) → 소리, 그리고 물체 구조 줄. 등급은 줄마다 자동 */
export function causeChain(i: ChainInput): Chain {
  const rows: CauseRow[] = [], notes: string[] = []
  const obj = i.scene.objects.find((o) => o.name === i.object)
  const tn = i.trackName ?? ((id: string) => id)
  let ref: GnRef | null = null
  const known = new Set<string>()
  // 1) 물체 구조(사이드카가 읽은 것 — 등급은 사이드카가 붙임)
  for (const r of i.trace?.rows ?? []) {
    if (r.kind === 'modifier-ref' || r.kind === 'parent' || r.kind === 'instance-source' || r.kind === 'instanced-by') known.add(r.name)
    for (const o of r.objects ?? []) known.add(o)
    for (const o of r.sharedWith ?? []) known.add(o)
    const to = r.kind === 'instanced-by' ? r.name : i.object, from = r.kind === 'instanced-by' ? i.object : r.name
    rows.push({ id: `obj:${r.kind}:${r.name}:${r.index ?? ''}`, from, to, medium: '구조', grade: r.grade, why: r.why })
  }
  if (!i.trace && obj) for (const [k, m] of obj.modifiers.entries()) rows.push({ id: `obj:modifier:${m.name}:${k}`, from: m.name, to: i.object, medium: '구조', grade: 'structure', why: `모디파이어 ${k + 1}번째` })
  // 추정: 모양을 찍어 냈는데(측정) 평가가 원본을 알려 주지 않을 때 — 가리키는 물체가 있으면 "그 물체일 가능성"
  const geo = i.trace?.rows.find((r) => r.kind === 'instance-geometry')
  if (geo) {
    const refs = (i.trace?.rows ?? []).filter((r) => r.kind === 'modifier-ref' && r.idType === 'Object')
    for (const r of refs) rows.push({ id: `guess:instance:${r.name}`, from: r.name, to: i.object, medium: '구조', grade: 'estimated',
      why: refs.length === 1 ? `찍힌 모양 ${geo.count}개는 ${r.name}의 모양일 가능성이 커요(가리키는 물체가 이것 하나) — 평가로는 확인되지 않음` : `찍힌 모양 ${geo.count}개가 ${r.name}의 것일 수 있어요(가리키는 물체 ${refs.length}개 중 하나) — 어느 것인지 확인되지 않음` })
  }
  // 2) GN: 그 물체의 첫 Geometry Nodes 모디파이어(꺼 보기 결과가 있으면 그 모디파이어)
  const mod = obj?.modifiers.find((m) => m.group && (!i.ablation || (i.ablation.ref.object === i.object && i.ablation.ref.modifier === m.name)))
  const group = mod?.group ? i.scene.groups.find((g) => g.name === mod.group) : undefined
  const ab = i.ablation && i.ablation.ref.object === i.object ? i.ablation : null
  const res = new Map((ab?.results ?? []).map((r) => [r.id, r]))
  const graded = (id: string, structureWhy: string, onPath: boolean): Pick<CauseRow, 'grade' | 'why' | 'effect'> => {
    const r = res.get(id)
    const e = r && ab ? effectOn(r, i.object, ab.base.measures) : null
    if (r?.skipped) return { grade: 'structure', why: `${structureWhy} · 꺼 보기 건너뜀(${r.skipped})` }
    if (e) return { grade: 'measured', why: `${structureWhy} · 꺼 보니 ${e.summary}`, effect: e }
    return { grade: onPath ? 'structure' : 'estimated', why: onPath ? structureWhy : `${structureWhy} — 출력까지 가는 길이 구조에 없어요(원인으로 확인 못 함)` }
  }
  if (mod && group) {
    ref = { object: i.object, modifier: mod.name, group: group.name }
    const up = upstreamOfOutput(group)
    const giNames = new Set(group.nodes.filter((n) => n.type === 'NodeGroupInput').map((n) => n.name))
    for (const f of group.interface) {
      if (f.dir !== 'in' || f.type === 'NodeSocketGeometry') continue
      const used = group.links.some((l) => giNames.has(l.from.node) && l.from.socket === f.name && (up.has(l.to.node) || group.nodes.find((n) => n.name === l.to.node)?.type === 'NodeGroupOutput'))
      rows.push({ id: `input:${f.name}`, from: `입력 ${f.name}`, to: `${i.object} · ${group.name}`, medium: '3D', ablatable: true,
        ...graded(`input:${f.name}`, used ? `그룹 입력 → 출력까지 길이 있음(지금 값 ${typeof f.value === 'number' ? f.value : '…'})` : '그룹 입력', used) })
    }
    for (const n of group.nodes) {
      if (PASSIVE.has(n.type)) continue
      const on = up.has(n.name)
      rows.push({ id: `node:${n.name}`, from: `노드 ${n.label || n.name}`, to: `${i.object} · ${group.name}`, medium: '3D', ablatable: true,
        ...graded(`node:${n.name}`, on ? `출력까지 이어진 노드(${n.type.replace(/^(GeometryNode|ShaderNode|FunctionNode)/, '')})${n.group ? ` — 안쪽 그룹 ${n.group}` : ''}` : `노드(${n.type.replace(/^(GeometryNode|ShaderNode|FunctionNode)/, '')})`, on) })
    }
    for (const l of group.links) {
      const on = up.has(l.to.node) || group.nodes.find((n) => n.name === l.to.node)?.type === 'NodeGroupOutput'
      rows.push({ id: linkId(l), from: `연결 ${l.from.node}.${l.from.socket}`, to: `${l.to.node}.${l.to.socket}`, medium: '3D', ablatable: true, ...graded(linkId(l), on ? '출력 쪽으로 가는 연결' : '연결', !!on) })
    }
    if (ab?.truncated) notes.push('꺼 보기 후보가 많아 일부만 쟀어요(나머지는 구조 등급 그대로)')
    if (ab && !ab.restored) notes.push('주의: 꺼 보기 뒤 장면이 처음과 달라요 — 사본을 다시 열어 맞춰요')
  } else if (obj && !obj.modifiers.some((m) => m.group)) notes.push('이 물체에는 Geometry Nodes가 없어요 — 구조 줄(모디파이어·재질·부모)만 보여요')
  // 3) 음악과 잇기(작품에 저장된 줄 — 구조)
  for (const a of i.links?.inputs ?? []) {
    if (a.ref.object !== i.object) continue
    const src = a.source.kind === 'value' ? a.source.label : `트랙 ${tn(a.source.trackId)}의 박${a.source.kind === 'step-envelope' && a.source.material && a.source.material !== 'envelope' ? `(${a.source.material})` : ''}`
    rows.push({ id: `link-in:${a.id}`, from: src, to: `입력 ${a.input}`, medium: '음악', grade: 'structure', why: `작품의 잇기 줄: ${a.map.inMin}~${a.map.inMax} → ${a.map.outMin}~${a.map.outMax}` })
  }
  for (const o of i.links?.outputs ?? []) {
    if (o.object !== i.object) continue
    rows.push({ id: `link-out:${o.id}`, from: `${i.object}의 ${o.measure}`, to: `트랙 ${tn(o.target.trackId)} · ${o.target.param}`, medium: '소리', grade: 'structure', why: `작품의 잇기 줄: ${o.map.inMin}~${o.map.inMax} → ${o.map.outMin}~${o.map.outMax}` })
  }
  // 4) 추정: 이름만 비슷한 물체
  for (const o of similarNames(i.object, i.scene.objects.map((x) => x.name), known)) rows.push({ id: `guess:name:${o}`, from: o, to: i.object, medium: '구조', grade: 'estimated', why: '이름이 비슷할 뿐이에요 — 구조에서 관계를 찾지 못했어요' })
  const counts: Record<TraceGrade, number> = { structure: 0, measured: 0, estimated: 0 }
  for (const r of rows) counts[r.grade]++
  return { object: i.object, ref, rows, counts, notes }
}

/** 같이 움직임(관찰) — 입력을 여러 값으로 움직였을 때 다른 물체의 값이 따라 움직였는가. 구조 관계가 없으면 **추정**으로만(원인이라고 하지 않음) */
export function coMoving(samples: readonly { input: number; measures: readonly Measure[] }[], driven: string, structurallyRelated: ReadonlySet<string>): CauseRow[] {
  const series = new Map<string, number[]>()
  for (const s of samples) for (const m of s.measures) { const k = `${m.object}\u0000${m.name}`; (series.get(k) ?? series.set(k, []).get(k)!).push(m.value) }
  const xs = samples.map((s) => s.input), out: CauseRow[] = []
  const corr = (a: number[], b: number[]) => {
    const n = Math.min(a.length, b.length); if (n < 3) return 0
    const ma = a.reduce((p, c) => p + c, 0) / n, mb = b.reduce((p, c) => p + c, 0) / n
    let sab = 0, saa = 0, sbb = 0; for (let k = 0; k < n; k++) { sab += (a[k]! - ma) * (b[k]! - mb); saa += (a[k]! - ma) ** 2; sbb += (b[k]! - mb) ** 2 }
    return saa > 0 && sbb > 0 ? sab / Math.sqrt(saa * sbb) : 0
  }
  const seen = new Set<string>()
  for (const [k, ys] of series) {
    const [object, name] = k.split('\u0000') as [string, string]
    if (object === driven || seen.has(object) || ys.length !== xs.length) continue
    const c = corr(xs, ys); if (Math.abs(c) < 0.9) continue
    seen.add(object)
    out.push(structurallyRelated.has(object)
      ? { id: `co:${object}`, from: driven, to: object, medium: '3D', grade: 'measured', why: `입력을 움직이니 ${object}의 ${name}도 같이 움직였어요(상관 ${c.toFixed(2)}) · 구조 관계 있음` }
      : { id: `co:${object}`, from: driven, to: object, medium: '3D', grade: 'estimated', why: `입력을 움직일 때 ${object}의 ${name}도 같이 움직였어요(상관 ${c.toFixed(2)}) — 구조에서 관계를 찾지 못해 원인이라고 할 수 없어요` })
  }
  return out
}

// ------------------------------------------------------------------ 원인 하나를 잠시 끄고 모든 매체 비교
export interface PcmDiff { rmsBase: number; rmsOff: number; rmsDiff: number; changed: boolean }
/** 두 렌더(같은 길이)의 차이 — 차이 신호의 RMS */
export function pcmDiff(a: Float32Array, b: Float32Array): PcmDiff {
  const n = Math.min(a.length, b.length); let sa = 0, sb = 0, sd = 0
  for (let k = 0; k < n; k++) { const x = a[k]!, y = b[k]!; sa += x * x; sb += y * y; sd += (x - y) * (x - y) }
  const r = (s: number) => (n ? Math.sqrt(s / n) : 0)
  return { rmsBase: r(sa), rmsOff: r(sb), rmsDiff: r(sd), changed: r(sd) > 1e-7 }
}
export interface ParamDiff { linkId: string; trackId: string; moduleId: string; param: string; measure: Measure['name']; object: string; valueFrom: number; valueTo: number; paramFrom: number; paramTo: number }
/** 대표 값이 바뀌면 잇기 범위를 지나 음악 값이 얼마가 되는가(잇기 실행기와 같은 mapRange) */
export function paramDiffs(links: BlendLinks | null | undefined, base: readonly Measure[], off: readonly Measure[]): ParamDiff[] {
  const out: ParamDiff[] = []
  for (const o of links?.outputs ?? []) {
    const f = (l: readonly Measure[]) => l.find((m) => m.object === o.object && m.name === o.measure)?.value
    const a = f(base), b = f(off); if (a === undefined) continue
    const to = b ?? 0 // 메시가 사라지면 값도 0(면적·높이·정점 수)
    out.push({ linkId: o.id, trackId: o.target.trackId, moduleId: o.target.moduleId, param: o.target.param, measure: o.measure, object: o.object, valueFrom: a, valueTo: to, paramFrom: mapRange(a, o.map), paramTo: mapRange(to, o.map) })
  }
  return out
}
export interface CrossMedia {
  cause: { id: string; label: string }
  /** 3D: 대표 값마다 앞·뒤 */
  three: { object: string; measure: Measure['name']; from: number; to: number | null }[]
  meshChanged: boolean
  /** 그림(뷰포트): 화면 격자 중 달라진 칸 비율(0..1) — 화면 쪽이 채움 */
  picture: { changedShare: number; cells: number } | null
  /** 소리: 잇기를 지난 음악 값과 그 값으로 그린 PCM 차이 — 잇기가 없으면 빈 목록 */
  params: ParamDiff[]
  sound: (PcmDiff & { seconds: number; sampleRate: number }) | null
  notes: string[]
}
export function crossMedia(r: AblationResult, base: readonly Measure[], links: BlendLinks | null | undefined): CrossMedia {
  const notes: string[] = []
  const three = base.map((m) => ({ object: m.object, measure: m.name, from: m.value, to: r.measures?.find((x) => x.object === m.object && x.name === m.name)?.value ?? null }))
  const params = paramDiffs(links, base, r.measures ?? [])
  if (!(links?.outputs.length)) notes.push('이 장면에서 소리로 가는 잇기가 없어요 — 소리 차이는 없음(구조상 길이 없음)')
  return { cause: { id: r.id, label: r.label }, three, meshChanged: !!r.changed, picture: null, params, sound: null, notes }
}

// ------------------------------------------------------------------ 저장(작품에 남기는 추적 기록 — model/blend.ts BlendTraceRecord와 같은 모양)
export interface TraceRecordRow { id: string; from: string; to: string; medium: string; grade: TraceGrade; why: string }
export interface TraceRecord { id: string; object: string; rows: TraceRecordRow[]; counts: Record<TraceGrade, number>; note?: string }
export const TRACE_RECORD_ROWS = 96
export function toRecord(id: string, c: Chain, note?: string): TraceRecord {
  return { id, object: c.object, rows: c.rows.slice(0, TRACE_RECORD_ROWS).map((r) => ({ id: r.id, from: r.from, to: r.to, medium: r.medium, grade: r.grade, why: r.why.slice(0, 300) })), counts: { ...c.counts }, ...(note ? { note: note.slice(0, 300) } : {}) }
}
