'use strict';
// RT-TDR-01: 앱을 켤 때의 CW_RT_OFF·CW_RT_FORCE를 글로만 넘김(믿는 화면만 · 길이 자름 · 다른 환경 변수는 안 넘김)
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { rtDebugFromEnv, wire } = require('./rt-debug.cjs');
test('환경 변수 → 글 둘만', () => {
  assert.deepEqual(rtDebugFromEnv({ CW_RT_OFF: 'vpl,water', CW_RT_FORCE: 'safe', PATH: '/x', HOME: '/h' }), { off: 'vpl,water', force: 'safe' });
  assert.deepEqual(rtDebugFromEnv({}), { off: '', force: '' }); assert.deepEqual(rtDebugFromEnv(null), { off: '', force: '' });
  assert.equal(rtDebugFromEnv({ CW_RT_OFF: 'x'.repeat(500) }).off.length, 200);
});
test('처리기: 믿는 화면 검사 뒤에만 답', () => {
  const h = {}; let checked = 0;
  wire({ handle: (c, f) => { h[c] = f; } }, (e) => { checked++; if (!e.ok) throw new Error('untrusted'); }, () => ({ CW_RT_OFF: 'relief' }));
  assert.throws(() => h['cw:rt-debug']({ ok: false }));
  assert.deepEqual(h['cw:rt-debug']({ ok: true }), { off: 'relief', force: '' }); assert.equal(checked, 2);
});
