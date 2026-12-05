'use strict';
// Picture / structure TCP server shared by the TouchDesigner · Blender · Ableton · Max bridges (frames, hello token, structure check). Moved out of connections.cjs unchanged (STRUCT-WIRING-03); connections.cjs still exports everything.
const crypto = require('node:crypto');
const { LOOPBACK, isPlainObject, isFiniteNumber, exactKeys } = require('./connections-shared.cjs');

// ---- TD -> us: the real picture TouchDesigner renders (VISUAL-01, 2026-11-04) ----
// TD connects as a TCP client to our loopback server and sends frames: 'CWF1' + uint32 BE length + JPEG.
// TCP (not UDP) because a JPEG frame can exceed one datagram and a half frame is useless.
// Only the newest complete frame matters: the caller is handed every valid frame, and decides how often
// to forward (main.cjs keeps only the latest). Anything malformed closes that connection.
const net = require('node:net');
const PICTURE = Object.freeze({
  port: 7421, magic: Buffer.from('CWF1', 'ascii'), maxFrameBytes: 4 * 1024 * 1024,
  // Same connection, second message type: a JSON snapshot of TD's real generating structure
  // (the operators upstream of out_picture), sent only when it changes. Read-only on our side.
  structureMagic: Buffer.from('CWS1', 'ascii'), maxStructureBytes: 2 * 1024 * 1024,
  // Third type: a small JPEG of one TOP in that structure (uint16 BE path length + path + JPEG), so each
  // step of the real chain can be seen. Read-only like the rest.
  thumbMagic: Buffer.from('CWT1', 'ascii'), maxThumbBytes: 512 * 1024,
  // Fourth type (Blender, 2026-11-04): an uncompressed frame, uint16 BE width + uint16 BE height + RGBA rows
  // bottom-up (GPU order). Blender's Python has no JPEG encoder and we never write temp files per frame.
  rawMagic: Buffer.from('CWR1', 'ascii'), rawMin: 16, rawMax: 1280,
  // Our side -> the program (same connection): a small JSON command. Only 'view' exists so far.
  commandMagic: Buffer.from('CWC1', 'ascii'), commandMax: 262144,
  // COMBINE-01: our side -> TD, Blender's picture for TD's own from_blender Script TOP (same layout as CWR1).
  blenderToTdMagic: Buffer.from('CWB1', 'ascii'),
  // FOUR-01: our side -> TD, the app's own real 3D/particle picture for TD's from_app Script TOP (same layout).
  appToTdMagic: Buffer.from('CWA1', 'ascii'),
  // COMBINE-01: TD -> our side, current values of the CHOP channels the app asked to watch.
  valuesMagic: Buffer.from('CWV1', 'ascii'), // the program refuses bigger ones too
  // EXT-ACK-01 (2026-11-05): the program -> our side, the answer to one command that asked for it:
  // {"v":1,"ack":id,"status":"applied"|"rejected","detail":text}. Without it a command is never counted as done.
  ackMagic: Buffer.from('CWK1', 'ascii'), ackWaitMs: 3000, ackMaxBytes: 256 * 1024, // 답에 읽은 내용(Live 클립 노트 ≤2048개)이 실릴 수 있음
});
const isJpeg = (b) => b.length >= 5 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff && b[b.length - 2] === 0xff && b[b.length - 1] === 0xd9;
const TD_PATH = /^\/[\w./-]*$/;
const STRUCTURE_LIMITS = Object.freeze({ ops: 400, inputs: 32, refs: 32, pars: 80, path: 256, name: 128, type: 64, parName: 64, label: 128, value: 256, expr: 512 });
// TD families, plus 'MOD' for Blender modifiers (the Blender snapshot uses OBJ / MOD / COMP for the scene).
// + Ableton (SONG / TRACK / DEVICE) and Max (BOX) snapshots in the same shape (2026-11-07, 사용자 "TD·Blender 연결하듯이").
// + 'ANIM' (TEAR-SEPARATE-01, 2026-11-12): a Blender object's keyframed motion as its own read-only step; only its pars may carry `keys`.
const TD_FAMILIES = new Set(['TOP', 'CHOP', 'SOP', 'DAT', 'COMP', 'MAT', 'POP', 'OBJ', 'MOD', 'SONG', 'TRACK', 'DEVICE', 'CLIP', 'BOX', 'ANIM', 'LIGHT']);
const MOTION_KEYS_MAX = 32;
const PAR_MODES = new Set(['constant', 'expression', 'export', 'bind']);

/** Strict check of a TD structure snapshot: exact keys, bounded strings/arrays, finite numbers. Throws on anything else. */
function validateTdStructure(input) {
  const str = (v, max, name, pattern) => {
    if (typeof v !== 'string' || v.length < 1 || v.length > max || (pattern && !pattern.test(v))) throw new TypeError(`${name} is not a valid string`);
    return v;
  };
  const list = (v, max, name) => { if (!Array.isArray(v) || v.length > max) throw new RangeError(`${name} must be an array of at most ${max}`); return v; };
  const path = (v, name) => str(v, STRUCTURE_LIMITS.path, name, TD_PATH);
  exactKeys(input, ['v', 'root', 'ops'], 'TD structure');
  if (input.v !== 1) throw new TypeError('TD structure version must be 1');
  const root = path(input.root, 'root');
  const ops = list(input.ops, STRUCTURE_LIMITS.ops, 'ops').map((o, i) => {
    const opKeys = ['path', 'name', 'type', 'family', 'x', 'y', 'inputs', 'refs', 'pars'];
    exactKeys(o, [...opKeys, ...(Object.hasOwn(o ?? {}, 'chans') ? ['chans'] : []), ...(Object.hasOwn(o ?? {}, 'uid') ? ['uid'] : []), ...(Object.hasOwn(o ?? {}, 'at') ? ['at'] : [])], `op ${i}`);
    if (!TD_FAMILIES.has(o.family)) throw new TypeError(`op ${i} has an unknown family`);
    if (!isFiniteNumber(o.x) || !isFiniteNumber(o.y)) throw new TypeError(`op ${i} position must be finite`);
    return {
      path: path(o.path, `op ${i} path`), name: str(o.name, STRUCTURE_LIMITS.name, `op ${i} name`),
      type: str(o.type, STRUCTURE_LIMITS.type, `op ${i} type`, /^\w+$/), family: o.family, x: o.x, y: o.y,
      inputs: list(o.inputs, STRUCTURE_LIMITS.inputs, `op ${i} inputs`).map((p) => path(p, `op ${i} input`)),
      refs: list(o.refs, STRUCTURE_LIMITS.refs, `op ${i} refs`).map((p) => path(p, `op ${i} ref`)),
      pars: list(o.pars, STRUCTURE_LIMITS.pars, `op ${i} pars`).map((p, j) => {
        const keys = ['name', 'label', 'value', 'mode', ...(Object.hasOwn(p ?? {}, 'expr') ? ['expr'] : []), ...(Object.hasOwn(p ?? {}, 'range') ? ['range'] : []), ...(Object.hasOwn(p ?? {}, 'keys') ? ['keys'] : [])];
        exactKeys(p, keys, `op ${i} par ${j}`);
        const v = p.value;
        if (!(typeof v === 'boolean' || isFiniteNumber(v) || (typeof v === 'string' && v.length <= STRUCTURE_LIMITS.value))) throw new TypeError(`op ${i} par ${j} value is not allowed`);
        if (!PAR_MODES.has(p.mode)) throw new TypeError(`op ${i} par ${j} mode is unknown`);
        const out = { name: str(p.name, STRUCTURE_LIMITS.parName, `op ${i} par ${j} name`, /^\w+$/), label: str(p.label, STRUCTURE_LIMITS.label, `op ${i} par ${j} label`), value: v, mode: p.mode };
        // MAP-02: 그 프로그램이 선언한 조절 범위 [최소, 최대] — 유한한 두 수, 최소 < 최대
        if (keys.includes('range')) {
          const g = p.range;
          if (!Array.isArray(g) || g.length !== 2 || !isFiniteNumber(g[0]) || !isFiniteNumber(g[1]) || !(g[0] < g[1])) throw new TypeError(`op ${i} par ${j} range is not allowed`);
          out.range = [g[0], g[1]];
        }
        // TEAR-SEPARATE-01: sampled keyframe curve [[frame, value], …] — ANIM steps only, 2..MOTION_KEYS_MAX finite pairs, frames strictly ascending
        if (keys.includes('keys')) {
          const k = p.keys;
          if (o.family !== 'ANIM' || !Array.isArray(k) || k.length < 2 || k.length > MOTION_KEYS_MAX
            || !k.every((q, n) => Array.isArray(q) && q.length === 2 && isFiniteNumber(q[0]) && isFiniteNumber(q[1]) && (n === 0 || q[0] > k[n - 1][0]))) throw new TypeError(`op ${i} par ${j} keys are not allowed`);
          out.keys = k.map((q) => [q[0], q[1]]);
        }
        if (keys.includes('expr')) out.expr = typeof p.expr === 'string' && p.expr.length <= STRUCTURE_LIMITS.expr ? p.expr : (() => { throw new TypeError(`op ${i} par ${j} expr is not allowed`); })();
        return out;
      }),
    };
  });
  // EXT-EDIT-IN-01: which output → input connector each wire uses ([out, in] per inputs entry · TD connectors · Max outlet/inlet)
  input.ops.forEach((o, i) => {
    if (!Object.hasOwn(o, 'at')) return;
    const at = list(o.at, STRUCTURE_LIMITS.inputs, `op ${i} at`);
    if (at.length !== ops[i].inputs.length || !at.every((q) => Array.isArray(q) && q.length === 2 && q.every((x) => Number.isInteger(x) && x >= 0 && x < 1024))) throw new TypeError(`op ${i} at must be one [out, in] pair of connector numbers per input`);
    ops[i].at = at.map((q) => [q[0], q[1]]);
  });
  // COMBINE-01: CHOP channel names (optional, CHOP only, at most 32 names of 1-64 printable characters)
  input.ops.forEach((o, i) => {
    if (!Object.hasOwn(o, 'chans')) return;
    if (o.family !== 'CHOP') throw new TypeError(`op ${i} has channels but is not a CHOP`);
    ops[i].chans = list(o.chans, 32, `op ${i} chans`).map((c) => str(c, 64, `op ${i} channel`, /^[^\u0000-\u001f]+$/));
  });
  // I119-B: the program's own stable id of that op (optional) — 's:<scope>:<value>' lives only in that program session (TD OP.id,
  // Blender session_uid), anything else is saved in the program's file (Max box id, Blender modifier persistent_uid). Passed as text.
  input.ops.forEach((o, i) => { if (Object.hasOwn(o, 'uid')) ops[i].uid = str(o.uid, 128, `op ${i} uid`, /^[\w@.:#-]+$/); });
  if (new Set(ops.map((o) => o.path)).size !== ops.length) throw new TypeError('TD structure repeats an op path');
  return { v: 1, root, ops };
}

class FrameParser {
  /** onRaw is only set for a source that may send raw frames (Blender); otherwise CWR1 is malformed. */
  constructor(onFrame, onStructure = () => {}, onThumb = () => {}, onRaw = null, onValues = null, onAck = null) {
    this.onFrame = onFrame; this.onStructure = onStructure; this.onThumb = onThumb; this.onRaw = onRaw; this.onValues = onValues; this.onAck = onAck;
    this.buf = Buffer.alloc(0);
    this.waiting = []; this.waitingBytes = 0; this.need = 0; // chunks held until a whole message is in
  }
  /** Feed bytes; returns false when the stream is malformed (caller must drop the connection). */
  push(chunk) {
    // Large messages arrive in many TCP chunks: hold them and join once (not on every chunk, which is quadratic).
    if (this.need && this.buf.length + this.waitingBytes + chunk.length < this.need) {
      this.waiting.push(chunk); this.waitingBytes += chunk.length; return true;
    }
    this.buf = Buffer.concat([this.buf, ...this.waiting, chunk]);
    this.waiting = []; this.waitingBytes = 0; this.need = 0;
    for (;;) {
      if (this.buf.length < 8) return true;
      const magic = this.buf.subarray(0, 4);
      const isFrame = magic.equals(PICTURE.magic), isStructure = magic.equals(PICTURE.structureMagic), isThumb = magic.equals(PICTURE.thumbMagic);
      const isRaw = this.onRaw !== null && magic.equals(PICTURE.rawMagic);
      const isValues = this.onValues !== null && magic.equals(PICTURE.valuesMagic);
      const isAck = this.onAck !== null && magic.equals(PICTURE.ackMagic);
      if (magic.equals(HELLO)) { // PORT-TOKEN 인사: 여기까지 왔으면 이미 확인됐거나(비밀 값 있음) 확인하지 않는 실행 — 걷어 냄
        const hl = this.buf.readUInt32BE(4);
        if (hl > 256) return false;
        if (this.buf.length < 8 + hl) return true;
        this.buf = this.buf.subarray(8 + hl); continue;
      }
      if (!isFrame && !isStructure && !isThumb && !isRaw && !isValues && !isAck) { this.lastError = `unknown message ${JSON.stringify(magic.toString('latin1'))}`; return false; }
      const len = this.buf.readUInt32BE(4);
      const max = isFrame ? PICTURE.maxFrameBytes : isThumb ? PICTURE.maxThumbBytes : isRaw ? 4 + PICTURE.rawMax * PICTURE.rawMax * 4 : isValues ? 4096 : isAck ? PICTURE.ackMaxBytes : PICTURE.maxStructureBytes;
      if (len < 4 || len > max) { this.lastError = `size ${len}`; return false; }
      if (isRaw) {
        // Check the declared size as soon as the header is in, before buffering megabytes.
        const w = this.buf.length >= 12 ? this.buf.readUInt16BE(8) : null, h = this.buf.length >= 12 ? this.buf.readUInt16BE(10) : null;
        if (w !== null && (w < PICTURE.rawMin || h < PICTURE.rawMin || w > PICTURE.rawMax || h > PICTURE.rawMax || len !== 4 + w * h * 4)) return false;
      }
      if (this.buf.length < 8 + len) { this.need = 8 + len; return true; }
      const body = this.buf.subarray(8, 8 + len);
      if (isAck) {
        let a;
        try { a = JSON.parse(body.toString('utf8')); } catch { return false; }
        // 'data'(선택): 읽기 명령의 답(예: PD-08A Live 클립 노트) — 모양은 그 명령을 부른 쪽이 다시 검사한다
        const keys = Object.keys(a).sort().join();
        if (!isPlainObject(a) || (keys !== 'ack,detail,status,v' && keys !== 'ack,data,detail,status,v') || (a.data !== undefined && !isPlainObject(a.data)) || a.v !== 1 || typeof a.ack !== 'string' || !/^[\w-]{1,64}$/.test(a.ack)
          || (a.status !== 'applied' && a.status !== 'rejected') || typeof a.detail !== 'string' || a.detail.length > 400) { this.lastError = 'ack shape'; return false; }
        this.onAck({ ack: a.ack, status: a.status, detail: a.detail, ...(a.data !== undefined ? { data: a.data } : {}) });
      } else if (isValues) {
        let v;
        try { v = JSON.parse(body.toString('utf8')); } catch { return false; }
        // 'watch'(선택, PD-08A A3): 앱이 고른 값들(≤8) — 순서는 앱이 보낸 목록 순서
        const wk = Object.keys(v || {}).sort().join();
        if (!v || typeof v !== 'object' || v.v !== 1 || (wk !== 'v,values' && wk !== 'v,values,watch,watchRev') || !Array.isArray(v.values) || v.values.length > 8
          || !v.values.every((x) => x === null || isFiniteNumber(x)) || (v.watch !== undefined && (!Array.isArray(v.watch) || v.watch.length > 8 || !v.watch.every((x) => x === null || isFiniteNumber(x)) || !Number.isInteger(v.watchRev)))) { this.lastError = `values shape ${body.toString('utf8').slice(0, 80)}`; return false; }
        this.onValues(v.values, v.watch === undefined ? undefined : { rev: v.watchRev, values: v.watch });
      } else if (isRaw) {
        this.onRaw({ width: body.readUInt16BE(0), height: body.readUInt16BE(2), rgba: Buffer.from(body.subarray(4)) });
      } else if (isFrame) {
        // JPEG start (FF D8 FF) and end (FF D9) markers: cheap sanity check, the renderer does the real decode.
        if (!isJpeg(body)) return false;
        this.onFrame(Buffer.from(body)); // copy: the backing buffer is reused below
      } else if (isThumb) {
        const pathLen = body.readUInt16BE(0);
        if (pathLen < 1 || pathLen > 256 || 2 + pathLen >= len) return false;
        const path = body.toString('utf8', 2, 2 + pathLen), jpeg = body.subarray(2 + pathLen);
        if (!TD_PATH.test(path) || !isJpeg(jpeg)) return false;
        this.onThumb({ path, jpeg: Buffer.from(jpeg) });
      } else {
        let structure;
        try { structure = validateTdStructure(JSON.parse(body.toString('utf8'))); } catch (e) { this.lastError = `structure: ${String(e?.message ?? e).slice(0, 120)}`; return false; }
        this.onStructure(structure);
      }
      this.buf = this.buf.subarray(8 + len);
    }
  }
}

/**
 * One "external program picture" server: listens on a loopback port for one connection at a time (the newest
 * wins, e.g. the program restarted). handlers: onFrame(jpeg), onState('connected'|'waiting'), onStructure,
 * onThumb, onRaw ({width,height,rgba}) — onRaw only for sources allowed to send raw frames.
 */
/**
 * PORT-TOKEN-Q (사용자 승인 2026-11-07): 켤 때마다 만든 비밀 값. 정해져 있으면 TD·Blender는 연결하자마자 'CWH1'+길이+{"v":1,"token"} 인사를
 * 먼저 보내야 하고, 값이 맞을 때만 그 연결이 지금 연결을 대신한다. 인사가 없거나(옛 스크립트) 틀리거나 3초 안에 안 오면 그 새 연결만 닫는다
 * — **이미 붙어 있는 연결은 끊지 않는다**(가로채기 막기). 값이 없으면(시험·옛 실행) 예전처럼 받는다.
 */
let linkToken = null;
const HELLO = Buffer.from('CWH1', 'ascii'), HELLO_WAIT_MS = 3000;
function setLinkToken(token) {
  if (token !== null && (typeof token !== 'string' || !/^[0-9a-f]{64}$/.test(token))) throw new TypeError('link token must be 64 hex chars or null');
  linkToken = token;
}
/** 인사 확인: 'ok' | 'wait'(더 받아야 함) | 'old-script'(인사 없이 다른 메시지) | 'bad-token' | 'malformed' */
function checkHello(buf) {
  if (buf.length < 4) return { result: 'wait' };
  if (!buf.subarray(0, 4).equals(HELLO)) return { result: 'old-script' };
  if (buf.length < 8) return { result: 'wait' };
  const len = buf.readUInt32BE(4);
  if (len < 2 || len > 256) return { result: 'malformed' };
  if (buf.length < 8 + len) return { result: 'wait' };
  let hello;
  try { hello = JSON.parse(buf.subarray(8, 8 + len).toString('utf8')); } catch { return { result: 'malformed' }; }
  if (!isPlainObject(hello) || hello.v !== 1 || typeof hello.token !== 'string') return { result: 'malformed' };
  const a = Buffer.from(hello.token, 'utf8'), b = Buffer.from(linkToken, 'utf8');
  const same = a.length === b.length && crypto.timingSafeEqual(a, b);
  return same ? { result: 'ok', rest: buf.subarray(8 + len), role: typeof hello.role === 'string' ? hello.role : null } : { result: 'bad-token' };
}

/** role(선택, 2026-11-07 실앱): 인사에 이 역할('live'|'max')을 밝힌 연결만 받음 — Live가 지운 장치를 되돌리기용으로 살려 둔 옛 장치가 Max 포트로 붙어 Max 패치와 번갈아 서로 끊던 것(ping-pong)을 막음 */
function makePictureServer(port, label, role = null) {
  let server = null, client = null, ackSeq = 0, rejected = { count: 0, last: null }, lastData = 0;
  // PK-02: frames counted per connection (session) so a build can see "a NEW frame arrived after it" (before/after),
  // and so "connected but no frames" is not shown as plain "connected".
  let session = 0, frames = 0, lastFrameAt = 0, connectedAt = 0;
  const countFrame = () => { frames += 1; lastFrameAt = Date.now(); };
  /** 'disconnected' | 'connected-but-no-frames' | 'stale' (frames stopped > staleMs) | 'ready' */
  const health = (staleMs = 2000) => {
    const now = Date.now(), connected = !!(client && !client.destroyed);
    const state = !connected ? 'disconnected' : frames === 0 ? 'connected-but-no-frames' : now - lastFrameAt > staleMs ? 'stale' : 'ready';
    return { state, session, frames, lastFrameAgeMs: lastFrameAt ? now - lastFrameAt : null, connectedMs: connected ? now - connectedAt : null };
  };
  /** Commands waiting for the program's answer: ack id -> settle(result). Settled once (answer, timeout or lost connection). */
  const waiting = new Map();
  const settleAll = (detail) => { for (const [id, settle] of [...waiting]) { waiting.delete(id); settle({ status: 'unknown', detail }); } };
  /** Send one command to the connected program ('CWC1' + uint32 length + JSON). Returns false when nobody is connected. */
  const command = (obj) => {
    if (!client || client.destroyed) return false;
    const body = Buffer.from(JSON.stringify(obj), 'utf8');
    if (body.length > PICTURE.commandMax) throw new RangeError('command is too large');
    const head = Buffer.alloc(8); PICTURE.commandMagic.copy(head, 0); head.writeUInt32BE(body.length, 4);
    client.write(Buffer.concat([head, body]));
    return true;
  };
  /**
   * EXT-ACK-01: send one command and wait for the program to say it really applied it. Resolves
   * {status:'applied'|'rejected'|'unknown'|'not-connected', detail}. 'unknown' = no answer in time or the
   * connection closed first (it may or may not have happened; never counted as done).
   */
  const request = (obj, waitMs = PICTURE.ackWaitMs) => {
    if (!client || client.destroyed) return Promise.resolve({ status: 'not-connected', detail: '' });
    const id = `a${(++ackSeq).toString(36)}${Date.now().toString(36)}`;
    command({ ...obj, ack: id }); // throws right here for a too-large command (the answer can only arrive later)
    return new Promise((resolve) => {
      const timer = setTimeout(() => { if (waiting.delete(id)) resolve({ status: 'unknown', detail: `${label}가 ${waitMs / 1000}초 안에 답하지 않았어요(설치 스크립트가 옛것이거나 처리 중 멈춤)` }); }, waitMs);
      timer.unref?.();
      waiting.set(id, (r) => { clearTimeout(timer); resolve(r); });
    });
  };
  const onAck = ({ ack, status, detail, data }) => { const settle = waiting.get(ack); if (settle) { waiting.delete(ack); settle(data !== undefined ? { status, detail, data } : { status, detail }); } };
  /**
   * Send one large binary message (magic + uint32 length + body) only when the program keeps up: if earlier data
   * is still waiting in the socket, this one is dropped (latest-only, no growing delay). Returns sent/busy/not-connected.
   */
  const sendLatest = (magic, body) => {
    if (!client || client.destroyed) return 'not-connected';
    if (client.writableLength > 0) return 'busy';
    const head = Buffer.alloc(8); magic.copy(head, 0); head.writeUInt32BE(body.length, 4);
    client.write(Buffer.concat([head, body]));
    return 'sent';
  };
  // RELOAD-REPLAY (real-app 2026-11-07): when the window reloads it calls start again while we still listen. The
  // program stays connected and sends its structure only when it changes (Blender), so the new page never got it.
  // Now a second start swaps in the new page's callbacks and replays the newest structure and connection state.
  let h = null, lastStructure = null;
  const start = ({ onFrame = () => {}, onState = () => {}, onStructure = () => {}, onThumb = () => {}, onRaw = null, onValues = null, onReject = null } = {}) => {
    const kinds = { raw: onRaw !== null, values: onValues !== null };
    if (server) {
      if (h && h.kinds.raw === kinds.raw && h.kinds.values === kinds.values) {
        h = { onFrame, onState, onStructure, onThumb, onRaw, onValues, onReject, kinds };
        onState(client && !client.destroyed ? 'connected' : 'waiting');
        if (lastStructure !== null) onStructure(lastStructure);
      }
      return Promise.resolve({ status: 'already-listening', port });
    }
    h = { onFrame, onState, onStructure, onThumb, onRaw, onValues, onReject, kinds };
    const srv = net.createServer((socket) => {
      if (socket.remoteAddress !== LOOPBACK && socket.remoteAddress !== `::ffff:${LOOPBACK}`) { socket.destroy(); return; }
      socket.setNoDelay(true);
      socket.on('error', () => socket.destroy());
      const adopt = (first) => {
        // FOUR-01 real-app 2026-11-08(Max·Live 다리만, role 있는 것): Max가 패치를 다시 열면 옛 Node for Max 프로세스가 남아 2초마다 다시 붙고
        // (아무것도 보내지 않음) "새 연결이 이김" 규칙으로 살아 있는 다리를 밀어냈다 → 앱에 Max 구조가 안 옴. 지금 연결이 2.5초 안에 무엇이든
        // 보냈으면(구조·값) 새로 온 것은 받지 않는다. 지금 것이 조용하면 예전처럼 새 것이 이김(다시 켠 프로그램).
        if (role && client && !client.destroyed && Date.now() - lastData < 2500) { rejected = { count: rejected.count + 1, last: 'busy' }; socket.destroy(); return; }
        if (client) client.destroy();
        settleAll(`${label} 연결이 바뀌어 답을 받지 못했어요`);
        client = socket;
        session += 1; frames = 0; lastFrameAt = 0; connectedAt = Date.now();
        lastStructure = null; // a (re)connecting program sends its structure again
        h.onState('connected');
        const parser = new FrameParser((x) => { countFrame(); h.onFrame(x); }, (x) => { lastStructure = x; h.onStructure(x); }, (x) => h.onThumb(x),
          kinds.raw ? (x) => { countFrame(); h.onRaw({ ...x, seq: frames, session }); /* PK-06 (a): CWR1 순서 = 다리 장 번호 */ } : null, kinds.values ? (x, w) => h.onValues(x, w) : null, onAck);
        // 실앱 2026-11-07(Max가 2초마다 다시 붙음): 모양이 틀린 메시지로 끊을 때 무엇이 틀렸는지 알림(조용히 끊지 않음)
        lastData = 0;
        socket.on('data', (chunk) => { if (client === socket) lastData = Date.now(); if (!parser.push(chunk)) { h.onReject?.(`malformed:${parser.lastError ?? 'unknown'}`); socket.destroy(); } });
        socket.on('close', () => { if (client === socket) { client = null; settleAll(`${label} 연결이 끊겨 답을 받지 못했어요`); h.onState('waiting'); } });
        if (first && first.length) { lastData = Date.now(); if (!parser.push(first)) socket.destroy(); }
      };
      // 비밀 값이 없는 실행(시험·파일을 못 쓴 경우): 예전처럼 바로 받는다. 새 스크립트가 보내는 인사(CWH1)는 FrameParser가 걷어 냄
      // (Windows 러너에서 찾음: 앞 실행이 남긴 link-token을 읽은 스크립트의 인사를 "모르는 메시지"로 끊었음)
      if (linkToken === null) { adopt(null); return; }
      // PORT-TOKEN: 인사를 기다리는 동안 이 새 연결은 지금 연결에 손대지 않는다
      let buf = Buffer.alloc(0), done = false;
      const refuse = (why) => { if (done) return; done = true; rejected = { count: rejected.count + 1, last: why }; h.onReject?.(why); socket.destroy(); };
      const timer = setTimeout(() => refuse('no-hello'), HELLO_WAIT_MS); timer.unref?.();
      const onData = (chunk) => {
        if (done) return;
        buf = Buffer.concat([buf, chunk]);
        const r = checkHello(buf);
        if (r.result === 'wait') { if (buf.length > 512) refuse('malformed'); return; }
        clearTimeout(timer); socket.removeListener('data', onData);
        if (r.result !== 'ok') { refuse(r.result); return; }
        if (role && r.role !== role) { refuse(`wrong-program:${r.role ?? 'none'}`); return; }
        done = true; adopt(r.rest);
      };
      socket.on('data', onData);
      socket.on('close', () => clearTimeout(timer));
    });
    srv.maxConnections = 4; // the active one, a reconnecting program, and (PORT-TOKEN) up to two waiting to say hello (closed after 3 s)
    return new Promise((resolve, reject) => {
      srv.once('error', (err) => reject(new Error(`${label} 화면 받기(포트 ${port})를 열 수 없습니다: ${err.message}`)));
      srv.listen(port, LOOPBACK, () => { server = srv; resolve({ status: 'listening', port }); });
    });
  };
  const stop = () => {
    if (!server) return { status: 'not-listening' };
    if (client) { client.destroy(); client = null; }
    settleAll(`${label} 화면 받기를 멈춰 답을 받지 못했어요`);
    server.close();
    server = null;
    lastStructure = null;
    return { status: 'stopped' };
  };
  /** PK-02: resolves true as soon as the frame count of THIS session passes `after` (a new frame), false after waitMs. */
  const waitForFrame = (after, sameSession, waitMs) => new Promise((resolve) => {
    const t0 = Date.now();
    const look = () => {
      if (frames > after && session === sameSession) return resolve(true);
      if (session !== sameSession && frames > 0) return resolve(true); // reconnected (new session) and already sending
      if (Date.now() - t0 >= waitMs) return resolve(false);
      const t = setTimeout(look, 100); t.unref?.();
    };
    look();
  });
  const notify = (state) => { try { h?.onState(state); } catch { /* page gone */ } };
  return { start, stop, command, request, sendLatest, rejected: () => ({ ...rejected }), health, waitForFrame, notify };
}

module.exports = { PICTURE, TD_PATH, STRUCTURE_LIMITS, validateTdStructure, FrameParser, setLinkToken, checkHello, makePictureServer };
