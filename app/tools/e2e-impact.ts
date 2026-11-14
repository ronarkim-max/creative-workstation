/**
 * "바뀐 파일에 닿는 화면 시험만 돌리기"가 얼마나 아낄지 재는 도구(2026-11-05 검토, DEV_CHECKS.md §7). 고르기에 쓰지는 않는다.
 *   CW_COVERAGE=1 npx playwright test   # 개발 서버 위에서 시험마다 실행된 소스 파일을 .check/e2e-coverage/에 남김(약 7분)
 *   node tools/e2e-impact.ts            # 파일 하나가 바뀔 때 골라질 시험 시간 — 최근 200 커밋에서 자주 바뀐 파일일수록 무겁게
 */
import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const app = resolve(new URL('..', import.meta.url).pathname), dir = resolve(app, '.check/e2e-coverage')
if (!existsSync(dir)) { console.error('.check/e2e-coverage가 없어요 — 먼저 CW_COVERAGE=1 npx playwright test'); process.exit(2) }
type Row = { id: string; duration: number; files: string[] }
const rows: Row[] = readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(resolve(dir, f), 'utf8')) as Row)
const total = rows.reduce((s, r) => s + r.duration, 0) / 1000
const srcFiles = execFileSync('git', ['ls-files', 'src'], { cwd: app, encoding: 'utf8' }).split('\n').filter((f) => /\.tsx?$/.test(f) && !f.includes('.test.') && !f.startsWith('src/test/'))
const seconds = new Map<string, { t: number; n: number }>()
for (const f of srcFiles) seconds.set(f, { t: 0, n: 0 })
for (const r of rows) for (const f of r.files) { const s = seconds.get(f); if (s) { s.t += r.duration / 1000; s.n++ } }
const all = [...seconds.values()].filter((s) => s.n === rows.length).length, none = [...seconds].filter(([, s]) => s.n === 0).map(([f]) => f)
const changes = execFileSync('git', ['log', '-200', '--name-only', '--format=', '--', 'src'], { cwd: app, encoding: 'utf8' }).split('\n').filter(Boolean).map((p) => p.replace(/^app\//, ''))
let num = 0, den = 0
for (const f of changes) { const s = seconds.get(f); if (!s) continue; num += s.n ? s.t : total; den++ } // 어느 시험도 안 쓴 파일 = 모름 → 전부
console.log(`화면 시험 ${rows.length}개 · 시간 합 ${total.toFixed(0)}초 · 앱 소스 ${srcFiles.length}개 중 모든 시험이 쓰는 파일 ${all}개 · 어느 시험도 안 쓰는 파일 ${none.length}개(${none.join(', ')})`)
console.log(`파일 하나가 바뀔 때 골라질 시험 시간(최근 변경 빈도로 가중): 평균 ${(num / den).toFixed(0)}초 / 전부 ${total.toFixed(0)}초 = ${((100 * num) / den / total).toFixed(0)}%`)
