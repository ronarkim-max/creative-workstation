import { enablePatches, freeze, produceWithPatches, type Patch } from 'immer'
import type { MusicSection } from './music.ts'
import { applyTempoOp, parseTempoOp } from './timeline.ts'
import { analyzeExecution } from './execution.ts'
import type { Edge, EdgeId, Endpoint, GraphNode, LayerBlend, LinkRoute, NodeId, ParamId, PictureMixSpec, Port, PortId, Project, Timing, CompTimeline } from './types.ts'
import { MAX_LINK_ROUTES, curveProblem, defaultPictures, linksOf, mixProblem, routeGraph, routeProblem } from './links.ts'
import { validateProject } from './validate.ts'
import { parseExpr } from './expr.ts'
import { JS_BOX } from './js-box.ts'
import { wekProblem, type WekSpec } from './wek.ts'
import { blendLinksOpProblem, blendOpProblem, putBlendRecords, type BlendEditArgs, type BlendKeepArgs, type BlendLinksArgs, type BlendMomentsArgs, type BlendTracesArgs } from './blend.ts'
import { layerEdges, layerProblem, layeredPort, movedOrder } from './image-layers.ts'
import { missingRelationPort } from './relation-ports.ts'
import { MAX_PROJECT_BYTES, ProjectFormatException, serializeProject } from './format.ts'

enablePatches()

// ------------------------------------------------------------------ public types

export interface Point {
  x: number
  y: number
}

/** Semantic edit ops. IDs are caller-supplied, stable and stored verbatim (never rewritten). */
export type Op =
  | { type: 'node.add'; args: { node: GraphNode; position: Point } }
  | { type: 'node.remove'; args: { nodeId: NodeId } }
  | { type: 'node.move'; args: { nodeId: NodeId; x: number; y: number } }
  | { type: 'node.rename'; args: { nodeId: NodeId; label: string } }
  // CW-703: 식 노드의 식 바꾸기(식 언어만 — 자바스크립트 아님). 해석 안 되는 식은 거절(작품 그대로). effect(pure/reads-time)는 식에서 다시 계산
  | { type: 'node.code.set'; args: { nodeId: NodeId; source: string } }
  | { type: 'node.js.set'; args: { nodeId: NodeId; source: string } }
  | { type: 'node.wek.set'; args: { nodeId: NodeId; wek: WekSpec } }
  | { type: 'blend.edit'; args: BlendEditArgs } // #112 내장 Blender 장면 편집 하나(되돌리는 짝과 함께 기록) — model/blend.ts
  | { type: 'blend.moments'; args: BlendMomentsArgs } // MOMENT-01: 잡은 순간 기록
  | { type: 'blend.traces'; args: BlendTracesArgs } // TRACE-01: 원인 추적 기록 전체(null = 없앰)
  | { type: 'blend.keep'; args: BlendKeepArgs } // AI-BLEND-KEEP-01 — model/blend.ts
  | { type: 'blend.links'; args: BlendLinksArgs } // #112 합침: 내장 장면 ⇄ 음악 잇기 전체 바꾸기(null = 없앰) — model/blend.ts
  | { type: 'edge.connect'; args: { edge: Edge; replace?: boolean; layer?: boolean } }
  | { type: 'edge.disconnect'; args: { edgeId: EdgeId } }
  // IMAGE-LAYERS-01: 그림 레이어의 합치는 방식·불투명도·순서(한 칸 위 +1 / 아래 −1)
  | { type: 'edge.layer.set'; args: { edgeId: EdgeId; layer?: LayerBlend; move?: -1 | 1 } }
  | { type: 'param.set'; args: { nodeId: NodeId; paramId: ParamId; base: number } }
  // COMBINE-01: 외부 프로그램 사이 잇기·합성(작품 안)
  | { type: 'link.route.add'; args: { route: LinkRoute } }
  | { type: 'link.route.remove'; args: { routeId: string } }
  | { type: 'link.route.update'; args: { routeId: string; changes: RouteChanges } }
  | { type: 'link.mix.set'; args: { mix: PictureMixSpec } }
  | { type: 'link.blenderToTd.set'; args: { on: boolean } }
  // PD-12 GAP-023: 작품의 박자(켜고 끔·BPM·마디당 박) — 장면을 다음 박·마디에 넘길 때 씀
  | { type: 'timing.set'; args: { timing: Timing } }
  // MUSIC-V1: 작품 안 음악 칸 통째로 바꾸기(편집 함수 model/music-edit.ts가 새 값을 만든다 — 한 번의 실행 취소). null이면 음악 칸을 뺌
  | { type: 'music.set'; args: { music: MusicSection | null } }
  | { type: 'timeline.set'; args: { timeline: CompTimeline | null } }

/** 잇기에서 바꿀 수 있는 것(경로·대상은 바꾸지 않음: 다른 잇기가 된다 — 지우고 새로). */
export type RouteChanges = Partial<Pick<LinkRoute, 'on' | 'round' | 'inMin' | 'inMax' | 'outMin' | 'outMax' | 'curve' | 'smooth' | 'novelty'>>
export type OpType = Op['type']

export { OP_HELP } from './op-help.ts' // 명령 설명(Q-13·Q-14) — 파일 크기 상한 때문에 따로(뜻 같음)
type OpOf<T extends OpType> = Extract<Op, { type: T }>

export type TransactionOrigin = 'user' | 'ai' | 'system'
const ORIGINS: readonly string[] = ['user', 'ai', 'system']

export interface Transaction {
  id: string
  label: string
  origin: TransactionOrigin
  ops: Op[]
}

export interface CommandState {
  document: Project
  revision: number
}

export const COMMAND_ERROR_CODES = [
  'invalid-state',
  'invalid-transaction',
  'empty-transaction',
  'invalid-json',
  'invalid-op',
  'invalid-id',
  'duplicate-id',
  'not-found',
  'unknown-port',
  'port-direction',
  'input-occupied',
  'out-of-range',
  'invalid-document',
] as const
export type CommandErrorCode = (typeof COMMAND_ERROR_CODES)[number]

export interface CommandIssue {
  code: string
  message: string
}

export interface CommandError {
  code: CommandErrorCode
  message: string
  issues?: readonly CommandIssue[]
}

export type ExecutionAnalysis = ReturnType<typeof analyzeExecution>

/**
 * Conflict-tracking resource keys. Encoded as JSON tuples so IDs containing
 * separators can never collide. Later layers (e.g. AI proposals) must use resourceKey().
 */
export type ResourceKey =
  | readonly ['node', NodeId]
  | readonly ['node.label', NodeId]
  | readonly ['node.code', NodeId]
  | readonly ['layout', NodeId]
  | readonly ['incidence', NodeId]
  | readonly ['port', NodeId, PortId]
  | readonly ['occupancy', NodeId, PortId]
  | readonly ['edge', EdgeId]
  | readonly ['param.def', NodeId, ParamId]
  | readonly ['param.value', NodeId, ParamId]
  | readonly ['link.route', string]
  | readonly ['link.mix', 'mix']
  | readonly ['link.blenderToTd', 'on']
  | readonly ['timing', 'timing']
  | readonly ['music', string]
  | readonly ['timeline', 'timeline']

export const resourceKey = (key: ResourceKey): string => JSON.stringify(key)

/**
 * One committed transaction. Patches are real Immer patches:
 * applyPatches(beforeDocument, patches) deep-equals afterDocument and
 * applyPatches(afterDocument, inversePatches) deep-equals beforeDocument.
 */
export interface CommandEntry {
  transactionId: string
  label: string
  origin: TransactionOrigin
  /** Expanded ops: implicit disconnects (node removal, replace) appear explicitly, in execution order. */
  ops: readonly Op[]
  patches: Patch[]
  inversePatches: Patch[]
  revisionBefore: number
  revisionAfter: number
  beforeDocument: Project
  afterDocument: Project
  readKeys: readonly string[]
  writeKeys: readonly string[]
}

export interface CommandSuccess {
  ok: true
  state: CommandState
  entry: CommandEntry
  execution: ExecutionAnalysis
}

export interface CommandFailure {
  ok: false
  error: CommandError
}

export type CommandResult = CommandSuccess | CommandFailure

// ------------------------------------------------------------------ entry point

/**
 * Applies every op of `tx` atomically inside a single produceWithPatches draft.
 * Any failure discards the whole draft: the input state, document and revision are untouched.
 * User-invalid input is reported as { ok: false }, never thrown.
 * Execution-level findings (domain mismatch, zero-delay cycles) do not block a commit.
 */
export function executeTransaction(state: CommandState, tx: Transaction): CommandResult {
  try {
    return commit(state, tx)
  } catch (error) {
    if (error instanceof Abort) return { ok: false, error: error.error }
    throw error
  }
}

function commit(state: CommandState, tx: Transaction): CommandSuccess {
  checkState(state)
  const ops = parseTransaction(tx)
  const expanded: Op[] = []
  const reads = new Set<string>()
  const writes = new Set<string>()
  const before = state.document

  const [after, patches, inversePatches] = produceWithPatches(before, (draft: Project) => {
    const ctx: Ctx = { draft, expanded, reads, writes }
    for (const op of ops) applyOp(ctx, op)
  })

  const issues = validateProject(after)
  if (issues.length > 0) fail('invalid-document', 'transaction would produce an invalid project', issues)
  const execution = analyzeExecution(after.composition)
  if (!execution.ok) {
    fail('invalid-document', 'transaction would produce an invalid graph structure', execution.structureIssues)
  }
  if (!ops.every((op) => SAFE_FOR_FILE.has(op.type))) checkSaveable(after)

  const revisionAfter = state.revision + 1
  const entry: CommandEntry = Object.freeze({
    transactionId: tx.id,
    label: tx.label,
    origin: tx.origin,
    ops: freeze(expanded, true),
    patches,
    inversePatches,
    revisionBefore: state.revision,
    revisionAfter,
    beforeDocument: before,
    afterDocument: after,
    readKeys: [...reads],
    writeKeys: [...writes],
  })
  return { ok: true, state: { document: after, revision: revisionAfter }, entry, execution }
}

/** 작품 파일 한도(바이트). 파일 형식(format.ts)과 같은 값 — 한 곳. */
export const MAX_DOCUMENT_BYTES = MAX_PROJECT_BYTES

/**
 * 저장 가능한 작품을 저장 불가능하게 만들 수 없는 명령: 이미 검사한 유한한 숫자만 바꾸거나(-0·NaN은 parseTransaction이 거절) 지우기만 한다.
 * 이것들만 있는 거래는 파일 검사를 건너뛴다 — 손잡이를 끄는 동안(한 번 움직일 때마다 거래) 큰 작품에서도 느려지지 않게
 * (측정 2026-11-07: 1.9MB 작품에서 전체 검사 약 9ms/거래). 시작 문서가 저장 가능하면 귀납적으로 늘 저장 가능 — contract.test가 확인.
 */
const SAFE_FOR_FILE: ReadonlySet<OpType> = new Set<OpType>(['param.set', 'node.move', 'node.remove', 'edge.disconnect', 'link.route.remove', 'link.blenderToTd.set'])

/**
 * CW-200: 명령이 만든 작품은 반드시 저장·다시 열 수 있어야 한다. 파일 형식과 같은 검사(format.ts)를 거친다.
 * 전에는 명령이 받아들인 뒤 저장·자동 저장·잡기에서야 실패했다(예: 한도를 넘는 이름, 파일 형식에 없는 노드 종류).
 */
function checkSaveable(after: Project): void {
  try {
    serializeProject(after)
  } catch (error) {
    if (!(error instanceof ProjectFormatException)) throw error
    if (error.code === 'too-large') fail('out-of-range', `the project would exceed ${MAX_DOCUMENT_BYTES} bytes and could not be saved`)
    fail('invalid-document', `the project could not be saved: ${error.message}`)
  }
}

// ------------------------------------------------------------------ op application

interface Ctx {
  draft: Project
  expanded: Op[]
  reads: Set<string>
  writes: Set<string>
}

const read = (ctx: Ctx, ...keys: ResourceKey[]): void => keys.forEach((key) => ctx.reads.add(resourceKey(key)))
const write = (ctx: Ctx, ...keys: ResourceKey[]): void => keys.forEach((key) => ctx.writes.add(resourceKey(key)))

function applyOp(ctx: Ctx, op: Op): void {
  switch (op.type) {
    case 'node.add': return addNode(ctx, op)
    case 'node.remove': return removeNode(ctx, op)
    case 'node.move': return moveNode(ctx, op)
    case 'node.rename': return renameNode(ctx, op)
    case 'node.code.set': return setCode(ctx, op)
    case 'node.js.set': return setJs(ctx, op)
    case 'node.wek.set': return setWek(ctx, op)
    case 'blend.edit': { const n = requireNode(ctx, op.args.nodeId), bad = blendOpProblem(n, op.args); if (bad) fail('invalid-op', `Blender 장면: ${bad}`); n.blend!.edits.push(structuredClone({ edit: op.args.edit, inverse: op.args.inverse })); write(ctx, ['node.code', op.args.nodeId]); ctx.expanded.push(op); return }
    case 'blend.moments': case 'blend.traces': case 'blend.keep': { const n = requireNode(ctx, op.args.nodeId), bad = putBlendRecords(n, op.type, op.args); if (bad) fail('invalid-op', `Blender 기록: ${bad}`); write(ctx, ['node.code', op.args.nodeId]); ctx.expanded.push(op); return }
    case 'blend.links': { const n = requireNode(ctx, op.args.nodeId), bad = blendLinksOpProblem(n, op.args); if (bad) fail('invalid-op', `Blender 잇기: ${bad}`); if (op.args.links === null) delete n.blend!.links; else n.blend!.links = structuredClone(op.args.links); write(ctx, ['node.code', op.args.nodeId]); ctx.expanded.push(op); return }
    case 'edge.connect': return connect(ctx, op)
    case 'edge.disconnect': return disconnect(ctx, op)
    case 'edge.layer.set': return setLayer(ctx, op)
    case 'param.set': return setParam(ctx, op)
    case 'link.route.add':
    case 'link.route.remove':
    case 'link.route.update':
    case 'link.mix.set':
    case 'link.blenderToTd.set':
      return applyLink(ctx, op)
    case 'timing.set': case 'music.set': case 'timeline.set': { // 템포 하나 규칙(시간축이 있으면 셋을 같이) — model/timeline.ts
      const r = applyTempoOp(ctx.draft, op)
      if ('problem' in r) fail('out-of-range', r.problem)
      read(ctx, ...r.reads); write(ctx, ...r.writes); ctx.expanded.push(op)
      return
    }
  }
}

/**
 * 외부 잇기 명령(UCR-FORMAT-Q v3): 이름과 뜻은 그대로, 바꾸는 곳은 그래프 — 잇기 = TD 채널 노드 → 잇기 노드 → Blender 값 노드.
 * 노드·연결 기본 명령(addNode·connect·removeNode)을 그대로 거쳐 같은 검사·실행 취소·펼친 목록을 얻는다.
 */
function applyLink(ctx: Ctx, op: Extract<Op, { type: `link.${string}` }>): void {
  const pictures = (ctx.draft.pictures ??= defaultPictures())
  switch (op.type) {
    case 'link.route.add': {
      const { route } = op.args
      read(ctx, ['link.route', route.id])
      const links = linksOf(ctx.draft)
      if (links.routes.some((r) => r.id === route.id) || hasOwn(ctx.draft.composition.nodes, route.id)) fail('duplicate-id', `route ${show(route.id)} already exists`)
      if (links.routes.length >= MAX_LINK_ROUTES) fail('out-of-range', `at most ${MAX_LINK_ROUTES} routes`)
      const problem = routeProblem(route)
      if (problem) fail('out-of-range', `route ${show(route.id)}: ${problem}`)
      const g = routeGraph(route, ctx.draft.composition.nodes, links.routes.length)
      for (const { node, position } of g.nodes) addNode(ctx, { type: 'node.add', args: { node, position } })
      for (const edge of g.edges) connect(ctx, { type: 'edge.connect', args: { edge } })
      write(ctx, ['link.route', route.id])
      return
    }
    case 'link.route.remove': {
      read(ctx, ['link.route', op.args.routeId])
      const n = ctx.draft.composition.nodes[op.args.routeId]
      if (n?.kind !== 'mapping') fail('not-found', `route ${show(op.args.routeId)} does not exist`)
      const ends = edgesWhere(ctx, (e) => e.source.nodeId === op.args.routeId || e.target.nodeId === op.args.routeId)
        .map((id) => ctx.draft.composition.edges[id]!).map((e) => (e.source.nodeId === op.args.routeId ? e.target.nodeId : e.source.nodeId))
      removeNode(ctx, { type: 'node.remove', args: { nodeId: op.args.routeId } })
      // 이 잇기만 쓰던 외부 노드도 지운다(다른 잇기가 같은 TD 채널·Blender 값을 쓰면 남김)
      for (const id of ends) {
        const end = ctx.draft.composition.nodes[id]
        if (end?.kind === 'external' && edgesWhere(ctx, (e) => e.source.nodeId === id || e.target.nodeId === id).length === 0) removeNode(ctx, { type: 'node.remove', args: { nodeId: id } })
      }
      write(ctx, ['link.route', op.args.routeId])
      return
    }
    case 'link.route.update': {
      read(ctx, ['link.route', op.args.routeId])
      const n = ctx.draft.composition.nodes[op.args.routeId]
      if (n?.kind !== 'mapping' || !n.mapping) fail('not-found', `route ${show(op.args.routeId)} does not exist`)
      Object.assign(n.mapping!, op.args.changes)
      const route = linksOf(ctx.draft).routes.find((r) => r.id === op.args.routeId)
      if (!route) fail('not-found', `route ${show(op.args.routeId)} is not connected to a TD channel and a Blender value`)
      const problem = routeProblem(route!)
      if (problem) fail('out-of-range', `route ${show(op.args.routeId)}: ${problem}`)
      write(ctx, ['link.route', op.args.routeId], ['node', op.args.routeId])
      break
    }
    case 'link.mix.set':
      read(ctx, ['link.mix', 'mix'])
      pictures.mix = op.args.mix
      write(ctx, ['link.mix', 'mix'])
      break
    case 'link.blenderToTd.set':
      read(ctx, ['link.blenderToTd', 'on'])
      pictures.blenderToTd = op.args.on
      write(ctx, ['link.blenderToTd', 'on'])
      break
  }
  ctx.expanded.push(op)
}

function addNode(ctx: Ctx, op: OpOf<'node.add'>): void {
  const { node, position } = op.args
  const { composition, layout } = ctx.draft
  read(ctx, ['node', node.id])
  if (hasOwn(composition.nodes, node.id) || hasOwn(layout.nodes, node.id)) {
    fail('duplicate-id', `node ${show(node.id)} already exists`)
  }
  composition.nodes[node.id] = cloneJson(node)
  composition.nodeOrder.push(node.id)
  layout.nodes[node.id] = cloneJson(position)
  write(ctx, ...nodeFootprint(node))
  ctx.expanded.push(op)
}

function removeNode(ctx: Ctx, op: OpOf<'node.remove'>): void {
  const { nodeId } = op.args
  const node = requireNode(ctx, nodeId)
  read(ctx, ['incidence', nodeId])
  const incident = edgesWhere(ctx, (e) => e.source.nodeId === nodeId || e.target.nodeId === nodeId)
  for (const edgeId of incident) disconnect(ctx, { type: 'edge.disconnect', args: { edgeId } })
  write(ctx, ...nodeFootprint(node))
  const { composition, layout } = ctx.draft
  delete composition.nodes[nodeId]
  removeItem(composition.nodeOrder, nodeId)
  delete layout.nodes[nodeId]
  ctx.expanded.push(op)
}

function moveNode(ctx: Ctx, op: OpOf<'node.move'>): void {
  const { nodeId, x, y } = op.args
  requireNode(ctx, nodeId)
  ctx.draft.layout.nodes[nodeId] = { x, y }
  write(ctx, ['layout', nodeId])
  ctx.expanded.push(op)
}

function renameNode(ctx: Ctx, op: OpOf<'node.rename'>): void {
  const { nodeId, label } = op.args
  requireNode(ctx, nodeId).label = label
  write(ctx, ['node.label', nodeId])
  ctx.expanded.push(op)
}

function setCode(ctx: Ctx, op: OpOf<'node.code.set'>): void {
  const { nodeId, source } = op.args
  const node = requireNode(ctx, nodeId)
  if (!node.code) fail('invalid-op', `node ${show(nodeId)} has no code`)
  const parsed = parseExpr(source, { picture: node.kind === 'visual' }) // EXPR-PICTURE-01: 영상 노드의 식만 u·v를 읽음
  if (!parsed.ok) fail('invalid-op', `식을 읽을 수 없어요(${parsed.at}번째 글자 근처): ${parsed.error}`)
  node.code!.source = source
  const keep = (node.effects ?? []).filter((e) => e !== 'pure' && e !== 'reads-time' && e !== 'stateful')
  const ok = parsed.ok ? parsed : null
  node.effects = [...keep, ...(ok?.usesState ? ['stateful' as const] : []), ...(ok?.usesTime ? ['reads-time' as const] : []), ...(!ok?.usesState && !ok?.usesTime ? ['pure' as const] : [])]
  write(ctx, ['node.code', nodeId])
  ctx.expanded.push(op)
}

/** JS-BOX-01: 글만 바꾼다(여기서 돌려 보지 않음 — 모델은 자바스크립트를 실행하지 않는다). 틀린 글은 상자가 이유를 말함 */
function setJs(ctx: Ctx, op: OpOf<'node.js.set'>): void {
  const { nodeId, source } = op.args
  const node = requireNode(ctx, nodeId)
  if (!node.js) fail('invalid-op', `node ${show(nodeId)} has no js`)
  if (source.length > JS_BOX.maxSource) fail('invalid-op', `코드가 너무 길어요(${JS_BOX.maxSource}자까지)`)
  node.js!.source = source
  write(ctx, ['node.code', nodeId])
  ctx.expanded.push(op)
}

function setWek(ctx: Ctx, op: OpOf<'node.wek.set'>): void {
  const n = requireNode(ctx, op.args.nodeId), bad = n.wek ? wekProblem(op.args.wek) : 'no wek'
  if (bad) fail('invalid-op', `배운 대응: ${bad}`)
  n.wek = structuredClone(op.args.wek); write(ctx, ['node.code', op.args.nodeId]); ctx.expanded.push(op)
}

function connect(ctx: Ctx, op: OpOf<'edge.connect'>): void {
  const { edge, replace, layer } = op.args
  const { composition } = ctx.draft
  read(ctx, ['edge', edge.id])
  if (hasOwn(composition.edges, edge.id)) fail('duplicate-id', `edge ${show(edge.id)} already exists`)
  if (edge.layer && layerProblem(edge.layer)) fail('invalid-op', `레이어: ${layerProblem(edge.layer)}`)
  const lp = layer === true && composition.nodes[edge.target.nodeId] ? layeredPort(composition.nodes[edge.target.nodeId]!, edge.target.portId) : null // IMAGE-LAYERS-01: 결과 그림 입력을 레이어 입력으로(같은 한 칸)
  if (lp) { const n = composition.nodes[edge.target.nodeId]!; n.ports[n.ports.findIndex((q) => q.id === lp.id)] = lp; write(ctx, ['port', edge.target.nodeId, lp.id]) }
  // PD-08: 이 단자가 생기기 전에 저장한 같은 종류 노드면 관계 단자를 이 연결과 함께 더한다(같은 실행 취소 한 칸)
  for (const end of [edge.source, edge.target]) {
    const n = composition.nodes[end.nodeId], add = n ? missingRelationPort(n, end.portId) : undefined
    if (add) { n!.ports.push(cloneJson(add)); write(ctx, ['port', end.nodeId, end.portId]) }
  }
  requirePort(ctx, edge.source, 'out')
  const input = requirePort(ctx, edge.target, 'in')
  const { nodeId, portId } = edge.target
  read(ctx, ['occupancy', nodeId, portId])
  if (input.accepts === 'single') {
    const occupants = edgesWhere(ctx, (e) => e.target.nodeId === nodeId && e.target.portId === portId)
    if (occupants.length > 0 && replace !== true) {
      fail('input-occupied', `input ${show(nodeId)}/${show(portId)} is occupied by ${occupants.map(show).join(', ')}`)
    }
    for (const edgeId of occupants) disconnect(ctx, { type: 'edge.disconnect', args: { edgeId } })
  }
  composition.edges[edge.id] = cloneJson(edge)
  composition.edgeOrder.push(edge.id)
  write(ctx, ['edge', edge.id], ['occupancy', nodeId, portId], ['incidence', edge.source.nodeId], ['incidence', nodeId])
  ctx.expanded.push({ type: 'edge.connect', args: { edge, ...(lp ? { layer: true } : {}) } })
}

function setLayer(ctx: Ctx, op: OpOf<'edge.layer.set'>): void {
  const { edgeId, layer, move } = op.args, { composition } = ctx.draft
  read(ctx, ['edge', edgeId]); const e = own(composition.edges, edgeId)
  if (!e) fail('not-found', `edge ${show(edgeId)} does not exist`)
  if (layer !== undefined) { const bad = layerProblem(layer); if (bad) fail('invalid-op', `레이어: ${bad}`); e.layer = { mode: layer.mode, opacity: layer.opacity } }
  if (move !== undefined) {
    const ids = layerEdges(composition.edges, composition.edgeOrder, e.target.nodeId, e.target.portId).map((x) => x.id), next = movedOrder(composition.edgeOrder, ids, edgeId, move)
    if (!next) fail('invalid-op', `레이어를 더 ${move > 0 ? '위' : '아래'}로 옮길 수 없음`)
    composition.edgeOrder = next; write(ctx, ['occupancy', e.target.nodeId, e.target.portId])
  }
  write(ctx, ['edge', edgeId]); ctx.expanded.push(op)
}

function disconnect(ctx: Ctx, op: OpOf<'edge.disconnect'>): void {
  const { edgeId } = op.args
  const { composition } = ctx.draft
  read(ctx, ['edge', edgeId])
  const edge = own(composition.edges, edgeId)
  if (!edge) fail('not-found', `edge ${show(edgeId)} does not exist`)
  write(
    ctx,
    ['edge', edgeId],
    ['occupancy', edge.target.nodeId, edge.target.portId],
    ['incidence', edge.source.nodeId],
    ['incidence', edge.target.nodeId],
  )
  delete composition.edges[edgeId]
  removeItem(composition.edgeOrder, edgeId)
  ctx.expanded.push(op)
}

function setParam(ctx: Ctx, op: OpOf<'param.set'>): void {
  const { nodeId, paramId, base } = op.args
  const node = requireNode(ctx, nodeId)
  read(ctx, ['param.def', nodeId, paramId])
  const param = node.params.find((p) => p.id === paramId)
  if (!param) fail('not-found', `node ${show(nodeId)} has no param ${show(paramId)}`)
  if (base < param.min || base > param.max) {
    fail('out-of-range', `param ${show(paramId)} base ${base} is outside [${param.min}, ${param.max}]`)
  }
  param.base = base
  write(ctx, ['param.value', nodeId, paramId])
  ctx.expanded.push(op)
}

function requireNode(ctx: Ctx, nodeId: NodeId): GraphNode {
  read(ctx, ['node', nodeId])
  const node = own(ctx.draft.composition.nodes, nodeId)
  if (!node) fail('not-found', `node ${show(nodeId)} does not exist`)
  return node
}

function requirePort(ctx: Ctx, end: Endpoint, direction: Port['direction']): Port {
  const node = requireNode(ctx, end.nodeId)
  read(ctx, ['port', end.nodeId, end.portId])
  const port = node.ports.find((p) => p.id === end.portId)
  if (!port) fail('unknown-port', `node ${show(end.nodeId)} has no port ${show(end.portId)}`)
  if (port.direction !== direction) {
    fail('port-direction', `port ${show(end.nodeId)}/${show(end.portId)} has direction ${show(port.direction)}, expected ${show(direction)}`)
  }
  return port
}

/** Edge IDs (in edgeOrder) matching a predicate. */
function edgesWhere(ctx: Ctx, match: (edge: Edge) => boolean): EdgeId[] {
  const { edges, edgeOrder } = ctx.draft.composition
  return edgeOrder.filter((id) => {
    const edge = own(edges, id)
    return edge !== undefined && match(edge)
  })
}

/** Every resource a node owns: written when the node is added or removed. */
function nodeFootprint(node: GraphNode): ResourceKey[] {
  const id = node.id
  return [
    ['node', id],
    ['node.label', id],
    ...(node.code ? [['node.code', id] as ResourceKey] : []),
    ['layout', id],
    ['incidence', id],
    ...node.ports.flatMap((port): ResourceKey[] =>
      port.direction === 'in' ? [['port', id, port.id], ['occupancy', id, port.id]] : [['port', id, port.id]],
    ),
    ...node.params.flatMap((param): ResourceKey[] => [
      ['param.def', id, param.id],
      ['param.value', id, param.id],
    ]),
  ]
}

// ------------------------------------------------------------------ input validation

function checkState(state: CommandState): void {
  if (!isRecord(state)) fail('invalid-state', 'state must be an object')
  const { revision, document } = state
  if (!Number.isSafeInteger(revision) || revision < 0 || revision >= Number.MAX_SAFE_INTEGER) {
    fail('invalid-state', `revision must be a non-negative safe integer, got ${show(revision)}`)
  }
  if (!isRecord(document)) fail('invalid-state', 'document must be an object')
  const issue = jsonIssue(document, 'document')
  if (issue) fail('invalid-state', issue)
  const issues = validateProject(document)
  if (issues.length > 0) fail('invalid-state', 'document fails project validation', issues)
}

/** Validates the header and returns owned, structurally checked clones of the ops. */
function parseTransaction(tx: Transaction): Op[] {
  if (!isRecord(tx)) fail('invalid-transaction', 'transaction must be an object')
  if (!isId(tx.id)) fail('invalid-transaction', `transaction id must be a non-empty, non-reserved string, got ${show(tx.id)}`)
  if (typeof tx.label !== 'string') fail('invalid-transaction', 'transaction label must be a string')
  if (!ORIGINS.includes(tx.origin)) fail('invalid-transaction', `unknown origin ${show(tx.origin)}`)
  if (!Array.isArray(tx.ops)) fail('invalid-transaction', 'transaction ops must be an array')
  if (tx.ops.length === 0) fail('empty-transaction', 'transaction has no ops')
  const issue = jsonIssue(tx.ops, 'ops')
  if (issue) fail('invalid-json', issue)
  return cloneJson(tx.ops).map((op, i) => parseOp(op, `ops[${i}]`))
}

function parseOp(raw: unknown, at: string): Op {
  if (!isRecord(raw)) fail('invalid-op', `${at} must be an object`)
  const args = get(raw, 'args')
  if (!isRecord(args)) fail('invalid-op', `${at}.args must be an object`)
  const arg = (key: string): unknown => get(args, key)
  const id = (key: string): string => requireId(arg(key), `${at}.args.${key}`)
  const num = (key: string): number => requireNumber(arg(key), `${at}.args.${key}`)
  const type = get(raw, 'type')
  switch (type) {
    case 'node.add':
      return {
        type: 'node.add',
        args: { node: parseNode(arg('node'), `${at}.args.node`), position: parsePoint(arg('position'), `${at}.args.position`) },
      }
    case 'node.remove':
      return { type: 'node.remove', args: { nodeId: id('nodeId') } }
    case 'node.move':
      return { type: 'node.move', args: { nodeId: id('nodeId'), x: num('x'), y: num('y') } }
    case 'node.code.set': case 'node.js.set': {
      const source = arg('source')
      if (typeof source !== 'string') fail('invalid-op', `${at}.args.source must be a string`)
      return { type, args: { nodeId: id('nodeId'), source } }
    }
    case 'node.wek.set': return { type: 'node.wek.set', args: { nodeId: id('nodeId'), wek: arg('wek') as WekSpec } }
    case 'blend.edit': return { type: 'blend.edit', args: { nodeId: id('nodeId'), edit: cloneJson(arg('edit')) as BlendEditArgs['edit'], inverse: cloneJson(arg('inverse')) as BlendEditArgs['inverse'] } }
    case 'blend.moments': case 'blend.traces': { const k = type === 'blend.traces' ? 'traces' : 'moments', v = arg(k); return { type, args: { nodeId: id('nodeId'), [k]: v === null ? null : cloneJson(v) } } as unknown as Op }
    case 'blend.keep': return { type, args: { nodeId: id('nodeId'), copy: arg('copy'), sha256: arg('sha256') } } as Op
    case 'blend.links': return { type: 'blend.links', args: { nodeId: id('nodeId'), links: arg('links') === null ? null : cloneJson(arg('links')) as BlendLinksArgs['links'] } }
    case 'node.rename': {
      const label = arg('label')
      if (typeof label !== 'string') fail('invalid-op', `${at}.args.label must be a string`)
      return { type: 'node.rename', args: { nodeId: id('nodeId'), label } }
    }
    case 'edge.connect': {
      const edge = parseEdge(arg('edge'), `${at}.args.edge`), replace = arg('replace'), layer = arg('layer')
      for (const [k, v] of [['replace', replace], ['layer', layer]] as const) if (v !== undefined && typeof v !== 'boolean') fail('invalid-op', `${at}.args.${k} must be a boolean`)
      return { type: 'edge.connect', args: { edge, ...(replace !== undefined ? { replace: replace as boolean } : {}), ...(layer !== undefined ? { layer: layer as boolean } : {}) } }
    }
    case 'edge.layer.set': {
      const move = arg('move'), layer = arg('layer')
      if (move !== undefined && move !== 1 && move !== -1) fail('invalid-op', `${at}.args.move must be 1 or -1`)
      if (layer !== undefined && layerProblem(layer)) fail('invalid-op', `${at}.args.layer: ${layerProblem(layer)}`)
      return { type: 'edge.layer.set', args: { edgeId: id('edgeId'), ...(layer !== undefined ? { layer: layer as LayerBlend } : {}), ...(move !== undefined ? { move: move as 1 | -1 } : {}) } }
    }
    case 'edge.disconnect':
      return { type: 'edge.disconnect', args: { edgeId: id('edgeId') } }
    case 'param.set':
      return { type: 'param.set', args: { nodeId: id('nodeId'), paramId: id('paramId'), base: num('base') } }
    case 'link.route.add': {
      const route = arg('route') as LinkRoute
      if (!isRecord(route)) fail('invalid-op', `${at}.args.route must be an object`)
      const keys = ['id', 'from', 'to', 'inMin', 'inMax', 'outMin', 'outMax', 'round', 'on']
      if (Object.keys(route).some((k) => !keys.includes(k) && k !== 'curve' && k !== 'smooth' && k !== 'novelty' && k !== 'group') || keys.some((k) => !Object.hasOwn(route, k))) fail('invalid-op', `${at}.args.route has missing or unknown fields`)
      if (!isRecord(route.from) || Object.keys(route.from).sort().join() !== 'chan,path' || !isRecord(route.to) || Object.keys(route.to).sort().join() !== 'label,par,path') fail('invalid-op', `${at}.args.route from/to have missing or unknown fields`)
      const problem = routeProblem(route)
      if (problem) fail('invalid-op', `${at}.args.route: ${problem}`)
      return { type: 'link.route.add', args: { route } }
    }
    case 'link.route.remove':
      return { type: 'link.route.remove', args: { routeId: id('routeId') } }
    case 'link.route.update': {
      const changes = arg('changes')
      if (!isRecord(changes) || Object.keys(changes).length === 0) fail('invalid-op', `${at}.args.changes must be a non-empty object`)
      const out: RouteChanges = {}
      for (const [k, v] of Object.entries(changes)) {
        if (k === 'on' || k === 'round') { if (typeof v !== 'boolean') fail('invalid-op', `${at}.args.changes.${k} must be true or false`); out[k] = v }
        else if (k === 'inMin' || k === 'inMax' || k === 'outMin' || k === 'outMax') out[k] = requireNumber(v, `${at}.args.changes.${k}`)
        else if (k === 'smooth') out.smooth = requireNumber(v, `${at}.args.changes.smooth`)
        else if (k === 'novelty') out.novelty = requireNumber(v, `${at}.args.changes.novelty`)
        else if (k === 'curve') { const p = curveProblem(v); if (p) fail('invalid-op', `${at}.args.changes.curve: ${p}`); out.curve = (v as [number, number][]).map(([x, y]) => [x, y] as [number, number]) }
        else fail('invalid-op', `${at}.args.changes.${k} cannot be changed`)
      }
      return { type: 'link.route.update', args: { routeId: id('routeId'), changes: out } }
    }
    case 'link.mix.set': {
      const mix = arg('mix') as PictureMixSpec
      if (!isRecord(mix) || Object.keys(mix).sort().join() !== 'blend,front,mode,opacity,top') fail('invalid-op', `${at}.args.mix has missing or unknown fields`)
      const problem = mixProblem(mix)
      if (problem) fail('invalid-op', `${at}.args.mix: ${problem}`)
      return { type: 'link.mix.set', args: { mix } }
    }
    case 'link.blenderToTd.set': {
      const on = arg('on')
      if (typeof on !== 'boolean') fail('invalid-op', `${at}.args.on must be true or false`)
      return { type: 'link.blenderToTd.set', args: { on } }
    }
    case 'timing.set': case 'music.set': case 'timeline.set': {
      const r = parseTempoOp(type, arg, at)
      if ('problem' in r) fail('invalid-op', r.problem)
      return r.op
    }
    default:
      return fail('invalid-op', `${at}.type ${show(type)} is not a known op`)
  }
}

function parseNode(value: unknown, at: string): GraphNode {
  if (!isRecord(value)) fail('invalid-op', `${at} must be an object`)
  requireId(get(value, 'id'), `${at}.id`)
  const ports = get(value, 'ports')
  if (!Array.isArray(ports) || !ports.every((p: unknown) => isRecord(p) && isId(get(p, 'id')))) {
    fail('invalid-op', `${at}.ports must be an array of ports with ids`)
  }
  const params = get(value, 'params')
  if (!Array.isArray(params)) fail('invalid-op', `${at}.params must be an array`)
  params.forEach((param: unknown, i) => {
    const where = `${at}.params[${i}]`
    if (!isRecord(param) || !isId(get(param, 'id'))) fail('invalid-op', `${where} must be a param with an id`)
    const base = requireNumber(get(param, 'base'), `${where}.base`)
    const min = requireNumber(get(param, 'min'), `${where}.min`)
    const max = requireNumber(get(param, 'max'), `${where}.max`)
    if (base < min || base > max) fail('out-of-range', `${where}.base ${base} is outside [${min}, ${max}]`)
  })
  return value as unknown as GraphNode
}

function parseEdge(value: unknown, at: string): Edge {
  if (!isRecord(value)) fail('invalid-op', `${at} must be an object`)
  requireId(get(value, 'id'), `${at}.id`)
  for (const end of ['source', 'target']) {
    const endpoint = get(value, end)
    if (!isRecord(endpoint)) fail('invalid-op', `${at}.${end} must be an endpoint`)
    requireId(get(endpoint, 'nodeId'), `${at}.${end}.nodeId`)
    requireId(get(endpoint, 'portId'), `${at}.${end}.portId`)
  }
  return value as unknown as Edge
}

function parsePoint(value: unknown, at: string): Point {
  if (!isRecord(value)) fail('invalid-op', `${at} must be an object`)
  requireNumber(get(value, 'x'), `${at}.x`)
  requireNumber(get(value, 'y'), `${at}.y`)
  return value as unknown as Point
}

function requireId(value: unknown, at: string): string {
  if (!isId(value)) fail('invalid-id', `${at} must be a non-empty, non-reserved string, got ${show(value)}`)
  return value
}

function requireNumber(value: unknown, at: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) fail('invalid-op', `${at} must be a finite number, got ${show(value)}`)
  return value
}

/** Keys that would hit prototype machinery (and that Immer refuses to patch). */
const RESERVED_KEYS: ReadonlySet<string> = new Set(['__proto__', 'constructor', 'prototype'])

const isId = (value: unknown): value is string =>
  typeof value === 'string' && value.length > 0 && !RESERVED_KEYS.has(value)

/**
 * Returns a description of the first value that would not survive a JSON round trip
 * unchanged (functions, class instances, Map/Set/Date, cycles, undefined, NaN/Infinity, -0,
 * holes, accessors, symbol or reserved keys), or undefined if `value` is plain JSON.
 */
function jsonIssue(value: unknown, path: string, ancestors: Set<object> = new Set()): string | undefined {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return undefined
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return `${path} is a non-finite number`
    return Object.is(value, -0) ? `${path} is -0, which JSON cannot preserve` : undefined
  }
  if (typeof value !== 'object') return `${path} is a ${typeof value}, which is not JSON`
  if (ancestors.has(value)) return `${path} is part of a cycle`
  const isArray = Array.isArray(value)
  const proto: unknown = Object.getPrototypeOf(value)
  if (isArray ? proto !== Array.prototype : proto !== Object.prototype && proto !== null) {
    return `${path} is not a plain object or array`
  }
  if (Object.getOwnPropertySymbols(value).length > 0) return `${path} has symbol keys`
  const names = Object.getOwnPropertyNames(value).filter((name) => !(isArray && name === 'length'))
  if (isArray && (names.length !== (value as unknown[]).length || names.some((name, i) => name !== String(i)))) {
    return `${path} is a sparse array or has extra properties`
  }
  ancestors.add(value)
  try {
    for (const name of names) {
      const at = isArray ? `${path}[${name}]` : `${path}.${name}`
      if (RESERVED_KEYS.has(name)) return `${at} uses a reserved key`
      const descriptor = Object.getOwnPropertyDescriptor(value, name)
      if (!descriptor || !descriptor.enumerable || !('value' in descriptor)) return `${at} is not a plain data property`
      const issue = jsonIssue(descriptor.value, at, ancestors)
      if (issue) return issue
    }
    return undefined
  } finally {
    ancestors.delete(value)
  }
}

// ------------------------------------------------------------------ helpers

class Abort {
  readonly error: CommandError
  constructor(error: CommandError) {
    this.error = error
  }
}

function fail(code: CommandErrorCode, message: string, issues?: readonly CommandIssue[]): never {
  throw new Abort(issues && issues.length > 0 ? { code, message, issues: [...issues] } : { code, message })
}

const hasOwn = (obj: object, key: string): boolean => Object.prototype.hasOwnProperty.call(obj, key)

const own = <T>(record: Record<string, T>, key: string): T | undefined => (hasOwn(record, key) ? record[key] : undefined)

const get = (obj: Record<string, unknown>, key: string): unknown => (hasOwn(obj, key) ? obj[key] : undefined)

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

function removeItem(list: string[], item: string): void {
  const index = list.indexOf(item)
  if (index >= 0) list.splice(index, 1)
}

/** Deep copy of an already JSON-validated value. */
function cloneJson<T>(value: T): T {
  return copyJson(value) as T
}

function copyJson(value: unknown): unknown {
  if (Array.isArray(value)) return value.map((item: unknown) => copyJson(item))
  if (!isRecord(value)) return value
  const copy: Record<string, unknown> = {}
  for (const key of Object.keys(value)) copy[key] = copyJson(value[key])
  return copy
}

function show(value: unknown): string {
  if (typeof value === 'string') return JSON.stringify(value)
  if (typeof value === 'number' || typeof value === 'boolean') return String(value)
  return value === null ? 'null' : typeof value
}

export { timingProblem } from './timeline.ts'
