/**
 * FX-14(W1 11-26) 진짜 종단 묶음(`playwright.blend-real.config.ts` — 묶인 앱 Electron + 진짜 Blender(bpy) + 진짜 음악 엔진)을 하루 끝 검사(CHECK-BATCH-01)에 넣는 길.
 * `npm run check`(가짜 다리)에는 없어서 11-22 이후 이 묶음의 실패(H-D1·H-D2)가 '전체 검사 통과' 보고에 안 잡혔다(SURVEY_D_H H-D3).
 *
 *   node tools/check-real.ts          — 돌릴 수 있으면 묶음 전체를 돌리고 .check/passed.json의 `real`에 결과를 적는다
 *   node tools/check-real.ts --plan   — 돌릴지·왜 안 돌리는지만
 *   node tools/check-real.ts -- <이름…> — 묶음의 일부만(시험 이름 거르개만 — '-'로 시작하는 선택지는 거절) · 기록에 subset으로 남아 '묶음 전체 통과'로 읽히지 않음
 *
 * 필요한 것: CW_ELECTRON_LINUX_DIR(공식 electron 리눅스 판을 푼 폴더 — 안에 `electron`) · CW_BLENDER_SIDECAR(bpy가 깔린 python) · 화면(DISPLAY 또는 xvfb-run).
 * 하나라도 없으면 **'건너뜀'이 아니라 '안 돌림'**으로 이유를 적고 끝낸다(종료 코드 2 — 통과(0)·실패(1)와 구별). 시험 하나하나를 skip으로 남기지 않는다.
 * 묶음 안 시험이 스스로 skip하거나 재시도로 통과하면 '통과'로 세지 않고 따로 적는다(ok=false). 돌리기 전에 옛 보고서를 지우고 새로 생겼는지 확인한다.
 */
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { join, resolve } from 'node:path'

export interface RealPlan { run: boolean; why: string[]; cmd?: string[] }

/** 환경으로 돌릴 수 있는지 정함(순수 — 시험용). has = 파일이 있나 */
export function realPlan(env: Record<string, string | undefined>, has: (p: string) => boolean): RealPlan {
  const why: string[] = []
  const el = env.CW_ELECTRON_LINUX_DIR, py = env.CW_BLENDER_SIDECAR
  if (!el) why.push('CW_ELECTRON_LINUX_DIR 없음(공식 electron 리눅스 판을 푼 폴더)')
  else if (!has(join(el, 'electron'))) why.push(`CW_ELECTRON_LINUX_DIR=${el} 안에 electron 실행 파일이 없음`)
  if (!py) why.push('CW_BLENDER_SIDECAR 없음(bpy가 깔린 python)')
  else if (!has(py)) why.push(`CW_BLENDER_SIDECAR=${py} 파일이 없음`)
  const xvfb = ['/usr/bin/xvfb-run', '/usr/local/bin/xvfb-run'].find(has)
  if (!env.DISPLAY && !xvfb) why.push('화면 없음(DISPLAY도 xvfb-run도 없음)')
  if (why.length) return { run: false, why }
  const pw = ['npx', 'playwright', 'test', '-c', 'playwright.blend-real.config.ts'] // 보고 = 설정의 list + .check/e2e-blend-real.json
  return { run: true, why: [], cmd: env.DISPLAY ? pw : [xvfb!, '-a', '-s', '-screen 0 1920x1200x24', ...pw] }
}

interface PwStats { expected: number; unexpected: number; skipped: number; flaky: number; duration: number }
interface PwSpec { title: string; file: string; tests: { results: { status: string }[] }[] }
interface PwSuite { specs?: PwSpec[]; suites?: PwSuite[] }
/**
 * 보고서에서 시험마다 마지막 시도로 나눔: failed = 마지막 시도도 통과 못 함(최종 실패) · flaky = 앞 시도는 실패했지만 다시 해서 통과(재시도 통과 — 따로 적고 ok로 세지 않음) ·
 * skipped = 스스로 건너뜀. 이름은 '파일 › 제목'.
 */
export function outcomesOf(report: { suites?: PwSuite[] }): { failed: string[]; flaky: string[]; skipped: string[]; passed: number } {
  const out = { failed: [] as string[], flaky: [] as string[], skipped: [] as string[], passed: 0 }
  const walk = (s: PwSuite) => {
    for (const sp of s.specs ?? []) for (const t of sp.tests) {
      const rs = t.results, last = rs.at(-1)?.status, name = `${sp.file} › ${sp.title}`
      if (!last) out.failed.push(`${name}(결과 없음)`)
      else if (last === 'skipped') out.skipped.push(name)
      else if (last !== 'passed') out.failed.push(name)
      else if (rs.some((r) => r.status !== 'passed')) out.flaky.push(name)
      else out.passed++
    }
    for (const c of s.suites ?? []) walk(c)
  }
  for (const s of report.suites ?? []) walk(s)
  return out
}
/** ok = 시험이 실제로 돌았고(통과 ≥ 1) 최종 실패·재시도 통과·건너뜀이 모두 0 · 종료 코드 0 */
export const realOk = (status: number | null, o: ReturnType<typeof outcomesOf>) => status === 0 && o.passed > 0 && !o.failed.length && !o.flaky.length && !o.skipped.length
/** `--` 뒤에 줄 수 있는 것: 시험 이름 거르개만('-'로 시작하는 playwright 선택지는 거절 — 보고서를 안 쓰는 --list 같은 것이 옛 결과를 새 것처럼 보이게 하지 않게) */
export const badArgs = (only: string[]) => only.filter((a) => a.startsWith('-'))

if (import.meta.url === `file://${process.argv[1]}`) {
  const app = resolve(new URL('..', import.meta.url).pathname), check = resolve(app, '.check'), passed = resolve(check, 'passed.json')
  const plan = realPlan(process.env, existsSync)
  const record = (real: Record<string, unknown>) => {
    mkdirSync(check, { recursive: true })
    const cur = existsSync(passed) ? JSON.parse(readFileSync(passed, 'utf8')) as Record<string, unknown> : {}
    writeFileSync(passed, JSON.stringify({ ...cur, real: { ...real, at: new Date().toISOString() } }, null, 1) + '\n')
  }
  if (!plan.run) {
    console.log(`진짜 종단 묶음(playwright.blend-real.config.ts): 안 돌림 — ${plan.why.join(' · ')}`)
    console.log('  (건너뜀이 아님: 이 기계에서 진짜 Electron·bpy 시험은 한 개도 확인되지 않았어요)')
    if (!process.argv.includes('--plan')) record({ ran: false, why: plan.why })
    process.exit(2)
  }
  if (process.argv.includes('--plan')) { console.log(`진짜 종단 묶음: 돌림 — ${plan.cmd!.join(' ')}`); process.exit(0) }
  const { contentTree } = await import('./passed.ts')
  const tree = contentTree()
  const dd = process.argv.indexOf('--'), only = dd >= 0 ? process.argv.slice(dd + 1) : []
  if (badArgs(only).length) { console.log(`check:real -- 뒤에는 시험 이름 거르개만: ${badArgs(only).join(' ')} 거절`); process.exit(2) }
  // 옛 보고서를 새 실행 결과로 읽지 않게: 돌리기 전에 지우고, 끝난 뒤 이번에 새로 생겼는지 확인
  const file = resolve(check, 'e2e-blend-real.json'), started = Date.now()
  rmSync(file, { force: true })
  const r = spawnSync(plan.cmd![0]!, [...plan.cmd!.slice(1), ...only], { cwd: app, stdio: 'inherit', env: process.env })
  const fresh = existsSync(file) && statSync(file).mtimeMs >= started - 1000
  const rep = fresh ? JSON.parse(readFileSync(file, 'utf8')) as { stats: PwStats; suites?: PwSuite[] } : null
  const o = rep ? outcomesOf(rep) : { failed: ['이번 실행의 결과 파일(.check/e2e-blend-real.json)이 생기지 않음'], flaky: [], skipped: [], passed: 0 }
  const ok = realOk(r.status, o)
  record({ ran: true, ok, tree, exit: r.status, ...(only.length ? { subset: only } : {}), passed: o.passed, failed: o.failed.length, flaky: o.flaky.length, skipped: o.skipped.length, failedTests: o.failed, flakyTests: o.flaky, skippedTests: o.skipped })
  console.log(`진짜 종단 묶음${only.length ? `(일부: ${only.join(' ')})` : ''}: ${ok ? '통과' : '실패'} — 통과 ${o.passed} · 최종 실패 ${o.failed.length} · 재시도 통과 ${o.flaky.length}${o.flaky.length ? '(통과로 세지 않음)' : ''} · 스스로 건너뜀 ${o.skipped.length}${o.skipped.length ? '(통과로 세지 않음)' : ''} · 종료 ${r.status}`)
  for (const f of o.failed) console.log(`  ✘ ${f}`)
  for (const f of o.flaky) console.log(`  ~ ${f}(재시도 통과)`)
  for (const f of o.skipped) console.log(`  - ${f}(건너뜀)`)
  process.exit(ok ? 0 : 1)
}
