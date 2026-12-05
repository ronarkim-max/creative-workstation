'use strict';
// BLEND-EMBED-01(#112) 합침 — 앱 관리 폴더(가져오기 사본·경로 지킴·렌더 그림). 등급: unit(진짜 파일 · 가짜 사이드카 관리자).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), crypto = require('node:crypto');
const { createBlendStore, typedMeshes, bakedNames } = require('./blend-store.cjs');

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
function setup({ pick, kind = 'embedded', ping = true } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cw-blend-store-'));
  const src = path.join(root, 'orig', '나무 scene.blend'); fs.mkdirSync(path.dirname(src)); fs.writeFileSync(src, 'BLENDER-fake-bytes');
  const seen = [];
  const car = {
    status: () => ({ kind, state: kind === 'none' ? 'missing' : 'ready', detail: kind === 'none' ? '내장 Blender 없음' : '', blenderVersion: '5.3.0' }),
    request: async (req) => { seen.push(req); if (req.type === 'ping') return ping ? { id: 1, gen: req.gen, ok: true, type: 'done' } : { id: 1, gen: req.gen, ok: false, code: 'blender-error', error: '안 켜짐' }; if (req.type === 'render') { fs.writeFileSync(req.out, PNG); return { id: req.id, gen: req.gen, ok: true, type: 'rendered', out: req.out, ms: 7 }; } return { id: req.id, gen: req.gen, ok: true, type: 'done' }; },
  };
  const dir = path.join(root, 'userData', 'blend-scenes');
  const store = createBlendStore({ dir, fs, car, pickFile: async () => (pick === undefined ? src : pick) });
  return { root, src, dir, seen, store };
}
const gen = { work: 'n', seq: 1 };

test('가져오기: 원본은 읽기만 — 지문 이름 사본을 관리 폴더에, 답은 이름(상대)만', async () => {
  const { src, dir, store } = setup();
  const before = fs.readFileSync(src), mtime = fs.statSync(src).mtimeMs;
  const r = await store.importScene();
  const sha = crypto.createHash('sha256').update(before).digest('hex');
  assert.deepEqual(r, { status: 'ok', copy: `${sha}.blend`, source: { name: '나무 scene.blend', sha256: sha }, blenderVersion: '5.3.0' });
  assert.deepEqual(fs.readFileSync(path.join(dir, r.copy)), before);
  assert.deepEqual(fs.readFileSync(src), before); assert.equal(fs.statSync(src).mtimeMs, mtime);
  // 같은 원본을 다시 가져오면 사본을 다시 쓰지 않음
  const m1 = fs.statSync(path.join(dir, r.copy)).mtimeMs; await store.importScene();
  assert.equal(fs.statSync(path.join(dir, r.copy)).mtimeMs, m1);
  assert.deepEqual(fs.readdirSync(dir), [r.copy]);
});

test('가져오기: 취소 · .blend 아님 · 내장 Blender 없음 · 못 켬은 정직하게', async () => {
  assert.deepEqual(await setup({ pick: null }).store.importScene(), { status: 'cancel' });
  const t = setup(); const txt = path.join(t.root, 'a.txt'); fs.writeFileSync(txt, 'x');
  assert.equal((await createBlendStore({ dir: t.dir, fs, car: { status: () => ({ kind: 'embedded' }), request: async () => ({ ok: true }) }, pickFile: async () => txt }).importScene()).status, 'error');
  const none = await setup({ kind: 'none' }).store.importScene();
  assert.deepEqual(none, { status: 'error', why: '내장 Blender 없음' });
  const dead = await setup({ ping: false }).store.importScene();
  assert.equal(dead.status, 'error'); assert.match(dead.why, /못 켰어요.*안 켜짐/);
});

test('요청: 화면은 이름만 — open/save/render를 관리 폴더 절대 경로로, 답의 그림은 다시 이름으로', async () => {
  const { dir, seen, store } = setup();
  await store.request({ id: 3, gen, type: 'open', path: 'abc.blend' });
  assert.equal(seen.at(-1).path, path.join(dir, 'abc.blend'));
  const r = await store.request({ id: 4, gen, type: 'render', out: 'render-n-1.png', width: 8, height: 8, samples: 1 });
  assert.equal(seen.at(-1).out, path.join(dir, 'renders', 'render-n-1.png'));
  assert.deepEqual(r, { id: 4, gen, ok: true, type: 'rendered', out: 'render-n-1.png', ms: 7 });
  assert.match(store.renderImage('render-n-1.png'), /^data:image\/png;base64,iVBOR/);
  const pass = { id: 5, gen, type: 'evaluate', measures: [] }; await store.request(pass); assert.deepEqual(seen.at(-1), { ...pass, enc: 'b64' }); // RT-VIEW-01: 평가는 메시를 base64 바이트로 받음(typedMeshes가 형식 배열로 풂)
});

test('BLEND-QUALITY-01 보기 그림: view-*.png는 views/에 — 사람이 누른 렌더(renders/)와 섞이지 않고 최근 4장만 남음', async () => {
  const { dir, seen, store } = setup();
  await store.request({ id: 3, gen, type: 'open', path: 'abc.blend' });
  for (let i = 1; i <= 6; i++) {
    const r = await store.request({ id: 10 + i, gen, type: 'render', out: `view-n-${i}.png`, width: 8, height: 8, engine: 'WORKBENCH' });
    assert.equal(r.ok, true); assert.equal(r.out, `view-n-${i}.png`)
    assert.equal(seen.at(-1).out, path.join(dir, 'views', `view-n-${i}.png`))
    const t = Date.now() / 1000 + i; fs.utimesSync(path.join(dir, 'views', `view-n-${i}.png`), t, t)
  }
  await store.request({ id: 30, gen, type: 'render', out: 'view-n-7.png', width: 8, height: 8 })
  assert.equal(fs.readdirSync(path.join(dir, 'views')).length, 4)
  assert.ok(!fs.existsSync(path.join(dir, 'renders')) || fs.readdirSync(path.join(dir, 'renders')).length === 0)
  assert.match(store.renderImage('view-n-7.png'), /^data:image\/png;base64,iVBOR/)
  assert.equal(store.renderImage('view-n-1.png'), null) // 오래된 보기 그림은 지워짐
});

test('TIDE-ANIM-01 애니메이션 프레임: anim-*.png는 anim/에 — 묶음(열쇠·판)마다, 가장 최근 2묶음만 남고 그 안 프레임은 다 남음', async () => {
  const { dir, seen, store } = setup();
  await store.request({ id: 3, gen, type: 'open', path: 'abc.blend' });
  let id = 40;
  const put = async (set, f) => { const r = await store.request({ id: id++, gen, type: 'render', out: `anim-${set}-f${f}.png`, width: 8, height: 8, frame: f }); assert.equal(r.ok, true); assert.equal(r.out, `anim-${set}-f${f}.png`); assert.equal(seen.at(-1).out, path.join(dir, 'anim', `anim-${set}-f${f}.png`)) };
  for (const f of [1, 2, 3]) await put('k1-r1', f)
  for (const f of [1, 2]) await put('k2-r1', f)
  assert.equal(fs.readdirSync(path.join(dir, 'anim')).length, 5) // 두 묶음 — 아직 안 지움
  await put('k3-r1', 1) // 셋째 묶음 → 가장 오래된 k1 묶음이 지워짐
  assert.deepEqual(fs.readdirSync(path.join(dir, 'anim')).sort(), ['anim-k2-r1-f1.png', 'anim-k2-r1-f2.png', 'anim-k3-r1-f1.png'])
  for (const f of [2, 3, 4]) await put('k3-r1', f) // 같은 묶음 안에서는 지우지 않음
  assert.equal(fs.readdirSync(path.join(dir, 'anim')).length, 6)
  assert.match(store.renderImage('anim-k3-r1-f4.png'), /^data:image\/png;base64,iVBOR/)
  assert.equal(store.renderImage('anim-k1-r1-f1.png'), null)
  assert.ok(!fs.existsSync(path.join(dir, 'views')) && !fs.existsSync(path.join(dir, 'renders')))
});

test('신뢰 경계: 절대 경로 · .. · 폴더 구분 · 다른 확장자는 사이드카까지 가지 않는다', async () => {
  const { root, seen, store } = setup();
  const outside = path.join(root, 'orig', '나무 scene.blend');
  for (const bad of [outside, '../orig/x.blend', 'a/b.blend', 'a\\b.blend', '..blend', 'x.blend\0', 'x.txt', '', null, 7, {}]) {
    for (const type of ['open', 'save']) {
      const r = await store.request({ id: 9, gen, type, path: bad });
      assert.equal(r.ok, false, `${type} ${String(bad)}`); assert.equal(r.code, 'bad-request'); assert.deepEqual(r.gen, gen);
    }
  }
  for (const bad of [path.join(root, 'x.png'), '../x.png', 'renders/x.png', 'x.blend', null]) {
    assert.equal((await store.request({ id: 9, gen, type: 'render', out: bad, width: 8, height: 8 })).ok, false, String(bad));
    assert.equal(store.renderImage(bad), null);
  }
  assert.equal(seen.length, 0);
  assert.equal((await store.request(null)).ok, false);
  // PNG가 아닌 내용은 그림으로 내보내지 않음
  fs.mkdirSync(path.join(store.dir, 'renders'), { recursive: true }); fs.writeFileSync(path.join(store.dir, 'renders', 'fake.png'), 'not a png at all');
  assert.equal(store.renderImage('fake.png'), null); assert.equal(store.renderImage('none.png'), null);
});

test('예제 장면: 화면은 이름만 — 아는 이름은 배포본 파일을 같은 사본 길로, 모르는 이름·경로는 거절(열기 창을 띄우지 않음)', async () => {
  const t = setup({ pick: null }); // 열기 창은 취소로 답함 — 예제 길이 그걸 부르면 cancel이 나옴
  const store = createBlendStore({ dir: t.dir, fs, car: { status: () => ({ kind: 'embedded', blenderVersion: '5.3.0' }), request: async (r) => ({ id: 1, gen: r.gen, ok: true, type: 'done' }) }, pickFile: async () => { throw new Error('열기 창을 부르면 안 됨'); }, examples: { test: t.src, gone: path.join(t.root, 'none.blend') } });
  const r = await store.importScene({ example: 'test' });
  assert.equal(r.status, 'ok'); assert.equal(r.source.name, '나무 scene.blend'); assert.ok(fs.existsSync(path.join(t.dir, r.copy)));
  for (const bad of ['nope', t.src, '../x', '__proto__', 'constructor', 7, null, {}]) assert.deepEqual(await store.importScene({ example: bad }), { status: 'error', why: '모르는 예제 장면' }, String(bad));
  assert.deepEqual(await store.importScene({ example: 'gone' }), { status: 'error', why: '예제 장면 파일이 배포본에 없어요' });
});

test('배포본에 드는 빈 장면 파일(첫 짓기의 출발)이 있고 .blend 머리다 — 내용 검증은 진짜 Blender로(integrations/tests)', () => {
  const b = fs.readFileSync(path.join(__dirname, '..', 'integrations/blender-embed/examples/empty.blend'));
  assert.ok(b.length > 10_000 && b.length < 2_000_000, String(b.length));
  assert.ok(b.subarray(0, 7).toString('latin1') === 'BLENDER' || b.readUInt32BE(0) === 0x28b52ffd, '머리가 .blend가 아님');
});

test('#111 첨부 읽기: 따로 켠 실행기로 열고 읽은 뒤 끔 — 편집용 실행기에는 아무것도 안 보냄 · 임시 사본은 지움 · 머리가 .blend가 아니면 넘기지 않음', async () => {
  const t = setup();
  const made = [];
  const makeAnalysisCar = () => { const c = { sent: [], disposed: false, status: () => ({ kind: 'bpy-python' }), dispose() { this.disposed = true; },
    request: async function (r) { this.sent.push(r); return r.type === 'read' ? { id: 2, gen: r.gen, ok: true, type: 'scene', scene: { file: { name: path.basename(r.path || 'x') }, sawFile: fs.existsSync(this.sent[0].path) } } : { id: 1, gen: r.gen, ok: true, type: 'done' }; } }; made.push(c); return c; };
  const store = createBlendStore({ dir: t.dir, fs, car: { status: () => ({ kind: 'embedded' }), request: async (r) => { t.seen.push(r); return { ok: true }; } }, pickFile: async () => null, makeAnalysisCar });
  const bytes = new Uint8Array(Buffer.from('BLENDER-v503 some bytes'));
  const r = await store.analyze(bytes);
  assert.equal(r.ok, true); assert.equal(r.scene.sawFile, true); assert.equal(r.sha256, crypto.createHash('sha256').update(bytes).digest('hex'));
  assert.deepEqual(made[0].sent.map((x) => x.type), ['open', 'read']); assert.equal(made[0].disposed, true);
  assert.equal(path.dirname(made[0].sent[0].path), path.join(t.dir, 'analyze')); assert.equal(fs.existsSync(made[0].sent[0].path), false);
  assert.equal(t.seen.length, 0);
  for (const bad of [new Uint8Array(Buffer.from('#!/bin/sh\nrm -rf ~ ......')), new Uint8Array(3), 'BLENDER as a string', null, [66, 76]]) assert.equal((await store.analyze(bad)).ok, false);
  assert.equal(made.length, 1); // 거절된 것은 실행기를 켜지도 않음
  assert.deepEqual(await createBlendStore({ dir: t.dir, fs, car: {}, pickFile: async () => null }).analyze(bytes), { ok: false, why: '내장 Blender 없음' });
});

test('AI-BLEND-KEEP-01 떠 두기: 사이드카가 새 임시 파일에 copy로 씀 → 지문 이름 사본으로 옮김 · 열린 사본·원본은 그대로 · 같은 지문이면 있는 것을 씀 · 실패하면 임시 파일 안 남김', async () => {
  const t = setup(); const imp = await t.store.importScene(); const copyBytes = fs.readFileSync(path.join(t.dir, imp.copy));
  let body = 'BLENDER-kept-scene-with-AI-tower';
  const car = { status: () => ({ kind: 'embedded', blenderVersion: '5.3.0' }), request: async (req) => { t.seen.push(req); if (req.type === 'save') { if (body === null) return { id: req.id, gen: req.gen, ok: false, code: 'bad-request', error: '먼저 open' }; fs.writeFileSync(req.path, body); } return { id: req.id, gen: req.gen, ok: true, type: 'done', note: 'kept' }; } };
  const store = createBlendStore({ dir: t.dir, fs, car, pickFile: async () => null });
  const r = await store.request({ id: 5, gen, type: 'save', snapshot: true });
  const sha = crypto.createHash('sha256').update(body).digest('hex');
  assert.deepEqual(r, { id: 5, gen, ok: true, type: 'kept', copy: `${sha}.blend`, sha256: sha });
  const sent = t.seen.at(-1); assert.equal(sent.type, 'save'); assert.equal(sent.copy, true); assert.ok(path.isAbsolute(sent.path) && path.dirname(sent.path) === t.dir && /^keep-.+\.blend$/.test(path.basename(sent.path)));
  assert.equal(fs.readFileSync(path.join(t.dir, r.copy), 'utf8'), body);
  assert.deepEqual(fs.readFileSync(path.join(t.dir, imp.copy)), copyBytes); assert.equal(fs.readFileSync(t.src, 'utf8'), 'BLENDER-fake-bytes');
  assert.deepEqual(fs.readdirSync(t.dir).sort(), [imp.copy, r.copy].sort()); // 임시 이름은 안 남음
  const again = await store.request({ id: 6, gen, type: 'save', snapshot: true }); assert.equal(again.copy, r.copy); assert.equal(fs.readdirSync(t.dir).length, 2);
  body = null; const bad = await store.request({ id: 7, gen, type: 'save', snapshot: true }); assert.equal(bad.ok, false); assert.equal(fs.readdirSync(t.dir).length, 2);
});

test('PERF-LINK-01 typedMeshes: 평가 답의 메시만 형식 배열로(값 그대로 · 같음 표시·다른 답은 그대로) — 화면 IPC가 바이트 덩어리로 옮김', () => {
  const r = { id: 1, gen: { work: 'w', seq: 1 }, ok: true, type: 'evaluated', ms: 2, measures: [{ name: 'area', object: 'A', value: 1.5 }],
    meshes: [{ object: 'A', positions: [0, 0.5, 1.25, 2, 0, 0], indices: [0, 1, 1], normals: [0, 0, 1, 0, 0, 1], fp: 'f1', material: { name: 'm', color: [1, 0, 0] } }, { object: 'B', fp: 'f2', same: true }] };
  const t = typedMeshes(r);
  assert.ok(t.meshes[0].positions instanceof Float32Array); assert.ok(t.meshes[0].indices instanceof Uint32Array); assert.ok(t.meshes[0].normals instanceof Float32Array);
  assert.deepEqual([...t.meshes[0].positions], [0, 0.5, 1.25, 2, 0, 0]); assert.deepEqual([...t.meshes[0].indices], [0, 1, 1]);
  assert.deepEqual(t.meshes[0].material, r.meshes[0].material); assert.equal(t.meshes[0].fp, 'f1');
  assert.deepEqual(t.meshes[1], { object: 'B', fp: 'f2', same: true }); assert.deepEqual(t.measures, r.measures);
  for (const other of [{ ok: true, type: 'scene', scene: {} }, { ok: false, error: 'x' }, null]) assert.equal(typedMeshes(other), other);
});

test('RT-VIEW-01 typedMeshes b64·faceMaterial: 사이드카가 base64로 보낸 점·삼각형·면 재질을 같은 값의 형식 배열로 · bake 답은 이름만 + UV 메시', () => {
  const f32 = (a) => Buffer.from(new Float32Array(a).buffer).toString('base64'), u32 = (a) => Buffer.from(new Uint32Array(a).buffer).toString('base64');
  const r = { id: 1, gen: { work: 'w', seq: 1 }, ok: true, type: 'evaluated', ms: 1, measures: [],
    meshes: [{ object: 'A', enc: 'b64', positions: f32([0, 0.5, 1.25, 2, 0, 0, 1, 1, 1]), normals: f32([0, 0, 1, 0, 0, 1, 0, 0, 1]), indices: u32([0, 1, 2]), materials: ['m1', 'm2'], faceMaterial: Buffer.from([1]).toString('base64') },
      { object: 'B', positions: [0, 0, 0], indices: [0, 0, 0], materials: ['m1'] }] };
  const t = typedMeshes(r);
  assert.ok(t.meshes[0].positions instanceof Float32Array); assert.deepEqual([...t.meshes[0].positions], [0, 0.5, 1.25, 2, 0, 0, 1, 1, 1]);
  assert.deepEqual([...t.meshes[0].indices], [0, 1, 2]); assert.deepEqual([...t.meshes[0].normals], [0, 0, 1, 0, 0, 1, 0, 0, 1]);
  assert.ok(t.meshes[0].faceMaterial instanceof Uint8Array); assert.deepEqual([...t.meshes[0].faceMaterial], [1]); assert.equal(t.meshes[0].enc, undefined);
  assert.deepEqual(t.meshes[1].materials, ['m1']); assert.equal(t.meshes[1].faceMaterial, undefined);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cw-bake-')), mesh = path.join(dir, 'bake-A-k-mesh.json');
  fs.writeFileSync(mesh, JSON.stringify({ positions: [0, 0, 0], normals: [0, 0, 1], uvs: [0.5, 0.25], indices: [0, 0, 0] }));
  const b = bakedNames({ ok: true, type: 'baked', bakes: [{ object: 'A', maps: { baseColor: path.join(dir, 'bake-A-k-baseColor.png'), normal: '/elsewhere/x.png' }, mesh }, { object: 'C', error: 'x' }] }, dir, fs);
  assert.deepEqual(b.bakes[0].maps, { baseColor: 'bake-A-k-baseColor.png' }); // 관리 폴더 밖 경로는 내보내지 않음
  assert.deepEqual([...b.bakes[0].mesh.uvs], [0.5, 0.25]); assert.equal(b.bakes[0].meshFile, 'bake-A-k-mesh.json'); assert.deepEqual(b.bakes[1], { object: 'C', error: 'x' });
  fs.rmSync(dir, { recursive: true, force: true });
});

test('TIDE-SKILLS2-01 typedMeshes vertexScalar: base64·배열 모두 같은 값의 Float32Array · props는 그대로', () => {
  const v = new Float32Array([0.25, -0.5, 1]), b64 = Buffer.from(v.buffer).toString('base64');
  const r = { ok: true, type: 'evaluated', meshes: [{ object: 'Cavern', positions: [0, 0, 0, 1, 0, 0, 0, 1, 0], indices: [0, 1, 2], vertexScalar: b64, vertexScalarName: 'tw_convex.0', props: { tw_salt_bloom: 0.3 } },
    { object: 'Crystal', positions: [0, 0, 0, 1, 0, 0, 0, 1, 0], indices: [0, 1, 2], vertexScalar: [0.1, 0.2, 0.3] }] };
  const t = typedMeshes(r);
  assert.ok(t.meshes[0].vertexScalar instanceof Float32Array); assert.deepEqual(Array.from(t.meshes[0].vertexScalar), [0.25, -0.5, 1]);
  assert.deepEqual(t.meshes[0].props, { tw_salt_bloom: 0.3 }); assert.equal(t.meshes[0].vertexScalarName, 'tw_convex.0');
  assert.deepEqual(Array.from(t.meshes[1].vertexScalar), Array.from(new Float32Array([0.1, 0.2, 0.3])));
});

test('D8-A adoptFile: Blender 창에서 고쳐 저장한 파일을 그대로 지문 사본으로 · 그 파일은 읽기만 · 잘못된 경로는 거절', async () => {
  const { root, dir, store } = setup();
  const edited = path.join(root, 'edited.blend'); fs.writeFileSync(edited, 'BLENDER-edited-vertices');
  const notBlend = path.join(root, 'fake.blend'); fs.writeFileSync(notBlend, 'hello');
  const before = fs.readFileSync(edited), mtime = fs.statSync(edited).mtimeMs, sha = crypto.createHash('sha256').update(before).digest('hex');
  assert.deepEqual(await store.adoptFile({ path: edited }), { status: 'ok', copy: `${sha}.blend`, sha256: sha });
  assert.deepEqual(fs.readFileSync(path.join(dir, `${sha}.blend`)), before);
  assert.deepEqual(fs.readFileSync(edited), before); assert.equal(fs.statSync(edited).mtimeMs, mtime);
  assert.equal((await store.adoptFile({ path: 'edited.blend' })).status, 'error');
  assert.equal((await store.adoptFile({ path: path.join(root, 'x.txt') })).status, 'error');
  assert.equal((await store.adoptFile({ path: path.join(root, 'none.blend') })).status, 'error');
  assert.match((await store.adoptFile({ path: notBlend })).why, /BLENDER/);
  const z = path.join(root, 'z.blend'); fs.writeFileSync(z, Buffer.from([0x28, 0xb5, 0x2f, 0xfd, 1, 2, 3, 4])); assert.equal((await store.adoptFile({ path: z })).status, 'ok'); // 압축 저장도 받음
  const link = path.join(root, 'link.blend'); fs.symlinkSync(edited, link); assert.match((await store.adoptFile({ path: link })).why, /링크/);
});

test('D8-C: 위상 연산(mesh-op)의 결과 메시 체크포인트 폴더는 데스크톱이 정함(관리 폴더 mesh/) — 화면이 보낸 meshDir은 버림 · 다른 편집·메시 읽기는 그대로', async () => {
  const { dir, seen, store } = setup();
  const op = { op: 'mesh-op', object: 'Box', topo: 'a'.repeat(40), kind: 'extrude', mode: 'face', verts: [0, 1, 2, 3], offset: [0, 0, 1], ckpt: 'ck-1', meshDir: '/elsewhere' };
  const mv = { op: 'mesh-verts', object: 'Box', topo: 'a'.repeat(40), verts: [0], co: [0, 0, 0] };
  await store.request({ id: 5, gen, type: 'edit', edits: [mv, op] });
  const sent = seen.at(-1);
  assert.deepEqual(sent.edits[0], mv);
  assert.equal(sent.edits[1].meshDir, path.join(dir, 'mesh'));
  assert.ok(fs.statSync(path.join(dir, 'mesh')).isDirectory());
  await store.request({ id: 6, gen, type: 'edit', edits: [mv] });
  assert.deepEqual(seen.at(-1).edits, [mv]);
  await store.request({ id: 7, gen, type: 'mesh', object: 'Box' });
  assert.deepEqual(seen.at(-1), { id: 7, gen, type: 'mesh', object: 'Box' });
});
