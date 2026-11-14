#!/usr/bin/env node
// OPS-COST-01 one-shot pipeline CLI. Every command reads state, does one thing, writes state atomically, prints one small JSON line.
// Usage: node tools/orca-pipeline/cli.mjs [--config <pipeline.json>] <command> [args]
//   doctor | status | next | add-task <task.json> | prepare <id> | dispatch <id> [--exec] [--model m --effort e]
//   reconcile <id> --confirmed --dispatch-id ctx_… | --not-delivered | submit <id> --worker w [--model m --task-id t --dispatch-id d]
//   selftest <id> --worker w | verify <id> --as codex | decide <id> --verdict PASS|FAIL|BLOCKED --by codex [--unmet A,B --reason r]
//   global [--quota session=82,weekly=11[,fable=21]] [--budget windowEnd=ISO,maxContracts=5,started=3] [--stop reason|--clear-stop]
// Role flags are declarations recorded in state, not authentication.
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import * as P from './lib.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const DEFAULT_ACTIVE = 'C:/Users/User/orca/creative-workstation/outputs/orca-supervision-20261110/runtime/ACTIVE.json'

function parse(argv) {
  const pos = [], opt = {}
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a.startsWith('--')) { const k = a.slice(2); const v = argv[i + 1]; if (v === undefined || v.startsWith('--')) opt[k] = true; else { opt[k] = v; i++ } } else pos.push(a)
  }
  return { pos, opt }
}

export function loadConfig(opt) {
  let file = opt.config ?? process.env.ORCA_PIPELINE_CONFIG
  if (!file) { const act = JSON.parse(fs.readFileSync(DEFAULT_ACTIVE, 'utf8')); file = act.config }
  const cfg = JSON.parse(fs.readFileSync(file, 'utf8'))
  const base = path.dirname(file)
  const r = (p) => (p ? path.resolve(base, p) : p)
  return { file, ...cfg, stateFile: r(cfg.stateFile), logDir: r(cfg.logDir), handoffDir: r(cfg.handoffDir), repoRoot: path.resolve(cfg.repoRoot) }
}

const out = (obj, full) => { process.stdout.write(JSON.stringify(obj, null, full ? 2 : 0) + '\n') }
const cap = (list, n = 20) => (Array.isArray(list) ? { list: list.slice(0, n), more: Math.max(0, list.length - n) } : list)

export function main(argv) {
  const { pos, opt } = parse(argv)
  const cmd = pos[0], id = pos[1]
  const cfg = loadConfig(opt)
  const full = !!opt.full
  switch (cmd) {
    case 'doctor': { // read-only: config, state, and the real Orca CLI version
      const r = spawnSync(cfg.orca?.exe ?? 'orca', ['--version'], { encoding: 'utf8', timeout: 30_000 })
      return out({ ok: true, config: cfg.file, state: cfg.stateFile, repoRoot: cfg.repoRoot, run: cfg.orca?.run, worktree: cfg.orca?.worktree, orca: { exe: cfg.orca?.exe, exit: r.status, version: (r.stdout || r.stderr || r.error?.message || '').trim().split('\n')[0] }, next: P.nextCandidates(P.loadState(cfg.stateFile)) }, full)
    }
    case 'status': {
      const st = P.loadState(cfg.stateFile)
      return out({ ok: true, generation: st.generation, global: st.global, tasks: Object.values(st.tasks).map((t) => ({ id: t.id, status: t.status, corrections: t.corrections, deps: t.deps, lastMechanical: t.verifications.at(-1)?.mechanical ?? null, lastDecision: t.decisions.at(-1)?.verdict ?? null })), events: st.events.length }, full)
    }
    case 'next': return out({ ok: true, ...P.nextCandidates(P.loadState(cfg.stateFile), { model: opt.model }) }, full)
    case 'add-task': { // coordinator freezes a task: contract sha + (optionally) pinned baseline hashes are computed NOW
      const def = JSON.parse(fs.readFileSync(id, 'utf8'))
      if (def.contract?.path && !def.contract.sha256) def.contract.sha256 = P.fileSha(def.contract.path)
      if (def.baseline === 'pin') def.baseline = P.pinBaseline(cfg.repoRoot, def.owned ?? [], def.exclude ?? [])
      const t = P.mutate(cfg.stateFile, (st) => P.addTask(st, def, cfg.repoRoot))
      return out({ ok: true, added: t.id, status: t.status, contractSha: t.contract?.sha256 ?? null, baselinePinned: Object.keys(t.baseline).length, definitionSha: t.definitionSha })
    }
    case 'prepare': {
      // records the written pack's hash in state so dispatch can refuse a stale or edited handoff
      const { file, text } = P.mutate(cfg.stateFile, (st) => P.prepareHandoff(st, id, cfg.handoffDir, { maxLines: Number(opt['max-lines'] ?? 30) }))
      return out({ ok: true, handoff: file, bytes: Buffer.byteLength(text), lines: text.split('\n').length - 1 })
    }
    case 'dispatch': {
      const o = cfg.orca ?? {}, model = opt.model ?? o.defaultModel, effort = opt.effort ?? o.defaultEffort
      if (!o.run || !/^run_/.test(o.run)) return out({ ok: false, code: 'CONFIG', hint: 'orca.run must pin the current Run id' })
      if (!o.worktree || /^(current|active)$/.test(o.worktree)) return out({ ok: false, code: 'CONFIG', hint: 'orca.worktree must pin an exact selector (e.g. path:<worker worktree>), not current/active' })
      const pack = path.join(cfg.handoffDir, `${id}.md`)
      if (!fs.existsSync(pack)) return out({ ok: false, code: 'NO_HANDOFF', hint: `run prepare ${id} first` })
      const spec = `Task ${id}. Read the handoff ${pack} and the frozen contract it names FULL before editing. When settled: node ${path.join(HERE, 'cli.mjs')} --config ${cfg.file} submit ${id} --worker <your session id>, then worker_done.`
      const argvOrca = ['orchestration', 'worker-start', '--from', o.from, '--run', o.run, '--spec', spec, '--worktree', o.worktree, '--agent', opt.agent ?? 'claude', '--model', model, '--effort', effort, '--json']
      if (!opt.exec) { // dry run evaluates the SAME gates as --exec (global, eligibility, scope/baseline/source/handoff) without reserving
        const st = P.loadState(cfg.stateFile), t = st.tasks[id]
        if (!t) return out({ ok: false, code: 'NO_TASK', id })
        const gate = P.globalGate(st, { model }), eligible = P.nextCandidates(st, { model }).eligible.some((e) => e.id === id), trust = P.dispatchGate(st, id, cfg.repoRoot)
        return out({ ok: gate.ok && eligible && !trust.problems.length, dryRun: true, wouldLaunch: gate.ok && eligible && !trust.problems.length, gate, eligible,
          trust: { problems: trust.problems.map((p) => ({ ...p, files: p.files ? cap(p.files, 5) : undefined })), fingerprint: trust.fingerprint, ownedFiles: trust.ownedFiles, baselineUnchanged: trust.baselineUnchanged, excluded: trust.excluded }, exe: o.exe, argv: argvOrca })
      }
      // global gate + eligibility + no-resend fence + scope/baseline/source/handoff gate + reservation in ONE locked mutation; the tree
      // fingerprint is re-checked right before the only spawn. Any refusal throws before Orca is called.
      const { rc, exit } = P.dispatchTask(cfg.stateFile, id, { root: cfg.repoRoot, model, effort, worktree: o.worktree, run: o.run, launch: () => spawnSync(o.exe, argvOrca, { encoding: 'utf8', timeout: 120_000 }) })
      return out({ ok: rc.confirmed, code: rc.confirmed ? 'DISPATCHED' : 'DISPATCH_AMBIGUOUS', why: rc.why, exit, dispatchId: rc.dispatchId ?? null, workspaceVerified: rc.workspaceVerified ?? false, hint: rc.confirmed ? undefined : `inspect with orca orchestration worker-show --dispatch ctx_…, then reconcile ${id} --confirmed --dispatch-id ctx_… | --not-delivered (never resend blindly)` })
    }
    case 'reconcile': return out({ ok: true, ...P.mutate(cfg.stateFile, (st) => P.reconcileDispatch(st, id, { dispatchId: opt['dispatch-id'], confirmed: !!opt.confirmed && !opt['not-delivered'] })) })
    case 'submit': {
      const s = P.mutate(cfg.stateFile, (st) => P.sealSubmission(st, id, cfg.repoRoot, { worker: opt.worker, model: opt.model, taskId: opt['task-id'], dispatchId: opt['dispatch-id'] }))
      const clean = !s.outOfScope.length && !s.baselineChanged.length && !s.baselineGone.length && !s.integrity.length
      return out({ ok: clean, submission: s.n, files: Object.keys(s.files).length, outOfScope: cap(s.outOfScope), baselineChanged: cap(s.baselineChanged), baselineGone: cap(s.baselineGone), baselineUnchanged: s.baselineUnchanged, excluded: s.excludedCount, excludeGlobs: s.excludeGlobs, integrity: s.integrity, verifyCommand: `node ${path.join(HERE, 'cli.mjs')} --config ${cfg.file} verify ${id} --as codex` })
    }
    case 'selftest': case 'verify': {
      const role = cmd === 'selftest' ? 'self' : 'independent'
      if (role === 'independent' && opt.as !== 'codex') return out({ ok: false, code: 'ROLE', hint: 'verify is the independent verifier invocation: --as codex (a declaration, not authentication)' })
      // phase 1 without the lock (checks may take minutes); phase 2 commits only if nothing changed meanwhile
      const t = P.loadState(cfg.stateFile).tasks[id]
      if (!t) return out({ ok: false, code: 'NO_TASK', id })
      const rec = P.executeChecks(t, cfg.repoRoot, cfg.logDir, { role, invoker: role === 'self' ? opt.worker : 'codex', maxLines: Number(opt['max-lines'] ?? 40) })
      P.mutate(cfg.stateFile, (st) => P.commitChecks(st, id, rec))
      return out({ ok: rec.mechanical === 'PASS', role, mechanical: rec.mechanical, note: rec.note, problems: rec.problems.map((p) => ({ ...p, files: p.files ? cap(p.files) : undefined })), checks: rec.results.map((r) => ({ id: r.id, verdict: r.verdict, exit: r.exit, ms: r.ms, log: r.log, tailOmitted: r.tail?.omittedLines })) }, full)
    }
    case 'decide': {
      const r = P.mutate(cfg.stateFile, (st) => P.decide(st, id, { verdict: opt.verdict, by: opt.by, unmet: opt.unmet ? String(opt.unmet).split(',') : [], reason: opt.reason ?? '', root: cfg.repoRoot }))
      return out({ ok: true, ...r }, full)
    }
    case 'global': {
      const r = P.mutate(cfg.stateFile, (st) => {
        if (opt.quota) {
          const values = Object.fromEntries(String(opt.quota).split(',').map((kv) => { const [k, v] = kv.split('='); return [k, Number(v)] }))
          for (const [k, v] of Object.entries(values)) if (!Number.isFinite(v) || v < 0 || v > 100) throw new P.PipelineError('QUOTA', `invalid quota ${k}=${v}`)
          st.global.quota = { at: P.now(), stopAt: 98, maxAgeMin: Number(opt['quota-max-age-min'] ?? 30), values }
        }
        if (opt.budget) {
          const b = Object.fromEntries(String(opt.budget).split(',').map((kv) => { const i = kv.indexOf('='); return [kv.slice(0, i), kv.slice(i + 1)] }))
          const prev = st.global.budget
          const next = { windowEnd: b.windowEnd, maxContracts: Number(b.maxContracts), started: Number(b.started ?? prev?.started ?? 0), setAt: P.now() }
          if (prev && next.started < prev.started) throw new P.PipelineError('BUDGET', `started count cannot go down (${prev.started} -> ${next.started}); totals are historical`)
          if (!Number.isFinite(Date.parse(next.windowEnd)) || !Number.isInteger(next.maxContracts) || !Number.isInteger(next.started)) throw new P.PipelineError('BUDGET', 'invalid budget')
          ;(st.global.budgetHistory ??= []).push(prev ?? null); st.global.budget = next
        }
        if (opt.stop) st.global.stop = String(opt.stop)
        if (opt['clear-stop']) st.global.stop = null
        return P.nextCandidates(st)
      })
      return out({ ok: true, ...r })
    }
    default: return out({ ok: false, code: 'USAGE', commands: 'doctor status next add-task prepare dispatch reconcile submit selftest verify decide global' })
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { main(process.argv.slice(2)) } catch (e) { out({ ok: false, code: e.code ?? 'ERROR', message: e.message }); process.exitCode = 2 }
}
