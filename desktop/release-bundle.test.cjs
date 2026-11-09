// PK-20 / FUSE-01: 배포용 묶음 = 시험한 묶음과 같은 바이트 + exe 퓨즈 바이트만(tools/release/bundle.cjs).
// "시험한 것 = 나가는 것"이 깨지는 모든 방식(다른 파일 바뀜·exe 다른 바이트·파일 더함/빠짐·선언 안 한 퓨즈·기록 거짓)을 verify가 잡는지.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const F = require('../tools/release/fuses.cjs');
const B = require('../tools/release/bundle.cjs');

const DEFAULT_WIRE = '101100011';
const exeBytes = (wire = DEFAULT_WIRE) => Buffer.concat([Buffer.alloc(4096, 7), F.SENTINEL, Buffer.from([1, wire.length]), Buffer.from(wire, 'ascii'), Buffer.alloc(4096, 9)]);

function fakeTested(wire) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cw tested '));
  fs.mkdirSync(path.join(root, 'resources', 'app', 'ui', 'assets'), { recursive: true });
  fs.writeFileSync(path.join(root, B.EXE_NAME), exeBytes(wire));
  fs.writeFileSync(path.join(root, 'resources', 'app', 'main.cjs'), "'use strict';\n");
  fs.writeFileSync(path.join(root, 'resources', 'app', 'ui', 'index.html'), '<html></html>');
  fs.writeFileSync(path.join(root, 'resources', 'app', 'ui', 'assets', 'a.js'), 'x'.repeat(5000));
  fs.writeFileSync(path.join(root, 'BUILD-INFO.txt'), 'Commit: abc\n');
  fs.writeFileSync(path.join(root, 'ffmpeg.dll'), Buffer.alloc(2000, 3));
  return root;
}
const outDir = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'cw-rel-')), 'release');
const code = (fn) => { try { fn(); return 'no-throw'; } catch (e) { return e.code; } };

test('make: 시험용과 같은 바이트 + 퓨즈 3바이트 + 기록 하나 · 시험용 묶음은 그대로 · verify 통과', () => {
  const t = fakeTested(), r = outDir();
  const before = B.treeDigest(B.treeHashes(t));
  const { manifest, verify } = B.makeRelease(t, r);
  assert.equal(B.treeDigest(B.treeHashes(t)), before, '시험용 묶음은 한 바이트도 안 바뀜');
  assert.equal(verify.ok, true, verify.problems.join('; '));
  assert.deepEqual(manifest.tested.fuses, F.DEFAULT_V1);
  assert.deepEqual(manifest.release.fuses, F.releaseExpectation());
  assert.deepEqual(manifest.changes.map((c) => c.name), Object.keys(F.RELEASE_V1));
  assert.equal(manifest.tested.treeDigest, before);
  assert.deepEqual(Object.keys(manifest.review).sort(), [...F.FUSE_V1].sort());
  assert.ok(fs.existsSync(path.join(r, B.MANIFEST)));
  // 독립 대조를 다시 해도 같은 답
  assert.equal(B.verifyRelease(t, r).ok, true);
});

test('make는 짐작·덮어쓰기 안 함: 출력 폴더 있음 · exe 없음 · 시험용 퓨즈가 기본값 아님 · 이미 배포용인 것을 다시', () => {
  const t = fakeTested();
  const r = outDir(); fs.mkdirSync(r);
  assert.equal(code(() => B.makeRelease(t, r)), 'OUT_EXISTS');
  const noExe = fakeTested(); fs.rmSync(path.join(noExe, B.EXE_NAME));
  assert.equal(code(() => B.makeRelease(noExe, outDir())), 'NO_EXE');
  // FUSE-01: 시험용 묶음은 공식 기본값이어야(아니면 무엇을 시험했는지 모름)
  assert.equal(code(() => B.makeRelease(fakeTested('001100011'), outDir())), 'TEST_FUSES_NOT_DEFAULT');
  const r2 = outDir(); B.makeRelease(t, r2);
  assert.equal(code(() => B.makeRelease(r2, outDir())), 'TESTED_IS_RELEASE');
});

function tampered(mut) {
  const t = fakeTested(), r = outDir();
  B.makeRelease(t, r);
  mut(t, r);
  return B.verifyRelease(t, r);
}
const failed = (v) => v.checks.filter((c) => !c.ok).map((c) => c.name);

test('verify가 잡는 것: 다른 파일 한 바이트 · exe의 퓨즈 밖 한 바이트 · 선언 안 한 퓨즈 · 파일 더함/빠짐 · 기록 없음/거짓', () => {
  assert.deepEqual(failed(tampered((t, r) => fs.appendFileSync(path.join(r, 'resources', 'app', 'main.cjs'), ' '))), ['same-bytes-outside-exe']);
  assert.ok(failed(tampered((t, r) => { const p = path.join(r, B.EXE_NAME), b = fs.readFileSync(p); b[10] ^= 1; fs.writeFileSync(p, b); })).includes('exe-only-fuse-bytes'));
  const undeclared = failed(tampered((t, r) => { const p = path.join(r, B.EXE_NAME); fs.writeFileSync(p, F.flip(fs.readFileSync(p), { WasmTrapHandlers: 'off' }).buf); }));
  assert.ok(undeclared.includes('release-fuses-profile') && undeclared.includes('exe-only-fuse-bytes'), undeclared.join(','));
  assert.deepEqual(failed(tampered((t, r) => fs.writeFileSync(path.join(r, 'extra.dll'), 'x'))), ['files']);
  assert.deepEqual(failed(tampered((t, r) => fs.rmSync(path.join(r, 'ffmpeg.dll')))), ['files']);
  assert.ok(failed(tampered((t, r) => fs.rmSync(path.join(r, B.MANIFEST)))).includes('manifest'));
  // 기록이 거짓(바뀐 위치를 숨김): 실제 다른 바이트와 선언이 다름
  const lie = failed(tampered((t, r) => { const p = path.join(r, B.MANIFEST), m = JSON.parse(fs.readFileSync(p, 'utf8')); m.changes = m.changes.slice(1); fs.writeFileSync(p, JSON.stringify(m)); }));
  assert.ok(lie.includes('exe-only-fuse-bytes'), lie.join(','));
  // 시험용 묶음이 나중에 바뀜(시험한 것이 아님) → 기록의 시험용 지문과 다름
  assert.ok(failed(tampered((t) => fs.appendFileSync(path.join(t, 'BUILD-INFO.txt'), 'later'))).includes('manifest-hashes'));
});

test('CLI: make·verify 끝 코드와 --json 기록(실패해도 기록이 남음)', () => {
  const { spawnSync } = require('node:child_process');
  const cli = path.join(__dirname, '..', 'tools', 'release', 'bundle.cjs');
  const t = fakeTested(), r = outDir(), j = path.join(path.dirname(r), 'out', 'bundle.json');
  const ok = spawnSync(process.execPath, [cli, 'make', t, r, '--json', j], { encoding: 'utf8' });
  assert.equal(ok.status, 0, ok.stdout + ok.stderr);
  assert.equal(JSON.parse(fs.readFileSync(j, 'utf8')).verify.ok, true);
  const again = spawnSync(process.execPath, [cli, 'make', t, r, '--json', j], { encoding: 'utf8' });
  assert.equal(again.status, 1);
  assert.equal(JSON.parse(fs.readFileSync(j, 'utf8')).code, 'OUT_EXISTS');
  fs.appendFileSync(path.join(r, 'BUILD-INFO.txt'), 'x');
  assert.equal(spawnSync(process.execPath, [cli, 'verify', t, r], { encoding: 'utf8' }).status, 1);
});

const WIN = process.env.CW_ELECTRON_WIN_EXE;
test('실제 electron.exe(45.2.1 win32-x64)로 묶음 make·verify', { skip: !WIN && 'CW_ELECTRON_WIN_EXE 없음' }, () => {
  const t = fakeTested(); fs.copyFileSync(WIN, path.join(t, B.EXE_NAME));
  const r = outDir();
  const { manifest, verify } = B.makeRelease(t, r);
  assert.equal(verify.ok, true, verify.problems.join('; '));
  assert.equal(manifest.pe.signed, false);
  assert.equal(manifest.tested.exeBytes, fs.statSync(WIN).size);
});
