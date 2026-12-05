// SPEED-PAR-01: 프로그램별 Claude 부름이 정말 동시에 돌고(벽시계 < 합), 각자 자기 MCP 다리·임시 폴더 · '멈추기'는 모두 끊음 · 틀린 값 거절. 등급: 가짜 CLI(실제 자식 프로세스).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { createParts, partSystem } = require('./ai-parallel.cjs');
const { createCliRun } = require('./cli-run.cjs');
const aiMcpCli = require('./ai-mcp-cli.cjs');
const { extractJson, subscriptionOnlyEnv, STOPPED_TEXT } = require('./connections.cjs');

const fake = fs.mkdtempSync(path.join(os.tmpdir(), 'cw-fakepar-'));
// 가짜 claude: 프롬프트·인자·작업 폴더를 자기 이름의 파일에 남기고 SLEEP ms 뒤 JSON
fs.writeFileSync(path.join(fake, 'claude'), `#!/usr/bin/env node
let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{const a=process.argv.slice(2);const app=(/You build ONLY in ([A-Za-z ]+?),/.exec(s)||[])[1]||'?';
require('fs').writeFileSync(${JSON.stringify(fake)}+'/log-'+app.replace(/ /g,'_')+'.json',JSON.stringify({args:a,cwd:process.cwd(),prompt:s.slice(0,20000)}));
setTimeout(()=>process.stdout.write(JSON.stringify({needed:true,summary:app+' 지음',built:['CW_'+app]})),Number(process.env.FAKE_SLEEP||600))});`, { mode: 0o755 });
const bin = () => { if (process.platform !== 'win32') return path.join(fake, 'claude'); const cmd = path.join(fake, 'claude.cmd'); fs.writeFileSync(cmd, `@"${process.execPath}" "%~dp0claude" %*\r\n`); return cmd; };

function make(prepared) {
  return createParts({
    runner: (stops) => createCliRun({ PROC: process, CLI_MODELS: { 'cli:claude': { bin: bin(), label: 'Claude' } }, maxBytes: 1 << 20, extractJson, subscriptionOnlyEnv, STOPPED_TEXT, stops, aiMcpCli, CLI_TIMEOUT_MS: 60000 }),
    prepare: async ({ app }) => { const p = { app, finished: 0 }; prepared.push(p); return { used: true, config: path.join(fake, `mcp-${app}.json`), allowed: [`mcp__cw__${app}_x`], note: `NOTE-${app}`, finish: async () => { p.finished++; return { writes: { [app]: 2 } }; } }; },
  });
}

test('세 프로그램을 동시에: 벽시계가 하나씩 합보다 확실히 짧음 · 프로그램마다 자기 다리(설정·허락 도구)·자기 임시 폴더 · medium 생각 · 프로그램 지시', async () => {
  process.env.FAKE_SLEEP = '900';
  const prepared = [], parts = make(prepared), t0 = Date.now()
  const rs = await Promise.all(['blender', 'td', 'pd'].map((app) => parts.ask({ app, request: '파란 유리 공', deepMs: 300000 })));
  const wall = Date.now() - t0;
  assert.ok(wall < 900 * 3 - 300, `동시가 아님: ${wall}ms`);
  assert.deepEqual(rs.map((r) => r.status), ['done', 'done', 'done']);
  assert.deepEqual(JSON.parse(rs[0].content), { needed: true, summary: 'Blender 지음', built: ['CW_Blender'] });
  assert.deepEqual(rs.map((r) => r.writes), [{ blender: 2 }, { td: 2 }, { pd: 2 }]);
  assert.deepEqual(prepared.map((p) => [p.app, p.finished]), [['blender', 1], ['td', 1], ['pd', 1]]);
  const logs = ['Blender', 'TouchDesigner', 'Pure_Data'].map((n) => JSON.parse(fs.readFileSync(path.join(fake, `log-${n}.json`), 'utf8')));
  assert.equal(new Set(logs.map((l) => l.cwd)).size, 3); // 부름마다 빈 임시 폴더 하나
  for (const [i, app] of ['blender', 'td', 'pd'].entries()) {
    const a = logs[i].args;
    assert.equal(a[a.indexOf('--mcp-config') + 1], path.join(fake, `mcp-${app}.json`));
    assert.equal(a[a.indexOf('--allowedTools') + 1], `mcp__cw__${app}_x`);
    assert.equal(a[a.indexOf('--effort') + 1], 'medium');
    assert.ok(a[a.indexOf('--disallowedTools') + 1].split(',').includes('Task'));
    assert.match(logs[i].prompt, new RegExp(`NOTE-${app}`)); assert.match(logs[i].prompt, /Time: you have 5 minutes/);
  }
  assert.doesNotMatch(logs[0].prompt, /DEEP BUILD|QUICK BUILD/); // 첫 짓기 전체 지시(앱 노드 등)는 이 부름에 없음
});

test("'멈추기' = 도는 프로그램 부름을 모두 끊음 · 다리는 닫힘", async () => {
  process.env.FAKE_SLEEP = '20000';
  const prepared = [], parts = make(prepared)
  const ps = ['blender', 'max'].map((app) => parts.ask({ app, request: 'x', deepMs: 300000 }));
  await new Promise((r) => setTimeout(r, 400));
  assert.equal(parts.running(), 2);
  assert.equal(parts.stopAll(), 2);
  const rs = await Promise.all(ps);
  assert.deepEqual(rs.map((r) => [r.status, r.why]), [['error', STOPPED_TEXT], ['error', STOPPED_TEXT]]);
  assert.deepEqual(prepared.map((p) => p.finished), [1, 1]);
  assert.equal(parts.running(), 0);
});

test('틀린 값 거절 · 다리를 못 붙이면 부르지 않고 이유', async () => {
  const parts = make([]);
  await assert.rejects(parts.ask({ app: 'ableton', request: 'x', deepMs: 300000 }), /app must be/);
  await assert.rejects(parts.ask({ app: 'td', request: '', deepMs: 300000 }), /request/);
  await assert.rejects(parts.ask({ app: 'td', request: 'x', deepMs: 10 }), /deepMs/);
  await assert.rejects(parts.ask({ app: 'td', request: 'x', deepMs: 300000, steps: [] }), /모르는 칸/);
  const off = createParts({ runner: () => async () => { throw new Error('부르면 안 됨'); }, prepare: async () => ({ used: false, why: 'TouchDesigner 다리 안 붙음' }) });
  assert.deepEqual(await off.ask({ app: 'td', request: 'x', deepMs: 300000 }), { status: 'off', app: 'td', why: 'TouchDesigner 다리 안 붙음' });
  assert.match(partSystem('pd'), /\[r cw_area\]/); assert.match(partSystem('td'), /needed:false/);
  // PAR-LINK-01: 모두 같은 속도(2초에 한 바퀴) · 실제로 움직여야 함 · 한국어로 답
  for (const a of ['blender', 'td', 'pd', 'max']) { assert.match(partSystem(a), /COMMON PULSE .* ONE cycle every 2 seconds/); assert.match(partSystem(a), /MUST really change over time/); assert.match(partSystem(a), /in Korean/); }
  assert.match(partSystem('td'), /absTime\.seconds \* 0\.5/);
});

// PC-PART-01: 앱별 부름이 시간 안에 끝 답을 못 줘도(시간 초과·멈춤) 그동안 MCP로 고친 수가 답에 실려 화면이 '일부 지음'으로 보일 수 있음
test('PC-PART-01 시간 초과·멈춤이어도 그 부름의 MCP 쓰기 수를 돌려줌 · 다리는 닫힘', async () => {
  const T = 'Claude (구독 · Claude Code CLI)가 137.548초 안에 답하지 않았어요';
  const closed = [];
  const parts = createParts({
    runner: () => async () => { throw new Error(T); },
    prepare: async ({ app }) => ({ used: true, config: 'c', allowed: [], note: '', finish: async () => { closed.push(app); return { writes: { [app]: 2 } }; } }),
  });
  assert.deepEqual(await parts.ask({ app: 'blender', request: 'x', deepMs: 300000 }), { status: 'error', app: 'blender', why: T, writes: { blender: 2 } });
  assert.deepEqual(closed, ['blender']);
  // 진짜 CLI를 멈춘 경우에도 쓰기 수가 실림(위 '멈추기' 시험의 가짜 다리는 앱마다 2번)
  process.env.FAKE_SLEEP = '20000';
  const prepared = [], real = make(prepared);
  const p = real.ask({ app: 'td', request: 'x', deepMs: 300000 });
  await new Promise((r) => setTimeout(r, 400));
  real.stopAll();
  assert.deepEqual(await p, { status: 'error', app: 'td', why: STOPPED_TEXT, writes: { td: 2 } });
});

// PK-18: 짓는 도중 실행기가 멈춰 사라진 쓰기(lost)도 답에 실림 — 끝 답을 받았어도(화면이 '지었음'으로 보지 않게)
test('PK-18 앱별 부름 답에 사라진 쓰기(lost)를 실음 · 없으면 칸 없음', async () => {
  const parts = createParts({
    runner: () => async () => ({ message: { content: '{"needed":true,"summary":"탑","built":["탑"]}' } }),
    prepare: async () => ({ used: true, config: 'c', allowed: [], note: '', finish: async () => ({ writes: { blender: 0 }, lost: { blender: 1 } }) }),
  });
  assert.deepEqual(await parts.ask({ app: 'blender', request: 'x', deepMs: 300000 }), { status: 'done', app: 'blender', content: '{"needed":true,"summary":"탑","built":["탑"]}', writes: { blender: 0 }, lost: { blender: 1 } });
});

// DESIGN-VERIFY-01(사용자 12-04 19:34 "AI가 … 설계한 대로 구현이 안 되는 게 제일 중요"): TD 답을 믿지 않고 앱이 보이는 그림을 잼 → 안 맞으면 같은 부름을 한 번 이어서 고침 → 다시 잼
const TD_ANS = (checks) => JSON.stringify({ needed: true, summary: '원', built: ['원'], ...(checks ? { checks } : {}) });
const CK = [{ part: '저음이 커지면 붉게', signal: 'band_low', measure: 'red', expect: 'up' }];
function vparts({ answers, measures, clock }) {
  const asked = [], measured = [];
  const parts = createParts({
    runner: () => async (_m, body) => { asked.push(body.messages.map((m) => m.content).join('\n---\n')); return { message: { content: answers[Math.min(asked.length - 1, answers.length - 1)] } }; },
    prepare: async () => ({ used: true, config: 'c', allowed: [], note: '', finish: async () => ({ writes: { td: 3 } }) }),
    measure: async (c) => { measured.push(c); return measures[Math.min(measured.length - 1, measures.length - 1)]; },
    ...(clock ? { now: clock } : {}),
  });
  return { parts, asked, measured };
}
const FAIL = { ok: true, results: [{ part: '저음이 커지면 붉게', ok: false, text: 'band_low 0→1: 보이는 화면 붉은 정도 0→0 (올라야 하는데 그대로)' }] };
const PASS = { ok: true, results: [{ part: '저음이 커지면 붉게', ok: true, text: 'band_low 0→1: 보이는 화면 붉은 정도 0→0.12' }] };

test('DESIGN-VERIFY-01 TD: 잰 결과가 안 맞으면 같은 부름에 측정 숫자를 주고 한 번 고침 → 다시 재서 통과', async () => {
  const { parts, asked, measured } = vparts({ answers: [TD_ANS(CK), TD_ANS(CK)], measures: [FAIL, PASS] });
  const r = await parts.ask({ app: 'td', request: '저음이면 붉게', deepMs: 300000 });
  assert.equal(asked.length, 2); assert.equal(measured.length, 2);
  assert.match(asked[1], /FAIL 저음이 커지면 붉게: band_low 0→1: 보이는 화면 붉은 정도 0→0/);
  assert.deepEqual(r.verify, { ok: true, kind: 'measured', results: PASS.results, repaired: true });
});
test('DESIGN-VERIFY-01 TD: 고쳐도 안 맞으면 verify.ok=false(화면이 "설계대로 안 됨") · 고침은 한 번만', async () => {
  const { parts, asked } = vparts({ answers: [TD_ANS(CK)], measures: [FAIL] });
  const r = await parts.ask({ app: 'td', request: 'x', deepMs: 300000 });
  assert.equal(asked.length, 2); assert.equal(r.verify.ok, false); assert.equal(r.verify.repaired, true);
});
test('DESIGN-VERIFY-01 TD: 잴 약속(checks)이 없으면 그 자체로 안 맞음 · 시간이 모자라면 고쳐 묻지 않음', async () => {
  let n = 0; const clock = () => (n++ ? 50000 : 0); // 시작 0 → 답 뒤 50초(남은 50초 < 고쳐 묻기 최소 90초)
  const { parts, asked, measured } = vparts({ answers: [TD_ANS(null)], measures: [PASS], clock });
  const r = await parts.ask({ app: 'td', request: 'x', deepMs: 100000 });
  assert.equal(measured.length, 0); assert.equal(asked.length, 1);
  assert.equal(r.verify.ok, false); assert.match(r.verify.why, /checks/);
});
test('DESIGN-VERIFY-01: needed:false·TD 밖 프로그램은 재지 않음(verify 칸 없음) · TD 지시에 보이는 그림·td_measure', async () => {
  const { parts, measured } = vparts({ answers: ['{"needed":false,"summary":"","built":[]}'], measures: [PASS] });
  assert.equal((await parts.ask({ app: 'td', request: 'x', deepMs: 300000 })).verify, undefined);
  assert.equal((await parts.ask({ app: 'max', request: 'x', deepMs: 300000 })).verify, undefined, 'maxCheck가 없으면 안 잼');
  assert.equal(measured.length, 0);
  assert.match(partSystem('td'), /ONLY \/cw_probe\/out_picture[\s\S]*td_measure/);
  assert.doesNotMatch(partSystem('max'), /td_measure/);
});

test('DESIGN-VERIFY-01 검토: 재기 쪽 문제(TD 끊김·신호 없음)는 고쳐 묻지 않음 · 고쳐 묻는 중 사람이 멈추면 "멈춤"', async () => {
  const { parts, asked } = vparts({ answers: [TD_ANS(CK)], measures: [{ ok: false, why: 'TD의 /cw_probe에 band_low 신호가 없어요', results: [] }] });
  const r = await parts.ask({ app: 'td', request: 'x', deepMs: 300000 });
  assert.equal(asked.length, 1); assert.equal(r.verify.ok, false); assert.match(r.verify.why, /신호가 없어요/);
  let n = 0;
  const p2 = createParts({
    runner: () => async () => { if (n++) throw new Error(STOPPED_TEXT); return { message: { content: TD_ANS(CK) } }; },
    prepare: async () => ({ used: true, config: 'c', allowed: [], note: '', finish: async () => ({ writes: { td: 1 } }) }),
    measure: async () => FAIL, stoppedText: STOPPED_TEXT,
  });
  const s = await p2.ask({ app: 'td', request: 'x', deepMs: 300000 });
  assert.equal(s.status, 'error'); assert.equal(s.why, STOPPED_TEXT);
});

test('DESIGN-VERIFY-02 Max: 구조 약속(path)을 앱이 패치로 확인 · 안 이어졌으면 한 번 고쳐 묻기 · kind=structure', async () => {
  const asked = [];
  let n = 0;
  const parts = createParts({
    runner: () => async (_m, body) => { asked.push(body.messages.map((m) => m.content).join('\n')); return { message: { content: JSON.stringify({ needed: true, summary: 's', built: ['b'], checks: [{ part: '사인파', path: ['cwai_udp', 'cwai_dac'] }] }) } }; },
    prepare: async () => ({ used: true, config: 'c', allowed: [], note: '', finish: async () => ({ writes: { max: 2 } }) }),
    maxCheck: async () => (n++ ? { ok: true, kind: 'structure', results: [{ part: '사인파', ok: true, text: '구조로 확인' }] } : { ok: false, kind: 'structure', results: [{ part: '사인파', ok: false, text: 'cwai_udp → cwai_dac 연결이 없어요' }] }),
  });
  const r = await parts.ask({ app: 'max', request: 'x', deepMs: 300000 });
  assert.equal(asked.length, 2); assert.match(asked[1], /FAIL 사인파: cwai_udp → cwai_dac 연결이 없어요/);
  assert.equal(r.verify.ok, true); assert.equal(r.verify.kind, 'structure');
  assert.match(partSystem("max"), /"path"[\s\S]*get_objects_in_patch/);
});

test('DESIGN-VERIFY-03: 다시 잴 프로그램은 첫 부름 시간에 고쳐 짓기 몫을 남김(5분 → 첫 3분) · 안 재는 프로그램은 그대로', async () => {
  const seen = [];
  const mk = (extra) => createParts({ runner: () => async (_m, _b, _mcp, opt) => { seen.push(opt.deepMs); return { message: { content: TD_ANS(CK) } }; }, prepare: async () => ({ used: true, config: 'c', allowed: [], note: '', finish: async () => ({ writes: {} }) }), ...extra });
  await mk({ measure: async () => PASS }).ask({ app: 'td', request: 'x', deepMs: 300000 });
  await mk({}).ask({ app: 'blender', request: 'x', deepMs: 300000 });
  assert.deepEqual(seen, [180000, 300000]);
});

test('DESIGN-VERIFY-05: 첫 몫이 시간 초과면 남겨 둔 몫으로 마저 끝내기 한 번 → 다시 잼(고쳐 묻기는 더 안 함) · 사람 멈춤은 그대로 멈춤', async () => {
  const asked = [];
  const mk = (err) => createParts({
    runner: () => async (_m, body) => { asked.push(body.messages.length); if (asked.length === 1) throw new Error(err); return { message: { content: TD_ANS(CK) } }; },
    prepare: async () => ({ used: true, config: 'c', allowed: [], note: '', finish: async () => ({ writes: { td: 9 } }) }),
    measure: async () => FAIL, stoppedText: STOPPED_TEXT,
  });
  const r = await mk('Claude가 180초 안에 답하지 않았어요').ask({ app: 'td', request: 'x', deepMs: 300000 });
  assert.equal(asked.length, 2); assert.equal(r.status, 'done'); assert.equal(r.verify.ok, false); assert.equal(r.verify.continued, true);
  asked.length = 0;
  const s = await mk(STOPPED_TEXT).ask({ app: 'td', request: 'x', deepMs: 300000 });
  assert.equal(asked.length, 1); assert.equal(s.status, 'error');
});

test('BLENDER-QUALITY-01: Blender part gets look-quality rules (not "keep it light"), other apps do not', () => {
  const { partSystem } = require('./ai-parallel.cjs');
  const b = partSystem('blender');
  assert.match(b, /LOOK QUALITY/); assert.match(b, /Principled BSDF/); assert.match(b, /sun light/); assert.match(b, /NEVER get there by removing lighting/);
  assert.doesNotMatch(b, /keep it light enough to evaluate fast/);
  for (const app of ['td', 'pd', 'max']) assert.doesNotMatch(partSystem(app), /LOOK QUALITY/);
});
