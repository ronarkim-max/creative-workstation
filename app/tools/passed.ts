/**
 * 같은 검사를 두 번 돌리지 않기(2026-11-05, CHECK-ONCE-01). 전체 검사(`npm run check`)가 끝까지 통과하면 그때의 **작업 내용**
 * (커밋 여부와 무관한 파일 내용의 git tree id)을 .check/passed.json에 적는다. 내용이 하나라도 다르면 다른 상태다.
 *   node tools/passed.ts --mark   — npm run check 끝에서만 부른다
 *   node tools/passed.ts          — 지금 내용이 이미 전체 통과했으면 0, 아니면 1(이유 출력)
 * 커밋만 하고 내용이 같으면 push 전에 전체 검사를 다시 돌릴 필요가 없다. CI는 이것과 상관없이 늘 전체를 돈다.
 */
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync, copyFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const app = resolve(new URL('..', import.meta.url).pathname), repo = resolve(app, '..')
const file = resolve(app, '.check/passed.json')

/** 지금 작업 트리 내용의 tree id(무시 파일 제외). 진짜 index는 건드리지 않는다. */
export function contentTree(): string {
  const dir = mkdtempSync(join(tmpdir(), 'cw-tree-')), index = join(dir, 'index')
  try {
    const real = execFileSync('git', ['rev-parse', '--git-path', 'index'], { cwd: repo, encoding: 'utf8' }).trim()
    if (existsSync(resolve(repo, real))) copyFileSync(resolve(repo, real), index)
    const env = { ...process.env, GIT_INDEX_FILE: index }
    execFileSync('git', ['add', '-A', '.'], { cwd: repo, env })
    return execFileSync('git', ['write-tree'], { cwd: repo, env, encoding: 'utf8' }).trim()
  } finally { rmSync(dir, { recursive: true, force: true }) }
}

type Real = { ran: boolean; ok?: boolean; tree?: string; subset?: string[]; at: string; why?: string[]; passed?: number; failed?: number; flaky?: number; skipped?: number }
export type Passed = { tree?: string; at?: string; head?: string; real?: Real; realSubset?: Real; realNotRun?: Real }
/** passed.json 읽기 — 없거나 깨졌으면 null(깨진 기록을 통과로 읽지 않음) */
export function readPassed(f = file): Passed | null { if (!existsSync(f)) return null; try { return JSON.parse(readFileSync(f, 'utf8')) as Passed } catch { return null } }
/**
 * 기록과 지금 내용으로 답(순수 — 시험용). 기본 종료 코드는 `npm run check`(가짜 다리 묶음)만의 답 — check:changed가 이것으로 같은 검사를 두 번 안 돌림.
 * '다시 돌릴 필요 없음'과 day(하루 끝 검사 = check + check:real)의 0은 진짜 종단 묶음이 **이 내용에서 · 묶음 전체로 · 통과**했을 때만.
 */
export function verdict(last: Passed | null, tree: string, day: boolean): { code: 0 | 1; lines: string[] } {
  const real = last?.real, lines: string[] = []
  const realDone = !!real && real.ran && real.ok === true && !real.subset && real.tree === tree
  lines.push(!real ? '진짜 종단 묶음(check:real): 기록 없음' : !real.ran ? `진짜 종단 묶음(check:real): 안 돌림(${real.at}) — ${(real.why ?? []).join(' · ')}`
    : `진짜 종단 묶음(check:real${real.subset ? ` — 일부만: ${real.subset.join(' ')}` : ''}): ${real.ok ? '통과' : '실패'} — 통과 ${real.passed ?? 0} · 최종 실패 ${real.failed ?? 0} · 재시도 통과 ${real.flaky ?? 0} · 건너뜀 ${real.skipped ?? 0}(${real.at})${real.tree === tree ? ' — 지금 내용' : ' — 그 뒤 내용이 바뀜'}`)
  // 7차: 일부만 돌린 것·안 돌린 것은 따로 보여 줌(하루 끝 판정에는 안 씀 — 전체 결과 real만)
  const sub = last?.realSubset, nr = last?.realNotRun
  if (sub) lines.push(`  일부만 돌린 마지막 실행: ${sub.ok ? '통과' : '실패'}(${(sub.subset ?? []).join(' ')} · ${sub.at}${sub.tree === tree ? ' · 지금 내용' : ''}) — 하루 끝 판정에는 안 셈`)
  if (nr && (!real || nr.at > real.at)) lines.push(`  마지막 시도는 안 돌림(${nr.at}) — ${(nr.why ?? []).join(' · ')}`)
  if (last?.tree === tree) {
    if (realDone) { lines.push(`이 내용은 npm run check와 진짜 종단 묶음을 모두 통과했어요(${last.at}, 그때 HEAD ${last.head}) — 다시 돌릴 필요 없음`); return { code: 0, lines } }
    lines.push(`이 내용은 npm run check를 통과했어요(${last.at}, 그때 HEAD ${last.head}) — 하루 끝 검사는 아직: 진짜 종단 묶음이 이 내용에서 전체 통과하지 않음(npm run check:real)`)
    return { code: day ? 1 : 0, lines }
  }
  lines.push(last?.tree ? `마지막 전체 통과(${last.at}) 뒤 내용이 바뀌었어요 — 전체 검사가 필요해요` : '전체 검사 통과 기록이 없어요')
  return { code: 1, lines }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const tree = contentTree()
  if (process.argv.includes('--mark')) {
    // FX-14: 진짜 종단 묶음 결과(`real`, tools/check-real.ts)는 따로 적히므로 지우지 않고 둔다(어느 내용에서 돌았는지는 real.tree)
    const prev = readPassed() ?? {}
    writeFileSync(file, JSON.stringify({ tree, at: new Date().toISOString(), head: execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: repo, encoding: 'utf8' }).trim(), ...(prev.real ? { real: prev.real } : {}) }, null, 1) + '\n')
    console.log(`전체 검사 통과 기록: 내용 ${tree.slice(0, 10)}`)
  } else {
    const v = verdict(readPassed(), tree, process.argv.includes('--day')) // --day: 하루 끝 검사 전체를 물음(check + check:real)
    for (const l of v.lines) console.log(l)
    process.exit(v.code)
  }
}
