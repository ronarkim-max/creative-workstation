/**
 * FX-15 6차·8차: playwright.blend-real.config.ts의 globalSetup — 같은 설정을 `npx playwright test -c playwright.blend-real.config.ts`로 **바로** 돌려도
 * check:real과 같은 커널 잠금(tools/real-lock.ts)을 잡는다.
 * 8차(Codex 6차 FAIL 2): 6차는 CW_REAL_LOCKED=1이면 건너뛰어, 남거나 물려받은 그 환경 변수만으로 잠금을 우회했다. 이제 환경 변수는 보지 않는다:
 *  ① 물려받은 fd 가운데 이 잠금 파일(같은 inode)을 연 것이 있고 그 fd로 flock이 성공하면(= check:real이 쥔 같은 열린 파일 설명) 그대로 감 — 이 프로세스가 끝날 때까지 쥠
 *  ② 그런 fd가 없으면 스스로 잡음(holdLock — 보유자가 이 playwright 프로세스가 끝날 때 0.1 s 안에 풂: 마지막 보고서 쓰기(reporter onEnd)까지 잠금 안)
 *  ③ 다른 실행이 쥐고 있으면(물려받은 fd든 아니든) 시험을 하나도 안 돌리고 오류 · flock이 없으면 오류.
 * 돌려준 teardown은 잠금을 **풀지 않는다**(보고서를 다 쓴 뒤 프로세스가 끝나며 풀림) — 그사이 보유자가 먼저 끝났으면(잠금을 잃음) 오류로 실행을 실패시킴.
 */
import { BUSY_MSG, NO_FLOCK, flockBin, holdLock, inheritedLock, lockFile } from '../tools/real-lock.ts'

export default async function realLockSetup(): Promise<() => Promise<void>> {
  const lock = lockFile()
  if (!flockBin()) throw new Error(NO_FLOCK)
  const inh = inheritedLock(lock)
  if (inh === 'busy') throw new Error(BUSY_MSG)
  if (inh) { console.log(`[real-lock] check:real이 물려준 잠금(fd ${inh.fd})을 이어 쥠`); return async () => undefined }
  const h = await holdLock(lock, process.pid)
  if (h === 'no-flock') throw new Error(NO_FLOCK)
  if (h === 'busy') throw new Error(BUSY_MSG)
  let why: string | null = null
  void h.lost.then((w) => { why = w; console.error(`[real-lock] ${w}`) })
  return async () => { if (why || !h.alive()) throw new Error(`진짜 종단 잠금을 실행 중에 잃음 — ${why ?? '보유자가 끝남'} · 이번 결과는 다른 실행과 겹쳤을 수 있음`) }
}
