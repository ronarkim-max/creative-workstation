import { applyPatches, freeze, produceWithPatches, type Patch } from 'immer'
import {
  executeTransaction,
  type CommandEntry,
  type CommandError,
  type CommandErrorCode,
  type CommandState,
  type CommandSuccess,
  type ExecutionAnalysis,
  type Op,
  type Transaction,
  type TransactionOrigin,
} from './commands.ts'
import type { NodeId, Project, Selection, WorkspaceState } from './types.ts'
import { jsonEqual } from './json-equal.ts'
import { planRevert, reconcile, type RevertPlan } from './selective-revert.ts'

export const DEFAULT_HISTORY_LIMIT = 200
export const DEFAULT_CHANGE_LOG_LIMIT = 2000
export const COALESCE_WINDOW_MS = 500

// ------------------------------------------------------------------ public types

export type StoreErrorCode =
  | CommandErrorCode
  | 'gesture-active'
  | 'no-gesture'
  | 'invalid-gesture'
  | 'nothing-to-undo'
  | 'nothing-to-redo'
  | 'history-mismatch'

export interface StoreError {
  code: StoreErrorCode
  message: string
  issues?: CommandError['issues']
}

export interface StoreFailure {
  ok: false
  error: StoreError
}

export type StoreResult<T extends object = object> = ({ ok: true } & T) | StoreFailure

export interface SelectionMeta {
  selectionBefore?: readonly NodeId[] | undefined
  selectionAfter?: readonly NodeId[] | undefined
}

export interface DispatchOptions extends SelectionMeta {
  coalesceKey?: string | undefined
}

export interface HistoryEntry {
  readonly transactionId: string
  readonly label: string
  readonly origin: TransactionOrigin
  /** Semantic ops; for coalesced entries the concatenation of every merged transaction. */
  readonly ops: readonly Op[]
  readonly patches: readonly Patch[]
  readonly inversePatches: readonly Patch[]
  readonly revisionBefore: number
  readonly revisionAfter: number
  readonly beforeDocument: Project
  readonly afterDocument: Project
  readonly readKeys: readonly string[]
  readonly writeKeys: readonly string[]
  readonly selectionBefore: readonly NodeId[] | undefined
  readonly selectionAfter: readonly NodeId[] | undefined
  readonly coalesceKey: string | undefined
  /** Origin, op type sequence and write keys of the newest merged transaction. */
  readonly coalesceSignature: string
  readonly timestamp: number
  readonly mergedCount: number
  /** D7 선택적 되돌리기 칸이면 그 칸이 되돌린 과거 트랜잭션들(model/selective-revert.ts) */
  readonly reverts?: readonly string[]
}

export interface HistoryView {
  readonly past: readonly HistoryEntry[]
  readonly future: readonly HistoryEntry[]
}

export interface DocumentSnapshot {
  readonly document: Project
  readonly committedRevision: number
  readonly previewSeq: number
  readonly gesture: { readonly key: string; readonly baseRevision: number } | null
  readonly canUndo: boolean
  readonly canRedo: boolean
  /** Most recent first. */
  readonly undoLabels: readonly string[]
  /** Next redo first. */
  readonly redoLabels: readonly string[]
}

export interface DocumentStoreOptions {
  limit?: number
  /** Number of committed revisions whose write keys remain queryable via getChangesSince. */
  changeLogLimit?: number
  now?: () => number
  onRestoreSelection?: (ids: readonly NodeId[]) => void
}

export type DispatchResult = StoreResult<{
  entry: HistoryEntry
  coalesced: boolean
  execution: ExecutionAnalysis
}>

export interface DocumentStore {
  getSnapshot(): DocumentSnapshot
  getCommittedState(): CommandState
  getHistory(): HistoryView
  /**
   * Sorted union of write keys committed after `baseRevision` by dispatch, coalesced dispatch,
   * gesture commit, undo and redo. Previews and cancelled gestures never appear.
   * Returns `null` for invalid or future revisions and for revisions older than the retained log.
   */
  getChangesSince(baseRevision: number): readonly string[] | null
  subscribe(listener: () => void): () => void
  dispatch(tx: Transaction, options?: DispatchOptions): DispatchResult
  undo(): StoreResult<{ entry: HistoryEntry }>
  redo(): StoreResult<{ entry: HistoryEntry }>
  beginGesture(key: string, label?: string): StoreResult
  updateGesture(tx: Transaction): StoreResult<{ document: Project }>
  commitGesture(meta?: SelectionMeta): StoreResult<{ entry: HistoryEntry | null }>
  cancelGesture(): StoreResult
  /**
   * D7 선택적 되돌리기: 과거 트랜잭션(들)의 안전한 역변경을 **새 트랜잭션 한 칸**으로(그것도 Ctrl+Z 가능). 뒤 변경과 부딪히면 넣지 않고 이유·선택지.
   * 미리 보기만: dryRun.
   */
  revert(targetIds: readonly string[], options: RevertOptions): RevertResult
}
export interface RevertOptions { id: string; label: string; origin: TransactionOrigin; includeLater?: boolean; dryRun?: boolean }
export type RevertResult = { ok: true; entry: HistoryEntry | null; targets: readonly string[] } | { ok: false; error: StoreError; plan?: Exclude<RevertPlan, { ok: true }> }

export interface WorkspaceStore {
  getSnapshot(): WorkspaceState
  setSelection(nodeIds: readonly NodeId[]): void
  subscribe(listener: () => void): () => void
}

// ------------------------------------------------------------------ helpers

interface GestureState {
  key: string
  label: string | undefined
  base: CommandState
  preview: CommandSuccess | null
}

/** Write keys of the single committed step that produced `revision`. */
interface ChangeRecord {
  readonly revision: number
  readonly keys: readonly string[]
}

type EntryMeta = Pick<
  HistoryEntry,
  'label' | 'selectionBefore' | 'selectionAfter' | 'coalesceKey' | 'coalesceSignature' | 'timestamp' | 'mergedCount'
>

const fail = (code: StoreErrorCode, message: string): StoreFailure => ({ ok: false, error: { code, message } })

const GESTURE_ACTIVE = (): StoreFailure =>
  fail('gesture-active', 'Finish or cancel the current gesture first.')
const NO_GESTURE = (): StoreFailure => fail('no-gesture', 'No gesture is in progress.')
const UNCLONEABLE = (): StoreFailure =>
  fail('invalid-transaction', 'Transaction must be plain cloneable data.')

const NO_CHANGES: readonly string[] = freeze([])

const assertPositiveInteger = (value: number, what: string): void => {
  if (!Number.isInteger(value) || value < 1) throw new RangeError(`${what} must be a positive integer.`)
}

/** Detaches caller-owned input so later caller mutation cannot corrupt stored history. */
function detach(tx: Transaction): Transaction | undefined {
  try {
    return structuredClone(tx)
  } catch {
    return undefined
  }
}

const freezeIds = (ids: readonly NodeId[] | undefined): readonly NodeId[] | undefined =>
  ids === undefined ? undefined : freeze([...ids])

const signatureOf = (origin: string, ops: readonly Op[], writeKeys: readonly string[]): string =>
  JSON.stringify([origin, ops.map((op) => op.type), [...writeKeys].sort()])

export { jsonEqual } from './json-equal.ts'

function makeEntry(
  cmd: CommandEntry,
  before: CommandState,
  afterDocument: Project,
  revisionAfter: number,
  meta: EntryMeta,
): HistoryEntry {
  return freeze(
    {
      transactionId: cmd.transactionId,
      origin: cmd.origin,
      ops: cmd.ops,
      patches: cmd.patches,
      inversePatches: cmd.inversePatches,
      revisionBefore: before.revision,
      revisionAfter,
      beforeDocument: before.document,
      afterDocument,
      readKeys: cmd.readKeys,
      writeKeys: cmd.writeKeys,
      ...meta,
    },
    true,
  )
}

// ------------------------------------------------------------------ document store

export function createDocumentStore(initial: Project, config: DocumentStoreOptions = {}): DocumentStore {
  const limit = config.limit ?? DEFAULT_HISTORY_LIMIT
  assertPositiveInteger(limit, 'History limit')
  const changeLogLimit = config.changeLogLimit ?? DEFAULT_CHANGE_LOG_LIMIT
  assertPositiveInteger(changeLogLimit, 'Change log limit')
  const now = config.now ?? Date.now

  let committed: CommandState = freeze({ document: freeze(structuredClone(initial), true), revision: 0 })
  let past: readonly HistoryEntry[] = []
  let future: readonly HistoryEntry[] = []
  let gesture: GestureState | null = null
  let previewSeq = 0
  let coalesceOpen = false
  // Independent of undo history: trimming or travelling history never erases what changed.
  const changeLog: ChangeRecord[] = []
  const listeners = new Set<() => void>()

  const build = (): DocumentSnapshot =>
    freeze(
      {
        document: gesture?.preview?.state.document ?? committed.document,
        committedRevision: committed.revision,
        previewSeq,
        gesture: gesture && { key: gesture.key, baseRevision: gesture.base.revision },
        canUndo: past.length > 0,
        canRedo: future.length > 0,
        undoLabels: past.map((e) => e.label).reverse(),
        redoLabels: future.map((e) => e.label).reverse(),
      },
      true,
    )
  const buildHistory = (): HistoryView => freeze({ past, future }, true)

  let snapshot = build()
  let history = buildHistory()

  function publish(): void {
    snapshot = build()
    history = buildHistory()
    for (const listener of [...listeners]) listener()
  }

  function logChange(revision: number, keys: readonly string[]): void {
    changeLog.push(freeze({ revision, keys: freeze([...keys]) }))
    if (changeLog.length > changeLogLimit) changeLog.splice(0, changeLog.length - changeLogLimit)
  }

  function record(entry: HistoryEntry, replaceLast: boolean): void {
    past = [...(replaceLast ? past.slice(0, -1) : past), entry].slice(-limit)
    future = []
    committed = freeze({ document: entry.afterDocument, revision: entry.revisionAfter })
    logChange(entry.revisionAfter, entry.writeKeys)
    coalesceOpen = true
    publish()
  }

  function travel(direction: 'undo' | 'redo'): StoreResult<{ entry: HistoryEntry }> {
    if (gesture) return GESTURE_ACTIVE()
    const undoing = direction === 'undo'
    const entry = (undoing ? past : future).at(-1)
    if (!entry) return fail(undoing ? 'nothing-to-undo' : 'nothing-to-redo', `Nothing to ${direction}.`)
    const [from, to, patches]: [Project, Project, readonly Patch[]] = undoing
      ? [entry.afterDocument, entry.beforeDocument, entry.inversePatches]
      : [entry.beforeDocument, entry.afterDocument, entry.patches]
    if (committed.document !== from) {
      return fail('history-mismatch', `Cannot ${direction}: document does not match the history entry.`)
    }
    let replayed: Project
    try {
      replayed = applyPatches(from, [...patches])
    } catch (error) {
      return fail('history-mismatch', `Cannot ${direction}: patches failed to apply (${String(error)}).`)
    }
    if (!jsonEqual(replayed, to)) {
      return fail('history-mismatch', `Cannot ${direction}: patches did not reproduce the recorded document.`)
    }
    if (undoing) {
      past = past.slice(0, -1)
      future = [...future, entry]
    } else {
      future = future.slice(0, -1)
      past = [...past, entry]
    }
    // Canonicalize to the cached reference so the next step's identity invariant holds.
    committed = freeze({ document: to, revision: committed.revision + 1 })
    // Undo/redo touch the same keys as the entry; logging them keeps A->B->A visible.
    logChange(committed.revision, entry.writeKeys)
    coalesceOpen = false
    publish()
    const ids = undoing ? entry.selectionBefore : entry.selectionAfter
    if (ids) config.onRestoreSelection?.(ids)
    return { ok: true, entry }
  }

  return {
    getSnapshot: () => snapshot,
    getCommittedState: () => committed,
    getHistory: () => history,

    getChangesSince(baseRevision) {
      const current = committed.revision
      if (!Number.isInteger(baseRevision) || baseRevision < 0 || baseRevision > current) return null
      if (baseRevision === current) return NO_CHANGES
      const oldest = changeLog[0]
      if (!oldest || oldest.revision > baseRevision + 1) return null
      const keys = new Set<string>()
      for (const change of changeLog) {
        if (change.revision > baseRevision) for (const key of change.keys) keys.add(key)
      }
      return freeze([...keys].sort())
    },

    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },

    dispatch(tx, options = {}) {
      if (gesture) return GESTURE_ACTIVE()
      const input = detach(tx)
      if (!input) return UNCLONEABLE()
      const result = executeTransaction(committed, input)
      if (!result.ok) return result

      const timestamp = now()
      const revision = committed.revision + 1
      const coalesceKey = options.coalesceKey || undefined
      const coalesceSignature = signatureOf(result.entry.origin, result.entry.ops, result.entry.writeKeys)
      const selectionAfter = freezeIds(options.selectionAfter)
      const last = past.at(-1)
      const delta = last ? timestamp - last.timestamp : -1

      if (
        last &&
        coalesceOpen &&
        coalesceKey !== undefined &&
        last.coalesceKey === coalesceKey &&
        last.coalesceSignature === coalesceSignature &&
        delta >= 0 &&
        delta <= COALESCE_WINDOW_MS
      ) {
        // Re-execute concatenated semantic ops from the first base; patches are regenerated, never concatenated.
        const base: CommandState = freeze({ document: last.beforeDocument, revision: last.revisionBefore })
        const merged = executeTransaction(base, {
          ...input,
          id: last.transactionId,
          label: last.label,
          ops: [...last.ops, ...input.ops],
        })
        if (merged.ok && jsonEqual(merged.state.document, result.state.document)) {
          const entry = makeEntry(merged.entry, base, merged.state.document, revision, {
            label: last.label,
            selectionBefore: last.selectionBefore,
            selectionAfter: selectionAfter ?? last.selectionAfter,
            coalesceKey,
            coalesceSignature,
            timestamp,
            mergedCount: last.mergedCount + 1,
          })
          record(entry, true)
          return { ok: true, entry, coalesced: true, execution: merged.execution }
        }
        // A failed or divergent merge commits nothing partial; the standalone result below is complete.
      }

      const entry = makeEntry(result.entry, committed, result.state.document, revision, {
        label: result.entry.label,
        selectionBefore: freezeIds(options.selectionBefore),
        selectionAfter,
        coalesceKey,
        coalesceSignature,
        timestamp,
        mergedCount: 1,
      })
      record(entry, false)
      return { ok: true, entry, coalesced: false, execution: result.execution }
    },

    undo: () => travel('undo'),
    redo: () => travel('redo'),

    beginGesture(key, label) {
      if (gesture) return GESTURE_ACTIVE()
      if (typeof key !== 'string' || key === '') {
        return fail('invalid-gesture', 'Gesture key must be a non-empty string.')
      }
      gesture = { key, label, base: committed, preview: null }
      coalesceOpen = false
      publish()
      return { ok: true }
    },

    updateGesture(tx) {
      if (!gesture) return NO_GESTURE()
      const input = detach(tx)
      if (!input) return UNCLONEABLE()
      // Always from the fixed base, never from the previous preview.
      const result = executeTransaction(gesture.base, input)
      if (!result.ok) return result
      gesture = { ...gesture, preview: result }
      previewSeq += 1
      publish()
      return { ok: true, document: result.state.document }
    },

    commitGesture(meta = {}) {
      if (!gesture) return NO_GESTURE()
      const { base, preview, label } = gesture
      gesture = null
      if (!preview) {
        publish()
        return { ok: true, entry: null }
      }
      const cmd = preview.entry
      const entry = makeEntry(cmd, base, preview.state.document, base.revision + 1, {
        label: label ?? cmd.label,
        selectionBefore: freezeIds(meta.selectionBefore),
        selectionAfter: freezeIds(meta.selectionAfter),
        coalesceKey: undefined,
        coalesceSignature: signatureOf(cmd.origin, cmd.ops, cmd.writeKeys),
        timestamp: now(),
        mergedCount: 1,
      })
      record(entry, false)
      return { ok: true, entry }
    },

    cancelGesture() {
      if (!gesture) return NO_GESTURE()
      gesture = null
      publish()
      return { ok: true }
    },

    revert(targetIds, o) {
      if (gesture) return GESTURE_ACTIVE()
      if (typeof o.id !== 'string' || !o.id || past.some((e) => e.transactionId === o.id)) return fail('invalid-transaction', 'Revert needs a new unique id.')
      const plan = planRevert(past, committed.document, targetIds, { includeLater: !!o.includeLater })
      if (!plan.ok) return { ok: false, error: { code: plan.code === 'conflict' ? 'history-mismatch' : plan.code === 'not-found' ? 'not-found' : 'history-mismatch', message: plan.why }, plan }
      if (o.dryRun) return { ok: true, entry: null, targets: plan.targets }
      const [after, patches, inversePatches] = produceWithPatches(committed.document, (d: Project) => { reconcile(d as unknown as Record<string, unknown>, plan.document as unknown as Record<string, unknown>) })
      const entry = freeze({
        transactionId: o.id, label: o.label, origin: o.origin, ops: freeze([]), patches, inversePatches,
        revisionBefore: committed.revision, revisionAfter: committed.revision + 1, beforeDocument: committed.document, afterDocument: after,
        readKeys: freeze([...plan.readKeys]), writeKeys: freeze([...plan.writeKeys]), selectionBefore: undefined, selectionAfter: undefined,
        coalesceKey: undefined, coalesceSignature: signatureOf(o.origin, [], plan.writeKeys), timestamp: now(), mergedCount: 1, reverts: freeze([...plan.targets]),
      }, true) as HistoryEntry
      record(entry, false)
      coalesceOpen = false
      return { ok: true, entry, targets: plan.targets }
    },
  }
}

// ------------------------------------------------------------------ workspace store

export function createWorkspaceStore(initial: Selection = { nodeIds: [] }): WorkspaceStore {
  const make = (nodeIds: readonly NodeId[]): WorkspaceState => freeze({ selection: { nodeIds: [...nodeIds] } }, true)
  let snapshot = make(initial.nodeIds)
  const listeners = new Set<() => void>()

  return {
    getSnapshot: () => snapshot,
    setSelection(nodeIds) {
      const current = snapshot.selection.nodeIds
      if (current.length === nodeIds.length && current.every((id, i) => id === nodeIds[i])) return
      snapshot = make(nodeIds)
      for (const listener of [...listeners]) listener()
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
  }
}
