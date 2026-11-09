// PK-02 / DEF-02: 짓기 뒤 "새 장이 들어왔나"(앞뒤 장 번호) · 안 오면 Blender 다리에 reset → 또 안 오면 status로 정확한 이유.
// 진짜 TCP(루프백)로 가짜 Blender 다리를 붙인다. 실제 Blender 확인은 REAL_APP(PK-02 보고서)에.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const net = require('node:net');
const { makePictureServer, pictureAfterBuild, describePictureStatus } = require('./connections.cjs');

let nextPort = 17460;
const raw = (w = 16, h = 16) => { const body = Buffer.alloc(4 + w * h * 4); body.writeUInt16BE(w, 0); body.writeUInt16BE(h, 2); const head = Buffer.alloc(8); head.write('CWR1'); head.writeUInt32BE(body.length, 4); return Buffer.concat([head, body]); };
const ack = (id, data, status = 'applied') => { const b = Buffer.from(JSON.stringify({ v: 1, ack: id, status, detail: '', ...(data ? { data } : {}) })); const h = Buffer.alloc(8); h.write('CWK1'); h.writeUInt32BE(b.length, 4); return Buffer.concat([h, b]); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** 가짜 Blender 다리: 명령(CWC1)을 받아 onCommand(json, socket)에 넘긴다 */
const open = [];
require('node:test').after(() => { for (const f of open) f(); });
async function setup(onCommand = () => {}) {
  const port = nextPort++;
  const pic = makePictureServer(port, 'Blender');
  const states = [];
  await pic.start({ onRaw: () => {}, onState: (s) => states.push(s) });
  const sock = await new Promise((ok) => { const c = net.connect(port, '127.0.0.1', () => ok(c)); });
  const cmds = [];
  let buf = Buffer.alloc(0);
  sock.on('data', (d) => { buf = Buffer.concat([buf, d]); while (buf.length >= 8) { const n = buf.readUInt32BE(4); if (buf.length < 8 + n) break; const j = JSON.parse(buf.toString('utf8', 8, 8 + n)); buf = buf.subarray(8 + n); cmds.push(j); onCommand(j, sock); } });
  await wait(50);
  const done = () => { sock.destroy(); pic.stop(); };
  open.push(done);
  return { pic, sock, cmds, states, done };
}
const fast = { firstMs: 300, againMs: 300, askMs: 300 };

test('health: 끊김 → 연결됐지만 장 없음 → 장 들어옴 → 멈춘 지 오래(stale), 장 번호는 연결마다 0부터', async (t) => {
  const port = nextPort++;
  const pic = makePictureServer(port, 'Blender');
  t.after(() => pic.stop());
  await pic.start({ onRaw: () => {} });
  assert.equal(pic.health().state, 'disconnected');
  const s = await new Promise((ok) => { const c = net.connect(port, '127.0.0.1', () => ok(c)); });
  await wait(50);
  assert.equal(pic.health().state, 'connected-but-no-frames', '연결만으로 "보임"이라 하지 않음');
  s.write(raw()); await wait(50);
  const h = pic.health();
  assert.equal(h.state, 'ready'); assert.equal(h.frames, 1); assert.equal(h.session, 1);
  await wait(30);
  assert.equal(pic.health(10).state, 'stale', '10ms 넘게 새 장이 없으면 멈춤(stale)');
  assert.equal(await pic.waitForFrame(1, 1, 150), false, '새 장 없음');
  setTimeout(() => s.write(raw()), 50);
  assert.equal(await pic.waitForFrame(1, 1, 1000), true, '새 장(2번째) 들어옴');
  s.destroy(); pic.stop();
});

test('짓기 뒤 새 장이 바로 오면 ready — reset을 보내지 않음', async () => {
  const t = await setup();
  t.sock.write(raw()); await wait(50);
  const before = t.pic.health();
  setTimeout(() => t.sock.write(raw()), 80);
  const r = await pictureAfterBuild(t.pic, before, { recover: true, ...fast });
  assert.equal(r.state, 'ready'); assert.equal(r.framesBefore, 1); assert.equal(r.framesAfter, 2);
  assert.deepEqual(t.cmds, []);
  assert.ok(t.states.includes('picture:ready'));
  t.done();
});

test('짓기 뒤 장이 안 오면 reset 한 번 → 다시 오면 recovered(같은 연결)', async () => {
  const t = await setup((j, sock) => { if (j.picture === 'reset') { sock.write(ack(j.ack, { picture: { fails: 0 } })); setTimeout(() => sock.write(raw()), 30); } });
  t.sock.write(raw()); await wait(50);
  const r = await pictureAfterBuild(t.pic, t.pic.health(), { recover: true, ...fast });
  assert.equal(r.state, 'recovered');
  assert.equal(r.session, r.sessionBefore, '다시 붙지 않고 같은 연결에서');
  assert.deepEqual(t.cmds.map((c) => c.picture), ['reset']);
  assert.deepEqual(t.states.filter((s) => s.startsWith('picture:')), ['picture:recovering', 'picture:ready']);
  t.done();
});

test('reset 뒤에도 안 오면 status로 정확한 이유(그리기 실패 메시지 그대로)', async () => {
  const status = { session: 1, connected: true, framesSent: 3, framesDrawn: 3, scene: 'CW_Tree', picture: { fails: 4, error: "ReferenceError('StructRNA of type Scene has been removed')", retry_in: 5 }, timer: { fails: 0 }, structure: { fails: 0 } };
  const t = await setup((j, sock) => sock.write(ack(j.ack, j.picture === 'status' ? status : { picture: { fails: 0 } })));
  t.sock.write(raw()); await wait(50);
  const r = await pictureAfterBuild(t.pic, t.pic.health(), { recover: true, ...fast });
  assert.equal(r.state, 'no-frames');
  assert.match(r.reason, /StructRNA of type Scene has been removed/);
  assert.deepEqual(r.bridge, status);
  assert.deepEqual(t.cmds.map((c) => c.picture), ['reset', 'status']);
  assert.ok(t.states.at(-1).startsWith('picture:no-frames:'));
  t.done();
});

test('옛 다리(답 없음)면 시작 파일 다시 설치 안내 · 끊겼으면 끊겼다고', async () => {
  const t = await setup(); // 아무 답도 안 함
  const r = await pictureAfterBuild(t.pic, t.pic.health(), { recover: true, ...fast });
  assert.equal(r.state, 'no-frames'); assert.match(r.reason, /옛것/); assert.match(r.reason, /짓기 전에도/);
  t.sock.destroy(); await wait(50);
  const d = await pictureAfterBuild(t.pic, { frames: 1, session: 1 }, { recover: true, ...fast });
  assert.equal(d.state, 'disconnected'); assert.match(d.reason, /끊겼/);
  t.pic.stop();
});

test('이유 문장: 창이 가려져 빈 화면 · 3D 화면을 안 그림 · 보냈는데 앱에 안 닿음을 구별', () => {
  const ok = (data) => ({ status: 'applied', detail: '', data });
  const h = { state: 'connected-but-no-frames', frames: 0 };
  assert.match(describePictureStatus(ok({ picture: { fails: 0 }, timer: { fails: 2, error: 'the timer gives an empty (black) picture' }, framesDrawn: 5, framesSent: 0 }), h, { frames: 3 }), /가려지거나 최소화/);
  assert.match(describePictureStatus(ok({ picture: { fails: 0 }, timer: { fails: 0 }, framesDrawn: 0, framesSent: 0, scene: 'S' }), h, { frames: 3 }), /3D 화면을 그리지 않아요/);
  assert.match(describePictureStatus(ok({ picture: { fails: 0 }, timer: { fails: 0 }, framesDrawn: 9, framesSent: 9 }), h, { frames: 3 }), /앱에 닿지 않았어요/);
});
