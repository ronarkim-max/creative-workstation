// PK-01: 포장된 앱에 빠진 파일이 없는지. desktop/ 의 비시험 .cjs가 서로 require하는 모듈은 모두 포장 대상이어야 한다.
// (실제 사고: connections.cjs → ./mcp-hub.cjs 가 포장 목록에 없어 exe가 시작 직후 죽음)
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');

const root = path.join(__dirname, '..');
const ps1 = fs.readFileSync(path.join(root, 'desktop-package.ps1'), 'utf8');
const shipped = fs.readdirSync(__dirname).filter((f) => f.endsWith('.cjs') && !f.endsWith('.test.cjs'));

test('포장 스크립트는 파일을 이름으로 나열하지 않고 desktop/ 의 비시험 .cjs 전부를 복사한다', () => {
  assert.match(ps1, /Get-ChildItem[^\n]*desktop[^\n]*-Filter '\*\.cjs'[^\n]*notlike '\*\.test\.cjs'/);
  assert.match(ps1, /desktop\/package\.json/);
  assert.doesNotMatch(ps1, /desktop\/main\.cjs'\),\(Join-Path/, '옛 손으로 쓴 목록으로 되돌아가면 새 모듈이 또 빠진다');
});

test('포장될 .cjs끼리의 require("./x.cjs")는 전부 포장 대상 안에 있다', () => {
  for (const f of shipped) {
    const src = fs.readFileSync(path.join(__dirname, f), 'utf8');
    for (const m of src.matchAll(/require\(\s*['"]\.\/([^'"]+)['"]\s*\)/g)) {
      const target = m[1].endsWith('.cjs') ? m[1] : `${m[1]}.cjs`;
      assert.ok(shipped.includes(target), `${f} 가 ./${m[1]} 를 부르는데 포장 대상에 없음`);
    }
  }
});

test('시험 파일은 포장하지 않는다(시험이 실행 파일에 섞이지 않게)', () => {
  assert.ok(shipped.every((f) => !f.includes('.test.')));
  assert.ok(shipped.includes('mcp-hub.cjs') && shipped.includes('boot-log.cjs') && shipped.includes('main.cjs'));
});
