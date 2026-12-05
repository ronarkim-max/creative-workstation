/**
 * MESH-01 (사용자 2026-11-08 16:36): "애초에 앱 입자라는 걸 없애고 모든 거를 맥스, 터치 디자이너, 블렌더, 에이블톤으로 만들게 하자.
 * 그리고 그 경로가 한 가지만 있는 게 아니라 에이블톤이 터치 디자이너를 움직였다가 터치 디자이너가 맥스를 움직였다가 맥스가 블렌더를
 * 움직였다가 블렌더가 터치 디자이너를 움직였다가 이런 식으로 서로서로 상호작용할 수 있게".
 *
 * 앱은 그림·소리를 만들지 않는다. 작품 구조 = 네 프로그램 사이의 잇기 그물:
 *   받기 노드(source · external-read): 그 프로그램이 **실제로 계산한/가진** 값 하나(TD CHOP 채널 · Max UI 상자 · Blender 값 · Live 값)
 *   법칙 노드(우리 식 expr): 받은 값을 어떻게 바꿔 넘길지 — 사람·AI가 글로 고침
 *   보내기 노드(external · external-write): 다른 프로그램의 값 하나를 바꿈(TD /cw_probe 값 · Max 숫자 상자 · Blender 값 · Live 값)
 * 고리는 앱 그래프 안에서가 아니라 **프로그램을 지나서** 닫힌다(보내기 → 그 프로그램이 계산 → 받기). 그래서 앱 그래프는 고리 없이 늘 계산되고,
 * 한 바퀴는 프로그램들의 실제 시간(보내기 10번/초 · 각 프로그램의 반응)만큼 걸린다 — 숨은 0-지연 되먹임 없음.
 *
 * ASSUMPTION(Claude, 사용자 "구현 방식은 Claude가 정함"): 첫 그물의 길(아래 meshChoice)은 받은 구조에서 이을 수 있는 첫 것으로 고른 시작점.
 * 사람은 구조에서 받기·보내기·법칙을 더하고 지우고 바꾼다(같은 노드·잇기·실행 취소).
 */
import { expectFrom } from './target-resolve.ts' // I119-B: 잇는 순간 본 대상의 모습(다시 열 때 대조)
import type { ExternalBinding, GraphNode, NodeId, Project } from '../model/types.ts'
import type { Op } from '../model/commands.ts'
import type { TdOp, TdStructure } from './td-structure.ts'
import { exprNode } from './templates.ts'
import { controlAt, traceControl, type LiveValues } from './control-graph.ts'
import { maxRule } from './max-to-expr.ts'
import { externalBlender } from './external-blender.ts'
import { EMBEDDED_BLENDER_MISSING, driveId, embeddedChoice, normalizedLaw, type EmbeddedChoice, type EmbeddedScene } from './mesh-embed.ts'
import { isBlendNode } from '../model/blend.ts'
import { meshEval, type RawAt } from './mesh-eval.ts'

/** PD-OUT-01: 'pd' = 앱 안 Pd 트랙의 [s cw_out_…] — 그물에서는 받기만(쓰는 길 없음 · Pd로는 [r 이름] 잇기) */
export type MeshProgram = 'live' | 'td' | 'max' | 'blender' | 'pd'
export const MESH_NAMES: Record<MeshProgram, string> = { live: 'Ableton Live', td: 'TouchDesigner', max: 'Max', blender: 'Blender', pd: '앱 안 Pd' }
/** MIDI 장치(PD-12 GAP-025)는 프로그램이 아니라 그물(mesh)에 들지 않는다 — mesh 읽기·쓰기 노드에는 오지 않음(isMeshRead가 mesh 태그만) */
export const programOf = (b: ExternalBinding): MeshProgram => b.program === 'ableton' ? 'live' : b.program === 'td' || b.program === 'td-par' ? 'td' : b.program === 'midi' || b.program === 'mic' ? 'live' : b.program
export const MESH_TAG = 'mesh'
export const VALUE_PORT = 'value'

const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const range = (lo: number, hi: number) => {
  const a = num(lo) ? lo : 0, b = num(hi) && hi !== a ? hi : a + 1, w = Math.abs(b - a) || 1
  return [{ id: 'lo', label: '이 값을 0으로', base: a, min: Math.min(a, b) - w, max: Math.max(a, b) + w }, { id: 'hi', label: '이 값을 1로', base: b, min: Math.min(a, b) - w, max: Math.max(a, b) + w }]
}

/** 받기: 그 프로그램의 값 하나 → 0..1(이 값을 0으로·1로 — 넘어도 자르지 않음, 법칙이 정함) */
export function readNode(id: NodeId, b: ExternalBinding, label: string, lo: number, hi: number): GraphNode {
  return { id, kind: 'source', label: `${MESH_NAMES[programOf(b)]}에서 받기: ${label}`.slice(0, 120), mock: false, effects: ['external-read'], tags: [MESH_TAG, 'read'], external: b,
    ports: [{ id: VALUE_PORT, label: '값', direction: 'out', domain: 'control' }], params: range(lo, hi), feedthrough: [] }
}
/** 보내기: 들어온 값(그 프로그램 단위 그대로)을 그 프로그램의 값 하나로 */
export function writeNode(id: NodeId, b: ExternalBinding, label: string): GraphNode {
  return { id, kind: 'external', label: `${MESH_NAMES[programOf(b)]}로 보내기: ${label}`.slice(0, 120), mock: false, effects: ['external-write'], tags: [MESH_TAG, 'write'], external: b,
    ports: [{ id: 'in', label: '값', direction: 'in', domain: 'control', accepts: 'multi', combine: 'control-sum' }], params: [] }
}
export const isMeshRead = (n: GraphNode | undefined): n is GraphNode & { external: ExternalBinding } => !!n && n.kind === 'source' && !!n.external && !!n.effects?.includes('external-read') && !!n.tags?.includes(MESH_TAG)
export const isMeshWrite = (n: GraphNode | undefined): n is GraphNode & { external: ExternalBinding } => !!n && n.kind === 'external' && !!n.external && !!n.effects?.includes('external-write')
export function normalizedRead(n: GraphNode, raw: number): number {
  const lo = n.params.find((x) => x.id === 'lo')?.base ?? 0, hi = n.params.find((x) => x.id === 'hi')?.base ?? 1
  return hi === lo ? 0 : (raw - lo) / (hi - lo)
}

/** 한 바퀴: 받은 값들(받기 노드 id → 받은 그대로) → 보내기마다 보낼 값(법칙대로). 받지 못한 받기는 0이 아니라 **빠짐**(그 보내기는 안 보냄 — 지어내지 않음) */
/**
 * AI-XBUILD-MUST-01: 앱 계산이 먹이는 보내기(태그 APP_FED_TAG — 첫 짓기의 Max 보내기)는 받기 없이도 보낸다 — 값 = 결과 바퀴가 지금 쓰는 값
 * (appLive: SimLive의 지금 상태 값 + 그 시각). 위쪽에 아직 계산 못 하는 노드가 있거나 appLive가 없으면 보내지 않는다(0을 지어내지 않음).
 */
export const APP_FED_TAG = 'app-fed'
export interface MeshSend { nodeId: NodeId; binding: ExternalBinding; value: number; /** #119-C 이 값에 실제로 쓰인 받기(합류 우선순위면 고른 길만) */ from?: NodeId[]; /** 받기마다 읽은 그물 시각(초 — 지연이면 앞) */ fromAt?: Record<NodeId, number> }
/** MESH-EMBED-01: 그물이 앱 안 Blender 장면 노드의 노출 GN 입력 하나를 모는 값(실시간 값 — 작품 값·Undo 기록은 그대로) */
export interface BlendDrive { nodeId: NodeId; port: string; value: number; from?: NodeId[]; fromAt?: Record<NodeId, number> }
export interface MeshPlan { sends: MeshSend[]; drives: BlendDrive[]; /** 보내기마다 쉰 이유(값 없음·게이트 닫힘·지연 채우는 중·계산 못 함) */ rests: Map<NodeId, { why: string; closed: boolean }>; gates: Map<NodeId, boolean> }
export function meshStep(p: Project, raw: ReadonlyMap<NodeId, number>, t: number, appLive?: { live: LiveValues; t: number }, blendNow?: ReadonlyMap<string, number>): MeshSend[] {
  return meshPlan(p, (id, at) => (Math.abs(at - t) < 1e-9 ? raw.get(id) : undefined), t, appLive, blendNow).sends.map(({ from: _f, fromAt: _a, ...x }) => x)
}
/** #119-C: rawAt = 받기 값의 시각 기록(지연 노드가 앞의 값을 읽음 — mesh-eval ReadHistory) */
export function meshPlan(p: Project, rawAt: RawAt, t: number, appLive?: { live: LiveValues; t: number }, blendNow?: ReadonlyMap<string, number>): MeshPlan {
  const c = p.composition, sends: MeshSend[] = [], drives: BlendDrive[] = [], rests: MeshPlan['rests'] = new Map(), gates = new Map<NodeId, boolean>()
  for (const id of c.nodeOrder) {
    const n = c.nodes[id]
    if (!isMeshWrite(n)) continue
    const feeds = upstreamReads(p, id), blends = upstreamBlendMeasures(p, id)
    if (!feeds.length && !blends.length && n.tags?.includes(APP_FED_TAG)) {
      const tr = appLive ? traceControl(p, id, 'in') : null
      if (!appLive || !tr || !tr.nodes.length || tr.unsupported.size) continue
      const v = controlAt(p, id, 'in', appLive.t, undefined, appLive.live)
      if (Number.isFinite(v)) sends.push({ nodeId: id, binding: n.external, value: v })
      continue
    }
    if (!feeds.length && !blends.length) continue
    const fedNow = n.tags?.includes(APP_FED_TAG) && appLive ? appLive : null
    const r = meshEval(p, id, 'in', { rawAt, now: t, normalize: normalizedRead, isRead: isMeshRead, blendNow, appLive: fedNow?.live, gates })
    if (r.k === 'v' && Number.isFinite(r.v)) sends.push({ nodeId: id, binding: n.external, value: r.v, from: r.src, ...(r.srcAt ? { fromAt: r.srcAt } : {}) })
    else rests.set(id, { why: r.k === 'v' ? '값이 수가 아님' : r.why, closed: r.k === 'closed' })
  }
  // MESH-EMBED-01: 앱 안 Blender 장면 노드의 노출 입력 중 그물(받기·잰 값)이 먹이는 것 — 같은 계산(meshEval)으로, 값이 없으면 쉼(지어내지 않음)
  for (const d of meshDrivenPorts(p)) {
    const r = meshEval(p, d.nodeId, d.port, { rawAt, now: t, normalize: normalizedRead, isRead: isMeshRead, blendNow, gates })
    if (r.k === 'v' && Number.isFinite(r.v)) drives.push({ nodeId: d.nodeId, port: d.port, value: r.v, from: r.src, ...(r.srcAt ? { fromAt: r.srcAt } : {}) })
    else rests.set(driveId(d.nodeId, d.port), { why: r.k === 'v' ? '값이 수가 아님' : r.why, closed: r.k === 'closed' })
  }
  return { sends, drives, rests, gates }
}

/**
 * BLEND-MAX-01(사용자 결정 11-23 08:12 ①(가) "그물이 Blender 값 읽기"): 내장 Blender 장면 노드의 잰 값 포트(`m:<물체>:<값>` — model/blend measurePort)에서
 * 이 보내기로 연결대로 닿는 것. 그물 받기·장면 노드에서 멈춤(장면 노드의 입력은 잇기·작품 값이 모는 것 — 그물 계산이 아님).
 * 값은 앱이 지어내지 않는다: 사이드카가 실제로 평가한 지금 값(blendNow, 키 = blendKey)이 있을 때만 보낸다.
 */
export interface BlendFeed { nodeId: NodeId; port: string }
export const blendKey = (b: BlendFeed) => `${b.nodeId}:${b.port}`
export const isMeasurePortId = (port: string) => port.startsWith('m:') && port.lastIndexOf(':') > 2
/** `m:<물체>:<값>` → 물체·값(물체 이름에 ':'가 있어도 — 값 이름은 마지막 ':' 뒤) */
export function parseMeasurePort(port: string): { object: string; measure: string } | null {
  if (!isMeasurePortId(port)) return null
  const k = port.lastIndexOf(':')
  return { object: port.slice(2, k), measure: port.slice(k + 1) }
}
export function upstreamBlendMeasures(p: Project, id: NodeId): BlendFeed[] {
  const c = p.composition, seen = new Set<NodeId>(), out: BlendFeed[] = [], got = new Set<string>()
  const walk = (node: NodeId) => {
    for (const eid of c.edgeOrder) {
      const e = c.edges[eid]!; if (e.target.nodeId !== node) continue
      const s = e.source.nodeId, sn = c.nodes[s]
      if (isBlendNode(sn)) { if (isMeasurePortId(e.source.portId)) { const f = { nodeId: s, port: e.source.portId }, k = blendKey(f); if (!got.has(k)) { got.add(k); out.push(f) } } continue }
      if (seen.has(s)) continue; seen.add(s)
      if (!isMeshRead(sn)) walk(s)
    }
  }
  walk(id)
  return out
}
/** 장면 노드의 한 입력 포트로 연결대로 닿는 그물 받기·잰 값(장면 노드·받기에서 멈춤) */
export function upstreamOfPort(p: Project, nodeId: NodeId, port: string): { reads: NodeId[]; blends: BlendFeed[] } {
  const c = p.composition, seen = new Set<NodeId>(), reads: NodeId[] = [], blends: BlendFeed[] = [], got = new Set<string>()
  const visit = (s: NodeId, sp: string) => {
    const sn = c.nodes[s]
    if (isBlendNode(sn)) { if (isMeasurePortId(sp)) { const f = { nodeId: s, port: sp }, k = blendKey(f); if (!got.has(k)) { got.add(k); blends.push(f) } } return }
    if (seen.has(s)) return; seen.add(s)
    if (isMeshRead(sn)) { reads.push(s); return }
    for (const eid of c.edgeOrder) { const e = c.edges[eid]!; if (e.target.nodeId === s) visit(e.source.nodeId, e.source.portId) }
  }
  for (const eid of c.edgeOrder) { const e = c.edges[eid]!; if (e.target.nodeId === nodeId && e.target.portId === port) visit(e.source.nodeId, e.source.portId) }
  return { reads, blends }
}
/** MESH-EMBED-01: 그물이 모는 장면 입력(노출 입력 포트 중 위쪽에 그물 받기나 잰 값이 있는 것 — 앱 노드만 이어진 입력은 그물이 아님) */
export function meshDrivenPorts(p: Project): { nodeId: NodeId; port: string; reads: NodeId[]; blends: BlendFeed[] }[] {
  const c = p.composition, out: { nodeId: NodeId; port: string; reads: NodeId[]; blends: BlendFeed[] }[] = []
  for (const id of c.nodeOrder) {
    const n = c.nodes[id]; if (!isBlendNode(n)) continue
    for (const x of n.blend.exposed) { const u = upstreamOfPort(p, id, x.param); if (u.reads.length || u.blends.length) out.push({ nodeId: id, port: x.param, ...u }) }
  }
  return out
}
/** 이 보내기의 위쪽에 내장 Blender 잰 값·그물 받기 말고 앱이 따라 계산할 수 없는 노드가 있으면 그 이유(없으면 null) — 그물이 0을 섞어 보내지 않게 */
export function meshFeedGap(p: Project, id: NodeId): string | null {
  for (const [nid, why] of traceControl(p, id, 'in').unsupported) if (!isBlendNode(p.composition.nodes[nid])) return why
  return null
}

/** 이 노드가 연결대로 그물 보내기(바깥 프로그램 쓰기)에 닿는가 — 그 자신이 보내기여도(결과가 아니라 바깥으로 가는 길) */
export function reachesMeshWrite(p: Project, id: NodeId): boolean {
  const c = p.composition, seen = new Set<NodeId>([id]), queue = [id]
  while (queue.length) {
    const at = queue.shift()!
    if (isMeshWrite(c.nodes[at])) return true
    for (const eid of c.edgeOrder) { const e = c.edges[eid]; if (e && e.source.nodeId === at && !seen.has(e.target.nodeId)) { seen.add(e.target.nodeId); queue.push(e.target.nodeId) } }
  }
  return false
}
/** 이 보내기가 거슬러 닿는 받기들(연결대로) */
export function upstreamReads(p: Project, id: NodeId): NodeId[] {
  const c = p.composition, seen = new Set<NodeId>(), reads: NodeId[] = []
  const walk = (node: NodeId) => {
    for (const eid of c.edgeOrder) {
      const e = c.edges[eid]!; if (e.target.nodeId !== node) continue
      const s = e.source.nodeId; if (seen.has(s)) continue; seen.add(s)
      if (isMeshRead(c.nodes[s])) reads.push(s); else if (!isBlendNode(c.nodes[s])) walk(s) // MESH-EMBED-01: 장면 노드에서 멈춤(그 뒤는 Blender 평가 — 잰 값이 받기)
    }
  }
  walk(id)
  return reads
}

/** 프로그램을 지나 닫히는 고리(보내기 X → 같은 프로그램 받기 → … → X): 구조 화면·판에 보여 줄 것 */
export function meshLoops(p: Project): MeshProgram[][] {
  const c = p.composition, edgesP = new Map<MeshProgram, Set<MeshProgram>>()
  const add = (from: MeshProgram, to: MeshProgram) => { if (!edgesP.has(from)) edgesP.set(from, new Set()); edgesP.get(from)!.add(to) }
  for (const id of c.nodeOrder) {
    const n = c.nodes[id]; if (!isMeshWrite(n)) continue
    const to = programOf(n.external)
    for (const r of upstreamReads(p, id)) add(programOf(c.nodes[r]!.external!), to)
    if (upstreamBlendMeasures(p, id).length) add('blender', to) // MESH-EMBED-01: 앱 안 Blender 잰 값 → 이 프로그램
  }
  for (const d of meshDrivenPorts(p)) { for (const r of d.reads) add(programOf(c.nodes[r]!.external!), 'blender'); if (d.blends.length) add('blender', 'blender') }
  const loops: MeshProgram[][] = [], keyOf = (l: MeshProgram[]) => { const i = l.indexOf([...l].sort()[0]!); return [...l.slice(i), ...l.slice(0, i)].join('>') }, seen = new Set<string>()
  const dfs = (start: MeshProgram, at: MeshProgram, path: MeshProgram[]) => {
    for (const nx of edgesP.get(at) ?? []) {
      if (nx === start) { const k = keyOf(path); if (!seen.has(k)) { seen.add(k); loops.push([...path]) } continue }
      if (!path.includes(nx) && path.length < 6) dfs(start, nx, [...path, nx])
    }
  }
  for (const s of edgesP.keys()) dfs(s, s, [s])
  return loops
}

// ---- 첫 그물(받은 실제 구조에서) ----
export interface MeshInputs { td: TdStructure | null; blender: TdStructure | null; ableton: TdStructure | null; max: TdStructure | null; /** MESH-EMBED-01: 작품에 든 앱 안 Blender 장면(있으면 Blender 몫은 이것 — 따로 설치한 Blender보다 먼저) */ embedded?: EmbeddedScene | null }
type Pick = { b: ExternalBinding; label: string; lo: number; hi: number }
export interface MeshChoice {
  reads: Partial<Record<MeshProgram, Pick>>
  writes: Partial<Record<MeshProgram, Pick>>
  /** 이번에 그물에 넣지 못한 프로그램과 이유 */
  missing: Partial<Record<MeshProgram, string>>
  /** MESH-EMBED-01: Blender 몫을 앱 안 Blender 장면 노드로(이때 reads·writes.blender는 비어 있음) */
  embedded?: EmbeddedChoice
}
const parOf = (o: TdOp | undefined, name: string) => o?.pars.find((p) => p.name === name)

/**
 * 고르는 규칙(ASSUMPTION): 각 프로그램에서 **보내면 그 프로그램이 스스로 계산을 거쳐 받기 쪽 값이 달라지는** 짝을 먼저 고른다.
 *  TD: /cw_probe/motion(돌기 빠르기)을 바꾸면 TD speed CHOP이 그것을 쌓아 /cw_probe/spin이 됨(실제 TD 계산) → spin을 받음
 *  Max: 규칙 자리 rule_in을 바꾸면 Max가 scale → mtof로 freq를 계산 → freq를 받음
 *  Blender: CW_Probe 돌기(z)를 바꾸면 Blender 물체가 돌아 그림이 바뀜 → Blender가 실제로 가진 그 값을 받음
 *  Live: 장치 노브(다리·버튼 제외) 하나를 바꾸면 소리가 바뀜 → Live가 실제로 가진 그 값을 받음
 */
export function meshChoice(i: MeshInputs, liveRange?: { lo: number; hi: number }): MeshChoice {
  const reads: MeshChoice['reads'] = {}, writes: MeshChoice['writes'] = {}, missing: MeshChoice['missing'] = {}
  // TD
  const tdOps = i.td?.ops ?? [], motion = tdOps.find((o) => o.path === '/cw_probe/motion'), spin = tdOps.find((o) => o.path === '/cw_probe/spin')
  // 실제 TD 2025(2026-11-08 확인): Constant CHOP의 값 이름은 const0value(옛 이름 value0도 받아 줌)
  const motionPar = motion?.pars.find((p) => (p.name === 'const0value' || p.name === 'value0') && p.mode === 'constant')
  if (!i.td) missing.td = 'TD 구조를 아직 못 받았어요(TD에 /cw_probe)'
  else if (!motion || !motionPar || !spin?.chans?.length) missing.td = 'TD /cw_probe에 motion(값)·spin(채널)이 없어요 — 새 /cw_probe가 필요해요'
  else {
    writes.td = { b: { program: 'td-par', path: motion.path, par: motionPar.name, label: 'motion · 돌기 빠르기', expect: expectFrom(motion, motionPar.name) }, label: 'motion · 돌기 빠르기', lo: 0, hi: 4 }
    reads.td = { b: { program: 'td', path: spin.path, chan: spin.chans[0]!, expect: expectFrom(spin) }, label: `spin · 쌓인 돌기(${spin.chans[0]})`, lo: 0, hi: 1 }
  }
  // Max
  const mx = i.max?.ops ?? [], ruleIn = mx.find((o) => o.path === '/max/rule_in')
  const out = ruleIn ? mx.find((o) => o.pars.some((p) => p.name === 'value') && o.path !== ruleIn.path && chainFrom(mx, o, ruleIn.path)) : undefined
  if (!i.max) missing.max = 'Max 구조를 아직 못 받았어요(creative_workstation_bridge 패치 열기)'
  else if (!ruleIn || !out) missing.max = 'Max 패치에 규칙 자리(rule_in → 계산 → 숫자 상자)가 없어요'
  else {
    const r = maxRule(mx, out.inputs[0] ?? out.path), hz = 'error' in r ? null : r
    writes.max = { b: { program: 'max', path: ruleIn.path, par: 'value', label: 'rule_in', expect: expectFrom(ruleIn, 'value') }, label: 'rule_in(규칙 자리 입력)', lo: 0, hi: 1 }
    reads.max = { b: { program: 'max', path: out.path, par: 'value', label: out.name, expect: expectFrom(out, 'value') }, label: `${out.path.split('/').pop()} · Max가 계산한 값${hz ? `(${hz.boxes.join(' → ')})` : ''}`, lo: 130.81, hi: 1046.5 }
  }
  // Blender — MESH-EMBED-01: 앱 안 Blender 장면이 있으면 그것(BLEND-ALL-01) · 없으면 따로 설치한 Blender 다리(켰을 때만 구조가 옴 — 대안으로 남김)
  const bl = i.blender?.ops ?? [], probe = bl.find((o) => o.name === 'CW_Probe' && o.family === 'OBJ'), rot = parOf(probe, 'rotation_euler_z')
  let embedded: EmbeddedChoice | undefined
  if (i.embedded) { const r = embeddedChoice(i.embedded); if (r.choice) embedded = r.choice; if (r.why) missing.blender = r.why }
  else if (!i.blender) missing.blender = externalBlender.get() ? 'Blender 구조를 아직 못 받았어요(Blender 켜기)' : EMBEDDED_BLENDER_MISSING
  else if (!probe || rot?.mode !== 'constant') missing.blender = 'Blender에 CW_Probe의 돌기(z) 값이 없어요'
  else if (!embedded) {
    writes.blender = { b: { program: 'blender', path: probe.path, par: 'rotation_euler_z', label: 'CW_Probe · 돌기 z', expect: expectFrom(probe, 'rotation_euler_z') }, label: 'CW_Probe · 돌기 z', lo: 0, hi: Math.PI * 2 }
    reads.blender = { b: { program: 'blender', path: probe.path, par: 'rotation_euler_z', label: 'CW_Probe · 돌기 z', expect: expectFrom(probe, 'rotation_euler_z') }, label: 'CW_Probe · 실제 돌기 z', lo: 0, hi: Math.PI * 2 }
  }
  // Live
  const lv = i.ableton?.ops ?? [], bridgeLike = /producer.?pal|cw.?bridge|creative.?workstation|ableton.?mcp/i
  // real-app 2026-11-08: Live가 지켜보는(watch) 같은 노브에 값을 넣으면 Live가 멈춤(두 번 재현) → 받는 노브와 보내는 노브를 **다르게**(같은 장치의 다른 노브)
  let knob: { o: TdOp; name: string; label: string } | null = null, other: { name: string; label: string } | null = null
  for (const o of lv.filter((x) => x.family === 'DEVICE' && !bridgeLike.test(x.name))) {
    const qs = o.pars.filter((p) => num(p.value) && p.mode === 'constant' && !/device on|activator|on\/off|button|toggle|\bmute|\bsolo|\barm/i.test(`${p.name} ${p.label}`))
    if (qs.length) { knob = { o, name: qs[0]!.name, label: `${o.name} · ${qs[0]!.label}` }; other = qs[1] ? { name: qs[1].name, label: `${o.name} · ${qs[1].label}` } : null; break }
  }
  if (!i.ableton) missing.live = 'Live 구조를 아직 못 받았어요(Live에서 CreativeWorkstation 연결)'
  else if (!knob) missing.live = 'Live 세트에 돌릴 장치 노브가 없어요'
  else {
    const lo = liveRange?.lo ?? 0, hi = liveRange?.hi ?? 1
    // 보내는 노브의 범위는 모름(Live watch는 받는 노브만 알려 줌) → 0..1(Live 장치 노브 대부분의 정규 범위 · ASSUMPTION)
    if (other && LIVE_WRITE_SAFE) writes.live = { b: { program: 'ableton', path: knob.o.path, par: other.name, label: other.label, expect: expectFrom(knob.o, other.name) }, label: other.label, lo: 0, hi: 1 }
    else if (LIVE_WRITE_SAFE) missing.live = `${knob.label}만 있어요 — 받는 노브와 다른 보내는 노브가 필요해요(같은 노브에 넣으면 Live가 멈춤)`
    reads.live = { b: { program: 'ableton', path: knob.o.path, par: knob.name, label: knob.label, expect: expectFrom(knob.o, knob.name) }, label: knob.label, lo, hi }
  }
  return { reads, writes, missing, ...(embedded ? { embedded } : {}) }
}
function chainFrom(ops: readonly TdOp[], o: TdOp, from: string): boolean {
  const by = new Map(ops.map((x) => [x.path, x])), seen = new Set<string>()
  let cur: TdOp | undefined = o
  while (cur && !seen.has(cur.path)) { seen.add(cur.path); if (cur.inputs.includes(from)) return true; cur = cur.inputs[0] ? by.get(cur.inputs[0]) : undefined }
  return false
}

/**
 * 첫 그물의 길(이어진 프로그램만): Live → TD → Max → Blender → Live(한 바퀴 고리) + Blender → TD(갈래 — 두 번째 길).
 * 법칙(우리 식)은 받은 0..1을 받는 쪽 단위로: lo + (hi − lo) · f(x). TD spin은 계속 쌓이므로 소수 부분(x % 1)으로 돌림.
 */
export const MESH_LAWS: Record<string, string> = {
  'live>td': '0.2 + 3.6 * x',
  'td>max': 'x % 1',
  'max>blender': '6.283 * x',
  'blender>live': '0.5 + 0.5 * sin(6.283 * x)',
  'blender>td': '0.2 + 1.8 * x',
}
/**
 * LIVE-HANG(real-app 2026-11-08, 세 번 재현): 앱이 Live 장치 노브에 값을 거듭 넣으면(10번/초 → 4번/초 → 다른 노브 2번/초 모두) Live가 응답 없음이 됨.
 * 원인을 찾기 전까지 Live는 **받기만**(사람이 돌리는 Live 노브가 그물을 움직임) — Live로 보내는 잇기는 만들지 않는다. 구조에서 사람이 보내기 노드를 직접 만들 수는 있음.
 */
export const LIVE_WRITE_SAFE = false
export const MESH_ORDER: readonly [MeshProgram, MeshProgram][] = [['live', 'td'], ['td', 'max'], ['max', 'blender'], ...(LIVE_WRITE_SAFE ? [['blender', 'live'] as [MeshProgram, MeshProgram]] : []), ['blender', 'td']]

export function meshOps(p: Project, c: MeshChoice, stamp: string): { ops: Op[]; links: [MeshProgram, MeshProgram][] } {
  const ops: Op[] = [], links: [MeshProgram, MeshProgram][] = []
  const progs: MeshProgram[] = ['live', 'td', 'max', 'blender']
  const col: Record<MeshProgram, number> = { live: 0, td: 1, max: 2, blender: 3, pd: 4 }
  const rid = (k: MeshProgram) => `node-mesh-${k}-in-${stamp}`, wid = (k: MeshProgram) => `node-mesh-${k}-out-${stamp}`
  for (const k of progs) {
    const r = c.reads[k], w = c.writes[k]
    if (r) ops.push({ type: 'node.add', args: { node: readNode(rid(k), r.b, r.label, r.lo, r.hi), position: { x: 40, y: 60 + col[k] * 170 } } })
    if (w) ops.push({ type: 'node.add', args: { node: writeNode(wid(k), w.b, w.label), position: { x: 760, y: 60 + col[k] * 170 } } })
  }
  // MESH-EMBED-01: 앱 안 Blender 장면 노드(지금 작품의 것 그대로 — 같은 id·사본·편집 기록)를 같은 거래에 넣음(실행 취소 한 번이면 빠짐)
  const emb = c.embedded, sceneId = emb?.scene.id
  if (emb && !p.composition.nodes[emb.scene.id]) ops.push({ type: 'node.add', args: { node: structuredClone(emb.scene), position: { x: 1120, y: 60 + col.blender * 170 } } })
  const hasRead = (k: MeshProgram) => !!c.reads[k] || (k === 'blender' && !!emb?.read)
  const hasWrite = (k: MeshProgram) => !!c.writes[k] || (k === 'blender' && !!emb?.write)
  let e = 0
  for (const [from, to] of MESH_ORDER) {
    if (!hasRead(from) || !hasWrite(to)) continue
    const embIn = to === 'blender' && !c.writes.blender && emb?.write, embOut = from === 'blender' && !c.reads.blender && emb?.read
    let law = MESH_LAWS[`${from}>${to}`]!
    if (embOut) law = normalizedLaw(law, embOut.lo, embOut.hi) // 잰 값(원래 단위) → 0..1
    // 받는 쪽 단위로 펴기: lo + (hi - lo) * (법칙 결과 0..1) — 법칙은 0..1을 0..1로(위 MESH_LAWS는 이미 받는 쪽 범위로 쓴 것도 있어 그대로 둠)
    const w = c.writes[to]
    const src = embIn ? `${embIn.lo} + ${embIn.hi - embIn.lo} * (x)` : to === 'td' || to === 'blender' || to === 'max' ? law : `${w!.lo} + ${w!.hi - w!.lo} * (${law})`
    const id = `node-mesh-law-${from}-${to}-${stamp}`, n = exprNode(id, src)
    n.label = `${embOut ? '앱 안 Blender' : MESH_NAMES[from]} → ${embIn ? '앱 안 Blender' : MESH_NAMES[to]} 법칙`; n.tags = [MESH_TAG, 'law']
    ops.push({ type: 'node.add', args: { node: n, position: { x: 400, y: 40 + links.length * 130 } } })
    const source = embOut ? { nodeId: sceneId!, portId: embOut.port } : { nodeId: rid(from), portId: VALUE_PORT }
    const target = embIn ? { nodeId: sceneId!, portId: embIn.port } : { nodeId: wid(to), portId: 'in' }
    ops.push({ type: 'edge.connect', args: { edge: { id: `edge-mesh-${stamp}-${++e}`, source, target: { nodeId: id, portId: 'in' } } } })
    ops.push({ type: 'edge.connect', args: { edge: { id: `edge-mesh-${stamp}-${++e}`, source: { nodeId: id, portId: 'out' }, target } } })
    links.push([from, to])
  }
  void p
  return { ops, links }
}
