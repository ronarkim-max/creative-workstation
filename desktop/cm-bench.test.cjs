// CODE-MODE-HYBRID-01 CM-07 — A/B/C 벤치 하네스(tools/cm-bench*.cjs)의 배선 시험. **실모델 아님**: 가짜 CLI(tools/cm-bench-fake-claude.cjs)가
// 진짜 MCP 프록시(ai-mcp-proxy.cjs)·진짜 다리·진짜 사이드카(bpy)·진짜 격리 worker·진짜 broker로 같은 과제를 세 arm에서 하고, 판정은 장면 readback.
// 등급: 진짜 bpy(있을 때만 — 없으면 건너뜀) · 가짜 모델. 원본 시험 장면 지문 그대로.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const cp = require('node:child_process');
const { shuffle, cliFields, summarize } = require('../tools/cm-bench.cjs');
const { pyRepr } = require('../tools/cm-bench-host.cjs');

const PY = process.env.CW_BPY_PYTHON || 'python3';
const HAS_BPY = cp.spawnSync(PY, ['-s', '-c', 'import bpy'], { timeout: 60000, stdio: 'ignore', env: { ...process.env, PYTHONNOUSERSITE: '1' } }).status === 0;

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
    { task: 'B01', arm: 'B', status: 'judged', pass: true, e2eMs: 8, cli: { num_turns: 2, total_input: 600, usage: { input: 1, output: 2 } }, counts: { modelTools: 1, internal: 5 }, capabilityCalls: 3 }], {});
  assert.deepEqual(s.vsA, [{ task: 'B01', arm: 'B', inputTotalReductionPct: 40, turnsReductionPct: 50, e2eReductionPct: 20 }]);
});

test('CM-07 벤치 배선(가짜 CLI · 진짜 bpy): B01·B09 세 arm — 도구 노출이 arm마다 다르고 판정·기록이 readback으로', { skip: !HAS_BPY && 'bpy(Blender 모듈)가 없음', timeout: 240000 }, () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'cm07-'));
  try {
    const r = cp.spawnSync(process.execPath, [path.join(__dirname, '..', 'tools', 'cm-bench.cjs'), '--cli', 'fake', '--tasks', 'B01,B09', '--arms', 'A,B,C', '--reps', '1', '--seed', '3', '--out', out], { encoding: 'utf8', timeout: 230000, env: { ...process.env, CW_BLENDER_SIDECAR: cp.spawnSync('which', [PY], { encoding: 'utf8' }).stdout.trim() || PY } });
    assert.equal(r.status, 0, r.stderr.slice(-800));
    const dir = path.join(out, fs.readdirSync(out).find((d) => d.startsWith('cm-bench-')));
    const recs = fs.readFileSync(path.join(dir, 'runs.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
    assert.equal(recs.length, 6);
    for (const x of recs) { assert.equal(x.status, 'judged', JSON.stringify(x).slice(0, 400)); assert.equal(x.pass, true, `${x.task}${x.arm} ${JSON.stringify(x.measures)}`); assert.equal(x.originalUnchanged, true); assert.equal(x.cli.fake, true); assert.equal(x.cli.usage, 'unknown'); }
    const tools = (t, a) => recs.find((x) => x.task === t && x.arm === a).tools;
    assert.deepEqual(tools('B01', 'A'), ['blender_get_scene_info', 'blender_get_object_info', 'blender_execute_code']);
    assert.deepEqual(tools('B01', 'B'), tools('B01', 'C'));
    assert.ok(tools('B01', 'B').includes('cm_execute') && !tools('B01', 'B').some((n) => n.startsWith('blender_')));
    const routes = (a) => recs.find((x) => x.task === 'B01' && x.arm === a).journal.flatMap((j) => j.statuses);
    assert.ok(routes('B').every((s) => s.includes(':mcp:')), `B = 같은 MCP 길: ${routes('B')}`);
    assert.ok(routes('C').some((s) => s.startsWith('blender.object.set_transform:native:')), `C = native: ${routes('C')}`);
    const b9 = (a) => recs.find((x) => x.task === 'B09' && x.arm === a);
    assert.ok(['A', 'B', 'C'].every((a) => b9(a).measures.injected === 1), '세 arm 모두 같은 자리에서 응답 유실 주입');
    assert.equal(b9('C').cmOutcomes[0].state, 'rolled-back', 'C: native 쓰기는 run 되돌림이 readback으로 확인');
    assert.equal(b9('B').cmOutcomes[0].state, 'rolled-back', 'B: MCP 길 쓰기도 run 기록(code_sha)에 들어가 되돌림이 readback으로 확인(CMO-5 — 예전 blocked 고침)');
    assert.ok(fs.readFileSync(path.join(dir, 'summary.md'), 'utf8').includes('실모델 아님'));
  } finally { fs.rmSync(out, { recursive: true, force: true }); }
});
