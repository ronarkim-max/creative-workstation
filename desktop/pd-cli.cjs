'use strict';
/**
 * PD-MCP-PORT-01 CLI(가이드 4절 "CLI / Code Mode Interface"): MCP 없이 같은 백엔드(runTx)를 명령 한 줄로.
 *   node desktop/pd-cli.cjs [--patch a.pd] [--dry] [--save] [--render 초] <연산.json | 스크립트.js | ->
 *   --patch: 시작 패치(.pd 글 — 맨 위 캔버스 안 내용을 주 캔버스로) · --dry: 미리 보기만 · --save: 끝난 패치 글을 표준 출력 끝에
 *   --render 초: 적용 뒤 그 길이만큼 그려 왼쪽 채널 RMS·Peak 한 줄(자세한 분석은 DSP 검증 쪽)
 * 답: 거래 요약 JSON 한 줄. 파일을 쓰지 않는다(읽기만). 스크립트(.js)는 Code Mode와 같은 격리 프로세스에서 연산 목록으로.
 */
const fs = require('node:fs');
const { PdServe, pdAdapter, MAIN } = require('./patch-control-pd.cjs');
const { runTx } = require('./patch-control.cjs');
const { opsFromCodeIsolated } = require('./patch-control-code.cjs');

async function main(argv) {
  const a = { dry: false, save: false, patch: null, render: 0, src: null };
  for (let k = 0; k < argv.length; k++) {
    const v = argv[k];
    if (v === '--dry') a.dry = true; else if (v === '--save') a.save = true;
    else if (v === '--patch') a.patch = argv[++k]; else if (v === '--render') a.render = Number(argv[++k]);
    else a.src = v;
  }
  if (!a.src) { process.stderr.write('쓰기: pd-cli.cjs [--patch a.pd] [--dry] [--save] [--render 초] <ops.json|script.js|->\n'); return 2; }
  const text = a.src === '-' ? fs.readFileSync(0, 'utf8') : fs.readFileSync(a.src, 'utf8');
  const pd = new PdServe(); const ad = pdAdapter(pd);
  try {
    if (a.patch) await pd.load(MAIN, fs.readFileSync(a.patch, 'utf8'));
    let ops;
    if (/\.js$/.test(a.src) || (a.src === '-' && !/^\s*[[{]/.test(text))) { const m = await opsFromCodeIsolated(text, { graph: await pd.graph(MAIN) }); if (m.error) throw new Error(m.error); ops = m.ops; }
    else { const j = JSON.parse(text); ops = Array.isArray(j) ? j : j.ops; }
    const { snapshot: _s, ...r } = await runTx(ad, ops, { dryRun: a.dry });
    if (r.ok && a.render > 0) {
      const n = Math.round((a.render * pd.rate) / 64) * 64; const { left } = await pd.render(n);
      let s = 0, p = 0; for (const x of left) { s += x * x; p = Math.max(p, Math.abs(x)); }
      r.render = { frames: n, rms: Math.sqrt(s / n), peak: p };
    }
    process.stdout.write(JSON.stringify(r) + '\n');
    if (a.save) process.stdout.write(await pd.save(MAIN));
    return r.ok ? 0 : 1;
  } finally { await pd.close(); }
}

if (require.main === module) main(process.argv.slice(2)).then((c) => process.exit(c), (e) => { process.stderr.write(String(e.message || e) + '\n'); process.exit(1); });
module.exports = { main };
