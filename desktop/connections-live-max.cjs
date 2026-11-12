'use strict';
// Ableton Live · Max 9 adapters (bridge servers and the ableton* / max* commands). Moved out of connections.cjs unchanged (STRUCT-WIRING-03); connections.cjs still exports everything.
const { isPlainObject, isFiniteNumber, exactKeys } = require('./connections-shared.cjs');
const { TD_PATH, STRUCTURE_LIMITS, makePictureServer } = require('./connections-picture.cjs');

// ---- Ableton Live · Max 9 (2026-11-07): the same connection shape as Blender ----
// The program connects as a TCP client (Ableton: the Max for Live device integrations/live-max/CW Bridge.amxd,
// Max 9: integrations/live-max/creative_workstation_bridge.maxpat — both [node.script cw_max_net.js] + a [js]) and sends its real structure (CWS1, only when it
// changes), live values (CWV1: Ableton tempo·beat·playing·meters / Max level·UI values) and answers (CWK1). We send
// only 'set' for one plain value; the program itself checks the path, range and 'expect' (changed since we saw it).
const ABLETON_PORT = 7423, MAX_BRIDGE_PORT = 7424;
const abletonBridge = makePictureServer(ABLETON_PORT, 'Ableton', 'live');
const maxBridge = makePictureServer(MAX_BRIDGE_PORT, 'Max', 'max');
function startBridge(server, onState, onStructure, onValues) {
  return server.start({ onState, onStructure, onValues, onFrame: () => {}, onReject: (why) => onState(`refused:${why}`) });
}
const startAbleton = (onState = () => {}, onStructure = () => {}, onValues = () => {}) => startBridge(abletonBridge, onState, onStructure, onValues);
const startMaxBridge = (onState = () => {}, onStructure = () => {}, onValues = () => {}) => startBridge(maxBridge, onState, onStructure, onValues);
const stopAbleton = () => abletonBridge.stop();
const stopMaxBridge = () => maxBridge.stop();
/** Same edit shape and rules as blenderSet (confirm = a person's edit, waits for the answer; expect = Q-01). */
function bridgeSet(server, label, input) {
  // PK-03 요청 승인: 그물의 실시간 쓰기에 trace id(앱 meshTrace m1·m2… ↔ 다리 trace) — 답을 기다리는 쓰기에는 없음
  const keys = Object.hasOwn(input ?? {}, 'confirm') ? ['path', 'par', 'value', 'confirm', ...(Object.hasOwn(input, 'expect') ? ['expect'] : [])] : ['path', 'par', 'value', ...(Object.hasOwn(input ?? {}, 'id') ? ['id'] : [])];
  exactKeys(input, keys, `${label} value edit`);
  const { path, par, value } = input;
  if (Object.hasOwn(input, 'confirm') && input.confirm !== true) throw new TypeError('confirm must be true when given');
  if (Object.hasOwn(input, 'expect') && !(typeof input.expect === 'boolean' || isFiniteNumber(input.expect))) throw new TypeError('expect must be a finite number or true/false');
  if (typeof path !== 'string' || path.length > STRUCTURE_LIMITS.path || !TD_PATH.test(path)) throw new TypeError('path must be a structure path');
  if (typeof par !== 'string' || !/^\w{1,64}$/.test(par)) throw new TypeError('par must be a value name');
  if (!(typeof value === 'boolean' || isFiniteNumber(value))) throw new TypeError('value must be a finite number or true/false');
  if (Object.hasOwn(input, 'id') && (typeof input.id !== 'string' || !/^m[0-9a-z]{1,12}$/.test(input.id))) throw new TypeError('id must be a mesh trace id');
  const expect = Object.hasOwn(input, 'expect') ? { expect: input.expect } : {};
  if (input.confirm) return server.request({ v: 1, set: { path, par, value, ...expect } }).then((r) => ({ ...r, path, par, value }));
  const id = Object.hasOwn(input, 'id') ? { id: input.id } : {};
  return { status: server.command({ v: 1, set: { path, par, value, ...id } }) ? 'sent' : 'not-connected', path, par, value };
}
const abletonSet = (input) => bridgeSet(abletonBridge, 'Ableton', input);
/**
 * PD-08A A2: a NEW MIDI clip with our notes in an EMPTY session slot of a MIDI track (Live refuses an occupied slot —
 * never overwrites). Waits for Live's answer. notes in beats: pitch 0..127, velocity 1..127, start >= 0, duration > 0.
 */
function abletonClip(input) {
  exactKeys(input, ['path', 'length', 'name', 'notes'], 'Ableton clip');
  if (typeof input.path !== 'string' || !/^\/live\/t\d{1,3}\/c\d{1,3}$/.test(input.path)) throw new TypeError('path must be /live/t<track>/c<slot>');
  if (!isFiniteNumber(input.length) || input.length <= 0 || input.length > 1024) throw new RangeError('length must be 0..1024 beats');
  if (typeof input.name !== 'string' || input.name.length > 64) throw new TypeError('name must be a short text');
  if (!Array.isArray(input.notes) || input.notes.length > 2048) throw new RangeError('at most 2048 notes');
  const notes = clipNotes(input.notes, input.length);
  return abletonBridge.request({ v: 1, clip: { path: input.path, length: input.length, name: input.name, notes } }, 5000).then((r) => ({ ...r, path: input.path }));
}
function clipNotes(list, length) {
  if (!Array.isArray(list) || list.length > 2048) throw new RangeError('at most 2048 notes');
  return list.map((n, i) => {
    exactKeys(n, ['pitch', 'start', 'duration', 'velocity'], `note ${i}`);
    if (!Number.isInteger(n.pitch) || n.pitch < 0 || n.pitch > 127 || !Number.isInteger(n.velocity) || n.velocity < 1 || n.velocity > 127) throw new RangeError(`note ${i} pitch/velocity out of range`);
    if (!isFiniteNumber(n.start) || n.start < 0 || n.start >= length || !isFiniteNumber(n.duration) || n.duration <= 0 || n.duration > length) throw new RangeError(`note ${i} timing out of the clip`);
    return { pitch: n.pitch, start: n.start, duration: n.duration, velocity: n.velocity };
  });
}
/** PD-08A A2: Arrangement(곡 줄)에 새 MIDI 클립 — 그 자리에 클립이 없을 때만(Live가 덮어쓰지 않게 앞에서 확인) */
function abletonArrangementClip(input) {
  exactKeys(input, ['track', 'start', 'length', 'name', 'notes'], 'Ableton arrangement clip');
  if (typeof input.track !== 'string' || !/^\/live\/t\d{1,3}$/.test(input.track)) throw new TypeError('track must be /live/t<track>');
  if (!isFiniteNumber(input.start) || input.start < 0 || input.start > 100000) throw new RangeError('start must be 0..100000 beats');
  if (!isFiniteNumber(input.length) || input.length <= 0 || input.length > 1024) throw new RangeError('length must be 0..1024 beats');
  if (typeof input.name !== 'string' || input.name.length > 64) throw new TypeError('name must be a short text');
  const notes = clipNotes(input.notes, input.length);
  return abletonBridge.request({ v: 1, arrangementClip: { track: input.track, start: input.start, length: input.length, name: input.name, notes } }, 5000).then((r) => ({ ...r, track: input.track }));
}
/**
 * PD-08A S1: 이미 있는 Live MIDI 클립의 노트를 **읽기만**(원본은 그대로). 답은 Live가 준 원래 값 — 시작·길이(박)·세기·확률·뮤트.
 * 믿지 않는 입력이라 여기서 모양·범위를 다시 검사하고, 맞지 않는 노트는 버리지 않고 거절한다(조용히 고치지 않음).
 */
function abletonReadClip(input) {
  exactKeys(input, ['path'], 'Ableton clip read');
  if (typeof input.path !== 'string' || !/^\/live\/t\d{1,3}\/c\d{1,3}$/.test(input.path)) throw new TypeError('path must be /live/t<track>/c<slot>');
  return abletonBridge.request({ v: 1, readClip: { path: input.path } }, 5000).then((r) => {
    if (r.status !== 'applied') return { status: r.status, detail: r.detail, path: input.path };
    const d = r.data && r.data.clip;
    const bad = (why) => ({ status: 'rejected', detail: `Live가 보낸 클립 모양이 이상해요: ${why}`, path: input.path });
    if (!isPlainObject(d)) return bad('clip 없음');
    if (!isFiniteNumber(d.length) || d.length <= 0 || d.length > 4096) return bad('length');
    if (!isFiniteNumber(d.tempo) || d.tempo < 20 || d.tempo > 999) return bad('tempo');
    if (!Array.isArray(d.notes) || d.notes.length > 2048) return bad('notes');
    const notes = [];
    for (const [i, n] of d.notes.entries()) {
      if (!isPlainObject(n) || !Number.isInteger(n.pitch) || n.pitch < 0 || n.pitch > 127 || !isFiniteNumber(n.start) || n.start < -1e-6 || n.start > d.length + 1e-6
        || !isFiniteNumber(n.duration) || n.duration <= 0 || n.duration > 4096 || !isFiniteNumber(n.velocity) || n.velocity < 0 || n.velocity > 127) return bad(`note ${i}`);
      const probability = isFiniteNumber(n.probability) ? Math.min(1, Math.max(0, n.probability)) : 1;
      notes.push({ pitch: n.pitch, start: n.start, duration: n.duration, velocity: n.velocity, probability, mute: n.mute === true || n.mute === 1 });
    }
    notes.sort((a, b) => a.start - b.start || a.pitch - b.pitch);
    const name = typeof d.name === 'string' ? d.name.slice(0, 64) : '';
    return { status: 'applied', path: input.path, clip: { name, length: d.length, tempo: d.tempo, notes } };
  });
}
/**
 * PD-08A A3: Live 값 몇 개(≤8)를 작품 입력으로 — Live가 10번/초 values와 함께 보냄(읽기만). rev = 앱이 붙인 목록 판(받은 값의 순서 맞추기).
 * 답: 각 값의 범위 [최소, 최대, 켬/끔] 또는 null(그 값을 못 찾음).
 */
/** PK-03 요청 승인: Max 다리의 쓰기 기록 — 'stats' | 'restore'(우리가 넣은 값 그대로인 곳만 원래 값으로). restore는 사람이 고를 때만(자동 아님 — PK-18 전) */
function maxBridgeWrites(input) {
  exactKeys(input, ['action'], 'Max writes');
  if (input.action !== 'stats' && input.action !== 'restore') throw new TypeError('action must be stats or restore');
  return maxBridge.request({ v: 1, maxWrites: input.action });
}
/** PK-03: Live 다리의 쓰기 기록 — 'stats'(쓰기·합침·구조 읽기 횟수·가장 긴 틱 ms) | 'restore'(우리가 넣은 값 그대로인 곳만 원래 값으로) */
function abletonLiveWrites(input) {
  exactKeys(input, ['action'], 'Ableton live writes');
  if (input.action !== 'stats' && input.action !== 'restore') throw new TypeError('action must be stats or restore');
  return abletonBridge.request({ v: 1, liveWrites: input.action });
}
function abletonWatch(input) {
  exactKeys(input, ['targets', 'rev'], 'Ableton watch');
  if (!Array.isArray(input.targets) || input.targets.length > 8) throw new RangeError('watch needs 0..8 targets');
  if (!Number.isInteger(input.rev) || input.rev < 0 || input.rev > 1e9) throw new RangeError('rev must be a small integer');
  const targets = input.targets.map((t, i) => {
    exactKeys(t, ['path', 'par'], `watch target ${i}`);
    if (typeof t.path !== 'string' || !/^\/live(\/(t|r)\d{1,3}(\/d\d{1,3})?|\/master)?$/.test(t.path)) throw new TypeError(`watch target ${i} path`);
    if (typeof t.par !== 'string' || !/^\w{1,64}$/.test(t.par)) throw new TypeError(`watch target ${i} par`);
    return { path: t.path, par: t.par };
  });
  return abletonBridge.request({ v: 1, watch: { targets, rev: input.rev } }, 5000).then((r) => {
    if (r.status !== 'applied') return { status: r.status, detail: r.detail };
    const ranges = r.data && Array.isArray(r.data.ranges) && r.data.ranges.length === targets.length ? r.data.ranges : null;
    if (!ranges || !ranges.every((x) => x === null || (Array.isArray(x) && x.length === 3 && x.every((y) => y === null || isFiniteNumber(y))))) return { status: 'rejected', detail: 'Live가 보낸 범위 모양이 이상해요' };
    return { status: 'applied', detail: r.detail, rev: input.rev, ranges: ranges.map((x) => (x ? { lo: x[0], hi: x[1], onOff: x[2] === 1 } : null)) };
  });
}
/**
 * PD-08A A2: 앱이 그린 소리(WAV)를 이 컴퓨터의 정해진 폴더(문서/Creative-Workstation/renders)에만 새 파일로 남김(덮어쓰지 않음).
 * 렌더러는 이름과 바이트만 넘기고 경로는 정하지 못한다. 돌려주는 id(파일 이름)로만 Live에 넣을 수 있음.
 */
const RENDER_MAX_BYTES = 44 + 60 * 48000 * 2;
const rendersDir = () => require('node:path').join(require('node:os').homedir(), 'Documents', 'Creative-Workstation', 'renders');
function saveRender(input) {
  exactKeys(input, ['name', 'wav'], 'render');
  if (typeof input.name !== 'string' || input.name.length > 64) throw new TypeError('name must be a short text');
  const wav = input.wav;
  if (!(wav instanceof Uint8Array) || wav.length < 44 || wav.length > RENDER_MAX_BYTES) throw new RangeError('wav must be 44 bytes .. 60 s of 48 kHz 16-bit mono');
  const b = Buffer.from(wav.buffer, wav.byteOffset, wav.byteLength);
  if (b.toString('ascii', 0, 4) !== 'RIFF' || b.toString('ascii', 8, 12) !== 'WAVE' || b.toString('ascii', 36, 40) !== 'data') throw new TypeError('not a plain PCM WAV');
  const fs = require('node:fs'), path = require('node:path'), dir = rendersDir();
  fs.mkdirSync(dir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\..*$/, '').replace('T', '-');
  const safe = input.name.replace(/[^\w가-힣-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40) || 'render';
  const id = `${stamp}-${safe}-${Math.random().toString(36).slice(2, 6)}.wav`;
  fs.writeFileSync(path.join(dir, id), b, { flag: 'wx' }); // 있는 파일은 덮지 않음
  return { status: 'saved', id, path: path.join(dir, id), bytes: b.length };
}
/** PD-08A A2: 그 WAV로 Live 오디오 트랙의 빈 칸에 새 오디오 클립(있는 클립은 덮지 않음). render = saveRender가 준 id만 */
function abletonAudioClip(input) {
  exactKeys(input, ['path', 'render', 'name'], 'Ableton audio clip');
  if (typeof input.path !== 'string' || !/^\/live\/t\d{1,3}\/c\d{1,3}$/.test(input.path)) throw new TypeError('path must be /live/t<track>/c<slot>');
  if (typeof input.render !== 'string' || !/^[\w가-힣-]{1,80}\.wav$/.test(input.render)) throw new TypeError('render must be an id from saveRender');
  if (typeof input.name !== 'string' || input.name.length > 64) throw new TypeError('name must be a short text');
  const file = require('node:path').join(rendersDir(), input.render);
  if (!require('node:fs').existsSync(file)) return Promise.resolve({ status: 'rejected', detail: '그 소리 파일이 없어요(지워졌거나 다른 컴퓨터)', path: input.path });
  return abletonBridge.request({ v: 1, audioClip: { path: input.path, file, name: input.name } }, 8000).then((r) => ({ ...r, path: input.path }));
}
/** PD-08A A2: play one note now through the CW Bridge device's MIDI out (to the instrument after it). Fast path, no answer. */
function abletonNote(input) {
  exactKeys(input, ['pitch', 'velocity', 'duration'], 'Ableton note');
  if (!Number.isInteger(input.pitch) || input.pitch < 0 || input.pitch > 127 || !Number.isInteger(input.velocity) || input.velocity < 1 || input.velocity > 127) throw new RangeError('pitch/velocity out of range');
  if (!isFiniteNumber(input.duration) || input.duration <= 0 || input.duration > 10000) throw new RangeError('duration must be 0..10000 ms');
  return { status: abletonBridge.command({ v: 1, note: { pitch: input.pitch, velocity: input.velocity, duration: input.duration } }) ? 'sent' : 'not-connected' };
}
const maxBridgeSet = (input) => bridgeSet(maxBridge, 'Max', input);
/** PD-08A S4: our rule (already Max expr text) → a NEW unsaved Max patcher window (the user's patch is not touched). */
/**
 * PD-08A S4 우리 식 → 새 Max 패치. real Max 9.0(2026-11-08): [js]의 new Patcher는 창을 띄우지 못함(visible이 false로 남음),
 * [v8]도 창이 생기지 않음 → 앱이 **새 .maxpat 파일**(flonum → expr → flonum)을 정해진 폴더에만 새로 쓰고(덮지 않음)
 * 그 파일을 운영체제로 열게 한다(.maxpat는 켜져 있는 Max가 엶). 사용자 패치는 건드리지 않음. 파일이 남으니 저장도 된 셈.
 * 답: 'opened'(열기를 요청함 — 창을 띄우는 건 Max) · 'saved'(열 수단 없음, 파일만).
 */
const maxRulesDir = () => require('node:path').join(require('node:os').homedir(), 'Documents', 'Creative-Workstation', 'max-rules');
let maxOpener = null;
/** main이 Electron shell.openPath를 넣는다(시험은 가짜) */
function setMaxOpener(fn) { maxOpener = typeof fn === 'function' ? fn : null; }
function maxRulePatch(expr, name) {
  const box = (id, maxclass, rect, extra = {}) => ({ box: { id, maxclass, numinlets: 1, numoutlets: 1, outlettype: [''], patching_rect: rect, ...extra } });
  return { patcher: { fileversion: 1, appversion: { major: 9, minor: 0, revision: 0, architecture: 'x64', modernui: 1 }, classnamespace: 'box', rect: [80, 80, 560, 300],
    boxes: [
      box('cw-c', 'comment', [20, 10, 440, 20], { text: `Creative Workstation에서 옮긴 식 — ${name}`, numinlets: 1, numoutlets: 0, outlettype: undefined }),
      box('cw-in', 'flonum', [20, 40, 60, 22], { numoutlets: 2, outlettype: ['', 'bang'], parameter_enable: 0 }),
      box('cw-expr', 'newobj', [20, 80, Math.min(440, 40 + 7 * expr.length), 22], { text: `expr ${expr}` }),
      box('cw-out', 'flonum', [20, 120, 60, 22], { numoutlets: 2, outlettype: ['', 'bang'], parameter_enable: 0 }),
    ],
    lines: [{ patchline: { source: ['cw-in', 0], destination: ['cw-expr', 0] } }, { patchline: { source: ['cw-expr', 0], destination: ['cw-out', 0] } }] } };
}
async function maxNewPatch(input) {
  exactKeys(input, ['expr', 'name'], 'Max new patch');
  if (typeof input.expr !== 'string' || !/^[\w\s$.+\-*/%<>=!&|(),]{1,480}$/.test(input.expr)) throw new TypeError('expr must be plain Max expr text');
  if (typeof input.name !== 'string' || input.name.length > 60) throw new TypeError('name must be a short text');
  const fs = require('node:fs'), path = require('node:path'), dir = maxRulesDir();
  fs.mkdirSync(dir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\..*$/, '').replace('T', '-');
  const safe = input.name.replace(/[^\w가-힣-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40) || 'rule';
  const file = path.join(dir, `${stamp}-${safe}-${Math.random().toString(36).slice(2, 6)}.maxpat`);
  fs.writeFileSync(file, JSON.stringify(maxRulePatch(input.expr, input.name), null, 1), { flag: 'wx' }); // 있는 파일은 덮지 않음
  if (!maxOpener) return { status: 'saved', detail: '파일만 만들었어요(열 수단 없음)', path: file };
  const err = await maxOpener(file);
  return err ? { status: 'rejected', detail: `파일은 만들었지만 열지 못했어요: ${String(err).slice(0, 200)}`, path: file } : { status: 'opened', detail: 'Max로 열기를 요청했어요', path: file };
}

module.exports = { maxBridge, startAbleton, stopAbleton, abletonSet, abletonLiveWrites, abletonClip, abletonReadClip, abletonWatch, abletonNote, saveRender, abletonAudioClip, abletonArrangementClip, startMaxBridge, stopMaxBridge, maxBridgeSet, maxBridgeWrites, maxNewPatch, setMaxOpener, maxRulePatch, ABLETON_PORT, MAX_BRIDGE_PORT };
