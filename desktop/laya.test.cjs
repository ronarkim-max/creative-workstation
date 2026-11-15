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
