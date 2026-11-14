/**
 * check:outside 실행기 — 데스크톱 시험(node --test ../desktop/*.test.cjs)을 **이 실행만의 임시 폴더**(TMPDIR)에서 돌리고 끝나면 지운다.
 * 까닭(11-15 확인): 데스크톱 시험 여럿이 os.tmpdir()에 만든 폴더를 지우지 않아 /tmp에 cw-* 폴더가 수천 개(28GB) 쌓였고,
 * 전체 검사 도중 디스크가 가득 차 화면 시험이 ENOSPC로 실패했다. 시험 하나하나를 고치는 대신 실행 단위로 치운다(시험 내용은 그대로).
 * 인자는 node --test에 그대로 넘긴다. 끝 코드는 node --test의 끝 코드.
 */
import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const dir = mkdtempSync(join(process.env.TMPDIR || tmpdir(), 'cw-outside-run-'))
let code = 1
try {
  const r = spawnSync(process.execPath, ['--test', ...process.argv.slice(2)], { stdio: 'inherit', env: { ...process.env, TMPDIR: dir, TMP: dir, TEMP: dir } })
  code = r.status ?? 1
} finally {
  rmSync(dir, { recursive: true, force: true })
}
process.exit(code)
