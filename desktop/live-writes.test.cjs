// PK-03 / LIVE-HANG(DEF-03): 앱이 Live 값을 거듭 보낼 때 Live 메인 스레드에서 무엇이 얼마나 일어나나(가짜 스케줄러로 셈).
// 원인 후보(코드에서 찾음): 값 쓰기 하나마다 다음 틱(100ms)에 **전체 구조를 다시 읽음**(LiveAPI 수천 개). 2~10번/초 쓰면 초당 3~11번.
// 진짜 cw_live.js 원문을 가짜 LiveAPI·Task 위에 올린다. 진짜 Live 12에서의 확인은 REAL_APP_CHECKLIST 3A-PK03.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');

/** 보통 크기의 세트: 트랙 12 × 장치 4 × 파라미터 32 */
function fakeSet({ tracks = 12, devices = 4, params = 32 } = {}) {
  const o = { 'live_set': { tempo: 120, is_playing: 1, metronome: 0, current_song_time: 0, tracks, return_tracks: 0 } };
  for (let t = 0; t < tracks; t++) {
    o[`live_set tracks ${t}`] = { name: `T${t}`, has_midi_input: 1, mute: 0, output_meter_level: 0.1, devices, clip_slots: 2 };
    o[`live_set tracks ${t} mixer_device volume`] = { value: 0.85, min: 0, max: 1 }; o[`live_set tracks ${t} mixer_device panning`] = { value: 0, min: -1, max: 1 };
    o[`live_set tracks ${t} clip_slots 0`] = { has_clip: 0 }; o[`live_set tracks ${t} clip_slots 1`] = { has_clip: 0 };
    for (let d = 0; d < devices; d++) {
      o[`live_set tracks ${t} devices ${d}`] = { name: `Dev${d}`, class_name: 'Operator', parameters: params };
      for (let p = 0; p < params; p++) o[`live_set tracks ${t} devices ${d} parameters ${p}`] = { name: `P${p}`, value: 0.5, min: 0, max: 1, is_enabled: 1 };
    }
  }
  o['live_set master_track'] = { name: 'Master', output_meter_level: 0.2, devices: 0 };
  o['live_set master_track mixer_device volume'] = { value: 0.85, min: 0, max: 1 }; o['live_set master_track mixer_device panning'] = { value: 0, min: -1, max: 1 };
  const meter = { created: 0, gets: 0, sets: 0, setsInsideMessage: 0 };
  const ctx = { inMessage: false };
  function LiveAPI(_cb, p) {
    meter.created++;
    const x = o[p]; this.path = p; this.id = x ? 1 : 0;
    this.get = (k) => { meter.gets++; return Array.isArray(x?.[k]) ? x[k] : [x?.[k] ?? 0]; };
    this.set = (k, v) => { meter.sets++; if (ctx.inMessage) meter.setsInsideMessage++; if (x) x[k] = v; };
    this.getcount = (k) => { meter.gets++; return x?.[k] ?? 0; };
    this.call = (fn, ...a) => { if (fn === 'create_clip') { o[p].has_clip = 1; o[`${p} clip`] = { name: '', length: a[0], is_playing: 0 }; } };
  }
  return { o, meter, ctx, LiveAPI };
}

// SpiderMonkey 흉내: 모든 객체에 watch()가 있음(진짜 Max [js]) — bridges.test.cjs와 같은 조건
const SM = Object.create(Object.prototype, { watch: { value() {}, enumerable: false } });
const sm = (v) => { if (v && typeof v === 'object') { if (!Array.isArray(v)) Object.setPrototypeOf(v, SM); Object.values(v).forEach(sm); } return v; };

/** 진짜 cw_live.js를 올리고, 틱은 손으로(가짜 스케줄러) */
function load(set) {
  const out = { structure: [], values: [], ack: [] };
  let tickFn = null;
  function Task(fn, self) { this.repeat = () => { tickFn = () => fn.call(self); }; this.cancel = () => {}; }
  const outlet = (i, kind, text) => { if (i === 0 && out[kind]) out[kind].push(text); };
  const src = fs.readFileSync(path.join(__dirname, '..', 'integrations', 'live-max', 'cw_live.js'), 'utf8');
  const self = {};
  const api = new Function('outlet', 'Task', 'LiveAPI', 'JSON', `${src}\nreturn { command, connected, bang };`).call(self, outlet, Task, set.LiveAPI, { parse: (t) => sm(JSON.parse(t)), stringify: JSON.stringify });
  api.bang();
  // node.script에서 온 메시지 하나 = Max가 [js]에 넘기는 한 번. 그 안에서 Live를 바꾸는지 셈(알림 중 바꾸기 금지 규칙과 같은 꼴)
  const send = (obj) => { set.ctx.inMessage = true; try { api.command(JSON.stringify(obj)); } finally { set.ctx.inMessage = false; } };
  return { out, send, tick: () => tickFn(), api };
}
const P = (t, d, p) => ({ path: `/live/t${t}/d${d}`, par: `p${p}` });
const stats = (L) => { L.send({ v: 1, ack: 's', liveWrites: 'stats' }); return JSON.parse(L.out.ack.at(-1)).data; };

test('값 10번/초를 3초 보내도 전체 구조 읽기는 1초에 한 번(쓰기마다 다시 읽지 않음) · 마지막 값이 들어감', () => {
  const set = fakeSet(), L = load(set);
  L.tick(); // 첫 구조
  const perSnapshot = set.meter.created;
  assert.ok(perSnapshot > 1500, `보통 세트의 구조 한 번 = LiveAPI ${perSnapshot}개`);
  const before = set.meter.created;
  for (let i = 0; i < 30; i++) { L.send({ v: 1, set: { ...P(0, 0, 1), value: (i % 10) / 10 } }); L.tick(); }
  const st = stats(L);
  assert.ok(st.snapshots <= 4, `3초 동안 구조 ${st.snapshots}번(예전: 쓰기마다 → 30번 넘음)`);
  assert.equal(st.forcedSnapshots, 0, '값 쓰기는 구조를 다시 읽게 하지 않음');
  assert.equal(st.writes, 30);
  assert.equal(set.o['live_set tracks 0 devices 0 parameters 1'].value, 0.9);
  const perSecond = (set.meter.created - before) / 3;
  assert.ok(perSecond < perSnapshot * 1.6, `초당 LiveAPI ${Math.round(perSecond)}개(구조 한 번 ${perSnapshot}개의 약 1배) — 예전 식이면 약 11배`);
});

test('쓰기는 메시지 안에서 Live를 바꾸지 않고 다음 틱에서(재진입 차단) · 한 틱 사이 같은 값은 마지막 것만', () => {
  const set = fakeSet({ tracks: 2 }), L = load(set);
  L.tick();
  for (const v of [0.1, 0.2, 0.3]) L.send({ v: 1, set: { ...P(1, 0, 3), value: v } });
  assert.equal(set.meter.setsInsideMessage, 0, '메시지 처리 중 set 0번');
  assert.equal(set.o['live_set tracks 1 devices 0 parameters 3'].value, 0.5, '아직 안 바뀜');
  L.tick();
  assert.equal(set.o['live_set tracks 1 devices 0 parameters 3'].value, 0.3);
  const st = stats(L);
  assert.equal(st.coalesced, 2); assert.equal(st.writes, 1);
  assert.equal(set.meter.setsInsideMessage, 0);
});

test('사람이 확인하는 쓰기(ack 있음)는 그대로 바로 적용·답 · 그새 바뀌었으면 거절(덮지 않음)', () => {
  const set = fakeSet({ tracks: 1 }), L = load(set);
  L.tick();
  L.send({ v: 1, ack: 'a1', set: { ...P(0, 0, 2), value: 0.8, expect: 0.5 } });
  assert.equal(JSON.parse(L.out.ack.at(-1)).status, 'applied');
  L.send({ v: 1, ack: 'a2', set: { ...P(0, 0, 2), value: 0.1, expect: 0.5 } });
  const a2 = JSON.parse(L.out.ack.at(-1));
  assert.equal(a2.status, 'rejected'); assert.match(a2.detail, /changed in Ableton/);
  assert.equal(stats(L).forcedSnapshots, 0);
});

test('새 클립 5개를 잇달아 만들어도 추가 구조 읽기는 0.5초에 한 번까지', async () => {
  const set = fakeSet({ tracks: 6 }), L = load(set);
  L.tick();
  for (let t = 0; t < 5; t++) { L.send({ v: 1, ack: `c${t}`, clip: { path: `/live/t${t}/c0`, length: 4, name: 'x', notes: [] } }); L.tick(); }
  const st = stats(L);
  assert.ok(st.forcedSnapshots <= 1, `추가 구조 ${st.forcedSnapshots}번`);
  await new Promise((r) => setTimeout(r, 550)); L.tick();
  assert.ok(stats(L).forcedSnapshots <= 2, '0.5초 뒤 한 번 더(새 클립이 보이게)');
  assert.ok(L.out.structure.at(-1).includes('"/live/t4/c0"'), '마지막 새 클립이 구조에 보임');
});

test('연결이 끊기면 기다리던 쓰기를 버린다(늦게 옛 값을 넣지 않음)', () => {
  const set = fakeSet({ tracks: 1 }), L = load(set);
  L.tick();
  L.send({ v: 1, set: { ...P(0, 0, 4), value: 0.9 } });
  L.api.connected(0);
  L.tick();
  assert.equal(set.o['live_set tracks 0 devices 0 parameters 4'].value, 0.5);
  assert.equal(stats(L).writes, 0);
});

test('되돌리기(restore): 우리가 넣은 값 그대로면 원래 값으로, 사람이 그새 바꿨으면 그대로 두고 알림(CAS)', () => {
  const set = fakeSet({ tracks: 1 }), L = load(set);
  L.tick();
  L.send({ v: 1, set: { ...P(0, 0, 5), value: 0.9 } }); L.send({ v: 1, set: { ...P(0, 0, 6), value: 0.7 } }); L.tick();
  set.o['live_set tracks 0 devices 0 parameters 6'].value = 0.33; // 사람이 Live에서 돌림
  L.send({ v: 1, ack: 'r', liveWrites: 'restore' });
  const r = JSON.parse(L.out.ack.at(-1));
  assert.equal(r.status, 'applied'); assert.equal(r.data.restored, 1); assert.equal(r.data.kept, 1); assert.match(r.detail, /changed in Live since/);
  assert.equal(set.o['live_set tracks 0 devices 0 parameters 5'].value, 0.5, '원래 값');
  assert.equal(set.o['live_set tracks 0 devices 0 parameters 6'].value, 0.33, '사람 값은 그대로');
});

test('읽기만 하는 길은 그대로: 구조 내용·1초 주기·값 10번/초', () => {
  const set = fakeSet({ tracks: 2, devices: 1, params: 3 }), L = load(set);
  for (let i = 0; i < 20; i++) L.tick();
  assert.equal(L.out.values.length, 20, '값은 틱마다');
  assert.equal(L.out.structure.length, 1, '바뀐 것이 없으면 구조는 다시 안 보냄');
  const s = JSON.parse(L.out.structure[0]);
  assert.deepEqual(s.ops.find((x) => x.path === '/live/t0/d0').pars.map((p) => p.name), ['p0', 'p1', 'p2']);
  assert.equal(stats(L).snapshots, 2, '읽기는 1초(10틱)에 한 번');
});
