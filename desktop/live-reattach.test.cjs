// LIVE-REATTACH-01 (MAX-REATTACH-01과 같은 고침을 Ableton Live 장치 CW Bridge.amxd에): 다시 붙기 고리는 장치 안 node.script(cw_max_net.js 7423)
// 프로세스 안에만 있어, 그 프로세스가 멈추면(상자는 @restart 0이었음 · 짝 [js] cw_live.js는 상대가 죽었는지 몰랐음) Live 안에서 아무도 다시 켜지 않았다.
// 등급: loopback + fake-sdk. 진짜 cw_max_net.js를 **진짜 Node 자식 프로세스**로(가짜 max-api 모듈 — 부모와 IPC), 진짜 앱 포트 7423(진짜 makePictureServer·
// 비밀 값 인사, role live)에 붙이고, 진짜 cw_live.js([js] 원문, 가짜 LiveAPI·가짜 장치 패처)가 그 프로세스를 지킨다. 장치 파일은 make_amxd.py가 만든 그대로인지 봄.
// 확인 못 함: 진짜 Live 12·Max for Live·Node for Max — real-app(PC 요청 88).
// 고침 빼고 돌려 보기: CW_TEST_LIVE_FILE=<옛 cw_live.js> node --test desktop/live-reattach.test.cjs (옛 파일은 alive가 없어 다시 켜지 않음 → 2·3번 실패)
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const crypto = require('node:crypto');
const { fork, execFileSync } = require('node:child_process');
const c = require('./connections.cjs');

const LIVE_MAX = path.join(__dirname, '..', 'integrations', 'live-max');
const NET = path.join(LIVE_MAX, 'cw_max_net.js');
const LIVE_JS = process.env.CW_TEST_LIVE_FILE || path.join(LIVE_MAX, 'cw_live.js');
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cw-live-reattach-'));
const tokenFile = path.join(home, 'Documents', 'Creative-Workstation', 'link-token');
fs.mkdirSync(path.dirname(tokenFile), { recursive: true });
// 가짜 max-api(자식 프로세스 안): 부모가 보낸 메시지 → 처리기, outlet·post → 부모
const fakeMods = path.join(home, 'node_modules');
fs.mkdirSync(path.join(fakeMods, 'max-api'), { recursive: true });
fs.writeFileSync(path.join(fakeMods, 'max-api', 'index.js'), `
const h = new Map();
process.on('message', (m) => { const f = h.get(m.h); if (f) f(...m.a); });
module.exports = {
  addHandler: (n, f) => h.set(n, f),
  outlet: (...a) => { process.send({ o: a }); return Promise.resolve(); },
  post: (t) => { process.send({ p: String(t) }); return Promise.resolve(); },
};`);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(what, fn, limit = 8000) {
  const end = Date.now() + limit;
  for (;;) { const v = fn(); if (v) return v; if (Date.now() > end) throw new Error(`기다렸지만 안 됨: ${what}`); await sleep(20); }
}
const states = [];
const connectedCount = () => states.filter((s) => s === 'connected').length;
/** 앱이 켜질 때처럼: 새 비밀 값을 파일에 쓰고 7423에서 기다림 */
async function appStart() {
  const t = crypto.randomBytes(32).toString('hex');
  fs.writeFileSync(tokenFile, t); c.setLinkToken(t);
  await c.startAbleton((s) => states.push(s), () => {}, () => {});
}

/** 작은 가짜 Live Object Model: cw_live.js가 구조·값을 읽을 만큼만(트랙 하나) */
function LiveAPI(_cb, p) {
  const o = {
    'live_set': { tempo: 120, is_playing: 0, metronome: 0, current_song_time: 0, tracks: 1, return_tracks: 0 },
    'live_set tracks 0': { name: 'Bass', has_midi_input: 1, mute: 0, output_meter_level: 0.3, devices: 0, clip_slots: 0 },
    'live_set tracks 0 mixer_device volume': { value: 0.85, min: 0, max: 1 }, 'live_set tracks 0 mixer_device panning': { value: 0, min: -1, max: 1 },
    'live_set master_track': { name: 'Master', output_meter_level: 0.6, devices: 0 },
    'live_set master_track mixer_device volume': { value: 0.85, min: 0, max: 1 }, 'live_set master_track mixer_device panning': { value: 0, min: -1, max: 1 },
  }[p];
  this.id = o ? 1 : 0;
  this.get = (k) => [o?.[k] ?? 0]; this.set = () => {}; this.getcount = (k) => o?.[k] ?? 0; this.call = () => null;
}

/** 진짜 Node 프로세스로 cw_max_net.js 하나(장치 안 node.script cw_max_net.js 7423 대신) */
function spawnNet({ onOutlet = () => {}, posts = [] } = {}) {
  const env = { ...process.env, HOME: home, USERPROFILE: home, NODE_PATH: fakeMods, CW_NET_RETRY_MS: '100', CW_NET_ACCEPT_MS: '200', CW_NET_ALIVE_MS: '100', CW_NET_CONNECT_MS: '1500' };
  delete env.CW_NET_IN_PROCESS;
  const child = fork(NET, ['7423'], { env, stdio: ['ignore', 'ignore', 'pipe', 'ipc'] });
  child.exited = null; child.stderrText = '';
  child.stderr.on('data', (d) => { child.stderrText += d; });
  child.on('exit', (code, sig) => { child.exited = { code, sig }; });
  child.on('message', (m) => { if (m.p) posts.push(m.p); if (m.o) onOutlet(...m.o); });
  child.to = (h, ...a) => { if (child.connected) child.send({ h, a }); };
  return child;
}

/** 진짜 cw_live.js 원문을 가짜 장치 위에: 전역 outlet·Task·post·LiveAPI (+ 시험용 짧은 시간 CW_NET_TIMES). 옛 파일엔 alive가 없음 */
function loadLiveJs(jsObj, onOutlet, times) {
  const tasks = [], posts = [];
  const outlet = (n, kind, ...rest) => { if (n === 0) onOutlet(kind, ...rest); };
  function Task(fn, thisArg) { this.repeat = () => tasks.push(setInterval(() => fn.call(thisArg), 20)); this.cancel = () => {}; }
  const src = fs.readFileSync(LIVE_JS, 'utf8');
  const api = new Function('outlet', 'Task', 'post', 'LiveAPI', 'CW_NET_TIMES', `${src}\nreturn { command, connected, bang, alive: typeof alive === 'function' ? alive : function () {} };`)
    .call(jsObj, outlet, Task, (t) => posts.push(String(t)), LiveAPI, times);
  for (const k of Object.keys(api)) jsObj[k] = api[k].bind(jsObj);
  return { tasks, posts };
}
const maxobj = (maxclass, extra = {}) => ({ maxclass, rect: [30, 100, 200, 22], varname: '', ...extra });
/** 가짜 장치 안 [node.script cw_max_net.js 7423] 상자: script start = 진짜 Node 자식 프로세스를 켬, script stop = 끔 */
function nodeScriptBox(jsObj, varname = 'node') {
  const box = maxobj('node.script', { varname, child: null, starts: 0, stops: 0, posts: [] });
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
/** 장치 하나: [live.thisdevice] → script start · [js cw_live.js] bang (make_amxd.py의 줄과 같은 순서) */
function device(times, boxes) {
  const jsObj = {}, self = maxobj('js');
  const list = boxes(jsObj);
  jsObj.patcher = { apply: (f) => [self, ...list].forEach(f), getnamed: (n) => list.find((o) => o.varname === n) || null };
  jsObj.box = self;
  const { tasks, posts } = loadLiveJs(jsObj, (kind, ...a) => list[0].child?.to(kind, ...a), times);
  return { jsObj, list, tasks, posts, stop: () => { tasks.forEach(clearInterval); for (const b of list) if (b.child) b.child.kill(); } };
}

test.after(() => { c.setLinkToken(null); c.stopAbleton(); fs.rmSync(home, { recursive: true, force: true }); });

test('LIVE-REATTACH-01: 앱이 꺼졌다가(업데이트) 새 비밀 값으로 다시 켜지면 — 이미 켜진 Live 장치의 다리(진짜 Node 프로세스, 7423)가 스스로 다시 붙음', async () => {
  await appStart();
  const d = device([600, 400, 4000], (j) => [nodeScriptBox(j)]);
  const box = d.list[0];
  try {
    box.message('script', 'start'); d.jsObj.bang();
    const n0 = connectedCount();
    await until('처음 붙음', () => connectedCount() > n0);
    await until('다리도 붙었다고 앎', () => box.posts.some((p) => p.includes('연결됨(7423)')));
    c.stopAbleton();
    await until('끊김을 앎', () => box.posts.some((p) => p.includes('끊김')));
    await sleep(1200);
    const n1 = connectedCount();
    await appStart();
    await until('다시 붙음', () => connectedCount() > n1);
    assert.equal(box.child.exited, null, '다리 프로세스는 살아 있음');
    assert.equal(box.stops, 0, '프로세스가 살아 있으면 [js]가 다시 켜지 않음(alive가 옴)');
  } finally { d.stop(); c.stopAbleton(); }
});

test('LIVE-REATTACH-01: 장치의 다리 프로세스가 죽으면(강제 종료) cw_live.js가 alive 끊김을 보고 그 상자에 script stop → start — Live 세트를 다시 열거나 장치를 다시 넣지 않아도 앱에 다시 붙음', async () => {
  await appStart();
  const d = device([600, 400, 4000], (j) => [nodeScriptBox(j)]);
  const box = d.list[0];
  try {
    box.message('script', 'start'); d.jsObj.bang();
    const n0 = connectedCount();
    await until('처음 붙음', () => connectedCount() > n0);
    await sleep(300); // alive를 들음
    const n1 = connectedCount();
    box.child.kill('SIGKILL'); box.child = null; // Node for Max 프로세스가 멈춤(@restart 0이면 Max는 다시 켜지 않음)
    await until('[js]가 다시 켬', () => box.starts === 2, 6000);
    await until('다시 붙음', () => connectedCount() > n1, 8000);
    assert.equal(box.stops, 1);
    assert.ok(d.posts.some((p) => p.includes('다시 켭니다(1번째)')), d.posts.join(' | '));
  } finally { d.stop(); c.stopAbleton(); }
});

test('LIVE-REATTACH-01 폭주 막기: alive를 한 번도 못 들은 다리(옛 cw_max_net.js)는 다시 켜지 않음 · 계속 죽어 있으면 다시 켜기 간격이 두 배씩 · 장치에 node.script가 둘 이상이고 이름이 없으면 고르지 않음', async () => {
  const stub = (calls, varname) => (j) => [{ ...maxobj('node.script', { varname }), message: (sel, act) => calls.push([varname, sel, act, Date.now()]) }];
  const oc = [], dc = [], tc = [];
  const old = device([100, 200, 5000], stub(oc, 'node'));
  const dead = device([100, 200, 5000], stub(dc, 'node'));
  const two = device([100, 200, 5000], (j) => [...stub(tc, '')(j), ...stub(tc, 'x')(j)]);
  try {
    for (const x of [old, dead, two]) x.jsObj.bang();
    dead.jsObj.alive(); two.jsObj.alive();
    await sleep(1800);
    assert.deepEqual(oc, [], '옛 다리(alive 없음): 다시 켜지 않음');
    assert.deepEqual(tc, [], '이름 없는 node.script가 둘: 짐작해서 고르지 않음');
    const stops = dc.filter((x) => x[2] === 'stop').map((x) => x[3]);
    assert.ok(stops.length >= 2 && stops.length <= 4, `1.8초에 다시 켜기 2~4번(간격 200·400·800ms…): ${stops.length}`);
    for (let i = 2; i < stops.length; i++) assert.ok(stops[i] - stops[i - 1] >= (stops[i - 1] - stops[i - 2]) * 1.5, '간격이 늘어남');
    assert.ok(dc.every((x) => x[0] === 'node' && x[1] === 'script'));
    await sleep(60); dead.jsObj.alive(); const n = dc.filter((x) => x[2] === 'stop').length;
    const keep = setInterval(() => dead.jsObj.alive(), 30); await sleep(700); clearInterval(keep);
    assert.equal(dc.filter((x) => x[2] === 'stop').length, n, '다시 살아 있으면(alive가 옴) 더 끄지 않음');
  } finally { old.stop(); dead.stop(); two.stop(); }
});

test('LIVE-REATTACH-01 장치 파일: CW Bridge.amxd의 다리 상자는 node.script cw_max_net.js 7423 @restart 1 · 이름 node · 파일은 make_amxd.py가 지금 만드는 것과 바이트까지 같음', () => {
  const read = (f) => { const b = fs.readFileSync(f); assert.equal(b.toString('ascii', 0, 4), 'ampf'); const at = b.indexOf('ptch'); const n = b.readUInt32LE(at + 4); return { bytes: b, patch: JSON.parse(b.toString('utf8', at + 8, at + 8 + n).replace(/\0+$/, '')) }; };
  const cur = read(path.join(LIVE_MAX, 'CW Bridge.amxd'));
  const nodes = cur.patch.patcher.boxes.map((b) => b.box).filter((b) => typeof b.text === 'string' && b.text.startsWith('node.script'));
  assert.equal(nodes.length, 1);
  assert.equal(nodes[0].text, 'node.script cw_max_net.js 7423 @restart 1'); assert.equal(nodes[0].varname, 'node');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cw-amxd-'));
  try {
    fs.copyFileSync(path.join(LIVE_MAX, 'make_amxd.py'), path.join(tmp, 'make_amxd.py'));
    execFileSync(process.platform === 'win32' ? 'python' : 'python3', ['-I', path.join(tmp, 'make_amxd.py')], { stdio: 'ignore' });
    assert.ok(read(path.join(tmp, 'CW Bridge.amxd')).bytes.equals(cur.bytes), '저장소의 장치 파일이 make_amxd.py와 다름 — python3 integrations/live-max/make_amxd.py로 다시 만들기');
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});
