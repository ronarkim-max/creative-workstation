'use strict';
// CRASH-REC-01: 앱 화면(렌더러)이 죽으면 main이 저장소를 디스크로 내리고 같은 창에 다시 띄우는지 · 되풀이되면 멈추고 묻는지 · 다음 화면에 한 번 알리는지.
// 등급: 단위(가짜 창 — 이 VM에는 Electron이 없음). 진짜 렌더러 죽음은 e2e/crash-recovery.spec.ts(Chromium 화면을 실제로 죽임) + PC 확인 순서.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { EventEmitter } = require('node:events');
const { createRendererCrash } = require('./renderer-crash.cjs');

function fakeWin() {
  const win = new EventEmitter();
  win.webContents = new EventEmitter();
  win.destroyed = false;
  win.isDestroyed = () => win.destroyed;
  return win;
}
function rig(extra = {}) {
  let t = 1000;
  const calls = { flush: 0, reload: 0, ask: [], log: [] }, timers = [];
  const rc = createRendererCrash({ now: () => t, log: (n, x) => calls.log.push([n, x]), flush: () => { calls.flush++; }, later: (fn) => timers.push(fn), ...extra, ...(extra.ask === undefined ? { ask: (o) => { calls.ask.push(o); return Promise.resolve({ response: 0 }); } } : {}) });
  const win = fakeWin();
  rc.watch(win, () => { calls.reload++; });
  const run = () => { while (timers.length) timers.shift()(); };
  return { rc, win, calls, run, tick: (ms) => { t += ms; } };
}

test('화면이 죽으면(crashed·oom·killed) 저장소를 디스크로 내리고 같은 창에 다시 띄운다 · 다음 화면에 한 번 알림', () => {
  for (const reason of ['crashed', 'oom', 'killed', 'abnormal-exit']) {
    const { rc, win, calls, run } = rig();
    win.webContents.emit('render-process-gone', {}, { reason, exitCode: 9 });
    assert.equal(calls.flush, 1, `${reason}: 죽는 순간 내림`);
    assert.equal(calls.reload, 0, '바로가 아니라 잠깐 뒤');
    run();
    assert.equal(calls.reload, 1, `${reason}: 다시 띄움`);
    assert.deepEqual(rc.take(), { reason, exitCode: 9, at: 1000, times: 1 });
    assert.equal(rc.take(), null, '한 번 알리면 지움(그냥 새로 고침에 또 뜨지 않게)');
    assert.deepEqual(calls.log[0], ['render-process-gone', { reason, exitCode: 9 }], '기존 시작 기록도 그대로');
  }
});

test('창을 닫는 정상 끝(clean-exit)·이미 닫힌 창은 건드리지 않는다', () => {
  const { rc, win, calls, run } = rig();
  win.webContents.emit('render-process-gone', {}, { reason: 'clean-exit', exitCode: 0 });
  run();
  assert.equal(calls.reload, 0); assert.equal(rc.take(), null);
  win.destroyed = true;
  win.webContents.emit('render-process-gone', {}, { reason: 'crashed', exitCode: 1 });
  run();
  assert.equal(calls.reload, 0, '닫힌 창에 다시 띄우지 않음');
});

test('1분 안에 세 번 넘게 죽으면 되풀이를 멈추고 다시 띄울지 묻는다 · 1분이 지나면 다시 셈', async () => {
  const { rc, win, calls, run, tick } = rig({ ask: undefined });
  for (let i = 0; i < 3; i++) { win.webContents.emit('render-process-gone', {}, { reason: 'crashed' }); run(); tick(5000); }
  assert.equal(calls.reload, 3); assert.equal(calls.ask.length, 0);
  win.webContents.emit('render-process-gone', {}, { reason: 'oom' }); run();
  assert.equal(calls.ask.length, 1, '네 번째는 묻는다');
  assert.match(calls.ask[0].message, /1분 안에 4번/);
  assert.deepEqual(calls.ask[0].buttons, ['다시 띄우기', '그대로 두기']);
  await new Promise((r) => setImmediate(r));
  assert.equal(calls.reload, 4, '"다시 띄우기"를 고르면 띄움');
  assert.equal(rc.take().times, 4);
  tick(61000);
  win.webContents.emit('render-process-gone', {}, { reason: 'crashed' }); run();
  assert.equal(calls.reload, 5); assert.equal(calls.ask.length, 1, '셈을 새로 시작');
});

test('"그대로 두기"를 고르면 다시 띄우지 않는다(작업은 자동 저장에 그대로)', async () => {
  const asked = [];
  const { win, calls, run } = rig({ maxReloads: 0, ask: (o) => { asked.push(o); return Promise.resolve({ response: 1 }); } });
  win.webContents.emit('render-process-gone', {}, { reason: 'crashed' }); run();
  await new Promise((r) => setImmediate(r));
  assert.equal(asked.length, 1); assert.equal(calls.reload, 0); assert.equal(calls.flush, 1);
});

test('멈춤(unresponsive)은 기록만 — 다시 띄우지 않음(기다리면 풀릴 수 있어 그 사이 편집을 잃지 않게)', () => {
  const { win, calls, run } = rig();
  win.emit('unresponsive'); win.emit('responsive'); run();
  assert.equal(calls.reload, 0); assert.equal(calls.flush, 0);
  assert.deepEqual(calls.log.map((l) => l[0]), ['unresponsive', 'responsive']);
});

test('화면이 자동 저장을 쓴 직후 바로 디스크로 내림(너무 잦으면 건너뜀) · 내리기가 실패해도 던지지 않음', () => {
  const { rc, calls, tick } = rig();
  assert.deepEqual(rc.flushNow(), { flushed: true });
  assert.deepEqual(rc.flushNow(), { flushed: false });
  tick(300);
  assert.deepEqual(rc.flushNow(), { flushed: true });
  assert.equal(calls.flush, 2);
  const bad = createRendererCrash({ flush: () => { throw new Error('closing'); } });
  assert.deepEqual(bad.flushNow(), { flushed: false });
});

test('wireIpc: 세 채널 모두 먼저 신뢰 검사, 저장 준비 전이면 거절', async () => {
  const { wireIpc } = require('./renderer-crash.cjs');
  const h = {}, checked = [];
  wireIpc({ handle: (c, f) => { h[c] = f; } }, (e) => checked.push(e), { take: () => 't', flushNow: () => 'f' }, () => null);
  assert.deepEqual(Object.keys(h).sort(), ['cw:autosave-flush', 'cw:crash-note', 'cw:save-download']);
  assert.equal(h['cw:crash-note']('a'), 't');
  assert.equal(h['cw:autosave-flush']('b'), 'f');
  assert.deepEqual(h['cw:save-download']('c', {}), { ok: false, why: '저장 준비 전' });
  assert.deepEqual(checked, ['a', 'b', 'c']);
});

test('main.cjs가 창마다 지켜보고(INDEX를 다시 띄움) 두 채널을 믿는 화면에서만 받는다', () => {
  const src = fs.readFileSync(path.join(__dirname, 'main.cjs'), 'utf8');
  assert.match(src, /rendererCrash\.watch\(win, \(\) => win\.loadFile\(INDEX\)/);
  assert.match(src, /require\('\.\/renderer-crash\.cjs'\)\.wireIpc\(ipcMain, assertTrustedFrame, rendererCrash,/);
  const own = fs.readFileSync(path.join(__dirname, 'renderer-crash.cjs'), 'utf8');
  assert.match(own, /ipcMain\.handle\('cw:crash-note', \(e\) => \{ assertTrustedFrame\(e\); return rc\.take\(\); \}\)/);
  assert.match(own, /ipcMain\.handle\('cw:autosave-flush', \(e\) => \{ assertTrustedFrame\(e\); return rc\.flushNow\(\); \}\)/);
  assert.match(src, /setInterval\(flushStorage, 2000\)/, '2초마다 내리기는 그대로');
  assert.doesNotMatch(src, /on\('render-process-gone'/, '죽음 처리는 한 곳(renderer-crash.cjs)');
});
