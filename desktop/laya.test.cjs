'use strict';
// AI-ROUTER-01: Laya 다리 — 같은 컴퓨터의 가짜 Laya 실행기로 계약(보낸 것·받은 것·거절)을 확인. 실제 Laya 모델은 아님.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');

const LABELS = [{ id: 'tune', description: 'change values' }, { id: 'open', description: 'anything else' }];

function fakeLaya(handler) {
  return new Promise((resolve) => {
    const seen = [];
    const srv = http.createServer((req, res) => {
      let body = ''; req.on('data', (c) => { body += c; });
      req.on('end', () => { seen.push({ method: req.method, url: req.url, body: JSON.parse(body) }); handler(req, res); });
    });
    srv.listen(0, '127.0.0.1', () => resolve({ srv, port: srv.address().port, seen }));
  });
}
const fresh = (port) => { process.env.CW_LAYA_PORT = String(port); delete require.cache[require.resolve('./connections-laya.cjs')]; return require('./connections-laya.cjs'); };

test('Laya 꺼짐 → off(던지지 않음 — 화면은 규칙 라우터로)', async () => {
  const { srv, port } = await fakeLaya(() => {}); await new Promise((r) => srv.close(r)); // 닫힌 포트
  const r = await fresh(port).layaClassify({ text: '더 밝게', labels: LABELS });
  assert.equal(r.status, 'off'); assert.match(r.note, /not running/);
});

test('Laya 답 → 고른 유형·점수·모델 · 보낸 몸은 계약 그대로', async () => {
  const f = await fakeLaya((_q, res) => { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ id: 'tune', score: 0.91, model: 'laya-multilingual' })); });
  try {
    const r = await fresh(f.port).layaClassify({ text: '더 밝게', labels: LABELS });
    assert.deepEqual(r, { status: 'ok', id: 'tune', score: 0.91, model: 'laya-multilingual' });
    assert.equal(f.seen[0].method, 'POST'); assert.equal(f.seen[0].url, '/classify');
    assert.deepEqual(f.seen[0].body, { text: '더 밝게', labels: LABELS });
  } finally { f.srv.close(); }
});

test('목록에 없는 유형·범위 밖 점수는 거절', async () => {
  for (const bad of [{ id: 'delete-all', score: 0.9 }, { id: 'tune', score: 7 }]) {
    const f = await fakeLaya((_q, res) => { res.writeHead(200); res.end(JSON.stringify(bad)); });
    try { await assert.rejects(fresh(f.port).layaClassify({ text: 'x', labels: LABELS })); } finally { f.srv.close(); }
  }
});

test('잘못된 요청은 보내기 전에 거절 · HTTP 500은 off', async () => {
  const L = fresh(1);
  assert.throws(() => L.validateLayaRequest({ text: '', labels: LABELS }));
  assert.throws(() => L.validateLayaRequest({ text: 'x', labels: [{ id: 'Bad Id', description: 'd' }, LABELS[1]] }));
  assert.throws(() => L.validateLayaRequest({ text: 'x', labels: LABELS, extra: 1 }));
  const f = await fakeLaya((_q, res) => { res.writeHead(500); res.end(); });
  try { assert.equal((await fresh(f.port).layaClassify({ text: 'x', labels: LABELS })).status, 'off'); } finally { f.srv.close(); }
});

// AI-MODELS-02: /health(켜졌나) · 모든 유형 확률(scores) — 가짜 실행기
const fakeHealth = (body, code = 200) => new Promise((resolve) => {
  const srv = http.createServer((req, res) => { res.writeHead(req.url === '/health' && req.method === 'GET' ? code : 404); res.end(req.url === '/health' ? body : ''); });
  srv.listen(0, '127.0.0.1', () => resolve({ srv, port: srv.address().port }));
});
test('Laya /health: 켜짐 → 모델 이름 · 준비 안 됨·JSON 아님·꺼짐 → off(던지지 않음)', async () => {
  for (const [body, code, want] of [[JSON.stringify({ ok: true, model: 'laya-multilingual' }), 200, { status: 'ok', model: 'laya-multilingual' }], [JSON.stringify({ ok: false }), 200, 'off'], ['nope', 200, 'off'], ['', 503, 'off']]) {
    const f = await fakeHealth(body, code);
    try { const r = await fresh(f.port).layaHealth(); if (typeof want === 'string') assert.equal(r.status, want); else assert.deepEqual(r, want); } finally { f.srv.close(); }
  }
  const f = await fakeHealth(''); await new Promise((r) => f.srv.close(r));
  assert.equal((await fresh(f.port).layaHealth()).status, 'off');
});
test('Laya scores: 준 유형의 0..1만 받음 · 목록 밖 유형 점수·범위 밖은 거절', async () => {
  const ok = await fakeLaya((_q, res) => { res.writeHead(200); res.end(JSON.stringify({ id: 'tune', score: 0.7, model: 'laya', scores: { tune: 0.7, open: 0.3 } })); });
  try { assert.deepEqual((await fresh(ok.port).layaClassify({ text: 'x', labels: LABELS })).scores, { tune: 0.7, open: 0.3 }); } finally { ok.srv.close(); }
  for (const scores of [{ tune: 0.7, hack: 0.3 }, { tune: 1.5 }, [0.1]]) {
    const f = await fakeLaya((_q, res) => { res.writeHead(200); res.end(JSON.stringify({ id: 'tune', score: 0.7, scores })); });
    try { await assert.rejects(fresh(f.port).layaClassify({ text: 'x', labels: LABELS })); } finally { f.srv.close(); }
  }
});

test('실제 Laya 실행기 답(11-16 사용자 PC integrations/laya/server.py · laya 0.4.34에서 받은 그대로)을 다리가 받음', async () => {
  // 사용자 PC에서 기록한 실제 답 한 줄(check.json) — 덧붙은 열쇠(ms·decision_confidence)는 무시, scores는 보낸 유형만
  const real = { id: 'structure', score: 0.922, model: 'laya/multilingual', ms: 97.0, decision_confidence: 0.7528, scores: { value: 0.0494, structure: 0.922, explore: 0.0089, open: 0.0196 } };
  const labels = ['value', 'structure', 'explore', 'open'].map((id) => ({ id, description: id }));
  const f = await fakeLaya((_q, res) => { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(real)); });
  try {
    const r = await fresh(f.port).layaClassify({ text: '드럼 트랙에 딜레이를 연결해 줘', labels });
    assert.equal(r.status, 'ok'); assert.equal(r.id, 'structure'); assert.equal(r.score, 0.922); assert.equal(r.model, 'laya/multilingual');
    assert.deepEqual(r.scores, real.scores);
  } finally { f.srv.close(); }
});
