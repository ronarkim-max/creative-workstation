'use strict';
// EMBED-TO-TD-01: 내장 Blender 장면 렌더(화면이 준 그림)가 바깥 Blender 다리 그림과 같은 길(CWB1 → TD from_blender · 같은 스위치 · 같은 장 수)로 간다.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const net = require('node:net');
const adapters = require('./connections.cjs');

const rgba = (w, h, f) => new Uint8Array(w * h * 4).fill(f);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const connect = (port) => new Promise((ok) => { const c = net.connect(port, '127.0.0.1', () => ok(c)); });
const rawFrame = (w, h, fill) => { const body = Buffer.alloc(4 + w * h * 4, fill); body.writeUInt16BE(w, 0); body.writeUInt16BE(h, 2); const head = Buffer.alloc(8); Buffer.from('CWR1').copy(head); head.writeUInt32BE(body.length, 4); return Buffer.concat([head, body]); };

test('EMBED-TO-TD-01: 내장 장면 그림 → CWB1(같은 모양) · 같은 보낸 장 수 · 꺼짐/안 붙음/바깥 Blender가 보내는 중은 그렇다고 말함 · 틀린 그림은 거절', async () => {
  assert.throws(() => adapters.blenderToTd({ on: true, picture: { width: 8, height: 8, rgba: rgba(8, 8, 1) } }));
  assert.throws(() => adapters.blenderToTd({ on: true, picture: { width: 32, height: 18, rgba: rgba(32, 17, 1) } }));
  assert.throws(() => adapters.blenderToTd({ on: true, picture: { width: 32, height: 18, rgba: rgba(32, 18, 1), x: 1 } }));
  assert.throws(() => adapters.blenderToTd({ on: true, extra: 1 }));
  assert.equal(adapters.blenderToTd({ on: true }).status, undefined, '스위치만 물으면 예전 답 그대로');
  assert.equal(adapters.blenderToTd({ on: true, picture: { width: 32, height: 18, rgba: rgba(32, 18, 1) } }).status, 'not-connected');

  const got = [];
  await adapters.startTdPicture(() => {}); await adapters.startBlenderPicture(() => {});
  const td = await connect(7421); td.on('data', (d) => got.push(d));
  await wait(60);
  const before = adapters.blenderToTd({ on: true });
  const r = adapters.blenderToTd({ on: true, picture: { width: 32, height: 18, rgba: rgba(32, 18, 6) } });
  assert.equal(r.status, 'sent'); assert.equal(r.sent, before.sent + 1, '바깥 Blender 그림과 같은 보낸 장 수');
  await wait(120);
  const b = Buffer.concat(got);
  assert.equal(b.toString('ascii', 0, 4), 'CWB1'); assert.equal(b.readUInt32BE(4), 4 + 32 * 18 * 4);
  assert.equal(b.readUInt16BE(8), 32); assert.equal(b.readUInt16BE(10), 18); assert.equal(b[12], 6); assert.equal(b[b.length - 1], 6);

  got.length = 0;
  const off = adapters.blenderToTd({ on: false, picture: { width: 32, height: 18, rgba: rgba(32, 18, 7) } });
  assert.equal(off.status, 'off'); assert.equal(off.on, false); await wait(80); assert.equal(Buffer.concat(got).length, 0, '꺼지면 안 감');

  // 바깥 Blender 다리가 그림을 보내는 중이면 그 그림이 from_blender를 쥠(내장 그림은 안 보냄 — 서로 덮지 않게)
  const bl = await connect(7422); await wait(60);
  bl.write(rawFrame(32, 18, 9)); await wait(150);
  got.length = 0;
  assert.equal(adapters.blenderToTd({ on: true, picture: { width: 32, height: 18, rgba: rgba(32, 18, 3) } }).status, 'external');
  await wait(80); assert.ok(!Buffer.concat(got).includes(Buffer.from([3, 3, 3, 3, 3, 3, 3, 3])), '내장 그림 바이트가 TD로 가지 않음');

  adapters.blenderToTd({ on: true });
  const c1 = new Promise((r2) => td.on('close', r2)), c2 = new Promise((r2) => bl.on('close', r2));
  adapters.stopTdPicture(); adapters.stopBlenderPicture(); await Promise.all([c1, c2]);
});
