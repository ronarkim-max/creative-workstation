// Creative Workstation <-> Max 9: the patch half (classic [js] object — it can see the patch it sits in).
// Reads the objects of THIS patch (not subpatchers yet), their patch cords and the value of UI objects
// (number, flonum, slider, dial, toggle, live.*), and sends it as the app's common structure shape once a second
// when it changes; 10 times a second the live values (the sound level a float into this inlet, then UI values). Applies only 'set' to an existing UI object within its own minimum..maximum, only when the value
// is still what the app last saw ('expect'). Never creates, deletes, moves or retypes objects; never touches files.
autowatch = 0;
inlets = 1;
outlets = 1;

var UI = { number: 1, flonum: 1, slider: 1, dial: 1, toggle: 1, 'live.dial': 1, 'live.numbox': 1, 'live.slider': 1, 'live.toggle': 1, kslider: 1, rslider: 0 };
var level = 0, last = '', task = null, n = 0;

function word(s, fallback) { var w = String(s || '').replace(/[^\w]/g, '_').slice(0, 64).replace(/^_+|_+$/g, ''); return w || fallback; }
function clean(s, fallback) { var t = String(s || '').replace(/[\u0000-\u001f]/g, '').slice(0, 128); return t || fallback; }
function num(v) { if (v && v.length !== undefined) v = v[0]; v = Number(v); return isFinite(v) ? v : null; }
var probed = {};
function textOf(o) {
  try { if (typeof o.boxtext === 'string' && o.boxtext) return o.boxtext; } catch (e) {} // [v8] has the exact box text
  try {
    var t = o.getboxattr('text');
    if (o.maxclass === 'newobj' && !probed[o.rect]) try { probed[o.rect] = 1; post('CW probe text ' + typeof t + ' ' + (t && t.length !== undefined && typeof t !== 'string' ? '[' + t.join('|') + '] types ' + t.map(function (x) { return typeof x; }).join(',') : String(t)) + '\n'); } catch (e) {} // one-time real-Max probe (MAX-FLOAT-TEXT)
    if (t && t.length !== undefined && typeof t !== 'string') t = t.join(' ');
    if (t) return String(t);
  } catch (e) {}
  return o.maxclass;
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
    var text = textOf(o);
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
var opened = [];
function newPatch(np) {
  var text = String(np.expr || '');
  if (!/^[\w\s$.+\-*\/%<>=!&|(),]{1,480}$/.test(text)) return [false, 'expr text has characters we do not send to Max'];
  var p;
  try { p = new Patcher(80, 80, 520, 300); } catch (e) { return [false, 'Max could not open a new patcher: ' + e]; }
  opened.push(p); if (opened.length > 32) opened.shift(); // keep a reference: a Patcher only a local variable holds can be freed (real Max 2026-11-08: "opened" but no window)
  var c = p.newdefault(20, 10, 'comment'); c.set('Creative Workstation에서 옮긴 식 — ' + String(np.name || '').slice(0, 60));
  var a = p.newdefault(20, 40, 'flonum'), e = p.newdefault(20, 80, 'expr', text), b = p.newdefault(20, 120, 'flonum');
  p.connect(a, 0, e, 0); p.connect(e, 0, b, 0);
  var shown = false;
  try { p.wind.visible = 1; shown = !!p.wind.visible; } catch (x) {}
  try { p.wind.title = 'CW · ' + String(np.name || 'rule').slice(0, 40); } catch (x) {}
  if (!shown) return [false, 'Max made the patcher but did not show its window'];
  return [true, 'new patcher with expr ' + text];
}

function command(text) {
  var cmd; try { cmd = JSON.parse(text); } catch (e) { return; }
  if (!cmd || cmd.v !== 1) return;
  var own = function (k) { return Object.prototype.hasOwnProperty.call(cmd, k); }; // own keys only (see cw_live.js: SpiderMonkey's Object.prototype.watch)
  var r = own('set') ? apply.call(this, cmd) : own('newPatch') ? newPatch(cmd.newPatch) : [false, 'unsupported command'];
  last = ''; // send the structure again soon with the new value
  if (cmd.ack) outlet(0, 'ack', JSON.stringify({ v: 1, ack: String(cmd.ack).slice(0, 64), status: r[0] ? 'applied' : 'rejected', detail: String(r[1]).slice(0, 400) }));
}

var linked = false;
function connected(v) { linked = !!v; if (v) last = ''; }
/** node.script가 늦게 켜지면 첫 'port'를 못 받으므로 붙기 전까지 1초마다 다시 알림 */
function tellPort() { if (n % 10 === 1) outlet(0, 'port', 7424); } // 앱에 (다시) 붙으면 구조를 곧바로 다시 보냄
function msg_float(v) { if (isFinite(v)) level = v; }
function msg_int(v) { msg_float(v); }
function loadbang() { start(); }
function start() { outlet(0, 'port', 7424); if (task) task.cancel(); task = new Task(tick, this); task.interval = 100; task.repeat(); }
function stop() { if (task) task.cancel(); task = null; }
