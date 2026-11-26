/**
 * FX-14(W1 11-26) 진짜 종단 묶음(`playwright.blend-real.config.ts` — 묶인 앱 Electron + 진짜 Blender(bpy) + 진짜 음악 엔진)을 하루 끝 검사(CHECK-BATCH-01)에 넣는 길.
 * `npm run check`(가짜 다리)에는 없어서 11-22 이후 이 묶음의 실패(H-D1·H-D2)가 '전체 검사 통과' 보고에 안 잡혔다(SURVEY_D_H H-D3).
 *
 *   node tools/check-real.ts          — 돌릴 수 있으면 묶음 전체를 돌리고 .check/passed.json의 `real`에 결과를 적는다
 *   node tools/check-real.ts --plan   — 돌릴지·왜 안 돌리는지만
 *   node tools/check-real.ts -- <이름…> — 묶음의 일부만(playwright에 그대로 넘김) · 기록에 subset으로 남아 '묶음 전체 통과'로 읽히지 않음
 *
 * 필요한 것: CW_ELECTRON_LINUX_DIR(공식 electron 리눅스 판을 푼 폴더 — 안에 `electron`) · CW_BLENDER_SIDECAR(bpy가 깔린 python) · 화면(DISPLAY 또는 xvfb-run).
 * 하나라도 없으면 **'건너뜀'이 아니라 '안 돌림'**으로 이유를 적고 끝낸다(종료 코드 2 — 통과(0)·실패(1)와 구별). 시험 하나하나를 skip으로 남기지 않는다.
 * 묶음 안 시험이 스스로 skip하면 그것도 '통과'로 세지 않고 따로 적는다.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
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
/** 실패한 시험 이름(파일 › 제목) */
export function failedOf(report: { suites?: PwSuite[] }): string[] {
  const out: string[] = []
  const walk = (s: PwSuite) => { for (const sp of s.specs ?? []) if (sp.tests.some((t) => t.results.some((r) => r.status !== 'passed' && r.status !== 'skipped'))) out.push(`${sp.file} › ${sp.title}`); for (const c of s.suites ?? []) walk(c) }
  for (const s of report.suites ?? []) walk(s)
  return out
}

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
  const r = spawnSync(plan.cmd![0]!, [...plan.cmd!.slice(1), ...only], { cwd: app, stdio: 'inherit', env: process.env })
  const file = resolve(check, 'e2e-blend-real.json')
  const rep = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) as { stats: PwStats; suites?: PwSuite[] } : null
  const st = rep?.stats
  const failed = rep ? failedOf(rep) : ['결과 파일(.check/e2e-blend-real.json)이 없음']
  const ok = r.status === 0 && !!st && st.unexpected === 0 && st.skipped === 0
  record({ ran: true, ok, tree, ...(only.length ? { subset: only } : {}), passed: st?.expected ?? 0, failed: failed.length, skipped: st?.skipped ?? 0, flaky: st?.flaky ?? 0, failedTests: failed })
  console.log(`진짜 종단 묶음${only.length ? `(일부: ${only.join(' ')})` : ''}: ${ok ? '통과' : '실패'} — 통과 ${st?.expected ?? 0} · 실패 ${failed.length} · 스스로 건너뜀 ${st?.skipped ?? 0}${st?.skipped ? '(통과로 세지 않음)' : ''}`)
  for (const f of failed) console.log(`  ✘ ${f}`)
  process.exit(ok ? 0 : 1)
}
