/**
 * 시험 목록 미리 확인(STRUCT-WIRING-01, 2026-11-11) — tools/test-inventory.ts와 **같은 규칙**을 더 일찍.
 * 왜: 목록 지킴은 전체 검사 맨 끝(화면 시험 약 10분 뒤)에 돈다. 시험 이름을 바꾸거나 파일을 옮기고 목록을 안 고치면
 *     10~15분을 다 돌린 뒤에야 "목록에 있는데 안 돌았음"으로 실패했다(local-ci/RUNS.md 2026-11-09 01:15 · 05:11).
 *     돌리기 전에 알 수 있는 것은 먼저 알린다. 끝의 목록 지킴은 그대로 돈다(이것은 대신이 아니라 앞당긴 신호).
 *   node tools/inventory-early.ts e2e    화면 시험: 돌리지 않고 이름만 모아(playwright --list, 약 1초) 목록과 비교
 *   node tools/inventory-early.ts unit   단위 시험: 방금 돈 .check/unit.json과 비교(화면 시험을 시작하기 전에)
 * 실패: 목록 ≠ 실제(없어진 시험 · 목록에 없는 새 시험) — 끝의 목록 지킴 (1) 이름 정합과 같다(INVENTORY-SYNC-01).
 */
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { relative, resolve } from 'node:path'

const app = resolve(new URL('..', import.meta.url).pathname)
const kind = process.argv[2]
if (kind !== 'e2e' && kind !== 'unit') { console.error('사용법: node tools/inventory-early.ts e2e|unit'); process.exit(2) }

const ids: string[] = []
if (kind === 'e2e') {
  type Suite = { file?: string; title?: string; specs?: { title: string }[]; suites?: Suite[] }
  const out = execFileSync(process.platform === 'win32' ? 'npx.cmd' : 'npx', ['playwright', 'test', '--list', '--reporter=json'], { cwd: app, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, env: { ...process.env, PLAYWRIGHT_JSON_OUTPUT_NAME: '' }, shell: process.platform === 'win32' })
  const listed = JSON.parse(out.slice(out.indexOf('{'))) as { suites: Suite[]; errors?: unknown[] }
  if (listed.errors?.length) { console.error('화면 시험 목록을 읽지 못했어요:', JSON.stringify(listed.errors).slice(0, 2000)); process.exit(1) }
  const walk = (s: Suite, file: string) => { for (const sp of s.specs ?? []) ids.push(`e2e ${file} › ${sp.title}`); for (const c of s.suites ?? []) walk(c, file) }
  for (const s of listed.suites) walk(s, s.file ?? s.title ?? '?')
} else {
  const f = resolve(app, '.check/unit.json')
  if (!existsSync(f)) { console.error('.check/unit.json이 없어요 — 단위 시험 뒤에 부르세요'); process.exit(2) }
  const unit = JSON.parse(readFileSync(f, 'utf8')) as { testResults: { name: string; assertionResults: { fullName: string }[] }[] }
  for (const t of unit.testResults) for (const a of t.assertionResults) ids.push(`unit ${relative(app, t.name).split('\\').join('/')} › ${a.fullName}`)
}
// 같은 이름이 둘 이상이면 #2, #3 (test-inventory.ts와 같은 셈)
const seen = new Map<string, number>(), have = new Set<string>()
for (const id of ids) { const n = (seen.get(id) ?? 0) + 1; seen.set(id, n); have.add(n > 1 ? `${id} #${n}` : id) }
const inventory = (JSON.parse(readFileSync(resolve(app, 'test-inventory.json'), 'utf8')) as { tests: string[] }).tests.filter((id) => id.startsWith(`${kind} `))
const listed = new Set(inventory), missing = inventory.filter((id) => !have.has(id)), added = [...have].filter((id) => !listed.has(id))
console.log(`시험 목록 미리 확인(${kind}): 지금 ${have.size}개 · 목록 ${inventory.length}개 · 목록에서 없어짐 ${missing.length} · 목록에 아직 없는 새 시험 ${added.length}`)
for (const id of missing) console.log(`  목록에 있는데 없어졌어요: ${id}`)
for (const id of added.slice(0, 40)) console.log(`  목록에 없는 새 시험: ${id}`)
if (added.length > 40) console.log(`  … 외 ${added.length - 40}개`)
if (missing.length || added.length) { console.error('일부러 바꾼 것이면 node tools/test-inventory.ts --update(시험을 한 번 돌린 뒤 — 통과 여부와 무관, 이유는 커밋에). 긴 검사를 돌리기 전에 멈춥니다.'); process.exit(1) }
