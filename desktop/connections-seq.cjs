'use strict';
// SEQ-OUT-01(사용자 11-19 22:16 "우리가 만든 시퀀서가 … 블렌더·퓨어 데이터·맥스·터치 디자이너 … 다 연결이 되게"): 시퀀서 출력을 바깥 앱으로.
// 화면이 만든 메시지를 여기서 다시 검사한다(화면을 믿지 않음): 주소는 /cw/seq/<이름>만, 숫자 1..4개(유한 · |x| ≤ 1e6), 한 번에 64통까지.
// TouchDesigner = OSC 7401(기존 OSC 입력 포트) · Max = OSC 7405(AI-XBUILD-01이 쓰는 신호 포트 — [udpreceive 7405] → [route /cw/seq/<이름>]).
// Pure Data = FUDI(encodeFudi) — 보낼 곳(포트·TCP/UDP)은 Pd 결합(PD-01, 포크 S)이 정함: 지금은 target 'pd'를 거절하고 그 이유를 말함(지어내지 않음).
// 보내고 끝(UDP): 'streamed-unconfirmed'는 받았다는 뜻이 아님.
const dgram = require('node:dgram');
const { LOOPBACK, isPlainObject, exactKeys } = require('./connections-shared.cjs');

const SEQ_PORTS = Object.freeze({ touchdesigner: 7401, max: 7405 });
// WORLD-TIME-01: 월드 타임라인(/cw/world/seconds·beat·bpm·playing)도 같은 길 — TD /cw_probe의 world_* CHOP · Max [udpreceive 7405] → [route /cw/world/…]
// BAND-LINK-01: 앱 소리의 크기·대역(/cw/band/level·low·mid·high, 0..1)도 같은 길
const SEQ_ADDRESS = /^\/cw\/(seq\/[a-z0-9_]{1,32}|world\/(seconds|beat|bpm|playing)|band\/(level|low|mid|high))$/;
const SEQ_MAX_MESSAGES = 64;

function checkMessage(m, i) {
  if (!isPlainObject(m)) throw new TypeError(`messages[${i}] must be an object`);
  exactKeys(m, ['address', 'args'], `messages[${i}]`);
  if (typeof m.address !== 'string' || !SEQ_ADDRESS.test(m.address)) throw new TypeError(`messages[${i}].address must be /cw/seq/<name>, /cw/world/<seconds|beat|bpm|playing> or /cw/band/<level|low|mid|high>`);
  if (!Array.isArray(m.args) || m.args.length < 1 || m.args.length > 4 || !m.args.every((a) => typeof a === 'number' && Number.isFinite(a) && Math.abs(a) <= 1e6)) throw new RangeError(`messages[${i}].args: 1..4 finite numbers`);
}
function oscString(text) {
  const bytes = Buffer.from(`${text}\0`, 'ascii');
  return Buffer.concat([bytes, Buffer.alloc((4 - (bytes.length % 4)) % 4)]);
}
/** OSC 1.0 메시지: 주소 · ',f…' · float32 big-endian */
function encodeSeqOsc(address, args) {
  checkMessage({ address, args }, 0);
  const body = Buffer.alloc(4 * args.length);
  args.forEach((a, k) => body.writeFloatBE(a, 4 * k));
  return Buffer.concat([oscString(address), oscString(`,${'f'.repeat(args.length)}`), body]);
}
/** Pd FUDI 한 줄(앞 / 빼고, 세미콜론·줄바꿈) — app/src/loop/seq-out.ts fudiMessage와 같은 글 */
function encodeFudi(address, args) {
  checkMessage({ address, args }, 0);
  return `${address.slice(1)} ${args.map((x) => String(Math.round(x * 1e6) / 1e6)).join(' ')};\n`;
}

let socket = null;
function seqSocket() {
  if (socket) return socket;
  const s = dgram.createSocket('udp4');
  s.on('error', () => { try { s.close(); } catch { /* closed */ } if (socket === s) socket = null; });
  s.unref();
  socket = s;
  return s;
}

async function streamSeq(input) {
  if (!isPlainObject(input)) throw new TypeError('seq stream request must be an object');
  exactKeys(input, ['target', 'messages'], 'seq stream request');
  const { target, messages } = input;
  if (target === 'pd') return { status: 'no-adapter', target, count: 0, note: 'Pure Data 결합(PD-01)이 아직 붙지 않았어요 — FUDI 형식은 준비됨' };
  if (typeof target !== 'string' || !Object.hasOwn(SEQ_PORTS, target)) throw new TypeError('target must be "touchdesigner", "max" or "pd"');
  if (!Array.isArray(messages) || messages.length < 1 || messages.length > SEQ_MAX_MESSAGES) throw new RangeError(`messages: 1..${SEQ_MAX_MESSAGES}`);
  messages.forEach(checkMessage);
  const packets = messages.map((m) => encodeSeqOsc(m.address, m.args));
  const s = seqSocket();
  await Promise.all(packets.map((p) => new Promise((resolve, reject) => { s.send(p, SEQ_PORTS[target], LOOPBACK, (err) => (err ? reject(err) : resolve())); })));
  return { status: 'streamed-unconfirmed', target, count: packets.length };
}
function closeSeqStream() { if (!socket) return; try { socket.close(); } catch { /* closed */ } socket = null; }

module.exports = { streamSeq, encodeSeqOsc, encodeFudi, closeSeqStream, SEQ_PORTS };
