'use strict';
/**
 * TD-BACK-01(ART-TIDEWELL-01 고리 4가 찾은 구조적 한계): TouchDesigner가 **계산한** 값을 이름 붙여 앱으로 돌려받는 길.
 *
 * 전에 있던 TD → 앱 값 길은 둘뿐이었다: (1) 7411 `/cw/amount` 0..1 한 값 → Mapper Amount, (2) 그림 다리(7421)의 watch —
 * 앱이 고른 CHOP 채널(최대 8개, **out_picture 위쪽 구조 안**의 것만). 그래서 최종 그림에서 계산한 밝기·움직임처럼 out_picture **아래쪽**에서
 * 재는 값, 이름 붙은 여러 값은 앱으로 올 수 없었다.
 *
 * 이 길: TD가 OSC 한 수 `/cw/td/<이름>`(,f)을 127.0.0.1:7414로 보내면 받아서 이름 → 값 묶음으로 화면에 넘긴다(최대 30번/초로 모아서).
 * 화면은 그 값을 기존 TD 받기 노드(MESH-01, external {program:'td', path:'/cw/td', chan:<이름>})로 읽는다 — 새 엔진·새 패널 없음.
 * 받기는 화면이 켤 때만 연다(소켓을 몰래 열지 않음). 같은 PC(127.0.0.1)에서 온 것만, 이름 규칙·크기·유한한 수가 아니면 버린다.
 */
const dgram = require('node:dgram');

const TD_BACK_PORT = 7414;
const TD_BACK_PREFIX = '/cw/td/';
const NAME = /^[a-z][a-z0-9_]{0,31}$/;
const MAX_NAMES = 32;
const MAX_BYTES = 128;
const MAX_ABS = 1e6;
const FLUSH_MS = 33;

/** OSC 한 수 읽기: 주소 `/cw/td/<이름>` · 형식 `,f` · float32 하나 · 그 밖은 null(지어내지 않음) */
function decodeTdBack(buf) {
  if (!Buffer.isBuffer(buf) || buf.length > MAX_BYTES || buf.length < 12) return null;
  const str = (at) => {
    const end = buf.indexOf(0, at);
    if (end < 0) return null;
    const next = at + Math.ceil((end - at + 1) / 4) * 4;
    return next <= buf.length ? { s: buf.toString('ascii', at, end), next } : null;
  };
  const a = str(0);
  if (!a || !a.s.startsWith(TD_BACK_PREFIX)) return null;
  const name = a.s.slice(TD_BACK_PREFIX.length);
  if (!NAME.test(name)) return null;
  const t = str(a.next);
  if (!t || t.s !== ',f' || t.next + 4 !== buf.length) return null;
  const raw = buf.readFloatBE(t.next);
  if (!Number.isFinite(raw) || Math.abs(raw) > MAX_ABS) return null;
  // float32 → 같은 float32인 가장 짧은 십진수(0.73이 0.7300000190734863으로 보이지 않게 — connections-osc.cjs shortestFloat32와 같은 규칙)
  let value = raw;
  for (let p = 1; p <= 9; p++) { const n = Number(raw.toPrecision(p)); if (Math.fround(n) === raw) { value = n; break; } }
  return { name, value };
}

/**
 * 받기 하나: start(onBatch) → 소켓을 열고, 받은 값을 FLUSH_MS마다 {이름: 값} 하나로 넘김(같은 이름은 마지막 값). stop() → 닫음.
 * 이름은 MAX_NAMES개까지(넘는 새 이름은 버리고 셈 — status().dropped).
 */
function createTdBack({ port = TD_BACK_PORT, host = '127.0.0.1', flushMs = FLUSH_MS } = {}) {
  let socket = null, bound = port, timer = null, pending = {}, names = new Set(), received = 0, dropped = 0;
  const flush = (onBatch) => {
    timer = null;
    const batch = pending; pending = {};
    if (Object.keys(batch).length) onBatch(batch);
  };
  function start(onBatch) {
    if (socket) return Promise.resolve({ status: 'already-listening', port: bound });
    const s = dgram.createSocket('udp4');
    s.on('message', (buf, from) => {
      if (from.address !== host) { dropped++; return; }
      const v = decodeTdBack(buf);
      if (!v) { dropped++; return; }
      if (!names.has(v.name)) { if (names.size >= MAX_NAMES) { dropped++; return; } names.add(v.name); }
      received++;
      pending[v.name] = v.value;
      if (!timer) timer = setTimeout(() => flush(onBatch), flushMs);
    });
    s.on('error', () => { try { s.close(); } catch { /* 이미 닫힘 */ } if (socket === s) socket = null; });
    return new Promise((resolve, reject) => {
      s.once('error', (err) => reject(new Error(`TouchDesigner 되돌림 값 받기(포트 ${port})를 열 수 없어요: ${err.message}`)));
      s.bind(port, host, () => { socket = s; bound = s.address().port; resolve({ status: 'listening', port: bound }); });
    });
  }
  function stop() {
    if (timer) { clearTimeout(timer); timer = null; }
    pending = {};
    if (!socket) return { status: 'not-listening' };
    try { socket.close(); } catch { /* 이미 닫힘 */ }
    socket = null;
    return { status: 'stopped', received, dropped };
  }
  const status = () => ({ listening: !!socket, port: bound, names: [...names], received, dropped });
  return { start, stop, status };
}

/**
 * main.cjs 배선(main.cjs를 작게 두려고 따로 — pd-main.cjs와 같은 꼴): 화면이 'cw:td-back-listen' {on} 으로 켜고 끔,
 * 받은 묶음은 channels.push로 화면에. 앱이 닫힐 때는 소켓도 같이 닫힌다(프로세스 끝).
 */
function setupTdBack({ ipcMain, window, assertTrustedFrame, channels, port }) {
  const back = createTdBack(port ? { port } : {});
  const send = (batch) => { const w = window(); if (w && !w.isDestroyed()) w.webContents.send(channels.push, batch); };
  ipcMain.handle(channels.listen, (event, payload) => {
    assertTrustedFrame(event);
    if (!payload || typeof payload !== 'object' || Array.isArray(payload) || Object.keys(payload).join() !== 'on' || typeof payload.on !== 'boolean') throw new TypeError('td back listen: { on: true | false }');
    return payload.on ? back.start(send).then((r) => ({ ...r, ...back.status() })) : { ...back.stop(), ...back.status() };
  });
  return back;
}

module.exports = { TD_BACK_PORT, TD_BACK_PREFIX, decodeTdBack, createTdBack, setupTdBack };
