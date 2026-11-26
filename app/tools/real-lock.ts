/**
 * FX-15 6차(Codex 5차 — 파일 잠금 + 죽은 잠금 걷기는 경쟁을 다 막을 수 없음): 진짜 종단 묶음의 잠금은 **커널 잠금**(util-linux `flock`)으로.
 * 잡은 프로세스(와 잠금 fd를 물려받은 자식들)가 끝나거나 죽으면 커널이 저절로 풂 → 걷기·패 비교·held() 검사가 없음.
 *  - `npm run check:real`: tools/check-real.ts가 잠금 파일을 열고 그 fd를 `flock -n 3`에 넘겨 잠금(flock(2)은 열린 파일 설명에 붙어 그 fd가 쥠) →
 *    옛 보고서 지우기·playwright 실행 전체가 잠금 안. playwright에도 같은 fd를 넘겨(CW_REAL_LOCKED=1) check:real node가 죽어도 묶음이 끝날 때까지 잡혀 있음.
 *    (처음 판은 `flock … node check-real.ts`로 다시 띄웠으나 node가 자식에게 그 fd를 안 물려줘, node가 죽으면 playwright가 도는 중에 풀림 — 실측으로 바꿈)
 *  - 같은 설정을 playwright로 바로 돌릴 때: playwright.blend-real.config.ts의 globalSetup(e2e/real-lock-setup.ts)이 holdLock으로 같은 잠금을 잡음
 *    (CW_REAL_LOCKED=1이면 이미 잡은 check:real 안이라 건너뜀). 못 잡으면 시험을 하나도 안 돌리고 오류.
 *  - flock이 없는 기계(이 묶음은 리눅스 VM 전용)면 돌리지 않고 분명한 오류(check:real 종료 4).
 */
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'

export const BUSY = 75 // flock -E: 다른 실행이 잡고 있음(EX_TEMPFAIL — 시험·node 종료 코드와 겹치지 않게)
/** 잠금 파일 자리(.check/e2e-blend-real.lock — CW_CHECK_DIR로 바꿀 수 있음: 시험용) */
export const checkDir = (env: Record<string, string | undefined> = process.env) => env.CW_CHECK_DIR ? resolve(env.CW_CHECK_DIR) : resolve(new URL('..', import.meta.url).pathname, '.check')
export const lockFile = (env: Record<string, string | undefined> = process.env) => resolve(checkDir(env), 'e2e-blend-real.lock')
/** flock 실행 파일(CW_FLOCK_BIN으로 바꿀 수 있음: 시험용) — 없으면 null */
export function flockBin(env: Record<string, string | undefined> = process.env, has: (p: string) => boolean = existsSync): string | null {
  if (env.CW_FLOCK_BIN) return has(env.CW_FLOCK_BIN) ? env.CW_FLOCK_BIN : null
  return ['/usr/bin/flock', '/bin/flock'].find(has) ?? null
}
export const NO_FLOCK = 'flock(util-linux)이 없음 — 진짜 종단 묶음은 겹쳐 돌면 같은 보고서를 함께 써서, 잠글 수 없는 기계에서는 돌리지 않아요(리눅스 VM 전용)'
export const BUSY_MSG = '다른 진짜 종단 실행(check:real 또는 playwright -c playwright.blend-real.config.ts)이 같은 잠금을 잡고 있어요 — 끝난 뒤 다시'

/**
 * 잠금을 잡고 owner 프로세스가 살아 있는 동안 쥐는 보유자(`flock -n -o <잠금> sh -c 'echo ok; exec tail --pid=<owner> -s 0.1 -f /dev/null'`)를 띄움.
 * -o: 잠금은 flock 프로세스만 쥠(tail에 안 물려줌) → release(flock을 죽임)·owner 죽음(tail이 0.1 s 안에 끝나 flock도 끝남) 둘 다 바로 풂. 돌려줌: 잡음({release}) · 'busy' · 'no-flock'.
 */
export function holdLock(lock: string, owner: number, env: Record<string, string | undefined> = process.env): Promise<{ release(): void } | 'busy' | 'no-flock'> {
  const fl = flockBin(env)
  if (!fl) return Promise.resolve('no-flock')
  mkdirSync(dirname(lock), { recursive: true })
  return new Promise((ok, no) => {
    const c = spawn(fl, ['-n', '-o', '-E', String(BUSY), lock, 'sh', '-c', `echo ok; exec tail --pid=${owner} -s 0.1 -f /dev/null`], { stdio: ['ignore', 'pipe', 'inherit'] })
    let done = false
    c.stdout.on('data', (b: Buffer) => { if (!done && String(b).includes('ok')) { done = true; c.stdout.destroy(); c.unref(); ok({ release: () => { c.kill('SIGKILL') } }) } })
    c.on('error', (e) => { if (!done) { done = true; no(e) } })
    c.on('exit', (code) => { if (!done) { done = true; if (code === BUSY) ok('busy'); else no(new Error(`flock 보유자가 잡기 전에 끝남(종료 ${code})`)) } })
  })
}
