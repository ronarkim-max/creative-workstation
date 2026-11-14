'use strict';
// TouchDesigner adapter (picture server on PICTURE.port and the td* commands). Moved out of connections.cjs unchanged (STRUCT-WIRING-03); connections.cjs still exports everything.
const { isPlainObject, isFiniteNumber, exactKeys } = require('./connections-shared.cjs');
const { PICTURE, TD_PATH, STRUCTURE_LIMITS, validateTdStructure, makePictureServer } = require('./connections-picture.cjs');

const tdPicture = makePictureServer(PICTURE.port, 'TouchDesigner');
/**
 * Ask TD to show one stage of its chain in the result screen (VISUAL-01, 2026-11-04). Only changes our own
 * /cw_probe/view_src Select TOP; TD itself accepts only a TOP path from its own latest snapshot. null = back
 * to out_picture.
 */
/**
 * PK-07 (요청 승인, 총괄 2026-11-09): "what made this point of the TD picture?" Read-only in TD (TOP.sample + our own Render Pick
 * DAT inside /cw_probe). u, v = place in the shown picture (0..1, v from the top), ageMs = how old the clicked picture was,
 * view = the stage the app asked TD to show (null = out_picture). The answer's data is checked again by app/src/loop/td-pick.ts.
 */
function tdPick(input) {
  exactKeys(input, ['frameId', 'u', 'v', 'ageMs', 'view'], 'TD pick');
  const { frameId, u, v, ageMs, view } = input;
  if (!Number.isInteger(frameId) || frameId < 0) throw new TypeError('frameId must be a whole number >= 0');
  for (const [name, x] of [['u', u], ['v', v]]) if (!isFiniteNumber(x) || x < 0 || x >= 1) throw new RangeError(`${name} must be in [0, 1)`);
  if (!isFiniteNumber(ageMs) || ageMs < 0 || ageMs > 600000) throw new RangeError('ageMs must be 0..600000');
  if (view !== null && (typeof view !== 'string' || view.length > STRUCTURE_LIMITS.path || !TD_PATH.test(view))) throw new TypeError('view must be a TD path or null');
  return tdPicture.request({ v: 1, pick: { frameId, u, v, ageMs: Math.round(ageMs), view } });
}
function tdView(input) {
  exactKeys(input, ['path'], 'TD view request');
  const { path } = input;
  if (path !== null && (typeof path !== 'string' || path.length > STRUCTURE_LIMITS.path || !TD_PATH.test(path))) throw new TypeError('path must be a TD path or null');
  return { status: tdPicture.command({ v: 1, view: path }) ? 'sent' : 'not-connected', path };
}
/**
 * Change one plain value of an operator in TD (TD-WRITE, approved 2026-11-04). We only check the shape here;
 * TD itself accepts it only for an operator from its latest snapshot, an existing constant-mode parameter and a
 * matching type (expressions are never overwritten). The renderer keeps the previous value for undo.
 */
function tdSet(input) {
  // confirm: true = a person's one-off edit, wait for the program's answer (EXT-ACK-01). Without it = the live
  // stream of a link (60/s fast path): just sent, never recorded as an edit.
  // expect (Q-01): the value the app last saw; the program refuses when it changed meanwhile. Only with confirm.
  const keys = Object.hasOwn(input ?? {}, 'confirm') ? ['path', 'par', 'value', 'confirm', ...(Object.hasOwn(input, 'expect') ? ['expect'] : [])] : ['path', 'par', 'value'];
  exactKeys(input, keys, 'TD value edit');
  const { path, par, value } = input;
  if (Object.hasOwn(input, 'confirm') && input.confirm !== true) throw new TypeError('confirm must be true when given');
  if (Object.hasOwn(input, 'expect') && !(typeof input.expect === 'boolean' || isFiniteNumber(input.expect))) throw new TypeError('expect must be a finite number or true/false');
  const expect = Object.hasOwn(input, 'expect') ? { expect: input.expect } : {};
  if (typeof path !== 'string' || path.length > STRUCTURE_LIMITS.path || !TD_PATH.test(path)) throw new TypeError('path must be a TD path');
  if (typeof par !== 'string' || !/^\w{1,64}$/.test(par)) throw new TypeError('par must be a parameter name');
  if (!(typeof value === 'boolean' || isFiniteNumber(value))) throw new TypeError('value must be a finite number or true/false');
  if (input.confirm) return tdPicture.request({ v: 1, set: { path, par, value, ...expect } }).then((r) => ({ ...r, path, par, value }));
  return { status: tdPicture.command({ v: 1, set: { path, par, value } }) ? 'sent' : 'not-connected', path, par, value };
}
/**
 * Plug a torn-out fragment back into TD (VISUAL-01-Q A4, TD-WRITE approved 2026-11-04 with safeguards). TD rebuilds
 * the fragment only inside its own /cw_plugged/p_<id> COMP, reaches outside inputs through Select OPs (original
 * operators are never touched) and switches only our /cw_probe/out_picture to it, keeping the previous input for
 * undo. Here: same strict shape as a structure snapshot, plus plug rules (TOP/CHOP/SOP only, TOP result, unique
 * names, at most 120 steps).
 */
const PLUG_ID = /^[\w-]{1,64}$/;
// Q-18: 꽂는 조각·기록한 순간의 식은 TD에서 실행되는 Python 식이다. 라이브러리·작품 파일은 이 컴퓨터 저장소에서 읽은 것이라
// 바뀌었을 수 있다. 근본 검사는 TD 쪽 안전 목록(ast, touchdesigner_setup.py _safe_expr)이고, 여기는 한 겹 더:
// 실행·파일·프로세스·모듈에 닿는 모양은 TD로 **보내지도 않는다** — 꽂기는 그때 값으로 바꿔 보내고(사용자 선택 2026-11-06
// "값으로 넣고 알리기"), 다시 시작은 그 식을 기록에서 빼서(복사본은 원래 OP의 지금 식 그대로) 보낸다. 무엇을 바꿨는지 돌려준다.
const RISKY_EXPR = /(__|\bimport\b|\bexec\b|\beval\b|\bopen\s*\(|\bcompile\b|\bglobals\b|\blocals\b|\bgetattr\b|\bsetattr\b|\bos\s*\.|\bsys\s*\.|\bsubprocess\b|\bsocket\b|\.run\s*\(|\bmod\s*\(|\bmod\s*\.|\bui\s*\.|\bproject\s*\.|\bshutil\b|\bpathlib\b)/;
/** 위험한 모양의 식을 'value'(꽂기: 그때 값) 또는 'drop'(다시 시작: 기록에서 뺌)으로 바꾼 새 단계들과 바꾼 이름 */
function withoutRiskyExpressions(ops, how) {
  const changed = [];
  const out = ops.map((o) => ({ ...o, pars: o.pars.flatMap((p) => {
    if (p.mode !== 'expression' || typeof p.expr !== 'string' || !RISKY_EXPR.test(p.expr)) return [p];
    changed.push(`${o.name}.${p.name}`);
    if (how === 'drop') return [];
    const { expr: _expr, ...rest } = p; // eslint-disable-line no-unused-vars
    return [{ ...rest, mode: 'constant' }];
  }) }));
  return { ops: out, changed };
}
const PLUG_FAMILIES = new Set(['TOP', 'CHOP', 'SOP']);
/** BIND-EDIT-01: "<step path>|<input index>" → "result" | "none" | operator path (not our own output chain). */
function validPlugBind(bind) {
  if (bind === undefined) return undefined;
  if (!isPlainObject(bind) || Object.keys(bind).length > 240) throw new TypeError('bind must be a small object');
  const out = {};
  for (const [k, v] of Object.entries(bind)) {
    if (!/^\/[\w./-]{1,255}\|\d{1,2}$/.test(k)) throw new TypeError('bind key must be "<step path>|<input index>"');
    if (v !== 'result' && v !== 'none' && (typeof v !== 'string' || !/^\/[\w./-]{1,255}$/.test(v) || v === '/cw_probe/out_picture' || v.startsWith('/cw_probe/plug_') || v.startsWith('/cw_plugged'))) throw new TypeError('bind source must be "result", "none" or an operator path outside our output chain');
    out[k] = v;
  }
  return out;
}
function tdPlug(input) {
  const { bind: rawBind, ...rest } = isPlainObject(input) ? input : {};
  exactKeys(isPlainObject(input) ? rest : input, ['id', 'root', 'ops'], 'TD plug');
  const bind = validPlugBind(rawBind);
  if (typeof input.id !== 'string' || !PLUG_ID.test(input.id)) throw new TypeError('id must be a short id');
  if (!Array.isArray(input.ops) || input.ops.length < 1 || input.ops.length > 120) throw new RangeError('a fragment has 1 to 120 steps');
  const s = validateTdStructure({ v: 1, root: input.root, ops: input.ops });
  for (const o of s.ops) {
    if (!PLUG_FAMILIES.has(o.family) || !o.type.endsWith(o.family)) throw new TypeError(`${o.name}: only TOP, CHOP and SOP steps can be plugged`);
  }
  if (new Set(s.ops.map((o) => o.name)).size !== s.ops.length) throw new TypeError('step names must be unique in a fragment');
  const root = s.ops.find((o) => o.path === s.root);
  if (!root || root.family !== 'TOP') throw new TypeError('the fragment result must be a TOP (a picture)');
  const safe = withoutRiskyExpressions(s.ops, 'value');
  return tdPicture.request({ v: 1, plug: { id: input.id, root: s.root, ops: safe.ops, ...(bind ? { bind } : {}) } }).then((r) => ({ ...r, id: input.id, frozen: safe.changed }));
}
/** Remove a plugged fragment: TD restores out_picture's previous input and deletes only our COMP (if it is the newest plug). */
function tdUnplug(input) {
  exactKeys(input, ['id'], 'TD unplug');
  if (typeof input.id !== 'string' || !PLUG_ID.test(input.id)) throw new TypeError('id must be a short id');
  return tdPicture.request({ v: 1, unplug: input.id }).then((r) => ({ ...r, id: input.id }));
}
/**
 * Start again from a recorded moment (VISUAL-01-Q A5, TD-WRITE approved 2026-11-04). TD copies the operators of
 * its latest snapshot into our own /cw_versions/v_<id> (device/network operators are read through Select instead
 * of copied), applies this moment's values to the copies only and lets the app view the copy. Originals untouched.
 */
function tdBranch(input) {
  exactKeys(input, ['id', 'root', 'ops'], 'TD branch');
  if (typeof input.id !== 'string' || !PLUG_ID.test(input.id)) throw new TypeError('id must be a short id');
  const s = validateTdStructure({ v: 1, root: input.root, ops: input.ops });
  if (s.ops.length < 1) throw new RangeError('a moment needs at least one step');
  const safe = withoutRiskyExpressions(s.ops, 'drop');
  return tdPicture.request({ v: 1, branch: { id: input.id, root: s.root, ops: safe.ops } }).then((r) => ({ ...r, id: input.id, frozen: safe.changed }));
}
/** Delete one of our version copies (app undo of a branch). */
function tdUnbranch(input) {
  exactKeys(input, ['id'], 'TD unbranch');
  if (typeof input.id !== 'string' || !PLUG_ID.test(input.id)) throw new TypeError('id must be a short id');
  return tdPicture.request({ v: 1, unbranch: input.id }).then((r) => ({ ...r, id: input.id }));
}
/** TD picture quality (our sender + our out_small only): low 320x180@15, mid 640x360@30, high 1280x720@30. */
const TD_QUALITY = new Set(['low', 'mid', 'high']);
function tdQuality(input) {
  exactKeys(input, ['level'], 'TD quality request');
  if (!TD_QUALITY.has(input.level)) throw new TypeError('level must be low, mid or high');
  return { status: tdPicture.command({ v: 1, quality: input.level }) ? 'sent' : 'not-connected', level: input.level };
}
/** Listen on 127.0.0.1:7421 for TD. onFrame(Buffer jpeg), onState('connected'|'waiting'), onStructure(snapshot), onThumb({path,jpeg}). */
function startTdPicture(onFrame, onState = () => {}, onStructure = () => {}, onThumb = () => {}, onValues = () => {}) {
  return tdPicture.start({ onFrame, onState, onStructure, onThumb, onValues, onReject: (why) => onState(`refused:${why}`) });
}
/** COMBINE-01: ask TD to send the current values of up to 8 CHOP channels (paths from its latest snapshot) every frame. */
function tdWatch(input) {
  exactKeys(input, ['channels'], 'TD watch');
  if (!Array.isArray(input.channels) || input.channels.length > 8) throw new RangeError('at most 8 channels');
  const channels = input.channels.map((c, i) => {
    exactKeys(c, ['path', 'chan'], `channel ${i}`);
    if (typeof c.path !== 'string' || c.path.length > STRUCTURE_LIMITS.path || !TD_PATH.test(c.path)) throw new TypeError('path must be a TD path');
    if (typeof c.chan !== 'string' || c.chan.length < 1 || c.chan.length > 64 || /[\u0000-\u001f]/.test(c.chan)) throw new TypeError('chan must be a channel name');
    return { path: c.path, chan: c.chan };
  });
  return { status: tdPicture.command({ v: 1, watch: channels }) ? 'sent' : 'not-connected', count: channels.length };
}
const stopTdPicture = () => tdPicture.stop();

module.exports = { tdPicture, PLUG_ID, startTdPicture, stopTdPicture, tdWatch, tdView, tdPick, tdQuality, tdSet, tdPlug, tdUnplug, tdBranch, tdUnbranch };
