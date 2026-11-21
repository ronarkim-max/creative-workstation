'use strict';
// TD-BACK-01: TouchDesigner가 계산한 값 → 앱(데스크톱). 단위(읽기 규칙) + real-socket(Tidewell 빌드 글이 TD에 넣는 진짜 send_back 글을
// python3로 돌려 진짜 UDP로 보내고, 이 파일의 진짜 받기 코드가 받음) + main 배선(가짜 ipcMain).
// 확인하지 못하는 것: 진짜 TouchDesigner의 Execute DAT가 그 글을 매 프레임 부르는지(real-app · PC).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const dgram = require('node:dgram');
const path = require('node:path');
const { execFile } = require('node:child_process');
const { decodeTdBack, createTdBack, setupTdBack, TD_BACK_PORT } = require('./td-back.cjs');

const osc = (address, value, tag = ',f') => {
  const pad = (s) => { const b = Buffer.from(`${s}\0`, 'ascii'); return Buffer.concat([b, Buffer.alloc((4 - (b.length % 4)) % 4)]); };
  const arg = Buffer.alloc(4); arg.writeFloatBE(value, 0);
  return Buffer.concat([pad(address), pad(tag), arg]);
};

test('읽기 규칙: /cw/td/<이름> ,f 하나만 · 이름 규칙 · 유한한 수 · 크기 · float32 잡음 없앰', () => {
  assert.deepEqual(decodeTdBack(osc('/cw/td/brightness', 0.73)), { name: 'brightness', value: 0.73 });
  assert.deepEqual(decodeTdBack(osc('/cw/td/low_2', -3.5)), { name: 'low_2', value: -3.5 });
  for (const bad of [osc('/cw/amount', 0.5), osc('/cw/td/Bad', 1), osc('/cw/td/1x', 1), osc('/cw/td/', 1), osc(`/cw/td/${'x'.repeat(33)}`, 1), osc('/cw/td/x', 1, ',i'), osc('/cw/td/x', NaN), osc('/cw/td/x', 2e6), osc('/cw/td/x', Infinity)]) {
    assert.equal(decodeTdBack(bad), null);
  }
  assert.equal(decodeTdBack(Buffer.concat([osc('/cw/td/x', 1), Buffer.alloc(4)])), null, '꼬리가 더 붙은 것');
  assert.equal(decodeTdBack(Buffer.alloc(200)), null);
  assert.equal(decodeTdBack('nope'), null);
  assert.equal(TD_BACK_PORT, 7414);
});

const listen = async () => {
  const back = createTdBack({ port: 0, flushMs: 20 });
  const batches = [];
  const r = await back.start((b) => batches.push(b));
  return { back, batches, port: r.port };
};
const waitFor = async (fn, ms = 3000) => { const t0 = Date.now(); while (!fn()) { if (Date.now() - t0 > ms) throw new Error('timeout'); await new Promise((r) => setTimeout(r, 10)); } };

test('모아 넘김: 같은 이름은 마지막 값 · 이름 32개까지 · 버린 것은 셈 · 멈추면 닫힘', async () => {
  const { back, batches, port } = await listen();
  const s = dgram.createSocket('udp4');
  const send = (b) => new Promise((r) => s.send(b, port, '127.0.0.1', r));
  await send(osc('/cw/td/motion', 0.1)); await send(osc('/cw/td/motion', 0.2)); await send(osc('/cw/td/brightness', 0.5)); await send(osc('/cw/td/BAD', 1));
  await waitFor(() => batches.length >= 1 && back.status().dropped >= 1);
  assert.deepEqual(batches.at(-1), { motion: 0.2, brightness: 0.5 });
  for (let i = 0; i < 40; i++) await send(osc(`/cw/td/n${i}`, i));
  await waitFor(() => back.status().received + back.status().dropped >= 43);
  assert.equal(back.status().names.length, 32, '이름 상한');
  const st = back.stop();
  assert.equal(st.status, 'stopped');
  assert.equal(back.status().listening, false);
  assert.equal(back.stop().status, 'not-listening');
  s.close();
});

test('real-socket: Tidewell TD 글(send_back)을 python3로 돌려 보낸 값을 데스크톱이 받음', async () => {
  const { back, batches, port } = await listen();
  const helper = path.join(__dirname, '..', 'integrations', 'tests', 'td_back_sender.py');
  const out = await new Promise((resolve, reject) => execFile('python3', ['-W', 'error::SyntaxWarning', helper, String(port), 'brightness=0.3125', 'motion=0.75', 'chapter=2', 'Nope=1', 'nan_x=nan'], { timeout: 20000 }, (e, so, se) => (e ? reject(new Error(`${e.message}\n${se}`)) : resolve(so))));
  assert.deepEqual(JSON.parse(out.trim()).sort(), ['brightness', 'chapter', 'motion'], 'TD 쪽 글이 규칙에 안 맞는 것은 안 보냄');
  await waitFor(() => Object.assign({}, ...batches).chapter !== undefined);
  assert.deepEqual(Object.assign({}, ...batches), { brightness: 0.3125, motion: 0.75, chapter: 2 });
  back.stop();
});

test('main 배선: cw:td-back-listen {on} 만 받음 · 켜면 묶음이 화면 채널로 · 끄면 닫힘', async () => {
  const handlers = {}; const sent = [];
  const ipcMain = { handle: (c, fn) => { handlers[c] = fn; } };
  const win = { isDestroyed: () => false, webContents: { send: (c, x) => sent.push([c, x]) } };
  setupTdBack({ ipcMain, window: () => win, assertTrustedFrame: (e) => { if (!e.ok) throw new Error('untrusted'); }, channels: { listen: 'cw:td-back-listen', push: 'cw:td-back' }, port: 0 });
  const h = handlers['cw:td-back-listen'];
  assert.throws(() => h({ ok: false }, { on: true }), /untrusted/);
  for (const bad of [null, [], { on: 1 }, { on: true, port: 1 }]) assert.throws(() => h({ ok: true }, bad), /td back listen/);
  const r = await h({ ok: true }, { on: true });
  assert.equal(r.status, 'listening'); assert.ok(r.port > 0);
  const s = dgram.createSocket('udp4');
  await new Promise((res) => s.send(osc('/cw/td/caustic', 0.25), r.port, '127.0.0.1', res));
  await waitFor(() => sent.length > 0);
  assert.deepEqual(sent[0], ['cw:td-back', { caustic: 0.25 }]);
  assert.equal((await h({ ok: true }, { on: false })).status, 'stopped');
  s.close();
});
