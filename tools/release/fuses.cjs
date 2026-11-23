'use strict';
// PK-20 / FUSE-01(사용자 2026-11-09 10:54): Electron 퓨즈 읽기·바꾸기 — 새 패키지(@electron/fuses) 없이, 공식 문서의 형식 그대로.
//
// 공식 근거(https://www.electronjs.org/docs/latest/tutorial/fuses "The hard way"):
//   실행 파일 안의 SENTINEL 'dL7pKGdnNz796PbbjQWNKmHXBZaB9tsX' 바로 뒤 = [판(schema version) 1바이트][퓨즈 줄 길이 1바이트][퓨즈 바이트 …]
//   퓨즈 하나 = 1바이트: '0' 꺼짐 · '1' 켜짐 · 'r' 없앰(바꿔도 효과 없음). 순서 = Electron 저장소 build/fuses/fuses.json5(FuseV1Options).
//   "Fuses are flipped before you code sign the app" — 서명된 실행 파일을 바꾸면 서명이 깨지므로 여기서는 서명된 PE를 거절한다.
// 읽기 쪽은 app/e2e-electron/boot-probe.cjs(PK-01)의 parseFuses와 **따로 쓴 두 번째 구현**이다 — 시험이 둘의 답이 같은지 본다(한쪽 실수가 숨지 않게).
//
// 이 파일은 바꾸는 것도 한다(flip). 바꾼 뒤에는 반드시 다시 읽어 원하는 상태인지, 그 바이트 말고는 아무것도 안 바뀌었는지 확인한다(verifyFlip).

const SENTINEL = Buffer.from('dL7pKGdnNz796PbbjQWNKmHXBZaB9tsX', 'ascii');
// FuseV1Options 순서(@electron/fuses src/config.ts, Electron 45.2.1 실제 exe에서 길이 9 확인)
const FUSE_V1 = ['RunAsNode', 'EnableCookieEncryption', 'EnableNodeOptionsEnvironmentVariable', 'EnableNodeCliInspectArguments',
  'EnableEmbeddedAsarIntegrityValidation', 'OnlyLoadAppFromAsar', 'LoadBrowserProcessSpecificV8Snapshot', 'GrantFileProtocolExtraPrivileges', 'WasmTrapHandlers'];
const BYTE = { off: 0x30, on: 0x31, removed: 0x72 };
const STATE = { 0x30: 'off', 0x31: 'on', 0x72: 'removed', 0x90: 'inherit' };

/** 공식 Electron 45.2.1 기본값(win32-x64·linux-x64 실제 exe에서 읽어 확인, PK-01·PK-20). 시험용 묶음은 이 상태 그대로여야 한다(FUSE-01 "개발 중 현재대로"). */
const DEFAULT_V1 = {
  RunAsNode: 'on', EnableCookieEncryption: 'off', EnableNodeOptionsEnvironmentVariable: 'on', EnableNodeCliInspectArguments: 'on',
  EnableEmbeddedAsarIntegrityValidation: 'off', OnlyLoadAppFromAsar: 'off', LoadBrowserProcessSpecificV8Snapshot: 'off',
  GrantFileProtocolExtraPrivileges: 'on', WasmTrapHandlers: 'on',
};

/**
 * 배포용 묶음에서 바꾸는 것(ASSUMPTION PK-20 — 검토 결과, 총괄·사용자가 바꿀 수 있음). 나머지는 기본값 그대로.
 * 각 항목의 이유·바꾸지 않은 퓨즈의 이유는 REVIEW(아래)와 보고서 PK-20.md "퓨즈 검토 표".
 */
const RELEASE_V1 = { RunAsNode: 'off', EnableNodeOptionsEnvironmentVariable: 'off', EnableNodeCliInspectArguments: 'off' };

/** 퓨즈마다 검토 결과(배포 증거 RELEASE-MANIFEST.json에 그대로 들어감 — 왜 바꿨나/왜 안 바꿨나) */
const REVIEW = {
  RunAsNode: { release: 'off', why: 'ELECTRON_RUN_AS_NODE=1이면 이 exe가 그냥 Node 실행기가 됨(신뢰된 실행본을 남의 스크립트 실행기로 씀). 앱은 fork·자기 exe를 Node로 다시 켜는 일이 없음(desktop/*.cjs 검사: spawn은 uv·구독 CLI·where/which만).' },
  EnableNodeOptionsEnvironmentVariable: { release: 'off', why: 'NODE_OPTIONS·NODE_EXTRA_CA_CERTS로 시작 코드 주입·인증서 끼워 넣기를 막음. 앱 main은 직접 HTTPS를 하지 않음(UI는 connect-src none, AI는 따로 도는 구독 CLI가 자기 Node로).' },
  EnableNodeCliInspectArguments: { release: 'off', why: '--inspect·SIGUSR1로 main(Node 권한)에 디버거가 붙는 길을 막음. 대가: Playwright electron.launch가 못 붙음 → 배포본은 boot-probe(검사기 없이 켬)·fuse-behavior로 확인, 화면 시험은 같은 바이트의 시험용 묶음으로.' },
  EnableCookieEncryption: { release: 'off', why: '바꾸지 않음: 한 방향(켰다 끄면 쿠키 저장소가 깨짐, 공식 문서). 앱은 쿠키에 기대지 않으므로 이득이 작고 되돌리기 비쌈 → 켜려면 따로 결정.' },
  EnableEmbeddedAsarIntegrityValidation: { release: 'off', why: '바꾸지 않음: 앱이 app.asar가 아니라 resources/app 폴더로 묶임. 켜려면 asar 묶기 + 무결성 값 넣기가 먼저(묶기 방식 변경 — 후속).' },
  OnlyLoadAppFromAsar: { release: 'off', why: '바꾸지 않음: 켜면 resources/app 폴더를 못 찾아 앱이 안 뜸(asar로 묶은 뒤 위 무결성과 함께 검토).' },
  LoadBrowserProcessSpecificV8Snapshot: { release: 'off', why: '바꾸지 않음: 전용 V8 스냅숏 파일을 만들지 않음.' },
  GrantFileProtocolExtraPrivileges: { release: 'on', why: '바꾸지 않음: UI를 file://로 읽음(main.cjs loadFile, Vite 모듈 스크립트). 끄면 file:// 모듈 로드가 막힐 수 있음 — 끄려면 사용자 정의 프로토콜(app://)로 바꾸는 것이 먼저(main.cjs, 후속).' },
  WasmTrapHandlers: { release: 'on', why: '바꾸지 않음: 보안 경계가 아니라 WebAssembly 성능 설정(끄면 느려짐).' },
};

/** 퓨즈 줄 찾기. SENTINEL이 없거나 둘 이상이면 던짐(짐작해서 고치지 않음 — macOS universal처럼 둘인 경우는 이 앱 대상 아님) */
function locateWire(buf) {
  const at = buf.indexOf(SENTINEL);
  if (at < 0) throw Object.assign(new Error('퓨즈 SENTINEL이 없음(Electron 실행 파일이 아니거나 형식이 다름)'), { code: 'NO_SENTINEL' });
  if (buf.indexOf(SENTINEL, at + 1) >= 0) throw Object.assign(new Error('퓨즈 SENTINEL이 둘 이상(어느 것을 고칠지 정할 수 없음)'), { code: 'MULTIPLE_SENTINELS' });
  const p = at + SENTINEL.length;
  if (p + 2 > buf.length) throw Object.assign(new Error('퓨즈 줄이 파일 끝에서 잘림'), { code: 'TRUNCATED' });
  const version = buf[p], length = buf[p + 1];
  if (p + 2 + length > buf.length) throw Object.assign(new Error('퓨즈 줄이 파일 끝에서 잘림'), { code: 'TRUNCATED' });
  return { sentinelAt: at, version, length, wireStart: p + 2 };
}

/** 퓨즈 상태 읽기 — { version, length, sentinelAt, fuses: [{ name, index, offset, byte, state }], states: {name: state} } */
function readFuses(buf) {
  const w = locateWire(buf);
  if (w.version !== 1) throw Object.assign(new Error(`모르는 퓨즈 판 ${w.version}(이 도구는 V1만)`), { code: 'UNKNOWN_VERSION', wire: w });
  const fuses = [], states = {};
  for (let i = 0; i < w.length; i++) {
    const name = FUSE_V1[i] ?? `fuse${i}`, byte = buf[w.wireStart + i];
    const state = STATE[byte] ?? `0x${byte.toString(16)}`;
    fuses.push({ name, index: i, offset: w.wireStart + i, byte, state });
    states[name] = state;
  }
  return { version: w.version, length: w.length, sentinelAt: w.sentinelAt, fuses, states };
}

/** PE(Windows exe)인지, Authenticode 서명(보안 디렉터리)이 있는지. PE가 아니면 { pe:false } */
function peSignature(buf) {
  if (buf.length < 0x40 || buf.toString('ascii', 0, 2) !== 'MZ') return { pe: false };
  const pe = buf.readUInt32LE(0x3c);
  if (pe + 24 + 2 > buf.length || buf.toString('ascii', pe, pe + 4) !== 'PE\0\0') return { pe: false };
  const opt = pe + 24, magic = buf.readUInt16LE(opt);
  const dd = opt + (magic === 0x20b ? 112 : 96); // PE32+ : PE32
  if (dd + 8 * 5 > buf.length) return { pe: true, signed: null };
  const secSize = buf.readUInt32LE(dd + 4 * 8 + 4);
  return { pe: true, signed: secSize > 0, securityDirBytes: secSize, peChecksum: buf.readUInt32LE(opt + 64) };
}

/**
 * 퓨즈 바꾸기(사본 버퍼를 돌려줌, 원본 버퍼는 그대로). want = { 이름: 'on'|'off' }.
 * 엄격: 모르는 이름·줄에 없는 퓨즈·'removed'/'inherit' 상태·서명된 PE·판이 V1이 아님 → 던짐.
 * 돌려줌: { buf, changes: [{ name, offset, from, to }] } — 이미 원하는 상태면 changes에 넣지 않음(바이트도 안 바뀜).
 */
function flip(buf, want) {
  const sig = peSignature(buf);
  if (sig.pe && sig.signed) throw Object.assign(new Error('서명된 실행 파일 — 퓨즈는 서명 전에 바꿔야 함(공식 문서). 바꾸면 서명이 깨지므로 거절'), { code: 'SIGNED' });
  const cur = readFuses(buf);
  const out = Buffer.from(buf);
  const changes = [];
  for (const [name, to] of Object.entries(want)) {
    if (to !== 'on' && to !== 'off') throw Object.assign(new Error(`${name}: 'on'/'off'만 (받은 값 ${to})`), { code: 'BAD_STATE' });
    const f = cur.fuses.find((x) => x.name === name);
    if (!FUSE_V1.includes(name)) throw Object.assign(new Error(`모르는 퓨즈 ${name}`), { code: 'UNKNOWN_FUSE' });
    if (!f) throw Object.assign(new Error(`${name}: 이 실행 파일의 퓨즈 줄(길이 ${cur.length})에 없음`), { code: 'FUSE_ABSENT' });
    if (f.state !== 'on' && f.state !== 'off') throw Object.assign(new Error(`${name}: 상태가 ${f.state} — 바꿀 수 없음`), { code: 'NOT_FLIPPABLE' });
    if (f.state === to) continue;
    out[f.offset] = BYTE[to];
    changes.push({ name, offset: f.offset, from: f.state, to });
  }
  return { buf: out, changes };
}

/**
 * 바꾼 결과를 원본과 바이트 단위로 대조: 길이 같음 · 다른 바이트 위치 = changes의 위치와 정확히 같음 · 다시 읽은 상태 = 기대.
 * 돌려줌: { ok, problems: [...], diffOffsets: [...], states }
 */
function verifyFlip(before, after, { changes, expect }) {
  const problems = [];
  if (before.length !== after.length) problems.push(`길이가 다름 ${before.length} → ${after.length}`);
  const diffOffsets = [];
  const n = Math.min(before.length, after.length);
  // 빠르게: 큰 덩어리로 비교하고 다른 덩어리만 바이트 단위로
  const CH = 1 << 16;
  for (let s = 0; s < n && diffOffsets.length <= 64; s += CH) {
    const e = Math.min(n, s + CH);
    if (before.compare(after, s, e, s, e) === 0) continue;
    for (let i = s; i < e; i++) if (before[i] !== after[i]) { diffOffsets.push(i); if (diffOffsets.length > 64) break; }
  }
  const declared = changes.map((c) => c.offset).sort((a, b) => a - b);
  if (diffOffsets.length > 64) problems.push('다른 바이트가 64개를 넘음');
  if (JSON.stringify(diffOffsets) !== JSON.stringify(declared)) problems.push(`다른 바이트 위치 ${JSON.stringify(diffOffsets)} ≠ 바꾼다고 한 위치 ${JSON.stringify(declared)}`);
  let states = null;
  try { states = readFuses(after).states; } catch (e) { problems.push('바꾼 뒤 퓨즈를 못 읽음: ' + e.message); }
  if (states && expect) for (const [k, v] of Object.entries(expect)) if (states[k] !== v) problems.push(`${k}: 기대 ${v}, 실제 ${states[k]}`);
  return { ok: problems.length === 0, problems, diffOffsets, states };
}

/** 기본값 위에 배포용 변경을 얹은 기대 상태 */
function releaseExpectation(testStates = DEFAULT_V1) { return { ...testStates, ...RELEASE_V1 }; }

/** 두 상태 묶음이 같은가(이름마다) — 다른 것 목록 */
function stateDiff(actual, expected) {
  const out = [];
  for (const k of new Set([...Object.keys(expected), ...Object.keys(actual)])) if (actual[k] !== expected[k]) out.push({ fuse: k, expected: expected[k], actual: actual[k] });
  return out;
}

/** 상태 묶음 → 'test'(공식 기본값) | 'release'(기본값 + RELEASE_V1) | null(그 밖 — 무엇인지 모름) */
function classify(states) {
  if (stateDiff(states, DEFAULT_V1).length === 0) return 'test';
  if (stateDiff(states, releaseExpectation(DEFAULT_V1)).length === 0) return 'release';
  return null;
}

module.exports = { SENTINEL, FUSE_V1, DEFAULT_V1, RELEASE_V1, REVIEW, locateWire, readFuses, peSignature, flip, verifyFlip, releaseExpectation, stateDiff, classify };

// node tools/release/fuses.cjs read <exe>  → 한 줄 JSON { kind, states }(kind: test|release|unknown). 못 읽으면 끝 코드 1
if (require.main === module) {
  const [cmd, exe] = process.argv.slice(2);
  if (cmd !== 'read' || !exe) { console.error('usage: fuses.cjs read <exe>'); process.exit(2); }
  try {
    const r = readFuses(require('node:fs').readFileSync(exe));
    console.log(JSON.stringify({ kind: classify(r.states) ?? 'unknown', states: r.states }));
  } catch (e) { console.error(`퓨즈를 못 읽음(${e.code || 'ERROR'}): ${e.message}`); process.exit(1); }
}
