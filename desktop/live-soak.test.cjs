// PK-03 3A-PK03 시험용 Live 쓰기 부하 장치(live-soak.cjs): 환경 변수가 없으면 아무 일도 안 함 · 모양이 틀리면 돌리지 않음 ·
// 정한 빈도로 보냄 · 답을 기다리는 stats로 Live가 살아 있는지 잼(답 없음 = 시간 넘김으로 셈) · 멈추면 그 뒤에 보내지 않음(H6) · restore는 고른 경우에만.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { parseSoak, runSoak, startFromEnv } = require('./live-soak.cjs');

function clock() {
  let now = 0; const timers = [];
  const every = (fn, ms) => { const t = { fn, ms, at: now + ms, rep: true, on: true }; timers.push(t); return () => { t.on = false; }; };
  const after = (fn, ms) => { timers.push({ fn, ms, at: now + ms, rep: false, on: true }); };
  const advance = async (ms) => {
    const end = now + ms;
    for (;;) {
      const next = timers.filter((t) => t.on && t.at <= end).sort((a, b) => a.at - b.at)[0];
      if (!next) break;
      now = next.at; if (next.rep) next.at += next.ms; else next.on = false;
      next.fn(); await new Promise((r) => setImmediate(r));
    }
    now = end;
  };
  return { now: () => now, every, after, advance };
}

test('CW_LIVE_SOAK가 없으면 아무것도 돌지 않고 파일도 안 만든다', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cw-soak-'));
  assert.equal(startFromEnv({}, { CW_LIVE_SOAK_DIR: dir }), null);
  assert.deepEqual(fs.readdirSync(dir), []);
});

test('모양이 틀린 설정은 거절(모르는 키·Live 아닌 경로·범위 밖 빈도) — 돌리지 않고 이유만 기록', () => {
  assert.match(parseSoak('nope').error, /JSON/);
  assert.match(parseSoak(JSON.stringify({ path: '/live/t1/d0', par: 'p1', evil: 1 })).error, /unknown key/);
  assert.match(parseSoak(JSON.stringify({ path: '/project1/x', par: 'p1' })).error, /path/);
  assert.match(parseSoak(JSON.stringify({ path: '/live/t1/d0', par: 'volume' })).error, /par/);
  assert.match(parseSoak(JSON.stringify({ path: '/live/t1/d0', par: 'p1', hz: 50 })).error, /hz/);
  assert.match(parseSoak(JSON.stringify({ path: '/live/t1/d0', par: 'p1', lo: 1, hi: 1 })).error, /lo\/hi/);
  const ok = parseSoak(JSON.stringify({ path: '/live/t1/d0', par: 'p2', hz: 4, minutes: 10, label: 'H2-4hz' }));
  assert.deepEqual(ok.config, { path: '/live/t1/d0', par: 'p2', hz: 4, minutes: 10, lo: 0, hi: 1, wave: 'random', restore: false, label: 'H2-4hz' });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cw-soak-'));
  let calls = 0;
  assert.equal(startFromEnv({ abletonSet: () => { calls++; return { status: 'sent' }; } }, { CW_LIVE_SOAK: '{"path":"/x"}', CW_LIVE_SOAK_DIR: dir }), null);
  const [f] = fs.readdirSync(dir); assert.match(fs.readFileSync(path.join(dir, f), 'utf8'), /"ev":"invalid"/);
  assert.equal(calls, 0);
});

test('정한 빈도로 보내고(4번/초 · 10초 = 40) 5초마다 답을 기다리는 stats로 Live 응답 시간을 잼 · 시간이 끝나면 멈춤', async () => {
  const c = clock(), lines = [], sets = [];
  const cfg = parseSoak(JSON.stringify({ path: '/live/t1/d0', par: 'p2', hz: 4, minutes: 10 / 60, lo: 0, hi: 1 })).config;
  runSoak(cfg, { ...c, line: (o) => lines.push(o), rand: () => 0.25, set: (x) => { sets.push(x); return { status: 'sent' }; }, writes: () => Promise.resolve({ status: 'applied', data: { writes: sets.length } }) });
  await c.advance(12000);
  assert.equal(sets.length, 40);
  assert.ok(sets.every((x) => x.path === '/live/t1/d0' && x.par === 'p2' && x.value === 0.25 && /^m[0-9a-z]+$/.test(x.id)));
  const probes = lines.filter((l) => l.ev === 'probe');
  assert.equal(probes.length, 2); assert.ok(probes.every((p) => p.ok && p.ms === 0), JSON.stringify(probes));
  const end = lines.find((l) => l.ev === 'end');
  assert.equal(end.why, 'time'); assert.equal(end.sent, 40); assert.equal(end.probes.timeouts, 0);
  assert.ok(!('restore' in end), 'restore를 고르지 않으면 restore하지 않음');
  assert.match(lines[0].note, /NOT exercised/, '그물 경로를 시험한 것처럼 기록하지 않음');
});

test('Live가 답하지 않으면(멈춤) 시간 넘김으로 셈 — 보낸 수와 함께 기록', async () => {
  const c = clock(), lines = [];
  const cfg = parseSoak(JSON.stringify({ path: '/live/t1/d0', par: 'p2', hz: 10, minutes: 1 })).config;
  runSoak(cfg, { ...c, line: (o) => lines.push(o), rand: Math.random, set: () => ({ status: 'sent' }), writes: () => new Promise(() => {}) });
  await c.advance(10000);
  const bad = lines.filter((l) => l.ev === 'probe' && !l.ok);
  assert.equal(bad.length, 1); assert.match(bad[0].why, /no reply/); assert.ok(bad[0].sent >= 85);
});

test('멈추면(앱 끄기) 그 뒤에는 값을 보내지 않음(H6) · 연결 안 됨은 보낸 것으로 세지 않음', async () => {
  const c = clock(), lines = []; let n = 0, connected = false;
  const cfg = parseSoak(JSON.stringify({ path: '/live/t1/d0', par: 'p2', hz: 2, minutes: 10 })).config;
  const s = runSoak(cfg, { ...c, line: (o) => lines.push(o), rand: Math.random, set: () => { n++; return { status: connected ? 'sent' : 'not-connected' }; }, writes: () => Promise.resolve({ status: 'applied' }) });
  await c.advance(2000); connected = true; await c.advance(3000);
  s.stop('app-quit'); const after = n;
  await c.advance(10000);
  assert.equal(n, after, '멈춘 뒤 보내기 0');
  const end = lines.find((l) => l.ev === 'end');
  assert.equal(end.why, 'app-quit'); assert.equal(end.notConnected, 4); assert.equal(end.sent, 6);
});

test('restore를 고르면 시간이 끝날 때 한 번만 restore(우리가 넣은 값 그대로인 곳만 — 다리가 정함)', async () => {
  const c = clock(), lines = [], asked = [];
  const cfg = parseSoak(JSON.stringify({ path: '/live/t1/d0', par: 'p2', hz: 1, minutes: 0.1, restore: true })).config;
  runSoak(cfg, { ...c, line: (o) => lines.push(o), rand: Math.random, set: () => ({ status: 'sent' }), writes: (x) => { asked.push(x.action); return Promise.resolve({ status: 'applied', data: { restored: 1, kept: 0 } }); } });
  await c.advance(7000);
  assert.deepEqual(asked.filter((a) => a === 'restore'), ['restore']);
  assert.deepEqual(lines.find((l) => l.ev === 'end').restore.data, { restored: 1, kept: 0 });
});
