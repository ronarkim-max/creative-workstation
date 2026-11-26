'use strict';
// 검토2 FX-03④: 도구 답 정직한 줄임 — 상한 안 · JSON이면 온전한 JSON + truncated · 글이면 끝에 [잘림] 한 줄. 등급: 단위.
const test = require('node:test');
const assert = require('node:assert/strict');
const { clipText } = require('./cm-clip.cjs');
test('clipText', () => {
  assert.equal(clipText('짧은 글', 100), '짧은 글');
  const big = JSON.stringify({ a: 'é"\\\n'.repeat(50000) });
  for (const lim of [100000, 5000, 1000]) {
    const t = clipText(big, lim);
    assert.ok(t.length <= lim, `${t.length} > ${lim}`);
    const j = JSON.parse(t); assert.equal(j.truncated.chars, big.length); assert.match(j.truncated.note, /지어내지/);
  }
  const tx = clipText('x'.repeat(5000), 1000);
  assert.ok(tx.length <= 1000); assert.match(tx, /\[잘림: /);
  const broken = '{"a": "' + 'y'.repeat(5000); // JSON 아님 → 글로
  assert.match(clipText(broken, 1000), /\[잘림: /);
  assert.equal(clipText(undefined, 10), '');
});
