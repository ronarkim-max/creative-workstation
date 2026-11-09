'use strict';
// PK-20 / FUSE-01: 퓨즈가 **실제로 효과가 있는지** 실행해서 본다(바이트만 보고 끝내지 않음). Playwright 없이 돈다 — 배포용 묶음은 검사기를 못 붙이므로.
//   node tools/release/fuse-behavior.cjs <exe> --expect test|release [--out <json>] [--timeout 30000] [--arg <추가 인자>]… [--env K=V]…
// 시도(각각 새 프로필 폴더 · CW_BOOT_LOG로 앱이 어디까지 갔는지 기록):
//   runAsNode   ELECTRON_RUN_AS_NODE=1 <exe> <표시 스크립트>       → 켜짐이면 Node로 돌아 표시 파일을 씀 · 꺼짐이면 앱(main.cjs)이 대신 뜸(main-start 기록)
//   nodeOptions ELECTRON_RUN_AS_NODE=1 NODE_OPTIONS=--require <표시> <exe> <빈 스크립트> → 켜짐이면 표시 파일 · 꺼짐이면 앱이 대신 뜸
//   nodeOptionsApp(참고, 판정 안 함) NODE_OPTIONS=--require <표시> <exe> → packaged 앱은 Electron이 원래 무시하므로 시험용에서도 막힘(아래 주석)
//   inspect     <exe> --inspect=127.0.0.1:<빈 포트>                 → 켜짐이면 그 포트에 Node 검사기(/json/version)가 답함 · 꺼짐이면 연결 거절
//   remoteDebugging(참고, 판정 안 함) <exe> --remote-debugging-port=<빈 포트> → Chromium 스위치라 퓨즈와 무관 — 열려 있는지 기록만(요청 PK-20-release-guards)
//     --gate-remote-debugging: 그 요청(main.cjs 지킴)이 들어간 뒤 켬 — 그때는 시험용·배포용 모두 '막힘'이어야 통과
// 실제 Electron 45.2.1(linux-x64)에서 확인한 동작(2026-11-09, 보고서 PK-20.md): 시험용(기본)은 판정 세 가지 모두 통함, 퓨즈 바꾼 사본은 모두 막힘
// — 실제 앱(desktop/*.cjs + UI)을 묶은 Linux 사본과 최소 앱 둘 다.
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), net = require('node:net'), http = require('node:http');
const { spawn, spawnSync } = require('node:child_process');

const MARK_SCRIPT = "require('fs').writeFileSync(process.env.CW_FUSE_MARK, String(process.pid));\n";

function freePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.once('error', reject);
    s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => resolve(port)); });
  });
}

function httpJson(port, ms = 2000) {
  return new Promise((resolve) => {
    const req = http.get({ host: '127.0.0.1', port, path: '/json/version', timeout: ms }, (res) => {
      let body = ''; res.on('data', (d) => { body += d; });
      res.on('end', () => { let json = null; try { json = JSON.parse(body); } catch { /* 그대로 */ } resolve({ answered: true, status: res.statusCode, json, body: body.slice(0, 300) }); });
    });
    req.on('timeout', () => { req.destroy(); resolve({ answered: false, error: 'timeout' }); });
    req.on('error', (e) => resolve({ answered: false, error: e.code || String(e) }));
  });
}

/** 프로세스 나무째 끔(Electron은 GPU·렌더러 자식이 있음): Windows taskkill /T, 그 밖은 프로세스 그룹(detached로 켰음) */
function killTree(child) {
  try {
    if (process.platform === 'win32') spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F']);
    else { try { process.kill(-child.pid, 'SIGKILL'); } catch { child.kill('SIGKILL'); } }
  } catch { /* 이미 끝남 */ }
}

const readLog = (f) => { try { return fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return { phase: 'unparsable' }; } }); } catch { return []; } };

/** 한 번 켜기. stopWhen({entries, marked, exited})가 참이거나 timeout이면 끝냄. 끝날 때 살아 있으면 프로세스 나무째 끔 */
function launch(exe, { args = [], env = {}, timeout = 30000, stopWhen, during } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cw-fuse-'));
  const log = path.join(dir, 'boot.jsonl'), mark = path.join(dir, 'mark.txt');
  fs.writeFileSync(log, '');
  const base = { ...process.env };
  for (const k of ['ELECTRON_RUN_AS_NODE', 'NODE_OPTIONS', 'NODE_EXTRA_CA_CERTS']) delete base[k]; // 시험 밖 값이 섞이지 않게
  const fullEnv = { ...base, CW_BOOT_LOG: log, CW_FUSE_MARK: mark, ...env };
  const fullArgs = args.map((a) => a.replaceAll('<dir>', dir));
  return new Promise((resolve) => {
    let child, stderr = '', stdout = '', exited = null, done = false, extra = null;
    const t0 = Date.now();
    try { child = spawn(exe, fullArgs, { env: fullEnv, windowsHide: true, detached: process.platform !== 'win32' }); }
    catch (e) { resolve({ spawnError: e.code || String(e), entries: [], marked: false, exited: null, ms: 0, args: fullArgs }); return; }
    child.stdout?.on('data', (d) => { stdout += d; });
    child.stderr?.on('data', (d) => { stderr += d; });
    child.on('error', (e) => { exited = { code: null, error: e.code || String(e) }; });
    child.on('exit', (code, sig) => { exited = { code, sig }; });
    const poll = setInterval(async () => {
      if (done) return;
      const state = { entries: readLog(log), marked: fs.existsSync(mark), exited };
      const timedOut = Date.now() - t0 > timeout;
      if (!timedOut && !stopWhen(state)) return;
      done = true; clearInterval(poll);
      if (during && !timedOut) extra = await during(state);
      const result = { ...state, entries: readLog(log), marked: fs.existsSync(mark), markText: fs.existsSync(mark) ? fs.readFileSync(mark, 'utf8') : null,
        timedOut, ms: Date.now() - t0, args: fullArgs, stderr: stderr.slice(0, 2000), stdout: stdout.slice(0, 1000), extra };
      // 남은 자식(손자)이 관을 쥐고 있어도 이 프로세스가 끝날 수 있게 관을 닫는다
      const close = () => { child.stdout?.destroy(); child.stderr?.destroy(); };
      if (exited || !child.pid) { if (child.pid) { try { process.platform === 'win32' ? killTree(child) : process.kill(-child.pid, 'SIGKILL'); } catch { /* 없음 */ } } close(); resolve(result); return; }
      const cap = setTimeout(() => { close(); resolve(result); }, 5000);
      child.once('exit', () => { clearTimeout(cap); close(); resolve(result); });
      killTree(child);
    }, 100);
  });
}

const phases = (r) => r.entries.map((e) => e.phase);
const appUp = (s) => s.entries.some((e) => e.phase === 'did-finish-load' || e.phase === 'did-fail-load' || e.phase === 'uncaughtException');

/** 시도 하나씩 — 돌려줌 { probe, fuse, active:boolean|null, evidence } (active=null이면 판단 못 함) */
async function probeRunAsNode(exe, o) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cw-fuse-script-'));
  const script = path.join(dir, 'cw-fuse-mark.cjs'); fs.writeFileSync(script, MARK_SCRIPT);
  // Node로 돌면 script를 실행(뒤 인자는 스크립트 인자) · 앱으로 뜨면 script는 무시되는 위치 인자, --user-data-dir은 Chromium이 받음(사용자 프로필을 건드리지 않음)
  const r = await launch(exe, { args: [script, '--user-data-dir=<dir>/ud', ...o.args], env: { ELECTRON_RUN_AS_NODE: '1', ...o.env }, timeout: o.timeout,
    stopWhen: (s) => s.marked || s.exited || appUp(s) });
  const startedApp = phases(r).includes('main-start');
  const active = r.marked ? true : startedApp ? false : null;
  return { probe: 'runAsNode', fuse: 'RunAsNode', active, evidence: { marked: r.marked, startedAppInstead: startedApp, phases: phases(r), exited: r.exited, timedOut: r.timedOut, ms: r.ms, stderr: r.stderr.slice(0, 400) } };
}

/**
 * NODE_OPTIONS — 두 가지로 본다(실제 묶음에서 찾은 것, 2026-11-09):
 *  ① 판정(gate): ELECTRON_RUN_AS_NODE=1 + NODE_OPTIONS=--require <표시> + 빈 스크립트 — "Node로 켜고 시작 코드 주입"이라는 실제 공격 길.
 *     시험용(퓨즈 켜짐)이면 표시가 생김 · 배포용이면 앱이 대신 떠 표시 없음.
 *  ② 참고(gate 아님): 앱으로 켜면서 NODE_OPTIONS=--require — Electron은 **packaged 앱에서 NODE_OPTIONS를 원래 대부분 무시**한다
 *     (공식 environment-variables 문서: --max-http-header-size·--http-parser만 허용). 그래서 시험용 묶음에서도 막힘이 정상이라 퓨즈를 가르지 못함.
 *     이 퓨즈의 나머지 효과(허용된 두 옵션·NODE_EXTRA_CA_CERTS 무시)는 밖에서 볼 수 없어 바이트 대조(bundle.cjs verify)로만 확인.
 */
async function probeNodeOptions(exe, o) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cw-fuse-script-'));
  const script = path.join(dir, 'cw-fuse-mark.cjs'); fs.writeFileSync(script, MARK_SCRIPT);
  const empty = path.join(dir, 'cw-fuse-empty.cjs'); fs.writeFileSync(empty, '// 아무것도 안 함 — 표시는 NODE_OPTIONS --require만 씀\n');
  const nodeOptions = `--require "${script.replaceAll('\\', '/')}"`; // NODE_OPTIONS 따옴표 안 \는 이스케이프로 읽힘 → Windows 경로는 /로
  const r = await launch(exe, { args: [empty, '--user-data-dir=<dir>/ud', ...o.args], env: { ELECTRON_RUN_AS_NODE: '1', NODE_OPTIONS: nodeOptions, ...o.env }, timeout: o.timeout,
    stopWhen: (s) => s.marked || s.exited || appUp(s) });
  const startedApp = phases(r).includes('main-start');
  const active = r.marked ? true : startedApp ? false : null;
  return { probe: 'nodeOptions', fuse: 'EnableNodeOptionsEnvironmentVariable', active,
    evidence: { via: 'ELECTRON_RUN_AS_NODE=1 + NODE_OPTIONS=--require', marked: r.marked, startedAppInstead: startedApp, phases: phases(r), exited: r.exited, timedOut: r.timedOut, ms: r.ms } };
}

async function probeNodeOptionsApp(exe, o) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cw-fuse-script-'));
  const script = path.join(dir, 'cw-fuse-mark.cjs'); fs.writeFileSync(script, MARK_SCRIPT);
  const r = await launch(exe, { args: ['--user-data-dir=<dir>/ud', ...o.args], env: { NODE_OPTIONS: `--require "${script.replaceAll('\\', '/')}"`, ...o.env }, timeout: o.timeout,
    stopWhen: (s) => appUp(s) || s.exited });
  const up = phases(r).includes('did-finish-load');
  return { probe: 'nodeOptionsApp', fuse: 'EnableNodeOptionsEnvironmentVariable', gate: false, active: r.marked ? true : up ? false : null,
    note: 'packaged 앱은 Electron이 NODE_OPTIONS를 원래 대부분 무시(공식 문서) — 시험용에서도 막힘이 정상, 판정에 넣지 않음',
    evidence: { marked: r.marked, appLoaded: up, phases: phases(r), exited: r.exited, timedOut: r.timedOut, ms: r.ms } };
}

async function probeInspect(exe, o) {
  const port = await freePort();
  const r = await launch(exe, { args: [`--inspect=127.0.0.1:${port}`, '--user-data-dir=<dir>/ud', ...o.args], env: o.env, timeout: o.timeout,
    stopWhen: (s) => appUp(s) || s.exited, during: () => httpJson(port) });
  const up = phases(r).includes('did-finish-load');
  const ans = r.extra;
  const active = ans && ans.answered ? true : up && ans && !ans.answered ? false : null;
  return { probe: 'inspect', fuse: 'EnableNodeCliInspectArguments', active, evidence: { port, answer: ans, appLoaded: up, phases: phases(r), exited: r.exited, timedOut: r.timedOut, ms: r.ms } };
}

async function probeRemoteDebugging(exe, o) {
  const port = await freePort();
  const r = await launch(exe, { args: [`--remote-debugging-port=${port}`, '--user-data-dir=<dir>/ud', ...o.args], env: o.env, timeout: o.timeout,
    stopWhen: (s) => appUp(s) || s.exited, during: () => httpJson(port) });
  const ans = r.extra;
  const up = phases(r).includes('main-start');
  // 답이 없고(연결 거절) 앱이 main까지 왔으면 '막힘'. main.cjs 지킴(요청)이 들어가면 앱이 스스로 끝나므로 exited도 막힘으로 본다
  const active = ans && ans.answered ? true : (up || r.exited) && ans && !ans.answered ? false : null;
  return { probe: 'remoteDebugging', fuse: null, gate: Boolean(o.gateRemote), active, expectActive: o.gateRemote ? false : undefined,
    note: o.gateRemote ? '--gate-remote-debugging: main.cjs 지킴(requests/PK-20-release-guards.md) 뒤 — --inspect 없이 온 remote-debugging은 시험용·배포용 모두 막혀야 함'
      : 'Chromium 스위치(퓨즈 없음) — 판정에 넣지 않고 기록만. 막으려면 main.cjs 변경 필요(requests/PK-20-release-guards.md)',
    evidence: { port, answer: ans && { answered: ans.answered, error: ans.error, browser: ans.json && ans.json.Browser }, phases: phases(r), ms: r.ms } };
}

/** 모든 시도 + 판정. expect='test'면 세 퓨즈 모두 active=true, 'release'면 모두 active=false여야 통과(null은 실패 — 짐작하지 않음) */
async function runAll(exe, { expect, timeout = 30000, args = [], env = {}, gateRemote = false } = {}) {
  if (expect !== 'test' && expect !== 'release') throw new Error("expect는 'test' 또는 'release'");
  const o = { timeout, args, env, gateRemote };
  const probes = [];
  for (const p of [probeRunAsNode, probeNodeOptions, probeNodeOptionsApp, probeInspect, probeRemoteDebugging]) probes.push(await p(exe, o)); // 차례로(포트·프로필 겹치지 않게)
  const want = expect === 'test';
  for (const p of probes) if (p.gate !== false) p.pass = p.active === (p.expectActive ?? want);
  const gated = probes.filter((p) => p.gate !== false);
  return { exe, expect, ok: gated.every((p) => p.pass), probes, at: new Date().toISOString(), platform: `${process.platform}-${process.arch}` };
}

module.exports = { runAll, launch, probeRunAsNode, probeNodeOptions, probeNodeOptionsApp, probeInspect, probeRemoteDebugging, freePort, httpJson };

if (require.main === module) {
  const a = process.argv.slice(2);
  const opt = (k) => { const i = a.indexOf(k); return i >= 0 ? a[i + 1] : undefined; };
  const many = (k) => a.flatMap((x, i) => (x === k ? [a[i + 1]] : []));
  const valued = ['--expect', '--out', '--timeout', '--arg', '--env'];
  const exe = a.find((x, i) => !x.startsWith('--') && !valued.includes(a[i - 1]));
  const expect = opt('--expect');
  if (!exe || !expect) { console.error('usage: fuse-behavior.cjs <exe> --expect test|release [--out json] [--timeout ms] [--arg x]… [--env K=V]…'); process.exit(2); }
  const env = Object.fromEntries(many('--env').map((kv) => [kv.slice(0, kv.indexOf('=')), kv.slice(kv.indexOf('=') + 1)]));
  runAll(exe, { expect, timeout: Number(opt('--timeout') || 30000), args: many('--arg'), env, gateRemote: a.includes('--gate-remote-debugging') }).then((r) => {
    const out = opt('--out'); if (out) { fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, JSON.stringify(r, null, 1)); }
    for (const p of r.probes) console.log(`${p.gate === false ? '(참고)' : p.pass ? 'PASS' : 'FAIL'} ${p.probe}: ${p.active === null ? '판단 못 함' : p.active ? '켜짐(통함)' : '꺼짐(막힘)'}${p.gate === false ? '' : ` — 기대 ${(p.expectActive ?? expect === 'test') ? '켜짐' : '꺼짐'}`}`);
    console.log(r.ok ? `fuse-behavior ${expect}: 통과` : `fuse-behavior ${expect}: 실패`);
    process.exit(r.ok ? 0 : 1);
  });
}
