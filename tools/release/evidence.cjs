'use strict';
// PK-20 증거 묶음 — 배포 전 검사 목록(스펙 PK-20 "evidence packet(SHA, … logs, tested OS/version …)" · §21 증거 등급 · §25
// "workflow 실패 로그·실기기 결과를 문서 근거와 연결, 오래된 artifact 링크 만료 대비 작은 human-readable summaries").
//
// SHA·환경·검사 결과·로그·퓨즈 상태를 **한 폴더**에 모은다: EVIDENCE.json(기계) · EVIDENCE.md(사람) · files/(원 기록 사본, 각 지문).
// 판정은 기록 파일에서만 — 기록이 없으면 NOT RUN(통과로 치지 않음), 이 SHA가 아닌 기록은 쓰지 않음. 사람·실기기 확인(E4·E5)은 자동으로 PASS가 되지 않는다.
//
//   node tools/release/evidence.cjs --out <폴더> [--sha <커밋>] [--root <app 폴더 또는 windows 기록을 푼 폴더>] [--local-ci <app/.check/local-ci>]
//                                   [--tested <시험용 묶음>] [--release <배포용 묶음>] [--require]
//   --root 안에서 찾는 것(windows.yml이 app/에 남기는 그대로): .check/{boot-probe.txt,electron.json,fault-inject.json,unit-windows.json,
//     outside-node-windows.xml,outside-python.json,release/{bundle.json,boot-probe.txt,behavior-test.json,behavior-release.json}}
//   --require: 필수 항목이 모두 PASS가 아니면 끝 코드 1(배포 문턱).
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');

const REPO = path.resolve(__dirname, '..', '..');
const sha256 = (b) => crypto.createHash('sha256').update(b).digest('hex');
const readText = (p) => { try { return fs.readFileSync(p, 'utf8'); } catch { return null; } };
const readJson = (p) => { const t = readText(p); if (t == null) return { missing: true }; try { return { json: JSON.parse(t.replace(/^﻿/, '')) }; } catch (e) { return { bad: e.message }; } };
const git = (...a) => { try { return execFileSync('git', a, { cwd: REPO, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { return ''; } };

const PASS = 'PASS', FAIL = 'FAIL', NOT_RUN = 'NOT RUN', UNVERIFIED = 'UNVERIFIED';

/** boot-probe 출력(사람용 글 + JSON) → { verdict, fuses } */
function parseBootProbe(text) {
  if (!text) return null;
  const verdict = (text.match(/"verdict":\s*"([A-Za-z_\-0-9]+)"/) || [])[1] || null;
  let fuses = null, sha = null;
  const pre = text.split('\n').find((l) => l.startsWith('preflight '));
  if (pre) { try { const j = JSON.parse(pre.slice('preflight '.length)); fuses = j.fuses && j.fuses.states || null; sha = j.sha256 || null; } catch { /* 그대로 */ } }
  return { verdict, fuses, exeSha256: sha };
}

/** 항목 하나 판정. 각 항목은 기록 파일 하나 이상을 근거로 한다 */
function collect({ root, localCi, sha, tested, release }) {
  const C = (...p) => path.join(root, '.check', ...p);
  const items = [];
  const files = new Set();
  const item = (id, title, grade, required, status, detail, sources = []) => { for (const s of sources) if (s && fs.existsSync(s)) files.add(s); items.push({ id, title, grade, required, status, detail, sources: sources.filter(Boolean).map((s) => path.relative(root, s).replaceAll('\\', '/')) }); };

  // 1) check.yml과 같은 단계 전체 — 로컬 CI 기록(LOCAL-CI-01). 이 SHA·깨끗한 트리·전체 범위만 셈
  {
    let rec = null, recPath = null, any = null;
    if (localCi && fs.existsSync(localCi)) {
      for (const f of fs.readdirSync(localCi).filter((n) => n.endsWith('.json')).sort().reverse()) {
        const r = readJson(path.join(localCi, f)).json;
        if (!r || r.sha !== sha) continue;
        any = any || { r, p: path.join(localCi, f) };
        if (String(r.scope).startsWith('full') && r.dirty === 0) { rec = r; recPath = path.join(localCi, f); break; }
      }
    }
    if (rec) {
      const logp = recPath.replace(/\.json$/, '.log');
      item('check-local-ci', 'check.yml 전 단계(타입·린트·vitest·데스크톱·TD/Blender 스크립트·화면 시험·시험 목록) — 로컬 CI', 'E1~E3', true,
        rec.passed ? PASS : FAIL, `${rec.at} · ${rec.environment && rec.environment.machine} · ${rec.results.map((x) => `${x.id} ${x.status}`).join(', ')}`, [recPath, logp]);
    } else item('check-local-ci', 'check.yml 전 단계 — 로컬 CI', 'E1~E3', true, NOT_RUN,
      any ? `이 SHA의 기록은 있으나 전체·깨끗한 트리가 아님(${any.r.scope}, 변경 ${any.r.dirty})` : `이 SHA(${sha.slice(0, 10)})의 로컬 CI 기록 없음 — cd app && node tools/local-ci.ts`, any ? [any.p] : []);
  }
  // 2) Windows 단위 시험
  {
    const p = C('unit-windows.json'), r = readJson(p);
    if (r.json) item('win-unit', 'Windows 단위 시험(vitest)', 'E1', true, r.json.success && r.json.numTotalTests > 0 ? PASS : FAIL, `${r.json.numPassedTests}/${r.json.numTotalTests} 통과 · 실패 ${r.json.numFailedTests}`, [p]);
    else item('win-unit', 'Windows 단위 시험(vitest)', 'E1', true, NOT_RUN, 'unit-windows.json 없음(Windows 러너에서만)', []);
  }
  // 3) 시험용 묶음 직접 부팅(검사기 없이)
  {
    const p = C('boot-probe.txt'), b = parseBootProbe(readText(p));
    if (b && b.verdict) item('test-boot', '시험용 exe 직접 부팅(boot-probe, 검사기 없음)', 'E4(러너 Windows)', true, b.verdict === 'OK' ? PASS : FAIL, `판정 ${b.verdict}`, [p]);
    else item('test-boot', '시험용 exe 직접 부팅', 'E4(러너 Windows)', true, NOT_RUN, 'boot-probe.txt 없음', []);
  }
  // 4) 시험용 묶음 Playwright smoke(첫 화면·다리·실제 입자 예제·구조 화면)
  {
    const p = C('electron.json'), r = readJson(p);
    if (r.json && r.json.stats) {
      const s = r.json.stats;
      item('test-smoke', '시험용 exe Playwright smoke(첫 화면·연결 다리·입자 예제·라이브러리·구조)', 'E4(러너 Windows)', true,
        s.unexpected === 0 && s.expected > 0 ? PASS : FAIL, `기대대로 ${s.expected} · 어긋남 ${s.unexpected} · 건너뜀 ${s.skipped}`, [p]);
    } else item('test-smoke', '시험용 exe Playwright smoke', 'E4(러너 Windows)', true, NOT_RUN, 'electron.json 없음', []);
  }
  // 5) 실패 주입
  {
    const p = C('fault-inject.json'), r = readJson(p);
    if (Array.isArray(r.json)) {
      const ran = r.json.filter((x) => !x.skipped), bad = ran.filter((x) => x.pass !== true);
      item('fault-inject', '실패 주입(공백 경로·차가운/따뜻한 켜기·중도 종료·UI 없음·모듈 없음·권한 거부)', 'E4(러너 Windows)', true,
        ran.length > 0 && bad.length === 0 ? PASS : FAIL, `${ran.length - bad.length}/${ran.length} 통과${bad.length ? ' · 실패 ' + bad.map((x) => x.name).join(',') : ''}${r.json.length > ran.length ? ` · 건너뜀 ${r.json.length - ran.length}` : ''}`, [p]);
    } else item('fault-inject', '실패 주입', 'E4(러너 Windows)', true, NOT_RUN, 'fault-inject.json 없음', []);
  }
  // 6) Windows 데스크톱·loopback
  {
    const p = C('outside-node-windows.xml'), t = readText(p);
    if (t) {
      const cases = (t.match(/<testcase\b/g) || []).length, failures = (t.match(/<failure\b/g) || []).length, skipped = (t.match(/<skipped\b/g) || []).length;
      item('win-desktop', 'Windows 데스크톱·loopback(node --test)', 'E1/E3', true, cases > 0 && failures === 0 ? PASS : FAIL, `${cases}개 · 실패 ${failures} · 건너뜀 ${skipped}`, [p]);
    } else item('win-desktop', 'Windows 데스크톱·loopback', 'E1/E3', true, NOT_RUN, 'outside-node-windows.xml 없음', []);
  }
  // 7) Windows TD·Blender 스크립트(fake-sdk)
  {
    const p = C('outside-python.json'), r = readJson(p);
    if (Array.isArray(r.json)) {
      const bad = r.json.filter((x) => !/^(ok|pass|passed|skip|skipped)$/i.test(String(x.status)));
      item('win-python', 'TD·Blender 스크립트(fake-sdk·loopback)', 'E3', true, r.json.length > 0 && bad.length === 0 ? PASS : FAIL, `${r.json.length - bad.length}/${r.json.length}${bad.length ? ' · 실패 ' + bad.slice(0, 5).map((x) => x.id).join(',') : ''}`, [p]);
    } else item('win-python', 'TD·Blender 스크립트(fake-sdk)', 'E3', true, NOT_RUN, 'outside-python.json 없음', []);
  }
  // 8) 배포용 = 시험용 + 퓨즈 바이트만
  {
    const p = C('release', 'bundle.json'), r = readJson(p);
    const v = r.json && (r.json.verify || r.json);
    if (v && Array.isArray(v.checks)) item('release-same-bytes', '배포용 묶음 = 시험용과 같은 바이트, exe 퓨즈 바이트만 다름(기계 대조)', 'E1(바이트 대조)', true, v.ok ? PASS : FAIL,
      v.checks.map((c) => `${c.ok ? '✓' : '✗'} ${c.name}`).join(' · '), [p]);
    else item('release-same-bytes', '배포용 묶음 바이트 대조', 'E1', true, r.json && r.json.ok === false ? FAIL : NOT_RUN, r.json && r.json.error ? r.json.error : 'release/bundle.json 없음', r.json ? [p] : []);
  }
  // 9) 배포용 직접 부팅(Playwright 없이)
  {
    const p = C('release', 'boot-probe.txt'), b = parseBootProbe(readText(p));
    if (b && b.verdict) item('release-boot', '배포용 exe 직접 부팅(Playwright 없이)', 'E4(러너 Windows)', true, b.verdict === 'OK' ? PASS : FAIL, `판정 ${b.verdict}`, [p]);
    else item('release-boot', '배포용 exe 직접 부팅', 'E4(러너 Windows)', true, NOT_RUN, 'release/boot-probe.txt 없음', []);
  }
  // 10·11) 퓨즈가 실제로 효과 — 시험용은 통함, 배포용은 막힘(같은 시도로 둘 다 → 시도 자체가 헛돌지 않음을 보임)
  for (const [kind, title] of [['test', '시험용 exe: 퓨즈 기본(RunAsNode·NODE_OPTIONS·--inspect가 실제로 통함)'], ['release', '배포용 exe: 퓨즈 끔이 실제로 막음(RunAsNode·NODE_OPTIONS·--inspect)']]) {
    const p = C('release', `behavior-${kind}.json`), r = readJson(p);
    if (r.json && Array.isArray(r.json.probes)) item(`behavior-${kind}`, title, 'E4(러너 Windows)', true, r.json.ok ? PASS : FAIL,
      r.json.probes.map((x) => `${x.probe} ${x.active === null ? '?' : x.active ? '통함' : '막힘'}${x.gate === false ? '(참고)' : ''}`).join(' · '), [p]);
    else item(`behavior-${kind}`, title, 'E4(러너 Windows)', true, NOT_RUN, `release/behavior-${kind}.json 없음`, []);
  }
  // 12) 묶음 안 기록(BUILD-INFO 커밋·제3자 고지·배포 기록)
  {
    const bits = [], srcs = [];
    let ok = true, any = false;
    for (const [label, dir] of [['시험용', tested], ['배포용', release]]) {
      if (!dir) continue; any = true;
      const bi = readText(path.join(dir, 'BUILD-INFO.txt')), tp = readText(path.join(dir, 'THIRD_PARTY_NOTICES.txt'));
      const commitOk = Boolean(bi && bi.includes(sha)), noticeOk = Boolean(tp && tp.trim().length > 200);
      ok = ok && commitOk && noticeOk; bits.push(`${label}: BUILD-INFO 커밋 ${commitOk ? '맞음' : '다름/없음'} · 고지 ${noticeOk ? `${tp.length}자` : '없음'}`);
      srcs.push(path.join(dir, 'BUILD-INFO.txt'));
    }
    if (release) { const m = fs.existsSync(path.join(release, 'RELEASE-MANIFEST.json')); ok = ok && m; bits.push(`RELEASE-MANIFEST ${m ? '있음' : '없음'}`); srcs.push(path.join(release, 'RELEASE-MANIFEST.json')); }
    item('bundle-docs', '묶음 안 기록: BUILD-INFO 커밋 = 이 SHA · 제3자 고지 · 배포 기록', 'E1', true, any ? (ok ? PASS : FAIL) : NOT_RUN, any ? bits.join(' · ') : '--tested/--release 없음', srcs);
  }
  // 13~15) 자동으로 PASS가 될 수 없는 것 — 그대로 보인다
  item('code-signing', '코드 서명', '—', false, NOT_RUN, '서명 없음(SmartScreen "추가 정보 → 실행"). 서명하려면 인증서·비용 = 사용자 결정. 순서: 퓨즈 → 서명', []);
  item('real-app', '사용자 PC: ZIP 열기·첫 화면·글꼴·실제 작품·TD/Blender/Max/Live(REAL_APP_CHECKLIST)', 'E4(사용자 PC)', false, UNVERIFIED, '총괄이 사용자 승인 범위(REAL-APP-INSTALL-01)에서 차례로 — 자동 PASS 없음', []);
  item('human-uat', '사람의 자유 창작 수용(UAT-A~F·EPL)', 'E5', false, UNVERIFIED, '사용자가 직접 — 자동 PASS 없음', []);
  return { items, files: [...files] };
}

function fuseSummary({ root, tested, release }) {
  const out = {};
  const b = parseBootProbe(readText(path.join(root, '.check', 'boot-probe.txt')));
  if (b && b.fuses) out.testedFromBootProbe = { exeSha256: b.exeSha256, fuses: b.fuses };
  const rb = parseBootProbe(readText(path.join(root, '.check', 'release', 'boot-probe.txt')));
  if (rb && rb.fuses) out.releaseFromBootProbe = { exeSha256: rb.exeSha256, fuses: rb.fuses };
  try {
    const F = require('./fuses.cjs');
    for (const [k, d] of [['tested', tested], ['release', release]]) if (d) { const p = path.join(d, require('./bundle.cjs').EXE_NAME); if (fs.existsSync(p)) out[k] = F.readFuses(fs.readFileSync(p)).states; }
  } catch (e) { out.error = e.message; }
  return out;
}

function build(opts) {
  const sha = opts.sha || git('rev-parse', 'HEAD');
  const root = path.resolve(opts.root || path.join(REPO, 'app'));
  const localCi = opts.localCi === undefined ? path.join(REPO, 'app', '.check', 'local-ci') : opts.localCi;
  const { items, files } = collect({ root, localCi, sha, tested: opts.tested, release: opts.release });
  const required = items.filter((i) => i.required);
  const releasable = required.every((i) => i.status === PASS);
  const environment = {
    machine: `${os.platform()} ${os.release()} ${os.arch()} · ${os.cpus().length} CPU · ${Math.round(os.totalmem() / 2 ** 30)}GB`,
    node: process.version, branch: git('rev-parse', '--abbrev-ref', 'HEAD') || process.env.GITHUB_HEAD_REF || process.env.GITHUB_REF_NAME || '',
    dirty: git('status', '--porcelain').split('\n').filter(Boolean).length,
    runner: process.env.GITHUB_RUN_ID ? { runId: process.env.GITHUB_RUN_ID, attempt: process.env.GITHUB_RUN_ATTEMPT, os: process.env.RUNNER_OS, image: process.env.ImageOS, workflow: process.env.GITHUB_WORKFLOW } : null,
    electron: (readText(path.join(opts.tested || '', 'BUILD-INFO.txt')) || '').match(/Electron[^\n]*/)?.[0] || null,
  };
  return { schema: 'cw-evidence/1', sha, at: new Date().toISOString(), environment, releasable, gate: releasable ? '필수 자동 검사 전부 PASS(E4 사용자 PC·E5 사람 수용은 별도 UNVERIFIED)' : '필수 항목 중 PASS 아닌 것이 있음 — 배포 안 함',
    fuses: fuseSummary({ root, tested: opts.tested, release: opts.release }), items, files };
}

function toMarkdown(ev) {
  const L = [`# 배포 전 증거 — \`${ev.sha.slice(0, 10)}\``, '', `- 만든 때: ${ev.at} · 기계: ${ev.environment.machine} · Node ${ev.environment.node}${ev.environment.runner ? ` · Actions run ${ev.environment.runner.runId}` : ''}`,
    `- 판정: **${ev.releasable ? '자동 문턱 통과' : '자동 문턱 미통과'}** — ${ev.gate}`, '', '| 항목 | 등급 | 필수 | 결과 | 근거 |', '|---|---|---|---|---|'];
  for (const i of ev.items) L.push(`| ${i.title} | ${i.grade} | ${i.required ? '예' : '아니오'} | **${i.status}** | ${i.detail.replaceAll('|', '/')}${i.sources.length ? ` (${i.sources.join(', ')})` : ''} |`);
  L.push('', '## 퓨즈', '```json', JSON.stringify(ev.fuses, null, 1), '```', '', 'NOT RUN = 기록 없음(통과로 치지 않음). UNVERIFIED = 사람·실기기 확인 대기.');
  return L.join('\n') + '\n';
}

/** 증거 폴더 쓰기: EVIDENCE.json · EVIDENCE.md · files/<원래 이름>(지문은 EVIDENCE.json files) */
function write(ev, out) {
  if (fs.existsSync(out) && fs.readdirSync(out).length) throw new Error(`증거 폴더가 비어 있지 않음(덮어쓰지 않음): ${out}`);
  fs.mkdirSync(path.join(out, 'files'), { recursive: true });
  const copied = [];
  ev.files.forEach((src, n) => {
    const name = `${String(n).padStart(2, '0')}-${path.basename(src)}`;
    const buf = fs.readFileSync(src);
    fs.writeFileSync(path.join(out, 'files', name), buf);
    copied.push({ name: `files/${name}`, from: src.replaceAll('\\', '/'), bytes: buf.length, sha256: sha256(buf) });
  });
  const final = { ...ev, files: copied };
  fs.writeFileSync(path.join(out, 'EVIDENCE.json'), JSON.stringify(final, null, 1) + '\n');
  fs.writeFileSync(path.join(out, 'EVIDENCE.md'), toMarkdown(final));
  return final;
}

module.exports = { build, write, toMarkdown, parseBootProbe, PASS, FAIL, NOT_RUN, UNVERIFIED };

if (require.main === module) {
  const a = process.argv.slice(2);
  // 값이 비면(앞 단계 실패로 환경 변수 없음 — PowerShell은 빈 인자를 떨굴 수 있음) 다음 옵션 이름을 값으로 먹지 않게
  const opt = (k) => { const i = a.indexOf(k); const v = i >= 0 ? a[i + 1] : undefined; return v && !v.startsWith('--') ? v : undefined; };
  const out = opt('--out');
  if (!out) { console.error('usage: evidence.cjs --out <폴더> [--sha …] [--root …] [--local-ci …] [--tested …] [--release …] [--require]'); process.exit(2); }
  const ev = write(build({ sha: opt('--sha'), root: opt('--root'), localCi: opt('--local-ci'), tested: opt('--tested'), release: opt('--release') }), out);
  for (const i of ev.items) console.log(`${i.status.padEnd(10)} ${i.required ? '*' : ' '} ${i.id}: ${i.detail}`);
  console.log(`증거: ${path.join(out, 'EVIDENCE.md')} · ${ev.releasable ? '자동 문턱 통과' : '자동 문턱 미통과'}`);
  process.exit(a.includes('--require') && !ev.releasable ? 1 : 0);
}
