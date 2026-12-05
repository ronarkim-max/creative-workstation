// 로컬 AI 모델 고르기(2026-11-07): 가짜 Ollama(/api/tags, /api/chat)로 — 설치된 것만 고를 수 있고, 고른 모델로 요청이 감. 등급: loopback.
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
// 가짜 구독 CLI: 표준 입력을 읽고, 받은 인자·프롬프트 일부를 남기고, 설명 글 + JSON을 답한다(실제 CLI처럼 앞뒤에 말이 붙을 수 있음)
const fake = fs.mkdtempSync(path.join(os.tmpdir(), 'cw-fakecli-'));
const LOG = path.join(fake, 'log.json');
const script = (out) => `#!/usr/bin/env node\nlet s='';process.stdin.on('data',d=>s+=d).on('end',()=>{const a=process.argv.slice(2);require('fs').writeFileSync(${JSON.stringify(LOG)},JSON.stringify({args:a,cwd:process.cwd(),files:require('fs').existsSync('attach')?require('fs').readdirSync('attach').sort():[],prompt:s.slice(0,60000),paid:['ANTHROPIC_API_KEY','ANTHROPIC_BASE_URL','OPENAI_API_KEY','CODEX_API_KEY'].filter(k=>process.env[k]),sub:!!process.env.CW_SUB_MARK}));${out}});\n`;
fs.writeFileSync(path.join(fake, 'claude'), script(`process.stdout.write('Here is the plan:\\n'+JSON.stringify({summary:'from claude',steps:[]}))`), { mode: 0o755 });
fs.writeFileSync(path.join(fake, 'codex'), script(`const i=a.indexOf('--output-last-message');require('fs').writeFileSync(a[i+1],JSON.stringify({summary:'from codex',steps:[]}));process.stdout.write('codex log noise')`), { mode: 0o755 });
// PK-01(Windows 러너에서 찾음): Windows는 확장자 없는 스크립트를 못 실행 — 진짜 claude·codex처럼 .cmd 껍데기(npm이 까는 모양)
const bin = (n) => { if (process.platform !== 'win32') return path.join(fake, n); const cmd = path.join(fake, `${n}.cmd`); fs.writeFileSync(cmd, `@"${process.execPath}" "%~dp0${n}" %*\r\n`); return cmd; };
process.env.CW_CLI_CLAUDE = bin('claude'); process.env.CW_CLI_CODEX = bin('codex');
const c = require('./connections.cjs');

test('설치된 모델 목록 → 그중 하나 고르기 → 요청이 그 모델로 · 없는 이름은 거절', async () => {
  const seen = [];
  const srv = http.createServer((req, res) => {
    if (req.url === '/api/tags') { res.end(JSON.stringify({ models: [{ name: 'qwen3:4b-instruct', size: 2.5e9, details: { parameter_size: '4.0B' } }, { name: 'qwen3:14b', size: 9.3e9, details: { parameter_size: '14.8B' } }] })); return }
    let body = ''; req.on('data', (d) => { body += d }); req.on('end', () => { seen.push(JSON.parse(body).model); res.end(JSON.stringify({ message: { content: '{"summary":"x","steps":[]}' } })) })
  });
  await new Promise((r) => srv.listen(11434, '127.0.0.1', r));
  try {
    const l = await c.localModels();
    assert.deepEqual(l.models.map((m) => m.name), ['cli:claude', 'cli:codex', 'qwen3:4b-instruct', 'qwen3:14b']);
    assert.equal(l.models[3].family, '14.8B');
    await assert.rejects(c.setLocalModel({ model: 'llama-made-up' }), /not installed/);
    assert.equal((await c.setLocalModel({ model: 'qwen3:14b' })).chosen, 'qwen3:14b');
    const r = await c.askLocalAIPlan({ instruction: '테스트', graph: { nodes: [] }, feedback: null });
    assert.equal(r.model, 'qwen3:14b'); assert.equal(seen.at(-1), 'qwen3:14b');
    // CW-701 경계: 로컬 모델 = 127.0.0.1만 · 종량제 막힘 · 사람이 적용하기 전엔 쓰기 없음
    assert.deepEqual({ ...r.boundary }, { route: 'local-ollama', paidApi: 'blocked', network: 'localhost-only', tools: 'none', writes: 'none-until-human-applies' });
    await c.setLocalModel({ model: 'qwen3:4b-instruct' });
  } finally { srv.close(); }
});

test('구독 CLI(Claude·GPT): 프롬프트는 표준 입력 · 고정 인자(쓰기 금지) · 빈 임시 폴더 · 답에서 JSON만 꺼내 같은 검사', async () => {
  const srv = http.createServer((req, res) => { res.end(JSON.stringify({ models: [] })) });
  await new Promise((r) => srv.listen(11434, '127.0.0.1', r));
  try {
    // NO-PAID-API-01: PC에 API 키가 있어도 구독 CLI에는 넘어가지 않는다(다른 환경 변수는 그대로)
    Object.assign(process.env, { ANTHROPIC_API_KEY: 'k', ANTHROPIC_BASE_URL: 'http://x', OPENAI_API_KEY: 'k', CODEX_API_KEY: 'k', CW_SUB_MARK: '1' });
    await c.setLocalModel({ model: 'cli:claude' });
    const r = await c.askLocalAIPlan({ instruction: '혼돈 소리 만들어줘', graph: { nodes: [] }, feedback: null });
    { const l0 = JSON.parse(fs.readFileSync(LOG, 'utf8')); assert.deepEqual(l0.paid, []); assert.equal(l0.sub, true); }
    assert.equal(r.model, 'cli:claude'); assert.equal(JSON.parse(r.content).summary, 'from claude');
    assert.equal(r.boundary.route, 'subscription-cli'); assert.equal(r.boundary.paidApi, 'blocked'); assert.equal(r.boundary.tools, 'plan-mode-no-tools')
    process.env.CW_ALLOW_PAID_API = '1'; assert.equal(c.aiBoundary('cli:claude').paidApi, 'allowed-by-user'); delete process.env.CW_ALLOW_PAID_API // 사용자가 직접 켠 경우만
    let log = JSON.parse(fs.readFileSync(LOG, 'utf8'));
    assert.deepEqual(log.args, ['-p', '--output-format', 'text', '--permission-mode', 'plan']);
    assert.match(log.prompt, /혼돈 소리 만들어줘/); assert.match(log.prompt, /JSON Schema/);
    assert.match(path.basename(log.cwd), /^cw-ai-/); assert.equal(fs.existsSync(log.cwd), false); // 임시 폴더는 지워짐
    await c.setLocalModel({ model: 'cli:codex' });
    const g = await c.askLocalAIPlan({ instruction: '빛', graph: { nodes: [] }, feedback: null });
    assert.equal(JSON.parse(g.content).summary, 'from codex');
    log = JSON.parse(fs.readFileSync(LOG, 'utf8'));
    assert.deepEqual(log.args.slice(0, 4), ['exec', '--skip-git-repo-check', '--sandbox', 'read-only']);
    assert.deepEqual(log.paid, []); // GPT(Codex)도 API 키 없이
    for (const k of ['ANTHROPIC_API_KEY', 'ANTHROPIC_BASE_URL', 'OPENAI_API_KEY', 'CODEX_API_KEY', 'CW_SUB_MARK']) delete process.env[k];
    assert.equal(log.args.at(-1), '-');
    assert.throws(() => c.extractJson('말만 있고 JSON 없음'), /JSON이 없어요/);
  } finally { srv.close(); }
});

test('생각하는 모델은 생각을 낮추고 몫을 더 줌(11-16 사용자 PC gpt-oss:20b가 not-json만 내던 것) · 다른 모델은 그대로', () => {
  const { thinkingOptions } = require('./connections.cjs');
  assert.deepEqual(thinkingOptions('gpt-oss:20b', 2048), { think: 'low', options: { temperature: 0, num_predict: 8192 } });
  assert.deepEqual(thinkingOptions('deepseek-r1:8b', 1024), { think: false, options: { temperature: 0, num_predict: 1024 } });
  assert.deepEqual(thinkingOptions('qwen3:8b', 1024), { think: false, options: { temperature: 0, num_predict: 1024 } });
  assert.deepEqual(thinkingOptions('qwen3:4b-instruct', 1024), { options: { temperature: 0, num_predict: 1024 } });
  assert.deepEqual(thinkingOptions('qwen2.5-coder:7b', 2048), { options: { temperature: 0, num_predict: 2048 } });
});

test('AI-BUILD-STOP-01: 도는 부름을 사람이 멈춤 → 그 부름은 "멈췄어요"로 끝나고 다음 부름은 바로 감 · 도는 게 없으면 멈출 것 없음', async () => {
  let hold = true;
  const srv = http.createServer((req, res) => {
    if (req.url === '/api/tags') { res.end(JSON.stringify({ models: [{ name: 'qwen3:4b-instruct', size: 2.5e9 }] })); return }
    req.resume(); if (!hold) res.end(JSON.stringify({ message: { content: '{"summary":"뒤","steps":[]}' } })) // hold: 답하지 않음(오래 걸리는 모델)
  });
  await new Promise((r) => srv.listen(11434, '127.0.0.1', r));
  try {
    assert.deepEqual(c.cancelLocalAI(), { status: 'off', stopped: false });
    await c.setLocalModel({ model: 'qwen3:4b-instruct' });
    const p = c.askLocalAIPlan({ instruction: '오래', graph: { nodes: [] }, feedback: null });
    await new Promise((r) => setTimeout(r, 150));
    assert.deepEqual(c.cancelLocalAI(), { status: 'stopped', stopped: true });
    await assert.rejects(p, (e) => e.message === c.STOPPED_TEXT);
    hold = false;
    const r = await c.askLocalAIPlan({ instruction: '다음', graph: { nodes: [] }, feedback: null }); // 멈춘 뒤 바쁨 표시가 풀림
    assert.match(r.content, /뒤/);
  } finally { srv.close(); }
});

test('AI-DEEP-01 · AI-ATTACH-01: 첫 짓기(deep)는 --effort max · 긴 지시 · 첨부는 작업 폴더 attach/에 사본 + 읽기 도구만 · 보통 부름은 그대로', async () => {
  const srv = http.createServer((req, res) => { res.end(JSON.stringify({ models: [] })) });
  await new Promise((r) => srv.listen(11434, '127.0.0.1', r));
  const crypto = require('node:crypto'), root = fs.mkdtempSync(path.join(os.tmpdir(), 'cw-att-')), photo = path.join(root, '숲.png');
  fs.writeFileSync(photo, Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2]));
  const store = require('./ai-attach.cjs').createAttachStore({ dir: path.join(root, 'm'), fs, path, crypto, pickFiles: async () => [photo] });
  try {
    await c.setLocalModel({ model: 'cli:claude' });
    await assert.rejects(c.askLocalAIPlan({ instruction: 'x', graph: {}, feedback: null, attachments: [{ id: `${'a'.repeat(32)}.png` }] }), /첨부를 못 받아요/);
    c.setAttachStore(store);
    const [it] = (await store.pick()).items;
    const long = '깊게 '.repeat(1500); // 2000자 넘음 — deep만 받음
    await assert.rejects(c.askLocalAIPlan({ instruction: long, graph: {}, feedback: null }), /at most 2000/);
    await assert.rejects(c.askLocalAIPlan({ instruction: 'x', graph: {}, feedback: null, deep: 1 }), /deep must be true/);
    const r = await c.askLocalAIPlan({ instruction: long, graph: { nodes: [] }, feedback: null, deep: true, attachments: [{ id: it.id }] });
    assert.equal(JSON.parse(r.content).summary, 'from claude');
    const log = JSON.parse(fs.readFileSync(LOG, 'utf8'));
    assert.equal(log.args[log.args.indexOf('--effort') + 1], 'max');
    assert.ok(log.args.includes('--restricted')); assert.equal(log.args[log.args.indexOf('--tools') + 1], 'Read,Glob,Grep');
    assert.deepEqual(log.files, ['01-숲.png']);
    assert.match(log.prompt, /DEEP BUILD/); assert.match(log.prompt, /ATTACHMENTS/); assert.match(log.prompt, /attach\/01-숲\.png/);
    assert.equal(fs.existsSync(log.cwd), false); // 임시 폴더(첨부 사본 포함)는 지워짐 · 앱 관리 사본은 남음
    assert.ok(fs.existsSync(path.join(root, 'm', it.id))); assert.ok(fs.existsSync(photo));
    await c.askLocalAIPlan({ instruction: '보통', graph: { nodes: [] }, feedback: null });
    assert.deepEqual(JSON.parse(fs.readFileSync(LOG, 'utf8')).args, ['-p', '--output-format', 'text', '--permission-mode', 'plan']);
  } finally { c.setAttachStore(null); srv.close(); await c.setLocalModel({ model: 'qwen3:4b-instruct' }).catch(() => undefined); }
});

test('AI-CHAT-01: 대화(chat)는 답 글(reply) 칸이 있고 바꿀 것이 없어도 되는 모양 · 긴 지시(대화 기록) 받음 · 틀린 값 거절', async () => {
  const srv = http.createServer((req, res) => { res.end(JSON.stringify({ models: [] })) });
  await new Promise((r) => srv.listen(11434, '127.0.0.1', r));
  try {
    await c.setLocalModel({ model: 'cli:claude' });
    await assert.rejects(c.askLocalAIPlan({ instruction: 'x', graph: {}, feedback: null, chat: 'yes' }), /chat must be true/);
    await c.askLocalAIPlan({ instruction: '대화 '.repeat(1200), graph: { nodes: [] }, feedback: null, chat: true });
    const log = JSON.parse(fs.readFileSync(LOG, 'utf8'));
    const schema = JSON.parse(log.prompt.slice(log.prompt.indexOf('JSON Schema:\n') + 13, log.prompt.indexOf('\n\nRequest:')));
    assert.deepEqual(schema.required, ['reply', 'summary', 'steps']); assert.equal(schema.properties.steps.minItems, 0);
    assert.deepEqual(log.args, ['-p', '--output-format', 'text', '--permission-mode', 'plan']); // 대화는 보통 부름과 같은 권한(깊게·첨부 아님)
  } finally { srv.close(); await c.setLocalModel({ model: 'qwen3:4b-instruct' }).catch(() => undefined); }
});

test('AI-TIME-5MIN-01: 첫 짓기에 5분을 주면 생각 medium · 지시문 5분 짓기 · deepMs는 deep와 함께 60초~45분만', async () => {
  const srv = http.createServer((req, res) => { res.end(JSON.stringify({ models: [] })) });
  await new Promise((r) => srv.listen(11434, '127.0.0.1', r));
  try {
    await c.setLocalModel({ model: 'cli:claude' });
    await assert.rejects(c.askLocalAIPlan({ instruction: 'x', graph: {}, feedback: null, deepMs: 300000 }), /deepMs/);
    await assert.rejects(c.askLocalAIPlan({ instruction: 'x', graph: {}, feedback: null, deep: true, deepMs: 1000 }), /deepMs/);
    await assert.rejects(c.askLocalAIPlan({ instruction: 'x', graph: {}, feedback: null, deep: true, deepMs: 46 * 60000 }), /deepMs/);
    await c.askLocalAIPlan({ instruction: '짓기', graph: { nodes: [] }, feedback: null, deep: true, deepMs: 300000 });
    const log = JSON.parse(fs.readFileSync(LOG, 'utf8'));
    assert.equal(log.args[log.args.indexOf('--effort') + 1], 'medium');
    assert.match(log.prompt, /QUICK BUILD — you have only 5 minutes/);
  } finally { srv.close(); await c.setLocalModel({ model: 'qwen3:4b-instruct' }).catch(() => undefined); }
});

test('PICK-APPS-01: 사람이 고른 앱(apps)이 MCP 준비까지 그대로 감 · 안 고르면 예전처럼(알아서) · 틀린 값 거절 · 빠른 확인 다리', async () => {
  const srv = http.createServer((req, res) => { res.end(JSON.stringify({ models: [] })) });
  await new Promise((r) => srv.listen(11434, '127.0.0.1', r));
  const seen = [];
  c.setAiMcp({ prepare: async (o) => { seen.push(o); return { used: false, why: 'x', finish: async () => null }; }, last: () => null, check: async (apps) => ({ td: { ok: apps.includes('td'), why: '' } }), undoLast: async () => ({ ok: false }) });
  try {
    await c.setLocalModel({ model: 'cli:claude' });
    await assert.rejects(c.askLocalAIPlan({ instruction: 'x', graph: {}, feedback: null, apps: ['ableton'] }), /apps must be/);
    await c.askLocalAIPlan({ instruction: 'x', graph: { nodes: [] }, feedback: null, apps: ['max', 'td'] });
    await c.askLocalAIPlan({ instruction: 'y', graph: { nodes: [] }, feedback: null });
    assert.deepEqual(seen.map(({ request: _r, ...o }) => o), [{ apps: ['td', 'max'] }, {}]);
    assert.ok(seen.every((o) => typeof o.request === 'string' && o.request.includes('instruction')), 'CMO-3: 요청 글(사용자 몫만)이 MCP 준비로 감 — 작업 적응형 capability 안내용');
    assert.deepEqual(await c.aiAppsCheck(['td']), { status: 'checked', apps: { td: { ok: true, why: '' } } });
    await assert.rejects(c.aiAppsCheck(['x']), /apps must be/);
  } finally { c.setAiMcp(null); srv.close(); await c.setLocalModel({ model: 'qwen3:4b-instruct' }).catch(() => undefined); }
});
