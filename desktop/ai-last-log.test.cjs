// AI-LAST-LOG-01: 계획 부름 기록(문서\Creative-Workstation\logs\ai-last.json) — 요청 요약·날 답·모양 검사·MCP 기록 · 최근 5개 · 비밀 가림 · 기록 실패에도 부름은 그대로.
// 등급: 진짜 파일(임시 폴더) · 가짜 부름.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { createAiLastLog, scrub, shapeCheck } = require('./ai-last-log.cjs');

const graph = { nodes: [{ id: 'node-result' }], kinds: [{ kind: 'expr' }], world: { apps: [{ app: 'max', connected: true, sendTargets: [{}] }] }, build: { apps: [{ app: 'max', ready: true }], required: ['max'] } };
const sendOnly = JSON.stringify({ summary: 's', steps: [{ add: 'expr', as: 'a' }, { send: { app: 'max', from: '$a.out', path: '/obj-7' } }] });

test('기록: 요청 요약(그래프 전문 아님)·날 답·모양 검사(required 앱 단계 빠짐)·MCP 기록', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cw-ailog-'));
  const log = createAiLastLog({ dir: () => path.join(dir, 'logs'), mcpLast: () => ({ used: true, servers: { max: { ok: true, why: '' } }, calls: 0, tools: [], writes: { max: 0 } }) });
  const r = await log.wrap({ instruction: '숨 쉬는 표면이 Max 사인파를', graph, feedback: null }, async () => ({ model: 'cli:claude', content: sendOnly }));
  assert.equal(r.content, sendOnly); // 부름 답은 그대로
  const j = JSON.parse(fs.readFileSync(path.join(dir, 'logs', 'ai-last.json'), 'utf8'));
  assert.equal(j.calls.length, 1);
  const e = j.calls[0];
  assert.equal(e.model, 'cli:claude'); assert.equal(e.raw, sendOnly);
  assert.deepEqual(e.request.graph.build, { apps: [{ app: 'max', ready: true }], required: ['max'] });
  assert.equal(e.request.graph.nodes, 1); assert.ok(!('graph' in e.request.graph), '그래프 전문은 남기지 않음');
  assert.deepEqual(e.check.missing, ['max']); assert.deepEqual(e.check.sendsTo, { max: 1 }); assert.equal(e.check.kinds.send, 1);
  assert.equal(e.mcp.servers.max.ok, true); assert.equal(e.mcp.calls, 0);
});

test('최근 5개만(오래된 것부터 버림) · 오류도 기록하고 오류는 그대로 던짐', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cw-ailog-'));
  const log = createAiLastLog({ dir: () => dir });
  for (let i = 0; i < 7; i++) await log.wrap({ instruction: `부름 ${i}`, graph: {}, feedback: null }, async () => ({ model: 'm', content: '{}' }));
  await assert.rejects(log.wrap({ instruction: '실패', graph: {}, feedback: null }, async () => { throw new Error('AI 답 없음'); }), /AI 답 없음/);
  const j = JSON.parse(fs.readFileSync(path.join(dir, 'ai-last.json'), 'utf8'));
  assert.equal(j.calls.length, 5);
  assert.deepEqual(j.calls.map((c) => c.request.instruction), ['부름 3', '부름 4', '부름 5', '부름 6', '실패']);
  assert.match(j.calls[4].error, /AI 답 없음/);
});

test('비밀 가림: 열쇠 이름의 값·sk- 열쇠·Bearer·긴 16진 글(MCP 비밀) — 파일 어디에도 남지 않음', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cw-ailog-'));
  const secret = 'a3f9c0d18be2477f9a0c11d2e3f4a5b6c7d8e9f0', key = 'sk-ant-api03-ABCDEFGHIJKLMNOPQRSTUVWX';
  const log = createAiLastLog({ dir: () => dir, mcpLast: () => ({ used: false, why: `token=${secret}` }) });
  await log.wrap({ instruction: `열쇠 ${key} 그리고 Bearer abcdefghijklmnop`, graph: {}, feedback: `"CW_AI_MCP_TOKEN": "${secret}" password: hunter2hunter` }, async () => ({ model: 'm', content: JSON.stringify({ summary: `api_key=${key}`, steps: [] }) }));
  const text = fs.readFileSync(path.join(dir, 'ai-last.json'), 'utf8');
  for (const s of [secret, key, 'abcdefghijklmnop', 'hunter2hunter']) assert.ok(!text.includes(s), `남으면 안 됨: ${s.slice(0, 6)}…`);
  assert.match(text, /가림/);
  assert.equal(scrub('평범한 글 node-result.audio'), '평범한 글 node-result.audio');
});

test('기록을 못 남겨도(폴더를 못 만듦) 부름은 그대로 · 모양 검사: JSON 아님', async () => {
  const bad = { mkdirSync: () => { throw new Error('EACCES'); } };
  const log = createAiLastLog({ dir: () => '/nope', fs: bad });
  assert.equal((await log.wrap({ instruction: 'x', graph: {}, feedback: null }, async () => ({ model: 'm', content: 'ok' }))).content, 'ok');
  assert.deepEqual(shapeCheck('not json', graph), { json: false, required: ['max'], missing: ['max'] });
});
