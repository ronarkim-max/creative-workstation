'use strict';
// 검토2 FX-03④: 도구 답 정직한 줄임 — 상한 안 · JSON이면 온전한 JSON + truncated · 글이면 끝에 [잘림] 한 줄. 등급: 단위.
const test = require('node:test');
const assert = require('node:assert/strict');
const { clipText } = require('./cm-clip.cjs');
test('clipText', () => {
  assert.equal(clipText('짧은 글', 1000), '짧은 글');
  assert.throws(() => clipText('x'.repeat(100), 10), /CLIP_MIN/); // 검토3 P2: 아주 작은 상한은 거절
  const big = JSON.stringify({ a: 'é"\\\n'.repeat(50000) });
  for (const lim of [100000, 5000, 1000]) {
    const t = clipText(big, lim);
    assert.ok(t.length <= lim, `${t.length} > ${lim}`);
    const j = JSON.parse(t); assert.equal(j.truncated.chars, big.length); assert.match(j.truncated.note, /지어내지/);
  }
  const tx = clipText('x'.repeat(5000), 1000);
  // 최상위 JSON 글·숫자도 JSON 분기 · extra는 맨 위에 따로
  const sj = JSON.parse(clipText(JSON.stringify('q'.repeat(5000)), 1000, { runId: 'run_1', status: 'ok' })); assert.equal(sj.runId, 'run_1'); assert.equal(sj.status, 'ok'); assert.ok(sj.truncated);
  const big2 = JSON.parse(clipText(big, 2000, { runId: 'r'.repeat(500), detail: { a: 'z'.repeat(3000) } })); assert.match(big2.runId, /…\(500자\)/); assert.ok(big2.detail.omitted);
  assert.ok(tx.length <= 1000); assert.match(tx, /\[잘림: /);
  const broken = '{"a": "' + 'y'.repeat(5000); // JSON 아님 → 글로
  assert.match(clipText(broken, 1000), /\[잘림: /);
  assert.equal(clipText(undefined, 1000), '');
  // 검토4 P2: 긴 키(5000자)·이스케이프가 늘어나는 키가 있어도 결과 ≤ limit
  for (const extra of [{ ['k'.repeat(5000)]: 1 }, { ['"'.repeat(400)]: 'v'.repeat(400), ['\u0001'.repeat(300)]: 2 }, Object.fromEntries(Array.from({ length: 300 }, (_, i) => [`key_${i}`, 'x'.repeat(250)]))]) {
    for (const lim of [1000, 1500, 5000]) {
      const t = clipText(JSON.stringify({ a: 'é'.repeat(9000) }), lim, extra);
      assert.ok(t.length <= lim, `${t.length} > ${lim}`); assert.ok(JSON.parse(t).truncated);
    }
  }
});
