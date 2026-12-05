/**
 * PD-MCP-PORT-01 dsptest 명령줄(AI·Code Mode가 한 번 불러 판정만 받는 길 — 도구 호출 하나에 실행·분석·판정).
 *   node tools/pd-dsptest/cli.ts verify <패치(.pd|FUDI)> <명세.json> [--native]   → 판정 JSON
 *   node tools/pd-dsptest/cli.ts verify-stdin  (표준 입력 {patch, spec, native?})                → 판정 JSON (앱 AI 거래 뒤 검사 — desktop/pd-app-tx.cjs, 파일 안 씀)
 *   node tools/pd-dsptest/cli.ts probe  <패치> <초> <경로[:출구]>… [--native]     → 지점별 stats·주 성분
 *   node tools/pd-dsptest/cli.ts inspect <패치> [--native]                        → DSP 순서(실제|재구성)·점검·객체별 신호(·CPU)
 *   node tools/pd-dsptest/cli.ts report                                            → 예제 전체 결과 표(markdown, 문서용)
 * 오프라인(실시간 아님). 패치 파일은 읽기만 한다.
 */
import { readFileSync } from 'node:fs'
import { dominant, spectrum, stats } from './analysis.ts'
import { verify } from './checks.ts'
import { nativeAvailable, runPatch } from './engine.ts'
import { BROKEN, EXAMPLES } from './examples.ts'
import { cpuPerObject, dspOrderReconstructed, lint, measureObjects } from './introspect.ts'

const [cmd, ...rest] = process.argv.slice(2)
const native = rest.includes('--native'), args = rest.filter((a) => a !== '--native'), engine = native ? 'native' as const : 'wasm' as const
const r3 = (v: number) => (Number.isFinite(v) ? Math.round(v * 1000) / 1000 : v)
const fmt = (m: Record<string, unknown>) => Object.entries(m).map(([k, v]) => `${k} ${Array.isArray(v) ? `[${v.join(', ')}]` : v}`).join(' · ')

if (cmd === 'verify') {
  const r = verify(readFileSync(args[0]!, 'utf8'), JSON.parse(readFileSync(args[1]!, 'utf8')), engine)
  console.log(JSON.stringify(r, null, 1)); process.exit(r.pass ? 0 : 1)
} else if (cmd === 'verify-stdin') {
  // 엔진·패치 오류(ASCII 밖 상자 글·못 짓는 패치 등)는 스택 대신 판정 JSON {pass:false, error}로 — 종료 코드 2 (pd_render_check가 읽음)
  let r: ReturnType<typeof verify> | { pass: false; error: string }
  try {
    const q = JSON.parse(readFileSync(0, 'utf8')) as { patch: string; spec: Parameters<typeof verify>[1]; native?: boolean }
    r = verify(q.patch, q.spec, q.native && nativeAvailable() ? 'native' : engine)
  } catch (e) { const x = e as Error & { status?: number | null; signal?: string | null }; r = { pass: false, error: `${x.message}${x.status != null ? ` status: ${x.status}` : ''}${x.signal ? ` signal: '${x.signal}'` : ''}` } } // 격리 엔진이 제한·충돌로 끊긴 까닭(종료 코드·신호)을 함께
  console.log(JSON.stringify(r)); process.exit('error' in r ? 2 : r.pass ? 0 : 1)
} else if (cmd === 'probe') {
  const patch = readFileSync(args[0]!, 'utf8'), probes = args.slice(2).map((p) => { const [path, o] = p.split(':'); return { id: p, path: path!, outlet: o ? +o : 0 } })
  const r = runPatch(patch, { seconds: +args[1]!, probes, engine })
  console.log(JSON.stringify(Object.fromEntries(Object.entries({ out0: r.out[0]!, ...r.probes }).map(([k, s]) => [k, { ...stats(s), dominantHz: r3(dominant(spectrum(s, r.sampleRate))?.hz ?? 0) }])), null, 1))
} else if (cmd === 'inspect') {
  const patch = readFileSync(args[0]!, 'utf8'), r = runPatch(patch, { seconds: 0.5, engine })
  console.log(JSON.stringify({ dspOrder: r.native ? { basis: '실제(계측)', order: r.native.dspOrder } : { basis: '재구성', order: dspOrderReconstructed(patch) },
    issues: lint(patch, r.log, r.graph), objects: measureObjects(patch, { seconds: 0.5 }).map((m) => ({ path: m.path, text: m.text, outlet: m.outlet, rms: r3(m.stats.rms), peak: r3(m.stats.peak), dc: r3(m.stats.dc), nan: m.stats.nan })),
    cpu: r.native ? cpuPerObject(r.native) : '네이티브 계측 주인에서만(--native)' }, null, 1))
} else if (cmd === 'report') {
  const nat = nativeAvailable(), rows: string[] = []
  rows.push(`엔진: wasm = app/src/worklets/pd/pd-lite.wasm(앱과 같은 파일) · native = ${nat ? '계측 주인(있음)' : '없음'} · 48kHz · 블록 64 · 오프라인`, '')
  rows.push('| 예제 | 의도 | wasm 판정 | 측정값(의도 검사) | 틀린 패치 → | native 판정 | DSP 순서 실제=재구성 |', '|---|---|---|---|---|---|---|')
  for (const e of EXAMPLES) {
    const a = verify(e.patch, e.spec), b = verify(e.wrong.patch, e.wrong.spec ?? e.spec)
    const n = nat ? verify(e.patch, e.spec, 'native') : null, nb = nat ? verify(e.wrong.patch, e.wrong.spec ?? e.spec, 'native') : null
    const ord = nat ? (JSON.stringify(runPatch(e.patch, { seconds: 0.05, engine: 'native' }).native!.dspOrder) === JSON.stringify(dspOrderReconstructed(e.patch)) ? `같음 (${dspOrderReconstructed(e.patch).join(',')})` : '다름') : '—'
    rows.push(`| ${e.name} | ${e.intent} | ${a.pass ? '통과' : '실패'} (${a.run.ms}ms, 그림 ${a.run.renders}) | ${fmt(a.verdicts[0]!.measured)} | ${e.wrong.why}: **${b.pass ? '통과(잘못)' : '실패'}** — ${b.verdicts[0]!.reason} | ${n ? `${n.pass ? '통과' : '실패'} / 틀린 것 ${nb!.verdicts[0]!.pass ? '통과(잘못)' : '실패'}` : '—'} | ${ord} |`)
  }
  rows.push('', '| 고장 패치 | 찾은 것(근거) |', '|---|---|')
  for (const [k, p] of Object.entries(BROKEN)) { const r = runPatch(p, { seconds: 0.05 }); rows.push(`| ${k} | ${lint(p, r.log, r.graph).map((i) => `${i.kind} @${i.path || '-'} ${i.kind === 'engine-error' ? `"${i.text}"` : ''}(${i.basis})`).join('; ')} |`) }
  if (nat) {
    const fb = EXAMPLES.find((e) => e.name === 'feedback')!, r = runPatch(fb.patch, { seconds: 1, engine: 'native', before: '__send trig bang;' }), c = cpuPerObject(r.native!)
    rows.push('', `객체별 CPU(실제 계측, feedback 예제 1초=${r.frames / 64}블록, 시간 재기 몫 ${r3(r.native!.timerOverheadNs / 2)}ns/호출 뺀 추정 · 전체 그리기 ${r3(r.native!.renderNs / 1e6)}ms(계측 포함) · RSS ${r.native!.rssKb.start}→${r.native!.rssKb.afterPatch}→${r.native!.rssKb.afterRender}kB):`, '', '| 상자 | ns/블록 | 몫 |', '|---|---|---|')
    for (const x of c) rows.push(`| ${x.path} ${x.text} | ${r3(x.nsPerBlock)} | ${Math.round(x.share * 100)}% |`)
  }
  console.log(rows.join('\n'))
} else { console.error('쓰기: verify|probe|inspect|report (파일 머리 주석)'); process.exit(2) }
