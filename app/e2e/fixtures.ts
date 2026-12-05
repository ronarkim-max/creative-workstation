/**
 * 모든 화면 시험이 쓰는 test. 평소에는 @playwright/test 그대로다.
 * CW_COVERAGE=1일 때만(개발 서버 위에서) 시험마다 실제로 실행된 앱 소스 파일을 모아 .check/e2e-coverage/에 남긴다
 * — "바뀐 파일에 닿는 화면 시험만" 고르는 것이 가능한지 재 보기 위한 측정(DEV_CHECKS.md §6).
 */
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { _electron, test as base, expect } from '@playwright/test'

const on = !!process.env.CW_COVERAGE
export const virtualClock = !process.env.CW_REAL_TIME

/**
 * PACKAGED-E2E(R1 2026-11-12): CW_PACKAGED_APP=<묶음의 resources/app> + CW_ELECTRON_LINUX_DIR=<공식 Electron을 푼 폴더>이면
 * 같은 화면 시험을 **묶인 실제 앱**(Electron 껍데기 · preload 다리 · file:// · 배포본 CSP)에서 돌린다 — `playwright.packaged.config.ts`.
 * 시험마다 새 앱 + 새 HOME(사용자 라이브러리·기록을 건드리지 않음). 가짜 다리(creativeConnections)를 까는 시험은 여기서 못 돈다(preload가 진짜를 넣음).
 */
const PACKAGED = process.env.CW_PACKAGED_APP, ELECTRON_DIR = process.env.CW_ELECTRON_LINUX_DIR
const packagedPage: Parameters<typeof base.extend>[0] = !PACKAGED ? {} : {
  page: async ({}, provide) => { // eslint-disable-line no-empty-pattern
    if (!ELECTRON_DIR) throw new Error('CW_PACKAGED_APP에는 CW_ELECTRON_LINUX_DIR도 필요해요')
    const home = mkdtempSync(join(tmpdir(), 'cw-packaged-'))
    process.env.CW_PACKAGED_HOME = home // REAL-WAV-01: 그 앱의 HOME(시험이 그 앱의 연결 비밀 값·저장 파일을 읽을 수 있게 — 앱 쪽 검사는 그대로)
    const app = await _electron.launch({ executablePath: join(ELECTRON_DIR, 'electron'), args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--use-fake-device-for-media-stream' /* 장치 없는 기계에서 권한 판정만 보려고(가짜 장치 — 권한 창을 건너뛰는 설정은 넣지 않음) */, PACKAGED] /* 화면 없는 기계에서도 WebGL2(소프트웨어) — 없으면 3D가 점 그림(canvas2d)으로 떨어져 그림 시험의 뜻이 달라짐 */, env: { ...process.env, HOME: home, XDG_CONFIG_HOME: join(home, '.config'), NODE_OPTIONS: '', CW_CLI_CLAUDE: join(home, 'no-claude-cli'), CW_CLI_CODEX: join(home, 'no-codex-cli') /* AI-AUTO-PLAN-CLI: 시험 기계에 진짜 구독 CLI가 있어도 묶인 앱 시험이 그것을 부르지 않게(없는 경로) */ } as Record<string, string> })
    const page = await app.firstWindow()
    await app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows()[0]; w?.setContentSize(1440, 900) })
    const index = page.url().split('?')[0]!.split('#')[0]!
    await page.addInitScript(() => { try { localStorage.setItem('cw.keepTools.v1', '1') } catch { /* 저장소 없음 */ } })
    const goto = page.goto.bind(page)
    // 묶인 앱의 다리는 주소가 정확히 index.html일 때만 답한다(main.cjs assertTrustedFrame — 약하게 하지 않음) → `?start=`을 주소에 붙이지 않고
    // 사람이 하듯 시작 화면에서 그 카드를 누른다(시험 장면 줄의 예제 · 입자→소리 예제 · 작품 1 — EXTERNAL-BASE-01 뒤 시험 전용 입구).
    const CARD: Record<string, string> = { example: '예제로', sim: '입자 → 소리 예제', work1: '작품 1' }
    page.goto = async (url, options) => {
      if (!url.startsWith('/')) return goto(url, options)
      const start = new URLSearchParams(url.split('?')[1] ?? '').get('start')
      const r = await goto(index, options)
      if (start && CARD[start]) {
        await page.getByRole('button', { name: CARD[start]!, exact: true }).click()
        const go = page.getByRole('button', { name: '이걸로 시작', exact: true })
        if (await go.isVisible().catch(() => false)) await go.click()
      }
      return r
    }
    await provide(page)
    await app.close().catch(() => undefined)
  },
}

export const test = base.extend<{ coverage: void; outsideBlender: boolean }>({
  ...packagedPage,
  /**
   * BLEND-ALL-01(사용자 2026-11-18 22:07 "우리 앱 안에 있는 블렌더로 전부 다"): 따로 설치한 Blender 다리는 기본 꺼짐.
   * 바깥 Blender 길(그림 7422·구조·값 다리·뒤에서 켜기)을 보는 시험만 `test.use({ outsideBlender: true })`로 켠다 — 사람이 '따로 설치한 Blender도 쓰기'를 켠 것과 같음.
   */
  outsideBlender: [false, { option: true }],
  coverage: [async ({ page, outsideBlender }, use, info) => {
    if (outsideBlender) await page.addInitScript(() => { try { localStorage.setItem('cw.externalBlender.v1', 'on') } catch { /* 저장소 없음 */ } })
    // VCLOCK-01(DEV_CHECKS §10): 시험마다 제어 가능한 시계를 깐다 — 시간은 평소처럼 흐르고, "앱 시간 N초 쌓기"만 빨리 감는다(e2e/wait.ts).
    // CW_REAL_TIME=1이면 깔지 않는다(전부 현실 시간 — 비교·의심될 때).
    // @realtime 태그 시험(실제 소리·보내는 빈도·그림 fps·느림 알림)은 시계를 깔지 않는다 — 깔린 시계는 rAF 간격이 들쭉날쭉해(실측 2026-11-06:
    // 느림 알림이 거짓으로 뜸) 현실 시간을 재는 시험의 뜻을 바꾸기 때문.
    // EXTERNAL-BASE-01: 앱 안 계산 길을 지키는 고정 장면(예전 예제·입자 → 소리·작품 1)은 시험 전용 입구로만 — 시험마다 그 입구를 켠다(사용자 앱에는 켜는 길 없음).
    // 사용자에게 보이는 화면(입구 꺼짐)은 e2e/external-examples.spec.ts가 열쇠를 지운 뒤 따로 본다.
    await page.addInitScript(() => { try { localStorage.setItem('cw.testScenes.v1', '1') } catch { /* 저장소 없음 */ } })
    if (virtualClock && !info.tags.includes('@realtime')) await page.clock.install()
    // FX-15(W1 11-26): CW_PW_CPU_THROTTLE=N(예: 8)이면 화면 쪽 CPU를 N배 느리게(Chromium CDP) — 부하에 흔들리는 시험을 부하 없이도 재현·확인하려고. 평소에는 안 켬.
    const throttle = Number(process.env.CW_PW_CPU_THROTTLE)
    if (throttle > 1 && !PACKAGED) { const cdp = await page.context().newCDPSession(page); await cdp.send('Emulation.setCPUThrottlingRate', { rate: throttle }) }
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
