# CURRENT STATE — 반드시 유지하는 단일 상태 파일

Updated: 2026-11-01 (T03 5개 선택 APPROVED / T03-1 IMPLEMENTED+TESTED, Draft PR #18 미병합)

## 2026-11-01 최신 운영 변경
- Opus로 구현하며 승인 명세 검증 후 후속 Task를 자율 진행. 사용자 시연이 상위 목표. 상세 OPUS_DEMO_HANDOFF.md 및 Issue #19.
- 사용자 승인으로 Immer11.2.9/fast-check4.10.2/pure-rand8.4.2 추가, 기존 패키지 불변. 격리 전체 check 통과29+E2E1. T03-2 첫 호출 timeout 후 승인된 추가1회 성공. Draft PR #21 구현/검증 완료, UI 시연은 아직 아님.

## 실제 구현 여부
- **실행 가능한 UI 앱 기반: 있음** (`app/`, Vite 8 + React 19 + TypeScript 7 strict + @xyflow/react 12). 근거 `docs/research/R-UI001-T01-stack.md`.
- 화면: 헤더 + 항상 보이는 MOCK 배지 + **임시** React Flow 스택 확인 캔버스(placeholder 노드 2개·엣지 1개, 작품 데이터 아님). 배치는 ASSUMPTION, T03~T05에서 대체.
- 작품 상태 모델(`app/src/model/`: types, seed, validate): **있음, 화면에는 아직 연결 안 됨**. 화면의 캔버스는 여전히 placeholder.
- Result View, Inspector, 선택 연동, Mock AI, Undo, 분기, 저장: **없음** (T03 이후).
- 음향 엔진, GPU 엔진, 실제 AI 모델 연동: **없음** (범위 밖).
- 00~28 원본 연구 문서 29개는 `docs/archive/`에 그대로 보존.

## 실행·검증 명령 (`app/` 안에서)
- 설치: `npm install` / 개발 서버: `npm run dev` → http://localhost:5173
- 전체 검증: `npm run check` (typecheck → lint → unit → build → E2E)
- 2026-10-31 우회 없이 `npm run check` exit 0: typecheck·oxlint·build 통과, Vitest 18/18(모델 15 + 앱 3), Playwright 1/1. 검사 로직을 임시 무력화하면 해당 음성 테스트가 실패함을 확인(mutation). 스크린샷은 T01에서 확인(T02는 UI 변화 없음).
- 환경: Chromium용 시스템 라이브러리 설치 완료(libnspr4/libnss3/libasound2t64). 새 WSL 환경에서는 `sudo apt-get install -y libnspr4 libnss3 libasound2t64` 필요.

## Git
- 2026-11-01 정정: 기존 "원격 없음 / 커밋 2개"는 과거 상태다. GitHub private 저장소 `ronarkim-max/creative-workstation`와 Draft PR #6이 존재한다. 인계 기준 main은 `55ab8156`, 러너 PR head는 `199befd`.
- 이번 작업은 `199befd`에서 분리한 `codex/runner-check-isolation` 브랜치. origin은 기존 로컬 저장소이며, 별도 명시한 GitHub URL로 승인된 PR #8 브랜치를 push했다. PR #8은 infra/claude-runner를 base로 하는 Draft이며 병합하지 않았다.

## 러너 보안 작업 — 2026-11-01
- 사용자 승인: 실제 토큰 없이 검증 단계 격리·스냅샷·취소·출력 보호·모의시험.
- IMPLEMENTED: `--check-only`, 실제 bwrap 격리, 스냅샷 무결성, 로컬 PAUSE/SIGINT/SIGTERM/타임아웃, 출력 원문 폐기. 미보호 `--once` 및 기존 `--dry-run`은 비활성화.
- TESTED: 새 실제 bwrap 시험과 기존 50개 역사적 회귀시험은 구분한다. 앱 격리 check 통과(Vitest 18/18, Playwright 1/1). 상세 `tools/claude-runner/CHECK_STAGE.md`.
- PARTIAL: 전체 자동 러너. Claude 토큰·egress·GitHub 라벨 중단·자동 게시·폴링은 미구현. 설치/sudo/상시 서비스/병합 없음. T03 승인 상태는 변경 없음.
- 독립 정적 검토: 기존 Pro Claude Code가 5660a19를 1회 검토. 후속: Work 재현 5건 → Claude 최소 코드 수정안 → Work 독립 검토·시험. 실제 격리 31 + 역사적 50 = 81/81 통과, 기존 앱 격리 check 통과. 상세 PR8_REVIEW_FOLLOWUP.md.
- 운영 기본 방식: OPERATING_HANDOFF.md. Work는 조율·검토, Claude는 주 구현·테스트 파트너. 현재 도구 없는 코드 작성 경로에서는 실제 시험을 Work가 수행하며 역할을 구분해 기록.
- Issue #9 승인 패키지 구현·검증: 준비 hash/copy가 async/64KiB chunk로 전환되고 준비+실행 단일 deadline 적용. 전체 112/112 및 기존 snapshot 기반 앱 check 통과. 세부 INFRA_PREP_001.md. OS syscall/cleanup의 절대 시간 보장은 아님.
- Issue #10/#11 이전 문서1줄 시험: Draft PR #12, 사전130/130. 이후 승인된 Issue #13 일반 코드 연결 결과는 아래 및 CONNECTION_STATUS.md 참조.

## 현재 Sprint
- 인프라 Issue #13 APPROVED: Sonnet 기본·활성 Work 대화에서 제한적 일반 개발 연결.
  Work가 task manifest/검증/호출 예산/검토 후 게시 구현 및 음성시험. Sonnet의 구현 요청은
  5분 제한으로 중단되어 재호출하지 않았고 해당 작업 STOP 보존. 별도 시험 #14에서
  실제 소스2개 생성→격리검사→Draft PR #16→GitHub 독립검토 완료. 연결 구현 Draft PR #15,
  회귀181/181, main 불변·미병합. 활성 Work 조율형 일반 개발 연결 완료(상시 서비스 제외).
- Milestone UI-001 (세부: `ROADMAP_UI.md`). 절차: `DEV_PROCESS.md`.
- T03의 5개 선택은 Issue #1 댓글6554921115에서 사용자 승인. T03-1은 Draft PR #18에 구현/검증, 미병합. schema2 composition/layout/workspace 분리, Record+순서, base/domain/accepts/feedthrough. 기존 seed의 ID·값·좌표 보존.
- 기존15개 모델시험 의미를 유지한 모델시험26개와 전체 격리 check 통과. Work의 별도 bwrap 원본 대조/음성검증 PASS. 코드/시험 작성 Claude Sonnet, 실제 실행·독립검토 Work. 상세 T03_1_IMPLEMENTATION.md.
- T03-2 구현/검증: Draft PR #21, Opus5.5. 포트 SCC·Delay 검증·domain/multi 정책·unreachable·Mock 합/안정merge. 전체 check69+E2E1, Work 별도 oracle160 PASS. 다음 T03-3 Command core 자동 진행.

## 알려진 문제·한계
- React Flow 대규모 그래프 성능 미측정(현재 영향 없음).
- 임시 화면 배치는 사용자 승인된 레이아웃이 아님.

## 사용자 확인 대기
- MODEL-20261031-001의 5개는 승인 완료. 새 설치(Immer/fast-check 등), 병합, 실제 엔진은 별도. 후속 작업 우선순위는 Work가 GitHub를 확인해 사용자에게 제안한다.

## 후순위 (삭제 아님)
- 실제 Max/TD/Blender형 생성 시스템 재구현, DSP/GPU/센서 장치, Laya·RAVE 전문 AI 도입, 실측 지연·동기화, 고급 알고리즘 이식 UX, 완전한 스킬/권한/버전 및 실시간 코드 교체.

## 근거 상태
- 상세 과거 결정은 `docs/archive/03_의사결정기록_연대기_채택보류폐기.md`.
- UI 개념 승인 ≠ 실제 구현/성능 검증.
- 지난 연구 문서의 '사용자 승인 전 코딩 금지' 규칙은 **최신 사용자의 UI 프로토타입 개발 승인**으로 v0 UI 범위에 한해 갱신. 실제 엔진 구현은 별도 논의.

## 반드시 실제 개발할 때 갱신할 항목
- 현 스프린트 작업/브랜치/최근 커밋/실행 및 테스트 명령
- 실제 작동하는 기능과 가짜로 시뮬레이션하는 기능
- 확인된 버그/미구현/다음 단일 우선 작업
- 사용자 승인 대기 변경 사항
