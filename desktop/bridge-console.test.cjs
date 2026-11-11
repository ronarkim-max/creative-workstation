'use strict';
// SCRIPT-CONSOLE-01 데스크톱 쪽 시험. 등급: unit(가짜 다리 서버) + loopback(진짜 TCP ↔ 진짜 blender_bridge.py(가짜 bpy) · 진짜
// cw_max_net.js + cw_max_patch.js(가짜 max-api·가짜 패치)). 고정 포트 7424를 쓴다 → 반드시 flock /tmp/cw-desktop-tests.lock 아래에서.
// 확인 못 함: 진짜 Blender·TD·Max, Electron 허락 창(dialog) 모양 — real-app.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const Module = require('node:module');
const { spawn, spawnSync } = require('node:child_process');
const { createBridgeConsole, cleanBridgeLog, cleanFacts, macOf } = require('./bridge-console.cjs');
const { makePictureServer } = require('./connections.cjs');

const TOKEN = 'ab'.repeat(32);
const PYTHON = process.env.PYTHON || (process.platform === 'win32' ? 'python' : 'python3');
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'cw-console-'));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(what, fn, limit = 8000, log = () => '') {
  const end = Date.now() + limit;
  for (;;) { const v = await fn(); if (v) return v; if (Date.now() > end) throw new Error(`기다렸지만 안 됨: ${what}\n${log()}`); await wait(25); }
}

/** 가짜 다리 서버: health·rejected·request(명령을 받아 answer(cmd)로 답) — connections.cjs makePictureServer와 같은 모양. */
function fakeServer(answer) {
  const s = { state: 'ready', session: 1, rejected: { count: 0, last: null }, sent: [] };
  s.health = () => ({ state: s.state, session: s.session, frames: 3, lastFrameAgeMs: 10, connectedMs: 1000 });
  s.request = async (cmd, waitMs) => { s.sent.push({ cmd, waitMs }); return answer(cmd); };
  return { s, server: { health: s.health, request: s.request, rejected: () => ({ ...s.rejected }) } };
}
/** 다리(cw_console.py)가 하는 서명 확인을 그대로: 맞으면 실행했다고 답함 */
function signingBridge(token = TOKEN, run = (c) => ({ result: 'ok', out: `ran ${c.code.length}\n`, err: '', ms: 1, cut: 0 })) {
  const seen = new Set(), ran = [];
  return {
    ran,
    answer(cmd) {
      if (cmd.log) return { status: 'applied', detail: '', data: { lines: [], next: 0, dropped: 0, facts: {} } };
      const c = cmd.console;
      if (!c || macOf(token, c.id, c.by, c.limit, c.code) !== c.mac) return { status: 'rejected', detail: 'console request is not signed by this app - not run' };
      if (seen.has(c.id)) return { status: 'rejected', detail: 'already run' };
      seen.add(c.id); ran.push(c);
      return { status: 'applied', detail: '', data: { id: c.id, by: c.by, ...run(c) } };
    },
  };
}

// ---- 1단계: 다리 기록 ----
test('다리 기록 모양 검사: 틀리면 통째로 버리고, 글은 제어 문자를 지우고 줄이며, facts는 평평한 값만(전역을 더럽히지 않음)', () => {
  for (const bad of [null, [], {}, { lines: 'x', next: 0 }, { lines: [], next: -1 }, { lines: [{ seq: 1, text: 5 }], next: 1 }, { lines: new Array(301).fill({ seq: 1, text: 'x' }), next: 1 }])
    assert.equal(cleanBridgeLog(bad), null, JSON.stringify(bad)?.slice(0, 60));
  const ok = cleanBridgeLog({ lines: [{ seq: 1, t: 1.5, level: 'bogus', text: `<img src=x onerror=alert(1)>\u0007\u001b[31m${'x'.repeat(1000)}` }], next: 1 });
  assert.equal(ok.lines[0].level, 'info');
  assert.ok(ok.lines[0].text.startsWith('<img src=x onerror=alert(1)>'), '글은 그대로(화면이 글로 그림) — HTML로 바꾸지 않음');
  assert.ok(!/[\u0007\u001b]/.test(ok.lines[0].text));
  assert.equal(ok.lines[0].text.length, 400);
  const facts = cleanFacts(JSON.parse('{"__proto__":{"polluted":1},"a":1,"b":"s","c":[1,"x"],"d":{"e":{"f":1},"g":true},"bad key":1,"n":null,"fn":"' + 'y'.repeat(500) + '"}'));
  assert.equal({}.polluted, undefined);
  assert.deepEqual(Object.keys(facts).sort(), ['a', 'b', 'c', 'd', 'fn', 'n']);
  assert.deepEqual(facts.c, ['x']); assert.deepEqual(facts.d, { g: true }); assert.equal(facts.fn.length, 200);
});

test('다리 기록: 앱 쪽 번호로 이어 붙이고(중복 없음), 연결·끊김·답 없음/다시 답함을 한 번씩 적는다', async () => {
  let bridgeLines = [{ seq: 1, t: 10, level: 'error', text: 'CW bridge: picture work in the timer failed: OSError(22)' }], mode = 'ok';
  const { s, server } = fakeServer((cmd) => {
    if (mode === 'silent') return { status: 'unknown', detail: 'no answer' };
    const since = cmd.log.since;
    return { status: 'applied', detail: '', data: { lines: bridgeLines.filter((l) => l.seq > since), next: bridgeLines.at(-1).seq, dropped: 0, facts: { timer: { fails: 3 } } } };
  });
  const con = createBridgeConsole({ servers: { blender: server }, dir: tmp() });
  const a = await con.bridgeLog({ program: 'blender', since: 0 });
  assert.equal(a.status, 'ok');
  assert.deepEqual(a.lines.map((l) => [l.src, l.level]), [['app', 'info'], ['bridge', 'error']]);
  assert.match(a.lines[0].text, /연결됨\(연결 1번째\)/);
  assert.equal(a.lines[1].t, 10000, '다리 시각(초) → ms');
  assert.deepEqual(a.facts, { timer: { fails: 3 } });
  assert.equal(s.sent[0].cmd.log.since, 0);
  const b = await con.bridgeLog({ program: 'blender', since: a.next });
  assert.deepEqual(b.lines, [], '같은 줄을 두 번 주지 않음');
  assert.equal(s.sent[1].cmd.log.since, 1, '다리에는 다리 번호로 이어 물음');
  mode = 'silent';
  const c1 = await con.bridgeLog({ program: 'blender', since: b.next });
  const c2 = await con.bridgeLog({ program: 'blender', since: c1.next });
  assert.equal(c1.status, 'no-answer');
  assert.equal(c1.lines.length, 1); assert.match(c1.lines[0].text, /답하지 않음 — .*타이머가 멈춤/);
  assert.equal(c2.lines.length, 0, '답이 없는 동안 같은 줄을 반복하지 않음');
  mode = 'ok'; bridgeLines = [...bridgeLines, { seq: 2, t: 11, level: 'info', text: 'works again' }];
  const d = await con.bridgeLog({ program: 'blender', since: c2.next });
  assert.deepEqual(d.lines.map((l) => l.text.slice(0, 20)), ['Blender 다리가 다시 기록 요청에 답함'.slice(0, 20), 'works again']);
  s.state = 'disconnected';
  const e = await con.bridgeLog({ program: 'blender', since: d.next });
  assert.equal(e.status, 'not-connected'); assert.match(e.lines[0].text, /연결이 끊김/);
  s.state = 'ready'; s.session = 2; bridgeLines = [{ seq: 1, t: 20, level: 'info', text: 'new bridge line 1' }];
  const f = await con.bridgeLog({ program: 'blender', since: e.next });
  assert.ok(f.lines.some((l) => /연결 2번째/.test(l.text)) && f.lines.some((l) => l.text === 'new bridge line 1'), '다시 켜진 다리는 처음부터');
  s.rejected = { count: 2, last: 'bad-token' };
  const g = await con.bridgeLog({ program: 'blender', since: f.next });
  assert.ok(g.lines.some((l) => /받지 않음\(2번, 마지막 이유: bad-token\)/.test(l.text)));
});

test('다리 기록: 앱 쪽 고리는 500줄 상한, 넘친 만큼 dropped로 알림 · 모르는 프로그램·엉뚱한 since는 모양 오류', async () => {
  let n = 0;
  const { server } = fakeServer(() => { const lines = Array.from({ length: 300 }, (_, i) => ({ seq: n + i + 1, t: 1, level: 'info', text: `l${n + i + 1}` })); n += 300; return { status: 'applied', detail: '', data: { lines, next: n, dropped: 0 } }; });
  const con = createBridgeConsole({ servers: { td: server }, dir: tmp() });
  await con.bridgeLog({ program: 'td', since: 0 });
  const r = await con.bridgeLog({ program: 'td', since: 0 });
  assert.equal(r.lines.length, 500);
  assert.ok(r.dropped > 0);
  await assert.rejects(con.bridgeLog({ program: 'photoshop', since: 0 }), TypeError);
  await assert.rejects(con.bridgeLog({ program: 'td', since: -1 }), RangeError);
  await assert.rejects(con.bridgeLog({ program: 'td', since: 0, extra: 1 }), TypeError);
  assert.equal((await con.bridgeLog({ program: 'live', since: 0 })).status, 'not-connected', '서버 없는 프로그램은 상태로');
});

// ---- 2단계: 실행 ----
test('사람이 친 스크립트는 바로 실행 — 서명(HMAC link-token)이 다리 쪽 확인과 같고, 실행 기록이 남는다', async () => {
  const dir = tmp(), b = signingBridge(), { server } = fakeServer((c) => b.answer(c));
  const con = createBridgeConsole({ servers: { blender: server }, token: () => TOKEN, dir });
  const r = await con.consoleRun({ program: 'blender', code: 'print(1)', by: 'person', limit: 5 });
  assert.equal(r.status, 'ran', JSON.stringify(r)); assert.equal(r.result, 'ok'); assert.equal(r.how, 'person');
  assert.equal(b.ran.length, 1);
  const file = fs.readFileSync(path.join(dir, 'console-log.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  assert.deepEqual(file.map((e) => [e.program, e.by, e.how, e.status, e.code, e.out]), [['blender', 'person', 'person', 'ran', 'print(1)', 'ran 8\n']]);
  assert.equal(file[0].sha256, crypto.createHash('sha256').update('print(1)').digest('hex'));
  const st = con.consoleState();
  assert.equal(st.history[0].preview, 'print(1)'); assert.equal(st.history[0].code, undefined);
  // 비밀 값이 없으면 콘솔이 닫혀 있음(보내지도 않음)
  const closed = createBridgeConsole({ servers: { blender: server }, token: () => null, dir });
  assert.equal((await closed.consoleRun({ program: 'blender', code: 'x', by: 'person', limit: 5 })).status, 'refused');
  assert.equal(b.ran.length, 1);
});

test('서명이 Python 쪽(cw_console.mac_of)과 글자 하나까지 같다', () => {
  const code = 'import bpy\nprint("한글 ✓")', id = 'c0123456789abcdef';
  const py = spawnSync(PYTHON, ['-c', `import sys; sys.path.insert(0, ${JSON.stringify(path.join(__dirname, '..', 'integrations'))}); import cw_console, json; print(cw_console.mac_of(${JSON.stringify(TOKEN)}, ${JSON.stringify(id)}, 'ai', 7, json.loads(sys.stdin.read())))`], { input: JSON.stringify(code), encoding: 'utf8' });
  assert.equal(py.status, 0, py.stderr);
  assert.equal(py.stdout.trim(), macOf(TOKEN, id, 'ai', 7, code));
});

test('AI 스크립트: 스위치가 꺼져 있으면 허락 없이는 거절 · 허락은 그 실행 한 번·그 글자 그대로 · 허락 창이 없으면 거절', async () => {
  const b = signingBridge(), { server } = fakeServer((c) => b.answer(c)), asked = [];
  let say = false;
  const con = createBridgeConsole({ servers: { td: server }, token: () => TOKEN, dir: tmp(), confirm: async (q) => { asked.push(q); return say; } });
  const no = await con.consoleRun({ program: 'td', code: 'op("/x").destroy()', by: 'ai', limit: 5 });
  assert.equal(no.status, 'refused'); assert.equal(b.ran.length, 0, '허락 없이는 다리에 보내지도 않음');
  assert.equal(asked[0].kind, 'ai-run'); assert.equal(asked[0].code, 'op("/x").destroy()', '허락 창에 그 글자 그대로');
  assert.equal(asked[0].sha256, crypto.createHash('sha256').update('op("/x").destroy()').digest('hex'));
  say = true;
  const yes = await con.consoleRun({ program: 'td', code: 'print(2)', by: 'ai', limit: 5 });
  assert.equal(yes.status, 'ran'); assert.equal(yes.how, 'ai-approved');
  assert.equal(b.ran[0].code, 'print(2)', '허락받은 글자 그대로 보냄'); assert.equal(b.ran[0].by, 'ai');
  say = false;
  const changed = await con.consoleRun({ program: 'td', code: 'print(2) ', by: 'ai', limit: 5 });
  assert.equal(changed.status, 'refused', '앞 허락은 다음 실행(글자가 바뀐 것)에 쓰이지 않음 — 다시 물음');
  const again = await con.consoleRun({ program: 'td', code: 'print(2)', by: 'ai', limit: 5 });
  assert.equal(again.status, 'refused', '같은 글자라도 허락은 한 번');
  assert.equal(asked.length, 4); assert.equal(b.ran.length, 1);
  const long = 'x = 1\n'.repeat(1000);
  await con.consoleRun({ program: 'td', code: long, by: 'ai', limit: 5 });
  assert.match(asked.at(-1).code, /전체 6000자 — 앱 화면에서 전부 보임/); assert.equal(asked.at(-1).length, 6000);
  const noDialog = createBridgeConsole({ servers: { td: server }, token: () => TOKEN, dir: tmp() });
  assert.equal((await noDialog.consoleRun({ program: 'td', code: 'print(3)', by: 'ai', limit: 5 })).status, 'refused');
  assert.equal(b.ran.length, 1);
});

test('AI 콘솔 자유 사용: 사람만 켬(허락 창) · 켜 있으면 AI 바로 실행(허락 창 없음) · 끄면 다시 하나씩 허락 · AI는 켜는 길이 없음', async () => {
  const b = signingBridge(), { server } = fakeServer((c) => b.answer(c)), asked = [];
  let say = false;
  const dir = tmp();
  const con = createBridgeConsole({ servers: { max: server }, token: () => TOKEN, dir, confirm: async (q) => { asked.push(q.kind); return say; } });
  assert.deepEqual(await con.consoleAiFree({ on: true }), { aiFree: false, status: 'refused', detail: '사람이 허락하지 않음' });
  const noDialog = createBridgeConsole({ servers: { max: server }, token: () => TOKEN, dir: tmp() });
  assert.equal((await noDialog.consoleAiFree({ on: true })).aiFree, false, '허락 창이 없으면(화면 코드·AI만으로는) 켤 수 없음');
  say = true;
  assert.deepEqual(await con.consoleAiFree({ on: true }), { aiFree: true });
  say = false;
  for (const code of ['return 1', 'return 2']) {
    const r = await con.consoleRun({ program: 'max', code, by: 'ai', limit: 5 });
    assert.equal(r.status, 'ran'); assert.equal(r.how, 'ai-free');
  }
  assert.deepEqual(asked, ['ai-free', 'ai-free'], '자유 사용 중 AI 실행은 허락 창을 띄우지 않음');
  assert.equal(con.consoleState().aiFree, true);
  assert.deepEqual(await con.consoleAiFree({ on: false }), { aiFree: false });
  assert.equal((await con.consoleRun({ program: 'max', code: 'return 3', by: 'ai', limit: 5 })).status, 'refused', '끄면 다시 허락이 필요');
  const kinds = fs.readFileSync(path.join(dir, 'console-log.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l)).map((e) => e.kind ? `${e.kind}:${e.on}` : `${e.how}:${e.status}`);
  assert.deepEqual(kinds, ['ai-free:true', 'ai-free:ran', 'ai-free:ran', 'ai-free:false', 'refused:refused'], '스위치 켜고 끈 것도 기록');
  // 화면 쪽 모양 검사: 스위치는 진짜 true/false만
  for (const bad of [undefined, {}, { on: 'true' }, { on: 1 }, { on: true, by: 'ai' }]) await assert.rejects(con.consoleAiFree(bad), TypeError);
});

test('멈추기: 기다리는 실행은 보내지 않고 빼고(대기열 비움), 도는 실행은 멈추기 파일에 그 id · 끝나면 파일을 지움', async () => {
  const dir = tmp();
  let release;
  const b = signingBridge();
  const { server } = fakeServer(async (c) => { if (c.console) await new Promise((r) => { release = r; }); return b.answer(c); });
  const con = createBridgeConsole({ servers: { blender: server }, token: () => TOKEN, dir });
  const first = con.consoleRun({ program: 'blender', code: 'while True: pass', by: 'person', limit: 30 });
  const second = con.consoleRun({ program: 'blender', code: 'print("later")', by: 'person', limit: 5 });
  await until('첫 실행이 다리에 감', () => release);
  assert.equal(con.consoleState().waiting, 1, '프로그램마다 한 줄로 차례');
  const st = con.consoleStop({});
  assert.deepEqual(st, { status: 'stopped', dropped: 1, stopping: 1, aiFree: false });
  const running = con.consoleState().running[0].id;
  assert.equal(fs.readFileSync(path.join(dir, 'console-stop'), 'utf8').trim(), running, '다리가 0.2초마다 보는 파일에 그 id');
  release();
  assert.equal((await first).status, 'ran');
  const s2 = await second;
  assert.equal(s2.status, 'stopped'); assert.equal(b.ran.length, 1, '대기열의 것은 보내지 않음');
  assert.equal(fs.existsSync(path.join(dir, 'console-stop')), false, '끝나면 지움(다음 실행이 멈추지 않게)');
  assert.throws(() => con.consoleStop({ x: 1 }), TypeError);
});

test('실행 요청 모양 검사 · 다리가 거절/답 없음/연결 없음이면 그대로 알림(성공으로 치지 않음) · 다리 결과 모양이 틀리면 unknown', async () => {
  let mode = 'reject';
  const { s, server } = fakeServer((c) => mode === 'reject' ? { status: 'rejected', detail: 'no link token in this program' } : mode === 'unknown' ? { status: 'unknown', detail: 'timeout' }
    : { status: 'applied', detail: '', data: { id: 'someone-else', result: 'ok' } });
  const con = createBridgeConsole({ servers: { td: server }, token: () => TOKEN, dir: tmp() });
  const run = (code = 'print(1)') => con.consoleRun({ program: 'td', code, by: 'person', limit: 5 });
  assert.equal((await run()).status, 'rejected');
  mode = 'unknown'; assert.equal((await run()).status, 'unknown');
  mode = 'bad'; assert.equal((await run()).status, 'unknown');
  s.state = 'disconnected'; assert.equal((await run()).status, 'not-connected');
  assert.equal(s.sent.at(-1).waitMs, 10000, '기다림 = 시간 한도 + 5초');
  for (const bad of [undefined, null, {}, { program: 'td', code: 'x', by: 'person' }, { program: 'live', code: 'x', by: 'person', limit: 5 }, { program: 'td', code: '', by: 'person', limit: 5 },
    { program: 'td', code: 'x'.repeat(100001), by: 'person', limit: 5 }, { program: 'td', code: 'x', by: 'robot', limit: 5 }, { program: 'td', code: 'x', by: 'person', limit: 601 }, { program: 'td', code: 1, by: 'person', limit: 5 }])
    await assert.rejects(con.consoleRun(bad), (e) => e instanceof TypeError || e instanceof RangeError, JSON.stringify(bad)?.slice(0, 80));
});

test('AI가 스크립트를 쓰기만 함(실행하지 않음) — 코드 칸만 꺼냄', async () => {
  const b = signingBridge(), { server } = fakeServer((c) => b.answer(c)), prompts = [];
  const con = createBridgeConsole({ servers: { blender: server }, token: () => TOKEN, dir: tmp(), askAI: async (q) => { prompts.push(q); return { model: 'm', content: 'here:\n```python\nprint(D.objects.keys())\n```\nok' }; } });
  const r = await con.consoleAskAI({ program: 'blender', instruction: '물체 이름을 보여 줘' });
  assert.deepEqual(r, { status: 'written', code: 'print(D.objects.keys())', model: 'm' });
  assert.equal(b.ran.length, 0, '쓰기만 하고 보내지 않음');
  assert.match(prompts[0].system, /bpy/);
  assert.equal((await createBridgeConsole({ dir: tmp() }).consoleAskAI({ program: 'td', instruction: 'x' })).status, 'off');
  await assert.rejects(con.consoleAskAI({ program: 'blender', instruction: '' }), RangeError);
});

// ---- loopback: 진짜 TCP ↔ 진짜 다리 스크립트 ----
function homeWithToken() {
  const home = tmp(), folder = path.join(home, 'Documents', 'Creative-Workstation');
  fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(path.join(folder, 'link-token'), TOKEN);
  return { home, folder };
}

test('loopback Blender: 진짜 다리(가짜 bpy)가 진짜 TCP로 — 기록이 앱에 오고, 사람이 친 스크립트가 bpy로 실행되고, 서명 틀린 요청은 거절', async (t) => {
  const port = 17590 + Math.floor(Math.random() * 30);
  const pic = makePictureServer(port, 'Blender');
  await pic.start({ onRaw: () => {} });
  const { home, folder } = homeWithToken(), out = [];
  const child = spawn(PYTHON, [path.join(__dirname, '..', 'integrations', 'tests', 'loopback_peer.py'), 'blender', '20'], { stdio: ['pipe', 'pipe', 'pipe'], env: { ...process.env, CW_PICTURE_PORT: String(port), HOME: home, USERPROFILE: home } });
  child.stdout.on('data', (d) => out.push(String(d))); child.stderr.on('data', (d) => out.push(String(d)));
  const exited = new Promise((r) => child.on('exit', r));
  t.after(async () => { child.kill(); await exited; pic.stop(); });
  const log = () => out.join('').slice(-2000);
  await until('Blender 다리 연결', () => pic.health().state !== 'disconnected', 10000, log);
  const con = createBridgeConsole({ servers: { blender: pic }, token: () => TOKEN, dir: folder });
  const r = await con.consoleRun({ program: 'blender', code: 'D.objects["Cube.001"]["cw_amount"] = 0.77\nprint("set", D.objects["Cube.001"]["cw_amount"])\nlen(D.objects)', by: 'person', limit: 5 });
  assert.equal(r.status, 'ran', `${JSON.stringify(r)}\n${log()}`);
  assert.equal(r.result, 'ok'); assert.equal(r.out, 'set 0.77\n'); assert.match(r.value, /^\d+$/);
  const loop = await con.consoleRun({ program: 'blender', code: 'while True:\n    pass', by: 'person', limit: 1 });
  assert.equal(loop.result, 'timeout', '시간 한도로 끊고 Blender(다리)는 계속 삶');
  const bad = await pic.request({ v: 1, console: { id: 'c99999999999', code: 'raise SystemExit', by: 'person', limit: 5, mac: '0'.repeat(64) } }, 3000);
  assert.equal(bad.status, 'rejected'); assert.match(bad.detail, /not signed/);
  const lines = await until('다리 기록에 실행 줄', async () => { const l = await con.bridgeLog({ program: 'blender', since: 0 }); return l.lines.some((x) => x.src === 'bridge' && /by person: ok/.test(x.text)) && l; }, 6000, log);
  assert.ok(lines.lines.some((x) => x.src === 'bridge' && /not signed/.test(x.text)), '거절한 것도 다리 기록에');
  assert.equal(lines.facts.console, 'on');
  assert.equal(typeof lines.replyMs, 'number');
});

/** 진짜 cw_max_net.js(가짜 max-api) ↔ 진짜 cw_max_patch.js(가짜 [js]) — bridges.test.cjs와 같은 방법(그 파일은 건드리지 않음). */
function loadMax(home, posts) {
  const handlers = new Map(), jsObj = { patcher: { apply: () => {}, filepath: '', wind: { dirty: false }, getnamed: () => null }, box: {} };
  const outlet = (n, kind, ...rest) => { const h = handlers.get(kind); if (h) h(...rest); };
  function Task(fn, self) { this.repeat = () => { this.t = setInterval(() => fn.call(self), 20); }; this.cancel = () => clearInterval(this.t); }
  const src = fs.readFileSync(path.join(__dirname, '..', 'integrations', 'live-max', 'cw_max_patch.js'), 'utf8');
  const api = new Function('outlet', 'Task', 'post', 'File', `${src}\nreturn { command, connected, cwrun, start, stop };`).call(jsObj, outlet, Task, (t) => posts.push(String(t)), function File() { this.isopen = false; });
  for (const k of Object.keys(api)) jsObj[k] = api[k].bind(jsObj);
  const maxApi = { addHandler: (n, f) => handlers.set(n, f), outlet: (kind, text) => { if (kind === 'command') jsObj.command(text); if (kind === 'connected') jsObj.connected(text); if (kind === 'cwrun') jsObj.cwrun(text); }, post: (t) => posts.push(String(t)) };
  const load = Module._load, NET = path.join(__dirname, '..', 'integrations', 'live-max', 'cw_max_net.js'), argv = process.argv[2], oldHome = process.env.HOME;
  Module._load = function (request, ...rest) { return request === 'max-api' ? maxApi : load.call(this, request, ...rest); };
  process.argv[2] = '7424'; process.env.HOME = home;
  try { delete require.cache[require.resolve(NET)]; require(NET); } finally { Module._load = load; process.argv[2] = argv; }
  return { jsObj, handlers, restoreHome: () => { process.env.HOME = oldHome; } };
}

test('loopback Max: 진짜 cw_max_net.js가 기록에 직접 답하고, 서명 맞는 스크립트만 [js]로 넘겨 패치에서 실행(출력·값·오류)', async (t) => {
  const pic = makePictureServer(7424, 'Max', 'max');
  await pic.start({ onState: () => {}, onStructure: () => {}, onValues: () => {} });
  const { home, folder } = homeWithToken(), posts = [];
  const { jsObj, handlers, restoreHome } = loadMax(home, posts);
  t.after(() => { restoreHome(); jsObj.stop(); handlers.get('close')?.(); pic.stop(); });
  handlers.get('port')(7424); jsObj.start();
  await until('Max 다리 연결', () => pic.health().state !== 'disconnected', 8000);
  const con = createBridgeConsole({ servers: { max: pic }, token: () => TOKEN, dir: folder });
  const r = await con.consoleRun({ program: 'max', code: 'post("hello", 1); scope.n = (scope.n || 0) + 1; return { n: scope.n, has: !!patcher };', by: 'person', limit: 5 });
  assert.equal(r.status, 'ran', JSON.stringify(r)); assert.equal(r.out, 'hello 1\n'); assert.equal(r.value, '{"n":1,"has":true}');
  const again = await con.consoleRun({ program: 'max', code: 'return scope.n', by: 'person', limit: 5 });
  assert.equal(again.value, '1', 'scope가 실행 사이에 남음');
  const err = await con.consoleRun({ program: 'max', code: 'nope()', by: 'person', limit: 5 });
  assert.equal(err.result, 'error'); assert.match(err.err, /nope/);
  const bad = await pic.request({ v: 1, console: { id: 'c88888888888', code: 'return 1', by: 'ai', limit: 5, mac: 'f'.repeat(64) } }, 3000);
  assert.equal(bad.status, 'rejected'); assert.match(bad.detail, /not signed/);
  // the bridge says "연결됨" only after the app kept the connection 1 s (MAX-RECONNECT-STORM) — collect until it is there
  let since = 0; const got = [];
  await until('Max 다리 기록의 연결 줄', async () => { const a = await con.bridgeLog({ program: 'max', since }); since = a.next; got.push(...a.lines); return a.status === 'ok' && got.some((x) => /앱에 연결됨\(7424\)/.test(x.text)); }, 6000);
  const l = { facts: (await con.bridgeLog({ program: 'max', since })).facts };
  const texts = got.filter((x) => x.src === 'bridge').map((x) => x.text).join(' | ');
  assert.match(texts, /앱에 연결됨\(7424\)/); assert.match(texts, /by person: ok/); assert.match(texts, /by person: error/); assert.match(texts, /not signed/);
  assert.equal(l.facts.port, 7424);
});
