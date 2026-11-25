'use strict';
// PD-MCP-PORT-01 공통 조작 계층 시험: 단위(가짜 어댑터·Max 가짜 call) + 통합(진짜 Pure Data — pd-serve).
// pd-serve가 없으면 통합 시험은 이유와 함께 건너뜀(짓기: engine/puredata-lite/build-serve.sh — docs/working/PD_ENGINE_RUN_20261125.md).
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { runTx, preflight, connectProblem } = require('./patch-control.cjs');
const { PdServe, pdAdapter, DEFAULT_BIN } = require('./patch-control-pd.cjs');
const { maxAdapter } = require('./patch-control-max.cjs');
const { opsFromCode, opsFromCodeIsolated } = require('./patch-control-code.cjs');
const { createServer } = require('./pd-mcp-server.cjs');

const HAVE = fs.existsSync(DEFAULT_BIN);
const NOPD = HAVE ? false : `pd-serve 없음(${DEFAULT_BIN}) — build-serve.sh`;

/** 가짜 엔진(단위 시험): 상자 사양 표만 아는 어댑터 */
function fakeAdapter(model = { objects: [], connections: [] }) {
  const SPEC = { 'osc~': [2, 1, [1, 0], [1]], 'dac~': [2, 0, [1, 1], []], '*~': [2, 1, [1, 0], [1]], f: [2, 1, [0, 0], [0]], 'r': [0, 1, [], [0]] };
  return {
    engine: 'fake', caps: { ops: new Set(['create', 'delete', 'move', 'edit', 'connect', 'disconnect', 'send', 'dsp']), why: {} },
    async models() { return { main: model }; }, async canvasModel() { return null; },
    async specOf(text) { const s = SPEC[text.split(' ')[0]]; return s ? { ok: 1, cls: text.split(' ')[0], in: s[0], out: s[1], sigin: s[2], sigout: s[3] } : { ok: 0 }; },
  };
}

test('PD-MCP-PORT-01 사전 검사: 없는 상자·없는 출구·신호→제어 입구·없는 연결 끊기는 엔진에 닿기 전에 이유와 함께 거절', async () => {
  const ad = fakeAdapter();
  const ops = [{ op: 'create', id: 'o', text: 'osc~ 440' }, { op: 'create', id: 'g', text: '*~ 0.1' }, { op: 'create', id: 'x', text: 'nosuch~' },
    { op: 'connect', from: 'o', outlet: 1, to: 'g' }, { op: 'connect', from: 'o', to: 'g', inlet: 1 }, { op: 'disconnect', from: 'o', to: 'g' }, { op: 'connect', from: 'o', to: 'zz' }];
  const r = await preflight(ad, ops, await ad.models());
  assert.equal(r.state, null);
  assert.equal(r.errors.length, 5, r.errors.join('\n'));
  assert.match(r.errors.join('\n'), /nosuch~/); assert.match(r.errors.join('\n'), /출구 1 없음/); assert.match(r.errors.join('\n'), /신호 출구/); assert.match(r.errors.join('\n'), /끊을 연결/);
  assert.equal(connectProblem({ objects: [{ out: 1, sigout: [0] }, { in: 2, sigin: [1, 0] }] }, [0, 0, 1, 0]), '', '제어 → 신호 입구는 됨(Pd 규칙)');
  const shape = await runTx(ad, [{ op: 'connect', from: -1, to: 'a' }, { op: 'nope' }]);
  assert.equal(shape.ok, false); assert.equal(shape.errorCount, 2);
});

test('PD-MCP-PORT-01 Code Mode: 스크립트 → 연산 목록(엔진 중립) · 격리 프로세스는 파일 쓰기·무한 반복을 막음', async () => {
  const r = opsFromCode('const d = obj("dac~", 10, 300); for (const i of range(100)) { const o = obj("osc~ " + (100 + i)); connect(o, 0, d, i % 2); }');
  assert.equal(r.ops.length, 201);
  assert.deepEqual(r.ops[2], { op: 'connect', from: 'c1', outlet: 0, to: 'c0', inlet: 0 });
  const esc = await opsFromCodeIsolated('const p = obj.constructor("return process")(); p.mainModule.require("fs").writeFileSync("/tmp/pd-code-escape", "x");');
  assert.match(esc.error, /restricted|ERR_ACCESS_DENIED|Access/); assert.equal(fs.existsSync('/tmp/pd-code-escape'), false);
  const loop = await opsFromCodeIsolated('while (true) {}', { timeoutMs: 300 });
  assert.match(loop.error, /timed out/);
});

test('PD-MCP-PORT-01 Max 어댑터: 같은 연산 → 기존 maxmsp-mcp 도구(add_max_object·connect_max_objects, varname cwai_) · 중간 실패는 보상 연산으로 되돌림 · DSP는 못 함으로 알림', async () => {
  const calls = []; const boxes = [{ box: { id: 'obj-1', varname: 'human_dac', maxclass: 'newobj', text: 'dac~', numinlets: 2, numoutlets: 0, outlettype: [] } }]; const lines = [];
  const call = async (tool, args) => {
    calls.push([tool, args]);
    if (tool === 'get_objects_in_patch') return { text: JSON.stringify({ boxes, lines: lines.map(([s, o, d, i]) => ({ patchline: { source: [s, o], destination: [d, i] } })) }) };
    if (tool === 'add_max_object') boxes.push({ box: { id: `obj-${boxes.length + 1}`, varname: args.varname, text: [args.obj_type, ...args.args].join(' '), numinlets: 2, numoutlets: 1, outlettype: ['signal'] } });
    if (tool === 'remove_max_object') boxes.splice(boxes.findIndex((b) => b.box.varname === args.varname), 1);
    if (tool === 'connect_max_objects') lines.push([args.src_varname, args.outlet_idx, args.dst_varname, args.inlet_idx]);
    return { ok: true };
  };
  const ad = maxAdapter(call);
  const ok = await runTx(ad, [{ op: 'create', id: 'osc', text: 'cycle~ 440', x: 10, y: 10 }, { op: 'connect', from: 'osc', to: 0 }]);
  assert.equal(ok.ok, true, ok.errors.join());
  assert.deepEqual(calls.find((c) => c[0] === 'add_max_object')[1], { position: [10, 10], obj_type: 'cycle~', varname: 'cwai_osc', args: ['440'] });
  assert.deepEqual(calls.find((c) => c[0] === 'connect_max_objects')[1], { src_varname: 'cwai_osc', outlet_idx: 0, dst_varname: 'human_dac', inlet_idx: 0 });
  const nb = boxes.length;
  const bad = await runTx(ad, [{ op: 'create', id: 'a', text: 'cycle~ 1' }, { op: 'create', id: 'b', text: 'cycle~ 2' }], { faultAfter: 1 });
  assert.equal(bad.ok, false); assert.equal(bad.rollback.done, true); assert.equal(boxes.length, nb, '만든 것을 지워 되돌림');
  const dsp = await runTx(ad, [{ op: 'dsp', on: true }]);
  assert.match(dsp.errors[0], /Max는 dsp를 못 함/);
});

let pd, ad;
before(async () => { if (HAVE) { pd = new PdServe(); ad = pdAdapter(pd); await pd.ready; } });
after(async () => { if (pd) await pd.close(); });
const reset = async () => { await pd.load('pd-canvas', '#N canvas 0 50 480 320 canvas 0;\n'); await pd.fudi('__dsp 0;'); };

test('PD-MCP-PORT-01 진짜 Pd: 상자 100개 + 연결 100개를 거래 한 번으로 → 엔진 구조(GRAPH)·저장 글이 그대로', { skip: NOPD }, async () => {
  await reset();
  const ops = [{ op: 'create', id: 'out', text: 'dac~', x: 10, y: 3200 }];
  for (let i = 0; i < 99; i++) { ops.push({ op: 'create', id: `o${i}`, text: `osc~ ${100 + i}`, x: 10 + 70 * (i % 10), y: 10 + 30 * Math.floor(i / 10) }); ops.push({ op: 'connect', from: `o${i}`, to: 'out', inlet: i % 2 }); }
  ops.push({ op: 'connect', from: 'o0', to: 'o1', inlet: 0 }); // 100번째 연결: 신호 → 신호 입구
  const t0 = Date.now(); const r = await runTx(ad, ops); const ms = Date.now() - t0;
  assert.equal(r.ok, true, r.errors.join('\n'));
  assert.deepEqual(r.diff, { added: 100, removed: 0, moved: 0, edited: 0, connAdded: 100, connRemoved: 0 });
  const g = await pd.graph('pd-canvas');
  assert.equal(g.objects.length, 100); assert.equal(g.connections.length, 100);
  assert.ok(g.objects.every((o) => o.ok)); assert.equal(g.objects[r.created.o42].text, 'osc~ 142');
  assert.ok(g.connections.some((c) => c.join() === [r.created.o0, 0, r.created.o1, 0].join()));
  const saved = await pd.save(); assert.equal((saved.match(/#X connect/g) || []).length, 100);
  assert.ok(ms < 5000, `${ms}ms`);
});

test('PD-MCP-PORT-01 진짜 Pd: 잘못된 연결(신호 출구 → 제어 입구, 없는 입구)은 사전 거절 — 패치 바이트 그대로', { skip: NOPD }, async () => {
  await reset();
  await runTx(ad, [{ op: 'create', text: 'osc~ 440' }, { op: 'create', text: 'f' }]);
  const before = await pd.save();
  const r = await runTx(ad, [{ op: 'create', id: 'm', text: 'mtof' }, { op: 'connect', from: 0, to: 1 }, { op: 'connect', from: 'm', to: 1, inlet: 5 }]);
  assert.equal(r.ok, false); assert.equal(r.phase, 'check'); assert.equal(r.errorCount, 2);
  assert.equal(await pd.save(), before);
});

test('PD-MCP-PORT-01 진짜 Pd: 중간 실패 → 되돌림 후 원래 패치와 바이트 같음(하위 패치·배열 포함) · 사전 검사를 끈 잘못된 연결도 엔진 결과 비교로 잡아 되돌림', { skip: NOPD }, async () => {
  await reset();
  const base = await runTx(ad, [{ op: 'create', id: 'v', text: 'pd voice', x: 10, y: 10 }, { op: 'create', canvas: 'v', id: 'o', text: 'osc~ 220' }, { op: 'create', canvas: 'v', id: 'ou', text: 'outlet~' },
    { op: 'connect', canvas: 'v', from: 'o', to: 'ou' }, { op: 'create', id: 't', text: 'array define tab1 64' }, { op: 'create', id: 'd', text: 'dac~', x: 10, y: 80 }, { op: 'connect', from: 'v', to: 'd' }]);
  assert.equal(base.ok, true, base.errors.join('\n'));
  await pd.fudi('__send tab1 0 0.5 0.25 -1;');
  const original = await pd.save();
  assert.match(original, /#N canvas [^;]* voice 0;/); assert.match(original, /array define tab1 64/);
  const ops = []; for (let i = 0; i < 80; i++) ops.push({ op: 'create', id: `n${i}`, text: `+ ${i}` });
  ops.push({ op: 'delete', ref: 0 }, { op: 'move', ref: 2, x: 300, y: 300 });
  const r = await runTx(ad, ops, { faultAfter: 50 });
  assert.equal(r.ok, false); assert.equal(r.phase, 'rollback'); assert.deepEqual(r.rollback, { done: true, exact: true });
  assert.equal(await pd.save(), original);
  const loose = await runTx(ad, [{ op: 'create', text: 'f' }, { op: 'connect', from: 2, to: 3 }], { check: false });
  assert.equal(loose.ok, false); assert.match(loose.errors[0], /거절/); assert.equal(loose.rollback.exact, true);
  assert.equal(await pd.save(), original);
  assert.deepEqual((await pd.array('tab1')).slice(0, 3), [0.5, 0.25, -1], '배열 값 — 되돌림 전 그대로(배열 상자는 지우지 않았음)');
});

/** 사인 주파수(영점 교차) */
const freq = (x, rate) => { let z = 0; for (let k = 1; k < x.length; k++) if (x[k - 1] < 0 && x[k] >= 0) z++; return (z * rate) / x.length; };

test('PD-MCP-PORT-01 진짜 Pd: 실행 중 파라미터 수정(send 연산 — [r freq] → osc~)이 실제 소리 주파수를 바꾸고 · 지우기·옮기기·고치기는 제자리, 다른 상자 연결은 유지', { skip: NOPD }, async () => {
  await reset();
  const r = await runTx(ad, [{ op: 'create', id: 'r', text: 'r freq' }, { op: 'create', id: 'o', text: 'osc~ 440' }, { op: 'create', id: 'g', text: '*~ 0.5' }, { op: 'create', id: 'd', text: 'dac~' },
    { op: 'connect', from: 'r', to: 'o' }, { op: 'connect', from: 'o', to: 'g' }, { op: 'connect', from: 'g', to: 'd' }, { op: 'connect', from: 'g', to: 'd', inlet: 1 }, { op: 'dsp', on: true }]);
  assert.equal(r.ok, true, r.errors.join('\n'));
  await pd.render(4800);
  assert.ok(Math.abs(freq((await pd.render(48000)).left, 48000) - 440) <= 2);
  const s = await runTx(ad, [{ op: 'send', receiver: 'freq', atoms: [880] }]); assert.equal(s.ok, true);
  await pd.render(4800);
  assert.ok(Math.abs(freq((await pd.render(48000)).left, 48000) - 880) <= 2);
  // 고치기: *~ 0.5 → *~ 0.25 (끝으로 옮겨지고 연결 다시) · 옮기기 · 지우기([r freq])
  const e = await runTx(ad, [{ op: 'edit', ref: 2, text: '*~ 0.25' }, { op: 'move', ref: 3, x: 200, y: 200 }, { op: 'delete', ref: 0 }]);
  assert.equal(e.ok, true, e.errors.join('\n'));
  const g = await pd.graph();
  assert.deepEqual(g.objects.map((o) => o.text), ['osc~ 440', 'dac~', '*~ 0.25']);
  assert.deepEqual(g.connections.map((c) => c.join()).sort(), ['0,0,2,0', '2,0,1,0', '2,0,1,1']);
  assert.deepEqual([g.objects[1].x, g.objects[1].y], [200, 200]);
  const peak = Math.max(...(await pd.render(4800)).left.map(Math.abs));
  assert.ok(peak > 0.2 && peak < 0.3, `진폭 ${peak}`);
});

test('PD-MCP-PORT-01 FUDI만 되는 길(caps.rebuild): 지우기를 다시 짓기로 — 제자리 지우기와 같은 구조', { skip: NOPD }, async () => {
  await reset();
  const ops = [{ op: 'create', id: 'a', text: 'osc~ 1' }, { op: 'create', id: 'b', text: 'osc~ 2' }, { op: 'create', id: 'd', text: 'dac~' }, { op: 'connect', from: 'a', to: 'd' }, { op: 'connect', from: 'b', to: 'd', inlet: 1 }];
  assert.equal((await runTx(ad, ops)).ok, true); assert.equal((await runTx(ad, [{ op: 'delete', ref: 0 }])).ok, true); const native = await pd.graph();
  assert.deepEqual(native.connections, [[0, 0, 1, 1]]);
  await reset();
  const fo = pdAdapter(pd, { fudiOnly: true });
  assert.equal((await runTx(fo, ops)).ok, true); const d = await runTx(fo, [{ op: 'delete', ref: 0 }]); assert.equal(d.ok, true, d.errors.join());
  assert.deepEqual(await pd.graph(), native);
  assert.match((await runTx(fo, [{ op: 'move', ref: 0, x: 1, y: 1 }])).errors[0], /옮기기/);
});

test('PD-MCP-PORT-01 Pd MCP 서버: 호환 이름(pd_create_object·pd_connect) · pd_run_code 한 번에 상자 100·연결 100 · 실행 취소/다시 하기 바이트 같음', { skip: NOPD }, async () => {
  await reset();
  const srv = createServer({ pd });
  assert.ok(srv.tools.length >= 30);
  const j = async (name, a) => { const r = await srv.callTool(name, a); return { ...JSON.parse(r.text), isError: r.isError }; };
  const a = await j('pd_create_object', { params: { type: 'osc~', args: ['440'], x: 10, y: 10 } });
  const b = await j('pd_create_object', { type: 'dac~', x: 10, y: 60 });
  assert.deepEqual([a.index, b.index], [0, 1]);
  assert.equal((await j('pd_connect', { source_id: 0, source_outlet: 0, target_id: 1, target_inlet: 0 })).ok, true);
  const bad = await j('pd_create_object', { type: 'nosuchthing~' }); assert.equal(bad.isError, true); assert.match(bad.errors[0], /못 만듦/);
  const before = (await j('pd_save_patch', {})).text;
  const code = 'const mix = obj("+~", 400, 10); for (const i of range(99)) { const o = obj("osc~ " + (200 + i)); connect(o, 0, mix, i % 2); } connect(mix, 0, 1, 0);';
  const r = await j('pd_run_code', { code });
  assert.equal(r.ok, true, JSON.stringify(r.errors)); assert.equal(r.generatedOps, 200); assert.equal(r.diff.added, 100); assert.equal(r.diff.connAdded, 100);
  assert.ok(JSON.stringify(r).length < 4000, '답은 요약만');
  const st = await j('pd_get_state', {}); assert.deepEqual([st.objects, st.connections], [102, 101]);
  const after = (await j('pd_save_patch', {})).text;
  assert.deepEqual(await j('pd_undo', {}), { ok: true, exact: true, isError: false }); assert.equal((await j('pd_save_patch', {})).text, before);
  assert.deepEqual(await j('pd_redo', {}), { ok: true, exact: true, isError: false }); assert.equal((await j('pd_save_patch', {})).text, after);
  const pv = await j('pd_apply', { ops: [{ op: 'delete', ref: 0 }], dryRun: true }); assert.equal(pv.phase, 'preview'); assert.equal(pv.diff.removed, 1);
  assert.equal((await j('pd_get_state', {})).objects, 102, '미리 보기는 안 바꿈');
  assert.equal((await j('pd_snapshot', { params: { label: 'big' } })).ok, true);
  await j('pd_delete_object', { ref: 0 });
  assert.ok((await j('pd_diff', { from_ref: 'big' })).removed.includes('#X obj 10 10 osc~ 440;'));
  assert.deepEqual(await j('pd_restore', { ref: 'big' }), { ok: true, exact: true, isError: false });
  assert.equal((await j('pd_save_patch', {})).text, after);
});

test('PD-MCP-PORT-01 CLI: .pd 파일을 시작 패치로 열고 연산 JSON 적용 → 요약 + 진짜 소리(RMS 0.5/√2) · 파일은 읽기만', { skip: NOPD }, async () => {
  const { execFileSync } = require('node:child_process'); const os = require('node:os'); const path = require('node:path');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-cli-'));
  const pdFile = path.join(dir, 'start.pd'); const opsFile = path.join(dir, 'ops.json');
  fs.writeFileSync(pdFile, '#N canvas 0 50 450 300 12;\n#X obj 10 10 osc~ 440;\n#X obj 10 100 dac~;\n');
  fs.writeFileSync(opsFile, JSON.stringify([{ op: 'create', id: 'g', text: '*~ 0.5', x: 10, y: 50 }, { op: 'connect', from: 0, to: 'g' }, { op: 'connect', from: 'g', to: 1 }, { op: 'dsp', on: true }]));
  const out = execFileSync(process.execPath, [path.join(__dirname, 'pd-cli.cjs'), '--patch', pdFile, '--render', '0.5', '--save', opsFile], { encoding: 'utf8' });
  const [line, ...rest] = out.split('\n'); const r = JSON.parse(line);
  assert.equal(r.ok, true); assert.ok(Math.abs(r.render.rms - 0.5 / Math.SQRT2) < 1e-3, String(r.render.rms));
  assert.match(rest.join('\n'), /#X connect 0 0 2 0;\n#X connect 2 0 1 0;/);
  assert.equal(fs.readFileSync(pdFile, 'utf8'), '#N canvas 0 50 450 300 12;\n#X obj 10 10 osc~ 440;\n#X obj 10 100 dac~;\n', '원본 .pd는 그대로');
  fs.rmSync(dir, { recursive: true });
});

test('PD-MCP-PORT-01 진짜 Pd: 엔진이 바로잡는 글(440.0→440 · 빈칸 · $1 · 세미콜론 메시지)도 예상과 맞고, 저장 글 → 되돌림이 $1·세미콜론을 그대로 지킴', { skip: NOPD }, async () => {
  await reset();
  const r = await runTx(ad, [{ op: 'create', text: 'osc~ 440.0' }, { op: 'create', kind: 'msg', text: '$1 15' }, { op: 'create', kind: 'msg', text: String.raw`\; freq 880` }, { op: 'create', kind: 'text', text: 'two   spaces' }, { op: 'create', kind: 'msg', text: '1.50 2' }]);
  assert.equal(r.ok, true, r.errors.join('\n'));
  const texts = (await pd.graph()).objects.map((o) => o.text);
  assert.deepEqual(texts, ['osc~ 440', String.raw`\$1 15`, String.raw`\; freq 880`, 'two spaces', '1.5 2']);
  const saved = await pd.save();
  assert.equal(await pd.text('LOAD', `pd-canvas\n${saved}`), ''); assert.equal(await pd.save(), saved, 'LOAD가 \\$1을 0으로 바꾸지 않음');
  assert.equal((await pd.log()).includes('argument number out of range'), false);
});

test('PD-INTEG INTROSPECT(한 바이너리): 조작 중인 pd-serve에서 실제 DSP 순서·객체별 CPU·프로브 채널 → 끝나면 원래 그리기 그대로', { skip: NOPD }, async () => {
  const pd = new PdServe();
  try {
    const ad = pdAdapter(pd);
    const r = await runTx(ad, [{ op: 'create', id: 'o', text: 'osc~ 440' }, { op: 'create', id: 'g', text: '*~ 0.25' }, { op: 'create', id: 'd', text: 'dac~' },
      { op: 'create', id: 'p', text: 'dac~ 3' }, { op: 'connect', from: 'o', to: 'g' }, { op: 'connect', from: 'g', to: 'd' }, { op: 'connect', from: 'o', to: 'p' }, { op: 'dsp', on: true }]);
    assert.equal(r.ok, true, JSON.stringify(r.errors));
    const before = await pd.render(256);
    const { report, channels } = await pd.introspect(0.1, 3);
    assert.equal(report.engine, 'pd-serve-instrumented');
    assert.deepEqual(report.dspOrder, ['0', '3', '1', '2'], 'Pd가 실제로 정한 순서(osc~ → dac~3 탭 → *~ → dac~)');
    assert.equal(report.objects.length, 4); assert.ok(report.objects.every((o) => o.calls >= report.frames / 64 && o.calls % (report.frames / 64) === 0), '상자마다 블록마다(perform 칸 수만큼) 시간 잼');
    assert.ok(Math.abs(Math.max(...channels[0]) - 0.25) < 1e-3 && Math.abs(Math.max(...channels[2]) - 1) < 1e-3, '3번 채널 = osc~ 탭');
    const after = await pd.render(256); // 계측이 꺼지고 2채널·DSP 켜짐으로 돌아감
    assert.ok(Math.abs(Math.max(...after.left) - Math.max(...before.left)) < 1e-3);
    const g = await pd.graph(); assert.equal(g.objects.length, 4, '계측이 패치를 바꾸지 않음');
  } finally { await pd.close(); }
});
