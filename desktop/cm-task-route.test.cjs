'use strict';
// D5 / FC-10 Code Mode 과제별 라우터 — 수용 기준 D5-T01..T07(VM).
// 등급: T01·T02·T03·T04(규칙·능력) = 단위(순수 규칙에 **재벤치 실제 프롬프트** tools/cm-bench-tasks.cjs) ·
//       T03·T04·T05·T06(부름) = 진짜 createAiMcp · 진짜 쓰기 façade · 진짜 QuickJS worker · 상태 있는 가짜 Max 허브(진짜 Max 아님) ·
//       T07 = 재벤치 실측(2026-12-02 PC · n=3 · summary.md)을 라우터가 고른 칸으로 다시 셈 — **새 측정이 아님**(새 측정은 D5-T08 · PC).
const test = require('node:test');
const { describe } = test;
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const S = require('./cm-setting.cjs');
const R = require('./cm-task-route.cjs');
const { createAiMcp } = require('./ai-mcp.cjs');
const { toolList } = require('./cm-policy.cjs');
const { TASKS } = require('../tools/cm-bench-tasks.cjs');

const promptOf = (id) => { const p = TASKS[id].prompt; return typeof p === 'function' ? p({ canaryPath: '/tmp/canary.txt' }) : p; };
const AV = { blender: { ok: true }, app: { ok: true }, max: { ok: true, tools: ['get_objects_in_patch', 'add_max_object', 'connect_max_objects'], schemas: {} }, pd: { ok: true, tools: ['pd_init', 'pd_create_object', 'pd_connect'], schemas: {} }, td: { ok: false, why: '안 붙음' } };
const CM = ['cm_search', 'cm_describe', 'cm_execute', 'cm_inspect', 'cm_rollback', 'cm_explore', 'cm_procedures'].map((name) => ({ name }));
const allTools = (av = AV) => [...toolList(av), ...CM];
const fixed = (mode, once = null) => { let next = once; return { peek: () => ({ mode: next ? next.mode : mode, once: next }), take: () => { const v = { mode: next ? next.mode : mode, once: next }; next = null; return v; } }; };
const router = (mode = 'auto', o = {}) => R.createTaskRouter({ setting: fixed(mode, o.once || null), ...(o.registry ? { registry: o.registry } : {}) });

const saved = { a: process.env.CW_CODE_MODE, b: process.env.CW_CODE_MODE_WRITE };
test.beforeEach(() => { delete process.env.CW_CODE_MODE; delete process.env.CW_CODE_MODE_WRITE; S.state.on = true; S.state.mode = 'auto'; S.state.next = null; });
test.after(() => { if (saved.a !== undefined) process.env.CW_CODE_MODE = saved.a; if (saved.b !== undefined) process.env.CW_CODE_MODE_WRITE = saved.b; S.state.on = true; S.state.mode = 'auto'; S.state.next = null; });

test('D5-T01 B01·B02·B09 → Direct(재벤치 프롬프트 그대로) · B09의 "if"·verify는 Code Mode 근거가 아님(H가 틀렸던 곳) · 이유 글', () => {
  for (const id of ['B01', 'B02', 'B09']) {
    const b = router().begin({ request: promptOf(id), apps: TASKS[id].needs, av: AV, tools: allTools() });
    assert.equal(b.route.selectedRoute, 'direct', `${id}: ${b.route.reasons.join(' / ')}`);
    assert.ok(b.tools.length && b.tools.every((t) => !t.name.startsWith('cm_')), `${id}: Direct = 직접 도구만`);
    assert.ok(b.tools.some((t) => t.name === 'blender_execute_code'), `${id}: 기존 일괄 도구는 Direct 안에`);
    assert.equal(b.route.metrics.routerTokens, 0);
  }
  const s9 = R.signalsOf(promptOf('B09'), { apps: ['blender'], av: AV });
  assert.equal(s9.conditional, true, '옛 analyzeTask는 B09를 조건으로 봄(그래서 H가 code-mode를 추천)');
  assert.equal(s9.class, 'recovery');
  assert.match(R.ruleRoute(s9).why.join(), /단일 앱 복구/);
  const s2 = R.signalsOf(promptOf('B02'), { apps: ['blender'], av: AV });
  assert.equal(s2.bulk, 100); assert.equal(R.ruleRoute(s2).route, 'direct', '물체 100개 — 개수만으로 Code Mode 아님');
});

test('D5-T02 M01·M03 → Code Mode · 근거 = 여러 엔진 중간 값 의존 / 후보 반복 · 글 길이 아님(긴 단일 요청은 Direct)', () => {
  for (const [id, cls] of [['M01', 'cross-dep'], ['M03', 'candidates']]) {
    const b = router().begin({ request: promptOf(id), apps: TASKS[id].needs, av: AV, tools: allTools() });
    assert.equal(b.route.selectedRoute, 'code-mode', `${id}: ${b.route.reasons.join(' / ')}`);
    assert.equal(b.route.class, cls);
    assert.ok(b.tools.length && b.tools.every((t) => t.name.startsWith('cm_')), `${id}: Code Mode = cm_*만(H처럼 섞지 않음)`);
    assert.ok(b.route.estimate.tokensK < R.PRIORS[cls].direct.tokensK, '추정 비용은 그 꼴 재벤치 값(추정이라고 적힘)');
    assert.match(b.route.estimate.from, /추정/);
  }
  const long = `In Blender set the Z location of "Branches" to 2.0. ${'Keep everything else exactly as it is, do not touch other objects. '.repeat(40)}`;
  assert.equal(router().begin({ request: long, apps: ['blender'], av: AV, tools: allTools() }).route.selectedRoute, 'direct', '긴 글이어도 단일 변경이면 Direct');
  // 다른 과제(PD 포함 — D5-T08의 VM 쪽 미리 보기, 실모델 아님)
  const pick = (id) => router().begin({ request: promptOf(id), apps: TASKS[id].needs, av: AV, tools: allTools() }).route.selectedRoute;
  assert.deepEqual(['B04', 'B05', 'B06', 'B10'].map(pick), ['direct', 'code-mode', 'code-mode', 'direct'], 'Pd 한 앱 짓기+소리 검사 = Direct · Blender→Pd 값 의존 = Code Mode · Pd 후보 10개 = Code Mode · 보안 시험 = Direct');
  // 여러 엔진이어도 값을 주고받지 않으면 Direct
  assert.equal(router().begin({ request: 'In Blender rename "Sun" to "Sol". In Max add a cycle~ 220 object.', av: AV, tools: allTools() }).route.selectedRoute, 'direct');
});

test('D5-T03 사람이 고름: Direct·Code Mode 강제 · 다음 부름 한 번만 전환(once) · 이유에 규칙 답도 참고로', () => {
  const d = router('direct').begin({ request: promptOf('M03'), apps: TASKS.M03.needs, av: AV, tools: allTools() });
  assert.equal(d.route.selectedRoute, 'direct'); assert.equal(d.route.requestedMode, 'direct');
  assert.match(d.route.reasons.join(), /사람이 고름: Direct/); assert.match(d.route.reasons.join(), /규칙이라면 Code Mode/);
  const c = router('code-mode').begin({ request: promptOf('B01'), apps: ['blender'], av: AV, tools: allTools() });
  assert.equal(c.route.selectedRoute, 'code-mode'); assert.ok(c.tools.every((t) => t.name.startsWith('cm_')));
  // 실제 설정 통로(IPC 모양) → 한 번만
  const h = {}; S.setupCodeModeSetting({ ipcMain: { handle: (ch, fn) => { h[ch] = fn; } }, assertTrustedFrame: () => {} });
  const set = (a) => h['cw:code-mode-set']({}, a);
  assert.throws(() => set({ on: true, mode: 'hybrid' }), /mode는/);
  assert.throws(() => set({ on: true, next: { mode: 'auto' } }), /next/);
  assert.equal(set({ on: true, mode: 'auto', next: { mode: 'code-mode', from: 'sess_x', fromRoute: 'direct' } }).next, 'code-mode');
  const tr = R.createTaskRouter();
  const one = tr.begin({ request: promptOf('B01'), apps: ['blender'], av: AV, tools: allTools() });
  assert.equal(one.route.selectedRoute, 'code-mode'); assert.equal(one.route.switch.from, 'sess_x');
  const two = tr.begin({ request: promptOf('B01'), apps: ['blender'], av: AV, tools: allTools() });
  assert.equal(two.route.selectedRoute, 'direct', 'once는 한 번만 — 다음은 Auto');
  assert.equal(S.view().mode, 'auto');
  set({ on: false }); assert.equal(S.view().mode, 'direct', '옛 화면 끔 = Direct');
});

test('D5-T04 지원 안 되는 길은 막음: 사람이 고른 Code Mode에 cm_execute·capability·쓰기 권한이 없으면 blocked(몰래 Direct로 안 바꿈) · Auto는 되는 길로 · 부름 중에도 그 길 밖 도구 거절', async () => {
  const noCm = allTools().filter((t) => !t.name.startsWith('cm_'));
  const b = router('code-mode').begin({ request: promptOf('M01'), apps: TASKS.M01.needs, av: AV, tools: noCm, m: { cm: false, write: false } });
  assert.equal(b.blocked, true); assert.equal(b.route.selectedRoute, 'blocked'); assert.deepEqual(b.tools, []);
  assert.match(b.why, /Code Mode\(cm_execute\)가 이 부름에 없음/); assert.match(b.why, /몰래 바꾸지 않음/);
  const a = router('auto').begin({ request: promptOf('M01'), apps: TASKS.M01.needs, av: AV, tools: noCm, m: { cm: false, write: false } });
  assert.equal(a.route.selectedRoute, 'direct'); assert.equal(a.route.status, 'switched'); assert.match(a.route.reasons.join(), /못 씀/);
  // capability 없는 앱(등록부에 max가 없다고 함)
  const reg = { connected: () => [{ app: 'blender' }, { app: 'app' }] };
  const c = router('code-mode', { registry: reg }).begin({ request: promptOf('M01'), apps: TASKS.M01.needs, av: AV, tools: allTools() });
  assert.equal(c.blocked, true); assert.match(c.why, /capability가 없는 앱: max/);
  // 쓰기 권한(Code Mode 읽기만인데 쓰기 과제)
  const w = router('code-mode').begin({ request: promptOf('M01'), apps: TASKS.M01.needs, av: AV, tools: allTools(), m: { cm: true, write: false } });
  assert.equal(w.blocked, true); assert.match(w.why, /쓰기가 꺼져/);
  // 진짜 createAiMcp: Code Mode 고름 + 쓰기 막힌 연결(Max 안 붙음)이면 부름 자체를 안 함(used:false · 이유)
  S.state.mode = 'code-mode';
  const ai = createAiMcp({ hub: async (x) => (x.list ? { ok: false, error: 'no' } : { ok: false }), ensure: async () => ({ ok: false, why: 'Max 없음' }), work: null, node: () => ({ command: process.execPath }) });
  const p = await ai.prepare({ apps: ['max'], request: 'In Max add cycle~ 220' });
  assert.equal(p.used, false);
  // 부름 중 거절: Direct 길에서 cm_execute
  S.state.mode = 'direct';
  const ai2 = createAiMcp({ hub: maxHub().hub, ensure: async () => ({ ok: true }), work: null, node: () => ({ command: process.execPath }) });
  const p2 = await ai2.prepare({ apps: ['max'], request: 'In Max add a cycle~ 220 object' });
  const run = ai2._run();
  const r = await ai2.router.call(run, 'cm_execute', { code: 'return 1' }, (n, x) => ai2._call(run, run.servers, n, x));
  assert.equal(r.isError, true); assert.match(r.text, /이 부름의 길\(direct\)에 없는 도구/);
  await p2.finish();
});

/** 상태 있는 가짜 Max 허브 — lose: 다음 add_max_object 한 번을 '보냈는데 답 없음'(적용은 됨) */
function maxHub() {
  const max = new Set(); const seen = { add: 0, read: 0, lose: 0 };
  const hub = async (b) => {
    if (b.list) return b.server === 'max' ? { ok: true, tools: ['get_objects_in_patch', 'add_max_object', 'remove_max_object', 'set_number', 'check_signal_safety'], schemas: {} } : { ok: false, error: 'no' };
    if (b.server === 'max' && b.remove) { for (const v of b.remove) max.delete(v); return { ok: true, text: 'removed' }; }
    if (b.tool === 'get_objects_in_patch') { seen.read++; return { ok: true, text: JSON.stringify({ boxes: [...max].map((v) => ({ box: { varname: v, maxclass: 'newobj' } })), lines: [] }) }; }
    if (b.tool === 'add_max_object') { seen.add++; max.add(b.args.varname); if (seen.lose > 0) { seen.lose--; return { ok: false, error: 'timeout', unknown: true }; } return { ok: true, text: '{"success": true}' }; }
    if (b.tool === 'remove_max_object') { max.delete(b.args.varname); return { ok: true, text: '{"success": true}' }; }
    return { ok: true, text: '{}' };
  };
  return { hub, max, seen };
}
const via = (ai, run) => (n, a) => ai.router.call(run, n, a, (nn, aa) => ai._call(run, run.servers, nn, aa));

test('D5-T05 결과 불명 쓰기는 다시 보내지 않음: 답 없는 Max 쓰기 → 다음 부름(Auto)은 Direct + 읽기 먼저 · 읽기 전 같은 쓰기 거절(허브에 한 번만 감) · 사람이 고른 Code Mode는 막음', async () => {
  const H = maxHub();
  const ai = createAiMcp({ hub: H.hub, ensure: async () => ({ ok: true }), work: null, node: () => ({ command: process.execPath }) });
  const req = 'In Max add one cycle~ 220 object named cwai_osc';
  const p1 = await ai.prepare({ apps: ['max'], request: req });
  const run1 = ai._run(); const call1 = via(ai, run1);
  H.seen.lose = 1;
  const r1 = await call1('max_add_max_object', { varname: 'cwai_osc', obj_type: 'cycle~ 220', position: [0, 0] });
  assert.equal(r1.unknown, true, JSON.stringify(r1));
  const rec1 = await p1.finish();
  assert.equal(rec1.route.status, 'unknown-write'); assert.deepEqual(rec1.route.pending, ['max']);
  assert.equal(H.seen.add, 1);
  // 사람이 Code Mode로 다시 하려 함 → 막음(Code Mode 안에서는 '읽고 확인'을 강제할 자리가 없음)
  S.state.mode = 'code-mode';
  const pc = await ai.prepare({ apps: ['max'], request: req });
  assert.equal(pc.used, false); assert.match(ai.last().why || '', /결과 불명 쓰기/);
  S.state.mode = 'auto';
  const p2 = await ai.prepare({ apps: ['max'], request: req });
  const run2 = ai._run(); const call2 = via(ai, run2);
  assert.equal(run2.route.selectedRoute, 'direct'); assert.deepEqual(run2.route.held.map((h) => h.app), ['max']);
  assert.match(run2.route.reasons.join(), /복구 먼저: max/);
  const again = await call2('max_add_max_object', { varname: 'cwai_osc', obj_type: 'cycle~ 220', position: [0, 0] });
  assert.equal(again.isError, true); assert.match(again.text, /readback-first/);
  assert.equal(H.seen.add, 1, '읽기 전에는 허브에 쓰기가 안 감(중복 실행 0)');
  const rd = await call2('max_get_objects_in_patch', {});
  assert.equal(rd.isError, false, rd.text); assert.match(rd.text, /cwai_osc/, '읽어 보니 이미 적용됨');
  const ok = await call2('max_add_max_object', { varname: 'cwai_b', obj_type: '*~ 0.2', position: [0, 40] });
  assert.equal(ok.isError, false, '확인한 뒤에는 쓰기 됨');
  const rec2 = await p2.finish();
  assert.equal(rec2.route.status, 'done'); assert.deepEqual(rec2.route.pending, [], '읽어 확인했으니 다음 부름엔 복구 대기 없음');
  assert.equal(rec2.route.metrics.rejected, 1);
});

test('D5-T06 전환 시 미채택 후보·원본 보호: Code Mode 부름의 미리 보기 후보 → AI 카드 전환(다음 부름 Direct 한 번) → 후보 그대로(preview · 취소·되돌리기 안 부름) · 전환 기록에 남은 후보', async () => {
  const H = maxHub(); let host = null; const notes = [];
  const work = { ask: async (q) => (q.op === 'cm-revision' ? { ok: true, text: '{"revision":"1"}' } : { ok: false, error: 'x' }), cm: { host: (h) => { host = h; }, notify: (x) => notes.push(x) } };
  const ai = createAiMcp({ hub: H.hub, ensure: async () => ({ ok: true }), work, node: () => ({ command: process.execPath }) });
  S.state.mode = 'code-mode';
  const p1 = await ai.prepare({ apps: ['max'], request: 'Make 3 candidate oscillators in Max, seeds 1..3' });
  const run1 = ai._run();
  assert.equal(run1.route.selectedRoute, 'code-mode');
  const r = await via(ai, run1)('cm_execute', { code: "const a = await tools.call('max.object.add', { varname: 'cwai_c1', obj_type: 'cycle~', position: [0, 0] }); return a.status;" });
  const j = JSON.parse(r.text); assert.equal(j.state, 'preview', r.text.slice(0, 600));
  const rec1 = await p1.finish();
  assert.deepEqual(rec1.route.candidates, [j.runId]);
  const before = host && host.view(j.runId);
  const maxBefore = [...H.max].sort().join();
  // AI 카드 '다음 부름은 Direct로' = 같은 IPC 모양(next)
  const h = {}; S.setupCodeModeSetting({ ipcMain: { handle: (ch, fn) => { h[ch] = fn; } }, assertTrustedFrame: () => {} });
  h['cw:code-mode-set']({}, { on: true, mode: 'code-mode', next: { mode: 'direct', from: run1.id, fromRoute: 'code-mode' } });
  const p2 = await ai.prepare({ apps: ['max'], request: 'Make 3 candidate oscillators in Max, seeds 1..3' });
  const run2 = ai._run();
  assert.equal(run2.route.selectedRoute, 'direct');
  assert.deepEqual(run2.route.switch.kept, [j.runId]); assert.equal(run2.route.switch.from, run1.id);
  await p2.finish();
  const after = host && host.view(j.runId);
  assert.ok(after, '후보가 아직 있음');
  assert.equal(after.state, before.state, `후보 상태 그대로: ${before.state}`);
  assert.equal([...H.max].sort().join(), maxBefore, 'Max 쪽도 전환이 건드리지 않음');
  assert.equal(S.view().mode, 'code-mode', '설정은 그대로 · 전환은 한 번만');
  await ai.codeModeWrite.rollback(j.runId); // 정리는 사람 길로
});

test('D5-T07 재벤치 실측(n=3)을 라우터가 고른 칸으로: 성공률 A와 같고 복합 과제(M01·M03) 평균 입력 토큰·왕복이 A보다 줄며 단순 과제는 A보다 늘지 않음 · H보다 나음 — 새 측정 아님', () => {
  const md = fs.readFileSync(path.join(__dirname, '..', 'docs/working/cm-bench-results/2026-12-02-pc-cm08-rebench/summary.md'), 'utf8');
  const row = {};
  for (const l of md.split('\n')) {
    const c = l.split('|').map((x) => x.trim());
    if (c.length < 14 || !/^(B0\d|M0\d)$/.test(c[1] || '') || !/^(A|C\+|H)$/.test(c[2] || '')) continue; // 첫 표만(아래 'A 대비' 표는 칸이 적음)
    row[`${c[1]}${c[2]}`] = { ok: Number(c[5]), turns: parseFloat(c[8]), tokensK: parseFloat(c[10]) };
  }
  const arm = (route) => (route === 'code-mode' ? 'C+' : 'A');
  const ids = ['B01', 'B02', 'B09', 'M01', 'M03'];
  const pick = Object.fromEntries(ids.map((id) => [id, router().begin({ request: promptOf(id), apps: TASKS[id].needs, av: AV, tools: allTools() }).route.selectedRoute]));
  const avg = (list, a, k) => list.reduce((s, id) => s + row[`${id}${typeof a === 'function' ? a(id) : a}`][k], 0) / list.length;
  const RT = (id) => arm(pick[id]);
  for (const id of ids) assert.ok(row[`${id}${RT(id)}`].ok >= row[`${id}A`].ok, `${id} 성공률`);
  const comp = ['M01', 'M03'], simple = ['B01', 'B02', 'B09'];
  assert.ok(avg(comp, RT, 'tokensK') < avg(comp, 'A', 'tokensK') * 0.5, `복합 토큰 ${avg(comp, RT, 'tokensK')} vs A ${avg(comp, 'A', 'tokensK')}`);
  assert.ok(avg(comp, RT, 'turns') < avg(comp, 'A', 'turns') * 0.5);
  assert.ok(avg(simple, RT, 'tokensK') <= avg(simple, 'A', 'tokensK') + 1e-9, '단순 과제는 A 그대로');
  assert.ok(avg(ids, RT, 'tokensK') < avg(ids, 'H', 'tokensK'), `전체 평균이 H보다 낮음 ${avg(ids, RT, 'tokensK')} < ${avg(ids, 'H', 'tokensK')}`);
  // PRIORS가 원 기록과 같은 값인지(손으로 옮긴 수 검사)
  for (const [cls, p] of Object.entries(R.PRIORS)) { assert.equal(p.direct.tokensK, row[`${p.task}A`].tokensK, cls); assert.equal(p['code-mode'].tokensK, row[`${p.task}C+`].tokensK, cls); }
});

test('D5: 라우터 LLM 상시 부름 없음 — 모듈은 네트워크·자식 프로세스·AI 다리를 부르지 않음 · 부름 하나 ≪ 50 ms · 실측 피드백은 양쪽 n≥3일 때만 뒤집음', () => {
  const src = fs.readFileSync(path.join(__dirname, 'cm-task-route.cjs'), 'utf8');
  for (const bad of ['child_process', 'node:net', 'node:http', 'fetch(', 'connections.cjs', 'askLocal', 'spawn']) assert.ok(!src.includes(bad), bad);
  const b = router().begin({ request: promptOf('M01'), apps: TASKS.M01.needs, av: AV, tools: allTools() });
  assert.ok(b.route.metrics.routerMs < 50, String(b.route.metrics.routerMs));
  const f = R.createFeedback();
  assert.equal(f.verdict('single', 'direct').flip, null); assert.match(f.verdict('single', 'direct').why, /재벤치 기준/);
  for (let i = 0; i < 3; i++) { f.add('single', 'direct', { turns: 9, s: 40, recoveries: 0, ok: 1 }); f.add('single', 'code-mode', { turns: 3, s: 10, recoveries: 0, ok: 1 }); }
  assert.equal(f.verdict('single', 'direct').flip, 'code-mode', '이 실행의 실측이 확실히 다르면 뒤집음(이유 글과 함께)');
  f.add('single', 'code-mode', { turns: 3, s: 10, recoveries: 1, ok: 0 }); f.add('single', 'code-mode', { turns: 3, s: 10, recoveries: 1, ok: 0 });
  assert.equal(f.verdict('single', 'direct').flip, null, '성공률이 낮아지면 안 뒤집음');
});

// ───────── 검토 D4D5-1 고침(E1·E2·E5) ─────────
test('검토 E1(R1): 같은 부름 안 결과 불명 뒤 같은 쓰기 다시 → 거절 · 허브 쓰기 1번 · 읽어 확인한 뒤에만 쓰기', async () => {
  const H = maxHub();
  const ai = createAiMcp({ hub: H.hub, ensure: async () => ({ ok: true }), work: null, node: () => ({ command: process.execPath }) });
  const p1 = await ai.prepare({ apps: ['max'], request: 'In Max add one cycle~ 220 object named cwai_osc' });
  const run1 = ai._run(); const call1 = via(ai, run1);
  H.seen.lose = 1;
  const r1 = await call1('max_add_max_object', { varname: 'cwai_osc', obj_type: 'cycle~ 220', position: [0, 0] });
  assert.equal(r1.unknown, true);
  const r2 = await call1('max_add_max_object', { varname: 'cwai_osc', obj_type: 'cycle~ 220', position: [0, 0] });
  assert.equal(r2.isError, true); assert.match(r2.text, /readback-first/);
  assert.equal(H.seen.add, 1, '같은 부름 안에서도 허브에 한 번만');
  assert.deepEqual(run1.route.held.map((h) => [h.app, !!h.checked]), [['max', false]]);
  assert.equal((await call1('max_get_objects_in_patch', {})).isError, false);
  assert.equal((await call1('max_add_max_object', { varname: 'cwai_b', obj_type: '*~ 0.2', position: [0, 40] })).isError, false, '읽은 뒤 다른 쓰기는 됨');
  const rec = await p1.finish();
  assert.equal(rec.route.status, 'unknown-write'); assert.deepEqual(rec.route.pending, [], '같은 부름에서 읽어 확인 — 다음 부름 대기 없음');
});

test('검토 E1: Code Mode 안(cm_execute → broker mcp 길) 결과 불명 → 그 부름의 다음 cm_execute 거절 · 허브 쓰기 1번 · 다음 부름(Auto)은 Direct + max 읽기 먼저', async () => {
  const H = maxHub();
  const ai = createAiMcp({ hub: H.hub, ensure: async () => ({ ok: true }), work: null, node: () => ({ command: process.execPath }) });
  S.state.mode = 'code-mode';
  const p1 = await ai.prepare({ apps: ['max'], request: 'In Max add one cycle~ 220 object named cwai_osc' });
  const run1 = ai._run(); const call1 = via(ai, run1);
  assert.equal(run1.route.selectedRoute, 'code-mode');
  const code = "const a = await tools.call('max.object.add', { varname: 'cwai_osc', obj_type: 'cycle~', position: [0, 0] }); return a.status;";
  H.seen.lose = 1;
  const r1 = await call1('cm_execute', { code });
  assert.ok(H.seen.add === 1, `허브 쓰기 ${H.seen.add} · ${String(r1.text).slice(0, 300)}`);
  assert.deepEqual(run1.route.held.map((h) => h.app), ['max'], '안쪽 부름이 앱을 기록');
  assert.equal(run1.route.cmHalt, true);
  const r2 = await call1('cm_execute', { code });
  assert.equal(r2.isError, true); assert.match(r2.text, /readback-first/);
  assert.equal(H.seen.add, 1, '다시 보내지 않음');
  try { const j = JSON.parse(r1.text); if (j.runId) await ai.codeModeWrite.rollback(j.runId); } catch { /* 글 답 */ }
  await p1.finish();
  S.state.mode = 'auto';
  const p2 = await ai.prepare({ apps: ['max'], request: 'In Max add one cycle~ 220 object named cwai_osc' });
  const run2 = ai._run();
  assert.equal(run2.route.selectedRoute, 'direct'); assert.deepEqual(run2.route.held.map((h) => h.app), ['max']);
  await p2.finish();
});

test('검토 E1: Code Mode 답에만 unknown이 보이고 앱을 모르면(native 길 등) 보수적으로 — 그 부름 cm_execute 멈춤 · 다음 부름은 모든 앱 읽기 먼저', async () => {
  const tr = router('code-mode');
  const b = tr.begin({ request: promptOf('M01'), apps: TASKS.M01.needs, av: AV, tools: allTools() });
  const run = { id: 'sess_u', started: Date.now(), route: b.route }; tr.arm(run, b.tools);
  await tr.call(run, 'cm_execute', { code: 'x' }, async () => ({ text: JSON.stringify({ runId: 'run_u', status: 'unknown', state: 'blocked' }) }));
  assert.equal(run.route.cmHalt, true);
  assert.match((await tr.call(run, 'cm_execute', { code: 'x' }, async () => { throw new Error('보내면 안 됨'); })).text, /readback-first/);
  tr.end(run, {});
  const n = tr.begin({ request: promptOf('M01'), apps: TASKS.M01.needs, av: AV, tools: allTools() });
  assert.deepEqual(n.route.held.map((h) => h.app).sort(), ['app', 'blender', 'max', 'pd'], '앱을 모르니 그 부름에서 닿던 앱 모두(연결된 Pd 포함 — Code Mode는 연결된 아무 앱이나 부름) 읽기 먼저');
  assert.equal(n.route.selectedRoute, 'blocked', '사람이 고른 Code Mode는 결과 불명 확인 전 막음');
  assert.match(n.why, /결과 불명 쓰기/);
});

test('검토 E2(R2): 오류로 빨리 끝난 부름은 성공이 아님(failed) · 비용 이점 없음 · Auto가 실패 길로 안 뒤집힘 · 뒤집힌 길의 최근 실패면 규칙 길로', async () => {
  const tr = R.createTaskRouter({ setting: fixed('auto'), registry: { connected: () => [{ app: 'max' }] } });
  const tools = [{ name: 'max_add_max_object' }, { name: 'max_get_objects_in_patch' }, { name: 'cm_execute' }];
  const av = { max: { ok: true } }, req = 'In Max add 20 objects';
  const go = async (want, fail, s = fail ? 0.5 : 60, n = fail ? 1 : 9) => {
    const b = tr.begin({ request: req, av, tools, m: { cm: true, write: true } });
    const run = { id: `r${Math.random()}`, started: Date.now() - s * 1000, route: b.route };
    b.route.selectedRoute = want; run.routeTools = new Set(tools.map((t) => t.name));
    for (let i = 0; i < n; i++) await tr.call(run, want === 'direct' ? 'max_add_max_object' : 'cm_execute', {}, async () => (fail ? { isError: true, text: 'boom' } : { text: 'ok' }));
    tr.end(run, {}); return run.route.status;
  };
  const st = []; for (let i = 0; i < 3; i++) st.push(await go('direct', false)); for (let i = 0; i < 3; i++) st.push(await go('code-mode', true));
  assert.deepEqual(st, ['done', 'done', 'done', 'failed', 'failed', 'failed']);
  assert.equal(tr.feedback.stats('batch')['code-mode'].live.ok, 0);
  const nx = tr.begin({ request: req, av, tools, m: { cm: true, write: true } });
  assert.equal(nx.route.selectedRoute, 'direct', nx.route.reasons.join(' / '));
  assert.match(nx.route.reasons.join(), /최근 부름이 실패/);
  // 성공하는 싼 길은 뒤집힘 · 그 길이 한 번 실패하면 규칙 길로 돌아감(고착 없음)
  for (let i = 0; i < 3; i++) await go('code-mode', false, 5, 2);
  assert.equal(tr.begin({ request: req, av, tools, m: { cm: true, write: true } }).route.selectedRoute, 'direct', '성공률(3/6)이 1이 아니면 안 뒤집음');
  const t2 = R.createTaskRouter({ setting: fixed('auto'), registry: { connected: () => [{ app: 'max' }] } });
  const f = t2.feedback;
  for (let i = 0; i < 3; i++) { f.add('batch', 'direct', { turns: 10, s: 60, recoveries: 0, ok: 1 }); f.add('batch', 'code-mode', { turns: 3, s: 5, recoveries: 0, ok: 1 }); }
  assert.equal(f.verdict('batch', 'direct').flip, 'code-mode');
  f.add('batch', 'code-mode', { turns: 1, s: 0.2, recoveries: 0, ok: 0 });
  const v = f.verdict('batch', 'direct'); assert.equal(v.flip, null); assert.match(v.why, /최근 부름이 실패 → 규칙 길/);
});

test('검토 E5: 엔진 이름 둘 + →·보내 낱말만으로 Code Mode 아님 · 정해진 값 한 번 보내기 · 사람이 의존 없다고 적음 → Direct · 읽거나 잰 값을 다른 곳에 쓰면 Code Mode', () => {
  const pick = (t) => R.ruleRoute(R.signalsOf(t, { apps: null, av: AV })).route;
  assert.equal(pick('Blender cube → TD: just rename the TD null to cube_out and set Blender cube color red'), 'direct');
  assert.equal(pick('Send the number 3 from Blender to TD once'), 'direct');
  assert.equal(pick('In Blender add a cube and in Max add a cycle~ 220 — these are independent, no dependency'), 'direct');
  assert.equal(pick('Blender과 Max에 각각 따로 물체를 하나씩 더해줘'), 'direct');
  assert.equal(pick('Blender에서 물체 높이를 재서 그 값으로 TD 원 크기를 지어'), 'code-mode');
  assert.equal(pick('Read the Z location of the Blender cube and send it to Max as the cycle~ frequency'), 'code-mode');
  for (const id of ['M01', 'B05']) assert.equal(pick(promptOf(id)), 'code-mode', id);
  assert.match(R.ruleRoute(R.signalsOf('Send the number 3 from Blender to TD once', { av: AV })).why[0], /보내기 낱말만은 의존 아님/);
});

test('검토 2차 N1(R4): 앱 모르는 결과 불명(*) — 그 부름 cm_execute 멈춤 · 다음 부름 Direct + 읽기 먼저 · 읽어 확인하면 * 지움 → 그다음 부름은 다시 Code Mode(고착 없음)', async () => {
  const tr = R.createTaskRouter({ setting: fixed('auto'), registry: { connected: () => [{ app: 'max' }] } });
  const tools = [{ name: 'max_add_max_object' }, { name: 'max_get_objects_in_patch' }, { name: 'cm_execute' }, { name: 'cm_inspect' }];
  const av = { max: { ok: true } }, cand = 'In Max try 4 different filter candidates, measure each, keep all';
  const open = (id) => { const b = tr.begin({ request: cand, av, tools, m: { cm: true, write: true } }); const run = { id, started: Date.now(), route: b.route }; tr.arm(run, b.tools); return run; };
  const r1 = open('c1');
  assert.equal(r1.route.selectedRoute, 'code-mode');
  await tr.call(r1, 'cm_execute', {}, async () => ({ text: JSON.stringify({ status: 'unknown', runId: 'cmr1' }) }));
  let ran = 0;
  assert.match((await tr.call(r1, 'cm_execute', {}, async () => { ran++; return { text: '{}' }; })).text, /readback-first/);
  assert.equal(ran, 0); assert.deepEqual(r1.route.held.map((h) => [h.app, h.why]), [['max', 'unknown-app']], '앱 모름 → 그 부름에서 닿던 앱마다 기록');
  tr.end(r1, {});
  assert.deepEqual([...tr.pending().keys()], ['max']);
  const r2 = open('c2');
  assert.equal(r2.route.selectedRoute, 'direct'); assert.deepEqual(r2.route.held.map((h) => h.app), ['max']);
  assert.match((await tr.call(r2, 'max_add_max_object', {}, async () => { throw new Error('읽기 전 쓰기'); })).text, /readback-first/);
  assert.equal((await tr.call(r2, 'max_get_objects_in_patch', {}, async () => ({ text: 'ok' }))).isError, undefined);
  tr.end(r2, {});
  assert.deepEqual([...tr.pending().keys()], [], '읽어 확인 → 그 앱 기록 지움');
  const r3 = open('c3');
  assert.equal(r3.route.selectedRoute, 'code-mode', r3.route.reasons.join(' / '));
  assert.deepEqual(r3.route.held, []);
  // 같은 부름 안에서 읽어 확인해도 지움(Code Mode 안쪽 읽기)
  await tr.call(r3, 'cm_execute', {}, async () => ({ text: JSON.stringify({ status: 'unknown', runId: 'cmr3' }) }));
  await tr.inner(r3, 'max_get_objects_in_patch', {}, async () => ({ text: 'ok' }));
  assert.deepEqual([...tr.pending().keys()], []);
  tr.end(r3, {});
});

// ───────── 검토 3차(N1 부류 전체): 결과 불명 기록이 '확인되지 않은 쓰기 대상'보다 일찍 풀리는 길 — 공격 시나리오 ─────────
describe('검토 3차 — 결과 불명 기록은 그 앱을 읽어 확인할 때만 풀림(부름 사이·Code Mode 안·동시 부름·재연결·재시작)', () => {
  const T = ['blender_get_object_info', 'blender_execute_code', 'max_get_objects_in_patch', 'max_add_max_object', 'pd_init', 'pd_read_canvas', 'pd_create_object', 'cm_execute', 'cm_inspect'].map((name) => ({ name }));
  const av3 = { blender: { ok: true }, max: { ok: true }, pd: { ok: true } };
  const reg = { connected: (av) => ['blender', 'max', 'pd'].filter((a) => av && av[a] && av[a].ok).map((app) => ({ app })) }; // 진짜 등록부처럼 연결된 것만
  const mk = (mode = 'auto', store = null) => R.createTaskRouter({ setting: fixed(mode), registry: reg, store });
  const open = (tr, request, av = av3) => { const b = tr.begin({ request, av, tools: T, m: { cm: true, write: true } }); const run = { id: `r${Math.random()}`, started: Date.now(), route: b.route }; tr.arm(run, b.tools); if (!b.tools.length) run.routeTools = new Set(); return { run, b }; };
  const ok = async () => ({ text: 'ok' });
  const unknownCm = async () => ({ text: JSON.stringify({ status: 'unknown', runId: 'x' }) });
  const DEP = 'Read the height of the Blender cube and use it as the Max cycle~ frequency';

  test('A1(R6 검토 재현): Code Mode 앱 모름 unknown → Max만 읽어도 Blender는 남음 → Blender 쓰기 거절(실행 0)', async () => {
    const tr = mk();
    const c1 = open(tr, DEP); assert.equal(c1.run.route.selectedRoute, 'code-mode');
    await tr.call(c1.run, 'cm_execute', {}, unknownCm); tr.end(c1.run, {});
    assert.deepEqual([...tr.pending().keys()].sort(), ['blender', 'max', 'pd'], '그 부름에서 닿던 앱 모두');
    const c2 = open(tr, 'In Max add a cycle~ 220');
    assert.equal(c2.run.route.selectedRoute, 'direct');
    await tr.call(c2.run, 'max_get_objects_in_patch', {}, ok); tr.end(c2.run, {});
    assert.deepEqual([...tr.pending().keys()].sort(), ['blender', 'pd'], 'Max만 풀림');
    const c3 = open(tr, 'In Blender set the cube scale to 2');
    let ran = 0;
    const w = await tr.call(c3.run, 'blender_execute_code', {}, async () => { ran++; return { text: 'ok' }; });
    assert.match(w.text, /readback-first/); assert.equal(ran, 0);
    await tr.call(c3.run, 'blender_get_object_info', {}, ok);
    assert.equal((await tr.call(c3.run, 'blender_execute_code', {}, ok)).isError, undefined, '읽은 뒤에는 됨');
  });
  test('A2: 요청 글이 그 앱을 말하지 않아도 닿는 앱이면 held(Code Mode로 몰래 닿지 않게) · 다른 앱 쓰기는 됨', async () => {
    const tr = mk();
    const c1 = open(tr, 'In Blender move the cube'); // Direct
    await tr.call(c1.run, 'blender_execute_code', {}, async () => ({ isError: true, unknown: true, text: 'no answer' })); tr.end(c1.run, {});
    const c2 = open(tr, 'Make 4 Max filter candidates, measure each, keep all'); // 규칙 = Code Mode
    assert.equal(c2.run.route.selectedRoute, 'direct'); assert.deepEqual(c2.run.route.held.map((h) => h.app), ['blender']);
    assert.equal((await tr.call(c2.run, 'max_add_max_object', {}, ok)).isError, undefined);
    assert.match((await tr.call(c2.run, 'blender_execute_code', {}, ok)).text, /readback-first/);
  });
  test('A3: 동시에 도는 다른 부름이 남긴 기록도 막음(그 부름 held에 없어도)', async () => {
    const tr = mk();
    const a = open(tr, 'In Max add a cycle~ 220'), b = open(tr, 'In Max add a *~ 0.2');
    await tr.call(a.run, 'max_add_max_object', {}, async () => ({ isError: true, unknown: true, text: 'timeout' }));
    let ran = 0;
    assert.match((await tr.call(b.run, 'max_add_max_object', {}, async () => { ran++; return { text: 'ok' }; })).text, /readback-first/); assert.equal(ran, 0);
  });
  test('A4: 데스크톱을 다시 켜도 기록이 남음(저장) · 다시 켠 뒤 그 앱 쓰기 거절 · 읽으면 저장에서도 지움', async () => {
    let saved = null; const store = { load: () => ({ ok: true, entries: saved || [] }), save: (e) => { saved = JSON.parse(JSON.stringify(e)); return true; } };
    const t1 = mk('auto', store);
    const c = open(t1, 'In Blender move the cube');
    await t1.call(c.run, 'blender_execute_code', {}, async () => ({ isError: true, unknown: true, text: 'x' }));
    assert.deepEqual(saved.map((e) => e[0]), ['blender']);
    const t2 = mk('auto', store); // 다시 켬
    const d = open(t2, 'In Blender move the cube');
    assert.deepEqual(d.run.route.held.map((h) => [h.app, !!h.restored]), [['blender', true]]);
    assert.match((await t2.call(d.run, 'blender_execute_code', {}, ok)).text, /readback-first/);
    await t2.call(d.run, 'blender_get_object_info', {}, ok);
    assert.deepEqual(saved, []);
    assert.equal(t2.view(d.run).persist, true);
  });
  test('A5: 저장 파일이 깨져 못 읽으면 무엇을 몰랐는지 모름 → 모든 앱 확인 먼저(정직하게 보수적)', async () => {
    const tr = mk('auto', { load: () => ({ ok: false }), save: () => true });
    const c = open(tr, 'In Max add a cycle~ 220');
    assert.deepEqual(c.run.route.held.map((h) => [h.app, h.why]).sort(), [['blender', 'restore-failed'], ['max', 'restore-failed'], ['pd', 'restore-failed']]);
    assert.match((await tr.call(c.run, 'max_add_max_object', {}, ok)).text, /readback-first/);
  });
  test('A6: 안 붙은 앱의 기록은 그 부름을 막지 않음(닿지 않음) · 다시 붙으면 held', async () => {
    const tr = mk();
    const c = open(tr, 'In Blender move the cube');
    await tr.call(c.run, 'blender_execute_code', {}, async () => ({ isError: true, unknown: true, text: 'x' })); tr.end(c.run, {});
    const off = { max: { ok: true }, pd: { ok: true }, blender: { ok: false } };
    const b = tr.begin({ request: 'Make 4 Max filter candidates, measure each, keep all', av: off, tools: T.filter((t) => !t.name.startsWith('blender')), m: { cm: true, write: true } });
    assert.equal(b.route.held.length, 0); assert.equal(b.route.selectedRoute, 'code-mode', 'Blender가 안 붙은 부름은 Blender에 닿지 않음');
    const on = open(tr, 'Make 4 Max filter candidates, measure each, keep all');
    assert.deepEqual(on.run.route.held.map((h) => h.app), ['blender'], '다시 붙음 → 확인 먼저');
  });
  test('A7: 오류난 읽기·답 없는 읽기·pd_init(초기화)는 확인이 아님', async () => {
    const tr = mk();
    const c = open(tr, 'In Pure Data add an osc~');
    await tr.call(c.run, 'pd_create_object', {}, async () => ({ isError: true, unknown: true, text: 'x' }));
    await tr.call(c.run, 'pd_read_canvas', {}, async () => ({ isError: true, text: 'boom' }));
    await tr.call(c.run, 'pd_read_canvas', {}, async () => ({ isError: true, unknown: true, text: 'no answer' }));
    await tr.call(c.run, 'pd_init', {}, ok);
    assert.deepEqual([...tr.pending().keys()], ['pd']);
    assert.match((await tr.call(c.run, 'pd_create_object', {}, ok)).text, /readback-first/);
    await tr.call(c.run, 'pd_read_canvas', {}, ok);
    assert.deepEqual([...tr.pending().keys()], []);
  });
  test('A8: Code Mode 안쪽에서 다른 앱을 읽어도 그 앱 기록만 풀림 · 기록이 남은 동안 cm_execute 거절(동시 부름이 중간에 남겨도)', async () => {
    const tr = mk();
    const cm = open(tr, DEP); assert.equal(cm.run.route.selectedRoute, 'code-mode');
    const other = open(tr, 'In Blender move the cube'); // 동시 부름(Direct — 이미 Code Mode가 돌고 있어 기록 없음)
    assert.equal((await tr.call(cm.run, 'cm_execute', {}, ok)).isError, undefined, '처음엔 됨');
    await tr.call(other.run, 'blender_execute_code', {}, async () => ({ isError: true, unknown: true, text: 'x' }));
    let ran = 0;
    assert.match((await tr.call(cm.run, 'cm_execute', {}, async () => { ran++; return { text: '{}' }; })).text, /readback-first/); assert.equal(ran, 0);
    await tr.inner(cm.run, 'max_get_objects_in_patch', {}, ok);
    assert.deepEqual([...tr.pending().keys()], ['blender'], 'Max를 읽어도 Blender 기록은 남음');
    assert.match((await tr.inner(cm.run, 'blender_execute_code', {}, ok)).text, /readback-first/, '안쪽 쓰기도 거절');
  });
  test('A9: 사람이 고른 Code Mode는 닿는 앱에 기록이 있으면 막음 · Auto는 Direct', () => {
    const tr = mk('code-mode', { load: () => ({ ok: true, entries: [['max', { at: 1, run: 'old', n: 1, why: 'unknown' }]] }), save: () => true });
    const c = open(tr, DEP);
    assert.equal(c.run.route.selectedRoute, 'blocked'); assert.match(c.b.why, /결과 불명 쓰기/);
  });
});

test('검토 4차 D5-4-1: 저장이 실패하면 persist=false·saveFailed — 기록은 메모리에서 그대로 막음 · 저장이 되살아나면 다시 true', async () => {
  let fail = true; const store = { load: () => ({ ok: true, entries: [] }), save: () => !fail };
  const tr = R.createTaskRouter({ setting: fixed('auto'), registry: { connected: (av) => (av.max && av.max.ok ? [{ app: 'max' }] : []) }, store });
  const T = [{ name: 'max_get_objects_in_patch' }, { name: 'max_add_max_object' }, { name: 'cm_execute' }];
  const b = tr.begin({ request: 'In Max add a cycle~ 220', av: { max: { ok: true } }, tools: T, m: { cm: true, write: true } });
  const run = { id: 'r', started: Date.now(), route: b.route }; tr.arm(run, b.tools);
  await tr.call(run, 'max_add_max_object', {}, async () => ({ isError: true, unknown: true, text: 'x' }));
  let v = tr.view(run); assert.equal(v.persist, false); assert.equal(v.saveFailed, true);
  assert.match((await tr.call(run, 'max_add_max_object', {}, async () => ({ text: 'ok' }))).text, /readback-first/, '메모리 기록은 그대로 막음');
  fail = false; await tr.call(run, 'max_get_objects_in_patch', {}, async () => ({ text: 'ok' }));
  v = tr.view(run); assert.equal(v.persist, true); assert.equal(v.saveFailed, undefined);
  const t2 = R.createTaskRouter({ setting: fixed('auto'), store: { load: () => ({ ok: true, entries: [] }), save: () => { throw new Error('disk') } } });
  const b2 = t2.begin({ request: 'In Max add a cycle~ 220', av: { max: { ok: true } }, tools: T, m: { cm: true, write: true } });
  const r2 = { id: 'r2', started: Date.now(), route: b2.route }; t2.arm(r2, b2.tools);
  await t2.call(r2, 'max_add_max_object', {}, async () => ({ isError: true, unknown: true, text: 'x' }));
  assert.equal(t2.view(r2).saveFailed, true, '저장이 던져도 셈');
});
