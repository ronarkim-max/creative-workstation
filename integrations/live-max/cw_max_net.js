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
// MAX-REATTACH-01 (PC 2026-11-22 09:45: Max는 밤새 켜져 있었고 앱을 업데이트로 다시 켰더니 Max 다리가 다시 붙지 않음 — 45초·9분 넘게).
// 다시 붙기 고리는 이 Node 프로세스 안에만 있다: 프로세스가 한 번 멈추면(잡지 않은 오류·max-api 약속 거절 — 상자가 @restart 0이었음)
// Max 안의 아무것도 다시 켜지 않고, 앱의 '패치 다시 열기'는 이미 열린 패치라 Max가 다시 읽지 않는다. 그래서:
//  ① 이 파일은 무엇이 던지거나 거절돼도 멈추지 않고 다시 붙기를 이어 간다(아래 safe·process 처리·지킴이·붙기 시간 제한)
//  ② 짝 [js]가 '살아 있음'을 들을 수 있게 2초마다 'alive'를 보낸다 — [js]가 'port 7424 hb'로 그걸 알아듣는다고 밝힌 때만
//     (옛 [js]는 alive 함수가 없어 콘솔에 오류가 쌓이므로). [js]는 이것이 끊기면 이 상자를 다시 켠다(cw_max_patch.js).
const CONNECT_MS = Math.min(8000, Math.max(50, Number(process.env.CW_NET_CONNECT_MS) || 8000)); // 붙는 중으로 멈춰 있는 소켓을 버림
const ALIVE_MS = Math.min(2000, Math.max(20, Number(process.env.CW_NET_ALIVE_MS) || 2000));
let pending = null, hb = false, faults = 0, started = false;
// max-api의 post·outlet은 약속(Promise)을 돌려준다 — 거절을 잡지 않으면 Node가 프로세스를 끝냄(@restart 0이면 영영)
const safe = (f) => { try { const p = f(); if (p && typeof p.catch === 'function') p.catch(() => {}); } catch { /* Max 쪽이 잠깐 못 받음 — 다리는 계속 */ } };
const post = (t) => safe(() => max.post(t));
const out = (...a) => safe(() => max.outlet(...a));
const fault = (e) => {
  faults += 1;
  if (faults === 1 || faults % 50 === 0) post(`CW: 다리 안에서 오류(${faults}번째) — 멈추지 않고 계속 다시 붙어요: ${String(e && e.message || e).slice(0, 160)}`);
  ensureLoop();
};
// Node for Max에서는 이 파일이 프로세스의 주인 — 시험이 같은 프로세스에 불러올 때(CW_NET_IN_PROCESS=1)는 시험 오류를 삼키지 않게 걸지 않음
if (process.env.CW_NET_IN_PROCESS !== '1') { process.on('uncaughtException', fault); process.on('unhandledRejection', fault); }
/** 붙어 있지도, 붙는 중도, 다시 붙기를 기다리지도 않으면 다시 붙기를 건다(무엇이 고리를 끊었든) */
function ensureLoop() { if (started && !stopped && !sock && !pending && !timer) timer = setTimeout(connect, RETRY_MS); }

const frame = (magic, text) => { const body = Buffer.from(text, 'utf8'), head = Buffer.alloc(8); head.write(magic, 0, 'ascii'); head.writeUInt32BE(body.length, 4); return Buffer.concat([head, body]); };
function token() {
  try { const t = fs.readFileSync(path.join(os.homedir(), 'Documents', 'Creative-Workstation', 'link-token'), 'ascii').trim(); return t.length === 64 ? t : null; } catch { return null; }
}
function connect() {
  timer = null;
  if (stopped) return;
  let s;
  try { s = net.createConnection({ host: '127.0.0.1', port: PORT }); } catch (e) { fault(e); return; }
  pending = s;
  s.setNoDelay(true);
  s.setKeepAlive(true, 1000); // real-app 2026-11-08: 앱이 꺼진 뒤 반쯤 열린 연결로 남아 다시 붙지 않았음 → 죽은 연결을 알아채고 다시 붙음
  let acceptTimer = null;
  const connectTimer = setTimeout(() => { if (pending === s) s.destroy(); }, CONNECT_MS); // 'connect'도 'close'도 오지 않는 소켓에 묶이지 않음
  s.on('connect', () => {
    clearTimeout(connectTimer); if (pending === s) pending = null;
    sock = s; buf = Buffer.alloc(0); accepted = false;
    const t = token(); if (t) s.write(frame('CWH1', JSON.stringify({ v: 1, token: t, role: PORT === 7423 ? 'live' : 'max' }))); // role: 앱이 포트마다 맞는 프로그램만 받음
    acceptTimer = setTimeout(() => {
      acceptTimer = null;
      if (sock !== s || s.destroyed) return;
      accepted = true; refusedInRow = 0;
      post(`CW: Creative Workstation 앱에 연결됨(${PORT})`); out('connected', 1);
    }, ACCEPT_MS);
  });
  s.on('data', (chunk) => {
    buf = Buffer.concat([buf, chunk]);
    while (buf.length >= 8) {
      if (buf.toString('ascii', 0, 4) !== 'CWC1') { s.destroy(); return; }
      const n = buf.readUInt32BE(4); if (n > LIMIT) { s.destroy(); return; }
      if (buf.length < 8 + n) break;
      const body = buf.toString('utf8', 8, 8 + n); buf = buf.subarray(8 + n);
      let ok = false; try { JSON.parse(body); ok = true; } catch { /* not JSON: ignore */ }
      if (ok) out('command', body);
    }
  });
  s.on('error', () => {});
  s.on('close', () => {
    clearTimeout(connectTimer); if (pending === s) pending = null;
    if (acceptTimer) { clearTimeout(acceptTimer); acceptTimer = null; }
    let wait = RETRY_MS;
    if (sock === s) {
      sock = null;
      if (accepted) { accepted = false; out('connected', 0); post(`CW: 앱 연결 끊김(${PORT}) — 다시 붙는 중`); }
      else {
        refusedInRow += 1; refusedTotal += 1;
        if (refusedTotal === 1 || refusedTotal % 10 === 0) post(`CW: 앱이 이 연결을 받지 않음(${PORT}, ${refusedTotal}번째) — 같은 다리 패치·장치가 이미 붙어 있거나(창이 둘 이상?) 앱이 다른 프로그램을 기다림`);
        wait = Math.min(RETRY_MAX, RETRY_MS * 2 ** Math.min(refusedInRow - 1, 2));
      }
    }
    if (!timer && !stopped) timer = setTimeout(connect, wait);
  });
}
const send = (magic, text, latestOnly) => { if (!sock || sock.destroyed || (latestOnly && sock.writableLength > 0)) return; try { sock.write(frame(magic, text)); } catch (e) { fault(e); } };
max.addHandler('structure', (text) => send('CWS1', String(text)));
max.addHandler('ack', (text) => send('CWK1', String(text)));
max.addHandler('values', (text) => send('CWV1', String(text), true));
// 'close' = 그만 붙기(패치를 닫을 때 Max가 프로세스를 끄지만, 시험·다른 사용에서 깨끗이 멈추게)
const begin = () => { if (!started) { started = true; connect(); } };
// 'port 7424 hb' = 짝 [js]가 'alive'(살아 있음)를 알아들음(MAX-REATTACH-01) — 옛 [js]는 'port 7424'만 보냄
max.addHandler('port', (p, flag) => { p = Number(p); if (p !== 7423 && p !== 7424) return; if (flag === 'hb') hb = true; if (started && p !== PORT) { PORT = p; if (sock) sock.destroy(); if (pending) pending.destroy(); } else { PORT = p; begin(); } });
let watch = null;
max.addHandler('close', () => { stopped = true; if (timer) clearTimeout(timer); timer = null; if (watch) clearInterval(watch); if (sock) sock.destroy(); if (pending) pending.destroy(); });
setTimeout(begin, 5000);
// 지킴이: 다시 붙기 고리가 어떤 까닭으로 끊겨도 RETRY_MAX마다 되살림 + [js]에게 살아 있음(붙었든 안 붙었든 — 프로세스가 살아 있다는 뜻)
watch = setInterval(() => { ensureLoop(); if (hb && !stopped) out('alive', 1); }, Math.min(ALIVE_MS, RETRY_MAX));
watch.unref?.(); // Node for Max는 max-api 연결이 프로세스를 살려 둠 — 이 지킴이 때문에 프로세스가 남지는 않게
