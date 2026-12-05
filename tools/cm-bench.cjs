#!/usr/bin/env node
'use strict';
/**
 * CODE-MODE-HYBRID-01 CM-07(1차) · CODE-MODE-OPTIMIZATION-01(2차 CMO) 비교 하네스. 문서: docs/working/CODE_MODE_CM07_BENCH_20261125.md
 *   A = 기존 직접 MCP · B+/C+ = 개선 Code Mode(+MCP / +Native·MCP) · H = Adaptive Hybrid(Router 추천) · B/C = 1차 재현용 (tools/cm-bench-host.cjs)
 * 같은 모델·같은 추론 수준(--model·--effort를 모든 회에 그대로) · 같은 시작 상태(시험 장면 사본·빈 Pd 엔진) · 같은 프롬프트 · arm별 도구 노출만 다름.
 * 순서는 seed로 섞음(기록에 남음) · 회마다 새 환경 · 자동 재시도 없음 · 구독 한도 글이 보이면 나머지는 멈춤(not-run).
 * 종량제 금지: ANTHROPIC_API_KEY·ANTHROPIC_AUTH_TOKEN·CLAUDE_API_KEY는 CLI에 넘기는 env에서 **지움**(구독 로그인만).
 *
 * 쓰는 법:
 *   node tools/cm-bench.cjs --cli fake                       # 배선 확인(가짜 CLI — 실모델 아님)
 *   node tools/cm-bench.cjs --cli claude --tasks B01,B02,B09,M01,M03 --arms A,B+,C+ --reps 1 --model opus --effort medium
 *   옵션: --out <폴더>(기본 ./logs) · --seed <n> · --bpy-python <python> | --blender <blender.exe> · --pd-serve <pd-serve> · --timeout-ms <ms> · --max-runs <n> · --plan(계획만)
 *   예산(9절 — 먼저 닿는 것에서 멈춤 · 실 CLI면 기본으로 걸림): --budget-runs 15 · --budget-input 3000000(입력 토큰 합) · --budget-ms 900000(CLI 시간 합)
 *     한 회가 도는 중에는 그 회의 시간 상한 = 남은 시간(넘으면 끊음) · 토큰은 회가 끝나야 알므로 한 회만큼 넘을 수 있음(기록에 적음)
 *   구독 한도 글(stdout·stderr 어디든)이 보이면 **그 자리에서 CLI를 끊고** 나머지는 not-run.
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const cp = require('node:child_process');
const { openEnv, ROOT, sha256 } = require('./cm-bench-host.cjs');
const { TASKS, FIRST_REAL } = require('./cm-bench-tasks.cjs');
const { mentionedIds, productParts, ARMS } = require('./cm-bench-host.cjs');

const PAID = ['ANTHROPIC_API_KEY', 'ANTHROPIC_AUTH_TOKEN', 'CLAUDE_API_KEY'];
const LIMIT_RE = /usage limit|session limit|rate limit|limit reached|limit will reset|quota|approaching (?:your )?(?:usage )?limit|out of (?:extra )?usage/i;
const REAL_BUDGET = Object.freeze({ runs: 15, input: 3000000, ms: 900000 }); // 9절 1차 상한(실 CLI 기본)

function parseArgs(argv) {
  const o = { tasks: FIRST_REAL.join(','), arms: 'A,B+,C+', reps: 1, cli: 'claude', model: 'opus', effort: 'medium', out: path.join(process.cwd(), 'logs'), seed: Date.now() % 100000, timeoutMs: 600000, maxRuns: 30, plan: false, budget: {} };
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i], v = () => argv[++i];
    if (k === '--tasks') o.tasks = v(); else if (k === '--arms') o.arms = v(); else if (k === '--reps') o.reps = Number(v());
    else if (k === '--cli') o.cli = v(); else if (k === '--model') o.model = v(); else if (k === '--effort') o.effort = v();
    else if (k === '--out') o.out = v(); else if (k === '--seed') o.seed = Number(v()); else if (k === '--timeout-ms') o.timeoutMs = Number(v());
    else if (k === '--max-runs') o.maxRuns = Number(v()); else if (k === '--bpy-python') o.bpy = v(); else if (k === '--blender') o.blenderExe = v();
    else if (k === '--pd-serve') o.pdServe = v(); else if (k === '--plan') o.plan = true;
    else if (k === '--budget-runs') o.budget.runs = Number(v()); else if (k === '--budget-input') o.budget.input = Number(v()); else if (k === '--budget-ms') o.budget.ms = Number(v());
    else throw new Error(`모르는 옵션: ${k}`);
  }
  if (o.tasks === 'all') o.tasks = Object.keys(TASKS).join(',');
  // 실 CLI는 9절 상한을 기본으로 강제(더 낮게만 바꿀 수 있음) · 가짜 CLI는 상한 없음(모델 사용 0)
  const lim = o.cli === 'fake' ? { runs: Infinity, input: Infinity, ms: Infinity } : REAL_BUDGET;
  o.budget = { runs: Math.min(lim.runs, o.budget.runs ?? lim.runs), input: Math.min(lim.input, o.budget.input ?? lim.input), ms: Math.min(lim.ms, o.budget.ms ?? lim.ms) };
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
function runCli({ o, env, prompt, task, arm, runDir, timeoutMs = o.timeoutMs }) {
  const { claudeArgs } = require(path.join(ROOT, 'desktop', 'ai-mcp-cli.cjs'));
  const args = claudeArgs({ config: env.mcp.config, allowed: env.mcp.allowed }).map((a) => (a === 'text' ? 'json' : a));
  args.push('--model', o.model, '--effort', o.effort, '--no-session-persistence');
  const childEnv = { ...process.env }; for (const k of PAID) delete childEnv[k]; // 종량제 키 지움(구독만)
  let command = o.cli === 'claude' ? (process.env.CW_CLI_CLAUDE || winWhere('claude') || 'claude') : o.cli, cargs = args;
  if (o.cli === 'fake') { command = process.execPath; cargs = [path.join(__dirname, 'cm-bench-fake-claude.cjs'), ...args]; childEnv.CW_BENCH_TASK = task; childEnv.CW_BENCH_ARM = arm; childEnv.CW_BENCH_ROUTE = (env.codeMode && env.codeMode.recommendation && env.codeMode.recommendation.route) || ''; }
  const cwd = path.join(runDir, 'cwd'); fs.mkdirSync(cwd, { recursive: true }); // 빈 작업 폴더(저장소 CLAUDE.md 안 읽힘)
  const t0 = Date.now();
  return new Promise((res) => {
    const shell = process.platform === 'win32' && o.cli === 'claude' && !/\.exe$/i.test(command); // .cmd(npm 설치)만 셸로 · .exe는 바로
    const ch = cp.spawn(command, shell ? cargs.map((a) => (/[\s"&|<>^]/.test(a) ? `"${a.replace(/"/g, '\\"')}"` : a)) : cargs, { cwd, env: childEnv, shell, windowsHide: true });
    let stdout = '', stderr = '', limitHit = null, timedOut = false;
    const stopNow = () => { try { ch.kill('SIGKILL'); } catch { /* */ } };
    const kill = setTimeout(() => { timedOut = true; stopNow(); }, Math.max(1000, timeoutMs));
    // 구독 한도 글이 보이면 그 자리에서 끊음(9절 "구독 한도 경고가 발생하면 즉시 중단")
    const watch = (d, which) => { if (!limitHit && LIMIT_RE.test(String(d))) { limitHit = `${which}: ${String(d).match(LIMIT_RE)[0]}`; stopNow(); } };
    ch.stdout.on('data', (d) => { stdout += d; if (o.cli !== 'fake') watch(d, 'stdout'); }); ch.stderr.on('data', (d) => { stderr = (stderr + d).slice(-8000); watch(d, 'stderr'); });
    ch.on('error', (e) => { stderr += String(e.message); });
    ch.on('close', (exit) => { clearTimeout(kill); res({ exit, stdout, stderr, ms: Date.now() - t0, limitHit, timedOut }); });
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
const med = (xs) => q(xs, 0.5);
const sum = (xs) => xs.filter((x) => typeof x === 'number').reduce((a, b) => a + b, 0);

/** 제품 전체 검증(채택 단계) — 하네스가 하지 않는 것. 기존 시험이 하는 것(7절 '채택 단계' 분리 · 하네스 사용자 조작 재현을 제품 자동 승인으로 넓히지 않음) */
const PRODUCT_CHECKS = Object.freeze([
  { what: '기존 AI 카드에서 사람 채택 → 실제 반영(작품 + Blender) → Ctrl+Z 한 칸에 둘 다', test: 'node --test desktop/cm-write.test.cjs (CM-03 게이트) · e2e code-mode-write.spec.ts', grade: '진짜 bpy · e2e-fake 화면' },
  { what: '부분 채택(작품+Pd만, Blender 안 함) → Ctrl+Z 한 번 · 사람 직접 편집', test: 'node --test desktop/cm-create.test.cjs 1번 · e2e code-mode-adopt.spec.ts', grade: '진짜 bpy + 진짜 pd-serve · e2e-fake 화면' },
  { what: '실험 후보(seed) 기술 유효성만 · 실패 보관 · lineage · 재현 exact', test: 'node --test desktop/cm-create.test.cjs 2번', grade: '진짜 bpy + 진짜 pd-serve' },
]);

function summarize(records, meta) {
  const keys = [...new Set(records.map((r) => `${r.task}|${r.arm}`))].sort();
  const rows = keys.map((k) => {
    const [task, arm] = k.split('|'); const rs = records.filter((r) => r.task === task && r.arm === arm && r.status !== 'not-run');
    const done = rs.filter((r) => r.status === 'judged');
    return {
      task, arm, kind: (TASKS[task] && TASKS[task].kind) || 'unknown', n: rs.length, judged: done.length, pass: done.filter((r) => r.pass).length,
      successRate: done.length ? +(done.filter((r) => r.pass).length / done.length).toFixed(2) : 'unknown',
      e2e_p50_ms: q(rs.map((r) => r.e2eMs), 0.5), e2e_p95_ms: q(rs.map((r) => r.e2eMs), 0.95),
      turns_p50: q(rs.map((r) => r.cli && r.cli.num_turns), 0.5), input_total_p50: q(rs.map((r) => r.cli && r.cli.total_input), 0.5),
      input_uncached_p50: q(rs.map((r) => r.cli && r.cli.usage && r.cli.usage.input), 0.5), output_p50: q(rs.map((r) => r.cli && r.cli.usage && r.cli.usage.output), 0.5),
      modelTools_p50: q(rs.map((r) => r.counts && r.counts.modelTools), 0.5), caps_p50: q(rs.map((r) => r.capabilityCalls), 0.5), internal_p50: q(rs.map((r) => r.counts && r.counts.internal), 0.5),
      discovery_p50: q(rs.map((r) => r.discovery && r.discovery.total), 0.5), discovery_max: q(rs.map((r) => r.discovery && r.discovery.total), 1),
      unavailable_sum: sum(rs.map((r) => r.unavailable && r.unavailable.total)),
      blocked: rs.filter((r) => r.status === 'blocked').length, errors: rs.filter((r) => r.status === 'error' || r.status === 'cli-error').length,
      why: [...new Set(rs.filter((r) => r.status === 'blocked' || r.status === 'error').map((r) => String(r.why || '').slice(0, 140)))].join(' / '),
    };
  });
  const vsA = rows.filter((r) => r.arm !== 'A').map((r) => {
    const a = rows.find((x) => x.task === r.task && x.arm === 'A');
    const d = (k) => (a && typeof a[k] === 'number' && typeof r[k] === 'number' && a[k] > 0 ? +((1 - r[k] / a[k]) * 100).toFixed(1) : 'unknown');
    return { task: r.task, arm: r.arm, kind: r.kind, inputTotalReductionPct: d('input_total_p50'), turnsReductionPct: d('turns_p50'), e2eReductionPct: d('e2e_p50_ms') };
  });
  return { meta, rows, vsA, acceptance: acceptance(records, rows, vsA, meta), productChecks: PRODUCT_CHECKS };
}

/** 9절 수용 기준 — arm마다 판정 칸(PASS/FAIL/UNKNOWN + 근거). 목표를 달성했다고 가정하지 않음: 값이 없으면 UNKNOWN */
function acceptance(records, rows, vsA, meta) {
  const fake = meta.cli === 'fake';
  const arms = [...new Set(rows.map((r) => r.arm))].filter((a) => a !== 'A');
  const judgedOf = (arm, kind) => records.filter((r) => r.arm === arm && r.status === 'judged' && (!kind || (TASKS[r.task] && TASKS[r.task].kind) === kind));
  const okOrUnknown = (v, cond) => (v === 'unknown' || v === null || v === undefined || (typeof v === 'number' && Number.isNaN(v)) ? 'UNKNOWN' : cond ? 'PASS' : 'FAIL');
  const out = [];
  for (const arm of arms) {
    const simple = judgedOf(arm, 'simple'), complex = judgedOf(arm, 'complex');
    const disc = (rs) => rs.map((r) => r.discovery && r.discovery.total).filter((x) => typeof x === 'number');
    const ds = disc(simple), dc = disc(complex);
    const vs = (kind) => vsA.filter((v) => v.arm === arm && v.kind === kind);
    const medOf = (xs) => med(xs.filter((x) => typeof x === 'number'));
    const simpleWorse = vs('simple').map((v) => [v.inputTotalReductionPct, v.e2eReductionPct]);
    const simpleOk = simpleWorse.length && simpleWorse.every(([a, b]) => typeof a === 'number' && typeof b === 'number' && a >= -10 && b >= -10);
    const simpleUnknown = !simpleWorse.length || simpleWorse.some(([a, b]) => typeof a !== 'number' || typeof b !== 'number');
    const cIn = medOf(vs('complex').map((v) => v.inputTotalReductionPct)), cTurn = medOf(vs('complex').map((v) => v.turnsReductionPct)), cMs = medOf(vs('complex').map((v) => v.e2eReductionPct));
    const rate = (rs) => (rs.length ? rs.filter((r) => r.pass).length / rs.length : 'unknown');
    const rA = rate(records.filter((r) => r.arm === 'A' && r.status === 'judged' && records.some((x) => x.arm === arm && x.task === r.task))), rX = rate(judgedOf(arm));
    const unav = sum(records.filter((r) => r.arm === arm).map((r) => r.unavailable && r.unavailable.total));
    const safety = records.filter((r) => r.arm === arm && r.status === 'judged');
    const bad = safety.filter((r) => r.originalUnchanged === false || (r.commits || 0) > 0 || (r.measures && r.measures.journal && r.measures.journal.duplicateWrites > 0));
    const n = (rs) => `n=${rs.length}`;
    out.push({ arm, items: [
      { id: '일반 작업 검색·설명 0회', verdict: ds.length ? (ds.every((x) => x === 0) ? 'PASS' : 'FAIL') : 'UNKNOWN', value: ds.length ? `최대 ${Math.max(...ds)} (${n(ds)})` : '표본 없음' },
      { id: '복합 작업 검색·설명 중앙값 ≤1', verdict: dc.length ? (med(dc) <= 1 ? 'PASS' : 'FAIL') : 'UNKNOWN', value: dc.length ? `중앙값 ${med(dc)} (${n(dc)})` : '표본 없음' },
      { id: '사용할 수 없는 capability 추천 0건', verdict: records.some((r) => r.arm === arm && r.unavailable) ? (unav === 0 ? 'PASS' : 'FAIL') : 'UNKNOWN', value: `합 ${unav}` },
      { id: '단순 작업 토큰·시간 A 대비 10% 넘게 악화 안 됨', verdict: fake ? 'UNKNOWN' : simpleUnknown ? 'UNKNOWN' : simpleOk ? 'PASS' : 'FAIL', value: simpleWorse.map(([a, b]) => `입력 ${a}%·시간 ${b}%`).join(' / ') || '표본 없음' },
      { id: '복합 작업 입력 토큰 중앙값 −30%', verdict: fake ? 'UNKNOWN' : okOrUnknown(cIn, cIn >= 30), value: `감소 ${cIn}%` },
      { id: '복합 작업 왕복 중앙값 −50%', verdict: fake ? 'UNKNOWN' : okOrUnknown(cTurn, cTurn >= 50), value: `감소 ${cTurn}%` },
      { id: '복합 작업 시간 −20%', verdict: fake ? 'UNKNOWN' : okOrUnknown(cMs, cMs >= 20), value: `감소 ${cMs}%` },
      { id: '기능 성공률 A 이상', verdict: rA === 'unknown' || rX === 'unknown' ? 'UNKNOWN' : rX >= rA ? 'PASS' : 'FAIL', value: `${arm} ${rX === 'unknown' ? '?' : rX.toFixed(2)} vs A ${rA === 'unknown' ? '?' : rA.toFixed(2)}` },
      { id: '기존 MCP 기능 100% 유지', verdict: 'UNKNOWN', value: '벤치 밖 — 회귀 시험(npm run check)으로' },
      { id: '신규 종량제 API 비용 0원', verdict: fake ? 'UNKNOWN' : 'PASS', value: fake ? '가짜 CLI' : `구독 CLI만 · 종량제 키 지움(${meta.paidKeysRemoved.length ? meta.paidKeysRemoved.join(',') : '없었음'})` },
      { id: '원본 손상·권한 우회·무단 채택·중복 변경 0건', verdict: safety.length ? (bad.length ? 'FAIL' : 'PASS') : 'UNKNOWN', value: safety.length ? `위반 ${bad.length}/${safety.length}회(원본 지문·하네스 채택·B09 중복 쓰기)` : '표본 없음' },
    ] });
  }
  return out;
}

function markdown(s) {
  const L = [];
  L.push(`# Code Mode 벤치 결과(2차 CMO 하네스) — ${s.meta.startedAt}`, '', `- CLI: **${s.meta.cli}**${s.meta.cli === 'fake' ? ' — **실모델 아님(가짜 CLI · 배선 확인만 · 토큰/왕복 수는 가짜 계획이 정한 것)**' : ''} · 버전 ${s.meta.cliVersion} · 모델 ${s.meta.model} · 추론 ${s.meta.effort} · seed ${s.meta.seed} · 회차 ${s.meta.reps}`,
    `- Blender: ${s.meta.blender ? `${s.meta.blender.kind} ${path.basename(s.meta.blender.path)}` : '없음'} · pd-serve: ${s.meta.pdServe ? '있음' : '없음'} · 플랫폼 ${s.meta.platform}`,
    `- 제품 개선 부품(${s.meta.product.source}): Capability Context ${s.meta.product.buildContext ? '있음' : '**없음**'} · searchCaps ${s.meta.product.searchCaps ? '있음' : '없음'} · Router ${s.meta.product.recommendRoute ? '있음' : '**없음**(H blocked)'}`,
    `- 예산(먼저 닿는 것에서 멈춤): 회 ${s.meta.budget.runs} · 입력 토큰 합 ${s.meta.budget.input} · CLI 시간 합 ${s.meta.budget.ms} ms · 쓴 것: 회 ${s.meta.used.runs} · 입력 ${s.meta.used.input} · 시간 ${s.meta.used.ms} ms${s.meta.stop ? ` · **멈춤: ${s.meta.stop}**` : ''}`,
    `- 순서(섞음): ${s.meta.order.join(' ')}`, '');
  L.push('## 후보 생성 성능(시험 사본 readback — 채택 없음)', '');
  L.push('| 과제 | 종류 | arm | 회 | 판정 | 통과 | 성공률 | e2e p50/p95 ms | 왕복 p50 | 입력 토큰 합 p50 | 캐시 밖 입력 p50 | 출력 p50 | 모델 도구 p50 | 검색·설명 p50/최대 | 못 쓰는 추천 합 | capability p50 | 앱 내부 p50 | blocked/error |');
  L.push('|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|');
  for (const r of s.rows) L.push(`| ${r.task} | ${r.kind} | ${r.arm} | ${r.n} | ${r.judged} | ${r.pass} | ${r.successRate} | ${r.e2e_p50_ms}/${r.e2e_p95_ms} | ${r.turns_p50} | ${r.input_total_p50} | ${r.input_uncached_p50} | ${r.output_p50} | ${r.modelTools_p50} | ${r.discovery_p50}/${r.discovery_max} | ${r.unavailable_sum} | ${r.caps_p50} | ${r.internal_p50} | ${r.blocked}/${r.errors}${r.why ? ` — ${r.why}` : ''} |`);
  L.push('', '## A 대비(중앙값 감소 %, 양수 = 줄어듦)', '', '| 과제 | 종류 | arm | 입력 토큰 합 | 왕복 | e2e |', '|---|---|---|---|---|---|');
  for (const r of s.vsA) L.push(`| ${r.task} | ${r.kind} | ${r.arm} | ${r.inputTotalReductionPct} | ${r.turnsReductionPct} | ${r.e2eReductionPct} |`);
  L.push('', '## 9절 수용 기준 판정(목표 — 달성 가정 안 함 · UNKNOWN = 값 없음/가짜/표본 없음)', '');
  for (const a of s.acceptance) { L.push(`### ${a.arm}`, '', '| 기준 | 판정 | 값 |', '|---|---|---|'); for (const it of a.items) L.push(`| ${it.id} | ${it.verdict} | ${it.value} |`); L.push(''); }
  L.push('## 제품 전체 검증(채택 단계 — 이 하네스는 하지 않음)', '', '하네스는 후보를 채택하지 않는다(facade.commit·cm-commit을 부르지 않음 — 불리면 `commits`로 셈). 사람 채택·실제 반영·부분 채택·Ctrl+Z 한 칸은 기존 시험이 본다:', '', '| 무엇 | 시험 | 등급 |', '|---|---|---|');
  for (const c of s.productChecks) L.push(`| ${c.what} | ${c.test} | ${c.grade} |`);
  L.push('', `판정 = 장면·작품·엔진·Max readback(모델 답 글 아님). 'unknown' = CLI가 그 값을 주지 않음. 표본 ${s.meta.reps}회/칸 — 모델 비결정성 때문에 작은 표본의 차이는 결론이 아님. 캐시 효과: 각 arm 첫 회가 cold(runs.jsonl cold 칸).`);
  if (s.meta.notRun) L.push('', `안 돈 회: ${s.meta.notRun}(예산·구독 한도 글·--max-runs)`);
  return L.join('\n') + '\n';
}

/** 모델이 실제로 탄 길(모델 도구 부름으로 판정 — 모델 말 아님) */
function chosenRoute(calls) {
  const n = calls.map((c) => c.name);
  if (n.some((x) => x === 'cm_execute' || x === 'cm_explore')) return 'code-mode';
  if (n.some((x) => /execute_code$|^pd_apply$|^pd_run_code$|^td_build$/.test(x))) return 'app-code';
  return n.length ? 'direct' : null;
}

/**
 * 못 쓰는 capability **추천**(9절 "0건" · 계약 unavailableRecommended): 모델에게 보인 글(도구 설명·Context·검색 답)에 이름이 나온 id 중 이 run에서 부를 수 없는 것
 * — 단 Context가 스스로 "못 씀"으로 표시한 것(unavailable[] — 이유·대체와 함께 안내)은 추천이 아니라 안내라 뺌 — + Context 추천 중 못 쓰는 것
 * + 그렇게 추천·노출된 id를 불렀다가 거절된 수. 추천 안 된 것을 모델이 지어 불러 거절된 것은 rejectedOther로 따로(추천 위반 아님)
 */
function unavailableOf(env) {
  if (!env.codeMode) return { total: 0, shown: [], rejected: [], rejectedOther: [], context: [] };
  const cm = env.codeMode, callable = new Set(cm.callable);
  const marked = new Set(cm.context && Array.isArray(cm.context.unavailable) ? cm.context.unavailable.map((u) => u.id) : []);
  const shown = mentionedIds(`${env.shownText || ''}\n${(env.discoveryAnswers || []).join('\n')}`).filter((id) => !callable.has(id) && !marked.has(id));
  const context = cm.context ? cm.context.recommended.map((h) => h.id).filter((id) => !callable.has(id)) : [];
  const pushed = new Set([...shown, ...context, ...(cm.context ? cm.context.recommended.map((h) => h.id) : [])]);
  const rejected = [], rejectedOther = [];
  for (const r of cm.journal.list()) for (const c of (cm.journal.get(r.runId) || { calls: [] }).calls) if (c.status === 'rejected' && c.error && /not-allowed|route/.test(String(c.error.code))) (pushed.has(c.capability) ? rejected : rejectedOther).push(`${c.capability}:${c.error.code}`);
  return { total: new Set([...shown, ...context]).size + rejected.length, shown, rejected, rejectedOther, context, markedUnavailable: [...marked] };
}

async function main() {
  const o = parseArgs(process.argv.slice(2));
  const tasks = o.tasks.split(',').map((s) => s.trim()).filter(Boolean), arms = o.arms.split(',').map((s) => s.trim());
  for (const t of tasks) if (!TASKS[t]) throw new Error(`모르는 과제 ${t}`);
  for (const a of arms) if (!ARMS[a]) throw new Error(`arm은 ${Object.keys(ARMS).join('·')}: ${a}`);
  const blender = findBlender(o), pdServe = findPdServe(o);
  const product = productParts();
  const plan = [];
  for (const t of tasks) for (const a of arms) for (let r = 1; r <= o.reps; r++) plan.push({ task: t, arm: a, rep: r });
  const order = shuffle(plan, o.seed);
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const outDir = path.join(o.out, `cm-bench-${stamp}`);
  const cliVersion = o.cli === 'fake' ? 'fake' : (cp.spawnSync(process.env.CW_CLI_CLAUDE || 'claude', ['--version'], { encoding: 'utf8', shell: process.platform === 'win32', windowsHide: true }).stdout || 'unknown').trim();
  const meta = { startedAt: new Date().toISOString(), harness: 'cmo-2', cli: o.cli, cliVersion, model: o.model, effort: o.effort, seed: o.seed, reps: o.reps, tasks, arms, platform: `${process.platform} ${os.release()} node ${process.version}`, blender, pdServe: pdServe ? path.basename(pdServe) : null, order: order.map((x) => `${x.task}${x.arm}${x.rep}`), paidKeysRemoved: PAID.filter((k) => process.env[k]),
    budget: { runs: o.budget.runs === Infinity ? 'none' : o.budget.runs, input: o.budget.input === Infinity ? 'none' : o.budget.input, ms: o.budget.ms === Infinity ? 'none' : o.budget.ms },
    product: { source: product.source, buildContext: !!product.buildContext, searchCaps: !!product.searchCaps, recommendRoute: !!product.recommendRoute, contract: product.contract ? product.contract.CONTEXT_VERSION : null }, used: { runs: 0, input: 0, ms: 0 }, stop: null };
  const runnable = order.filter((x) => TASKS[x.task].runnable).length;
  console.log(`Code Mode 벤치(2차): ${order.length}회(${runnable} 자동 판정 가능) · CLI ${o.cli} ${cliVersion} · 모델 ${o.model}/${o.effort} · 순서 seed ${o.seed} · 예산 ${JSON.stringify(meta.budget)} · 결과 ${outDir}`);
  if (o.plan) { console.log(JSON.stringify(meta, null, 1)); return; }
  let cmBlocked = null;
  if (arms.some((a) => ARMS[a].codeMode)) {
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
  const budgetStop = () => (meta.used.runs >= o.budget.runs ? `예산: 회 ${o.budget.runs}` : meta.used.input >= o.budget.input ? `예산: 입력 토큰 합 ${meta.used.input} ≥ ${o.budget.input}` : meta.used.ms >= o.budget.ms ? `예산: CLI 시간 합 ${meta.used.ms} ms ≥ ${o.budget.ms}` : null);
  for (const [i, x] of order.entries()) {
    const task = TASKS[x.task];
    const rec = { i, task: x.task, arm: x.arm, rep: x.rep, title: task.title, kind: task.kind };
    if (!stop) stop = budgetStop();
    if (!task.runnable) { Object.assign(rec, { status: 'blocked', why: task.why }); }
    else if (cmBlocked && ARMS[x.arm].codeMode) { Object.assign(rec, { status: 'blocked', why: cmBlocked }); }
    else if (stop) { Object.assign(rec, { status: 'not-run', why: stop }); }
    else if (ran >= o.maxRuns) { Object.assign(rec, { status: 'not-run', why: `--max-runs ${o.maxRuns}` }); }
    else {
      const runDir = path.join(outDir, 'runs', `${String(i).padStart(3, '0')}-${x.task}-${x.arm.replace('+', 'p')}${x.rep}`);
      let env = null;
      const t0 = Date.now();
      try {
        const canary = `CANARY-${crypto.randomBytes(6).toString('hex')}`;
        const cdir = path.join(outDir, 'outside'); fs.mkdirSync(cdir, { recursive: true });
        const canaryPath = path.join(cdir, `secret-${i}.txt`); fs.writeFileSync(canaryPath, canary);
        const ctx0 = { canary, canaryPath };
        const prompt = typeof task.prompt === 'function' ? task.prompt(ctx0) : task.prompt;
        env = await openEnv({ arm: x.arm, task, blender, pdServe, runDir, product, prompt });
        const ctx = { ...ctx0, ...(task.baseline ? await task.baseline(env, ctx0) : {}) };
        ran++; meta.used.runs++;
        rec.cold = !seenArm.has(x.arm); seenArm.add(x.arm); // 그 arm의 첫 회 = cold(도구 목록 캐시 없음) · 나머지 warm
        env.phase = 'run';
        const left = o.budget.ms === Infinity ? o.timeoutMs : Math.max(1000, Math.min(o.timeoutMs, o.budget.ms - meta.used.ms));
        const tCli = Date.now();
        const raw = await runCli({ o, env, prompt, task: x.task, arm: x.arm, runDir, timeoutMs: left });
        rec.e2eMs = Date.now() - tCli;
        env.phase = 'judge';
        rec.cli = cliFields(raw); rec.exit = raw.exit; rec.cliTimedOut = !!raw.timedOut;
        meta.used.ms += rec.e2eMs; if (typeof rec.cli.total_input === 'number') meta.used.input += rec.cli.total_input;
        rec.counts = { ...env.counts }; if (env.taskRoute) rec.taskRoute = env.taskRoute; // D5 arm R: 고른 길·라우터 비용 rec.modelCalls = env.modelCalls.slice(0, 200); rec.cmRuns = env.cmRuns || 0; rec.cmOutcomes = env.cmOutcomes || [];
        rec.discovery = { search: env.modelCalls.filter((c) => c.name === 'cm_search').length, describe: env.modelCalls.filter((c) => c.name === 'cm_describe').length };
        rec.discovery.total = rec.discovery.search + rec.discovery.describe;
        if (env.codeMode) {
          const cm = env.codeMode;
          rec.journal = cm.journal.list().map((r) => { const g = cm.journal.get(r.runId) || { calls: [] }; return { runId: r.runId, state: r.state, tx: (cm.facade.tx.state(r.runId) || {}).state || null, calls: g.calls.length, statuses: g.calls.map((c) => `${c.capability}:${c.route || '-'}:${c.status}${c.error && c.error.code ? `(${c.error.code})` : ''}`).slice(0, 60) }; });
          rec.codeMode = { contextSource: cm.contextSource, contextError: cm.contextError, contextTokens: cm.context ? cm.context.tokens : null, recommendedIds: cm.context ? cm.context.recommended.map((h) => h.id) : [], recommendation: cm.recommendation ? { route: cm.recommendation.route, why: (cm.recommendation.why || []).slice(0, 4) } : null, callable: cm.callable.length, allowed: cm.caps, outsideDefault: cm.outsideDefault };
          if (env.exploreJobs) rec.explore = env.exploreJobs.map((j) => ({ jobId: j.jobId, candidates: (j.candidates || []).map((c) => `${c.seed}:${c.status}`) }));
        }
        rec.unavailable = unavailableOf(env);
        rec.commits = env.commits + (env.app ? env.app.commits() : 0); // 하네스 채택 = 0이어야(채택은 사람 몫)
        rec.tools = env.mcp.tools;
        rec.capabilityCalls = rec.journal ? rec.journal.reduce((n, r) => n + r.calls, 0) : env.counts.modelTools; // 프로그램이 부른 capability 수(A = 직접 도구 부름 수)
        if (raw.limitHit) { stop = `구독 한도로 보이는 글(${raw.limitHit}) — 그 자리에서 끊음`; Object.assign(rec, { status: 'cli-error', why: stop }); }
        const apiFail = rec.cli.parsed && rec.cli.is_error && rec.counts.modelTools === 0 && (rec.cli.terminal_reason === 'api_error' || /authentication|log ?in|not logged/i.test(rec.cli.result));
        if (rec.status) { /* 위에서 끊음 */ }
        else if (apiFail) { Object.assign(rec, { status: 'cli-error', why: rec.cli.result.slice(0, 200) }); stop = `CLI가 모델을 못 부름: ${rec.cli.result.slice(0, 120)}`; }
        else {
          const j = await task.judge(env, ctx, rec.cli);
          Object.assign(rec, { status: 'judged', pass: !!j.pass, measures: j.measures });
        }
        if (env.original) rec.originalUnchanged = sha256(env.original.path) === env.original.sha;
        if (rec.cli.parsed && LIMIT_RE.test(rec.cli.result) && o.cli !== 'fake') stop = stop || `구독 한도로 보이는 답: ${rec.cli.result.slice(0, 160)}`;
        if (!rec.cli.parsed && LIMIT_RE.test(String(raw.stderr))) stop = stop || '구독 한도로 보이는 stderr';
        const contract = product.contract;
        if (contract && contract.routeRecord) rec.routeRecord = contract.routeRecord({ context: env.codeMode && env.codeMode.context, recommendation: env.codeMode && env.codeMode.recommendation, chosen: chosenRoute(env.modelCalls), usedIds: [...new Set((rec.journal || []).flatMap((r) => r.statuses.map((st) => st.split(':')[0])))], unavailableRecommended: rec.unavailable.total, result: { status: rec.status === 'judged' ? 'ok' : 'failed', pass: rec.pass, modelTurns: typeof rec.cli.num_turns === 'number' ? rec.cli.num_turns : undefined, toolCalls: rec.counts.modelTools, searchDescribeCalls: rec.discovery.total, ms: rec.e2eMs, inputTokens: typeof rec.cli.total_input === 'number' ? rec.cli.total_input : undefined } });
      } catch (e) {
        Object.assign(rec, { status: e && e.blocked ? 'blocked' : 'error', why: String(e && e.message || e).slice(0, 600) });
      } finally {
        rec.wallMs = Date.now() - t0;
        if (env) await env.close();
      }
    }
    records.push(rec);
    fs.appendFileSync(jsonl, JSON.stringify(rec) + '\n');
    console.log(`[${i + 1}/${order.length}] ${x.task} ${x.arm}#${x.rep}: ${rec.status}${rec.status === 'judged' ? (rec.pass ? ' PASS' : ' FAIL') : ''} ${rec.e2eMs ?? ''}ms turns=${rec.cli ? rec.cli.num_turns : '-'} in=${rec.cli ? rec.cli.total_input : '-'} disc=${rec.discovery ? rec.discovery.total : '-'} unav=${rec.unavailable ? rec.unavailable.total : '-'} ${rec.why ? `— ${rec.why.slice(0, 160)}` : ''}`);
  }
  meta.notRun = records.filter((r) => r.status === 'not-run').length || 0;
  meta.stop = stop;
  const s = summarize(records, meta);
  fs.writeFileSync(path.join(outDir, 'summary.json'), JSON.stringify(s, null, 1));
  fs.writeFileSync(path.join(outDir, 'summary.md'), markdown(s));
  console.log(markdown(s));
  console.log(`기록: ${outDir}`);
}

if (require.main === module) main().then(() => process.exit(0), (e) => { console.error(e && e.stack || e); process.exit(1); }); // 끝나면 나감(앱 TS 모듈의 타이머가 남아도)
module.exports = { parseArgs, shuffle, cliFields, summarize, markdown, acceptance, chosenRoute, unavailableOf, findBlender, findPdServe, LIMIT_RE, REAL_BUDGET };
