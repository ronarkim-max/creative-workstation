/**
 * PD-MCP-PORT-01 결과물 3 엔진 확인 — 객체 DB(integrations/pd-port/objects.json)를 진짜 Pd 엔진에 대 봄.
 *   node tools/pd-dsptest/verify-db.ts [--write]      (app/ 에서. --write면 objects.json·증거 파일을 고침)
 * 1) 입출구: Pd vanilla 대응마다 pd-serve(진짜 Pd 0.56.5, 앱과 같은 C) PROBE로 상자를 만들어 in/out 수·신호 여부 → DB와 맞대기.
 *    수가 같으면 io_basis = 'engine'(엔진으로 잰 값). 다르면 그대로 두고 차이를 증거에 적음(손으로 고칠 것).
 * 2) 예제: pd_fudi를 **글 그대로** 엔진에 넣음 → 상자 모두 ok·연결 수·로그 오류 없음(구조) → 소리(신호 출구가 있으면 dsptest wasm로
 *    끝 상자를 프로브, 필요하면 입력을 옆에 붙임 — 예제 글은 안 바꿈) → 의도 표(INTENT)에 있으면 측정값 판정.
 *    cyclone/ELSE 상자·파일·abstraction이 필요한 예제는 '엔진 없음/이유'로 남김(verified=false).
 * 패치·DB 밖 파일은 쓰지 않는다(--write일 때 objects.json과 integrations/pd-port/engine-check/db-engine-check.json만).
 */
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { stats } from './analysis.ts'
import { registerCheck, verify, type CheckSpec } from './checks.ts'

const HERE = dirname(fileURLToPath(import.meta.url)), ROOT = resolve(HERE, '../../..')
const DB = resolve(ROOT, 'integrations/pd-port/objects.json'), EVID = resolve(ROOT, 'integrations/pd-port/engine-check/db-engine-check.json')
const require = createRequire(import.meta.url)
// oxlint-disable-next-line no-explicit-any
const { PdServe } = require(resolve(ROOT, 'desktop/patch-control-pd.cjs')) as { PdServe: new () => any }
const r4 = (v: number) => Math.round(v * 1e4) / 1e4

/** 통계 검사(이 확인용): 신호의 dc/rms/peak가 기대값(±tol) */
registerCheck('stat', (c, x) => {
  const s = stats(x.sig(c.signal, c.skip)), tol = typeof c.tol === 'number' ? c.tol : 0.01, bad: string[] = []
  for (const k of ['dc', 'rms', 'peak'] as const) if (typeof c[k] === 'number' && Math.abs(s[k] - (c[k] as number)) > tol) bad.push(`${k} ${r4(s[k])} ≠ ${c[k]}`)
  if (s.nan || s.inf) bad.push(`NaN ${s.nan} Inf ${s.inf}`)
  return { pass: bad.length === 0, measured: { dc: r4(s.dc), rms: r4(s.rms), peak: r4(s.peak) }, reason: bad.length ? bad.join(' · ') : '기대값 안' }
})
registerCheck('finite', (c, x) => { const s = stats(x.sig(c.signal, c.skip)); const ok = !s.nan && !s.inf; return { pass: ok, measured: { rms: r4(s.rms), peak: r4(s.peak), dc: r4(s.dc), nan: s.nan }, reason: ok ? '유한(NaN·Inf 없음)' : 'NaN/Inf' } })

/** 의도 표 — Max 이름(id)별. sig: 끝 상자 프로브 't'에 검사 · feed: 끝 앞 첫 신호 입구에 붙일 입력 상자 글 · ctl: [r cw_in] → 상자0 → [s cw_out_o] 입력/기대 */
type Intent = { feed?: string; seconds?: number; checks?: CheckSpec[]; ctl?: { in: number; want: number } }
const S = (o: Omit<CheckSpec, 'kind' | 'signal'>): CheckSpec => ({ kind: 'stat', signal: 't', skip: 0.05, ...o })
const SINE = (hz: number, maxHarmDb = -40): CheckSpec => ({ kind: 'sine', signal: 't', hz, tolHz: 1, maxHarmDb })
const DOM = (hz: number): CheckSpec => ({ kind: 'sine', signal: 't', hz, tolHz: 1, maxHarmDb: 99 }) // 주 성분만(배음 허용 — 톱니·사각·삼각)
const INTENT: Record<string, Intent> = {
  'cycle~': { checks: [SINE(440), S({ rms: 0.0707, tol: 0.002 })] },
  'phasor~': { seconds: 4, checks: [S({ dc: 0.5, peak: 1, tol: 0.01, skip: 0 })] },
  'saw~': { checks: [DOM(110), S({ dc: 0, peak: 1, tol: 0.03 })] },
  'rect~': { checks: [DOM(220), S({ dc: -0.4, peak: 1, tol: 0.03 })] },
  'tri~': { checks: [DOM(220), S({ dc: 0, peak: 1, tol: 0.03 })] },
  'noise~': { checks: [S({ dc: 0, rms: 0.5774, tol: 0.02 })] },
  'sig~': { checks: [S({ dc: 0.5, tol: 1e-6 })] },
  '*~': { feed: 'osc~ 220', checks: [S({ rms: 0.3536, tol: 0.002 })] },
  '+~': { feed: 'osc~ 220', checks: [S({ dc: 0.5, rms: Math.sqrt(0.25 + 0.5), tol: 0.003 })] },
  '-~': { feed: 'osc~ 220', checks: [S({ dc: -0.5, tol: 0.003 })] },
  '/~': { feed: 'osc~ 220', checks: [S({ peak: 2, tol: 0.003 })] },
  'clip~': { feed: 'osc~ 220', checks: [S({ peak: 1, tol: 1e-6 })] },
  'tanh~': { feed: 'osc~ 220', checks: [S({ peak: Math.tanh(1), tol: 0.002 })] },
  'abs~': { feed: 'osc~ 220', checks: [S({ dc: 2 / Math.PI, tol: 0.003 })] },
  'sqrt~': { feed: 'sig~ 4', checks: [S({ dc: 2, tol: 0.01 })] },
  'mtof~': { feed: 'sig~ 69', checks: [S({ dc: 440, tol: 0.05 })] },
  'ftom~': { feed: 'sig~ 440', checks: [S({ dc: 69, tol: 0.01 })] },
  'biquad~': { feed: 'osc~ 220', checks: [S({ rms: 0.7071, tol: 0.002 })] },
  'onepole~': { feed: 'osc~ 5000', checks: [S({ rms: 0.7071 * 500 / Math.hypot(500, 5000), tol: 0.03 })] }, // 한 극 저역: 10배 위 ≈ −20dB(근사 허용 넓게)
  'delta~': { feed: 'osc~ 220', checks: [S({ peak: 2 * Math.sin(Math.PI * 220 / 48000), tol: 0.002 })] },
  'gen~': { feed: 'sig~ 1', checks: [S({ dc: 1, tol: 0.01 })] }, // y=0.1x+0.9y[-1] → 정상 상태 1
  // 제어(pd-serve LISTEN/TAKE): 수 하나 넣고 끝 출구 값
  '+': { ctl: { in: 5, want: 6 } }, '-': { ctl: { in: 5, want: 4 } }, '*': { ctl: { in: 5, want: 5 } }, '/': { ctl: { in: 5, want: 5 } },
  '%': { ctl: { in: 5, want: 0 } }, '>': { ctl: { in: 5, want: 1 } }, '<': { ctl: { in: 5, want: 0 } }, '==': { ctl: { in: 1, want: 1 } },
  '!=': { ctl: { in: 5, want: 1 } }, '>=': { ctl: { in: 1, want: 1 } }, '<=': { ctl: { in: 5, want: 0 } },
  mtof: { ctl: { in: 69, want: 440 } }, ftom: { ctl: { in: 440, want: 69 } }, clip: { ctl: { in: 5, want: 1 } }, int: { ctl: { in: 5.7, want: 5 } },
  float: { ctl: { in: 5, want: 5 } }, expr: { ctl: { in: 5, want: 10 } }, if: { ctl: { in: 5, want: 1 } }, scale: { ctl: { in: 127, want: 1 } },
  change: { ctl: { in: 5, want: 5 } }, line: { ctl: { in: 5, want: 5 } }, zl: { ctl: { in: 5, want: 1 } }, unpack: { ctl: { in: 5, want: 5 } },
}

const NO_ENGINE = /(^|\s)(cyclone|else)\//
const fill = (tpl: string, args: { name: string; type?: string; default?: unknown }[]) =>
  tpl.replace(/\{([^}]+)\}/g, (_, n: string) => { const a = args.find((x) => x.name === n); return a && a.default !== undefined && a.default !== null ? String(a.default) : a?.type === 'symbol' || /name|buffer|table/.test(n) ? 'cwtest' : '' }).replace(/\s+/g, ' ').trim()
/** 템플릿이 상자 하나 글인가(설명 글 '(+ …)'·'a + b' 꼴은 아님) */
const singleBox = (t: string) => !/[()]|\s\+\s/.test(t) || /^expr/.test(t)
const stmts = (f: string) => f.split('\n').map((s) => s.trim()).filter(Boolean)
const commit = () => execFileSync('git', ['-C', ROOT, 'rev-parse', '--short', 'HEAD']).toString().trim()

// oxlint-disable-next-line no-explicit-any
type Any = any
async function main() {
  const write = process.argv.includes('--write'), db = JSON.parse(readFileSync(DB, 'utf8')) as Any, head = commit()
  const pd = new PdServe(), empty = await pd.save()
  const reset = async () => { await pd.load('pd-canvas', empty); await pd.log() }
  const evid: Any[] = [], t0 = performance.now()
  for (const o of db.objects) {
    const row: Any = { id: o.id, match: o.match, vanilla: o.pd.vanilla }
    // 1) 입출구
    if (o.pd.vanilla && o.pd.text && !NO_ENGINE.test(o.pd.text) && singleBox(o.pd.text)) {
      const text = fill(o.pd.text, o.max.args ?? [])
      const canon = /^(floatatom|symbolatom|msg)\b/.test(text) // obj가 아닌 상자 꼴 → CANON(그 꼴로 만들어 봄)
      const g = (canon ? JSON.parse(await pd.text('CANON', text === 'msg' ? 'msg 0' : text)) : await pd.probe(text)).objects[0]
      row.io = { text, ok: g.ok, in: g.in, out: g.out, sigin: g.sigin, sigout: g.sigout, dbIn: o.pd.inlets?.length ?? null, dbOut: o.pd.outlets?.length ?? null }
      const sigDb = (a: Any[] | null) => (a ?? []).map((x: Any) => (String(x.type).startsWith('signal') ? 1 : 0))
      row.io.filled = g.ok === 1 && o.pd.inlets == null && o.pd.outlets == null // DB에 Pd 입출구가 비어 있었음 → 엔진 값으로 채움
      row.io.match = g.ok === 1 && (row.io.filled || (row.io.dbIn === g.in && row.io.dbOut === g.out))
      row.io.sigDiff = g.ok === 1 && !row.io.filled && (JSON.stringify(sigDb(o.pd.inlets)) !== JSON.stringify(g.sigin) || JSON.stringify(sigDb(o.pd.outlets)) !== JSON.stringify(g.sigout))
      if (write && row.io.filled) {
        const mk = (sig: number[], dir: string) => sig.map((v, k) => ({ type: v ? 'signal/float' : 'any', role: `${dir} ${k} (엔진으로 잰 수·신호 여부 — 역할 글은 미기입)` }))
        o.pd.inlets = mk(g.sigin, '입구'); o.pd.outlets = mk(g.sigout, '출구')
      }
      if (write && row.io.match) o.io_basis = 'engine'
    } else row.io = { skipped: o.pd.vanilla ? `템플릿이 vanilla가 아님(${o.pd.text})` : '엔진 없음 — vanilla 대응 없음(cyclone/ELSE만 또는 none: 앱·VM Pd에 그 라이브러리가 없음)' }
    // 2) 예제
    row.examples = []
    for (const e of o.examples) {
      const ex: Any = { desc: e.desc }
      if (NO_ENGINE.test(e.pd_fudi)) { ex.result = 'no-engine'; ex.why = '엔진 없음 — cyclone/ELSE 상자(앱 wasm·VM pd-serve에 그 라이브러리를 함께 빌드하지 않음, PC 설치는 승인 대상)' }
      else {
        await reset()
        const ss = stmts(e.pd_fudi), nConn = ss.filter((s) => s.startsWith('connect ')).length
        await pd.fudi(ss.map((s) => `__send pd-canvas ${s.replace(/;$/, '')};`).join('\n'))
        const g = await pd.graph(), log = (await pd.log()).trim()
        const failed = g.objects.filter((b: Any) => b.ok === 0).map((b: Any) => b.text)
        ex.structure = { boxes: g.objects.length, failed, connections: g.connections.length, wantConnections: nConn, log: log.split('\n').filter((l: string) => /error|couldn't|no such|bad|failed|no method/i.test(l)).slice(0, 3) }
        const structOk = failed.length === 0 && g.connections.length === nConn && ex.structure.log.length === 0
        const it = INTENT[o.id]
        if (!structOk && failed.some((t: string) => /^clone /.test(t))) { ex.result = 'needs-file'; ex.why = `abstraction 파일 필요(예제 글에 voice.pd가 없음 — ${failed.join(', ')}). 9절 폴리포닉 과제에서 abstraction을 만들어 따로 확인` }
        else if (!structOk) { ex.result = 'fail'; ex.why = failed.length ? `만들지 못한 상자: ${failed.join(', ')}` : ex.structure.log[0] ?? `연결 ${g.connections.length}/${nConn}` }
        else if (it?.ctl) {
          // 제어: [r cw_in] → 상자 0 왼쪽 입구 · 끝 상자(번호 큰 것) 출구 0 → [s cw_out_o]
          const n = g.objects.length, last = n - 1
          await pd.fudi(`__send pd-canvas obj 300 10 r cw_in;\n__send pd-canvas obj 300 200 s cw_out_o;\n__send pd-canvas connect ${n} 0 0 0;\n__send pd-canvas connect ${last} 0 ${n + 1} 0;`)
          await pd.listen('cw_out_o'); await pd.take(); await pd.setFloat('cw_in', it.ctl.in)
          const got = (await pd.take()).cw_out_o
          ex.intent = { in: it.ctl.in, want: it.ctl.want, got }
          ex.result = got !== undefined && Math.abs(got - it.ctl.want) < 1e-4 ? 'intent' : 'fail'
          if (ex.result === 'fail') ex.why = `의도 ${it.ctl.in} → ${it.ctl.want} 이어야 하는데 ${got}`
        } else {
          const sigBoxes = g.objects.filter((b: Any) => b.sigout?.some((v: number) => v)).map((b: Any) => b.i)
          if (!sigBoxes.length) { ex.result = 'structure'; ex.why = '제어 상자 — 엔진에서 만들어지고 연결·로그 정상(의도 측정 표 없음)' }
          else {
            const tgt = Math.max(...sigBoxes), n = g.objects.length
            let patch = ss.join('\n')
            if (it?.feed) {
              const into = new Set(g.connections.map((c: number[]) => `${c[2]}:${c[3]}`))
              const dst = g.objects.find((b: Any) => b.sigin?.[0] && !into.has(`${b.i}:0`))
              if (dst) patch += `\nobj 300 10 ${it.feed};\nconnect ${n} 0 ${dst.i} 0;`
            }
            const spec = { seconds: it?.seconds ?? 1, probes: [{ id: 't', path: String(tgt), outlet: 0 }], checks: it?.checks ?? [{ kind: 'finite', signal: 't' }] }
            const v = verify(patch, spec)
            ex.signal = { probe: tgt, feed: it?.feed ?? null, verdicts: v.verdicts.map((d) => ({ kind: d.kind, pass: d.pass, measured: d.measured, reason: d.reason })) }
            ex.result = v.pass ? (it?.checks ? 'intent' : 'signal-finite') : 'fail'
            if (!v.pass) ex.why = v.verdicts.filter((d) => !d.pass).map((d) => d.reason).join(' · ')
          }
        }
      }
      row.examples.push(ex)
      if (write) {
        const ok = ['intent', 'signal-finite', 'structure'].includes(ex.result)
        e.verified = ok
        if (ok) { e.verified_by = `pd-serve(Pd 0.56.5 f009fd8, 앱과 같은 C)+dsptest wasm · 저장소 ${head} · ${ex.result === 'intent' ? '의도 측정 통과' : ex.result === 'signal-finite' ? '구조+신호 유한(의도 측정 표 없음)' : '구조만(제어 상자)'} · 증거 integrations/pd-port/engine-check/db-engine-check.json#${o.id}`; e.verified_level = ex.result }
        else { delete e.verified_by; delete e.verified_level; e.engine_note = ex.result === 'no-engine' ? '엔진 없음(cyclone/ELSE)' : ex.result === 'needs-file' ? ex.why : `엔진 실패: ${ex.why}` }
        if (ok) delete e.engine_note
      }
    }
    evid.push(row)
  }
  await pd.close()
  const ms = Math.round(performance.now() - t0)
  const exs = evid.flatMap((r) => r.examples), count = (k: string) => exs.filter((x: Any) => x.result === k).length
  const ios = evid.filter((r) => r.io && !r.io.skipped)
  const summary = { engine: 'pd-serve Pd 0.56.5 f009fd8 + libpd ba0dc63 (VM Linux) · 신호 = dsptest wasm(app/src/worklets/pd/pd-lite.wasm, 같은 C)', commit: head, ms,
    io: { probed: ios.length, created: ios.filter((r) => r.io.ok === 1).length, countMatch: ios.filter((r) => r.io.match && !r.io.filled).length, filledFromEngine: ios.filter((r) => r.io.filled).length, countMismatch: ios.filter((r) => r.io.ok === 1 && !r.io.match).map((r) => `${r.id}(${r.io.text}: 엔진 ${r.io.in}/${r.io.out} DB ${r.io.dbIn}/${r.io.dbOut})`), notCreated: ios.filter((r) => r.io.ok !== 1).map((r) => `${r.id}(${r.io.text})`), sigDiff: ios.filter((r) => r.io.sigDiff).map((r) => r.id), skipped: evid.length - ios.length },
    examples: { total: exs.length, intent: count('intent'), signalFinite: count('signal-finite'), structure: count('structure'), noEngine: count('no-engine'), needsFile: count('needs-file'), fail: count('fail'), failed: evid.flatMap((r) => r.examples.filter((x: Any) => x.result === 'fail').map((x: Any) => `${r.id}: ${x.why}`)) } }
  if (write) {
    db.engine_check = { at: new Date().toISOString(), commit: head, summary: `엔진 확인: 입출구 DB와 일치 ${summary.io.countMatch}·엔진 값으로 채움 ${summary.io.filledFromEngine}/${summary.io.probed}(io_basis=engine) · 예제 의도 ${summary.examples.intent}·신호 ${summary.examples.signalFinite}·구조 ${summary.examples.structure}·엔진 없음 ${summary.examples.noEngine}·파일 필요 ${summary.examples.needsFile}·실패 ${summary.examples.fail}`, evidence: 'integrations/pd-port/engine-check/db-engine-check.json' }
    writeFileSync(DB, JSON.stringify(db, null, 1) + '\n')
    mkdirSync(dirname(EVID), { recursive: true }); writeFileSync(EVID, JSON.stringify({ summary, objects: evid }, null, 1) + '\n')
  }
  console.log(JSON.stringify(summary, null, 1))
}
await main()
