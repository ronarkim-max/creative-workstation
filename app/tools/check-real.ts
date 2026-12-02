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
 * FX-15 3차: 보고서 JSON이 깨지면 그 이유를 최종 실패로 적는다(예전 성공이 남지 않게).
 * FX-15 6차: 같은 보고서 경로를 두 실행이 함께 쓰지 않게 커널 잠금(flock — tools/real-lock.ts): 잡혀 있으면 종료 3 · flock이 없으면 종료 4(안 돌림).
 */
import { existsSync, mkdirSync, openSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { BUSY, BUSY_MSG, NO_FLOCK, checkDir, flockBin, lockFile } from './real-lock.ts'
import { spawnSync } from 'node:child_process'
import { dirname, join, resolve } from 'node:path'

/** playwright cli(node_modules/@playwright/test/cli.js — npx를 거치지 않고 node로 바로) */
export const PW_CLI = resolve(new URL('..', import.meta.url).pathname, 'node_modules/@playwright/test/cli.js')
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
  // 8차(Codex 6차): npx(npm exec)는 자식 playwright에 잠금 fd를 물려주지 않음(실측 — npm exec만 쥐고 playwright 프로세스엔 없음) → playwright cli를 node로 바로 띄움.
  // CW_REAL_PW_CONFIG: 설정 바꾸기(잠금 시험용 — 평소엔 없음). 보고 = 설정의 list + .check/e2e-blend-real.json
  const pw = [env.CW_NODE_BIN ?? process.execPath, PW_CLI, 'test', '-c', env.CW_REAL_PW_CONFIG ?? 'playwright.blend-real.config.ts']
  return { run: true, why: [], cmd: env.DISPLAY ? pw : [xvfb!, '-a', '-s', '-screen 0 1920x1200x24', ...pw] }
}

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

/** 보고서를 읽음 — 이번에 새로 생겼고 JSON이 온전할 때만. 아니면 그 이유를 최종 실패 한 줄로(예전 성공이 남지 않게 실패로 적힘) */
export function readReport(file: string, started: number): ReturnType<typeof outcomesOf> {
  const none = (why: string) => ({ failed: [why], flaky: [] as string[], skipped: [] as string[], passed: 0 })
  if (!existsSync(file) || statSync(file).mtimeMs < started - 1000) return none('이번 실행의 결과 파일(.check/e2e-blend-real.json)이 생기지 않음')
  try { return outcomesOf(JSON.parse(readFileSync(file, 'utf8')) as { suites?: PwSuite[] }) }
  catch (e) { return none(`결과 파일(.check/e2e-blend-real.json)을 읽지 못함 — JSON 깨짐(${(e as Error).message})`) }
}
/** passed.json에 `real`을 적음. 그 파일이 깨졌으면 예전 내용 없이 real만(깨진 파일이 예전 성공으로 읽히지 않게 — 이유를 남김) */
/** key: 'real' = 묶음 전체로 돈 결과만(하루 끝 판정이 봄) · 'realSubset' = 일부만(-- 이름) · 'realNotRun' = 환경이 없어 안 돌림 — 7차: 일부·안 돌림이 전체 결과를 덮지 않게 */
export function recordReal(passed: string, real: Record<string, unknown>, at = new Date().toISOString(), key: 'real' | 'realSubset' | 'realNotRun' = 'real') {
  mkdirSync(dirname(passed), { recursive: true })
  let cur: Record<string, unknown> = {}
  if (existsSync(passed)) { try { cur = JSON.parse(readFileSync(passed, 'utf8')) as Record<string, unknown> } catch { cur = { broken: `passed.json이 깨져 있어 예전 기록을 버림(${at})` } } }
  writeFileSync(passed, JSON.stringify({ ...cur, [key]: { ...real, at } }, null, 1) + '\n')
}
/**
 * 한 번 돌리기(옛 보고서 지움 → 돌림 → 이번 보고서만 읽음 → 기록) — **잠금은 부르는 쪽**(main이 flock 안에서 부름: tools/real-lock.ts). spawn은 시험에서 바꿔 끼움. 돌려줌 = 0 통과 · 1 실패.
 */
export function runReal(o: { check: string; cmd: string[]; only: string[]; tree: string; spawn: (cmd: string, args: string[]) => number | null; log?: (s: string) => void; now?: () => number }): number {
  const log = o.log ?? console.log, now = o.now ?? Date.now
  const file = join(o.check, 'e2e-blend-real.json'), passed = join(o.check, 'passed.json')
  {
    // 옛 보고서를 새 실행 결과로 읽지 않게: 돌리기 전에 지우고, 끝난 뒤 이번에 새로 생겼는지 확인
    const started = now()
    rmSync(file, { force: true })
    const status = o.spawn(o.cmd[0]!, [...o.cmd.slice(1), ...o.only])
    const out = readReport(file, started)
    const ok = realOk(status, out), only = o.only
    recordReal(passed, { ran: true, ok, tree: o.tree, exit: status, ...(only.length ? { subset: only } : {}), passed: out.passed, failed: out.failed.length, flaky: out.flaky.length, skipped: out.skipped.length, failedTests: out.failed, flakyTests: out.flaky, skippedTests: out.skipped }, undefined, only.length ? 'realSubset' : 'real')
    log(`진짜 종단 묶음${only.length ? `(일부: ${only.join(' ')})` : ''}: ${ok ? '통과' : '실패'} — 통과 ${out.passed} · 최종 실패 ${out.failed.length} · 재시도 통과 ${out.flaky.length}${out.flaky.length ? '(통과로 세지 않음)' : ''} · 스스로 건너뜀 ${out.skipped.length}${out.skipped.length ? '(통과로 세지 않음)' : ''} · 종료 ${status}`)
    for (const f of out.failed) log(`  ✘ ${f}`)
    for (const f of out.flaky) log(`  ~ ${f}(재시도 통과)`)
    for (const f of out.skipped) log(`  - ${f}(건너뜀)`)
    return ok ? 0 : 1
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const app = resolve(new URL('..', import.meta.url).pathname), check = checkDir(), passed = resolve(check, 'passed.json')
  const plan = realPlan(process.env, existsSync)
  // 6차: 돌리기(옛 보고서 지우기 포함) 전체를 커널 잠금 안에서. 잠금 파일을 열어 그 fd를 `flock -n 3`에 넘겨 잠금(flock(2)은 열린 파일 설명에 붙음 —
  // flock 프로세스가 끝나도 이 node의 fd가 쥠) → playwright(그 node 프로세스 — npx·xvfb-run을 거쳐도: 8차 시험)에도 같은 fd를 넘겨, 이 node가 죽어도 묶음이 끝날 때까지 잡혀 있음. 안 돌릴 때(plan · 환경 없음)는 잠그지 않음
  let lockFd: number | null = null
  if (plan.run && !process.argv.includes('--plan')) {
    const fl = flockBin()
    if (!fl) { console.log(`check:real: ${NO_FLOCK}`); process.exit(4) }
    mkdirSync(check, { recursive: true })
    lockFd = openSync(lockFile(), 'a')
    const r = spawnSync(fl, ['-n', '-E', String(BUSY), '3'], { stdio: ['ignore', 'inherit', 'inherit', lockFd] })
    if (r.status === BUSY) { console.log(`check:real: ${BUSY_MSG}(이번 실행은 아무것도 지우거나 기록하지 않음)`); process.exit(3) }
    if (r.status !== 0) { console.log(`check:real: flock이 잠그지 못함(종료 ${r.status}) — 돌리지 않음`); process.exit(4) }
  }
  if (!plan.run) {
    console.log(`진짜 종단 묶음(playwright.blend-real.config.ts): 안 돌림 — ${plan.why.join(' · ')}`)
    console.log('  (건너뜀이 아님: 이 기계에서 진짜 Electron·bpy 시험은 한 개도 확인되지 않았어요)')
    if (!process.argv.includes('--plan')) recordReal(passed, { ran: false, why: plan.why }, undefined, 'realNotRun')
    process.exit(2)
  }
  if (process.argv.includes('--plan')) { console.log(`진짜 종단 묶음: 돌림 — ${plan.cmd!.join(' ')}`); process.exit(0) }
  const dd = process.argv.indexOf('--'), only = dd >= 0 ? process.argv.slice(dd + 1) : []
  if (badArgs(only).length) { console.log(`check:real -- 뒤에는 시험 이름 거르개만: ${badArgs(only).join(' ')} 거절`); process.exit(2) }
  const { contentTree } = await import('./passed.ts')
  process.exit(runReal({ check, cmd: plan.cmd!, only, tree: contentTree(), spawn: (c, a) => spawnSync(c, a, { cwd: app, stdio: ['inherit', 'inherit', 'inherit', lockFd!] }).status })) // 잠금 fd(3)를 playwright에 물려줌 — globalSetup은 그 fd가 이 잠금 파일이고 그 fd로 잠겨 있는지 스스로 확인(8차: 환경 변수 CW_REAL_LOCKED를 믿지 않음)
}
