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
const crypto = require('node:crypto');

// 포트: 짝 [js]가 'port 7423|7424'로 알려 준다(실앱 2026-11-07: Node for Max는 상자 인자를 process.argv[2]에 두지 않았음 — Live 장치가 Max 포트로 붙었음).
// 알림이 5초 안에 없으면 인자 중 7423/7424, 그것도 없으면 7424.
let PORT = process.argv.slice(2).map(Number).find((p) => p === 7423 || p === 7424) ?? 7424;
const LIMIT = 262144;
// MAX-RECONNECT-STORM (real-app 2026-11-08: "연결됨(7424)" dozens of times in the Max console): the app keeps the bridge that is
// already sending and closes a second one at once ('busy' — e.g. two bridge patch windows, or an old Node for Max process),
// or one with the wrong token/role. We used to print "연결됨" on every TCP connect, before the app had accepted anything, and
// retry every 2 s forever → one "연결됨" every 2 s per extra bridge, and the [js] re-sent its whole structure each time.
// Now "connected" (console + [js]) only after the app has kept the connection ACCEPT_MS; a connection closed before that is
// counted as refused, said once (then every 10th), and the retry waits longer (2 s, 4 s, 8 s — capped) until one is accepted.
const RETRY_MS = Math.min(2000, Math.max(20, Number(process.env.CW_NET_RETRY_MS) || 2000)); // env only for the loopback test
const ACCEPT_MS = Math.min(1000, Math.max(10, Number(process.env.CW_NET_ACCEPT_MS) || 1000));
const RETRY_MAX = RETRY_MS * 4;
let sock = null, buf = Buffer.alloc(0), timer = null, stopped = false, accepted = false, refusedInRow = 0, refusedTotal = 0;

// SCRIPT-CONSOLE-01 stage 1 (2026-11-09): every line this bridge says (and errors the [js] half reports with 'log') also goes to a
// small log the app reads — {"v":1,"log":{"since":n}} answered here (CWK1 data), never forwarded to the [js].
const LOG = [], LOG_LINES = 300, LOG_TEXT = 400;
let logSeq = 0;
function note(level, text) {
  text = String(text).replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').slice(0, LOG_TEXT);
  logSeq += 1; LOG.push({ seq: logSeq, t: Math.round(Date.now()) / 1000, level, text }); if (LOG.length > LOG_LINES) LOG.splice(0, LOG.length - LOG_LINES);
}
function logSince(seq) {
  seq = Number.isInteger(seq) && seq >= 0 ? seq : 0;
  const first = LOG.length ? LOG[0].seq : logSeq + 1;
  return { lines: LOG.filter((l) => l.seq > seq).slice(-200), next: logSeq, dropped: seq < first ? Math.max(0, first - seq - 1) : 0 };
}
const post = (text, level = 'info') => { note(level, text); try { max.post(text); } catch { /* no console: the log still has it */ } };
// SCRIPT-CONSOLE-01 stage 2: a script signed with this session's link token (HMAC, same rule as integrations/cw_console.py) is
// handed to the [js] half (cw_max_patch.js 'cwrun'), which runs it in Max. Unsigned, replayed or Live (7423) requests are refused here.
const seenRuns = [];
function consoleCheck(req) {
  const keys = req && typeof req === 'object' && !Array.isArray(req) ? Object.keys(req).sort().join() : '';
  if (keys !== 'by,code,id,limit,mac') return 'console request has the wrong shape';
  const { id, code, by, limit, mac } = req;
  if (typeof id !== 'string' || !/^c[0-9a-f]{8,32}$/.test(id) || typeof code !== 'string' || code.length < 1 || code.length > 100000
    || (by !== 'person' && by !== 'ai') || !Number.isInteger(limit) || limit < 1 || limit > 600 || typeof mac !== 'string' || !/^[0-9a-f]{64}$/.test(mac)) return 'console request has the wrong shape';
  if (PORT === 7423) return 'the script console is not in the Live device yet - use the Max bridge patch (7424)';
  const t = token();
  if (!t) return 'no link token in this program - the console stays closed (start the app first)';
  const want = crypto.createHmac('sha256', t).update(['cw-console-v1', id, by, String(limit), code].join('\n'), 'utf8').digest();
  const got = Buffer.from(mac, 'hex');
  if (got.length !== want.length || !crypto.timingSafeEqual(got, want)) { note('warn', `console: refused a request that was not signed with this app's link token (${id})`); return 'console request is not signed by this app - not run'; }
  if (seenRuns.includes(id)) return 'this console request was already run - not run again';
  seenRuns.push(id); if (seenRuns.length > 256) seenRuns.shift();
  return null;
}
const answer = (ack, ok, detail, data) => send('CWK1', JSON.stringify({ v: 1, ack, status: ok ? 'applied' : 'rejected', detail: String(detail).slice(0, 380), ...(data ? { data } : {}) }));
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
  let acceptTimer = null;
  s.on('connect', () => {
    sock = s; buf = Buffer.alloc(0); accepted = false;
    const t = token(); if (t) s.write(frame('CWH1', JSON.stringify({ v: 1, token: t, role: PORT === 7423 ? 'live' : 'max' }))); // role: 앱이 포트마다 맞는 프로그램만 받음
    acceptTimer = setTimeout(() => {
      acceptTimer = null;
      if (sock !== s || s.destroyed) return;
      accepted = true; refusedInRow = 0;
      post(`CW: Creative Workstation 앱에 연결됨(${PORT})`); max.outlet('connected', 1);
    }, ACCEPT_MS);
  });
  s.on('data', (chunk) => {
    buf = Buffer.concat([buf, chunk]);
    while (buf.length >= 8) {
      if (buf.toString('ascii', 0, 4) !== 'CWC1') { s.destroy(); return; }
      const n = buf.readUInt32BE(4); if (n > LIMIT) { s.destroy(); return; }
      if (buf.length < 8 + n) break;
      const body = buf.toString('utf8', 8, 8 + n); buf = buf.subarray(8 + n);
      let cmd; try { cmd = JSON.parse(body); } catch { continue; /* not JSON: ignore */ }
      const ack = cmd && typeof cmd.ack === 'string' && /^[\w-]{1,64}$/.test(cmd.ack) ? cmd.ack : null;
      if (cmd && cmd.v === 1 && cmd.log && typeof cmd.log === 'object') {
        if (ack) answer(ack, true, '', { ...logSince(cmd.log.since), facts: { port: PORT, accepted, refusedTotal, console: PORT === 7424 ? 'on' : 'off (Live)' } });
        continue;
      }
      if (cmd && cmd.v === 1 && Object.prototype.hasOwnProperty.call(cmd, 'console')) {
        const why = consoleCheck(cmd.console);
        if (why) { if (ack) answer(ack, false, why); continue; }
        max.outlet('cwrun', JSON.stringify({ ack, id: cmd.console.id, by: cmd.console.by, code: cmd.console.code }));
        continue;
      }
      max.outlet('command', body);
    }
  });
  s.on('error', () => {});
  s.on('close', () => {
    if (acceptTimer) { clearTimeout(acceptTimer); acceptTimer = null; }
    let wait = RETRY_MS;
    if (sock === s) {
      sock = null;
      if (accepted) { accepted = false; max.outlet('connected', 0); post(`CW: 앱 연결 끊김(${PORT}) — 다시 붙는 중`, 'warn'); }
      else {
        refusedInRow += 1; refusedTotal += 1;
        if (refusedTotal === 1 || refusedTotal % 10 === 0) post(`CW: 앱이 이 연결을 받지 않음(${PORT}, ${refusedTotal}번째) — 같은 다리 패치·장치가 이미 붙어 있거나(창이 둘 이상?) 앱이 다른 프로그램을 기다림`, 'warn');
        wait = Math.min(RETRY_MAX, RETRY_MS * 2 ** Math.min(refusedInRow - 1, 2));
      }
    }
    if (!timer && !stopped) timer = setTimeout(connect, wait);
  });
}
const send = (magic, text, latestOnly) => { if (!sock || sock.destroyed || (latestOnly && sock.writableLength > 0)) return; sock.write(frame(magic, text)); };
max.addHandler('structure', (text) => send('CWS1', String(text)));
max.addHandler('ack', (text) => send('CWK1', String(text)));
// the [js] half reports its own errors here ('log' warn|error|info text) so they reach the app log too
max.addHandler('log', (level, ...rest) => { const l = ['info', 'warn', 'error'].includes(String(level)) ? String(level) : 'info'; note(l, (l === String(level) ? rest : [level, ...rest]).join(' ')); });
max.addHandler('values', (text) => send('CWV1', String(text), true));
// 'close' = 그만 붙기(패치를 닫을 때 Max가 프로세스를 끄지만, 시험·다른 사용에서 깨끗이 멈추게)
let started = false
const begin = () => { if (!started) { started = true; connect(); } };
max.addHandler('port', (p) => { p = Number(p); if (p !== 7423 && p !== 7424) return; if (started && p !== PORT) { PORT = p; if (sock) sock.destroy(); } else { PORT = p; begin(); } });
max.addHandler('close', () => { stopped = true; if (timer) clearTimeout(timer); timer = null; if (sock) sock.destroy(); });
setTimeout(begin, 5000);
