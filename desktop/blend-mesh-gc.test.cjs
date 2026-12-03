'use strict';
// D8-CKPT-LIFE(사용자 승인 12-03 21:52): 메시 체크포인트 수명주기 — 참조 0만 대상 · 모르면 보존 · 격리 → 유예 뒤에만 삭제 · 되돌리기 · 검사 뒤 바뀐 파일 보호 ·
// 편집이 다시 찾으면 되돌림 · 가는 중인 편집 = 참조 · 저장 장부 · 중간에 죽여도 파일 잃지 않음. 등급: 데스크톱 node(진짜 파일 시스템 · 진짜 자식 프로세스 죽이기).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { createMeshGc, ckptsOfBytes, ckptsOfName, DAY } = require('./blend-mesh-gc.cjs');
const { createBlendStore } = require('./blend-store.cjs');

const T0 = 1_800_000_000_000;
function world() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cw-mesh-gc-'));
  const scenes = path.join(root, 'blend-scenes'), mesh = path.join(scenes, 'mesh'), auto = path.join(root, 'autosave'), lib = path.join(root, 'Library');
  for (const d of [mesh, auto, path.join(lib, 'blobs')]) fs.mkdirSync(d, { recursive: true });
  const clock = { t: T0 };
  const gc = createMeshGc({ dir: () => mesh, fs: fsp, sources: () => [auto, lib], now: () => clock.t, inflight: () => clock.inflight || [] });
  const put = (name, body = name, at = T0 + 60_000) => { const f = path.join(mesh, name); fs.writeFileSync(f, body); fs.utimesSync(f, new Date(at), new Date(at)); return f; };
  return { root, scenes, mesh, auto, lib, clock, gc, put };
}
const all = (refs) => ({ refs, complete: true });
const names = (s) => s.candidates.files.map((f) => f.name).sort();

test('이름·바이트에서 체크포인트 찾기: <ckpt>[.before].mesh.blend · 이스케이프된 JSON 안 "ckpt"', () => {
  assert.deepEqual(ckptsOfName('ck-1.mesh.blend'), ['ck-1']);
  assert.deepEqual(ckptsOfName('ck-1.before.mesh.blend'), ['ck-1.before', 'ck-1']);
  assert.equal(ckptsOfName('ck-1.mesh.blend.123.tmp'), null);
  assert.equal(ckptsOfName('kept-refs.json'), null);
  assert.deepEqual([...ckptsOfBytes(Buffer.from('{"project":"{\\"ckpt\\":\\"ck-x\\"}", "ckpt": "ck-y", "ckptx":"no"}'))].sort(), ['ck-x', 'ck-y']);
});

test('참조 0만 대상: 화면(작품·기록·저장 판) · 자동 저장(글 속 JSON) · 라이브러리 · 저장 장부 · 장부 전 파일 · 방금 쓴 파일 · 링크는 보존', async () => {
  const w = world();
  assert.equal((await w.gc.touch()).status, 'ok'); // 장부 = T0부터
  w.put('old.mesh.blend', 'old', T0 - 1000); // 장부 전(그때 저장한 파일이 가리켰는지 모름)
  for (const n of ['ck-a', 'ck-b', 'ck-c', 'ck-d', 'ck-e']) w.put(`${n}.mesh.blend`);
  w.put('ck-b.before.mesh.blend');
  fs.writeFileSync(path.join(w.auto, 'autosave-000000000000001-0001.json'), JSON.stringify({ v: 1, project: JSON.stringify({ ckpt: 'ck-c' }) }));
  fs.writeFileSync(path.join(w.lib, 'blobs', 'x.json'), '{"edits":[{"ckpt":"ck-d"}]}');
  assert.equal((await w.gc.recordSaved(Buffer.from('{"ckpt": "ck-e"}'))).status, 'ok');
  fs.symlinkSync(path.join(w.root, 'nowhere'), path.join(w.mesh, 'ln.mesh.blend'));
  w.clock.t = T0 + 10 * 60_000;
  w.put('fresh.mesh.blend', 'fresh', w.clock.t - 1000); // 방금(1분 안) = 작업 중
  const s = await w.gc.status(all(['ck-a']));
  assert.equal(s.status, 'ok', s.why);
  assert.deepEqual(names(s), ['ck-b.before.mesh.blend', 'ck-b.mesh.blend']);
  assert.equal(s.candidates.bytes, 'ck-b.before.mesh.blend'.length + 'ck-b.mesh.blend'.length);
  assert.deepEqual(s.kept, { old: 1, recent: 1, odd: 1, referenced: 4 });
  // 화면이 다 못 줌 · 모르는 이름 = 모름 → 아무것도 안 옮김
  for (const bad of [{ refs: ['ck-a'] }, { refs: ['../x'], complete: true }, null]) assert.equal((await w.gc.status(bad)).status, 'unknown');
  const q = await w.gc.quarantine({ refs: ['ck-a'], files: s.candidates.files });
  assert.equal(q.status, 'unknown');
  assert.ok(fs.existsSync(path.join(w.mesh, 'ck-b.mesh.blend')));
});

test('모르면 보존: 장부가 깨짐 · 자동 저장 폴더에 링크 · 관리 폴더가 링크 · 저장 때 장부를 못 씀', async () => {
  const w = world();
  await w.gc.touch(); w.put('ck-b.mesh.blend'); w.clock.t = T0 + DAY;
  fs.symlinkSync(path.join(w.root, 'x'), path.join(w.auto, 'odd.json'));
  assert.match((await w.gc.status(all([]))).why, /링크/);
  fs.unlinkSync(path.join(w.auto, 'odd.json'));
  assert.equal((await w.gc.status(all([]))).candidates.count, 1);
  fs.writeFileSync(path.join(w.mesh, 'kept-refs.json'), '{broken');
  assert.match((await w.gc.status(all([]))).why, /장부/);
  // 관리 폴더가 링크
  const v = world(); await v.gc.touch(); const real = path.join(v.root, 'real'); fs.renameSync(v.mesh, real); fs.symlinkSync(real, v.mesh);
  assert.equal((await v.gc.status(all([]))).status, 'unknown');
  // 저장 때 장부를 못 씀(깨진 장부 — 덮지 않음) → 보류 표식으로 그 체크포인트 보존(검토 REVISE 1 — 표식도 못 쓰는 경우는 아래 시험)
  const u = world(); await u.gc.touch(); u.put('ck-z.mesh.blend'); u.clock.t = T0 + 2 * 60_000; fs.writeFileSync(path.join(u.mesh, 'kept-refs.json'), 'nope');
  const ur = await u.gc.recordSaved(Buffer.from('{"ckpt":"ck-z"}'));
  assert.equal(ur.status, 'error'); assert.equal(ur.held, true);
  assert.equal(fs.readFileSync(path.join(u.mesh, 'kept-refs.json'), 'utf8'), 'nope');
  fs.writeFileSync(path.join(u.mesh, 'kept-refs.json'), JSON.stringify({ v: 1, since: T0, refs: [] }));
  u.clock.t = T0 + DAY;
  assert.equal((await u.gc.status(all([]))).candidates.count, 0);
});

test('격리 → 유예(7일) 전에는 안 지움 · 되돌리기 · 검사 뒤 바뀐 파일은 안 옮김 · 지우기 직전 참조가 생기면 지우지 않고 되돌림', async () => {
  const w = world();
  await w.gc.touch();
  for (const n of ['ck-1', 'ck-2', 'ck-3']) w.put(`${n}.mesh.blend`, `body-${n}`);
  w.clock.t = T0 + DAY;
  const s = await w.gc.status(all([]));
  assert.equal(s.candidates.count, 3);
  fs.writeFileSync(path.join(w.mesh, 'ck-3.mesh.blend'), 'changed after the check'); // 검사 뒤 바뀜
  const q = await w.gc.quarantine({ ...all([]), files: s.candidates.files });
  assert.equal(q.moved, 2); assert.equal(q.skipped, 1);
  assert.ok(fs.existsSync(path.join(w.mesh, 'ck-3.mesh.blend')));
  assert.ok(!fs.existsSync(path.join(w.mesh, 'ck-1.mesh.blend')));
  let st = await w.gc.status(all([]));
  assert.equal(st.quarantine.count, 2); assert.equal(st.expired.count, 0);
  assert.equal((await w.gc.purge(all([]))).deleted, 0); // 유예 전
  assert.deepEqual(await w.gc.restore({ batch: 'all' }), { status: 'restored', restored: 2, conflicts: 0 });
  assert.equal(fs.readFileSync(path.join(w.mesh, 'ck-1.mesh.blend'), 'utf8'), 'body-ck-1');
  // 다시 격리 → 8일 뒤: ck-2는 그사이 화면이 다시 가리킴 → 되돌림 · ck-1만 지움
  st = await w.gc.status(all([]));
  await w.gc.quarantine({ ...all([]), files: st.candidates.files.filter((f) => f.name !== 'ck-3.mesh.blend') });
  w.clock.t += 8 * DAY;
  st = await w.gc.status(all(['ck-2']));
  assert.equal(st.expired.count, 2);
  const p = await w.gc.purge(all(['ck-2']));
  assert.deepEqual({ d: p.deleted, r: p.restored }, { d: 1, r: 1 });
  assert.ok(!fs.existsSync(path.join(w.mesh, 'ck-1.mesh.blend')));
  assert.equal(fs.readFileSync(path.join(w.mesh, 'ck-2.mesh.blend'), 'utf8'), 'body-ck-2');
  assert.deepEqual(fs.readdirSync(path.join(w.mesh, 'quarantine')), []); // 빈 묶음 치움
  assert.equal((await w.gc.purge({ refs: [] })).status, 'unknown'); // 지우기도 참조를 다 받아야
});

test('blend-store: 메시 편집이 격리된 체크포인트를 찾으면 사이드카에 보내기 전에 되돌림 · 가는 중인 편집의 체크포인트 = 참조 · 장부를 먼저 만듦', async () => {
  const w = world();
  let seenFile = null, release, inStatus = null;
  const car = { status: () => ({ kind: 'bpy-python' }), request: async (req) => {
    seenFile = fs.existsSync(path.join(w.mesh, 'ck-r.mesh.blend'));
    if (req.edits.some((e) => e.ckpt === 'ck-slow')) { inStatus = await w.gc.status(all([])); await new Promise((r) => { release = r; }); }
    return { id: req.id, gen: req.gen, ok: true, type: 'done' };
  } };
  const store = createBlendStore({ dir: w.scenes, fs, pickFile: async () => null, car, meshGc: w.gc });
  const gc2 = createMeshGc({ dir: () => w.mesh, fs: fsp, now: () => w.clock.t, inflight: () => store.meshInflight() });
  const edit = (ckpt) => ({ id: 1, gen: { work: 'w', seq: 1 }, type: 'edit', edits: [{ op: 'mesh-op', object: 'Box', topo: 'a'.repeat(40), kind: 'merge', mode: 'vert', verts: [0, 1], ckpt }] });
  await store.request(edit('ck-first'));
  assert.ok(fs.existsSync(path.join(w.mesh, 'kept-refs.json'))); // 첫 메시 편집 전에 장부
  w.put('ck-r.mesh.blend'); w.put('ck-slow.mesh.blend'); w.clock.t = T0 + DAY;
  const s = await w.gc.status(all([]));
  await w.gc.quarantine({ ...all([]), files: s.candidates.files.filter((f) => f.name === 'ck-r.mesh.blend') });
  assert.ok(!fs.existsSync(path.join(w.mesh, 'ck-r.mesh.blend')));
  await store.request(edit('ck-r'));
  assert.equal(seenFile, true); // 사이드카가 볼 때 이미 제자리
  // 가는 중인 편집(ck-slow): 그동안 다른 정리(gc2 — 같은 폴더)에서 참조로 셈
  const pending = store.request(edit('ck-slow'));
  for (let i = 0; i < 100 && !release; i++) await new Promise((r) => setTimeout(r, 5));
  void inStatus;
  const mid = await gc2.status(all([]));
  assert.ok(!mid.candidates.files.some((f) => f.name === 'ck-slow.mesh.blend'));
  release(); await pending;
  const after = await gc2.status(all([]));
  assert.ok(after.candidates.files.some((f) => f.name === 'ck-slow.mesh.blend'));
});

test('저장 길: 작품(.json)을 쓰기 전에 그 체크포인트를 장부에 · WAV는 안 읽음', async () => {
  const { createSaveDownload } = require('./save-download.cjs');
  const order = [];
  const save = createSaveDownload({ ask: async (p) => p, write: () => order.push('write'), downloadsDir: () => '/d', companion: { tempFor: () => null, wavStarted() {}, wavDone: async () => {}, logDone: async () => {} },
    recordSaved: async (b) => { order.push(`record:${[...ckptsOfBytes(b)].join(',')}`); } });
  await save({ name: 'creative-workstation-a.json', bytes: new TextEncoder().encode('{"ckpt":"ck-s"}') });
  await save({ name: 'x.wav', bytes: new Uint8Array(4) });
  assert.deepEqual(order, ['record:ck-s', 'write', 'write']);
});

const CHILD = (mod, mesh, step, at) => `
const { createMeshGc } = require(${JSON.stringify(mod)});
let n = 0;
const gc = createMeshGc({ dir: () => ${JSON.stringify(mesh)}, fs: require('node:fs/promises'), now: () => ${at}, hook: (s) => { if (s === ${JSON.stringify(step)} && ++n === 2) process.kill(process.pid, 'SIGKILL'); } });
(async () => { const s = await gc.status({ refs: [], complete: true });
  if (${JSON.stringify(step)} === 'moved') await gc.quarantine({ refs: [], complete: true, files: s.candidates.files });
  else await gc.purge({ refs: [], complete: true });
  process.exit(0); })();`;

test('중간에 죽여도(SIGKILL) 파일을 잃지 않음: 격리 도중 → 모두 mesh/ 또는 격리 · 되돌리면 바이트 그대로 · 지우기 도중 → 기한 지난 것만 사라짐', async () => {
  const w = world();
  await w.gc.touch();
  const bodies = {};
  for (let i = 0; i < 5; i++) { bodies[`ck-${i}.mesh.blend`] = `bytes-${i}-${'x'.repeat(i * 100)}`; w.put(`ck-${i}.mesh.blend`, bodies[`ck-${i}.mesh.blend`]); }
  const mod = path.join(__dirname, 'blend-mesh-gc.cjs');
  const r = spawnSync(process.execPath, ['-e', CHILD(mod, w.mesh, 'moved', T0 + DAY)], { encoding: 'utf8' });
  assert.equal(r.signal, 'SIGKILL', r.stderr);
  const where = () => { const out = {}; for (const n of fs.readdirSync(w.mesh)) if (n.endsWith('.mesh.blend')) out[n] = fs.readFileSync(path.join(w.mesh, n), 'utf8');
    const q = path.join(w.mesh, 'quarantine'); if (fs.existsSync(q)) for (const b of fs.readdirSync(q)) for (const n of fs.readdirSync(path.join(q, b))) { assert.ok(!out[n], `둘 다 있음: ${n}`); out[n] = fs.readFileSync(path.join(q, b, n), 'utf8'); }
    return out; };
  assert.deepEqual(where(), bodies); // 죽은 순간에도 다섯 다 어딘가에 그대로
  w.clock.t = T0 + DAY;
  assert.ok((await w.gc.status(all([]))).quarantine.count >= 2);
  await w.gc.restore({ batch: 'all' });
  assert.deepEqual(Object.fromEntries(fs.readdirSync(w.mesh).filter((n) => n.endsWith('.mesh.blend')).map((n) => [n, fs.readFileSync(path.join(w.mesh, n), 'utf8')])), bodies);
  // 다 격리 → 8일 뒤 지우기 도중 죽임 → 남은 것은 격리에 그대로(되돌릴 수 있음)
  const s = await w.gc.status(all([])); await w.gc.quarantine({ ...all([]), files: s.candidates.files });
  const k = spawnSync(process.execPath, ['-e', CHILD(mod, w.mesh, 'deleted', T0 + 9 * DAY)], { encoding: 'utf8' });
  assert.equal(k.signal, 'SIGKILL', k.stderr);
  const left = where();
  assert.equal(Object.keys(left).length, 3); // 둘 지우고 죽음
  for (const [n, b] of Object.entries(left)) assert.equal(b, bodies[n]);
  w.clock.t = T0 + 9 * DAY;
  assert.equal((await w.gc.purge(all([]))).deleted, 3); // 이어서 끝냄
});

test('검토 REVISE 1: 저장 때 장부를 못 쓰면 보류 표식(다른 폴더) → 앱을 다시 켜도 그 체크포인트와 표식 시각 이전 파일은 보존 · 표식도 못 쓰면 이번 실행 정리 전체 모름 · 표식이 깨지면 모름 · 저장 답에 경고', async () => {
  const w = world();
  await w.gc.touch();
  w.put('ck-a.mesh.blend'); w.put('ck-before.mesh.blend'); // 둘 다 저장 전에 생김(ck-before는 아무도 안 가리킴)
  const failing = (what) => new Proxy(fsp, { get: (t, k) => (k === 'writeFile' || k === 'rename') ? async (p, ...r) => { if (what.some((x) => String(p).includes(x))) { const e = new Error('EACCES: permission denied'); e.code = 'EACCES'; throw e; } return t[k](p, ...r); } : t[k] });
  w.clock.t = T0 + 5 * 60_000;
  const bad = createMeshGc({ dir: () => w.mesh, fs: failing(['kept-refs']), now: () => w.clock.t });
  const r = await bad.recordSaved(Buffer.from('{"ckpt":"ck-a"}'));
  assert.equal(r.status, 'error'); assert.equal(r.held, true);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(w.scenes, 'mesh-gc-hold.json'), 'utf8')).refs, ['ck-a']);
  // 다시 켬(새 정리기 · 하루 뒤): ck-a(표식) · ck-before(표식 시각 이전) 보존 · 표식 뒤 새 파일만 대상
  w.clock.t = T0 + DAY; w.put('ck-after.mesh.blend', 'x', T0 + 10 * 60_000);
  const again = createMeshGc({ dir: () => w.mesh, fs: fsp, now: () => w.clock.t });
  const s = await again.status(all([]));
  assert.equal(s.status, 'ok', s.why);
  assert.deepEqual(names(s), ['ck-after.mesh.blend']);
  // 이미 격리된 ck-a를 표식이 가리키면 기한이 지나도 지우지 않고 되돌림
  const v = world(); await v.gc.touch(); v.put('ck-q.mesh.blend'); v.clock.t = T0 + DAY;
  const vs = await v.gc.status(all([])); await v.gc.quarantine({ ...all([]), files: vs.candidates.files });
  const vbad = createMeshGc({ dir: () => v.mesh, fs: failing(['kept-refs']), now: () => v.clock.t });
  assert.equal((await vbad.recordSaved(Buffer.from('{"ckpt":"ck-q"}'))).held, true);
  v.clock.t += 8 * DAY;
  const vp = await createMeshGc({ dir: () => v.mesh, fs: fsp, now: () => v.clock.t }).purge(all([]));
  assert.deepEqual({ d: vp.deleted, r: vp.restored }, { d: 0, r: 1 });
  assert.ok(fs.existsSync(path.join(v.mesh, 'ck-q.mesh.blend')));
  // 표식도 못 씀 → 이번 실행 정리 전체 모름
  const u = world(); await u.gc.touch(); u.put('ck-u.mesh.blend'); u.clock.t = T0 + DAY;
  const ubad = createMeshGc({ dir: () => u.mesh, fs: failing(['kept-refs', 'mesh-gc-hold']), now: () => u.clock.t });
  const ur = await ubad.recordSaved(Buffer.from('{"ckpt":"ck-u"}'));
  assert.equal(ur.held, false); assert.deepEqual(ur.ckpts, ['ck-u']); // 화면이 이 이름들을 localStorage에(mesh-refs.ts keepMeshHold)
  assert.match((await ubad.status(all([]))).why, /장부를 못 썼어요/);
  // 표식이 깨짐 = 모름
  fs.writeFileSync(path.join(w.scenes, 'mesh-gc-hold.json'), '{nope');
  assert.match((await again.status(all([]))).why, /보류 표식/);
  // 저장 답에 경고(저장 자체는 됨)
  const { createSaveDownload } = require('./save-download.cjs');
  let wrote = 0;
  const save = createSaveDownload({ ask: async (p) => p, write: () => { wrote++; }, downloadsDir: () => '/d', companion: { tempFor: () => null, wavStarted() {}, wavDone: async () => {}, logDone: async () => {} }, recordSaved: async () => ({ status: 'error', why: 'EACCES', held: true }) });
  const sr = await save({ name: 'creative-workstation-a.json', bytes: new TextEncoder().encode('{"ckpt":"ck-s"}') });
  assert.equal(wrote, 1); assert.equal(sr.ok, true); assert.match(sr.warning, /장부에 못 적었어요/);
});

test('검토 REVISE 2: 격리 폴더(mesh/quarantine)나 그 안 묶음이 링크면 관리 폴더 밖을 옮기거나 지우지 않고 멈춤', async () => {
  const w = world();
  await w.gc.touch(); w.put('ck-1.mesh.blend', 'one'); w.clock.t = T0 + DAY;
  const outside = path.join(w.root, 'outside'); fs.mkdirSync(path.join(outside, '1800000000000-deadbeef'), { recursive: true });
  fs.writeFileSync(path.join(outside, '1800000000000-deadbeef', 'ck-x.mesh.blend'), 'not ours');
  fs.symlinkSync(outside, path.join(w.mesh, 'quarantine'));
  const s = await w.gc.status(all([]));
  assert.equal(s.status, 'unknown'); assert.match(s.why, /격리 폴더/);
  w.clock.t += 30 * DAY;
  assert.equal((await w.gc.purge(all([]))).status, 'unknown');
  assert.equal((await w.gc.restore({ batch: 'all' })).status, 'unknown');
  assert.equal(fs.readFileSync(path.join(outside, '1800000000000-deadbeef', 'ck-x.mesh.blend'), 'utf8'), 'not ours');
  assert.equal(fs.readFileSync(path.join(w.mesh, 'ck-1.mesh.blend'), 'utf8'), 'one');
  // 진짜 격리 폴더 안 묶음 하나가 링크
  fs.unlinkSync(path.join(w.mesh, 'quarantine')); fs.mkdirSync(path.join(w.mesh, 'quarantine'));
  fs.symlinkSync(path.join(outside, '1800000000000-deadbeef'), path.join(w.mesh, 'quarantine', '1800000000001-cafebabe'));
  const t = await w.gc.purge(all([]));
  assert.notEqual(t.status, 'purged-outside');
  assert.equal(fs.readFileSync(path.join(outside, '1800000000000-deadbeef', 'ck-x.mesh.blend'), 'utf8'), 'not ours'); // 링크 묶음은 건너뜀(읽지도 지우지도 않음)
  assert.equal((await w.gc.restore({ batch: 'all' })).status, 'restored');
  assert.ok(!fs.existsSync(path.join(w.mesh, 'ck-x.mesh.blend')));
});
