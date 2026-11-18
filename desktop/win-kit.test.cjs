'use strict';
// WIN-KIT-01: main 쪽 고리 — 시험 기록이 꺼져 있으면 원래 동작 그대로(아무것도 남기지 않음), 켜져 있을 때만 시험 폴더·기록.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { createWinKit } = require('./win-kit.cjs');
const { createLibraryStore } = require('./library-store.cjs');

const fakeLog = () => { const notes = []; return { notes, note: (x) => notes.push(JSON.parse(JSON.stringify(x))) }; };
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'winkit-'));

test('꺼짐(CW_DEVICE_LOG 없음): 라이브러리는 원래 폴더 · 감싼 함수는 그대로 · 대량 시험은 off', async () => {
  const k = createWinKit({ deviceLog: null, env: { CW_WIN_KIT_LIBRARY: '/should/not/use' }, createLibraryStore });
  assert.equal(k.on, false);
  assert.equal(k.libraryDir('/docs/Library'), '/docs/Library'); // 환경 변수만으로는 시험 폴더로 바꾸지 않음
  assert.deepEqual(k.timedLibrary('library-read', () => ({ json: 'x' })), { json: 'x' });
  assert.equal(k.bulkProbe('{}').status, 'off');
  assert.equal(await k.pictureStart(7421, () => Promise.resolve({ status: 'listening' })).then((v) => v.status), 'listening');
  k.secondInstance(); k.pictureState('connected');
});

test('켜짐 + 시험 라이브러리: 시험 폴더 · 읽기/쓰기 시간·오류 유무 기록(글 내용은 없음)', () => {
  const log = fakeLog(), dir = tmp();
  const k = createWinKit({ deviceLog: log, env: { CW_WIN_KIT_LIBRARY: dir }, createLibraryStore });
  assert.equal(k.libraryDir('/docs/Library'), dir);
  const store = createLibraryStore(k.libraryDir('/docs/Library'));
  const json = JSON.stringify({ version: 1, items: [], externals: [] });
  k.timedLibrary('library-write', () => store.write(json), json.length);
  k.timedLibrary('library-read', () => store.read());
  fs.writeFileSync(path.join(dir, 'library.json'), '{broken');
  const r = k.timedLibrary('library-read', () => store.read());
  assert.ok(r.error); assert.equal(fs.readFileSync(path.join(dir, 'library.json'), 'utf8'), '{broken'); // 지우지 않음
  assert.deepEqual(log.notes.map((n) => [n.kind, n.ok, n.hasError, n.test]), [['library-write', true, false, true], ['library-read', true, false, true], ['library-read', false, true, true]]);
  assert.ok(!JSON.stringify(log.notes).includes('version')); // 라이브러리 글 내용은 남기지 않음
});

test('대량 시험: 따로 만든 시험 저장소에 쓰고 다시 읽음 — 앱이 쓰는 library.json은 건드리지 않음', () => {
  const log = fakeLog(), dir = tmp();
  fs.writeFileSync(path.join(dir, 'library.json'), 'APP LIBRARY');
  const k = createWinKit({ deviceLog: log, env: { CW_WIN_KIT_LIBRARY: dir }, createLibraryStore });
  const items = Array.from({ length: 50 }, (_, i) => ({ id: `i${i}`, record: { projectJson: JSON.stringify({ n: i, pad: 'x'.repeat(2000) }) } }));
  const r = k.bulkProbe(JSON.stringify({ version: 1, items, externals: [] }));
  assert.equal(r.status, 'measured'); assert.equal(r.newBlobs, 50); assert.equal(r.missing, 0);
  assert.equal(JSON.parse(r.json).items[7].record.projectJson, JSON.stringify({ n: 7, pad: 'x'.repeat(2000) })); // 다시 채워 읽음
  assert.equal(fs.readFileSync(path.join(dir, 'library.json'), 'utf8'), 'APP LIBRARY');
  assert.equal(log.notes[0].kind, 'bulk-probe'); assert.equal(log.notes[0].json, undefined);
  assert.throws(() => k.bulkProbe(42), TypeError);
  // 켜졌지만 시험 라이브러리 폴더가 없으면 하지 않음(사용자 문서 폴더에 쓰지 않음)
  assert.equal(createWinKit({ deviceLog: fakeLog(), env: {}, createLibraryStore }).bulkProbe('{}').status, 'off');
});

test('포트 잡힘(CW-207): 화면 받기 시작 실패를 포트·사용 중으로 기록하고 오류는 그대로 던짐 · 상태 글·두 번째 실행 기록', async () => {
  const log = fakeLog();
  const k = createWinKit({ deviceLog: log, env: {}, createLibraryStore });
  await assert.rejects(k.pictureStart(7421, () => Promise.reject(new Error('TouchDesigner 화면 받기(포트 7421)를 열 수 없습니다: listen EADDRINUSE: address already in use 127.0.0.1:7421'))), /EADDRINUSE/);
  await k.pictureStart(7421, () => ({ status: 'listening' }));
  k.pictureState('refused:bad-token'); k.pictureState({ not: 'text' }); k.secondInstance();
  assert.deepEqual(log.notes.map((n) => n.kind), ['picture-port', 'picture-port', 'picture-state', 'second-instance']);
  assert.equal(log.notes[0].inUse, true); assert.equal(log.notes[0].ok, false); assert.equal(log.notes[1].ok, true);
  assert.equal(log.notes[2].state, 'refused:bad-token');
});

test('키트 스크립트: 앱이 읽는 시험 파일은 BOM 없이 씀 — BOM이 붙으면 library.json이 "읽을 수 없음"이 되어 partial(빠진 것 알림) 시험이 다른 것을 잼(실측 2026-11-17)', () => {
  const dir = tmp(), store = createLibraryStore(dir);
  const partial = '{"version":1,"items":[{"id":"m","record":{"projectJson":"@blob:' + '0'.repeat(63) + '1"}}],"externals":[]}';
  fs.writeFileSync(path.join(dir, 'library.json'), '\uFEFF' + partial);
  assert.ok(store.read().error); // BOM이 붙은 글: 앱은 망가진 것으로 봄(실기기에서 본 그대로)
  fs.writeFileSync(path.join(dir, 'library.json'), partial);
  const r = store.read(); assert.equal(r.error, undefined); assert.equal(r.missing.length, 1); // BOM 없이: 목록은 열리고 빠진 것 1
  const lib = fs.readFileSync(path.join(__dirname, '..', 'integrations', 'win-kit', 'library.ps1'), 'utf8');
  assert.ok(!/Set-Content[^\n]*(\$index|library\.json)/.test(lib), 'library.ps1이 library.json을 Set-Content(BOM)로 씀');
  assert.match(lib, /UTF8Encoding\(\$false\)/);
  const setup = fs.readFileSync(path.join(__dirname, '..', 'integrations', 'win-kit', 'setup.ps1'), 'utf8');
  assert.ok(!/Set-Content[^\n]*broken-(truncated|wrong-kind)/.test(setup), 'setup.ps1이 잘린·종류 다른 시험 파일을 BOM으로 씀');
});
