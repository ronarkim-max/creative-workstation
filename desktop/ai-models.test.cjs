'use strict';
// AI-MODELS-02: 역할별 모델 고르기 — 가짜 Ollama 목록(/api/tags 모양)·가짜 구독 CLI·가짜 Laya로. 실제 모델은 부르지 않음. 등급: unit(+ connections.cjs 연결은 loopback)
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), http = require('node:http');
const { createAiModels, autoPick, ROLES } = require('./ai-models.cjs');

const tmp = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'cw-aimodels-')), 'ai-models.json');
const OLLAMA = [{ name: 'qwen3:4b-instruct', size: 2.5e9, family: '4.0B' }, { name: 'qwen3:14b', size: 9.3e9, family: '14.8B' }, { name: 'qwen2.5-coder:7b', size: 4.7e9, family: '7.6B' }];
const CLI = [{ name: 'cli:claude', size: null, family: 'Claude (구독 · Claude Code CLI)' }, { name: 'cli:codex', size: null, family: 'GPT (구독 · Codex CLI)' }];
const mk = (models, laya = { status: 'off', note: 'off' }, file = tmp()) => createAiModels({ storeFile: file, listModels: async () => ({ models }), layaHealth: async () => laya, now: () => 42 });
const DEF = { chosen: 'qwen3:4b-instruct', byPerson: false };

test('자동: 역할마다 이 컴퓨터 Ollama 중 맞는 것 · CLI는 Ollama가 없을 때만 · Laya 없으면 규칙 라우터', () => {
  const snap = { models: [...CLI, ...OLLAMA], laya: { status: 'off' } };
  assert.equal(autoPick('plan', snap).model, 'qwen3:14b');
  assert.equal(autoPick('code', snap).model, 'qwen2.5-coder:7b');
  assert.equal(autoPick('explain', snap).model, 'qwen3:4b-instruct');
  assert.equal(autoPick('route', snap).model, 'rules');
  assert.equal(autoPick('classify', snap).model, null);
  assert.equal(autoPick('plan', { models: CLI, laya: { status: 'off' } }).model, 'cli:claude');
  assert.equal(autoPick('plan', { models: [CLI[1]], laya: { status: 'off' } }).model, 'cli:codex');
  assert.equal(autoPick('plan', { models: [], laya: { status: 'off' } }).model, null);
  assert.equal(autoPick('route', { models: [], laya: { status: 'ok', model: 'laya-multilingual' } }).model, 'laya');
  assert.equal(autoPick('code', { models: [OLLAMA[0]], laya: { status: 'off' } }).model, 'qwen3:4b-instruct'); // coder 없음 → 가장 큰 것(하나뿐)
});

test('찾기 전에는 아무것도 바꾸지 않음(기존 기본 모델) · 사람이 기본을 고르면 자동보다 그것', async () => {
  const m = mk([...CLI, ...OLLAMA]);
  assert.equal(m.resolve('plan', DEF), 'qwen3:4b-instruct'); // 아직 찾지 않음
  assert.equal(m.resolve('route', DEF), 'rules');
  await m.detect();
  assert.equal(m.resolve('plan', DEF), 'qwen3:14b');
  assert.equal(m.resolve('plan', { chosen: 'cli:codex', byPerson: true }), 'cli:codex');
  assert.equal(m.resolveRole('plan', { chosen: 'cli:codex', byPerson: true }).by, 'default');
  assert.equal(m.resolve('nope', DEF), null);
});

test('사람이 역할 모델을 고름 → 파일에 남고 다시 켜도 그대로 · 없는 이름·모르는 역할·남는 열쇠는 거절 · auto로 되돌림', async () => {
  const file = tmp();
  const m = mk([...CLI, ...OLLAMA], { status: 'off' }, file);
  const r = await m.setRole({ role: 'code', model: 'cli:claude' }, DEF);
  assert.deepEqual([r.pick, r.model, r.by], ['cli:claude', 'cli:claude', 'person']);
  assert.deepEqual(JSON.parse(fs.readFileSync(file, 'utf8')), { version: 1, roles: { code: 'cli:claude' } });
  await assert.rejects(m.setRole({ role: 'code', model: 'llama-made-up' }, DEF), /not available/);
  await assert.rejects(m.setRole({ role: 'paint', model: 'qwen3:14b' }, DEF), /unknown AI role/);
  await assert.rejects(m.setRole({ role: 'code', model: 'qwen3:14b', extra: 1 }, DEF), /\{role, model\}/);
  await assert.rejects(m.setRole({ role: 'route', model: 'laya' }, DEF), /not available/); // Laya 꺼짐
  await assert.rejects(m.setRole({ role: 'route', model: 'qwen3:14b' }, DEF), /not available/); // 라우팅은 Laya·규칙만
  const again = mk([...CLI, ...OLLAMA], { status: 'off' }, file); await again.detect();
  assert.equal(again.resolve('code', DEF), 'cli:claude');
  // 고른 모델이 지워지면 자동으로(이유를 남김) — 파일의 고른 값은 그대로
  const gone = mk(OLLAMA, { status: 'off' }, file); await gone.detect();
  assert.equal(gone.resolve('code', DEF), 'qwen2.5-coder:7b'); assert.match(gone.resolveRole('code', DEF).why, /지금 없음/);
  assert.equal((await again.setRole({ role: 'code', model: 'auto' }, DEF)).pick, 'auto');
  assert.deepEqual(JSON.parse(fs.readFileSync(file, 'utf8')).roles, {});
  // 망가진 파일 → 모두 자동(던지지 않음)
  fs.writeFileSync(file, '{not json'); assert.equal(mk(OLLAMA, { status: 'off' }, file).resolveRole('plan', DEF).by, 'default');
});

test('status: 찾은 것 · Ollama/Laya 상태 · 역할마다 무엇·누가·왜 · Laya 켜지면 라우팅·분류가 Laya', async () => {
  const m = createAiModels({ storeFile: tmp(), listModels: async () => ({ models: CLI, status: 'off', note: 'Ollama 꺼짐: ECONNREFUSED' }), layaHealth: async () => ({ status: 'ok', model: 'laya-multilingual' }), now: () => 7 });
  const s = await m.status({}, DEF);
  assert.equal(s.ollama.status, 'off'); assert.deepEqual(s.laya, { status: 'ok', model: 'laya-multilingual' });
  assert.deepEqual(Object.keys(s.roles), ROLES);
  assert.deepEqual([s.roles.plan.model, s.roles.plan.by], ['cli:claude', 'auto']);
  assert.deepEqual([s.roles.route.model, s.roles.classify.model], ['laya', 'laya']);
  assert.equal((await m.setRole({ role: 'route', model: 'rules' }, DEF)).model, 'rules'); // 사람이 Laya 대신 규칙을 고를 수 있음
  // 찾기가 실패해도 던지지 않음
  const broken = createAiModels({ storeFile: tmp(), listModels: async () => { throw new Error('boom'); }, layaHealth: async () => { throw new Error('boom'); } });
  const b = await broken.status({ fresh: true }, DEF);
  assert.equal(b.ollama.status, 'off'); assert.equal(b.laya.status, 'off'); assert.equal(b.roles.plan.by, 'none');
});

test('connections.cjs가 역할 모델로 묻고(가짜 Ollama) · 답에 실제 모델 이름 · 구독 CLI는 여전히 종량제 변수 지운 환경', async () => {
  delete require.cache[require.resolve('./connections.cjs')];
  const c = require('./connections.cjs');
  const seen = [];
  const srv = http.createServer((req, res) => {
    if (req.url === '/api/tags') { res.end(JSON.stringify({ models: OLLAMA.map((m) => ({ name: m.name, size: m.size, details: { parameter_size: m.family } })) })); return; }
    let body = ''; req.on('data', (d) => { body += d; }); req.on('end', () => { seen.push(JSON.parse(body).model); res.end(JSON.stringify({ message: { content: '{"summary":"x","steps":[]}' } })); });
  });
  await new Promise((r) => srv.listen(11434, '127.0.0.1', r));
  try {
    const m = createAiModels({ storeFile: tmp(), listModels: () => c.localModels(), layaHealth: async () => ({ status: 'off' }) });
    c.setRoleResolver(m.resolve);
    assert.equal(c.modelFor('plan'), 'qwen3:4b-instruct'); // 찾기 전 = 기존 기본
    await m.detect();
    const r = await c.askLocalAIPlan({ instruction: '구조', graph: { nodes: [] }, feedback: null });
    assert.equal(r.model, 'qwen3:14b'); assert.equal(seen.at(-1), 'qwen3:14b');
    await m.setRole({ role: 'plan', model: 'qwen3:4b-instruct' }, { chosen: 'qwen3:4b-instruct', byPerson: false });
    assert.equal((await c.askLocalAIPlan({ instruction: '구조', graph: { nodes: [] }, feedback: null })).model, 'qwen3:4b-instruct');
    assert.equal(seen.at(-1), 'qwen3:4b-instruct');
    c.setRoleResolver(null);
    assert.equal(c.modelFor('plan'), 'qwen3:4b-instruct');
    // NO-PAID-API-01 그대로
    assert.equal(c.subscriptionOnlyEnv({ ANTHROPIC_API_KEY: 'k', OPENAI_API_KEY: 'k', HOME: '/h' }).ANTHROPIC_API_KEY, undefined);
    assert.equal(c.subscriptionOnlyEnv({ ANTHROPIC_API_KEY: 'k', CW_ALLOW_PAID_API: '1' }).ANTHROPIC_API_KEY, 'k');
  } finally { srv.close(); }
});

test('CW-707 retryWith: 사람이 누른 구독 CLI로만 그 한 번 · 다른 값 거절 · 고른 기본 모델은 그대로(실제 CLI는 부르지 않음 — PATH 비움)', async () => {
  delete require.cache[require.resolve('./connections.cjs')];
  const c = require('./connections.cjs');
  const seen = [];
  const srv = http.createServer((req, res) => {
    if (req.url === '/api/tags') { res.end(JSON.stringify({ models: [] })); return; }
    let body = ''; req.on('data', (d) => { body += d; }); req.on('end', () => { seen.push(JSON.parse(body).model); res.end(JSON.stringify({ message: { content: '{"summary":"x","steps":[]}' } })); });
  });
  await new Promise((r) => srv.listen(11434, '127.0.0.1', r));
  const oldPath = process.env.PATH;
  try {
    for (const bad of ['qwen3:14b', 'api:claude', '', 1]) await assert.rejects(c.askLocalAIPlan({ instruction: '구조', graph: { nodes: [] }, feedback: null, retryWith: bad }), /retryWith must be/);
    await assert.rejects(c.askLocalAIPlan({ instruction: '구조', graph: { nodes: [] }, feedback: null, extra: 1 }), /AI plan request/); // 다른 열쇠는 여전히 거절
    assert.equal(seen.length, 0);
    process.env.PATH = fs.mkdtempSync(path.join(os.tmpdir(), 'cw-nopath-')); // 진짜 claude·codex가 있어도 부르지 않게
    await assert.rejects(c.askLocalAIPlan({ instruction: '구조', graph: { nodes: [] }, feedback: null, retryWith: 'cli:claude' }), /실행할 수 없어요|실패/);
    assert.equal(seen.length, 0); // Ollama로 가지 않고 CLI로 갔음
    process.env.PATH = oldPath;
    const r = await c.askLocalAIPlan({ instruction: '구조', graph: { nodes: [] }, feedback: null });
    assert.equal(r.model, c.modelFor('plan')); assert.equal(seen.at(-1), r.model); // 다음 요청은 원래 고른 모델로
  } finally { process.env.PATH = oldPath; srv.close(); }
});
