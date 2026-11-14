// Max(`integrations/max_receiver.js`) 시험 — 2026-11-06, TASKS "시험 빈 곳: Max fake-sdk".
// 등급: 진짜 스크립트를 바꾸지 않고 **가짜 max-api** 위에서 돌린다(fake-sdk). 앱 → Max 쪽은 진짜 데스크톱 sendOsc가
// 진짜 UDP로 보내고(loopback), Max → 앱 쪽은 진짜 데스크톱 startMaxLink가 받는다.
// 확인 못 함: 진짜 Max 9의 Node for Max·패치(.maxpat) 안의 연결·숫자 상자 — real-app 등급(docs/working/REAL_APP_CHECKLIST.md).
// 고정 포트 7400·7413을 써서 다른 데스크톱 시험과 동시에 돌리지 않는다(--test-concurrency=1).
const test = require('node:test');
const assert = require('node:assert/strict');
const dgram = require('node:dgram');
const Module = require('node:module');
const path = require('node:path');
const c = require('./connections.cjs');

const RECEIVER = path.join(__dirname, '..', 'integrations', 'max_receiver.js');

/** 가짜 max-api: Max가 스크립트에 주는 것(handler 등록·outlet·post)만. */
function fakeMax() {
  const handlers = new Map(), outlets = [], posts = [];
  return { handlers, outlets, posts, api: { addHandler: (name, f) => handlers.set(name, f), outlet: (v) => outlets.push(v), post: (m) => posts.push(String(m)) } };
}

/** 스크립트를 불러온다. 스크립트가 만든 UDP 소켓을 모아 두었다가 시험 끝에 닫는다(Max 안에서는 Max가 끌 때 닫힘). */
function loadReceiver(max) {
  const load = Module._load, sockets = [];
  const trackedDgram = { ...dgram, createSocket: (...a) => { const s = dgram.createSocket(...a); sockets.push(s); return s; } };
  Module._load = function (request, ...rest) {
    if (request === 'max-api') return max.api;
    if (request === 'node:dgram' || request === 'dgram') return trackedDgram;
    return load.call(this, request, ...rest);
  };
  try {
    delete require.cache[require.resolve(RECEIVER)];
    require(RECEIVER);
  } finally { Module._load = load; }
  return () => { for (const sock of sockets) try { sock.close(); } catch { /* already closed */ } };
}

/** 조건 기다림: 되면 바로, 안 되면 limit ms 뒤 무엇을 기다렸는지와 함께 실패. */
async function until(what, fn, limit = 3000) {
  const end = Date.now() + limit;
  for (;;) {
    const v = fn();
    if (v) return v;
    if (Date.now() > end) throw new Error(`${limit / 1000}초 안에 ${what} 안 됨`);
    await new Promise((r) => setTimeout(r, 10));
  }
}

const udp = (packet, port) => new Promise((resolve, reject) => {
  const s = dgram.createSocket('udp4');
  s.send(packet, port, '127.0.0.1', (err) => { s.close(); err ? reject(err) : resolve(); });
});

test('Max: 앱의 /cw/amount를 받아 0..1만 내보내고, 읽기 요청에 Max 숫자 상자 값을 답하며, from_max는 앱 7413으로만 보낸다', async (t) => {
  const max = fakeMax();
  t.after(loadReceiver(max));
  await until('Max 받기 준비(7400)', () => max.posts.some((p) => p.includes('ready on 7400')));

  // 앱 → Max: 진짜 데스크톱 sendOsc(진짜 UDP) → 스크립트 → outlet
  await c.sendOsc({ target: 'max', value: 0.25 });
  await until('0.25가 Max outlet으로', () => max.outlets.includes(0.25));
  // 범위 밖·모양이 다른 것은 내보내지 않음(자르지 않음)
  const bad = Buffer.from('2f63772f616d6f756e7400002c660000', 'hex');
  await udp(Buffer.concat([bad, Buffer.from([0x3f, 0xc0, 0, 0])]), 7400) // 1.5
  await udp(Buffer.from('2f63772f6f7468657200002c6600003f000000', 'hex'), 7400) // 다른 주소
  await udp(Buffer.alloc(600, 0x7b), 7400) // 너무 큼
  await c.sendOsc({ target: 'max', value: 0.75 });
  await until('0.75가 Max outlet으로', () => max.outlets.includes(0.75));
  assert.deepEqual(max.outlets, [0.25, 0.75], '0..1의 /cw/amount만');

  // 읽기: 숫자 상자(observed) 값을 그대로 답함. 이상한 requestId에는 답하지 않음
  max.handlers.get('observed')(0.4);
  max.handlers.get('observed')(7); // 범위 밖 — 무시
  const ask = dgram.createSocket('udp4');
  const replies = [];
  ask.on('message', (b) => replies.push(JSON.parse(String(b))));
  await new Promise((r) => ask.bind(0, '127.0.0.1', r));
  ask.send(Buffer.from(JSON.stringify({ action: 'inspect', requestId: 'bad id!' })), 7400, '127.0.0.1');
  ask.send(Buffer.from(JSON.stringify({ action: 'inspect', requestId: 'req-1' })), 7400, '127.0.0.1');
  await until('읽기 답', () => replies.length >= 1);
  await new Promise((r) => setTimeout(r, 100));
  assert.deepEqual(replies, [{ requestId: 'req-1', target: 'max', value: 0.4 }]);
  ask.close();

  // Max → 앱: 진짜 데스크톱 Max 잇기(7413)가 받음. 범위 밖은 Max 창에 알리고 보내지 않음
  const got = [];
  await c.startMaxLink((v) => got.push(v));
  t.after(() => c.stopMaxLink());
  max.handlers.get('from_max')(1.5);
  assert.ok(max.posts.some((p) => p.includes('from_max must be 0..1')));
  max.handlers.get('from_max')(0.6);
  await until('0.6이 앱으로', () => got.length > 0);
  assert.ok(Math.abs(got[0] - 0.6) < 1e-6, String(got));
  assert.equal(got.length, 1, '범위 밖은 보내지 않음');
});
