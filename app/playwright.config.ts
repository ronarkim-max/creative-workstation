import { defineConfig, devices } from '@playwright/test'

// 검사 최적화(2026-11-05): 화면 시험은 개발 서버(수백 개 모듈을 따로 보냄)가 아니라 **실제로 배포되는 빌드**(vite build → vite preview)에 돌린다.
// 매번 새로 빌드해서(약 1초) 옛 빌드로 시험하는 일이 없게 하고, 개발 서버(5173)와 겹치지 않게 다른 포트를 쓴다.
// 병렬(workers 2)은 이 2코어 기계에서 약 10%만 빨라지고 시간에 민감한 시험이 흔들려(3번 중 1번 실패) 쓰지 않는다 — 기본(코어 절반)을 그대로.
const PORT = Number(process.env.CW_PW_PORT) || 4173 // 병렬 작업(worktree 여러 개)은 CW_PW_PORT로 서로 다른 포트 — 남의 서버를 재사용하지 않게

export default defineConfig({
  testDir: './e2e',
  // 묶인 실제 앱에서만 뜻이 있는 시험(진짜 권한 처리기) — 평소 검사에서는 돌리지 않는다(건너뜀으로 남기지 않음). `npm run check:packaged`가 돌린다.
  testIgnore: ['**/mic-permission.spec.ts', '**/real-wav.spec.ts' /* REAL-WAV-01: 진짜 파일 저장은 묶인 앱에만 */, '**/blend-embed-real.spec.ts' /* #112: 묶인 앱 + 진짜 Blender(bpy) — playwright.blend-real.config.ts */],
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  // .check/e2e.json = 시험 목록 지킴(tools/test-inventory.ts)이 읽는다
  reporter: [['list'], ['json', { outputFile: '.check/e2e.json' }]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'retain-on-failure',
    // 기존 시험은 "도구 계속 보이기"를 켠 상태(사람처럼 마우스를 먼저 움직이지 않으므로). 몰입 동작은 views.spec의 전용 시험에서.
    storageState: { cookies: [], origins: [{ origin: `http://localhost:${PORT}`, localStorage: [{ name: 'cw.keepTools.v1', value: '1' }] }] },
  },
  projects: [
    {
      name: 'chromium-desktop',
      // LOCAL-CI-01(2026-11-09, Actions 무료 몫 소진): 로컬에서 이미 깔린 Chromium을 쓸 때만 CW_PW_CHROMIUM=<실행 파일>(새로 내려받지 않음).
      // 없으면 Playwright 기본 브라우저(CI·평소 그대로).
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 }, ...(process.env.CW_PW_CHROMIUM ? { launchOptions: { executablePath: process.env.CW_PW_CHROMIUM } } : {}) },
    },
  ],
  // CW_COVERAGE=1: 시험마다 실행된 소스 파일을 재는 측정(e2e/fixtures.ts, DEV_CHECKS.md §7) — 파일 단위로 보려고 개발 서버 위에서.
  webServer: {
    command: process.env.CW_COVERAGE ? `npx vite --port ${PORT} --strictPort` : `npx vite build && npx vite preview --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
    timeout: 60_000,
  },
})
