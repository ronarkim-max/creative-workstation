// REAL-WAV-01: 묶인 실제 앱(진짜 main.cjs · 진짜 7423 포트)에 붙이는 **가짜 Live** — desktop/bridges.test.cjs의 것과 같은 글(그쪽은 시험 파일이라 불러올 수 없어 옮겨 둠 · 고치면 둘 다).
// 진짜 cw_live.js(가짜 LiveAPI) + 진짜 cw_max_net.js(가짜 max-api). 사용자의 Live·세트는 건드리지 않는다. 이 파일은 시험 폴더에만 있고 앱에 묶이지 않는다.
const path = require('node:path');
const fs = require('node:fs');
const Module = require('node:module');
const __desktop = path.join(__dirname, '..', '..', 'desktop');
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
  const load = Module._load, NET = path.join(__desktop, '..', 'integrations', 'live-max', 'cw_max_net.js'), argv = process.argv[2];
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
  const src = fs.readFileSync(path.join(__desktop, '..', 'integrations', 'live-max', file), 'utf8');
  extra = { JSON: SpiderMonkeyJSON, ...extra };
  const names = Object.keys(extra);
  const api = new Function('outlet', 'Task', ...names, `${src}\nreturn { command, connected, ${file === 'cw_live.js' ? 'bang' : 'msg_float, start'} };`).call(jsObj, outlet, Task, ...names.map((k) => extra[k]));
  for (const k of Object.keys(api)) jsObj[k] = api[k].bind(jsObj);
  return { tasks, notes };
}
module.exports = { fakeLive, loadNet, loadJs };
