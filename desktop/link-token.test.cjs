'use strict';
// PORT-TOKEN-Q: 진짜 TCP(loopback)로 — 맞는 인사만 연결을 넘겨받고, 옛 스크립트·틀린 값·인사 없음은 그 새 연결만 닫히며 지금 연결은 그대로.
const test = require('node:test');
const assert = require('node:assert/strict');
const net = require('node:net');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const c = require('./connections.cjs');
const { writeLinkToken, tokenPath } = require('./link-token.cjs');

const T = 'a'.repeat(64);
const hello = (token) => { const b = Buffer.from(JSON.stringify({ v: 1, token })); const h = Buffer.alloc(8); h.write('CWH1'); h.writeUInt32BE(b.length, 4); return Buffer.concat([h, b]); };
const frame = (n) => { const body = Buffer.from([0xff, 0xd8, 0xff, n, 0xff, 0xd9]); const h = Buffer.alloc(8); h.write('CWF1'); h.writeUInt32BE(body.length, 4); return Buffer.concat([h, body]); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (f, ms = 3000) => { const end = Date.now() + ms; while (Date.now() < end) { if (f()) return true; await wait(20); } return f(); };
const connect = (port) => new Promise((resolve) => { const s = net.connect(port, '127.0.0.1', () => resolve(s)); s.on('error', () => {}); });

async function server() {
  const port = 20000 + Math.floor(Math.random() * 20000), seen = { frames: [], states: [], rejects: [] };
  const srv = c.makePictureServer(port, 'TD-test');
  await srv.start({ onFrame: (j) => seen.frames.push(j[3]), onState: (s) => seen.states.push(s), onReject: (w) => seen.rejects.push(w) });
  return { port, srv, seen };
}

test('맞는 인사 → 연결 · 옛 스크립트(인사 없이 그림)·틀린 값은 새 연결만 닫히고 지금 연결의 그림은 계속', async () => {
  c.setLinkToken(T)
  const { port, srv, seen } = await server()
  try {
    const a = await connect(port); a.write(Buffer.concat([hello(T), frame(1)]))
    assert.ok(await until(() => seen.frames.includes(1)))
    const old = await connect(port); old.write(frame(9))
    const bad = await connect(port); bad.write(hello('b'.repeat(64)))
    assert.ok(await until(() => seen.rejects.length === 2))
    assert.deepEqual(seen.rejects.sort(), ['bad-token', 'old-script'])
    a.write(frame(2))
    assert.ok(await until(() => seen.frames.includes(2)), '처음 연결은 그대로')
    assert.ok(!seen.frames.includes(9))
    assert.equal(srv.rejected().count, 2)
    const b = await connect(port); b.write(Buffer.concat([hello(T), frame(3)])) // 다시 켠 TD(맞는 값)는 넘겨받음
    assert.ok(await until(() => seen.frames.includes(3)))
    a.destroy(); old.destroy(); bad.destroy(); b.destroy()
  } finally { srv.stop(); c.setLinkToken(null) }
});

test('인사가 3초 안에 안 오면 닫음 · 비밀 값이 없으면(옛 실행) 예전처럼 받음', async () => {
  c.setLinkToken(T)
  const s1 = await server()
  try {
    const quiet = await connect(s1.port)
    assert.ok(await until(() => s1.seen.rejects.includes('no-hello'), 4500))
    quiet.destroy()
  } finally { s1.srv.stop(); c.setLinkToken(null) }
  const s2 = await server()
  try {
    const legacy = await connect(s2.port); legacy.write(frame(5))
    assert.ok(await until(() => s2.seen.frames.includes(5)))
    legacy.destroy()
    // 비밀 값이 없는 실행에 새 스크립트(인사 먼저)가 붙어도 받는다 — 인사는 걷어 냄(조각나 와도)
    const fresh = await connect(s2.port), h = hello('c'.repeat(64)), f = frame(6)
    fresh.write(h.subarray(0, 3)); await wait(30); fresh.write(Buffer.concat([h.subarray(3), f]))
    assert.ok(await until(() => s2.seen.frames.includes(6)))
    fresh.destroy()
  } finally { s2.srv.stop() }
});

test('비밀 값 파일: ~/Documents/Creative-Workstation/link-token, 64 hex, 켤 때마다 새 값 · 이상한 값은 설정 거절', () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cw-home-'))
  const a = writeLinkToken(home), b = writeLinkToken(home)
  assert.equal(a.file, tokenPath(home)); assert.match(a.token, /^[0-9a-f]{64}$/); assert.notEqual(a.token, b.token)
  assert.equal(fs.readFileSync(a.file, 'utf8'), b.token)
  assert.throws(() => c.setLinkToken('short'))
  assert.equal(c.checkHello(Buffer.from('CWH1')).result, 'wait')
});
