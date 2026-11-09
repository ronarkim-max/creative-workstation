// PK-20 증거 묶음(tools/release/evidence.cjs): 기록이 있는 것만 PASS, 없으면 NOT RUN, 다른 SHA·부분 검사·더러운 트리 기록은 쓰지 않음,
// 사람·실기기(E4 사용자 PC·E5)는 자동 PASS가 안 됨, 원 기록 사본과 지문이 한 폴더에 남음, 이미 있는 증거 폴더는 덮지 않음.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), crypto = require('node:crypto');
const E = require('../tools/release/evidence.cjs');
const F = require('../tools/release/fuses.cjs');
const B = require('../tools/release/bundle.cjs');

const SHA = 'a'.repeat(40);
const tmp = (n) => fs.mkdtempSync(path.join(os.tmpdir(), `cw-ev-${n}-`));
const put = (root, rel, body) => { const p = path.join(root, rel); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, typeof body === 'string' ? body : JSON.stringify(body)); return p; };
const exe = (wire = '101100011') => Buffer.concat([Buffer.alloc(64, 1), F.SENTINEL, Buffer.from([1, wire.length]), Buffer.from(wire, 'ascii'), Buffer.alloc(64, 2)]);
const bootTxt = (verdict, buf) => `preflight ${JSON.stringify({ exe: 'x', exists: true, sha256: 'f'.repeat(64), fuses: { found: true, states: F.readFuses(buf).states } })}\n{\n "verdict": "${verdict}",\n "last": "did-finish-load"\n}\n`;

/** windows.yml이 남기는 기록 전부(통과) + 로컬 CI 전체 통과 기록 + 시험용·배포용 묶음 */
function allPassing() {
  const root = tmp('root'), localCi = tmp('lci');
  put(localCi, 'aaaaaaaaaa-20261109T000000.json', { sha: SHA, scope: 'full(check.yml과 같은 단계)', dirty: 0, passed: true, at: '2026-11-09T00:00:00Z', environment: { machine: 'linux' }, results: [{ id: 'typecheck', status: 'passed' }] });
  put(localCi, 'aaaaaaaaaa-20261109T000000.log', 'log');
  put(root, '.check/unit-windows.json', { success: true, numTotalTests: 900, numPassedTests: 900, numFailedTests: 0 });
  put(root, '.check/boot-probe.txt', bootTxt('OK', exe()));
  put(root, '.check/electron.json', { stats: { expected: 1, unexpected: 0, skipped: 0, flaky: 0 } });
  put(root, '.check/fault-inject.json', [{ name: 'a', pass: true }, { name: 'b', pass: true }]);
  put(root, '.check/outside-node-windows.xml', '<testsuites><testcase name="a"/><testcase name="b"/></testsuites>');
  put(root, '.check/outside-python.json', [{ id: 'x', status: 'passed' }, { id: 'y', status: 'skipped' }]);
  const tested = tmp('tested');
  fs.writeFileSync(path.join(tested, B.EXE_NAME), exe());
  put(tested, 'BUILD-INFO.txt', `Commit: ${SHA}\nRuntime: official Electron 45.2.1 win32-x64\n`);
  put(tested, 'THIRD_PARTY_NOTICES.txt', 'MIT License '.repeat(40));
  const release = path.join(tmp('rel'), 'release');
  const made = B.makeRelease(tested, release);
  put(root, '.check/release/bundle.json', { ok: true, manifest: made.manifest, verify: made.verify });
  put(root, '.check/release/boot-probe.txt', bootTxt('OK', fs.readFileSync(path.join(release, B.EXE_NAME))));
  const probes = (active) => ['runAsNode', 'nodeOptions', 'inspect'].map((p) => ({ probe: p, active, pass: true })).concat([{ probe: 'remoteDebugging', gate: false, active: true }]);
  put(root, '.check/release/behavior-test.json', { ok: true, probes: probes(true) });
  put(root, '.check/release/behavior-release.json', { ok: true, probes: probes(false) });
  return { root, localCi, tested, release };
}
const byId = (ev) => Object.fromEntries(ev.items.map((i) => [i.id, i]));

test('모든 기록이 이 SHA로 통과면 자동 문턱 통과 — 그래도 사용자 PC(E4)·사람 수용(E5)·코드 서명은 PASS가 아님', () => {
  const ev = E.build({ sha: SHA, ...allPassing() });
  const s = byId(ev);
  for (const i of ev.items.filter((x) => x.required)) assert.equal(i.status, E.PASS, `${i.id}: ${i.detail}`);
  assert.equal(ev.releasable, true);
  assert.equal(s['real-app'].status, E.UNVERIFIED); assert.equal(s['human-uat'].status, E.UNVERIFIED); assert.equal(s['code-signing'].status, E.NOT_RUN);
  assert.deepEqual(ev.fuses.tested, F.DEFAULT_V1);
  assert.deepEqual(ev.fuses.release, F.releaseExpectation());
  assert.deepEqual(ev.fuses.releaseFromBootProbe.fuses, F.releaseExpectation());
});

test('기록이 없으면 NOT RUN(통과로 안 침) · 다른 SHA·부분 검사·커밋 안 된 변경이 있는 로컬 CI 기록은 쓰지 않음', () => {
  const empty = E.build({ sha: SHA, root: tmp('empty'), localCi: tmp('nolci') });
  assert.equal(empty.releasable, false);
  for (const i of empty.items.filter((x) => x.required)) assert.equal(i.status, E.NOT_RUN, i.id);
  for (const rec of [{ sha: 'b'.repeat(40), scope: 'full', dirty: 0, passed: true }, { sha: SHA, scope: '부분: unit', dirty: 0, passed: true }, { sha: SHA, scope: 'full', dirty: 3, passed: true }]) {
    const lci = tmp('lci'); put(lci, 'x.json', { ...rec, results: [], environment: {} });
    assert.equal(byId(E.build({ sha: SHA, root: tmp('r'), localCi: lci }))['check-local-ci'].status, E.NOT_RUN, JSON.stringify(rec));
  }
});

test('한 가지라도 실패면 FAIL이고 자동 문턱 미통과: 배포 부팅 실패 · 퓨즈가 안 막음 · 실패 주입 하나 · smoke가 건너뜀만 · 묶음 BUILD-INFO 커밋 다름', () => {
  const cases = [
    ['release-boot', (c) => put(c.root, '.check/release/boot-probe.txt', bootTxt('MODULE_LOAD_FAILED', exe()))],
    ['behavior-release', (c) => put(c.root, '.check/release/behavior-release.json', { ok: false, probes: [{ probe: 'inspect', active: true, pass: false }] })],
    ['fault-inject', (c) => put(c.root, '.check/fault-inject.json', [{ name: 'a', pass: true }, { name: 'b', pass: false }])],
    ['test-smoke', (c) => put(c.root, '.check/electron.json', { stats: { expected: 0, unexpected: 0, skipped: 1 } })],
    ['bundle-docs', (c) => put(c.tested, 'BUILD-INFO.txt', 'Commit: deadbeef\n')],
    ['win-python', (c) => put(c.root, '.check/outside-python.json', [{ id: 'x', status: 'failed' }])],
    ['win-desktop', (c) => put(c.root, '.check/outside-node-windows.xml', '<testcase/><testcase><failure/></testcase>')],
  ];
  for (const [id, mut] of cases) {
    const c = allPassing(); mut(c);
    const ev = E.build({ sha: SHA, ...c });
    assert.equal(byId(ev)[id].status, E.FAIL, id);
    assert.equal(ev.releasable, false, id);
  }
});

test('write: 한 폴더에 EVIDENCE.json·EVIDENCE.md·원 기록 사본(지문 맞음) · 비어 있지 않은 폴더는 덮지 않음', () => {
  const c = allPassing();
  const out = path.join(tmp('out'), 'evidence');
  const ev = E.write(E.build({ sha: SHA, ...c }), out);
  const json = JSON.parse(fs.readFileSync(path.join(out, 'EVIDENCE.json'), 'utf8'));
  assert.equal(json.sha, SHA); assert.equal(json.releasable, true);
  assert.ok(ev.files.length >= 10, String(ev.files.length));
  for (const f of ev.files) assert.equal(crypto.createHash('sha256').update(fs.readFileSync(path.join(out, f.name))).digest('hex'), f.sha256, f.name);
  const md = fs.readFileSync(path.join(out, 'EVIDENCE.md'), 'utf8');
  assert.match(md, /자동 문턱 통과/); assert.match(md, /UNVERIFIED/); assert.match(md, new RegExp(SHA.slice(0, 10)));
  assert.throws(() => E.write(ev, out), /덮어쓰지 않음/);
});

test('CLI: 값이 빈 옵션(앞 단계 실패로 환경 변수 없음)이 다음 옵션 이름을 먹지 않음 · --require는 미통과면 끝 코드 1', () => {
  const { spawnSync } = require('node:child_process');
  const cli = path.join(__dirname, '..', 'tools', 'release', 'evidence.cjs');
  const out = path.join(tmp('cli'), 'ev');
  const r = spawnSync(process.execPath, [cli, '--out', out, '--sha', SHA, '--root', tmp('r'), '--local-ci', tmp('l'), '--tested', '--release', '', '--require'], { encoding: 'utf8' });
  assert.equal(r.status, 1, r.stdout + r.stderr);
  const ev = JSON.parse(fs.readFileSync(path.join(out, 'EVIDENCE.json'), 'utf8'));
  assert.equal(byId(ev)['bundle-docs'].status, E.NOT_RUN);
});
