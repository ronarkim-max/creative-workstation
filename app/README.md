# Renat Table(르네트 테이블, 옛 이름 Creative Workstation) — 앱

> 2026-11-07 갱신(CW-008). 예전 제목 "UI Prototype v0 (MOCK)"와 "실제 DSP·GPU 엔진과 AI 모델은 연결되어 있지 않습니다"는 2026-10-31 기준이라 지금과 다릅니다. 무엇이 실제고 무엇이 MOCK인지의 단일 원본은 `../docs/working/STATUS_REGISTRY.md`(시험 등급 포함)입니다.

지금 실제로 되는 것 / 아직 MOCK인 것(요약):
- **실제**: FM 소리(Web Audio, "소리 켜기" 뒤), 바람·Mapper·Delay 조절 계산(연결대로), 로컬 AI 제안(Ollama, 켜져 있을 때 · 검토 후 적용), TouchDesigner·Blender 실제 화면·구조 받기와 값 바꾸기(데스크톱 앱 + 설치 스크립트), Max OSC.
- **MOCK**: 입자 그림(외부 프로그램 그림이 없을 때만), 바람 신호 자체(seed로 만든 신호 — 센서 아님).
- **없음**: 전용 실시간 DSP/GPU 엔진, 임의 노드의 실제 실행(소리·조절 노드만).

```bash
npm ci             # lockfile 그대로
npm run dev        # http://localhost:5173
npm run check      # 타입 → 린트 → 단위 → 앱 밖 시험(데스크톱·loopback·TD/Blender 스크립트) → 화면 시험(새 빌드) → 시험 목록 지킴
```
검사 방법의 단일 원본은 `../docs/working/DEV_CHECKS.md`.

- `src/app/` 앱 셸·화면 컴포넌트, `src/model/` 작품 모델(React 비의존), `src/loop/` 창작 루프(포착·조각·계획·소리 계산), `e2e/` Playwright, `fixtures/benchmarks/` 기준 작품(CW-007).
- WSL에서 E2E가 `libnspr4.so` 오류로 실패하면 `sudo apt-get install -y libnspr4 libnss3 libasound2t64` 1회 실행(사용자 PC 설치이므로 사용자 판단).
