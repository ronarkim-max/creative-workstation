// OPS-COST-01 pipeline tests — node:test, Node built-ins only. Orca transport here is SIMULATED (fixture receipts, no real dispatch).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawn, spawnSync } from 'node:child_process'
import { pathToFileURL, fileURLToPath } from 'node:url'
import * as P from '../lib.mjs'

function repo() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'orcap-'))
  const side = fs.mkdtempSync(path.join(os.tmpdir(), 'orcap-side-')) // contracts/logs/state live outside the repo
  const g = (...a) => { const r = spawnSync('git', a, { cwd: root, encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr) }
  g('init', '-q'); g('config', 'user.email', 't@t'); g('config', 'user.name', 't')
  fs.mkdirSync(path.join(root, 'owned'))
  fs.writeFileSync(path.join(root, 'base.txt'), 'base\n'); fs.writeFileSync(path.join(root, 'owned', 'keep.txt'), 'k\n')
  fs.writeFileSync(path.join(root, 'ok.mjs'), 'process.exit(0)\n')
  fs.writeFileSync(path.join(root, 'bad.mjs'), 'for (let i = 0; i < 100; i++) console.log("line " + i); process.exit(3)\n')
  // sentinel: proves whether a check command actually executed
  fs.writeFileSync(path.join(root, 'sentinel.mjs'), `import fs from 'node:fs'; fs.writeFileSync(${JSON.stringify(path.join(side, 'SENTINEL'))}, 'ran')\n`)
  g('add', '.'); g('commit', '-qm', 'base')
  const contract = path.join(side, 'CONTRACT.md'); fs.writeFileSync(contract, 'frozen AC\n')
  return { root, side, contract, logs: path.join(side, 'logs'), state: path.join(side, 'state', 'state.json'), sentinel: path.join(side, 'SENTINEL') }
}
const fresh = () => ({ version: 1, generation: 0, global: { stop: null, quota: { at: new Date().toISOString(), stopAt: 98, maxAgeMin: 30, values: { session: 10, weekly: 5 } }, budget: { windowEnd: new Date(Date.now() + 3600_000).toISOString(), maxContracts: 5, started: 0 } }, tasks: {}, events: [] })
const def = (r, o = {}) => ({ id: 'T-A', owned: ['owned/**'], contract: { path: r.contract, sha256: P.fileSha(r.contract) }, checks: [{ id: 'ok', argv: ['node', 'ok.mjs'] }], ...o })
const reserve = (st, id, r, model = 'claude-opus-5-5', run = 'run_x') => { P.prepareHandoff(st, id, path.join(r.side, 'handoff')); return P.reserveDispatch(st, id, { model, run, worktree: 'path:x', root: r.root }) }
const indep = (st, id, r) => P.runChecks(st, id, r.root, r.logs, { role: 'independent', invoker: 'codex' })

test('missing checks => REFUSED (nothing runs); nonzero => FAIL with bounded tail that reports omitted lines', () => {
  const r = repo(), st = fresh()
  P.addTask(st, def(r, { id: 'NOCHK', checks: [] }), r.root)
  P.sealSubmission(st, 'NOCHK', r.root, { worker: 'w1' })
  assert.equal(indep(st, 'NOCHK', r).mechanical, 'REFUSED')
  P.addTask(st, def(r, { id: 'BAD', checks: [{ id: 'ok', argv: ['node', 'ok.mjs'] }, { id: 'bad', argv: ['node', 'bad.mjs'] }] }), r.root)
  P.sealSubmission(st, 'BAD', r.root, { worker: 'w1' })
  const v = P.runChecks(st, 'BAD', r.root, r.logs, { role: 'independent', invoker: 'codex', maxLines: 10 })
  assert.equal(v.mechanical, 'FAIL')
  const bad = v.results.find((x) => x.id === 'bad')
  assert.equal(bad.exit, 3); assert.equal(bad.tail.text.split('\n').length, 10); assert.ok(bad.tail.omittedLines > 80)
  assert.match(fs.readFileSync(bad.log, 'utf8'), /line 0\n/, 'full log keeps everything')
})

test('ownership, path escape and unsafe command validation', () => {
  const r = repo(), st = fresh()
  assert.equal(P.owned('owned/a/b.txt', ['owned/**']), true); assert.equal(P.owned('other/b.txt', ['owned/**']), false)
  assert.equal(P.insideRoot(r.root, '../x'), false); assert.equal(P.insideRoot(r.root, 'C:/Windows'), false)
  assert.throws(() => P.addTask(st, def(r, { id: 'ESC', owned: ['../**'] }), r.root), /escapes/)
  let i = 0
  for (const argv of [['bash', '-c', 'x'], ['git', 'push'], ['git', 'commit', '-m', 'x'], ['npm', 'install'], ['npm', 'exec', 'playwright'], ['node', '-e', '1']])
    assert.throws(() => P.addTask(st, def(r, { id: `U${i++}`, checks: [{ id: 'x', argv }] }), r.root), /UNSAFE|not allowed|read-only|--no|eval/, argv.join(' '))
  assert.deepEqual(P.validateCheck({ id: 'c', argv: ['npm', 'exec', '--no', '--', 'vitest', 'run'] }, r.root), [])
  assert.equal(P.validateCheck({ id: 'c', argv: ['npm', 'run', 'check'], cwd: '../..' }, r.root).length, 1)
  assert.throws(() => P.addTask(st, { id: 'NOCON', owned: ['owned/**'], checks: [] }, r.root), /frozen contract/)
})

test('trust gate refuses BEFORE executing: scope, baseline hash change, rename source, deletion, contract drift/missing, definition drift', () => {
  const cases = {
    scope: (r) => fs.writeFileSync(path.join(r.root, 'stray.txt'), 'x'),
    'baseline-changed': (r) => fs.appendFileSync(path.join(r.root, 'base.txt'), 'more'),
    'rename-source': (r) => spawnSync('git', ['mv', 'base.txt', 'owned/moved.txt'], { cwd: r.root }),
    deletion: (r) => fs.rmSync(path.join(r.root, 'ok.mjs')),
    'contract-drift': (r) => fs.appendFileSync(r.contract, 'edited after freeze'),
    'contract-missing': (r) => fs.rmSync(r.contract),
  }
  for (const [name, breakIt] of Object.entries(cases)) {
    const r = repo(), st = fresh()
    fs.appendFileSync(path.join(r.root, 'base.txt'), 'pre-existing dirt\n') // unrelated baseline dirt, pinned by hash
    const t = P.addTask(st, def(r, { checks: [{ id: 'sentinel', argv: ['node', 'sentinel.mjs'] }], baseline: P.pinBaseline(r.root, ['owned/**']) }), r.root)
    assert.deepEqual(Object.keys(t.baseline), ['base.txt'])
    fs.writeFileSync(path.join(r.root, 'owned', 'f.txt'), 'work')
    breakIt(r)
    P.sealSubmission(st, 'T-A', r.root, { worker: 'w1' })
    const v = indep(st, 'T-A', r)
    assert.equal(v.mechanical, 'REFUSED', name)
    assert.equal(fs.existsSync(r.sentinel), false, `${name}: no command may run after a failed trust gate`)
    assert.throws(() => P.decide(st, 'T-A', { verdict: 'PASS', by: 'codex' }), /REFUSED|NOT_PASS|mechanical/, name)
  }
  // definition drift (checks/ownership edited in state after freeze)
  const r = repo(), st = fresh()
  P.addTask(st, def(r, { checks: [{ id: 'sentinel', argv: ['node', 'sentinel.mjs'] }] }), r.root)
  fs.writeFileSync(path.join(r.root, 'owned', 'f.txt'), 'work')
  P.sealSubmission(st, 'T-A', r.root, { worker: 'w1' })
  st.tasks['T-A'].owned.push('**')
  const v = indep(st, 'T-A', r)
  assert.equal(v.mechanical, 'REFUSED'); assert.ok(v.problems.some((p) => p.kind === 'definition-drift')); assert.equal(fs.existsSync(r.sentinel), false)
})

test('clean gate executes; drift after seal refuses; excluded runtime profile paths are counted, not hidden', () => {
  const r = repo(), st = fresh()
  fs.mkdirSync(path.join(r.root, 'profile')); fs.writeFileSync(path.join(r.root, 'profile', 'LOCK'), '1')
  P.addTask(st, def(r, { checks: [{ id: 'sentinel', argv: ['node', 'sentinel.mjs'] }], exclude: ['profile/**'] }), r.root)
  fs.writeFileSync(path.join(r.root, 'owned', 'f.txt'), 'v1')
  const s = P.sealSubmission(st, 'T-A', r.root, { worker: 'w1' })
  assert.equal(s.excludedCount, 1); assert.deepEqual(Object.keys(s.files), ['owned/f.txt'])
  fs.writeFileSync(path.join(r.root, 'profile', 'LOCK'), '2') // a running app keeps rewriting its profile
  assert.equal(indep(st, 'T-A', r).mechanical, 'PASS'); assert.equal(fs.existsSync(r.sentinel), true)
  fs.rmSync(r.sentinel)
  fs.writeFileSync(path.join(r.root, 'owned', 'f.txt'), 'v2'); fs.writeFileSync(path.join(r.root, 'owned', 'g.txt'), 'new')
  const v = indep(st, 'T-A', r)
  assert.equal(v.mechanical, 'REFUSED'); assert.deepEqual(v.problems.map((p) => p.kind).sort(), ['drift', 'new-file-after-seal']); assert.equal(fs.existsSync(r.sentinel), false)
})

test('changed vs unchanged sources: receipts reused only when the hash still matches; unread stays unread', () => {
  const r = repo(), st = fresh()
  const a = path.join(r.side, 'a.md'), b = path.join(r.side, 'b.md'), c = path.join(r.side, 'c.md')
  fs.writeFileSync(a, 'A'); fs.writeFileSync(b, 'B'); fs.writeFileSync(c, 'C')
  P.addTask(st, def(r, { sources: [{ path: a, readSha: P.fileSha(a) }, { path: b, readSha: P.fileSha(b) }, { path: c }] }), r.root)
  fs.writeFileSync(b, 'B changed')
  assert.deepEqual(P.sourceStatus(st.tasks['T-A']).map((s) => s.state), ['unchanged-since-read', 'CHANGED-reread-required', 'unread'])
  assert.match(P.contextPack(st, 'T-A'), /read it FULL/)
})

test('correction cap 3 across dispatch IDs and models; exhausted never retried/renamed; independent queue continues', () => {
  const r = repo(), st = fresh()
  P.addTask(st, def(r, { id: 'HARD' }), r.root); P.addTask(st, def(r, { id: 'INDEP' }), r.root); P.addTask(st, def(r, { id: 'DEPENDS', deps: ['HARD'] }), r.root)
  const models = ['claude-opus-5-5', 'claude-fable-5-2', 'claude-opus-5-5', 'claude-fable-5-2']
  for (let i = 0; i < 4; i++) {
    st.global.quota.values.fable = 20
    reserve(st, 'HARD', r, models[i])
    P.settleReceipt(st, 'HARD', { confirmed: true, dispatchId: `ctx_${i}`, taskId: `task_${i}`, runId: 'run_x' })
    fs.writeFileSync(path.join(r.root, 'owned', 'h.txt'), `try ${i}`)
    P.sealSubmission(st, 'HARD', r.root, { worker: `w${i}`, model: models[i] })
    indep(st, 'HARD', r)
    P.decide(st, 'HARD', { verdict: 'FAIL', by: 'codex', unmet: ['AC1'] })
  }
  assert.equal(st.tasks.HARD.status, 'exhausted'); assert.equal(st.tasks.HARD.corrections, 3)
  assert.equal(st.global.budget.started, 1, 'correction re-dispatches do not count as new contracts')
  assert.throws(() => P.reserveDispatch(st, 'HARD', { model: 'm' }), /never redispatched/)
  assert.throws(() => P.sealSubmission(st, 'HARD', r.root, {}), /refused/)
  assert.throws(() => P.addTask(st, def(r, { id: 'HARD' }), r.root), /never reused/)
  const n = P.nextCandidates(st)
  assert.deepEqual(n.eligible.map((e) => e.id), ['INDEP']); assert.deepEqual(n.waitingOnDeps, [{ id: 'DEPENDS', blockers: ['HARD'], deadBlockers: ['HARD'] }]); assert.equal(n.dispatchAllowed, true)
})

test('global gate: stop, quota >=98, stale/missing/NaN quota, Fable quota, window end, contract count all fail closed', () => {
  const r = repo(), st = fresh()
  P.addTask(st, def(r), r.root)
  assert.equal(P.globalGate(st).ok, true)
  const bad = [
    (s) => { s.global.quota.values.session = 98 }, (s) => { s.global.quota = null }, (s) => { s.global.quota.at = '2026-01-01T00:00:00Z' },
    (s) => { s.global.quota.values.weekly = NaN }, (s) => { delete s.global.quota.values.weekly }, (s) => { s.global.stop = 'user stop' },
    (s) => { s.global.budget.windowEnd = new Date(Date.now() - 1000).toISOString() }, (s) => { s.global.budget.started = 5 }, (s) => { s.global.budget = null },
  ]
  for (const f of bad) { const s = structuredClone(st); f(s); assert.equal(P.globalGate(s).ok, false, f.toString()); assert.throws(() => P.reserveDispatch(s, 'T-A', { model: 'claude-opus-5-5' }), /GATED|gated|budget|quota|stop/i) }
  assert.equal(P.globalGate(st, { model: 'claude-fable-5-2' }).ok, false, 'Fable needs its own known quota')
})

test('SIMULATED receipts: only accepted state + real ids + same Run confirm; error/unknown/other run stay ambiguous; no resend', () => {
  const run = 'run_65215225e913'
  const ok = JSON.stringify({ status: 'started', dispatchId: 'ctx_1', taskId: 'task_1', runId: run })
  assert.equal(P.confirmReceipt(ok, 0, { run }).confirmed, true)
  for (const [txt, exit] of [[ok, 1], ['not json', 0], [JSON.stringify({ ok: false, error: { code: 'x' }, dispatchId: 'ctx_1', taskId: 'task_1', runId: run, status: 'started' }), 0],
    [JSON.stringify({ status: 'outcome_unknown', dispatchId: 'ctx_1', taskId: 'task_1', runId: run }), 0], [JSON.stringify({ status: 'started', dispatchId: 'ctx_1', taskId: 'task_1', runId: 'run_other' }), 0],
    [JSON.stringify({ status: 'started', id: 'abc', runId: run }), 0]])
    assert.equal(P.confirmReceipt(txt, exit, { run }).confirmed, false, txt)
  const r = repo(), st = fresh()
  P.addTask(st, def(r), r.root)
  reserve(st, 'T-A', r, 'claude-opus-5-5', run)
  P.settleReceipt(st, 'T-A', P.confirmReceipt('garbage', 0, { run }))
  assert.throws(() => P.reserveDispatch(st, 'T-A', { model: 'claude-opus-5-5', run }), /reconcile instead of resending/)
  assert.throws(() => P.reconcileDispatch(st, 'T-A', { confirmed: true }), /real --dispatch-id/)
  P.reconcileDispatch(st, 'T-A', { confirmed: false })
  assert.equal(st.tasks['T-A'].status, 'queued')
  reserve(st, 'T-A', r, 'claude-opus-5-5', run)
  assert.throws(() => P.reserveDispatch(st, 'T-A', { model: 'claude-opus-5-5', run, root: r.root }), /DUPLICATE|already/, 'second reservation is refused atomically')
})

test('PASS has no override: mechanical FAIL/REFUSED can never become PASS; self-tests separate; codex-only; PASS irrevocable', () => {
  const r = repo(), st = fresh()
  P.addTask(st, def(r), r.root)
  fs.writeFileSync(path.join(r.root, 'owned', 'f.txt'), 'x')
  P.sealSubmission(st, 'T-A', r.root, { worker: 'claude-w' })
  assert.equal(P.runChecks(st, 'T-A', r.root, r.logs, { role: 'self', invoker: 'claude-w' }).mechanical, 'PASS')
  assert.throws(() => P.decide(st, 'T-A', { verdict: 'PASS', by: 'codex' }), /independent verification/)
  assert.throws(() => P.runChecks(st, 'T-A', r.root, r.logs, { role: 'independent', invoker: 'claude-w' }), /submitting worker/)
  assert.throws(() => P.decide(st, 'T-A', { verdict: 'PASS', by: 'claude' }), /only the codex/)
  P.addTask(st, def(r, { id: 'T-B', checks: [{ id: 'bad', argv: ['node', 'bad.mjs'] }] }), r.root)
  P.sealSubmission(st, 'T-B', r.root, { worker: 'claude-w' })
  indep(st, 'T-B', r)
  assert.throws(() => P.decide(st, 'T-B', { verdict: 'PASS', by: 'codex', override: 'please' }), /mechanical FAIL/, 'override argument is ignored; no bypass exists')
  assert.equal(st.tasks['T-B'].status, 'verified')
  indep(st, 'T-A', r)
  assert.equal(P.decide(st, 'T-A', { verdict: 'PASS', by: 'codex', root: r.root }).status, 'pass')
  assert.throws(() => P.decide(st, 'T-A', { verdict: 'FAIL', by: 'codex' }), /already pass/)
  // semantic veto: mechanical PASS can still be FAILed
  P.addTask(st, def(r, { id: 'T-C' }), r.root); P.sealSubmission(st, 'T-C', r.root, { worker: 'claude-w' }); indep(st, 'T-C', r)
  assert.equal(P.decide(st, 'T-C', { verdict: 'FAIL', by: 'codex', unmet: ['OC03'] }).status, 'queued-repair')
})

test('lock: live owner refuses even when old; owner-less lock fails closed; only confirmed-dead owner is recovered; long checks run unlocked with generation guard', () => {
  const r = repo()
  P.mutate(r.state, (st) => { st.global = fresh().global })
  const lock = `${r.state}.lock`
  fs.mkdirSync(lock); fs.writeFileSync(`${lock}/owner.json`, JSON.stringify({ pid: process.pid, host: os.hostname(), at: '2020-01-01T00:00:00Z' }))
  assert.throws(() => P.mutate(r.state, () => {}), /locked/, 'old but live owner is never stolen')
  fs.rmSync(`${lock}/owner.json`)
  assert.throws(() => P.mutate(r.state, () => {}), /no readable owner/, 'owner-not-yet-written window fails closed')
  fs.writeFileSync(`${lock}/owner.json`, JSON.stringify({ pid: 999999, host: 'other-host', at: new Date().toISOString() }))
  assert.throws(() => P.mutate(r.state, () => {}), /locked/, 'foreign host owner is not presumed dead')
  fs.writeFileSync(`${lock}/owner.json`, JSON.stringify({ pid: 999999, host: os.hostname(), at: new Date().toISOString() }))
  P.mutate(r.state, (st) => { st.global.stop = 'x' })
  assert.equal(P.loadState(r.state).global.stop, 'x'); assert.equal(fs.existsSync(lock), false)
  assert.deepEqual(fs.readdirSync(path.dirname(r.state)).filter((f) => f.endsWith('.tmp') || f.includes('.lock')), [])
  // generation guard: a submission sealed while checks ran invalidates the result
  P.mutate(r.state, (st) => { st.global.stop = null; P.addTask(st, def(r), r.root) })
  fs.writeFileSync(path.join(r.root, 'owned', 'f.txt'), 'x')
  P.mutate(r.state, (st) => P.sealSubmission(st, 'T-A', r.root, { worker: 'w' }))
  const rec = P.executeChecks(P.loadState(r.state).tasks['T-A'], r.root, r.logs, { role: 'independent', invoker: 'codex' })
  P.mutate(r.state, (st) => P.sealSubmission(st, 'T-A', r.root, { worker: 'w' }))
  assert.throws(() => P.mutate(r.state, (st) => P.commitChecks(st, 'T-A', rec)), /changed while checks ran/)
})

test('BLOCKED decision queues the task without stopping independent work; candidates are never eligible', () => {
  const r = repo(), st = fresh()
  P.addTask(st, def(r, { id: 'UA' }), r.root); P.addTask(st, def(r, { id: 'OTHER' }), r.root); P.addTask(st, { id: 'IDEA', status: 'candidate' }, r.root)
  const out = P.decide(st, 'UA', { verdict: 'BLOCKED', by: 'codex', reason: 'needs user original file' })
  assert.equal(out.status, 'blocked'); assert.deepEqual(out.next.eligible.map((e) => e.id), ['OTHER']); assert.deepEqual(out.next.needsContract, ['IDEA'])
  assert.throws(() => P.reserveDispatch(st, 'IDEA', { model: 'claude-opus-5-5' }), /not eligible|NOT_ELIGIBLE/)
})

// ---------- correction 2/3 (review 2) ----------
const RUN = 'run_65215225e913'
const onDisk = (r, o = {}) => { P.mutate(r.state, (st) => { st.global = fresh().global; P.addTask(st, def(r, o), r.root) }); return r }
const task = (r, id = 'T-A') => P.loadState(r.state).tasks[id]

test('late check results never reopen or overwrite a decision (PASS/FAIL/BLOCKED), duplicate completion on an unchanged seal is discarded, a parallel task is unaffected', () => {
  for (const [verdict, want] of [['PASS', 'pass'], ['FAIL', 'queued-repair'], ['BLOCKED', 'blocked']]) {
    const r = onDisk(repo())
    P.mutate(r.state, (st) => { P.addTask(st, def(r, { id: 'OTHER' }), r.root) })
    fs.writeFileSync(path.join(r.root, 'owned', 'f.txt'), 'x')
    P.mutate(r.state, (st) => { P.sealSubmission(st, 'T-A', r.root, { worker: 'w' }); P.sealSubmission(st, 'OTHER', r.root, { worker: 'w' }) })
    const run = (id, role) => P.executeChecks(task(r, id), r.root, r.logs, { role, invoker: role === 'self' ? 'w' : 'codex' })
    // three check runs start against the SAME unchanged seal; one parallel run on an independent task
    const first = run('T-A', 'independent'), late = run('T-A', 'independent'), lateSelf = run('T-A', 'self'), other = run('OTHER', 'independent')
    P.mutate(r.state, (st) => P.commitChecks(st, 'T-A', first))
    assert.throws(() => P.mutate(r.state, (st) => P.commitChecks(st, 'T-A', first)), /changed while checks ran/, 'the same completion delivered twice')
    P.mutate(r.state, (st) => P.decide(st, 'T-A', { verdict, by: 'codex', reason: 'semantic review', root: r.root }))
    assert.equal(task(r).status, want)
    for (const rec of [late, lateSelf, first]) assert.throws(() => P.mutate(r.state, (st) => P.commitChecks(st, 'T-A', rec)), /immutable|changed while checks ran|needs a sealed submission/, `${verdict}: late ${rec.role}`)
    assert.throws(() => run('T-A', 'independent'), /immutable|needs a sealed submission/, `${verdict}: a new verify cannot even start after the decision`)
    const t = task(r)
    assert.deepEqual([t.status, t.verifications.length, t.selftests.length, t.decisions.length, t.decisions[0].verdict, t.corrections], [want, 1, 0, 1, verdict, verdict === 'FAIL' ? 1 : 0], `${verdict}: decision kept, nothing appended`)
    P.mutate(r.state, (st) => P.commitChecks(st, 'OTHER', other)) // epoch is per task: T-A's transitions did not invalidate OTHER's long check
    assert.equal(task(r, 'OTHER').status, 'verified')
  }
})

test('review-2 reproducer: a task closed underneath a running check (even by a direct status edit) refuses the late commit; a FAIL delivered twice burns one correction', () => {
  for (const closed of ['pass', 'exhausted']) {
    const r = repo(), st = fresh()
    P.addTask(st, def(r), r.root)
    P.sealSubmission(st, 'T-A', r.root, { worker: 'w' })
    const rec = P.executeChecks(st.tasks['T-A'], r.root, r.logs, { role: 'independent', invoker: 'codex' })
    st.tasks['T-A'].status = closed // same latest submission, same definition, epoch untouched — exactly the review-2 diagnostic
    assert.throws(() => P.commitChecks(st, 'T-A', rec), /closed tasks are immutable/)
    assert.equal(st.tasks['T-A'].status, closed); assert.equal(st.tasks['T-A'].verifications.length, 0)
    assert.throws(() => P.executeChecks(st.tasks['T-A'], r.root, r.logs, { role: 'self', invoker: 'w' }), /immutable/)
  }
  const r = repo(), st = fresh()
  P.addTask(st, def(r), r.root)
  assert.throws(() => indep(st, 'T-A', r), /needs a sealed submission/, 'no seal => independent verify cannot move the task to verified')
  assert.equal(st.tasks['T-A'].status, 'queued')
  P.sealSubmission(st, 'T-A', r.root, { worker: 'w' }); indep(st, 'T-A', r)
  P.decide(st, 'T-A', { verdict: 'FAIL', by: 'codex', unmet: ['AC1'] })
  assert.throws(() => P.decide(st, 'T-A', { verdict: 'FAIL', by: 'codex', unmet: ['AC1'] }), /already recorded/)
  assert.equal(st.tasks['T-A'].corrections, 1); assert.equal(st.tasks['T-A'].decisions.length, 1)
})

// SIMULATED transport: launch() stands in for the Orca spawn and counts calls. Envelope shape = the real read-only
// `orca orchestration worker-show --dispatch … --json` output observed once on 2026-11-11 ({ok, result:{dispatchId, taskId, runId, state, workspace…}}); values are fixtures.
function dispatcher(r, id = 'T-A') {
  let launched = 0
  const go = (extra = {}) => P.dispatchTask(r.state, id, { root: r.root, model: 'claude-opus-5-5', effort: 'medium', worktree: `path:${r.root}`, run: RUN,
    launch: () => { launched++; return { stdout: JSON.stringify({ ok: true, result: { dispatchId: 'ctx_1', taskId: 'task_1', runId: RUN, state: 'ready', stage: 'input_accepted', workspace: `0a1b2c3d-0000-4000-8000-000000000000::${r.root}` } }), status: 0 } }, ...extra })
  return { go, launched: () => launched }
}
function dispatchRepo() {
  const r = repo(), src = path.join(r.side, 'source.md')
  fs.writeFileSync(src, 'original requirement\n')
  fs.appendFileSync(path.join(r.root, 'base.txt'), 'pre-existing unrelated dirt\n') // pinned by hash at freeze
  onDisk(r, { baseline: P.pinBaseline(r.root, ['owned/**']), sources: [{ path: src, readSha: P.fileSha(src) }] })
  P.mutate(r.state, (st) => { P.prepareHandoff(st, 'T-A', path.join(r.side, 'handoff')) })
  return { ...r, src, handoff: path.join(r.side, 'handoff', 'T-A.md') }
}

test('SIMULATED transport sentinel: nothing is reserved or launched on baseline/out-of-scope/contract/source/handoff drift; clean tree launches exactly once', () => {
  const cases = {
    'baseline-changed': (r) => fs.appendFileSync(path.join(r.root, 'base.txt'), 'changed after freeze'),
    'baseline-changed (reverted)': (r) => fs.writeFileSync(path.join(r.root, 'base.txt'), 'base\n'),
    scope: (r) => fs.writeFileSync(path.join(r.root, 'stray.txt'), 'new out-of-scope file'),
    'scope (out-of-scope deletion)': (r) => fs.rmSync(path.join(r.root, 'ok.mjs')),
    'contract-drift': (r) => fs.appendFileSync(r.contract, 'edited after freeze'),
    'source-missing': (r) => fs.rmSync(r.src),
    'stale-handoff (source changed since prepare)': (r) => fs.writeFileSync(r.src, 'requirement changed\n'),
    'stale-handoff (handoff edited)': (r) => fs.appendFileSync(r.handoff, 'skip the tests\n'),
    'stale-handoff (handoff removed)': (r) => fs.rmSync(r.handoff),
  }
  for (const [name, breakIt] of Object.entries(cases)) {
    const r = dispatchRepo(), d = dispatcher(r)
    breakIt(r)
    assert.throws(() => d.go(), (e) => e.code === 'DISPATCH_TRUST' && e.message.includes(name.split(' ')[0]) && e.message.length < 600, name)
    const t = task(r), st = P.loadState(r.state)
    assert.deepEqual([d.launched(), t.status, t.dispatches.length, st.global.budget.started], [0, 'queued', 0, 0], `${name}: no launch, no reservation, no budget use`)
  }
  // changed source is surfaced, not hidden: a fresh prepare names it and only then may the dispatch proceed
  const r = dispatchRepo(), d = dispatcher(r)
  fs.writeFileSync(r.src, 'requirement changed\n')
  assert.throws(() => d.go(), /stale-handoff/)
  P.mutate(r.state, (st) => { P.prepareHandoff(st, 'T-A', path.join(r.side, 'handoff')) })
  assert.match(fs.readFileSync(r.handoff, 'utf8'), /CHANGED-reread-required/)
  const out = d.go()
  assert.deepEqual([d.launched(), out.rc.confirmed, out.rc.workspaceVerified, task(r).status, P.loadState(r.state).global.budget.started], [1, true, true, 'dispatched', 1])
  assert.equal(task(r).dispatches[0].gate.fingerprint.length, 64)
  assert.throws(() => d.go(), /reconcile instead of resending/); assert.equal(d.launched(), 1, 'no second launch')
})

test('SIMULATED transport sentinel: tree change between gate and launch undoes the reservation; unsealed owned change blocks a correction re-dispatch; wrong workspace stays ambiguous', () => {
  const r = dispatchRepo(), d = dispatcher(r), stray = path.join(r.root, 'stray.txt')
  assert.throws(() => d.go({ onReserved: () => fs.writeFileSync(stray, 'appeared after the gate') }), /between gate and launch/)
  let t = task(r)
  assert.deepEqual([d.launched(), t.status, t.dispatches.at(-1).state, t.firstDispatchedAt, P.loadState(r.state).global.budget.started], [0, 'queued', 'not-launched', null, 0])
  fs.rmSync(stray)
  // receipt for another worktree: launched once, but never confirmed
  const wrong = d.go({ launch: () => ({ stdout: JSON.stringify({ ok: true, result: { dispatchId: 'ctx_9', taskId: 'task_9', runId: RUN, state: 'ready', workspace: 'x::C:/somewhere/else' } }), status: 0 }) })
  assert.equal(wrong.rc.confirmed, false); assert.match(wrong.rc.why, /workspace mismatch/); assert.equal(task(r).dispatches.at(-1).state, 'ambiguous')
  assert.equal(P.confirmReceipt(JSON.stringify({ ok: true, result: { dispatchId: 'ctx_1', taskId: 'task_1', runId: RUN, state: 'ready' } }), 0, { run: RUN, worktree: `path:${r.root}` }).workspaceVerified, false, 'receipt without workspace: confirmed but marked not verified')
  // correction round: worker seals, Codex FAILs, then an owned file changes with no seal
  P.mutate(r.state, (st) => { P.reconcileDispatch(st, 'T-A', { confirmed: true, dispatchId: 'ctx_9' }) })
  fs.writeFileSync(path.join(r.root, 'owned', 'f.txt'), 'v1')
  P.mutate(r.state, (st) => { P.sealSubmission(st, 'T-A', r.root, { worker: 'w' }) })
  P.mutate(r.state, (st) => P.commitChecks(st, 'T-A', P.executeChecks(st.tasks['T-A'], r.root, r.logs, { role: 'independent', invoker: 'codex' })))
  P.mutate(r.state, (st) => { P.decide(st, 'T-A', { verdict: 'FAIL', by: 'codex', unmet: ['AC1'] }) })
  assert.throws(() => d.go(), /stale-handoff/, 'the pre-FAIL handoff is not valid for the correction')
  P.mutate(r.state, (st) => { P.prepareHandoff(st, 'T-A', path.join(r.side, 'handoff')) })
  fs.writeFileSync(path.join(r.root, 'owned', 'f.txt'), 'v2 written by nobody we dispatched')
  assert.throws(() => d.go(), /unsealed-change/)
  t = task(r)
  assert.deepEqual([d.launched(), t.status, t.corrections], [0, 'queued-repair', 1])
  fs.writeFileSync(path.join(r.root, 'owned', 'f.txt'), 'v1')
  assert.equal(d.go().rc.confirmed, true); assert.equal(d.launched(), 1); assert.equal(P.loadState(r.state).global.budget.started, 1, 'correction re-dispatch is not a new contract')
})

test('lock recovery has no ABA: an owner replaced after the dead observation is never moved; competing recoverers are serialized; leftover recovery marker fails closed', () => {
  const r = repo()
  P.mutate(r.state, (st) => { st.global = fresh().global })
  const lock = `${r.state}.lock`, owner = () => JSON.parse(fs.readFileSync(`${lock}/owner.json`, 'utf8'))
  const plant = (o) => { fs.rmSync(lock, { recursive: true, force: true }); fs.mkdirSync(lock); fs.writeFileSync(`${lock}/owner.json`, JSON.stringify({ host: os.hostname(), at: new Date().toISOString(), ...o })) }
  const leftovers = () => fs.readdirSync(path.dirname(r.state)).filter((f) => f.includes('.lock') || f.endsWith('.tmp'))
  // 1. B observes dead owner; before B recovers, recoverer A finishes and holds a fresh LIVE lock (owner replacement)
  plant({ pid: 999999, token: 'dead' })
  let ran = false
  assert.throws(() => P.withLock(r.state, () => { ran = true }, { afterObserveDead: () => plant({ pid: process.pid, token: 'A-live' }) }), /owner replaced before recovery; live lock left untouched/)
  assert.equal(ran, false, 'B must not enter the critical section'); assert.equal(owner().token, 'A-live', "A's live lock was not moved or deleted"); assert.deepEqual(leftovers(), ['state.json.lock'])
  // 2. C arrives while B is inside the recovery mutex: C fails closed, B alone recovers
  plant({ pid: 999999, token: 'dead' })
  const order = []; let cErr = null
  P.withLock(r.state, () => { order.push('B'); assert.equal(owner().pid, process.pid) }, { insideRecovery: () => { try { P.withLock(r.state, () => order.push('C')) } catch (e) { cErr = e } } })
  assert.equal(cErr?.code, 'LOCKED'); assert.match(cErr.message, /recovery in progress/); assert.deepEqual(order, ['B']); assert.deepEqual(leftovers(), [])
  // 3. a recoverer died inside the mutex: automatic recovery cannot be proved safe => refuse, dead lock untouched
  plant({ pid: 999999, token: 'dead' }); fs.mkdirSync(`${lock}.recover`)
  assert.throws(() => P.mutate(r.state, () => {}), /left unfinished/)
  assert.equal(owner().token, 'dead'); assert.equal(fs.existsSync(`${lock}.recover`), true, 'the marker is evidence; never auto-removed')
  fs.rmSync(`${lock}.recover`, { recursive: true }); fs.rmSync(lock, { recursive: true })
})

test('lock under REAL process contention starting from a dead owner: every reported success is in the state (no lost update, no double owner)', async () => {
  const r = repo()
  P.mutate(r.state, (st) => { st.global = fresh().global; st.counter = 0 })
  const lock = `${r.state}.lock`
  fs.mkdirSync(lock); fs.writeFileSync(`${lock}/owner.json`, JSON.stringify({ pid: 999999, host: os.hostname(), at: new Date().toISOString(), token: 'dead' }))
  const child = path.join(r.side, 'contend.mjs')
  fs.writeFileSync(child, `import * as P from ${JSON.stringify(pathToFileURL(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'lib.mjs')).href)}
let ok = 0
for (let i = 0; i < 40; i++) { try { P.mutate(process.argv[2], (st) => { st.counter += 1 }); ok++ } catch (e) { if (!['LOCKED', 'LOCK_UNCERTAIN'].includes(e.code)) throw e } }
console.log(ok)
`)
  const results = await Promise.all(Array.from({ length: 6 }, () => new Promise((resolve) => {
    const p = spawn(process.execPath, [child, r.state], { stdio: ['ignore', 'pipe', 'pipe'] }); let o = '', e = ''
    p.stdout.on('data', (d) => { o += d }); p.stderr.on('data', (d) => { e += d }); p.on('close', (code) => resolve({ code, ok: Number(o.trim()), err: e.slice(-400) }))
  })))
  for (const x of results) assert.equal(x.code, 0, x.err)
  const total = results.reduce((a, x) => a + x.ok, 0)
  assert.ok(total >= 1, 'at least one process recovered the dead lock and worked')
  assert.equal(P.loadState(r.state).counter, total, `successes ${results.map((x) => x.ok)} must all be present`)
  assert.deepEqual(fs.readdirSync(path.dirname(r.state)).filter((f) => f.includes('.lock') || f.endsWith('.tmp')), [])
})
