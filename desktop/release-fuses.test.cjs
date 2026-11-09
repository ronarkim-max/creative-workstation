// PK-20 / FUSE-01: 퓨즈 읽기·바꾸기(tools/release/fuses.cjs) — 공식 형식 그대로인지, 선언한 바이트 말고는 아무것도 안 바꾸는지, 짐작하지 않는지.
// 실제 Electron 45.2.1 실행 파일이 있으면(CW_ELECTRON_WIN_EXE=<electron.exe>) 그것으로도 — 없으면 그 시험은 건너뜀(이유 표시).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const F = require('../tools/release/fuses.cjs');
const probe = require('../app/e2e-electron/boot-probe.cjs');

const DEFAULT_WIRE = '101100011'; // 공식 기본값(RunAsNode 1 · Cookie 0 · NodeOptions 1 · Inspect 1 · AsarIntegrity 0 · OnlyAsar 0 · V8Snapshot 0 · FileProtocol 1 · WasmTrap 1)
const exeLike = (states = DEFAULT_WIRE, { version = 1, head = 'MZ-not-really junk ', tail = ' tail bytes' } = {}) =>
  Buffer.concat([Buffer.from(head), F.SENTINEL, Buffer.from([version, states.length]), Buffer.from(states, 'ascii'), Buffer.from(tail)]);

test('퓨즈 이름 순서가 PK-01 boot-probe와 같고, 두 읽기 구현의 답이 같다(한쪽 실수가 숨지 않게)', () => {
  assert.deepEqual(F.FUSE_V1, probe.FUSE_V1);
  for (const w of [DEFAULT_WIRE, '000100011', '1r1', '0', '1111111111']) {
    const a = F.readFuses(exeLike(w)).states, b = probe.parseFuses(exeLike(w)).states;
    assert.deepEqual(a, b, w);
  }
  assert.deepEqual(F.readFuses(exeLike()).states, F.DEFAULT_V1);
  assert.equal(F.classify(F.DEFAULT_V1), 'test');
  assert.equal(F.classify(F.releaseExpectation()), 'release');
  assert.equal(F.classify({ ...F.DEFAULT_V1, WasmTrapHandlers: 'off' }), null);
});

test('flip: 배포 퓨즈 3개만 1→0, 다른 바이트는 그대로 · 원본 버퍼 안 바뀜 · 다시 읽으면 기대 상태', () => {
  const before = exeLike();
  const copy = Buffer.from(before);
  const { buf, changes } = F.flip(before, F.RELEASE_V1);
  assert.deepEqual(before, copy, '원본 버퍼는 그대로');
  assert.deepEqual(changes.map((c) => [c.name, c.from, c.to]), [['RunAsNode', 'on', 'off'], ['EnableNodeOptionsEnvironmentVariable', 'on', 'off'], ['EnableNodeCliInspectArguments', 'on', 'off']]);
  const v = F.verifyFlip(before, buf, { changes, expect: F.releaseExpectation() });
  assert.equal(v.ok, true, v.problems.join('; '));
  assert.equal(v.diffOffsets.length, 3);
  for (const c of changes) assert.equal(buf[c.offset], 0x30);
  // 이미 꺼져 있으면 바꾸지 않음(바이트도 안 바뀜)
  const again = F.flip(buf, F.RELEASE_V1);
  assert.equal(again.changes.length, 0); assert.deepEqual(again.buf, buf);
});

test('flip은 짐작하지 않는다: 없앤(r)·줄에 없는·모르는 이름·잘못된 값·다른 판·SENTINEL 없음/둘·서명된 PE → 던짐', () => {
  const code = (fn) => { try { fn(); return 'no-throw'; } catch (e) { return e.code; } };
  assert.equal(code(() => F.flip(exeLike('r01100011'), { RunAsNode: 'off' })), 'NOT_FLIPPABLE');
  assert.equal(code(() => F.flip(exeLike('10'), { EnableNodeCliInspectArguments: 'off' })), 'FUSE_ABSENT');
  assert.equal(code(() => F.flip(exeLike(), { MadeUpFuse: 'off' })), 'UNKNOWN_FUSE');
  assert.equal(code(() => F.flip(exeLike(), { RunAsNode: 'maybe' })), 'BAD_STATE');
  assert.equal(code(() => F.flip(exeLike(DEFAULT_WIRE, { version: 2 }), F.RELEASE_V1)), 'UNKNOWN_VERSION');
  assert.equal(code(() => F.flip(Buffer.from('no fuses'), F.RELEASE_V1)), 'NO_SENTINEL');
  assert.equal(code(() => F.flip(Buffer.concat([exeLike(), exeLike()]), F.RELEASE_V1)), 'MULTIPLE_SENTINELS');
  assert.equal(code(() => F.readFuses(Buffer.concat([Buffer.from('x'), F.SENTINEL, Buffer.from([1, 9, 0x31])]))), 'TRUNCATED');
  // 서명된 PE(보안 디렉터리 크기 > 0): 퓨즈는 서명 전에(공식 문서) — 바꾸면 서명이 깨지므로 거절
  const pe = Buffer.alloc(1024); pe.write('MZ', 0); pe.writeUInt32LE(0x80, 0x3c); pe.write('PE\0\0', 0x80, 'binary'); pe.writeUInt16LE(0x20b, 0x80 + 24);
  const signed = Buffer.from(pe); signed.writeUInt32LE(4096, 0x80 + 24 + 112 + 4 * 8 + 4);
  assert.deepEqual(F.peSignature(pe), { pe: true, signed: false, securityDirBytes: 0, peChecksum: 0 });
  assert.equal(F.peSignature(signed).signed, true);
  assert.equal(code(() => F.flip(Buffer.concat([signed, exeLike()]), F.RELEASE_V1)), 'SIGNED');
  assert.equal(F.flip(Buffer.concat([pe, exeLike()]), F.RELEASE_V1).changes.length, 3);
});

test('verifyFlip: 퓨즈 밖 한 바이트·선언 안 한 퓨즈·길이 차이를 잡는다', () => {
  const before = exeLike();
  const { buf, changes } = F.flip(before, F.RELEASE_V1);
  const extra = Buffer.from(buf); extra[2] ^= 1;
  assert.equal(F.verifyFlip(before, extra, { changes, expect: F.releaseExpectation() }).ok, false);
  const undeclared = F.flip(buf, { WasmTrapHandlers: 'off' }).buf;
  const r = F.verifyFlip(before, undeclared, { changes, expect: F.releaseExpectation() });
  assert.equal(r.ok, false); assert.match(r.problems.join(' '), /WasmTrapHandlers|위치/);
  assert.equal(F.verifyFlip(before, Buffer.concat([buf, Buffer.from('x')]), { changes, expect: F.releaseExpectation() }).ok, false);
});

test('검토 표(REVIEW)가 모든 퓨즈를 다루고, 배포 프로필과 어긋나지 않는다', () => {
  assert.deepEqual(Object.keys(F.REVIEW).sort(), [...F.FUSE_V1].sort());
  for (const name of F.FUSE_V1) {
    assert.equal(F.REVIEW[name].release, F.releaseExpectation()[name], name);
    assert.ok(F.REVIEW[name].why.length > 10, name);
  }
});

test('CLI read: 시험용/배포용/모름을 가르고, 못 읽으면 끝 코드 1', () => {
  const { spawnSync } = require('node:child_process');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cw-fuses-'));
  const cli = path.join(__dirname, '..', 'tools', 'release', 'fuses.cjs');
  const run = (buf) => { const f = path.join(dir, `x${Math.random()}.exe`); fs.writeFileSync(f, buf); return spawnSync(process.execPath, [cli, 'read', f], { encoding: 'utf8' }); };
  assert.equal(JSON.parse(run(exeLike()).stdout).kind, 'test');
  assert.equal(JSON.parse(run(F.flip(exeLike(), F.RELEASE_V1).buf).stdout).kind, 'release');
  assert.equal(JSON.parse(run(exeLike('000000000')).stdout).kind, 'unknown');
  assert.equal(run(Buffer.from('nothing')).status, 1);
});

const WIN = process.env.CW_ELECTRON_WIN_EXE;
test('실제 Electron 45.2.1 win32-x64 electron.exe: 기본값 · 서명 없음 · 바꾸면 3바이트만 · 두 읽기 구현 같음', { skip: !WIN && 'CW_ELECTRON_WIN_EXE 없음(공식 zip에서 꺼낸 electron.exe 경로)' }, () => {
  const buf = fs.readFileSync(WIN);
  const r = F.readFuses(buf);
  assert.deepEqual(r.states, F.DEFAULT_V1);
  assert.deepEqual(r.states, probe.parseFuses(buf).states);
  assert.equal(F.peSignature(buf).signed, false);
  const { buf: out, changes } = F.flip(buf, F.RELEASE_V1);
  const v = F.verifyFlip(buf, out, { changes, expect: F.releaseExpectation() });
  assert.equal(v.ok, true, v.problems.join('; '));
  assert.equal(v.diffOffsets.length, 3);
});
