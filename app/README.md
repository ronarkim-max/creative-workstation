# Creative Workstation — UI Prototype v0 (MOCK)

실제 DSP·GPU 엔진과 AI 모델은 연결되어 있지 않습니다. 개발 절차는 `../docs/working/DEV_PROCESS.md`, Task는 `../docs/working/ROADMAP_UI.md`.

```bash
npm install
npm run dev        # http://localhost:5173
npm run check      # typecheck → lint → unit → build → E2E
```

- `src/app/` 앱 셸·화면 컴포넌트, `src/test/` 테스트 설정, `e2e/` Playwright.
- 작품 모델은 UI-001-T02부터 `src/model/`(React 비의존)에 둔다.
- WSL에서 E2E가 `libnspr4.so` 오류로 실패하면 `sudo apt-get install -y libnspr4 libnss3 libasound2t64` 1회 실행.
