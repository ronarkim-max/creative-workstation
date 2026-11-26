'use strict';
// AUTOSAVE-DISK-01(요청표 97): 자동 저장·직전 작업을 앱 데이터 폴더 파일로도 — 원자적 쓰기 · 최근 N개 돌려 씀 · 크기 상한 · 깨진 파일은 지우지 않음.
// 등급: 단위(진짜 디스크 · 운영체제 임시 폴더 · 진짜 node fs). main 연결은 문자열 + ipc-parity/shell 시험, Electron userData 자리는 PC 확인.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createAutosaveDisk, wireApp, KEEP } = require('./autosave-disk.cjs');

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'cw-autosave-'));
const rec = (at, dirty = true, project = `{"name":"p${at}"}`) => JSON.stringify({ v: 1, at, dirty, project });

test('쓰고 읽기: 가장 새 기록 · 칸(autosave·previous)이 섞이지 않음 · 임시 파일이 남지 않음', async () => {
  const d = tmp(), disk = createAutosaveDisk({ dir: () => d });
  assert.equal((await disk.read({ slot: 'autosave' })).status, 'none');
  assert.equal((await disk.write({ slot: 'autosave', at: 100, text: rec(100) })).status, 'written');
  assert.equal((await disk.write({ slot: 'autosave', at: 200, text: rec(200) })).status, 'written');
  assert.equal((await disk.write({ slot: 'previous', at: 300, text: rec(300) })).status, 'written');
  const a = await disk.read({ slot: 'autosave' });
  assert.equal(a.status, 'ok'); assert.equal(JSON.parse(a.text).at, 200); assert.equal(a.broken, 0);
  assert.equal(JSON.parse((await disk.read({ slot: 'previous' })).text).at, 300);
  assert.deepEqual(fs.readdirSync(d).filter((f) => f.endsWith('.tmp')), []);
});

test('최근 KEEP개만 돌려 씀 — 더 오래된 우리 파일만 지우고 다른 파일은 건드리지 않음', async () => {
  const d = tmp(), disk = createAutosaveDisk({ dir: () => d });
  fs.writeFileSync(path.join(d, 'my-work.cwproj'), 'sacred'); // 이 폴더에 다른 파일이 있어도
  for (let i = 1; i <= KEEP + 3; i++) await disk.write({ slot: 'autosave', at: i * 10, text: rec(i * 10) });
  const ours = fs.readdirSync(d).filter((f) => f.startsWith('autosave-'));
  assert.equal(ours.length, KEEP);
  assert.equal(fs.readFileSync(path.join(d, 'my-work.cwproj'), 'utf8'), 'sacred');
  assert.equal(JSON.parse((await disk.read({ slot: 'autosave' })).text).at, (KEEP + 3) * 10);
});

test('겹쳐 불러도 순서대로 써서 마지막 것이 가장 새 것', async () => {
  const d = tmp(), disk = createAutosaveDisk({ dir: () => d });
  await Promise.all([1, 2, 3, 4].map((i) => disk.write({ slot: 'autosave', at: 1000, text: rec(1000, true, `{"n":${i}}`) })));
  assert.equal(JSON.parse((await disk.read({ slot: 'autosave' })).text).project, '{"n":4}');
});

test('크기 상한을 넘으면 쓰지 않고 too-big · 모양이 틀린 기록·모르는 칸은 거절', async () => {
  const d = tmp(), disk = createAutosaveDisk({ dir: () => d, maxBytes: 200 });
  const big = await disk.write({ slot: 'autosave', at: 1, text: rec(1, true, 'x'.repeat(500)) });
  assert.equal(big.status, 'too-big'); assert.equal(big.max, 200);
  assert.equal((await disk.write({ slot: 'autosave', at: 1, text: '{"v":2}' })).status, 'rejected');
  assert.equal((await disk.write({ slot: '../etc', at: 1, text: rec(1) })).status, 'rejected');
  assert.equal((await disk.read({ slot: '../etc' })).status, 'rejected');
  assert.equal(fs.readdirSync(d).length, 0);
});

test('깨진 파일(쓰다 꺼짐 등)은 지우지 않고 .broken으로 옆에 두고 센다 · 그다음 멀쩡한 것을 돌려줌', async () => {
  const d = tmp(), disk = createAutosaveDisk({ dir: () => d });
  await disk.write({ slot: 'autosave', at: 100, text: rec(100) });
  const cut = 'autosave-000000000000900-9999.json';
  fs.writeFileSync(path.join(d, cut), rec(900).slice(0, 20));
  const r = await disk.read({ slot: 'autosave' });
  assert.equal(r.status, 'ok'); assert.equal(JSON.parse(r.text).at, 100); assert.equal(r.broken, 1);
  assert.ok(fs.existsSync(path.join(d, `${cut}.broken`)), '깨진 파일은 그대로 남음');
});

test('쓰다가 이름 바꾸기 전에 꺼져도(임시 파일만 남음) 앞의 기록은 그대로 읽힘', async () => {
  const d = tmp(), disk = createAutosaveDisk({ dir: () => d });
  await disk.write({ slot: 'autosave', at: 100, text: rec(100) });
  fs.writeFileSync(path.join(d, 'autosave-000000000000200-0002.json.tmp'), rec(200).slice(0, 10));
  assert.equal(JSON.parse((await disk.read({ slot: 'autosave' })).text).at, 100);
});

test('wireApp: 채널 cw:autosave-disk · 믿는 화면만 · 자리는 userData/autosave', async () => {
  const d = tmp(); const handlers = {};
  wireApp({ handle: (n, fn) => { handlers[n] = fn; } }, (e) => { if (!e.ok) throw new Error('거절'); }, { getPath: (k) => { assert.equal(k, 'userData'); return d; } });
  assert.throws(() => handlers['cw:autosave-disk']({ ok: false }, { action: 'read', slot: 'autosave' }));
  assert.equal((await handlers['cw:autosave-disk']({ ok: true }, { action: 'write', slot: 'autosave', at: 5, text: rec(5) })).status, 'written');
  assert.ok(fs.readdirSync(path.join(d, 'autosave')).some((f) => f.startsWith('autosave-')));
  assert.equal((await handlers['cw:autosave-disk']({ ok: true }, { action: 'nope' })).status, 'rejected');
  const src = fs.readFileSync(path.join(__dirname, 'main.cjs'), 'utf8');
  // main.cjs 상한(STRUCT-WIRING-01): 앱 데이터 저장소 IPC는 app-stores.cjs 한 줄로 엶 → 거기서 이 파일의 wireApp을 부름
  assert.match(src, /require\('\.\/app-stores\.cjs'\)\.wireApp\(ipcMain, assertTrustedFrame, app\)/);
  const stores = fs.readFileSync(path.join(__dirname, 'app-stores.cjs'), 'utf8');
  assert.match(stores, /require\('\.\/autosave-disk\.cjs'\)\.wireApp\(ipcMain, assertTrustedFrame, app\)/);
  assert.match(stores, /require\('\.\/sample-store\.cjs'\)\.wireApp\(ipcMain, assertTrustedFrame, app\)/);
});

// FX-02(11-26): 버전(실험 갈래) 기록도 디스크 칸으로 — 'previous-' 칸이 'previous-versions-' 파일을 제 것으로 읽지 않음
const vrec = (at, workId = 'w1') => JSON.stringify({ v: 1, at, workId, versions: [{ id: 'v1' }] });
test('FX-02 칸 versions·previous-versions: 쓰고 읽기 · 겉모양 검사 · previous와 섞이지 않음 · 돌려 쓰기도 칸마다', async () => {
  const d = tmp(), disk = createAutosaveDisk({ dir: () => d });
  assert.equal((await disk.write({ slot: 'versions', at: 10, text: vrec(10) })).status, 'written');
  assert.equal((await disk.write({ slot: 'previous-versions', at: 20, text: vrec(20) })).status, 'written');
  assert.equal((await disk.write({ slot: 'previous', at: 5, text: rec(5) })).status, 'written');
  assert.equal(JSON.parse((await disk.read({ slot: 'versions' })).text).at, 10);
  assert.equal(JSON.parse((await disk.read({ slot: 'previous-versions' })).text).at, 20);
  const p = await disk.read({ slot: 'previous' });
  assert.equal(JSON.parse(p.text).at, 5); assert.equal(p.broken, 0); // previous-versions 파일을 깨진 previous로 보지 않음
  assert.equal((await disk.write({ slot: 'versions', at: 30, text: rec(30) })).status, 'rejected'); // 작품 기록 꼴은 버전 칸에 안 받음
  assert.equal((await disk.write({ slot: 'previous', at: 30, text: vrec(30) })).status, 'rejected');
  for (let i = 1; i <= KEEP + 2; i++) await disk.write({ slot: 'previous-versions', at: 100 + i, text: vrec(100 + i) });
  assert.equal(fs.readdirSync(d).filter((f) => f.startsWith('previous-versions-')).length, KEEP);
  assert.equal(fs.readdirSync(d).filter((f) => /^previous-\d/.test(f)).length, 1); // previous 칸 파일은 그대로
});
