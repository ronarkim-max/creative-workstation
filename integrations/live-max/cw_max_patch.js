// Creative Workstation <-> Max 9: the patch half (classic [js] object — it can see the patch it sits in).
// Reads the objects of THIS patch (not subpatchers yet), their patch cords and the value of UI objects
// (number, flonum, slider, dial, toggle, live.*), and sends it as the app's common structure shape once a second
// when it changes; 10 times a second the live values (the sound level a float into this inlet, then UI values). Applies only 'set' to an existing UI object within its own minimum..maximum, only when the value
// is still what the app last saw ('expect'). Never creates, deletes, moves or retypes objects; never touches files.
// PK-03: streaming values (no answer wanted) are queued and applied in the 100 ms tick; {"v":1,"maxWrites":"stats"|"restore"}.
// BACKGROUND-BUILD-01 (2026-11-08): {"v":1,"mcp":"start"|"stop"} starts/stops the Max MCP agent's [node.script] named
// 'cw_mcp_node' in this same patch (if there is one). Edits through MCP are done by that agent, not by this file.
autowatch = 0;
inlets = 1;
outlets = 1;

var UI = { number: 1, flonum: 1, slider: 1, dial: 1, toggle: 1, 'live.dial': 1, 'live.numbox': 1, 'live.slider': 1, 'live.toggle': 1, kslider: 1, rslider: 0 };
var level = 0, last = '', task = null, n = 0;

function word(s, fallback) { var w = String(s || '').replace(/[^\w]/g, '_').slice(0, 64).replace(/^_+|_+$/g, ''); return w || fallback; }
function clean(s, fallback) { var t = String(s || '').replace(/[\u0000-\u001f]/g, '').slice(0, 128); return t || fallback; }
function num(v) { if (v && v.length !== undefined) v = v[0]; v = Number(v); return isFinite(v) ? v : null; }
// MAX-FLOAT-TEXT (real Max 9.0, 2026-11-08): neither [js] nor [v8] can read an object box's text — getboxattr('text')
// is null and there is no boxtext. We used to fall back to the class name, so "* 0.5" reached the app as "*" and
// became "x * 0" with no warning. Now the text comes from the SAVED patch file (exact, as Max wrote it), matched by
// position and class; a box that is not in the file, or a patch with unsaved changes, is marked so the app refuses
// to translate it instead of guessing.
var NOTEXT = { number: 1, flonum: 1, slider: 1, dial: 1, toggle: 1, 'live.dial': 1, 'live.numbox': 1, 'live.slider': 1, 'live.toggle': 1, kslider: 1, rslider: 1, button: 1, 'ezdac~': 1, 'ezadc~': 1, jweb: 1, panel: 1, 'gain~': 1, 'live.gain~': 1, 'meter~': 1, 'scope~': 1 };
var ALIAS = { p: 'patcher', t: 'trigger', b: 'bangbang', s: 'send', r: 'receive', i: 'int', f: 'float', sel: 'select', v: 'value', del: 'delay', '*~': 'times~', '+~': 'plus~', '-~': 'minus~', '/~': 'div~', '!-~': 'rminus~', '!/~': 'rdiv~', '%~': 'modulo~', '==~': 'equals~', '>~': 'greaterthan~', '<~': 'lessthan~' };
var savedCache = { at: -1, texts: null };
function savedTexts() {
  if (savedCache.at === n && savedCache.texts) return savedCache.texts;
  var texts = {}, ids = {}, path = '';
  try { path = String(this.patcher.filepath || ''); } catch (e) {}
  if (path) try {
    var f = new File(path, 'read'), chunks = [], total = 0; stats.fileReads++;
    if (f.isopen) {
      while (f.position < f.eof && total < 4000000) { var c = f.readstring(16000); if (!c) break; chunks.push(c); total += c.length; }
      f.close();
      var boxes = (JSON.parse(chunks.join('')).patcher || {}).boxes || [];
      for (var i = 0; i < boxes.length; i++) {
        var b = boxes[i].box || {}, r = b.patching_rect || [];
        if (typeof b.text === 'string') texts[Math.round(r[0]) + ',' + Math.round(r[1])] = b.text;
        // I119-B: the box id Max saves in the file ("obj-12") stays when the box gets another scripting name or is moved and saved again
        if (typeof b.id === 'string' && /^[\w-]{1,32}$/.test(b.id)) { var k = Math.round(r[0]) + ',' + Math.round(r[1]); (ids[k] = ids[k] || []).push({ id: b.id, maxclass: String(b.maxclass || ''), head: typeof b.text === 'string' ? b.text.split(' ')[0] : '' }); }
      }
    }
  } catch (e) { texts = {}; ids = {}; }
  savedCache = { at: n, texts: texts, ids: ids, file: word(String(path).replace(/^.*[\/\\]/, '').replace(/\.maxpat$/i, ''), '') };
  return texts;
}
/** I119-B: this box's saved id as 'p:max:<patch file>#<id>' — only when the patch has no unsaved changes (a moved, unsaved box could
 *  stand where another saved box was: then no id rather than a wrong one) and exactly one saved box of that class stands there. */
function savedId(o) {
  if (dirty.call(this)) return null;
  savedTexts.call(this);
  var r = o.rect || [], at = (savedCache.ids || {})[Math.round(r[0]) + ',' + Math.round(r[1])] || [], same = [];
  // the file says 'newobj' for an object box; [js] says its class (cycle~) — the same test as textOf
  for (var i = 0; i < at.length; i++) if (at[i].maxclass === o.maxclass || (at[i].maxclass === 'newobj' && (ALIAS[at[i].head] || at[i].head) === o.maxclass)) same.push(at[i].id);
  return same.length === 1 && savedCache.file ? 'p:max:' + savedCache.file + '#' + same[0] : null;
}
function dirty() { try { return !!this.patcher.wind.dirty; } catch (e) { return true; } } // unknown = treat as maybe changed
function textOf(o) {
  if (NOTEXT[o.maxclass]) return o.maxclass;
  var r = o.rect || [], t = savedTexts.call(this)[Math.round(r[0]) + ',' + Math.round(r[1])];
  var head = typeof t === 'string' ? t.split(' ')[0] : '';
  if (typeof t !== 'string' || (o.maxclass !== 'message' && o.maxclass !== 'comment' && (ALIAS[head] || head) !== o.maxclass)) return o.maxclass + ' \u27e8글 모름: 저장 안 된 상자 \u2014 패치를 저장하면 보여요\u27e9';
  return dirty.call(this) ? t + ' \u27e8저장 전 \u2014 지금 상자와 다를 수 있음\u27e9' : t;
}
function attr(o, name) { try { return num(o.getattr(name)); } catch (e) { return null; } }

/** Every top-level object with a stable path: its scripting name if it has one, otherwise its order in the patch. */
function objects() {
  var out = [], i = 0, self = this;
  this.patcher.apply(function (o) {
    if (o === self.box) { i++; return; }
    out.push({ o: o, path: '/max/' + (o.varname ? word(o.varname, 'o' + i) : 'o' + i) });
    i++;
  });
  return out;
}

function snapshot() {
  // 실앱 2026-11-07: patchcords의 srcobject는 매번 새 감싸개라 ===로 못 찾음 → 종류+자리로 같은 물체를 찾음
  var list = objects.call(this), byKey = {}, ops = [];
  var key = function (o) { return o.maxclass + '@' + String(o.rect); };
  for (var k = 0; k < list.length; k++) byKey[key(list[k].o)] = list[k].path;
  for (var k = 0; k < list.length && ops.length < 400; k++) {
    var o = list[k].o, inputs = [], at = [], plain = true, r = o.rect || [0, 0, 0, 0];
    try {
      // EXT-EDIT-IN-01: a cord = (from, its outlet, this box's inlet) — a person's cord into inlet 1 or from outlet 1 shows as that, and two
      // cords from one box (into two inlets) both show. Sorted by inlet then outlet; 'at' is sent only when it is not "cord k into inlet k from outlet 0".
      var cords = o.patchcords && o.patchcords.inputs ? o.patchcords.inputs : [], got = [];
      for (var c = 0; c < cords.length && got.length < 32; c++) {
        var from = byKey[key(cords[c].srcobject)], so = Math.max(0, Math.floor(Number(cords[c].srcoutlet) || 0)), di = Math.max(0, Math.floor(Number(cords[c].dstinlet) || 0));
        if (!from) continue;
        var dup = false; for (var d = 0; d < got.length; d++) if (got[d][0] === from && got[d][1] === so && got[d][2] === di) dup = true;
        if (!dup) got.push([from, Math.min(so, 1023), Math.min(di, 1023)]);
      }
      got.sort(function (a, b) { return a[2] - b[2] || a[1] - b[1]; });
      for (var c = 0; c < got.length; c++) { inputs.push(got[c][0]); at.push([got[c][1], got[c][2]]); if (got[c][1] !== 0 || got[c][2] !== c) plain = false; }
    } catch (e) {}
    var pars = [];
    if (UI[o.maxclass]) { var v = num(o.getvalueof()); if (v !== null) pars.push({ name: 'value', label: '값', value: v, mode: 'constant' }); }
    var text = textOf.call(this, o);
    var entry = { path: list[k].path, name: clean(text, o.maxclass), type: word(String(text).split(' ')[0], 'box'), family: 'BOX', x: (num(r[0]) || 0) * 3, y: -(num(r[1]) || 0) * 4, /* 앱 구조 화면의 노드는 패치 상자보다 크고 위가 +y(TD 방식) — 패치 모양 그대로 펼침 */ inputs: inputs, refs: [], pars: pars };
    if (!plain) entry.at = at;
    var uid = savedId.call(this, o); if (uid) entry.uid = uid;
    ops.push(entry);
  }
  return { v: 1, root: '/max', ops: ops };
}


// PK-03 (same shape as cw_live.js / LIVE-HANG): every command used to clear `last`, so each streaming value from the app's mesh
// (10 a second) forced a FULL structure snapshot on the next tick — every object, its cords, and the SAVED patch file read again
// from disk (savedTexts). Now: streaming values wait in a queue (latest per object, applied in tick), a value never forces a
// snapshot (the value itself is in the 10-a-second values), an MCP start/stop asks for one at most every SNAP_MIN_MS.
// Touch override: an object we stream to that someone else changed (mouse, MIDI, the patch itself) is left alone for HOLD_MS.
var SNAP_MIN_MS = 500, EDIT_SNAP_MIN_MS = 200, MAX_WRITES_PER_TICK = 8, HOLD_MS = 2000, TRACE_MAX = 64, TICK_RING = 600;
var pending = {}, pendingKeys = [], structureDue = false, editDue = false, lastSnapAt = 0, orig = {}, trace = [], seq = 0, tickMs = [], tickGap = [], lastTickAt = 0;
var stats = { snapshots: 0, forcedSnapshots: 0, received: 0, writes: 0, coalesced: 0, refused: 0, lastRefusal: '', held: 0, foreign: 0, dropped: 0, restored: 0, kept: 0, maxPending: 0, maxTickMs: 0, fileReads: 0 };

/** 10 times a second: live values; every 10th time (1 s) the structure, only when it changed. */
function tick() {
  var t0 = Date.now();
  if (lastTickAt) { tickGap.push(t0 - lastTickAt); if (tickGap.length > TICK_RING) tickGap.shift(); }
  lastTickAt = t0;
  tellPort.call(this);
  var list = objects.call(this); // once per tick: the queued writes and the values below use the same object list
  flushWrites.call(this, list);
  var regular = n++ % 10 === 0, forced = !regular && (last === '' || (structureDue && t0 - lastSnapAt >= SNAP_MIN_MS) || (editDue && t0 - lastSnapAt >= EDIT_SNAP_MIN_MS));
  if (regular || forced) {
    structureDue = false; editDue = false; lastSnapAt = t0; stats.snapshots++; if (forced) stats.forcedSnapshots++;
    var s = JSON.stringify(snapshot.call(this)); if (s !== last) { last = s; outlet(0, 'structure', s); }
  }
  var vals = [level];
  for (var k = 0; k < list.length && vals.length < 8; k++) if (UI[list[k].o.maxclass]) vals.push(num(list[k].o.getvalueof()));
  outlet(0, 'values', JSON.stringify({ v: 1, values: vals }));
  var ms = Date.now() - t0; if (ms > stats.maxTickMs) stats.maxTickMs = ms; tickMs.push(ms); if (tickMs.length > TICK_RING) tickMs.shift();
}

function same(a, b) { return a !== null && b !== null && Math.abs(a - b) <= 1e-4 * Math.max(1, Math.abs(b)); }
function asNum(v) { return v === true ? 1 : v === false ? 0 : Number(v); }
function traceAdd(e) { trace.push(e); if (trace.length > TRACE_MAX) trace.shift(); return e; }
function queueSet(st) {
  var key = String(st && st.path), t = Date.now();
  stats.received++;
  var e = traceAdd({ seq: ++seq, id: st && typeof st.id === 'string' ? st.id.slice(0, 32) : null, key: key, value: st ? asNum(st.value) : null, rx: t, result: 'queued' });
  if (Object.prototype.hasOwnProperty.call(pending, key)) { stats.coalesced++; var was = pending[key].e; was.result = 'coalesced'; was.at = t; was.by = e.seq; }
  else pendingKeys.push(key);
  pending[key] = { st: st, e: e };
  if (pendingKeys.length > stats.maxPending) stats.maxPending = pendingKeys.length;
}
/** a confirmed edit of the same object came after a waiting streaming value: the older one must not land after it */
function supersede(key) {
  if (!Object.prototype.hasOwnProperty.call(pending, key)) return;
  var it = pending[key]; delete pending[key];
  for (var i = 0; i < pendingKeys.length; i++) if (pendingKeys[i] === key) { pendingKeys.splice(i, 1); break; }
  it.e.result = 'dropped'; it.e.at = Date.now(); it.e.reason = 'superseded by a confirmed edit'; stats.dropped++;
}
function dropPending(why) {
  var t = Date.now();
  for (var i = 0; i < pendingKeys.length; i++) { var it = pending[pendingKeys[i]]; it.e.result = 'dropped'; it.e.at = t; it.e.reason = why; stats.dropped++; }
  pending = {}; pendingKeys = [];
}
function flushWrites(list) {
  if (!pendingKeys.length) return;
  var byPath = {}, t = Date.now(), k = 0;
  for (var i = 0; i < list.length; i++) byPath[list[i].path] = list[i].o;
  while (pendingKeys.length && k < MAX_WRITES_PER_TICK) {
    var key = pendingKeys.shift(), it = pending[key], st = it.st, e = it.e; delete pending[key]; k++;
    var ob = byPath[key], cur = ob && UI[ob.maxclass] ? num(ob.getvalueof()) : null, o = orig[key];
    if (ob && !o && cur !== null) o = orig[key] = { before: cur, written: null, ours: null, last: cur, foreignAt: 0, lastWriteAt: 0 };
    if (o && o.written !== null && cur !== null && !same(cur, o.last)) { o.foreignAt = t; o.last = cur; stats.foreign++; traceAdd({ seq: 0, id: null, key: key, value: cur, rx: t, at: t, result: 'foreign' }); }
    if (o && o.foreignAt && t - o.foreignAt < HOLD_MS) { stats.held++; e.result = 'held'; e.at = t; continue; }
    var r = applyTo(ob, st);
    e.at = Date.now();
    if (r[0]) { stats.writes++; var rb = num(ob.getvalueof()); if (o) { o.written = asNum(st.value); o.last = o.ours = rb !== null ? rb : o.written; o.lastWriteAt = e.at; } e.result = 'applied'; e.rb = rb; }
    else { stats.refused++; stats.lastRefusal = String(r[1]).slice(0, 200); e.result = 'refused'; e.reason = stats.lastRefusal; }
  }
}
/** put back the UI values our streaming writes changed — only where the object still shows what we wrote (CAS) */
function restoreWrites() {
  dropPending('restore');
  var list = objects.call(this), byPath = {}, done = 0, kept = [];
  for (var i = 0; i < list.length; i++) byPath[list[i].path] = list[i].o;
  for (var key in orig) {
    if (!Object.prototype.hasOwnProperty.call(orig, key)) continue;
    var o = orig[key], ob = byPath[key];
    if (o.before === null || o.written === null) continue;
    if (!ob) { kept.push(key + ' is not in the patch any more'); continue; }
    var now = num(ob.getvalueof());
    if (!same(now, o.ours) || o.foreignAt > o.lastWriteAt) { kept.push(key + ' changed in Max since (now ' + now + '); kept'); continue; }
    ob.setvalueof(o.before); done++;
  }
  orig = {}; stats.restored += done; stats.kept += kept.length;
  return [true, done + ' restored' + (kept.length ? '; ' + kept.join('; ').slice(0, 300) : ''), { restored: done, kept: kept.length }];
}
function dist(a) {
  if (!a.length) return { n: 0, p50: null, p95: null, max: null };
  var b = a.slice().sort(function (x, y) { return x - y; });
  return { n: b.length, p50: b[Math.floor((b.length - 1) * 0.5)], p95: b[Math.floor((b.length - 1) * 0.95)], max: b[b.length - 1] };
}
function statsCopy() {
  var o = {}; for (var k in stats) if (Object.prototype.hasOwnProperty.call(stats, k)) o[k] = stats[k];
  o.pending = pendingKeys.length; o.tickMs = dist(tickMs); o.tickGapMs = dist(tickGap); o.holdMs = HOLD_MS; o.trace = trace.slice(-32);
  return o;
}

function apply(cmd) {
  var set = cmd.set;
  if (!set || set.par !== 'value' || typeof set.path !== 'string') return [false, 'only the value of a UI object can be changed'];
  var list = objects.call(this), o = null;
  for (var k = 0; k < list.length; k++) if (list[k].path === set.path) o = list[k].o;
  return applyTo(o, set);
}
function applyTo(o, set) {
  if (!set || set.par !== 'value' || typeof set.path !== 'string') return [false, 'only the value of a UI object can be changed'];
  if (!o) return [false, 'object ' + set.path + ' is not in the patch any more'];
  if (!UI[o.maxclass]) return [false, o.maxclass + ' is not a UI object with one value'];
  var value = set.value === true ? 1 : set.value === false ? 0 : Number(set.value);
  if (!isFinite(value)) return [false, 'value must be a number'];
  var lo = attr(o, 'minimum'), hi = attr(o, 'maximum');
  if (o.maxclass === 'toggle' || o.maxclass === 'live.toggle') { lo = 0; hi = 1; }
  if (o.maxclass === 'slider' || o.maxclass === 'dial') { var size = attr(o, 'size'); lo = 0; hi = size !== null ? size - 1 : null; }
  if ((lo !== null && value < lo) || (hi !== null && value > hi)) return [false, 'value ' + value + ' is outside ' + lo + '..' + hi + '; not changed'];
  var now = num(o.getvalueof());
  if (set.expect !== undefined) { var exp = set.expect === true ? 1 : set.expect === false ? 0 : Number(set.expect); if (now === null || Math.abs(now - exp) > 1e-4 * Math.max(1, Math.abs(exp))) return [false, 'changed in Max since the app saw it (now ' + now + '); not overwritten']; }
  o.setvalueof(value); // UI objects output the new value, so the patch really follows
  return [true, set.path + ' = ' + value];
}

/**
 * PD-08A S4: a NEW, unsaved patcher window with [flonum] → [expr <text>] → [flonum] — the user's own patch is never touched.
 * The app already turned our rule into Max expr text and checked its characters.
 */
// (우리 식 → 새 Max 패치는 앱이 .maxpat 파일을 써서 연다 — Max 9.0의 [js] new Patcher는 창을 못 띄움, real Max 2026-11-08)

function command(text) {
  var cmd; try { cmd = JSON.parse(text); } catch (e) { return; }
  if (!cmd || cmd.v !== 1) return;
  var own = function (k) { return Object.prototype.hasOwnProperty.call(cmd, k); }; // own keys only (see cw_live.js: SpiderMonkey's Object.prototype.watch)
  if (own('set') && !cmd.ack) { queueSet(cmd.set); return; } // streaming value (mesh): never applied inside this message, never forces a snapshot
  if (own('set') && cmd.set) supersede(String(cmd.set.path)); // a confirmed edit wins over an older waiting streaming value
  if (own('maxWrites')) {
    var wr = cmd.maxWrites === 'restore' ? restoreWrites.call(this) : [true, 'stats', {}];
    if (cmd.maxWrites === 'restore') wr[2].stats = statsCopy(); else wr[2] = statsCopy();
    if (cmd.ack) outlet(0, 'ack', JSON.stringify({ v: 1, ack: String(cmd.ack).slice(0, 64), status: 'applied', detail: String(wr[1]).slice(0, 400), data: wr[2] }));
    return;
  }
  var r = own('set') ? apply.call(this, cmd) : own('mcp') ? mcp.call(this, cmd.mcp) : [false, 'unsupported command'];
  // an MCP start/stop may change the patch → one extra structure read, at most every SNAP_MIN_MS; a person's applied value edit →
  // one at most every EDIT_SNAP_MIN_MS (it used to be one after EVERY command, streaming values included)
  if (own('mcp')) structureDue = true;
  if (own('set') && r[0]) editDue = true; // the inspector sends the structure's value as 'expect' — show the edited value soon
  if (cmd.ack) outlet(0, 'ack', JSON.stringify({ v: 1, ack: String(cmd.ack).slice(0, 64), status: r[0] ? 'applied' : 'rejected', detail: String(r[1]).slice(0, 400) }));
}

var mcpOurs = false;
function mcp(action) {
  if (action !== 'start' && action !== 'stop') return [false, 'mcp must be start or stop'];
  var agent = this.patcher.getnamed('cw_mcp_node');
  if (!agent) return [false, 'this patch has no Max MCP agent (cw_mcp_node) — open creative_workstation_max_mcp.maxpat'];
  if (action === 'stop' && !mcpOurs) return [true, 'left as it was (not started by the app)'];
  agent.message('script', action);
  mcpOurs = action === 'start';
  return [true, 'Max MCP agent ' + action];
}

var linked = false;
function connected(v) {
  linked = !!v; if (v) last = '';
  if (!v) dropPending('disconnected'); // PK-03: a late value must not reach the patch after the app is gone
  if (!v && mcpOurs) { try { mcp.call(this, 'stop'); } catch (e) { /* the agent is gone already */ } } // 앱이 켤 때만
}
/** node.script가 늦게 켜지면 첫 'port'를 못 받으므로 1초마다 다시 알림 · 'hb' = 이 [js]는 'alive'를 알아들음(MAX-REATTACH-01) */
function tellPort() { if (n % 10 === 1) { outlet(0, 'port', 7424, 'hb'); watchNet.call(this); } } // 앱에 (다시) 붙으면 구조를 곧바로 다시 보냄

// MAX-REATTACH-01 (PC 2026-11-22): 다시 붙기 고리는 node.script(cw_max_net.js) 프로세스 안에 있어, 그 프로세스가 멈추면 Max를 끄거나 패치를
// 닫았다 열기 전에는 앱에 영영 다시 붙지 않았다(앱이 '패치 열기'를 해도 이미 열린 패치라 Max가 다시 읽지 않음). 이 [js]는 계속 살아 있으므로
// 여기서 지킨다: 그 프로세스가 2초마다 보내는 'alive'가 NET_DEAD_MS 넘게 끊기면 그 상자에 script stop → (0.5초 뒤) script start.
// 한 번이라도 'alive'를 들었으면 NET_DEAD_MS, 한 번도 못 들었으면 NET_NEVER_MS(MAX-REOPEN-01 — 예전에는 들은 뒤에만 지켜, 처음부터 죽은 다리는 영영 안 켜졌음),
// 다시 켜기 사이는 30초부터 두 배씩 최대 5분(폭주 막기), 다시 살아나면 처음으로. 앱의 MCP 에이전트 상자(cw_mcp_node)는 건드리지 않는다.
// 시험만 CW_NET_TIMES = [죽음, 첫 간격, 최대 간격](ms)로 줄인다(Max에는 그 이름이 없음 — typeof로 안전하게)
var NET_T = typeof CW_NET_TIMES !== 'undefined' && CW_NET_TIMES ? CW_NET_TIMES : [10000, 30000, 300000];
var NET_DEAD_MS = NET_T[0], NET_RESTART_MIN_MS = NET_T[1], NET_RESTART_MAX_MS = NET_T[2], NET_NEVER_MS = NET_T[3] || NET_DEAD_MS * 2;
var net = { seenAt: 0, restarts: 0, nextOkAt: 0, startAt: 0, bornAt: 0 };
function alive() { net.seenAt = Date.now(); net.restarts = 0; net.nextOkAt = 0; }
/** 이 패치의 다리 node.script: 이름 'node'(만든 패치) 또는 cw_mcp_node가 아닌 node.script가 하나뿐일 때 그것(둘 이상이면 고르지 않음 — 짐작하지 않음) */
function netBox() {
  var named = null, others = [];
  try { named = this.patcher.getnamed('node'); } catch (e) { named = null; }
  if (named && named.maxclass === 'node.script') return named;
  this.patcher.apply(function (o) { if (o.maxclass === 'node.script' && o.varname !== 'cw_mcp_node') others.push(o); });
  return others.length === 1 ? others[0] : null;
}
function watchNet() {
  var t = Date.now();
  if (net.startAt) {
    if (t < net.startAt) return;
    // 켠 때부터 셈: 새 프로세스가 켜지고 첫 alive를 보낼 시간(NET_DEAD_MS)과 다음 다시 켜기까지의 간격
    var b0 = netBox.call(this); net.startAt = 0; net.seenAt = t;
    net.nextOkAt = t + Math.min(NET_RESTART_MAX_MS, NET_RESTART_MIN_MS * Math.pow(2, net.restarts - 1));
    if (b0) b0.message('script', 'start');
    return;
  }
  // MAX-REOPEN-01(PC 11-24): 다리 프로그램이 처음부터 한 번도 'alive'를 안 보낸 때(켜지다 죽음 · 멈춘 채 패치만 열림)도 지킨다 —
  // 이 [js]가 켜진 뒤 NET_NEVER_MS 동안 한 번도 못 들으면 다시 켬(같은 늘어나는 간격). 같은 설치의 cw_max_net.js는 'hb'를 들으면 늘 alive를 보냄.
  var since = net.seenAt || net.bornAt;
  if (!since || t - since < (net.seenAt ? NET_DEAD_MS : NET_NEVER_MS) || t < net.nextOkAt) return;
  var b = netBox.call(this); if (!b) return;
  net.restarts++;
  net.startAt = t + 500;
  if (typeof post === 'function') post('CW: 다리 프로그램(node.script cw_max_net.js)이 ' + Math.round((t - since) / 1000) + '초 동안 ' + (net.seenAt ? '답이 없어' : '한 번도 답하지 않아') + ' 다시 켭니다(' + net.restarts + '번째)\n');
  b.message('script', 'stop');
}
function msg_float(v) { if (isFinite(v)) level = v; }
function msg_int(v) { msg_float(v); }
function loadbang() { start(); }
function start() { if (!net.bornAt) net.bornAt = Date.now(); outlet(0, 'port', 7424); if (task) task.cancel(); task = new Task(tick, this); task.interval = 100; task.repeat(); }
function stop() { if (task) task.cancel(); task = null; }
