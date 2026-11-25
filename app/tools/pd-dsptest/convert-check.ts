/**
 * PD-MCP-PORT-01 변환기 엔진 확인 — 저장소의 .maxpat를 integrations/pd-port/maxpat2pd.py로 바꿔 진짜 Pd(pd-serve)에 LOAD.
 *   node tools/pd-dsptest/convert-check.ts [--write]    (app/ 에서. --write면 integrations/pd-port/engine-check/convert-check.json)
 * 잼: 상자 수·만들지 못한 상자(변환기가 일부러 남긴 max/<이름> 자리와 그 밖)·연결 수(파일 vs 엔진)·Pd 로그 오류 ·
 *     dsptest wasm 2초 그리기 → 출력 건강(NaN·클리핑·무음)·점검(lint) · 의도 검사(원본 Max 패치 뜻을 아는 것만, INTENT).
 * 원본 .maxpat는 읽기만. 변환 결과는 임시 폴더(저장소 밖).
 */
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join, resolve, basename } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spectrum, stats } from './analysis.ts'
import { registerCheck, verify, type CheckSpec } from './checks.ts'
import { runPatch } from './engine.ts'
import { lint } from './introspect.ts'

const HERE = dirname(fileURLToPath(import.meta.url)), ROOT = resolve(HERE, '../../..')
const require = createRequire(import.meta.url)
// oxlint-disable-next-line no-explicit-any
type Any = any
const { PdServe } = require(resolve(ROOT, 'desktop/patch-control-pd.cjs')) as { PdServe: new () => Any }
const r4 = (v: number) => Math.round(v * 1e4) / 1e4

/** 원본 Max 패치의 뜻을 아는 것만(파일을 읽어 확인한 것) — 변환 결과가 같은 소리를 내는가 */
const INTENT: Record<string, { seconds: number; before?: string; checks: CheckSpec[]; why: string }> = {
  'app/e2e/assets/ref/a/patch.maxpat': { seconds: 2, why: '원본: cycle~ 220 × cycle~ 2 → dac~ (링 변조 — 엔벨로프가 초당 4번 부풂)', checks: [{ kind: 'density', grainsPerSec: 4, winSec: 0.02, tolPct: 15 }, { kind: 'stat', signal: 'out0', rms: 0.5, tol: 0.01 }] },
  'app/e2e/assets/ref/b/patch.maxpat': { seconds: 2, why: '원본: cycle~ 3 ×100 +440 → cycle~ → dac~ (비브라토 FM: 순간 주파수 340–540Hz)', checks: [{ kind: 'band', lo: 330, hi: 550, minShare: 0.95 }, { kind: 'stat', signal: 'out0', rms: 0.7071, tol: 0.01 }] },
}
/** 스펙트럼 에너지 중 [lo,hi] 띠 몫 */
registerCheck('band', (c, x) => {
  const sp = spectrum(x.sig(c.signal, c.skip), x.sr, 16384); let tot = 0, inb = 0
  sp.mag.forEach((m, k) => { const e = m * m, hz = k * sp.binHz; tot += e; if (hz >= (c.lo as number) && hz <= (c.hi as number)) inb += e })
  const share = tot ? inb / tot : 0, ok = share >= (c.minShare as number)
  return { pass: ok, measured: { share: r4(share) }, reason: `${c.lo}–${c.hi}Hz 띠 몫 ${r4(share)}` }
})
registerCheck('stat', (c, x) => { const s = stats(x.sig(c.signal, c.skip)); const ok = Math.abs(s.rms - (c.rms as number)) <= (c.tol as number); return { pass: ok, measured: { rms: r4(s.rms) }, reason: `rms ${r4(s.rms)} (기대 ${c.rms})` } })

async function main() {
  const write = process.argv.includes('--write')
  const files = execFileSync('git', ['-C', ROOT, 'ls-files', '*.maxpat']).toString().trim().split('\n').filter(Boolean)
  const dir = mkdtempSync(join(tmpdir(), 'maxpat2pd-')), pd = new PdServe(), empty = await pd.save(), rows: Any[] = []
  for (const f of files) {
    const out = join(dir, basename(f).replace(/\.maxpat$/, '') + `-${rows.length}.pd`), rep = out + '.json', row: Any = { file: f }
    const t0 = performance.now()
    try { execFileSync('python3', ['-I', resolve(ROOT, 'integrations/pd-port/maxpat2pd.py'), resolve(ROOT, f), '-o', out, '--report', rep], { stdio: 'pipe' }) } catch (e) { row.convert = `변환 실패: ${String((e as Any).stderr ?? e).slice(0, 200)}`; rows.push(row); continue }
    row.convertMs = Math.round(performance.now() - t0)
    const text = readFileSync(out, 'utf8'), report = JSON.parse(readFileSync(rep, 'utf8'))
    row.report = { converted: report.converted.length, unconverted: report.unconverted.length, droppedCords: report.dropped_cords.length, warnings: report.warnings.length }
    // SEMPORT-01: 제어 갈래를 Max 차례 trigger로 펼친 수 · 그중 선 차례(= 옛 변환의 Pd 차례)와 달랐던 수 · 의미 계약 전체 등급
    row.eventOrder = { fanOuts: report.event_order.length, triggers: report.event_order.filter((e: Any) => e.action === 'trigger-inserted').length, differedFromCordOrder: report.event_order.filter((e: Any) => !e.same_as_cords).length }
    row.semantic = { overall: report.semantic.overall, count: report.semantic.count }
    const fileConn = (text.match(/^#X connect /gm) ?? []).length
    await pd.load('pd-canvas', empty); await pd.log()
    const t1 = performance.now()
    try { await pd.load('pd-canvas', text) } catch (e) { row.load = `LOAD 실패: ${(e as Error).message}`; rows.push(row); continue }
    row.loadMs = Math.round(performance.now() - t1)
    // 모든 캔버스(하위 패치 포함) 다시 읽기
    let boxes = 0, conns = 0; const failedPlace: string[] = [], failedOther: string[] = []
    const walk = async (cv: string) => {
      const g = await pd.graph(cv); conns += g.connections.length
      for (const b of g.objects) { if (b.kind === 'text' && b.ok !== 0) continue; boxes++; if (b.ok === 0) (/^max\//.test(b.text) ? failedPlace : failedOther).push(b.text); if (b.sub) await walk(b.sub) }
    }
    await walk('pd-canvas')
    const log = (await pd.log()).split('\n').filter((l: string) => /error|couldn't|no such|bad arg|failed|no method|multiply defined/i.test(l))
    row.engine = { boxes, failedPlaceholders: failedPlace.length, failedOther, connections: conns, fileConnections: fileConn, connectionsKept: conns === fileConn, logErrors: log.filter((l: string) => !/couldn't create/.test(l)).slice(0, 5), couldntCreate: log.filter((l: string) => /couldn't create/.test(l)).length }
    row.engine.unexplainedCouldntCreate = row.engine.couldntCreate - failedPlace.length - failedOther.length
    try {
      const r = runPatch(text, { seconds: 2, before: '__send pd-canvas loadbang;' }), s0 = stats(r.out[0]!), s1 = stats(r.out[1]!)
      row.signal = { out0: { rms: r4(s0.rms), peak: r4(s0.peak), nan: s0.nan, clipped: s0.clipped, silent: s0.silent }, out1: { rms: r4(s1.rms), peak: r4(s1.peak), nan: s1.nan, clipped: s1.clipped, silent: s1.silent }, ms: Math.round(r.ms) }
      row.lint = lint(text, r.log, r.graph).map((i) => `${i.kind}@${i.path}${i.kind === 'engine-error' ? ` ${i.text.slice(0, 60)}` : ''}`).filter((t) => !/max\//.test(t)).slice(0, 6)
      const it = INTENT[f]; if (it) { const v = verify(text, { ...it, before: '__send pd-canvas loadbang;' }); row.intent = { why: it.why, pass: v.pass, verdicts: v.verdicts.map((d) => `${d.kind}: ${d.pass ? '통과' : '실패'} — ${d.reason}`) } }
    } catch (e) { row.signal = `dsptest 실행 못 함: ${(e as Error).message.slice(0, 160)}` }
    rows.push(row)
  }
  await pd.close()
  const ok = rows.filter((r) => r.engine)
  const summary = { files: rows.length, loaded: ok.length, boxes: ok.reduce((s, r) => s + r.engine.boxes, 0), placeholders: ok.reduce((s, r) => s + r.engine.failedPlaceholders, 0),
    unexpectedFailed: ok.reduce((s, r) => s + r.engine.failedOther.length, 0), connectionsKeptAll: ok.filter((r) => r.engine.connectionsKept).length, withLogErrors: ok.filter((r) => r.engine.logErrors.length).length, intentPass: ok.filter((r) => r.intent?.pass).length, intentTried: ok.filter((r) => r.intent).length,
    audible: ok.filter((r) => typeof r.signal === 'object' && !(r.signal.out0.silent && r.signal.out1.silent)).length, nan: ok.filter((r) => typeof r.signal === 'object' && (r.signal.out0.nan || r.signal.out1.nan)).length,
    triggers: rows.reduce((s, r) => s + (r.eventOrder?.triggers ?? 0), 0), orderFixed: rows.reduce((s, r) => s + (r.eventOrder?.differedFromCordOrder ?? 0), 0) }
  const res = { at: new Date().toISOString(), commit: execFileSync('git', ['-C', ROOT, 'rev-parse', '--short', 'HEAD']).toString().trim(), engine: 'pd-serve(Pd 0.56.5 f009fd8) LOAD + dsptest wasm 2초', summary, rows }
  if (write) writeFileSync(resolve(ROOT, 'integrations/pd-port/engine-check/convert-check.json'), JSON.stringify(res, null, 1) + '\n')
  console.log(JSON.stringify(res, null, 1))
}
await main()
