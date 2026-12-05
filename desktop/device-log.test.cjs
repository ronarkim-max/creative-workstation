'use strict';
// DEVICE-KIT-01: 실기기 시험 기록 — 꺼져 있으면 흔적 없음 · 켜지면 호출마다 시간·성공·모양 · 글 내용(AI 요청 등)·픽셀은 남기지 않음 · 동작은 그대로
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { createDeviceLog, fromEnv, shapeOf, targetOf } = require('./device-log.cjs');

const lines = (f) => fs.readFileSync(f, 'utf8').trim().split('\n').map((l) => JSON.parse(l));

test('CW_DEVICE_LOG가 없으면 아무것도 만들지 않음', () => {
  assert.equal(fromEnv({}), null);
});

test('호출을 재며 감쌈 — 답·오류는 그대로 · 성공/실패·status·걸린 시간 · 대상 경로만', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cw-devlog-'));
  let t = 1000; const log = createDeviceLog(dir, () => t);
  const r = await log.wrap('cw:blender', { op: 'build', path: '/CW_Probe', note: '비밀 글' }, () => { t += 42; return Promise.resolve({ status: 'applied', objects: 3, items: [1, 2], name: 'x' }); });
  assert.deepEqual(r, { status: 'applied', objects: 3, items: [1, 2], name: 'x' }); // 동작 그대로
  await assert.rejects(log.wrap('cw:td-set', { path: '/a', par: 'v', value: 0.5 }, () => Promise.reject(new Error('끊김'))), /끊김/);
  const bad = await log.wrap('cw:max-set', {}, () => ({ status: 'not-connected' }));
  assert.equal(bad.status, 'not-connected');
  const L = lines(log.file);
  assert.equal(L[0].kind, 'start');
  assert.deepEqual(L[1], { t: 1000, kind: 'call', channel: 'cw:blender', target: { op: 'build', path: '/CW_Probe' }, ms: 42, ok: true, status: 'applied', reply: { status: 'applied', objects: 3, items: { length: 2 } } });
  assert.equal(L[2].ok, false); assert.match(L[2].error, /끊김/); assert.deepEqual(L[2].target, { path: '/a', par: 'v', value: 0.5 });
  assert.equal(L[3].ok, true); assert.equal(L[3].status, 'not-connected'); // '연결 안 됨'은 실패로 셈? 아님 — 판정기가 status로 따로 봄
});

test('AI·모델·파일 채널은 글·답을 남기지 않음(개인 정보)', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cw-devlog-'));
  const log = createDeviceLog(dir, () => 5);
  await log.wrap('cw:local-ai-plan', { path: '/secret', prompt: '내 작품 아이디어' }, () => ({ status: 'ok', content: '답 글', model: 'm' }));
  const c = lines(log.file)[1];
  assert.equal(c.target, null); assert.equal(c.reply, null);
  assert.ok(!fs.readFileSync(log.file, 'utf8').includes('아이디어'));
});

test('그림 흐름: 첫 장 모양 · 30초마다 장 수 · 상태', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cw-devlog-'));
  let t = 0; const log = createDeviceLog(dir, () => t);
  for (let i = 0; i < 31; i++) { log.frame('blender', { width: 640, height: 360, seq: i }); t += 1000; }
  log.state('blender-picture', { status: 'waiting', reason: 'minimized' });
  const L = lines(log.file);
  assert.deepEqual(L.find((x) => x.kind === 'frame-first').meta, { width: 640, height: 360, seq: 0 });
  const rate = L.find((x) => x.kind === 'frame-rate'); assert.equal(rate.frames, 31); assert.equal(rate.seconds, 30);
  assert.deepEqual(L.at(-1).state, { status: 'waiting', reason: 'minimized' });
});

test('모양 함수: 글 값은 상태 이름만 · 픽셀(타입 배열)은 남기지 않음', () => {
  assert.deepEqual(shapeOf({ status: 'ok', label: '내 이름', rgba: new Uint8Array(4), n: 2, sub: { a: 1, b: 2 } }), { status: 'ok', n: 2, sub: { keys: 2 } });
  assert.equal(targetOf('x'), null);
  assert.deepEqual(targetOf({ path: 'a\nb', par: 'p1' }), { par: 'p1' });
});
