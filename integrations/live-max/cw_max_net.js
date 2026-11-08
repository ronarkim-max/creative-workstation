'use strict';
// Creative Workstation <-> Max 9 / Max for Live: the network half (Node for Max, built in — no npm packages).
// One file for both: [node.script cw_max_net.js] = standalone Max patch (port 7424), [node.script cw_max_net.js 7423] = the
// Max for Live device in Ableton Live (port 7423). Its partner [js] is cw_max_patch.js (Max) or cw_live.js (Live).
// Same wire format as the TouchDesigner / Blender / Ableton bridges (desktop/connections.cjs makePictureServer):
// TCP client to 127.0.0.1:7424 · we send 'CWH1' hello(token) · 'CWS1' structure · 'CWV1' values · 'CWK1' ack,
// the app sends 'CWC1' commands. The patch half (cw_max_patch.js, a classic [js] object) reads and changes the patch;
// this half only moves bytes. Only 127.0.0.1. Reconnects every 2 s while the app is not running.
const max = require('max-api');
const net = require('node:net');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

// 포트: 짝 [js]가 'port 7423|7424'로 알려 준다(실앱 2026-11-07: Node for Max는 상자 인자를 process.argv[2]에 두지 않았음 — Live 장치가 Max 포트로 붙었음).
// 알림이 5초 안에 없으면 인자 중 7423/7424, 그것도 없으면 7424.
let PORT = process.argv.slice(2).map(Number).find((p) => p === 7423 || p === 7424) ?? 7424;
const RETRY_MS = 2000, LIMIT = 262144;
let sock = null, buf = Buffer.alloc(0), timer = null, stopped = false;

const frame = (magic, text) => { const body = Buffer.from(text, 'utf8'), head = Buffer.alloc(8); head.write(magic, 0, 'ascii'); head.writeUInt32BE(body.length, 4); return Buffer.concat([head, body]); };
function token() {
  try { const t = fs.readFileSync(path.join(os.homedir(), 'Documents', 'Creative-Workstation', 'link-token'), 'ascii').trim(); return t.length === 64 ? t : null; } catch { return null; }
}
function connect() {
  timer = null;
  if (stopped) return;
  const s = net.createConnection({ host: '127.0.0.1', port: PORT });
  s.setNoDelay(true);
  s.setKeepAlive(true, 1000); // real-app 2026-11-08: 앱이 꺼진 뒤 반쯤 열린 연결로 남아 다시 붙지 않았음 → 죽은 연결을 알아채고 다시 붙음
  s.on('connect', () => {
    sock = s; buf = Buffer.alloc(0);
    const t = token(); if (t) s.write(frame('CWH1', JSON.stringify({ v: 1, token: t, role: PORT === 7423 ? 'live' : 'max' }))); // role: 앱이 포트마다 맞는 프로그램만 받음
    max.post(`CW: Creative Workstation 앱에 연결됨(${PORT})`); max.outlet('connected', 1);
  });
  s.on('data', (chunk) => {
    buf = Buffer.concat([buf, chunk]);
    while (buf.length >= 8) {
      if (buf.toString('ascii', 0, 4) !== 'CWC1') { s.destroy(); return; }
      const n = buf.readUInt32BE(4); if (n > LIMIT) { s.destroy(); return; }
      if (buf.length < 8 + n) break;
      const body = buf.toString('utf8', 8, 8 + n); buf = buf.subarray(8 + n);
      try { JSON.parse(body); max.outlet('command', body); } catch { /* not JSON: ignore */ }
    }
  });
  s.on('error', () => {});
  s.on('close', () => { if (sock === s) { sock = null; max.outlet('connected', 0); } if (!timer && !stopped) timer = setTimeout(connect, RETRY_MS); });
}
const send = (magic, text, latestOnly) => { if (!sock || sock.destroyed || (latestOnly && sock.writableLength > 0)) return; sock.write(frame(magic, text)); };
max.addHandler('structure', (text) => send('CWS1', String(text)));
max.addHandler('ack', (text) => send('CWK1', String(text)));
max.addHandler('values', (text) => send('CWV1', String(text), true));
// 'close' = 그만 붙기(패치를 닫을 때 Max가 프로세스를 끄지만, 시험·다른 사용에서 깨끗이 멈추게)
let started = false
const begin = () => { if (!started) { started = true; connect(); } };
max.addHandler('port', (p) => { p = Number(p); if (p !== 7423 && p !== 7424) return; if (started && p !== PORT) { PORT = p; if (sock) sock.destroy(); } else { PORT = p; begin(); } });
max.addHandler('close', () => { stopped = true; if (timer) clearTimeout(timer); timer = null; if (sock) sock.destroy(); });
setTimeout(begin, 5000);
