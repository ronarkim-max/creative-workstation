/**
 * 시험 목록 지킴(2026-11-05 검사 최적화 — "시험을 지우거나 범위를 줄여 빨라진 것처럼 보이지 않게").
 * 실제로 돈 시험의 이름을 모아 저장소의 `test-inventory.json`과 비교한다. 두 가지를 **따로** 본다(2026-11-11 INVENTORY-SYNC-01):
 *   (1) 이름 정합: 목록 = 실제. 목록에 있는데 없어진 시험(지워짐·이름 바뀜·파일 옮김)도, 목록에 없는 새 시험도 **실패**
 *       — 새 시험이 목록에 안 들어가면 나중에 지워져도 모른다(2026-11-11에 424개가 그렇게 빠져 있었다).
 *   (2) 통과: 통과하지 않은 시험·건너뛴 시험이 있으면 실패.
 *   node tools/test-inventory.ts            (1)+(2) — `npm run check` 끝
 *   node tools/test-inventory.ts --names    (1)만 — 시험이 실패 중이어도 목록이 맞는지는 따로 확인(`npm run check:inventory`)
 *   node tools/test-inventory.ts --update   목록을 실제 이름과 같게 고침. 통과 여부와 무관(목록은 이름만 담는다) — 이유는 커밋에.
 *       지킴: 목록에서 시험이 **빠지게** 되면 거절(exit 1, 빠질 이름 출력) — 일부만 돈 .check/로 고쳐 시험이 조용히 사라지지 않게.
 *             일부러 지우거나 이름을 바꾼 것이면 `--update --allow-removed`. 새 시험을 더하기만 하는 갱신은 그대로 된다.
 *             .check/e2e.json의 `errors`가 비어 있지 않으면(화면 시험 파일을 읽지 못함 → 그 파일의 시험이 통째로 빠짐) 언제나 거절.
 * 입력: .check/unit.json(Vitest JSON) · .check/e2e.json(Playwright JSON) · .check/outside-node.xml(node --test JUnit)
 *       · .check/outside-python.json(integrations/tests/run.py) — `npm run check`(중간에 실패해도 돈 단계까지)가 만든다.
 *       네 파일은 지금 코드로 돌린 것이어야 한다(옛 결과면 옛 이름과 비교하게 됨).
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { relative, resolve } from 'node:path'

const app = resolve(new URL('..', import.meta.url).pathname)
const update = process.argv.includes('--update'), namesOnly = process.argv.includes('--names'), allowRemoved = process.argv.includes('--allow-removed')
const read = (p: string) => { const f = resolve(app, p); if (!existsSync(f)) { console.error(`${p}가 없어요 — npm run check로 만드세요`); process.exit(2) } return JSON.parse(readFileSync(f, 'utf8')) as unknown }

type Row = { id: string; status: string }
const rows: Row[] = []
const unit = read('.check/unit.json') as { testResults: { name: string; assertionResults: { fullName: string; status: string }[] }[] }
for (const f of unit.testResults) for (const t of f.assertionResults) rows.push({ id: `unit ${relative(app, f.name).split('\\').join('/')} › ${t.fullName}`, status: t.status })
type Suite = { file?: string; title?: string; specs?: { title: string; tests: { results: { status: string }[] }[] }[]; suites?: Suite[] }
const e2e = read('.check/e2e.json') as { suites: Suite[]; errors?: unknown[] }
const walk = (s: Suite, file: string) => {
  for (const sp of s.specs ?? []) for (const t of sp.tests) rows.push({ id: `e2e ${file} › ${sp.title}`, status: t.results.at(-1)?.status ?? 'missing' })
  for (const c of s.suites ?? []) walk(c, file)
}
for (const s of e2e.suites) walk(s, s.file ?? s.title ?? '?')
// 앱 밖 시험(2026-11-05 편입): 데스크톱·loopback(node --test JUnit) · TD/Blender 스크립트 fake-sdk(Python)
const entity1 = (t: string) => t.replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
// node 22.23 junit은 이름을 두 번 이스케이프한다(&amp;quot;) — 바뀌지 않을 때까지 풂(11-25 VM에서 따옴표 든 시험 3개가 다른 이름으로 보였음)
const entity = (t: string) => { let a = t; for (let i = 0; i < 3; i++) { const b = entity1(a); if (b === a) break; a = b } return a }
const nodeXml = resolve(app, '.check/outside-node.xml')
if (!existsSync(nodeXml)) { console.error('.check/outside-node.xml가 없어요 — npm run check로 만드세요'); process.exit(2) }
for (const m of readFileSync(nodeXml, 'utf8').matchAll(/<testcase name="([^"]*)"[^>]*?(?:\/>|>([\s\S]*?)<\/testcase>)/g)) {
  const inner = m[2] ?? ''
  rows.push({ id: `node ${entity(m[1])}`, status: inner.includes('<failure') ? 'failed' : inner.includes('<skipped') ? 'skipped' : 'passed' })
}
for (const r of read('.check/outside-python.json') as { id: string; status: string }[]) rows.push({ id: `python ${r.id}`, status: r.status })

// 같은 이름의 시험이 둘 이상이면 #2, #3을 붙여 하나하나 센다(하나가 지워져도 알 수 있게)
const seen = new Map<string, number>()
for (const r of rows) { const n = (seen.get(r.id) ?? 0) + 1; seen.set(r.id, n); if (n > 1) r.id = `${r.id} #${n}` }
const ran = new Map(rows.map((r) => [r.id, r.status]))
const notPassed = rows.filter((r) => r.status !== 'passed')
const invPath = resolve(app, 'test-inventory.json')
const inventory: string[] = existsSync(invPath) ? (JSON.parse(readFileSync(invPath, 'utf8')) as { tests: string[] }).tests : []
const missing = inventory.filter((id) => !ran.has(id)), added = [...ran.keys()].filter((id) => !inventory.includes(id))
const count = (k: string) => rows.filter((r) => r.id.startsWith(k + ' ')).length
console.log(`시험 목록: 단위 ${count('unit')} · 화면 ${count('e2e')} · 데스크톱·loopback ${count('node')} · TD/Blender 스크립트 ${count('python')} · 통과 안 함 ${notPassed.length} · 목록에서 빠짐 ${missing.length} · 새로 생김 ${added.length}`)
for (const r of notPassed) console.log(`  통과 안 함(${r.status}): ${r.id}`)
for (const id of missing) console.log(`  목록에 있는데 안 돌았음: ${id}`)
for (const id of added.slice(0, 40)) console.log(`  목록에 없는 새 시험: ${id}`)
if (added.length > 40) console.log(`  … 외 ${added.length - 40}개`)
if (update) {
  // 지킴 둘(위 머리말): 읽지 못한 화면 시험 파일 · 목록에서 빠지는 시험 — 둘 다 "시험이 조용히 사라짐"을 막는다
  if (e2e.errors?.length) { console.error(`목록을 고치지 않았어요 — .check/e2e.json에 읽지 못한 화면 시험이 있어요(그 시험들이 목록에서 사라짐): ${JSON.stringify(e2e.errors).slice(0, 2000)}`); process.exit(1) }
  if (missing.length && !allowRemoved) { console.error(`목록을 고치지 않았어요 — 시험 ${missing.length}개가 목록에서 빠지게 돼요(위 "목록에 있는데 안 돌았음"). 일부러 지우거나 이름을 바꾼 것이면: node tools/test-inventory.ts --update --allow-removed (이유는 커밋에)`); process.exit(1) }
  writeFileSync(invPath, JSON.stringify({ note: 'npm run check가 실제로 돌려야 하는 시험(이름). 실제와 다르면(빠짐·새로 생김) 검사 실패 — 일부러 바꿀 때 node tools/test-inventory.ts --update, 이유는 커밋에.', tests: [...ran.keys()].sort() }, null, 1) + '\n')
  console.log(`목록 갱신: ${ran.size}개(없어진 ${missing.length} · 새로 넣은 ${added.length})${notPassed.length ? ` — 통과하지 않은 시험 ${notPassed.length}개는 목록과 별개로 남아 있어요` : ''}`)
  process.exit(0)
}
const namesBad = missing.length + added.length
if (namesBad) console.log('목록이 실제와 달라요 — 일부러 바꾼 것이면: node tools/test-inventory.ts --update (시험이 빠지는 것이면 --allow-removed도, 이유는 커밋에)')
if (namesOnly) process.exit(namesBad ? 1 : 0)
if (notPassed.length || namesBad) process.exit(1)
