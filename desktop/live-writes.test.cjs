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
  let nextId = 0;
  function LiveAPI(_cb, p) {
    meter.created++;
    // Live: every object has an id that stays with it when tracks/devices move ('id N' path finds it again)
    if (/^id \d+$/.test(p)) p = Object.keys(o).find((k) => String(o[k].__id) === p.slice(3)) ?? p;
    const x = o[p]; this.path = p; if (x && x.__id === undefined) Object.defineProperty(x, '__id', { value: ++nextId, enumerable: false }); this.id = x ? x.__id : 0;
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

/** 손 시계: [js] 안의 Date.now()를 시험이 정함(실제 시간을 기다리지 않음) */
function fakeClock(start = 1_000_000) { const c = { t: start, now: () => c.t, advance: (ms) => { c.t += ms; } }; return c; }
/** 진짜 cw_live.js를 올리고, 틱은 손으로(가짜 스케줄러) · clock을 주면 Date.now()도 손으로 */
function load(set, clock = null) {
  const out = { structure: [], values: [], ack: [] };
  let tickFn = null;
  function Task(fn, self) { this.repeat = () => { tickFn = () => fn.call(self); }; this.cancel = () => {}; }
  const outlet = (i, kind, text) => { if (i === 0 && out[kind]) out[kind].push(text); };
  const src = fs.readFileSync(path.join(__dirname, '..', 'integrations', 'live-max', 'cw_live.js'), 'utf8');
  const self = {};
  const D = clock ? { now: clock.now } : Date;
  const api = new Function('outlet', 'Task', 'LiveAPI', 'JSON', 'Date', `${src}\nreturn { command, connected, bang };`).call(self, outlet, Task, set.LiveAPI, { parse: (t) => sm(JSON.parse(t)), stringify: JSON.stringify }, D);
  api.bang();
  // node.script에서 온 메시지 하나 = Max가 [js]에 넘기는 한 번. 그 안에서 Live를 바꾸는지 셈(알림 중 바꾸기 금지 규칙과 같은 꼴)
  const send = (obj) => { set.ctx.inMessage = true; try { api.command(JSON.stringify(obj)); } finally { set.ctx.inMessage = false; } };
  return { out, send, tick: () => { if (clock) clock.advance(100); tickFn(); }, api };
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

test('사람이 확인하는 쓰기(ack 있음)는 그대로 바로 적용·답 · 그새 바뀌었으면 거절(덮지 않음) · 적용되면 새 값이 담긴 구조를 곧(0.2초 안) 보냄', () => {
  const set = fakeSet({ tracks: 1 }), clock = fakeClock(), L = load(set, clock);
  L.tick();
  L.send({ v: 1, ack: 'a1', set: { ...P(0, 0, 2), value: 0.8, expect: 0.5 } });
  assert.equal(JSON.parse(L.out.ack.at(-1)).status, 'applied');
  L.send({ v: 1, ack: 'a2', set: { ...P(0, 0, 2), value: 0.1, expect: 0.5 } });
  const a2 = JSON.parse(L.out.ack.at(-1));
  assert.equal(a2.status, 'rejected'); assert.match(a2.detail, /changed in Ableton/);
  L.tick(); L.tick();
  assert.equal(stats(L).forcedSnapshots, 1, '적용된 사람 고치기 한 번 = 앞당긴 구조 한 번(거절은 안 앞당김)');
  assert.equal(JSON.parse(L.out.structure.at(-1)).ops.find((x) => x.path === '/live/t0/d0').pars.find((q) => q.name === 'p2').value, 0.8);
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

// ---- PK-03 2단계(작업자 C, 2026-11-09): 쓰기 가능 판정 · 사람 우선(손/USB MIDI) · 자동화 · trace · 틱 분포 · 에코 ----
const KEY = (t, d, p) => `/live/t${t}/d${d}|p${p}`;
const PAR = (set, t, d, p) => set.o[`live_set tracks ${t} devices ${d} parameters ${p}`];

test('§16.2-5 자동화가 있는 파라미터: 그물(자동) 쓰기는 거절·이유 남김(값 안 바뀜) · 사람이 확인한 고치기는 되고 "자동화를 덮음"을 알림', () => {
  const set = fakeSet({ tracks: 1 }), L = load(set);
  L.tick();
  PAR(set, 0, 0, 1).automation_state = 1; // Live: 1 = automation active
  for (let i = 0; i < 5; i++) { L.send({ v: 1, set: { ...P(0, 0, 1), value: 0.1 * i } }); L.tick(); }
  assert.equal(PAR(set, 0, 0, 1).value, 0.5, '자동 쓰기가 자동화를 덮지 않음');
  const st = stats(L);
  assert.equal(st.writes, 0); assert.ok(st.refused >= 5);
  assert.match(st.refusedBy[KEY(0, 0, 1)], /has automation in this Set .* read only/);
  assert.equal(set.meter.setsInsideMessage, 0);
  L.send({ v: 1, ack: 'h', set: { ...P(0, 0, 1), value: 0.8, expect: 0.5 } });
  const a = JSON.parse(L.out.ack.at(-1));
  assert.equal(a.status, 'applied'); assert.match(a.detail, /overrides its automation/);
  PAR(set, 0, 0, 2).automation_state = 2; // overridden (Re-Enable Automation 켜짐)
  L.send({ v: 1, set: { ...P(0, 0, 2), value: 0.9 } }); L.tick();
  assert.equal(PAR(set, 0, 0, 2).value, 0.5);
  assert.match(stats(L).refusedBy[KEY(0, 0, 2)], /automation is overridden/);
});

test('§16.2-5 Live가 막은 파라미터(is_enabled 0 = 매크로·live.remote~ / state 2 = 바꿀 수 없음)는 자동·사람 쓰기 모두 거절 · 읽기(watch)는 됨', () => {
  const set = fakeSet({ tracks: 1 }), L = load(set);
  L.tick();
  PAR(set, 0, 0, 3).is_enabled = 0; PAR(set, 0, 0, 4).state = 2;
  L.send({ v: 1, set: { ...P(0, 0, 3), value: 0.9 } }); L.send({ v: 1, set: { ...P(0, 0, 4), value: 0.9 } }); L.tick();
  const st = stats(L);
  assert.match(st.refusedBy[KEY(0, 0, 3)], /disabled in Live \(macro-controlled, live\.remote~/);
  assert.match(st.refusedBy[KEY(0, 0, 4)], /cannot be changed in Live right now \(state 2\)/);
  L.send({ v: 1, ack: 'e', set: { ...P(0, 0, 4), value: 0.9, expect: 0.5 } });
  assert.equal(JSON.parse(L.out.ack.at(-1)).status, 'rejected');
  assert.equal(PAR(set, 0, 0, 3).value, 0.5); assert.equal(PAR(set, 0, 0, 4).value, 0.5);
  L.send({ v: 1, ack: 'w', watch: { rev: 1, targets: [P(0, 0, 3), P(0, 0, 4)] } });
  assert.deepEqual(JSON.parse(L.out.ack.at(-1)).data.ranges, [[0, 1, 0], [0, 1, 0]], '읽기는 그대로');
});

test('자동화가 재생 중(값이 매 틱 바뀜)이어도 그물 쓰기는 하나도 안 들어감 · 구조 읽기도 늘지 않음', () => {
  const set = fakeSet({ tracks: 2 }), L = load(set);
  L.tick();
  const p = PAR(set, 1, 0, 0); p.automation_state = 1;
  for (let i = 0; i < 30; i++) { p.value = (i % 7) / 7; L.send({ v: 1, set: { ...P(1, 0, 0), value: 0.99 } }); L.tick(); }
  assert.notEqual(p.value, 0.99);
  const st = stats(L);
  assert.equal(st.writes, 0); assert.equal(st.forcedSnapshots, 0); assert.ok(st.snapshots <= 4);
});

test('USB MIDI·마우스로 사람이 같은 노브를 같이 돌리면: 앱은 그 노브에서 2초 비킴(사람 우선) · 사람이 멈추면 다시 씀 · 되돌리기는 사람 값을 덮지 않음', () => {
  const set = fakeSet({ tracks: 1 }), clock = fakeClock(), L = load(set, clock);
  L.tick();
  const p = PAR(set, 0, 0, 5);
  const appWrites = () => stats(L).writes;
  for (let i = 0; i < 5; i++) { L.send({ v: 1, set: { ...P(0, 0, 5), value: 0.6 + i * 0.01 } }); L.tick(); }
  assert.equal(appWrites(), 5); assert.equal(p.value, 0.64);
  // 사람이 컨트롤러를 1초 동안 돌림(틱 사이마다 값이 바뀜) — 앱은 계속 보냄
  for (let i = 0; i < 10; i++) { p.value = 0.2 + i * 0.02; L.send({ v: 1, set: { ...P(0, 0, 5), value: 0.7 } }); L.tick(); }
  let st = stats(L);
  assert.equal(st.writes, 5, '사람이 돌리는 동안 앱 쓰기 0'); assert.ok(st.foreign >= 9, `사람 바뀜 ${st.foreign}번 알아챔`); assert.ok(st.held >= 9);
  assert.equal(p.value, 0.38, '사람 값 그대로');
  assert.ok(st.trace.some((e) => e.result === 'foreign') && st.trace.some((e) => e.result === 'held'));
  // 사람이 손을 뗌 → 2초(HOLD_MS) 지나면 앱이 다시 씀
  for (let i = 0; i < 25; i++) { L.send({ v: 1, set: { ...P(0, 0, 5), value: 0.7 } }); L.tick(); }
  st = stats(L);
  assert.ok(st.writes > 5, '다시 씀'); assert.equal(p.value, 0.7); assert.equal(st.holdMs, 2000);
  // 다시 사람이 돌리고 → 그물 멈춤(restore): 사람 값은 덮지 않음
  p.value = 0.11;
  L.send({ v: 1, ack: 'r', liveWrites: 'restore' });
  const r = JSON.parse(L.out.ack.at(-1));
  assert.equal(r.data.restored, 0); assert.equal(r.data.kept, 1); assert.equal(p.value, 0.11);
});

test('§16.2-2 trace: 쓰기 하나를 받음 → 합침/적용 → Live가 가진 값(rb) → 다음 watch 읽기(에코 = 우리 값이 돌아옴)까지 · 앱 id가 오면 그대로', () => {
  const set = fakeSet({ tracks: 1 }), clock = fakeClock(), L = load(set, clock);
  L.tick();
  L.send({ v: 1, ack: 'w', watch: { rev: 2, targets: [P(0, 0, 7)] } }); // 같은 노브를 받기도 함(H3 조건)
  L.send({ v: 1, set: { ...P(0, 0, 7), value: 0.25, id: 'm1' } });
  L.send({ v: 1, set: { ...P(0, 0, 7), value: 0.3, id: 'm2' } }); // 같은 틱 안 → m1은 합쳐짐
  L.tick();
  L.tick(); // 이 틱의 values()가 우리 값을 읽음
  const st = stats(L), m1 = st.trace.find((e) => e.id === 'm1'), m2 = st.trace.find((e) => e.id === 'm2');
  assert.equal(m1.result, 'coalesced'); assert.equal(m1.by, m2.seq);
  assert.equal(m2.result, 'applied'); assert.equal(m2.rb, 0.3); assert.ok(m2.at >= m2.rx);
  assert.equal(m2.readValue, 0.3); assert.equal(m2.echo, true, '받은 값 = 우리가 쓴 값(반사)'); assert.ok(m2.readAt >= m2.at, "같은 틱의 values()가 적용 바로 뒤에 읽음");
  assert.ok(st.echoReads >= 1); assert.equal(st.otherReads, 0);
  // 사람이 바꾼 뒤의 읽기는 에코가 아님
  PAR(set, 0, 0, 7).value = 0.9; L.tick();
  assert.ok(stats(L).otherReads >= 1);
  assert.equal(st.received, 2); assert.equal(st.maxPending, 1);
});

test('§16.2-2 stats: 틱 시간·틱 간격 분포(p50/p95/max) · 대기열 길이 — Live 메인 스레드가 늦으면 간격에 보임', () => {
  const set = fakeSet({ tracks: 1, devices: 1, params: 3 }), clock = fakeClock(), L = load(set, clock);
  for (let i = 0; i < 19; i++) L.tick();
  clock.advance(800); L.tick(); // 한 번 0.9초 늦음(Live가 바빴음)
  for (let i = 0; i < 9; i++) L.send({ v: 1, set: { ...P(0, 0, i % 3), value: 0.1 * i } });
  const st = stats(L);
  assert.equal(st.pending, 3, '같은 값은 합쳐 3개 대기'); assert.equal(st.maxPending, 3);
  assert.equal(st.tickGapMs.n, 19); assert.equal(st.tickGapMs.p50, 100); assert.equal(st.tickGapMs.max, 900);
  assert.ok(st.tickMs.n === 20 && st.tickMs.p95 !== null && st.tickMs.max !== null);
  L.api.connected(0);
  const after = stats(L);
  assert.equal(after.pending, 0); assert.equal(after.dropped, 3, '끊기면 버린 쓰기를 셈');
  assert.ok(after.trace.filter((e) => e.result === 'dropped').every((e) => e.reason === 'disconnected'));
});

// ---- Max(cw_max_patch.js): 같은 꼴(명령마다 구조 전체 + 저장된 패치 파일 다시 읽기)인지 · 고친 뒤 ----
/** 보통 크기의 Max 패치: 상자 150개(그중 UI 숫자 상자 20개) — 저장된 .maxpat도 있음 */
function fakeMax({ boxes = 150, ui = 20 } = {}) {
  const meter = { applies: 0, getvalue: 0, sets: 0, setsInsideMessage: 0, fileReads: 0 }, ctx = { inMessage: false };
  const list = [], saved = [];
  const self = { maxclass: 'js', rect: [0, 0, 100, 20], varname: '', patchcords: { inputs: [] }, getattr: () => null };
  list.push(self); saved.push({ box: { maxclass: 'newobj', text: 'js cw_max_patch.js', patching_rect: [0, 0, 100, 20] } });
  for (let i = 0; i < boxes; i++) {
    const isUi = i < ui, rect = [10 + (i % 10) * 60, 40 + Math.floor(i / 10) * 30, 50, 20];
    const o = { maxclass: isUi ? 'flonum' : '*', rect, varname: isUi ? `knob${i}` : '', patchcords: { inputs: i > 0 ? [{ srcobject: list[i] }] : [] }, getattr: (n) => (n === 'minimum' ? 0 : n === 'maximum' ? 1 : null), v: 0.5 };
    o.getvalueof = () => { meter.getvalue++; return o.v; }; o.setvalueof = (x) => { meter.sets++; if (ctx.inMessage) meter.setsInsideMessage++; o.v = x; };
    list.push(o); saved.push({ box: { maxclass: isUi ? 'flonum' : 'newobj', ...(isUi ? {} : { text: '* 0.5' }), patching_rect: rect } });
  }
  const text = JSON.stringify({ patcher: { boxes: saved } });
  function File() { meter.fileReads++; this.isopen = true; this.position = 0; this.eof = text.length; this.readstring = (k) => { const c = text.slice(this.position, this.position + k); this.position += c.length; return c; }; this.close = () => {}; }
  const patcher = { apply: (f) => { meter.applies++; list.forEach(f); }, filepath: 'C:/fake/p.maxpat', wind: { dirty: false }, getnamed: () => null };
  return { list, meter, ctx, File, patcher, self };
}
function loadMax(m, clock = null, file = path.join(__dirname, '..', 'integrations', 'live-max', 'cw_max_patch.js')) {
  const out = { structure: [], values: [], ack: [] };
  let tickFn = null;
  function Task(fn, self) { this.repeat = () => { tickFn = () => fn.call(self); }; this.cancel = () => {}; }
  const outlet = (i, kind, text) => { if (i === 0 && out[kind]) out[kind].push(text); };
  const src = fs.readFileSync(file, 'utf8'), jsObj = { patcher: m.patcher, box: m.self };
  const api = new Function('outlet', 'Task', 'File', 'JSON', 'Date', `${src}\nreturn { command, connected, start };`).call(jsObj, outlet, Task, m.File, { parse: (t) => sm(JSON.parse(t)), stringify: JSON.stringify }, clock ? { now: clock.now } : Date);
  for (const k of Object.keys(api)) jsObj[k] = api[k].bind(jsObj);
  jsObj.start();
  const send = (obj) => { m.ctx.inMessage = true; try { jsObj.command(JSON.stringify(obj)); } finally { m.ctx.inMessage = false; } };
  return { out, send, tick: () => { if (clock) clock.advance(100); tickFn(); }, api: jsObj };
}
const maxStats = (M) => { M.send({ v: 1, ack: 's', maxWrites: 'stats' }); return JSON.parse(M.out.ack.at(-1)).data; };

test('Max: 값 10번/초를 3초 보내도 구조(+ 저장된 패치 파일 읽기)는 1초에 한 번 · 메시지 안 setvalueof 0 · 마지막 값', () => {
  const m = fakeMax(), M = loadMax(m);
  M.tick();
  const reads0 = m.meter.fileReads;
  for (let i = 0; i < 30; i++) { M.send({ v: 1, set: { path: '/max/knob3', par: 'value', value: (i % 10) / 10 } }); M.tick(); }
  const st = maxStats(M);
  assert.ok(st.snapshots <= 4, `구조 ${st.snapshots}번(예전: 명령마다 → 30번 넘음)`); assert.equal(st.forcedSnapshots, 0);
  assert.ok(m.meter.fileReads - reads0 <= 3, `패치 파일 읽기 ${m.meter.fileReads - reads0}번(예전 ≈ 30번)`);
  assert.equal(m.meter.setsInsideMessage, 0); assert.equal(st.writes, 30);
  assert.equal(m.list.find((o) => o.varname === 'knob3').v, 0.9);
});

test('Max: 사람이 확인하는 쓰기(ack)는 바로 적용·답 · 한 틱 사이 같은 상자 값은 마지막 것만 · 끊기면 버림', () => {
  const m = fakeMax({ boxes: 10, ui: 4 }), M = loadMax(m);
  M.tick();
  M.send({ v: 1, ack: 'a', set: { path: '/max/knob1', par: 'value', value: 0.8, expect: 0.5 } });
  assert.equal(JSON.parse(M.out.ack.at(-1)).status, 'applied'); assert.equal(m.list.find((o) => o.varname === 'knob1').v, 0.8);
  for (const v of [0.1, 0.2, 0.3]) M.send({ v: 1, set: { path: '/max/knob2', par: 'value', value: v } });
  assert.equal(m.meter.setsInsideMessage, 1, '메시지 안 setvalueof는 사람이 확인한 한 번뿐');
  M.tick();
  assert.equal(m.list.find((o) => o.varname === 'knob2').v, 0.3);
  const st = maxStats(M); assert.equal(st.coalesced, 2); assert.equal(st.writes, 1);
  M.send({ v: 1, set: { path: '/max/knob0', par: 'value', value: 0.9 } }); M.api.connected(0); M.tick();
  assert.equal(m.list.find((o) => o.varname === 'knob0').v, 0.5); assert.equal(maxStats(M).dropped, 1);
});

test('Max: 사람이 마우스로 같은 상자를 돌리면 2초 비킴 · 되돌리기(restore)는 우리 값 그대로인 곳만 원래대로(CAS)', () => {
  const m = fakeMax({ boxes: 10, ui: 4 }), clock = fakeClock(), M = loadMax(m, clock), k1 = m.list.find((o) => o.varname === 'knob1'), k2 = m.list.find((o) => o.varname === 'knob2');
  M.tick();
  M.send({ v: 1, set: { path: '/max/knob1', par: 'value', value: 0.7 } }); M.send({ v: 1, set: { path: '/max/knob2', par: 'value', value: 0.6 } }); M.tick();
  k2.v = 0.33; // 사람이 돌림
  M.send({ v: 1, set: { path: '/max/knob2', par: 'value', value: 0.61 } }); M.tick();
  assert.equal(k2.v, 0.33); const st = maxStats(M); assert.equal(st.foreign, 1); assert.equal(st.held, 1);
  M.send({ v: 1, ack: 'r', maxWrites: 'restore' });
  const r = JSON.parse(M.out.ack.at(-1));
  assert.equal(r.data.restored, 1); assert.equal(r.data.kept, 1); assert.equal(k1.v, 0.5); assert.equal(k2.v, 0.33);
});

test('사람이 한 번 바꾼 뒤 앱이 비킨 채로 그물을 멈추면: 되돌리기가 그 사람 값을 덮지 않음(바뀜을 알아챈 그 값도)', () => {
  const set = fakeSet({ tracks: 1 }), clock = fakeClock(), L = load(set, clock), p = PAR(set, 0, 0, 9);
  L.tick();
  L.send({ v: 1, set: { ...P(0, 0, 9), value: 0.8 } }); L.tick();
  p.value = 0.4; // 사람(USB MIDI)
  L.send({ v: 1, set: { ...P(0, 0, 9), value: 0.81 } }); L.tick(); // 앱이 알아채고 비킴
  L.send({ v: 1, ack: 'r', liveWrites: 'restore' });
  const r = JSON.parse(L.out.ack.at(-1));
  assert.equal(r.data.restored, 0); assert.equal(r.data.kept, 1); assert.equal(p.value, 0.4);
});

// ---- 독립 검토(2026-11-09)가 재현한 결함 ----
test('검토 #1 순서: 기다리던 그물 값(0.2)이 사람이 확인한 고치기(0.9) 뒤에 덮지 않음 · 그 뒤 Undo(expect 0.9)도 됨', () => {
  const set = fakeSet({ tracks: 1 }), L = load(set), p = PAR(set, 0, 0, 0);
  L.tick();
  L.send({ v: 1, set: { ...P(0, 0, 0), value: 0.2 } }); // 그물(대기)
  L.send({ v: 1, ack: 'h', set: { ...P(0, 0, 0), value: 0.9, expect: 0.5 } }); // 사람 확인(바로)
  assert.equal(JSON.parse(L.out.ack.at(-1)).status, 'applied');
  L.tick();
  assert.equal(p.value, 0.9, '옛 그물 값이 사람 값을 덮지 않음');
  const st = stats(L); assert.equal(st.writes, 0); assert.ok(st.trace.some((e) => e.reason === 'superseded by a confirmed edit'));
  L.send({ v: 1, ack: 'u', set: { ...P(0, 0, 0), value: 0.5, expect: 0.9 } }); // 앱 Undo
  assert.equal(JSON.parse(L.out.ack.at(-1)).status, 'applied'); assert.equal(p.value, 0.5);
});

test('검토 #2 구조 늦음: 구조 탭에서 1초 안에 두 번 고쳐도(두 번째 expect = 구조에 보인 값) 거짓 거절 없음', () => {
  const set = fakeSet({ tracks: 1 }), clock = fakeClock(), L = load(set, clock);
  for (let i = 0; i < 4; i++) L.tick();
  L.send({ v: 1, ack: 'e1', set: { ...P(0, 0, 1), value: 0.7, expect: 0.5 } });
  let k = 0; const n0 = L.out.structure.length;
  while (L.out.structure.length === n0 && k < 20) { L.tick(); k++; }
  assert.ok(k <= 2, `새 값이 담긴 구조가 ${k}틱 뒤(예전 약 10틱 = 1초)`);
  const shown = JSON.parse(L.out.structure.at(-1)).ops.find((x) => x.path === '/live/t0/d0').pars.find((q) => q.name === 'p1').value;
  L.send({ v: 1, ack: 'e2', set: { ...P(0, 0, 1), value: 0.2, expect: shown } });
  assert.equal(JSON.parse(L.out.ack.at(-1)).status, 'applied');
});

test('검토 #4 트랙이 옮겨지면: 같은 경로의 다른 파라미터에 쓰지 않음 · 되돌리기는 경로가 아니라 우리가 쓴 그 물체(LiveAPI id)에', () => {
  const set = fakeSet({ tracks: 2 }), L = load(set);
  L.tick();
  L.send({ v: 1, set: { ...P(0, 0, 1), value: 0.9 } }); L.tick();
  const mine = PAR(set, 0, 0, 1); assert.equal(mine.value, 0.9);
  // 사람이 Live에서 트랙 0과 1의 순서를 바꿈(물체는 그대로, 경로만 바뀜)
  const swap = {}; for (const k of Object.keys(set.o)) { const m = /^live_set tracks ([01])(.*)$/.exec(k); if (m) swap[`live_set tracks ${1 - Number(m[1])}${m[2]}`] = set.o[k]; }
  Object.assign(set.o, swap);
  L.send({ v: 1, set: { ...P(0, 0, 1), value: 0.1 } }); L.tick();
  assert.equal(PAR(set, 0, 0, 1).value, 0.5, '지금 t0에 온 다른 트랙의 노브는 그대로');
  assert.match(stats(L).refusedBy[KEY(0, 0, 1)], /now points at another Live object/);
  L.send({ v: 1, ack: 'r', liveWrites: 'restore' });
  assert.equal(JSON.parse(L.out.ack.at(-1)).data.restored, 1);
  assert.equal(mine.value, 0.5, '옮겨 간 우리 노브(지금 t1)가 원래 값으로'); assert.equal(PAR(set, 1, 0, 1), mine);
});

test('검토 #1 Max도: 기다리던 그물 값이 사람이 확인한 고치기 뒤에 덮지 않음 · 고친 값이 담긴 구조를 곧 보냄', () => {
  const m = fakeMax({ boxes: 10, ui: 4 }), clock = fakeClock(), M = loadMax(m, clock), k1 = m.list.find((o) => o.varname === 'knob1');
  for (let i = 0; i < 4; i++) M.tick();
  M.send({ v: 1, set: { path: '/max/knob1', par: 'value', value: 0.2 } });
  M.send({ v: 1, ack: 'h', set: { path: '/max/knob1', par: 'value', value: 0.9, expect: 0.5 } });
  const n0 = M.out.structure.length;
  M.tick();
  assert.equal(k1.v, 0.9);
  assert.equal(M.out.structure.length, n0 + 1, '다음 틱에 새 값이 담긴 구조');
  assert.equal(maxStats(M).writes, 0);
});
