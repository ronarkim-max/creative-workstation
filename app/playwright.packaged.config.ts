import { defineConfig } from '@playwright/test'

// PACKAGED-E2E(R1): 묶인 실제 앱(Electron · preload · file:// · 배포본 CSP)에서 도는 화면 시험. 평소 `npm run check`에는 안 들어간다(Electron 런타임이 있어야 함).
// 쓰기: CW_PACKAGED_APP=<묶음>/resources/app CW_ELECTRON_LINUX_DIR=<electron 푼 폴더> xvfb-run -a npx playwright test -c playwright.packaged.config.ts
// 가짜 다리(window.creativeConnections)를 까는 시험은 뺀다 — preload가 진짜 다리를 넣으므로 뜻이 달라진다.
export default defineConfig({
  testDir: './e2e',
  testMatch: ['mic-permission.spec.ts', 'expr-memory.spec.ts' /* EXPR-MEMORY-01: delay 되먹임이 배포본 CSP에서 실제 소리 스레드로 */, 'js-box.spec.ts' /* JS-BOX-01: 상자 스레드(Worker)·QuickJS가 file://·배포본 CSP에서 뜨는지 */, 'js-box-wav.spec.ts' /* JS-BOX-WAV-01: 실제 소리 = 그려 낸 소리 */, 'real-wav.spec.ts' /* REAL-WAV-01: 실제 앱이 저장한 WAV 파일을 다시 읽음 */, 'r0-one-lap.spec.ts', 'smoke.spec.ts', 'skill-reuse.spec.ts', 'adopt.spec.ts', 'audio-select-mounted.spec.ts', 'node-tools.spec.ts', 'views.spec.ts', 'sim.spec.ts', 'scene.spec.ts', 'artwork.spec.ts', 'port.spec.ts', 'port-mount.spec.ts', 'trajectory-mount.spec.ts', 'preview.spec.ts', 'midi.spec.ts', 'fit.spec.ts', 'dock.spec.ts', 'causal-recorded.spec.ts', 'fragment-state-feedback.spec.ts', 'fragment-state-redo.spec.ts', 'shadow-apply.spec.ts', 'state-switch.spec.ts', 'notice-swallow.spec.ts', 'expr-picture.spec.ts' /* EXPR-PICTURE-01: 묶인 앱의 실제 결과 픽셀 · 저장 내용 → 다시 열기(저장 창은 건너뜀 — e2e/save.ts) */, 'js-box-replay.spec.ts' /* JS-BOX-REPLAY-01: 승인 전 0 · 승인 뒤 기록 재현(파일 라이브러리) */, 'music.spec.ts', 'music-seq.spec.ts', 'music-modules.spec.ts', 'music-sample.spec.ts', 'music-rack.spec.ts' /* MUSIC-RACK도 · MUSIC-V1: 처리기 파일(cw-music)·file://·배포본 CSP에서 실제 적용 프레임 · 저장·다시 열기 · WAV */],
  // 묶인 앱에서는 뜻이 달라지거나 Playwright가 닿지 못해 빼는 것(제품 결함이 아님 — 2026-11-12 하나씩 확인):
  //  · 가짜 데스크톱 다리를 까는 시험(preload가 진짜 다리를 넣음) · 가짜 로컬 AI 답을 기대하는 시험(진짜 다리는 실제 AI를 부름)
  //    (AI-GROUP-ANY(R3)도 가짜 로컬 AI 답을 까는 시험 — R3에서 추가할 때 이 목록에 안 넣어 묶인 앱에서 진짜 Ollama를 불러 실패했음. 브라우저 화면 시험에서는 그대로 돈다)
  //  · 저장·열기(실행본은 운영체제 저장/열기 창 — Playwright가 못 누름. 사람이 실기기에서 확인: REAL_APP_CHECKLIST)
  //  · 브라우저 저장소(IndexedDB 라이브러리)를 직접 읽는 시험(묶인 앱은 파일 저장소) · `?fakeMidi=`처럼 주소 질의로 가짜 장치를 켜는 시험 · 내려받기 사건을 기다리는 시험(PD-06)
  //  · 새로 고침 뒤에도 `?start=`로 같은 예제가 다시 뜨는 것에 기대는 시험(묶인 앱 주소에는 질의를 붙일 수 없음 — 다리가 정확한 주소만 믿음)
  grepInvert: /AI-GROUP-ANY\(R3\)|가짜 데스크톱|기능 묶음 AI는|기능 묶음 밖 AI|파일 왕복|JSON 저장·열기|PROJECT-RECOVERY-01|UCR-FORMAT-Q|나란히는 저장된 과거 비율|패널 자유 이동|분할과 패널 복원|하단 매뉴얼은|결과 화면 몰입|패널을 다른 칸에 넣고|공유 경계는 이웃을|PD-02 앱 안 AI 경로|DL-063 AI 보정안|PD-06 한 작품 한 바퀴|브라우저가 기록한 3D 표면 궤적|GAP-025/,
  workers: 1,
  retries: 0,
  // PACKAGED-TIMEOUT(2026-11-12 R4-0): 묶인 앱 시험은 제어 시계(VCLOCK-01)가 없어 앱 시간이 벽시계로 흐르고 그림도 소프트웨어 렌더링이다 → 긴 한 흐름(부분 채택)이
  // 내용은 다 통과하면서 29.9~33.3초(4회 측정)로 기본 30초 한도에 걸쳐 흔들렸다. 시험 내용·단언·재시도(0)는 그대로 두고 이 설정의 시간 한도만 긴 형제 시험(PD-04~08)과 같은 90초로 둔다.
  timeout: 90_000,
  reporter: [['list'], ['json', { outputFile: '.check/e2e-packaged.json' }]],
  use: { trace: 'retain-on-failure' },
})
