/**
 * UCR-DESIGN-01 첫 조각 (품질 감사 Q-06·Q-07·Q-14): 작품 하나에서 "무엇이 실제로 무엇을 움직이는가"를 한 곳에서 계산한다.
 *
 * 지금 작품은 두 갈래로 저장된다 — 노드 그래프(composition)와 외부 잇기(links: TD → Blender 잇기, Blender 화면 → TD).
 * 저장 형식은 그대로 두고(되돌리기 쉬움), **읽는 쪽을 하나로** 만든다: 두 갈래를 하나의 인과 그래프로 펼치고,
 * 노드마다 실제로 누가 실행하는지(executor)를 붙인다. 구조 화면 표시·GUI·CLI(`tools/cw.ts plan`)가 모두 이 함수를 쓴다.
 *
 * 정직성: executor 'orbit'은 앱이 그리는 궤도 입자·상자 그림 — 연결대로 읽음(MOCK-REMOVE-01 전에는 'mock-visual' = 고정 이름으로 읽는 MOCK 그림).
 * 'web-audio'만 우리 앱 안의 실제 출력. 'td'·'blender'는 외부 프로그램이 실행(앱은 중계).
 * 지어서 반영하지 않는다 — 계산이 모르는 노드는 실행자 없음(결과에 반영 안 됨).
 */
import type { GraphNode, Project } from '../model/types.ts'
import { linksOf } from '../model/links.ts'
import { isFmNode, MAX_VOICES } from './fm.ts'
import { isOscNode } from './oscillators.ts'
import { isStatefulExpr, traceControl } from './control-graph.ts'
import { MAX_EXPR_VOICES, soundingExprVoiceIds } from './expr-voice.ts'
import { resultPictureIds } from './expr-picture.ts'
import { replayOf, type Replay } from '../model/replay.ts'
import { resultSimIds } from './particles.ts'
import { fieldSource, resultFormIds } from './form3d.ts'
import { ORBIT_NODE, orbitOnResult } from './orbit.ts'
import { liveFormIds, livePushIds, liveSimIds } from './sim-live.ts'
import { PUSH_INPUTS, directResultPushIds } from './push-node.ts'
import { withGraphScope } from '../model/graph-index.ts'

export type Executor = 'result' | 'web-audio' | 'sim' | 'form' | 'state' | 'picture' | 'orbit' | 'td' | 'blender' | 'relay'
/** 'graph' = 작품 연결 · 'app-relay' = 앱이 값을 받아 보냄(잇기) · 'td-input' = Blender 화면이 TD 안 우리 단계로 */
export type PlanEdgeKind = 'graph' | 'app-relay' | 'td-input'

export interface PlanNode {
  id: string
  label: string
  /** 이 노드를 실제로 읽는 실행자(여럿일 수 있음, 비면 결과에 반영 안 됨) */
  executors: Executor[]
  /** 'graph' = 작품의 노드 · 'external' = 잇기가 가리키는 외부 프로그램 쪽 끝 */
  origin: 'graph' | 'external'
  /** 실행자마다 그렇게 정한 이유(사람이 읽는 말), executors와 같은 순서 */
  why: string[]
  /** CW-300: 다시 돌리기 보증 — effect 선언에서 계산(model/replay.ts). 외부 끝 노드는 없음. */
  replay?: Replay
}
export interface PlanEdge { from: string; to: string; kind: PlanEdgeKind; on: boolean; ref: string }
export interface Plan { nodes: PlanNode[]; edges: PlanEdge[] }


export const BLENDER_PICTURE = 'blender:picture'
export const TD_FROM_BLENDER = 'td:/cw_probe/from_blender'

/** 작품은 읽기만 — 계산 동안 구성 색인·0-지연 판정을 한 번만(Q-PERF-1 withGraphScope) */
export function plan(project: Project): Plan { return withGraphScope(() => planIn(project)) }
function planIn(project: Project): Plan {
  const { nodes, edges, edgeOrder, nodeOrder } = project.composition
  const exec = new Map<string, { executors: Executor[]; why: string[] }>()
  const set = (id: string, executor: Executor, why: string, add = false) => {
    const x = exec.get(id) ?? { executors: [], why: [] }
    if (!x.executors.includes(executor)) { x.executors.push(executor); x.why.push(why) }
    else if (add) { const i = x.executors.indexOf(executor); if (!x.why[i]!.includes(why)) x.why[i] += ` · ${why}` } // PD-08: 같은 실행자의 다른 이유(관계 잇기)를 덧붙임
    exec.set(id, x)
  }

  for (const id of nodeOrder) if (nodes[id]?.kind === 'output') set(id, 'result', '결과(Result) 출력')
  // 실제 소리: 결과의 소리 입력에 바로 이어진 FM 노드(작품 순서, 최대 MAX_VOICES) — fmVoices와 같은 규칙
  const audioIn = (e: (typeof edges)[string]) => { const t = nodes[e.target.nodeId]; return t?.kind === 'output' && t.ports.some((p) => p.id === e.target.portId && p.domain === 'audio') }
  // Q-PERF-2: 노드마다 연결 전체를 훑던 것(노드 × 연결)을 한 번 훑은 집합으로 — 같은 답(작품 순서 그대로 nodeOrder로 거름)
  const toAudio = new Set<string>(); for (const eid of edgeOrder) { const e = edges[eid]; if (e && audioIn(e)) toAudio.add(e.source.nodeId) }
  const voiced = nodeOrder.filter((id) => isFmNode(nodes[id]) && toAudio.has(id))
  const overVoice = new Set(voiced.slice(MAX_VOICES))
  voiced.slice(0, MAX_VOICES).forEach((id) => set(id, 'web-audio', '결과의 소리 입력에 이어짐 → 실제 소리(Web Audio)'))
  // 실제 소리의 조절(mod) 입력 위쪽: 연결대로 계산되는 것(control-graph.ts와 같은 규칙), 계산 못 하는 것은 이유
  const cannot = new Map<string, string>()
  for (const id of voiced.slice(0, MAX_VOICES)) {
    const tr = traceControl(project, id, 'mod')
    for (const n of tr.nodes) if (!tr.unsupported.has(n)) set(n, 'web-audio', '실제 소리 조절 입력의 위쪽(연결대로 계산)')
    for (const [n, why] of tr.unsupported) cannot.set(n, `실제 소리 조절 입력에 이어져 있지만 ${why}`)
  }
  // PD-07: 식 소리(샘플마다 글로 쓴 계산) — AudioWorklet이 식을 샘플마다 계산, x 입력 위쪽은 연결대로
  const exprVoiced = soundingExprVoiceIds(project)
  for (const id of exprVoiced.slice(0, MAX_EXPR_VOICES)) {
    set(id, 'web-audio', '결과의 소리 입력에 이어짐 → 식을 샘플마다 계산하는 실제 소리(AudioWorklet)')
    const tr = traceControl(project, id, 'in')
    for (const n of tr.nodes) if (n !== id && !tr.unsupported.has(n)) set(n, 'web-audio', '식 소리 x 입력의 위쪽(연결대로 계산)')
    for (const [n, why] of tr.unsupported) cannot.set(n, `식 소리 x 입력에 이어져 있지만 ${why}`)
  }
  for (const id of exprVoiced.slice(MAX_EXPR_VOICES)) cannot.set(id, `식 소리 목소리 상한 ${MAX_EXPR_VOICES}개를 넘어 소리 안 냄(결과에 아직 반영 안 됨)`)
  // CW-305/306: 결과 그림 입력에 이어진 실제 입자 시뮬레이션과, 그 force 입력 위쪽(연결대로 계산)
  // R0-SIMREACH-01: 그림에 안 이어도 (정렬도가 소리로) 결과에 닿으면 입자는 실제로 돈다 — SimLive.sync와 같은 판정(liveSimIds)을 그대로 쓴다
  const drawnSims = new Set(resultSimIds(project))
  for (const id of liveSimIds(project)) {
    set(id, 'sim', drawnSims.has(id) ? '결과의 그림 입력에 이어짐 → 실제 입자 시뮬레이션(CPU, 상태 있음)' : '결과에 (소리 등으로) 닿음 → 실제 입자 시뮬레이션이 상태를 계산(그림에는 안 그림)')
    const tr = traceControl(project, id, 'force')
    for (const n of tr.nodes) if (n !== id && !tr.unsupported.has(n)) set(n, 'sim', '실제 입자 시뮬레이션의 force 입력 위쪽(연결대로 계산)')
  }
  // #118: 입자 밀어내기 장 — 결과 화면이 WebGPU로 계산·그림(못 쓰면 CPU, 상한·이유를 화면에 말함) · 조절 입력 위쪽은 연결대로
  const drawnPush = new Set(directResultPushIds(project))
  for (const id of livePushIds(project)) {
    set(id, 'sim', drawnPush.has(id) ? '결과의 그림 입력에 이어짐 → 입자 밀어내기 장(WebGPU 계산·그리기, 못 쓰면 CPU 대체)' : '결과에 (소리 등으로) 닿음 → 입자 밀어내기 장이 상태를 계산(그림에는 안 그림)')
    for (const port of PUSH_INPUTS) { const tr = traceControl(project, id, port); for (const n of tr.nodes) if (n !== id && !tr.unsupported.has(n)) set(n, 'sim', `입자 밀어내기 장의 ${port} 입력 위쪽(연결대로 계산)`) }
  }
  // PD-01: 결과 그림 입력에 이어진 실제 3D 형태와, 그 조절 입력(push·pulse·twist) 위쪽 · field에 이어진 입자
  // PK-10-plan-form-reach: 그림에 안 이어도 (소리 등으로) 결과에 닿는 형태는 SimLive가 돌린다(liveFormIds) — 같은 판정으로 표시(거짓 "반영 안 됨" 없앰)
  const drawnForms = new Set(resultFormIds(project))
  for (const id of liveFormIds(project)) {
    set(id, 'form', drawnForms.has(id) ? '결과의 그림 입력에 이어짐 → 실제 3D 형태(표면 상태를 CPU로 계산, WebGL로 그림)' : '결과에 (소리 등으로) 닿음 → 실제 3D 형태가 표면 상태를 계산(그림에는 안 그림)')
    for (const port of ['push', 'pulse', 'twist']) { const tr = traceControl(project, id, port); for (const n of tr.nodes) if (n !== id && !tr.unsupported.has(n)) set(n, 'form', `실제 3D 형태의 ${port} 입력 위쪽(연결대로 계산)`) }
    const src = fieldSource(project, id)
    if (src && nodes[src]) set(src, 'form', '실제 3D 형태의 field 입력 — 입자들이 껍질 위 자기 자리의 표면을 누름')
  }
  // AI-BUILD-01(2026-11-16): 결과 그림 입력에 이어진 식 그림은 실제로 픽셀마다 계산된다(expr-picture-render) — 표시가 없어 "결과에 안 닿음"으로 잘못 보이던 것을 고침. x 입력 위쪽은 연결대로
  for (const id of resultPictureIds(project)) {
    set(id, 'picture', '결과의 그림 입력에 이어짐 → 식을 픽셀마다 계산하는 실제 그림(WebGL, 없으면 CPU)')
    const tr = traceControl(project, id, 'in')
    for (const n of tr.nodes) if (n !== id && !tr.unsupported.has(n)) set(n, 'picture', '식 그림 x 입력의 위쪽(연결대로 계산)')
  }
  // CW-800: 상태 식(prev·px)은 결과 바퀴가 늘 이어서 계산 — 그 입력 위쪽도 그 계산이 읽는다
  for (const id of nodeOrder) if (isOscNode(nodes[id])) {
    set(id, 'state', '결합 발진기 — 결과 바퀴마다 위상을 이어 계산(상태 있음)')
    const tr = traceControl(project, id, 'coupling')
    for (const n of tr.nodes) if (n !== id && !tr.unsupported.has(n)) set(n, 'state', '결합 발진기의 결합 입력 위쪽')
  }
  // PD-08 관계 잇기(domain 'state'): 값이 아니라 노드 안 상태의 구조가 다른 노드의 계산 법칙에 들어감
  for (const eid of edgeOrder) {
    const e = edges[eid], tp = e && nodes[e.target.nodeId]?.ports.find((q) => q.id === e.target.portId)
    if (!e || tp?.domain !== 'state') continue
    const what = e.target.portId === 'topology' ? '이 노드의 실제 이웃 구조가 그대로 발진기 결합 그래프가 됨(같은 바퀴)' : e.target.portId === 'steer' ? '이 노드의 위상들이 입자 방향을 끌어당김(한 바퀴 늦음)' : '상태 관계를 넘김'
    set(e.source.nodeId, 'state', `관계 잇기: ${what} → ${nodes[e.target.nodeId]?.label ?? e.target.nodeId}`, true)
    set(e.target.nodeId, 'state', `관계 잇기: ${nodes[e.source.nodeId]?.label ?? e.source.nodeId}의 상태 구조를 받음(${e.target.portId})`, true)
  }
  for (const id of nodeOrder) if (isStatefulExpr(nodes[id])) {
    set(id, 'state', '상태를 가진 식 — 결과 바퀴마다 앞 값(prev·px)을 이어 계산')
    const tr = traceControl(project, id, 'in')
    for (const n of tr.nodes) if (n !== id && !tr.unsupported.has(n)) set(n, 'state', '상태 식의 입력 위쪽(연결대로 계산)')
  }
  // MOCK-REMOVE-01: 궤도 입자는 결과 그림 입력에 이어졌을 때만 그려지고, 그 force 입력 위쪽을 연결대로 읽는다(view.ts deriveOrbit와 같은 규칙)
  if (orbitOnResult(project)) {
    set(ORBIT_NODE, 'orbit', '결과의 그림 입력에 이어짐 → 앱이 그리는 궤도 입자(정해진 궤도 식 · 빠르기 = force 입력)')
    const tr = traceControl(project, ORBIT_NODE, 'force')
    for (const n of tr.nodes) if (n !== ORBIT_NODE && !tr.unsupported.has(n)) set(n, 'orbit', '궤도 입자의 force 입력 위쪽(연결대로 계산)')
  }
  for (const id of nodeOrder) {
    const n = nodes[id]
    if (n?.kind === 'visual' && n.ports.some((p) => p.id === 'motion') && n.params.some((p) => p.id === 'spin')) set(id, 'orbit', '앱이 그리는 3D 상자(꽂은 움직임으로 돎)')
  }
  // 외부 잇기(v3: 그래프 안): TD 채널 노드 → 잇기 노드(앱이 중계) → Blender 값 노드. 잇기로 온전히 이어진 것만(linksOf와 같은 규칙)
  const links = linksOf(project)
  for (const r of links.routes) {
    const e = edgeOrder.map((x) => edges[x]).filter((x) => !!x && (x.target.nodeId === r.id || x.source.nodeId === r.id))
    for (const x of e) {
      const other = x!.source.nodeId === r.id ? x!.target.nodeId : x!.source.nodeId, b = nodes[other]?.external
      if (b && (b.program === 'td' || b.program === 'blender')) set(other, b.program, b.program === 'td' ? 'TouchDesigner가 계산하는 채널(잇기가 읽음)' : 'Blender가 적용하는 값(잇기가 보냄)')
    }
    set(r.id, 'relay', r.on ? '앱이 TD 값을 받아 범위·곡선을 거쳐 Blender로 보냄' : '앱 중계 잇기(지금 꺼짐)')
  }
  // 반영되는 노드에 꽂은 움직임 조각은 그 노드와 같은 실행자
  for (const eid of edgeOrder) {
    const e = edges[eid], t = e && exec.get(e.target.nodeId)
    if (e && e.target.portId === 'motion' && t && nodes[e.source.nodeId]) for (const x of [...t.executors]) if (x !== 'result') set(e.source.nodeId, x, '반영되는 노드에 꽂은 움직임')
  }

  const out: PlanNode[] = nodeOrder.filter((id) => nodes[id]).map((id) => {
    const x = exec.get(id) ?? { executors: [], why: [overVoice.has(id) ? `목소리 상한 ${MAX_VOICES}개를 넘어 소리 안 냄(결과에 아직 반영 안 됨)` : cannot.get(id) ?? '결과가 이 노드를 읽지 않음(결과에 아직 반영 안 됨)'] }
    return { id, label: nodes[id]!.label, origin: 'graph' as const, ...x, replay: replayOf(nodes[id]!) }
  })
  const routeOn = new Map(links.routes.map((r) => [r.id, r.on]))
  const planEdges: PlanEdge[] = edgeOrder.filter((id) => edges[id]).map((id) => {
    const e = edges[id]!, route = routeOn.has(e.target.nodeId) ? e.target.nodeId : routeOn.has(e.source.nodeId) ? e.source.nodeId : null
    return route ? { from: e.source.nodeId, to: e.target.nodeId, kind: 'app-relay' as const, on: routeOn.get(route)!, ref: id } : { from: e.source.nodeId, to: e.target.nodeId, kind: 'graph' as const, on: true, ref: id }
  })
  // Blender 화면 → TD(하나의 고정 통로, 그래프 밖 설정 pictures.blenderToTd)
  const ext = new Map<string, PlanNode>()
  const addExt = (id: string, label: string, executor: Executor, why: string) => { if (!ext.has(id)) ext.set(id, { id, label, executors: [executor], origin: 'external', why: [why] }) }
  if (links.blenderToTd) {
    addExt(BLENDER_PICTURE, 'Blender 3D 화면', 'blender', 'Blender가 그림')
    addExt(TD_FROM_BLENDER, 'TD 안 우리 from_blender 단계', 'td', 'TD가 받아 합성(결과 = 둘이 이어진 작업물)')
    planEdges.push({ from: BLENDER_PICTURE, to: TD_FROM_BLENDER, kind: 'td-input', on: true, ref: 'blenderToTd' })
  }
  // links.mix(우리 화면에서 겹쳐 보기)는 보기 설정이라 인과 그래프에 넣지 않는다(COMBINE-01: 목표 아님)
  return { nodes: [...out, ...ext.values()], edges: planEdges }
}

/** 사람·CLI가 읽는 글(GUI와 같은 계산). */
export function planText(p: Plan): string {
  const name = new Map(p.nodes.map((n) => [n.id, n.label]))
  const lines = ['실행자별 노드:']
  for (const n of p.nodes) lines.push(`  [${n.executors.join('+') || 'none'}] ${n.label} (${n.id}) — ${n.why.join(' · ')}`)
  lines.push('연결:')
  for (const e of p.edges) lines.push(`  ${name.get(e.from) ?? e.from} → ${name.get(e.to) ?? e.to}  (${e.kind}${e.on ? '' : ', 꺼짐'})`)
  return lines.join('\n')
}

export const EXECUTOR_LABEL: Record<Executor, string> = { result: '결과 출력', 'web-audio': '실제 소리(Web Audio)', sim: '실제 입자 시뮬레이션', form: '실제 3D 형태', state: '상태 식(결과 바퀴가 이어서 계산)', picture: '실제 식 그림(픽셀마다 계산 · WebGL)', orbit: '앱 그림(궤도 입자·상자)', td: 'TouchDesigner', blender: 'Blender', relay: '앱 중계(잇기)' }

/**
 * CW-208: 구조 화면 노드 머리 한 줄 — 무엇이 이 노드를 **실제로** 실행하나(plan과 같은 계산, GUI·CLI 공통).
 * MOCK-REMOVE-01: 모든 길이 실제 계산 — 같은 노드가 소리와 앱 그림을 함께 조절하면 둘 다 말한다.
 */
export function supportLine(m: Pick<GraphNode, 'kind' | 'mock' | 'external'>, executors: readonly Executor[]): string {
  if (m.kind === 'external') return `${({ td: 'TouchDesigner', 'td-par': 'TouchDesigner', blender: 'Blender', ableton: 'Ableton Live', max: 'Max', midi: 'MIDI 장치', mic: '마이크', pd: 'Pure Data(앱 안)' } as const)[m.external?.program ?? 'blender']} · 실제 프로그램 값`
  if (m.kind === 'mapping') return '잇기 · 앱 중계'
  if (m.kind === 'output' && executors.includes('result')) return `${m.kind} · 결과 출력` // 무엇이 그리고 울리는지는 들어오는 노드가 말함
  const sound = executors.includes('web-audio'), picture = executors.includes('orbit')
  if (m.kind === 'audio' && sound) return `${m.kind} · 실제 소리(Web Audio)`
  const sim = executors.includes('sim')
  const form = executors.includes('form')
  if (m.kind === 'visual' && form && !sim) return `${m.kind} · 실제 3D 형태${sound ? ' · 출렁임이 실제 소리 조절' : ''}`
  if (m.kind === 'visual' && sim) return `${m.kind} · 실제 입자 시뮬레이션${sound ? ' · 정렬도가 실제 소리 조절' : ''}`
  if (form && !sim && !sound) return `${m.kind} · 실제 3D 형태 조절에 쓰임`
  if (sim && !sound) return `${m.kind} · 실제 입자 시뮬레이션 조절에 쓰임${picture ? ' · 앱 그림도' : ''}`
  if (sound) return `${m.kind} · 실제 소리 조절에 쓰임${picture ? ' · 앱 그림도' : ''}`
  if (picture) return `${m.kind} · ${m.kind === 'visual' ? '앱 그림' : '앱 그림 조절에 쓰임'}`
  return `${m.kind} · 실제`
}

/**
 * Q-20: 한 노드가 무엇을 바꾸는가 — 그 노드를 실제로 읽는 실행자와 이유, 결과(Result)까지 가는 가장 짧은 연결 길.
 * 길이 없으면 path는 null(결과에 닿지 않음). 계산은 plan 그대로(구조 화면·CLI와 같은 답).
 */
export function influence(p: Plan, nodeId: string): { executors: Executor[]; why: string[]; path: string[] | null; outside: string[] | null } {
  const node = p.nodes.find((n) => n.id === nodeId)
  if (!node) return { executors: [], why: [], path: null, outside: null }
  const results = new Set(p.nodes.filter((n) => n.executors.includes('result')).map((n) => n.id))
  const parent = new Map<string, string | null>([[nodeId, null]])
  const queue = [nodeId]
  let end: string | null = results.has(nodeId) ? nodeId : null
  while (queue.length && !end) {
    const cur = queue.shift()!
    for (const e of p.edges) {
      if (e.from !== cur || !e.on || parent.has(e.to)) continue
      parent.set(e.to, cur)
      if (results.has(e.to)) { end = e.to; break }
      queue.push(e.to)
    }
  }
  const walk = (to: string) => { const out: string[] = []; for (let at: string | null = to; at !== null; at = parent.get(at) ?? null) out.unshift(at); return out }
  const path = end ? walk(end) : null
  // 결과에 닿지 않아도 외부 프로그램(TD·Blender 값)으로 가면 그 길(잇기는 결과가 아니라 Blender로 간다)
  let outside: string[] | null = null
  if (!path) {
    const ext = [...parent.keys()].find((id) => id !== nodeId && p.nodes.some((n) => n.id === id && n.origin === 'graph' && (n.executors.includes('blender') || n.executors.includes('td'))))
    if (ext) outside = walk(ext)
  }
  return { executors: node.executors, why: node.why, path, outside }
}
