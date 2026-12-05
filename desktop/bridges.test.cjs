// Ableton Live · Max 9 연결(2026-11-07) — 진짜 데스크톱 포트(7423·7424)에 진짜 연결 파일을 **가짜 프로그램** 위에서 붙인다.
// 등급: loopback + fake-sdk. Ableton = 진짜 Remote Script(CreativeWorkstation)를 가짜 Live(_Framework·세트) 위에서 Python으로,
// Max = 진짜 cw_max_net.js(가짜 max-api) + 진짜 cw_max_patch.js(가짜 [js] 패치 물체). 확인 못 함: 진짜 Live·Max 9 — real-app.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const Module = require('node:module');
const c = require('./connections.cjs');

async function until(what, fn, limit = 4000) {
  const end = Date.now() + limit;
  for (;;) { const v = fn(); if (v) return v; if (Date.now() > end) throw new Error(`기다렸지만 안 됨: ${what}`); await new Promise((r) => setTimeout(r, 20)); }
}

/** 가짜 Live Object Model(LiveAPI): LOM 경로 → 속성·자식 수. 진짜 cw_live.js가 부르는 get/set/getcount/call만. */
function fakeLive() {
  const o = {
    'live_set': { tempo: 120, is_playing: 0, metronome: 0, current_song_time: 8.5, tracks: 2, return_tracks: 0 },
    'live_set tracks 0': { name: 'Bass', has_midi_input: 1, mute: 0, output_meter_level: 0.3, devices: 1, clip_slots: 2 },
    'live_set tracks 0 devices 0': { name: 'Operator', class_name: 'Operator', parameters: 3 },
    'live_set tracks 0 devices 0 parameters 0': { name: 'Device On', value: 1, min: 0, max: 1, is_enabled: 1 },
    'live_set tracks 0 devices 0 parameters 1': { name: 'Filter Freq', value: 0.6, min: 0, max: 1, is_enabled: 1 },
    'live_set tracks 0 devices 0 parameters 2': { name: 'Macro', value: 0.2, min: 0, max: 1, is_enabled: 0 },
    'live_set tracks 0 mixer_device volume': { value: 0.85, min: 0, max: 1 }, 'live_set tracks 0 mixer_device panning': { value: 0, min: -1, max: 1 },
    'live_set tracks 0 clip_slots 0': { has_clip: 1 }, 'live_set tracks 0 clip_slots 0 clip': { name: 'Riff', length: 16, is_playing: 0, is_midi_clip: 1 },
    'live_set tracks 0 clip_slots 1': { has_clip: 0 },
    'live_set tracks 1': { name: 'Drums', has_midi_input: 0, mute: 0, output_meter_level: 0.5, devices: 0, clip_slots: 0 },
    'live_set tracks 1 mixer_device volume': { value: 0.85, min: 0, max: 1 }, 'live_set tracks 1 mixer_device panning': { value: 0, min: -1, max: 1 },
    'live_set master_track': { name: 'Master', output_meter_level: 0.6, devices: 0 },
    'live_set master_track mixer_device volume': { value: 0.85, min: 0, max: 1 }, 'live_set master_track mixer_device panning': { value: 0, min: -1, max: 1 },
  };
  const calls = [];
  function LiveAPI(_cb, path) {
    this.path = path; const x = o[path]; this.id = x ? 1 : 0
    this.get = (p) => (Array.isArray(x?.[p]) ? x[p] : [x?.[p] ?? 0]); this.set = (p, v) => { if (x) x[p] = v }; this.getcount = (child) => x?.[child] ?? 0
    this.call = (fn, ...args) => { calls.push([path, fn, ...args]); if (fn === 'get_all_notes_extended') return x?.notesJson ? [x.notesJson] : null; if (fn === 'get_notes') return x?.flat ?? null; if (fn === 'create_midi_clip') { const n = 100 + calls.length; o[`id ${n}`] = { name: '', start_time: args[0], end_time: args[0] + args[1] }; (x.arrangement_clips ??= []).push('id', n); return ['id', n] } if (fn === 'create_audio_clip') { o[path].has_clip = 1; o[`${path} clip`] = { name: '', length: 8, is_playing: 0, file: args[0] }; return } if (fn === 'create_clip') { o[path].has_clip = 1; o[`${path} clip`] = { name: '', length: args[0], is_playing: 0 } } }
  }
  return { o, calls, LiveAPI };
}

/** 진짜 cw_max_net.js(가짜 max-api)를 그 포트로 불러 [js] 한쪽(jsObj)과 잇는다. */
function loadNet(port, jsObj, handlers, posts = null) {
  const maxApi = { addHandler: (n, f) => handlers.set(n, f), outlet: (kind, text) => { if (kind === 'command') jsObj.command(text); if (kind === 'connected') jsObj.connected(text); }, post: (t) => { if (posts) posts.push(String(t)); } };
  const load = Module._load, NET = path.join(__dirname, '..', 'integrations', 'live-max', 'cw_max_net.js'), argv = process.argv[2];
  Module._load = function (request, ...rest) { return request === 'max-api' ? maxApi : load.call(this, request, ...rest); };
  process.argv[2] = String(port); process.env.CW_NET_IN_PROCESS = '1'; // MAX-REATTACH-01: 시험 프로세스에 오류 삼키기를 걸지 않음
  try { delete require.cache[require.resolve(NET)]; require(NET); } finally { Module._load = load; process.argv[2] = argv; }
}
// Max의 옛 [js](SpiderMonkey)처럼: 모든 객체에 watch()가 있음(Object.prototype.watch) — 2026-11-08 실제 Live에서
// 오디오·Arrangement 명령이 watch로 잘못 간 원인. [js] 안에서 JSON.parse가 만든 객체에만 붙임(앱 쪽 Node는 그대로).
const SM_PROTO = Object.create(Object.prototype, { watch: { value: function watch() {}, enumerable: false } });
const smWatch = (o) => { if (o && typeof o === 'object') { if (!Array.isArray(o)) Object.setPrototypeOf(o, SM_PROTO); for (const v of Object.values(o)) smWatch(v) } return o };
const SpiderMonkeyJSON = { parse: (t) => smWatch(JSON.parse(t)), stringify: JSON.stringify };
/** 진짜 [js] 원문을 Max 대신 함수로 올림: 전역 outlet·Task(·LiveAPI) */
function loadJs(file, jsObj, handlers, extra = {}) {
  const tasks = [], notes = [];
  const outlet = (n, kind, ...rest) => { if (n === 1) { notes.push([kind, ...rest]); return } const h = handlers.get(kind); if (h) h(rest[0]); };
  function Task(fn, thisArg) { this.repeat = () => tasks.push(setInterval(() => fn.call(thisArg), 20)); this.cancel = () => {}; }
  const src = fs.readFileSync(path.join(__dirname, '..', 'integrations', 'live-max', file), 'utf8');
  extra = { JSON: SpiderMonkeyJSON, ...extra };
  const names = Object.keys(extra);
  const api = new Function('outlet', 'Task', ...names, `${src}\nreturn { command, connected, ${file === 'cw_live.js' ? 'bang' : 'msg_float, start'} };`).call(jsObj, outlet, Task, ...names.map((k) => extra[k]));
  for (const k of Object.keys(api)) jsObj[k] = api[k].bind(jsObj);
  return { tasks, notes };
}

test('Ableton(Max for Live 장치): 진짜 cw_live.js(가짜 Live API) + 진짜 cw_max_net.js 7423 → 구조(트랙·장치·클립·소리 흐름)·실시간 값 → 값 바꾸기·빈 칸에 새 MIDI 클립·실시간 노트', async () => {
  const states = [], structures = [], values = [];
  await c.startAbleton((s) => states.push(s), (s) => structures.push(s), (v) => values.push(v));
  const live = fakeLive(), handlers = new Map(), jsObj = {};
  const { tasks, notes } = loadJs('cw_live.js', jsObj, handlers, { LiveAPI: live.LiveAPI });
  loadNet(7423, jsObj, handlers);
  try {
    jsObj.bang()
    await until('connected', () => states.includes('connected'));
    const s = await until('structure', () => structures.at(-1));
    const dev = s.ops.find((o) => o.path === '/live/t0/d0');
    assert.deepEqual(dev.pars.map((p) => p.label), ['Device On', 'Filter Freq']); // 꺼진(매크로) 파라미터는 뺌
    assert.deepEqual(s.ops.find((o) => o.path === '/live/t0').inputs, ['/live/t0/d0']);
    assert.ok(s.ops.some((o) => o.path === '/live/t0/c0' && o.family === 'CLIP' && o.name === 'Riff'));
    assert.deepEqual(s.ops.find((o) => o.path === '/live/master').inputs, ['/live/t0', '/live/t1']);
    const v = await until('values', () => values.at(-1)); assert.equal(v[0], 120); assert.equal(v[1], 8.5);
    assert.equal((await c.abletonSet({ path: '/live/t0/d0', par: 'p1', value: 0.9, confirm: true, expect: 0.6 })).status, 'applied');
    assert.equal(live.o['live_set tracks 0 devices 0 parameters 1'].value, 0.9);
    const changed = await c.abletonSet({ path: '/live/t0/d0', par: 'p1', value: 0.1, confirm: true, expect: 0.6 });
    assert.equal(changed.status, 'rejected'); assert.match(changed.detail, /changed in Ableton since the app saw it/);
    const outside = await c.abletonSet({ path: '/live/t0/d0', par: 'p1', value: 2, confirm: true, expect: 0.9 });
    assert.equal(outside.status, 'rejected'); assert.equal(live.o['live_set tracks 0 devices 0 parameters 1'].value, 0.9);
    // 새 클립: 빈 칸(c1)에만 — 있는 칸(c0)은 덮지 않음
    const notesIn = [{ pitch: 60, start: 0, duration: 0.5, velocity: 100 }, { pitch: 63, start: 1, duration: 0.5, velocity: 90 }];
    assert.equal((await c.abletonClip({ path: '/live/t0/c0', length: 16, name: 'CW', notes: notesIn })).status, 'rejected');
    const made = await c.abletonClip({ path: '/live/t0/c1', length: 16, name: 'CW 4마디', notes: notesIn });
    assert.equal(made.status, 'applied', made.detail);
    assert.ok(live.calls.some(([p, fn, n]) => p === 'live_set tracks 0 clip_slots 1' && fn === 'create_clip' && n === 16));
    assert.ok(live.calls.some(([p, fn, d]) => p === 'live_set tracks 0 clip_slots 1 clip' && fn === 'add_new_notes' && d.notes.length === 2 && d.notes[1].start_time === 1));
    assert.equal((await c.abletonClip({ path: '/live/t1/c0', length: 4, name: 'x', notes: [] })).status, 'rejected'); // 오디오 트랙
    assert.throws(() => c.abletonClip({ path: '/live/t0/c1', length: 4, name: 'x', notes: [{ pitch: 200, start: 0, duration: 1, velocity: 1 }] }));
    assert.equal(c.abletonNote({ pitch: 64, velocity: 100, duration: 200 }).status, 'sent');
    await until('note out', () => notes.some((n) => n[0] === 64 && n[1] === 100 && n[2] === 200));
  } finally { tasks.forEach(clearInterval); handlers.get('close')?.(); c.stopAbleton(); }
});

/** 가짜 Max: 패치 물체(Maxobj) 몇 개 + [js]가 쓰는 전역(outlet·Task) + 가짜 max-api. 진짜 두 스크립트를 그대로 불러 서로 잇는다. */
/** 가짜 Max 9.0 패치 — 진짜처럼: maxclass는 물체 종류(cycle~, *, js …), getboxattr('text')는 **null**(실제 Max 9.0 2026-11-08 확인),
 * 상자 글은 저장된 .maxpat에만 있음(File로 읽음). mtof는 아직 저장 안 된 상자. wind.dirty = 저장 안 된 바뀜. */
const SAVED = new Map()
function FakeFile(path) { const t = SAVED.get(path); this.isopen = t !== undefined; this.position = 0; this.eof = t ? t.length : 0
  this.readstring = (k) => { const c = t.slice(this.position, this.position + k); this.position += c.length; return c }; this.close = () => {} }
function fakeMaxPatch() {
  const obj = (maxclass, rect, extra = {}) => ({ maxclass, rect, varname: '', patchcords: { inputs: [], outputs: [] }, getboxattr: () => null, getattr: (n) => extra.attrs?.[n] ?? null, ...extra });
  const freq = obj('flonum', [30, 260, 80, 22], { varname: 'freq', v: 220, attrs: { minimum: 20, maximum: 2000 } })
  freq.getvalueof = () => freq.v; freq.setvalueof = (x) => { freq.v = x; };
  const osc = obj('cycle~', [30, 300, 80, 322]); osc.patchcords.inputs = [{ srcobject: freq, srcoutlet: 0, dstinlet: 0 }];
  const mul = obj('*', [30, 340, 80, 362]), mtof = obj('mtof', [30, 380, 80, 402])
  const self = obj('js', [30, 175, 160, 197]);
  const list = [self, freq, osc, mul, mtof];
  const box = (text, rect) => ({ box: { maxclass: 'newobj', text, patching_rect: rect } })
  SAVED.set('C:/fake/bridge.maxpat', JSON.stringify({ patcher: { boxes: [box('js cw_max_patch.js', [30, 175, 130, 22]), { box: { maxclass: 'flonum', patching_rect: [30, 260, 50, 22] } }, box('cycle~', [30, 300, 50, 22]), box('* 0.5', [30, 340, 50, 22])] } }))
  const patcher = { apply: (f) => list.forEach(f), filepath: 'C:/fake/bridge.maxpat', wind: { dirty: false } };
  return { freq, list, patcher, self };
}

test('Max: 진짜 cw_max_net.js(가짜 max-api) + 진짜 cw_max_patch.js(가짜 패치) → 구조(물체·연결·값)·소리 세기 → 앱의 값 바꾸기가 범위·그동안 바뀜을 지킴', async () => {
  const states = [], structures = [], values = [];
  await c.startMaxBridge((s) => states.push(s), (s) => structures.push(s), (v) => values.push(v));
  const { freq, patcher, self } = fakeMaxPatch();
  const handlers = new Map(), jsObj = { patcher, box: self };
  const { tasks } = loadJs('cw_max_patch.js', jsObj, handlers, { File: FakeFile });
  loadNet(7424, jsObj, handlers);
  try {
    jsObj.start(); jsObj.msg_float(0.25);
    await until('connected', () => states.includes('connected'));
    const s = await until('structure', () => structures.at(-1));
    const f = s.ops.find((o) => o.path === '/max/freq');
    assert.deepEqual(f.pars, [{ name: 'value', label: '값', value: 220, mode: 'constant' }]);
    assert.deepEqual(s.ops.find((o) => o.type === 'cycle').inputs, ['/max/freq']); // 패치 선 = 연결
    assert.ok(!s.ops.some((o) => o.name.startsWith('js cw_max_patch')));
    // MAX-FLOAT-TEXT: 상자 글은 저장된 파일에서 그대로(0.5가 살아 있음) · 파일에 없는 상자는 표시(앱이 옮기지 않음)
    assert.equal(s.ops.find((o) => o.type === 'box' && o.name.startsWith('*')).name, '* 0.5');
    assert.match(s.ops.find((o) => o.name.startsWith('mtof')).name, /⟨글 모름: 저장 안 된 상자/);
    patcher.wind.dirty = true; // 저장 안 된 바뀜 → 글이 지금과 다를 수 있음
    const s2 = await until('dirty structure', () => structures.find((x) => x.ops.some((o) => /⟨저장 전/.test(o.name))));
    assert.match(s2.ops.find((o) => o.name.startsWith('* 0.5')).name, /^\* 0\.5 ⟨저장 전/);
    patcher.wind.dirty = false;
    const v = await until('values', () => values.at(-1));
    assert.equal(v[0], 0.25); assert.equal(v[1], 220);
    assert.equal((await c.maxBridgeSet({ path: '/max/freq', par: 'value', value: 330, confirm: true, expect: 220 })).status, 'applied');
    assert.equal(freq.v, 330);
    const out = await c.maxBridgeSet({ path: '/max/freq', par: 'value', value: 5000, confirm: true, expect: 330 });
    assert.equal(out.status, 'rejected'); assert.match(out.detail, /outside 20\.\.2000/); assert.equal(freq.v, 330);
    const changed = await c.maxBridgeSet({ path: '/max/freq', par: 'value', value: 440, confirm: true, expect: 220 });
    assert.equal(changed.status, 'rejected'); assert.match(changed.detail, /changed in Max since the app saw it/);
  } finally { tasks.forEach(clearInterval); handlers.get('close')?.(); c.stopMaxBridge(); }
});

test('EXT-EDIT-IN-01 Max: 사람이 Max 창에서 상자를 더하고 선을 잇고(몇 번 출구 → 몇 번 입구) 끊은 것이 다음 구조에 그대로', async () => {
  const structures = [];
  await c.startMaxBridge(() => {}, (s) => structures.push(s), () => {});
  const { list, patcher, self } = fakeMaxPatch();
  const handlers = new Map(), jsObj = { patcher, box: self };
  const { tasks } = loadJs('cw_max_patch.js', jsObj, handlers, { File: FakeFile });
  loadNet(7424, jsObj, handlers);
  try {
    jsObj.start();
    const s0 = await until('structure', () => structures.at(-1));
    assert.ok(!s0.ops.some((o) => o.at), '선 k가 입구 k(출구 0)면 예전 모양 그대로');
    const osc = list.find((o) => o.maxclass === 'cycle~'), freq = list.find((o) => o.varname === 'freq');
    // 사람이 상자 [*~]를 더하고: cycle~ 출구 0 → 입구 1, 숫자 상자 → 입구 0 · [unpack] 출구 1 → cycle~ 입구 1
    const mul = { maxclass: '*~', rect: [200, 300, 250, 322], varname: '', patchcords: { inputs: [{ srcobject: osc, srcoutlet: 0, dstinlet: 1 }, { srcobject: freq, srcoutlet: 0, dstinlet: 0 }], outputs: [] }, getboxattr: () => null, getattr: () => null };
    const unpack = { maxclass: 'unpack', rect: [200, 200, 250, 222], varname: 'pair', patchcords: { inputs: [], outputs: [] }, getboxattr: () => null, getattr: () => null };
    list.push(mul, unpack);
    osc.patchcords.inputs.push({ srcobject: unpack, srcoutlet: 1, dstinlet: 1 });
    const s1 = await until('box added', () => structures.find((x) => x.ops.some((o) => o.path === '/max/pair')));
    const m = s1.ops.find((o) => o.type === 'box' && o.name.startsWith('*~')) ?? s1.ops.find((o) => o.name.startsWith('*~'));
    assert.deepEqual(m.inputs, ['/max/freq', s1.ops.find((o) => o.name.startsWith('cycle~')).path]);
    assert.ok(!m.at, '입구 0·1에 하나씩(출구 0)이면 at 없이도 정확');
    const cy = s1.ops.find((o) => o.name.startsWith('cycle~'));
    assert.deepEqual(cy.inputs, ['/max/freq', '/max/pair']);
    assert.deepEqual(cy.at, [[0, 0], [1, 1]], 'unpack의 출구 1 → cycle~ 입구 1');
    mul.patchcords.inputs = [{ srcobject: osc, srcoutlet: 0, dstinlet: 1 }]; // 사람이 숫자 → *~ 선을 끊음
    const s2 = await until('cord removed', () => structures.find((x) => x.ops.find((o) => o.name.startsWith('*~'))?.inputs.length === 1));
    const m2 = s2.ops.find((o) => o.name.startsWith('*~'));
    assert.deepEqual(m2.at, [[0, 1]], '남은 선은 입구 1(앞으로 당겨지지 않음)');
    // 데스크톱 검사: at은 선마다 [출구, 입구] 하나 — 수가 다르거나 이상한 수면 구조 전체를 거절(TD·Max 같은 검사)
    const { validateTdStructure } = require('./connections-picture.cjs')
    const one = (at) => ({ v: 1, root: '/max', ops: [{ path: '/max/a', name: 'a', type: 'box', family: 'BOX', x: 0, y: 0, inputs: ['/max/b'], refs: [], pars: [], at }, { path: '/max/b', name: 'b', type: 'box', family: 'BOX', x: 0, y: 0, inputs: [], refs: [], pars: [] }] })
    assert.deepEqual(validateTdStructure(one([[1, 2]])).ops[0].at, [[1, 2]])
    for (const bad of [[], [[0, 1], [0, 2]], [[-1, 0]], [[0, 1.5]], [[0]], [[0, 5000]], 'x']) assert.throws(() => validateTdStructure(one(bad)), undefined, JSON.stringify(bad))
  } finally { tasks.forEach(clearInterval); handlers.get('close')?.(); c.stopMaxBridge(); }
});

test('PD-08A S1 Live 클립 읽기: 노트(시작·길이·세기·확률)를 원래 값 그대로 · 원본은 안 바뀜 · 옛 API(get_notes)도 · 이상한 답은 거절', async () => {
  const states = [];
  await c.startAbleton((s) => states.push(s), () => {}, () => {});
  const live = fakeLive(), handlers = new Map(), jsObj = {};
  const clip = live.o['live_set tracks 0 clip_slots 0 clip'];
  clip.notesJson = JSON.stringify({ notes: [
    { note_id: 2, pitch: 38, start_time: 1.03, duration: 0.25, velocity: 90, mute: 0, probability: 0.5 },
    { note_id: 1, pitch: 36, start_time: 0, duration: 0.25, velocity: 120, mute: 0, probability: 1 },
  ] });
  const { tasks } = loadJs('cw_live.js', jsObj, handlers, { LiveAPI: live.LiveAPI });
  loadNet(7423, jsObj, handlers);
  try {
    jsObj.bang()
    await until('connected', () => states.includes('connected'));
    const before = JSON.stringify(live.o);
    const r = await c.abletonReadClip({ path: '/live/t0/c0' });
    assert.equal(r.status, 'applied');
    assert.equal(r.clip.name, 'Riff'); assert.equal(r.clip.length, 16); assert.equal(r.clip.tempo, 120);
    assert.deepEqual(r.clip.notes, [
      { pitch: 36, start: 0, duration: 0.25, velocity: 120, probability: 1, mute: false },
      { pitch: 38, start: 1.03, duration: 0.25, velocity: 90, probability: 0.5, mute: false },
    ]);
    assert.equal(JSON.stringify(live.o), before); // 읽기만
    assert.ok(!live.calls.some((x) => ['set_notes', 'add_new_notes', 'remove_notes_extended', 'create_clip'].includes(x[1])));
    delete clip.notesJson; clip.flat = 'notes 1 note 40 2.5 0.5 64 0 done'.split(' ');
    const old = await c.abletonReadClip({ path: '/live/t0/c0' });
    assert.deepEqual(old.clip.notes, [{ pitch: 40, start: 2.5, duration: 0.5, velocity: 64, probability: 1, mute: false }]);
    assert.equal((await c.abletonReadClip({ path: '/live/t0/c1' })).status, 'rejected'); // 빈 칸
    clip.flat = 'notes 1 note 40 99 0.5 64 0 done'.split(' '); // 클립 밖 시작
    assert.match((await c.abletonReadClip({ path: '/live/t0/c0' })).detail, /모양이 이상해요/);
    assert.throws(() => c.abletonReadClip({ path: '../x' }), TypeError);
  } finally { tasks.forEach(clearInterval); handlers.get('close')?.(); await c.stopAbleton(); }
});

test('PD-08A A3 Live 값 → 작품 입력(watch): 고른 값(≤8)의 범위를 답하고, 10번/초 값과 함께 그 판(rev)으로 보냄 · 꺼진 파라미터도 읽기는 됨 · 없는 값은 null · 읽기만', async () => {
  const states = [], watches = [];
  await c.startAbleton((s) => states.push(s), () => {}, (_v, w) => { if (w) watches.push(w); });
  const live = fakeLive(), handlers = new Map(), jsObj = {};
  const { tasks } = loadJs('cw_live.js', jsObj, handlers, { LiveAPI: live.LiveAPI });
  loadNet(7423, jsObj, handlers);
  try {
    jsObj.bang()
    await until('connected', () => states.includes('connected'));
    const before = JSON.stringify(live.o);
    const r = await c.abletonWatch({ rev: 3, targets: [{ path: '/live/t0/d0', par: 'p1' }, { path: '/live/t0/d0', par: 'p2' }, { path: '/live', par: 'tempo' }, { path: '/live/t0/d0', par: 'p9' }] });
    assert.equal(r.status, 'applied');
    assert.deepEqual(r.ranges, [{ lo: 0, hi: 1, onOff: false }, { lo: 0, hi: 1, onOff: false }, { lo: 20, hi: 999, onOff: false }, null]);
    const w = await until('watch values', () => watches.find((x) => x.rev === 3));
    assert.deepEqual(w.values, [0.6, 0.2, 120, null]);
    live.o['live_set tracks 0 devices 0 parameters 1'].value = 0.75; // 사람이 Live에서 노브를 돌림
    await until('new value', () => watches.some((x) => x.rev === 3 && x.values[0] === 0.75));
    assert.equal(JSON.stringify(live.o).replace('0.75', '0.6'), before); // 앱은 읽기만(사람이 바꾼 것 말고 그대로)
    assert.throws(() => c.abletonWatch({ rev: 1, targets: new Array(9).fill({ path: '/live', par: 'tempo' }) }), RangeError);
    assert.throws(() => c.abletonWatch({ rev: 1, targets: [{ path: '../etc', par: 'x' }] }), TypeError);
  } finally { tasks.forEach(clearInterval); handlers.get('close')?.(); await c.stopAbleton(); }
});

test('PD-08A A2 WAV → Live 오디오 클립: 앱 폴더(renders)에만 새 파일(덮지 않음) · 그 id로만 오디오 트랙 빈 칸에 · MIDI 트랙·있는 칸·다른 파일은 거절', async () => {
  const os = require('node:os'), home = fs.mkdtempSync(path.join(os.tmpdir(), 'cw-home-')), oldHome = process.env.HOME, oldProfile = process.env.USERPROFILE
  process.env.HOME = home; process.env.USERPROFILE = home // PK-01: Windows의 os.homedir()는 USERPROFILE을 봄(Windows 러너에서 찾음)
  const states = [];
  await c.startAbleton((s) => states.push(s), () => {}, () => {});
  const live = fakeLive(), handlers = new Map(), jsObj = {};
  Object.assign(live.o['live_set tracks 1'], { has_audio_input: 1, clip_slots: 2 });
  live.o['live_set tracks 1 clip_slots 0'] = { has_clip: 0 }; live.o['live_set tracks 1 clip_slots 1'] = { has_clip: 1 }; live.o['live_set tracks 1 clip_slots 1 clip'] = { name: 'Old', length: 4, is_playing: 0 };
  const { tasks } = loadJs('cw_live.js', jsObj, handlers, { LiveAPI: live.LiveAPI });
  loadNet(7423, jsObj, handlers);
  try {
    jsObj.bang()
    await until('connected', () => states.includes('connected'));
    const wav = new Uint8Array(44 + 8); const tag = (o, t) => { for (let i = 0; i < 4; i++) wav[o + i] = t.charCodeAt(i) }; tag(0, 'RIFF'); tag(8, 'WAVE'); tag(36, 'data')
    const saved = c.saveRender({ name: '혼돈 소리/../x', wav });
    assert.equal(saved.status, 'saved'); assert.match(saved.id, /^\d{8}-\d{6}-혼돈_소리_x-\w{4}\.wav$/);
    assert.ok(saved.path.startsWith(path.join(home, 'Documents', 'Creative-Workstation', 'renders')));
    assert.throws(() => c.saveRender({ name: 'x', wav: new Uint8Array(100) }), TypeError); // WAV 아님
    const r = await c.abletonAudioClip({ path: '/live/t1/c0', render: saved.id, name: 'CW · 소리' });
    assert.equal(r.status, 'applied');
    assert.equal(live.o['live_set tracks 1 clip_slots 0 clip'].file, saved.path); assert.equal(live.o['live_set tracks 1 clip_slots 0 clip'].name, 'CW · 소리');
    assert.equal((await c.abletonAudioClip({ path: '/live/t1/c1', render: saved.id, name: 'x' })).status, 'rejected'); // 있는 클립
    assert.match((await c.abletonAudioClip({ path: '/live/t0/c1', render: saved.id, name: 'x' })).detail, /not an audio track/);
    assert.equal(live.o['live_set tracks 1 clip_slots 1 clip'].name, 'Old');
    assert.throws(() => c.abletonAudioClip({ path: '/live/t1/c0', render: '../../etc/passwd', name: 'x' }), TypeError);
    assert.equal((await c.abletonAudioClip({ path: '/live/t1/c0', render: 'none.wav', name: 'x' })).status, 'rejected');
  } finally { tasks.forEach(clearInterval); handlers.get('close')?.(); await c.stopAbleton(); process.env.HOME = oldHome; if (oldProfile === undefined) delete process.env.USERPROFILE; else process.env.USERPROFILE = oldProfile; }
});

test('PD-08A A2 Arrangement 클립: 빈 자리에만 새 MIDI 클립(노트 넣음) · 있는 클립과 겹치면 거절(덮지 않음) · MIDI 트랙만', async () => {
  const states = [];
  await c.startAbleton((s) => states.push(s), () => {}, () => {});
  const live = fakeLive(), handlers = new Map(), jsObj = {};
  live.o['live_set tracks 0'].arrangement_clips = ['id', 7]; live.o['id 7'] = { name: 'Intro', start_time: 0, end_time: 16 };
  const { tasks } = loadJs('cw_live.js', jsObj, handlers, { LiveAPI: live.LiveAPI });
  loadNet(7423, jsObj, handlers);
  try {
    jsObj.bang()
    await until('connected', () => states.includes('connected'));
    const notes = [{ pitch: 60, start: 0, duration: 1, velocity: 100 }]
    const over = await c.abletonArrangementClip({ track: '/live/t0', start: 8, length: 16, name: 'x', notes });
    assert.equal(over.status, 'rejected'); assert.match(over.detail, /overlaps the arrangement clip "Intro"/);
    const ok = await c.abletonArrangementClip({ track: '/live/t0', start: 16, length: 16, name: 'CW · 곡 줄', notes });
    assert.equal(ok.status, 'applied');
    const made = live.calls.find((x) => x[1] === 'create_midi_clip'); assert.deepEqual(made.slice(2), [16, 16]);
    assert.ok(live.calls.some((x) => x[1] === 'add_new_notes'));
    assert.equal(live.o['id 7'].name, 'Intro');
    assert.match((await c.abletonArrangementClip({ track: '/live/t1', start: 0, length: 4, name: 'x', notes })).detail, /not a MIDI track/);
    assert.throws(() => c.abletonArrangementClip({ track: '/live/t0', start: 0, length: 4, name: 'x', notes: [{ pitch: 60, start: 9, duration: 1, velocity: 100 }] }), RangeError);
  } finally { tasks.forEach(clearInterval); handlers.get('close')?.(); await c.stopAbleton(); }
});

test('PD-08A S4 우리 식 → 새 Max 패치: 정해진 폴더에 **새 .maxpat 파일**(flonum → expr → flonum, 덮지 않음) → 운영체제로 열기 · 이상한 글은 거절', async () => {
  const os = require('node:os'), home = fs.mkdtempSync(path.join(os.tmpdir(), 'cw-home-')), oldHome = process.env.HOME, oldProfile = process.env.USERPROFILE
  process.env.HOME = home; process.env.USERPROFILE = home // PK-01: Windows의 os.homedir()는 USERPROFILE을 봄(Windows 러너에서 찾음)
  const opened = []
  try {
    c.setMaxOpener(null)
    const saved = await c.maxNewPatch({ expr: '440. * pow(2., (($f1 * 0.5) - 69.) / 12.)', name: '반음 계산' })
    assert.equal(saved.status, 'saved')
    c.setMaxOpener(async (f) => { opened.push(f); return '' })
    const r = await c.maxNewPatch({ expr: '440. * pow(2., (($f1 * 0.5) - 69.) / 12.)', name: '반음 계산' })
    assert.equal(r.status, 'opened'); assert.deepEqual(opened, [r.path]); assert.notEqual(r.path, saved.path)
    assert.ok(r.path.startsWith(path.join(home, 'Documents', 'Creative-Workstation', 'max-rules')) && r.path.endsWith('.maxpat'))
    const pat = JSON.parse(fs.readFileSync(r.path, 'utf8')).patcher
    assert.deepEqual(pat.boxes.map((b) => b.box.maxclass), ['comment', 'flonum', 'newobj', 'flonum'])
    assert.equal(pat.boxes[2].box.text, 'expr 440. * pow(2., (($f1 * 0.5) - 69.) / 12.)')
    assert.deepEqual(pat.lines.map((l) => [l.patchline.source[0], l.patchline.destination[0]]), [['cw-in', 'cw-expr'], ['cw-expr', 'cw-out']])
    c.setMaxOpener(async () => 'no app for .maxpat')
    assert.equal((await c.maxNewPatch({ expr: '$f1', name: 'x' })).status, 'rejected')
    await assert.rejects(c.maxNewPatch({ expr: 'x; ;pcontrol', name: 'x' }), TypeError);
  } finally { c.setMaxOpener(null); process.env.HOME = oldHome; if (oldProfile === undefined) delete process.env.USERPROFILE; else process.env.USERPROFILE = oldProfile }
});

test('MAX-RECONNECT-STORM: 같은 포트에 다리가 둘(창 두 개·남은 옛 Node 프로세스) — 앱이 받지 않은 쪽은 "연결됨"을 말하지 않고 [js]도 모름 · 거절은 한 번 알리고 점점 늦게 다시 · 먼저 것이 끊기면 그쪽이 붙음', async () => {
  const states = [];
  await c.startMaxBridge((s) => states.push(s), () => {}, () => {});
  const env = { r: process.env.CW_NET_RETRY_MS, a: process.env.CW_NET_ACCEPT_MS };
  process.env.CW_NET_RETRY_MS = '100'; process.env.CW_NET_ACCEPT_MS = '200'; // 진짜 값 2초·1초를 줄여 기다림만 짧게(규칙은 같음)
  const mk = () => { const h = new Map(), conn = [], posts = [], js = { command() {}, connected: (v) => conn.push(Number(v)) }; return { h, conn, posts, js }; };
  const A = mk(), B = mk();
  let aTimer = null;
  try {
    loadNet(7424, A.js, A.h, A.posts);
    aTimer = setInterval(() => A.h.get('values')?.(JSON.stringify({ v: 1, values: [0] })), 50); // A의 [js]는 10번/초 넘게 값을 보냄 = 살아 있는 다리
    A.h.get('port')(7424);
    await until('A accepted', () => A.conn.includes(1));
    loadNet(7424, B.js, B.h, B.posts); B.h.get('port')(7424);
    await new Promise((r) => setTimeout(r, 1500));
    assert.equal(B.posts.filter((t) => t.includes('연결됨')).length, 0, `받지 않은 쪽 "연결됨" 0번(예전: 다시 붙을 때마다): ${B.posts.join(' | ')}`);
    assert.deepEqual(B.conn, [], '[js]는 연결됐다고 듣지 않음(구조를 다시 읽지 않음)');
    const refusedPosts = B.posts.filter((t) => t.includes('받지 않음'));
    assert.equal(refusedPosts.length, 1, '거절은 한 번 알림');
    assert.equal(A.posts.filter((t) => t.includes('연결됨')).length, 1, `A는 한 번 연결됨: ${A.posts.join(' | ')}`);
    // A가 끊기면(창을 닫음) B가 곧 붙는다(늦춘 다시 붙기는 상한 4배)
    clearInterval(aTimer); aTimer = null; A.h.get('close')();
    await until('B accepted after A closed', () => B.conn.includes(1), 4000);
    assert.equal(B.posts.filter((t) => t.includes('연결됨')).length, 1);
  } finally {
    if (aTimer) clearInterval(aTimer);
    A.h.get('close')?.(); B.h.get('close')?.(); c.stopMaxBridge();
    if (env.r === undefined) delete process.env.CW_NET_RETRY_MS; else process.env.CW_NET_RETRY_MS = env.r;
    if (env.a === undefined) delete process.env.CW_NET_ACCEPT_MS; else process.env.CW_NET_ACCEPT_MS = env.a;
  }
});

test('I119-B Max: 저장된 상자 id(obj-N)를 안정 ID로 보냄 · 이름(scripting name)을 바꾸고 다시 열어도 같음 · 저장 안 된 바뀜·겹친 자리면 보내지 않음', async () => {
  const structures = [];
  await c.startMaxBridge(() => {}, (s) => structures.push(s), () => {});
  const open = (saved, varname) => {
    const { freq, list, patcher, self } = fakeMaxPatch();
    freq.varname = varname;
    SAVED.set('C:/fake/bridge.maxpat', JSON.stringify(saved));
    const handlers = new Map(), jsObj = { patcher, box: self };
    const { tasks } = loadJs('cw_max_patch.js', jsObj, handlers, { File: FakeFile });
    loadNet(7424, jsObj, handlers);
    jsObj.start();
    return { list, patcher, close: () => { tasks.forEach(clearInterval); handlers.get('close')?.(); } };
  };
  const boxes = (extra = []) => ({ patcher: { boxes: [{ box: { id: 'obj-1', maxclass: 'newobj', text: 'js cw_max_patch.js', patching_rect: [30, 175, 130, 22] } },
    { box: { id: 'obj-7', maxclass: 'flonum', patching_rect: [30, 260, 50, 22] } }, { box: { id: 'obj-9', maxclass: 'newobj', text: 'cycle~', patching_rect: [30, 300, 50, 22] } }, ...extra] } });
  const uidAt = (s, p) => s.ops.find((o) => o.path === p)?.uid;
  let a = open(boxes(), 'freq');
  try {
    const s = await until('structure', () => structures.find((x) => uidAt(x, '/max/freq')));
    assert.equal(uidAt(s, '/max/freq'), 'p:max:bridge#obj-7');
    assert.equal(s.ops.find((o) => o.type === 'cycle').uid, 'p:max:bridge#obj-9');
    assert.equal(s.ops.find((o) => o.name.startsWith('mtof')).uid, undefined, '파일에 없는 상자는 ID 없음(지어내지 않음)');
    structures.length = 0; a.patcher.wind.dirty = true; // 저장 안 된 바뀜: 옮긴 상자가 다른 상자의 옛 자리에 있을 수 있음 → ID를 보내지 않음
    const d = await until('dirty structure', () => structures.find((x) => x.ops.some((o) => /⟨저장 전/.test(o.name))));
    assert.ok(d.ops.every((o) => o.uid === undefined), JSON.stringify(d.ops.map((o) => o.uid)));
  } finally { a.close(); c.stopMaxBridge(); }
  // 이름을 bpm으로 바꾸고 저장 → 다시 열기(새 [js]): 경로는 /max/bpm, ID는 그대로
  structures.length = 0;
  await c.startMaxBridge(() => {}, (s) => structures.push(s), () => {});
  a = open(boxes(), 'bpm');
  try {
    const s = await until('structure again', () => structures.find((x) => uidAt(x, '/max/bpm')));
    assert.equal(uidAt(s, '/max/bpm'), 'p:max:bridge#obj-7');
    assert.ok(!s.ops.some((o) => o.path === '/max/freq'));
  } finally { a.close(); c.stopMaxBridge(); }
  // 같은 자리·같은 종류 상자가 파일에 둘(겹침) → 어느 것인지 몰라 ID 없음
  structures.length = 0;
  await c.startMaxBridge(() => {}, (s) => structures.push(s), () => {});
  a = open(boxes([{ box: { id: 'obj-8', maxclass: 'flonum', patching_rect: [30, 260, 50, 22] } }]), 'freq');
  try {
    const s = await until('structure twin', () => structures.find((x) => x.ops.some((o) => o.path === '/max/freq')));
    assert.equal(uidAt(s, '/max/freq'), undefined);
  } finally { a.close(); c.stopMaxBridge(); }
});
