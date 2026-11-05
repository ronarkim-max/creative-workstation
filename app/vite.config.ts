import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  test: {
    // Keep generated caches in the disposable writable cache overlay during isolated checks.
    fsModuleCachePath: './node_modules/.vite/vitest-modules',
    setupFiles: ['./src/test/setup.ts'],
    // 검사 최적화(2026-11-05): 화면이 없는 순수 로직(model·loop·tools)은 Node 환경, 화면(app)은 jsdom.
    // 전에는 모든 파일이 jsdom을 만들어 시간의 62%를 썼다. 시험 파일·개수는 같다(두 묶음 합 = 전체, check-tests가 확인).
    projects: [
      { extends: true, test: { name: 'logic', environment: 'node', include: ['src/model/**/*.test.{ts,tsx}', 'src/loop/**/*.test.{ts,tsx}', 'tools/**/*.test.ts'] } },
      { extends: true, test: { name: 'dom', environment: 'jsdom', include: ['src/**/*.test.{ts,tsx}'], exclude: ['src/model/**', 'src/loop/**', '**/node_modules/**'] } },
    ],
  },
})
