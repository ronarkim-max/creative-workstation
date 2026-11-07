// 로컬 AI 모델 고르기(2026-11-07): 가짜 Ollama(/api/tags, /api/chat)로 — 설치된 것만 고를 수 있고, 고른 모델로 요청이 감. 등급: loopback.
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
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
    assert.deepEqual(l.models.map((m) => m.name), ['qwen3:4b-instruct', 'qwen3:14b']);
    assert.equal(l.models[1].family, '14.8B');
    await assert.rejects(c.setLocalModel({ model: 'llama-made-up' }), /not installed/);
    assert.equal((await c.setLocalModel({ model: 'qwen3:14b' })).chosen, 'qwen3:14b');
    const r = await c.askLocalAIPlan({ instruction: '테스트', graph: { nodes: [] }, feedback: null });
    assert.equal(r.model, 'qwen3:14b'); assert.equal(seen.at(-1), 'qwen3:14b');
    await c.setLocalModel({ model: 'qwen3:4b-instruct' });
  } finally { srv.close(); }
});
