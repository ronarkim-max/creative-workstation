'use strict';
/**
 * pd_render_check(사용자 결정 11-25 15:13 "더함") — 패치(주거나, 없으면 지금 캔버스의 저장 글 사본)를 진짜 Pd 엔진에서 오프라인으로 그려
 * dsptest 검사기(app/tools/pd-dsptest/checks.ts — 의도 명세 checks 형식)로 판정하고 **판정·측정값·이유만** 돌려준다(오디오 배열은 안 보냄).
 * - 엔진: pd-serve INTROSPECT(앱과 같은 C — 새 프로세스, 조작 중인 엔진과 따로) 있으면 그것, 없으면 앱 wasm(pd-lite.wasm).
 * - 원본 보호: 조작 중인 엔진에는 SAVE·ARRAY(읽기)만 한다. 그리기는 사본을 다른 프로세스에서.
 *   지금 캔버스 사본에는 저장 글에 안 남는 배열 값(`[array define]`·`[table]`)을 `before`로 다시 넣는다.
 *   위상·[f] 안 값·이미 보낸 메시지 같은 실행 상태는 사본에 없다(basis 칸에 적음 — 필요하면 spec.before로 줌).
 * - 시간 상한: 자식 프로세스를 timeoutMs(기본 30초, 최대 120초) 넘으면 죽이고 오류로. 오디오 길이 seconds ≤ 30.
 */
const path = require('node:path');
const fs = require('node:fs');
const { execFile } = require('node:child_process');
const { arrayNames } = require('./patch-control-pd.cjs');

const DSPTEST_CLI = path.join(__dirname, '..', 'app', 'tools', 'pd-dsptest', 'cli.ts');
const MAX_SECONDS = 30, MAX_TIMEOUT = 120000, MAX_CHECKS = 32;

/** 인자 모양 검사 → 문제 글(없으면 '') */
function argProblem(a) {
  if (a.patch !== undefined && (typeof a.patch !== 'string' || !a.patch.trim() || a.patch.length > 4e6)) return 'patch는 .pd 글 또는 FUDI 글(4MB까지)';
  const checks = Array.isArray(a.spec) ? a.spec : a.spec?.checks;
  if (!Array.isArray(checks) || !checks.length || checks.length > MAX_CHECKS || !checks.every((c) => c && typeof c === 'object' && typeof c.kind === 'string')) return `spec = { checks:[{kind,…}] (1~${MAX_CHECKS}개), probes?, before?, seconds? } 또는 checks 배열`;
  const sec = a.seconds ?? (Array.isArray(a.spec) ? undefined : a.spec?.seconds) ?? 2;
  if (!(typeof sec === 'number' && sec > 0 && sec <= MAX_SECONDS)) return `seconds는 0~${MAX_SECONDS}초`;
  const probes = a.probes ?? (Array.isArray(a.spec) ? undefined : a.spec?.probes) ?? [];
  if (!Array.isArray(probes) || probes.length > 16 || !probes.every((p) => p && typeof p.id === 'string' && /^[A-Za-z0-9_.-]{1,32}$/.test(p.id) && typeof p.path === 'string' && /^\d+(\/\d+)*$/.test(p.path) && (p.outlet === undefined || Number.isInteger(p.outlet)))) return 'probes = [{id, path:"3" 또는 "3/1", outlet?}] (16개까지)';
  if (a.engine !== undefined && !['auto', 'native', 'wasm'].includes(a.engine)) return 'engine = auto|native|wasm';
  return '';
}

/** 실행 중 엔진의 배열 값 → 사본에 넣을 FUDI(저장 글에 값이 안 남는 [array define]·[table] 때문) */
async function arrayBefore(pd, text) {
  const lines = []; const skipped = [];
  for (const name of arrayNames(text)) {
    let v; try { v = await pd.array(name); } catch { skipped.push(name); continue; }
    if (!v.some((x) => x !== 0)) continue; // 모두 0이면 새로 지은 사본과 같음
    for (let k = 0; k < v.length; k += 1000) lines.push(`__send ${name} ${k} ${v.slice(k, k + 1000).map((x) => (Number.isFinite(x) ? x : 0)).join(' ')};`);
  }
  return { fudi: lines.join('\n'), skipped };
}

function runCli(input, { timeoutMs, node = process.env.CW_NODE || process.execPath, cli = DSPTEST_CLI }) {
  return new Promise((resolve) => {
    const t0 = Date.now();
    const child = execFile(node, [cli, 'verify-stdin'], { cwd: path.dirname(path.dirname(path.dirname(cli))), timeout: timeoutMs, killSignal: 'SIGKILL', maxBuffer: 64 << 20 }, (err, stdout, stderr) => {
      const ms = Date.now() - t0;
      if (err && err.killed) return resolve({ error: `시간 상한 ${timeoutMs}ms 넘음 — 그리기를 멈춤(seconds를 줄이거나 timeoutMs를 늘림)`, ms });
      try { return resolve({ ...JSON.parse(stdout), ms }); } catch { return resolve({ error: `검사기를 못 돌림: ${String(stderr || (err && err.message) || stdout).trim().split('\n').slice(-3).join(' ').slice(0, 300)}`, ms }); }
    });
    child.stdin.end(JSON.stringify(input));
  });
}

/**
 * pd = 조작 중인 PdServe(지금 캔버스 사본을 읽을 때만), a = 도구 인자. 돌려줌(요약만):
 * { ok, pass, engine, source, basis, seconds, verdicts:[{kind,pass,measured,reason}], failed:[kind], logErrors[], commentsEscaped?, ms } 또는 { ok:false, error }
 */
async function renderCheck(pd, a, { MAIN = 'pd-canvas', cli } = {}) {
  const why = argProblem(a); if (why) return { ok: false, phase: 'check', error: why };
  if (!cli && !fs.existsSync(DSPTEST_CLI)) return { ok: false, error: '검사기(app/tools/pd-dsptest)가 없는 설치' };
  const spec0 = Array.isArray(a.spec) ? { checks: a.spec } : a.spec;
  const seconds = a.seconds ?? spec0.seconds ?? 2;
  const probes = a.probes ?? spec0.probes ?? [];
  let patch = a.patch, source = 'patch(인자)', basis = '준 패치 글 그대로';
  const before = [];
  if (patch === undefined) {
    patch = await pd.save(MAIN); source = '지금 캔버스(저장 글 사본)';
    const arr = await arrayBefore(pd, patch); if (arr.fudi) before.push(arr.fudi);
    basis = `조작 중인 엔진의 SAVE 글 + 배열 값${arr.skipped.length ? `(못 읽은 배열 ${arr.skipped.join('·')})` : ''} — 위상·[f] 안 값·이미 보낸 메시지는 없음(필요하면 spec.before)`;
  }
  if (spec0.before) before.push(String(spec0.before));
  const want = a.engine ?? 'auto';
  const input = { patch, native: want !== 'wasm', spec: { seconds, probes, checks: spec0.checks, ...(before.length ? { before: before.join('\n') + '\n' } : {}) } };
  const timeoutMs = Math.min(MAX_TIMEOUT, Math.max(1000, Number.isFinite(a.timeoutMs) ? a.timeoutMs : 30000));
  const r = await runCli(input, { timeoutMs, cli });
  if (r.error) return { ok: false, source, error: r.error, ms: r.ms };
  const engine = r.run?.engine === 'native' ? 'pd-serve(Pd 0.56.5, 새 프로세스)' : 'wasm(app pd-lite.wasm)';
  if (want === 'native' && r.run?.engine !== 'native') return { ok: false, source, error: 'engine:native를 원했지만 pd-serve(INTROSPECT)가 없음 — engine:auto면 wasm으로 그림', ms: r.ms };
  const logErrors = String(r.run?.log ?? '').split('\n').filter((l) => /error|couldn't|no such|bad arg|failed|no method/i.test(l)).slice(0, 8).map((l) => l.slice(0, 200));
  const verdicts = (r.verdicts ?? []).map((v) => ({ kind: v.kind, pass: v.pass, measured: v.measured, reason: v.reason }));
  return {
    ok: true, pass: !!r.pass, engine, source, basis, seconds, probes: probes.map((p) => p.id),
    verdicts, failed: verdicts.filter((v) => !v.pass).map((v) => v.kind), logErrors,
    ...(r.run?.commentsEscaped?.length ? { commentsEscaped: r.run.commentsEscaped.length } : {}),
    renders: r.run?.renders, ms: r.ms,
  };
}

module.exports = { renderCheck, argProblem, DSPTEST_CLI };
