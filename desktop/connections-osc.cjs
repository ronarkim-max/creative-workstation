'use strict';
// OSC / UDP sending, the live value links (TD · Max · Blender) and the Blender JSON request. Moved out of connections.cjs unchanged (STRUCT-WIRING-03); connections.cjs still exports everything.
const dgram = require('node:dgram');
const crypto = require('node:crypto');
const { LOOPBACK, isPlainObject, isFiniteNumber, exactKeys, unitValue } = require('./connections-shared.cjs');

const OSC_ADDRESS = '/cw/amount';
// Live motion stream (2026-11-03): the speed factor of the 3D shape that a captured motion is plugged into.
// 1 = the shape's own speed, 0 = stopped; bounded so a broken value can never flood a receiver.
const OSC_MOTION_ADDRESS = '/cw/motion';
const MOTION_MAX = 16;
// 3단계(2026-11-04): 우리 결과의 여러 신호를 TD로. 채널마다 주소·범위가 정해져 있고 그 밖은 거절한다.
const SIGNAL_CHANNELS = Object.freeze({
  motion: ['/cw/motion', MOTION_MAX],   // 3D 물체에 꽂은 움직임의 속도 배율
  wind: ['/cw/wind', 2],                // 바람 신호(MOCK 센서) 0..2, 1 = 보통 바람
  particles: ['/cw/particles', MOTION_MAX], // 입자에 꽂은 움직임의 빠르기 배율
  fm: ['/cw/fm', MOTION_MAX],           // 소리 FM 세기에 꽂은 움직임의 배율
  hesitate: ['/cw/hesitate', 1],        // 멈칫(바람이 잠깐 거의 멈춘 동안 1, 아니면 0)
  sound: ['/cw/sound', 20],             // 실제 소리 엔진이 쓰는 변조 지수(결과에 이어진 첫 FM 소리), 0..20
  swarm: ['/cw/swarm', 1],              // FOUR-01: 결과에 이어진 첫 실제 입자 시뮬레이션의 정렬도 0..1
  surface: ['/cw/surface', 4],          // FOUR-01: 결과에 이어진 첫 3D 형태의 표면 출렁임 0..4
});
const OSC_PORTS = Object.freeze({ max: 7400, touchdesigner: 7401 });
// AI-XBUILD-01: 앱 신호를 Max로도(AI가 Max MCP로 지은 [udpreceive 7405] → [route /cw/<신호>]가 받음) — 7400(/cw/amount 받는 기존 패치)과 겹치지 않게 따로
const MAX_SIGNAL_PORT = 7405;
// Live two-way link with TouchDesigner (2026-11-03): a value the user turns in our app (node-mapper
// Amount) streams out to TD's 'amount' display; a value the user turns in TD (a separate 'from_td'
// control, not an echo of what we sent) streams back in and drives our own Mapper Amount / MOCK visual.
// We listen on our OWN port so this never collides with the outgoing port TD listens on (7401).
const TD_LINK_PORT = 7411;
const TD_LINK_ADDRESS = '/cw/amount';
const TD_LINK_MAX_BYTES = 256;
const OSC_TIMEOUT_MS = 2000;
const BLENDER = Object.freeze({ port: 7402, timeoutMs: 1500, maxBytes: 8192, object: 'CW_Probe' });
// Live two-way link with Blender (2026-11-03): same idea as the TD link above, but the wire format is
// the bridge's own JSON (not OSC) since Blender already speaks JSON for cw:blender. The bridge pushes
// {value} here whenever CW_Probe's amount changes for any reason it did not itself just apply (a manual
// edit in Blender's own UI), so it never echoes back a value we just sent it.
const BLENDER_LINK_PORT = 7412;
const BLENDER_LINK_MAX_BYTES = 256;

// ---- UDP: one short-lived socket per call, closed on every path ----
function udpExchange(timeoutMs, timeoutMessage, run) {
  return new Promise((resolve, reject) => {
    const socket = dgram.createSocket('udp4');
    let settled = false;
    const finish = (err, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try { socket.close(); } catch { /* already closed */ }
      if (err) reject(err); else resolve(value);
    };
    const timer = setTimeout(() => finish(new Error(timeoutMessage)), timeoutMs);
    socket.on('error', finish);
    try { run(socket, finish); } catch (err) { finish(err); }
  });
}

function oscString(text) {
  const bytes = Buffer.from(`${text}\0`, 'ascii');
  return Buffer.concat([bytes, Buffer.alloc((4 - (bytes.length % 4)) % 4)]);
}

function encodeOsc(address, value) {
  const signal = Object.values(SIGNAL_CHANNELS).find(([a]) => a === address);
  if (signal) {
    if (!isFiniteNumber(value) || value < 0 || value > signal[1]) throw new RangeError(`OSC ${address} value must be a finite number in [0, ${signal[1]}]`);
  } else if (address === OSC_ADDRESS) {
    unitValue(value, 'OSC value');
  } else {
    throw new TypeError(`Only the OSC addresses ${OSC_ADDRESS} and ${OSC_MOTION_ADDRESS} are allowed`);
  }
  const arg = Buffer.alloc(4);
  arg.writeFloatBE(value, 0);
  return Buffer.concat([oscString(address), oscString(',f'), arg]);
}

async function sendOsc(input) {
  exactKeys(input, ['target', 'value'], 'OSC request');
  const { target, value } = input;
  if (typeof target !== 'string' || !Object.hasOwn(OSC_PORTS, target)) {
    throw new TypeError('target must be "max" or "touchdesigner"');
  }
  const packet = encodeOsc(OSC_ADDRESS, value);
  return udpExchange(OSC_TIMEOUT_MS, `OSC send to ${target} timed out`, (socket, finish) => {
    // The callback only means the OS accepted the datagram, not that anyone is listening.
    socket.send(packet, OSC_PORTS[target], LOOPBACK, (err) => finish(err, { status: 'sent-unconfirmed', target, value }));
  });
}

// Live motion stream: called many times per second, so one reusable loopback socket instead of one per call.
// Still fire-and-forget UDP: 'streamed-unconfirmed' never means TouchDesigner received it.
let motionSocket = null;
function getMotionSocket() {
  if (motionSocket) return motionSocket;
  const socket = dgram.createSocket('udp4');
  socket.on('error', () => { try { socket.close(); } catch { /* already closed */ } if (motionSocket === socket) motionSocket = null; });
  socket.unref();
  motionSocket = socket;
  return socket;
}

async function streamMotion(input) {
  exactKeys(input, ['target', 'value'], 'Motion stream request');
  const { target, value } = input;
  if (target !== 'touchdesigner') throw new TypeError('motion stream target must be "touchdesigner"');
  const packet = encodeOsc(OSC_MOTION_ADDRESS, value);
  const socket = getMotionSocket();
  return new Promise((resolve, reject) => {
    socket.send(packet, OSC_PORTS[target], LOOPBACK, (err) => (err ? reject(err) : resolve({ status: 'streamed-unconfirmed', target, value })));
  });
}

/** 여러 신호를 한 번에: {target:'touchdesigner', values:{채널: 값}} — 채널마다 자기 주소로 한 통씩(보내고 끝, 받았는지는 모름). */
async function streamSignals(input) {
  exactKeys(input, ['target', 'values'], 'Signal stream request');
  const { target, values } = input;
  if (target !== 'touchdesigner' && target !== 'max') throw new TypeError('signal stream target must be "touchdesigner" or "max"');
  if (!isPlainObject(values)) throw new TypeError('values must be an object');
  const names = Object.keys(values);
  if (names.length === 0 || names.length > Object.keys(SIGNAL_CHANNELS).length) throw new RangeError(`values must name 1..${Object.keys(SIGNAL_CHANNELS).length} channels`);
  const packets = names.map((name) => {
    if (!Object.hasOwn(SIGNAL_CHANNELS, name)) throw new TypeError(`unknown signal channel "${String(name).slice(0, 32)}"`);
    return encodeOsc(SIGNAL_CHANNELS[name][0], values[name]);
  });
  const socket = getMotionSocket();
  await Promise.all(packets.map((packet) => new Promise((resolve, reject) => {
    socket.send(packet, target === 'max' ? MAX_SIGNAL_PORT : OSC_PORTS[target], LOOPBACK, (err) => (err ? reject(err) : resolve()));
  })));
  return { status: 'streamed-unconfirmed', target, count: packets.length };
}

function closeMotionStream() {
  if (!motionSocket) return;
  try { motionSocket.close(); } catch { /* already closed */ }
  motionSocket = null;
}

async function blenderRequest(input) {
  const action = isPlainObject(input) ? input.action : undefined;
  if (action !== 'inspect' && action !== 'set') throw new TypeError('action must be "inspect" or "set"');
  exactKeys(input, action === 'set' ? ['action', 'value'] : ['action'], 'Blender request');
  const requestId = crypto.randomUUID();
  const message = action === 'set' ? { requestId, action, value: unitValue(input.value, 'value') } : { requestId, action };
  const packet = Buffer.from(JSON.stringify(message), 'utf8');
  return udpExchange(BLENDER.timeoutMs, 'Blender bridge did not reply within 1500 ms', (socket, finish) => {
    socket.on('message', (buf, from) => {
      // Ignore anything that is not our bridge answering this exact request.
      if (from.address !== LOOPBACK || from.port !== BLENDER.port || buf.length > BLENDER.maxBytes) return;
      let reply;
      try { reply = JSON.parse(buf.toString('utf8')); } catch { return; }
      if (!isPlainObject(reply) || reply.requestId !== requestId) return;
      try {
        if (reply.ok !== true) {
          const reason = typeof reply.error === 'string' ? reply.error.slice(0, 200) : 'unknown error';
          throw new Error(`Blender bridge refused: ${reason}`);
        }
        exactKeys(reply, ['requestId', 'ok', 'object', 'value'], 'Blender reply');
        if (reply.object !== BLENDER.object) throw new Error('Blender reply names an unexpected object');
        unitValue(reply.value, 'Blender reply value');
        if (action === 'set' && reply.value !== message.value) throw new Error('Blender reported a different value than requested');
        finish(null, { status: 'confirmed', object: reply.object, value: reply.value });
      } catch (err) {
        finish(err);
      }
    });
    socket.bind(0, LOOPBACK, () => {
      try { socket.send(packet, BLENDER.port, LOOPBACK, (err) => { if (err) finish(err); }); } catch (err) { finish(err); }
    });
  });
}

// ---- TD / Max -> us: long-lived listening sockets, opened/closed by explicit start/stop (never implicit) ----
function decodeOscFloat(buf, expectedAddress) {
  // Minimal, address-pinned OSC decode: exactly one float arg at the expected address, nothing else accepted.
  const readPadded = (offset) => {
    let end = buf.indexOf(0, offset);
    if (end < 0) return null;
    const str = buf.toString('ascii', offset, end);
    const next = offset + Math.ceil((end - offset + 1) / 4) * 4;
    return next <= buf.length ? { str, next } : null;
  };
  const a = readPadded(0);
  if (!a || a.str !== expectedAddress) return null;
  const t = readPadded(a.next);
  if (!t || t.str !== ',f') return null;
  if (t.next + 4 !== buf.length) return null;
  const value = shortestFloat32(buf.readFloatBE(t.next));
  return isFiniteNumber(value) && value >= 0 && value <= 1 ? value : null;
}
/**
 * OSC-F32-NOISE (real-app 2026-11-07: TD's 0.73 arrived as 0.7300000190734863 and was stored and shown like that).
 * An OSC ",f" value is a 32-bit float; give back the shortest decimal that is the SAME 32-bit float (0.73), so
 * nothing is lost or invented — only the float64 widening noise is dropped.
 */
function shortestFloat32(v) {
  if (!Number.isFinite(v)) return v;
  for (let p = 1; p <= 9; p++) { const n = Number(v.toPrecision(p)); if (Math.fround(n) === v) return n; }
  return v;
}

/**
 * One OSC "value comes back to us" listener on our own loopback port. onValue(number) fires for every
 * valid, in-range packet; anything else (wrong address/sender/size/NaN/out-of-range) is silently
 * dropped, matching the Blender/Max adapters' "ignore anything not exactly ours" rule.
 */
function makeOscLink(port, label) {
  let socket = null;
  const start = (onValue) => {
    if (socket) return Promise.resolve({ status: 'already-listening', port });
    const s = dgram.createSocket('udp4');
    s.on('message', (buf, from) => {
      if (from.address !== LOOPBACK || buf.length > TD_LINK_MAX_BYTES) return;
      const value = decodeOscFloat(buf, TD_LINK_ADDRESS);
      if (value !== null) onValue(value);
    });
    // A runtime error after a successful bind (rare) just ends the stream quietly; the renderer finds out
    // the next time it tries to use the link, same passive handling as the outgoing motion socket.
    s.on('error', () => { try { s.close(); } catch { /* already closed */ } if (socket === s) socket = null; });
    // Wait for the actual OS-level bind before reporting 'listening': a packet sent before bind completes
    // is silently lost (nothing is listening on the port yet), not queued.
    return new Promise((resolve, reject) => {
      s.once('error', (err) => reject(new Error(`${label} 받기(포트 ${port})를 열 수 없습니다: ${err.message}`)));
      s.bind(port, LOOPBACK, () => { socket = s; resolve({ status: 'listening', port }); });
    });
  };
  const stop = () => {
    if (!socket) return { status: 'not-listening' };
    try { socket.close(); } catch { /* already closed */ }
    socket = null;
    return { status: 'stopped' };
  };
  return { start, stop };
}

const tdLink = makeOscLink(TD_LINK_PORT, 'TouchDesigner');
// Max -> us (2026-11-04): same shape; Max sends from a separate 'from_max' number box so what we send
// it (shown in its receive box) is never sent back.
const MAX_LINK_PORT = 7413;
const maxLink = makeOscLink(MAX_LINK_PORT, 'Max');
const startTdLink = tdLink.start, stopTdLink = tdLink.stop;
const startMaxLink = maxLink.start, stopMaxLink = maxLink.stop;

// ---- Blender -> us: same long-lived-socket shape as the TD link, JSON instead of OSC ----
let blenderLinkSocket = null;

function decodeJsonUnitValue(buf) {
  // Minimal, shape-pinned JSON decode: exactly one field, "value", a finite number in [0, 1].
  let msg;
  try { msg = JSON.parse(buf.toString('utf8')); } catch { return null; }
  if (!isPlainObject(msg) || Object.keys(msg).length !== 1 || !Object.hasOwn(msg, 'value')) return null;
  const { value } = msg;
  return isFiniteNumber(value) && value >= 0 && value <= 1 ? value : null;
}

/** Same contract as startTdLink, for the Blender bridge's own push port. */
function startBlenderLink(onValue) {
  if (blenderLinkSocket) return Promise.resolve({ status: 'already-listening', port: BLENDER_LINK_PORT });
  const socket = dgram.createSocket('udp4');
  socket.on('message', (buf, from) => {
    if (from.address !== LOOPBACK || buf.length > BLENDER_LINK_MAX_BYTES) return;
    const value = decodeJsonUnitValue(buf);
    if (value !== null) onValue(value);
  });
  socket.on('error', () => { try { socket.close(); } catch { /* already closed */ } if (blenderLinkSocket === socket) blenderLinkSocket = null; });
  return new Promise((resolve, reject) => {
    socket.once('error', (err) => reject(new Error(`Blender 받기(포트 ${BLENDER_LINK_PORT})를 열 수 없습니다: ${err.message}`)));
    socket.bind(BLENDER_LINK_PORT, LOOPBACK, () => { blenderLinkSocket = socket; resolve({ status: 'listening', port: BLENDER_LINK_PORT }); });
  });
}

function stopBlenderLink() {
  if (!blenderLinkSocket) return { status: 'not-listening' };
  try { blenderLinkSocket.close(); } catch { /* already closed */ }
  blenderLinkSocket = null;
  return { status: 'stopped' };
}

module.exports = { encodeOsc, sendOsc, streamMotion, streamSignals, closeMotionStream, blenderRequest, decodeOscFloat, startTdLink, stopTdLink, startMaxLink, stopMaxLink, decodeJsonUnitValue, startBlenderLink, stopBlenderLink };
