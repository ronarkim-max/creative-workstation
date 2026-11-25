'use strict';
// SOAK-01 장시간 구동 시험 기록(soak-log.cjs): CW_SOAK가 없으면 아무것도 안 함(파일 없음) · 모양이 틀리면 설정을 안 넘김 · 표본 줄에 앱 메모리를 더해 답에도 실음 ·
// 끝 결과는 새 .json(덮지 않음) · 믿는 화면만.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { parseSoakEnv, createSoakLog, wire } = require('./soak-log.cjs');

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'cw-soak-'));
const mk = (env, dir) => createSoakLog({ env, dir: () => dir, appMem: () => 123 * 1024 * 1024, now: () => Date.parse('2026-11-25T10:00:00Z') });

test('SOAK-01 CW_SOAK가 없으면 설정 null · 쓰기는 { logged: false } · 파일을 만들지 않음', () => {
  const dir = tmp(), log = mk({}, dir);
  assert.equal(log.handleConfig(), null);
  assert.deepEqual(log.handleWrite({ kind: 'sample', sample: { t: 0 } }), { logged: false });
  assert.deepEqual(fs.readdirSync(dir), []);
});

test('SOAK-01 모양 검사: 모르는 열쇠·범위 밖·이상한 이름은 거절(설정 안 넘김 · invalid 줄만)', () => {
  assert.equal(parseSoakEnv(''), null);
  for (const bad of ['nope', '[]', '{"x":1}', '{"minutes":0}', '{"minutes":999}', '{"intervalS":0.1}', '{"delayS":-1}', '{"play":"yes"}', '{"label":"../x"}', '{"limits":{"evil":1}}', '{"limits":{"heapMbPerMin":"a"}}']) assert.ok(parseSoakEnv(bad).error, bad);
  assert.deepEqual(parseSoakEnv('{"minutes":60,"play":true,"label":"sound-test","limits":{"heapMbPerMin":2}}').config, { minutes: 60, intervalS: 10, delayS: 60, play: true, label: 'sound-test', limits: { heapMbPerMin: 2 } });
  const dir = tmp(), log = mk({ CW_SOAK: '{"minutes":0}' }, dir);
  assert.equal(log.handleConfig(), null);
  const files = fs.readdirSync(dir); assert.equal(files.length, 1);
  assert.match(fs.readFileSync(path.join(dir, files[0]), 'utf8'), /"kind":"invalid"/);
});

test('SOAK-01 켜졌을 때: 시작·표본·끝 줄 · 표본에 앱 메모리(답에도) · 끝 결과는 새 .json · 큰 글·모르는 종류 거절', () => {
  const dir = tmp(), log = mk({ CW_SOAK: '{"minutes":1,"intervalS":5,"label":"t1"}' }, dir);
  assert.equal(log.handleConfig().label, 't1');
  assert.equal(log.handleWrite({ kind: 'start', cfg: {} }).logged, true);
  const r = log.handleWrite({ kind: 'sample', sample: { t: 5, heap: 1 } });
  assert.equal(r.appMem, 123 * 1024 * 1024);
  assert.throws(() => log.handleWrite({ kind: 'other' }), /kind/);
  assert.throws(() => log.handleWrite({ kind: 'sample', sample: { x: 'y'.repeat(9000) } }), /too big/);
  log.handleWrite({ kind: 'end', why: 'time', result: { pass: true } });
  log.handleWrite({ kind: 'end', why: 'again', result: { pass: false } }); // 같은 이름 .json은 덮지 않음
  const base = log.file();
  const rows = fs.readFileSync(base + '.jsonl', 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  assert.deepEqual(rows.map((x) => x.kind), ['start', 'sample', 'end', 'end']);
  assert.equal(rows[1].sample.appMem, 123 * 1024 * 1024);
  assert.deepEqual(JSON.parse(fs.readFileSync(base + '.json', 'utf8')), { pass: true });
  assert.match(path.basename(base), /^soak-t1-2026-11-25T10-00-00-000Z-\d+$/);
});

test('SOAK-01 처리기: 믿는 화면 검사 뒤에만', () => {
  const h = {}; let checked = 0;
  wire({ handle: (c, f) => { h[c] = f; } }, (e) => { checked++; if (!e.ok) throw new Error('untrusted'); }, mk({}, tmp()));
  assert.throws(() => h['cw:soak-config']({ ok: false }));
  assert.throws(() => h['cw:soak-write']({ ok: false }, { kind: 'start' }));
  assert.equal(h['cw:soak-config']({ ok: true }), null);
  assert.deepEqual(h['cw:soak-write']({ ok: true }, { kind: 'start' }), { logged: false });
  assert.equal(checked, 4);
});

test('SOAK-01 fromApp: CW_SOAK일 때만 렌더러 gc()·정밀 힙 스위치 · 앱 메모리는 작업 메모리 합(KB → 바이트)', () => {
  const sw = [], dir = tmp();
  const app = { commandLine: { appendSwitch: (a, b) => sw.push([a, b]) }, getPath: () => dir, getAppMetrics: () => [{ memory: { workingSetSize: 1000 } }, { memory: { workingSetSize: 24 } }] };
  require('./soak-log.cjs').fromApp(app, {});
  assert.deepEqual(sw, []);
  const log = require('./soak-log.cjs').fromApp(app, { CW_SOAK: '{"minutes":1}' });
  assert.deepEqual(sw, [['js-flags', '--expose-gc'], ['enable-precise-memory-info', undefined]]);
  assert.equal(log.handleWrite({ kind: 'sample', sample: { t: 1 } }).appMem, 1024 * 1024);
  assert.ok(fs.readdirSync(path.join(dir, 'Creative-Workstation', 'logs')).some((f) => f.endsWith('.jsonl')));
});
