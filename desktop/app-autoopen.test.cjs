// AUTO-OPEN-01 시험 — 앱 켤 때 TD·Max도 켜기 + Claude 부르기 전 깨우기(desktop/app-autoopen.cjs).
// 등급: 단위(가짜 실행기·가짜 연결 검사·가짜 시계). 실제 TD·Max가 PC에서 켜지고 MCP가 붙는지는 실기기(USER_ACTION_QUEUE).
const test = require('node:test');
const assert = require('node:assert/strict');
const { createAutoOpen } = require('./app-autoopen.cjs');

function rig({ installed = ['touchdesigner', 'max'], saved = null, upAfter = 2 } = {}) {
  let file = saved, t = 0; const starts = []; let polls = 0;
  const runner = { exePath: (a) => (installed.includes(a) ? `C:\\${a}.exe` : null), run: () => {}, start: async ({ app }) => { starts.push(app); return { status: 'launching' }; } };
  const o = createAutoOpen({ runner, ensure: async () => { polls++; return polls >= upAfter ? { ok: true } : { ok: false, detail: '안 붙음' }; }, read: () => file, write: (x) => { file = x; }, now: () => t, sleep: async (ms) => { t += ms; } });
  return { o, starts, file: () => file, polls: () => polls };
}

test('기본 켬: 앱 시작 때 설치된 TD·Max만 켬', async () => {
  const k = rig({ installed: ['max'] });
  assert.equal(k.o.get().on, true);
  const r = await k.o.atStartup();
  assert.deepEqual(k.starts, ['max'], '설치 안 된 TD는 건너뜀(실패로 표시하지 않음)');
  assert.equal(r.status, 'done');
});

test('끄면 저장되고 앱 시작 때 켜지 않음 · 깨우기도 이유만', async () => {
  const k = rig();
  assert.deepEqual(k.o.set({ on: false }), { status: 'saved', on: false });
  assert.equal(JSON.parse(k.file()).on, false);
  assert.deepEqual(await k.o.atStartup(), { status: 'off', started: [] });
  const w = await k.o.wake('td');
  assert.equal(w.ok, false); assert.match(w.detail, /꺼져 있어요/);
  assert.deepEqual(k.starts, []);
  assert.equal(k.o.set({ on: 'yes' }).status, 'rejected');
});

test('깨우기: 켜고 붙을 때까지 기다림 · 설치 안 됨은 바로 이유 · 시간 안에 안 붙으면 정직하게 실패', async () => {
  const k = rig({ upAfter: 3 });
  const w = await k.o.wake('td');
  assert.deepEqual(w, { ok: true, woke: true }); assert.deepEqual(k.starts, ['touchdesigner']); assert.equal(k.polls(), 3);
  const n = rig({ installed: [] });
  assert.match((await n.o.wake('max')).detail, /설치되어 있지 않아요/);
  const slow = rig({ upAfter: 1e9 });
  const s = await slow.o.wake('max', 10_000);
  assert.equal(s.ok, false); assert.match(s.detail, /10초 안에 붙지 않았어요/);
  assert.equal((await slow.o.wake('blender')).ok, false);
});

test('processRunning: Windows tasklist에 그 실행 파일 이름이 있을 때만 · 다른 운영체제는 false', () => {
  const { processRunning } = require('./app-autoopen.cjs');
  const seen = [];
  const sp = (out) => (cmd, args) => { seen.push([cmd, ...args]); return { status: 0, stdout: out }; };
  assert.equal(processRunning('max', "C:\\Program Files\\Cycling '74\\Max 9\\Max.exe", { platform: 'win32', spawnSync: sp('"Max.exe","1234","Console","1","200,000 K"\r\n') }), true);
  assert.deepEqual(seen[0].slice(0, 3), ['tasklist', '/FI', 'IMAGENAME eq Max.exe']);
  assert.equal(processRunning('max', 'C:\\x\\Max.exe', { platform: 'win32', spawnSync: sp('INFO: No tasks are running which match the specified criteria.\r\n') }), false);
  assert.equal(processRunning('max', 'C:\\x\\Max.exe', { platform: 'linux', spawnSync: () => { throw new Error('부르면 안 됨'); } }), false);
});
