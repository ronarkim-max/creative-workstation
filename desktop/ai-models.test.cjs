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

test('자동: Claude Code CLI가 있으면 구조 짓기·코드·설명 모두 그것(AI-AUTO-PLAN-CLI → AI-DEFAULT-CLAUDE 사용자 11-19) · 없으면 Ollama · Laya 없으면 규칙 라우터', () => {
  const snap = { models: [...CLI, ...OLLAMA], laya: { status: 'off' } };
  const plan = autoPick('plan', snap);
  assert.equal(plan.model, 'cli:claude');
  assert.match(plan.why, /구독 사용량/); assert.match(plan.why, /종량제 아님/);
  assert.equal(autoPick('code', snap).model, 'cli:claude'); // AI-DEFAULT-CLAUDE(사용자 11-19 18:01): Claude Code가 있으면 다른 역할도 먼저
  assert.equal(autoPick('explain', snap).model, 'cli:claude');
  const noClaudeRoles = { models: [CLI[1], ...OLLAMA], laya: { status: 'off' } }; // Claude Code 없음 → 예전 순서(로컬 먼저)
  assert.equal(autoPick('code', noClaudeRoles).model, 'qwen2.5-coder:7b');
  assert.equal(autoPick('explain', noClaudeRoles).model, 'qwen3:4b-instruct');
  assert.equal(autoPick('route', snap).model, 'rules');
  assert.equal(autoPick('classify', snap).model, null);
  // Claude Code CLI가 없으면 예전 순서로 넘어가고 까닭에 그렇게 적음(Codex가 있어도 Ollama 먼저 — 결정은 "Claude Code"만)
  const noClaude = autoPick('plan', { models: [CLI[1], ...OLLAMA], laya: { status: 'off' } });
  assert.equal(noClaude.model, 'qwen3:14b'); assert.match(noClaude.why, /^Claude Code CLI 없음 → /);
  const onlyCodex = autoPick('plan', { models: [CLI[1]], laya: { status: 'off' } });
  assert.equal(onlyCodex.model, 'cli:codex'); assert.match(onlyCodex.why, /^Claude Code CLI 없음 → /);
  assert.equal(autoPick('plan', { models: CLI, laya: { status: 'off' } }).model, 'cli:claude');
  assert.equal(autoPick('code', { models: CLI, laya: { status: 'off' } }).model, 'cli:claude'); // Ollama 없음 → 구독 CLI(예전 그대로)
  assert.doesNotMatch(autoPick('code', { models: CLI, laya: { status: 'off' } }).why, /Claude Code CLI 없음/);
  assert.equal(autoPick('plan', { models: [], laya: { status: 'off' } }).model, null);
  assert.equal(autoPick('route', { models: [], laya: { status: 'ok', model: 'laya-multilingual' } }).model, 'laya');
  assert.equal(autoPick('code', { models: [OLLAMA[0]], laya: { status: 'off' } }).model, 'qwen3:4b-instruct'); // coder 없음 → 가장 큰 것(하나뿐)
});

test('찾기 전(AI 모델 칸을 연 적 없음)에도 구조 짓기는 Claude Code CLI가 있으면 그것 · 없으면 기존 기본 모델 · 사람이 고른 것이 언제나 먼저', async () => {
  let asked = 0;
  const withCli = createAiModels({ storeFile: tmp(), listModels: async () => ({ models: [...CLI, ...OLLAMA] }), layaHealth: async () => ({ status: 'off' }), cliNames: () => { asked++; return ['cli:claude', 'cli:codex']; } });
  assert.deepEqual({ ...withCli.resolveRole('plan', DEF), why: undefined }, { model: 'cli:claude', by: 'auto', why: undefined });
  assert.equal(withCli.resolve('plan', DEF), 'cli:claude'); assert.equal(asked, 1); // 한 번만 물음
  assert.equal(withCli.resolve('code', DEF), 'cli:claude'); // AI-DEFAULT-CLAUDE: 다른 역할도 찾기 전부터 Claude Code
  assert.equal(withCli.resolve('plan', { chosen: 'qwen3:14b', byPerson: true }), 'qwen3:14b'); // 사람이 고른 기본 모델이 먼저
  await withCli.setRole({ role: 'plan', model: 'qwen3:14b' }, DEF); // 사람이 'AI 모델' 칸에서 바꿈
  assert.equal(withCli.resolve('plan', DEF), 'qwen3:14b');
  await withCli.setRole({ role: 'plan', model: 'auto' }, DEF);
  assert.equal(withCli.resolve('plan', DEF), 'cli:claude');
  const noCli = createAiModels({ storeFile: tmp(), listModels: async () => ({ models: OLLAMA }), layaHealth: async () => ({ status: 'off' }), cliNames: () => ['cli:codex'] });
  assert.equal(noCli.resolve('plan', DEF), 'qwen3:4b-instruct'); // 찾기 전 · Claude Code 없음 → 기존 기본
  await noCli.detect();
  const r = noCli.resolveRole('plan', DEF);
  assert.equal(r.model, 'qwen3:14b'); assert.match(r.why, /Claude Code CLI 없음/); // 화면에 보이는 까닭 글
});

test('찾기 전에는 아무것도 바꾸지 않음(기존 기본 모델) · 사람이 기본을 고르면 자동보다 그것', async () => {
  const m = mk([...CLI, ...OLLAMA]);
  assert.equal(m.resolve('plan', DEF), 'qwen3:4b-instruct'); // 아직 찾지 않음 · cliNames를 안 줬으니 CLI를 모름 → 기존 기본
  assert.equal(m.resolve('route', DEF), 'rules');
  await m.detect();
  assert.equal(m.resolve('plan', DEF), 'cli:claude'); // 찾은 뒤: 구조 짓기 = Claude Code(AI-AUTO-PLAN-CLI)
  assert.equal(m.resolve('code', DEF), 'cli:claude'); // AI-DEFAULT-CLAUDE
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
  const oldPath = process.env.PATH;
  try {
    // 이 기계에 진짜 claude·codex가 있어도 찾지도 부르지도 않게(PATH 비움) — 여기서는 "Claude Code CLI 없음 → 예전 순서(Ollama)" 길과 역할 모델로 묻는 배선을 봄
    process.env.PATH = fs.mkdtempSync(path.join(os.tmpdir(), 'cw-nopath-'));
    const m = createAiModels({ storeFile: tmp(), listModels: () => c.localModels(), layaHealth: async () => ({ status: 'off' }), cliNames: () => c.cliModels().map((x) => x.name) });
    c.setRoleResolver(m.resolve);
    assert.equal(c.modelFor('plan'), 'qwen3:4b-instruct'); // 찾기 전 · Claude Code CLI 없음 = 기존 기본
    await m.detect();
    assert.match(m.resolveRole('plan', c.defaultModel()).why, /Claude Code CLI 없음/);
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
  } finally { process.env.PATH = oldPath; srv.close(); }
});

test('AI-AUTO-PLAN-CLI 배선: Claude Code CLI가 이 컴퓨터에 있으면(가짜 실행 파일) connections가 구조 짓기에 그것을 고름 — 찾기 전에도 · 부르지는 않음', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cw-fakecli-')), bin = path.join(dir, 'claude-fake');
  fs.writeFileSync(bin, ''); // 있는지만 봄(실행하지 않음)
  const old = process.env.CW_CLI_CLAUDE, oldPath = process.env.PATH;
  process.env.CW_CLI_CLAUDE = bin;
  delete require.cache[require.resolve('./connections.cjs')];
  const c = require('./connections.cjs');
  try {
    process.env.PATH = fs.mkdtempSync(path.join(os.tmpdir(), 'cw-nopath-')); // codex는 없음
    const m = createAiModels({ storeFile: tmp(), listModels: async () => ({ models: [...c.cliModels(), ...OLLAMA] }), layaHealth: async () => ({ status: 'off' }), cliNames: () => c.cliModels().map((x) => x.name) });
    c.setRoleResolver(m.resolve);
    assert.equal(c.modelFor('plan'), 'cli:claude'); // 찾기 전
    await m.detect();
    assert.equal(c.modelFor('plan'), 'cli:claude'); // 찾은 뒤
    assert.equal(c.modelFor('code'), 'cli:claude'); // AI-DEFAULT-CLAUDE
    await m.setRole({ role: 'plan', model: 'qwen3:14b' }, c.defaultModel());
    assert.equal(c.modelFor('plan'), 'qwen3:14b'); // 사람이 바꾸면 그대로
  } finally {
    c.setRoleResolver(null); process.env.PATH = oldPath;
    if (old === undefined) delete process.env.CW_CLI_CLAUDE; else process.env.CW_CLI_CLAUDE = old;
    delete require.cache[require.resolve('./connections.cjs')];
  }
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
    // PATH는 비운 채로 둠: AI-DEFAULT-CLAUDE 뒤로는 이 기계에 진짜 claude가 있으면 기본이 그것이 되어 진짜로 불러 버림(시험은 실제 CLI를 부르지 않음)
    const r = await c.askLocalAIPlan({ instruction: '구조', graph: { nodes: [] }, feedback: null });
    assert.equal(r.model, c.modelFor('plan')); assert.equal(seen.at(-1), r.model); // 다음 요청은 원래 고른 모델로
  } finally { process.env.PATH = oldPath; srv.close(); }
});
