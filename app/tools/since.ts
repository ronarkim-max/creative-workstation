/**
 * 증분 컨텍스트(2026-11-05, AI-CONTEXT-01): 어떤 시점(커밋) 이후 **바뀐 것만** 한 번에 보여 준다.
 * 같은 세션·이어받은 작업에서 정본 문서를 통째로 다시 읽는 대신 이것으로 변경분을 보고, 닿는 부분만 원문을 연다.
 * 철학·중요 설계·새 결정이 보이면 원문을 다시 읽는다(AGENTS.md PHILOSOPHY-OPS-01) — 이 도구는 그 판단을 대신하지 않는다.
 *   node app/tools/since.ts <커밋|브랜치|날짜 예: "2026-11-05 20:00">
 */
import { execFileSync } from 'node:child_process'
import { resolve } from 'node:path'

const repo = resolve(new URL('../..', import.meta.url).pathname)
const git = (...a: string[]) => execFileSync('git', a, { cwd: repo, encoding: 'utf8' }).trim()
const arg = process.argv[2]
if (!arg) { console.error('쓰기: node app/tools/since.ts <커밋|날짜>'); process.exit(2) }
const isDate = /^\d{4}-\d{2}-\d{2}/.test(arg)
const base = isDate ? git('rev-list', '-1', `--before=${arg}`, 'HEAD') || git('rev-list', '--max-parents=0', 'HEAD') : git('rev-parse', arg)
const range = `${base}..HEAD`

// 정본(문서 지도 1절) — 바뀌면 그 부분을 원문으로 읽어야 하는 것
const CANON = ['AGENTS.md', 'CLAUDE.md', 'docs/working/README.md', 'docs/working/PROJECT_VISION.md', 'docs/working/DECISIONS_CURRENT.md', 'docs/working/DECISION_REQUESTS.md', 'docs/working/STATUS_REGISTRY.md', 'docs/working/DEV_CHECKS.md', 'docs/working/DEV_PROCESS.md', 'docs/working/TASKS.md', 'docs/working/CURRENT_STATE.md']
const PHILOSOPHY = new Set(['AGENTS.md', 'docs/working/PROJECT_VISION.md', 'docs/working/DECISIONS_CURRENT.md'])

console.log(`기준 ${base.slice(0, 7)} → HEAD ${git('rev-parse', '--short', 'HEAD')} (${git('rev-parse', '--abbrev-ref', 'HEAD')})`)
const log = git('log', '--format=%h %s', range)
console.log(`\n■ 커밋 ${log ? log.split('\n').length : 0}개`)
if (log) console.log(log)

const changed = git('diff', '--name-only', range).split('\n').filter(Boolean)
const canon = CANON.filter((f) => changed.includes(f))
console.log(`\n■ 바뀐 정본 문서 ${canon.length}개${canon.some((f) => PHILOSOPHY.has(f)) ? ' — ⚠ 철학·결정 문서가 바뀜: 그 부분 원문을 다시 읽을 것' : ''}`)
for (const f of canon) {
  // 더해진 줄 중 머리·결정 ID가 있는 줄만(전문은 git diff로)
  const added = git('diff', '-U0', range, '--', f).split('\n').filter((l) => l.startsWith('+') && !l.startsWith('+++'))
  const heads = added.filter((l) => /^\+#{1,4} |^\+\| \*\*|^\+- \*\*|^\+### |[A-Z]{2,}[-_][A-Z0-9-]*\d/.test(l)).map((l) => '    ' + l.slice(1, 160))
  console.log(`  ${f}: +${added.length}줄${heads.length ? '\n' + heads.slice(0, 12).join('\n') : ''}`)
}
const code = changed.filter((f) => !f.endsWith('.md'))
const areas = new Map<string, number>()
for (const f of code) { const k = f.split('/').slice(0, f.startsWith('app/') ? 3 : 2).join('/'); areas.set(k, (areas.get(k) ?? 0) + 1) }
console.log(`\n■ 바뀐 코드·설정 ${code.length}개: ${[...areas].map(([k, n]) => `${k}(${n})`).join(' · ') || '없음'}`)
console.log('\n다음: 닿는 파일만 원문으로 · 전문 diff는 git diff ' + base.slice(0, 7) + '.. -- <파일> · 인계는 Issue #7 마지막 댓글')
