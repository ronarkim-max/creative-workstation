/**
 * CW-001 "트리의 모든 경로가 인덱스에 1회 존재하며 텍스트·바이너리·미조회·읽기 오류와 검증된 내용을 혼동하지 않는다" — 지금 트리의 파일 색인을 만든다.
 * 쓰기: `node app/tools/file-index.ts`(→ docs/working/FILE_INDEX.md) · 견주기만: `--check`(색인과 지금 트리의 경로가 다르면 목록을 보이고 exit 1).
 * 정직: 이 도구는 **바이트를 읽어 종류·크기를 잰 것**이다. "읽음"은 기계가 읽었다는 뜻이지 누가 내용을 검토·검증했다는 뜻이 아니다(그 구분을 색인 머리에 적는다).
 * 경로는 git이 따라가는 파일(`git ls-files`)만 — 무시된 파일·빌드 산출물은 넣지 않는다.
 */
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync, statSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'

const root = resolve(import.meta.dirname, '../..'), out = resolve(root, 'docs/working/FILE_INDEX.md')
const git = (...a: string[]) => execFileSync('git', a, { cwd: root, encoding: 'utf8', maxBuffer: 64 << 20 })
const paths = git('ls-files', '-z').split('\0').filter(Boolean).filter((p) => p !== 'docs/working/FILE_INDEX.md').sort()
type Row = { path: string; kind: 'text' | 'binary' | 'unread'; bytes: number | null; why?: string }
const rows: Row[] = paths.map((path) => {
  try {
    const st = statSync(resolve(root, path)), buf = readFileSync(resolve(root, path))
    return { path, kind: buf.subarray(0, 8192).includes(0) ? 'binary' : 'text', bytes: st.size }
  } catch (e) { return { path, kind: 'unread', bytes: null, why: e instanceof Error ? e.message.slice(0, 80) : 'read error' } }
})
if (process.argv.includes('--check')) {
  if (!existsSync(out)) { console.error('FILE_INDEX.md가 없어요 — node app/tools/file-index.ts'); process.exit(1) }
  const listed = [...readFileSync(out, 'utf8').matchAll(/^\| `([^`]+)` \|/gm)].map((m) => m[1]!)
  const dup = listed.filter((p, i) => listed.indexOf(p) !== i), now = new Set(paths), was = new Set(listed)
  const missing = paths.filter((p) => !was.has(p)), gone = listed.filter((p) => !now.has(p))
  console.log(`색인 ${listed.length}줄 · 지금 트리 ${paths.length}개 · 색인에 없는 것 ${missing.length} · 없어진 것 ${gone.length} · 겹친 줄 ${dup.length}`)
  for (const p of missing.slice(0, 20)) console.log(`  + ${p}`)
  for (const p of gone.slice(0, 20)) console.log(`  - ${p}`)
  process.exit(missing.length || gone.length || dup.length ? 1 : 0)
}
const sha = git('rev-parse', '--short', 'HEAD').trim(), count = (k: Row['kind']) => rows.filter((r) => r.kind === k).length
const byTop = new Map<string, number>(); for (const r of rows) { const top = r.path.includes('/') ? r.path.split('/').slice(0, 2).join('/') : '(루트)'; byTop.set(top, (byTop.get(top) ?? 0) + 1) }
const text = [
  '# 파일 색인 (CW-001) — 기계가 만든 목록',
  '',
  `기준: 커밋 \`${sha}\` 위의 작업 트리 · git이 따라가는 파일 ${rows.length}개(이 색인 파일 자신은 뺌) · 만든 도구 \`app/tools/file-index.ts\`(\`--check\`로 지금 트리와 견줌).`,
  '',
  '**읽는 법(혼동하지 않게):** "종류"는 도구가 바이트를 읽어 잰 것이다 — text(앞 8KB에 0 바이트 없음) · binary · unread(읽기 오류, 이유를 적음).',
  '**이 색인은 "내용을 누가 검토·검증했다"는 뜻이 아니다.** 검증된 내용은 시험 목록(`app/test-inventory.json`)과 `STATUS_REGISTRY.md`가 따로 말한다. 무시된 파일·빌드 산출물·외부 자료는 여기 없다(미조회).',
  '',
  `합계: text ${count('text')} · binary ${count('binary')} · unread ${count('unread')}`,
  '',
  '| 폴더(둘째 단계까지) | 파일 수 |', '|---|---|', ...[...byTop].sort().map(([k, n]) => `| \`${k}\` | ${n} |`),
  '',
  '| 경로 | 종류 | 바이트 |', '|---|---|---|', ...rows.map((r) => `| \`${r.path}\` | ${r.kind}${r.why ? ` — ${r.why}` : ''} | ${r.bytes ?? '—'} |`),
  '',
].join('\n')
writeFileSync(out, text)
console.log(`${out}: ${rows.length}줄(text ${count('text')} · binary ${count('binary')} · unread ${count('unread')})`)
