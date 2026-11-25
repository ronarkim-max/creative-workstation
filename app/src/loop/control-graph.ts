/**
 * 조절 신호(control)를 **연결대로** 계산한다 (품질 감사 Q-06 근본 수정의 소리 쪽, UCR-SLICE-01).
 *
 * 전에는 실제 소리가 "mod 입력에 바로 이어진 Mapper 하나"의 값만 읽고 바람은 고정 노드 이름(node-sensor-noise)에서 가져왔다.
 * 그래서 사이에 끼운 Mapper·Delay(랜덤 시작이 만드는 것 포함)나 새로 붙인 센서는 구조에만 있고 소리에는 반영되지 않았다.
 * 이제 입력 포트에서 위쪽으로 연결을 따라가며 계산한다. 계산할 수 없는 노드는 지어내지 않고 0 + 이유.
 *
 * 노드별 뜻(v0, ASSUMPTION — 지금 MOCK 노드의 의미를 그대로 옮김, 예제 작품의 소리는 전과 똑같다):
 *  - source(Rate·Seed 값이 있는 것): 그 노드의 Seed·Rate로 만든 바람 windAt(t)
 *  - mapper: 입력 × clamp(Amount + Offset, 0, 1) × (1 − 0.5 × Smoothing)   (Smoothing은 진짜 부드럽게가 아니라 MOCK 세기 줄임)
 *  - delay(control-ticks): 입력을 Amount 틱 전 시각에서 읽음, 1틱 = CONTROL_TICK_S초. 다른 단위는 아직 계산 못 함
 *  - 한 포트에 여러 연결: 그 포트가 control-sum이면 더함, control-max면 가장 큰 값, 그 밖(control-priority 포함)은 첫 연결
 *  - 게이트(#119-C loop/mesh-eval.ts gateNode): 열림 입력이 문턱보다 크면 in을 통과, 아니면 0(소리 쪽 — 그물은 닫히면 '쉼'으로 따로 셈)
 * 되먹임(Delay를 지나 자기에게 돌아옴)은 MAX_CONTROL_DEPTH 단계까지만 펼치고 그 너머는 0(시간 0 이전과 같음).
 *
 * 0-지연 순환(Delay 없이 자기에게 돌아오는 연결, 2026-11-06 Q-12): 구조 판정(execution.ts analyzeExecution)이 막은 그 연결은
 * 소리 계산에서도 **읽지 않는다**(0). 전에는 판정은 "막힘"인데 소리는 같은 시각을 64단계 몰래 펼쳐 값을 지어냈고, 더하기 입력이
 * 여럿이면 계산이 지수로 커져 멈출 수 있었다. 숨은 지연을 넣지 않는다(LOOP-01) — 풀려면 사람이 Delay를 넣는다.
 * 같은 (노드, 시각)은 한 번만 계산(메모) — 갈라졌다 다시 만나는 그물도 계산량이 노드 수에 비례.
 */
import type { Composition, Edge, EdgeId, NodeId, Project } from '../model/types.ts'
import { GATE_OPEN, gateOpen, isGateNode } from './mesh-gate.ts'
import { isSimNode } from './particles.ts'
import { isOscNode } from './oscillators.ts'
import { isFormNode } from './form3d.ts'
import { isPushNode } from './push-node.ts'
import { isJsBox } from './js-box.ts'
import { WEK_PORTS, isWekNode, wekRun } from './wek-learn.ts'
import { grooveAt, isGrooveNode } from './groove.ts'
import { isRecordingNode, recordingAt } from './recording.ts'
import { exprParsed, runExpr } from '../model/expr.ts'
import { isBlendNode } from '../model/blend.ts'
import type { GraphNode } from '../model/types.ts'

/** CW-800 상태 식: prev·px를 쓰는 식 노드 — 결과 바퀴가 이어서 계산(sim-live step), 그래프는 지금 값(live)을 읽음 */
export const isStatefulExpr = (n: GraphNode | undefined): boolean => !!n?.code && n.code.lang === 'expr' && n.kind !== 'audio' /* PD-07 식 소리는 샘플마다 소리 쪽에서 */ && n.kind !== 'visual' /* EXPR-PICTURE-01 식 그림은 픽셀마다 그림 쪽에서 */ && (() => { const r = exprParsed(n.code!.source); return r.ok && r.usesState })()
/** 바깥에서 값을 읽는 입력 노드(effect 선언 external-read인 source). 이름 고정 아님. */
export const isExternalInput = (n: GraphNode | undefined): boolean => !!n && n.kind === 'source' && !!n.effects?.includes('external-read')
import { analyzeExecution } from '../model/execution.ts'
import { edgesInto, isFrozenComposition, scopedMemo } from '../model/graph-index.ts'
import { windAt, windShape, type WindShape } from './signal.ts'

export const CONTROL_TICK_S = 1 / 30
export const MAX_CONTROL_DEPTH = 64

export type ControlSupport = { ok: true } | { ok: false; reason: string }

const num = (p: Project, id: string, param: string, fallback: number) => {
  const v = p.composition.nodes[id]?.params.find((x) => x.id === param)?.base
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback
}
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
const hasParam = (p: Project, id: string, param: string) => !!p.composition.nodes[id]?.params.some((x) => x.id === param)

/** Mapper 세기(입력에 곱하는 값): clamp(Amount + Offset, 0, 1) × (1 − 0.5 × Smoothing). MOCK 그림(view.ts deriveMock)도 이것을 쓴다 — 한 곳. */
export function mapperGain(p: Project, id: NodeId): number {
  return clamp(num(p, id, 'amount', 0) + num(p, id, 'offset', 0), 0, 1) * (1 - 0.5 * clamp(num(p, id, 'smoothing', 0), 0, 1))
}

/** 이 노드를 조절 신호로 계산할 수 있는가(못 하면 이유). */
export function controlSupport(p: Project, id: NodeId): ControlSupport {
  const n = p.composition.nodes[id]
  if (!n) return { ok: false, reason: '없는 노드' }
  // CW-406: 바깥 입력(센서·MIDI·기록 재생) — 값은 입력 장부(SensorInput)가 지금 값을 준다(live). 없으면 0(끊김·없음 — 지어내지 않음)
  if (isExternalInput(n)) return { ok: true }
  // PD-08A S1: Live 클립에서 읽은 리듬 — 원본 노트로 시각마다 계산(결정적, 출력 포트 셋)
  if (isGrooveNode(n)) return { ok: true }
  // PD-12: 받은 그대로 기록한 바깥 값 — 결정적(같은 기록 → 같은 값)
  if (isRecordingNode(n)) return { ok: true }
  if (n.kind === 'source' && hasParam(p, id, 'seed') && hasParam(p, id, 'rate')) return { ok: true }
  if (n.kind === 'mapper') return { ok: true }
  // CW-306: 실제 입자 시뮬레이션의 정렬도 — 상태를 가진 값이라 지난 시각으로 다시 계산할 수 없고, 돌고 있는 시뮬레이션이 지금 값을 준다(live)
  if (isSimNode(n) || isPushNode(n)) return { ok: true } // #118 밀어내기 장의 inside도 상태 값(live)
  if (isOscNode(n)) return { ok: true }
  // PD-01: 실제 3D 형태의 표면 출렁임(energy·ripple) — 상태 값, 돌고 있는 형태가 지금 값을 준다(live)
  if (isFormNode(n)) return { ok: true }
  if (n.kind === 'delay') return n.delay?.unit === 'control-ticks' ? { ok: true } : { ok: false, reason: `지연 단위 ${n.delay?.unit ?? '없음'}는 아직 계산 못 함` }
  return { ok: false, reason: `${n.kind} 종류는 실제 소리 조절로 아직 계산 못 함` }
}

const cycleCache = new WeakMap<Composition, { sig: string; edges: ReadonlySet<EdgeId> }>()
const FROZEN = '\u0000frozen'
let lastFrozen: { c: Composition; edges: ReadonlySet<EdgeId> } | null = null
/** 둘 다 얼린 구성: 판정이 읽는 것(연결 기록·순서·노드마다 종류·포트·즉시 통과·지연)가 모두 같은 객체인가 */
function sameStructure(a: Composition, b: Composition): boolean {
  if (a.edges !== b.edges || a.edgeOrder !== b.edgeOrder || a.nodeOrder !== b.nodeOrder) return false
  for (const id of b.nodeOrder) { const x = a.nodes[id], y = b.nodes[id]; if (x === y) continue; if (!x || !y || x.kind !== y.kind || x.ports !== y.ports || x.feedthrough !== y.feedthrough || x.delay !== y.delay) return false }
  return true
}
/** 판정에 닿는 것만(연결·포트·즉시 통과·지연) — 작품을 제자리에서 고쳐도 낡은 답을 주지 않게 내용으로 비교 */
const cycleSignature = (c: Composition) => JSON.stringify([
  c.edgeOrder.map((id) => { const e = c.edges[id]; return e ? [id, e.source.nodeId, e.source.portId, e.target.nodeId, e.target.portId] : [id] }),
  c.nodeOrder.map((id) => { const n = c.nodes[id]; return n ? [id, n.feedthrough, n.delay ?? null, n.ports.map((x) => [x.id, x.direction, x.domain, x.accepts ?? '', x.combine ?? ''])] : [id] }),
])
/** 구조 판정이 0-지연 순환으로 막은 연결(같은 구조면 다시 계산하지 않음). */
export function zeroDelayCycleEdges(c: Composition): ReadonlySet<EdgeId> {
  const hit = cycleCache.get(c)
  // PERF-GRAPH-01: 끝까지 얼린 구성(작품 기록·immer가 만든 것)은 바뀔 수 없다 → 같은 객체면 같은 답(서명을 다시 만들지 않음).
  // 전에는 controlAt 한 번마다 전체 구성을 JSON으로 만들어 1000노드 작품의 결과 한 바퀴가 약 1 s였다(측정 표: CURRENT_STATE PERF-GRAPH-01).
  if (hit && hit.sig === FROZEN) return hit.edges
  const frozen = isFrozenComposition(c)
  // 같은 구조에 값만 다른 판(월드 타임라인 레인이 바퀴마다 만드는 판 — 연결·포트·즉시 통과·지연 객체가 같음)은 앞 판의 답을 그대로
  if (frozen && lastFrozen && sameStructure(lastFrozen.c, c)) { cycleCache.set(c, { sig: FROZEN, edges: lastFrozen.edges }); lastFrozen = { c, edges: lastFrozen.edges }; return lastFrozen.edges }
  // Q-PERF-1: 얼지 않은 구성이라도 읽기 덩어리(withGraphScope — 결과 한 바퀴·plan) 안이면 서명·판정을 한 번만
  if (!frozen) { const v = scopedMemo(c, 'zero-delay-cycle', () => computeCycleEdges(c, hit)); if (v) return v }
  const sig = frozen ? FROZEN : cycleSignature(c)
  if (hit && hit.sig === sig) return hit.edges
  const r = analyzeExecution(c)
  const edges = new Set(r.ok ? r.edges.filter((e) => e.reasons.includes('zero-delay-cycle')).map((e) => e.edgeId) : [])
  cycleCache.set(c, { sig, edges })
  if (frozen) lastFrozen = { c, edges }
  return edges
}

/** 얼지 않은 구성의 판정(서명이 같으면 캐시) — 덩어리 안에서 한 번 */
function computeCycleEdges(c: Composition, hit: { sig: string; edges: ReadonlySet<EdgeId> } | undefined): ReadonlySet<EdgeId> {
  const sig = cycleSignature(c)
  if (hit && hit.sig === sig) return hit.edges
  const r = analyzeExecution(c)
  const edges = new Set(r.ok ? r.edges.filter((e) => e.reasons.includes('zero-delay-cycle')).map((e) => e.edgeId) : [])
  cycleCache.set(c, { sig, edges })
  return edges
}

/** 입력 포트로 들어오는 연결들(작품 순서). 0-지연 순환으로 막힌 연결은 뺀다. */
function incoming(p: Project, nodeId: NodeId, portId: string, blocked: ReadonlySet<EdgeId>) {
  const { nodes } = p.composition
  const all = edgesInto(p.composition, nodeId, portId).filter((e) => !blocked.has(e.id) && !!nodes[e.source.nodeId]) // PERF-GRAPH-01 색인(얼린 구성) — 순서·거르기는 전과 같음
  const port = nodes[nodeId]?.ports.find((x) => x.id === portId)
  return port?.combine === 'control-sum' || port?.combine === 'control-max' ? all : all.slice(0, 1)
}

/** 입력 포트의 위쪽에 있는 노드 전부와 그중 계산 못 하는 것(구조 표시·plan용, 계산과 같은 규칙). */
/**
 * throughState=false(기본, plan용): 소리 엔진이 **직접 읽는** 노드만 — 입자 시뮬레이션에서 멈춤(그 너머는 시뮬레이션 실행기가 읽음).
 * throughState=true(원인 찾기용): 상태를 거쳐 닿는 원인까지(입자의 force 입력 위쪽 바람·Mapper).
 */
export function traceControl(p: Project, nodeId: NodeId, portId: string, throughState = false): { nodes: NodeId[]; unsupported: Map<NodeId, string> } {
  const seen = new Set<NodeId>(), unsupported = new Map<NodeId, string>(), blocked = zeroDelayCycleEdges(p.composition)
  const walk = (id: NodeId, port: string) => {
    for (const e of incoming(p, id, port, blocked)) {
      const src = e!.source.nodeId
      if (seen.has(src)) continue
      seen.add(src)
      const s = controlSupport(p, src)
      if (!s.ok) { unsupported.set(src, s.reason); continue }
      // 그 노드의 조절 입력을 모두 거슬러 감(Mapper·Delay = in, 입자 시뮬레이션 = force — 상태를 거쳐 닿는 원인도 원인)
      const sn = p.composition.nodes[src]!
      // 결합 발진기는 종류가 source지만 조절 입력(coupling)이 있다 — source 검사보다 먼저(전에는 source에서 멈춰 발진기 위쪽 원인이 안 보였음, PD-01에서 찾음)
      if (isOscNode(sn)) { if (throughState) walk(src, 'coupling'); continue }
      if (sn.kind === 'source') continue
      if (isStatefulExpr(sn) || isJsBox(sn)) { if (throughState) walk(src, 'in'); continue }
      if (isSimNode(sn) || isPushNode(sn)) { if (throughState) for (const port of sn.ports) if (port.direction === 'in' && port.domain === 'control') walk(src, port.id); continue }
      // PD-01 3D 형태: 조절 입력(push·pulse·twist) + field(이어진 입자 — 입자의 force 위쪽까지)
      if (isFormNode(sn)) { if (throughState) for (const port of sn.ports) if (port.direction === 'in' && (port.domain === 'control' || port.id === 'field')) walk(src, port.id); continue }
      if (isWekNode(sn)) { for (const q of WEK_PORTS) walk(src, q); continue } // WEK-01 배운 대응: 입력 x·y 둘 다
      if (isGateNode(sn)) { walk(src, 'in'); walk(src, GATE_OPEN); continue } // #119-C 게이트: 값과 열림 둘 다 원인
      walk(src, 'in')
    }
  }
  walk(nodeId, portId)
  return { nodes: [...seen], unsupported }
}

/**
 * 시각 t(초)에 이 입력 포트로 들어오는 조절 값. 이어진 것이 없으면 0.
 * @param off "잠깐 꺼 보기"(Q-20): 이 노드들은 0을 낸다고 치고 계산 — 작품은 바꾸지 않음. 원인을 하나씩 꺼 보며 확인하는 데 씀.
 */
/** 상태를 가진 노드(실제 입자 시뮬레이션)의 지금 출력. 없으면 0 — 지어내지 않는다. */
export type LiveValues = ReadonlyMap<NodeId, number>
export function controlAt(p: Project, nodeId: NodeId, portId: string, t: number, off?: ReadonlySet<NodeId>, live?: LiveValues): number {
  const shapes = new Map<number, WindShape>()
  const memo = new Map<string, number>(), blocked = zeroDelayCycleEdges(p.composition)
  const out = (id: NodeId, at: number, depth: number): number => {
    if (depth > MAX_CONTROL_DEPTH || off?.has(id) || !controlSupport(p, id).ok) return 0
    const key = `${id}@${at}`
    const hit = memo.get(key)
    if (hit !== undefined) return hit
    const v = compute(id, at, depth)
    memo.set(key, v)
    return v
  }
  const compute = (id: NodeId, at: number, depth: number): number => {
    const n = p.composition.nodes[id]!
    if (isSimNode(n) || isPushNode(n) || isExternalInput(n) || isStatefulExpr(n) || isJsBox(n)) { const v = live?.get(id); return typeof v === 'number' && Number.isFinite(v) ? v : 0 }
    if (n.kind === 'source') {
      const seed = num(p, id, 'seed', 7)
      let shape = shapes.get(seed); if (!shape) { shape = windShape(seed); shapes.set(seed, shape) }
      return windAt(at, seed, num(p, id, 'rate', 0.5), shape)
    }
    if (isWekNode(n)) return wekRun(n.wek, WEK_PORTS.map((q) => inp(id, q, at, depth + 1))) // WEK-01: 작품 안 학습 결과로(없으면 0)
    const input = inp(id, 'in', n.kind === 'delay' ? at - (n.delay?.amount ?? 0) * CONTROL_TICK_S : at, depth + 1)
    if (n.kind === 'delay') return input
    if (isGateNode(n)) return gateOpen(n, inp(id, GATE_OPEN, at, depth + 1)) ? input : 0
    if (n.code?.lang === 'expr') return runExpr(n.code.source, input, at).value // CW-703: 글로 쓴 규칙(해석 안 되면 0)
    return input * mapperGain(p, id)
  }
  const edgeVal = (e: Edge, at: number, depth: number): number => {
    const src = e.source.nodeId
    // CW-804 결합 발진기·PD-01 3D 형태: 출력이 여럿 — 포트별 지금 값(live "id:port")
    const sn = p.composition.nodes[src]
    if (isGrooveNode(sn)) return off?.has(src) ? 0 : grooveAt(sn, e.source.portId, at)
    if (isRecordingNode(sn)) return off?.has(src) ? 0 : recordingAt(sn, at).value
    // BLEND-MAX-01(사용자 결정 11-23 ①(가)): 내장 Blender 장면의 잰 값 포트(m:<물체>:<값>) — 사이드카가 실제로 평가한 지금 값(live "id:port").
    // 계산 지원(controlSupport)은 그대로 '못 함' — 소리 엔진은 이 값을 받지 않으므로 소리 쪽 판정·이유는 전과 같다. 값을 주는 곳은 그물(mesh.ts meshStep)뿐.
    if (isOscNode(sn) || isFormNode(sn) || isBlendNode(sn)) { const v = off?.has(src) ? 0 : live?.get(`${src}:${e.source.portId}`); return typeof v === 'number' && Number.isFinite(v) ? v : 0 }
    return out(src, at, depth)
  }
  const inp = (id: NodeId, port: string, at: number, depth: number): number => {
    if (at < 0) return 0 // 시작 전
    const vals = incoming(p, id, port, blocked).map((e) => edgeVal(e!, at, depth))
    const v = !vals.length ? 0 : p.composition.nodes[id]?.ports.find((x) => x.id === port)?.combine === 'control-max' ? Math.max(...vals) : vals.reduce((a, b) => a + b, 0)
    return Number.isFinite(v) ? v : 0
  }
  return inp(nodeId, portId, t, 0)
}

/**
 * Q-20 "왜 이렇게 됐지 — 하나씩 꺼 보기"(인터뷰 3라운드): 이 노드를 0으로 치면 실제 소리 조절(FM mod)이 얼마나 바뀌나.
 * **추정이 아니라 실제 소리 엔진과 같은 계산**으로 비교한다(정해 둔 시각 t = 0.5..8초, 0.25초마다). 작품은 바꾸지 않는다.
 * reaches = 이 노드가 소리 조절 계산에 들어가는가(연결대로, 막힌 고리는 뺌). change = 평균 |차이| / 평균 |원래|(원래가 0이면 차이 자체).
 */
/** viaState(CW-306): 상태를 가진 노드(실제 입자 시뮬레이션)를 거쳐 닿음 — 지난 시각을 공식으로 다시 계산할 수 없어 숫자를 내지 않는다(지어내지 않음). */
export interface SoundEffect { reaches: boolean; voices: NodeId[]; change: number; silentWithout: boolean; viaState?: true }
export const EFFECT_TIMES: readonly number[] = Array.from({ length: 31 }, (_, i) => 0.5 + i * 0.25)
export function soundEffectOf(p: Project, nodeId: NodeId, voices: readonly NodeId[]): SoundEffect {
  const reaching = voices.filter((v) => traceControl(p, v, 'mod', true).nodes.includes(nodeId))
  if (!reaching.length) return { reaches: false, voices: [], change: 0, silentWithout: false }
  if (reaching.some((v) => traceControl(p, v, 'mod', true).nodes.some((n) => isSimNode(p.composition.nodes[n]) || isPushNode(p.composition.nodes[n]) || isExternalInput(p.composition.nodes[n]) || isStatefulExpr(p.composition.nodes[n]) || isJsBox(p.composition.nodes[n]) || isOscNode(p.composition.nodes[n])))) return { reaches: true, voices: reaching, change: 0, silentWithout: false, viaState: true }
  const off = new Set([nodeId])
  let base = 0, diff = 0, without = 0
  for (const v of reaching) for (const t of EFFECT_TIMES) {
    const a = controlAt(p, v, 'mod', t), b = controlAt(p, v, 'mod', t, off)
    base += Math.abs(a); diff += Math.abs(a - b); without += Math.abs(b)
  }
  return { reaches: true, voices: reaching, change: base > 1e-12 ? diff / base : diff, silentWithout: without < 1e-12 && base > 1e-12 }
}
