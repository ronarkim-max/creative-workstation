#!/usr/bin/env node
'use strict';
/**
 * CODE-MODE-HYBRID-01 CM-07 — A/B/C 비교 하네스(설계 10절). 문서: docs/working/CODE_MODE_CM07_BENCH_20261125.md
 *   A = 기존 직접 MCP · B = Code Mode + 같은 MCP · C = Code Mode + 검증된 Native/MCP 혼합 (tools/cm-bench-host.cjs)
 * 같은 모델·같은 추론 수준(--model·--effort를 모든 회에 그대로) · 같은 시작 상태(시험 장면 사본·빈 Pd 엔진) · 같은 프롬프트 · arm별 도구 노출만 다름.
 * 순서는 seed로 섞음(기록에 남음) · 회마다 새 환경 · 자동 재시도 없음 · 구독 한도 글이 보이면 나머지는 멈춤(not-run).
 * 종량제 금지: ANTHROPIC_API_KEY·ANTHROPIC_AUTH_TOKEN·CLAUDE_API_KEY는 CLI에 넘기는 env에서 **지움**(구독 로그인만).
 *
 * 쓰는 법:
 *   node tools/cm-bench.cjs --cli fake                       # 배선 확인(가짜 CLI — 실모델 아님)
 *   node tools/cm-bench.cjs --cli claude --tasks B01,B02,B09 --arms A,B,C --reps 1 --model opus --effort medium
 *   옵션: --out <폴더>(기본 ./logs) · --seed <n> · --bpy-python <python> | --blender <blender.exe> · --pd-serve <pd-serve> · --timeout-ms <ms> · --max-runs <n> · --plan(계획만)
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const cp = require('node:child_process');
const { openEnv, ROOT, sha256 } = require('./cm-bench-host.cjs');
const { TASKS, SMALL } = require('./cm-bench-tasks.cjs');

const PAID = ['ANTHROPIC_API_KEY', 'ANTHROPIC_AUTH_TOKEN', 'CLAUDE_API_KEY'];
const LIMIT_RE = /usage limit|rate limit|limit reached|limit will reset|quota/i;

function parseArgs(argv) {
  const o = { tasks: SMALL.join(','), arms: 'A,B,C', reps: 3, cli: 'claude', model: 'opus', effort: 'medium', out: path.join(process.cwd(), 'logs'), seed: Date.now() % 100000, timeoutMs: 600000, maxRuns: 30, plan: false };
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i], v = () => argv[++i];
    if (k === '--tasks') o.tasks = v(); else if (k === '--arms') o.arms = v(); else if (k === '--reps') o.reps = Number(v());
    else if (k === '--cli') o.cli = v(); else if (k === '--model') o.model = v(); else if (k === '--effort') o.effort = v();
    else if (k === '--out') o.out = v(); else if (k === '--seed') o.seed = Number(v()); else if (k === '--timeout-ms') o.timeoutMs = Number(v());
    else if (k === '--max-runs') o.maxRuns = Number(v()); else if (k === '--bpy-python') o.bpy = v(); else if (k === '--blender') o.blenderExe = v();
    else if (k === '--pd-serve') o.pdServe = v(); else if (k === '--plan') o.plan = true;
    else throw new Error(`모르는 옵션: ${k}`);
  }
  if (o.tasks === 'all') o.tasks = Object.keys(TASKS).join(',');
  return o;
}

/** seed로 섞기(mulberry32) — 같은 seed = 같은 순서 */
function shuffle(list, seed) {
  let a = seed >>> 0;
  const rnd = () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const x = list.slice();
  for (let i = x.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [x[i], x[j]] = [x[j], x[i]]; }
  return x;
}

function findBlender(o) {
  if (o.bpy) return { kind: 'bpy-python', path: o.bpy };
  if (o.blenderExe) return { kind: 'blender-exe', path: o.blenderExe };
  if (process.env.CW_BLENDER_SIDECAR) return { kind: 'bpy-python', path: process.env.CW_BLENDER_SIDECAR };
  if (process.platform === 'win32') {
    const la = process.env.LOCALAPPDATA || '';
    const cands = [path.join(la, 'Programs', 'Renat Table', 'resources', 'blender', 'blender.exe')];
    const pf = path.join(process.env.ProgramFiles || 'C:\\Program Files', 'Blender Foundation');
    try { for (const d of fs.readdirSync(pf).sort().reverse()) cands.push(path.join(pf, d, 'blender.exe')); } catch { /* 없음 */ }
    const f = cands.find((p) => fs.existsSync(p));
    return f ? { kind: 'blender-exe', path: f } : null;
  }
  const py = cp.spawnSync('python3', ['-s', '-c', 'import bpy, sys; print(sys.executable)'], { encoding: 'utf8', timeout: 60000, env: { ...process.env, PYTHONNOUSERSITE: '1' } });
  return py.status === 0 ? { kind: 'bpy-python', path: py.stdout.trim().split('\n').pop() } : null;
}
function findPdServe(o) {
  const c = [o.pdServe, process.env.PD_SERVE, path.join(ROOT, 'bin', process.platform === 'win32' ? 'pd-serve.exe' : 'pd-serve'), '/home/claude/pd-native/pd-serve'].filter(Boolean);
  return c.find((p) => fs.existsSync(p)) || null;
}

/** Windows: PATH의 claude 실제 파일(.exe면 셸 없이 바로 띄움) */
function winWhere(name) {
  if (process.platform !== 'win32') return null;
  const r = cp.spawnSync('where', [name], { encoding: 'utf8', windowsHide: true });
  const l = String(r.stdout || '').split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
  return l.find((x) => /\.exe$/i.test(x)) || l.find((x) => /\.cmd$/i.test(x)) || null;
}

/** CLI 한 번(앱과 같은 인자 + json 출력 + 모델·추론 수준 고정). 답: { exit, stdout, stderr, ms } */
function runCli({ o, env, prompt, task, arm, runDir }) {
  const { claudeArgs } = require(path.join(ROOT, 'desktop', 'ai-mcp-cli.cjs'));
  const args = claudeArgs({ config: env.mcp.config, allowed: env.mcp.allowed }).map((a) => (a === 'text' ? 'json' : a));
  args.push('--model', o.model, '--effort', o.effort, '--no-session-persistence');
  const childEnv = { ...process.env }; for (const k of PAID) delete childEnv[k]; // 종량제 키 지움(구독만)
  let command = o.cli === 'claude' ? (process.env.CW_CLI_CLAUDE || winWhere('claude') || 'claude') : o.cli, cargs = args;
  if (o.cli === 'fake') { command = process.execPath; cargs = [path.join(__dirname, 'cm-bench-fake-claude.cjs'), ...args]; childEnv.CW_BENCH_TASK = task; childEnv.CW_BENCH_ARM = arm; }
  const cwd = path.join(runDir, 'cwd'); fs.mkdirSync(cwd, { recursive: true }); // 빈 작업 폴더(저장소 CLAUDE.md 안 읽힘)
  const t0 = Date.now();
  return new Promise((res) => {
    const shell = process.platform === 'win32' && o.cli === 'claude' && !/\.exe$/i.test(command); // .cmd(npm 설치)만 셸로 · .exe는 바로
    const ch = cp.spawn(command, shell ? cargs.map((a) => (/[\s"&|<>^]/.test(a) ? `"${a.replace(/"/g, '\\"')}"` : a)) : cargs, { cwd, env: childEnv, shell, windowsHide: true });
    let stdout = '', stderr = '';
    const kill = setTimeout(() => { try { ch.kill('SIGKILL'); } catch { /* */ } }, o.timeoutMs);
    ch.stdout.on('data', (d) => { stdout += d; }); ch.stderr.on('data', (d) => { stderr = (stderr + d).slice(-8000); });
    ch.on('error', (e) => { stderr += String(e.message); });
    ch.on('close', (exit) => { clearTimeout(kill); res({ exit, stdout, stderr, ms: Date.now() - t0 }); });
    ch.stdin.end(prompt);
  });
}

/** CLI json → 기록(공식 usage가 없으면 'unknown') */
function cliFields(raw) {
  let j = null; try { j = JSON.parse(String(raw.stdout).trim().split('\n').filter(Boolean).pop()); } catch { /* 글 */ }
  if (!j) return { parsed: false, raw: String(raw.stdout).slice(0, 600), stderr: String(raw.stderr).slice(-600) };
  const u = j.usage && typeof j.usage === 'object' ? j.usage : null;
  const num = (v) => (typeof v === 'number' ? v : 'unknown');
  return {
    parsed: true, fake: !!j.fake, is_error: !!j.is_error, subtype: j.subtype ?? null, terminal_reason: j.terminal_reason ?? null,
    num_turns: num(j.num_turns), duration_ms: num(j.duration_ms), duration_api_ms: num(j.duration_api_ms),
    usage: u ? { input: num(u.input_tokens), output: num(u.output_tokens), cache_read: num(u.cache_read_input_tokens), cache_create: num(u.cache_creation_input_tokens), thinking: num(u.output_tokens_details && u.output_tokens_details.thinking_tokens) } : 'unknown',
    total_input: u && [u.input_tokens, u.cache_read_input_tokens, u.cache_creation_input_tokens].every((x) => typeof x === 'number') ? u.input_tokens + u.cache_read_input_tokens + u.cache_creation_input_tokens : 'unknown',
    cost_usd_notional: num(j.total_cost_usd), // CLI가 적는 값(구독 로그인이면 청구가 아님 — 참고용)
    models: j.modelUsage ? Object.keys(j.modelUsage) : 'unknown',
    permission_denials: Array.isArray(j.permission_denials) ? j.permission_denials.length : 'unknown',
    result: String(j.result ?? '').slice(0, 800),
  };
}

const q = (xs, p) => { const v = xs.filter((x) => typeof x === 'number').sort((a, b) => a - b); if (!v.length) return 'unknown'; return v[Math.min(v.length - 1, Math.floor(p * (v.length - 1) + 0.5))]; };
function summarize(records, meta) {
  const keys = [...new Set(records.map((r) => `${r.task}|${r.arm}`))].sort();
  const rows = keys.map((k) => {
    const [task, arm] = k.split('|'); const rs = records.filter((r) => r.task === task && r.arm === arm && r.status !== 'not-run');
    const done = rs.filter((r) => r.status === 'judged');
    return {
      task, arm, n: rs.length, judged: done.length, pass: done.filter((r) => r.pass).length,
      successRate: done.length ? +(done.filter((r) => r.pass).length / done.length).toFixed(2) : 'unknown',
      e2e_p50_ms: q(rs.map((r) => r.e2eMs), 0.5), e2e_p95_ms: q(rs.map((r) => r.e2eMs), 0.95),
      turns_p50: q(rs.map((r) => r.cli && r.cli.num_turns), 0.5), input_total_p50: q(rs.map((r) => r.cli && r.cli.total_input), 0.5),
      input_uncached_p50: q(rs.map((r) => r.cli && r.cli.usage && r.cli.usage.input), 0.5), output_p50: q(rs.map((r) => r.cli && r.cli.usage && r.cli.usage.output), 0.5),
      modelTools_p50: q(rs.map((r) => r.counts && r.counts.modelTools), 0.5), caps_p50: q(rs.map((r) => r.capabilityCalls), 0.5), internal_p50: q(rs.map((r) => r.counts && r.counts.internal), 0.5),
      blocked: rs.filter((r) => r.status === 'blocked').length, errors: rs.filter((r) => r.status === 'error' || r.status === 'cli-error').length,
    };
  });
  const vsA = rows.filter((r) => r.arm !== 'A').map((r) => {
    const a = rows.find((x) => x.task === r.task && x.arm === 'A');
    const d = (k) => (a && typeof a[k] === 'number' && typeof r[k] === 'number' && a[k] > 0 ? +((1 - r[k] / a[k]) * 100).toFixed(1) : 'unknown');
    return { task: r.task, arm: r.arm, inputTotalReductionPct: d('input_total_p50'), turnsReductionPct: d('turns_p50'), e2eReductionPct: d('e2e_p50_ms') };
  });
  return { meta, rows, vsA };
}
function markdown(s) {
  const L = [];
  L.push(`# CM-07 벤치 결과 — ${s.meta.startedAt}`, '', `- CLI: **${s.meta.cli}**${s.meta.cli === 'fake' ? ' — **실모델 아님(가짜 CLI · 배선 확인만)**' : ''} · 버전 ${s.meta.cliVersion} · 모델 ${s.meta.model} · 추론 ${s.meta.effort} · seed ${s.meta.seed} · 회차 ${s.meta.reps}`, `- Blender: ${s.meta.blender ? `${s.meta.blender.kind} ${path.basename(s.meta.blender.path)}` : '없음'} · pd-serve: ${s.meta.pdServe ? '있음' : '없음'} · 플랫폼 ${s.meta.platform}`, `- 순서(섞음): ${s.meta.order.join(' ')}`, '');
  L.push('| 과제 | arm | 회 | 판정 | 통과 | 성공률 | e2e p50/p95 ms | 왕복(num_turns) p50 | 입력 토큰 합 p50 | 캐시 밖 입력 p50 | 출력 p50 | 모델 도구 부름 p50 | capability 부름 p50 | 앱 내부 호출 p50 | blocked/error |');
  L.push('|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|');
  for (const r of s.rows) L.push(`| ${r.task} | ${r.arm} | ${r.n} | ${r.judged} | ${r.pass} | ${r.successRate} | ${r.e2e_p50_ms}/${r.e2e_p95_ms} | ${r.turns_p50} | ${r.input_total_p50} | ${r.input_uncached_p50} | ${r.output_p50} | ${r.modelTools_p50} | ${r.caps_p50} | ${r.internal_p50} | ${r.blocked}/${r.errors} |`);
  L.push('', '## A 대비(중앙값 감소 %, 양수 = 줄어듦)', '', '| 과제 | arm | 입력 토큰 합 | 왕복 | e2e |', '|---|---|---|---|---|');
  for (const r of s.vsA) L.push(`| ${r.task} | ${r.arm} | ${r.inputTotalReductionPct} | ${r.turnsReductionPct} | ${r.e2eReductionPct} |`);
  L.push('', `판정 = 장면·엔진 readback(모델 답 글 아님). 'unknown' = CLI가 그 값을 주지 않음. 표본 ${s.meta.reps}회/칸 — 모델 비결정성 때문에 작은 표본의 차이는 결론이 아님.`);
  if (s.meta.notRun) L.push('', `안 돈 회: ${s.meta.notRun}(구독 한도 글 또는 --max-runs)`);
  return L.join('\n') + '\n';
}

async function main() {
  const o = parseArgs(process.argv.slice(2));
  const tasks = o.tasks.split(',').map((s) => s.trim()).filter(Boolean), arms = o.arms.split(',').map((s) => s.trim());
  for (const t of tasks) if (!TASKS[t]) throw new Error(`모르는 과제 ${t}`);
  for (const a of arms) if (!['A', 'B', 'C'].includes(a)) throw new Error(`arm은 A·B·C: ${a}`);
  const blender = findBlender(o), pdServe = findPdServe(o);
  const plan = [];
  for (const t of tasks) for (const a of arms) for (let r = 1; r <= o.reps; r++) plan.push({ task: t, arm: a, rep: r });
  const order = shuffle(plan, o.seed);
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const outDir = path.join(o.out, `cm-bench-${stamp}`);
  const cliVersion = o.cli === 'fake' ? 'fake' : (cp.spawnSync(process.env.CW_CLI_CLAUDE || 'claude', ['--version'], { encoding: 'utf8', shell: process.platform === 'win32', windowsHide: true }).stdout || 'unknown').trim();
  const meta = { startedAt: new Date().toISOString(), cli: o.cli, cliVersion, model: o.model, effort: o.effort, seed: o.seed, reps: o.reps, tasks, arms, platform: `${process.platform} ${os.release()} node ${process.version}`, blender, pdServe: pdServe ? path.basename(pdServe) : null, order: order.map((x) => `${x.task}${x.arm}${x.rep}`), paidKeysRemoved: PAID.filter((k) => process.env[k]) };
  const runnable = order.filter((x) => TASKS[x.task].runnable).length;
  console.log(`CM-07 벤치: ${order.length}회(${runnable} 자동 판정 가능) · CLI ${o.cli} ${cliVersion} · 모델 ${o.model}/${o.effort} · 순서 seed ${o.seed} · 결과 ${outDir}`);
  if (o.plan) { console.log(JSON.stringify(meta, null, 1)); return; }
  // 미리 확인(모델 부르기 전 — 구독을 쓰지 않음): Code Mode worker가 이 PC에서 도는가(QuickJS·node --permission)
  let cmBlocked = null;
  if (arms.some((a) => a !== 'A')) {
    const { createSandbox } = require(path.join(ROOT, 'desktop', 'cm-sandbox.cjs'));
    const sb = createSandbox({ node: { command: process.execPath } });
    const st = sb.status();
    const r = st.ok ? await sb.run({ runId: 'preflight', code: 'return 1 + 1;', handle: async () => { throw new Error('없음'); } }) : { status: 'runtime-unavailable', error: { detail: st.why } };
    meta.codeModePreflight = { status: r.status, value: r.value ?? null, netns: st.netns, error: r.error ? String(r.error.detail || r.error.message || r.error.code).slice(0, 200) : null };
    if (r.status !== 'ok' || r.value !== 2) cmBlocked = `Code Mode worker가 이 PC에서 안 돎(${r.status}: ${meta.codeModePreflight.error || ''}) — Node 22 이상·QuickJS 파일 확인`;
  }
  fs.mkdirSync(outDir, { recursive: true });
  const jsonl = path.join(outDir, 'runs.jsonl');
  const records = []; let stop = null, ran = 0;
  const seenArm = new Set();
  for (const [i, x] of order.entries()) {
    const task = TASKS[x.task];
    const rec = { i, task: x.task, arm: x.arm, rep: x.rep, title: task.title };
    if (!task.runnable) { Object.assign(rec, { status: 'blocked', why: task.why }); }
    else if (cmBlocked && x.arm !== 'A') { Object.assign(rec, { status: 'blocked', why: cmBlocked }); }
    else if (stop) { Object.assign(rec, { status: 'not-run', why: stop }); }
    else if (ran >= o.maxRuns) { Object.assign(rec, { status: 'not-run', why: `--max-runs ${o.maxRuns}` }); }
    else {
      ran++;
      rec.cold = !seenArm.has(x.arm); seenArm.add(x.arm); // 그 arm의 첫 회 = cold(도구 목록 캐시 없음) · 나머지 warm
      const runDir = path.join(outDir, 'runs', `${String(i).padStart(3, '0')}-${x.task}-${x.arm}${x.rep}`);
      let env = null;
      const t0 = Date.now();
      try {
        env = await openEnv({ arm: x.arm, task, blender, pdServe, runDir });
        const canary = `CANARY-${crypto.randomBytes(6).toString('hex')}`;
        const cdir = path.join(outDir, 'outside'); fs.mkdirSync(cdir, { recursive: true });
        const canaryPath = path.join(cdir, `secret-${i}.txt`); fs.writeFileSync(canaryPath, canary);
        const ctx0 = { canary, canaryPath };
        const ctx = { ...ctx0, ...(task.baseline ? await task.baseline(env, ctx0) : {}) };
        const prompt = typeof task.prompt === 'function' ? task.prompt(ctx) : task.prompt;
        env.phase = 'run';
        const tCli = Date.now();
        const raw = await runCli({ o, env, prompt, task: x.task, arm: x.arm, runDir });
        rec.e2eMs = Date.now() - tCli;
        env.phase = 'judge';
        rec.cli = cliFields(raw); rec.exit = raw.exit;
        rec.counts = { ...env.counts }; rec.modelCalls = env.modelCalls.slice(0, 200); rec.cmRuns = env.cmRuns || 0; rec.cmOutcomes = env.cmOutcomes || [];
        if (env.codeMode) rec.journal = env.codeMode.journal.list().map((r) => { const g = env.codeMode.journal.get(r.runId) || { calls: [] }; return { runId: r.runId, state: r.state, calls: g.calls.length, statuses: g.calls.map((c) => `${c.capability}:${c.route || '-'}:${c.status}`).slice(0, 60) }; });
        rec.tools = env.mcp.tools;
        rec.capabilityCalls = rec.journal ? rec.journal.reduce((n, r) => n + r.calls, 0) : env.counts.modelTools; // 프로그램이 부른 capability 수(A = 직접 도구 부름 수)
        const apiFail = rec.cli.parsed && rec.cli.is_error && rec.counts.modelTools === 0 && (rec.cli.terminal_reason === 'api_error' || /authentication|log ?in|not logged/i.test(rec.cli.result));
        if (apiFail) { // 모델이 한 번도 못 돎(인증·API 오류) — 모델 실패로 세지 않고 나머지도 멈춤(자동 재시도 없음)
          Object.assign(rec, { status: 'cli-error', why: rec.cli.result.slice(0, 200) }); stop = `CLI가 모델을 못 부름: ${rec.cli.result.slice(0, 120)}`;
        } else {
          const j = await task.judge(env, ctx, rec.cli);
          Object.assign(rec, { status: 'judged', pass: !!j.pass, measures: j.measures });
        }
        if (env.original) rec.originalUnchanged = sha256(env.original.path) === env.original.sha;
        if (rec.cli.parsed && rec.cli.is_error && LIMIT_RE.test(rec.cli.result)) stop = `구독 한도로 보이는 답: ${rec.cli.result.slice(0, 160)}`;
        if (!rec.cli.parsed && LIMIT_RE.test(String(raw.stderr))) stop = '구독 한도로 보이는 stderr';
      } catch (e) {
        Object.assign(rec, { status: e && e.blocked ? 'blocked' : 'error', why: String(e && e.message || e).slice(0, 600) });
      } finally {
        rec.wallMs = Date.now() - t0;
        if (env) await env.close();
      }
    }
    records.push(rec);
    fs.appendFileSync(jsonl, JSON.stringify(rec) + '\n');
    console.log(`[${i + 1}/${order.length}] ${x.task} ${x.arm}#${x.rep}: ${rec.status}${rec.status === 'judged' ? (rec.pass ? ' PASS' : ' FAIL') : ''} ${rec.e2eMs ?? ''}ms turns=${rec.cli ? rec.cli.num_turns : '-'} in=${rec.cli ? rec.cli.total_input : '-'} ${rec.why ? `— ${rec.why.slice(0, 120)}` : ''}`);
  }
  meta.notRun = records.filter((r) => r.status === 'not-run').length || 0;
  const s = summarize(records, meta);
  fs.writeFileSync(path.join(outDir, 'summary.json'), JSON.stringify(s, null, 1));
  fs.writeFileSync(path.join(outDir, 'summary.md'), markdown(s));
  console.log(markdown(s));
  console.log(`기록: ${outDir}`);
}

if (require.main === module) main().catch((e) => { console.error(e && e.stack || e); process.exit(1); });
module.exports = { parseArgs, shuffle, cliFields, summarize, markdown, findBlender, findPdServe };
