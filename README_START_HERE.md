# 창작 워크스테이션: GPT × Claude × Codex 개발 시작 패키지

> **2026-11-07 안내(CW-008):** 이 문서는 2026-10-30 시작 패키지 기록이다(내용은 그대로 둠). "실제 코드 없음", "실제 Max/TD/Blender/DSP 엔진은 아직 만들지 않는다"는 지금과 다르다 — 지금 상태는 `docs/working/README.md`(문서 지도) → `CURRENT_STATE.md` → `STATUS_REGISTRY.md`.

**2026-10-30 / 현재 실제 코드 없음 / UI 프로토타입 개발은 사용자 승인됨.**

> 2026-10-31 갱신: `app/`에 최소 실행 앱(UI-001-T01) 생성됨. 현재 상태는 `docs/working/CURRENT_STATE.md`, 절차는 `docs/working/DEV_PROCESS.md`.

## 가장 먼저 할 일

1. 이 폴더 전체를 Windows/WSL2의 단일 Git 저장소 폴더로 복사한다.
2. `docs/guides/SETUP_WINDOWS_WSL2.md`와 `docs/guides/AI_COLLABORATION_GUIDE.md`를 읽고 Claude Code와 Codex를 확인한다.
3. Claude Code를 **이 폴더에서** 실행한다(`claude`). `prompts/CLAUDE_FIRST_SESSION.md`의 프롬프트를 붙여넣는다.
4. 첫 작업 목표는 **동작하는 UI 프로토타입**이다. 실제 Max/TD/Blender/DSP/GPU 엔진은 아직 만들지 않는다.
5. 구현 완료 후 Codex로 독립 코드 리뷰, 브라우저에서 사용자 실사용, ChatGPT에서 UX 평가를 반복한다.

## 무엇이 정본인가

> 2026-11-05: 정보 종류별 정본·문서별 역할·충돌 순서는 `docs/working/README.md`(문서 지도)가 단일 원본이다. 아래 순서와 목록은 2026-10-30 패키지 당시 기준으로 남겨 둔다.

- 사용자 최신 명시적 정정/승인 > `AGENTS.md` > `docs/working/CURRENT_STATE.md` > `docs/working/DECISIONS_CURRENT.md` > `docs/working/UX_V0_SPEC.md` > 과거 연구 문서.
- `docs/archive/`에는 00~28번 **원본 29개 연구 문서가 모두 보존**되어 있다. 여러 문서에는 당시에는 미구현/미승인이라고 써 있다. 최신 승인 사항과 혼동하지 않는다.
- `docs/archive/03_의사결정기록_연대기_채택보류폐기.md`가 이전 승인 이력의 상세 참조다.
- `docs/working/DECISION_REQUESTS.md`는 ChatGPT에서 결정했으나 아직 코드/문서에 반영되지 않은 사항의 전달용이다.

## 이 패키지에 없는 것

실제 애플리케이션 코드, 설치된 Claude/Codex 상태, GitHub 저장소, API 키, 실행 가능한 UI는 포함되어 있지 않다. 안내 파일과 설계 데이터만 준비됨.

## 문서 목록

- `AGENTS.md`: 모든 코딩 AI가 공유할 공통 원칙
- `CLAUDE.md`: Claude용 로딩/인계
- `docs/working/PROJECT_VISION.md`: 철학·독창성
- `docs/working/CURRENT_STATE.md`: 구현 현실, 현 단계 목표
- `docs/working/DECISIONS_CURRENT.md`: 최신 채택/보류/가설 구분
- `docs/working/UX_V0_SPEC.md`: 첫 인터랙티브 UI 사양
- `docs/working/TASKS.md`: 첫 구현/검수 순서
- `docs/working/DECISION_REQUESTS.md`: GPT↔Claude 결정 인계 큐
- `docs/guides/`: 설치, 통합, 모델 비용·효율 가이드
- `prompts/`: 실제 복사·붙여넣기 프롬프트
- `docs/archive/`: 기존 29개 원문 문서
