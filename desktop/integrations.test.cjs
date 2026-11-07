// loopback 등급 시험(2026-11-05, 사용자 지시 "TD·Blender 테스트를 저장소와 CI에 편입하되 등급을 구분"):
// 진짜 데스크톱 서버(connections.cjs, 127.0.0.1:7421/7422) ↔ 진짜 TCP ↔ 진짜 TD/Blender 스크립트(바꾸지 않음)가
// **가짜** TD/Blender 위에서 돈다(integrations/tests/loopback_peer.py).
// 확인: 메시지 틀·구조 스냅숏이 데스크톱 검사를 통과·값 고치기 기대값/답(EXT-ACK-01)·꽂기와 되돌리기가 끝에서 끝까지.
// 확인 못 함: 진짜 TD/Blender 안의 동작 — real-app 등급(docs/working/REAL_APP_CHECKLIST.md).
// 고정 포트를 쓰므로 다른 데스크톱 시험과 동시에 돌리지 않는다(--test-concurrency=1).
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const { spawn } = require('node:child_process');
const c = require('./connections.cjs');

const PEER = path.join(__dirname, '..', 'integrations', 'tests', 'loopback_peer.py');
const PYTHON = process.env.PYTHON || (process.platform === 'win32' ? 'python' : 'python3');

/** 상대편을 띄운다. 실패 진단을 위해 출력을 모아 둔다. */
function peer(kind, env) {
  const out = [];
  const child = spawn(PYTHON, [PEER, kind, '25'], { stdio: ['pipe', 'pipe', 'pipe'], ...(env ? { env: { ...process.env, ...env } } : {}) });
  child.stdout.on('data', (b) => out.push(String(b)));
  child.stderr.on('data', (b) => out.push(String(b)));
  const exited = new Promise((resolve) => child.on('exit', (code) => resolve(code)));
  child.on('error', (e) => out.push(`실행 못 함: ${e.message}`));
  return { child, out, exited, log: () => out.join('').slice(-2000) };
}

/** 조건 기다림: 조건이 참이 되면 바로, 아니면 limit ms 뒤 무엇을 기다렸는지·상대편 출력과 함께 실패. */
async function until(what, fn, p, limit = 10000) {
  const end = Date.now() + limit;
  for (;;) {
    const v = fn();
    if (v) return v;
    if (Date.now() > end) throw new Error(`${limit / 1000}초 안에 ${what} 안 됨. 상대편 출력:\n${p.log()}`);
    await new Promise((r) => setTimeout(r, 25));
  }
}

test('loopback TD: 구조·그림이 오고, 값 고치기 기대값과 꽂기·되돌리기가 TD 답(ack)으로 끝난다', async (t) => {
  const structures = [], frames = [], states = [];
  await c.startTdPicture((f) => frames.push(f.length), (s) => states.push(s), (s) => structures.push(s));
  const p = peer('td');
  t.after(async () => { c.stopTdPicture(); p.child.kill(); await p.exited; });

  await until('TD 연결', () => states.includes('connected'), p);
  const first = await until('TD 구조 스냅숏', () => structures[0], p);
  await until('TD 그림 한 장', () => frames.length > 0, p);
  const byName = Object.fromEntries(first.ops.map((o) => [o.name, o]));
  for (const name of ['out_picture', 'combine', 'turn', 'look', 'from_blender', 'amount']) assert.ok(byName[name], `구조에 ${name}`);
  const width = byName.look.pars.find((x) => x.name === 'resolutionw');
  assert.equal(width.value, 1280);

  const ok = await c.tdSet({ path: byName.look.path, par: 'resolutionw', value: 800, confirm: true, expect: 1280 });
  assert.equal(ok.status, 'applied', ok.detail);
  const stale = await c.tdSet({ path: byName.look.path, par: 'resolutionw', value: 640, confirm: true, expect: 1280 });
  assert.equal(stale.status, 'rejected');
  assert.match(stale.detail, /changed in TouchDesigner/);
  const expr = await c.tdSet({ path: byName.look.path, par: 'period', value: 1, confirm: true });
  assert.equal(expr.status, 'rejected', '식은 덮어쓰지 않는다');
  await until('고친 값이 다음 구조에 보임', () => structures.some((s) => s.ops.find((o) => o.name === 'look')?.pars.find((x) => x.name === 'resolutionw')?.value === 800), p);

  // 꽂기: 앱처럼 방금 받은 구조에서 look → turn 두 단계를 떼어 다시 꽂는다
  const fragment = { id: 'loop1', root: byName.turn.path, ops: [byName.look, byName.turn].map((o) => ({ ...o, inputs: o.inputs.filter((i) => i === byName.look.path), refs: [] })) };
  const risky = { ...fragment, ops: fragment.ops.map((o) => (o.name === 'turn' ? { ...o, pars: [...o.pars, { name: 'tx', label: 'Tx', value: 0, mode: 'expression', expr: "__import__('os')" }] } : o)) };
  // Q-18: 위험한 식은 TD로 보내지도 않고 그때 값으로(사용자 선택 "값으로 넣고 알리기") — 꽂기는 됨, 무엇을 바꿨는지 돌려줌
  const riskyPlug = await c.tdPlug({ ...risky, id: 'risky1' });
  assert.equal(riskyPlug.status, 'applied', riskyPlug.detail);
  assert.deepEqual(riskyPlug.frozen, ['turn.tx']);
  await until('위험한 식 조각이 구조에 보임', () => structures.some((s) => s.ops.some((o) => o.path === '/cw_plugged/p_risky1/turn')), p);
  const tx = structures.at(-1).ops.find((o) => o.path === '/cw_plugged/p_risky1/turn')?.pars.find((x) => x.name === 'tx');
  assert.ok(!tx || tx.mode !== 'expression', `TD 쪽에 식으로 들어가지 않음: ${JSON.stringify(tx)}`);
  assert.equal((await c.tdUnplug({ id: 'risky1' })).status, 'applied');
  const plugged = await c.tdPlug(fragment);
  assert.equal(plugged.status, 'applied', plugged.detail);
  await until('꽂은 조각이 구조에 보임', () => structures.some((s) => s.ops.some((o) => o.path.startsWith('/cw_plugged/p_loop1/'))), p);
  const again = await c.tdPlug(fragment);
  assert.equal(again.status, 'rejected', '같은 꽂기 두 번은 거절');
  const unplugged = await c.tdUnplug({ id: 'loop1' });
  assert.equal(unplugged.status, 'applied', unplugged.detail);
  // 답(ack)과 새 구조가 같은 TCP 묶음으로 올 수 있어 "답 뒤에 새 구조가 또 온다"를 기다리면 안 됨(구조는 바뀔 때만 옴) — 가장 최근 구조로 본다
  await until('되돌린 뒤 구조에서 조각이 사라짐', () => !structures.at(-1).ops.some((o) => o.path.startsWith('/cw_plugged/')), p);
  assert.equal(structures.at(-1).ops.find((o) => o.name === 'out_picture').inputs[0], byName.combine.path);
});

test('loopback Blender: 구조·그림이 오고, 값 고치기 기대값이 Blender 답(ack)으로 끝난다', async (t) => {
  const structures = [], raws = [], states = [];
  await c.startBlenderPicture((r) => raws.push(`${r.width}x${r.height}`), (s) => states.push(s), (s) => structures.push(s));
  const p = peer('blender');
  t.after(async () => { c.stopBlenderPicture(); p.child.kill(); await p.exited; });

  await until('Blender 연결', () => states.includes('connected'), p);
  const first = await until('Blender 구조 스냅숏', () => structures[0], p);
  await until('Blender 그림 한 장', () => raws.length > 0, p);
  assert.equal(raws[0], '960x540', '960 폭(2026-11-07 화질), 화면 비율');
  const cube = first.ops.find((o) => o.name === 'Cube.001'), sub = first.ops.find((o) => o.name === 'Subdivision'), wave = first.ops.find((o) => o.name === 'Wave 1');
  assert.ok(cube && sub && wave);

  const okObj = await c.blenderSet({ path: cube.path, par: 'cw_amount', value: 0.75, confirm: true, expect: 0.3 });
  assert.equal(okObj.status, 'applied', okObj.detail);
  const staleObj = await c.blenderSet({ path: cube.path, par: 'cw_amount', value: 0.1, confirm: true, expect: 0.3 });
  assert.equal(staleObj.status, 'rejected');
  assert.match(staleObj.detail, /changed in Blender/);
  const okMod = await c.blenderSet({ path: sub.path, par: 'levels', value: 3, confirm: true, expect: 2 });
  assert.equal(okMod.status, 'applied', okMod.detail);
  // BLENDER-UNDO(real-app 2.3): 앱 실행 취소 = 바꾸기 전 값을, 우리가 넣은 값이 그대로일 때만
  const undoMod = await c.blenderSet({ path: sub.path, par: 'levels', value: 2, confirm: true, expect: 3 });
  assert.equal(undoMod.status, 'applied', undoMod.detail);
  await until('되돌린 값이 구조에 보임', () => structures.at(-1).ops.find((o) => o.name === 'Subdivision')?.pars.find((x) => x.name === 'levels')?.value === 2, p);
  assert.equal((await c.blenderSet({ path: sub.path, par: 'levels', value: 3, confirm: true, expect: 2 })).status, 'applied', '다시 실행');
  const driven = await c.blenderSet({ path: wave.path, par: 'height', value: 0.1, confirm: true });
  assert.equal(driven.status, 'rejected', '드라이버가 정하는 값은 안 고친다');
  await until('고친 값이 다음 구조에 보임', () => structures.some((s) => s.ops.find((o) => o.name === 'Subdivision')?.pars.find((x) => x.name === 'levels')?.value === 3), p);
});

// Q-08 매체 다리 계약(Blender → 데스크톱 → TD 그림, docs/working/LIMITS.md "매체 다리 계약")을 끝에서 끝까지.
// 진짜 Blender 다리 스크립트 → 진짜 TCP 7422 → 진짜 데스크톱 넘기기 → 진짜 TCP 7421 → 진짜 TD 스크립트의 from_blender.
// 가짜 Blender 그림은 줄마다 다른 값(줄 r → R=r%256, G=r/256)이라 줄 순서가 끝까지 지켜지는지 보인다.
// 확인 못 함: 진짜 Blender GPU 읽기 방향·진짜 TD 텍스처 방향(FLIP_ROWS)·색 관리 — real-app 등급.
test('loopback Blender→TD: 그림이 TD from_blender까지 줄 순서대로 가고, 크기 변경·끄기/켜기·다시 연결을 따른다', async (t) => {
  const tdStates = [], raws = [], bStates = [];
  await c.startTdPicture(() => {}, (s) => tdStates.push(s), () => {});
  const onRaw = (r) => raws.push(`${r.width}x${r.height}`), onState = (s) => bStates.push(s);
  await c.startBlenderPicture(onRaw, onState, () => {});
  const td = peer('td'), bl = peer('blender');
  const both = { log: () => `[TD]\n${td.log()}\n[Blender]\n${bl.log()}` };
  t.after(async () => { c.blenderToTd({ on: true }); c.stopTdPicture(); c.stopBlenderPicture(); td.child.kill(); bl.child.kill(); await Promise.all([td.exited, bl.exited]); });
  const tdFrames = () => td.out.join('').split(/\r?\n/).filter((l) => l.startsWith('td: blender frame '));
  const before = c.blenderToTd({ on: true });

  await until('TD 연결', () => tdStates.includes('connected'), both);
  // 줄 0 = (0,0,0x80,0xff), 줄 269 = (13,1,0x80,0xff): 줄 순서·길이 그대로
  await until('960x540 그림이 TD from_blender에', () => tdFrames().some((l) => l === 'td: blender frame 960x540 bytes=2073600 first=000080ff last=1b0280ff'), both);
  // 사람이 Blender 3D 화면을 늘림 → 다음 그림부터 새 크기(960 폭 유지, 화면 비율), TD도 새 크기로
  bl.child.stdin.write('resize\n')
  await until('크기 바뀐 960x960 그림이 TD에', () => tdFrames().some((l) => l === 'td: blender frame 960x960 bytes=3686400 first=000080ff last=bf0380ff'), both);
  assert.ok(raws.includes('960x960'), '데스크톱도 새 크기를 받음');
  const counts = c.blenderToTd({ on: true });
  assert.ok(counts.sent > before.sent, `넘긴 수가 늘어남: ${JSON.stringify(counts)}`);

  // 끄기: Blender 그림은 계속 오지만 TD에는 넘기지 않음
  c.blenderToTd({ on: false });
  await new Promise((r) => setTimeout(r, 200)); // 이미 길 위에 있던 것이 도착할 시간
  const offAt = tdFrames().length, rawAt = raws.length;
  await until('끈 동안에도 Blender 그림은 옴', () => raws.length >= rawAt + 3, both);
  assert.equal(tdFrames().length, offAt, '끈 동안 TD에 새 그림 없음');
  c.blenderToTd({ on: true });
  await until('다시 켜면 TD에 다시', () => tdFrames().length > offAt, both);

  // 다시 연결: 데스크톱의 Blender 받는 곳을 껐다 켜면 Blender 다리가 스스로 다시 붙고 TD까지 다시 흐름
  c.stopBlenderPicture();
  const tdAt = tdFrames().length, rawsAt = raws.length;
  await c.startBlenderPicture(onRaw, onState, () => {});
  await until('Blender가 다시 붙어 그림이 옴', () => raws.length > rawsAt, both);
  await until('다시 붙은 뒤 TD에도', () => tdFrames().length > tdAt, both);
});

// Q-15 지연(LAT-01 "추정·측정·더해진 기다림을 따로 밝힘"): 흐르는 값(잇기의 60/s 빠른 길, 답 없음)이
// 데스크톱 blenderSet → TCP → 진짜 Blender 다리의 bpy 타이머(Bridge.tick이 돌려준 간격)에서 실제로 적용되기까지.
// 측정 시계: 데스크톱 Date.now ↔ 상대편 time.time(같은 컴퓨터 벽시계, ms). 등급 loopback — 진짜 Blender의
// 타이머 정밀도·화면 반영(다시 그리기)·TD 쪽 지연은 여기서 재지 못함(LIMITS.md "지연 예산").
test('loopback Blender 지연: 값이 계속 흐르는 동안 Blender는 10ms마다 확인해 50ms 기다림이 없어진다', async (t) => {
  const structures = [], states = [];
  await c.startBlenderPicture(() => {}, (s) => states.push(s), (s) => structures.push(s));
  const p = peer('blender');
  t.after(async () => { c.stopBlenderPicture(); p.child.kill(); await p.exited; });
  await until('Blender 연결', () => states.includes('connected'), p);
  const cube = (await until('Blender 구조', () => structures[0], p)).ops.find((o) => o.name === 'Cube.001');
  await new Promise((r) => setTimeout(r, 1200)); // 조용한 상태(50ms 간격)에서 시작
  const sent = [];
  for (let i = 0; i < 40; i++) {
    const value = (31 + i) / 100;
    sent.push({ value, at: Date.now() });
    const r = await c.blenderSet({ path: cube.path, par: 'cw_amount', value });
    assert.equal(r.status, 'sent');
    await new Promise((res) => setTimeout(res, 16)); // 약 60/s
  }
  await new Promise((r) => setTimeout(r, 300));
  const applied = p.out.join('').split(/\r?\n/).map((l) => /^blender: applied ([\d.e-]+) at ([\d.]+) tick=([\d.]+)/.exec(l)).filter(Boolean)
    .map((m) => ({ value: Number(m[1]), at: Number(m[2]), tick: Number(m[3]) }));
  // 값마다: 그 값 또는 더 새 값(값이 계속 커지게 보냄)이 Blender에 들어간 첫 때 − 보낸 때. 한 번 확인에 여러 값이 오면
  // 마지막 것만 적용되므로, "보인 값만" 재면 기다림이 숨는다(처음에 그렇게 재서 50ms 간격이 더 빠르게 보였음).
  const lat = [];
  for (const s of sent) { const a = applied.find((x) => x.value >= s.value - 1e-9); if (a) lat.push(a.at - s.at) }
  lat.sort((a, b) => a - b);
  const q = (f) => lat[Math.min(lat.length - 1, Math.floor(f * lat.length))];
  console.log(`Blender 적용 지연(loopback, 값 40개, 적용이 보인 값 ${applied.length}개): p50 ${q(0.5).toFixed(1)}ms · p95 ${q(0.95).toFixed(1)}ms · 최대 ${lat.at(-1).toFixed(1)}ms`);
  assert.equal(lat.length, 40, '보낸 값 모두 그 값이나 더 새 값으로 적용됨');
  assert.ok(applied.some((a) => a.tick === 0.01), '값이 흐르는 동안 10ms 간격');
  // 예전(50ms마다 확인)이면 값이 평균 약 25ms 기다림. 넉넉히 p50 15ms 미만이면 빠른 확인이 실제로 돈 것(CI 부하 여유 포함)
  assert.ok(q(0.5) < 15, `p50 ${q(0.5)}ms`);
});

// PORT-TOKEN-Q: 진짜 TD·Blender 스크립트(가짜 SDK 위)가 ~/Documents/Creative-Workstation/link-token을 읽어 인사를 먼저 보내고, 데스크톱이 받아 준다.
// 비밀 값 파일이 없는 TD(옛 설치처럼)는 받지 않고 "옛 스크립트"로 알린다.
test('loopback PORT-TOKEN: 비밀 값 파일을 읽은 TD·Blender는 붙고, 파일 없는 TD는 막힘(old-script)', async (t) => {
  const { writeLinkToken } = require('./link-token.cjs')
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cw-peer-home-')), empty = fs.mkdtempSync(path.join(os.tmpdir(), 'cw-peer-empty-'))
  c.setLinkToken(writeLinkToken(home).token)
  const tdStates = [], bStates = []
  await c.startTdPicture(() => {}, (s) => tdStates.push(s), () => {})
  await c.startBlenderPicture(() => {}, (s) => bStates.push(s), () => {})
  const td = peer('td', { HOME: home, USERPROFILE: home }), bl = peer('blender', { HOME: home, USERPROFILE: home })
  let old = null
  t.after(async () => { c.setLinkToken(null); c.stopTdPicture(); c.stopBlenderPicture(); for (const p of [td, bl, old].filter(Boolean)) { p.child.kill(); await p.exited } })
  await until('TD 연결(인사 받음)', () => tdStates.includes('connected'), td)
  await until('Blender 연결(인사 받음)', () => bStates.includes('connected'), bl)
  old = peer('td', { HOME: empty, USERPROFILE: empty })
  await until('파일 없는 TD는 막힘', () => tdStates.some((s) => s === 'refused:old-script' || s === 'refused:no-hello'), old)
  assert.equal(tdStates.filter((s) => s === 'waiting').length, 0, '이미 붙은 TD 연결은 그대로')
})
