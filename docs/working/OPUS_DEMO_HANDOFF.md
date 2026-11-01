# Opus / 사용자 시연 목표 — 2026-11-01

## 최신 사용자 지시

- “만든 프로그램을 내가 시연할 수 있어지면 보고하고 모델은 오퍼스 사용해서 만들어”
- “깃허브에 지시된거랑 오차 없이 구현했으면 질문하지 말고 다음작업 알아서 실행 가능해?”

기존 Sonnet 기본을 Opus로 변경한다. 승인된 명세에 맞는 구현과 검증이 끝나면 다음 Task로 자율 진행한다. UX_V0_SPEC의 첫 완성 판정을 실제 확인한 뒤 시연 방법과 한계를 보고한다. 현재는 시연 준비 완료 아님.

비용·설치·권한·병합 등 기존 승인 경계는 유지한다. Opus 요청은 Work의 제한된 adapter를 통해 기존 Pro 인증으로 실행하며, 응답의 실제 modelUsage가 Opus 계열인지 확인한다. 저장소의 이전 pro-provider.mjs 상수는 여전히 Sonnet이므로 그대로 실행해 Opus라고 보고하면 안 된다.

## 승인된 의존성 준비

사용자 “프로젝트 한정 설치 승인”: Immer 11.2.9, 개발시험 fast-check 4.10.2 및 필수 pure-rand 8.4.2만 추가했다. npm install --ignore-scripts, 전용 복사본, 빈 사용자 설정을 사용했다. 기존 lock의 모든 패키지 항목은 동일함을 비교했다. 시스템 프로그램 설치/업그레이드, sudo 없음.

최초 전체 검사에서 Vitest가 잠금파일 변경에 따라 읽기 전용 node_modules/.vitest-cache를 삭제하려다 EROFS가 발생했다. 실제 재현 후 fsModuleCachePath를 node_modules/.vite/vitest-modules로 지정했다. 기존 bwrap의 쓰기 가능한 임시 캐시 영역을 사용하며 설치 패키지는 읽기 전용으로 유지한다. 테스트를 생략하거나 격리를 풀지 않았다.

수정 후 전체 npm run check 종료0: Vitest29/29(모델26+앱3), build/typecheck/lint 성공, Playwright1/1. 로그: Work 로컬 work/undo-app-check.log. UI 변경 없음.

기존 jsdom 계열4개는 현재 Node22.22.1보다 높은 최소 버전 경고를 이미 가진다. 버전 변경 없이 기록했고 이번 실제 검사는 통과했다. 무승인 Node 업그레이드 없음.

## T03-2 진행

Issue #19. 첫 Opus 호출은 300초 timeout, 코드 반환/반영0. STOP 및 call1 보존. 사용자는 같은 Task에 추가1회 최대600초(누적900초)를 별도 승인했다. call2만 허용하고 call3는 금지한다. 일반 Task의 전역 시간 제한 변경은 아님. 최종 구현 상태는 #19 최신 댓글/후속 PR을 확인한다.

후속 순서: T03-2 실행 분석 → T03-3~8 명령/Undo/제스처/구독/AI계획/독립검증 → T04~13 UI 및 시연. 각 Task의 완료 조건을 충족해야 다음으로 진행한다. 실제 DSP/AI 연결을 Mock 시연과 혼동하지 않는다.

참고: [Vitest 캐시 경로 공식 문서](https://github.com/vitest-dev/vitest/blob/v5.0.3/docs/config/fsmodulecachepath.md), [Immer patches](https://github.com/immerjs/immer/blob/main/website/docs/patches.mdx), [fast-check](https://github.com/dubzzz/fast-check).

T03-2 최종: call2 실제 claude-opus-5-5 / Pro / 1턴 확인. Draft #21 head5d619b10d5e67be386f7e8d193089293e54f0637, 전체69+E2E1·Work oracle160 통과. 다음 Task는 기본300초와 medium effort로 작게 분해한다. 600초 예외는 재사용하지 않는다.
