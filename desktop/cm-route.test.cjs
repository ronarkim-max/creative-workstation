'use strict';
// CODE-MODE-HYBRID-01 CM-05 — routing · per-app lock · artifact handle · cancel/timeout/reconcile · 세션 분리 · (CM-04 남은 틈) worker fd RPC.
// 등급: 경로 고르기·lock·artifact = 단위(순수 함수·메모리) · Pd 경쟁/stale/시간 초과/취소/crash = **진짜 Pd 엔진**(pd-serve 0.56 — 공유 바이너리는 읽기·실행만)
//       + 진짜 격리 worker(QuickJS) · Blender 경쟁·직접 길 lock = **진짜 bpy**(Blender 5.3 모듈 · 진짜 사이드카) · ai-mcp 세션 = 진짜 ai-mcp.cjs + 가짜 허브·사이드카.
// AI 프로그램은 시험이 쓴 JS(실모델 아님). TD·Max 실앱·Windows·Electron 아님.
// 원본 보호: Pd는 시작 저장 글 바이트 · Blender는 임시 "원본" .blend 지문 + 앱 관리 사본 장면 지문(readback).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn, spawnSync } = require('node:child_process');
const { chooseRoute, noteRoute } = require('./cm-route.cjs');
const { createLocks, createArtifacts, resourceOf, resourceOfDirect } = require('./cm-lock.cjs');
const { createRunner, reconcile, hubRevision, makeRevisionOf } = require('./cm-reconcile.cjs');
const { createJournal } = require('./cm-journal.cjs');
const { createRegistry } = require('./cm-registry.cjs');
const { createBroker } = require('./cm-broker.cjs');
const { createSandbox, findQuickJs } = require('./cm-sandbox.cjs');
const { createPdEngineBroker } = require('./cm-adapters.cjs');
const { PdServe, DEFAULT_BIN } = require('./patch-control-pd.cjs');
const { createServer } = require('./pd-mcp-server.cjs');
const C = require('./cm-contract.cjs');

const NOPD = fs.existsSync(DEFAULT_BIN) ? false : `pd-serve 없음(${DEFAULT_BIN})`;
const NOQJS = findQuickJs() ? false : 'QuickJS 파일 없음';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const save = async (srv) => JSON.parse((await srv.callTool('pd_save_patch', {})).text).text;
const objLines = (t) => t.split('\n').filter((l) => l.startsWith('#X obj ')).map((l) => l.replace(/^#X obj \d+ \d+ /, '').replace(/;$/, ''));

// ───────── 1. 경로 고르기(순수 함수) ─────────
test('CM-05 → CMO 4절 경로 고르기(옛 칸 호환): 단일 → direct · 한 앱 여러 부름·반복·변환·대량 → app-code(그 프로그램 배치) · 조건 분기·다앱·모름 → code-mode · 실시간 → engine · escape hatch · 뺀 앱 · journal', () => {
  const R = (t) => chooseRoute(t).route;
  assert.equal(R({ calls: [{ app: 'blender', effect: 'read' }] }), 'direct');
  assert.equal(R({ calls: [{ app: 'td', effect: 'write-owned' }] }), 'direct');
  // CMO 4절: 한 프로그램 안에서 끝나는 일은 그 프로그램의 기존 코드 실행(예전 CM-05 표는 code-mode였음 — 사용자 원문 4절로 바뀜)
  assert.equal(R({ calls: [{ app: 'pd', effect: 'read' }, { app: 'pd', effect: 'write-owned' }] }), 'app-code');
  assert.equal(chooseRoute({ calls: [{ app: 'pd' }, { app: 'pd' }] }).recommendation.tool, 'pd_apply');
  assert.equal(R({ calls: [{ app: 'pd', effect: 'read' }], loop: true }), 'app-code');
  assert.equal(R({ calls: [{ app: 'pd' }], transform: true }), 'app-code');
  assert.equal(R({ bulk: 100, apps: ['blender'] }), 'app-code', '물체 수만으로 code-mode 아님');
  assert.equal(R({ calls: [{ app: 'pd' }], branches: true }), 'code-mode', '결과로 조건 판단 = Code Mode');
  assert.equal(R({ calls: [{ app: 'blender' }], apps: ['blender', 'pd'] }), 'code-mode', '여러 앱(의존 모름) = Code Mode');
  assert.equal(R({}), 'code-mode'); assert.equal(chooseRoute({}).searchFirst, true, '모르면 Code Mode 안에서 기능 조회 먼저');
  assert.equal(R({ realtime: true, loop: true, apps: ['pd'] }), 'engine', '실시간 DSP는 기존 엔진(prefer보다 먼저)');
  assert.equal(R({ realtime: true, prefer: 'code-mode' }), 'engine');
  const d = chooseRoute({ calls: [{ app: 'pd' }, { app: 'td' }], loop: true, prefer: 'direct' });
  assert.equal(d.route, 'direct'); assert.equal(d.recommended, 'code-mode'); assert.equal(d.escapeHatch, true); assert.match(d.why.join(' '), /경고: 추천은 code-mode/, '막지 않되 경고');
  assert.equal(R({ calls: [{ app: 'pd', effect: 'read' }], prefer: 'code-mode' }), 'code-mode');
  const ex = chooseRoute({ calls: [{ app: 'td' }, { app: 'max' }], excluded: ['max'] });
  assert.deepEqual([...ex.apps], ['td']); assert.equal(ex.route, 'direct', '뺀 앱의 부름은 계획에서 지움 → 남은 것은 단일'); assert.match(ex.why[0], /사람이 뺀 앱.*max/);
  assert.deepEqual(chooseRoute({ calls: [{ app: 'pd' }], loop: true }), chooseRoute({ calls: [{ app: 'pd' }], loop: true }), '같은 입력 = 같은 답');
  const j = createJournal(); j.begin({ runId: 'run_x' });
  const e = noteRoute(j, 'run_x', chooseRoute({ calls: [{ app: 'pd' }, { app: 'td' }] }), { calls: [{}, {}] });
  assert.equal(e.route, 'code-mode'); assert.equal(j.get('run_x').notes[0].kind, 'route'); assert.equal(j.get('run_x').notes[0].planned, 2);
});

// ───────── 2. lock(단위) ─────────
test('CM-05 lock: 같은 자원은 한 holder씩(먼저 온 차례) · 재진입 · 기다림 한도 넘으면 locked · 다른 자원은 병렬 · 여러 자원은 이름 순·전부 아니면 하나도', async () => {
  const L = createLocks();
  assert.equal((await L.acquire('pd:engine:e1', 'A')).ok, true);
  assert.equal((await L.acquire('pd:engine:e1', 'A')).reentrant, true);
  assert.equal((await L.acquire('pd:engine:e2', 'B')).ok, true, '독립 복제본(다른 엔진)은 병렬');
  const order = [];
  const pb = L.acquire('pd:engine:e1', 'B', { waitMs: 2000 }).then((r) => { order.push('B'); return r; });
  const pc = L.acquire('pd:engine:e1', 'C', { waitMs: 2000 }).then((r) => { order.push('C'); return r; });
  const no = await L.acquire('pd:engine:e1', 'D', { waitMs: 30 });
  assert.equal(no.ok, false); assert.equal(no.code, 'locked'); assert.equal(no.holder, 'A');
  assert.equal(L.release('A'), 1);
  assert.equal((await pb).ok, true); assert.equal(L.holderOf('pd:engine:e1'), 'B');
  L.release('B'); assert.equal((await pc).ok, true); assert.deepEqual(order, ['B', 'C'], 'FIFO');
  L.release('C');
  // 교착: X는 a→b, Y는 b→a를 원함 → 한도가 풀어 줌(한쪽 거절, 둘 다 안 섞임)
  await L.acquire('a', 'X'); await L.acquire('b', 'Y');
  const [x, y] = await Promise.all([L.acquire('b', 'X', { waitMs: 80 }), L.acquire('a', 'Y', { waitMs: 80 })]);
  assert.equal(x.ok || y.ok, false, '서로 기다리면 둘 다 한도에서 거절(섞지 않음)');
  L.release('X'); L.release('Y');
  await L.acquire('m', 'Z');
  const all = await L.acquireAll(['z', 'm', 'a'], 'W', { waitMs: 30 });
  assert.equal(all.ok, false); assert.equal(all.resource, 'm'); assert.equal(L.holderOf('a'), null, '못 잡으면 잡은 것도 놓음');
  L.release('Z'); assert.deepEqual(L.held(), []);
  // 자원 이름: 읽기·copy-only 없음 · 엔진·사이드카·허브
  assert.equal(resourceOf({ app: 'app', effect: 'write-owned', rollback: 'copy-only' }), null);
  assert.equal(resourceOf({ app: 'blender', effect: 'read' }), null);
  assert.equal(resourceOf({ app: 'blender', effect: 'write-owned', rollback: 'snapshot' }), 'blender:cw');
  assert.equal(resourceOf({ app: 'pd', effect: 'write-owned', rollback: 'snapshot', via: 'pdEngine' }), 'pd:pdEngine');
  assert.equal(resourceOfDirect({ ok: true, app: 'blender', kind: 'execute_code' }), 'blender:cw');
  assert.equal(resourceOfDirect({ ok: true, app: 'blender', kind: 'get_scene_info' }), null);
  assert.equal(resourceOfDirect({ ok: true, app: 'max', kind: 'write' }), 'max:cw');
  assert.equal(resourceOfDirect({ ok: true, app: 'td', kind: 'build' }), 'td:cw');
  assert.equal(resourceOfDirect({ ok: false }), null);
});

// ───────── 3. artifact handle(단위 + broker) ─────────
test('CM-05 artifact handle: 64KiB 넘는 결과 = run 범위 handle(범위 읽기로 원본 전체) · 위조·다른 run handle 거절 · run 끝나면 정리 · 크기 상한', async () => {
  const A = createArtifacts({ maxBytes: 1 << 20, maxPerRun: 2, maxRunBytes: 1 << 20 });
  const p = A.put('r1', 'x'.repeat(200000)); assert.equal(p.ok, true); assert.match(p.handle, /^art_[0-9a-f]{36}$/);
  let text = ''; for (let off = 0, part; ; off += part.text.length) { part = A.read('r1', p.handle, { offset: off, limit: 65536 }); assert.equal(part.ok, true); text += part.text; if (part.done) break; }
  assert.equal(text.length, 200000, '범위로 끝까지');
  assert.equal(A.read('r2', p.handle).code, 'bad-handle'); assert.match(A.read('r2', p.handle).detail, /다른 run/);
  assert.equal(A.read('r1', 'art_' + '0'.repeat(36)).code, 'bad-handle', '위조');
  assert.equal(A.read('r1', p.handle, { limit: 1e9 }).text.length, 65536, '한 번 읽기 상한');
  assert.equal(A.put('r1', 'y'.repeat(2 << 20)).code, 'artifact-too-big');
  assert.equal(A.put('r1', 'z').ok, true); assert.equal(A.put('r1', 'w').code, 'artifact-limit', 'run 하나 개수 상한');
  assert.equal(A.drop('r1'), 2); assert.equal(A.read('r1', p.handle).code, 'bad-handle', '정리됨'); assert.equal(A.stats().total, 0);
  // broker: 자르던 자리 → handle · endRun = 정리
  const reg = createRegistry({ builtin: [] });
  reg.register({ id: 'pd.engine.bigread', version: '1.0.0', app: 'pd', via: 'pdEngine', policy: 'server', tool: 'big', effect: 'read', ownership: 'pd:engine-main', rollback: 'none', thread: 'worker', routes: ['native'], inputSchema: { type: 'object' }, outputSchema: { type: ['object'] }, limits: { timeoutMs: 1000, maxBytes: 1 << 20 }, provenance: 'builtin', description: 'big' });
  const b = createBroker({ registry: reg, journal: createJournal(), routes: { native: { available: () => true, exec: async () => C.ok(null, 'native', { rows: Array.from({ length: 5000 }, (_, i) => ({ i, v: Math.sin(i) })) }) } }, av: () => ({ pdEngine: { ok: true, tools: ['big'] } }) });
  const run = await b.createRun({ apps: ['pd'] });
  const r = await b.call(run.runId, 'pd.engine.bigread', {});
  assert.equal(r.status, 'ok'); assert.equal(r.data, undefined); assert.ok(r.artifact.bytes > 65536); assert.equal(r.artifact.json, true);
  const first = b.readArtifact(run.runId, r.artifact.handle, { offset: 0, limit: 100 }); assert.equal(first.ok, true); assert.equal(first.text.slice(0, 8), '{"rows":');
  const other = await b.createRun({ apps: ['pd'] });
  assert.equal(b.readArtifact(other.runId, r.artifact.handle).code, 'bad-handle', '다른 run');
  b.endRun(run.runId);
  assert.equal(b.readArtifact(run.runId, r.artifact.handle).code, 'bad-handle', 'run 끝 = 정리');
});

// ───────── 4. ai-mcp session() 동시 부름 ─────────
function fakeCar() {
  let next = 1; const entries = [];
  return {
    status: () => ({ kind: 'embedded', state: 'ready', opened: 'scene.blend' }),
    internal: async (r) => {
      if (r.action === 'start') return { ok: true, listening: true };
      if (r.action === 'stop') return { ok: true, listening: false };
      if (r.action === 'log') return { ok: true, hash: `h${entries.length}`, entries, pins: [] };
      if (r.action === 'pin') return { ok: true, pin: next, from: next, hash: `h${entries.length}` }; // CMO-BTX: run 체크포인트(가짜 — 사본은 안 뜸)
      if (r.action === 'unpin' || r.action === 'keep') return { ok: true };
      if (r.action === 'command') {
        if (r.command.type === 'execute_code') { const id = next++; entries.push({ id, at: Date.now() / 1000, code_sha: 'x' }); return { ok: true, answer: { status: 'success', result: { executed: true, entry: id } } }; }
        return { ok: true, answer: { status: 'success', result: { name: 'Scene', objects: [{ name: 'Cube', location: [0, 0, 0] }] } } };
      }
      return { ok: false, error: 'x' };
    },
  };
}
const fakeHub = async (body) => (body.list ? (body.server === 'td' ? { ok: true, tools: ['list_nodes', 'get_td_info'], schemas: {} } : { ok: false, error: '없음' }) : { ok: true, text: '{"success": true}', isError: false });

test('CM-05 ai-mcp 세션 분리: 동시 부름(본래 + 프로그램별 part) → session()은 짐작하지 않음(null) · session(id)는 그 부름 · 부름 수·연결 상태·쓰기 façade가 섞이지 않음', { skip: NOQJS, timeout: 60000 }, async () => {
  const { createAiMcp } = require('./ai-mcp.cjs');
  const work = { ask: async (q) => (q.op === 'ready' ? { ok: true, text: 'ready' } : q.op === 'cm-revision' ? { ok: true, text: '{"revision":1}' } : { ok: true, text: '{}' }) };
  const ai = createAiMcp({ hub: fakeHub, ensure: async () => ({ ok: true }), car: fakeCar(), work, node: () => ({ command: process.execPath }), codeMode: true, codeModeWrite: true, locks: createLocks() });
  const pA = await ai.prepare({ apps: ['blender'] });            // 본래 부름(Blender + 작품)
  const pB = await ai.prepare({ apps: ['td'], withApp: false });  // 겹쳐 도는 프로그램별 부름(TD만 — Blender는 사람이 뺀 것처럼 off)
  try {
    assert.ok(pA.session && pB.session && pA.session !== pB.session);
    assert.equal(ai.session(), null, '둘이 돌면 "마지막 준비 부름"을 짐작하지 않음');
    assert.equal(ai.sessions().length, 2);
    const A = ai.session(pA.session), B = ai.session(pB.session);
    assert.equal(A.av.blender.ok, true); assert.equal(B.av.blender.ok, false); assert.equal(B.part, 'td');
    await A.call('blender_get_scene_info', {});
    assert.equal(A.calls(), 1); assert.equal(B.calls(), 0, '부름 수가 섞이지 않음');
    // 예전: 쓰기 façade 하나 + 마지막 tools()의 blenderOk → B(나중 준비, Blender 없음)가 A의 Blender capability를 지웠음
    const prog = "return (await capabilities.search('')).map((c) => c.id).filter((id) => id.startsWith('blender.'))";
    const ra = JSON.parse((await A.call('cm_execute', { code: prog })).text);
    const rb = JSON.parse((await B.call('cm_execute', { code: prog })).text);
    assert.ok(ra.worker.value.includes('blender.object.set_transform'), JSON.stringify(ra).slice(0, 400));
    assert.deepEqual(rb.worker.value, [], 'B 부름에는 Blender 없음');
    // 남의 부름의 runId로 rollback·inspect 못 함(부름마다 façade)
    assert.equal((await B.call('cm_inspect', { runId: ra.runId })).isError, true);
    assert.equal((await A.call('cm_inspect', { runId: ra.runId })).isError, false);
    await pB.finish();
    assert.equal(ai.session().id, pA.session, '하나만 남으면 그것');
  } finally { await pA.finish(); await pB.finish(); }
  assert.equal(ai.session(), null);
});

// ───────── 5~10. 진짜 Pd 엔진 ─────────

// FX-15(W1 11-26): 경쟁 시험의 순서를 시간(sleep 30ms · 부름 시각 겹침)이 아니라 **사건 순서**로 잡는다 — 판정은 그대로.
// 부하가 크면 A의 run 시작(격리 실행기 띄우기)이 30ms를 넘겨 B가 먼저 lock을 잡거나, A가 B보다 먼저 다 끝나 '기다림·stale'이 안 생겼다(c 1/4 실패 재현, 부하 12~18).
// orderRace: A가 lock을 잡은 뒤에 B를 시작하고(bStart), A의 엔진 쓰기(pd_apply)는 B가 그 자원을 청할 때까지(또는 열쇠 `release`가 올 때까지) 멈춘다.
function orderRace(locks, srvA, { releaseOn = null, gateMs = 30000 } = {}) {
  let aHolder = null, aHeld, bAsked;
  const held = new Promise((r) => { aHeld = r; }), asked = new Promise((r) => { bAsked = r; });
  const oAll = locks.acquireAll, oOne = locks.acquire, oCall = srvA.callTool;
  const see = (holder) => { if (aHolder && holder !== aHolder) bAsked(); };
  locks.acquireAll = (list, holder, o) => { see(holder); const p = oAll.call(locks, list, holder, o); p.then((a) => { if (a.ok && !aHolder) { aHolder = holder; aHeld(); } }); return p; };
  locks.acquire = (r, holder, o) => { see(holder); return oOne.call(locks, r, holder, o); };
  const gate = releaseOn || asked;
  const timeout = () => new Promise((_, no) => { const t = setTimeout(() => no(new Error(`순서 문: ${gateMs}ms 안에 상대 run이 오지 않음(기다림·병렬이 아님)`)), gateMs); t.unref?.(); });
  srvA.callTool = async (tool, args) => { if (tool === 'pd_apply' && aHolder) await Promise.race([gate, timeout()]); return oCall.call(srvA, tool, args); };
  return { aHeld: held, restore: () => { locks.acquireAll = oAll; locks.acquire = oOne; srvA.callTool = oCall; } };
}
const prog = (text, n, extra = '') => `
  const out = [];
  for (let i = 0; i < ${n}; i++) {
    const w = await tools.call('pd.engine.apply', { ops: [{ op: 'create', text: '${text} ' + i, x: 10 + i, y: 10 }] });
    out.push(w.status + (w.error ? ':' + w.error.code : ''));
    ${extra}
    if (w.status !== 'ok') break;
    await tools.call('pd.engine.state', {});
  }
  return out;`;

test('CM-05 같은 Pd 엔진 두 run 경쟁(진짜 pd-serve): lock 먼저 = 하나가 기다렸다가 그 결과 위에서 · 기다림 한도 = locked 거절 · lock 없이 들어오면 stale 거절 — 어느 쪽도 섞이지 않음 · 다른 엔진은 병렬', { skip: NOPD || NOQJS, timeout: 120000 }, async (t) => {
  const srv = createServer({ pd: new PdServe() }), srv2 = createServer({ pd: new PdServe() });
  const sb = createSandbox();
  try {
    await Promise.all([srv.pd.ready, srv2.pd.ready]);
    const locks = createLocks();
    const bA = createPdEngineBroker({ server: srv, revision: true, locks }), bB = createPdEngineBroker({ server: srv, revision: true, locks });
    assert.equal(bA.resource, bB.resource, '같은 엔진 = 같은 자원');
    const rA = createRunner({ broker: bA, sandbox: sb, compensate: bA.compensate }), rB = createRunner({ broker: bB, sandbox: sb, compensate: bB.compensate });

    await t.test('a. lock 먼저: B는 A가 끝날 때까지 기다린 뒤 시작 · 상자 순서 = A 20개 다음 B 20개', async () => {
      const before = objLines(await save(srv)).length;
      const o = orderRace(locks, srv);
      const [a, b] = await Promise.all([rA.run({ code: prog('phasor~', 20), apps: ['pd'] }), o.aHeld.then(() => rB.run({ code: prog('osc~', 20), apps: ['pd'] }))]).finally(o.restore);
      assert.equal(a.state, 'done', JSON.stringify(a).slice(0, 300)); assert.equal(b.state, 'done', JSON.stringify(b).slice(0, 300));
      assert.ok(a.worker.value.every((s) => s === 'ok') && b.worker.value.every((s) => s === 'ok'));
      const rn = bA.inspect(a.runId).notes.find((n) => n.kind === 'route');
      // CMO 4절: 한 엔진에 상자 20개를 하나씩 = 그 프로그램 배치(pd_apply 한 번)가 맞았던 일 → 기록은 agree=false(다음 개선 근거) · 실제 결과도 기록(route-record)
      assert.equal(rn.chosen, 'code-mode'); assert.equal(rn.recommended, 'app-code'); assert.equal(rn.agree, false); assert.match(rn.why.join(' '), /pd_apply/);
      const rr = bA.inspect(a.runId).notes.find((n) => n.kind === 'route-record');
      assert.equal(rr.contextVersion, '1.0.0'); assert.equal(rr.recommended, 'app-code'); assert.equal(rr.chosen, 'code-mode'); assert.ok(rr.usedIds.includes('pd.engine.apply'));
      const ja = bA.inspect(a.runId).calls, jb = bB.inspect(b.runId).calls;
      const aEnd = Math.max(...ja.map((c) => c.at + (c.ms || 0))), bStart = Math.min(...jb.map((c) => c.at));
      assert.ok(bStart >= aEnd, `B 첫 부름(${bStart})은 A 마지막 답(${aEnd}) 뒤`);
      const objs = objLines(await save(srv)).slice(before);
      assert.equal(objs.length, 40);
      assert.ok(objs.slice(0, 20).every((o) => o.startsWith('phasor~')) && objs.slice(20).every((o) => o.startsWith('osc~')), '섞이지 않음');
      t.diagnostic(`a: A ${ja.length}부름 · B ${jb.length}부름 · B가 기다린 시간 ≈ ${bStart - Math.min(...ja.map((c) => c.at))}ms`);
    });

    await t.test('b. 기다림 한도: A가 잡고 있는 동안 B(한도 150ms) → locked 거절 · 엔진엔 A 것만', async () => {
      const bShort = createPdEngineBroker({ server: srv, revision: true, locks, lockWaitMs: 150 });
      const rS = createRunner({ broker: bShort, sandbox: sb });
      const before = objLines(await save(srv)).length;
      const o = orderRace(locks, srv);
      const [a, b] = await Promise.all([rA.run({ code: prog('noise~', 60), apps: ['pd'] }), o.aHeld.then(() => rS.run({ code: prog('osc~', 5), apps: ['pd'] }))]).finally(o.restore);
      assert.equal(a.state, 'done'); assert.equal(b.state, 'rejected'); assert.equal(b.error.code, 'locked', JSON.stringify(b));
      const objs = objLines(await save(srv)).slice(before);
      assert.equal(objs.length, 60); assert.ok(objs.every((o) => o.startsWith('noise~')));
    });

    await t.test('c. lock 없이 시작한 B: 첫 쓰기에서 A를 기다린 뒤 → A가 바꾼 엔진 = stale → 거절(덮지 않음)', async () => {
      const before = objLines(await save(srv)).length;
      const o = orderRace(locks, srv);
      const [a, b] = await Promise.all([rA.run({ code: prog('saw~', 10), apps: ['pd'] }), o.aHeld.then(() => rB.run({ code: prog('osc~', 3), apps: ['pd'], lock: false }))]).finally(o.restore);
      assert.equal(a.state, 'done');
      assert.deepEqual(b.worker.value, ['rejected:stale-revision'], JSON.stringify(b).slice(0, 400));
      assert.equal(b.state, 'done', '거절만 있고 B 쓰기 없음 → 되돌릴 것 없음');
      const objs = objLines(await save(srv)).slice(before);
      assert.equal(objs.length, 10); assert.ok(objs.every((o) => o.startsWith('saw~')));
      assert.ok(bB.inspect(b.runId).notes.some((n) => n.kind === 'lock-wait'), '기다렸다는 기록');
    });

    await t.test('d. 다른 엔진(독립 복제본)은 병렬 — 두 run의 부름 시간이 겹침', async () => {
      const bC = createPdEngineBroker({ server: srv2, revision: true, locks });
      assert.notEqual(bC.resource, bA.resource);
      const rC = createRunner({ broker: bC, sandbox: sb });
      // 사건 순서: A는 lock을 잡고 첫 쓰기 앞에서 멈춤 → C가 다른 엔진(srv2)에 첫 쓰기를 해야 A가 풀림. C가 A의 lock을 기다린다면(병렬 아님) 둘 다 멈춰 순서 문 한도로 실패.
      let cWrote; const cFirst = new Promise((r) => { cWrote = r; }), o2 = srv2.callTool;
      srv2.callTool = async (tool, args) => { const v = await o2.call(srv2, tool, args); if (tool === 'pd_apply') cWrote(); return v; };
      const o = orderRace(locks, srv, { releaseOn: cFirst });
      const [a, c] = await Promise.all([rA.run({ code: prog('osc~', 15), apps: ['pd'] }), rC.run({ code: prog('osc~', 15), apps: ['pd'] })]).finally(() => { o.restore(); srv2.callTool = o2; });
      assert.equal(a.state, 'done'); assert.equal(c.state, 'done');
      const ja = bA.inspect(a.runId).calls, jc = bC.inspect(c.runId).calls;
      const span = (j) => [Math.min(...j.map((x) => x.at)), Math.max(...j.map((x) => x.at + (x.ms || 0)))];
      const [a0, a1] = span(ja), [c0, c1] = span(jc);
      assert.ok(a0 < c1 && c0 < a1, `겹침 A[${a0},${a1}] C[${c0},${c1}]`);
    });
    assert.deepEqual(locks.held(), [], '끝나면 lock 없음');
  } finally { await srv.close(); await srv2.close(); }
});

test('CM-05 사용자 동시 편집(진짜 pd-serve): run 도중 사람이 같은 엔진을 직접 고침 → 다음 쓰기 stale 거절 · reconcile = 덮지 않음(blocked/UNKNOWN) · 사람 상자 그대로 · lock 유지(사람 확인 뒤 놓음)', { skip: NOPD || NOQJS, timeout: 60000 }, async () => {
  const srv = createServer({ pd: new PdServe() });
  const sb = createSandbox();
  try {
    await srv.pd.ready;
    const real = srv.callTool.bind(srv);
    let human = false;
    srv.callTool = async (tool, args) => { if (tool === 'pd_log' && human) { human = false; await real('pd_apply', { ops: [{ op: 'create', text: 'noise~', x: 300, y: 300 }] }); } return real(tool, args); }; // 사람 = 같은 엔진에 직접 MCP 길
    const locks = createLocks();
    const b = createPdEngineBroker({ server: srv, revision: true, locks });
    const runner = createRunner({ broker: b, sandbox: sb, compensate: b.compensate });
    human = true;
    const r = await runner.run({ apps: ['pd'], code: `
      const w1 = await tools.call('pd.engine.apply', { ops: [{ op: 'create', text: 'osc~ 330', x: 10, y: 10 }] });
      await tools.call('pd.engine.log', {});          // (이 사이에 사람이 고침)
      const w2 = await tools.call('pd.engine.apply', { ops: [{ op: 'create', text: 'osc~ 440', x: 10, y: 40 }] });
      if (w2.status !== 'ok') throw new Error('멈춤: ' + w2.error.code);
      return 'ok';` });
    assert.equal(r.worker.status, 'failed'); assert.match(r.worker.error.detail, /stale-revision/);
    assert.equal(r.state, 'blocked'); assert.equal(r.reconcile.apps.pd.status, 'unknown'); assert.match(r.reconcile.apps.pd.detail, /덮지 않음/);
    const objs = objLines(await save(srv));
    assert.ok(objs.includes('noise~'), '사람 상자 그대로'); assert.ok(objs.includes('osc~ 330'), '이 run 첫 쓰기도 그대로(되돌리면 사람 것까지 지워짐 — 안 함)'); assert.ok(!objs.includes('osc~ 440'));
    assert.equal(locks.holderOf(b.resource), r.runId, 'blocked = lock 유지');
    b.releaseLocks(r.runId); assert.equal(locks.holderOf(b.resource), null);
  } finally { await srv.close(); }
});

test('CM-05 시간 초과·취소·worker crash 뒤 reconcile(진짜 pd-serve): 쓰기 결과 모름 → 자동 재시도 없음 · 늦은 답 기다림 → 시작 저장 글로 되돌림 · readback 바이트 = 시작', { skip: NOPD || NOQJS, timeout: 120000 }, async (t) => {
  const srv = createServer({ pd: new PdServe() });
  try {
    await srv.pd.ready;
    await srv.callTool('pd_apply', { ops: [{ op: 'create', text: 'osc~ 220', x: 5, y: 5, id: 'o' }, { op: 'create', text: 'dac~', x: 5, y: 40, id: 'd' }, { op: 'connect', from: 'o', to: 'd' }] }); // 시작 상태(빈 패치 아님)
    const real = srv.callTool.bind(srv);
    let slow = 0, applies = 0, onApply = null;
    srv.callTool = async (tool, args) => {
      if (tool === 'pd_apply') { applies++; if (onApply) onApply(applies); }
      const r = await real(tool, args);
      if (tool === 'pd_apply' && slow) await sleep(slow); // 엔진엔 적용됐는데 답이 늦음
      return r;
    };
    const sb = createSandbox();

    await t.test('a. 시간 초과(쓰기는 됐는데 답이 300ms 넘게 늦음) → unknown · 재시도 0 · 늦은 답 뒤 되돌림 · 바이트 같음', async () => {
      const b = createPdEngineBroker({ server: srv, revision: true, locks: createLocks(), callTimeoutMs: 300 });
      const runner = createRunner({ broker: b, sandbox: sb, compensate: b.compensate });
      const start = await save(srv); applies = 0; slow = 1200;
      const r = await runner.run({ apps: ['pd'], code: `
        const a = await tools.call('pd.engine.apply', { ops: [{ op: 'create', text: 'osc~ 880', x: 50, y: 50 }] });
        return [a.status, a.error && a.error.code];` });
      slow = 0;
      assert.deepEqual(r.worker.value, ['unknown', 'timeout'], 'AI는 성공으로 안 받음');
      assert.equal(applies, 1, '자동 재시도 없음');
      const c = b.inspect(r.runId).calls.find((x) => x.capability === 'pd.engine.apply');
      assert.equal(c.status, 'unknown'); assert.equal(c.late.status, 'ok', '늦게 온 진짜 답이 기록됨');
      assert.equal(r.state, 'rolled-back', JSON.stringify(r.reconcile)); assert.equal(await save(srv), start, '시작 저장 글 바이트 그대로');
      assert.equal(b.locks.held().length, 0);
    });

    await t.test('b. 취소(쓰기 3번째에서 사람이 취소) → worker 강제 종료 · 그 뒤 쓰기 없음 · 되돌림 · 바이트 같음', async () => {
      const b = createPdEngineBroker({ server: srv, revision: true, locks: createLocks() });
      const runner = createRunner({ broker: b, sandbox: sb, compensate: b.compensate });
      const start = await save(srv); applies = 0;
      onApply = (n) => { if (n === 3) { onApply = null; const live = b.runs().find((x) => x.state === 'running'); setImmediate(() => runner.cancel(live.runId, '사람이 취소')); } };
      const r = await runner.run({ apps: ['pd'], code: prog('osc~', 200) });
      assert.equal(r.worker.status, 'failed'); assert.equal(r.worker.error.code, 'cancelled');
      assert.ok(applies <= 4, `취소 뒤 쓰기 멈춤(${applies})`);
      assert.equal(r.state, 'rolled-back', JSON.stringify(r.reconcile)); assert.equal(await save(srv), start);
    });

    await t.test('c. worker crash(밖에서 SIGKILL — 취소 아님) → 되돌림 · 바이트 같음', async () => {
      const b = createPdEngineBroker({ server: srv, revision: true, locks: createLocks() });
      const runner = createRunner({ broker: b, sandbox: sb, compensate: b.compensate });
      const start = await save(srv); applies = 0;
      onApply = (n) => {
        if (n !== 4) return; onApply = null;
        const pids = spawnSync('pgrep', ['-P', String(process.pid), '-f', 'cm-sandbox-child.cjs'], { encoding: 'utf8' }).stdout.trim().split('\n').filter(Boolean);
        for (const p of pids) process.kill(Number(p), 'SIGKILL');
      };
      const r = await runner.run({ apps: ['pd'], code: prog('osc~', 200) });
      assert.equal(r.worker.status, 'failed'); assert.match(r.worker.error.code, /killed|worker-crashed/, JSON.stringify(r.worker.error));
      assert.equal(r.state, 'rolled-back', JSON.stringify(r.reconcile)); assert.equal(await save(srv), start);
    });

    await t.test('d. 프로그램 중간 throw(쓰기 5개 뒤) → 되돌림 · 바이트 같음 · 되돌린 것도 엔진 실행 취소 칸에 남음(사람 Undo 그대로)', async () => {
      const b = createPdEngineBroker({ server: srv, revision: true, locks: createLocks() });
      const runner = createRunner({ broker: b, sandbox: sb, compensate: b.compensate });
      const start = await save(srv);
      const r = await runner.run({ apps: ['pd'], code: prog('osc~', 5).replace('return out;', 'throw new Error("일부러");') });
      assert.equal(r.state, 'rolled-back'); assert.equal(await save(srv), start);
      assert.deepEqual(JSON.parse((await real('pd_undo', {})).text), { ok: true, exact: true }, '되돌리기 한 칸을 사람이 다시 되돌릴 수 있음(복원도 실행 취소 칸)');
      assert.equal(objLines(await save(srv)).filter((o) => o.startsWith('osc~ ')).length, 1 + 5, 'Undo하면 run 쓰기가 다시 보임(실행 취소 칸 = 기존 Undo)');
      await real('pd_redo', {}); assert.equal(await save(srv), start);
    });
  } finally { await srv.close(); }
});

test('CM-05 revision 모름(TD·Max 허브 읽기 없음): warn = 보내되 답·journal에 경고 · block = 거절 · 읽기 함수가 있으면 지문으로 stale 잡음(가짜 허브)', async () => {
  const reg = createRegistry({ builtin: [] });
  reg.register({ id: 'max.object.add', version: '1.0.0', app: 'max', via: 'pdEngine', policy: 'server', tool: 'add', effect: 'write-owned', ownership: 'max:cwai_', rollback: 'inverse', thread: 'app-main', routes: ['native'], inputSchema: { type: 'object' }, outputSchema: { type: ['object'] }, limits: { timeoutMs: 1000, maxBytes: 1 << 16 }, provenance: 'builtin', description: '시험' });
  let patch = 'cwai_a'; const sent = [];
  const route = { available: () => true, exec: async (cap, args) => { sent.push(args); patch += ',x'; return C.ok(null, 'native', { ok: 1 }); } };
  const av = () => ({ pdEngine: { ok: true, tools: ['add'] } });
  const mk = (map, extra = {}) => createBroker({ registry: reg, journal: createJournal(), routes: { native: route }, av, revisionOf: makeRevisionOf(map), ...extra });
  const w = mk({});
  const r1 = await w.createRun({ apps: ['max'] });
  const a = await w.call(r1.runId, 'max.object.add', {});
  assert.equal(a.status, 'ok'); assert.match(a.warnings[0], /revision-unknown/);
  const blk = mk({}, { unknownRevision: 'block' });
  const r2 = await blk.createRun({ apps: ['max'] });
  const n0 = sent.length; const bb = await blk.call(r2.runId, 'max.object.add', {});
  assert.equal(bb.status, 'rejected'); assert.equal(bb.error.code, 'revision-unknown'); assert.equal(sent.length, n0, '허브에 안 감');
  const seen = mk({ max: hubRevision(async () => patch) });
  const r3 = await seen.createRun({ apps: ['max'] });
  assert.equal((await seen.call(r3.runId, 'max.object.add', {})).status, 'ok');
  patch += ',person'; // 사람이 패처를 고침
  const st = await seen.call(r3.runId, 'max.object.add', {});
  assert.equal(st.status, 'rejected'); assert.equal(st.error.code, 'stale-revision');
  assert.equal(await hubRevision(null)(), null); assert.equal(await hubRevision(async () => { throw new Error('x'); })(), null);
  // reconcile: 보상 없는 앱 = blocked(정직)
  const rr = await reconcile({ broker: seen, runId: r3.runId, settleMs: 100 });
  assert.equal(rr.state, 'blocked'); assert.match(rr.apps.max.detail, /또 바뀜|되돌리기 방법이 없어요/);
});

test('CM-05 큰 결과를 worker 안에서 범위로 끝까지 읽음(진짜 pd-serve graph > 64KiB) · 다른 run handle 거절', { skip: NOPD || NOQJS, timeout: 90000 }, async () => {
  const srv = createServer({ pd: new PdServe() });
  const sb = createSandbox();
  try {
    await srv.pd.ready;
    const ops = Array.from({ length: 2500 }, (_, i) => ({ op: 'create', text: `osc~ ${100 + i}`, x: 10 + (i % 50) * 20, y: 10 + Math.floor(i / 50) * 20 }));
    assert.equal((await srv.callTool('pd_apply', { ops })).isError, false);
    const b = createPdEngineBroker({ server: srv, revision: true, locks: createLocks() });
    const runner = createRunner({ broker: b, sandbox: sb });
    const r = await runner.run({ apps: ['pd'], code: `
      const g = await tools.call('pd.engine.graph', { limit: 20000 });
      if (!g.artifact) return { inline: true };
      let s = '', off = 0;
      for (;;) { const p = await artifacts.read(g.artifact.handle, { offset: off, limit: 60000 }); s += p.text; off += p.text.length; if (p.done) break; }
      const graph = JSON.parse(s);
      let forged; try { await artifacts.read('art_' + '1'.repeat(36), {}); forged = 'read'; } catch (e) { forged = String(e.message || e); }
      return { bytes: g.artifact.bytes, chars: s.length, objects: (graph.objects || graph.boxes || []).length, keys: Object.keys(graph).slice(0, 6), handle: g.artifact.handle, forged };` });
    assert.equal(r.state, 'done', JSON.stringify(r).slice(0, 500));
    const v = r.worker.value;
    assert.ok(!v.inline && v.bytes > 65536, `64KiB 넘음(${v.bytes})`); assert.equal(v.chars, v.bytes, '끝까지(ASCII)');
    assert.ok(v.objects >= 2500 || v.keys.length, JSON.stringify(v).slice(0, 300));
    assert.match(v.forged, /bad-handle/);
    const r2 = await runner.run({ apps: ['pd'], code: `try { await artifacts.read(${JSON.stringify(v.handle)}, {}); return 'read'; } catch (e) { return String(e.message || e); }` });
    assert.match(r2.worker.value, /bad-handle/, '다른(끝난) run의 handle');
  } finally { await srv.close(); }
});

// ───────── 11. 진짜 bpy: 같은 Blender 사이드카 ─────────
const PY = process.env.CW_BPY_PYTHON || 'python3';
const HAS_BPY = spawnSync(PY, ['-s', '-c', 'import bpy'], { timeout: 60000, stdio: 'ignore', env: { ...process.env, PYTHONNOUSERSITE: '1' } }).status === 0;
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');

test('CM-05 진짜 bpy: 같은 Blender 사이드카 — 미리 보기 run이 잡은 동안 다른 run·직접 MCP 쓰기는 기다리다 locked(섞이지 않음) · 버리면 readback = 시작 · 그 뒤 기다리던 run이 이어 감 · 원본 지문 그대로', { skip: (!HAS_BPY && 'bpy 없음') || NOQJS, timeout: 240000 }, async () => {
  const ROOT = path.join(__dirname, '..');
  const { createBlenderSidecar } = require('./blender-sidecar.cjs');
  const { createWriteFacade } = require('./cm-write-facade.cjs');
  const { createAiMcp } = require('./ai-mcp.cjs');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cm05-'));
  const original = path.join(dir, 'original.blend'), managed = path.join(dir, 'managed-copy.blend');
  fs.copyFileSync(path.join(ROOT, 'app', 'e2e', 'assets', 'blend', 'gn-a.blend'), original); fs.copyFileSync(original, managed);
  const shaOriginal = sha(original);
  const car = createBlenderSidecar({ env: { ...process.env, CW_BLENDER_SIDECAR: spawnSync('which', [PY]).stdout.toString().trim() || PY }, integrations: path.join(ROOT, 'integrations'), exists: fs.existsSync, spawn, makeProfile: () => fs.mkdtempSync(path.join(dir, 'p-')) });
  const G = { work: 'cm05', seq: 1 }; let rid = 500;
  try {
    assert.equal((await car.request({ id: ++rid, gen: G, type: 'open', path: managed })).ok, true);
    const hash = async () => (await car.request({ id: ++rid, gen: G, type: 'mcp', action: 'log' })).hash;
    const entries = async () => (await car.request({ id: ++rid, gen: G, type: 'mcp', action: 'log' })).entries.length;
    const locks = createLocks();
    const sandbox = createSandbox();
    const mkF = (lockWaitMs) => createWriteFacade({ sandbox, registry: createRegistry(), journal: createJournal(), car, app: null, av: () => ({ blender: { ok: true } }), locks, lockWaitMs });
    const fA = mkF(10000), fB = mkF(300);
    const start = await hash();
    const W = (z) => `const b = await tools.call('blender.object.set_transform', { object: 'Branches', channel: 'location', value: [0, 0, ${z}] }); return b.status;`;
    const a = await fA.execute({ code: W(3), capabilities: ['blender.object.set_transform', 'blender.scene.inspect'] });
    assert.equal(a.state, 'preview', JSON.stringify(a).slice(0, 500)); assert.equal(a.preview.blender.changed, true);
    assert.equal(locks.holderOf('blender:cw'), a.runId, '미리 보기 동안 Blender 잡음');
    const n0 = await entries(), mid = await hash();
    const b = await fB.execute({ code: W(7), capabilities: ['blender.object.set_transform'] });
    assert.equal(b.status, 'rejected'); assert.equal(b.error.code, 'locked', JSON.stringify(b));
    // 직접 MCP 길(ai-mcp)도 같은 자원 — 기다리다 거절
    const ai = createAiMcp({ car, node: () => ({ command: process.execPath }), locks, lockWaitMs: 300 });
    const p = await ai.prepare({ apps: ['blender'] });
    const d = await ai.session(p.session).call('blender_execute_code', { code: "bpy.context.scene.objects['Camera'].location = (9, 9, 9)" });
    assert.equal(d.isError, true); assert.match(d.text, /^locked: /);
    assert.equal(await entries(), n0, 'B·직접 길 모두 Blender에 아무것도 안 보냄'); assert.equal(await hash(), mid);
    // 기다리는 run(한도 10s): A를 버리면 이어 감
    const fC = mkF(10000);
    const waiting = fC.execute({ code: W(5), capabilities: ['blender.object.set_transform'] });
    await sleep(400);
    const back = await fA.rollback(a.runId);
    assert.equal(back.state, 'rolled-back'); assert.equal(back.blender.readback, start, 'readback = 시작');
    const c = await waiting;
    assert.equal(c.state, 'preview', JSON.stringify(c).slice(0, 400)); assert.equal(c.worker.value, 'ok');
    assert.ok(fC.tx.broker.inspect(c.runId).notes.length >= 0);
    // 직접 길은 C가 잡은 동안 거절 · 다른 façade는 남의 run을 못 버림
    assert.equal((await ai.session(p.session).call('blender_execute_code', { code: 'x = 1' })).isError, true);
    assert.equal((await fB.rollback(c.runId)).status, 'rejected');
    assert.equal(locks.holderOf('blender:cw'), c.runId);
    const cb = await fC.rollback(c.runId);
    assert.equal(cb.state, 'rolled-back'); assert.equal(cb.blender.readback, start);
    assert.equal(locks.holderOf('blender:cw'), null, '버리면 lock 놓음');
    assert.equal((await ai.session(p.session).call('blender_execute_code', { code: 'x = 1' })).isError, false, '그 뒤 직접 길은 그대로 됨');
    await p.finish();
    assert.equal(sha(original), shaOriginal, '원본 .blend 지문 그대로');
  } finally { car.dispose(); fs.rmSync(dir, { recursive: true, force: true }); }
});
