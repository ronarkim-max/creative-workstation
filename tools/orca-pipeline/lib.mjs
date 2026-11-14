// OPS-COST-01 — deterministic Orca pipeline core (Node built-ins only).
// State machine, durable queue, repair counters, frozen task definitions, scope/hash sealing with pinned baseline,
// trust-gated argv-only check runner, bounded snippets, context pack, budget/quota gate, strict dispatch confirmation,
// task-scoped epoch (late results never reopen/overwrite a decision), pre-dispatch tree gate + fingerprint, serialized lock recovery.
// No polling, no services, no hooks: every command is one-shot and returns.
// NOTE: role flags (--as codex / --by codex) are declarations recorded in state, not authentication.
import { createHash, randomUUID } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

export const MAX_CORRECTIONS = 3
export const TERMINAL = new Set(['pass', 'exhausted'])

// ---------- files, hashing, atomic state with lock ----------
export const sha256 = (buf) => createHash('sha256').update(buf).digest('hex')
/** null = missing; 'symlink' = link/reparse point (never followed); 'unreadable:<code>' = exists but locked/denied — recorded, never skipped */
export const fileSha = (p) => {
  let st
  try { st = fs.lstatSync(p) } catch { return null }
  if (st.isSymbolicLink()) return 'symlink'
  if (!st.isFile()) return st.isDirectory() ? 'directory' : 'special'
  try { return sha256(fs.readFileSync(p)) } catch (e) { return `unreadable:${e.code ?? 'ERR'}` }
}
export const now = () => new Date().toISOString()

function writeAtomic(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`
  fs.writeFileSync(tmp, text)
  fs.renameSync(tmp, file)
}

/** true only when the OS says the pid does not exist (ESRCH); EPERM/any doubt = alive */
export const confirmedDead = (pid) => { if (!Number.isInteger(pid) || pid <= 0) return false; try { process.kill(pid, 0); return false } catch (e) { return e.code === 'ESRCH' } }

export class PipelineError extends Error { constructor(code, msg) { super(msg); this.code = code } }

/**
 * Exclusive lock. Acquire = build `<lock>.<pid>.<rand>` with owner.json (pid, host, unique token) fully written, then rename onto
 * `<lock>` (rename onto an existing directory fails, so there is never a lock without an owner file).
 * A held lock is recovered ONLY when its owner is on this host and confirmed dead. Recovery is serialized by a second exclusive
 * directory `<lock>.recover` (mkdir is atomic): inside it the owner is read AGAIN, so a recoverer that observed a dead owner
 * earlier can never move a lock that another recoverer has since replaced (no ABA). While the dead lock stands, a normal acquirer
 * cannot replace it and only the one recoverer inside the mutex may move it; the moved directory's token is still compared and
 * restored on mismatch. Live, old, foreign-host, unreadable owners and a leftover `<lock>.recover` all fail closed — age never steals.
 * hooks are test seams (afterObserveDead, insideRecovery) to interleave competing recoverers deterministically.
 */
export function withLock(stateFile, fn, hooks = {}) {
  const dir = `${stateFile}.lock`, recoverDir = `${dir}.recover`, token = randomUUID(), host = os.hostname()
  fs.mkdirSync(path.dirname(stateFile), { recursive: true })
  const readOwner = (d) => { try { return JSON.parse(fs.readFileSync(path.join(d, 'owner.json'), 'utf8')) } catch { return null } }
  const acquire = () => {
    const tmp = `${dir}.${process.pid}.${Math.random().toString(36).slice(2)}`
    fs.mkdirSync(tmp)
    fs.writeFileSync(path.join(tmp, 'owner.json'), JSON.stringify({ pid: process.pid, host, at: now(), token }))
    try { fs.renameSync(tmp, dir); return true } catch (e) { fs.rmSync(tmp, { recursive: true, force: true }); if (['EEXIST', 'ENOTEMPTY', 'EPERM', 'EACCES', 'EBUSY'].includes(e.code)) return false; throw e }
  }
  const dead = (o) => o.host === host && confirmedDead(o.pid)
  if (!acquire()) {
    const seen = readOwner(dir)
    if (!seen) throw new PipelineError('LOCK_UNCERTAIN', `lock ${dir} has no readable owner; refusing (remove manually only after confirming no pipeline process runs)`)
    if (!dead(seen)) throw new PipelineError('LOCKED', `state locked by pid ${seen.pid}@${seen.host} since ${seen.at}`)
    hooks.afterObserveDead?.()
    try { fs.mkdirSync(recoverDir) } catch { throw new PipelineError('LOCKED', `lock recovery in progress or left unfinished (${recoverDir}); refusing (remove manually only after confirming no pipeline process runs)`) }
    try {
      try { fs.writeFileSync(path.join(recoverDir, 'owner.json'), JSON.stringify({ pid: process.pid, host, at: now() })) } catch { /* diagnostic only */ }
      hooks.insideRecovery?.()
      const cur = readOwner(dir) // the decision uses THIS read, taken inside the recovery mutex — never the earlier one
      if (cur) {
        if (!dead(cur)) throw new PipelineError('LOCKED', `state locked by pid ${cur.pid}@${cur.host} since ${cur.at} (owner replaced before recovery; live lock left untouched)`)
        const grave = `${dir}.dead.${cur.pid}.${process.pid}.${token.slice(0, 8)}`
        try { fs.renameSync(dir, grave) } catch { throw new PipelineError('LOCKED', 'lock changed during recovery; refusing') }
        const moved = readOwner(grave)
        if (!moved || moved.pid !== cur.pid || moved.at !== cur.at || (moved.token ?? null) !== (cur.token ?? null)) {
          try { fs.renameSync(grave, dir) } catch { /* reported below either way */ }
          throw new PipelineError('LOCK_UNCERTAIN', `moved lock was not the observed dead lock; put back, refusing (${grave} if it could not be restored)`)
        }
        fs.rmSync(grave, { recursive: true, force: true })
      } else if (fs.existsSync(dir)) throw new PipelineError('LOCK_UNCERTAIN', `lock ${dir} has no readable owner; refusing`)
      if (!acquire()) throw new PipelineError('LOCKED', 'lock taken by another process during recovery')
    } finally { fs.rmSync(recoverDir, { recursive: true, force: true }) }
  }
  try { return fn() } finally { const o = readOwner(dir); if (!o || o.token === token) fs.rmSync(dir, { recursive: true, force: true }) } // never remove a lock that is positively someone else's
}

export function loadState(file) {
  if (!fs.existsSync(file)) return { version: 1, generation: 0, global: { stop: null, quota: null, budget: null }, tasks: {}, events: [] }
  const st = JSON.parse(fs.readFileSync(file, 'utf8'))
  st.generation ??= 0
  return st
}
export function saveState(file, st) { st.generation = (st.generation ?? 0) + 1; writeAtomic(file, JSON.stringify(st, null, 2) + '\n') }

/** Read-modify-write under the lock; the mutation either fully lands or not at all. Keep fn short (no long commands inside). */
export function mutate(stateFile, fn) {
  return withLock(stateFile, () => { const st = loadState(stateFile); const out = fn(st); saveState(stateFile, st); return out })
}

const event = (st, task, type, data = {}) => st.events.push({ at: now(), task, type, ...data })
/** Task-scoped epoch: bumped by every phase transition of THAT task (dispatch, receipt, seal, verify, decide). Work computed against an
 *  older epoch is discarded at commit. It is per task, so long checks on one task never invalidate another task's work. Absent = 0. */
export const epochOf = (t) => t.epoch ?? 0
const bump = (t) => { t.epoch = epochOf(t) + 1 }

// ---------- paths, ownership, command safety ----------
export function insideRoot(root, rel) {
  if (typeof rel !== 'string' || !rel || path.isAbsolute(rel) || /^[a-zA-Z]:/.test(rel)) return false
  const abs = path.resolve(root, rel), r = path.resolve(root)
  return abs === r || abs.startsWith(r + path.sep)
}
const globRe = (g) => new RegExp('^' + g.split('/').map((seg) => seg === '**' ? '(?:.*)' : seg.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[^/]*').replace(/\?/g, '[^/]')).join('/').replace(/\/\(\?:\.\*\)/g, '(?:/.*)?') + '$')
export const owned = (file, globs) => globs.some((g) => globRe(g).test(file.replace(/\\/g, '/')))

const GIT_READONLY = new Set(['diff', 'status', 'rev-parse', 'show', 'log', 'ls-files', 'hash-object'])
const NPM_OK = new Set(['run', 'exec', 'test'])
/** Checks are argv arrays (never a shell string) from the frozen task definition. */
export function validateCheck(c, root) {
  const why = []
  if (!c || !Array.isArray(c.argv) || !c.argv.length || c.argv.some((a) => typeof a !== 'string')) why.push('argv must be a non-empty string array')
  else {
    const [exe, sub] = c.argv
    if (!['node', 'npm', 'git'].includes(exe)) why.push(`executable not allowed: ${exe}`)
    if (exe === 'git' && !GIT_READONLY.has(sub)) why.push(`git subcommand not read-only: ${sub}`)
    if (exe === 'npm' && !NPM_OK.has(sub)) why.push(`npm subcommand not allowed: ${sub}`)
    if (exe === 'npm' && sub === 'exec' && c.argv[2] !== '--no') why.push('npm exec must use --no (no download)')
    if (exe === 'node' && c.argv.some((a) => a === '-e' || a === '--eval' || a === '-p')) why.push('node inline eval not allowed')
  }
  if (c && c.cwd !== undefined && c.cwd !== '.' && !insideRoot(root, c.cwd)) why.push(`cwd escapes root: ${c.cwd}`)
  return why
}

function resolveArgv(argv) {
  if (argv[0] === 'node') return [process.execPath, argv.slice(1)]
  if (argv[0] === 'npm') return [process.execPath, [path.join(path.dirname(process.execPath), 'node_modules', 'npm', 'bin', 'npm-cli.js'), ...argv.slice(1)]]
  return [argv[0], argv.slice(1)]
}

/** Bounded tail that never hides that something was cut. */
export function snippet(text, maxLines = 40) {
  const lines = String(text ?? '').split(/\r?\n/)
  if (lines.length <= maxLines) return { text: lines.join('\n'), totalLines: lines.length, omittedLines: 0 }
  return { text: lines.slice(-maxLines).join('\n'), totalLines: lines.length, omittedLines: lines.length - maxLines }
}

// ---------- git helpers ----------
const git = (root, args) => {
  const r = spawnSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 64 << 20 })
  if (r.status !== 0) throw new PipelineError('GIT', `git ${args.join(' ')}: ${r.stderr.trim()}`)
  return r.stdout
}
/** Every path git reports as changed, untracked, deleted, or as the SOURCE or destination of a rename/copy. */
export function changedFiles(root) {
  const parts = git(root, ['status', '--porcelain=v1', '-z', '--untracked-files=all']).split('\0').filter(Boolean)
  const files = new Set()
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i], code = p.slice(0, 2)
    files.add(p.slice(3).replace(/\\/g, '/'))
    if (code[0] === 'R' || code[0] === 'C') { i++; files.add(parts[i].replace(/\\/g, '/')) } // -z: next entry is the source
  }
  return [...files].sort()
}

// ---------- frozen definitions ----------
const DEF_FIELDS = ['id', 'contract', 'owned', 'baseline', 'exclude', 'checks', 'deps']
export const definitionSha = (t) => sha256(JSON.stringify(DEF_FIELDS.map((k) => [k, t[k] ?? null])))

/** Pin every currently dirty path outside ownership with its present hash (the coordinator does this when freezing a task). */
export function pinBaseline(root, ownedGlobs, exclude = []) {
  return Object.fromEntries(changedFiles(root).filter((f) => !owned(f, ownedGlobs) && !owned(f, exclude)).map((f) => [f, fileSha(path.join(root, f))]))
}

export function addTask(st, def, root) {
  if (!def.id || !/^[A-Z0-9][A-Z0-9-]*$/.test(def.id)) throw new PipelineError('BAD_ID', `bad task id ${def.id}`)
  if (st.tasks[def.id]) throw new PipelineError('EXISTS', `task ${def.id} exists (ids are never reused, counters never reset)`)
  for (const g of [...(def.owned ?? []), ...(def.exclude ?? [])]) if (g.includes('..') || path.isAbsolute(g)) throw new PipelineError('SCOPE', `ownership glob escapes root: ${g}`)
  for (const c of def.checks ?? []) { const why = validateCheck(c, root); if (why.length) throw new PipelineError('UNSAFE_CHECK', `${c.id}: ${why.join('; ')}`) }
  const live = !['pass', 'exhausted', 'candidate'].includes(def.status ?? 'queued')
  if (live && (!def.contract?.path || !def.contract?.sha256)) throw new PipelineError('NO_CONTRACT', `${def.id}: a dispatchable task needs a frozen contract path + sha256`)
  const t = {
    id: def.id, title: def.title ?? '', status: def.status ?? 'queued', deps: def.deps ?? [],
    contract: def.contract ?? null, owned: def.owned ?? [], baseline: def.baseline ?? {}, exclude: def.exclude ?? [], checks: def.checks ?? [],
    sources: def.sources ?? [], corrections: def.corrections ?? 0, submissions: [], verifications: [], selftests: [], decisions: [], dispatches: [],
    epoch: 0, handoff: null, firstDispatchedAt: def.firstDispatchedAt ?? null, blockedReason: def.blockedReason ?? null, notes: def.notes ?? null,
  }
  t.definitionSha = definitionSha(t)
  st.tasks[t.id] = t
  event(st, t.id, 'add', { status: t.status, definitionSha: t.definitionSha })
  return t
}

const need = (st, id) => { const t = st.tasks[id]; if (!t) throw new PipelineError('NO_TASK', `no task ${id}`); return t }

/** Frozen-definition and contract integrity at any decision point. */
export function integrity(t) {
  const p = []
  if (definitionSha(t) !== t.definitionSha) p.push({ kind: 'definition-drift', detail: 'ownership/checks/baseline/contract changed after freeze' })
  if (t.contract?.path) {
    const cur = fileSha(t.contract.path)
    if (cur === null) p.push({ kind: 'contract-missing', file: t.contract.path })
    else if (!t.contract.sha256 || cur !== String(t.contract.sha256).toLowerCase()) p.push({ kind: 'contract-drift', file: t.contract.path })
  } else if (!TERMINAL.has(t.status) && t.status !== 'candidate') p.push({ kind: 'contract-missing', detail: 'no contract' })
  return p
}

// ---------- budget / quota gate ----------
/** Global gate: user stop, explicit budget (window end + max contracts, historical totals), fresh valid quota. Anything missing/invalid fails closed. */
export function globalGate(st, { model = null, at = Date.now() } = {}) {
  const reasons = []
  if (st.global.stop) reasons.push(`user/global stop: ${st.global.stop}`)
  const b = st.global.budget
  if (!b || !b.windowEnd || !Number.isFinite(Date.parse(b.windowEnd)) || !Number.isInteger(b.maxContracts) || !Number.isInteger(b.started)) reasons.push('budget missing/invalid (need windowEnd, maxContracts, started)')
  else {
    if (at >= Date.parse(b.windowEnd)) reasons.push(`budget window ended ${b.windowEnd}`)
    if (b.started >= b.maxContracts) reasons.push(`contract budget used ${b.started}/${b.maxContracts}`)
  }
  const q = st.global.quota
  const req = ['session', 'weekly', ...(model && /fable/i.test(model) ? ['fable'] : [])]
  if (!q || !Number.isFinite(Date.parse(q.at))) reasons.push('quota unknown')
  else {
    const maxAge = (q.maxAgeMin ?? 30) * 60_000
    if (at - Date.parse(q.at) > maxAge) reasons.push(`quota stale (${q.at})`)
    for (const k of req) { const v = q.values?.[k]; if (typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > 100) reasons.push(`quota ${k} missing/invalid`) }
    for (const [k, v] of Object.entries(q.values ?? {})) if (typeof v === 'number' && v >= (q.stopAt ?? 98)) reasons.push(`quota ${k}=${v}% >= ${q.stopAt ?? 98}%`)
  }
  return { ok: reasons.length === 0, reasons }
}

// ---------- dispatch ----------
/** Strict receipt check: only an explicit accepted state with real ids for the configured Run confirms. Everything else is ambiguous. */
export function confirmReceipt(stdout, exit, { run, worktree = null }) {
  let j = null
  try { j = JSON.parse(stdout) } catch { return { confirmed: false, why: 'unparsed' } }
  const pick = (...ks) => { for (const k of ks) { const v = k.split('.').reduce((o, x) => o?.[x], j); if (typeof v === 'string' && v) return v } return null }
  const dispatchId = pick('dispatchId', 'dispatch_id', 'dispatch.id', 'result.dispatchId', 'result.dispatch_id')
  const taskId = pick('taskId', 'task_id', 'task.id', 'result.taskId', 'result.task_id')
  const runId = pick('runId', 'run_id', 'run.id', 'result.runId', 'result.run_id')
  const state = pick('status', 'state', 'lifecycle', 'result.status', 'result.state')
  const workspace = pick('workspace', 'worktree', 'result.workspace', 'result.worktree')
  if (exit !== 0 || j.ok === false || j.error) return { confirmed: false, why: 'error envelope', dispatchId, taskId, runId }
  if (!/^ctx_/.test(dispatchId ?? '') || !/^task_/.test(taskId ?? '')) return { confirmed: false, why: 'missing dispatch/task id', dispatchId, taskId, runId }
  if (!runId || runId !== run) return { confirmed: false, why: `run mismatch (${runId} != ${run})`, dispatchId, taskId, runId }
  if (!['started', 'accepted', 'running', 'dispatched', 'ready'].includes(String(state).toLowerCase())) return { confirmed: false, why: `state not accepted: ${state}`, dispatchId, taskId, runId }
  // workspace: compared when the receipt carries one and the config pins a path: selector; otherwise recorded as NOT verified
  const want = /^path:/.test(worktree ?? '') ? normPath(worktree.slice(5)) : null
  let workspaceVerified = false
  if (workspace && want) { if (!normPath(workspace).endsWith(want)) return { confirmed: false, why: `workspace mismatch (${workspace})`, dispatchId, taskId, runId, workspace }; workspaceVerified = true }
  return { confirmed: true, dispatchId, taskId, runId, state, workspace, workspaceVerified }
}
const normPath = (p) => String(p).replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase()

/** Short, bounded rendering of gate problems (never the whole file list). */
export const problemText = (problems, n = 3) => problems.map((p) => p.files ? `${p.kind}(${p.files.length}: ${p.files.slice(0, n).join(', ')}${p.files.length > n ? `, +${p.files.length - n} more` : ''})` : `${p.kind}${p.file ? `(${p.file})` : p.detail ? `(${p.detail})` : ''}`).join('; ')

/** One hash over everything a dispatch decision depends on outside state.json: frozen definition, contract, handoff file, HEAD,
 *  owned work, and any scope/baseline deviation. Equal fingerprint = same tree the gate approved. */
export function treeFingerprint(t, root, sc = scan(root, t)) {
  return sha256(JSON.stringify([t.definitionSha, t.contract?.path ? fileSha(t.contract.path) : null, t.handoff?.path ? fileSha(t.handoff.path) : null,
    git(root, ['rev-parse', 'HEAD']).trim(), Object.entries(sc.files).sort(), sc.outOfScope, sc.baselineChanged, sc.baselineGone]))
}

/** Write the handoff pack and remember what was written, so dispatch can prove the pack it points a worker at is the current one. */
export function prepareHandoff(st, id, handoffDir, { maxLines = 30 } = {}) {
  const t = need(st, id), text = contextPack(st, id, { maxLines }), file = path.join(handoffDir, `${id}.md`)
  writeAtomic(file, text)
  t.handoff = { path: file, sha256: sha256(Buffer.from(text)), maxLines, at: now() }
  return { file, text }
}

/** Everything that must hold BEFORE a worker may be started: frozen definition/contract, tree inside ownership, pinned baseline dirt
 *  byte-identical, owned work identical to the last sealed submission, no missing source, and a handoff equal to the pack generated NOW. */
export function dispatchGate(st, id, root) {
  const t = need(st, id), problems = [...integrity(t)]
  if (!root) return { problems: [...problems, { kind: 'no-repo-root', detail: 'dispatch needs the repo root to check scope/baseline' }], fingerprint: null }
  const sc = scan(root, t), sub = t.submissions.at(-1)
  if (sc.outOfScope.length) problems.push({ kind: 'scope', files: sc.outOfScope })
  if (sc.baselineChanged.length || sc.baselineGone.length) problems.push({ kind: 'baseline-changed', files: [...sc.baselineChanged, ...sc.baselineGone] })
  if (sub) {
    const drift = [...Object.keys(sub.files).filter((f) => sc.files[f] !== sub.files[f]), ...Object.keys(sc.files).filter((f) => !(f in sub.files))]
    if (drift.length) problems.push({ kind: 'unsealed-change', files: drift })
  }
  const missing = sourceStatus(t).filter((s) => s.state === 'MISSING').map((s) => s.path)
  if (missing.length) problems.push({ kind: 'source-missing', files: missing })
  if (!t.handoff?.path) problems.push({ kind: 'no-handoff', detail: 'run prepare first' })
  else {
    const cur = fileSha(t.handoff.path), want = sha256(Buffer.from(contextPack(st, id, { maxLines: t.handoff.maxLines })))
    if (cur !== want) problems.push({ kind: 'stale-handoff', file: t.handoff.path, detail: cur === t.handoff.sha256 ? 'task/sources changed since prepare' : 'handoff file edited or missing' })
  }
  return { problems, fingerprint: treeFingerprint(t, root, sc), ownedFiles: Object.keys(sc.files).length, baselineUnchanged: sc.baselineUnchanged, excluded: sc.excludedCount }
}

/** Atomic gate + reservation (call inside mutate): no open dispatch, global gate, eligibility, then the scope/baseline/source/handoff
 *  gate on the real tree — only then reserve as ambiguous. Any failure throws before anything is reserved or launched. */
export function reserveDispatch(st, id, { model, effort, worktree, run, root }) {
  const t = need(st, id)
  if (TERMINAL.has(t.status)) throw new PipelineError('TERMINAL', `${id} is ${t.status}; never redispatched`)
  const open = t.dispatches.find((d) => d.state === 'ambiguous' || d.state === 'confirmed' && !d.settled)
  if (open) throw new PipelineError('DUPLICATE_DISPATCH', `${id} already has an ${open.state} dispatch ${open.dispatchId ?? '(no id)'}; reconcile instead of resending`)
  const g = globalGate(st, { model })
  if (!g.ok) throw new PipelineError('DISPATCH_GATED', g.reasons.join('; '))
  if (!nextCandidates(st).eligible.some((e) => e.id === id)) throw new PipelineError('NOT_ELIGIBLE', `${id} is not eligible (${t.status})`)
  const gate = dispatchGate(st, id, root)
  if (gate.problems.length) { const e = new PipelineError('DISPATCH_TRUST', `${id}: ${problemText(gate.problems)} — nothing reserved, nothing launched`); e.problems = gate.problems; throw e }
  const d = { at: now(), state: 'ambiguous', settled: false, model, effort, worktree, run, worker: null, taskId: null, dispatchId: null, raw: null, firstContract: !t.firstDispatchedAt,
    gate: { fingerprint: gate.fingerprint, ownedFiles: gate.ownedFiles, baselineUnchanged: gate.baselineUnchanged, excluded: gate.excluded } }
  t.dispatches.push(d)
  if (d.firstContract) { t.firstDispatchedAt = d.at; st.global.budget.started += 1 } // a correction re-dispatch is not a new contract
  t.status = 'dispatched'; bump(t)
  event(st, id, 'dispatch-reserved', { model, run, fingerprint: gate.fingerprint.slice(0, 12) })
  return d
}

/** A reservation whose launch provably never happened (the tree changed between gate and launch): undo it, including the contract count. */
export function abortDispatch(st, id, why) {
  const t = need(st, id), d = t.dispatches.at(-1)
  if (!d || d.state !== 'ambiguous' || d.launched) throw new PipelineError('NO_AMBIGUOUS', `${id} has no unlaunched reservation`)
  d.state = 'not-launched'; d.settled = true; d.why = why
  if (d.firstContract) { t.firstDispatchedAt = null; st.global.budget.started -= 1 }
  t.status = t.corrections ? 'queued-repair' : 'queued'; bump(t)
  event(st, id, 'dispatch-aborted', { why })
  return d
}

/** Whole dispatch: locked gate+reservation → fingerprint re-check right before launch → launch() (the ONLY place a worker starts) →
 *  strict receipt. launch is injected (real Orca spawn in the CLI, a sentinel in tests). A launch that throws stays ambiguous. */
export function dispatchTask(stateFile, id, { root, model, effort, worktree, run, launch, onReserved }) {
  const d = mutate(stateFile, (st) => reserveDispatch(st, id, { model, effort, worktree, run, root }))
  onReserved?.(d)
  let fp = null
  try { fp = treeFingerprint(loadState(stateFile).tasks[id], root) } catch { /* unknown = changed */ }
  if (fp !== d.gate.fingerprint) {
    mutate(stateFile, (st) => abortDispatch(st, id, 'tree/contract/handoff changed between gate and launch'))
    throw new PipelineError('DISPATCH_TRUST', `${id}: tree, contract or handoff changed between gate and launch — nothing launched, reservation undone`)
  }
  mutate(stateFile, (st) => { need(st, id).dispatches.at(-1).launched = true })
  const r = launch()
  const rc = { ...confirmReceipt(r.stdout ?? '', r.status, { run, worktree }), raw: `${r.stdout ?? ''}${r.stderr ?? ''}` }
  mutate(stateFile, (st) => settleReceipt(st, id, rc))
  return { rc, exit: r.status }
}

export function settleReceipt(st, id, rc) {
  const d = need(st, id).dispatches.at(-1)
  d.raw = rc.raw?.slice(0, 2000) ?? null
  if (rc.confirmed) { d.state = 'confirmed'; d.dispatchId = rc.dispatchId; d.taskId = rc.taskId; d.runId = rc.runId; d.workspace = rc.workspace ?? null; d.workspaceVerified = !!rc.workspaceVerified }
  else d.why = rc.why
  bump(need(st, id))
  event(st, id, 'dispatch-receipt', { confirmed: rc.confirmed, why: rc.why ?? null })
  return d
}

/** Test/simulation helper: record an already-known dispatch (no Orca call). */
export function recordDispatch(st, id, info) {
  const t = need(st, id)
  if (TERMINAL.has(t.status)) throw new PipelineError('TERMINAL', `${id} is ${t.status}; never redispatched`)
  const open = t.dispatches.find((d) => d.state === 'ambiguous' || d.state === 'confirmed' && !d.settled)
  if (open) throw new PipelineError('DUPLICATE_DISPATCH', `${id} already has an ${open.state} dispatch; reconcile instead of resending`)
  const d = { at: now(), state: info.confirmed ? 'confirmed' : 'ambiguous', settled: false, model: info.model ?? null, dispatchId: info.dispatchId ?? null }
  t.dispatches.push(d); t.status = 'dispatched'; bump(t)
  return d
}

export function reconcileDispatch(st, id, { dispatchId, confirmed }) {
  const t = need(st, id), d = t.dispatches.find((x) => x.state === 'ambiguous')
  if (!d) throw new PipelineError('NO_AMBIGUOUS', `${id} has no ambiguous dispatch`)
  if (confirmed) { if (!/^ctx_/.test(dispatchId ?? '')) throw new PipelineError('NEED_ID', 'confirming needs the real --dispatch-id ctx_…'); d.state = 'confirmed'; d.dispatchId = dispatchId }
  else { d.state = 'not-delivered'; d.settled = true; t.status = t.corrections ? 'queued-repair' : 'queued' }
  bump(t)
  event(st, id, 'reconcile', { confirmed: !!confirmed })
  return d
}

// ---------- submission seal / trust gate ----------
/** Scope verdict for the current tree against ownership + pinned baseline (path AND hash). */
export function scan(root, t) {
  const all = changedFiles(root), excluded = all.filter((f) => owned(f, t.exclude ?? []) && !owned(f, t.owned)), changed = all.filter((f) => !excluded.includes(f))
  const files = {}, outOfScope = [], baselineChanged = []
  for (const f of changed) {
    const h = fileSha(path.join(root, f))
    if (owned(f, t.owned)) { if (h === 'symlink' || h === 'special') outOfScope.push(f); else files[f] = h; continue }
    if (f in t.baseline) { if (t.baseline[f] !== h) baselineChanged.push(f); continue }
    outOfScope.push(f)
  }
  const baselineGone = Object.keys(t.baseline).filter((f) => !changed.includes(f) && fileSha(path.join(root, f)) !== t.baseline[f]) // reverted/removed baseline dirt
  return { files, outOfScope, baselineChanged, baselineGone, excludedCount: excluded.length, excludeGlobs: t.exclude ?? [], baselineUnchanged: Object.keys(t.baseline).length - baselineChanged.length - baselineGone.length }
}

export function sealSubmission(st, id, root, meta = {}) {
  const t = need(st, id)
  if (TERMINAL.has(t.status)) throw new PipelineError('TERMINAL', `${id} is ${t.status}; submission refused`)
  const sc = scan(root, t)
  const s = { n: t.submissions.length + 1, at: now(), head: git(root, ['rev-parse', 'HEAD']).trim(), ...sc, integrity: integrity(t), model: meta.model ?? null, worker: meta.worker ?? null, taskId: meta.taskId ?? null, dispatchId: meta.dispatchId ?? null }
  t.submissions.push(s)
  for (const d of t.dispatches) if (d.state === 'confirmed') d.settled = true
  t.status = 'submitted'; bump(t)
  event(st, id, 'submit', { n: s.n, files: Object.keys(s.files).length, outOfScope: s.outOfScope.length, baselineChanged: s.baselineChanged.length })
  return s
}

/** Everything that must hold BEFORE any submitted command runs. Non-empty = refuse to execute. */
export function trustGate(t, root, { requireSubmission }) {
  const problems = [...integrity(t)]
  const sub = t.submissions.at(-1)
  if (requireSubmission && !sub) problems.push({ kind: 'no-submission' })
  const sc = scan(root, t)
  if (sc.outOfScope.length) problems.push({ kind: 'scope', files: sc.outOfScope })
  if (sc.baselineChanged.length || sc.baselineGone.length) problems.push({ kind: 'baseline-changed', files: [...sc.baselineChanged, ...sc.baselineGone] })
  if (sub) {
    for (const [f, h] of Object.entries(sub.files)) if (sc.files[f] !== h) problems.push({ kind: 'drift', file: f })
    for (const f of Object.keys(sc.files)) if (!(f in sub.files)) problems.push({ kind: 'new-file-after-seal', file: f })
  }
  if (!t.checks.length) problems.push({ kind: 'no-checks' })
  for (const c of t.checks) { const why = validateCheck(c, root); if (why.length) problems.push({ kind: 'unsafe-check', check: c.id, why }) }
  return problems
}

/** Checks are only meaningful in a compatible phase: never on a closed task; independent verification only on a sealed submission
 *  that is still awaiting its decision (submitted/verified). */
function phaseGuard(t, role) {
  if (TERMINAL.has(t.status)) throw new PipelineError('TERMINAL', `${t.id} is ${t.status}; closed tasks are immutable — check result refused`)
  if (role === 'independent' && !['submitted', 'verified'].includes(t.status)) throw new PipelineError('PHASE', `${t.id} is ${t.status}; independent verification needs a sealed submission awaiting decision`)
}

/** Phase 1 (no lock needed): gate, then run frozen checks only if the gate is clean. Returns a record to commit. */
export function executeChecks(t, root, logDir, { role, invoker, maxLines = 40, timeoutMs = 20 * 60_000 }) {
  if (!['self', 'independent'].includes(role)) throw new PipelineError('ROLE', 'role must be self or independent')
  const sub = t.submissions.at(-1)
  if (role === 'independent' && sub?.worker && invoker === sub.worker) throw new PipelineError('SELF_VERIFY', 'independent verification must not be invoked by the submitting worker')
  phaseGuard(t, role)
  const problems = trustGate(t, root, { requireSubmission: role === 'independent' })
  const n = (role === 'self' ? t.selftests : t.verifications).length + 1
  const results = []
  if (!problems.length) for (const c of t.checks) {
    const [exe, args] = resolveArgv(c.argv), started = Date.now()
    const r = spawnSync(exe, args, { cwd: path.resolve(root, c.cwd ?? '.'), encoding: 'utf8', timeout: timeoutMs, maxBuffer: 256 << 20, env: process.env, shell: false })
    const out = `${r.stdout ?? ''}${r.stderr ?? ''}`, log = path.join(logDir, t.id, `${role}-${n}-${c.id}.log`)
    writeAtomic(log, `$ ${c.argv.join(' ')}\n(cwd ${c.cwd ?? '.'})\n${out}\nexit=${r.status} signal=${r.signal ?? ''} error=${r.error?.message ?? ''}\n`)
    const ok = r.status === 0 && !r.error
    results.push({ id: c.id, argv: c.argv, exit: r.status, error: r.error?.message ?? null, ms: Date.now() - started, verdict: ok ? 'PASS' : 'FAIL', log, logSha: fileSha(log), tail: ok ? undefined : snippet(out, maxLines) })
  }
  const mechanical = problems.length ? 'REFUSED' : results.every((x) => x.verdict === 'PASS') ? 'PASS' : 'FAIL'
  return { n, at: now(), role, invoker: invoker ?? null, epoch: epochOf(t), submission: sub?.n ?? null, submissionAt: sub?.at ?? null, definitionSha: t.definitionSha, mechanical, problems, results, note: problems.length ? 'trust gate refused: no submitted command was executed' : 'mechanical verdict only — not semantic/user/native acceptance' }
}

/** Phase 2 (inside mutate): commit only if THIS task is still in the phase the checks ran against — not closed, not decided,
 *  not re-dispatched, not re-sealed, not already verified by a concurrent run (task epoch), same submission and definition.
 *  A late result never reopens PASS/exhausted and never overwrites a FAIL/BLOCKED decision; it is discarded. */
export function commitChecks(st, id, rec) {
  const t = need(st, id), sub = t.submissions.at(-1), list = rec.role === 'self' ? t.selftests : t.verifications
  phaseGuard(t, rec.role)
  if (epochOf(t) !== rec.epoch || (sub?.n ?? null) !== rec.submission || (sub?.at ?? null) !== rec.submissionAt || t.definitionSha !== rec.definitionSha || list.length + 1 !== rec.n)
    throw new PipelineError('CONCURRENT_CHANGE', `${id} changed while checks ran (decision, new seal, dispatch or another completed check); result discarded, rerun`)
  list.push(rec)
  if (rec.role === 'independent') { t.status = 'verified'; bump(t) }
  event(st, id, rec.role === 'self' ? 'selftest' : 'verify', { mechanical: rec.mechanical, submission: rec.submission })
  return rec
}

/** Convenience for tests: phase 1 + phase 2 on an in-memory state. */
export function runChecks(st, id, root, logDir, opts) { return commitChecks(st, id, executeChecks(need(st, id), root, logDir, opts)) }

// ---------- decisions ----------
/** Codex decision. PASS needs a mechanical PASS of the latest sealed submission AND clean integrity now — no override exists.
 *  FAIL (semantic veto) is always allowed; it consumes a correction (cap 3 across IDs/models); a FAIL with the cap used exhausts. */
export function decide(st, id, { verdict, by, unmet = [], reason = '', root = null }) {
  const t = need(st, id)
  if (by !== 'codex') throw new PipelineError('ROLE', 'only the codex coordinator records decisions (declared role, not authentication)')
  if (TERMINAL.has(t.status)) throw new PipelineError('TERMINAL', `${id} already ${t.status}`)
  if (!['PASS', 'FAIL', 'BLOCKED'].includes(verdict)) throw new PipelineError('VERDICT', verdict)
  const v = t.verifications.at(-1)
  if (verdict === 'PASS') {
    const latest = t.submissions.at(-1)
    if (!v || !latest || v.submission !== latest.n || v.submissionAt !== latest.at) throw new PipelineError('NO_VERIFY', `${id}: PASS needs an independent verification of the latest submission`)
    if (v.mechanical !== 'PASS') throw new PipelineError('MECHANICAL_NOT_PASS', `${id}: mechanical ${v.mechanical}; PASS impossible (changing a check needs a new contract decision)`)
    const now_ = root ? trustGate(t, root, { requireSubmission: true }) : integrity(t)
    if (now_.length) throw new PipelineError('INTEGRITY', `${id}: ${now_.map((p) => p.kind).join(',')} at decision time`)
    t.status = 'pass'
  } else if (verdict === 'FAIL') {
    const last = t.decisions.at(-1) // the same FAIL delivered twice must not burn two corrections
    if (last?.verdict === 'FAIL' && t.status === 'queued-repair' && last.submission === (t.submissions.at(-1)?.n ?? null)) throw new PipelineError('DUPLICATE_DECISION', `${id}: FAIL for submission ${last.submission ?? '(none)'} is already recorded (corrections ${t.corrections}/${MAX_CORRECTIONS}); nothing changed`)
    if (t.corrections >= MAX_CORRECTIONS) { t.status = 'exhausted'; t.blockedReason = `max ${MAX_CORRECTIONS} corrections used` }
    else { t.corrections += 1; t.status = 'queued-repair' }
  } else { t.status = 'blocked'; t.blockedReason = reason || 'blocked' }
  bump(t)
  t.decisions.push({ at: now(), verdict, by, unmet, reason, mechanical: v?.mechanical ?? null, submission: t.submissions.at(-1)?.n ?? null })
  event(st, id, 'decide', { verdict, status: t.status, corrections: t.corrections })
  return { status: t.status, corrections: t.corrections, next: nextCandidates(st) }
}

/** Eligible = has frozen contract, not terminal/blocked/in-flight, deps all PASS. needsContract are options for Codex, never auto-dispatchable. */
export function nextCandidates(st, opts = {}) {
  const gate = globalGate(st, opts)
  const tasks = Object.values(st.tasks)
  const pass = new Set(tasks.filter((t) => t.status === 'pass').map((t) => t.id))
  const dead = new Set(tasks.filter((t) => t.status === 'exhausted' || t.status === 'blocked').map((t) => t.id))
  const eligible = [], waitingOnDeps = [], needsContract = []
  for (const t of tasks) {
    if (['pass', 'exhausted', 'blocked', 'dispatched', 'submitted', 'verified'].includes(t.status)) continue
    if (t.status === 'candidate') { needsContract.push(t.id); continue }
    const blockers = t.deps.filter((d) => !pass.has(d))
    if (blockers.length) waitingOnDeps.push({ id: t.id, blockers, deadBlockers: blockers.filter((d) => dead.has(d)) })
    else eligible.push({ id: t.id, status: t.status, corrections: t.corrections })
  }
  return { dispatchAllowed: gate.ok, gateReasons: gate.reasons, eligible, waitingOnDeps, needsContract, inReview: tasks.filter((t) => ['submitted', 'verified', 'dispatched'].includes(t.status)).map((t) => t.id), blocked: [...dead] }
}

// ---------- context pack ----------
export function sourceStatus(t) {
  return t.sources.map((s) => {
    const cur = fileSha(s.path)
    return { path: s.path, section: s.section ?? null, receiptSha: s.readSha ?? null, currentSha: cur, state: cur === null ? 'MISSING' : !s.readSha ? 'unread' : cur === s.readSha ? 'unchanged-since-read' : 'CHANGED-reread-required' }
  })
}

export function contextPack(st, id, { maxLines = 30 } = {}) {
  const t = need(st, id)
  const lastDecision = t.decisions.at(-1), v = t.verifications.at(-1)
  const lines = [
    `# Handoff ${t.id} — ${t.title}`,
    `status ${t.status} · corrections ${t.corrections}/${MAX_CORRECTIONS} · deps ${t.deps.join(',') || 'none'} · definition ${t.definitionSha.slice(0, 12)}`,
    `contract ${t.contract?.path ?? '(none)'} sha256 ${t.contract?.sha256 ?? '?'} (read it FULL; this pack does not replace it)`,
    ...integrity(t).map((p) => `INTEGRITY PROBLEM: ${p.kind} ${p.file ?? p.detail ?? ''}`),
    `owned: ${t.owned.join(', ') || '(none)'} · pinned baseline paths: ${Object.keys(t.baseline).length}`,
    `required checks: ${t.checks.map((c) => `${c.id}=[${c.argv.join(' ')}]`).join(' ; ') || 'NONE (blocks mechanical PASS)'}`,
    '## sources (receipts never substitute for reading changed/unread originals)',
    ...sourceStatus(t).map((s) => `- ${s.state} · ${s.path}${s.section ? ` § ${s.section}` : ''}`),
  ]
  if (lastDecision) lines.push(`## last decision ${lastDecision.verdict} by ${lastDecision.by}: unmet ${lastDecision.unmet.join(',') || '-'} — ${lastDecision.reason}`)
  if (v) {
    lines.push(`## last independent mechanical ${v.mechanical} (submission ${v.submission})`)
    for (const p of v.problems) lines.push(`- problem ${p.kind} ${p.file ?? (p.files ?? []).slice(0, 10).join(',')}${(p.files?.length ?? 0) > 10 ? ` (+${p.files.length - 10} more)` : ''}`)
    for (const r of v.results.filter((x) => x.verdict !== 'PASS')) {
      lines.push(`- ${r.id} ${r.verdict} exit ${r.exit} log ${r.log ?? '-'}`)
      if (r.tail) { const s = snippet(r.tail.text, maxLines); lines.push(`  (showing ${s.totalLines - s.omittedLines} of ${r.tail.totalLines} lines; ${r.tail.omittedLines + s.omittedLines} omitted — full log at path)`, ...s.text.split('\n').map((l) => `  | ${l}`)) }
    }
  }
  if (t.blockedReason) lines.push(`## blocked: ${t.blockedReason}`)
  return lines.join('\n') + '\n'
}
