import { defineConfig } from '@playwright/test'

// BLEND-EMBED-01(#112) 진짜 종단: 묶인 앱(Electron · preload · file:// · 배포본 CSP) + **진짜 Blender**(bpy가 깔린 Python — CW_BLENDER_SIDECAR) + 진짜 음악 엔진.
// 평소 `npm run check`에는 안 들어간다(Electron 런타임과 bpy가 있어야 함). 시험이 스스로 UI를 빌드해 임시 폴더에 앱을 차린다(웹 서버 없음).
// 쓰기: CW_ELECTRON_LINUX_DIR=<electron 푼 폴더> CW_BLENDER_SIDECAR=<bpy 깔린 python> xvfb-run -a npx playwright test -c playwright.blend-real.config.ts
export default defineConfig({
  testDir: './e2e',
  testMatch: ['blend-embed-real.spec.ts', 'blend-all-real.spec.ts', 'blend-mat-real.spec.ts', 'ai-blend-keep-real.spec.ts', 'artwork-tidewell-real.spec.ts', 'open-blend-near-real.spec.ts', 'blend-to-td-real.spec.ts', 'pk02-pk18-real.spec.ts', 'tide-anim-real.spec.ts', 'blend-rt-time-real.spec.ts', 'blend-max-real.spec.ts', 'i119-chain-real.spec.ts', 'mesh-embed-real.spec.ts', 'artwork-interplay-real.spec.ts', 'semport-blend-real.spec.ts', 'semport-port-ui-real.spec.ts', 'demos-real.spec.ts' /* DEMO-01~05(12-02) */, 'music-sample-real.spec.ts' /* FX-05: 앱 관리 사본(Blender 없이 돎) */],
  globalSetup: './e2e/real-lock-setup.ts', // FX-15 6차: check:real과 같은 커널 잠금(flock) — 바로 돌려도 겹치지 않게
  workers: 1,
  retries: 0,
  timeout: 420_000,
  reporter: [['list'], ['json', { outputFile: '.check/e2e-blend-real.json' }]],
  use: { trace: 'retain-on-failure' },
})
