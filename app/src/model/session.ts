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
import type { ExternalLinks, GraphNode, NodeId, ParamId, Project } from './types.ts'
import { migrateLinksIntoGraph } from './links.ts'
import { validateProject } from './validate.ts'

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

export type ProjectFormatErrorCode =
  | 'invalid-input'
  | 'too-large'
  | 'invalid-json'
  | 'too-deep'
  | 'unsupported-schema'
  | 'dangerous-key'
  | 'non-finite-number'
  | 'negative-zero'
  | 'non-json-value'
  | 'invalid-shape'
  | 'unknown-field'
  | 'invalid-document'

export interface ProjectFormatError {
  readonly code: ProjectFormatErrorCode
  readonly message: string
}

export type ParseProjectResult =
  | { readonly ok: true; readonly document: Project }
  | { readonly ok: false; readonly error: ProjectFormatError }

export class ProjectFormatException extends Error {
  readonly code: ProjectFormatErrorCode
  constructor(code: ProjectFormatErrorCode, message: string) {
    super(message)
    this.name = 'ProjectFormatException'
    this.code = code
  }
}

export const MAX_PROJECT_BYTES = 2 * 1024 * 1024

// ------------------------------------------------------------------ resource keys

const KEY_ARITY: Readonly<Record<ResourceKey[0], number>> = {
  node: 1,
  'node.label': 1,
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
  return { status: 'checked', revision: current.revision, conflicts, newBlocked, preview }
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

  const result = store.dispatch(structuredClone(proposal.transaction))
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

// ------------------------------------------------------------------ project files

const MAX_DEPTH = 64
const DANGEROUS_KEYS = new Set(['__proto__', 'prototype', 'constructor'])
const NODE_KINDS: readonly string[] = ['source', 'mapper', 'audio', 'visual', 'output', 'delay', 'external', 'mapping']
const DOMAINS: readonly string[] = ['control', 'audio', 'image', 'event']
const DELAY_UNITS: readonly string[] = ['samples', 'frames', 'control-ticks', 'event-ticks']

const formatError = (code: ProjectFormatErrorCode, message: string) => new ProjectFormatException(code, message)

/** Plain-JSON guard: plain objects/arrays, finite non-negative-zero numbers, no dangerous keys. */
function checkJson(value: unknown, path: string, depth: number): void {
  if (depth > MAX_DEPTH) throw formatError('too-deep', `${path}: nesting exceeds ${MAX_DEPTH} levels.`)
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw formatError('non-finite-number', `${path}: numbers must be finite.`)
    if (Object.is(value, -0)) throw formatError('negative-zero', `${path}: -0 is not supported.`)
    return
  }
  if (typeof value !== 'object') throw formatError('non-json-value', `${path}: ${typeof value} is not JSON data.`)
  const isArray = Array.isArray(value)
  const proto: unknown = Object.getPrototypeOf(value)
  if (!isArray && proto !== Object.prototype && proto !== null) {
    throw formatError('non-json-value', `${path}: only plain objects are allowed.`)
  }
  if (isArray) {
    for (let i = 0; i < value.length; i++) {
      if (!Object.hasOwn(value, i)) throw formatError('non-json-value', `${path}[${i}]: sparse arrays are not allowed.`)
    }
  }
  for (const key of Reflect.ownKeys(value)) {
    if (typeof key === 'symbol') throw formatError('non-json-value', `${path}: symbol keys are not allowed.`)
    if (isArray && key === 'length') continue
    if (DANGEROUS_KEYS.has(key)) throw formatError('dangerous-key', `${path}: key "${key}" is not allowed.`)
    const descriptor = Object.getOwnPropertyDescriptor(value, key)
    if (!descriptor || !('value' in descriptor)) {
      throw formatError('non-json-value', `${path}.${key}: accessor properties are not allowed.`)
    }
    // Like JSON, undefined object properties are treated as absent.
    if (descriptor.value === undefined && !isArray) continue
    checkJson(descriptor.value, isArray ? `${path}[${key}]` : `${path}.${key}`, depth + 1)
  }
}

type Rec = Record<string, unknown>
const isRec = (v: unknown): v is Rec => typeof v === 'object' && v !== null && !Array.isArray(v)
const shapeError = (path: string, message: string): never => {
  throw formatError('invalid-shape', `${path}: ${message}`)
}

/** Requires `required` fields and rejects unknown ones (undefined-valued keys count as absent). */
function fields(value: unknown, path: string, required: readonly string[], optional: readonly string[] = []): Rec {
  if (!isRec(value)) return shapeError(path, 'expected an object')
  for (const key of required) if (value[key] === undefined) shapeError(path, `missing field "${key}"`)
  for (const key of Object.keys(value)) {
    if (value[key] !== undefined && !required.includes(key) && !optional.includes(key)) {
      throw formatError('unknown-field', `${path}: unknown field "${key}"`)
    }
  }
  return value
}

const text = (v: unknown, path: string): string => (typeof v === 'string' ? v : shapeError(path, 'expected a string'))
const finite = (v: unknown, path: string): number => (typeof v === 'number' ? v : shapeError(path, 'expected a number'))
const list = (v: unknown, path: string): unknown[] => (Array.isArray(v) ? v : shapeError(path, 'expected an array'))
const record = (v: unknown, path: string): Rec => (isRec(v) ? v : shapeError(path, 'expected an object'))
const oneOf = (v: unknown, path: string, allowed: readonly string[]): void => {
  if (typeof v !== 'string' || !allowed.includes(v)) shapeError(path, `expected one of ${allowed.join(', ')}`)
}

function checkPort(value: unknown, path: string): void {
  const isInput = isRec(value) && value.direction === 'in'
  const port = isInput
    ? fields(value, path, ['id', 'label', 'domain', 'direction', 'accepts'], ['combine'])
    : fields(value, path, ['id', 'label', 'domain', 'direction'])
  text(port.id, `${path}.id`)
  text(port.label, `${path}.label`)
  oneOf(port.domain, `${path}.domain`, DOMAINS)
  oneOf(port.direction, `${path}.direction`, ['in', 'out'])
  if (!isInput) return
  oneOf(port.accepts, `${path}.accepts`, ['single', 'multi'])
  if (port.combine !== undefined) oneOf(port.combine, `${path}.combine`, ['control-sum', 'event-merge', 'audio-sum'])
}

function checkNode(value: unknown, path: string): void {
  const node = fields(value, path, ['id', 'kind', 'label', 'mock', 'ports', 'params'], ['feedthrough', 'delay', 'material', 'external', 'mapping'])
  if (node.external !== undefined) {
    const at = `${path}.external`, b = record(node.external, at)
    oneOf(b.program, `${at}.program`, ['td', 'blender'])
    const e = b.program === 'td' ? fields(b, at, ['program', 'path', 'chan']) : fields(b, at, ['program', 'path', 'par', 'label'])
    for (const k of Object.keys(e)) text(e[k], `${at}.${k}`)
  }
  if (node.mapping !== undefined) checkRouteSettings(record(node.mapping, `${path}.mapping`), `${path}.mapping`, false)
  if (node.material !== undefined) {
    const at = `${path}.material`
    const m = fields(node.material, at, ['kind', 'samples', 'rate', 'sourceId', 'sourceName'])
    oneOf(m.kind, `${at}.kind`, ['motion'])
    const samples = list(m.samples, `${at}.samples`)
    if (samples.length < 2 || samples.length > 4000) shapeError(`${at}.samples`, 'expected 2..4000 samples')
    samples.forEach((v, i) => { if (finite(v, `${at}.samples[${i}]`) < 0) shapeError(`${at}.samples[${i}]`, 'expected a non-negative number') })
    if (!(finite(m.rate, `${at}.rate`) > 0)) shapeError(`${at}.rate`, 'expected a positive number')
    text(m.sourceId, `${at}.sourceId`)
    text(m.sourceName, `${at}.sourceName`)
  }
  text(node.id, `${path}.id`)
  oneOf(node.kind, `${path}.kind`, NODE_KINDS)
  text(node.label, `${path}.label`)
  if (typeof node.mock !== 'boolean') shapeError(`${path}.mock`, 'expected a boolean')
  list(node.ports, `${path}.ports`).forEach((port, i) => checkPort(port, `${path}.ports[${i}]`))
  list(node.params, `${path}.params`).forEach((item, i) => {
    const at = `${path}.params[${i}]`
    const param = fields(item, at, ['id', 'label', 'base', 'min', 'max'], ['unit'])
    text(param.id, `${at}.id`)
    text(param.label, `${at}.label`)
    for (const key of ['base', 'min', 'max']) finite(param[key], `${at}.${key}`)
    if (param.unit !== undefined) text(param.unit, `${at}.unit`)
  })
  if (node.feedthrough !== undefined) {
    list(node.feedthrough, `${path}.feedthrough`).forEach((item, i) => {
      const at = `${path}.feedthrough[${i}]`
      const pair = list(item, at)
      if (pair.length !== 2) shapeError(at, 'expected [inputPortId, outputPortId]')
      text(pair[0], `${at}[0]`)
      text(pair[1], `${at}[1]`)
    })
  }
  if (node.delay !== undefined) {
    const delay = fields(node.delay, `${path}.delay`, ['amount', 'unit'])
    finite(delay.amount, `${path}.delay.amount`)
    oneOf(delay.unit, `${path}.delay.unit`, DELAY_UNITS)
  }
}

function checkEndpoint(value: unknown, path: string): void {
  const end = fields(value, path, ['nodeId', 'portId'])
  text(end.nodeId, `${path}.nodeId`)
  text(end.portId, `${path}.portId`)
}

/** 잇기 설정의 정확한 모양(v2 links.routes[i]와 v3 mapping 노드가 함께 씀). 규칙(범위·곡선)은 validateProject. */
function checkRouteSettings(r: Rec, at: string, withEnds: boolean): void {
  const core = ['inMin', 'inMax', 'outMin', 'outMax', 'round', 'on']
  fields(r, at, withEnds ? ['id', 'from', 'to', ...core] : core, ['curve', 'smooth', 'novelty', 'group'])
  if (withEnds) {
    text(r.id, `${at}.id`)
    const from = fields(r.from, `${at}.from`, ['path', 'chan']); text(from.path, `${at}.from.path`); text(from.chan, `${at}.from.chan`)
    const to = fields(r.to, `${at}.to`, ['path', 'par', 'label']); text(to.path, `${at}.to.path`); text(to.par, `${at}.to.par`); text(to.label, `${at}.to.label`)
  }
  for (const k of ['inMin', 'inMax', 'outMin', 'outMax']) finite(r[k], `${at}.${k}`)
  if (typeof r.round !== 'boolean' || typeof r.on !== 'boolean') shapeError(at, 'round and on must be true or false')
  if (r.curve !== undefined) list(r.curve, `${at}.curve`).forEach((pt, j) => list(pt, `${at}.curve[${j}]`).forEach((v, k) => finite(v, `${at}.curve[${j}][${k}]`)))
  if (r.smooth !== undefined) finite(r.smooth, `${at}.smooth`)
  if (r.novelty !== undefined) finite(r.novelty, `${at}.novelty`)
  if (r.group !== undefined) text(r.group, `${at}.group`)
}

function checkPictureSettings(value: unknown, at: string): void {
  const mix = fields(value, at, ['mode', 'front', 'top', 'blend', 'opacity'])
  oneOf(mix.mode, `${at}.mode`, ['front', 'layer'])
  oneOf(mix.front, `${at}.front`, ['td', 'blender'])
  oneOf(mix.top, `${at}.top`, ['td', 'blender'])
  text(mix.blend, `${at}.blend`)
  finite(mix.opacity, `${at}.opacity`)
}

/**
 * 모양 검사 + 옛 판 옮기기. v2(외부 잇기가 links 칸)는 v3(외부 잇기가 그래프의 노드·연결)으로 바꿔 돌려준다(UCR-FORMAT-Q).
 * 들어온 글(원래 파일)은 바꾸지 않는다 — 새 객체를 만든다.
 */
function checkShape(data: unknown): Project {
  if (!isRec(data)) return shapeError('$', 'project root must be an object')
  if (data.schemaVersion !== 2 && data.schemaVersion !== 3) {
    throw formatError('unsupported-schema', `Unsupported schemaVersion ${String(JSON.stringify(data.schemaVersion))}; expected 3 (or 2, migrated).`)
  }
  const v2 = data.schemaVersion === 2
  const root = fields(data, '$', ['schemaVersion', 'id', 'name', 'composition', 'layout'], v2 ? ['links'] : ['pictures'])
  text(root.id, '$.id')
  text(root.name, '$.name')
  const comp = fields(root.composition, '$.composition', ['nodes', 'nodeOrder', 'edges', 'edgeOrder'])
  for (const [id, node] of Object.entries(record(comp.nodes, '$.composition.nodes'))) {
    checkNode(node, `$.composition.nodes.${id}`)
  }
  list(comp.nodeOrder, '$.composition.nodeOrder').forEach((id, i) => text(id, `$.composition.nodeOrder[${i}]`))
  for (const [id, item] of Object.entries(record(comp.edges, '$.composition.edges'))) {
    const at = `$.composition.edges.${id}`
    const edge = fields(item, at, ['id', 'source', 'target'])
    text(edge.id, `${at}.id`)
    checkEndpoint(edge.source, `${at}.source`)
    checkEndpoint(edge.target, `${at}.target`)
  }
  list(comp.edgeOrder, '$.composition.edgeOrder').forEach((id, i) => text(id, `$.composition.edgeOrder[${i}]`))
  const layout = fields(root.layout, '$.layout', ['nodes'])
  for (const [id, item] of Object.entries(record(layout.nodes, '$.layout.nodes'))) {
    const at = `$.layout.nodes.${id}`
    const pos = fields(item, at, ['x', 'y'])
    finite(pos.x, `${at}.x`)
    finite(pos.y, `${at}.y`)
  }
  if (v2 && root.links !== undefined) {
    // COMBINE-01 v2: exact shape here, rules (counts, ranges, names) in validateProject after migration
    const links = fields(root.links, '$.links', ['routes', 'mix', 'blenderToTd'])
    list(links.routes, '$.links.routes').forEach((item, i) => checkRouteSettings(record(item, `$.links.routes[${i}]`), `$.links.routes[${i}]`, true))
    checkPictureSettings(links.mix, '$.links.mix')
    if (typeof links.blenderToTd !== 'boolean') shapeError('$.links.blenderToTd', 'expected true or false')
  }
  if (!v2 && root.pictures !== undefined) {
    const pictures = fields(root.pictures, '$.pictures', ['mix', 'blenderToTd'])
    checkPictureSettings(pictures.mix, '$.pictures.mix')
    if (typeof pictures.blenderToTd !== 'boolean') shapeError('$.pictures.blenderToTd', 'expected true or false')
  }
  if (!v2) return data as unknown as Project
  // v2 → v3: 같은 내용, 잇기만 그래프로(새 객체)
  const { links, ...rest } = JSON.parse(JSON.stringify(data)) as Record<string, unknown> & { links?: ExternalLinks }
  const project = { ...rest, schemaVersion: 3 } as unknown as Project
  if (links) {
    for (const r of links.routes) if (hasOwnKey(project.composition.nodes, r.id)) throw formatError('invalid-document', `v2 → v3: route id ${JSON.stringify(r.id).slice(0, 80)} clashes with a node id`)
    migrateLinksIntoGraph(project, links)
  }
  return project
}
const hasOwnKey = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k)

/** Full guard chain: plain JSON, exact shape (unknown fields rejected), then semantic validation. */
function inspectProject(data: unknown): Project {
  checkJson(data, '$', 0)
  const project = checkShape(data)
  let issues: { code: string; message: string }[]
  try {
    issues = validateProject(project)
  } catch (error) {
    throw formatError('invalid-document', `Project validation failed: ${String(error)}`)
  }
  if (issues.length > 0) {
    throw formatError('invalid-document', issues.slice(0, 5).map((i) => `${i.code}: ${i.message}`).join('; '))
  }
  return project
}

/** Serializes a valid project as canonical JSON. Throws ProjectFormatException for invalid input. */
export function serializeProject(project: Project): string {
  const output = JSON.stringify(inspectProject(project), null, 2)
  if (output.length > MAX_PROJECT_BYTES) throw formatError('too-large', 'Serialized project exceeds the size limit.')
  return output
}

/**
 * Parses untrusted project text without throwing. The result is a fresh frozen document; loading it
 * into a store is a replacement, not an undoable edit.
 */
export function parseProject(text: string): ParseProjectResult {
  try {
    if (typeof text !== 'string') throw formatError('invalid-input', 'Project file content must be text.')
    if (text.length > MAX_PROJECT_BYTES || new TextEncoder().encode(text).byteLength > MAX_PROJECT_BYTES) {
      throw formatError('too-large', `Project files are limited to ${MAX_PROJECT_BYTES} bytes.`)
    }
    let data: unknown
    try {
      data = JSON.parse(text)
    } catch (error) {
      throw formatError('invalid-json', `Not valid JSON: ${error instanceof Error ? error.message : String(error)}`)
    }
    return { ok: true, document: freeze(inspectProject(data), true) }
  } catch (error) {
    const failure: ProjectFormatError =
      error instanceof ProjectFormatException
        ? { code: error.code, message: error.message }
        : { code: 'invalid-document', message: `Project could not be read: ${String(error)}` }
    return { ok: false, error: freeze(failure) }
  }
}
