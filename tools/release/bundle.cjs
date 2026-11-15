'use strict';
// PK-20 / FUSE-01(사용자 2026-11-09 10:54 "개발 중 Electron 보안 퓨즈 설정은 현재대로 유지해. PK-20에서 테스트용·배포용 빌드를 구분하고
// 보안 강화 여부를 검토해. 보안과 실제 배포본 검증 모두 훼손하지 마."):
//
//   시험용 묶음(지금 그대로, 퓨즈 = 공식 기본값)  ──시험 전부(Playwright·실패 주입·…)──▶ 통과
//        │ 바이트 그대로 복사
//        ▼
//   배포용 묶음 = 같은 바이트 + exe의 퓨즈 바이트 3개만 '1'→'0' + RELEASE-MANIFEST.json(무엇이 왜 다른지)
//
// "시험한 것 = 나가는 것"을 기계로 지킨다: verify가 두 묶음을 파일·바이트 단위로 대조해 **선언한 퓨즈 바이트 말고는 한 바이트도 다르지 않음**을 확인.
// 그리고 배포본은 Playwright 없이 켜서(boot-probe) 뜨는지, 퓨즈가 실제로 막는지(fuse-behavior) 따로 본다.
//
//   node tools/release/bundle.cjs make   <시험용 묶음 폴더> <새 배포용 폴더> [--json <결과>]   — 새 폴더만 만듦(있으면 중단, 덮지 않음)
//   node tools/release/bundle.cjs verify <시험용 묶음 폴더> <배포용 폴더>    [--json <결과>]   — 독립 대조(만든 쪽 기록을 믿지 않고 다시 셈)
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const F = require('./fuses.cjs');

const EXE_NAME = 'Renat Table.exe'; // 2026-11-15 이름 변경(사용자: 르네트 테이블 = Renat Table). 기준 런타임 묶음 안의 옛 이름은 package-windows.sh가 바꿈
const MANIFEST = 'RELEASE-MANIFEST.json';
const SCHEMA = 'cw-release-manifest/1';

const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');
function fileSha(p) {
  const h = crypto.createHash('sha256'), fd = fs.openSync(p, 'r'), b = Buffer.alloc(1 << 20);
  try { let n; while ((n = fs.readSync(fd, b, 0, b.length, null)) > 0) h.update(b.subarray(0, n)); } finally { fs.closeSync(fd); }
  return h.digest('hex');
}

/** 폴더 안 모든 파일 → { 'a/b.txt': { bytes, sha256 } } (경로는 /로). 심볼릭 링크는 거절(묶음에 있으면 안 됨) */
function treeHashes(root) {
  const out = {};
  (function walk(rel) {
    for (const d of fs.readdirSync(path.join(root, rel), { withFileTypes: true })) {
      const r = rel ? `${rel}/${d.name}` : d.name, abs = path.join(root, r);
      if (d.isSymbolicLink()) throw Object.assign(new Error(`심볼릭 링크가 있음: ${r}`), { code: 'SYMLINK' });
      if (d.isDirectory()) walk(r);
      else if (d.isFile()) out[r] = { bytes: fs.statSync(abs).size, sha256: fileSha(abs) };
    }
  })('');
  return out;
}
/** 파일 목록 전체의 지문(경로·크기·지문을 정렬해 한 줄씩) */
const treeDigest = (tree) => sha256(Buffer.from(Object.keys(tree).sort().map((k) => `${k} ${tree[k].bytes} ${tree[k].sha256}\n`).join('')));

function fail(code, msg) { throw Object.assign(new Error(msg), { code }); }

/** 배포용 묶음 만들기. 돌려줌 { manifest, verify } — verify가 실패하면 던짐(만든 폴더는 살펴볼 수 있게 남김) */
function makeRelease(tested, out, { exeName = EXE_NAME, profile = F.RELEASE_V1, now = new Date() } = {}) {
  const tExe = path.join(tested, exeName);
  if (!fs.existsSync(tExe)) fail('NO_EXE', `시험용 묶음에 ${exeName}이 없음: ${tested}`);
  if (fs.existsSync(out)) fail('OUT_EXISTS', `배포용 폴더가 이미 있음(덮어쓰지 않음): ${out}`);
  if (fs.existsSync(path.join(tested, MANIFEST))) fail('TESTED_IS_RELEASE', `시험용 묶음에 ${MANIFEST}가 있음 — 이미 배포용 묶음임`);
  const tBuf = fs.readFileSync(tExe);
  const tFuses = F.readFuses(tBuf);
  const notDefault = F.stateDiff(tFuses.states, F.DEFAULT_V1);
  // FUSE-01 "개발 중 … 현재대로": 시험용 묶음은 공식 기본값이어야 — 아니면 시험이 무엇을 시험했는지 모름
  if (notDefault.length) fail('TEST_FUSES_NOT_DEFAULT', `시험용 묶음 퓨즈가 공식 기본값이 아님: ${JSON.stringify(notDefault)}`);
  const testedTree = treeHashes(tested);

  const { buf: rBuf, changes } = F.flip(tBuf, profile);
  const expectStates = { ...tFuses.states, ...profile };
  const self = F.verifyFlip(tBuf, rBuf, { changes, expect: expectStates });
  if (!self.ok) fail('FLIP_CHECK', `퓨즈 바꾼 결과 확인 실패: ${self.problems.join('; ')}`);

  fs.cpSync(tested, out, { recursive: true, preserveTimestamps: true, errorOnExist: true, force: false });
  fs.writeFileSync(path.join(out, exeName), rBuf);
  const sig = F.peSignature(tBuf);
  const manifest = {
    schema: SCHEMA,
    createdAt: now.toISOString(),
    rule: '배포용 묶음 = 시험용 묶음과 같은 바이트, exe의 퓨즈 바이트(changes)만 다름 + 이 파일. 확인: node tools/release/bundle.cjs verify <시험용> <배포용>',
    decision: 'FUSE-01(사용자 2026-11-09 10:54) — 개발·시험 묶음 퓨즈는 그대로, 배포용만 강화',
    exe: exeName,
    pe: sig,
    tested: { treeDigest: treeDigest(testedTree), files: Object.keys(testedTree).length, exeSha256: sha256(tBuf), exeBytes: tBuf.length, fuses: tFuses.states },
    release: { exeSha256: sha256(rBuf), exeBytes: rBuf.length, fuses: self.states },
    changes,
    review: F.REVIEW,
    notCovered: [
      '--remote-debugging-port 등 Chromium 스위치는 퓨즈로 막히지 않음(요청 PK-20-release-guards.md)',
      '코드 서명 없음(SmartScreen) — 서명하려면 퓨즈를 바꾼 뒤 서명(공식 문서 순서)',
      'asar 무결성(EnableEmbeddedAsarIntegrityValidation·OnlyLoadAppFromAsar)은 asar 묶기가 먼저',
    ],
  };
  fs.writeFileSync(path.join(out, MANIFEST), JSON.stringify(manifest, null, 1) + '\n');
  const verify = verifyRelease(tested, out, { exeName });
  if (!verify.ok) fail('VERIFY', `배포용 묶음 대조 실패: ${verify.problems.join('; ')}`);
  return { manifest, verify };
}

/**
 * 독립 대조 — 만든 쪽(make)의 계산을 다시 쓰지 않고 두 폴더를 처음부터 다시 셈.
 * 통과 조건: ① 파일 목록 = 시험용 + RELEASE-MANIFEST.json 하나 ② exe 밖 모든 파일 지문 같음 ③ exe 길이 같음, 다른 바이트 위치 =
 * 시험용·배포용 퓨즈 상태가 다른 퓨즈의 위치 = 기록(changes)의 위치 ④ 시험용 퓨즈 = 공식 기본값, 배포용 = 기본값 + RELEASE_V1
 * ⑤ 기록의 지문들 = 실제 ⑥ 서명 상태 같음.
 */
function verifyRelease(tested, release, { exeName = EXE_NAME } = {}) {
  const checks = [];
  const add = (name, ok, detail) => { checks.push({ name, ok: Boolean(ok), detail }); return ok; };
  let manifest = null;
  try { manifest = JSON.parse(fs.readFileSync(path.join(release, MANIFEST), 'utf8')); } catch (e) { add('manifest', false, `${MANIFEST}를 못 읽음: ${e.message}`); }
  if (manifest) add('manifest', manifest.schema === SCHEMA && manifest.exe === exeName, `schema ${manifest.schema} · exe ${manifest.exe}`);

  const tTree = treeHashes(tested), rTree = treeHashes(release);
  const extra = Object.keys(rTree).filter((k) => !(k in tTree)), missing = Object.keys(tTree).filter((k) => !(k in rTree));
  add('files', missing.length === 0 && extra.length === 1 && extra[0] === MANIFEST, `빠짐 ${JSON.stringify(missing)} · 더해짐 ${JSON.stringify(extra)}`);
  const changedOther = Object.keys(tTree).filter((k) => k !== exeName && rTree[k] && rTree[k].sha256 !== tTree[k].sha256);
  add('same-bytes-outside-exe', changedOther.length === 0, changedOther.length ? `다름: ${changedOther.slice(0, 20).join(', ')}` : `${Object.keys(tTree).length - 1}개 파일 지문 같음`);

  const tBuf = fs.readFileSync(path.join(tested, exeName)), rBuf = fs.readFileSync(path.join(release, exeName));
  let tF = null, rF = null;
  try { tF = F.readFuses(tBuf); rF = F.readFuses(rBuf); } catch (e) { add('fuses-readable', false, e.message); }
  if (tF && rF) {
    add('fuse-wire-position', tF.sentinelAt === rF.sentinelAt && tF.length === rF.length, `sentinel ${tF.sentinelAt}/${rF.sentinelAt} · 길이 ${tF.length}/${rF.length}`);
    const tDiff = F.stateDiff(tF.states, F.DEFAULT_V1);
    add('tested-fuses-default', tDiff.length === 0, tDiff.length ? JSON.stringify(tDiff) : '공식 기본값 그대로(FUSE-01)');
    const rDiff = F.stateDiff(rF.states, F.releaseExpectation(F.DEFAULT_V1));
    add('release-fuses-profile', rDiff.length === 0, rDiff.length ? JSON.stringify(rDiff) : `배포 퓨즈 ${JSON.stringify(F.RELEASE_V1)}`);
    const fuseOffsets = rF.fuses.filter((f, i) => f.byte !== tF.fuses[i].byte).map((f) => f.offset).sort((a, b) => a - b);
    const declared = manifest && Array.isArray(manifest.changes) ? manifest.changes : [];
    const v = F.verifyFlip(tBuf, rBuf, { changes: declared, expect: F.releaseExpectation(F.DEFAULT_V1) });
    add('exe-only-fuse-bytes', v.ok && JSON.stringify(v.diffOffsets) === JSON.stringify(fuseOffsets),
      v.ok ? `다른 바이트 ${v.diffOffsets.length}개 = 퓨즈 위치 ${JSON.stringify(fuseOffsets)}` : v.problems.join('; '));
  }
  if (manifest) {
    add('manifest-hashes', manifest.tested && manifest.release && manifest.tested.exeSha256 === sha256(tBuf) && manifest.release.exeSha256 === sha256(rBuf) && manifest.tested.treeDigest === treeDigest(tTree),
      `시험용 exe ${sha256(tBuf).slice(0, 12)} · 배포용 exe ${sha256(rBuf).slice(0, 12)} · 시험용 목록 ${treeDigest(tTree).slice(0, 12)}`);
  }
  const ts = F.peSignature(tBuf), rs = F.peSignature(rBuf);
  add('signature-state', ts.pe === rs.pe && ts.signed === rs.signed && !rs.signed, `PE ${rs.pe} · 서명 ${rs.signed ?? '-'}`);
  const problems = checks.filter((c) => !c.ok).map((c) => `${c.name}: ${c.detail}`);
  return { ok: problems.length === 0, problems, checks, tested: { exeSha256: sha256(tBuf), fuses: tF && tF.states, treeDigest: treeDigest(tTree) }, release: { exeSha256: sha256(rBuf), fuses: rF && rF.states } };
}

module.exports = { EXE_NAME, MANIFEST, SCHEMA, makeRelease, verifyRelease, treeHashes, treeDigest };

if (require.main === module) {
  const [cmd, a, b, ...rest] = process.argv.slice(2);
  const ji = rest.indexOf('--json'), json = ji >= 0 ? rest[ji + 1] : null;
  const write = (obj) => { if (json) { fs.mkdirSync(path.dirname(json), { recursive: true }); fs.writeFileSync(json, JSON.stringify(obj, null, 1)); } };
  if (!['make', 'verify'].includes(cmd) || !a || !b) { console.error('usage: bundle.cjs make|verify <시험용 묶음> <배포용 묶음> [--json 결과]'); process.exit(2); }
  try {
    const r = cmd === 'make' ? makeRelease(a, b) : { verify: verifyRelease(a, b) };
    write(cmd === 'make' ? { ok: true, manifest: r.manifest, verify: r.verify } : r.verify);
    for (const c of r.verify.checks) console.log(`${c.ok ? 'PASS' : 'FAIL'} ${c.name}: ${c.detail}`);
    if (cmd === 'make') console.log('배포 퓨즈 바꿈: ' + r.manifest.changes.map((c) => `${c.name} ${c.from}→${c.to} @${c.offset}`).join(', '));
    console.log(r.verify.ok ? `${cmd}: 통과` : `${cmd}: 실패`);
    process.exit(r.verify.ok ? 0 : 1);
  } catch (e) {
    write({ ok: false, code: e.code, error: e.message });
    console.log(`::error::${cmd} 실패(${e.code || 'ERROR'}): ${e.message}`);
    process.exit(1);
  }
}
