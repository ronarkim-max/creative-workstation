// CW-004 임시(커밋 안 함): 이 환경엔 Playwright 1.64가 찾는 브라우저 1248이 없고 1243(Playwright 1.63용)만 있음 → 1243 headless shell을 가리킴. 시험 내용은 원래 설정 그대로.
import base from './playwright.config'
import { defineConfig } from '@playwright/test'
export default defineConfig({ ...base, use: { ...base.use, launchOptions: { executablePath: '/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell' } } })
