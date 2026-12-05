// CW-BUS-01: 모든 프로그램이 이름 붙은 값을 주고받음 — 보낸 곳을 뺀 모두에게 · TD·Max는 진짜 UDP · Blender는 가짜 사이드카 · Pd는 화면 묶음. 등급: unit + 진짜 소켓.
const test = require('node:test');
const assert = require('node:assert/strict');
const dgram = require('node:dgram');
const { createBus, encodeBus, decodeBus, BUS_RULES } = require('./cw-bus.cjs');

test('OSC 한 수 읽기·쓰기: /cw/bus/<이름> ,f · 이름 규칙·크기·유한한 수가 아니면 버림', () => {
  assert.deepEqual(decodeBus(encodeBus('growth', 0.25)), { name: 'growth', value: 0.25 });
  assert.equal(decodeBus(encodeBus('a', 1).fill(0, 0, 4)), null);
  assert.throws(() => encodeBus('Bad', 1)); assert.throws(() => encodeBus('x', NaN));
  const i = Buffer.concat([Buffer.from('/cw/bus/k\0\0\0', 'ascii'), Buffer.from(',i\0\0', 'ascii'), Buffer.from([0, 0, 0, 7])]);
  assert.deepEqual(decodeBus(i), { name: 'k', value: 7 });
});

test('나눠 주기: Pd 값 → TD·Max·Blender(보낸 Pd에는 안 돌려줌) · Blender 값 → Pd 화면 · 같은 값은 다시 안 보냄', async () => {
  const sets = [], screens = [];
  let outs = { bloom: 0.5 };
  const bus = createBus({ dgram: { createSocket: () => ({ on() {}, bind() {}, send() {}, close() {} }) }, blender: async (set) => { sets.push(set); const r = { ok: true, out: outs }; outs = {}; return r; }, toScreen: (b) => screens.push(b), setInterval: () => 0, clearInterval: () => {} });
  bus.start();
  assert.deepEqual(bus.put({ growth: 0.3 }, 'pd'), ['growth']);
  assert.deepEqual(bus.put({ growth: 0.3 }, 'pd'), []); // 같은 값
  await bus.blenderTick(0);
  assert.deepEqual(sets[0], { growth: 0.3 });
  bus.flush();
  assert.deepEqual(screens, [{ bloom: 0.5 }]); // Pd는 자기 growth를 안 받고 Blender의 bloom만
  await bus.blenderTick(1);
  assert.deepEqual(sets[1], {}); // Blender는 제 bloom을 되받지 않음
  assert.deepEqual(bus.snapshot(), { growth: { value: 0.3, from: 'pd' }, bloom: { value: 0.5, from: 'blender' } });
  assert.deepEqual(bus.put({ Bad: 1, ok: Infinity, z: 2e7 }, 'pd'), []);
  bus.stop();
});

test('Blender 장면이 없으면 값은 남겨 두고 쉬었다 다시(지어내지 않음)', async () => {
  let n = 0;
  const bus = createBus({ dgram: { createSocket: () => ({ on() {}, bind() {}, send() {}, close() {} }) }, blender: async (set) => { n++; return n === 1 ? { ok: false, error: '먼저 open' } : { ok: true, out: {}, got: set }; }, setInterval: () => 0, clearInterval: () => {} });
  bus.start(); bus.put({ x: 1 }, 'td');
  await bus.blenderTick(0); assert.match(bus.status().lastError, /먼저 open/);
  await bus.blenderTick(500); assert.equal(n, 1); // 쉬는 중
  await bus.blenderTick(5000); assert.equal(n, 2);
  bus.stop();
});

test('진짜 UDP: TD가 7430으로 보낸 값이 Max(7405)로 가고 TD(7431)로는 안 돌아감', async (t) => {
  const bus = createBus({ setInterval, clearInterval });
  bus.start();
  const max = dgram.createSocket('udp4'), td = dgram.createSocket('udp4');
  const got = { max: [], td: [] };
  await new Promise((r) => max.bind(7405, '127.0.0.1', r)).catch(() => null);
  await new Promise((r) => td.bind(7431, '127.0.0.1', r)).catch(() => null);
  max.on('message', (m) => got.max.push(decodeBus(m))); td.on('message', (m) => got.td.push(decodeBus(m)));
  const s = dgram.createSocket('udp4');
  await new Promise((r) => s.send(encodeBus('wriggle', 0.75), 7430, '127.0.0.1', r));
  await new Promise((r) => setTimeout(r, 150));
  bus.stop(); s.close(); max.close(); td.close();
  assert.deepEqual(got.max, [{ name: 'wriggle', value: 0.75 }]);
  assert.deepEqual(got.td, []);
});

test('AI 규칙: 네 프로그램 보내기·받기 방법이 모두 적혀 있음', () => {
  for (const w of ['7430', '7431', '7432', '[udpreceive 7405]', '[s cw_out_<name>]', '[r cw_bus_<name>]', 'scene["cw_bus_<name>"]', 'cw_out_<name>']) assert.ok(BUS_RULES.includes(w), w);
});

test('검토 반영: 한 이름 = 처음 보낸 프로그램 하나(다른 프로그램이 같은 이름을 쓰면 버림 — 되먹임 고리 없음)', () => {
  const bus = createBus({ dgram: { createSocket: () => ({ on() {}, bind() {}, send() {}, close() {} }) }, setInterval: () => 0, clearInterval: () => {} });
  bus.start();
  assert.deepEqual(bus.put({ x: 1 }, 'td'), ['x']);
  assert.deepEqual(bus.put({ x: 2 }, 'blender'), []);
  assert.deepEqual(bus.put({ x: 3 }, 'td'), ['x']);
  bus.stop();
});
