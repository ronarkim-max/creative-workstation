'use strict';
/**
 * PD-INTEG(PD-MCP-PORT-01 가이드 8절): 앱 안 Pd 트랙에 AI가 공통 조작 계층(patch-control.cjs runTx)으로 거래 하나를 한다.
 *
 * 왜 이 꼴: 앱 안 Pd의 정본은 작품 문서의 Pd 트랙 패치 글(FUDI)이고 소리 처리기는 그 글을 받아 짓는다(pd-bridge.ts). 그래서 거래를
 * 패치 글 위에서 계산하고(PdText — 구조·상자 꼴은 진짜 Pd에 돌려 읽음), 끝난 글을 **한 번에** 화면에 넣는다(ask 'set' = 작품 명령
 * music.set 한 번 = 앱 실행 취소 한 칸). 중간 상태가 작품·소리에 닿지 않고, 실패하면 아무것도 넣지 않는다(되돌림 = 넣지 않음).
 * 넣을 때 CAS: 화면의 지금 글이 거래 시작 때 글과 같을 때만(사람이 그새 Pd 패치를 고쳤으면 덮지 않음).
 *
 * 진짜 Pd가 둘: pd-serve(있으면 — engine/puredata-lite, 같은 C·신호 입출구까지 앎) 또는 화면의 앱 안 Pd(probeGraph — 소리 처리기와 같은 wasm,
 * 신호 입출구 정보는 없음 → 사전 검사의 신호→제어 규칙은 못 하고, Pd가 거절한 연결은 적용 뒤 비교가 잡아 실패로 돌림).
 * 의도 검증(가이드 6D): 넣은 뒤 dsptest verify(명세가 있으면 그것 + 늘 healthy)를 **따로 프로세스**(node)로 — 오디오 스레드·주 스레드를 막지 않음.
 * 이 파일은 디스크에 쓰지 않는다(검사기에는 표준 입력으로 줌).
 */
const fs = require('node:fs');
const path = require('node:path');
const { execFile } = require('node:child_process');
const { runTx } = require('./patch-control.cjs');
const { pdAdapter, PdServe, DEFAULT_BIN } = require('./patch-control-pd.cjs');
const { opsFromCodeIsolated } = require('./patch-control-code.cjs');
const { splitFudi } = require('./pd-bridge.cjs');

const MAIN = 'pd-canvas';
const PATCH_COMPACT = 48000;
const DSPTEST_CLI = path.join(__dirname, '..', 'app', 'tools', 'pd-dsptest', 'cli.ts');
/** 기본 건강 검사: 가짜 음 하나(시퀀서와 같은 받는 이름) 뒤 1초 — NaN·Inf·클리핑·DC·무음 */
const DEFAULT_SPEC = { seconds: 1, before: '__send cw_pitch 60;\n__send cw_vel 0.8;\n__send cw_gate 1;', checks: [{ kind: 'healthy' }] };

/** 구조 → 다시 짓는 FUDI(app/src/model/music-pd.ts graphToFudi와 같은 규칙 — 시험이 같은 결과를 확인) */
function graphToFudi(g) {
  const lines = [];
  for (const o of g.objects) {
    if (o.kind === 'obj') lines.push(`obj ${o.x} ${o.y}${o.text ? ' ' + o.text : ''};`);
    else if (o.kind === 'msg') lines.push(`msg ${o.x} ${o.y}${o.text ? ' ' + o.text : ''};`);
    else if (o.kind === 'atom') lines.push(`floatatom ${o.x} ${o.y} 5 0 0 0 - - - 0;`);
    else if (o.kind === 'text') lines.push(`text ${o.x} ${o.y}${o.text ? ' ' + o.text : ''};`);
    else lines.push(`text ${o.x} ${o.y} (다시 못 짓는 상자);`);
  }
  for (const [a, o, b, i] of g.connections) lines.push(`connect ${a} ${o} ${b} ${i};`);
  return lines.join('\n');
}

/** 앱 Pd 트랙의 패치 글 위에서 도는 엔진 흉내 — patch-control-pd의 pdAdapter가 쓰는 함수(fudi·graph·text CANON·save·load·del·move)를 갖춤 */
class PdText {
  /** @param {string} patch @param {(patch: string) => Promise<object>} probe 패치 글 → 진짜 Pd 구조 @param {(kind: string, text: string) => Promise<object>} [canon] */
  constructor(patch, probe, canon) { this.patch = patch || ''; this.probe = probe; this.canon = canon; this.sends = []; }
  add(s) { this.patch = `${this.patch}${this.patch && !this.patch.endsWith('\n') ? '\n' : ''}${s};`; }
  async fudi(text) {
    const { done } = splitFudi(text.endsWith(';') ? text : `${text};`); let n = 0;
    for (const s of done) {
      n++;
      const m = /^__send (\S+)\s*(.*)$/s.exec(s);
      if (m && m[1] !== MAIN) { this.sends.push({ receiver: m[1], atoms: m[2] }); continue; } // 실시간 값 — 넣은 뒤 보냄(작품 글에 안 남김)
      const st = m ? m[2] : s;
      if (/^__dsp\b/.test(st)) continue; // 앱 Pd 트랙은 늘 DSP 켬
      if (st === 'clear') { this.patch = ''; continue; }
      this.add(st);
    }
    return n;
  }
  async graph(canvas = MAIN) { if (canvas !== MAIN) throw new Error(`앱 안 Pd 트랙에는 ${canvas} 캔버스가 없어요(하위 패치는 pd-serve 길)`); return this.probe(this.patch); }
  async text(cmd, body) {
    if (cmd !== 'CANON') throw new Error(`앱 Pd 길에 없는 명령: ${cmd}`);
    const sp = body.indexOf(' '); const kind = sp < 0 ? body : body.slice(0, sp), text = sp < 0 ? '' : body.slice(sp + 1);
    if (this.canon) return JSON.stringify(await this.canon(kind, text));
    const g = await this.probe(kind === 'floatatom' ? 'floatatom 0 0 5 0 0 0 - - - 0;' : `${kind} 0 0 ${text};`);
    return JSON.stringify({ objects: g.objects.slice(0, 1) });
  }
  async save() { return this.patch; }
  async load(_c, text) { this.patch = text; }
  async array() { throw new Error('앱 Pd 길은 배열 값을 따로 안 읽음(글에 다 있음)'); }
  async del(_c, i) {
    const g = await this.graph(); const sh = (k) => (k > i ? k - 1 : k);
    this.patch = graphToFudi({ objects: g.objects.filter((_, j) => j !== i), connections: g.connections.filter((c) => c[0] !== i && c[2] !== i).map(([a, o, b, n]) => [sh(a), o, sh(b), n]) });
  }
  async move(_c, i, x, y) { const g = await this.graph(); if (!g.objects[i]) throw new Error(`상자 ${i} 없음`); g.objects[i] = { ...g.objects[i], x, y }; this.patch = graphToFudi(g); }
}

/** pd-serve를 진짜 Pd로(같은 C — 신호 입출구·바로잡은 글까지). 없으면 null */
function serveEngine(bin = process.env.PD_SERVE || DEFAULT_BIN) {
  if (!fs.existsSync(bin)) return null;
  const pd = new PdServe(bin);
  return {
    pd,
    probe: async (patch) => { await pd.fudi(`clear;\n${patch}`); /* 맨 위는 평평한 글로(엔진이 __send pd-canvas를 막음 — patch-control-pd toCanvas) */ return pd.graph(MAIN); },
    canon: async (kind, text) => JSON.parse(await pd.text('CANON', `${kind} ${text}`)),
    close: () => pd.close(),
  };
}

/** dsptest verify를 따로 프로세스로(표준 입력 JSON). 검사기가 없으면 { skipped } */
function verifyPatch(patch, spec = DEFAULT_SPEC, { node = process.env.CW_NODE || 'node', timeoutMs = 20000, cli = DSPTEST_CLI } = {}) {
  if (!fs.existsSync(cli)) return Promise.resolve({ skipped: '검사기(app/tools/pd-dsptest)가 없는 설치' });
  return new Promise((resolve) => {
    const child = execFile(node, [cli, 'verify-stdin'], { cwd: path.dirname(path.dirname(path.dirname(cli))), timeout: timeoutMs, maxBuffer: 4 << 20 }, (err, stdout) => {
      try { const r = JSON.parse(stdout); resolve({ pass: r.pass, verdicts: r.verdicts.map((v) => ({ kind: v.kind, pass: v.pass, reason: v.reason, measured: v.measured })), ms: r.run?.ms }); }
      catch { resolve({ skipped: `검사기를 못 돌림(${String((err && err.message) || stdout).slice(0, 160)})` }); }
    });
    child.stdin.end(JSON.stringify({ patch, spec }));
  });
}

/** 명세 모양만(검사기 종류는 검사기가 판정) */
function specProblem(s) {
  if (s === undefined) return '';
  if (!s || typeof s !== 'object' || !Array.isArray(s.checks) || !s.checks.length || s.checks.length > 20) return 'spec = { seconds?, before?, probes?, checks:[{kind,…}] }';
  if (s.seconds !== undefined && !(typeof s.seconds === 'number' && s.seconds > 0 && s.seconds <= 10)) return 'spec.seconds는 0~10초';
  return '';
}

/**
 * 거래 하나(앱 안 Pd 트랙). o.ask = 화면에 묻기(pd-main.cjs), o.inject = FUDI 다리 inject(실시간 __send용).
 * 돌려줌(요약만): { ok, phase, errors, diff, created, committed, undo, sends, verify?, engine, ms }
 */
async function appPdTx({ ask, inject, ops, code, dryRun = false, spec, label, engine = serveEngine(), verify = verifyPatch }) {
  const t0 = Date.now();
  const sp = specProblem(spec); if (sp) { if (engine) await engine.close(); return { ok: false, phase: 'check', errors: [sp] }; }
  try {
    const cur = await ask({ op: 'patch' });
    if (!cur || !cur.ok) return { ok: false, phase: 'read', errors: [String((cur && cur.error) || '화면 답 없음')] };
    const probe = engine ? engine.probe : async (patch) => { const r = await ask({ op: 'probe', patch }); if (!r || !r.ok) throw new Error(String((r && r.error) || '앱 안 Pd를 못 켬')); return JSON.parse(r.graph); };
    if (code !== undefined) { const c = await opsFromCodeIsolated(String(code), { graph: await probe(cur.patch || '') }); if (c.error) return { ok: false, phase: 'code', errors: [c.error] }; ops = c.ops; }
    const text = new PdText(cur.patch || '', probe, engine ? engine.canon : undefined);
    const ad = pdAdapter(text); ad.engine = 'Pd(앱 안 트랙)'; 
    const r = await runTx(ad, ops, { dryRun });
    const warnings = [...(r.warnings || []), ...(engine ? [] : ['신호→제어 연결 규칙은 못 봄(앱 안 Pd 길 — pd-serve가 있으면 봄)'])];
    const out = { ok: r.ok, phase: r.phase, errors: r.errors, errorCount: r.errorCount, warnings, diff: r.diff, created: r.created, engine: engine ? 'pd-serve(같은 C)' : '앱 안 Pd(wasm)', committed: false };
    if (r.rollback) out.rollback = { done: true, note: '작품에는 아무것도 안 넣음' };
    if (!r.ok || dryRun) { out.ms = Date.now() - t0; return out; }
    if (text.patch.length > PATCH_COMPACT) text.patch = graphToFudi(await probe(text.patch)); // 이어 붙인 글이 길면 정본 꼴로(pd-bridge.ts PD_PATCH_COMPACT와 같은 규칙)
    if (text.patch !== (cur.patch || '')) {
      const set = await ask({ op: 'set', patch: text.patch, expect: cur.patch || '', label: label || `Pd · AI 거래 · 연산 ${ops.length}개` });
      if (!set || !set.ok) { out.ok = false; out.phase = 'commit'; out.errors = [String((set && set.error) || '화면이 안 받음')]; out.ms = Date.now() - t0; return out; }
      out.committed = true; out.track = set.track; out.undo = '앱 실행 취소 한 번에 이 거래 전체가 돌아감';
    }
    let sent = 0; for (const s of text.sends) if (inject && inject(`__send ${s.receiver}${s.atoms ? ' ' + s.atoms : ''};`, 'ai-tx')) sent++;
    if (text.sends.length) out.sends = { sent, of: text.sends.length, note: '실시간 값(되돌리지 않음)' };
    out.objects = (await probe(text.patch)).objects.length;
    if (out.committed && verify) out.verify = await verify(text.patch, spec ? { ...spec, checks: [...spec.checks, ...(spec.checks.some((c) => c.kind === 'healthy') ? [] : [{ kind: 'healthy' }])] } : DEFAULT_SPEC);
    out.ms = Date.now() - t0;
    return out;
  } finally { if (engine) await engine.close(); }
}

/** AI 도구(앱 안 Pd 길 — ai-mcp.cjs가 Pd가 켜진 부름에 붙임) */
const APP_TX_TOOLS = [
  { name: 'pd_apply', description: '앱 안 Pure Data 트랙에 연산 여러 개를 거래 하나로: 사전 검사(진짜 Pd로 상자·입출구) → 적용 → 전후 비교 → 실패면 아무것도 안 바뀜. 성공하면 앱 실행 취소 한 번에 전체가 돌아감. ops:[{op:"create",id:"o",text:"osc~ 440"},{op:"connect",from:"o",outlet:0,to:3,inlet:0},{op:"delete",ref:2},{op:"move",ref:1,x:40,y:60},{op:"edit",ref:1,text:"*~ 0.2"},{op:"send",receiver:"cw_pitch",atoms:[60]}] (숫자 ref = 지금 상자 번호, 글 ref = 이 거래에서 만든 id). dryRun:true = 미리 보기(diff만). spec(선택) = 의도 검사 {seconds, before, probes, checks:[{kind:"sine",hz:440}|{kind:"filter",type:"lowpass",cutoffHz,input,output}|fm|am|delay|decay|envelope|density|healthy|silent]} — 넣은 뒤 진짜 Pd 소리로 판정해 답에 붙임',
    inputSchema: { type: 'object', properties: { ops: { type: 'array' }, dryRun: { type: 'boolean' }, spec: { type: 'object' } }, required: ['ops'] } },
  { name: 'pd_run_code', description: '앱 안 Pd에 Code Mode: JS 스크립트가 연산 목록을 만듦(obj(text,x,y)→id · msg · connect(a,o,b,i) · del(ref) · move · edit · send · range(n)) → pd_apply와 같은 거래 하나. 상자 100개+연결 100개도 부름 1번. 격리 프로세스(파일·프로그램 막힘)',
    inputSchema: { type: 'object', properties: { code: { type: 'string' }, dryRun: { type: 'boolean' }, spec: { type: 'object' } }, required: ['code'] } },
];
const APP_TX_NAMES = new Set(APP_TX_TOOLS.map((t) => t.name));

/** 화면 알림·카드용 한 줄 */
function verifyLine(v) {
  if (!v) return '';
  if (v.skipped) return `Pd 검사 못 함: ${v.skipped}`;
  return `Pd 소리 검사 ${v.pass ? '통과' : '실패'}: ${v.verdicts.map((x) => `${x.kind} ${x.pass ? '○' : '×'} ${x.reason}`).join(' · ')}`.slice(0, 400);
}

module.exports = { PdText, graphToFudi, serveEngine, verifyPatch, appPdTx, APP_TX_TOOLS, APP_TX_NAMES, verifyLine, DEFAULT_SPEC, specProblem };
