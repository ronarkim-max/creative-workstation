import { defineConfig } from '@playwright/test'
// Windows 실행본 켜 보기 전용(WIN-BUILD). 웹 서버 없음 — 묶은 exe를 직접 켠다.
export default defineConfig({ testDir: '.', timeout: 120_000, retries: 0, reporter: [['list'], ['json', { outputFile: '../.check/electron.json' }]], use: { trace: 'retain-on-failure' } })
