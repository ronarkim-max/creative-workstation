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
