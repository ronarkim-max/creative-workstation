'use strict';
// AI-ROUTER-01 / LAYA-01: 사용자 PC에서 띄운 Laya(LLM 아닌 도구 선택 모델)에 "이 요청은 어느 유형인가"를 묻는 다리.
// Laya 실행기는 앱이 깔거나 띄우지 않는다(설치·모델 내려받기 = 사용자 요청표). 사용자가 같은 컴퓨터(127.0.0.1)에 띄웠을 때만 쓴다.
// 계약(우리 쪽이 정함 — Laya 공식 API 아님, 실행기 쪽에서 이 모양으로 감싸야 함):
//   POST http://127.0.0.1:<CW_LAYA_PORT|8765>/classify  {"text": "...", "labels": [{"id": "...", "description": "..."}]}
//   → 200 {"id": "<labels 중 하나>", "score": 0..1, "model": "<이름>", "scores"?: {"<id>": 0..1, …}}   (scores = 모든 유형의 확률 — 있으면 화면·이득 비교에 씀)
//   GET  /health → 200 {"ok": true, "model": "<이름>"}   (AI-MODELS-02: 'AI 모델' 칸이 켜졌는지 봄 — 분류는 하지 않음)
// 실행기(integrations/laya/server.py)는 이것을 Laya의 choice 질문 하나로 바꿔 묻는다: questions = {"task_type": {"type": "choice",
//   "instructions": <고정 지시>, "criteria": [labels[i].description …]}} → 고른 criteria의 자리로 id를 되돌림.
// 꺼져 있으면 {status:'off'} — 화면은 규칙 라우터(Laya 아님)로 넘어가고 그렇다고 보인다. 바깥 주소·프록시·리다이렉트는 쓰지 않음.
const http = require('node:http');
const { LOOPBACK, isPlainObject, isFiniteNumber, exactKeys, boundedString } = require('./connections-shared.cjs');

const LAYA = Object.freeze({ port: Number(process.env.CW_LAYA_PORT) || 8765, path: '/classify', timeoutMs: 5000, maxBytes: 16 * 1024 });
const LABEL_ID = /^[a-z][a-z0-9-]{0,31}$/;

function validateLayaRequest(input) {
  exactKeys(input, ['text', 'labels'], 'Laya request');
  const text = boundedString(input.text, 2000, 'text');
  if (!Array.isArray(input.labels) || input.labels.length < 2 || input.labels.length > 16) throw new RangeError('labels must be 2 to 16 entries');
  const labels = input.labels.map((l, i) => {
    exactKeys(l, ['id', 'description'], `labels[${i}]`);
    if (typeof l.id !== 'string' || !LABEL_ID.test(l.id)) throw new TypeError(`labels[${i}].id is not a label id`);
    return { id: l.id, description: boundedString(l.description, 300, `labels[${i}].description`) };
  });
  return { text, labels };
}

function validateLayaReply(j, labels) {
  if (!isPlainObject(j)) throw new Error('Laya reply is not an object');
  if (typeof j.id !== 'string' || !labels.some((l) => l.id === j.id)) throw new Error('Laya chose a label that was not offered');
  if (!isFiniteNumber(j.score) || j.score < 0 || j.score > 1) throw new Error('Laya score must be 0..1');
  const model = typeof j.model === 'string' && j.model.length <= 100 ? j.model : 'laya';
  const out = { status: 'ok', id: j.id, score: j.score, model };
  if (j.scores !== undefined) {
    if (!isPlainObject(j.scores)) throw new Error('Laya scores must be an object');
    const scores = {};
    for (const [k, v] of Object.entries(j.scores)) {
      if (!labels.some((l) => l.id === k)) throw new Error(`Laya scored a label that was not offered: ${k}`);
      if (!isFiniteNumber(v) || v < 0 || v > 1) throw new Error('Laya scores must be 0..1');
      scores[k] = v;
    }
    out.scores = scores;
  }
  return out;
}

/** 화면이 부름: Laya가 꺼져 있으면 {status:'off', note} (오류로 던지지 않음 — 규칙 라우터로 넘어가게) */
function layaClassify(input) {
  const req = validateLayaRequest(input);
  const payload = Buffer.from(JSON.stringify(req), 'utf8');
  return new Promise((resolve, reject) => {
    let done = false;
    const finish = (err, v) => { if (done) return; done = true; clearTimeout(timer); if (err) reject(err); else resolve(v); };
    const r = http.request({ host: LOOPBACK, port: LAYA.port, path: LAYA.path, method: 'POST', agent: new http.Agent({ keepAlive: false }), headers: { 'Content-Type': 'application/json', 'Content-Length': payload.length } }, (res) => {
      if (res.statusCode !== 200) { res.resume(); return finish(null, { status: 'off', note: `Laya responded with HTTP ${res.statusCode}` }); }
      const chunks = []; let size = 0;
      res.on('data', (c) => { size += c.length; if (size > LAYA.maxBytes) { r.destroy(); finish(new Error('Laya reply too large')); } else chunks.push(c); });
      res.on('end', () => { try { finish(null, validateLayaReply(JSON.parse(Buffer.concat(chunks).toString('utf8')), req.labels)); } catch (e) { finish(e); } });
      res.on('error', finish);
    });
    const timer = setTimeout(() => { r.destroy(); finish(null, { status: 'off', note: `Laya timed out after ${LAYA.timeoutMs / 1000} s` }); }, LAYA.timeoutMs);
    r.on('error', (e) => finish(null, { status: 'off', note: `Laya not running on ${LOOPBACK}:${LAYA.port} (${e.code || e.message})` }));
    r.end(payload);
  });
}

/** 'AI 모델' 칸: Laya가 켜져 있나(127.0.0.1만, 2초). 꺼짐은 오류가 아님 */
function layaHealth() {
  return new Promise((resolve) => {
    let done = false;
    const finish = (v) => { if (!done) { done = true; clearTimeout(timer); resolve(v); } };
    const r = http.request({ host: LOOPBACK, port: LAYA.port, path: '/health', method: 'GET', agent: new http.Agent({ keepAlive: false }) }, (res) => {
      if (res.statusCode !== 200) { res.resume(); return finish({ status: 'off', note: `Laya /health HTTP ${res.statusCode}` }); }
      const chunks = []; let size = 0;
      res.on('data', (c) => { size += c.length; if (size > 4096) r.destroy(); else chunks.push(c); });
      res.on('end', () => {
        try { const j = JSON.parse(Buffer.concat(chunks).toString('utf8')); finish(isPlainObject(j) && j.ok === true ? { status: 'ok', model: typeof j.model === 'string' ? j.model.slice(0, 100) : 'laya' } : { status: 'off', note: 'Laya /health says not ready' }); }
        catch { finish({ status: 'off', note: 'Laya /health is not JSON' }); }
      });
    });
    const timer = setTimeout(() => { r.destroy(); finish({ status: 'off', note: 'Laya /health timed out' }); }, 2000);
    r.on('error', (e) => finish({ status: 'off', note: `Laya not running on ${LOOPBACK}:${LAYA.port} (${e.code || e.message})` }));
    r.end();
  });
}

module.exports = { layaHealth, layaClassify, validateLayaRequest, validateLayaReply, LAYA };
