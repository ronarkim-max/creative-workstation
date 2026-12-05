/**
 * PK-04 공통 실행 계약(BUILD_SPEC §7~9 — AI 제안 [P], ADR-01 "둘 다 살리고 작품별 계산 주인을 나눔"의 구현 해석).
 * **저장 형식을 바꾸지 않는다**(v3 그대로): 지금 그래프(노드 종류·외부 잇기·effects·mock·tags)에서 **읽어 내는** 설명이다.
 * 한 작품이 앱 안에서만 도는지(W1) 외부 프로그램들이 계산하는지(MESH 등)를 같은 모양으로 말하되,
 * 누가 실제로 계산하는가(owner)·근거 등급·빠진 값(0을 지어내지 않고 null + 이유)·같은 계산 두 번·주인 없는 보내기·고리를 드러낸다.
 *
 * ASSUMPTION(Claude, 2026-11-09 — 스펙 §7 "안전한 vNext 초안"을 지금 코드에 맞춘 것, 사용자 승인 아님):
 *  - 엔진 이름: 앱 소리(AudioWorklet)·앱 그림(WebGL)·앱 계산(CPU) · td·blender·max·live·midi · mock(가짜).
 *  - 근거 등급은 스펙 이름 중 지금 판정할 수 있는 다섯: 우리 코드면 SOURCE_VERIFIED, 외부 값은 그 프로그램이 보낸 구조에 있으면
 *    RUNTIME_OBSERVED, 없으면 UNAVAILABLE, MOCK 표시는 주인·근거를 정하지 않음(6차 — 아무도 계산하지 않으면 주인 mock·UNAVAILABLE). EXPERIMENT_SUPPORTED·RECONSTRUCTED는 아직 판정 근거가 없어 쓰지 않음.
 */
import type { EffectKind, ExternalBinding, GraphNode, NodeId, Project } from '../model/types.ts'
import type { TdStructure } from './td-structure.ts'
import { controlSupport, zeroDelayCycleEdges } from './control-graph.ts'
import { isSimNode } from './particles.ts'
import { isPushNode } from './push-node.ts'
import { isFormNode } from './form3d.ts'
import { isExprPicture } from './expr-picture.ts'
import { isExprVoice } from './expr-voice.ts'
import { isFmNode } from './fm.ts'
import { isMeshRead, isMeshWrite, meshLoops, upstreamReads } from './mesh.ts'
import { liveFormIds, liveSimIds } from './sim-live.ts'
import { isOscNode } from './oscillators.ts'
import { isJsBox } from './js-box.ts'
import { isStatefulExpr } from './control-graph.ts'
import { ADAPTER_CAPS, writeAccess, type WriteConnection } from './adapter-caps.ts'

export type EngineId = 'app-audio' | 'app-gpu' | 'app-cpu' | 'td' | 'blender' | 'max' | 'live' | 'midi' | 'mic' | 'mock'
export const ENGINE_NAMES: Record<EngineId, string> = {
  'app-audio': '앱 소리(AudioWorklet)', 'app-gpu': '앱 그림(WebGL)', 'app-cpu': '앱 계산', td: 'TouchDesigner', blender: 'Blender', max: 'Max', live: 'Ableton Live', midi: 'MIDI 장치', mic: '마이크', mock: '가짜(Mock)',
}
export type EvidenceGrade = 'SOURCE_VERIFIED' | 'RUNTIME_OBSERVED' | 'EXPERIMENT_SUPPORTED' | 'RECONSTRUCTED' | 'HYPOTHESIS' | 'UNAVAILABLE'
export type Access = 'NATIVE_EDITABLE' | 'ADAPTER_ADDRESSABLE' | 'OBSERVABLE_ONLY' | 'BAKED_ONLY'
export type TimeDomain = 'audio-samples' | 'project-beats' | 'video-frames' | 'monotonic-ms' | 'external-clock'

export interface OwnerRef { engineId: EngineId; objectPath?: string; access: Access; readPermission: boolean; writePermission: boolean }
/**
 * PK-04 5차: 외부 노드만 — **앱의 책임(묶음: 받기·보내기 길)**을 계산 주인(owner = 그 프로그램)과 따로 적는다.
 * 값은 adapter-caps의 표 하나에서(어댑터 원본과 대조 시험). basis 'shape' = 받은 구조 없이 묶음 모양까지만 판정 · 'structure' = 마지막 구조로 판정.
 */
export interface BindingDuty { read: string; write: WriteConnection | null; writable: boolean; basis: 'shape' | 'structure'; why?: string; runtimeRefusals: string[] }
export type Role = 'compute' | 'read' | 'write' | 'route' | 'result'
export interface NodeContract {
  nodeId: NodeId
  label: string
  role: Role
  owner: OwnerRef
  evidence: EvidenceGrade
  /** 선언된 effects. 없으면 null(= "비결정일 수 있음" — 지어내지 않음) */
  effects: EffectKind[] | null
  time: TimeDomain
  /** 외부 노드만: 앱이 맡는 묶음(받기·보내기)의 실제 길 — 계산은 owner가 함 */
  binding?: BindingDuty
  /**
   * PK-04 3차(Codex 11-14 "SOURCE_VERIFIED가 실행 경로와 대조 안 됨"): 앱 노드만 — 앱의 결과 바퀴가 이 종류를 실제로 계산하는 길이 있나(canRun)와
   * 지금 그 길에 놓였나(runs = 결과·바깥 보내기로 닿음). 이 둘이 아니면 근거를 SOURCE_VERIFIED로 두지 않는다. 판정은 결과 바퀴가 쓰는 같은 함수(controlSupport 등).
   */
  canRun?: boolean
  /** 4차(Codex "실제 실행의 활성화 조건과 BFS가 같은가"): runs = 결과 바퀴가 바퀴마다 실제로 계산함(SimLive.step이 도는 같은 목록 — 입자·3D 형태는 결과에 닿을 때만,
   *  발진기·상태 식·자유 코드는 늘, 당겨 계산하는 조절 노드는 결과에 닿을 때만) · used = 그 값이 결과·바깥 보내기에 닿음. 둘이 다를 수 있다(돌지만 안 쓰임) */
  runs?: boolean
  used?: boolean
  /** 외부 값이 지금 없을 때: 값 null + 이유(0으로 채우지 않음) */
  value?: number | null
  missing?: string
}
export type IssueCode = 'duplicate-compute' | 'ownerless-write' | 'external-missing' | 'undeclared-effects' | 'zero-delay-cycle' | 'external-loop' | 'app-cannot-run' | 'app-not-running' | 'mock-but-runs' | 'write-unsupported'
export interface ContractIssue { code: IssueCode; level: 'block' | 'warn' | 'info'; nodeIds: NodeId[]; text: string }
export interface ExecutionContract { nodes: NodeContract[]; owners: Partial<Record<EngineId, NodeId[]>>; issues: ContractIssue[] }

/** 지금 받은 것: 프로그램마다 구조(없으면 null) · 받기 노드마다 지금 값(없으면 null) */
export interface Observed {
  structures?: Partial<Record<'td' | 'blender' | 'max' | 'live', TdStructure | null>>
  values?: ReadonlyMap<NodeId, number | null>
}

export function engineOfBinding(b: ExternalBinding): EngineId {
  return b.program === 'td' || b.program === 'td-par' ? 'td' : b.program === 'ableton' ? 'live' : b.program === 'pd' ? 'app-audio' : b.program // PD-OUT-01: 앱 안 Pd는 음악 처리기(앱 소리 스레드)
}
function ownerOf(n: GraphNode, structure?: TdStructure | null): { owner: OwnerRef; role: Role; time: TimeDomain; binding?: BindingDuty } {
  // PK-04 6차(EXTERNAL-BASE-01, 11-16 "mock가 존재하면 안되니까 … 외부 워크스테이션에 기반"): MOCK 표시는 **주인을 정하지 않는다** —
  // 주인은 실제로 계산하는 것(외부에 잇혔으면 그 프로그램, 앱 결과 바퀴가 계산하면 그 앱 엔진). 아무도 계산하지 않을 때만 'mock'(아래 executionContract에서)
  if (n.external) {
    const engineId = engineOfBinding(n.external), write = isMeshWrite(n) || n.kind === 'external'
    const role: Role = n.kind === 'source' || isMeshRead(n) ? 'read' : write ? 'write' : 'compute'
    // 5차(Codex 4차 "권한을 프로그램 종류로 정함"): 쓰기 권한·접근은 프로그램 종류가 아니라 **그 값에 대한 어댑터의 실제 쓰기 규칙**(adapter-caps 표 —
    // TD _apply_set · Blender apply_blender_set · Max applyTo · Live target/applySet)으로. 받은 구조가 있으면 그 구조로(식·드라이버 값·빛 단계·UI 아닌 상자는 쓰기 아님)
    const w = writeAccess(n.external, structure), cap = ADAPTER_CAPS[n.external.program]
    const access: Access = w.ok ? 'ADAPTER_ADDRESSABLE' : 'OBSERVABLE_ONLY'
    const binding: BindingDuty = { read: cap.read, write: w.via, writable: w.ok, basis: w.basis, ...(w.why ? { why: w.why } : {}), runtimeRefusals: w.ok ? [...(cap.write?.runtimeRefusals ?? [])] : [] }
    // 그 프로그램의 시계(Live 박·TD/Blender 프레임)는 우리가 받은 시각으로만 안다 — 원래 발생 시각이라고 하지 않음(§9)
    return { owner: { engineId, objectPath: n.external.path, access, readPermission: true, writePermission: role === 'write' && w.ok }, role, time: 'external-clock', binding }
  }
  if (n.kind === 'mapping') return { owner: { engineId: 'app-cpu', access: 'NATIVE_EDITABLE', readPermission: true, writePermission: true }, role: 'route', time: 'monotonic-ms' }
  if (n.kind === 'output') return { owner: { engineId: 'app-cpu', access: 'NATIVE_EDITABLE', readPermission: true, writePermission: false }, role: 'result', time: 'monotonic-ms' }
  const engineId: EngineId = n.kind === 'audio' ? 'app-audio' : n.kind === 'visual' ? 'app-gpu' : 'app-cpu'
  return { owner: { engineId, access: 'NATIVE_EDITABLE', readPermission: true, writePermission: true }, role: 'compute', time: n.kind === 'audio' ? 'audio-samples' : n.kind === 'visual' ? 'video-frames' : 'monotonic-ms' }
}

/** 앱 결과 바퀴가 이 노드를 계산하는 길(결과 바퀴·소리 엔진·그림이 쓰는 같은 판정) — 없으면 이유 */
function appRunPath(p: Project, id: NodeId, n: GraphNode): { ok: true } | { ok: false; why: string } {
  if (n.kind === 'output' || n.kind === 'mapping') return { ok: true }
  if (n.kind === 'audio') return isFmNode(n) || isExprVoice(n) ? { ok: true } : { ok: false, why: '이 소리 노드는 앱 소리 엔진이 계산하는 종류(FM·식 소리)가 아니에요' }
  if (n.kind === 'visual') return isSimNode(n) || isPushNode(n) || isFormNode(n) || isExprPicture(n) ? { ok: true } : { ok: false, why: '이 그림 노드는 앱 결과 화면이 계산하는 종류(입자·밀어내기 장·3D 형태·식 그림)가 아니에요' }
  const c = controlSupport(p, id)
  return c.ok ? { ok: true } : { ok: false, why: c.reason }
}
/** 결과 바퀴(SimLive.step)가 이 노드를 실제로 바퀴마다 계산하나 — step이 쓰는 같은 목록·판정. 그 밖(소리·당겨 계산하는 조절)은 결과·바깥에 닿을 때만 */
function computedEachTick(p: Project, id: NodeId, n: GraphNode, used: boolean): boolean {
  if (isSimNode(n)) return liveSimIds(p).includes(id)
  if (isFormNode(n)) return liveFormIds(p).includes(id)
  if (isOscNode(n) || isStatefulExpr(n) || isJsBox(n)) return true
  return used
}
/** 결과·바깥 보내기(외부 쓰기)로 닿나 — 닿지 않는 앱 노드는 지금 아무도 그 값을 쓰지 않는다 */
function reachesSink(p: Project, id: NodeId): boolean {
  const { nodes, edges, edgeOrder } = p.composition, seen = new Set([id]), queue = [id]
  const sink = (x: GraphNode | undefined) => !!x && (x.kind === 'output' || isMeshWrite(x) || (!!x.external && x.kind === 'external'))
  if (sink(nodes[id])) return true
  while (queue.length) {
    const cur = queue.shift()!
    for (const eid of edgeOrder) { const e = edges[eid]; if (!e || e.source.nodeId !== cur || seen.has(e.target.nodeId)) continue; if (sink(nodes[e.target.nodeId])) return true; seen.add(e.target.nodeId); queue.push(e.target.nodeId) }
  }
  return false
}

const structureKey = (e: EngineId): 'td' | 'blender' | 'max' | 'live' | null => (e === 'td' || e === 'blender' || e === 'max' || e === 'live' ? e : null)

export function executionContract(p: Project, observed: Observed = {}): ExecutionContract {
  const c = p.composition, nodes: NodeContract[] = [], issues: ContractIssue[] = [], owners: Partial<Record<EngineId, NodeId[]>> = {}
  for (const id of c.nodeOrder) {
    const n = c.nodes[id]
    if (!n) continue
    const key = n.external ? structureKey(engineOfBinding(n.external)) : null
    const { owner, role, time, binding } = ownerOf(n, key ? observed.structures?.[key] : undefined)
    let evidence: EvidenceGrade = 'SOURCE_VERIFIED'
    const entry: NodeContract = { nodeId: id, label: n.label, role, owner, evidence, effects: n.effects ? [...n.effects] : null, time, ...(binding ? { binding } : {}) }
    if (n.external && key) {
      const s = observed.structures?.[key]
      const found = s?.ops.some((o) => o.path === n.external!.path)
      if (s === undefined) { evidence = 'UNAVAILABLE'; entry.missing = `${ENGINE_NAMES[owner.engineId]}의 구조를 아직 받지 않았어요` }
      else if (s === null) { evidence = 'UNAVAILABLE'; entry.missing = `${ENGINE_NAMES[owner.engineId]}가 이어져 있지 않아요` }
      else if (!found) { evidence = 'UNAVAILABLE'; entry.missing = `${ENGINE_NAMES[owner.engineId]} 구조에 ${n.external.path}가 없어요(지워졌거나 다른 파일)` }
      else evidence = 'RUNTIME_OBSERVED' // 6차: 근거는 실제로 받은 구조로(MOCK 표시와 무관 — 표시가 틀리면 아래 mock-label 알림)
    } else if (n.external && (owner.engineId === 'midi' || owner.engineId === 'mic')) evidence = 'UNAVAILABLE' // 구조가 없음 — 값을 받았을 때만 관찰(아래)
    if (role === 'read') {
      const v = observed.values?.get(id)
      entry.value = typeof v === 'number' && Number.isFinite(v) ? v : null
      if (entry.value === null && !entry.missing) entry.missing = '지금 받은 값이 없어요(0으로 채우지 않음 — 이 값에 기대는 보내기는 쉰다)'
      // 독립 검토 #5: 값이 없으면 그 받기를 '실행 중 관찰'이라고 하지 않음 · MIDI는 값을 받았을 때만 관찰
      if (entry.value === null) evidence = 'UNAVAILABLE'
      else if (owner.engineId === 'midi' || owner.engineId === 'mic') evidence = 'RUNTIME_OBSERVED'
    }
    // 쓰기 노드의 RUNTIME_OBSERVED = "그 경로가 받은 구조에 있음"까지(쓰기가 실제로 적용됐다는 뜻 아님 — 그것은 PK-18 거래의 committed)
    if (!n.external) {
      const path = appRunPath(p, id, n), used = reachesSink(p, id)
      entry.canRun = path.ok; entry.used = path.ok && used; entry.runs = path.ok && computedEachTick(p, id, n, used)
      if (!path.ok) {
        evidence = 'UNAVAILABLE'; entry.missing = path.why
        if (n.mock) { entry.owner = { engineId: 'mock', access: 'NATIVE_EDITABLE', readPermission: true, writePermission: false }; entry.missing = `${path.why} — 앱도 바깥 프로그램도 계산하지 않아요(MOCK 표시 그대로)` }
        issues.push({ code: 'app-cannot-run', level: 'warn', nodeIds: [id], text: `${n.label}: ${path.why} — 앱이 계산한다고 하지 않아요` })
      } else if (!used) issues.push({ code: 'app-not-running', level: 'info', nodeIds: [id], text: entry.runs ? `${n.label}: 결과·바깥 보내기로 닿지 않아 값이 쓰이지 않아요(상태가 이어지는 노드라 바퀴마다 계산은 돎)` : `${n.label}: 결과·바깥 보내기로 닿지 않아 지금은 계산되지 않아요(이으면 계산)` })
      // 6차: MOCK 표시가 있는데 앱이 실제로 계산함 → 표시가 틀렸다고 알림(주인·근거는 실제대로 — 숨기지도 낮추지도 않음)
      if (n.mock && path.ok) issues.push({ code: 'mock-but-runs', level: 'info', nodeIds: [id], text: `${n.label}: MOCK 표시가 있지만 ${ENGINE_NAMES[entry.owner.engineId]}이(가) 실제로 계산해요 — 표시가 틀림(주인·근거는 실제대로)` })
    } else if (n.mock) issues.push({ code: 'mock-but-runs', level: 'info', nodeIds: [id], text: `${n.label}: MOCK 표시가 있지만 주인은 ${ENGINE_NAMES[owner.engineId]} — 근거는 받은 구조·값으로 정함` })
    entry.evidence = evidence
    nodes.push(entry)
    ;(owners[entry.owner.engineId] ??= []).push(id)
    if (role === 'write' && binding && !binding.writable) issues.push({ code: 'write-unsupported', level: 'warn', nodeIds: [id], text: `${n.label}: 보내기인데 어댑터가 이 값을 바꾸지 않아요 — ${binding.why ?? '쓰는 길이 없어요'}` })
    if (entry.missing && n.external) issues.push({ code: 'external-missing', level: 'warn', nodeIds: [id], text: `${n.label}: ${entry.missing}` })
    if (entry.effects === null && role === 'compute' && entry.owner.engineId !== 'mock') issues.push({ code: 'undeclared-effects', level: 'info', nodeIds: [id], text: `${n.label}: 무엇을 하는지(effects) 선언이 없어 다시 돌려도 같은지 몰라요` })
  }
  issues.push(...duplicates(p), ...ownerless(p), ...cycles(p))
  return { nodes, owners, issues }
}

/**
 * 같은 계산 두 번(DEDUP, CW-EXT-ROLE-DEDUP 승인): ① 앱 노드가 'from-<프로그램>'(그 프로그램 계산을 옮김)인데 같은 작품이 그 프로그램에도
 * 값을 보내 그 프로그램이 직접 계산하게 함 ② 같은 식·같은 입력의 앱 노드가 둘.
 * ①은 5차(Codex 4차 "중복 계산 판정 오탐")에서 **그래프로 확인할 수 있는 만큼** 좁힘: 그 보내기가 옮긴 계산과 같은 값에서 나올 때만 —
 * 보내기가 옮긴 계산의 뒤에 있거나(앱이 계산한 것을 그 프로그램에 다시 보냄) 둘이 같은 앞 노드를 거슬러 공유할 때. 전에는 그 프로그램으로 가는
 * 보내기가 **하나라도** 있으면 알렸다 — 외부 작품(Max·Blender로 보냄)에 입력 없이 들인 Max 규칙·Blender 원리 노드도 "두 번"으로 잡혔다(오탐).
 * 그 보내기가 실제로 그 프로그램 안의 같은 계산의 입력 상자인지는 그래프만으로 모름 → 여전히 단정하지 않고 "그럴 수 있음".
 */
function duplicates(p: Project): ContractIssue[] {
  const c = p.composition, out: ContractIssue[] = []
  const up = new Map<NodeId, Set<NodeId>>()
  const ancestors = (id: NodeId): Set<NodeId> => {
    const hit = up.get(id); if (hit) return hit
    const seen = new Set<NodeId>(), queue = [id]
    while (queue.length) { const cur = queue.shift()!; for (const eid of c.edgeOrder) { const e = c.edges[eid]; if (!e || e.target.nodeId !== cur || seen.has(e.source.nodeId)) continue; seen.add(e.source.nodeId); queue.push(e.source.nodeId) } }
    up.set(id, seen); return seen
  }
  const writes = c.nodeOrder.map((id) => c.nodes[id]).filter(isMeshWrite)
  for (const id of c.nodeOrder) {
    const n = c.nodes[id]!
    const from = n.tags?.find((t) => t.startsWith('from-'))?.slice(5)
    const engine = from === 'max' ? 'max' : from === 'td' ? 'td' : from === 'blender' ? 'blender' : from === 'live' || from === 'ableton' ? 'live' : null
    if (!engine || n.external) continue
    const mine = ancestors(id)
    const same = writes.filter((w) => engineOfBinding(w.external) === engine).filter((w) => { const a = ancestors(w.id); return a.has(id) || [...mine].some((x) => a.has(x)) })
    if (same.length) out.push({ code: 'duplicate-compute', level: 'warn', nodeIds: [id], text: `${n.label}: ${ENGINE_NAMES[engine]}에서 옮긴 계산을 앱이 돌리는데, 같은 값에서 나온 보내기가 ${ENGINE_NAMES[engine]}에도 가요(${same.map((w) => w.label).join(', ')}) — 그 값이 이 계산의 입력이면 ${ENGINE_NAMES[engine]}에서도 같은 계산을 해 두 번일 수 있어요` })
  }
  const sig = new Map<string, NodeId[]>()
  for (const id of c.nodeOrder) {
    const n = c.nodes[id]!
    if (!n.code || n.external) continue
    const inputs = c.edgeOrder.map((e) => c.edges[e]!).filter((e) => e.target.nodeId === id).map((e) => `${e.source.nodeId}.${e.source.portId}>${e.target.portId}`).sort().join(',')
    if (!inputs) continue
    const k = `${n.code.source.replace(/\s+/g, '')}|${inputs}`
    sig.set(k, [...(sig.get(k) ?? []), id])
  }
  for (const ids of sig.values()) if (ids.length > 1) out.push({ code: 'duplicate-compute', level: 'warn', nodeIds: ids, text: `같은 식·같은 입력이 ${ids.length}번 계산돼요: ${ids.map((i) => c.nodes[i]!.label).join(', ')}` })
  return out
}

/** 주인 없는 보내기: 외부로 보내는데 거슬러 올라가도 들어오는 값이 하나도 없음(보낼 것이 없음 — 0을 보내지 않고 쉰다) */
function ownerless(p: Project): ContractIssue[] {
  const c = p.composition, out: ContractIssue[] = []
  for (const id of c.nodeOrder) {
    const n = c.nodes[id]
    if (!isMeshWrite(n)) continue
    const fed = c.edgeOrder.some((e) => c.edges[e]!.target.nodeId === id)
    if (!fed) out.push({ code: 'ownerless-write', level: 'warn', nodeIds: [id], text: `${n.label}: 들어오는 값이 없어 아무것도 보내지 않아요` })
    else if (!upstreamReads(p, id).length && !c.edgeOrder.some((e) => c.edges[e]!.target.nodeId === id && !c.nodes[c.edges[e]!.source.nodeId]?.external)) out.push({ code: 'ownerless-write', level: 'warn', nodeIds: [id], text: `${n.label}: 값을 만드는 곳(받기·앱 계산)이 거슬러 올라가도 없어요` })
  }
  return out
}

/** 고리: 앱 안 0-지연 고리는 막힘(기존 판정 그대로) · 외부 프로그램을 도는 고리는 경로 지연이 있는 동적 계 — 막지 않고 알림(§9) */
function cycles(p: Project): ContractIssue[] {
  const out: ContractIssue[] = []
  const z = zeroDelayCycleEdges(p.composition)
  if (z.size) {
    const ids = [...new Set([...z].flatMap((e) => { const x = p.composition.edges[e]; return x ? [x.source.nodeId, x.target.nodeId] : [] }))]
    out.push({ code: 'zero-delay-cycle', level: 'block', nodeIds: ids, text: '앱 안에서 지연 없이 도는 고리가 있어 실행하지 않아요(지연 노드를 넣으면 됨)' })
  }
  for (const loop of meshLoops(p)) out.push({ code: 'external-loop', level: 'info', nodeIds: [], text: `${loop.join(' → ')} 고리: 프로그램 사이 지연이 있는 되먹임 — 세기(loop gain)·지연은 실제로 재야 알아요` })
  return out
}

/** 한 줄 요약(구조 화면·보고용): 엔진별 노드 수 */
export function ownerSummary(k: ExecutionContract): string {
  return (Object.entries(k.owners) as [EngineId, NodeId[]][]).map(([e, ids]) => `${ENGINE_NAMES[e]} ${ids.length}`).join(' · ')
}
