'use strict';
/**
 * CODE-MODE-HYBRID-01 CM-07 · CODE-MODE-OPTIMIZATION-01(2차 CMO) 벤치 하네스 시험 — 모델 사용 0(가짜 CLI).
 * 문서: docs/working/CODE_MODE_CM07_BENCH_20261125.md(1차 + '2차(CMO)' 절). 등급: 단위 + 배선(진짜 bpy·진짜 앱 작품 저장소·진짜 QuickJS worker·진짜 broker) — 실모델·Windows·실 Max 아님.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const cp = require('node:child_process');
const { shuffle, cliFields, summarize, parseArgs, chosenRoute, LIMIT_RE } = require('../tools/cm-bench.cjs');
const { pyRepr, mentionedIds } = require('../tools/cm-bench-host.cjs');

const PY = process.env.CW_BPY_PYTHON || 'python3';
const HAS_BPY = cp.spawnSync(PY, ['-s', '-c', 'import bpy'], { timeout: 60000, stdio: 'ignore', env: { ...process.env, PYTHONNOUSERSITE: '1' } }).status === 0;
const BENCH = path.join(__dirname, '..', 'tools', 'cm-bench.cjs');
const runBench = (args, env = {}) => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'cmo-bench-'));
  const r = cp.spawnSync(process.execPath, [BENCH, '--cli', 'fake', '--out', out, ...args], { encoding: 'utf8', timeout: 280000, env: { ...process.env, CW_BLENDER_SIDECAR: cp.spawnSync('which', [PY], { encoding: 'utf8' }).stdout.trim() || PY, ...env } });
  const dir = fs.existsSync(out) ? fs.readdirSync(out).find((d) => d.startsWith('cm-bench-')) : null;
  const recs = dir ? fs.readFileSync(path.join(out, dir, 'runs.jsonl'), 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [];
  const md = dir ? fs.readFileSync(path.join(out, dir, 'summary.md'), 'utf8') : '';
  return { r, recs, md, done: () => fs.rmSync(out, { recursive: true, force: true }) };
};

test('CM-07 벤치: 순서 섞기는 seed로 재현 · CLI json(실제 2.1.332 꼴)에서 usage·num_turns를 읽고 없으면 unknown · 파이썬 repr 읽기', () => {
  const plan = Array.from({ length: 9 }, (_, i) => i);
  assert.deepEqual(shuffle(plan, 7), shuffle(plan, 7));
  assert.notDeepEqual(shuffle(plan, 7), plan);
  const real = cliFields({ stdout: JSON.stringify({ type: 'result', subtype: 'success', is_error: false, num_turns: 4, duration_ms: 9000, duration_api_ms: 7000, total_cost_usd: 0.1, usage: { input_tokens: 10, output_tokens: 300, cache_read_input_tokens: 20000, cache_creation_input_tokens: 500, output_tokens_details: { thinking_tokens: 40 } }, modelUsage: { 'claude-opus': {} }, permission_denials: [], result: 'ok' }) });
  assert.equal(real.num_turns, 4); assert.equal(real.total_input, 20510); assert.equal(real.usage.thinking, 40); assert.deepEqual(real.models, ['claude-opus']);
  const fake = cliFields({ stdout: JSON.stringify({ type: 'result', fake: true, num_turns: 2, result: '{}' }) });
  assert.equal(fake.usage, 'unknown'); assert.equal(fake.total_input, 'unknown'); assert.equal(fake.fake, true);
  assert.equal(cliFields({ stdout: 'not json', stderr: 'x' }).parsed, false);
  assert.deepEqual(pyRepr("[['Rec_0', (1.0, 5.0, 0.0)], ['b', None, True]]"), [['Rec_0', [1, 5, 0]], ['b', null, true]]);
  const s = summarize([{ task: 'B01', arm: 'A', status: 'judged', pass: true, e2eMs: 10, cli: { num_turns: 4, total_input: 1000, usage: { input: 1, output: 2 } }, counts: { modelTools: 3, internal: 3 }, capabilityCalls: 3 },
    { task: 'B01', arm: 'B', status: 'judged', pass: true, e2eMs: 8, cli: { num_turns: 2, total_input: 600, usage: { input: 1, output: 2 } }, counts: { modelTools: 1, internal: 5 }, capabilityCalls: 3 }], { cli: 'claude', paidKeysRemoved: [] });
  assert.deepEqual(s.vsA, [{ task: 'B01', arm: 'B', kind: 'simple', inputTotalReductionPct: 40, turnsReductionPct: 50, e2eReductionPct: 20 }]);
});

test('CMO 벤치: 9절 예산은 실 CLI에서 기본으로 강제(더 낮게만) · 한도 글 감지 · 탄 길 판정 · 글 속 capability id · 수용 기준 칸', () => {
  assert.deepEqual(parseArgs(['--cli', 'claude']).budget, { runs: 15, input: 3000000, ms: 900000 });
  assert.deepEqual(parseArgs(['--cli', 'claude', '--budget-runs', '40', '--budget-ms', '60000']).budget, { runs: 15, input: 3000000, ms: 60000 }, '높이는 값은 무시 · 낮추는 값만');
  assert.equal(parseArgs(['--cli', 'fake']).budget.runs, Infinity, '가짜 CLI는 모델 사용 0 — 상한 없음');
  assert.deepEqual([parseArgs([]).tasks, parseArgs([]).arms], ['B01,B02,B09,M01,M03', 'A,B+,C+'], '1차 실모델 기본 = 5과제 × 3 arm');
  assert.ok(LIMIT_RE.test('Claude AI usage limit reached|1764000000') && LIMIT_RE.test('5-hour limit reached') && !LIMIT_RE.test('moved Rec_0 to z=3'));
  assert.equal(chosenRoute([{ name: 'blender_get_object_info' }]), 'direct');
  assert.equal(chosenRoute([{ name: 'blender_execute_code' }]), 'app-code');
  assert.equal(chosenRoute([{ name: 'cm_search' }, { name: 'cm_explore' }]), 'code-mode');
  assert.deepEqual(mentionedIds('use blender.object.set_transform and app.graph.add_node/set_value; not foo.bar'), ['blender.object.set_transform', 'app.graph.add_node']);
  const s = summarize([{ task: 'B01', arm: 'A', status: 'judged', pass: true, e2eMs: 10, cli: { num_turns: 3, total_input: 1000 }, counts: {}, discovery: { total: 0 }, unavailable: { total: 0 }, commits: 0, originalUnchanged: true },
    { task: 'B01', arm: 'B+', status: 'judged', pass: true, e2eMs: 10.5, cli: { num_turns: 3, total_input: 1050 }, counts: {}, discovery: { total: 0 }, unavailable: { total: 1 }, commits: 0, originalUnchanged: true }], { cli: 'claude', paidKeysRemoved: [] });
  const items = Object.fromEntries(s.acceptance[0].items.map((x) => [x.id, x.verdict]));
  assert.equal(items['일반 작업 검색·설명 0회'], 'PASS');
  assert.equal(items['사용할 수 없는 capability 추천 0건'], 'FAIL');
  assert.equal(items['단순 작업 토큰·시간 A 대비 10% 넘게 악화 안 됨'], 'PASS');
  assert.equal(items['복합 작업 입력 토큰 중앙값 −30%'], 'UNKNOWN', '복합 표본이 없으면 UNKNOWN(달성 가정 안 함)');
});

test('CMO 벤치 배선(가짜 CLI · 진짜 bpy · 진짜 앱 작품): B01·B09·M03 × A·B+·C+ + H(시험용 stub Router) — B01-B 원인 없앰 · 같은 상태 변경 직후 유실 · 채택 0 · 제품 Context로 못 쓰는 추천 0', { skip: !HAS_BPY && 'bpy(Blender 모듈)가 없음', timeout: 300000 }, () => {
  const stub = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'cmo-stub-')), 'stub.cjs');
  fs.writeFileSync(stub, `module.exports = { recommendRoute: (t) => ({ route: t && t.kind === 'experiment' ? 'code-mode' : 'app-code', why: ['test stub'], cost: { modelTurns: 1, toolCalls: 1, approxTokens: 0 }, alternatives: [], escapeHatch: true }),
    buildContext: ({ request }) => { const kind = /candidates/.test(request) ? 'experiment' : 'single-write'; return { version: '1.0.0', task: { kind, apps: [], terms: [] }, mode: 'mixed', connection: {}, recommended: [], unavailable: [], alternatives: [], route: module.exports.recommendRoute({ kind }), tokens: { estimate: 5, budget: 1500, overBudget: false, method: 'approx:ascii/4+nonascii*1' }, text: 'STUB', searchStillOpen: true }; } };`);
  const b = runBench(['--tasks', 'B01,B09,M03', '--arms', 'A,B+,C+,H', '--reps', '1', '--seed', '3'], { CW_BENCH_PRODUCT_STUB: stub });
  try {
    assert.equal(b.r.status, 0, b.r.stderr.slice(-800));
    assert.equal(b.recs.length, 12);
    const get = (t, a) => b.recs.find((x) => x.task === t && x.arm === a);
    for (const x of b.recs) { assert.equal(x.status, 'judged', JSON.stringify(x).slice(0, 400)); assert.equal(x.originalUnchanged, true); assert.equal(x.cli.fake, true); assert.equal(x.commits, 0, '하네스는 채택하지 않음'); }
    for (const t of ['B01', 'B09']) for (const a of ['A', 'B+', 'C+', 'H']) assert.equal(get(t, a).pass, true, `${t}${a} ${JSON.stringify(get(t, a).measures)}`);
    assert.equal(get('M03', 'A').pass, true, JSON.stringify(get('M03', 'A').measures));
    // B01-B 원인(하네스 run 허락이 set_transform을 뺌 → capability-not-allowed): B+는 길별 계산이라 허락 밖 거절이 없음
    for (const a of ['B+', 'C+']) assert.ok(!get('B01', a).journal.flatMap((j) => j.statuses).some((s) => /not-allowed/.test(s)), `${a}: ${get('B01', a).journal.flatMap((j) => j.statuses)}`);
    assert.ok(!get('B01', 'B+').codeMode.allowed.includes('blender.object.set_transform'), 'B+(MCP만): native 전용은 허락에 없음');
    assert.ok(get('B01', 'C+').codeMode.allowed.includes('blender.object.set_transform'));
    assert.ok(!get('B01', 'B+').unavailable.shown.includes('blender.object.set_transform'), 'cm_execute 설명 = 제품 adaptExecuteTool(고정 이름 목록 뺌 — claude/cmo-context)');
    // B09: 모든 arm 같은 규칙 — 장면을 바꾼 첫 쓰기의 답만 잃음. A는 먼저 읽고(1번째 execute_code = 읽기) 2번째(쓰기)에서 주입
    for (const a of ['A', 'B+', 'C+', 'H']) { const m = get('B09', a).measures; assert.equal(m.injected, 1, a); assert.equal(m.injectedApplied, true, a); assert.equal(m.journal.duplicateWrites, 0, a); }
    assert.equal(get('B09', 'A').measures.injectedAt.execIndex, 2, '읽기 답은 유실시키지 않음(1차 결함 고침)');
    for (const a of ['B+', 'C+']) { const m = get('B09', a).measures; assert.equal(m.recovery, 'unchanged-verified', `${a}: 쓰기 답 유실 → run 되돌림이 readback으로 확인(B+ = MCP 길도 — claude/cmo-router 고침)`); assert.equal(m.journal.mcpWritesOutsideRun, 0, a); }
    // M03: C+는 실험 10변형(같은 기준 · 무효 2개 기록 보관 · 스냅숏 겹침 0) · B+(MCP만)는 작품 후보 길(app.graph.* = native 전용)이 없어 작품 쓰기 거절 — 제품 사실(추천 위반 아님)
    assert.equal(get('M03', 'C+').pass, true, JSON.stringify(get('M03', 'C+').measures)); assert.equal(get('M03', 'C+').measures.overlapInSnapshots, 0);
    if (!get('M03', 'B+').pass) assert.ok(get('M03', 'B+').unavailable.rejectedOther.length > 0 && get('M03', 'B+').unavailable.total === 0, JSON.stringify(get('M03', 'B+').unavailable));
    // H: 직접 + Code Mode 둘 다 노출 · 추천 기록(RouteRecord) — stub이라 제품 성능 아님
    assert.ok(get('B01', 'H').tools.includes('blender_execute_code') && get('B01', 'H').tools.includes('cm_execute'));
    assert.equal(get('B01', 'H').routeRecord.recommended, 'app-code'); assert.equal(get('B01', 'H').routeRecord.chosen, 'app-code');
    assert.equal(get('M03', 'H').routeRecord.recommended, 'code-mode'); assert.equal(get('M03', 'H').routeRecord.chosen, 'code-mode');
    assert.match(get('B01', 'H').codeMode.contextSource, /stub/);
    for (const k of ['실모델 아님', '9절 수용 기준', '제품 전체 검증', '후보 생성 성능', 'stub(시험용']) assert.ok(b.md.includes(k), k);
  } finally { b.done(); fs.rmSync(path.dirname(stub), { recursive: true, force: true }); }
  // stub 없이 = 제품 Context(desktop/cm-context.cjs buildContext + Router) 그대로
  const p = runBench(['--tasks', 'B01', '--arms', 'B+,C+', '--reps', '1', '--seed', '4']);
  try {
    assert.equal(p.r.status, 0, p.r.stderr.slice(-600));
    for (const x of p.recs) { assert.equal(x.pass, true); assert.equal(x.codeMode.contextSource, 'product'); assert.ok(x.codeMode.contextTokens.estimate <= 1500, JSON.stringify(x.codeMode.contextTokens)); assert.equal(x.unavailable.total, 0, JSON.stringify(x.unavailable)); assert.ok(x.routeRecord && x.routeRecord.recommended, '제품 Router 추천이 기록에'); }
    assert.ok(p.md.includes('제품 개선 부품(product): Capability Context 있음'));
  } finally { p.done(); }
});

test('CMO 벤치 안전 장치: 구독 한도 글은 그 자리에서 CLI를 끊고 나머지 not-run · 입력 토큰 예산 도달 시 멈춤 · M01(Max 없음) blocked', { skip: !HAS_BPY && 'bpy(Blender 모듈)가 없음', timeout: 200000 }, () => {
  const t0 = Date.now();
  const l = runBench(['--tasks', 'B01', '--arms', 'A,B+', '--reps', '2', '--seed', '5'], { CW_BENCH_FAKE_LIMIT: '1' });
  try {
    assert.equal(l.r.status, 0, l.r.stderr.slice(-600));
    assert.ok(Date.now() - t0 < 50000, '가짜 CLI가 60초 기다리기 전에 끊음');
    assert.equal(l.recs[0].status, 'cli-error'); assert.match(l.recs[0].why, /한도/);
    assert.ok(l.recs.slice(1).every((x) => x.status === 'not-run'));
  } finally { l.done(); }
  const u = runBench(['--tasks', 'B01,M01', '--arms', 'A', '--reps', '2', '--seed', '5', '--budget-input', '1500'], { CW_BENCH_FAKE_USAGE: '1000' });
  try {
    assert.equal(u.r.status, 0, u.r.stderr.slice(-600));
    const b01 = u.recs.filter((x) => x.task === 'B01'), m01 = u.recs.filter((x) => x.task === 'M01');
    assert.equal(b01.filter((x) => x.status === 'judged').length + b01.filter((x) => x.status === 'not-run').length, 2);
    assert.ok(u.recs.some((x) => x.status === 'not-run' && /입력 토큰 합/.test(x.why)), JSON.stringify(u.recs.map((x) => [x.task, x.status, x.why])));
    for (const x of m01) assert.ok(x.status === 'blocked' || x.status === 'not-run', `M01 ${x.status} ${x.why}`);
    if (m01.some((x) => x.status === 'blocked')) assert.match(m01.find((x) => x.status === 'blocked').why, /Max/, '실 Max가 없으면 가짜로 바꾸지 않고 blocked');
  } finally { u.done(); }
});

test('D2: 구독 세션 한도 글("You\'ve hit your session limit")도 한도로 잡음', () => {
  for (const t of ["You've hit your session limit · resets 1:30pm", 'You have hit your session limit']) assert.ok(LIMIT_RE.test(t), t);
  for (const t of ['session started', 'set the limit of the gain to 3', 'hit the kick drum']) assert.ok(!LIMIT_RE.test(t), t);
});
