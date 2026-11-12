/**
 * LOCAL-CI-01 (사용자 2026-11-09 10:11): GitHub Actions 무료 몫($12)을 다 써서, `check` 워크플로가 하던 검사를 **같은 명령·같은 기준으로**
 * 로컬(클라우드 작업 컨테이너 또는 개발 PC)에서 돌린다. 추가 비용 없음 — 이미 깔린 Node·Python·Chromium만 쓴다(새로 내려받지 않음).
 *
 *   node tools/local-ci.ts                 — 전체(= npm run check와 같은 단계, CI=true). 결과 기록 .check/local-ci/<sha>-<시각>.{json,log}
 *   node tools/local-ci.ts --status        — 끝나면 GitHub 커밋 상태(context local-ci/check)로 올림(작업 트리가 깨끗할 때만 — 그 커밋을 검사한 것이므로)
 *   node tools/local-ci.ts --pr <번호>     — 그 PR에 결과 댓글(요약 + 실패 단계 로그 끝)
 *   node tools/local-ci.ts --only <단계,…> — 작업자 보조(예: unit,outside-node) — 전체 통과로 치지 않음(상태도 올리지 않음)
 *
 * check.yml과 같은 것: Node 22 · npm ci로 깐 의존성 · CI=true · 단계 순서(typecheck → lint → vitest → 데스크톱·loopback(node --test) →
 * TD/Blender 스크립트(python, numpy 2.2.6 고정) → 화면 시험(vite build → preview, Chromium) → 시험 목록 지킴 → 통과 표시).
 * 다른 것(정직하게 기록): 러너 OS(ubuntu-latest ↔ 이 기계), Chromium 판(Playwright가 기대하는 판이 없으면 이미 깔린 판을 CW_PW_CHROMIUM으로).
 * windows.yml(묶은 exe 켜기·Windows 시험)은 여기서 **돌지 않는다** — 결과에 NOT RUN으로 남김(통과로 치지 않음).
 * 고정 포트(데스크톱 7421~7424·화면 4173)를 쓰므로 여러 worktree가 동시에 돌면 깨진다 → 전체가 /tmp/cw-desktop-tests.lock 하나로 차례대로.
 */
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { cpus, totalmem, platform, release } from 'node:os'
import { resolve } from 'node:path'

const app = resolve(new URL('..', import.meta.url).pathname), repo = resolve(app, '..')
// 고정 포트를 쓰는 검사는 한 번에 하나: 잠금 없이 불렸으면 flock 아래에서 자기 자신을 다시 실행(Linux·macOS — Windows는 잠금 없이)
if (!process.env.CW_CI_LOCKED && platform() !== 'win32' && spawnSync('sh', ['-c', 'command -v flock'], { encoding: 'utf8' }).status === 0) {
  const r = spawnSync('flock', ['/tmp/cw-desktop-tests.lock', process.execPath, ...process.argv.slice(1)], { stdio: 'inherit', env: { ...process.env, CW_CI_LOCKED: '1' } })
  process.exit(r.status ?? 1)
}
const arg = (k: string) => { const i = process.argv.indexOf(k); return i >= 0 ? process.argv[i + 1] : undefined }
const only = arg('--only')?.split(',').filter(Boolean)
const git = (...a: string[]) => { try { return execFileSync('git', a, { cwd: repo, encoding: 'utf8' }).trim() } catch { return '' } }
const sh = (cmd: string, a: string[]) => { try { return execFileSync(cmd, a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim() } catch { return '' } }

/** 이미 깔린 Chromium 찾기: Playwright 기본이 있으면 그것(CI와 같음), 없으면 같은 기계의 다른 판(새로 내려받지 않음) */
function chromium(): { path: string | null; note: string } {
  if (process.env.CW_PW_CHROMIUM) return { path: process.env.CW_PW_CHROMIUM, note: 'CW_PW_CHROMIUM' }
  const want = (() => { try { return execFileSync(process.execPath, ['-e', "process.stdout.write(require('playwright-core').chromium.executablePath())"], { cwd: app, encoding: 'utf8' }) } catch { return '' } })()
  if (want && existsSync(want)) return { path: null, note: `Playwright 기본(${want})` }
  for (const root of [process.env.PLAYWRIGHT_BROWSERS_PATH, '/opt/pw-browsers', resolve(process.env.HOME ?? '', '.cache/ms-playwright'), resolve(process.env.LOCALAPPDATA ?? '', 'ms-playwright')].filter(Boolean) as string[]) {
    if (!existsSync(root)) continue
    const dirs = sh('ls', [root]).split('\n').filter((d) => /^chromium_headless_shell-\d+$/.test(d)).sort().reverse()
    for (const d of dirs) {
      for (const exe of ['chrome-headless-shell-linux64/chrome-headless-shell', 'chrome-headless-shell-win64/chrome-headless-shell.exe']) {
        const p = resolve(root, d, exe); if (existsSync(p)) return { path: p, note: `기대 판(${want.match(/-(\d+)/)?.[1] ?? '?'}) 없음 → 이미 깔린 ${d}` }
      }
    }
  }
  return { path: null, note: '깔린 Chromium을 못 찾음 — 화면 시험은 실패할 것(설치는 승인 범위 확인 후)' }
}
/** numpy 2.2.6(check.yml 고정)이 든 Python: 있으면 venv, 없으면 시스템 python3(판을 기록) */
function python(): { exe: string; numpy: string } {
  for (const exe of [process.env.CW_CI_PYTHON, resolve(process.env.HOME ?? '', '.cw-ci-venv/bin/python'), 'python3'].filter(Boolean) as string[]) {
    const v = sh(exe, ['-c', 'import numpy;print(numpy.__version__)'])
    if (v) return { exe, numpy: v }
  }
  return { exe: 'python3', numpy: '없음' }
}

const chrome = chromium(), py = python()
const env: Record<string, string> = { ...process.env as Record<string, string>, CI: 'true', ...(chrome.path ? { CW_PW_CHROMIUM: chrome.path } : {}) }
const pyDir = py.exe.includes('/') ? resolve(py.exe, '..') : ''
if (pyDir) env.PATH = `${pyDir}:${env.PATH}` // check:outside의 python3가 이 Python이 되게(같은 명령 그대로)
// PK-20 실제 Electron 바이너리 시험(release-*.test.cjs): 공식 45.2.1(win32 SHA-256을 windows.yml 고정값과 대조한 사본)이 ~/.cw-ci-electron에
// 있으면 넘긴다 — 없으면 그 3개는 건너뛰고(skipped) 시험 목록이 '통과 안 함'으로 잡는다(통과로 치지 않음). 총괄 2026-11-09
const electronHome = resolve(process.env.HOME ?? '', '.cw-ci-electron')
const electronWin = resolve(electronHome, 'win', 'electron.exe'), electronLinux = resolve(electronHome, 'linux')
if (!env.CW_ELECTRON_WIN_EXE && existsSync(electronWin)) env.CW_ELECTRON_WIN_EXE = electronWin
if (!env.CW_ELECTRON_LINUX_DIR && existsSync(resolve(electronLinux, 'electron'))) env.CW_ELECTRON_LINUX_DIR = electronLinux

interface Step { id: string; name: string; cmd: string[] }
const STEPS: Step[] = [
  { id: 'typecheck', name: '타입 검사', cmd: ['npm', 'run', 'typecheck'] },
  { id: 'lint', name: '린트', cmd: ['npm', 'run', 'lint'] },
  { id: 'inventory-early-e2e', name: '시험 목록 미리 확인(화면 시험 이름)', cmd: ['node', 'tools/inventory-early.ts', 'e2e'] },
  { id: 'unit', name: '단위 시험(vitest)', cmd: ['npx', 'vitest', 'run', '--reporter=default', '--reporter=json', '--outputFile=.check/unit.json'] },
  { id: 'inventory-early-unit', name: '시험 목록 미리 확인(단위 시험)', cmd: ['node', 'tools/inventory-early.ts', 'unit'] },
  { id: 'outside-node', name: '데스크톱·loopback(node --test)', cmd: ['node', '--test', '--test-concurrency=1', '--test-timeout=30000', '--test-reporter=dot', '--test-reporter-destination=stdout', '--test-reporter=junit', '--test-reporter-destination=.check/outside-node.xml', ...sh('sh', ['-c', `ls ${repo}/desktop/*.test.cjs`]).split('\n').filter(Boolean)] },
  { id: 'outside-python', name: 'TD/Blender 스크립트(python fake-sdk·loopback)', cmd: ['python3', '../integrations/tests/run.py', '.check/outside-python.json'] },
  { id: 'e2e', name: '화면 시험(Playwright, 새 빌드)', cmd: ['npx', 'playwright', 'test'] },
  { id: 'inventory', name: '시험 목록 지킴', cmd: ['node', 'tools/test-inventory.ts'] },
]
const chosen = only ? STEPS.filter((s) => only.includes(s.id)) : STEPS
const full = !only

const sha = git('rev-parse', 'HEAD'), branch = git('rev-parse', '--abbrev-ref', 'HEAD'), dirty = git('status', '--porcelain').split('\n').filter(Boolean).length
const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\..*/, '')
const outDir = resolve(app, '.check/local-ci'); mkdirSync(outDir, { recursive: true })
const base = resolve(outDir, `${sha.slice(0, 10)}-${stamp}`)
const environment = {
  machine: `${platform()} ${release()} · ${cpus().length} CPU(${cpus()[0]?.model ?? '?'}) · 메모리 ${Math.round(totalmem() / 2 ** 30)}GB`,
  node: process.version, npm: sh('npm', ['--version']), python: `${py.exe} ${sh(py.exe, ['--version'])}`, numpy: py.numpy + (py.numpy === '2.2.6' ? '' : ' (check.yml은 2.2.6 — 다름)'),
  playwright: (() => { try { return JSON.parse(readFileSync(resolve(app, 'node_modules/@playwright/test/package.json'), 'utf8')).version } catch { return '?' } })(),
  electron: env.CW_ELECTRON_WIN_EXE || env.CW_ELECTRON_LINUX_DIR ? `win ${env.CW_ELECTRON_WIN_EXE ? '있음' : '없음'} · linux ${env.CW_ELECTRON_LINUX_DIR ? '있음' : '없음'}` : '없음(실제 바이너리 시험 3개 건너뜀)',
  chromium: `${chrome.note}${chrome.path ? ` · ${sh(chrome.path.replace(/chrome-headless-shell$/, 'chrome-headless-shell'), ['--version']) || chrome.path}` : ''}`,
  ci: 'CI=true', workers: 'Playwright·vitest 기본(코어 절반 / 스레드) — check.yml과 같음',
}

let log = `# local-ci ${sha} (${branch}${dirty ? `, 커밋 안 된 변경 ${dirty}개` : ''}) ${new Date().toISOString()}\n${JSON.stringify(environment, null, 1)}\n`
const results: { id: string; name: string; status: 'passed' | 'failed' | 'not-run'; seconds: number; tail?: string }[] = []
let stop = false
for (const s of chosen) {
  if (stop) { results.push({ id: s.id, name: s.name, status: 'not-run', seconds: 0 }); continue }
  const t0 = Date.now()
  process.stdout.write(`\n== ${s.name} …\n`)
  const r = spawnSync(s.cmd[0]!, s.cmd.slice(1), { cwd: app, env, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 })
  const out = `${r.stdout ?? ''}${r.stderr ?? ''}`
  const ok = r.status === 0
  log += `\n## ${s.id} — ${ok ? 'PASS' : 'FAIL'} (${((Date.now() - t0) / 1000).toFixed(1)}s) · ${s.cmd.join(' ')}\n${out}\n`
  results.push({ id: s.id, name: s.name, status: ok ? 'passed' : 'failed', seconds: Math.round((Date.now() - t0) / 100) / 10, ...(ok ? {} : { tail: out.split('\n').slice(-40).join('\n') }) })
  process.stdout.write(`   ${ok ? '통과' : '실패'} (${((Date.now() - t0) / 1000).toFixed(1)}s)\n`)
  if (!ok) { process.stdout.write(out.split('\n').slice(-25).join('\n') + '\n'); stop = true } // check와 같이 첫 실패에서 멈춤(뒤는 NOT RUN)
}
const allPassed = full && results.every((r) => r.status === 'passed')
if (allPassed) spawnSync('node', ['tools/passed.ts', '--mark'], { cwd: app, env, stdio: 'inherit' })
const notLocal = [{ id: 'windows', name: 'windows.yml(공식 Electron 위 exe 묶기·켜기·Windows 단위/데스크톱/스크립트 시험)', status: 'not-run' as const, why: '이 기계는 Windows가 아님 — Windows PC 세션이나 Actions(무료 몫 회복 뒤)에서만' }]
const summary = { sha, branch, dirty, at: new Date().toISOString(), scope: full ? 'full(check.yml과 같은 단계)' : `부분: ${only!.join(',')}(전체 통과 아님)`, environment, results, notLocal, passed: allPassed }
writeFileSync(`${base}.json`, JSON.stringify(summary, null, 1)); writeFileSync(`${base}.log`, log)
const line = `${allPassed ? '전체 통과' : full ? '실패' : '부분 검사'} · ${results.map((r) => `${r.id} ${r.status === 'passed' ? '✓' : r.status === 'failed' ? '✗' : '—'}`).join(' · ')} · windows NOT RUN`
console.log(`\nlocal-ci ${sha.slice(0, 10)}: ${line}\n기록: ${base}.json · .log`)

if (process.argv.includes('--status')) {
  if (!full) console.log('부분 검사는 커밋 상태로 올리지 않아요')
  else if (dirty) console.log('커밋 안 된 변경이 있어 커밋 상태로 올리지 않아요(그 커밋을 검사한 것이 아님)')
  else {
    const failed = results.find((r) => r.status === 'failed')
    const st = spawnSync('gh', ['api', '-X', 'POST', `repos/ronarkim-max/creative-workstation/statuses/${sha}`, '-f', `state=${allPassed ? 'success' : 'failure'}`, '-f', 'context=local-ci/check',
      '-f', `description=${(allPassed ? 'check.yml 단계 전부 통과(로컬, windows는 안 돎)' : `실패: ${failed?.name ?? '?'}`).slice(0, 140)}`], { encoding: 'utf8' })
    // 이 클라우드의 GitHub 프록시는 커밋 상태 쓰기를 막는다(403, 2026-11-09 확인) → PR/이슈 댓글(--pr/--issue)과 저장소 기록(RUNS.md)으로 남김
    console.log(st.status === 0 ? '커밋 상태 올림(local-ci/check)' : `커밋 상태를 못 올림(${(st.stdout + st.stderr).match(/HTTP \d+/)?.[0] ?? '오류'}) — --pr/--issue 댓글과 docs/working/local-ci/RUNS.md로 남기세요`)
  }
}
const pr = arg('--pr') ?? arg('--issue')
if (pr) {
  const body = [`### local-ci \`${sha.slice(0, 10)}\` — ${allPassed ? '✅ check.yml 단계 전부 통과' : full ? '❌ 실패' : '부분 검사(전체 통과 아님)'}${dirty ? ` (커밋 안 된 변경 ${dirty}개 포함)` : ''}`,
    '', '| 단계 | 결과 | 초 |', '|---|---|---|', ...results.map((r) => `| ${r.name} | ${r.status} | ${r.seconds} |`), `| windows.yml | **NOT RUN**(이 기계 아님) | — |`,
    '', `환경: ${environment.machine} · Node ${environment.node} · Python ${environment.python} · numpy ${environment.numpy} · Playwright ${environment.playwright} · Chromium ${environment.chromium}`,
    ...results.filter((r) => r.tail).map((r) => `\n<details><summary>${r.name} 로그 끝</summary>\n\n\`\`\`\n${r.tail}\n\`\`\`\n</details>`)].join('\n')
  writeFileSync(`${base}.pr.md`, body)
  spawnSync('gh', ['api', '-X', 'POST', `repos/ronarkim-max/creative-workstation/issues/${pr}/comments`, '-F', `body=@${base}.pr.md`, '--jq', '.html_url'], { stdio: 'inherit' })
}
// 저장소에 남길 한 줄(총괄이 통합 전 전체 검사 때 docs/working/local-ci/RUNS.md에 붙임)
writeFileSync(`${base}.row.md`, `| ${summary.at.slice(0, 16).replace('T', ' ')} | \`${sha.slice(0, 10)}\` | ${branch}${dirty ? ` (+변경 ${dirty})` : ''} | ${summary.scope.split('(')[0]} | ${results.map((r) => `${r.id} ${r.status === 'passed' ? '✓' : r.status === 'failed' ? '✗' : '—'}`).join(' · ')} · windows NOT RUN | ${allPassed ? '**통과**' : '**실패**'} | ${environment.machine.split(' · ')[1] ?? ''} · Chromium ${environment.chromium.match(/\d{3,4}/g)?.at(-1) ?? '?'} · numpy ${py.numpy} |\n`)
process.exit(full ? (allPassed ? 0 : 1) : results.every((r) => r.status === 'passed') ? 0 : 1)
