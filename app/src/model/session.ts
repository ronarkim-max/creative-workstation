import { freeze } from 'immer'
import {
  executeTransaction,
  resourceKey,
  type CommandError,
  type CommandState,
  type CommandSuccess,
  type ExecutionAnalysis,
  type Op,
  type ResourceKey,
  type Transaction,
} from './commands.ts'
import { createDocumentStore, type DocumentStore, type HistoryEntry } from './history.ts'
import type { GraphNode, NodeId, ParamId, Project } from './types.ts'
import { ProjectFormatException, serializeProject as serializePlain } from './format.ts'

// ------------------------------------------------------------------ public types: proposals

export type SessionErrorCode =
  | 'invalid-input'
  | 'invalid-key'
  | 'empty-scope'
  | 'out-of-scope'
  | 'command-failed'
  | 'unknown-proposal'
  | 'already-applied'
  | 'project-mismatch'
  | 'history-expired'
  | 'structurally-invalid'
  | 'dispatch-failed'
  | 'empty-selection'
  | 'not-found'
  | 'no-changes'

export interface SessionError {
  readonly code: SessionErrorCode
  readonly message: string
  /** Resource keys relevant to the failure (out-of-scope writes, conflicts, missing targets). */
  readonly keys?: readonly string[]
  readonly cause?: CommandError
}

/** What the proposal would do when run against `fromRevision`. */
export interface ProposalPreview {
  readonly fromRevision: number
  readonly document: Project
  readonly execution: ExecutionAnalysis
  readonly ops: readonly Op[]
  readonly writeKeys: readonly string[]
  readonly blocked: readonly string[]
}

/**
 * Immutable, detached description of a model-suggested change. Proposals are produced by the
 * validated proposal adapter; they are checked against the live store before every application.
 */
export interface Proposal {
  readonly id: string
  /** Human-readable intent, taken from the transaction label. */
  readonly intent: string
  readonly projectId: string
  readonly baseRevision: number
  readonly baseDocument: Project
  /** Semantic ops (origin 'ai'); always re-executed, never replayed as patches. */
  readonly transaction: Transaction
  /** Declared reads plus command-derived reads plus node/port/occupancy/incidence references. */
  readonly readKeys: readonly string[]
  readonly declaredReadKeys: readonly string[]
  readonly writeKeys: readonly string[]
  /** Exact approved write keys; no wildcards. */
  readonly scope: readonly string[]
  /** Blocked edge/reason signatures already present in the proposal's own preview. */
  readonly baselineBlocked: readonly string[]
}

export interface ProposalOptions {
  readKeys: readonly string[]
  scope: readonly string[]
}

export type ProposalResult =
  | { readonly ok: true; readonly proposal: Proposal; readonly preview: ProposalPreview }
  | { readonly ok: false; readonly error: SessionError }

export interface ReadyResult {
  readonly status: 'ready'
  readonly revision: number
  readonly preview: ProposalPreview
}

export interface NeedsConfirmationResult {
  readonly status: 'needs-confirmation'
  /** The exact committed revision that must be passed as `confirmRevision`. */
  readonly revision: number
  readonly conflicts: readonly string[]
  readonly newBlocked: readonly string[]
  /** The proposal re-executed on the current document. */
  readonly preview: ProposalPreview
  readonly staleConfirmation: boolean
  readonly message: string
}

export interface DeferredResult {
  readonly status: 'deferred'
  readonly message: string
}

export interface FailedResult {
  readonly status: 'failed'
  readonly error: SessionError
}

export type DryRunResult = ReadyResult | NeedsConfirmationResult | DeferredResult | FailedResult

export interface AppliedResult {
  readonly status: 'applied'
  readonly entry: HistoryEntry
  readonly revision: number
  /** Conflicts and newly blocked items the caller explicitly accepted (empty when none). */
  readonly confirmed: { readonly conflicts: readonly string[]; readonly newBlocked: readonly string[] }
  readonly message: string
}

export type ApplyResult = AppliedResult | NeedsConfirmationResult | DeferredResult | FailedResult

export interface ApplyOptions {
  /** Accept conflicts/new blocks shown for exactly this committed revision. */
  confirmRevision?: number
  /**
   * WORLD-LANE-TOUCH(R4 7번): 적용할 때 같은 칸에 덧붙일 명령 — 제안을 적용한 뒤의 문서를 보고 만듦(예: 타임라인이 잡은 값을 AI가 고치면 그 자리 점 —
   * loop/lane-touch.ts aiLaneTouch). 범위(scope) 검사는 제안 명령에만 — 덧붙인 것은 부르는 쪽의 규칙. 실행 취소 한 칸 그대로.
   */
  alsoOps?: (after: Project, tx: Transaction) => readonly Op[]
}

// ------------------------------------------------------------------ public types: experiments & files

export interface Experiment {
  /** Frozen detached snapshot of the parent at fork time. */
  readonly base: CommandState
  /** Independent store; edits here never touch the parent. */
  readonly store: DocumentStore
}

export interface ParamTarget {
  readonly nodeId: NodeId
  readonly paramId: ParamId
}

export {
  MAX_PROJECT_BYTES,
  ProjectFormatException,
  parseProject,
  type ParseProjectResult,
  type ProjectFormatError,
  type ProjectFormatErrorCode,
} from './format.ts'

/**
 * EXT-STATE-01: 저장(파일 저장·자동 저장)할 때만 작품에 덧붙일 것 — 앱 층이 등록한다(바깥 앱 상태 사본 · app/ext-state-run.ts).
 * 모델은 그것이 무엇인지 모른다. 덧붙인 판이 너무 크면(`too-large`) 덧붙이기 쪽에 한 번 더 작게 달라고 하고(lean),
 * 그래도 안 되면 덧붙이지 않은 그대로 저장한다(저장이 실패하지 않게). 등록이 없으면 format.ts의 serializeProject와 같다.
 */
export type SaveExtras = (project: Project, lean: boolean) => Project
let saveExtras: SaveExtras | null = null
export function setSaveExtras(fn: SaveExtras | null): void { saveExtras = fn }
export function serializeProject(project: Project): string {
  if (!saveExtras) return serializePlain(project)
  for (const lean of [false, true]) {
    let extended: Project
    try { extended = saveExtras(project, lean) } catch { break }
    try { return serializePlain(extended) } catch (e) { if (!(e instanceof ProjectFormatException) || e.code !== 'too-large') break }
  }
  return serializePlain(project)
}

// ------------------------------------------------------------------ resource keys

const KEY_ARITY: Readonly<Record<ResourceKey[0], number>> = {
  node: 1,
  'node.label': 1,
  'node.code': 1,
  layout: 1,
  incidence: 1,
  port: 2,
  occupancy: 2,
  edge: 1,
  'param.def': 2,
  'param.value': 2,
  'link.route': 1,
  'link.mix': 1,
  'link.blenderToTd': 1,
  timing: 1,
  music: 1,
  timeline: 1,
}

/** True for an exact, canonical resource key string. Wildcards and partial keys are rejected. */
export function isExactResourceKey(key: unknown): key is string {
  if (typeof key !== 'string') return false
  let parsed: unknown
  try {
    parsed = JSON.parse(key)
  } catch {
    return false
  }
  if (!Array.isArray(parsed) || typeof parsed[0] !== 'string' || !Object.hasOwn(KEY_ARITY, parsed[0])) return false
  const arity = KEY_ARITY[parsed[0] as ResourceKey[0]]
  const parts = parsed.slice(1)
  return (
    parts.length === arity &&
    parts.every((p) => typeof p === 'string' && p !== '' && !p.includes('*')) &&
    JSON.stringify(parsed) === key
  )
}

const sortedUnion = (...lists: (readonly string[])[]): string[] => [...new Set(lists.flat())].sort()

const own = <T>(record: Record<string, T>, key: string): T | undefined =>
  Object.hasOwn(record, key) ? record[key] : undefined

/** Structural references an op depends on, resolved against the document it was planned on. */
function referencedKeys(ops: readonly Op[], doc: Project): string[] {
  const keys = new Set<string>()
  const add = (key: ResourceKey) => keys.add(resourceKey(key))
  const { nodes, edges, edgeOrder } = doc.composition
  const edgeRefs = (edgeId: string) => {
    add(['edge', edgeId])
    const edge = own(edges, edgeId)
    if (!edge) return
    add(['incidence', edge.source.nodeId])
    add(['incidence', edge.target.nodeId])
    add(['occupancy', edge.target.nodeId, edge.target.portId])
  }
  for (const op of ops) {
    switch (op.type) {
      case 'node.add':
        add(['node', op.args.node.id])
        add(['layout', op.args.node.id])
        break
      case 'node.remove': {
        const { nodeId } = op.args
        add(['node', nodeId])
        add(['incidence', nodeId])
        add(['layout', nodeId])
        for (const port of own(nodes, nodeId)?.ports ?? []) {
          add(['port', nodeId, port.id])
          add(['occupancy', nodeId, port.id])
        }
        for (const edgeId of edgeOrder) {
          const edge = own(edges, edgeId)
          if (edge && (edge.source.nodeId === nodeId || edge.target.nodeId === nodeId)) edgeRefs(edgeId)
        }
        break
      }
      case 'node.move':
        add(['node', op.args.nodeId])
        add(['layout', op.args.nodeId])
        break
      case 'node.rename':
        add(['node', op.args.nodeId])
        add(['node.label', op.args.nodeId])
        break
      case 'node.code.set':
      case 'node.js.set':
      case 'node.wek.set':
        add(['node', op.args.nodeId])
        add(['node.code', op.args.nodeId])
        break
      case 'edge.connect': {
        const { edge } = op.args
        add(['edge', edge.id])
        for (const end of [edge.source, edge.target]) {
          add(['node', end.nodeId])
          add(['incidence', end.nodeId])
          add(['port', end.nodeId, end.portId])
        }
        add(['occupancy', edge.target.nodeId, edge.target.portId])
        break
      }
      case 'edge.disconnect':
        edgeRefs(op.args.edgeId)
        break
      case 'param.set':
        add(['node', op.args.nodeId])
        add(['param.def', op.args.nodeId, op.args.paramId])
        add(['param.value', op.args.nodeId, op.args.paramId])
        break
    }
  }
  return [...keys]
}

// ------------------------------------------------------------------ blocked-edge signatures

function blockedSignatures(execution: ExecutionAnalysis): string[] {
  if (!execution.ok) return []
  return execution.edges.flatMap(edge => edge.status === 'blocked'
    ? edge.reasons.map(reason => JSON.stringify([edge.edgeId, reason])) : []).sort()
}

// ------------------------------------------------------------------ proposals

const issued = new WeakSet<Proposal>()
const applied = new WeakMap<DocumentStore, WeakSet<Proposal>>()
let proposalSeq = 0
let adoptionSeq = 0

const sessionError = (code: SessionErrorCode, message: string, extra: Omit<SessionError, 'code' | 'message'> = {}): SessionError =>
  freeze({ code, message, ...extra }, true)
const rejected = (...args: Parameters<typeof sessionError>): ProposalResult => ({ ok: false, error: sessionError(...args) })
const failed = (...args: Parameters<typeof sessionError>): FailedResult => ({ status: 'failed', error: sessionError(...args) })

function previewOf(fromRevision: number, result: CommandSuccess): ProposalPreview {
  return freeze({
    fromRevision,
    document: result.state.document,
    execution: result.execution,
    ops: result.entry.ops,
    writeKeys: result.entry.writeKeys,
    blocked: freeze(blockedSignatures(result.execution)),
  })
}

function keyList(value: unknown, name: string): string[] | SessionError {
  if (!Array.isArray(value)) return sessionError('invalid-input', `${name} must be an array of resource keys.`)
  const invalid = value.filter((k) => !isExactResourceKey(k)).map((k) => String(k))
  if (invalid.length > 0) {
    return sessionError('invalid-key', `${name} must contain exact resource keys only (no wildcards).`, { keys: invalid })
  }
  return sortedUnion(value as string[])
}

function isCommandState(value: unknown): value is CommandState {
  if (typeof value !== 'object' || value === null) return false
  const state = value as Partial<CommandState>
  return (
    Number.isInteger(state.revision) &&
    (state.revision ?? -1) >= 0 &&
    typeof state.document === 'object' &&
    state.document !== null
  )
}

/**
 * Plans `tx` against `base`. Write keys come from executing the transaction; any write outside the
 * exact `scope` rejects the whole proposal.
 */
export function createProposal(base: CommandState, tx: Transaction, options: ProposalOptions): ProposalResult {
  let input: { base: unknown; tx: unknown; readKeys: unknown; scope: unknown }
  try {
    input = structuredClone({ base, tx, readKeys: options?.readKeys, scope: options?.scope })
  } catch {
    return rejected('invalid-input', 'Proposal input must be plain cloneable data.')
  }
  if (!isCommandState(input.base)) return rejected('invalid-input', 'Base must be a committed command state.')
  if (typeof input.tx !== 'object' || input.tx === null) return rejected('invalid-input', 'Transaction must be an object.')
  const declared = keyList(input.readKeys, 'readKeys')
  if (!Array.isArray(declared)) return { ok: false, error: declared }
  const scope = keyList(input.scope, 'scope')
  if (!Array.isArray(scope)) return { ok: false, error: scope }
  if (scope.length === 0) return rejected('empty-scope', 'An explicit, non-empty write scope is required.')

  const baseState = input.base
  const transaction = { ...(input.tx as Transaction), origin: 'ai' } as Transaction
  const result = executeTransaction(baseState, transaction)
  if (!result.ok) {
    return rejected('command-failed', `Proposal is invalid at revision ${baseState.revision}: ${result.error.message}`, {
      cause: result.error,
    })
  }
  const outside = result.entry.writeKeys.filter((k) => !scope.includes(k))
  if (outside.length > 0) {
    return rejected('out-of-scope', 'Proposal writes outside its approved scope and was rejected as a whole.', {
      keys: outside,
    })
  }

  const proposal: Proposal = freeze(
    {
      id: `proposal-${++proposalSeq}`,
      intent: transaction.label,
      projectId: baseState.document.id,
      baseRevision: baseState.revision,
      baseDocument: baseState.document,
      transaction,
      readKeys: sortedUnion(declared, result.entry.readKeys, referencedKeys(transaction.ops, baseState.document)),
      declaredReadKeys: declared,
      writeKeys: sortedUnion(result.entry.writeKeys),
      scope,
      baselineBlocked: blockedSignatures(result.execution),
    },
    true,
  )
  issued.add(proposal)
  return { ok: true, proposal, preview: previewOf(baseState.revision, result) }
}

interface Checked {
  readonly status: 'checked'
  readonly revision: number
  readonly conflicts: readonly string[]
  readonly newBlocked: readonly string[]
  readonly preview: ProposalPreview
  readonly after: Project
}

function evaluate(store: DocumentStore, proposal: Proposal): Checked | DeferredResult | FailedResult {
  if (!issued.has(proposal)) return failed('unknown-proposal', 'Only proposals created by createProposal can be applied.')
  if (applied.get(store)?.has(proposal)) {
    return failed('already-applied', `Proposal "${proposal.intent}" was already applied to this document.`)
  }
  const gesture = store.getSnapshot().gesture
  if (gesture) {
    return {
      status: 'deferred',
      message: `Gesture "${gesture.key}" is in progress; proposals wait until it is committed or cancelled.`,
    }
  }
  const current = store.getCommittedState()
  if (current.document.id !== proposal.projectId) {
    return failed('project-mismatch', `Proposal targets project "${proposal.projectId}", not "${current.document.id}".`)
  }
  const changed = store.getChangesSince(proposal.baseRevision)
  if (!changed) {
    return failed(
      'history-expired',
      `Changes since revision ${proposal.baseRevision} can no longer be verified; create a new proposal.`,
    )
  }
  const touched = new Set([...proposal.readKeys, ...proposal.writeKeys])
  const conflicts = freeze(changed.filter((k) => touched.has(k)))
  const rerun = executeTransaction(current, structuredClone(proposal.transaction))
  if (!rerun.ok) {
    return failed('structurally-invalid', `Proposal no longer applies to revision ${current.revision}: ${rerun.error.message}`, {
      keys: conflicts,
      cause: rerun.error,
    })
  }
  const outside = rerun.entry.writeKeys.filter((k) => !proposal.scope.includes(k))
  if (outside.length > 0) {
    return failed('out-of-scope', 'On the current document the proposal would write outside its approved scope.', {
      keys: outside,
    })
  }
  const preview = previewOf(current.revision, rerun)
  const baseline = new Set(proposal.baselineBlocked)
  const newBlocked = freeze(preview.blocked.filter((b) => !baseline.has(b)))
  return { status: 'checked', revision: current.revision, conflicts, newBlocked, preview, after: rerun.state.document }
}

function classify(proposal: Proposal, checked: Checked, confirmRevision?: number): ReadyResult | NeedsConfirmationResult {
  const { revision, conflicts, newBlocked, preview } = checked
  if (conflicts.length === 0 && newBlocked.length === 0) return { status: 'ready', revision, preview }
  const staleConfirmation = confirmRevision !== undefined && confirmRevision !== revision
  const reasons = [
    conflicts.length > 0 ? `changed since revision ${proposal.baseRevision}: ${conflicts.join(', ')}` : '',
    newBlocked.length > 0 ? `newly blocked: ${newBlocked.join(', ')}` : '',
  ].filter(Boolean)
  const stale = staleConfirmation ? `Confirmation for revision ${confirmRevision} is stale. ` : ''
  return {
    status: 'needs-confirmation',
    revision,
    conflicts,
    newBlocked,
    preview,
    staleConfirmation,
    message: `${stale}Review required (${reasons.join('; ')}). Confirm revision ${revision} to apply, or discard the proposal to keep the current document.`,
  }
}

/** Checks a proposal against the store's current committed state. Never mutates the store. */
export function dryRun(store: DocumentStore, proposal: Proposal): DryRunResult {
  const checked = evaluate(store, proposal)
  return checked.status === 'checked' ? classify(proposal, checked) : checked
}

/**
 * Re-checks and applies a proposal as a single undoable 'ai' entry. Conflicts and newly blocked
 * edges require `confirmRevision` equal to the current committed revision; structural, scope and
 * history failures can never be overridden.
 */
export function applyProposal(store: DocumentStore, proposal: Proposal, options: ApplyOptions = {}): ApplyResult {
  const checked = evaluate(store, proposal)
  if (checked.status !== 'checked') return checked
  const verdict = classify(proposal, checked, options.confirmRevision)
  if (verdict.status === 'needs-confirmation' && options.confirmRevision !== checked.revision) return verdict

  const tx = structuredClone(proposal.transaction), also = options.alsoOps?.(checked.after, tx) ?? []
  const result = store.dispatch(also.length ? { ...tx, ops: [...tx.ops, ...also] } : tx)
  if (!result.ok) return failed('dispatch-failed', `The document rejected the proposal: ${result.error.message}`)
  const used = applied.get(store) ?? new WeakSet<Proposal>()
  used.add(proposal)
  applied.set(store, used)
  return {
    status: 'applied',
    entry: result.entry,
    revision: store.getCommittedState().revision,
    confirmed: { conflicts: checked.conflicts, newBlocked: checked.newBlocked },
    message: `Applied "${proposal.intent}" as one undoable step.`,
  }
}

// ------------------------------------------------------------------ experiments

export function forkExperiment(parent: DocumentStore): Experiment {
  const committed = parent.getCommittedState()
  const base: CommandState = freeze(
    { document: structuredClone(committed.document), revision: committed.revision },
    true,
  )
  return freeze({ base, store: createDocumentStore(base.document) })
}

const paramIn = (nodes: Record<NodeId, GraphNode>, target: ParamTarget) =>
  own(nodes, target.nodeId)?.params.find((p) => p.id === target.paramId)

/** Proposes adopting only the selected parameter values from the experiment's committed document. */
export function proposalFromExperiment(experiment: Experiment, selection: readonly ParamTarget[], label?: string): ProposalResult {
  if (!Array.isArray(selection) || selection.length === 0) {
    return rejected('empty-selection', 'Select at least one parameter to adopt.')
  }
  const baseNodes = experiment.base.document.composition.nodes
  const branchNodes = experiment.store.getCommittedState().document.composition.nodes
  const ops: Op[] = []
  const keys: string[] = []
  const seen = new Set<string>()
  for (const target of selection) {
    if (typeof target?.nodeId !== 'string' || typeof target.paramId !== 'string') {
      return rejected('invalid-input', 'Each selection item needs string nodeId and paramId.')
    }
    const key = resourceKey(['param.value', target.nodeId, target.paramId])
    if (seen.has(key)) continue
    seen.add(key)
    const before = paramIn(baseNodes, target)
    const after = paramIn(branchNodes, target)
    if (!before || !after) {
      return rejected('not-found', `Parameter ${target.nodeId}.${target.paramId} is missing from the base or experiment.`, {
        keys: [key],
      })
    }
    if (Object.is(before.base, after.base)) continue
    ops.push({ type: 'param.set', args: { nodeId: target.nodeId, paramId: target.paramId, base: after.base } })
    keys.push(key)
  }
  if (ops.length === 0) return rejected('no-changes', 'The selected parameters are unchanged in the experiment.')
  const tx: Transaction = {
    id: `adopt-experiment-${++adoptionSeq}`,
    label: label ?? `Adopt ${ops.length} parameter${ops.length === 1 ? '' : 's'} from experiment`,
    origin: 'ai',
    ops,
  }
  return createProposal(experiment.base, tx, { readKeys: keys, scope: keys })
}

