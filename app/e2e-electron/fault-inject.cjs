'use strict';
// PK-01 실패 주입(스펙 PK-01 "preload 없애기, 잘못된 UI root, 포트 점유, 1번 cold launch 중도 종료, path 공백"):
// 포장된 실행본을 **공백이 든 경로**로 한 번 복사해 그 사본만 바꿔 가며 boot-probe로 켠다. 원래 묶음(ZIP으로 나갈 것)은 건드리지 않는다.
//   node e2e-electron/fault-inject.cjs <묶음 폴더> [--out <결과 json>]
// 각 경우마다 "멈추지 않고 자기 이름의 판정으로 끝나는가"를 본다(무한 대기·OK로 숨겨지면 실패).
// 여기서 못 하는 것(이유는 보고서): preload 없애기(main이 preload-error를 기록하지 않아 boot-probe에선 OK로 보임 — requests/PK-01-boot-phases.md),
// 포트 점유(앱은 켤 때 포트를 열지 않음 — 화면 받기를 누를 때만 connections.cjs가 연다).
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { spawnSync } = require('node:child_process');
const { run } = require('./boot-probe.cjs');

const EXE = 'Creative Workstation.exe';

/** 경우 목록. expect(r) → true면 통과. 순서 중요(따뜻한 켜기는 차가운 켜기의 프로필을 다시 씀) */
function scenarios(root, profiles, { hangMs = 15000 } = {}) {
  const app = path.join(root, 'resources', 'app');
  const away = (rel) => { const f = path.join(app, rel); fs.renameSync(f, f + '.away'); return () => fs.renameSync(f + '.away', f); };
  const noHang = (r) => !r.timedOut;
  return [
    { name: 'path-with-space-cold', why: '공백 든 경로 · 새 프로필(차가운 켜기)', opts: { profile: profiles.a }, expect: (r) => r.verdict === 'OK' },
    { name: 'warm-same-profile', why: '같은 프로필로 다시 켜기(따뜻한 켜기)', opts: { profile: profiles.a }, expect: (r) => r.verdict === 'OK' },
    { name: 'interrupted-cold', why: '차가운 켜기를 창이 만들어진 순간 강제 종료', opts: { profile: profiles.b, killAt: 'window-created' }, expect: (r) => r.verdict === 'KILLED_AT_window-created' },
    { name: 'after-interrupt', why: '강제 종료된 그 프로필로 다시 켜기(잠금·프로필이 망가지지 않음)', opts: { profile: profiles.b }, expect: (r) => r.verdict === 'OK' },
    { name: 'missing-ui-root', why: 'ui/index.html 없음(잘못된 UI 뿌리)', setup: () => away(path.join('ui', 'index.html')), opts: {}, expect: (r) => r.verdict === 'LOAD_FAILED' && noHang(r) },
    {
      // 이번 사고(mcp-hub.cjs 빠짐)의 재현. main.cjs가 맨 앞에 'main-start'를 기록하면(독립 검토 #9) 이름 있는 판정으로 곧바로 끝나야 한다:
      // MAIN_EXCEPTION(모듈 이름) 또는 MODULE_LOAD_FAILED. 그 전 main.cjs(boot-log가 connections 뒤)는 Windows 오류 대화상자에서 멈춰
      // MAIN_NEVER_LOADED(시간 초과)만 가능 — 묶음 안 main.cjs를 읽어 어느 쪽인지 정한다(기대를 느슨하게 두지 않음).
      name: 'missing-module', why: 'resources/app/mcp-hub.cjs 없음(이번 사고 재현)', setup: () => away('mcp-hub.cjs'), opts: { timeout: hangMs },
      expect: (r) => {
        let early = false;
        try { early = /phase\(\s*['"]main-start['"]/.test(fs.readFileSync(path.join(app, 'main.cjs'), 'utf8')); } catch { /* main.cjs 없음 = 옛 형식으로 봄 */ }
        if (early) return (r.verdict === 'MAIN_EXCEPTION' && /mcp-hub/.test(r.detail)) || r.verdict === 'MODULE_LOAD_FAILED';
        return r.verdict === 'MAIN_NEVER_LOADED' || r.verdict === 'MODULE_MISSING';
      },
    },
    {
      name: 'exe-access-denied', why: '실행 권한 거부(icacls로 실행 거부 ACE)', win32Only: true,
      setup: () => {
        const exe = path.join(root, EXE);
        const deny = spawnSync('icacls', [exe, '/deny', '*S-1-1-0:(X)'], { encoding: 'utf8' }); // Everyone
        if (deny.status !== 0) throw new Error('icacls deny 실패: ' + deny.stdout + deny.stderr);
        return () => spawnSync('icacls', [exe, '/remove:d', '*S-1-1-0'], { encoding: 'utf8' });
      },
      opts: { timeout: hangMs }, expect: (r) => r.verdict === 'ACCESS_DENIED',
    },
  ];
}

/** 묶음 폴더를 공백 경로로 복사해 모든 경우를 돌린다. 원본 묶음은 바꾸지 않음 */
async function runAll(src, { hangMs, timeout = 45000, log = () => {} } = {}) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'cw fault '));
  const root = path.join(base, 'Creative Workstation copy');
  fs.cpSync(src, root, { recursive: true });
  const profiles = { a: path.join(base, 'profile a'), b: path.join(base, 'profile b') };
  const exe = path.join(root, EXE);
  const results = [];
  for (const s of scenarios(root, profiles, { hangMs })) {
    if (s.win32Only && process.platform !== 'win32') { results.push({ name: s.name, why: s.why, skipped: 'win32 only' }); continue; }
    let restore = null, r;
    try {
      restore = s.setup ? s.setup() : null;
      r = await run(exe, { timeout, ...s.opts });
    } catch (e) {
      r = { verdict: 'INJECTION_ERROR', detail: String(e && e.message || e), timedOut: false, ms: 0, entries: [] };
    } finally {
      try { restore?.(); } catch (e) { log('되돌리기 실패 ' + s.name + ' ' + e); }
    }
    const pass = s.expect(r);
    results.push({ name: s.name, why: s.why, pass, verdict: r.verdict, detail: r.detail, timedOut: r.timedOut, ms: r.ms, phases: (r.entries || []).map((e) => e.phase) });
    log(`${pass ? 'PASS' : 'FAIL'} ${s.name} → ${r.verdict}${r.detail ? ' (' + r.detail + ')' : ''} ${r.ms}ms`);
  }
  return results;
}

async function main() {
  const args = process.argv.slice(2);
  const src = args.find((a, i) => !a.startsWith('--') && args[i - 1] !== '--out');
  const outIdx = args.indexOf('--out');
  const out = outIdx >= 0 ? args[outIdx + 1] : null;
  if (!src || !fs.existsSync(path.join(src, EXE))) { console.error('usage: fault-inject.cjs <묶음 폴더(Creative Workstation.exe가 있는)> [--out file]'); process.exit(2); }
  const results = await runAll(src, { log: (m) => console.log(m) });
  if (out) fs.writeFileSync(out, JSON.stringify(results, null, 1));
  const failed = results.filter((r) => r.pass === false);
  if (failed.length) { console.log('::error::실패 주입 기대와 다름: ' + failed.map((f) => f.name).join(', ')); process.exit(1); }
}

module.exports = { scenarios, runAll, EXE };
if (require.main === module) main();
