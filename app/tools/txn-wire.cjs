// TXN-GROUP-01 측정용 "프로토콜 대역": 진짜 데스크톱 다리(desktop/connections.cjs)에 진짜 다리 스크립트를 가짜 프로그램 위에서 붙인다.
//  - TD·Blender(외부 다리): integrations/tests/loopback_peer.py — 진짜 touchdesigner_setup.py·blender_bridge.py를 가짜 TD·가짜 bpy 위에서,
//    진짜 TCP 127.0.0.1:7421/7422로(desktop/integrations.test.cjs와 같은 것).
//  - Live·Max: 진짜 cw_live.js·cw_max_patch.js·cw_max_net.js를 가짜 LiveAPI·가짜 max-api·가짜 패치 위에서, 진짜 TCP 7423/7424로
//    (desktop/bridges.test.cjs와 같은 가짜 — 그 시험에서 옮김).
// **실제 TouchDesigner·Blender 앱·Max·Ableton이 아니다.** 다리 코드·전선 프로토콜·CAS 문구·답(ack)은 진짜다.
'use strict';
const path = require('node:path');
const fs = require('node:fs');
const Module = require('node:module');
const { spawn } = require('node:child_process');
const ROOT = path.join(__dirname, '..', '..');
const c = require(path.join(ROOT, 'desktop', 'connections.cjs'));
const PY = process.env.PYTHON || 'python3';

async function until(what, fn, limit = 15000) {
  const end = Date.now() + limit;
  for (;;) { const v = fn(); if (v) return v; if (Date.now() > end) throw new Error(`기다렸지만 안 됨: ${what}`); await new Promise((r) => setTimeout(r, 20)); }
}
function fakeLive() {
  const o = {
    'live_set': { tempo: 120, is_playing: 0, metronome: 0, current_song_time: 8.5, tracks: 1, return_tracks: 0 },
    'live_set tracks 0': { name: 'Bass', has_midi_input: 1, mute: 0, output_meter_level: 0.3, devices: 1, clip_slots: 0 },
    'live_set tracks 0 devices 0': { name: 'Operator', class_name: 'Operator', parameters: 2 },
    'live_set tracks 0 devices 0 parameters 0': { name: 'Device On', value: 1, min: 0, max: 1, is_enabled: 1 },
    'live_set tracks 0 devices 0 parameters 1': { name: 'Filter Freq', value: 0.6, min: 0, max: 1, is_enabled: 1 },
    'live_set tracks 0 mixer_device volume': { value: 0.85, min: 0, max: 1 }, 'live_set tracks 0 mixer_device panning': { value: 0, min: -1, max: 1 },
    'live_set master_track': { name: 'Master', output_meter_level: 0.6, devices: 0 },
    'live_set master_track mixer_device volume': { value: 0.85, min: 0, max: 1 }, 'live_set master_track mixer_device panning': { value: 0, min: -1, max: 1 },
  };
  function LiveAPI(_cb, p) { this.path = p; const x = o[p]; this.id = x ? 1 : 0; this.get = (k) => (Array.isArray(x?.[k]) ? x[k] : [x?.[k] ?? 0]); this.set = (k, v) => { if (x) x[k] = v }; this.getcount = (ch) => x?.[ch] ?? 0; this.call = () => null }
  return { o, LiveAPI };
}
const SAVED = new Map();
function FakeFile(p) { const t = SAVED.get(p); this.isopen = t !== undefined; this.position = 0; this.eof = t ? t.length : 0; this.readstring = (k) => { const s = t.slice(this.position, this.position + k); this.position += s.length; return s }; this.close = () => {} }
function fakeMaxPatch() {
  const obj = (maxclass, rect, extra = {}) => ({ maxclass, rect, varname: '', patchcords: { inputs: [], outputs: [] }, getboxattr: () => null, getattr: (n) => extra.attrs?.[n] ?? null, ...extra });
  const freq = obj('flonum', [30, 260, 80, 22], { varname: 'freq', v: 220, attrs: { minimum: 20, maximum: 2000 } });
  freq.getvalueof = () => freq.v; freq.setvalueof = (x) => { freq.v = x; };
  const osc = obj('cycle~', [30, 300, 80, 322]); osc.patchcords.inputs = [{ srcobject: freq, srcoutlet: 0, dstinlet: 0 }];
  const self = obj('js', [30, 175, 160, 197]);
  const list = [self, freq, osc];
  const box = (text, rect) => ({ box: { maxclass: 'newobj', text, patching_rect: rect } });
  SAVED.set('C:/fake/txn.maxpat', JSON.stringify({ patcher: { boxes: [box('js cw_max_patch.js', [30, 175, 130, 22]), { box: { maxclass: 'flonum', patching_rect: [30, 260, 50, 22] } }, box('cycle~', [30, 300, 50, 22])] } }));
  return { freq, patcher: { apply: (f) => list.forEach(f), filepath: 'C:/fake/txn.maxpat', wind: { dirty: false } }, self };
}
function loadNet(port, jsObj, handlers) {
  const maxApi = { addHandler: (n, f) => handlers.set(n, f), outlet: (kind, text) => { if (kind === 'command') jsObj.command(text); if (kind === 'connected') jsObj.connected(text); }, post: () => {} };
  const load = Module._load, NET = path.join(ROOT, 'integrations', 'live-max', 'cw_max_net.js'), argv = process.argv[2];
  Module._load = function (request, ...rest) { return request === 'max-api' ? maxApi : load.call(this, request, ...rest); };
  process.argv[2] = String(port); process.env.CW_NET_IN_PROCESS = '1'; // MAX-REATTACH-01: 시험 프로세스에 오류 삼키기를 걸지 않음
  try { delete require.cache[require.resolve(NET)]; require(NET); } finally { Module._load = load; process.argv[2] = argv; }
}
const SM_PROTO = Object.create(Object.prototype, { watch: { value: function watch() {}, enumerable: false } });
const smWatch = (o) => { if (o && typeof o === 'object') { if (!Array.isArray(o)) Object.setPrototypeOf(o, SM_PROTO); for (const v of Object.values(o)) smWatch(v) } return o };
function loadJs(file, jsObj, handlers, extra = {}) {
  const tasks = [];
  const outlet = (n, kind, ...rest) => { if (n === 1) return; const h = handlers.get(kind); if (h) h(rest[0]); };
  function Task(fn, thisArg) { this.repeat = () => tasks.push(setInterval(() => fn.call(thisArg), 20)); this.cancel = () => {}; }
  const src = fs.readFileSync(path.join(ROOT, 'integrations', 'live-max', file), 'utf8');
  extra = { JSON: { parse: (t) => smWatch(JSON.parse(t)), stringify: JSON.stringify }, ...extra };
  const names = Object.keys(extra);
  const api = new Function('outlet', 'Task', ...names, `${src}\nreturn { command, connected, ${file === 'cw_live.js' ? 'bang' : 'msg_float, start'} };`).call(jsObj, outlet, Task, ...names.map((k) => extra[k]));
  for (const k of Object.keys(api)) jsObj[k] = api[k].bind(jsObj);
  return { tasks };
}
function peer(kind) {
  const out = [];
  const child = spawn(PY, [path.join(ROOT, 'integrations', 'tests', 'loopback_peer.py'), kind, '3600'], { stdio: ['pipe', 'pipe', 'pipe'] });
  child.stdout.on('data', (b) => out.push(String(b))); child.stderr.on('data', (b) => out.push(String(b)));
  return { child, log: () => out.join('').slice(-1500) };
}

/** onStructure(source, structure) = 앱의 bridges.ts처럼 structureStores[source].set */
async function start(onStructure) {
  const states = { td: [], blender: [], ableton: [], max: [] }, last = {};
  const seen = (k) => (s) => { last[k] = s; onStructure(k, s); };
  await c.startTdPicture(() => {}, (s) => states.td.push(s), seen('td'));
  await c.startBlenderPicture(() => {}, (s) => states.blender.push(s), seen('blender'));
  await c.startAbleton((s) => states.ableton.push(s), seen('ableton'), () => {});
  await c.startMaxBridge((s) => states.max.push(s), seen('max'), () => {});
  const td = peer('td'), bl = peer('blender');
  const live = fakeLive(), lh = new Map(), lj = {};
  const { tasks: lt } = loadJs('cw_live.js', lj, lh, { LiveAPI: live.LiveAPI }); loadNet(7423, lj, lh); lj.bang();
  const max = fakeMaxPatch(), mh = new Map(), mj = { patcher: max.patcher, box: max.self };
  const { tasks: mt } = loadJs('cw_max_patch.js', mj, mh, { File: FakeFile }); loadNet(7424, mj, mh); mj.start(); mj.msg_float(0.25);
  for (const k of ['td', 'blender', 'ableton', 'max']) await until(`${k} 연결·구조`, () => states[k].includes('connected') && last[k]);
  return {
    c, live, max, last,
    setters: { td: c.tdSet, blender: c.blenderSet, live: c.abletonSet, max: c.maxBridgeSet },
    peers: { td, blender: bl },
    stop: async () => { [...lt, ...mt].forEach(clearInterval); lh.get('close')?.(); mh.get('close')?.(); c.stopAbleton(); c.stopMaxBridge(); c.stopTdPicture(); c.stopBlenderPicture(); td.child.kill(); bl.child.kill(); },
  };
}
module.exports = { start, until };
