// 창 설정 지킴(총괄 2026-11-09 real-app): 보안 설정은 그대로 + 가려진 동안에도 렌더러 타이머가 돌아야 함(그물·탭·잇기).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const src = fs.readFileSync(path.join(__dirname, 'main.cjs'), 'utf8');
const prefs = src.slice(src.indexOf('webPreferences: {'), src.indexOf('}', src.indexOf('webPreferences: {')));
test('main 창: sandbox·contextIsolation 켜짐, nodeIntegration 꺼짐(보안 그대로)', () => {
  assert.match(prefs, /sandbox: true/); assert.match(prefs, /contextIsolation: true/); assert.match(prefs, /nodeIntegration: false/);
});
test('main 창: backgroundThrottling false — 다른 프로그램이 앞을 가려도 그물(10번/초)·소리 탭·값 잇기가 멈추지 않음', () => {
  assert.match(prefs, /backgroundThrottling: false/);
});
