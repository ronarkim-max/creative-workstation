'use strict';
// PICK-APPS-01: 고르기 검사·빠른 확인·Claude에게 주는 글
const test = require('node:test');
const assert = require('node:assert/strict');
const { normalizeApps, checkApps, appsNote } = require('./ai-apps.cjs');

test('normalizeApps: undefined = 알아서 · 정해진 순서로 · 겹침·모르는 이름·배열 아님은 거절 · 빈 목록 = 앱 안만', () => {
  assert.equal(normalizeApps(undefined), undefined);
  assert.deepEqual(normalizeApps(['max', 'blender']), ['blender', 'max']);
  assert.deepEqual(normalizeApps([]), []);
  for (const bad of [['x'], ['td', 'td'], 'td', null, [1]]) assert.throws(() => normalizeApps(bad), /apps must be/);
});

test('checkApps: Blender 장면 없음 · Pd 없음 · 고르지 않은 앱은 묻지 않음', async () => {
  const asked = [];
  const r = await checkApps({ car: { status: () => ({ kind: 'exe', state: 'ready', opened: null }) }, pd: null, ensure: async (t) => { asked.push(t); return { ok: true }; } }, ['blender', 'pd', 'td']);
  assert.match(r.blender.why, /열린 3D 장면이 없어요/);
  assert.equal(r.pd.ok, false);
  assert.equal(r.td.ok, true);
  assert.equal(r.max, undefined);
  assert.deepEqual(asked, ['td']);
});

test('appsNote: 고른 것 · 뺀 것을 그대로 · 바깥 앱 없음도 말함', () => {
  assert.equal(appsNote(undefined), null);
  assert.match(appsNote(['td']), /use this time: TouchDesigner\. The person chose NOT to use: Blender, Pure Data, Max/);
  assert.match(appsNote([]), /none outside Renat Table/);
  assert.doesNotMatch(appsNote(['blender', 'td', 'pd', 'max']), /NOT/);
});
