/**
 * 모든 화면 시험이 쓰는 test. 평소에는 @playwright/test 그대로다.
 * CW_COVERAGE=1일 때만(개발 서버 위에서) 시험마다 실제로 실행된 앱 소스 파일을 모아 .check/e2e-coverage/에 남긴다
 * — "바뀐 파일에 닿는 화면 시험만" 고르는 것이 가능한지 재 보기 위한 측정(DEV_CHECKS.md §6).
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { test as base, expect } from '@playwright/test'

const on = !!process.env.CW_COVERAGE
export const virtualClock = !process.env.CW_REAL_TIME

export const test = base.extend<{ coverage: void }>({
  coverage: [async ({ page }, use, info) => {
    // VCLOCK-01(DEV_CHECKS §10): 시험마다 제어 가능한 시계를 깐다 — 시간은 평소처럼 흐르고, "앱 시간 N초 쌓기"만 빨리 감는다(e2e/wait.ts).
    // CW_REAL_TIME=1이면 깔지 않는다(전부 현실 시간 — 비교·의심될 때).
    // @realtime 태그 시험(실제 소리·보내는 빈도·그림 fps·느림 알림)은 시계를 깔지 않는다 — 깔린 시계는 rAF 간격이 들쭉날쭉해(실측 2026-11-06:
    // 느림 알림이 거짓으로 뜸) 현실 시간을 재는 시험의 뜻을 바꾸기 때문.
    if (virtualClock && !info.tags.includes('@realtime')) await page.clock.install()
    if (!on) { await use(); return }
    await page.coverage.startJSCoverage({ resetOnNavigation: false })
    const started = Date.now()
    await use()
    const duration = Date.now() - started
    const entries = await page.coverage.stopJSCoverage()
    const files = new Set<string>()
    for (const e of entries) {
      const m = /\/(src\/[^?#]+)/.exec(new URL(e.url).pathname)
      if (!m) continue
      // 첫 함수 = 모듈 맨 위(불러오기만 해도 돎). 그 밖의 함수가 한 번이라도 돌았으면 "이 시험이 이 파일을 썼다"
      if (e.functions.slice(1).some((f) => f.ranges[0] && f.ranges[0].count > 0)) files.add(m[1]!)
    }
    mkdirSync('.check/e2e-coverage', { recursive: true })
    const id = `${info.file.split('/e2e/')[1]} › ${info.title}`
    writeFileSync(`.check/e2e-coverage/${info.testId}.json`, JSON.stringify({ id, duration, files: [...files].sort() }))
  }, { auto: true }],
})
export { expect }
