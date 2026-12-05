'use strict';
// Blender adapter (viewport picture server, Blender → TD forwarding and the blender* commands). Moved out of connections.cjs unchanged (STRUCT-WIRING-03); connections.cjs still exports everything.
const { isFiniteNumber, exactKeys } = require('./connections-shared.cjs');
const { PICTURE, TD_PATH, STRUCTURE_LIMITS, validateTdStructure, makePictureServer } = require('./connections-picture.cjs');
const { tdPicture, PLUG_ID } = require('./connections-td.cjs');

// Blender's real viewport picture (VISUAL-01, 2026-11-04): its own port, raw RGBA frames allowed.
const BLENDER_PICTURE_PORT = 7422;
const blenderPicture = makePictureServer(BLENDER_PICTURE_PORT, 'Blender');
/**
 * COMBINE-01 (2026-11-04, user: "TD·Blender가 실제로 이어진 하나의 결합 작업물"): while on, every Blender picture
 * that arrives is also handed to TD, where our own from_blender Script TOP shows it inside TD's network. Only
 * when TD keeps up (latest only). Counts are kept for the app's status line.
 */
const blenderToTdState = { on: true, sent: 0, dropped: 0 };
/**
 * EMBED-TO-TD-01 (2026-11-22, 코드로 고침): `picture` = the app's EMBEDDED Blender scene's newest real render (the sidecar's
 * picture the result card shows — Solid/EEVEE preview or final Cycles), already in the CWR1 layout (uint16 w, h + RGBA rows
 * bottom-up). It goes through the very same forwarding as the external bridge's frames (same on/off, latest-only, same counters).
 * ASSUMPTION(EMBED-TO-TD-01): while the external Blender bridge is streaming (health 'ready'), its live frames keep TD's
 * from_blender and the embedded picture is not sent (status 'external') — the two would overwrite each other every frame.
 */
function blenderToTd(input) {
  exactKeys(input, Object.hasOwn(input ?? {}, 'picture') ? ['on', 'picture'] : ['on'], 'Blender to TD');
  if (typeof input.on !== 'boolean') throw new TypeError('on must be true or false');
  const raw = Object.hasOwn(input, 'picture') ? checkRaw(input.picture) : null;
  blenderToTdState.on = input.on;
  const status = raw === null ? undefined : !input.on ? 'off' : blenderPicture.health().state === 'ready' ? 'external' : forwardBlenderToTd(raw);
  return { on: blenderToTdState.on, sent: blenderToTdState.sent, dropped: blenderToTdState.dropped, ...(status ? { status } : {}) };
}
function checkRaw(p) {
  exactKeys(p, ['width', 'height', 'rgba'], 'Blender picture');
  const { width, height, rgba } = p;
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < PICTURE.rawMin || height < PICTURE.rawMin || width > PICTURE.rawMax || height > PICTURE.rawMax) throw new RangeError('picture size must be 16..1280');
  if (!(rgba instanceof Uint8Array) || rgba.length !== width * height * 4) throw new TypeError('rgba must be width*height*4 bytes');
  return { width, height, rgba: Buffer.from(rgba.buffer, rgba.byteOffset, rgba.byteLength) };
}
function forwardBlenderToTd(raw) {
  if (!blenderToTdState.on) return 'off';
  const body = Buffer.alloc(4 + raw.rgba.length);
  body.writeUInt16BE(raw.width, 0); body.writeUInt16BE(raw.height, 2); raw.rgba.copy ? raw.rgba.copy(body, 4) : body.set(raw.rgba, 4);
  const r = tdPicture.sendLatest(PICTURE.blenderToTdMagic, body);
  if (r === 'sent') blenderToTdState.sent++; else if (r === 'busy') blenderToTdState.dropped++;
  return r;
}
/**
 * FOUR-01 (2026-11-08, 사용자 "네 프로그램을 다 활용해서 하나의 작품"): the app's own picture (what its result screen
 * computes: real 3D surface + particles) goes into TD's from_app Script TOP, so TD's out_picture is one picture made by
 * TD + Blender + the app. Same layout as Blender's (uint16 width, height + RGBA rows bottom-up), latest only.
 */
const appToTdState = { sent: 0, dropped: 0 };
function appToTd(input) {
  exactKeys(input, ['width', 'height', 'rgba'], 'app picture to TD');
  const { width, height, rgba } = input;
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < PICTURE.rawMin || height < PICTURE.rawMin || width > PICTURE.rawMax || height > PICTURE.rawMax) throw new RangeError('picture size must be 16..1280');
  if (!(rgba instanceof Uint8Array) || rgba.length !== width * height * 4) throw new TypeError('rgba must be width*height*4 bytes');
  const body = Buffer.alloc(4 + rgba.length);
  body.writeUInt16BE(width, 0); body.writeUInt16BE(height, 2); body.set(rgba, 4);
  const r = tdPicture.sendLatest(PICTURE.appToTdMagic, body);
  if (r === 'sent') appToTdState.sent++; else if (r === 'busy') appToTdState.dropped++;
  return { status: r, sent: appToTdState.sent, dropped: appToTdState.dropped };
}
function startBlenderPicture(onRaw, onState = () => {}, onStructure = () => {}) {
  return blenderPicture.start({ onRaw: (raw) => { forwardBlenderToTd(raw); onRaw(raw); }, onState, onStructure, onFrame: () => {}, onReject: (why) => onState(`refused:${why}`) });
}
const stopBlenderPicture = () => blenderPicture.stop();
/**
 * Plug a Blender fragment (A4 for Blender): Blender makes a NEW object in our own 'CW_Plugged' collection that
 * shares the target object's data, and rebuilds the fragment's modifier stack only on it. Originals untouched.
 */
function blenderPlug(input) {
  exactKeys(input, ['id', 'target', 'root', 'ops'], 'Blender plug');
  if (typeof input.id !== 'string' || !PLUG_ID.test(input.id)) throw new TypeError('id must be a short id');
  if (typeof input.target !== 'string' || input.target.length < 1 || input.target.length > 128) throw new TypeError('target must be an object name');
  if (!Array.isArray(input.ops) || input.ops.length < 1 || input.ops.length > 120) throw new RangeError('a fragment has 1 to 120 steps');
  const s = validateTdStructure({ v: 1, root: input.root, ops: input.ops });
  // TEAR-SEPARATE-01(사용자 2026-11-12 2안): 움직임 단계(ANIM)는 혼자서도 꽂을 수 있다 — 표본 곡선이 하나는 있어야 한다
  if (s.ops.some((o) => o.family !== 'OBJ' && o.family !== 'MOD' && o.family !== 'ANIM' && o.family !== 'LIGHT')) throw new TypeError('a Blender fragment has only objects, modifiers, motion and lights');
  if (!s.ops.some((o) => o.family === 'MOD' || o.family === 'LIGHT' || (o.family === 'ANIM' && o.pars.some((p) => Array.isArray(p.keys))))) throw new TypeError('a Blender fragment needs at least one modifier, one keyframed motion or one light');
  if (s.ops.some((o) => o.family === 'MOD') && s.ops.some((o) => o.family === 'LIGHT')) throw new TypeError('a light and modifiers cannot be rebuilt on one new object');
  return blenderPicture.request({ v: 1, plug: { id: input.id, target: input.target, root: s.root, ops: s.ops } }).then((r) => ({ ...r, id: input.id }));
}
/** Remove our plugged object again (app undo). */
function blenderUnplug(input) {
  exactKeys(input, ['id'], 'Blender unplug');
  if (typeof input.id !== 'string' || !PLUG_ID.test(input.id)) throw new TypeError('id must be a short id');
  return blenderPicture.request({ v: 1, unplug: input.id }).then((r) => ({ ...r, id: input.id }));
}
/** Start again from a recorded Blender moment (A5 for Blender): copies beside the originals in our CW_Versions. */
function blenderBranch(input) {
  exactKeys(input, ['id', 'root', 'ops'], 'Blender branch');
  if (typeof input.id !== 'string' || !PLUG_ID.test(input.id)) throw new TypeError('id must be a short id');
  const s = validateTdStructure({ v: 1, root: input.root, ops: input.ops });
  if (!s.ops.some((o) => o.family === 'OBJ')) throw new TypeError('a Blender moment needs objects');
  return blenderPicture.request({ v: 1, branch: { id: input.id, root: s.root, ops: s.ops } }).then((r) => ({ ...r, id: input.id }));
}
function blenderUnbranch(input) {
  exactKeys(input, ['id'], 'Blender unbranch');
  if (typeof input.id !== 'string' || !PLUG_ID.test(input.id)) throw new TypeError('id must be a short id');
  return blenderPicture.request({ v: 1, unbranch: input.id }).then((r) => ({ ...r, id: input.id }));
}
/**
 * Change one plain value in Blender (TD-WRITE approval applied to Blender, 2026-11-04): same shape as tdSet.
 * Blender itself accepts only a path from its latest snapshot, an object's own number/true-false custom property
 * or a modifier's number/true-false property, never one driven by a driver and never outside its hard range.
 */
function blenderSet(input) {
  // confirm: true = a person's one-off edit, wait for the program's answer (EXT-ACK-01). Without it = the live
  // stream of a link (60/s fast path): just sent, never recorded as an edit.
  // expect (Q-01): the value the app last saw; the program refuses when it changed meanwhile. Only with confirm.
  const keys = Object.hasOwn(input ?? {}, 'confirm') ? ['path', 'par', 'value', 'confirm', ...(Object.hasOwn(input, 'expect') ? ['expect'] : [])] : ['path', 'par', 'value'];
  exactKeys(input, keys, 'Blender value edit');
  const { path, par, value } = input;
  if (Object.hasOwn(input, 'confirm') && input.confirm !== true) throw new TypeError('confirm must be true when given');
  if (Object.hasOwn(input, 'expect') && !(typeof input.expect === 'boolean' || isFiniteNumber(input.expect))) throw new TypeError('expect must be a finite number or true/false');
  const expect = Object.hasOwn(input, 'expect') ? { expect: input.expect } : {};
  if (typeof path !== 'string' || path.length > STRUCTURE_LIMITS.path || !TD_PATH.test(path)) throw new TypeError('path must be a structure path');
  if (typeof par !== 'string' || !/^\w{1,64}$/.test(par)) throw new TypeError('par must be a property name');
  if (!(typeof value === 'boolean' || isFiniteNumber(value))) throw new TypeError('value must be a finite number or true/false');
  if (input.confirm) return blenderPicture.request({ v: 1, set: { path, par, value, ...expect } }).then((r) => ({ ...r, path, par, value }));
  return { status: blenderPicture.command({ v: 1, set: { path, par, value } }) ? 'sent' : 'not-connected', path, par, value };
}

module.exports = { blenderPicture, startBlenderPicture, stopBlenderPicture, appToTd, blenderSet, blenderPlug, blenderUnplug, blenderBranch, blenderUnbranch, blenderToTd, forwardBlenderToTd };
