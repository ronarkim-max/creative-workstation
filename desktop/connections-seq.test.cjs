'use strict';
// SEQ-OUT-01: 시퀀서 출력 데스크톱 쪽 — 모양 다시 검사 · OSC 바이트 · 진짜 UDP로 받기 · FUDI 글 · Pd는 결합 전이라 지어내지 않음
const { test } = require('node:test');
const assert = require('node:assert/strict');
const dgram = require('node:dgram');
const seq = require('./connections-seq.cjs');

test('OSC 바이트: 주소 · ,ff · float32 BE', () => {
  const b = seq.encodeSeqOsc('/cw/seq/note', [60, 127]);
  assert.equal(b.length % 4, 0);
  assert.equal(b.subarray(0, 12).toString('ascii').replace(/\0+$/, ''), '/cw/seq/note');
  assert.equal(b.subarray(16, 19).toString('ascii'), ',ff');
  assert.equal(b.readFloatBE(b.length - 8), 60);
  assert.equal(b.readFloatBE(b.length - 4), 127);
});

test('FUDI 글은 화면(seq-out.ts)과 같은 모양', () => {
  assert.equal(seq.encodeFudi('/cw/seq/pitch', [60, 0.1234567]), 'cw/seq/pitch 60 0.123457;\n');
});

test('화면을 믿지 않음: 주소·숫자·개수·열쇠·대상 거절', async () => {
  const bad = [undefined, null, [], {}, { target: 'touchdesigner' }, { target: 'nope', messages: [{ address: '/cw/seq/a', args: [1] }] },
    { target: 'max', messages: [] }, { target: 'max', messages: [{ address: '/cw/amount', args: [1] }] }, { target: 'max', messages: [{ address: '/cw/seq/A', args: [1] }] },
    { target: 'max', messages: [{ address: '/cw/seq/a', args: [] }] }, { target: 'max', messages: [{ address: '/cw/seq/a', args: [1, 2, 3, 4, 5] }] },
    { target: 'max', messages: [{ address: '/cw/seq/a', args: [Infinity] }] }, { target: 'max', messages: [{ address: '/cw/seq/a', args: [2e6] }] },
    { target: 'max', messages: [{ address: '/cw/seq/a', args: [1], extra: 1 }] }, { target: 'max', messages: Array.from({ length: 65 }, () => ({ address: '/cw/seq/a', args: [1] })) },
    { target: 'max', messages: [{ address: '/cw/seq/a', args: [1] }], host: 'evil' }];
  for (const b of bad) await assert.rejects(seq.streamSeq(b));
});

test('Pd는 결합 전: 보낸 척하지 않고 no-adapter', async () => {
  const r = await seq.streamSeq({ target: 'pd', messages: [{ address: '/cw/seq/a', args: [1] }] });
  assert.equal(r.status, 'no-adapter');
  assert.equal(r.count, 0);
});

test('진짜 UDP: TD 포트(7401)로 순서대로 도착', async () => {
  const sock = dgram.createSocket('udp4');
  const got = [];
  await new Promise((res, rej) => { sock.once('error', rej); sock.bind(seq.SEQ_PORTS.touchdesigner, '127.0.0.1', res); });
  const done = new Promise((res) => sock.on('message', (m) => { got.push(m); if (got.length === 3) res(); }));
  try {
    const r = await seq.streamSeq({ target: 'touchdesigner', messages: [{ address: '/cw/seq/gate', args: [1] }, { address: '/cw/seq/pitch', args: [60] }, { address: '/cw/seq/gate', args: [0] }] });
    assert.equal(r.status, 'streamed-unconfirmed');
    await Promise.race([done, new Promise((_r, j) => setTimeout(() => j(new Error('UDP 안 옴')), 2000))]);
    assert.deepEqual(got.map((b) => b.readFloatBE(b.length - 4)), [1, 60, 0]);
  } finally { sock.close(); seq.closeSeqStream(); }
});

test('WORLD-TIME-01: 월드 타임라인 주소(/cw/world/seconds·beat·bpm·playing)는 보내고, 그 밖의 /cw/world/…·다른 주소는 거절', async () => {
  const sock = dgram.createSocket('udp4');
  const got = [];
  await new Promise((res, rej) => { sock.once('error', rej); sock.bind(seq.SEQ_PORTS.max, '127.0.0.1', res); });
  const done = new Promise((res) => sock.on('message', (m) => { got.push(m); if (got.length === 4) res(); }));
  try {
    const r = await seq.streamSeq({ target: 'max', messages: [{ address: '/cw/world/seconds', args: [2.5] }, { address: '/cw/world/beat', args: [5] }, { address: '/cw/world/bpm', args: [120] }, { address: '/cw/world/playing', args: [1] }] });
    assert.equal(r.status, 'streamed-unconfirmed'); assert.equal(r.count, 4);
    await Promise.race([done, new Promise((_r, j) => setTimeout(() => j(new Error('UDP 안 옴')), 2000))]);
    assert.deepEqual(got.map((b) => b.toString('ascii', 0, b.indexOf(0))), ['/cw/world/seconds', '/cw/world/beat', '/cw/world/bpm', '/cw/world/playing']);
    assert.deepEqual(got.map((b) => b.readFloatBE(b.length - 4)), [2.5, 5, 120, 1]);
    for (const address of ['/cw/world/other', '/cw/world', '/cw/world/seconds/x', '/cw/amount'])
      await assert.rejects(seq.streamSeq({ target: 'max', messages: [{ address, args: [1] }] }), /address must be/);
  } finally { sock.close(); seq.closeSeqStream(); }
});
