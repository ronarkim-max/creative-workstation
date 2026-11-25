'use strict';
// CODE-MODE-HYBRID-01 CM-04 — Pd/TD/Max 어댑터 등록 · 기존 직접 길과 같은 인자·같은 거절 · CM-T04(Pd Code Mode 격리: env 0 · 네트워크 막힘).
// 등급: 진짜 격리 프로세스(QuickJS worker · 옛 vm 길) · 진짜 Pd 엔진(pd-serve, 없으면 그 시험만 건너뜀) · 가짜 TD/Max 허브(실TD·실Max 아님 — PC 실앱 미검증).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { opsFromCode, opsFromCodeIsolated, legacyIsolated } = require('./patch-control-code.cjs');
const { findQuickJs, netnsAvailable } = require('./cm-sandbox.cjs');

const NOQJS = findQuickJs() ? false : 'QuickJS 파일 없음';
const LINUX_NETNS = process.platform === 'linux' && netnsAvailable();

test('CM-T04 Pd Code Mode는 CM-02 worker(QuickJS)에서: 같은 연산 목록 · env·process·require·SDK 없음 · 앱 비밀 env가 안 넘어감 · (Linux) 네트워크 없는 이름공간', { skip: NOQJS }, async () => {
  process.env.CM_T04_SECRET = 'must-not-leak';
  try {
    const code = 'const d = obj("dac~", 10, 300); for (const i of range(100)) { const o = obj("osc~ " + (100 + i)); connect(o, 0, d, i % 2); } send("freq", 440, "x"); dsp(1); move(0, 5, 5); edit(1, "osc~ 3"); del(2); disconnect(3, 0, 1, 0);';
    const a = opsFromCode(code); const b = await opsFromCodeIsolated(code, { graph: { objects: [] } });
    assert.equal(b.error, undefined, b.error);
    assert.deepEqual(b.ops, a.ops, '두 길이 같은 API 글 → 같은 연산 목록');
    assert.equal(b.isolation.engine, 'quickjs');
    if (LINUX_NETNS) assert.equal(b.isolation.netns, true);
    const probe = await opsFromCodeIsolated('obj([typeof process, typeof require, typeof globalThis.fetch, typeof tools, typeof project, typeof capabilities, typeof artifacts, typeof setTimeout].join(","))');
    assert.equal(probe.ops[0].text, 'undefined,undefined,undefined,undefined,undefined,undefined,undefined,undefined');
    const fn = await opsFromCodeIsolated('const p = obj.constructor("return process")(); obj(String(Object.keys(p.env).length));');
    assert.match(fn.error, /not defined|not a function|cannot read/i, '엔진 안 Function에는 호스트 process가 없음');
    const imp = await opsFromCodeIsolated('import("node:net").then(() => 0); obj("x");');
    assert.equal(imp.error === undefined ? imp.ops.length : 0, 1, '동적 import는 결과에 안 닿음(연산만 남음)');
    const tool = await opsFromCodeIsolated('globalThis.tools; obj("ok")');
    assert.equal(tool.ops[0].text, 'ok');
  } finally { delete process.env.CM_T04_SECRET; }
});

test('CM-T04 옛 vm 길(QuickJS 없는 설치본용)도 같은 바깥 겹: vm을 빠져나와 process를 얻어도 env 0 · net·dgram·dns·http·https·tls·fs·child_process throw · process.binding·stdout(소켓 constructor) 막힘', async () => {
  process.env.CM_T04_SECRET = 'must-not-leak';
  try {
    // graph는 호스트 JSON.parse로 만든 객체 → graph.constructor.constructor = vm 밖 Function(탈출 실측 경로, CM-00 T-03)
    const esc = 'const p = graph.constructor.constructor("return process")(); obj("env=" + Object.keys(p.env).length);'
      + ' for (const m of ["net","dgram","dns","http","https","tls","fs","child_process","worker_threads"]) { try { p.mainModule.require(m); obj(m + " OPEN") } catch (e) { obj(m + ":" + e.message) } }'
      + ' for (const k of ["binding","_linkedBinding","_getActiveHandles"]) { try { p[k]("tcp_wrap"); obj(k + " OPEN") } catch (e) { obj(k + ":blocked") } }'
      + ' try { const S = p.stdout.constructor; new S().connect(80, "1.1.1.1"); obj("SOCKET OPEN") } catch (e) { obj("socket:" + e.message) }';
    for (const netns of [false, true]) {
      if (netns && !LINUX_NETNS) continue;
      const r = await legacyIsolated(esc, { graph: { objects: [] }, netns });
      assert.equal(r.error, undefined, r.error);
      const t = r.ops.map((o) => o.text);
      assert.equal(t[0], 'env=0', `env 비어 있음(예전 228개) — netns ${netns}`);
      assert.ok(!t.some((x) => /OPEN/.test(x)), `열린 것 없음: ${t.join(' | ')}`);
      assert.ok(t.some((x) => /^net:blocked module: net/.test(x)) && t.some((x) => /^socket:blocked: process\.stdout/.test(x)));
      assert.equal(r.isolation.engine, 'vm-legacy'); assert.equal(r.isolation.netns, netns);
    }
    const ok = await legacyIsolated('for (const i of range(50)) obj("osc~ " + i)', {});
    assert.equal(ok.ops.length, 50, '옛 길도 정상 실행');
  } finally { delete process.env.CM_T04_SECRET; }
});

test('CM-T04 Linux 네트워크 이름공간: 옛 길의 바깥 프로세스에서 실제 연결 시도 → 닿지 않음(ENETUNREACH 등)', { skip: LINUX_NETNS ? false : 'unshare -rn 안 됨/리눅스 아님' }, async () => {
  // lockDown 전에 net을 잡아 둔 탐침을 같은 childSpawn(netns) 명령으로 — 겹 하나(이름공간)만 따로 확인
  const { spawn } = require('node:child_process');
  const { childSpawn } = require('./cm-sandbox.cjs');
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'cmt04-'));
  const probe = path.join(dir, 'probe.cjs');
  fs.writeFileSync(probe, 'const net=require("node:net");const s=net.connect({host:"1.1.1.1",port:443});s.on("connect",()=>{console.log("CONNECTED");process.exit(0)});s.on("error",(e)=>{console.log("ERR "+e.code);process.exit(0)});setTimeout(()=>{console.log("TIMEOUT");process.exit(0)},3000);');
  try {
    const s = childSpawn({ heapMb: 64, quickjs: null, netns: true, entry: probe });
    const out = await new Promise((res) => { const c = spawn(s.cmd, s.argv, { env: s.env }); let o = ''; c.stdout.on('data', (d) => { o += d; }); c.on('close', () => res(o.trim())); });
    assert.match(out, /^ERR (ENETUNREACH|EACCES|EAI_AGAIN|ECONNREFUSED)|^TIMEOUT$/, out);
    assert.doesNotMatch(out, /CONNECTED/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('CM-T04 한도: 연산 2만 개까지(조각으로 옮김) · 넘으면 거절 · 무한 반복 cpu-limit · 큰 graph(5000 상자) 읽힘 · 스크립트 오류는 이유와 함께', { skip: NOQJS }, async () => {
  const big = await opsFromCodeIsolated('for (const i of range(20000)) obj("osc~ " + i, i % 1000, 10);');
  assert.equal(big.error, undefined, big.error); assert.equal(big.ops.length, 20000); assert.equal(big.ops[19999].text, 'osc~ 19999');
  const over = await opsFromCodeIsolated('for (const i of range(20001)) obj("osc~ " + i);');
  assert.match(over.error, /20000개 넘음/);
  const loop = await opsFromCodeIsolated('while (true) {}');
  assert.match(loop.error, /cpu-limit/);
  const g = await opsFromCodeIsolated('obj("n " + graph.objects.length + " " + graph.objects[4999].text)', { graph: { objects: Array.from({ length: 5000 }, (_, i) => ({ i, text: `osc~ ${i} "q"` })) } });
  assert.equal(g.ops[0].text, 'n 5000 osc~ 4999 "q"');
  const long = await opsFromCodeIsolated(`obj("long"); /* ${'x'.repeat(190000)} */`);
  assert.equal(long.error, undefined, '20만 자 가까운 스크립트도 그대로(예전 상한)'); assert.equal(long.ops.length, 1);
  assert.match((await opsFromCodeIsolated('x'.repeat(200001))).error, /20만/);
  const bad = await opsFromCodeIsolated('obj("a"); nope();');
  assert.match(bad.error, /^스크립트: .*nope/); assert.equal(bad.ops, 1);
});

// ───────── CM-04 registry · 동등성(Pd 진짜 엔진) ─────────
const C = require('./cm-contract.cjs');
const { createRegistry, BUILTIN } = require('./cm-registry.cjs');
const { createJournal } = require('./cm-journal.cjs');
const { createBroker, mcpRoute } = require('./cm-broker.cjs');
const { PD_ENGINE_CAPS, createPdEngineBroker, registerPdEngine, pdEngineAv } = require('./cm-adapters.cjs');
const EO = require('node:fs').readFileSync(require('node:path').resolve(__dirname, '../integrations/pd-port/fixtures/event-order.maxpat'), 'utf8'); // AI-EXT-01 fixture
const { PdServe, DEFAULT_BIN } = require('./patch-control-pd.cjs');
const { createServer } = require('./pd-mcp-server.cjs');
const NOPD = fs.existsSync(DEFAULT_BIN) ? false : `pd-serve 없음(${DEFAULT_BIN})`;
const strip = (v) => JSON.parse(JSON.stringify(v), (k, x) => (k === 'ms' || k === 'wallMs' || k === 'isolation' ? undefined : x)); // 시간 칸만 뺌

test('CM-04 registry: pd.engine.* = 이 표 ∩ 서버 실제 도구 · 표에 없는 서버 도구(pd_ext_build·pd_undo·pd_restore_patch·pd_set_value)는 broker로 못 감 · via/policy 위조 등록 거절', () => {
  const reg = createRegistry({ builtin: [] });
  assert.deepEqual(registerPdEngine(reg), []);
  const fakeSrv = { tools: [{ name: 'pd_get_graph' }, { name: 'pd_apply' }, { name: 'pd_ext_build' }, { name: 'pd_undo' }] };
  const ids = reg.connected({ pdEngine: pdEngineAv(fakeSrv) }).map((c) => c.id).sort();
  assert.deepEqual(ids, ['pd.engine.apply', 'pd.engine.graph'], '서버가 가진 것 중 등록된 것만(표에만 있고 서버에 없는 것도 빠짐)');
  assert.deepEqual(reg.connected({}).length, 0, '엔진이 안 붙었으면 0');
  for (const c of PD_ENGINE_CAPS) {
    assert.ok(c.effect !== 'write-owned' || c.rollback === 'snapshot', `${c.id} 쓰기는 snapshot`);
    assert.equal(c.thread, 'worker'); assert.deepEqual(c.routes, ['native']);
  }
  // 'cw' 도구가 공통 정책을 건너뛰게 하는 등록은 거절
  const evil = { ...BUILTIN.find((c) => c.id === 'max.object.add'), id: 'max.object.add2', via: 'max', policy: 'server', routes: ['native'] };
  assert.equal(reg.register(evil).ok, false);
  assert.equal(reg.register({ ...BUILTIN.find((c) => c.id === 'max.object.add'), id: 'max.object.add3', tool: 'max_x', policy: 'server' }).ok, false, 'policy server는 via 없이 안 됨');
  const full = createRegistry(); // 앱 'cw' 정본 — CM-01 BUILTIN의 TD·Max 쓰기는 이름으로만 · 임의 코드 실행 도구는 없음
  const td = full.get('td.network.build'); assert.equal(td.tool, 'td_build'); assert.equal(td.rollback, 'inverse'); assert.equal(td.ownership, 'td:/cw_ai');
  assert.equal(full.get('td.mcp.execute_code'), null); assert.equal(full.get('max.mcp.add_max_object'), null, '무리 규칙은 읽기만');
});

test('CM-04 Pd 엔진 동등성(진짜 pd-serve 두 개): 같은 (도구, 인자) 표를 직접 MCP 길(callTool)과 broker로 → 같은 통과/거절 · 같은 답(시간 칸 뺌) · 같은 최종 저장 글', { skip: NOPD, timeout: 120000 }, async () => {
  const A = createServer({ pd: new PdServe() }), B = createServer({ pd: new PdServe() });
  try {
    await Promise.all([A.pd.ready, B.pd.ready]);
    const broker = createPdEngineBroker({ server: B });
    const run = await broker.createRun({ intent: 'CM-04 parity', apps: ['pd'] });
    assert.deepEqual([...run.allowedApps], ['pd']);
    assert.equal(run.allowedCapabilities.length, PD_ENGINE_CAPS.length);
    const capOf = new Map(PD_ENGINE_CAPS.map((c) => [c.tool, c.id]));
    const cases = [
      ['pd_get_state', {}],
      ['pd_apply', { ops: [{ op: 'create', text: 'osc~ 440', x: 10, y: 10, id: 'o' }, { op: 'create', text: 'dac~', x: 10, y: 60, id: 'd' }, { op: 'connect', from: 'o', to: 'd' }, { op: 'connect', from: 'o', to: 'd', inlet: 1 }] }],
      ['pd_apply', { ops: [{ op: 'create', text: 'nosuchthing~' }] }],                       // 엔진이 못 만드는 상자 → 사전 거절
      ['pd_apply', { ops: [{ op: 'create', text: 'osc~', id: 'x' }, { op: 'connect', from: 'x', outlet: 3, to: 0 }] }], // 없는 출구
      ['pd_apply', { ops: [{ op: 'delete', ref: 0 }], dryRun: true }],                       // 미리 보기만
      ['pd_run_code', { code: 'for (const i of range(10)) { const o = obj("osc~ " + (300 + i), 200, 10 + 20 * i); connect(o, 0, 1, i % 2); }' }],
      ['pd_run_code', { code: 'obj("osc~"); nope();' }],                                        // 스크립트 오류
      ['pd_run_code', { code: 'const p = obj.constructor("return process")(); obj(String(Object.keys(p.env).length));' }], // 탈출 시도
      ['pd_get_graph', { limit: 5 }],
      ['pd_save_patch', {}],
      ['pd_probe_object', { text: 'lop~ 1000' }],
      ['pd_probe_object', { text: 'nosuchthing' }],
      ['pd_read_array', { name: 'nosucharray' }],
      ['pd_log', {}],
      ['pd_render_check', { spec: { checks: [{ kind: 'healthy' }] }, seconds: 0.5 }],
      ['pd_render_check', { spec: { checks: [{ kind: 'silent' }] }, seconds: 0.5 }],            // 틀린 의도 → 판정 실패
      ['pd_render_check', { spec: { checks: [] } }],                                           // 인자 꼴 틀림
      ['pd_port_maxpat_preview', { maxpat: EO }],                                              // AI-EXT-01: Max → Pd 미리 보기(read — 캔버스 안 바뀜)
      ['pd_port_maxpat', { maxpat: EO, apply: true }],                                         // 넣기(같은 거래)
      ['pd_port_maxpat_preview', { maxpat: '{"patcher": {' }],                                 // 깨진 글 → 둘 다 거절
    ];
    let same = 0;
    for (const [tool, args] of cases) {
      const d = await A.callTool(tool, args);
      const b = await broker.call(run.runId, capOf.get(tool), args);
      assert.equal(b.route, 'native', tool);
      if (d.isError) assert.notEqual(b.status, 'ok', `${tool} ${JSON.stringify(args).slice(0, 60)}: 직접 길 거절 → broker도 거절(${b.status})`);
      else assert.equal(b.status, 'ok', `${tool}: 직접 길 통과 → broker도 통과 ${JSON.stringify(b.error)}`);
      const norm = (t) => { try { return strip(JSON.parse(t)); } catch { return t; } };
      if (b.status !== 'rejected') { assert.deepEqual(norm(b.text), norm(d.text), `${tool}: 같은 답`); same++; }
    }
    assert.ok(same >= cases.length - 2, `답 글 비교 ${same}건`);
    // schema가 먼저 잡는 것(직접 길은 서버가 잡음) — 둘 다 거절, 엔진은 안 바뀜
    const s0 = (await B.callTool('pd_save_patch', {})).text;
    const noName = await broker.call(run.runId, 'pd.engine.array', {});
    assert.equal(noName.status, 'rejected'); assert.equal(noName.error.code, C.CODES.SCHEMA);
    assert.equal((await A.callTool('pd_read_array', {})).isError, true);
    const noApply = await broker.call(run.runId, 'pd.engine.port_apply', { maxpat: EO }); // 넣기는 apply: true를 밝혀야(미리 보기와 헷갈리지 않게)
    assert.equal(noApply.status, 'rejected'); assert.equal(noApply.error.code, C.CODES.SCHEMA)
    const tooMany = await broker.call(run.runId, 'pd.engine.apply', { ops: [] });
    assert.equal(tooMany.error.code, C.CODES.SCHEMA); assert.equal((await A.callTool('pd_apply', { ops: [] })).isError, true, '빈 연산: 직접 길도 거절(글은 다름 — schema가 먼저)');
    assert.equal((await B.callTool('pd_save_patch', {})).text, s0, '거절된 부름은 엔진을 안 바꿈');
    // 표에 없는 서버 도구는 broker로 못 감(직접 길에서만 — escape hatch)
    for (const id of ['pd.engine.ext_build', 'pd.engine.undo', 'pd.mcp.pd_ext_build']) assert.equal((await broker.call(run.runId, id, {})).status, 'rejected');
    assert.equal((await A.callTool('pd_save_patch', {})).text, (await B.callTool('pd_save_patch', {})).text, '두 길 뒤 최종 저장 글 같음');
    const j = broker.inspect(run.runId);
    assert.ok(j.calls.length >= cases.length && j.calls.every((c) => c.callId.startsWith(run.runId)));
    broker.endRun(run.runId);
    assert.equal((await broker.call(run.runId, 'pd.engine.state', {})).error.code, C.CODES.RUN_ENDED);
  } finally { await Promise.all([A.close(), B.close()]); }
});

// ───────── CM-04 TD·Max(가짜 허브 — 실TD·실Max 아님: PC 실앱 미검증) ─────────
const { createAiMcp } = require('./ai-mcp.cjs');
function hubFor({ stall = new Set() } = {}) {
  const seen = [];
  const hub = async (body) => {
    seen.push(JSON.parse(JSON.stringify(body)));
    if (body.list) {
      if (body.server === 'blender') return { ok: false, error: '시험: 없음' };
      if (body.server === 'td') return { ok: true, tools: ['get_td_info', 'list_nodes', 'get_node_params', 'execute_code', 'delete_node', 'create_node'], schemas: { list_nodes: { type: 'object', properties: { path: { type: 'string' } } } } };
      if (body.server === 'max') return { ok: true, tools: ['get_objects_in_patch', 'get_object_attributes', 'add_max_object', 'connect_max_objects', 'set_number', 'set_message_text', 'remove_max_object', 'check_signal_safety', 'set_patch_lock', 'run_js'], schemas: {} };
    }
    if (stall.has(`${body.server}:${body.tool}`)) return { ok: false, unknown: true, error: '시간 안에 답이 없어요(시험) — 됐는지 몰라요' }; // mcp-hub의 시간 넘음 모양
    if (body.server === 'max' && body.tool === 'check_signal_safety') return { ok: true, text: '{"safe": true, "warnings": []}', isError: false };
    return { ok: true, text: `{"success": true, "tool": "${body.tool}"}`, isError: false };
  };
  hub.seen = seen; return hub;
}
const car = { status: () => ({ kind: 'embedded', state: 'ready', opened: 's.blend' }), internal: async (r) => (r.action === 'log' ? { ok: true, entries: [] } : { ok: true, listening: r.action === 'start' }) };
async function twoWays(opts) {
  const mk = async () => {
    const hub = hubFor(opts);
    const ai = createAiMcp({ hub, ensure: async () => ({ ok: true }), car, work: { ask: async () => ({ ok: true, text: 'ready' }) }, node: () => ({ command: process.execPath }) });
    const p = await ai.prepare({ apps: ['td', 'max'] }); assert.equal(p.used, true);
    return { hub, ai, p };
  };
  const D = await mk(), B = await mk(); // 같은 시작 상태 두 벌(직접 길 · broker)
  const broker = createBroker({ registry: createRegistry(), journal: createJournal(), routes: { mcp: mcpRoute() }, session: B.ai.session });
  const run = await broker.createRun({ intent: 'CM-04 td/max parity', apps: ['td', 'max'] });
  return { D, B, broker, run, done: async () => { await D.p.finish(); await B.p.finish(); } };
}
const reg0 = createRegistry();
const capFor = (tool) => (BUILTIN.find((c) => c.tool === tool) || reg0.forTool(tool) || { id: `x.unregistered.${tool}` }).id;

test('CM-04 TD·Max 동등성(가짜 허브): 같은 인자 표 → 직접 길과 broker가 같은 통과/거절 · 정책 거절 글 같음 · 허브로 간 요청(틀 코드·varname·인자) 바이트 같음 · 임의 Python·run_js·set_patch_lock은 두 길 다 막힘', async () => {
  const s = await twoWays();
  try {
    const cases = [
      ['td_build', { nodes: [{ type: 'noiseTOP', name: 'n1', params: { period: 2 } }, { type: 'levelTOP', name: 'lv' }], connect: [{ from: 'n1', to: 'lv' }] }],
      ['td_build', { nodes: [{ type: 'import os', name: 'x' }] }],                  // 연산자 이름 꼴 아님
      ['td_build', { nodes: [{ type: 'noiseTOP', name: 'a b' }] }],                 // 이름 꼴
      ['td_build', { nodes: [{ type: 'noiseTOP', name: 'n2', params: { period: 'x\nimport os' } }] }], // 여러 줄 값(코드 끼우기)
      ['td_build', { nodes: [] }],
      ['td_list_nodes', { path: '/cw_ai' }],
      ['td_get_node_params', { path: '/cw_ai/n1' }],
      ['td_execute_code', { code: 'import os' }],                                  // 서버엔 있으나 등록·정책 밖
      ['td_create_node', { type: 'noiseTOP' }],
      ['max_add_max_object', { varname: 'cwai_osc', obj_type: 'cycle~', args: [220.5], position: [10, 10] }],
      ['max_add_max_object', { varname: 'osc', obj_type: 'cycle~' }],               // cwai_ 아님
      ['max_add_max_object', { varname: 'cwai_osc', obj_type: 'cycle~' }],          // 이미 더함
      ['max_connect_max_objects', { src_varname: 'cwai_osc', outlet_idx: 0, dst_varname: 'human_dac', inlet_idx: 0 }],
      ['max_connect_max_objects', { src_varname: 'human_a', dst_varname: 'human_b' }],
      ['max_set_number', { varname: 'cwai_osc', value: 0.25 }],
      ['max_set_number', { varname: 'human_dial', value: 3 }],
      ['max_set_message_text', { varname: 'human_msg', text: 'x' }],
      ['max_check_signal_safety', {}],
      ['max_get_objects_in_patch', {}],
      ['max_run_js', { code: 'this.patcher.remove()' }],
      ['max_set_patch_lock', { lock: 0 }],
      ['max_remove_max_object', { varname: 'human_dac' }],
      ['max_remove_max_object', { varname: 'cwai_osc' }],
    ];
    const rows = [];
    for (const [tool, args] of cases) {
      const dn = s.D.hub.seen.length, bn = s.B.hub.seen.length;
      const d = await s.D.ai.session().call(tool, args);
      const b = await s.broker.call(s.run.runId, capFor(tool), args);
      const dSent = s.D.hub.seen.slice(dn), bSent = s.B.hub.seen.slice(bn);
      rows.push({ tool, direct: d.isError ? 'reject' : 'ok', broker: b.status, code: b.error && b.error.code });
      assert.equal(d.isError ? 'no' : 'ok', b.status === 'ok' ? 'ok' : 'no', `${tool} ${JSON.stringify(args).slice(0, 50)}: 직접 ${d.isError} / broker ${b.status} ${b.error && b.error.detail}`);
      if (b.error && b.error.code === C.CODES.POLICY) assert.equal(b.error.detail, d.text, `${tool}: 정책 거절 글 같음`);
      if (b.status === 'ok') assert.equal(b.text, d.text, `${tool}: 같은 답`);
      assert.deepEqual(bSent, dSent, `${tool}: 허브로 간 요청 같음`);
      if (d.isError) assert.equal(bSent.length, 0, `${tool}: 거절이면 앱에 아무것도 안 감`);
    }
    const sentTd = s.B.hub.seen.filter((x) => x.server === 'td' && x.tool === 'execute_code');
    assert.equal(sentTd.length, 1, 'TD에 간 코드는 검사 통과한 td_build 틀 하나뿐');
    assert.match(sentTd[0].args.code, /^import json\nspec = json\.loads\(/, '앱이 검토한 틀 + 선언형 데이터');
    assert.ok(!s.B.hub.seen.some((x) => ['run_js', 'set_patch_lock', 'create_node', 'delete_node'].includes(x.tool)));
    const addSent = s.B.hub.seen.find((x) => x.tool === 'add_max_object');
    assert.deepEqual(addSent.args.args, ['220.5'], 'float 인자 보존(maxArgs가 글로 보냄 — 같은 함수)');
    // 표 모양(문서 3절에 옮김)
    assert.equal(rows.filter((r) => r.direct === 'ok').length, 9, JSON.stringify(rows));
    // td_build 선언형 검사는 route 안(ai-mcp tdBuildCode — 직접 길과 같은 함수)이라 broker 상태는 failed(tool-error) — 같은 글, TD에 아무것도 안 감
    assert.deepEqual(rows.filter((r) => r.tool === 'td_build' && r.direct === 'reject').map((r) => r.code), ['tool-error', 'tool-error', 'tool-error', 'tool-error']);
  } finally { await s.done(); }
});

test('CM-04 쓰기 보냈는데 답 없음(허브 시간 넘음): broker는 failed가 아니라 unknown(다시 안 보냄 · readback 필요) · 직접 길도 기록에 "모름" · 읽기 시간 넘음은 그냥 failed', async () => {
  const s = await twoWays({ stall: new Set(['td:execute_code', 'max:add_max_object', 'td:list_nodes']) });
  try {
    const td = await s.broker.call(s.run.runId, 'td.network.build', { nodes: [{ type: 'noiseTOP', name: 'n1' }] });
    assert.equal(td.status, 'unknown', JSON.stringify(td));
    const mx = await s.broker.call(s.run.runId, 'max.object.add', { varname: 'cwai_a', obj_type: 'cycle~' });
    assert.equal(mx.status, 'unknown');
    const rd = await s.broker.call(s.run.runId, capFor('td_list_nodes'), { path: '/' });
    assert.equal(rd.status, 'failed', '읽기는 모름이 아님');
    assert.equal(s.B.hub.seen.filter((x) => x.tool === 'execute_code').length, 1, '자동 재시도 없음');
    const d = await s.D.ai.session().call('td_build', { nodes: [{ type: 'noiseTOP', name: 'n1' }] });
    assert.equal(d.isError, true); assert.equal(d.unknown, true);
    assert.ok(s.D.ai._run().writes.td.some((w) => w.unknown), '직접 길 기록에도 모름(되돌리기가 그 경로를 지우러 감)');
  } finally { await s.done(); }
});

// ───────── CM-04 증거: 진짜 Pd 엔진 위 Code Mode run 하나(격리 QuickJS 프로그램 → broker → pd.engine.*) ─────────
test('CM-04 증거(진짜 pd-serve): Code Mode 프로그램 하나가 반복문으로 상자 102·연결 102를 짓고(미리 보기 → 거래) · 구조를 읽어 확인 · render_check로 소리 판정(healthy 통과 · 틀린 의도 silent 실패) · 실행 취소 바이트 같음', { skip: NOPD || NOQJS, timeout: 120000 }, async (t) => {
  const { createSandbox } = require('./cm-sandbox.cjs');
  const srv = createServer({ pd: new PdServe() });
  const sb = createSandbox();
  try {
    await srv.pd.ready;
    const before = (await srv.callTool('pd_save_patch', {})).text;
    const broker = createPdEngineBroker({ server: srv });
    const run = await broker.createRun({ intent: 'CM-04 evidence: 100 osc bank', apps: ['pd'] }); // 서버(호스트)가 runId·허락 목록·한도를 정함
    // 호스트 SDK 다리(façade가 할 일의 최소판 — 시험 하네스): tools.call → broker.call(이 run) · capabilities → broker(이 run 허락 안)
    const handle = async (method, p) => {
      if (method === 'tools.call') return broker.call(run.runId, String(p.id), p.args || {});
      if (method === 'capabilities.search') return broker.search(String((p && p.query) || ''), { runId: run.runId });
      if (method === 'capabilities.describe') return broker.describe(p.ids || [], { runId: run.runId });
      throw Object.assign(new Error('없음'), { code: 'unknown-method' });
    };
    const program = `
      const found = await capabilities.search('pd.engine');
      const ops = [{ op: 'create', text: '*~ 0.005', x: 400, y: 300, id: 'mix' }, { op: 'create', text: 'dac~', x: 400, y: 360, id: 'out' }];
      for (let i = 0; i < 100; i++) {
        ops.push({ op: 'create', text: 'osc~ ' + (110 + i * 7.5), x: 10 + (i % 10) * 70, y: 10 + Math.floor(i / 10) * 25, id: 'o' + i });
        ops.push({ op: 'connect', from: 'o' + i, outlet: 0, to: 'mix', inlet: 0 });
      }
      ops.push({ op: 'connect', from: 'mix', to: 'out', inlet: 0 }, { op: 'connect', from: 'mix', to: 'out', inlet: 1 });
      const preview = await tools.call('pd.engine.apply', { ops, dryRun: true });
      if (preview.status !== 'ok') return { stage: 'preview', preview };
      const tx = await tools.call('pd.engine.apply', { ops });
      const state = await tools.call('pd.engine.state', {});
      const good = await tools.call('pd.engine.render_check', { spec: { checks: [{ kind: 'healthy' }] }, seconds: 1 });
      const wrong = await tools.call('pd.engine.render_check', { spec: { checks: [{ kind: 'silent' }] }, seconds: 1 });
      const denied = await tools.call('pd.engine.ext_build', { spec: {} });
      return { found: found.map((f) => f.id), preview: preview.data.diff, tx: { status: tx.status, diff: tx.data && tx.data.diff }, state: state.data,
        good: { status: good.status, data: good.data }, wrong: { status: wrong.status, data: wrong.data }, denied: denied.status + ':' + (denied.error && denied.error.code) };`;
    const t0 = Date.now();
    const r = await sb.run({ runId: run.runId, code: program, handle });
    const wall = Date.now() - t0;
    assert.equal(r.status, 'ok', JSON.stringify(r.error));
    const v = r.value;
    t.diagnostic(`CM-04 evidence: wall ${wall}ms · cpu ${r.stats.cpuMs}ms · calls ${r.stats.calls} · netns ${r.stats.netns} · preview ${JSON.stringify(v.preview)} · state ${JSON.stringify(v.state)} · good ${JSON.stringify(v.good).slice(0, 400)} · wrong ${JSON.stringify(v.wrong).slice(0, 300)} · denied ${v.denied}`);
    assert.equal(v.found.length, PD_ENGINE_CAPS.length);
    assert.equal(v.preview.added, 102); assert.equal(v.preview.connAdded, 102);
    assert.equal(v.tx.status, 'ok'); assert.equal(v.tx.diff.added, 102); assert.equal(v.tx.diff.connAdded, 102);
    assert.deepEqual([v.state.objects, v.state.connections, v.state.broken.length], [102, 102, 0], '엔진이 실제로 가진 구조');
    assert.equal(v.good.status, 'ok'); assert.equal(v.good.data.pass, true, JSON.stringify(v.good.data).slice(0, 300));
    assert.equal(v.good.data.verdicts[0].measured.clipped, 0); assert.ok(v.good.data.verdicts[0].measured.rms > 0.01, '진짜 소리 남');
    assert.equal(v.wrong.status, 'ok', '부름은 성공(판정 결과가 답 — 직접 길과 같음)'); assert.equal(v.wrong.data.pass, false, '틀린 의도(silent)는 판정 실패');
    assert.match(v.denied, /^rejected:/, '표에 없는 서버 도구는 프로그램에서 못 부름');
    assert.equal((await srv.callTool('pd_get_state', {})).isError, false);
    const j = broker.inspect(run.runId);
    assert.deepEqual(j.calls.filter((c) => c.status === 'ok').map((c) => c.capability), ['pd.engine.apply', 'pd.engine.apply', 'pd.engine.state', 'pd.engine.render_check', 'pd.engine.render_check']);
    broker.endRun(run.runId);
    const undo = JSON.parse((await srv.callTool('pd_undo', {})).text);
    assert.deepEqual(undo, { ok: true, exact: true }); assert.equal((await srv.callTool('pd_save_patch', {})).text, before, '실행 취소 = 원래 바이트');
  } finally { await srv.close(); }
});

test('AI-EXT-01 pd.engine.port_*: 등록 모양 · 검색 "Max 패치를 Pd로 이식"이 미리 보기·넣기를 앞에 · 미리 보기 = read(캔버스 안 바뀜) · 넣기 = write-owned·snapshot', () => {
  const { matchCaps } = require('./cm-context.cjs');
  const pv = PD_ENGINE_CAPS.find((c) => c.id === 'pd.engine.port_preview'), ap = PD_ENGINE_CAPS.find((c) => c.id === 'pd.engine.port_apply');
  assert.equal(pv.effect, 'read'); assert.equal(pv.rollback, 'none'); assert.equal(pv.tool, 'pd_port_maxpat_preview');
  assert.equal(ap.effect, 'write-owned'); assert.equal(ap.rollback, 'snapshot'); assert.deepEqual(ap.inputSchema.required, ['maxpat', 'apply']);
  for (const q of ['Max 패치를 Pd로 이식해줘', 'convert this maxpat to pure data', '맥스 패치 옮겨']) {
    const m = matchCaps(PD_ENGINE_CAPS, q).caps.slice(0, 2).map((c) => c.id).sort();
    assert.deepEqual(m, ['pd.engine.port_apply', 'pd.engine.port_preview'], q);
  }
});
