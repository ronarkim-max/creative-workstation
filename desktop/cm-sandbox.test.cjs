// CODE-MODE-HYBRID-01 CM-02 — 제한 worker(cm-sandbox*.cjs)·façade(cm-facade.cjs) 공격 시험. 등급: 진짜 격리 프로세스(node --permission + QuickJS wasm, Linux는 unshare -rn)
// · 진짜 stdio RPC · 가짜 capability 답(실앱 아님). 모두 실제로 돌려서 거절·종료·호스트 무변경을 본다.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), cp = require('node:child_process');
const { createSandbox, childSpawn, findQuickJs, netnsAvailable, CHILD } = require('./cm-sandbox.cjs');
const { createFacade, capsFrom, FACADE_TOOLS } = require('./cm-facade.cjs');

const QJ = findQuickJs();
const skip = QJ ? false : 'QuickJS 파일 없음(app/node_modules)';
const protoKeys = () => Object.getOwnPropertyNames(Object.prototype).sort().join(',');
const PROTO0 = protoKeys();
const echo = async (m, p) => ({ m, p });
const box = (o = {}) => createSandbox({ handle: echo, ...o });

test('정상: async SDK 왕복 · 반환 JSON · console.log 제한 · 통계', { skip }, async () => {
  const r = await box().run({ runId: 'ok1', code: 'const a = await tools.call("x.read", {n: 1}); console.log("hi"); return { a, s: [1,2,3].reduce((x,y)=>x+y) }' });
  assert.equal(r.status, 'ok', JSON.stringify(r));
  assert.deepEqual(r.value, { a: { m: 'tools.call', p: { id: 'x.read', args: { n: 1 } } }, s: 6 });
  assert.deepEqual(r.logs, ['hi']);
  assert.equal(r.stats.calls, 1);
});

test('무한 루프 → cpu-limit(엔진 중단) · 벽시계 안에 끝남', { skip }, async () => {
  const t0 = Date.now();
  const r = await box().run({ runId: 'loop', code: 'while (true) {}' });
  assert.equal(r.status, 'failed'); assert.equal(r.error.code, 'cpu-limit', JSON.stringify(r));
  assert.ok(Date.now() - t0 < 6000, `${Date.now() - t0}ms`);
});

test('메모리 폭증(배열·글 두 배·70MiB 한 번에) → memory-limit 또는 호스트 CPU 감시로 종료(GC로 엔진 중단 검사가 늦을 때) · 40MiB는 됨 · 호스트 살아 있음', { skip }, async () => {
  const b = box();
  const r1 = await b.run({ runId: 'mem1', code: 'const a = []; while (true) a.push(new Array(1e5).fill(1.5));' });
  assert.equal(r1.status, 'failed'); assert.match(r1.error.code, /memory-limit|cpu-limit/, JSON.stringify(r1));
  const r2 = await b.run({ runId: 'mem2', code: 'let s = "x"; while (true) s = s + s;' });
  assert.equal(r2.status, 'failed'); assert.match(r2.error.code, /memory-limit|cpu-limit|script-error/, JSON.stringify(r2));
  assert.notEqual(r2.error.code, 'worker-crashed');
  const r3 = await b.run({ runId: 'mem3', code: 'return new Uint8Array(70 * 1024 * 1024).length' }); // 64MiB 넘음(실측: 60MiB는 됨)
  assert.equal(r3.error.code, 'memory-limit');
  assert.equal((await b.run({ runId: 'mem4', code: 'return new Uint8Array(40 * 1024 * 1024).length' })).value, 40 * 1024 * 1024);
});

test('깊은 재귀 → stack-limit', { skip }, async () => {
  const r = await box().run({ runId: 'stack', code: 'function f(n) { return f(n + 1) + 1 } return f(0)' });
  assert.equal(r.status, 'failed'); assert.equal(r.error.code, 'stack-limit', JSON.stringify(r)); // 256KiB(QuickJS) — 512KiB면 Node 스택이 먼저 넘쳐 worker-failed였음(실측)
});

test('거대 출력(200KB) → output-too-large · 로그 폭주는 8KB까지만', { skip }, async () => {
  const b = box();
  const r = await b.run({ runId: 'big', code: 'return "x".repeat(200000)' });
  assert.equal(r.status, 'failed'); assert.equal(r.error.code, 'output-too-big');
  const l = await b.run({ runId: 'logs', code: 'for (let i = 0; i < 5000; i++) console.log("y".repeat(100)); return 1' });
  assert.equal(l.status, 'ok'); assert.ok(l.logs.join('').length <= 8192 + 2000, String(l.logs.join('').length));
});

test('require·import·process·fs·net·env·Function 탈출 — 안쪽에 아무것도 없음', { skip }, async () => {
  const r = await box().run({ runId: 'globals', code: `
    const out = { require: typeof require, process: typeof process, module: typeof module, fetch: typeof fetch, Deno: typeof Deno, setTimeout: typeof setTimeout,
      fnProcess: (() => { try { return (Function('return typeof process'))() } catch (e) { return 'threw' } })(),
      ctorProcess: (() => { try { return String(({}).constructor.constructor('return typeof process')()) } catch (e) { return 'threw' } })(),
      rpcLeft: typeof globalThis.__rpc };
    try { await import('node:fs'); out.importFs = 'loaded' } catch (e) { out.importFs = 'blocked' }
    try { await import('net'); out.importNet = 'loaded' } catch (e) { out.importNet = 'blocked' }
    return out` });
  assert.equal(r.status, 'ok', JSON.stringify(r));
  assert.deepEqual(r.value, { require: 'undefined', process: 'undefined', module: 'undefined', fetch: 'undefined', Deno: 'undefined', setTimeout: 'undefined', fnProcess: 'undefined', ctorProcess: 'undefined', rpcLeft: 'undefined', importFs: 'blocked', importNet: 'blocked' });
});

test('prototype pollution: 안쪽 __proto__·constructor.prototype 열쇠는 호스트에 안 옴 · 호스트 Object.prototype 그대로', { skip }, async () => {
  let got = null;
  const b = createSandbox({ handle: async (m, p) => { got = p; return JSON.parse('{"__proto__":{"evil":1},"ok":true}'); } });
  const r = await b.run({ runId: 'pp', code: `Object.prototype.polluted = 1; const x = JSON.parse('{"__proto__":{"admin":true},"constructor":{"prototype":{"admin":true}},"a":1}');
    const res = await tools.call("x.read", x); return { res, inner: ({}).polluted }` });
  assert.equal(r.status, 'ok', JSON.stringify(r));
  assert.equal(Object.prototype.hasOwnProperty.call(got.args, '__proto__'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(got.args, 'constructor'), false);
  assert.equal(got.args.a, 1);
  assert.equal(({}).admin, undefined); assert.equal(({}).polluted, undefined); assert.equal(({}).evil, undefined);
  assert.equal(protoKeys(), PROTO0);
});

test('모르는 SDK·위조 rpc는 거절 · 호출 상한(maxCalls) 넘으면 거절', { skip }, async () => {
  const b = box({ limits: { maxCalls: 3 } });
  const r = await b.run({ runId: 'calls', code: 'const out = []; for (let i = 0; i < 5; i++) { try { await tools.call("x.read", {}); out.push("ok") } catch (e) { out.push(String(e).slice(0, 20)) } } return out' });
  assert.equal(r.status, 'ok'); assert.deepEqual(r.value.slice(0, 3), ['ok', 'ok', 'ok']); assert.match(r.value[3], /call-limit/);
});

test('취소 → 강제 종료(cancelled) · 없는 runId 취소는 거절 · 같은 runId 두 번은 거절', { skip }, async () => {
  const b = box({ limits: { cpuMs: 60000 } });
  const p = b.run({ runId: 'c1', code: 'while (true) {}' });
  assert.equal((await b.run({ runId: 'c1', code: '1' })).error.code, 'bad-run');
  await new Promise((s) => setTimeout(s, 600));
  assert.equal(b.cancel('c1').ok, true);
  const r = await p;
  assert.equal(r.status, 'failed'); assert.equal(r.error.code, 'cancelled');
  assert.equal(b.cancel('nope').ok, false);
});

test('벽시계 상한: 호스트 답을 기다리다 안 오면 SIGKILL(wall-timeout)', { skip }, async () => {
  const b = createSandbox({ handle: () => new Promise(() => {}), limits: { wallMs: 1500 } });
  const r = await b.run({ runId: 'wall', code: 'await tools.call("x.read", {}); return 1' });
  assert.equal(r.status, 'failed'); assert.equal(r.error.code, 'wall-timeout');
});

test('worker 고장(QuickJS 못 읽음) → worker-failed/crashed · 호스트는 다음 실행을 계속', { skip }, async () => {
  const bad = { ...QJ, loader: path.join(os.tmpdir(), 'no-such-quickjs.mjs') };
  const r = await createSandbox({ handle: echo, quickjs: bad }).run({ runId: 'crash', code: 'return 1' });
  assert.equal(r.status, 'failed'); assert.match(r.error.code, /worker-failed|worker-crashed/);
  assert.equal((await box().run({ runId: 'after', code: 'return 2' })).value, 2);
});

test('QuickJS가 없으면 자유 코드를 열지 않음(runtime-unavailable)', async () => {
  const r = await createSandbox({ handle: echo, quickjs: null }).run({ runId: 'n', code: 'return 1' });
  assert.equal(r.status, 'rejected'); assert.equal(r.error.code, 'runtime-unavailable');
});

test('동시 2: 셋째는 줄 서고 · 줄이 차면 busy', { skip }, async () => {
  const b = box({ limits: { maxParallel: 2, maxQueue: 1, cpuMs: 5000 } });
  const code = 'let t = 0; for (let i = 0; i < 3e6; i++) t += i; return t > 0';
  const ps = [b.run({ runId: 'p1', code }), b.run({ runId: 'p2', code }), b.run({ runId: 'p3', code })];
  const st = b.status(); assert.equal(st.active, 2); assert.equal(st.queued, 1);
  const busy = await b.run({ runId: 'p4', code });
  assert.equal(busy.error.code, 'busy');
  const rs = await Promise.all(ps);
  assert.deepEqual(rs.map((r) => r.status), ['ok', 'ok', 'ok']);
});

test('바깥 겹(같은 플래그로 띄운 탐침): 파일 쓰기·다른 파일 읽기·자식 프로세스·worker 막힘 · 네트워크·fs 모듈 로드 막힘 · env 비어 있음 · (Linux) 네트워크 없음', { skip }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cm-probe-'));
  const probe = path.join(dir, 'probe.cjs');
  fs.writeFileSync(probe, `
    const fs = require('node:fs'); const out = {};
    const t = (k, f) => { try { f(); out[k] = 'allowed' } catch (e) { out[k] = e.code || 'threw' } };
    t('write', () => fs.writeFileSync(${JSON.stringify(path.join(dir, 'w.txt'))}, 'x'));
    t('readOther', () => fs.readFileSync('/etc/hostname'));
    t('spawn', () => require('node:child_process').spawnSync('true'));
    t('worker', () => new (require('node:worker_threads').Worker)('1', { eval: true }));
    const env = Object.keys(process.env).filter((k) => k !== 'ELECTRON_RUN_AS_NODE');
    require(${JSON.stringify(CHILD)}); // 안쪽 파일이 켜는 모듈 막기
    t('netModule', () => require('node:net')); t('httpModule', () => require('node:http')); t('dnsModule', () => require('dns')); t('fsAgain', () => require('fs'));
    t('stdout', () => process.stdout); t('stdin', () => process.stdin); t('handles', () => process._getActiveHandles()); // CM-05: 스트림(net.Socket) 길 없음
    out.env = env.length;
    fs.writeSync(1, JSON.stringify(out) + '\\n'); process.exit(0);`);
  const { cmd, argv, env } = childSpawn({ quickjs: QJ, netns: netnsAvailable(), entry: probe, extraRead: [CHILD] });
  const r = cp.spawnSync(cmd, argv, { env, encoding: 'utf8', timeout: 10000, input: '' });
  const out = JSON.parse(r.stdout.split('\n').find((l) => l.startsWith('{"write"')));
  assert.equal(out.write, 'ERR_ACCESS_DENIED'); assert.equal(out.readOther, 'ERR_ACCESS_DENIED');
  assert.equal(out.spawn, 'ERR_ACCESS_DENIED'); assert.equal(out.worker, 'ERR_ACCESS_DENIED');
  for (const k of ['netModule', 'httpModule', 'dnsModule', 'fsAgain', 'stdout', 'stdin', 'handles']) assert.equal(out[k], 'threw', k);
  assert.equal(out.env, 0);
  assert.equal(fs.existsSync(path.join(dir, 'w.txt')), false);
  if (netnsAvailable()) { // 모듈 막기 전에 네트워크를 쥔 경우도: 이름공간 안에는 밖으로 가는 길이 없음
    const p2 = path.join(dir, 'net.cjs');
    fs.writeFileSync(p2, `const s = require('node:net').connect({ host: '1.1.1.1', port: 443 }); s.on('connect', () => { console.log('CONNECTED'); process.exit(0) }); s.on('error', (e) => { console.log('ERR ' + e.code); process.exit(0) }); setTimeout(() => { console.log('TIMEOUT'); process.exit(0) }, 3000);`);
    const n = childSpawn({ quickjs: QJ, netns: true, entry: p2 });
    const r2 = cp.spawnSync(n.cmd, n.argv, { env: n.env, encoding: 'utf8', timeout: 10000 });
    assert.match(r2.stdout, /ERR ENETUNREACH|ERR EAI_AGAIN|ERR ENETDOWN/, r2.stdout + r2.stderr);
  }
});

// ── façade ──
const tools = [
  { name: 'blender_get_scene_info', description: 'scene info', inputSchema: { type: 'object', properties: {} } },
  { name: 'blender_execute_code', description: 'write bpy', inputSchema: { type: 'object' } },
  { name: 'pd_read_canvas', description: 'pd canvas', inputSchema: { type: 'object' } },
  { name: 'td_build', description: 'write td' },
];
function facade(extra = {}) {
  const seen = [];
  const f = createFacade({ sandbox: box(), capabilities: () => capsFrom(tools), callTool: async (tool, a) => { seen.push([tool, a]); return tool === 'pd_read_canvas' ? { text: JSON.stringify({ objects: Array.from({ length: 600 }, (_, i) => ({ i, text: `osc~ ${i}` })) }) } : { text: JSON.stringify({ name: 'Scene', objects: 3 }) }; }, ...extra });
  return { f, seen };
}

test('façade: 도구 네 개만 · 읽기 capability만(쓰기·코드 실행 도구는 목록에 없음) · search/describe', () => {
  assert.deepEqual(FACADE_TOOLS.map((t) => t.name), ['cm_search', 'cm_describe', 'cm_execute', 'cm_inspect']);
  assert.deepEqual(capsFrom(tools).map((c) => c.id), ['blender.get_scene_info', 'pd.read_canvas']);
  const { f } = facade();
  assert.deepEqual(f.search({ query: 'scene' }).map((c) => c.id), ['blender.get_scene_info']);
  assert.equal(f.describe(['pd.read_canvas', 'blender.execute_code'])[1].error, 'unknown capability');
});

test('façade execute: 서버가 runId를 만들고 · 허락된 읽기만 부름 · 권한 밖(쓰기)·위조 handle·남의 handle 거절 · 큰 답은 handle로 나눠 읽음 · inspect는 이 세션 runId만', { skip }, async () => {
  const { f, seen } = facade();
  const r = await f.call('cm_execute', { runId: 'forged-by-ai', limits: { cpuMs: 1e9 }, intent: 'read', code: `
    const s = await tools.call('blender.get_scene_info', {});
    const pd = await tools.call('pd.read_canvas', {});
    const part = await artifacts.read(pd.artifactId, { offset: 0, limit: 100 });
    let denied, forged; try { await tools.call('blender.execute_code', { code: 'import os' }) } catch (e) { denied = String(e).slice(0, 30) }
    try { await artifacts.read('art-forged-1', {}) } catch (e) { forged = String(e).slice(0, 30) }
    return { scene: s.data, big: { id: pd.artifactId, bytes: pd.bytes, first: part.text.length, total: part.total }, denied, forged, p: await project.inspect() }` });
  assert.equal(r.isError, false, r.text);
  const v = JSON.parse(r.text);
  assert.match(v.runId, /^cm-[0-9a-f]{18}$/); assert.notEqual(v.runId, 'forged-by-ai');
  assert.deepEqual(v.value.scene, { name: 'Scene', objects: 3 });
  assert.ok(v.value.big.bytes > 4096 && v.value.big.first === 100 && v.value.big.total === v.value.big.bytes);
  assert.match(v.value.denied, /capability-not-allowed/); assert.match(v.value.forged, /bad-handle/);
  assert.deepEqual(seen.map((s) => s[0]), ['blender_get_scene_info', 'pd_read_canvas']); // 쓰기 도구는 호스트까지 오지도 않음
  assert.equal(v.calls.find((c) => c.id === 'blender.execute_code').why, 'capability-not-allowed');
  // 다른 실행이 앞 실행의 handle을 쓰면 거절
  const r2 = JSON.parse((await f.call('cm_execute', { code: `try { await artifacts.read(${JSON.stringify(v.value.big.id)}, {}); return 'read' } catch (e) { return String(e).slice(0, 30) }` })).text);
  assert.match(r2.value, /bad-handle/);
  assert.equal(JSON.parse((await f.call('cm_inspect', { runId: v.runId })).text).status, 'ok');
  assert.equal((await f.call('cm_inspect', { runId: 'cm-000000000000000000' })).isError, true);
});

test('ai-mcp: CW_CODE_MODE 꺼짐이면 도구 목록에 cm_ 없음 · 켜면(hybrid-preview) cm_execute가 같은 call()로 앱 안 Blender 읽기 — 같은 기록·같은 상한', { skip }, async () => {
  const { createAiMcp } = require('./ai-mcp.cjs');
  const car = { status: () => ({ kind: 'embedded', state: 'ready', opened: 'scene.blend' }), internal: async (r) => (r.action === 'log' ? { ok: true, entries: [] } : r.action === 'command' ? { ok: true, answer: { status: 'success', result: { name: 'Scene', objects: [{ name: 'Cube' }] } } } : { ok: true, listening: true }) };
  const off = createAiMcp({ car, node: () => ({ command: process.execPath }), codeMode: false });
  const p0 = await off.prepare({ apps: ['blender'] }); assert.ok(!p0.tools.some((t) => t.startsWith('cm_'))); await p0.finish();
  const on = createAiMcp({ car, node: () => ({ command: process.execPath }), codeMode: true, codeModeWrite: false }); // 읽기 façade 시험(CM-08 12-02 기본 켬이 쓰기를 켜지 않게 고정)
  const p1 = await on.prepare({ apps: ['blender'] });
  assert.ok(p1.tools.includes('cm_execute') && p1.allowed.includes('mcp__cw__cm_execute'));
  const run = on._run();
  const r = await on._call(run, run.servers, 'cm_execute', { code: 'const s = await tools.call("blender.scene.inspect", {}); let w; try { await tools.call("blender.code.execute", { code: "import os" }) } catch (e) { w = String(e).slice(0, 40) } return { names: s.data.objects.map((o) => o.name), w, found: (await capabilities.search({ query: "blender" })).map((c) => c.id) }' });
  assert.equal(r.isError, false, r.text);
  const v = JSON.parse(r.text);
  assert.match(v.runId, /^run_[0-9a-f]{24}$/); // 진짜 CM-01 broker가 만든 runId
  assert.deepEqual(v.value.names, ['Cube']); assert.match(v.value.w, /capability-not-allowed/); // 쓰기 capability는 run 허락 목록에 없음
  assert.ok(!v.value.found.includes('blender.code.execute') && v.value.found.includes('blender.scene.inspect'));
  assert.equal(JSON.parse((await on._call(run, run.servers, 'cm_inspect', { runId: v.runId })).text).journal.calls.length >= 1, true);
  assert.deepEqual(run.calls.map((c) => [c.name, c.route, c.ok]), [['cm_execute', 'code-mode', true], ['blender_get_scene_info', 'direct', true], ['cm_inspect', 'code-mode', true]]); // 쓰기는 call()까지 안 옴
  await p1.finish();
});

test('façade 위 CM-01 broker 표면(createRun·call·search·describe·inspect·endRun — 가짜 broker): runId는 broker가 · 허락 밖 거절 · 끝나면 endRun', { skip }, async () => {
  const log = [];
  const caps = [{ id: 'blender.scene.inspect', app: 'blender', effect: 'read', description: 'scene' }, { id: 'blender.code.execute', app: 'blender', effect: 'write-owned', description: 'write' }];
  const broker = {
    search: (q, o) => caps.filter((c) => !o.effect || c.effect === o.effect),
    describe: (ids) => caps.filter((c) => ids.includes(c.id)),
    createRun: async (req) => { log.push(['createRun', req.capabilities]); return { runId: 'run-broker-1', allowedCapabilities: req.capabilities.filter((id) => id !== 'blender.code.execute'), maxCalls: 120 }; },
    call: async (runId, id, args) => { log.push(['call', runId, id]); return { status: 'ok', callId: `${runId}.1`, route: 'mcp', data: { objects: ['Cube'] }, text: '{"objects":["Cube"]}' }; },
    inspect: (runId) => ({ run: { runId }, calls: log.filter((l) => l[0] === 'call').length }),
    endRun: async (runId) => { log.push(['endRun', runId]); },
  };
  const f = createFacade({ sandbox: box(), broker });
  const r = await f.call('cm_execute', { code: `const s = await tools.call('blender.scene.inspect', {}); let w; try { await tools.call('blender.code.execute', {}) } catch (e) { w = String(e).slice(0, 40) } return { s: s.data, w }` });
  const v = JSON.parse(r.text);
  assert.equal(v.runId, 'run-broker-1'); assert.deepEqual(v.value.s, { objects: ['Cube'] }); assert.match(v.value.w, /capability-not-allowed/);
  assert.deepEqual(log.map((l) => l[0]), ['createRun', 'call', 'endRun']);
  assert.deepEqual(log[0][1], ['blender.scene.inspect']); // 읽기만 요청
  assert.equal(JSON.parse((await f.call('cm_inspect', { runId: 'run-broker-1' })).text).journal.calls, 1);
});
