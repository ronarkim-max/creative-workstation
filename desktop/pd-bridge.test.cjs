// PD-LITE-01 — 앱 안 Pd FUDI 다리 + AI MCP의 Pd 정책. 등급: 진짜 TCP(127.0.0.1)·가짜 화면(ask)·가짜 MCP 허브.
// 확인: ① 다리가 FUDI를 문장으로 끊고(\; 지킴) 허락 머리만 화면에 넘김 · ASCII 밖·모르는 명령·모양 틀린 connect는 버리고 셈 ② 부름 동안만 엶(열고 닫기) · 포트가 바쁘면 이유
// ③ AI MCP: 허브가 없으면 직접 길(같은 도구 이름 → 앱이 FUDI) · 설치한 Pd MCP가 있으면 그 길 + 부름 시작에 번호 맞춤(pd_resync_index = 지금 상자 수)
// ④ 파이썬 상자·체크포인트·내보내기 도구는 막힘 · pd_init의 project_dir(폴더 만들기)는 뺌 ⑤ 되돌리기 = 부름 시작 표시로(화면에 revert)
const test = require('node:test');
const assert = require('node:assert/strict');
const net = require('node:net');
const { createPdBridge, splitFudi, statementProblem } = require('./pd-bridge.cjs');
const { createAiMcp, pdDirectFudi, PD_TOOLS } = require('./ai-mcp.cjs');

const free = () => new Promise((r) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });
const sendTcp = (port, text) => new Promise((r, j) => { const k = net.connect(port, '127.0.0.1', () => { k.end(text); }); k.on('close', r); k.on('error', j); });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

test('FUDI 끊기·검사: \; 는 문장 안 · 허락 머리만 · 모양 검사', () => {
  assert.deepEqual(splitFudi('obj 1 2 osc~ 440;msg 1 2 \\; pd dsp 1;conn').done, ['obj 1 2 osc~ 440', 'msg 1 2 \\; pd dsp 1']);
  assert.equal(splitFudi('obj 1 2 osc~;conn').rest, 'conn');
  assert.equal(statementProblem('obj 10 10 osc~ 440'), '');
  assert.equal(statementProblem('connect 0 0 1 0'), '');
  assert.equal(statementProblem('__dsp 1'), '');
  assert.equal(statementProblem('__send freq 220'), '');
  assert.match(statementProblem('pd quit'), /not allowed/);
  assert.match(statementProblem('connect 0 x 1 0'), /connect/);
  assert.match(statementProblem('obj 1 2 가'), /ASCII/);
  assert.match(statementProblem('x'.repeat(5000)), /too long/);
});

test('다리: 진짜 TCP로 받은 문장(조각나도)을 화면에 넘김 · 버린 것을 셈 · 닫으면 안 받음 · 바쁜 포트는 이유', async () => {
  const port = await free(), got = [];
  const b = createPdBridge({ deliver: (x) => got.push(x), port });
  assert.equal(b.isOpen(), false);
  assert.deepEqual(await b.open(), { ok: true, port });
  await sendTcp(port, 'obj 10 10 osc~ 4');
  await sendTcp(port, '40;\nconnect 0 0 1 0;\npd quit;\nobj 1 2 é;\n');
  await wait(50);
  const all = got.flatMap((x) => x.statements);
  assert.ok(all.includes('connect 0 0 1 0'));
  assert.ok(got.every((x) => x.source === 'pd-mcp'));
  assert.equal(b.stats().rejected >= 2, true);
  // 조각난 문장(다른 연결): 한 연결 안에서는 이어 붙임
  got.length = 0;
  await new Promise((r) => { const k = net.connect(port, '127.0.0.1', async () => { k.write('obj 10 10 osc'); await wait(20); k.end('~ 440;'); }); k.on('close', r); });
  await wait(50);
  assert.deepEqual(got.flatMap((x) => x.statements), ['obj 10 10 osc~ 440']);
  // 바쁜 포트
  const other = createPdBridge({ deliver: () => {}, port });
  const busy = await other.open();
  assert.equal(busy.ok, false); assert.match(busy.detail, /쓰고 있어요/);
  await b.close();
  assert.equal(b.isOpen(), false);
  await assert.rejects(sendTcp(port, 'obj 1 1 a;'));
  // 앱이 직접 넣기
  got.length = 0;
  assert.equal(b.inject('obj 5 5 dac~;', 'ai-direct'), 1);
  assert.equal(got[0].source, 'ai-direct');
  assert.equal(b.inject('rm -rf /;'), 0);
});

function fakeUi() {
  const log = []; let objects = 3;
  return {
    log,
    ask: async (q) => { log.push(q.op); if (q.op === 'mark') return { ok: true, mark: 7, track: 't1', objects }; if (q.op === 'graph') return { ok: true, graph: JSON.stringify({ objects: [] }) }; if (q.op === 'revert') return { ok: q.mark === 7 }; return { ok: false }; },
    setObjects: (n) => { objects = n; },
  };
}

test('AI MCP Pd 직접 길: 허브 없음 → 같은 도구를 앱이 FUDI로 · 막는 도구 · 되돌리기', async () => {
  const port = await free(), got = [];
  const ui = fakeUi();
  const bridge = createPdBridge({ deliver: (x) => got.push(...x.statements), port });
  const m = createAiMcp({ pd: { bridge, ask: ui.ask }, node: () => ({ command: process.execPath }) });
  const p = await m.prepare();
  assert.equal(p.used, true);
  assert.ok(p.tools.includes('pd_read_canvas') && p.tools.includes('pd_create_object') && !p.tools.includes('pd_create_python_object'));
  assert.match(p.note, /Pure Data/); assert.match(p.note, /ids from 3/);
  assert.equal(bridge.isOpen(), true);
  const run = m._run(), av = run.servers;
  assert.equal(av.pd.route, 'direct'); assert.match(av.pd.why, /MCP 허브가 없어요/);
  let r = await m._call(run, av, 'pd_create_object', { type: 'osc~', args: ['440'], x: 10, y: 10 });
  assert.equal(r.isError, false); assert.deepEqual(got, ['obj 10 10 osc~ 440']);
  r = await m._call(run, av, 'pd_connect', { source_id: 3, source_outlet: 0, target_id: 2, target_inlet: 0 }); assert.equal(r.isError, false);
  r = await m._call(run, av, 'pd_send_message', { receiver: 'cw_x', atoms: ['3'] }); assert.equal(r.isError, false);
  assert.deepEqual(got.slice(1), ['connect 3 0 2 0', '__send cw_x 3']);
  r = await m._call(run, av, 'pd_create_object', { type: 'osc~; pd quit' }); assert.equal(r.isError, true); // 낱말 검사
  r = await m._call(run, av, 'pd_create_python_object', { name: 'x', code: 'import os' }); assert.equal(r.isError, true); assert.match(r.text, /허락되지 않은/);
  r = await m._call(run, av, 'pd_read_canvas', {}); assert.equal(r.isError, false);
  const last = await p.finish();
  assert.equal(bridge.isOpen(), false); // 부름이 끝나면 닫음
  assert.equal(last.writes.pd, 3);
  assert.equal(last.undo.pd, 7);
  const u = await m.undoLast();
  assert.match(u.detail, /Pd: 부름 전 패치로/);
  assert.deepEqual(ui.log.filter((x) => x === 'revert'), ['revert']);
});

test('AI MCP Pd 설치한 MCP 길: 도구 목록에서 허락된 것만 · 시작에 pd_init + 번호 맞춤 · project_dir 뺌', async () => {
  const port = await free(), calls = [];
  const ui = fakeUi(); ui.setObjects(13);
  const bridge = createPdBridge({ deliver: () => {}, port });
  const all = [...PD_TOOLS, 'pd_create_python_object', 'pd_update_python_script', 'pd_snapshot', 'pd_export_pd', 'pd_save_preset'];
  const hub = async (body) => { calls.push(body); if (body.list) return body.server === 'pd' ? { ok: true, tools: all, schemas: {} } : { ok: false, error: 'no' }; return { ok: true, text: `ok ${body.tool}`, isError: false }; };
  const m = createAiMcp({ hub, ensure: async () => ({ ok: false, detail: 'off' }), pd: { bridge, ask: ui.ask }, node: () => ({ command: process.execPath }) });
  const p = await m.prepare();
  const run = m._run(), av = run.servers;
  assert.equal(av.pd.route, 'installed-mcp');
  assert.ok(!av.pd.tools.includes('pd_create_python_object') && !av.pd.tools.includes('pd_snapshot') && !av.pd.tools.includes('pd_export_pd'));
  const resync = calls.find((c) => c.tool === 'pd_resync_index');
  // 진짜 서버는 인자를 params 하나로 받음(pydantic 모델 — PC 12판 'params Field required')
  assert.deepEqual(resync.args, { params: { next_index: 13 } });
  await m._call(run, av, 'pd_init', { project_dir: '/tmp/x' });
  assert.deepEqual(calls.at(-1).args, {});
  const r = await m._call(run, av, 'pd_create_object', { type: 'osc~', args: [220] });
  assert.equal(r.text, 'ok pd_create_object');
  assert.deepEqual(calls.at(-1).args, { params: { type: 'osc~', args: ['220'] } });
  // AI가 설치한 MCP 모양({ params })으로 보내도 두 번 감싸지 않음
  await m._call(run, av, 'pd_connect', { params: { source_id: 13, target_id: 14 } });
  assert.deepEqual(calls.at(-1).args, { params: { source_id: 13, target_id: 14 } });
  assert.equal((await m._call(run, av, 'pd_snapshot', {})).isError, true);
  await p.finish();
});

test('직접 길 FUDI 만들기: 인자 이름은 설치한 Pd MCP와 같음', () => {
  assert.deepEqual(pdDirectFudi('pd_create_message', { atoms: ['$1', '15'], x: 3, y: 4 }), { fudi: 'msg 3 4 $1 15;', creates: 1 });
  assert.equal(pdDirectFudi('pd_connect', { source_id: 1, target_id: 2 }).fudi, 'connect 1 0 2 0;');
  assert.equal(pdDirectFudi('pd_set_dsp', { on: false }).fudi, '__dsp 0;');
  assert.ok(pdDirectFudi('pd_send_message', { receiver: 'a b', atoms: ['1'] }).error);
});
