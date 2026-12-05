'use strict';
/**
 * CW-BUS-01 (사용자 2026-12-05 23:58 "터치 디자이너랑 블렌더랑 PD가 다 서로서로 영향을 주고 받을 수가 있어야지 … 왜 TD나 PD의 값으로 블렌더 물체를
 * 움직이는 방향은 없는 거야"): 모든 프로그램이 이름 붙은 값을 서로 주고받는 버스. 앱이 가운데서 모아 **보낸 곳을 뺀 모두**에게 나눠 준다.
 *
 *   보내기(한 이름 = 0..32자 소문자·숫자·_)                    받기
 *   TouchDesigner: OSC /cw/bus/<이름> ,f → 127.0.0.1:7430       oscinCHOP 포트 7431 → 채널 cw/bus/<이름>
 *   Max:           OSC /cw/bus/<이름> ,f → 127.0.0.1:7432       [udpreceive 7405] → [route /cw/bus/<이름>]
 *   Pure Data(앱 안): [s cw_out_<이름>]                          [r cw_bus_<이름>]
 *   Blender(앱 안):  사용자 속성 cw_out_<이름>(장면·물체 — 드라이버·키 OK)   드라이버로 scene["cw_bus_<이름>"]
 *
 * 받기는 127.0.0.1에서 온 OSC 한 수(,f 또는 ,i)만 · 이름 규칙·크기·유한한 수만(그 밖은 버림 — 지어내지 않음). 소켓은 start() 때만 연다
 * (AI가 프로그램을 지을 때 또는 작품이 버스를 쓸 때 — td-back의 '몰래 열지 않음'과 같은 규칙). 값이 바뀐 이름만 33 ms마다 묶어 보낸다.
 */
const BUS_TD_IN = 7430, BUS_MAX_IN = 7432, BUS_TD_OUT = 7431, BUS_MAX_OUT = 7405;
const LOOPBACK = '127.0.0.1';
const NAME = /^[a-z][a-z0-9_]{0,31}$/;
const MAX_NAMES = 64, MAX_ABS = 1e6, FLUSH_MS = 33, BLENDER_MS = 100, BLENDER_IDLE_MS = 2000;
const PROGRAMS = Object.freeze(['td', 'max', 'pd', 'blender']);

function oscString(s) { const b = Buffer.from(`${s}\0`, 'ascii'); return Buffer.concat([b, Buffer.alloc((4 - (b.length % 4)) % 4)]); }
function encodeBus(name, value) {
  if (!NAME.test(name) || typeof value !== 'number' || !Number.isFinite(value)) throw new RangeError('bus value');
  const arg = Buffer.alloc(4); arg.writeFloatBE(value, 0);
  return Buffer.concat([oscString(`/cw/bus/${name}`), oscString(',f'), arg]);
}
/** OSC 한 수 `/cw/bus/<이름>` ,f|,i → {name, value} · 그 밖은 null */
function decodeBus(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 12 || buf.length > 128) return null;
  const str = (at) => { const end = buf.indexOf(0, at); if (end < 0) return null; const next = at + Math.ceil((end - at + 1) / 4) * 4; return next <= buf.length ? { s: buf.toString('ascii', at, end), next } : null; };
  const a = str(0);
  if (!a || !a.s.startsWith('/cw/bus/')) return null;
  const name = a.s.slice(8);
  if (!NAME.test(name)) return null;
  const t = str(a.next);
  if (!t || !(t.s === ',f' || t.s === ',i') || t.next + 4 !== buf.length) return null;
  const raw = t.s === ',f' ? buf.readFloatBE(t.next) : buf.readInt32BE(t.next);
  if (!Number.isFinite(raw) || Math.abs(raw) > MAX_ABS) return null;
  return { name, value: t.s === ',f' ? Number(raw.toPrecision(7)) : raw };
}

/**
 * @param {{ dgram?: any, blender?: (set: Record<string, number>) => Promise<{ok?: boolean, out?: Record<string, number>, error?: string}|null>,
 *   toScreen?: (batch: Record<string, number>) => void, setInterval?: Function, clearInterval?: Function }} o
 */
function createBus({ dgram = require('node:dgram'), blender = null, toScreen = () => {}, setInterval: si = setInterval, clearInterval: ci = clearInterval } = {}) {
  const values = new Map(); // 이름 → { value, from }
  const dirty = new Map(); // 프로그램 → Set(이름) — 그 프로그램에 아직 안 보낸 것
  for (const p of PROGRAMS) dirty.set(p, new Set());
  let socks = [], out = null, timers = [], running = false, blenderBusy = false, blenderNext = 0, lastError = '';
  const counts = { in: 0, out: 0, dropped: 0 };

  function put(batch, from) {
    if (!PROGRAMS.includes(from) || !batch || typeof batch !== 'object') return [];
    const took = [];
    for (const [name, v] of Object.entries(batch)) {
      if (!NAME.test(name) || typeof v !== 'number' || !Number.isFinite(v) || Math.abs(v) > MAX_ABS) { counts.dropped++; continue; }
      if (!values.has(name) && values.size >= MAX_NAMES) { counts.dropped++; continue; }
      const cur = values.get(name);
      if (cur && cur.from !== from) { counts.dropped++; continue; } // 한 이름 = 처음 보낸 프로그램 하나(두 프로그램이 같은 이름을 쓰면 되먹임 고리가 생김 — 검토 반영)
      if (cur && Math.abs(cur.value - v) < 1e-6) continue;
      values.set(name, { value: v, from });
      for (const p of PROGRAMS) if (p !== from) dirty.get(p).add(name); // 보낸 곳에는 되돌려 보내지 않음(제 값이 되먹어 도는 고리 없음)
      took.push(name); counts.in++;
    }
    return took;
  }
  const take = (p) => { const names = [...dirty.get(p)]; dirty.get(p).clear(); const b = {}; for (const n of names) b[n] = values.get(n).value; return b; };
  function flush() {
    for (const [p, port] of [['td', BUS_TD_OUT], ['max', BUS_MAX_OUT]]) {
      const b = take(p);
      for (const [n, v] of Object.entries(b)) { try { out.send(encodeBus(n, v), port, LOOPBACK); counts.out++; } catch { /* 듣는 곳이 없어도 괜찮음 */ } }
    }
    const pd = take('pd');
    if (Object.keys(pd).length) { try { toScreen(pd); counts.out += Object.keys(pd).length; } catch { /* 화면 없음 */ } }
  }
  async function blenderTick(now = Date.now()) {
    if (!blender || blenderBusy || now < blenderNext) return;
    blenderBusy = true;
    const set = take('blender');
    try {
      const r = await blender(set);
      // 장면에 cw_out_이 없고 보낼 것도 없으면 1초에 한 번만 읽음(AI가 Blender를 짓는 동안 그 줄을 막지 않게)
      if (r && r.ok !== false && r.out) { put(r.out, 'blender'); blenderNext = Object.keys(r.out).length || Object.keys(set).length ? 0 : now + 1000; lastError = ''; }
      else { for (const n of Object.keys(set)) dirty.get('blender').add(n); blenderNext = now + BLENDER_IDLE_MS; lastError = String((r && r.error) || 'Blender 장면 없음').slice(0, 160); } // 장면이 안 열렸으면 쉬었다가(값은 남겨 둠)
    } catch (e) { for (const n of Object.keys(set)) dirty.get('blender').add(n); blenderNext = now + BLENDER_IDLE_MS; lastError = String(e && e.message).slice(0, 160); }
    finally { blenderBusy = false; }
  }
  function start() {
    if (running) return status();
    running = true;
    out = dgram.createSocket('udp4');
    for (const [port, from] of [[BUS_TD_IN, 'td'], [BUS_MAX_IN, 'max']]) {
      const s = dgram.createSocket('udp4');
      s.on('message', (msg, rinfo) => { if (rinfo.address !== LOOPBACK) return; const d = decodeBus(msg); if (d) put({ [d.name]: d.value }, from); else counts.dropped++; });
      s.on('error', (e) => { lastError = `${port}: ${e.message}`; });
      s.bind(port, LOOPBACK, () => { try { s.unref(); } catch { /* 가짜 소켓 */ } }); // 버스가 앱 끝내기를 붙잡지 않음
      socks.push(s);
    }
    timers = [si(flush, FLUSH_MS), si(() => { blenderTick(); }, BLENDER_MS)];
    for (const t of timers) { try { if (t && t.unref) t.unref(); } catch { /* 가짜 시계 */ } }
    try { if (out.unref) out.unref(); } catch { /* 가짜 소켓 */ }
    return status();
  }
  function stop() {
    for (const t of timers) ci(t);
    for (const s of socks) { try { s.close(); } catch { /* 이미 닫힘 */ } }
    try { if (out) out.close(); } catch { /* 이미 닫힘 */ }
    socks = []; out = null; timers = []; running = false;
  }
  function status() { return { running, names: values.size, lastError, ...counts, ports: { tdIn: BUS_TD_IN, maxIn: BUS_MAX_IN, tdOut: BUS_TD_OUT, maxOut: BUS_MAX_OUT } }; }
  const snapshot = () => Object.fromEntries([...values].map(([n, x]) => [n, { value: x.value, from: x.from }]));
  return { start, stop, put, flush, blenderTick, status, snapshot, running: () => running };
}

/** AI 담당에게 주는 버스 규칙(모든 프로그램이 같은 이름으로 서로 영향을 줌) */
const BUS_RULES = [
  'SHARED VALUE BUS (every program can drive every other — USE IT so the parts form ONE living system, not separate pieces): pick short names (lowercase, e.g. growth, bloom, wriggle) and send each value from the program that computes it; every other program receives it within ~0.1 s.',
  'Send — TouchDesigner: OSC /cw/bus/<name> (one float) to 127.0.0.1:7430 (oscoutCHOP or oscoutDAT) · Max: [udpsend 127.0.0.1 7432] with /cw/bus/<name> <float> · Pure Data: [s cw_out_<name>] · Blender: a custom property cw_out_<name> on the scene or an object (keyframes or a driver may drive it).',
  'Receive — TouchDesigner: ONE oscinCHOP on port 7431 (channels cw/bus/<name>) · Max: [udpreceive 7405] -> [route /cw/bus/<name>] · Pure Data: [r cw_bus_<name>] · Blender: a driver variable reading scene["cw_bus_<name>"] (SINGLE_PROP, id_type SCENE, data_path \'["cw_bus_<name>"]\') — create the scene property first with a default value.',
  'Each name has ONE sender (the first program that sends it owns it; others are ignored) and a program never receives its own value back. Use the bus whenever the request says one thing follows, drives, reacts to or changes another.',
].join(' ');

module.exports = { createBus, encodeBus, decodeBus, BUS_RULES, BUS_TD_IN, BUS_MAX_IN, BUS_TD_OUT, BUS_MAX_OUT, NAME };
