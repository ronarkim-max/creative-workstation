'use strict';
// PK-01: Playwright/Node 검사기 없이 포장된 exe를 직접 띄워 부팅 단계 기록(CW_BOOT_LOG)을 읽는다.
//   node e2e-electron/boot-probe.cjs <exe> [--timeout 45000] [--log <파일>]
// 판정(어디서 멈췄는지): 'main'에 못 들어옴 / 'app-ready'까지 못 감 / 화면 못 읽음 / 정상. Windows CI의 electron.launch 60초 멈춤을 가르는 증거.
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { spawn, spawnSync } = require('node:child_process');

const ORDER = ['main-loaded', 'single-instance-lock', 'app-ready', 'session-hardened', 'window-created', 'ready-to-show', 'did-finish-load'];

function parseLog(text) {
  return text.split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return { phase: 'unparsable', raw: l }; } });
}

/** 기록 + 종료 정보 → 어디까지 갔고 무엇이 문제인지 */
function diagnose(entries, { exited = null, timedOut = false, stderr = '' } = {}) {
  const phases = entries.map((e) => e.phase);
  const reached = ORDER.filter((p) => phases.includes(p));
  const last = reached.at(-1) ?? null;
  const crash = entries.find((e) => e.phase === 'uncaughtException' || e.phase === 'unhandledRejection');
  const failLoad = entries.find((e) => e.phase === 'did-fail-load');
  let verdict, detail = '';
  if (crash) { verdict = 'MAIN_EXCEPTION'; detail = crash.message.split('\n')[0]; }
  else if (failLoad) { verdict = 'LOAD_FAILED'; detail = `${failLoad.description} (${failLoad.code}) ${failLoad.url}`; }
  else if (phases.includes('did-finish-load')) verdict = 'OK';
  else if (!phases.includes('main-loaded')) {
    verdict = /Cannot find module/.test(stderr) ? 'MODULE_MISSING' : exited !== null ? 'EXITED_BEFORE_MAIN' : 'MAIN_NEVER_LOADED';
    detail = (stderr.match(/Cannot find module[^\n]*/) ?? [''])[0];
  } else if (!phases.includes('app-ready')) verdict = 'STUCK_BEFORE_READY';
  else verdict = timedOut ? 'STUCK_AFTER_' + last : 'EXITED_AFTER_' + last;
  return { verdict, last, reached, detail, exited, timedOut };
}

function killTree(child) {
  try {
    if (process.platform === 'win32') spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F']);
    else child.kill('SIGKILL');
  } catch { /* 이미 끝남 */ }
}

function run(exe, { timeout = 45000, log } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cw-probe-'));
  const logFile = log || path.join(dir, 'boot.jsonl');
  fs.writeFileSync(logFile, '');
  return new Promise((resolve) => {
    let stderr = '', stdout = '', exited = null, done = false;
    const child = spawn(exe, [`--user-data-dir=${path.join(dir, 'ud')}`], { env: { ...process.env, CW_BOOT_LOG: logFile }, windowsHide: true });
    child.stderr.on('data', (d) => { stderr += d; });
    child.stdout.on('data', (d) => { stdout += d; });
    child.on('exit', (code, sig) => { exited = { code, sig }; finish(false); });
    child.on('error', (e) => { stderr += String(e); exited = { code: null, sig: 'spawn-error' }; finish(false); });
    const t0 = Date.now();
    const poll = setInterval(() => {
      const ents = parseLog(fs.readFileSync(logFile, 'utf8'));
      if (ents.some((e) => ['did-finish-load', 'did-fail-load', 'uncaughtException'].includes(e.phase))) finish(false);
      else if (Date.now() - t0 > timeout) finish(true);
    }, 250);
    function finish(timedOut) {
      if (done) return; done = true; clearInterval(poll);
      const entries = parseLog(fs.readFileSync(logFile, 'utf8'));
      const result = { ...diagnose(entries, { exited, timedOut, stderr }), entries, stderr: stderr.slice(0, 4000), stdout: stdout.slice(0, 2000), ms: Date.now() - t0 };
      killTree(child);
      resolve(result);
    }
  });
}

module.exports = { parseLog, diagnose, run, ORDER };

if (require.main === module) {
  const args = process.argv.slice(2);
  const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
  const exe = args.find((a) => !a.startsWith('--') && a !== opt('--timeout') && a !== opt('--log'));
  if (!exe) { console.error('usage: boot-probe.cjs <exe> [--timeout ms] [--log file]'); process.exit(2); }
  run(exe, { timeout: Number(opt('--timeout', 45000)), log: opt('--log') }).then((r) => {
    console.log(JSON.stringify({ verdict: r.verdict, last: r.last, detail: r.detail, exited: r.exited, timedOut: r.timedOut, ms: r.ms }, null, 1));
    for (const e of r.entries) console.log('  ' + JSON.stringify(e));
    if (r.stderr) console.log('--- stderr ---\n' + r.stderr);
    process.exit(r.verdict === 'OK' ? 0 : 1);
  });
}
