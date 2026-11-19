/**
 * PRINCIPLE-MAP-01 (2026-11-18) — 세 종류의 프로젝트(르네트 작품 · Max `.maxpat` · Blender Geometry Nodes 그룹)에서
 * **같은 낱말로** ① 노드마다 역할(입력·처리·출력·상태·시간) ② 출력마다 "어느 입력에서 · 어떤 상태·시간을 거쳐" 오는가
 * ③ 되먹임 고리 · 제한 규칙 · 시간 처리 묶음 ④ 바깥에 기대는 것과 독립 실행 가능 여부를 구조에서 읽는다(읽기만 — 아무것도 바꾸지 않음).
 *
 * 역할의 뜻(이 파일의 정의 — ASSUMPTION, 사람이 고칠 수 있게 근거 글을 같이 냄):
 *  - input : 값이 바깥(사람·장치·다른 프로그램·파일·그룹 입력)에서 **들어오는** 자리
 *  - output: 값이 바깥(화면·소리 장치·다른 프로그램·그룹 출력)으로 **나가는** 자리
 *  - time  : 입력이 그대로여도 시간이 흐르면 출력이 달라지는 것(시계·박·프레임·발진기) + 값을 늦추는 것(지연)
 *  - state : 지난 입력을 기억해 지금 출력에 쓰는 것(셈·쌓기·필터·표·시뮬레이션)
 *  - process: 위가 아닌 계산(같은 입력이면 같은 출력)
 *  - unknown: 우리가 뜻을 모르는 것(닫힌 외부 객체·모르는 종류·자유 코드) — 지어내지 않고 '모름'
 * 한 노드가 둘 이상일 수 있다(roles[0] = 대표 역할). 근거 등급은 앱 공통(파일에 적힘 / 우리가 짜 맞춤 / 모름).
 * 재사용: maxpat-analyze(의존·상태·고리) · model/expr(식 구문) · blend-sidecar 계약(읽은 GN 그룹). 새 엔진·새 저장소 없음.
 */
import type { GraphNode, Project } from '../model/types.ts'
import { exprParsed, pictureParsed, type Expr } from '../model/expr.ts'
import type { MaxpatAnalysis } from './maxpat-analyze.ts'
import { MAX_UI_VALUE } from './maxpat-analyze.ts'
import type { MaxBox, MaxPatcher } from './maxpat-source.ts'
import type { BlendScene, GnGroup } from './blend-sidecar.ts'

export type Role = 'input' | 'process' | 'output' | 'state' | 'time' | 'unknown'
export type MapGrade = 'SOURCE_VERIFIED' | 'RECONSTRUCTED' | 'UNAVAILABLE'
export const ROLE_TEXT: Record<Role, string> = { input: '입력', process: '처리', output: '출력', state: '상태(기억)', time: '시간', unknown: '모름' }
export const MAP_GRADE_TEXT: Record<MapGrade, string> = { SOURCE_VERIFIED: '파일에 적힘', RECONSTRUCTED: '우리가 짜 맞춤', UNAVAILABLE: '모름' }

export interface RoleNode { id: string; cls: string; label: string; roles: Role[]; grade: MapGrade; why: string; /** 제한 규칙(값을 범위 안에 가둠) */ limit?: boolean }
export interface RoleEdge { from: string; to: string; /** 선 없이 이름으로 이어짐(Max send/receive) */ byName?: boolean }
export interface Relation { output: string; inputs: string[]; state: string[]; time: string[]; unknown: string[] }
export interface MapLoop { nodes: string[]; delayed: boolean }
export type NeedKind = 'program' | 'device' | 'network' | 'file' | 'sample' | 'image' | 'library' | 'font' | 'subpatch' | 'abstraction' | 'external-object' | 'script' | 'code' | 'unknown-object'
/** status: inside = 프로젝트 안에 들어 있음 · provided = 같이 받음 · missing = 없음 · unknown = 있는지/뜻을 모름 · runtime = 실행할 때 바깥 것이 켜져 있어야 함 */
export interface Need { kind: NeedKind; name: string; at: string; status: 'inside' | 'provided' | 'missing' | 'unknown' | 'runtime'; grade: MapGrade; detail: string }
export interface Independence { verdict: 'standalone' | 'not-standalone' | 'unknown'; needs: Need[]; says: string }
export interface PrincipleMap {
  kind: 'renat' | 'maxpat' | 'gn'
  name: string
  nodes: RoleNode[]
  edges: RoleEdge[]
  relations: Relation[]
  loops: MapLoop[]
  independence: Independence
}

const node = (id: string, cls: string, label: string, roles: Role[], grade: MapGrade, why: string, limit = false): RoleNode => ({ id, cls, label, roles, grade, why, ...(limit ? { limit: true } : {}) })

/** 강연결 성분(Tarjan) — 크기 2 이상이거나 자기 고리인 것만 */
export function cycles(ids: readonly string[], edges: readonly RoleEdge[]): string[][] {
  const next = new Map<string, string[]>(); for (const id of ids) next.set(id, [])
  for (const e of edges) next.get(e.from)?.push(e.to)
  let n = 0; const idx = new Map<string, number>(), low = new Map<string, number>(), on = new Set<string>(), st: string[] = [], out: string[][] = []
  const visit = (v: string) => {
    idx.set(v, n); low.set(v, n); n++; st.push(v); on.add(v)
    for (const w of next.get(v) ?? []) {
      if (!idx.has(w)) { if (!next.has(w)) continue; visit(w); low.set(v, Math.min(low.get(v)!, low.get(w)!)) } else if (on.has(w)) low.set(v, Math.min(low.get(v)!, idx.get(w)!))
    }
    if (low.get(v) === idx.get(v)) {
      const c: string[] = []; for (;;) { const w = st.pop()!; on.delete(w); c.push(w); if (w === v) break }
      if (c.length > 1 || (next.get(v) ?? []).includes(v)) out.push(ids.filter((id) => c.includes(id)))
    }
  }
  for (const id of ids) if (!idx.has(id)) visit(id)
  return out
}

/** 출력마다: 거슬러 올라가 닿는 입력 · 지나는 상태·시간·모름 */
function relate(nodes: readonly RoleNode[], edges: readonly RoleEdge[]): Relation[] {
  const by = new Map(nodes.map((n) => [n.id, n])), back = new Map<string, string[]>()
  for (const e of edges) { const a = back.get(e.to) ?? []; a.push(e.from); back.set(e.to, a) }
  return nodes.filter((n) => n.roles[0] === 'output').map((o) => {
    const seen = new Set<string>([o.id]), q = [o.id]
    while (q.length) for (const p of back.get(q.pop()!) ?? []) if (!seen.has(p) && by.has(p)) { seen.add(p); q.push(p) }
    const pick = (r: Role) => nodes.filter((n) => n.id !== o.id && seen.has(n.id) && n.roles.includes(r)).map((n) => n.id)
    return { output: o.id, inputs: pick('input'), state: pick('state'), time: pick('time'), unknown: pick('unknown') }
  })
}

function verdict(needs: Need[]): Independence {
  const missing = needs.filter((n) => n.status === 'missing'), runtime = needs.filter((n) => n.status === 'runtime'), unknown = needs.filter((n) => n.status === 'unknown')
  if (missing.length || runtime.length) return { verdict: 'not-standalone', needs, says: `독립 실행 불가 — ${[...missing.map((n) => `없음: ${n.name}`), ...runtime.map((n) => `바깥 것이 켜져 있어야 함: ${n.name}`)].join(' · ')}${unknown.length ? ` · 모름 ${unknown.length}` : ''}` }
  if (unknown.length) return { verdict: 'unknown', needs, says: `모름 — 뜻이나 있는지를 확인 못 한 것 ${unknown.length}: ${unknown.map((n) => n.name).join(', ')}` }
  return { verdict: 'standalone', needs, says: needs.length ? `독립 실행 가능 — 기대는 것 ${needs.length}개가 모두 안에 있거나 같이 받음` : '독립 실행 가능 — 바깥에 기대는 것이 없음' }
}

// ───────────────────────── 르네트 작품 ─────────────────────────
function walk(e: Expr, f: (e: Expr) => void) {
  f(e)
  if (e.k === 'un') walk(e.a, f)
  else if (e.k === 'bin') { walk(e.a, f); walk(e.b, f) } else if (e.k === 'if') { walk(e.c, f); walk(e.a, f); walk(e.b, f) } else if (e.k === 'call') e.args.forEach((a) => walk(a, f))
  else if (e.k === 'delay') { walk(e.a, f); walk(e.s, f) } else if (e.k === 'loop') { if (e.init) walk(e.init, f); walk(e.body, f) }
}
const LIMIT_FN = new Set(['clamp', 'min', 'max', 'tanh'])
/** 식 한 줄이 시간·상태·제한을 쓰는가(구문에서 — 추측 아님) */
export function exprTraits(source: string, picture = false): { ok: boolean; time: boolean; delay: boolean; state: boolean; limit: boolean } {
  const p = picture ? pictureParsed(source) : exprParsed(source)
  if (!p.ok) return { ok: false, time: false, delay: false, state: false, limit: false }
  let delay = false, limit = false
  const each = (e: Expr) => { if (e.k === 'delay') delay = true; if (e.k === 'call' && LIMIT_FN.has(e.fn)) limit = true }
  walk(p.ast, each); for (const s of p.sets) walk(s.e, each)
  return { ok: true, time: p.usesTime, delay, state: p.usesState || p.names.length > 0, limit }
}

const PROGRAM_NAME: Record<string, string> = { td: 'TouchDesigner', 'td-par': 'TouchDesigner', blender: 'Blender', ableton: 'Ableton Live', max: 'Max', midi: 'MIDI 장치', mic: '마이크' }
function renatNode(n: GraphNode): RoleNode {
  const ef = new Set(n.effects ?? []), roles: Role[] = []; const why: string[] = []; let grade: MapGrade = 'SOURCE_VERIFIED', limit = false, delays = n.kind === 'delay'
  const add = (r: Role, w: string) => { if (!roles.includes(r)) roles.push(r); why.push(w) }
  if (n.blend) return node(n.id, n.kind, n.label, ['process'], 'SOURCE_VERIFIED', '내장 Blender 장면 — 앱 안의 실행기가 계산(안쪽 구조는 Geometry Nodes 탭)')
  if (n.kind === 'output') add('output', '결과(화면·소리)로 내보냄')
  if (ef.has('external-write')) add('output', `바깥 프로그램을 바꿈${n.external ? `(${PROGRAM_NAME[n.external.program] ?? n.external.program})` : ''}`)
  if (ef.has('external-read')) add('input', `바깥에서 읽음${n.external ? `(${PROGRAM_NAME[n.external.program] ?? n.external.program})` : ''}`)
  else if (n.kind === 'source' && (n.material || !n.ports.some((q) => q.direction === 'in'))) add('input', n.material ? `담아 둔 재료(${n.material.kind})를 내는 자리` : '값이 시작되는 자리(들어오는 입력이 없는 원천)')
  if (n.kind === 'delay') add('time', `값을 늦춤(${n.delay ? `${n.delay.amount} ${n.delay.unit}` : '지연'})`)
  if (n.code) {
    const t = exprTraits(n.code.source, n.kind === 'visual')
    if (!t.ok) { add('unknown', '식을 읽을 수 없음'); grade = 'UNAVAILABLE' } else {
      if (t.delay) { add('time', '식이 delay(…)로 값을 늦춤'); delays = true }
      if (t.time) add('time', '식이 t(결과 시계)를 씀')
      if (t.state) add('state', '식이 지난 값(prev·px·이름 붙인 상태)을 씀')
      limit = t.limit
    }
  } else if (n.js) { add('unknown', '자유 코드 — 안의 뜻(시간·기억)은 읽지 않음'); grade = 'UNAVAILABLE' } else {
    if (n.material && (n.material.kind === 'motion' || n.material.kind === 'recording' || n.material.kind === 'notes')) add('time', '담은 재료를 결과 시계에 맞춰 냄')
    if (ef.has('reads-time')) add('time', '시각에 따라 달라짐(선언)')
    if (ef.has('stateful') || n.state?.length) add('state', n.state?.length ? `상태 슬롯 ${n.state.map((s) => s.label).join(', ')}` : '상태를 씀(선언)')
    if (ef.has('random')) add('state', '시드 없는 난수(선언)')
    if (!n.effects && n.kind !== 'output' && n.kind !== 'delay' && n.kind !== 'source') { grade = 'RECONSTRUCTED'; why.push('effect 선언 없음 — 종류로만 봄(시간·기억은 모를 수 있음)') }
  }
  if (!roles.length) add('process', '같은 입력이면 같은 출력')
  // 대표 역할: 모름 > 출력 > 입력 > (지연 = 시간) > 상태 > 시간 > 처리
  const order: Role[] = ['unknown', 'output', 'input', ...(delays ? ['time', 'state'] as Role[] : ['state', 'time'] as Role[]), 'process']
  roles.sort((a, b) => order.indexOf(a) - order.indexOf(b))
  return node(n.id, n.kind, n.label, roles, grade, why.join(' · '), limit)
}

/** have: 작품 폴더에 실제로 있는 사본 이름(모르면 생략 → 내장 장면 사본은 '모름') */
export function mapOfProject(p: Project, have?: ReadonlySet<string>): PrincipleMap {
  const c = p.composition, nodes = c.nodeOrder.map((id) => c.nodes[id]).filter((n): n is GraphNode => !!n).map(renatNode)
  const edges = c.edgeOrder.map((id) => c.edges[id]).filter((e) => !!e && !!c.nodes[e.source.nodeId] && !!c.nodes[e.target.nodeId]).map((e) => ({ from: e!.source.nodeId, to: e!.target.nodeId }))
  const ids = nodes.map((n) => n.id), delayIds = new Set(nodes.filter((n) => n.roles.includes('time') && (c.nodes[n.id]!.kind === 'delay' || /delay\(/.test(c.nodes[n.id]!.code?.source ?? ''))).map((n) => n.id))
  const loops = cycles(ids, edges).map((l) => ({ nodes: l, delayed: l.some((id) => delayIds.has(id)) }))
  const needs: Need[] = []
  for (const id of c.nodeOrder) {
    const n = c.nodes[id]; if (!n) continue
    if (n.external) { const dev = n.external.program === 'midi' || n.external.program === 'mic'; needs.push({ kind: dev ? 'device' : 'program', name: PROGRAM_NAME[n.external.program] ?? n.external.program, at: id, status: 'runtime', grade: 'SOURCE_VERIFIED', detail: `${n.label} — ${n.external.path} ${'chan' in n.external ? n.external.chan : n.external.par}`.trim() }) }
    else if ((n.effects ?? []).some((e) => e === 'external-read' || e === 'external-write') && !(n.tags ?? []).includes('trajectory-input')) needs.push({ kind: 'program', name: n.label, at: id, status: 'runtime', grade: 'SOURCE_VERIFIED', detail: '바깥을 읽거나 바꾼다고 선언함(어느 프로그램인지는 적혀 있지 않음)' })
    if (n.blend) { const copy = n.blend.asset.copy, st = have ? (have.has(copy) ? 'inside' : 'missing') : 'unknown'; needs.push({ kind: 'file', name: copy, at: id, status: st, grade: st === 'unknown' ? 'UNAVAILABLE' : 'SOURCE_VERIFIED', detail: `내장 Blender 장면 사본(원본 ${n.blend.asset.source.name})` }) }
    if (n.js) needs.push({ kind: 'code', name: 'JS 상자', at: id, status: 'inside', grade: 'SOURCE_VERIFIED', detail: '자유 코드 글은 작품 안에 있음(격리 상자에서만 — 사람이 본 뒤 실행)' })
    if (n.material) needs.push({ kind: 'sample', name: n.material.kind, at: id, status: 'inside', grade: 'SOURCE_VERIFIED', detail: '담은 재료(숫자)는 작품 안에 있음' })
  }
  return { kind: 'renat', name: p.name, nodes, edges, relations: relate(nodes, edges), loops, independence: verdict(needs) }
}

// ───────────────────────── Max ─────────────────────────
const set = (s: string) => new Set(s.split(' '))
const MAX_INPUT = set('inlet in in~ receive receive~ adc~ ezadc~ midiin notein ctlin bendin pgmin touchin key keyup mousestate hi serial udpreceive loadbang loadmess thispoly~ live.thisdevice')
const MAX_OUTPUT = set('outlet out out~ dac~ ezdac~ print midiout noteout ctlout bendout pgmout udpsend meter~ scope~ number~ spectroscope~ jit.window jit.pwindow live.gain~ gain~')
const MAX_TIME = set('metro qmetro delay pipe line line~ curve~ phasor~ cycle~ saw~ rect~ tri~ tapin~ tapout~ delay~ timer clocker cpuclock transport tempo speedlim qlim deferlow defer date train~ techno~ groove~ play~ sfplay~ seq mtr')
const MAX_STATE = set('counter accum value pv int float coll table buffer~ pattr pattrstorage autopattr zl change togedge onepole~ lores~ reson~ biquad~ svf~ slide~ rampsmooth~ comb~ allpass~ sah~ count~ noise~ pink~ drunk random urn peakamp~ average~ delta~ change~ edge~ past record~ sfrecord~ poly~ gen~ bucket histo funbuff itable dict')
const MAX_LIMIT = set('clip clip~ tanh~ maximum minimum split thresh~ scale~')
const MAX_NET = set('udpsend udpreceive serial')
const MAX_DEVICE_IN = set('adc~ ezadc~ midiin notein ctlin bendin pgmin touchin hi')
const MAX_QUIET = set('comment panel fpic')
/** maxpat-analyze의 KNOWN과 같은 뜻으로 "아는 물체"인가 — 그쪽이 unknown-class/external로 적은 것만 모름 */
function maxRole(b: MaxBox, unknownAt: ReadonlySet<string>, hasIn: boolean, hasOut: boolean): RoleNode | null {
  if (MAX_QUIET.has(b.cls)) return null
  const label = b.text ?? b.maxclass, c = b.cls
  if (unknownAt.has(b.path)) return node(b.path, c, label, ['unknown'], 'UNAVAILABLE', '우리가 모르는 물체(닫힌 외부 객체일 수 있음) — 뜻을 지어내지 않음')
  if (MAX_INPUT.has(c)) return node(b.path, c, label, ['input'], 'SOURCE_VERIFIED', '값·사건이 바깥에서 들어오는 물체')
  if (MAX_OUTPUT.has(c)) return node(b.path, c, label, ['output'], 'SOURCE_VERIFIED', '값·소리를 바깥으로 내보내는 물체')
  if (MAX_UI_VALUE.has(c) || c === 'message' || c === 'button' || c === 'textbutton') {
    if (!hasIn) return node(b.path, c, label, ['input'], 'RECONSTRUCTED', '들어오는 선이 없는 조작 상자 — 사람이 값을 넣는 자리로 봄')
    if (!hasOut) return node(b.path, c, label, ['output'], 'RECONSTRUCTED', '나가는 선이 없는 표시 상자 — 값을 보여 주는 자리로 봄')
    return node(b.path, c, label, ['process'], 'RECONSTRUCTED', '중간에 놓인 조작 상자(값이 지나감 · 사람이 바꿀 수도 있음)')
  }
  if (MAX_TIME.has(c)) return node(b.path, c, label, MAX_STATE.has(c) ? ['time', 'state'] : ['time'], 'RECONSTRUCTED', 'Max 물체 설명에 따라: 시계·발진·지연')
  if (MAX_STATE.has(c)) return node(b.path, c, label, ['state'], 'RECONSTRUCTED', 'Max 물체 설명에 따라: 지난 값을 기억', MAX_LIMIT.has(c))
  return node(b.path, c, label, ['process'], 'RECONSTRUCTED', 'Max 물체 설명에 따라: 같은 입력이면 같은 출력', MAX_LIMIT.has(c))
}

export function mapOfMaxpat(a: MaxpatAnalysis): PrincipleMap {
  const unknownAt = new Set(a.deps.filter((d) => d.kind === 'unknown-class' || (d.kind === 'external' && d.status !== 'provided')).map((d) => d.at))
  const nodes: RoleNode[] = [], edges: RoleEdge[] = []
  const each = (p: MaxPatcher) => {
    const ins = new Set(p.lines.filter((l) => !l.disabled).map((l) => l.to.box)), outs = new Set(p.lines.filter((l) => !l.disabled).map((l) => l.from.box))
    const at = (id: string) => `${p.path === '/' ? '' : p.path}/${id}`
    for (const b of p.boxes) { const r = maxRole(b, unknownAt, ins.has(b.id), outs.has(b.id)); if (r) nodes.push(r); if (b.sub) each(b.sub) }
    for (const l of p.lines) if (!l.disabled) edges.push({ from: at(l.from.box), to: at(l.to.box) })
  }
  each(a.source.root)
  const have = new Set(nodes.map((n) => n.id))
  for (const bus of a.buses) for (const s of bus.senders) for (const r of bus.receivers) if (have.has(s) && have.has(r)) edges.push({ from: s, to: r, byName: true })
  // send/receive는 이름으로 이어진 안쪽 배선 — 짝이 있으면 입력·출력이 아니라 처리(배선)
  const paired = new Set(a.buses.filter((b) => b.senders.length && b.receivers.length).flatMap((b) => [...b.senders, ...b.receivers]))
  for (const n of nodes) if (paired.has(n.id) && (n.cls === 'receive' || n.cls === 'receive~' || n.cls === 'send' || n.cls === 'send~')) { n.roles = ['process']; n.grade = 'RECONSTRUCTED'; n.why = '이름이 같은 send/receive 짝 — 패치 안쪽 배선' }
  for (const n of nodes) if ((n.cls === 'send' || n.cls === 'send~') && !paired.has(n.id)) { n.roles = ['output']; n.why = '받는 짝이 이 파일에 없는 send — 바깥(다른 패치)으로 나감' }
  const loops = a.loops.map((l) => ({ nodes: l.boxes.filter((b) => have.has(b)), delayed: l.delayed }))
  const needs: Need[] = a.deps.map((d) => ({
    kind: d.kind === 'subpatcher' || d.kind === 'bpatcher' || d.kind === 'poly-voice' ? 'subpatch' as const : d.kind === 'abstraction' ? 'abstraction' as const : d.kind === 'gen' ? 'code' as const : d.kind === 'script' ? 'script' as const
      : d.kind === 'audio-file' ? 'sample' as const : d.kind === 'pattr-file' ? 'file' as const : d.kind === 'external' ? 'external-object' as const : 'unknown-object' as const,
    name: d.name, at: d.at, status: d.status === 'embedded' ? 'inside' as const : d.status, grade: d.status === 'unknown' ? 'UNAVAILABLE' as const : 'SOURCE_VERIFIED' as const, detail: d.detail,
  }))
  for (const n of nodes) {
    if (MAX_NET.has(n.cls)) needs.push({ kind: 'network', name: n.label, at: n.id, status: n.cls === 'udpsend' ? 'inside' : 'runtime', grade: 'SOURCE_VERIFIED', detail: n.cls === 'udpsend' ? '바깥으로 보내기만 함(받는 쪽이 없어도 패치는 돎)' : '바깥에서 값이 와야 함' })
    if (MAX_DEVICE_IN.has(n.cls)) needs.push({ kind: 'device', name: n.label, at: n.id, status: 'runtime', grade: 'SOURCE_VERIFIED', detail: '입력 장치(소리·MIDI·HID)가 있어야 값이 들어옴' })
  }
  for (const [name, sub] of Object.entries(a.abstractions)) for (const n of mapOfMaxpat(sub).independence.needs) if (n.status !== 'inside') needs.push({ ...n, at: `${name}:${n.at}` })
  return { kind: 'maxpat', name: a.source.name, nodes, edges, relations: relate(nodes, edges), loops, independence: verdict(needs) }
}

// ───────────────────────── Blender Geometry Nodes ─────────────────────────
const GN_INPUT = set('NodeGroupInput GeometryNodeObjectInfo GeometryNodeCollectionInfo GeometryNodeImageTexture GeometryNodeInputImage GeometryNodeImageInfo GeometryNodeSelfObject GeometryNodeInputActiveCamera GeometryNodeIsViewport GeometryNodeInputMaterial GeometryNodeTool3DCursor GeometryNodeToolMousePosition GeometryNodeViewportTransform GeometryNodeImportOBJ GeometryNodeImportSTL GeometryNodeImportPLY GeometryNodeImportCSV GeometryNodeImportText GeometryNodeImportVDB')
const GN_OUTPUT = set('NodeGroupOutput GeometryNodeViewer GeometryNodeWarning')
const GN_TIME = set('GeometryNodeInputSceneTime')
const GN_STATE = set('GeometryNodeSimulationInput GeometryNodeSimulationOutput GeometryNodeBake')
const GN_QUIET = set('NodeFrame NodeReroute')
const GN_KNOWN = /^(GeometryNode|ShaderNode|FunctionNode|NodeGroup|NodeClosure|NodeCombineBundle|NodeSeparateBundle|NodeEvaluateClosure|NodeEnableOutput|NodeJoinBundle)/
const GN_LIMIT_OPS = set('MINIMUM MAXIMUM')
export function mapOfGn(g: GnGroup, scene?: Pick<BlendScene, 'missing' | 'unsupported' | 'groups'> & { externals?: BlendExternal[] }): PrincipleMap {
  const nodes: RoleNode[] = []
  const inner = new Set((scene?.groups ?? []).map((x) => x.name))
  const needs: Need[] = []
  for (const n of g.nodes) {
    const label = n.label || n.name
    if (GN_QUIET.has(n.type)) { if (n.type === 'NodeReroute') nodes.push(node(n.name, n.type, label, ['process'], 'SOURCE_VERIFIED', '선을 잇는 점(값 그대로)')); continue }
    if (n.type === 'GeometryNodeGroup') {
      if (!n.group) { nodes.push(node(n.name, n.type, label, ['unknown'], 'UNAVAILABLE', '안쪽 그룹이 비어 있음(없는 그룹을 가리킴)')); needs.push({ kind: 'library', name: `${label}의 안쪽 그룹`, at: n.name, status: 'missing', grade: 'SOURCE_VERIFIED', detail: '그룹 노드가 가리키는 노드 그룹이 파일에 없음' }) }
      else if (scene && !inner.has(n.group)) { nodes.push(node(n.name, n.type, label, ['unknown'], 'UNAVAILABLE', `안쪽 그룹 ${n.group}을 읽지 못함`)); needs.push({ kind: 'subpatch', name: n.group, at: n.name, status: 'unknown', grade: 'UNAVAILABLE', detail: '안쪽 그룹을 읽지 못함' }) }
      else { nodes.push(node(n.name, n.type, label, ['process'], 'SOURCE_VERIFIED', `안쪽 그룹 ${n.group}(따로 열어 봄)`)); needs.push({ kind: 'subpatch', name: n.group, at: n.name, status: 'inside', grade: 'SOURCE_VERIFIED', detail: '같은 파일 안의 노드 그룹' }) }
      continue
    }
    if (!GN_KNOWN.test(n.type) || n.type === 'NodeUndefined') { nodes.push(node(n.name, n.type, label, ['unknown'], 'UNAVAILABLE', '우리가 모르는 노드 종류(애드온·정의 없음) — 뜻을 지어내지 않음')); needs.push({ kind: 'unknown-object', name: `${label}(${n.type})`, at: n.name, status: 'unknown', grade: 'UNAVAILABLE', detail: 'Blender 기본 노드가 아님 — 애드온이 있어야 할 수 있음' }); continue }
    if (GN_INPUT.has(n.type)) { nodes.push(node(n.name, n.type, label, ['input'], 'SOURCE_VERIFIED', n.type === 'NodeGroupInput' ? '그룹 입력(모디파이어 값·들어오는 형상)' : '그룹 밖의 것(물체·컬렉션·이미지·카메라)을 읽음')); continue }
    if (GN_OUTPUT.has(n.type)) { nodes.push(node(n.name, n.type, label, ['output'], 'SOURCE_VERIFIED', '그룹 출력')); continue }
    if (GN_TIME.has(n.type)) { nodes.push(node(n.name, n.type, label, ['time'], 'SOURCE_VERIFIED', '장면 시간(초·프레임)을 읽음')); continue }
    if (GN_STATE.has(n.type)) { nodes.push(node(n.name, n.type, label, ['state', 'time'], 'SOURCE_VERIFIED', n.type === 'GeometryNodeBake' ? '구운 결과를 기억' : '시뮬레이션 구역 — 앞 프레임의 결과를 기억')); continue }
    const limit = n.type === 'ShaderNodeClamp' || (n.type === 'ShaderNodeMath' && (GN_LIMIT_OPS.has(n.operation ?? '') || !!n.clamped)) || (n.type === 'ShaderNodeMapRange' && !!n.clamped)
    nodes.push(node(n.name, n.type, label, ['process'], 'SOURCE_VERIFIED', n.operation ? `계산(${n.operation})` : '계산·형상 처리', limit))
  }
  const have = new Set(nodes.map((n) => n.id)), edges: RoleEdge[] = []
  for (const l of g.links) if (have.has(l.from.node) && have.has(l.to.node) && !edges.some((e) => e.from === l.from.node && e.to === l.to.node)) edges.push({ from: l.from.node, to: l.to.node })
  // 시뮬레이션 구역은 출력 → (다음 프레임) 입력으로 되먹임(선은 없음 — 짝으로 이어짐)
  const simIn = nodes.filter((n) => n.cls === 'GeometryNodeSimulationInput'), simOut = nodes.filter((n) => n.cls === 'GeometryNodeSimulationOutput')
  const pairs = simIn.length === simOut.length ? simIn.map((a, i) => [a, simOut[i]!] as const) : []
  const loopEdges = [...edges, ...pairs.map(([a, b]) => ({ from: b.id, to: a.id }))]
  const loops = cycles(nodes.map((n) => n.id), loopEdges).map((l) => ({ nodes: l, delayed: true }))
  for (const m of scene?.externals ? [] : scene?.missing ?? []) needs.push({ kind: /^이미지/.test(m) ? 'image' : 'library', name: m.replace(/^(이미지|외부 라이브러리)\s*/, ''), at: m, status: 'missing', grade: 'SOURCE_VERIFIED', detail: m })
  for (const x of scene?.externals ?? []) needs.push({ kind: x.kind, name: x.name, at: x.kind, status: x.packed ? 'inside' : x.found ? 'provided' : 'missing', grade: 'SOURCE_VERIFIED', detail: x.packed ? '파일 안에 담김(packed)' : x.found ? '옆에 있는 파일' : '파일이 가리키는 곳에 없음' })
  for (const u of scene?.unsupported ?? []) if (!/^(custom-node|image-missing|library-missing)/.test(u)) needs.push({ kind: 'unknown-object', name: u, at: u, status: 'unknown', grade: 'UNAVAILABLE', detail: '우리가 읽지 못한 것' })
  for (const n of nodes) if (n.cls === 'GeometryNodeObjectInfo' || n.cls === 'GeometryNodeCollectionInfo') needs.push({ kind: 'file', name: `${n.label}이 읽는 물체·컬렉션`, at: n.id, status: 'inside', grade: 'RECONSTRUCTED', detail: '같은 .blend 안의 물체를 읽음 — 그룹만 떼어 가면 같이 가져가야 함' })
  return { kind: 'gn', name: g.name, nodes, edges, relations: relate(nodes, edges), loops, independence: verdict(needs) }
}
/** 사이드카가 알려 주는 바깥 파일(이름만 — 경로는 받지 않음) */
export interface BlendExternal { kind: 'image' | 'library' | 'font' | 'sample' | 'file'; name: string; found: boolean; packed: boolean }

// ───────────────────────── 조각 묶음(종류 공통) ─────────────────────────
export type PieceKind = 'input' | 'time' | 'feedback' | 'limit' | 'core'
export const PIECE_TEXT: Record<PieceKind, string> = { input: '입력', time: '시간 처리', feedback: '되먹임 고리', limit: '제한 규칙', core: '나머지 계산·출력' }
export interface PieceGroup { kind: PieceKind; nodes: string[]; says: string }
/**
 * 구조를 입력 · 시간 처리 · 되먹임 고리 · 제한 규칙 · 나머지로 나눈다(노드 하나는 한 묶음에만).
 * 우선순위: 되먹임 고리(고리마다 한 묶음 — 고리 안의 지연·제한도 고리에 둠: 고리를 끊으면 뜻이 달라지므로) > 입력 > 시간 처리 > 제한 > 나머지.
 */
export function pieceGroups(m: PrincipleMap): PieceGroup[] {
  const used = new Set<string>(), out: PieceGroup[] = []
  const label = (id: string) => m.nodes.find((n) => n.id === id)?.label ?? id
  for (const l of m.loops) { const ns = l.nodes.filter((id) => !used.has(id)); if (!ns.length) continue; ns.forEach((id) => used.add(id)); out.push({ kind: 'feedback', nodes: ns, says: `${ns.map(label).join(' → ')} → (처음으로)${l.delayed ? ' · 지연 있음' : ' · 지연 없음'}` }) }
  const take = (kind: PieceKind, pred: (n: RoleNode) => boolean, says: string) => { const ns = m.nodes.filter((n) => !used.has(n.id) && pred(n)).map((n) => n.id); if (!ns.length) return; ns.forEach((id) => used.add(id)); out.push({ kind, nodes: ns, says: `${says}: ${ns.map(label).join(', ')}` }) }
  take('input', (n) => n.roles[0] === 'input', '바깥에서 값이 들어오는 자리')
  take('time', (n) => n.roles[0] === 'time', '시계·지연·박')
  take('limit', (n) => !!n.limit, '값을 범위 안에 가둠')
  take('core', () => true, '계산·기억·출력')
  return out
}
