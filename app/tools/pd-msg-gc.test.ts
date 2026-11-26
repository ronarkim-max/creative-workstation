/**
 * RUE P1-msg 검토 1차 5 — 소리 스레드 JS 새 할당을 직접 잼: tools/pd-msg-gc.ts를 `--trace-gc --max-semi-space-size=1`로 띄워 구간마다 GC(Scavenge) 수를 셈.
 * 새 길(블록마다 시각 붙은 list·symbol 2개 + 32블록마다 사건 묶음 받기·돌려주기) 60000블록에 0 · 대조(블록마다 작은 객체 하나)는 0보다 큼(재는 법이 잡음을 보임).
 * 한계: 1 MB 새 공간 기준이라 블록당 수 바이트 밑의 할당은 못 잡는다(대조 60000개 ≈ 1 MB가 Scavenge 둘). 메인 스레드 풀기(decodePdEv)는 재는 범위 밖.
 */
import { spawnSync } from 'node:child_process'
import { resolve } from 'node:path'
import { expect, it } from 'vitest'

it('RUE P1-msg 소리 스레드 새 길 JS 할당 0(GC 횟수) · 대조는 잡힘', () => {
  const r = spawnSync(process.execPath, ['--trace-gc', '--max-semi-space-size=1', resolve('tools/pd-msg-gc.ts'), '60000'], { encoding: 'utf8', timeout: 120000 })
  expect(r.status, r.stderr).toBe(0)
  const count: Record<string, number> = {}
  let cur: string | null = null
  for (const l of r.stdout.split('\n')) {
    const b = /^@@BEGIN (\w+)/.exec(l); if (b) { cur = b[1]!; count[cur] = 0; continue }
    if (/^@@END/.test(l)) { cur = null; continue }
    if (cur && /Scavenge|Mark-Compact|Minor/.test(l)) count[cur]!++
  }
  expect(r.stdout).toMatch(/@@SINK ok/)
  expect(count).toMatchObject({ base: 0, new: 0 })
  expect(count.control).toBeGreaterThan(0)
})
