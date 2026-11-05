/**
 * 기록 찾기(2026-11-05 문서 체계 정리): 커밋 번호를 문서에 손으로 옮겨 적지 않는다 — git이 커밋의 단일 원본.
 * 상태 등록부(STATUS_REGISTRY.md)의 새 줄은 항목 ID(Q-23, UCR-FORMAT-Q …)만 적고, 커밋은 이 도구로 찾는다.
 *   node tools/where.ts Q-23            — 제목·본문에 그 ID가 든 커밋(최근 순)
 *   node tools/where.ts Q-23 --json
 */
import { execFileSync } from 'node:child_process'
import { resolve } from 'node:path'

const [id, ...rest] = process.argv.slice(2)
if (!id || !/^[\w./-]{2,40}$/.test(id)) { console.error('사용법: node tools/where.ts <항목 ID> [--json]'); process.exit(2) }
const repo = resolve(new URL('../..', import.meta.url).pathname)
const out = execFileSync('git', ['-C', repo, 'log', '--fixed-strings', `--grep=${id}`, '--format=%h%x09%ad%x09%s', '--date=short'], { encoding: 'utf8' }).trim()
const rows = out ? out.split('\n').map((l) => { const [hash, date, subject] = l.split('\t'); return { hash: hash!, date: date!, subject: subject! } }) : []
if (rest.includes('--json')) console.log(JSON.stringify(rows))
else if (!rows.length) console.log(`${id}: 커밋 없음`)
else for (const r of rows) console.log(`${r.hash} ${r.date} ${r.subject.slice(0, 110)}`)
