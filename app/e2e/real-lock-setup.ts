/**
 * FX-15 6차: playwright.blend-real.config.ts의 globalSetup — 같은 설정을 `npx playwright test -c playwright.blend-real.config.ts`로 **바로** 돌려도
 * check:real과 같은 커널 잠금(tools/real-lock.ts)을 잡는다. check:real 안(CW_REAL_LOCKED=1 — 이미 flock 안)이면 건너뜀.
 * 못 잡으면(다른 실행) 시험을 하나도 안 돌리고 오류 · flock이 없으면 오류. 돌려준 함수 = 풀기(playwright가 끝에 부름 — 그 전에 죽어도 보유자 tail --pid가 풂).
 */
import { BUSY_MSG, NO_FLOCK, holdLock, lockFile } from '../tools/real-lock.ts'

export default async function realLockSetup(): Promise<(() => void) | undefined> {
  if (process.env.CW_REAL_LOCKED === '1') return undefined
  const h = await holdLock(lockFile(), process.pid)
  if (h === 'no-flock') throw new Error(NO_FLOCK)
  if (h === 'busy') throw new Error(BUSY_MSG)
  return () => h.release()
}
