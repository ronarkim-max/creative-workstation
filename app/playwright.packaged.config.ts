import { defineConfig } from '@playwright/test'

// PACKAGED-E2E(R1): 묶인 실제 앱(Electron · preload · file:// · 배포본 CSP)에서 도는 화면 시험. 평소 `npm run check`에는 안 들어간다(Electron 런타임이 있어야 함).
// 쓰기: CW_PACKAGED_APP=<묶음>/resources/app CW_ELECTRON_LINUX_DIR=<electron 푼 폴더> xvfb-run -a npx playwright test -c playwright.packaged.config.ts
// 가짜 다리(window.creativeConnections)를 까는 시험은 뺀다 — preload가 진짜 다리를 넣으므로 뜻이 달라진다.
export default defineConfig({
  testDir: './e2e',
  testMatch: ['mic-permission.spec.ts', 'r0-one-lap.spec.ts', 'smoke.spec.ts', 'skill-reuse.spec.ts', 'adopt.spec.ts', 'audio-select-mounted.spec.ts', 'node-tools.spec.ts', 'views.spec.ts', 'sim.spec.ts', 'scene.spec.ts', 'artwork.spec.ts', 'port.spec.ts', 'port-mount.spec.ts', 'trajectory-mount.spec.ts', 'preview.spec.ts', 'midi.spec.ts', 'fit.spec.ts', 'dock.spec.ts', 'causal-recorded.spec.ts', 'fragment-state-feedback.spec.ts', 'fragment-state-redo.spec.ts', 'shadow-apply.spec.ts', 'state-switch.spec.ts', 'notice-swallow.spec.ts'],
  // 묶인 앱에서는 뜻이 달라지거나 Playwright가 닿지 못해 빼는 것(제품 결함이 아님 — 2026-11-12 하나씩 확인):
  //  · 가짜 데스크톱 다리를 까는 시험(preload가 진짜 다리를 넣음) · 가짜 로컬 AI 답을 기대하는 시험(진짜 다리는 실제 AI를 부름)
  //  · 저장·열기(실행본은 운영체제 저장/열기 창 — Playwright가 못 누름. 사람이 실기기에서 확인: REAL_APP_CHECKLIST)
  //  · 브라우저 저장소(IndexedDB 라이브러리)를 직접 읽는 시험(묶인 앱은 파일 저장소) · `?fakeMidi=`처럼 주소 질의로 가짜 장치를 켜는 시험 · 내려받기 사건을 기다리는 시험(PD-06)
  //  · 새로 고침 뒤에도 `?start=`로 같은 예제가 다시 뜨는 것에 기대는 시험(묶인 앱 주소에는 질의를 붙일 수 없음 — 다리가 정확한 주소만 믿음)
  grepInvert: /가짜 데스크톱|기능 묶음 AI는|기능 묶음 밖 AI|파일 왕복|JSON 저장·열기|PROJECT-RECOVERY-01|UCR-FORMAT-Q|나란히는 저장된 과거 비율|패널 자유 이동|분할과 패널 복원|하단 매뉴얼은|결과 화면 몰입|패널을 다른 칸에 넣고|공유 경계는 이웃을|PD-02 앱 안 AI 경로|DL-063 AI 보정안|PD-06 한 작품 한 바퀴|브라우저가 기록한 3D 표면 궤적|GAP-025/,
  workers: 1,
  retries: 0,
  reporter: [['list'], ['json', { outputFile: '.check/e2e-packaged.json' }]],
  use: { trace: 'retain-on-failure' },
})
