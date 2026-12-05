'use strict';
// DESIGN-VERIFY-02: Max 담당의 설계를 패치 구조로 확인 — 실 Max 답 꼴({boxes:[{box:{maxclass,varname}}], lines:[{patchline:{source:[id,n],destination:[id,n]}}]})
const test = require('node:test');
const assert = require('node:assert/strict');
const { maxVerifyDesign, readMaxChecks } = require('./max-verify.cjs');
const box = (v) => ({ box: { maxclass: 'newobj', varname: v, patching_rect: [0, 0, 10, 10] } });
const line = (a, b) => ({ patchline: { source: [a, 0], destination: [b, 0] } });
const patch = (wires) => JSON.stringify({ boxes: ['cwai_udp', 'cwai_route', 'cwai_mtof', 'cwai_sine', 'cwai_dac'].map(box), lines: wires.map(([a, b]) => line(a, b)) });
const hubOf = (text) => async (b) => { assert.equal(b.tool, 'get_objects_in_patch'); return { ok: true, text }; };
const CK = [{ part: 'Max는 베이스 음높이를 따라 사인파', path: ['cwai_udp', 'cwai_route', 'cwai_mtof', 'cwai_sine', 'cwai_dac'] }];

test('사슬이 다 이어졌으면 구조로 확인(소리는 못 잼이라고 밝힘)', async () => {
  const r = await maxVerifyDesign(hubOf(patch([['cwai_udp', 'cwai_route'], ['cwai_route', 'cwai_mtof'], ['cwai_mtof', 'cwai_sine'], ['cwai_sine', 'cwai_dac']])), CK);
  assert.equal(r.ok, true); assert.equal(r.kind, 'structure'); assert.match(r.results[0].text, /소리는 못 잼/);
});
test('한 칸 안 이어졌으면 어디가 끊겼는지 · 없는 상자도', async () => {
  const r = await maxVerifyDesign(hubOf(patch([['cwai_udp', 'cwai_route'], ['cwai_route', 'cwai_mtof'], ['cwai_sine', 'cwai_dac']])), CK);
  assert.equal(r.ok, false); assert.match(r.results[0].text, /cwai_mtof → cwai_sine 연결이 없어요/);
  const z = await maxVerifyDesign(hubOf(patch([])), [{ part: 'x', path: ['cwai_udp', 'cwai_nope'] }]);
  assert.match(z.results[0].text, /없는 상자: cwai_nope/);
});
test('패치를 못 읽으면 설계 판정 안 함 · 약속 모양 검사', async () => {
  const r = await maxVerifyDesign(async () => ({ ok: true, text: 'error' }), CK);
  assert.equal(r.ok, false); assert.equal(r.results.length, 0); assert.match(r.why, /설계 판정 안 함/);
  assert.match(readMaxChecks([{ part: 'x', path: ['a'] }]).error, /2~16/);
  assert.match(readMaxChecks([{ part: 'x', path: ['a;rm', 'b'] }]).error, /varname/);
});
