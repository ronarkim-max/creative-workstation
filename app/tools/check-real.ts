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
 * FX-15 3차: 보고서 JSON이 깨지면 그 이유를 최종 실패로 적는다(예전 성공이 남지 않게) · 같은 보고서 경로를 두 실행이 함께 쓰지 않게 잠금(종료 3).
 */
import { existsSync, linkSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { dirname, join, resolve } from 'node:path'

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
export function recordReal(passed: string, real: Record<string, unknown>, at = new Date().toISOString()) {
  mkdirSync(dirname(passed), { recursive: true })
  let cur: Record<string, unknown> = {}
  if (existsSync(passed)) { try { cur = JSON.parse(readFileSync(passed, 'utf8')) as Record<string, unknown> } catch { cur = { broken: `passed.json이 깨져 있어 예전 기록을 버림(${at})` } } }
  writeFileSync(passed, JSON.stringify({ ...cur, real: { ...real, at } }, null, 1) + '\n')
}
/**
 * 같은 보고서 경로를 두 check:real이 함께 쓰지 않게 잠금(`.check/e2e-blend-real.lock`). 돌려준 함수 = 풀기 · null = 못 잡음(다른 실행이 잡고 있음).
 * FX-15 4차(Codex 3차: 'wx'로 빈 파일을 만든 뒤 PID를 쓰는 사이에 남이 빈 파일을 죽은 잠금으로 보고 지울 수 있었음):
 *  - 잡기 = 패(`<pid>:<무작위>`)를 다 쓴 임시 파일을 만들고 `link`로 잠금 이름에 붙임 — 붙는 순간 내용이 다 있음(원자적) · 이미 있으면 EEXIST.
 *  - 남의 잠금: 패를 못 읽으면(빈 파일·쓰는 중 — 옛 판이나 바깥이 만든 것) 만든 지 STALE_MS 안이면 잡힌 것으로 봄 · 패의 프로세스가 살아 있으면 잡힌 것.
 *  - 죽은 잠금 걷기는 한 번에 하나만(`.reclaim`도 같은 link 잠금) — 걷기(본 잠금·죽은 .reclaim 둘 다)는 removeIfStill: rename으로 옮긴 뒤 다시 확인하고 지움, 남의 새 것이면 제자리로(5차).
 *  - 남은 틈: 돌려놓기(link)와 또 다른 실행의 잡기가 같은 순간이면 'lost' — 옮겨진 쪽은 held()로 알고 runReal은 기록하지 않음(종료 3).
 *  - 풀기는 잠금이 내 패일 때만.
 */
export const STALE_MS = 10_000
const tokenPid = (t: string) => { const m = /^(\d+):[\w-]+$/.exec(t.trim()); return m ? Number(m[1]) : null }
function linkNew(target: string, token: string): boolean {
  const tmp = `${target}.${token.replace(/[^\w-]/g, '_')}.tmp`
  writeFileSync(tmp, token)
  try { linkSync(tmp, target); return true } catch (e) { if ((e as NodeJS.ErrnoException).code === 'EEXIST') return false; throw e } finally { rmSync(tmp, { force: true }) }
}
/** 읽기 — 없으면 null(그 밖의 읽기 오류는 던짐: 권한·입출력 오류를 '다른 실행이 잡음'으로 보이지 않게 — Codex 4차) */
const readOr = (f: string) => { try { return readFileSync(f, 'utf8') } catch (e) { if ((e as NodeJS.ErrnoException).code === 'ENOENT') return null; throw e } }
const ageOf = (f: string, now: number) => { try { return now - statSync(f).mtimeMs } catch (e) { if ((e as NodeJS.ErrnoException).code === 'ENOENT') return null; throw e } }
/** 남의 잠금 f가 죽었나(패의 프로세스가 없음 · 패를 못 읽는데 오래됨). 돌려줌: 'held' | 'dead' | 'gone'(그새 없어짐) — 본 내용과 함께 */
function judge(f: string, alive: (pid: number) => boolean, now: number): { v: 'held' | 'dead' | 'gone'; seen: string } {
  const seen = readOr(f); if (seen === null) return { v: 'gone', seen: '' }
  const pid = tokenPid(seen)
  if (pid === null) { const age = ageOf(f, now); return { v: age === null ? 'gone' : age < STALE_MS ? 'held' : 'dead', seen } }
  return { v: alive(pid) ? 'held' : 'dead', seen }
}
/**
 * f가 아까 본 죽은 패(seen) 그대로일 때만 걷음(5차 — Codex 4차: 다시 읽기와 지우기 사이에 남이 새로 잡은 것을 지울 수 있었음):
 * rename으로 내 이름(`.gone.<패>`)으로 옮김(원자적 — 옮긴 것은 이제 남이 못 건드림) → 옮긴 것을 다시 읽어 seen이면 지움 ·
 * 아니면(그새 남이 걷고 새로 잡은 살아 있는 것) link로 제자리에 돌려놓음(그 이름이 비어 있을 때만 — 덮지 않음).
 * 돌려놓기마저 못 하면(그 틈에 또 다른 실행이 그 이름을 잡음) 'lost' — 옮겨진 쪽은 held()로 잃은 것을 앎(runReal이 기록 전에 확인).
 */
function removeIfStill(f: string, seen: string, token: string, hook?: (f: string) => void): 'removed' | 'restored' | 'lost' | 'gone' {
  const moved = `${f}.gone.${token.replace(/[^\w-]/g, '_')}`
  hook?.(f)
  try { renameSync(f, moved) } catch (e) { if ((e as NodeJS.ErrnoException).code === 'ENOENT') return 'gone'; throw e }
  const got = readOr(moved)
  if (got === seen) { rmSync(moved, { force: true }); return 'removed' }
  try { linkSync(moved, f); return 'restored' } catch (e) { if ((e as NodeJS.ErrnoException).code === 'EEXIST') return 'lost'; throw e } finally { rmSync(moved, { force: true }) }
}
export type Lock = (() => void) & { held: () => boolean }
export function takeLock(lock: string, pid = process.pid, alive: (pid: number) => boolean = isAlive, now: () => number = Date.now, hooks: { beforeRemove?: (f: string) => void } = {}): Lock | null {
  mkdirSync(dirname(lock), { recursive: true })
  const token = `${pid}:${randomUUID()}`
  const held = () => readOr(lock) === token
  const release = Object.assign(() => { if (held()) rmSync(lock, { force: true }) }, { held })
  for (let i = 0; i < 3; i++) {
    if (linkNew(lock, token)) return held() ? release : null
    const j = judge(lock, alive, now())
    if (j.v === 'held') return null
    if (j.v === 'gone') continue
    // 죽은 잠금 걷기 — 걷는 이는 한 번에 하나(.reclaim도 link 잠금) · 걷기는 removeIfStill(옮기고 다시 확인)
    const rc = `${lock}.reclaim`
    if (!linkNew(rc, token)) { const r = judge(rc, alive, now()); if (r.v === 'dead') removeIfStill(rc, r.seen, token, hooks.beforeRemove); return null }
    try { removeIfStill(lock, j.seen, token, hooks.beforeRemove) } finally { if (readOr(rc) === token) rmSync(rc, { force: true }) }
  }
  return null
}
function isAlive(pid: number) { try { process.kill(pid, 0); return true } catch (e) { return (e as NodeJS.ErrnoException).code === 'EPERM' } }

/**
 * 한 번 돌리기(잠금 → 옛 보고서 지움 → 돌림 → 이번 보고서만 읽음 → 기록). spawn은 시험에서 바꿔 끼움. 돌려줌 = 종료 코드(0 통과 · 1 실패 · 3 다른 실행이 잠금).
 */
export function runReal(o: { check: string; cmd: string[]; only: string[]; tree: string; spawn: (cmd: string, args: string[]) => number | null; log?: (s: string) => void; now?: () => number }): number {
  const log = o.log ?? console.log, now = o.now ?? Date.now
  const file = join(o.check, 'e2e-blend-real.json'), passed = join(o.check, 'passed.json')
  const release = takeLock(join(o.check, 'e2e-blend-real.lock'))
  if (!release) { log('check:real: 다른 check:real이 같은 보고서(.check/e2e-blend-real.json)를 쓰는 중 — 끝난 뒤 다시(이번 실행은 기록하지 않음)'); return 3 }
  try {
    // 옛 보고서를 새 실행 결과로 읽지 않게: 돌리기 전에 지우고, 끝난 뒤 이번에 새로 생겼는지 확인
    const started = now()
    rmSync(file, { force: true })
    const status = o.spawn(o.cmd[0]!, [...o.cmd.slice(1), ...o.only])
    if (!release.held()) { log('check:real: 돌리는 동안 잠금을 잃음(다른 실행이 걷고 잡음) — 이번 결과는 기록하지 않음(같은 보고서를 함께 썼을 수 있음)'); return 3 }
    const out = readReport(file, started)
    const ok = realOk(status, out), only = o.only
    recordReal(passed, { ran: true, ok, tree: o.tree, exit: status, ...(only.length ? { subset: only } : {}), passed: out.passed, failed: out.failed.length, flaky: out.flaky.length, skipped: out.skipped.length, failedTests: out.failed, flakyTests: out.flaky, skippedTests: out.skipped })
    log(`진짜 종단 묶음${only.length ? `(일부: ${only.join(' ')})` : ''}: ${ok ? '통과' : '실패'} — 통과 ${out.passed} · 최종 실패 ${out.failed.length} · 재시도 통과 ${out.flaky.length}${out.flaky.length ? '(통과로 세지 않음)' : ''} · 스스로 건너뜀 ${out.skipped.length}${out.skipped.length ? '(통과로 세지 않음)' : ''} · 종료 ${status}`)
    for (const f of out.failed) log(`  ✘ ${f}`)
    for (const f of out.flaky) log(`  ~ ${f}(재시도 통과)`)
    for (const f of out.skipped) log(`  - ${f}(건너뜀)`)
    return ok ? 0 : 1
  } finally { release() }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const app = resolve(new URL('..', import.meta.url).pathname), check = resolve(app, '.check'), passed = resolve(check, 'passed.json')
  const plan = realPlan(process.env, existsSync)
  if (!plan.run) {
    console.log(`진짜 종단 묶음(playwright.blend-real.config.ts): 안 돌림 — ${plan.why.join(' · ')}`)
    console.log('  (건너뜀이 아님: 이 기계에서 진짜 Electron·bpy 시험은 한 개도 확인되지 않았어요)')
    if (!process.argv.includes('--plan')) recordReal(passed, { ran: false, why: plan.why })
    process.exit(2)
  }
  if (process.argv.includes('--plan')) { console.log(`진짜 종단 묶음: 돌림 — ${plan.cmd!.join(' ')}`); process.exit(0) }
  const dd = process.argv.indexOf('--'), only = dd >= 0 ? process.argv.slice(dd + 1) : []
  if (badArgs(only).length) { console.log(`check:real -- 뒤에는 시험 이름 거르개만: ${badArgs(only).join(' ')} 거절`); process.exit(2) }
  const { contentTree } = await import('./passed.ts')
  process.exit(runReal({ check, cmd: plan.cmd!, only, tree: contentTree(), spawn: (c, a) => spawnSync(c, a, { cwd: app, stdio: 'inherit', env: process.env }).status }))
}
