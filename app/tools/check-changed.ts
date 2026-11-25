/**
 * 바뀐 것에 맞춘 빠른 검사(2026-11-05 검사 최적화). **개발 중 보조**이며 전체 검사를 대신하지 않는다:
 * push 전에는 `npm run check`(전체), PR에는 CI 전체 검사가 그대로 필수.
 *
 *   node tools/check-changed.ts            — 기준(origin/claude/loop-c 또는 --base)과 지금 작업 트리의 차이로 계획을 세우고 실행
 *   node tools/check-changed.ts --plan     — 계획만 출력
 *   node tools/check-changed.ts --base <ref>
 *   node tools/check-changed.ts --e2e-all  — 화면 시험은 전부
 *   node tools/check-changed.ts --force    — 지금 내용이 이미 전체 통과했어도 돌림
 *
 * 규칙(영향을 확실히 모르면 넓힌다) — 2026-11-05 위험도별로 고침(QUICK-TIER-01, DEV_CHECKS.md §11):
 *  - 항상: 타입 검사 + 린트(몇 초, 전체)
 *  - 단위 시험: `vitest related <바뀐 소스>` — import 그래프로 그 파일에 닿는 시험. 바뀐 시험 파일은 그대로.
 *    작품 모델(src/model)이 바뀌면 단위 시험 **전부**(저장 형식·명령·Undo는 거의 모든 곳이 씀).
 *  - 화면 시험: 앱 소스(src)·CSS가 바뀌면 **핵심 묶음**(@core 태그 — 앱 켜기·결과/구조·Undo·저장·복구·v2→v3·뜯기·꽂기·다시·TD 잇기).
 *    `--e2e-all`이면 전부. e2e 시험 파일만 바뀌면 그 파일만. e2e 도우미(wait·fixtures)·public이 바뀌면 화면 시험 전부.
 *  - 데스크톱(desktop/)·외부 스크립트(integrations/)가 바뀌면 npm run check:outside.
 *  - 검사 설정·의존성(package.json·lock·vite/playwright/tsconfig·src/test/setup·index.html·.github)이나 분류 못 하는 파일 → **전체 검사**.
 *  - 문서만 → 시험 없음.
 *  핵심 묶음은 개발 중 빠른 확인일 뿐 — 기능 체크포인트·push 전 `npm run check`, PR의 CI 전체는 그대로 필수.
 */
import { execFileSync, spawnSync } from 'node:child_process'
import { resolve } from 'node:path'

const app = resolve(new URL('..', import.meta.url).pathname)
const repo = resolve(app, '..')
const argv = process.argv.slice(2)
const planOnly = argv.includes('--plan'), e2eAll = argv.includes('--e2e-all')
const baseAt = argv.indexOf('--base')
const git = (...a: string[]) => execFileSync('git', ['-C', repo, ...a], { encoding: 'utf8' }).trim()

let base = baseAt >= 0 ? argv[baseAt + 1]! : 'origin/claude/loop-c'
try { git('rev-parse', '--verify', `${base}^{commit}`) } catch { base = 'HEAD' }
const changed = [...new Set([
  ...git('diff', '--name-only', `${git('merge-base', base, 'HEAD')}`).split('\n'),
  ...git('ls-files', '--others', '--exclude-standard').split('\n'),
].filter(Boolean))]

type Plan = { full: boolean; why: string[]; unitRelated: string[]; unitFiles: string[]; unitAll: boolean; e2e: 'none' | 'core' | 'all'; e2eFiles: string[]; desktop: boolean }
const plan: Plan = { full: false, why: [], unitRelated: [], unitFiles: [], unitAll: false, e2e: 'none', e2eFiles: [], desktop: false }
const CONFIG = /^app\/(package(-lock)?\.json|vite\.config\.ts|playwright\.config\.ts|tsconfig[\w.]*\.json|src\/test\/setup\.ts|index\.html)$/
const widen = (to: 'all' | 'core', why: string) => {
  if (plan.e2e === 'all' || plan.e2e === to) return
  plan.e2e = to; plan.why.push(why)
}
for (const f of changed) {
  if (/^docs\/|\.md$/.test(f)) continue
  if (CONFIG.test(f) || f.startsWith('.github/')) { plan.full = true; plan.why.push(`검사 설정·의존성 바뀜: ${f}`); continue }
  if (/^app\/e2e\/.+\.spec\.ts$/.test(f)) { plan.e2eFiles.push(f.slice(4)); continue }
  if (/^app\/e2e\//.test(f)) { widen('all', `화면 시험 도우미 바뀜 → 화면 시험 전부: ${f}`); continue }
  if (/^app\/(src|tools)\/.+\.test\.tsx?$/.test(f)) { plan.unitFiles.push(f.slice(4)); continue }
  if (/^app\/(src|tools)\/.+\.(ts|tsx|css)$/.test(f)) {
    if (!f.endsWith('.css')) plan.unitRelated.push(f.slice(4))
    if (f.startsWith('app/src/model/') && !plan.unitAll) { plan.unitAll = true; plan.why.push(`작품 모델 바뀜 → 단위 시험 전부: ${f}`) }
    if (f.startsWith('app/src/')) widen(e2eAll ? 'all' : 'core', `앱 소스 바뀜 → 화면 시험 ${e2eAll ? '전부' : '핵심 묶음(@core)'}: ${f}`)
    continue
  }
  // RUST-ON-01: 저장소에 넣은 Rust wasm 바이트·출처 매니페스트 → 그 wasm을 싣는 시험 + 앱 화면 핵심 묶음(바이트가 바뀌면 결과 계산이 바뀜)
  if (/^app\/src\/loop\/rust\/[^/]+\.(wasm|json)$/.test(f)) {
    plan.unitFiles.push('tools/rust-wasm-manifest.test.ts', 'src/loop/particles-rs.test.ts', 'src/loop/push-rs.test.ts')
    widen(e2eAll ? 'all' : 'core', `Rust wasm 바뀜 → 화면 시험 ${e2eAll ? '전부' : '핵심 묶음(@core)'}: ${f}`)
    continue
  }
  if (/^(desktop|integrations)\//.test(f)) { plan.desktop = true; continue }
  if (/^app\/public\//.test(f)) { widen('all', `public 바뀜 → 화면 시험 전부: ${f}`); continue }
  plan.full = true; plan.why.push(`분류 못 함 → 전체: ${f}`)
}

const run = (label: string, cmd: string, args: string[], cwd = app) => {
  console.log(`\n▶ ${label}: ${cmd} ${args.join(' ')}`)
  const s = Date.now(), r = spawnSync(cmd, args, { cwd, stdio: 'inherit', env: process.env })
  console.log(`  ${r.status === 0 ? '통과' : '실패'} · ${((Date.now() - s) / 1000).toFixed(1)}s`)
  if (r.status !== 0) process.exit(r.status ?? 1)
}

// CHECK-ONCE-01: 지금 내용이 이미 전체 검사를 통과했으면 다시 돌리지 않는다(--force면 돌림)
if (!argv.includes('--force') && spawnSync('node', ['tools/passed.ts'], { cwd: app, stdio: 'inherit' }).status === 0) process.exit(0)
console.log(`기준 ${base} · 바뀐 파일 ${changed.length}개`)
if (plan.full) console.log(`전체 검사: ${plan.why.join(' / ')}`)
else {
  if (plan.why.length) console.log(plan.why.join('\n'))
  console.log(`단위: ${plan.unitAll ? "전부" : plan.unitRelated.length || plan.unitFiles.length ? `related ${plan.unitRelated.length}개 + 시험 파일 ${plan.unitFiles.length}개` : '없음'} · 화면: ${plan.e2e === 'all' ? '전부' : [plan.e2e === 'core' ? '핵심 묶음(@core)' : '', ...plan.e2eFiles].filter(Boolean).join(' + ') || '없음'} · 데스크톱: ${plan.desktop ? '예' : '아니요'}`)
}
if (planOnly) process.exit(0)
if (plan.full) { run('전체 검사(데스크톱·loopback·TD/Blender 스크립트 포함)', 'npm', ['run', 'check']); process.exit(0) }
run('타입', 'npx', ['tsc', '-b'])
run('린트', 'npx', ['oxlint'])
if (plan.unitAll) run('단위(전부)', 'npx', ['vitest', 'run'])
else if (plan.unitRelated.length) run('단위(관련)', 'npx', ['vitest', 'related', '--run', ...plan.unitRelated, ...plan.unitFiles])
else if (plan.unitFiles.length) run('단위(바뀐 시험)', 'npx', ['vitest', 'run', ...plan.unitFiles])
if (plan.e2e === 'all') run('화면 시험(전부)', 'npx', ['playwright', 'test'])
else if (plan.e2e === 'core') run('화면 시험(핵심 묶음 @core — 전부는 --e2e-all 또는 npm run check)', 'npx', ['playwright', 'test', '--grep', '@core'])
if (plan.e2e !== 'all' && plan.e2eFiles.length) run('화면 시험(바뀐 시험 파일)', 'npx', ['playwright', 'test', ...plan.e2eFiles])
if (plan.desktop) {
  run('앱 밖 시험(데스크톱 · loopback · TD/Blender 스크립트 fake-sdk)', 'npm', ['run', 'check:outside'])
}
console.log(`\n빠른 검사 통과${plan.e2e === 'core' ? '(화면 시험은 핵심 묶음만)' : ''} — 기능 체크포인트·push 전에는 npm run check(전체), PR에서는 CI 전체 검사가 다시 돈다.`)
