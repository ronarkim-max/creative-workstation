// Creative Workstation <-> Ableton Live: the Live half (classic [js] inside the Max for Live device "CW Bridge").
// Uses the official Live Object Model through LiveAPI (Live 12 + Max for Live). Partner: [node.script cw_max_net.js 7423].
// Reads: tempo · playing · tracks (volume, pan, mute) · each track's devices and their parameters · session clips (name,
//        length, playing) — sent to the app once a second when it changes, live values 10 times a second.
// Writes only (PD-08A A1/A2, same safety rule as TD/Blender):
//   set  — one existing parameter / volume / pan / mute / tempo, within the parameter's own min..max, and only when its
//          value is still what the app last saw ('expect'); never clamps silently.
//   clip — a NEW MIDI clip in an EMPTY session slot of a MIDI track (never overwrites a clip), with the app's notes.
//   note — play one note now through this device's MIDI out (to the instrument after it on the track).
// Never deletes or moves anything, never loads devices, never touches files. Live's own Undo records Live's changes;
// the app's Undo sends the previous value back (it cannot promise to undo what someone did in Live meanwhile).
autowatch = 0;
inlets = 1;
outlets = 2; // 0 → node.script (structure/values/ack) · 1 → [makenote] (pitch velocity duration)

var MAX_TRACKS = 32, MAX_DEVICES = 8, MAX_PARAMS = 32, MAX_SLOTS = 8;
var last = '', task = null, n = 0, ready = false;
// PK-03 / LIVE-HANG(DEF-03): every streaming 'set' used to clear `last`, which forced a FULL snapshot on the next 100 ms tick
// (one new LiveAPI + several get() per track/device/parameter — thousands of Live main-thread calls). At 2..10 writes a second that
// is 3..11 full snapshots a second on Live's main thread: the found hang pattern (only writes hang; reading — the same snapshot
// once a second — does not). Now: streaming sets wait in a queue (latest per value, applied in tick), a value write never forces a
// snapshot, and a structure change (new clip) asks for one at most every SNAP_MIN_MS. No observers are used here, so "changing the
// Set inside a notification" (Max docs) is not what happened in this file. Real-Live confirmation: REAL_APP_CHECKLIST 3A-PK03.
var SNAP_MIN_MS = 500, MAX_WRITES_PER_TICK = 8;
var pending = {}, pendingKeys = [], structureDue = false, lastSnapAt = 0;
var orig = {}; // 'path|par' → { before, written } — first value seen before our streaming writes (restore = CAS)
var stats = { snapshots: 0, forcedSnapshots: 0, writes: 0, coalesced: 0, refused: 0, lastRefusal: '', maxTickMs: 0, lastTickMs: 0, restored: 0, kept: 0 };

function api(path) { return new LiveAPI(null, path); }
function get1(a, prop) { var v = a.get(prop); return v && v.length !== undefined ? v[0] : v; }
function num(v) { v = Number(v); return isFinite(v) ? v : null; }
function word(s, f) { var w = String(s || '').replace(/[^\w]/g, '_').slice(0, 64).replace(/^_+|_+$/g, ''); return w || f; }
function clean(s, f) { var t = String(s || '').replace(/[\u0000-\u001f]/g, '').slice(0, 128); return t || f; }
function name(a) { var v = a.get('name'); return clean(v && v.join ? v.join(' ') : v, '?'); }
function par(nm, label, value) { return { name: nm, label: clean(label, nm), value: typeof value === 'boolean' ? value : (num(value) === null ? 0 : num(value)), mode: 'constant' }; }

/** our path ('/live/t0/d1' …) → LOM path ('live_set tracks 0 devices 1') */
function lom(path) {
  var m = /^\/live(?:\/(t|r)(\d+)|\/(master))?(?:\/(d|c)(\d+))?$/.exec(path);
  if (!m) return null;
  var base = m[1] === 't' ? 'live_set tracks ' + m[2] : m[1] === 'r' ? 'live_set return_tracks ' + m[2] : m[3] ? 'live_set master_track' : 'live_set';
  if (m[4] === 'd') return base + ' devices ' + m[5];
  if (m[4] === 'c') return base + ' clip_slots ' + m[5];
  return base;
}

function trackOps(ops, tpath, lpath, kind, row) {
  var t = api(lpath), last = null, dcount = Math.min(MAX_DEVICES, t.getcount('devices'));
  for (var d = 0; d < dcount; d++) {
    var dev = api(lpath + ' devices ' + d), pars = [], pc = Math.min(MAX_PARAMS, dev.getcount('parameters'));
    for (var p = 0; p < pc; p++) { var pa = api(lpath + ' devices ' + d + ' parameters ' + p); if (num(get1(pa, 'is_enabled')) === 0) continue; pars.push(par('p' + p, name(pa), get1(pa, 'value'))); }
    var dpath = tpath + '/d' + d;
    ops.push({ path: dpath, name: name(dev), type: word(get1(dev, 'class_name'), 'device'), family: 'DEVICE', x: 200 * (d + 1), y: -140 * row, inputs: last ? [last] : [], refs: [], pars: pars });
    last = dpath;
  }
  var tpars = [], vol = api(lpath + ' mixer_device volume'), pan = api(lpath + ' mixer_device panning');
  tpars.push(par('volume', '볼륨', get1(vol, 'value'))); tpars.push(par('panning', '팬', get1(pan, 'value')));
  if (kind !== 'master') tpars.push(par('mute', '뮤트', num(get1(t, 'mute')) === 1));
  ops.push({ path: tpath, name: name(t), type: kind, family: 'TRACK', x: 200 * (MAX_DEVICES + 1), y: -140 * row, inputs: last ? [last] : [], refs: [], pars: tpars });
  if (kind === 'midi' || kind === 'audio') {
    var sc = Math.min(MAX_SLOTS, t.getcount('clip_slots'));
    for (var s = 0; s < sc; s++) {
      var slot = api(lpath + ' clip_slots ' + s);
      if (num(get1(slot, 'has_clip')) !== 1) continue;
      var clip = api(lpath + ' clip_slots ' + s + ' clip');
      ops.push({ path: tpath + '/c' + s, name: name(clip), type: 'clip', family: 'CLIP', x: 200 * (MAX_DEVICES + 2) + 60 * s, y: -140 * row - 60, inputs: [], refs: [tpath], pars: [par('length', '길이(박)', get1(clip, 'length')), par('is_playing', '재생 중', num(get1(clip, 'is_playing')) === 1)] });
    }
  }
}

function snapshot() {
  var song = api('live_set'), ops = [];
  ops.push({ path: '/live', name: 'Live Set', type: 'song', family: 'SONG', x: 0, y: 0, inputs: [], refs: [], pars: [par('tempo', 'Tempo (BPM)', get1(song, 'tempo')), par('is_playing', '재생 중', num(get1(song, 'is_playing')) === 1), par('metronome', '메트로놈', num(get1(song, 'metronome')) === 1)] });
  var tc = Math.min(MAX_TRACKS, song.getcount('tracks')), tracks = [];
  for (var i = 0; i < tc; i++) { var t = api('live_set tracks ' + i); trackOps(ops, '/live/t' + i, 'live_set tracks ' + i, num(get1(t, 'has_midi_input')) === 1 ? 'midi' : 'audio', i); tracks.push('/live/t' + i); }
  var rc = Math.min(8, song.getcount('return_tracks'));
  for (var r = 0; r < rc; r++) { trackOps(ops, '/live/r' + r, 'live_set return_tracks ' + r, 'return', tc + r); tracks.push('/live/r' + r); }
  trackOps(ops, '/live/master', 'live_set master_track', 'master', tc + rc);
  for (var k = 0; k < ops.length; k++) if (ops[k].path === '/live/master') ops[k].inputs = tracks.slice(0, 32).concat(ops[k].inputs).slice(0, 32);
  return { v: 1, root: '/live', ops: ops.slice(0, 400) };
}

function values() {
  var song = api('live_set'), out = [num(get1(song, 'tempo')), num(get1(song, 'current_song_time')), num(get1(song, 'is_playing'))];
  out.push(num(get1(api('live_set master_track'), 'output_meter_level')));
  var tc = Math.min(4, song.getcount('tracks'));
  for (var i = 0; i < tc; i++) out.push(num(get1(api('live_set tracks ' + i), 'output_meter_level')));
  var r = { v: 1, values: out.slice(0, 8) };
  if (watched.length) { r.watchRev = watchRev; r.watch = []; for (var k = 0; k < watched.length; k++) r.watch.push(watched[k] ? num(get1(watched[k][0], watched[k][1])) : null); }
  return r;
}

/** [LiveAPI, property, lo, hi, isBool] for a snapshot path + value name, or a string reason */
function target(path, p, forRead) {
  var l = lom(path);
  if (!l) return 'path ' + path + ' is not in the Live snapshot';
  if (path === '/live') {
    if (p === 'tempo') return [api('live_set'), 'tempo', 20, 999, false];
    if (p === 'is_playing' || p === 'metronome') return [api('live_set'), p, 0, 1, true];
    return 'unknown song value ' + p;
  }
  if (/\/d\d+$/.test(path)) {
    var m = /^p(\d+)$/.exec(p || ''), dev = api(l);
    if (!dev.id || Number(dev.id) === 0) return 'device ' + path + ' is gone';
    if (!m || Number(m[1]) >= dev.getcount('parameters')) return 'unknown device parameter ' + p;
    var pa = api(l + ' parameters ' + m[1]);
    if (!forRead && num(get1(pa, 'is_enabled')) === 0) return 'parameter ' + p + ' is disabled (macro-mapped or automated)';
    return [pa, 'value', num(get1(pa, 'min')), num(get1(pa, 'max')), false];
  }
  var t = api(l);
  if (!t.id || Number(t.id) === 0) return 'track ' + path + ' is gone';
  if (p === 'volume' || p === 'panning') { var x = api(l + ' mixer_device ' + p); return [x, 'value', num(get1(x, 'min')), num(get1(x, 'max')), false]; }
  if (p === 'mute' && path !== '/live/master') return [t, 'mute', 0, 1, true];
  return 'unknown track value ' + p;
}

function applySet(s) {
  var tg = target(s.path, s.par);
  if (typeof tg === 'string') return [false, tg];
  var a = tg[0], prop = tg[1], lo = tg[2], hi = tg[3], isBool = tg[4], v = s.value;
  if (isBool) { if (typeof v !== 'boolean') return [false, s.par + ' is on/off']; }
  else { if (typeof v !== 'number' || !isFinite(v)) return [false, s.par + ' needs a number']; if ((lo !== null && v < lo) || (hi !== null && v > hi)) return [false, s.par + ' ' + v + ' is outside ' + lo + '..' + hi + '; not changed']; }
  var now = num(get1(a, prop));
  if (s.expect !== undefined) {
    var exp = s.expect === true ? 1 : s.expect === false ? 0 : Number(s.expect);
    if (now === null || Math.abs(now - exp) > 1e-4 * Math.max(1, Math.abs(exp))) return [false, 'changed in Ableton since the app saw it (now ' + now + '); not overwritten'];
  }
  a.set(prop, isBool ? (v ? 1 : 0) : v);
  return [true, s.path + '.' + s.par + ' = ' + v];
}

/** PD-08A A2: a NEW audio clip from a WAV the app saved (its own renders folder), in an EMPTY slot of an AUDIO track. */
function applyAudioClip(c) {
  var l = lom(c.path || '');
  if (!l || !/^\/live\/t\d+\/c\d+$/.test(c.path)) return [false, 'clip path must be /live/t<track>/c<slot>'];
  if (!/[\\\/]Creative-Workstation[\\\/]renders[\\\/][^\\\/]+\.wav$/.test(String(c.file || ''))) return [false, 'only files from the app renders folder'];
  var track = api(l.replace(/ clip_slots \d+$/, ''));
  if (!track.id || Number(track.id) === 0) return [false, 'track is gone'];
  if (num(get1(track, 'has_audio_input')) !== 1) return [false, 'not an audio track (put WAV clips on an audio track)'];
  var slot = api(l);
  if (!slot.id || Number(slot.id) === 0) return [false, 'no such clip slot'];
  if (num(get1(slot, 'has_clip')) === 1) return [false, 'that slot already has a clip; not overwritten'];
  try { slot.call('create_audio_clip', String(c.file)); } catch (e) { return [false, 'Live could not load the file: ' + e]; } // Live 12+
  if (num(get1(slot, 'has_clip')) !== 1) return [false, 'Live did not make the clip (this Live may not support create_audio_clip)'];
  if (c.name) api(l + ' clip').set('name', String(c.name).slice(0, 64));
  return [true, 'audio clip in ' + c.path];
}

/** PD-08A A3: the app asks for up to 8 values to be sent 10 times a second as inputs (read only). Answer = each one's range. */
var watched = [], watchRev = 0;
function applyWatch(w) {
  if (!w || !w.targets || w.targets.length === undefined || w.targets.length > 8) return [false, 'watch needs 0..8 targets'];
  var list = [], ranges = [], bad = [];
  for (var i = 0; i < w.targets.length; i++) {
    var tg = target(String(w.targets[i].path || ''), String(w.targets[i].par || ''), true);
    if (typeof tg === 'string') { list.push(null); ranges.push(null); bad.push(i + ': ' + tg); }
    else { list.push(tg); ranges.push([tg[2], tg[3], tg[4] ? 1 : 0]); }
  }
  watched = list; watchRev = Number(w.rev) || 0;
  return [true, (list.length - bad.length) + ' watched' + (bad.length ? '; ' + bad.join('; ') : ''), { ranges: ranges, rev: Number(w.rev) || 0 }];
}

/** A2: a NEW MIDI clip in an EMPTY slot (never overwrites). notes: [{pitch,start,duration,velocity}] in beats. */
function applyClip(c) {
  var l = lom(c.path || '');
  if (!l || !/^\/live\/t\d+\/c\d+$/.test(c.path)) return [false, 'clip path must be /live/t<track>/c<slot>'];
  var track = api(l.replace(/ clip_slots \d+$/, ''));
  if (!track.id || Number(track.id) === 0) return [false, 'track is gone'];
  if (num(get1(track, 'has_midi_input')) !== 1) return [false, 'not a MIDI track'];
  var slot = api(l);
  if (!slot.id || Number(slot.id) === 0) return [false, 'no such clip slot'];
  if (num(get1(slot, 'has_clip')) === 1) return [false, 'that slot already has a clip; not overwritten'];
  slot.call('create_clip', c.length);
  var clip = api(l + ' clip');
  if (c.name) clip.set('name', String(c.name).slice(0, 64));
  addNotes(clip, c.notes || []);
  return [true, c.path + ' 새 MIDI 클립 · 노트 ' + (c.notes || []).length + '개 · ' + c.length + '박'];
}
function addNotes(clip, notes) {
  try {
    var list = [];
    for (var i = 0; i < notes.length; i++) list.push({ pitch: notes[i].pitch, start_time: notes[i].start, duration: notes[i].duration, velocity: notes[i].velocity, mute: 0 });
    clip.call('add_new_notes', { notes: list }); // Live 11+
  } catch (e) {
    clip.call('set_notes'); clip.call('notes', notes.length); // older API (still in Live 12)
    for (var j = 0; j < notes.length; j++) clip.call('note', notes[j].pitch, notes[j].start.toFixed(4), notes[j].duration.toFixed(4), notes[j].velocity, 0);
    clip.call('done');
  }
}
/** PD-08A A2: a NEW MIDI clip in the ARRANGEMENT of a MIDI track at start (beats) — only where no arrangement clip is (never overwrites). Live 12 Track.create_midi_clip. */
function applyArrangementClip(c) {
  if (!/^\/live\/t\d+$/.test(c.track || '')) return [false, 'track must be /live/t<track>'];
  var l = lom(c.track), track = api(l), start = Number(c.start), len = Number(c.length);
  if (!track.id || Number(track.id) === 0) return [false, 'track is gone'];
  if (num(get1(track, 'has_midi_input')) !== 1) return [false, 'not a MIDI track'];
  if (!isFinite(start) || start < 0 || !isFinite(len) || len <= 0) return [false, 'start/length'];
  var ids = track.get('arrangement_clips') || [];
  for (var i = 0; i + 1 < ids.length; i += 2) {
    var a = api('id ' + ids[i + 1]), s = num(get1(a, 'start_time')), e = num(get1(a, 'end_time'));
    if (s !== null && e !== null && start < e && start + len > s) return [false, 'overlaps the arrangement clip "' + name(a) + '" at ' + s + '..' + e + '; not overwritten'];
  }
  var r = track.call('create_midi_clip', start, len);
  var cid = r && r.join ? r.join(' ') : String(r || '');
  if (!/^id \d+$/.test(cid)) return [false, 'Live did not make the clip (this Live may not support arrangement create_midi_clip)'];
  var clip = api(cid);
  if (c.name) clip.set('name', String(c.name).slice(0, 64));
  addNotes(clip, c.notes || []);
  return [true, c.track + ' Arrangement ' + start + '박부터 새 MIDI 클립 · 노트 ' + (c.notes || []).length + '개'];
}

/** PD-08A S1: read (never change) a MIDI clip's notes as Live keeps them. Live 11+ get_all_notes_extended; older get_notes. */
function readClip(c) {
  var l = lom(c.path);
  if (!l || !/^\/live\/t\d+\/c\d+$/.test(c.path)) return [false, 'clip path must be /live/t<track>/c<slot>'];
  var slot = api(l);
  if (!slot.id || Number(slot.id) === 0) return [false, 'no such clip slot'];
  if (num(get1(slot, 'has_clip')) !== 1) return [false, 'that slot is empty'];
  var clip = api(l + ' clip');
  if (num(get1(clip, 'is_midi_clip')) !== 1) return [false, 'not a MIDI clip (audio clips have no notes; their sound would need analysis)'];
  var len = num(get1(clip, 'length')), notes = [];
  var raw = null;
  try { raw = clip.call('get_all_notes_extended'); } catch (e) { raw = null; }
  if (raw && raw.join) raw = raw.join(' ');
  if (typeof raw === 'string' && raw.charAt(0) === '{') {
    var j = JSON.parse(raw), ns = j.notes || [];
    for (var i = 0; i < ns.length && notes.length < 2048; i++) notes.push({ pitch: ns[i].pitch, start: ns[i].start_time, duration: ns[i].duration, velocity: ns[i].velocity, probability: ns[i].probability === undefined ? 1 : ns[i].probability, mute: !!ns[i].mute });
  } else {
    var flat = clip.call('get_notes', 0, 0, len, 128); // "notes N note p s d v m ... done"
    if (flat && flat.join) flat = flat.join(' ').split(' ');
    for (var k = 0; flat && k < flat.length && notes.length < 2048; k++) if (flat[k] === 'note') { notes.push({ pitch: Number(flat[k + 1]), start: Number(flat[k + 2]), duration: Number(flat[k + 3]), velocity: Number(flat[k + 4]), probability: 1, mute: Number(flat[k + 5]) === 1 }); k += 5; }
  }
  return [true, notes.length + ' notes read', { clip: { name: name(clip), length: len, tempo: num(get1(api('live_set'), 'tempo')), notes: notes } }];
}

/** queue one streaming value (no answer wanted): the newest per value wins, applied in tick() */
function queueSet(st) {
  var key = String(st && st.path) + '|' + String(st && st.par);
  if (Object.prototype.hasOwnProperty.call(pending, key)) stats.coalesced++; else pendingKeys.push(key);
  pending[key] = st;
}
function flushWrites() {
  var k = 0;
  while (pendingKeys.length && k < MAX_WRITES_PER_TICK) {
    var key = pendingKeys.shift(), st = pending[key]; delete pending[key]; k++;
    if (!Object.prototype.hasOwnProperty.call(orig, key)) { var tg = target(st.path, st.par); if (typeof tg !== 'string') orig[key] = { before: num(get1(tg[0], tg[1])), written: null, path: st.path, par: st.par }; }
    var r = applySet(st);
    if (r[0]) { stats.writes++; if (orig[key]) orig[key].written = st.value === true ? 1 : st.value === false ? 0 : Number(st.value); }
    else { stats.refused++; stats.lastRefusal = String(r[1]).slice(0, 200); }
  }
}
/** PK-03: put back the values our streaming writes changed — only where Live still has what we wrote (a person's change is kept) */
function restoreWrites() {
  pending = {}; pendingKeys = [];
  var done = 0, kept = [];
  for (var key in orig) {
    if (!Object.prototype.hasOwnProperty.call(orig, key)) continue;
    var o = orig[key];
    if (o.before === null || o.written === null) continue;
    var tg = target(o.path, o.par);
    if (typeof tg === 'string') { kept.push(o.path + '.' + o.par + ': ' + tg); continue; }
    var now = num(get1(tg[0], tg[1]));
    if (now === null || Math.abs(now - o.written) > 1e-4 * Math.max(1, Math.abs(o.written))) { kept.push(o.path + '.' + o.par + ' changed in Live since (now ' + now + '); kept'); continue; }
    tg[0].set(tg[1], o.before); done++;
  }
  orig = {}; stats.restored += done; stats.kept += kept.length;
  return [true, done + ' restored' + (kept.length ? '; ' + kept.join('; ').slice(0, 300) : ''), { restored: done, kept: kept.length }];
}
function statsCopy() { var o = {}; for (var k in stats) if (Object.prototype.hasOwnProperty.call(stats, k)) o[k] = stats[k]; o.pending = pendingKeys.length; return o; }

function command(text) {
  var cmd; try { cmd = JSON.parse(text); } catch (e) { return; }
  if (!cmd || cmd.v !== 1 || !ready) return;
  var own0 = function (k) { return Object.prototype.hasOwnProperty.call(cmd, k); };
  if (own0('set') && !cmd.ack) { queueSet(cmd.set); return; } // streaming value: never applied inside this message, never forces a snapshot
  if (own0('liveWrites')) {
    var lr = cmd.liveWrites === 'restore' ? restoreWrites() : [true, 'stats', statsCopy()];
    if (cmd.liveWrites !== 'restore') lr[2] = statsCopy(); else lr[2].stats = statsCopy();
    if (cmd.ack) outlet(0, 'ack', JSON.stringify({ v: 1, ack: String(cmd.ack).slice(0, 64), status: 'applied', detail: String(lr[1]).slice(0, 400), data: lr[2] }));
    return;
  }
  if (cmd.note) { var nt = cmd.note; if (nt.pitch >= 0 && nt.pitch <= 127 && nt.velocity >= 1 && nt.velocity <= 127 && nt.duration > 0 && nt.duration <= 10000) outlet(1, nt.pitch, nt.velocity, nt.duration); return; }
  // own keys only: Max's classic [js] (SpiderMonkey) gives EVERY object a built-in watch() method, so `cmd.watch` was
  // always truthy there and audio/arrangement clips fell into applyWatch (real Live 2026-11-08: "watch needs 0..8 targets").
  var own = function (k) { return Object.prototype.hasOwnProperty.call(cmd, k); };
  var r = own('set') ? applySet(cmd.set) : own('clip') ? applyClip(cmd.clip) : own('readClip') ? readClip(cmd.readClip) : own('watch') ? applyWatch(cmd.watch) : own('audioClip') ? applyAudioClip(cmd.audioClip) : own('arrangementClip') ? applyArrangementClip(cmd.arrangementClip) : [false, 'unsupported command'];
  // a structure change (new clip) is shown soon — at most one extra snapshot per SNAP_MIN_MS; a value change waits for the regular one
  if (!own('set') && !own('readClip') && !own('watch')) structureDue = true;
  if (cmd.ack) outlet(0, 'ack', JSON.stringify({ v: 1, ack: String(cmd.ack).slice(0, 64), status: r[0] ? 'applied' : 'rejected', detail: String(r[1]).slice(0, 400), data: r[2] }));
}

function tick() {
  if (!ready) return;
  var t0 = Date.now();
  tellPort();
  flushWrites();
  var regular = n++ % 10 === 0, forced = !regular && (last === '' || (structureDue && t0 - lastSnapAt >= SNAP_MIN_MS));
  if (regular || forced) {
    structureDue = false; lastSnapAt = t0; stats.snapshots++; if (forced) stats.forcedSnapshots++;
    var s = JSON.stringify(snapshot()); if (s !== last) { last = s; outlet(0, 'structure', s); }
  }
  outlet(0, 'values', JSON.stringify(values()));
  stats.lastTickMs = Date.now() - t0; if (stats.lastTickMs > stats.maxTickMs) stats.maxTickMs = stats.lastTickMs;
}
var linked = false;
// 다시 붙으면 앱이 목록을 다시 보냄 · PK-03: 끊기면 기다리던 쓰기를 버림(쓰기를 안전하게 끔 — 옛 값을 늦게 넣지 않음)
function connected(v) { linked = !!v; if (v) last = ''; if (!v) { watched = []; pending = {}; pendingKeys = []; } }
/** node.script가 늦게 켜지면 첫 'port'를 못 받으므로 붙기 전까지 1초마다 다시 알림 */
function tellPort() { if (n % 10 === 1) outlet(0, 'port', 7423); }
/** [live.thisdevice] → bang: the Live API is usable only after the device is loaded */
function bang() { outlet(0, 'port', 7423); ready = true; if (task) task.cancel(); task = new Task(tick, this); task.interval = 100; task.repeat(); }
