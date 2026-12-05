'use strict';
// IPC-PARITY-01(2026-11-11): 화면이 부를 수 있는 데스크톱 기능은 네 곳에 같은 이름·채널로 있어야 한다 —
//   preload.cjs(화면에 여는 이름 → 채널) · main.cjs(채널 처리기·보내는 채널) · connections.cjs(실제 일) · app/src/app/connections.ts(화면 쪽 형식).
// 전에는 IPC 하나를 더할 때 이 넷 + shell.test.cjs의 손으로 센 수를 맞춰야 했고, 어긋나면 실행본에서야(없는 채널 → 거절된 약속) 드러났다.
// 이 시험이 **실제 preload와 main을 가짜 electron으로 돌려** 표를 뽑아 서로 대조한다. preload는 그대로(sandbox라 다른 파일을 require하지 못함 —
// 보안 경계를 바꾸지 않으려고 표를 실행 코드로 합치지 않았다). 어긋나면 어느 이름·채널이 어디에 없는지 말한다.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

/** preload를 돌려 화면에 여는 것을 뽑는다: { 이름: { kind: 'invoke' | 'push', channel } } */
function preloadTable(source = fs.readFileSync(path.join(__dirname, 'preload.cjs'), 'utf8')) {
  let api = null;
  const seen = [];
  const electron = {
    contextBridge: { exposeInMainWorld: (name, value) => { assert.equal(name, 'creativeConnections'); assert.equal(api, null, 'preload는 한 이름만 연다'); api = value; } },
    ipcRenderer: { invoke: (channel) => { seen.push(['invoke', channel]); return Promise.resolve(); }, on: (channel) => { seen.push(['push', channel]); }, removeListener: () => {},
      send: () => { throw new Error('preload는 send를 쓰지 않는다(답 없는 보내기 금지)'); }, sendSync: () => { throw new Error('preload는 sendSync를 쓰지 않는다'); } },
  };
  vm.runInContext(source, vm.createContext({ require: (n) => { assert.equal(n, 'electron', 'preload는 electron만 require한다(sandbox)'); return electron; }, Object, Promise }));
  assert.ok(api && Object.isFrozen(api), 'preload가 얼린 객체 하나를 연다');
  const table = {};
  for (const [name, fn] of Object.entries(api)) {
    assert.equal(typeof fn, 'function', `${name}: 함수만 연다(ipcRenderer 자체·값은 열지 않음)`);
    seen.length = 0;
    fn(() => {});
    assert.equal(seen.length, 1, `${name}: 한 이름 = 한 채널`);
    table[name] = { kind: seen[0][0], channel: seen[0][1] };
    assert.match(table[name].channel, /^cw:[a-z0-9-]+$/, `${name}: 채널 이름`);
  }
  return table;
}

/** main을 가짜 electron으로 돌려 처리기 채널과, 소스에서 보내는(push) 채널을 뽑는다 */
function mainTable() {
  const handled = {};
  const real = require('./connections.cjs');
  const connections = new Proxy({}, { get: (_t, name) => (typeof name !== 'string' ? undefined : typeof real[name] === 'function' ? () => undefined : undefined) });
  const app = { commandLine: { hasSwitch: () => false }, on: () => {}, requestSingleInstanceLock: () => true, whenReady: () => ({ then: () => {} }), getPath: () => require('node:os').tmpdir() };
  const electron = { app, ipcMain: { handle: (name, fn) => { assert.equal(handled[name], undefined, `${name}: 처리기가 둘`); handled[name] = fn; } }, shell: { openPath: () => Promise.resolve('') } };
  const src = fs.readFileSync(path.join(__dirname, 'main.cjs'), 'utf8');
  vm.runInContext(src, vm.createContext({ setTimeout, clearTimeout, Date, require: (n) => (n === 'electron' ? electron : n === './connections.cjs' ? connections : require(n)), __dirname, URL, process: { platform: 'win32' } }));
  // 보내는 채널: 글자 그대로 + `cw:${name}-…` 틀(name은 그 틀을 도는 프로그램 이름들 — 아래 PROGRAMS)
  // + main이 여는 setup 파일이 기본값으로 정한 보내기 채널(main.cjs 크기 상한 — CM-06 cm-adopt-main.cjs는 app-work-main이 엶 · CW-BUS-01 cw-bus-main.cjs)
  const setupSrc = ['cm-adopt-main.cjs', 'cw-bus-main.cjs'].map((f) => fs.readFileSync(path.join(__dirname, f), 'utf8')).join('\n');
  const sent = new Set([...`${src}\n${setupSrc}`.matchAll(/'(cw:[a-z0-9-]+)'/g)].map((m) => m[1]).filter((c) => !(c in handled)));
  for (const m of src.matchAll(/`cw:\$\{name\}-([a-z0-9-]+)`/g)) for (const p of PROGRAMS) sent.add(`cw:${p}-${m[1]}`);
  return { handled: Object.keys(handled), sent };
}
const PROGRAMS = ['ableton', 'max'];

test('preload가 여는 부르기(invoke) 채널 = main이 처리하는 채널 (양쪽 다 빠짐없이)', () => {
  const pre = preloadTable(), main = mainTable();
  const invoked = Object.values(pre).filter((e) => e.kind === 'invoke').map((e) => e.channel);
  assert.deepEqual(invoked.filter((c) => !main.handled.includes(c)), [], 'preload가 부르는데 main에 처리기가 없는 채널(실행본에서 거절됨)');
  assert.deepEqual(main.handled.filter((c) => !invoked.includes(c)), [], 'main에 처리기가 있는데 preload가 열지 않는 채널(쓰이지 않는 공격 면)');
  assert.equal(new Set(invoked).size, invoked.length, '한 채널을 두 이름으로 열지 않는다');
  assert.ok(invoked.length >= 60, `부르기 채널을 못 읽음: ${invoked.length}`);
});

test('preload가 듣는(push) 채널은 main이 실제로 보내는 채널이다', () => {
  const pre = preloadTable(), main = mainTable();
  const heard = Object.values(pre).filter((e) => e.kind === 'push').map((e) => e.channel);
  assert.deepEqual(heard.filter((c) => !main.sent.has(c)), [], 'preload가 듣는데 main이 보내지 않는 채널(값이 영영 안 옴)');
  assert.ok(heard.length >= 15, `듣기 채널을 못 읽음: ${heard.length}`);
});

test('preload가 여는 이름 = 화면 쪽 형식(app/src/app/connections.ts CreativeConnections)의 이름', () => {
  const pre = Object.keys(preloadTable());
  const ts = fs.readFileSync(path.join(__dirname, '../app/src/app/connections.ts'), 'utf8');
  const a = ts.indexOf('export interface CreativeConnections {');
  assert.ok(a >= 0, 'CreativeConnections를 못 찾음');
  const body = ts.slice(a, ts.indexOf('\n}', a));
  const typed = [...body.matchAll(/^  (\w+)\??[(:<]/gm)].map((m) => m[1]);
  assert.ok(typed.length >= 60, `형식의 이름을 못 읽음: ${typed.length}`);
  // 라이브러리 파일 저장소는 제 모듈이 제 형식(Bridge)으로 부른다 — 그 파일에 그 이름이 실제로 있는지 본다
  const elsewhere = { libraryRead: '../app/src/app/library-backend.ts', libraryWrite: '../app/src/app/library-backend.ts', blendImport: '../app/src/app/blend-bridge.ts', blendAdoptFile: '../app/src/app/blend-bridge.ts', blendRenderImage: '../app/src/app/blend-bridge.ts', blendAnalyze: '../app/src/app/blend-bridge.ts', blendNear: '../app/src/app/blend-bridge.ts' };
  for (const [name, file] of Object.entries(elsewhere)) assert.match(fs.readFileSync(path.join(__dirname, file), 'utf8'), new RegExp(`\\b${name}\\?:`), `${name}: ${file}에 형식이 없음`);
  assert.deepEqual(pre.filter((n) => !typed.includes(n) && !(n in elsewhere)).sort(), [], 'preload가 여는데 화면 형식에 없는 이름(화면이 형식 없이 부르게 됨)');
  assert.deepEqual(typed.filter((n) => !pre.includes(n)).sort(), [], '화면 형식에 있는데 preload가 열지 않는 이름(실행본에서 undefined)');
});

test('일부러 어긋나게 하면 잡는다: preload에서 이름 하나를 빼거나 채널을 틀리게 한 사본', () => {
  const src = fs.readFileSync(path.join(__dirname, 'preload.cjs'), 'utf8'), line = "  tdPick: payload => ipcRenderer.invoke('cw:td-pick', payload),\n";
  assert.ok(src.includes(line), '이 시험이 기대는 줄이 preload에 있다');
  const main = mainTable();
  const without = Object.values(preloadTable(src.replace(line, ''))).map((e) => e.channel);
  assert.deepEqual(main.handled.filter((c) => !without.includes(c)), ['cw:td-pick']);
  const wrong = Object.values(preloadTable(src.replace("'cw:td-pick'", "'cw:td-pikc'"))).filter((e) => e.kind === 'invoke').map((e) => e.channel);
  assert.deepEqual(wrong.filter((c) => !main.handled.includes(c)), ['cw:td-pikc']);
  assert.throws(() => preloadTable(src.replace(line, line + "  raw: ipcRenderer,\n")), /함수만 연다/);
});
