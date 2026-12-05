'use strict';
// FX-15 7차: 시험 도우미 orderRace(desktop/test-order-race.cjs)의 실패 길 — A가 lock을 못 잡거나 잠금 API가 거절하면 **시간 한도 안에 분명히 실패**하고
// 처리 안 된 거절(unhandledRejection)을 남기지 않는다. (6차까지: 첫 aHeld 기다림에 한도가 없어 시험 전체 시간 한도까지 매달림 · p.then에 거부 처리가 없음 — Codex 2차)
const test = require('node:test');
const assert = require('node:assert');
const { orderRace } = require('./test-order-race.cjs');

const unhandled = [];
process.on('unhandledRejection', (e) => unhandled.push(e));
const tick = () => new Promise((r) => setTimeout(r, 30));
const srv = () => ({ callTool: async () => ({ ok: true }) });

test('A가 lock을 끝내 못 잡음(acquireAll이 안 끝남) → aHeld가 한도 안에 이유와 함께 거절', async () => {
  const locks = { acquireAll: () => new Promise(() => {}), acquire: () => new Promise(() => {}) };
  const o = orderRace(locks, srv(), { gateMs: 200 });
  void locks.acquireAll(['pd'], 'A');
  const t = Date.now();
  await assert.rejects(o.aHeld, /200ms 안에 A가 lock을 잡지 못함/);
  assert.ok(Date.now() - t < 1500);
  o.restore();
});

test('잠금 API가 거절(reject) → aHeld가 그 이유로 거절 · 처리 안 된 거절 없음', async () => {
  const locks = { acquireAll: () => Promise.reject(new Error('broker down')), acquire: () => Promise.reject(new Error('broker down')) };
  const o = orderRace(locks, srv(), { gateMs: 2000 });
  locks.acquireAll(['pd'], 'A').catch(() => {}); // 부른 쪽(시험 대상)은 제 거절을 제가 받음
  await assert.rejects(o.aHeld, /A의 lock 요청이 거절됨: broker down/);
  await tick();
  assert.deepStrictEqual(unhandled, []);
  o.restore();
});

test('B의 lock 요청이 거절돼도 bAnswered가 그 거절을 답으로 받음(문이 열림) · 처리 안 된 거절 없음', async () => {
  let n = 0;
  const locks = {
    acquireAll: (list, holder) => (n++ === 0 ? Promise.resolve({ ok: true, resources: ['pd'] }) : Promise.reject(new Error('locked out'))),
    acquire: () => Promise.reject(new Error('locked out')),
  };
  const o = orderRace(locks, srv(), { hold: 'answered', gateMs: 2000 });
  await locks.acquireAll(['pd'], 'A');
  await o.aHeld;
  locks.acquireAll(['pd'], 'B').catch(() => {});
  const a = await o.bAnswered;
  assert.strictEqual(a.ok, false);
  assert.match(String(a.error), /locked out/);
  await tick();
  assert.deepStrictEqual(unhandled, []);
  o.restore();
});
