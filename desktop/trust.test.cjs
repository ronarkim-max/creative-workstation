'use strict';
// CW-207 신뢰 경계(마스터 플랜 P2): 화면(렌더러)이 부를 수 있는 데스크톱 기능 전부에 엉뚱한 값을 넣어도
//  - 모양 오류(TypeError/RangeError)로 거절하거나 "연결 안 됨" 같은 상태로 답하고,
//  - 멈추지 않고(2초 안), 전역 객체를 더럽히지 않으며(__proto__), 밖으로 아무것도 보내지 않는다(연결 전).
// 목록은 main.cjs가 IPC로 여는 이름과 같아야 한다 — 새 이름이 생기면 이 시험이 그 이름을 요구한다.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const adapters = require('./connections.cjs');

const mainSrc = fs.readFileSync(path.join(__dirname, 'main.cjs'), 'utf8');
const IPC_METHODS = [...mainSrc.matchAll(/\['cw:[\w-]+', '(\w+)'\]/g)].map((m) => m[1]);

const JUNK = [
  undefined, null, 0, -1, NaN, 'x', '', true, [], [1, 2],
  {}, { extra: 1 }, JSON.parse('{"__proto__":{"polluted":1}}'), { constructor: { prototype: { polluted: 1 } } },
  { path: '../../etc/passwd', par: 'x', value: 1 }, { path: 'C:\\Windows\\system32', value: 1 },
  { id: 'x'.repeat(100000), ops: [] }, { ops: new Array(5000).fill({}) },
];
const within = (p, ms) => Promise.race([Promise.resolve(p), new Promise((_, no) => setTimeout(() => no(new Error(`멈춤(${ms}ms)`)), ms).unref())]);

test('IPC 목록을 main.cjs에서 읽었고, 모두 connections.cjs에 있다', () => {
  assert.ok(IPC_METHODS.length >= 15, `IPC 이름을 못 읽음: ${IPC_METHODS.length}`);
  for (const m of IPC_METHODS) assert.equal(typeof adapters[m], 'function', `${m}이 connections.cjs에 없음`);
});

test('엉뚱한 값: 모양 오류로 거절하거나 상태로 답하고, 멈추지 않고, 전역을 더럽히지 않는다', async () => {
  const bad = [];
  for (const m of IPC_METHODS) {
    if (m === 'askLocalAI' || m === 'askLocalAIRoutes') continue; // 로컬 AI 서버로 HTTP를 보내는 것은 아래 따로
    for (const junk of JUNK) {
      try {
        const r = await within(adapters[m](junk), 2000);
        if (!r || typeof r !== 'object' || typeof r.status !== 'string') bad.push(`${m}(${JSON.stringify(junk)?.slice(0, 40)}) → 상태 없는 답 ${JSON.stringify(r)?.slice(0, 60)}`);
        else if (!['not-connected', 'not-listening', 'off', 'stopped', 'refused', 'rejected', 'blocked'].includes(r.status)) bad.push(`${m}(${JSON.stringify(junk)?.slice(0, 40)}) → 받아들임: ${r.status}`);
      } catch (e) {
        if (!(e instanceof TypeError || e instanceof RangeError)) bad.push(`${m}(${JSON.stringify(junk)?.slice(0, 40)}) → ${e?.constructor?.name}: ${e?.message?.slice(0, 80)}`);
      }
    }
  }
  assert.equal({}.polluted, undefined, '전역 Object가 더럽혀짐');
  assert.deepEqual(bad, []);
});

test('로컬 AI: 엉뚱한 요청은 보내기 전에 거절(모양 오류)', async () => {
  for (const m of ['askLocalAI', 'askLocalAIRoutes']) for (const junk of [null, 'x', {}, { instruction: 1 }, { instruction: 'x'.repeat(100000), parameters: [] }]) {
    await assert.rejects(within(Promise.resolve().then(() => adapters[m](junk)), 2000), (e) => e instanceof TypeError || e instanceof RangeError, `${m}(${JSON.stringify(junk)?.slice(0, 30)})`);
  }
});
