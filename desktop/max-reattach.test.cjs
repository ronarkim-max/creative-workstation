// MAX-REATTACH-01 (PC 2026-11-22 09:45): Max가 밤새 켜져 있었고 앱을 업데이트로 다시 켰더니 Max 다리가 다시 붙지 않음.
// 다시 붙기 고리는 node.script(cw_max_net.js) 프로세스 안에만 있어, 그 프로세스가 멈추면(상자는 @restart 0) Max 안에서 아무도 다시 켜지 않았다.
// 등급: loopback + fake-sdk. 진짜 cw_max_net.js를 **진짜 Node 자식 프로세스**로(가짜 max-api 모듈 — 부모와 IPC), 진짜 앱 포트 7424(진짜 makePictureServer·
// 비밀 값 인사)에 붙이고, 진짜 cw_max_patch.js([js] 원문, 가짜 패치)가 그 프로세스를 지킨다. 확인 못 함: 진짜 Max 9·Node for Max — real-app(PC 요청 85).
// 고침 빼고 돌려 보기: CW_TEST_NET_FILE=<옛 cw_max_net.js> node --test desktop/max-reattach.test.cjs (옛 파일은 'max-api 거절' 시험에서 프로세스가 죽음)
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const crypto = require('node:crypto');
const { fork } = require('node:child_process');
const c = require('./connections.cjs');
const { maxBridge } = require('./connections-live-max.cjs');

const LIVE_MAX = path.join(__dirname, '..', 'integrations', 'live-max');
const NET = process.env.CW_TEST_NET_FILE || path.join(LIVE_MAX, 'cw_max_net.js');
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cw-reattach-'));
const tokenFile = path.join(home, 'Documents', 'Creative-Workstation', 'link-token');
fs.mkdirSync(path.dirname(tokenFile), { recursive: true });
// 가짜 max-api(자식 프로세스 안): 부모가 보낸 메시지 → 처리기, outlet·post → 부모. FAKE_MAXAPI=reject-post면 post가 거절하는 Max.
const fakeMods = path.join(home, 'node_modules');
fs.mkdirSync(path.join(fakeMods, 'max-api'), { recursive: true });
fs.writeFileSync(path.join(fakeMods, 'max-api', 'index.js'), `
const h = new Map();
process.on('message', (m) => { const f = h.get(m.h); if (f) f(...m.a); });
const mode = process.env.FAKE_MAXAPI || '';
module.exports = {
  addHandler: (n, f) => h.set(n, f),
  outlet: (...a) => { process.send({ o: a }); return Promise.resolve(); },
  post: (t) => { process.send({ p: String(t) }); return mode === 'reject-post' ? Promise.reject(new Error('max-api: Max not ready')) : Promise.resolve(); },
};`);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(what, fn, limit = 8000) {
  const end = Date.now() + limit;
  for (;;) { const v = fn(); if (v) return v; if (Date.now() > end) throw new Error(`기다렸지만 안 됨: ${what}`); await sleep(20); }
}
/** 앱이 켜질 때처럼: 새 비밀 값을 파일에 쓰고 7424에서 기다림 */
async function appStart(states) {
  const t = crypto.randomBytes(32).toString('hex');
  fs.writeFileSync(tokenFile, t); c.setLinkToken(t);
  await c.startMaxBridge((s) => states.push(s), () => {}, () => {});
}
const connected = () => maxBridge.health().state !== 'disconnected';

/** 진짜 Node 프로세스로 cw_max_net.js 하나(Node for Max의 node.script 대신) */
function spawnNet({ mode = '', onOutlet = () => {}, posts = [] } = {}) {
  const env = { ...process.env, HOME: home, USERPROFILE: home, NODE_PATH: fakeMods, FAKE_MAXAPI: mode, CW_NET_RETRY_MS: '100', CW_NET_ACCEPT_MS: '200', CW_NET_ALIVE_MS: '100', CW_NET_CONNECT_MS: '1500' };
  delete env.CW_NET_IN_PROCESS;
  const child = fork(NET, [], { env, stdio: ['ignore', 'ignore', 'pipe', 'ipc'] });
  child.exited = null; child.stderrText = '';
  child.stderr.on('data', (d) => { child.stderrText += d; });
  child.on('exit', (code, sig) => { child.exited = { code, sig }; });
  child.on('message', (m) => { if (m.p) posts.push(m.p); if (m.o) onOutlet(...m.o); });
  child.to = (h, ...a) => { if (child.connected) child.send({ h, a }); };
  return child;
}

/** 진짜 [js] 원문을 가짜 패치 위에: 전역 outlet·Task·post (+ 시험용 짧은 시간 CW_NET_TIMES) */
function loadPatchJs(jsObj, onOutlet, times) {
  const tasks = [], posts = [];
  const outlet = (n, kind, ...rest) => { if (n === 0) onOutlet(kind, ...rest); };
  function Task(fn, thisArg) { this.repeat = () => tasks.push(setInterval(() => fn.call(thisArg), 20)); this.cancel = () => {}; }
  const src = fs.readFileSync(path.join(LIVE_MAX, 'cw_max_patch.js'), 'utf8');
  const api = new Function('outlet', 'Task', 'post', 'CW_NET_TIMES', `${src}\nreturn { command, connected, alive, start };`)
    .call(jsObj, outlet, Task, (t) => posts.push(String(t)), times);
  for (const k of Object.keys(api)) jsObj[k] = api[k].bind(jsObj);
  return { tasks, posts };
}
const maxobj = (maxclass, extra = {}) => ({ maxclass, rect: [30, 100, 200, 22], varname: '', patchcords: { inputs: [], outputs: [] }, getattr: () => null, getboxattr: () => null, ...extra });
/** 가짜 [node.script cw_max_net.js] 상자: script start = 진짜 Node 자식 프로세스를 켬, script stop = 끔 */
function nodeScriptBox(jsObj, opts = {}) {
  const box = maxobj('node.script', { varname: opts.varname ?? 'node', child: null, starts: 0, stops: 0, posts: [] });
  box.message = (sel, act) => {
    if (sel !== 'script') return;
    if (act === 'stop') { box.stops++; if (box.child) { box.child.kill(); box.child = null; } }
    if (act === 'start' && !box.child) {
      box.starts++;
      box.child = spawnNet({ posts: box.posts, onOutlet: (kind, v) => { if (kind === 'connected') jsObj.connected(v); else if (kind === 'command') jsObj.command(v); else if (kind === 'alive') jsObj.alive(); } });
    }
  };
  return box;
}

test.after(() => { c.setLinkToken(null); c.stopMaxBridge(); fs.rmSync(home, { recursive: true, force: true }); });

test('MAX-REATTACH-01: 앱이 꺼졌다가(업데이트) 새 비밀 값으로 다시 켜지면 — 이미 켜진 Max의 다리(진짜 Node 프로세스)가 스스로 다시 붙음', async () => {
  const states = [], posts = [];
  await appStart(states);
  const child = spawnNet({ posts });
  try {
    child.to('port', 7424, 'hb');
    await until('처음 붙음(다리가 앱이 받아 줬다고 앎)', () => posts.some((p) => p.includes('연결됨')));
    c.stopMaxBridge(); // 앱 끔(업데이트)
    await until('끊김을 앎', () => posts.some((p) => p.includes('끊김')));
    await sleep(1500); // 앱이 꺼져 있는 동안(거절 = ECONNREFUSED)
    await appStart(states); // 새 판이 켜짐 — 새 비밀 값
    await until('다시 붙음', connected);
    assert.equal(child.exited, null, '다리 프로세스는 살아 있음');
    await until('다리도 다시 붙었다고 앎', () => posts.filter((p) => p.includes('연결됨')).length === 2);
  } finally { child.kill(); c.stopMaxBridge(); }
});

test('MAX-REATTACH-01: Max가 post를 거절(약속 거절)해도 다리 프로세스가 죽지 않고 앱이 다시 켜지면 다시 붙음 — 고침 전에는 여기서 프로세스가 끝나 영영 안 붙었음', async () => {
  const states = [], posts = [];
  await appStart(states);
  const child = spawnNet({ mode: 'reject-post', posts });
  try {
    child.to('port', 7424, 'hb');
    await until('처음 붙음', connected);
    c.stopMaxBridge();
    await sleep(800);
    assert.equal(child.exited, null, `거절된 post 하나로 다리 프로세스가 끝나면 안 됨(stderr: ${child.stderrText.slice(0, 300)})`);
    await appStart(states);
    await until('다시 붙음', connected);
  } finally { child.kill(); c.stopMaxBridge(); }
});

test('MAX-REATTACH-01: 다리 프로세스가 죽으면(강제 종료) [js]가 alive 끊김을 보고 그 상자에 script stop → start — 사람이 패치를 다시 열거나 Max를 껐다 켜지 않아도 앱에 다시 붙음', async () => {
  const states = [];
  await appStart(states);
  const jsObj = {}, self = maxobj('js');
  const box = nodeScriptBox(jsObj);
  const agent = nodeScriptBox(jsObj, { varname: 'cw_mcp_node' }); agent.message = (sel, act) => { agent.touched = `${sel} ${act}`; }; // 앱의 MCP 에이전트 — 건드리면 안 됨
  jsObj.patcher = { apply: (f) => [self, box, agent].forEach(f), getnamed: (n) => [box, agent].find((o) => o.varname === n) || null, filepath: '', wind: { dirty: false } };
  jsObj.box = self;
  const { tasks, posts } = loadPatchJs(jsObj, (kind, ...a) => box.child?.to(kind, ...a), [600, 400, 4000]);
  try {
    box.message('script', 'start'); // 패치의 loadbang → script start
    jsObj.start();
    await until('처음 붙음', connected);
    await sleep(300); // alive를 들음
    box.child.kill('SIGKILL'); // Node for Max 프로세스가 멈춤(@restart 0이면 Max는 다시 켜지 않음)
    box.child = null;
    await until('끊김', () => !connected());
    await until('[js]가 다시 켬', () => box.starts === 2, 6000);
    await until('다시 붙음', connected, 8000);
    assert.equal(box.stops, 1); assert.equal(agent.touched, undefined, 'MCP 에이전트 상자는 그대로');
    assert.ok(posts.some((p) => p.includes('다시 켭니다(1번째)')), posts.join(' | '));
  } finally { tasks.forEach(clearInterval); if (box.child) box.child.kill(); c.stopMaxBridge(); }
});

test('MAX-REATTACH-01 폭주 막기 · MAX-REOPEN-01: alive를 한 번도 못 들은 다리는 NET_NEVER_MS 뒤에야 다시 켬(처음부터 죽은 다리도 살림 — PC 11-24) · 계속 죽어 있으면 다시 켜기 간격이 두 배씩 · 다리 상자가 둘 이상이면 고르지 않음', async () => {
  const mk = (boxes, times = [100, 200, 5000]) => {
    const jsObj = {}, self = maxobj('js'), calls = [];
    const stubs = boxes.map((b) => ({ ...maxobj('node.script', b), message: (sel, act) => calls.push([b.varname, sel, act, Date.now()]) }));
    jsObj.patcher = { apply: (f) => [self, ...stubs].forEach(f), getnamed: (n) => stubs.find((o) => o.varname === n) || null, filepath: '', wind: { dirty: false } };
    jsObj.box = self;
    const { tasks } = loadPatchJs(jsObj, () => {}, times);
    jsObj.start();
    return { jsObj, calls, stop: () => tasks.forEach(clearInterval) };
  };
  const t0 = Date.now(); const old = mk([{ varname: 'node' }], [100, 200, 5000, 900]);
  const dead = mk([{ varname: 'node' }]);
  const two = mk([{ varname: '' }, { varname: 'x' }]);
  try {
    dead.jsObj.alive(); two.jsObj.alive();
    await sleep(1800);
    const oldStops = old.calls.filter((x) => x[2] === 'stop');
    assert.equal(oldStops.length, 1, `한 번도 답 없는 다리: NET_NEVER_MS(900ms) 뒤 한 번 다시 켬(그 뒤 간격은 늘어남): ${oldStops.length}`);
    assert.ok(oldStops[0][3] - t0 >= 850, '죽음 판정(100ms)보다 훨씬 길게 기다린 뒤');
    assert.deepEqual(two.calls, [], '이름 없는 다리 상자가 둘: 짐작해서 고르지 않음');
    const stops = dead.calls.filter((x) => x[2] === 'stop').map((x) => x[3]);
    assert.ok(stops.length >= 2 && stops.length <= 4, `1.8초에 다시 켜기 2~4번(간격 200·400·800ms…): ${stops.length}`);
    for (let i = 2; i < stops.length; i++) assert.ok(stops[i] - stops[i - 1] >= (stops[i - 1] - stops[i - 2]) * 1.5, '간격이 늘어남');
    assert.ok(dead.calls.every((x) => x[0] === 'node' && x[1] === 'script'));
    await sleep(60); dead.jsObj.alive(); const n = dead.calls.filter((x) => x[2] === 'stop').length;
    const keep = setInterval(() => dead.jsObj.alive(), 30); await sleep(700); clearInterval(keep);
    assert.equal(dead.calls.filter((x) => x[2] === 'stop').length, n, '다시 살아 있으면(alive가 옴) 더 끄지 않음');
  } finally { old.stop(); dead.stop(); two.stop(); }
});

test('MAX-REATTACH-01 패치: 앱의 두 Max 패치에서 다리 상자는 @restart 1(Max가 처리기 안 오류로 멈춘 다리를 다시 켬) · MCP 에이전트는 그대로 앱이 켤 때만(@autostart 0 @restart 0)', () => {
  const texts = (f) => JSON.parse(fs.readFileSync(path.join(LIVE_MAX, f), 'utf8')).patcher.boxes.map((b) => b.box.text).filter((t) => typeof t === 'string' && t.startsWith('node.script'));
  for (const f of ['creative_workstation_bridge.maxpat', 'creative_workstation_max_mcp.maxpat']) assert.ok(texts(f).includes('node.script cw_max_net.js @restart 1'), `${f}: ${texts(f).join(' | ')}`);
  assert.ok(texts('creative_workstation_max_mcp.maxpat').includes('node.script cw_max_mcp_node.js @autostart 0 @restart 0'));
});
