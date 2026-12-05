// LONG-BUILD-01 · SKILL-AUTO-01 · QUALITY-FIRST-01: 긴 짓기는 남은 시간 동안 다듬기 차례를 되풀이(앞 답만 이어 붙임) · 사용 한도·사람 멈춤이면 거기서
// 앞 결과로 끝냄 · 보통 짓기(totalMs 없음)는 다듬지 않음 · 요청 글에 맞는 스킬만 붙임. 등급: 가짜 runner·가짜 시계.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createParts, partSystem, LIMIT_RX } = require('./ai-parallel.cjs');
const skills = require('./ai-skills.cjs');

const STOP = 'AI 부르기를 사람이 멈췄어요';
function rig({ failAt = null, failWith = '', callMs = 20 * 60000 } = {}) {
  let clock = 0; const calls = [];
  const runner = () => async (id, body, mcp, opts) => {
    calls.push({ msgs: body.messages, deepMs: opts.deepMs });
    if (failAt !== null && calls.length === failAt) throw new Error(failWith);
    clock += Math.min(callMs, opts.deepMs);
    return { message: { content: JSON.stringify({ needed: true, summary: `판 ${calls.length}`, built: [`CW_v${calls.length}`] }) } };
  };
  const parts = createParts({ runner, prepare: async () => ({ used: true, finish: async () => ({ writes: { blender: calls.length } }) }), now: () => clock, stoppedText: STOP });
  return { parts, calls };
}

test('보통 짓기(totalMs 없음): 부름 하나 · 다듬기 없음', async () => {
  const { parts, calls } = rig();
  const r = await parts.ask({ app: 'blender', request: '파란 공', deepMs: 2700000 });
  assert.equal(r.status, 'done'); assert.equal(calls.length, 1); assert.equal(r.rounds, undefined);
});
test('긴 짓기 3시간: 차례마다 남은 시간 안(한 부름 ≤45분) · 앞 답만 이어 붙임 · 마지막 판이 결과', async () => {
  const { parts, calls } = rig({ callMs: 20 * 60000 });
  const r = await parts.ask({ app: 'blender', request: '파란 공', deepMs: 2700000, totalMs: 3 * 3600000 });
  assert.equal(r.status, 'done');
  assert.ok(calls.length >= 8, `차례 ${calls.length}`);
  assert.equal(r.rounds, calls.length - 1);
  for (const c of calls) assert.ok(c.deepMs <= 2700000 && c.deepMs >= 60000);
  const last = calls[calls.length - 1].msgs;
  assert.equal(last.length, 4); assert.match(last[3].content, /REFINE ROUND/); assert.match(last[2].content, new RegExp(`판 ${calls.length - 1}`));
  assert.equal(JSON.parse(r.content).summary, `판 ${calls.length}`);
});
test('사용 한도에 닿으면 멈추고 앞 판을 결과로(limitHit) — 다시 부르지 않음', async () => {
  const { parts, calls } = rig({ failAt: 3, failWith: 'Claude 실패(끝 코드 1): Claude AI usage limit reached|1796500000' });
  const r = await parts.ask({ app: 'blender', request: '파란 공', deepMs: 2700000, totalMs: 6 * 3600000 });
  assert.equal(r.status, 'done'); assert.equal(r.limitHit, true); assert.equal(calls.length, 3); assert.equal(r.rounds, 1);
  assert.equal(JSON.parse(r.content).summary, '판 2');
});
test('다듬는 중 사람이 멈추면 앞 판을 결과로(실패 아님)', async () => {
  const { parts } = rig({ failAt: 2, failWith: STOP });
  const r = await parts.ask({ app: 'blender', request: '파란 공', deepMs: 2700000, totalMs: 3600000 * 2 });
  assert.equal(r.status, 'done'); assert.equal(r.stoppedEarly, true); assert.equal(JSON.parse(r.content).summary, '판 1');
});
test('totalMs 범위: deepMs보다 짧거나 6시간 넘으면 거절', async () => {
  const { parts } = rig();
  await assert.rejects(parts.ask({ app: 'blender', request: 'x', deepMs: 600000, totalMs: 300000 }), /totalMs/);
  await assert.rejects(parts.ask({ app: 'blender', request: 'x', deepMs: 600000, totalMs: 7 * 3600000 }), /totalMs/);
});
test('한도 글 알아봄', () => {
  for (const t of ['Claude AI usage limit reached|123', "5-hour limit reached ∙ resets 3am", 'You have hit your limit', 'rate_limit_error']) assert.match(t, LIMIT_RX);
  assert.doesNotMatch('Claude가 300초 안에 답하지 않았어요', LIMIT_RX);
});

test('SKILL-AUTO-01: 요청 글에 맞는 스킬만 — 늘 붙임(조명·재질) + 하늘·파편·움직임 · 다른 프로그램 스킬은 안 붙음', () => {
  const req = '파란 하늘 위에 무지개색 파편 1000개 이상이 천천히 이동하는 입체 조형물';
  assert.deepEqual(skills.pick('blender', req), ['blender-lighting-lookdev', 'blender-pbr-materials', 'blender-geometry-nodes', 'blender-time-of-day', 'blender-animation']);
  assert.deepEqual(skills.pick('blender', '빨간 공'), ['blender-lighting-lookdev', 'blender-pbr-materials']);
  assert.deepEqual(skills.pick('td', '파편에 글리치 효과'), ['td-fundamentals', 'td-pops', 'td-glsl']);
  assert.deepEqual(skills.pick('pd', 'x'), ['pure-data']);
  const t = skills.skillText('blender', req);
  assert.match(t, /### skill: blender-lighting-lookdev/); assert.match(t, /### skill: blender-geometry-nodes/);
  assert.doesNotMatch(t, /르네트 사본/); assert.doesNotMatch(t, /^name: /m); assert.match(t, /NOT available here/);
  assert.ok(t.length <= skills.MAX_CHARS + 2000);
  const sys = partSystem('blender', req);
  assert.match(sys, /QUALITY FIRST/); assert.match(sys, /REFERENCE KNOWLEDGE/); assert.match(sys, /LOOK QUALITY/);
  assert.doesNotMatch(partSystem('pd', req), /blender-lighting/);
});
test('SKILL-AUTO-01: 스킬 폴더가 없으면 조용히 빈 글(짓기는 그대로)', () => {
  assert.equal(skills.skillText('blender', 'x', { dir: null }), '');
  assert.equal(skills.skillText('blender', 'x', { dir: '/nope', read: () => { throw new Error('x'); } }), '');
});
