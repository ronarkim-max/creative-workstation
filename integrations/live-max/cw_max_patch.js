// Creative Workstation <-> Max 9: the patch half (classic [js] object — it can see the patch it sits in).
// Reads the objects of THIS patch (not subpatchers yet), their patch cords and the value of UI objects
// (number, flonum, slider, dial, toggle, live.*), and sends it as the app's common structure shape once a second
// when it changes; 10 times a second the live values (the sound level a float into this inlet, then UI values). Applies only 'set' to an existing UI object within its own minimum..maximum, only when the value
// is still what the app last saw ('expect'). Never creates, deletes, moves or retypes objects; never touches files.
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
  var texts = {}, path = '';
  try { path = String(this.patcher.filepath || ''); } catch (e) {}
  if (path) try {
    var f = new File(path, 'read'), chunks = [], total = 0;
    if (f.isopen) {
      while (f.position < f.eof && total < 4000000) { var c = f.readstring(16000); if (!c) break; chunks.push(c); total += c.length; }
      f.close();
      var boxes = (JSON.parse(chunks.join('')).patcher || {}).boxes || [];
      for (var i = 0; i < boxes.length; i++) { var b = boxes[i].box || {}, r = b.patching_rect || []; if (typeof b.text === 'string') texts[Math.round(r[0]) + ',' + Math.round(r[1])] = b.text; }
    }
  } catch (e) { texts = {}; }
  savedCache = { at: n, texts: texts };
  return texts;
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
    var o = list[k].o, inputs = [], r = o.rect || [0, 0, 0, 0];
    try {
      var cords = o.patchcords && o.patchcords.inputs ? o.patchcords.inputs : [];
      for (var c = 0; c < cords.length && inputs.length < 32; c++) { var from = byKey[key(cords[c].srcobject)]; if (from && inputs.indexOf(from) < 0) inputs.push(from); }
    } catch (e) {}
    var pars = [];
    if (UI[o.maxclass]) { var v = num(o.getvalueof()); if (v !== null) pars.push({ name: 'value', label: '값', value: v, mode: 'constant' }); }
    var text = textOf.call(this, o);
    ops.push({ path: list[k].path, name: clean(text, o.maxclass), type: word(String(text).split(' ')[0], 'box'), family: 'BOX', x: (num(r[0]) || 0) * 3, y: -(num(r[1]) || 0) * 4, /* 앱 구조 화면의 노드는 패치 상자보다 크고 위가 +y(TD 방식) — 패치 모양 그대로 펼침 */ inputs: inputs, refs: [], pars: pars });
  }
  return { v: 1, root: '/max', ops: ops };
}


/** 10 times a second: live values; every 10th time (1 s) the structure, only when it changed. */
function tick() {
  tellPort();
  if (n++ % 10 === 0 || last === '') { var s = JSON.stringify(snapshot.call(this)); if (s !== last) { last = s; outlet(0, 'structure', s); } }
  var vals = [level], list = objects.call(this);
  for (var k = 0; k < list.length && vals.length < 8; k++) if (UI[list[k].o.maxclass]) vals.push(num(list[k].o.getvalueof()));
  outlet(0, 'values', JSON.stringify({ v: 1, values: vals }));
}

function apply(cmd) {
  var set = cmd.set;
  if (!set || set.par !== 'value' || typeof set.path !== 'string') return [false, 'only the value of a UI object can be changed'];
  var list = objects.call(this), o = null;
  for (var k = 0; k < list.length; k++) if (list[k].path === set.path) o = list[k].o;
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
  var r = own('set') ? apply.call(this, cmd) : own('mcp') ? mcp.call(this, cmd.mcp) : [false, 'unsupported command'];
  last = ''; // send the structure again soon with the new value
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
  if (!v && mcpOurs) { try { mcp.call(this, 'stop'); } catch (e) { /* the agent is gone already */ } } // 앱이 켤 때만
}
/** node.script가 늦게 켜지면 첫 'port'를 못 받으므로 붙기 전까지 1초마다 다시 알림 */
function tellPort() { if (n % 10 === 1) outlet(0, 'port', 7424); } // 앱에 (다시) 붙으면 구조를 곧바로 다시 보냄
function msg_float(v) { if (isFinite(v)) level = v; }
function msg_int(v) { msg_float(v); }
function loadbang() { start(); }
function start() { outlet(0, 'port', 7424); if (task) task.cancel(); task = new Task(tick, this); task.interval = 100; task.repeat(); }
function stop() { if (task) task.cancel(); task = null; }
