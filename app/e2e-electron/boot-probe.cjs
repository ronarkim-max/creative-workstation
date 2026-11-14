'use strict';
// PK-01: Playwright/Node 검사기 없이 포장된 exe를 직접 띄워 부팅 단계 기록(CW_BOOT_LOG)을 읽는다.
//   node e2e-electron/boot-probe.cjs <exe> [--timeout 45000] [--log <파일>] [--profile <폴더>] [--kill-at <단계>]
// 판정(어디서 멈췄는지): 'main'에 못 들어옴 / 'app-ready'까지 못 감 / 화면 못 읽음 / 정상. Windows CI의 electron.launch 60초 멈춤을 가르는 증거.
// 켜기 전 기록(스펙 §16.3 "launch 이전의 파일 존재/hash/version, 실행 명령"): exe 크기·SHA-256·Electron 퓨즈(nodeCliInspect 등)·실행 명령.
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), crypto = require('node:crypto');
const { spawn, spawnSync } = require('node:child_process');

// main-start: main.cjs 맨 앞(모든 require 전) · main-loaded: 모든 require 뒤(독립 검토 #9, 총괄 main.cjs)
const ORDER = ['main-start', 'main-loaded', 'single-instance-lock', 'app-ready', 'session-hardened', 'window-created', 'ready-to-show', 'did-finish-load'];

// Electron 퓨즈(@electron/fuses src/constants.ts·config.ts와 같은 형식): 실행 파일 안 SENTINEL 바로 뒤 [판 1바이트][길이 1바이트][퓨즈 바이트…]
// 바이트 '0'=꺼짐 '1'=켜짐 'r'=없앰 0x90=상속. 순서는 FuseV1Options.
const FUSE_SENTINEL = Buffer.from('dL7pKGdnNz796PbbjQWNKmHXBZaB9tsX', 'ascii');
const FUSE_V1 = ['RunAsNode', 'EnableCookieEncryption', 'EnableNodeOptionsEnvironmentVariable', 'EnableNodeCliInspectArguments',
  'EnableEmbeddedAsarIntegrityValidation', 'OnlyLoadAppFromAsar', 'LoadBrowserProcessSpecificV8Snapshot', 'GrantFileProtocolExtraPrivileges', 'WasmTrapHandlers'];
const FUSE_STATE = { 0x30: 'off', 0x31: 'on', 0x72: 'removed', 0x90: 'inherit' };

/** 실행 파일 바이트에서 퓨즈 읽기. 못 찾거나 둘 이상이면 found:false(짐작하지 않음) */
function parseFuses(buf) {
  const at = buf.indexOf(FUSE_SENTINEL);
  if (at < 0) return { found: false, why: 'no-sentinel' };
  if (buf.indexOf(FUSE_SENTINEL, at + 1) >= 0) return { found: false, why: 'multiple-sentinels' };
  const p = at + FUSE_SENTINEL.length;
  const version = buf[p], length = buf[p + 1];
  if (version !== 1) return { found: true, version, length, states: {}, why: 'unknown-wire-version' };
  const states = {};
  for (let i = 0; i < length && p + 2 + i < buf.length; i++) {
    const b = buf[p + 2 + i];
    states[FUSE_V1[i] ?? `fuse${i}`] = FUSE_STATE[b] ?? `0x${b.toString(16)}`;
  }
  return { found: true, version, length, states };
}

/** 켜기 전: 파일 존재·크기·지문·퓨즈. 파일이 없으면 exists:false만 */
function preflight(exe) {
  let st;
  try { st = fs.statSync(exe); } catch (e) { return { exe, exists: false, error: e.code || String(e) }; }
  const buf = fs.readFileSync(exe);
  return { exe, exists: true, bytes: st.size, mtime: st.mtime.toISOString(), sha256: crypto.createHash('sha256').update(buf).digest('hex'), fuses: parseFuses(buf) };
}

function parseLog(text) {
  return text.split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return { phase: 'unparsable', raw: l }; } });
}

/** 기록 + 종료 정보 → 어디까지 갔고 무엇이 문제인지 */
function diagnose(entries, { exited = null, timedOut = false, stderr = '', spawnError = null, killedAt = null } = {}) {
  const phases = entries.map((e) => e.phase);
  const reached = ORDER.filter((p) => phases.includes(p));
  const last = reached.at(-1) ?? null;
  const crash = entries.find((e) => e.phase === 'uncaughtException' || e.phase === 'unhandledRejection');
  const failLoad = entries.find((e) => e.phase === 'did-fail-load');
  let verdict, detail = '';
  if (spawnError) {
    // 실행 자체가 거절됨(권한·파일 없음) — 앱 코드 결함과 섞지 않는다
    verdict = spawnError === 'EACCES' || spawnError === 'EPERM' ? 'ACCESS_DENIED' : spawnError === 'ENOENT' ? 'EXE_MISSING' : 'SPAWN_FAILED';
    detail = spawnError;
  } else if (killedAt) { verdict = 'KILLED_AT_' + killedAt; }
  else if (crash) { verdict = 'MAIN_EXCEPTION'; detail = crash.message.split('\n')[0]; }
  else if (failLoad) { verdict = 'LOAD_FAILED'; detail = `${failLoad.description} (${failLoad.code}) ${failLoad.url}`; }
  else if (phases.includes('did-finish-load')) verdict = 'OK';
  else if (phases.includes('main-start') && !phases.includes('main-loaded')) {
    // main에 들어왔지만 require들을 못 끝냄 = 모듈 로딩 중 죽음(stderr에 Cannot find module이 없어도 — Windows는 대화상자로만 보여 줌)
    verdict = 'MODULE_LOAD_FAILED';
    detail = (stderr.match(/Cannot find module[^\n]*/) ?? [timedOut ? 'stuck (likely error dialog)' : 'exited'])[0];
  } else if (!phases.includes('main-loaded')) {
    verdict = /Cannot find module/.test(stderr) ? 'MODULE_MISSING' : exited !== null ? 'EXITED_BEFORE_MAIN' : 'MAIN_NEVER_LOADED';
    detail = (stderr.match(/Cannot find module[^\n]*/) ?? [''])[0];
  } else if (!phases.includes('app-ready')) verdict = timedOut ? 'STUCK_BEFORE_READY' : 'EXITED_BEFORE_READY';
  else verdict = timedOut ? 'STUCK_AFTER_' + last : 'EXITED_AFTER_' + last;
  return { verdict, last, reached, detail, exited, timedOut };
}

function killTree(child) {
  try {
    if (process.platform === 'win32') spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F']);
    else child.kill('SIGKILL');
  } catch { /* 이미 끝남 */ }
}

/**
 * exe를 한 번 켠다. profile을 주면 그 사용자 폴더를 다시 씀(따뜻한 켜기·중도 종료 뒤 다시 켜기), 없으면 새 폴더(차가운 켜기).
 * killAt: 그 단계가 기록되는 순간 강제로 끔(중도 종료 주입).
 */
function run(exe, { timeout = 45000, log, profile, killAt } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cw-probe-'));
  const logFile = log || path.join(dir, 'boot.jsonl');
  fs.writeFileSync(logFile, '');
  const args = [`--user-data-dir=${profile || path.join(dir, 'ud')}`];
  return new Promise((resolve) => {
    let stderr = '', stdout = '', exited = null, done = false, spawnError = null;
    let child;
    try {
      child = spawn(exe, args, { env: { ...process.env, CW_BOOT_LOG: logFile }, windowsHide: true });
    } catch (e) {
      // Windows CI에서 찾음: 실행 거부 ACE면 spawn이 'error' 이벤트가 아니라 그 자리에서 EPERM을 던진다
      const code = e.code || 'UNKNOWN';
      resolve({ ...diagnose([], { spawnError: code, exited: { code: null, sig: 'spawn-error' } }), entries: [], stderr: String(e), stdout: '', ms: 0, command: [exe, ...args] });
      return;
    }
    child.stderr?.on('data', (d) => { stderr += d; });
    child.stdout?.on('data', (d) => { stdout += d; });
    child.on('exit', (code, sig) => { exited = { code, sig }; finish(false); });
    child.on('error', (e) => { stderr += String(e); spawnError = e.code || 'UNKNOWN'; exited = { code: null, sig: 'spawn-error' }; finish(false); });
    const t0 = Date.now();
    const poll = setInterval(() => {
      const ents = parseLog(fs.readFileSync(logFile, 'utf8'));
      if (killAt && ents.some((e) => e.phase === killAt)) finish(false, killAt);
      else if (ents.some((e) => ['did-finish-load', 'did-fail-load', 'uncaughtException'].includes(e.phase))) finish(false);
      else if (Date.now() - t0 > timeout) finish(true);
    }, 100);
    function finish(timedOut, killedAt = null) {
      if (done) return; done = true; clearInterval(poll);
      const entries = parseLog(fs.readFileSync(logFile, 'utf8'));
      const result = { ...diagnose(entries, { exited, timedOut, stderr, spawnError, killedAt }), entries, stderr: stderr.slice(0, 4000), stdout: stdout.slice(0, 2000), ms: Date.now() - t0, command: [exe, ...args] };
      if (exited || !child.pid) { resolve(result); return; }
      // 끈 뒤 실제로 끝날 때까지(최대 5초) 기다린다 — 바로 다음 켜기가 같은 프로필 잠금을 남은 프로세스와 다투지 않게
      const cap = setTimeout(() => resolve(result), 5000);
      child.once('exit', () => { clearTimeout(cap); resolve(result); });
      killTree(child);
    }
  });
}

module.exports = { parseLog, diagnose, run, preflight, parseFuses, ORDER, FUSE_V1 };

if (require.main === module) {
  const args = process.argv.slice(2);
  const valued = ['--timeout', '--log', '--profile', '--kill-at'];
  const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
  const exe = args.find((a, i) => !a.startsWith('--') && !valued.includes(args[i - 1]));
  if (!exe) { console.error('usage: boot-probe.cjs <exe> [--timeout ms] [--log file] [--profile dir] [--kill-at phase]'); process.exit(2); }
  const pre = preflight(exe);
  console.log('preflight ' + JSON.stringify(pre));
  if (pre.fuses?.found && pre.fuses.states.EnableNodeCliInspectArguments !== 'on') {
    // Playwright electron.launch는 --inspect로 붙는다(공식 문서: launch가 멈추면 이 퓨즈 확인) — 꺼져 있으면 다음 단계가 멈출 것을 미리 알림
    console.log('::warning::EnableNodeCliInspectArguments 퓨즈가 ' + pre.fuses.states.EnableNodeCliInspectArguments + ' — Playwright electron.launch가 붙지 못한다');
  }
  run(exe, { timeout: Number(opt('--timeout', 45000)), log: opt('--log'), profile: opt('--profile'), killAt: opt('--kill-at') }).then((r) => {
    console.log(JSON.stringify({ verdict: r.verdict, last: r.last, detail: r.detail, exited: r.exited, timedOut: r.timedOut, ms: r.ms, command: r.command }, null, 1));
    for (const e of r.entries) console.log('  ' + JSON.stringify(e));
    if (r.stderr) console.log('--- stderr ---\n' + r.stderr);
    process.exit(r.verdict === 'OK' ? 0 : 1);
  });
}
