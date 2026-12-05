'use strict';
// BLEND-EMBED-01(#112) 사이드카 관리자 시험 — 가짜 프로세스(진짜 Blender 시험은 integrations/tests/test_blender_sidecar.py).
// 확인: 찾기 순서 · 켜는 인자(창 없음·공장 설정·자동 실행 끔) · 사람 설정을 읽지 않는 환경 · 차례대로 하나씩 · 시간 초과 → 죽이고 다음 요청 때 다시 켜
// 마지막 사본 다시 열기 · 늦은 답 버리기 · 계속 죽으면 failed · 원본 덮어쓰기 막기.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { EventEmitter } = require('node:events');
const { createBlenderSidecar, findSidecar, sidecarEnv, vetRequest } = require('./blender-sidecar.cjs');

const RES = path.resolve('/app/resources'), INT = path.resolve('/app/integrations');
const EXE = path.join(RES, 'blender', 'blender.exe'), SCRIPT = path.join(INT, 'blender_sidecar.py');
const COPY = path.resolve('/work/scene.blend'), ORIGINAL = path.resolve('/home/me/original.blend');

function fakeWorld({ files = [EXE, SCRIPT], autoReady = true, answer } = {}) {
  const spawned = [], timers = [];
  const exists = (f) => files.includes(path.resolve(f));
  const spawn = (command, args, opts) => {
    const p = new EventEmitter();
    p.stdout = new EventEmitter(); p.stderr = new EventEmitter(); p.killed = false; p.got = [];
    p.stdin = { write: (s) => { for (const line of s.split('\n').filter(Boolean)) { const r = JSON.parse(line); p.got.push(r); const a = answer ? answer(r, p) : { ok: true, type: 'done' }; if (a) p.say({ id: r.id, gen: r.gen, ...a }); } }, end: () => {} };
    p.say = (obj) => p.stdout.emit('data', 'Blender noise line\nCWJ ' + JSON.stringify(obj) + '\n');
    p.kill = () => { p.killed = true; };
    p.die = (code = 1) => p.emit('exit', code, null);
    spawned.push({ command, args, opts, p });
    if (autoReady) queueMicrotask(() => p.say({ id: 0, gen: { work: '', seq: 0 }, ok: true, type: 'done', note: 'ready blend-embed-1 5.3.0' }));
    return p;
  };
  const setTimer = (fn, ms) => { const t = { fn, ms, on: true, unref() {} }; timers.push(t); return t; };
  const clearTimer = (t) => { if (t) t.on = false; };
  const fire = (ms) => { for (const t of timers.filter((x) => x.on && x.ms === ms)) { t.on = false; t.fn(); } };
  let clock = 0;
  const car = createBlenderSidecar({ env: { PATH: '/bin', APPDATA: 'C:\\Users\\me\\AppData', PYTHONPATH: '/evil' }, platform: 'win32', resources: RES, integrations: INT, exists, spawn, makeProfile: () => path.resolve('/tmp/cw-blend-profile'), now: () => clock, setTimer, clearTimer });
  return { car, spawned, timers, fire, tick: (ms) => { clock += ms; }, files };
}
const g = (seq) => ({ work: 'w', seq });

test('찾기: 배포본 안 blender.exe → CW_BLENDER_SIDECAR(bpy Python) → 없으면 정직하게 없음', () => {
  const ex = (list) => (f) => list.includes(path.resolve(f));
  const a = findSidecar({ platform: 'win32', resources: RES, integrations: INT, exists: ex([EXE, SCRIPT]) });
  assert.equal(a.kind, 'embedded'); assert.equal(a.command, EXE);
  assert.deepEqual(a.args, ['--background', '--factory-startup', '--disable-autoexec', '--python', SCRIPT, '--', '--stdio']);
  const py = path.resolve('/venv/bin/python3');
  const b = findSidecar({ env: { CW_BLENDER_SIDECAR: py }, platform: 'win32', resources: RES, integrations: INT, exists: ex([py, SCRIPT]) });
  assert.equal(b.kind, 'bpy-python'); assert.deepEqual(b.args, ['-s', SCRIPT, '--stdio']);
  const c = findSidecar({ env: {}, platform: 'win32', resources: RES, integrations: INT, exists: ex([SCRIPT, 'C:\\Program Files\\Blender Foundation\\Blender 5.2\\blender.exe']) });
  assert.equal(c.kind, 'none'); assert.match(c.detail, /내장 Blender 없음/); // 사람이 설치한 Blender는 쓰지 않음
});

test('환경: 사람 Blender 설정·PYTHONPATH를 넘기지 않고 BLENDER_USER_*는 임시 폴더', () => {
  const e = sidecarEnv({ PATH: '/bin', PYTHONPATH: '/evil', BLENDER_USER_SCRIPTS: '/home/me/scripts', APPDATA: 'x' }, '/tmp/p');
  assert.equal(e.PYTHONPATH, undefined); assert.equal(e.APPDATA, undefined);
  assert.equal(e.BLENDER_USER_SCRIPTS, path.join('/tmp/p', 'scripts')); assert.equal(e.BLENDER_USER_CONFIG, path.join('/tmp/p', 'config'));
  assert.equal(e.PYTHONNOUSERSITE, '1');
});

test('없으면 켜지 않고 not-found로 답함', async () => {
  const w = fakeWorld({ files: [SCRIPT] });
  assert.equal(w.car.status().state, 'missing');
  const r = await w.car.request({ id: 5, gen: g(1), type: 'ping' });
  assert.equal(r.ok, false); assert.equal(r.code, 'not-found'); assert.equal(r.id, 5); assert.equal(w.spawned.length, 0);
});

test('차례대로 하나씩: 앞 요청 답이 오기 전에는 다음 줄을 보내지 않고, 답은 화면이 준 id로', async () => {
  let hold = null;
  const w = fakeWorld({ answer: (r) => { if (r.type === 'evaluate') { hold = r; return null; } return { ok: true, type: 'done' }; } });
  const open = w.car.request({ id: 1, gen: g(1), type: 'open', path: COPY });
  const ev = w.car.request({ id: 2, gen: g(1), type: 'evaluate' });
  const ping = w.car.request({ id: 3, gen: g(1), type: 'ping' });
  assert.equal((await open).id, 1);
  await new Promise((r) => setImmediate(r));
  const p = w.spawned[0].p;
  assert.deepEqual(p.got.map((x) => x.type), ['open', 'evaluate']); // ping은 아직 안 감
  assert.equal(w.spawned[0].command, EXE); assert.equal(w.spawned[0].opts.env.BLENDER_USER_CONFIG, path.join(path.resolve('/tmp/cw-blend-profile'), 'config'));
  p.say({ id: 999, gen: g(1), ok: true, type: 'done' }); // 모르는 id → 버림
  p.say({ id: hold.id, gen: g(1), ok: true, type: 'evaluated', meshes: [], measures: [], ms: 3 });
  assert.equal((await ev).type, 'evaluated'); assert.equal((await ev).id, 2);
  assert.equal((await ping).id, 3);
  assert.equal(w.spawned.length, 1);
});

test('시간 초과 → 죽이고 blender-error, 다음 요청 때 다시 켜고 마지막 사본을 다시 엶(restarted 알림)', async () => {
  let stall = true;
  const w = fakeWorld({ answer: (r) => (r.type === 'evaluate' && stall ? null : { ok: true, type: 'done' }) });
  const seen = []; w.car.onStatus((s) => seen.push(s.state));
  await w.car.request({ id: 1, gen: g(1), type: 'open', path: COPY });
  const ev = w.car.request({ id: 2, gen: g(2), type: 'evaluate' });
  await new Promise((r) => setImmediate(r));
  w.fire(60_000);
  const r = await ev;
  assert.equal(r.ok, false); assert.equal(r.code, 'blender-error'); assert.match(r.error, /시간 초과/);
  assert.equal(w.spawned[0].p.killed, true);
  w.spawned[0].p.say({ id: 2, gen: g(2), ok: true, type: 'evaluated' }); // 죽인 뒤 늦게 온 답 → 버림(던지지 않음)
  stall = false;
  const again = await w.car.request({ id: 3, gen: g(3), type: 'read' });
  assert.equal(again.ok, true);
  assert.equal(w.spawned.length, 2);
  assert.deepEqual(w.spawned[1].p.got.map((x) => [x.type, x.path]), [['open', COPY], ['read', undefined]]);
  assert.ok(seen.includes('crashed') && seen.includes('restarted'), seen.join());
});

test('짧은 시간에 계속 죽으면 failed — 더 켜지 않고 이유를 알림, reset 뒤 다시', async () => {
  const w = fakeWorld({ answer: () => null });
  for (let i = 0; i < 4; i++) {
    const r = w.car.request({ id: i, gen: g(i), type: 'ping' });
    await new Promise((res) => setImmediate(res));
    w.spawned.at(-1).p.die(3);
    assert.equal((await r).code, 'blender-error');
    w.tick(1000);
  }
  assert.equal(w.car.status().state, 'failed');
  const n = w.spawned.length;
  assert.equal((await w.car.request({ id: 9, gen: g(9), type: 'ping' })).code, 'blender-error');
  assert.equal(w.spawned.length, n);
  assert.equal(w.car.reset().state, 'off');
});

test('경로 지킴: 원본 덮어쓰기·다른 파일 그림 덮어쓰기·상대 경로·모르는 요청은 bad-request(Blender에 닿지 않음)', async () => {
  const w = fakeWorld({ files: [EXE, SCRIPT, COPY, ORIGINAL] });
  await w.car.request({ id: 1, gen: g(1), type: 'open', path: COPY });
  const bad = [
    { id: 2, gen: g(2), type: 'save', path: ORIGINAL },
    { id: 3, gen: g(2), type: 'open', path: 'scene.blend' },
    { id: 4, gen: g(2), type: 'render', out: ORIGINAL.replace('.blend', '.png').replace('original', 'x'), width: 8, height: 8 },
    { id: 5, gen: g(2), type: 'exec', code: 'import os' },
    { id: 6, type: 'read' },
  ];
  w.files.push(path.resolve('/home/me/x.png'));
  for (const b of bad) { const r = await w.car.request(b); assert.equal(r.code, 'bad-request', JSON.stringify(b)); }
  assert.deepEqual(w.spawned[0].p.got.map((x) => x.type), ['open']);
  assert.equal((await w.car.request({ id: 7, gen: g(3), type: 'save', path: COPY })).ok, true); // 지금 연 사본에는 저장
  assert.equal(vetRequest({ type: 'save', gen: g(1), path: path.resolve('/new/copy2.blend') }, { lastOpen: COPY, written: new Set() }, () => false).error, undefined);
});

test('state(MOMENT-01): path 없이 · 절대 경로 .blend만(읽기만) — 상대 경로·다른 확장자는 거절', () => {
  const ctx = { lastOpen: COPY, written: new Set() };
  assert.equal(vetRequest({ type: 'state', gen: g(1) }, ctx, () => true).error, undefined);
  assert.equal(vetRequest({ type: 'state', gen: g(1), path: path.resolve('/hand/edited.blend') }, ctx, () => true).error, undefined);
  assert.match(vetRequest({ type: 'state', gen: g(1), path: 'edited.blend' }, ctx, () => true).error, /절대 경로/);
  // D8-B·C: mesh = 물체 이름 하나(읽기 · 미리 시험 — 장면은 안 바뀜)
  assert.equal(vetRequest({ type: 'mesh', gen: g(1), object: 'Box' }, ctx, () => true).error, undefined);
  assert.match(vetRequest({ type: 'mesh', gen: g(1) }, ctx, () => true).error, /object/);
  assert.match(vetRequest({ type: 'state', gen: g(1), path: path.resolve('/hand/edited.py') }, ctx, () => true).error, /절대 경로/);
  // BLEND-ALL-01: invert는 edits 목록과 함께만(장면은 안 바뀜 — 사이드카가 되돌리기만 만듦)
  assert.equal(vetRequest({ type: 'invert', gen: g(1), edits: [{ op: 'node-mute' }] }, ctx, () => true).error, undefined);
  assert.match(vetRequest({ type: 'invert', gen: g(1) }, ctx, () => true).error, /edits/);
});

test('BLEND-QUALITY-01 render engine: WORKBENCH·EEVEE·CYCLES(또는 없음)만 — 모르는 엔진은 Blender에 닿지 않음', () => {
  const ctx = { lastOpen: COPY, written: new Set() }, out = path.resolve('/managed/renders/view-n-1.png');
  for (const engine of [undefined, 'WORKBENCH', 'EEVEE', 'CYCLES']) assert.equal(vetRequest({ type: 'render', gen: g(1), out, width: 64, height: 64, ...(engine ? { engine } : {}) }, ctx, () => false).error, undefined, String(engine));
  assert.match(vetRequest({ type: 'render', gen: g(1), out, width: 64, height: 64, engine: 'OCTANE' }, ctx, () => false).error, /engine/);
});

test('dispose: 기다리던 요청에 답하고 quit 보냄', async () => {
  const w = fakeWorld({ answer: (r) => (r.type === 'ping' ? null : { ok: true, type: 'done' }) });
  const r = w.car.request({ id: 1, gen: g(1), type: 'ping' });
  await new Promise((res) => setImmediate(res));
  w.car.dispose();
  assert.equal((await r).code, 'blender-error');
  assert.equal(w.car.status().state, 'off');
});

test('묶기: --blender는 고정 판 이름·공식 지문이 아니면 아무것도 풀기 전에 멈춤', () => {
  const { spawnSync } = require('node:child_process'), fs = require('node:fs'), os = require('node:os');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cw-blpkg-'));
  const sh = path.join(__dirname, '..', 'tools', 'package-windows.sh');
  const wrongName = path.join(dir, 'blender.zip'); fs.writeFileSync(wrongName, 'x');
  let r = spawnSync('bash', [sh, '--blender', wrongName, 'a', 'b', 'c', path.join(dir, 'out'), 't'], { encoding: 'utf8' });
  assert.notEqual(r.status, 0); assert.match(r.stderr, /고정 판/);
  const fakeRight = path.join(dir, 'blender-5.3.0-windows-x64.zip'); fs.writeFileSync(fakeRight, 'not blender');
  r = spawnSync('bash', [sh, '--blender', fakeRight, 'a', 'b', 'c', path.join(dir, 'out'), 't'], { encoding: 'utf8' });
  assert.notEqual(r.status, 0); assert.match(r.stderr, /지문이 공식 값과 다릅니다/);
  assert.equal(fs.existsSync(path.join(dir, 'out')), false);
  const ps = fs.readFileSync(path.join(__dirname, '..', 'integrations', 'blender-embed', 'fetch.ps1'), 'utf8'), pk = fs.readFileSync(sh, 'utf8');
  const sha = /BLENDER_SHA256=([0-9a-f]{64})/.exec(pk)[1];
  assert.ok(ps.includes(`'${sha}'`), 'fetch.ps1과 package-windows.sh의 Blender 지문이 같아야 함');
  fs.rmSync(dir, { recursive: true, force: true });
});

test('close(AI-FIRST-SCENE-01): 닫으면 status.opened가 비고, 실행기가 다시 켜져도 닫은 사본을 다시 열지 않음', async () => {
  const w = fakeWorld();
  await w.car.request({ id: 1, gen: g(1), type: 'open', path: COPY });
  assert.equal(w.car.status().opened, 'scene.blend');
  const c = await w.car.request({ id: 2, gen: g(2), type: 'close' });
  assert.equal(c.ok, true);
  assert.equal(w.car.status().opened, null);
  w.spawned[0].p.die(1); // 멈췄다 다시 켜져도
  const p = await w.car.request({ id: 3, gen: g(3), type: 'ping' });
  assert.equal(p.ok, true);
  assert.deepEqual(w.spawned.at(-1).p.got.map((x) => x.type), ['ping']); // 닫은 사본을 다시 열지 않음
});

test('TIDE-ANIM-01 render frame(애니메이션 렌더 — 그 프레임에서 그림): 정수만 지나감', () => {
  const ctx = { lastOpen: COPY, written: new Set() }, g1 = { work: 'w', seq: 1 };
  const ok = vetRequest({ id: 1, type: 'render', gen: g1, out: '/tmp/cw-anim-x/anim-k-r-f12.png', width: 32, height: 18, frame: 12 }, ctx, () => false)
  assert.equal(ok.error, undefined); assert.equal(ok.req.frame, 12)
  for (const frame of [1.5, '12', null, true]) assert.match(vetRequest({ id: 1, type: 'render', gen: g1, out: '/tmp/cw-anim-x/a.png', width: 32, height: 18, frame }, ctx, () => false).error, /frame은 정수/)
});

test('WORLD-TIME-01 frame(월드 타임라인 → 장면 프레임): 초(0 이상) 또는 프레임 정수만 지나감', () => {
  const ctx = { lastOpen: COPY, written: new Set() }, g1 = { work: 'w', seq: 1 };
  assert.equal(vetRequest({ id: 1, type: 'frame', gen: g1, seconds: 2.5 }, ctx, () => true).error, undefined);
  assert.equal(vetRequest({ id: 1, type: 'frame', gen: g1, frame: 49 }, ctx, () => true).error, undefined);
  for (const bad of [{}, { seconds: -1 }, { seconds: Number.NaN }, { seconds: '2' }, { frame: 1.5 }])
    assert.match(vetRequest({ id: 1, type: 'frame', gen: g1, ...bad }, ctx, () => true).error, /frame: seconds/);
});

test('SIDECAR-LANE-01 실시간 화면 읽기(gen.work …:rt)는 기다리는 다른 요청 뒤로 — 잇기 편집·평가가 tracks·지오메트리 프레임 줄 뒤에 서지 않음 · 같은 줄 안은 온 차례', async () => {
  // PC P59(GTX 1660S · 조수정 재생): tracks 조각 ≈ 0.67 s · 지오메트리 프레임 ≈ 0.17 s가 잇기 edit·evaluate 앞에 줄을 서 잇기 왕복 가운데 4.3~5.0 s(기준 < 4 s)
  let hold = null;
  const w = fakeWorld({ answer: (r) => { if (r.type === 'tracks' && !hold) { hold = r; return null; } return r.type === 'evaluate' ? { ok: true, type: 'evaluated', meshes: [], measures: [], ms: 1 } : { ok: true, type: 'done' }; } });
  const rt = (seq) => ({ work: 'n1:rt', seq }), link = (seq) => ({ work: 'n1', seq });
  const open = w.car.request({ id: 1, gen: link(1), type: 'open', path: COPY }); await open
  const busy = w.car.request({ id: 2, gen: rt(1), type: 'tracks', frames: [1, 64] }) // 도는 중(끊지 않음)
  await new Promise((r) => setImmediate(r))
  const later = [
    w.car.request({ id: 3, gen: rt(1), type: 'tracks', frames: [65, 128] }),
    w.car.request({ id: 4, gen: rt(1), type: 'evaluate', frame: 70, objects: ['Water'] }),
    w.car.request({ id: 5, gen: link(2), type: 'edit', edits: [] }),
    w.car.request({ id: 6, gen: link(2), type: 'evaluate' }),
  ]
  const p = w.spawned[0].p
  p.say({ id: hold.id, gen: hold.gen, ok: true, type: 'tracks', fps: 24, frames: [1, 64], step: 1, tracks: [], ms: 1 })
  await busy; await Promise.all(later)
  const order = p.got.filter((x) => x.type !== 'open').map((x) => `${x.type}${x.gen.work.endsWith(':rt') ? ':rt' : ''}`)
  assert.deepEqual(order, ['tracks:rt', 'edit', 'evaluate', 'tracks:rt', 'evaluate:rt'])
});

test('SIDECAR-LANE-01 저절로 그리는 그림(render out view-…)은 기다리는 :rt 읽기보다도 뒤 · 사람이 누른 최종 렌더(render-…)는 앞 줄', async () => {
  // PC P59: 멈출 때 TD용 EEVEE 한 장(9~16 s)이 끌기의 tracks·지오메트리 프레임 앞에 서 트랙 표본이 18~35 s 늦음
  let hold = null;
  const w = fakeWorld({ answer: (r) => { if (r.type === 'edit' && !hold) { hold = r; return null; } return r.type === 'render' ? { ok: true, type: 'rendered', path: r.out, ms: 1 } : { ok: true, type: 'done' }; } });
  const rt = (seq) => ({ work: 'n1:rt', seq }), main = (seq) => ({ work: 'n1', seq });
  await w.car.request({ id: 1, gen: main(1), type: 'open', path: COPY })
  const busy = w.car.request({ id: 2, gen: main(2), type: 'edit', edits: [] })
  await new Promise((r) => setImmediate(r))
  const later = [
    w.car.request({ id: 3, gen: main(2), type: 'render', out: path.resolve('/work/shots/view-n1-3-1.png'), width: 64, height: 36, samples: 8 }),
    w.car.request({ id: 4, gen: rt(1), type: 'tracks', frames: [1, 64] }),
    w.car.request({ id: 5, gen: main(2), type: 'render', out: path.resolve('/work/shots/render-n1-5-1.png'), width: 64, height: 36, samples: 8 }),
    w.car.request({ id: 6, gen: rt(1), type: 'evaluate', frame: 9, objects: ['Water'] }),
  ]
  const p = w.spawned[0].p
  p.say({ id: hold.id, gen: hold.gen, ok: true, type: 'done' })
  await busy; await Promise.all(later)
  const order = p.got.filter((x) => x.type !== 'open').map((x) => x.type === 'render' ? path.basename(x.out).split('-')[0] : `${x.type}${x.gen.work.endsWith(':rt') ? ':rt' : ''}`)
  assert.deepEqual(order, ['edit', 'render', 'tracks:rt', 'evaluate:rt', 'view'])
});
