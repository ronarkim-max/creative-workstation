'use strict';
/**
 * SEMPORT(AI-EXT-01 묶음 3) — Pd MCP 도구 pd_port_maxpat: AI(또는 사람)가 Max 패치를 Pd로 옮길 때 **의미 계약과 함께** 받고, 넣으면 공통 조작 계층 거래 하나(사전 검사·되돌림).
 * 등급: 실제 엔진(VM 진짜 Pd pd-serve). 모델 호출 없음.
 */
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { DEFAULT_BIN } = require('./patch-control-pd.cjs');
const { createServer } = require('./pd-mcp-server.cjs');

const NOPD = fs.existsSync(process.env.PD_SERVE ?? DEFAULT_BIN) ? false : 'pd-serve 없음';
const FIX = (n) => fs.readFileSync(path.resolve(__dirname, `../integrations/pd-port/fixtures/${n}.maxpat`), 'utf8');
let srv;
const j = async (name, a) => { const r = await srv.callTool(name, a); return { ...JSON.parse(r.text), isError: r.isError }; };
after(async () => { await srv?.close(); });

test('pd_port_maxpat: 미리 보기 = 의미 계약 + Pd 글(캔버스 안 바뀜) · 넣기 = 거래 하나 → 진짜 Pd 사건 열이 Max 차례 · pd_undo 한 번에 빈 캔버스', { skip: NOPD }, async () => {
  srv = createServer();
  assert.ok(srv.tools.some((t) => t.name === 'pd_port_maxpat'));
  const pre = await j('pd_port_maxpat', { maxpat: FIX('event-order') });
  assert.equal(pre.ok, true); assert.equal(pre.applied, false);
  assert.match(pre.pd, /#X obj 20 46 t a a a;/);
  assert.equal(pre.semantic.overall, 'conditional');
  assert.ok(pre.semantic.notExact.every((i) => ['conditional', 'approximate', 'unsupported'].includes(i.level) && i.why));
  assert.equal(pre.eventOrder.filter((e) => e.action === 'trigger-inserted').length, 3);
  // 쓴 규칙의 기억(objects.json port_rules): 조건·반례·근거 시험 · 엔진 판이 같으니 판 차이 경고 없음
  const fan = pre.rules.find((x) => x.id === 'fan-out-order');
  assert.ok(fan && fan.conditions.length && fan.counterexamples.length && fan.evidence.tests.includes('app/tools/semport.test.ts'));
  assert.ok(!fan.revalidate.some((t) => /engine differs/.test(t)));
  assert.equal((await j('pd_get_state', {})).objects, 0);
  const put = await j('pd_port_maxpat', { maxpat: FIX('event-order'), apply: true });
  assert.equal(put.ok, true, JSON.stringify(put.tx?.errors)); assert.equal(put.applied, true);
  assert.deepEqual(put.after.broken, []);
  await srv.pd.log();
  await srv.pd.fudi('__send go 1;'); await srv.pd.fudi('__send go3 2;');
  assert.deepEqual((await srv.pd.log()).split('\n').filter(Boolean), ['B: 1', 'C: 1', 'A: 1', 'SUM: 4']);
  const u = await j('pd_undo', {}); assert.equal(u.ok, true); assert.equal(u.exact, true);
  assert.equal((await j('pd_get_state', {})).objects, 0);
});

test('pd_port_maxpat: 못 옮긴 상자가 있으면 넣기는 통째로 거절(이유와 목록) · 캔버스 그대로 · 깨진 글은 오류 보고', { skip: NOPD }, async () => {
  const tw = fs.readFileSync(path.resolve(__dirname, '../integrations/artworks/tidewell/max/tidewell_fdn.maxpat'), 'utf8');
  const pre = await j('pd_port_maxpat', { maxpat: tw });
  assert.equal(pre.ok, true); assert.equal(pre.semantic.overall, 'unsupported');
  assert.deepEqual(pre.unconverted.map((x) => x.max), ['udpreceive 7405']);
  assert.ok(pre.pairedCords === 8);
  assert.deepEqual(pre.rules.map((x) => x.id).sort(), ['fan-out-order', 'rule:gate 1→spigot', 'rule:line~-message', 'rule:line~→vline~', 'rule:tapin~→delwrite~', 'rule:tapout~(float)→delread~']);
  const put = await j('pd_port_maxpat', { maxpat: tw, apply: true });
  assert.equal(put.ok, false); assert.equal(put.applied, false); assert.match(put.why, /사전 검사/);
  assert.equal((await j('pd_get_state', {})).objects, 0);
  const bad = await j('pd_port_maxpat', { maxpat: '{"patcher": {"boxes": [' });
  assert.equal(bad.ok, false); assert.match(bad.why, /JSON/);
  assert.equal((await j('pd_port_maxpat', { maxpat: '' })).ok, false);
});

test('pd_port_maxpat: 되먹임 지연을 넣고 사람이 Pd 글로 지연 시간을 고치면(31.7 → 10) 진짜 Pd 메아리 간격이 그대로 바뀜', { skip: NOPD }, async () => {
  const put = await j('pd_port_maxpat', { maxpat: FIX('feedback-delay'), apply: true });
  assert.equal(put.ok, true, JSON.stringify(put.tx?.errors));
  const echoes = async () => {
    await srv.pd.fudi('__dsp 1;'); await srv.pd.fudi('__send imp bang;');
    const { left } = await srv.pd.render(48000 * 0.12); const on = [];
    for (let n = 0, from = 0; n < 3; n++) { let i = from; while (i < left.length && Math.abs(left[i]) <= 1e-3) i++; on.push(i); from = i + 200; }
    return on;
  };
  const a = await echoes();
  assert.ok(Math.abs(a[1] - a[0] - 31.7 * 48) <= 1, JSON.stringify(a));
  const g = await srv.pd.graph('pd-canvas'); const i = g.objects.findIndex((o) => /^delread~ /.test(o.text));
  const e = await j('pd_edit_object', { ref: i, text: g.objects[i].text.replace('31.7', '10') }); assert.equal(e.ok, true, JSON.stringify(e));
  await srv.pd.render(48000 * 0.2); // 앞 메아리가 잦아들게(0.5^k)
  const b = await echoes();
  assert.ok(Math.abs(b[1] - b[0] - 10 * 48) <= 1, JSON.stringify(b));
  assert.equal((await j('pd_undo', {})).ok, true); assert.equal((await j('pd_undo', {})).ok, true);
  assert.equal((await j('pd_get_state', {})).objects, 0);
});

// 11-26 독립 검토 항목 1: portMaxpat이 .pd 변환 보고를 돌려주고 --fudi 글을 따로 만들어, 하위 패치가 FUDI에서 max/p 자리가 돼도 앱 화면은 '의미 보존'이었다.
// 기대(고치기 전에 적음): 돌려준 글마다 그 글을 만든 변환의 보고가 붙음 — fudi(앱 안 Pd에 넣을 글)의 전체 등급·미지원 목록 = fudi 변환 결과 · ops·pd(MCP 넣기) = 그 변환 결과 · 앱 IPC는 fudi 쪽을 보임 · 두 모드가 다르면 다르다고 함.
const SUBPATCH = JSON.stringify({ patcher: { boxes: [
  { box: { id: 'obj-1', maxclass: 'newobj', text: 'p child', numinlets: 0, numoutlets: 0, patching_rect: [10, 10, 60, 22], patcher: { boxes: [{ box: { id: 'obj-1', maxclass: 'newobj', text: 'r test', numinlets: 0, numoutlets: 1, outlettype: [''], patching_rect: [10, 10, 50, 22] } }], lines: [] } } },
  { box: { id: 'obj-2', maxclass: 'newobj', text: 'print X', numinlets: 1, numoutlets: 0, patching_rect: [10, 60, 50, 22] } }], lines: [] } });
test('portMaxpat: 돌려준 글마다 그 글의 의미 계약 — 하위 패치는 앱 안 Pd 글(FUDI)에서 미지원, .pd·연산에서는 의미 보존 · 두 모드 차이를 숨기지 않음', () => {
  const { portMaxpat } = require('./pd-mcp-server.cjs');
  const r = portMaxpat(SUBPATCH, { fudi: true });
  assert.equal(r.ok, true, r.why);
  assert.match(r.fudi, /^obj 10 10 max\/p child;$/m);
  assert.equal(r.fudiSemantic.overall, 'unsupported');
  assert.deepEqual(r.fudiReport.unconverted.map((u) => u.max), ['p child']);
  assert.ok(r.fudiSemantic.notExact.some((i) => i.level === 'unsupported' && /1 boxes inside/.test(i.why)));
  // .pd·연산(MCP 넣기)은 하위 패치를 그대로 지음 → 의미 보존 — 그리고 그 보고가 그 연산을 만든 변환의 것
  assert.equal(r.semantic.overall, 'exact');
  assert.equal(r.report.output, 'ops'); assert.equal(r.fudiReport.output, 'fudi');
  assert.ok(r.ops.some((o) => o.op === 'create' && o.text === 'pd child'));
  assert.ok(r.ops.some((o) => o.canvas && o.text === 'receive test'));
  assert.match(r.pd, /#N canvas 0 50 640 480 child 0;/);
  assert.deepEqual(r.modes, { ops: 'exact', fudi: 'unsupported' });
});

test('cw:pd-port-maxpat(앱 화면 길): 보이는 의미 계약 = 글 칸에 넣을 FUDI를 만든 변환의 것 · 다른 모드 등급도 함께', async () => {
  const { setupPd } = require('./pd-main.cjs');
  const h = {}; const ipcMain = { handle: (ch, fn) => { h[ch] = fn; } };
  setupPd({ ipcMain, window: () => null, assertTrustedFrame: () => {} });
  const a = await h['cw:pd-port-maxpat']({}, { maxpat: SUBPATCH });
  assert.equal(a.ok, true, a.why);
  assert.match(a.fudi, /max\/p child/);
  assert.equal(a.semantic.overall, 'unsupported');
  assert.deepEqual(a.unconverted.map((u) => u.max), ['p child']);
  assert.ok(a.semantic.notExact.some((i) => i.max === 'p child' && i.level === 'unsupported'));
  assert.deepEqual(a.modes, { ops: 'exact', fudi: 'unsupported' });
  // 하위 패치 없는 fixture는 두 모드가 같음
  const b = await h['cw:pd-port-maxpat']({}, { maxpat: FIX('event-order') });
  assert.equal(b.semantic.overall, 'conditional'); assert.deepEqual(b.modes, { ops: 'conditional', fudi: 'conditional' });
});
