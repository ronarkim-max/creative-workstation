// ROUTE-UNDO-VALUE-01(사용자 2026-11-09 14:3x "켜기 전 값으로") — loopback 등급.
// 진짜 데스크톱 서버(connections.cjs, 127.0.0.1:7422) ↔ 진짜 TCP ↔ 진짜 Blender 다리 스크립트(바꾸지 않음)가 가짜 bpy 위에서
// (integrations/tests/loopback_peer.py). 앱의 잇기 되돌리기(app/src/app/route-undo.ts)가 쓰는 순서를 그대로 보낸다:
//   잇기의 빠른 길(confirm 없음, 답 기다리지 않음) 여러 번 → 잇기 없앰 → 켜기 전 값을 한 번(confirm + expect = 잇기가 마지막에 넣은 값).
// 확인: 빠른 길 값이 Blender에 닿은 뒤 그 값을 기대값으로 한 되돌리기가 다리의 답(applied)으로 끝나고 다음 구조에 보임 ·
//       그 뒤 다른 쪽이 바꾼 값은 다리가 expect로 막음("changed in Blender since the app saw it", 값 그대로) · 다시 잇기(빠른 길)는 다시 닿음 ·
//       Blender가 끊기면 되돌리기는 not-connected(보낸 척 안 함).
// 확인 못 함: 진짜 Blender 안의 동작·사람이 Blender 창에서 직접 바꾸는 경우 — real-app 등급(보고서 ROUTE-UNDO-VALUE 실기기 순서).
// 고정 포트를 쓰므로 다른 데스크톱 시험과 동시에 돌리지 않는다(--test-concurrency=1, flock /tmp/cw-desktop-tests.lock).
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { spawn } = require('node:child_process');
const c = require('./connections.cjs');

const PEER = path.join(__dirname, '..', 'integrations', 'tests', 'loopback_peer.py');
const PYTHON = process.env.PYTHON || (process.platform === 'win32' ? 'python' : 'python3');

function peer(kind) {
  const out = [];
  const child = spawn(PYTHON, [PEER, kind, '25'], { stdio: ['pipe', 'pipe', 'pipe'] });
  child.stdout.on('data', (b) => out.push(String(b)));
  child.stderr.on('data', (b) => out.push(String(b)));
  const exited = new Promise((resolve) => child.on('exit', (code) => resolve(code)));
  child.on('error', (e) => out.push(`실행 못 함: ${e.message}`));
  return { child, out, exited, log: () => out.join('').slice(-2000) };
}

async function until(what, fn, p, limit = 10000) {
  const end = Date.now() + limit;
  for (;;) {
    const v = fn();
    if (v) return v;
    if (Date.now() > end) throw new Error(`${limit / 1000}초 안에 ${what} 안 됨. 상대편 출력:\n${p.log()}`);
    await new Promise((r) => setTimeout(r, 25));
  }
}

test('loopback ROUTE-UNDO-VALUE: 잇기 빠른 길 → 없앰 → 켜기 전 값 한 번(CAS, Blender 답) · 다른 쪽이 바꾼 값은 안 덮음 · 다시 잇기 · 끊기면 not-connected', async (t) => {
  const structures = [], states = [];
  await c.startBlenderPicture(() => {}, (s) => states.push(s), (s) => structures.push(s));
  const p = peer('blender');
  let stopped = false;
  t.after(async () => { if (!stopped) c.stopBlenderPicture(); p.child.kill(); await p.exited; });

  await until('Blender 연결', () => states.includes('connected'), p);
  const first = await until('Blender 구조 스냅숏', () => structures[0], p);
  const cube = first.ops.find((o) => o.name === 'Cube.001');
  assert.ok(cube, '가짜 장면의 Cube.001');
  const valueNow = () => structures.at(-1)?.ops.find((o) => o.path === cube.path)?.pars.find((x) => x.name === 'cw_amount')?.value;
  const before = valueNow();
  assert.equal(before, 0.3, '잇기를 켜기 전 값(가짜 장면 처음 값)');

  // ① 잇기가 흐름(빠른 길: 답 기다리지 않음, 'sent'만) — route-runner가 보내는 모양 그대로
  for (const v of [0.45, 0.6, 0.9]) assert.equal(c.blenderSet({ path: cube.path, par: 'cw_amount', value: v }).status, 'sent');
  await until('잇기 마지막 값 0.9가 구조에 보임', () => valueNow() === 0.9, p);

  // ② 잇기 없앰(실행 취소·지우기) → 켜기 전 값 0.3을 한 번, expect = 잇기가 마지막에 넣은 0.9 → 다리가 적용했다고 답함
  const restored = await c.blenderSet({ path: cube.path, par: 'cw_amount', value: before, confirm: true, expect: 0.9 });
  assert.equal(restored.status, 'applied', restored.detail);
  await until('켜기 전 값 0.3이 다음 구조에 보임', () => valueNow() === 0.3, p);

  // ③ 다시 실행 → 다시 잇기(빠른 길)가 다시 닿음
  assert.equal(c.blenderSet({ path: cube.path, par: 'cw_amount', value: 0.8 }).status, 'sent');
  await until('다시 잇기 값 0.8이 구조에 보임', () => valueNow() === 0.8, p);

  // ④ 그 뒤 다른 쪽(사람 한 번 쓰기 — 진짜 사람이 Blender 창에서 바꾸는 것은 real-app)이 0.55로 바꿈
  assert.equal((await c.blenderSet({ path: cube.path, par: 'cw_amount', value: 0.55, confirm: true, expect: 0.8 })).status, 'applied');
  await until('다른 쪽 값 0.55가 구조에 보임', () => valueNow() === 0.55, p);
  //    잇기를 없앰 → 되돌리기는 잇기가 마지막에 넣은 0.8을 기대 → 다리가 막고 값은 그대로(사람 값을 덮지 않음)
  const kept = await c.blenderSet({ path: cube.path, par: 'cw_amount', value: before, confirm: true, expect: 0.8 });
  assert.equal(kept.status, 'rejected');
  assert.match(kept.detail, /since the app saw it/, '앱 쪽(route-undo.ts PROGRAM_CAS)이 알아보는 문구 그대로');
  const n = structures.length;
  await until('막은 뒤 새 구조 하나', () => structures.length > n || valueNow() === 0.55, p);
  assert.equal(valueNow(), 0.55, '사람이 바꾼 값 그대로');

  // ⑤ Blender가 끊기면 되돌리기는 보낸 척하지 않음(not-connected) — 앱은 나중에 몰래 보내지 않는다(unit·e2e에서 확인)
  c.stopBlenderPicture(); stopped = true;
  const off = await c.blenderSet({ path: cube.path, par: 'cw_amount', value: before, confirm: true, expect: 0.55 });
  assert.equal(off.status, 'not-connected', off.detail);
});
