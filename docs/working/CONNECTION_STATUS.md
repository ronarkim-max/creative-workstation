# GitHub ↔ Work ↔ Claude 연결 상태 — 2026-11-01

## 현재 판정: Work 조율형 일반 개발 연결 완료 (Issue #13/#14)
사용자 승인 원문: “Sonnet 기본으로 Issue #13 제한적 운영 승인”.
Issue #13의 활성 Work 조율형 완료 기준을 실제 일반 소스 Task로 충족했다.
아래 Issue10/11 문서 시험은 이전 단계의 역사적 증거다.

- 연결 구현: Draft PR #15, `codex/work-active-bridge`, 실행 기준 `de226b2f2cea3ecec846d6b4b8432b24b384f09a`.
- Work가 GitHub #14 직접 조회 → trusted manifest/source context → 기존 Pro Sonnet5.5 1회/1턴
  → 일반 TypeScript 모듈+Vitest 코드 제안 → 파일/기준/전체diff 검증 → 실제 bwrap 앱 check PASSED/0
  → Work가 실제 코드 검토 → 검토 후 안전 브랜치 push → Draft PR #16 → GitHub actual diff 독립 확인.
- 시험 PR #16: head `6f211935dcdf37ef3c5791cf36ad032bec2d58f9`, 파일2개 +9/-0, Draft/미병합.
  `app/src/model/bridge-smoke.ts`의 미사용 상수1개와 `bridge-smoke.test.ts` 단위시험1개.
- main 전후 및 GitHub 독립 API: `55ab8156eb3a702aec79d4b3d2093fdc61a9cb97` 불변.
  원본 WSL 저장소도 clean/main 불변. 설치·인증정보복사/마운트·API키 경로·병합 없음.
- 회귀시험 181/181 (기존130+신규51): 실제 bwrap/가짜provider fixture, 경로/변조/예산/오류/취소.
- 역할: Claude Sonnet이 실제 시험의 source/test를 작성. Work가 연결 구현·조율·검사 실행·독립 검토.
  앞선 Sonnet 연결 코드 작성 요청1회는 300초 제한으로 중단; STOP 보존, 자동 재시도0.
  그 Task를 이름만 바꿔 재시도하지 않았으며 Work가 구현을 마무리했다. 별도 승인된 #14 시험1회는 성공.

재사용 방식/권한: `tools/claude-runner/TASK_BRIDGE.md`. 사용자는 Work에 개발 목표만 전달한다.
Work가 이슈/manifest/Claude 제안/검사/검토/DraftPR/인계를 조율한다. Task당3회·각5분·총15분,
Sonnet 기본, 승인 목표의 codex/* push·DraftPR만 허용. 실패를 무조건 재시도하거나 권한을 넓히지 않는다.

**완료 범위의 한계:** 활성 Work 대화에서 조율하는 create/modify 일반 개발 연결이다.
상시 GitHub 이슈 수신/무인 서비스, 전체 Claude CLI OS 격리/credential/egress 통제는 미구현·별도 승인.
소문자 ASCII 경로·최대10파일/64KiB씩/전체256KiB, 삭제/rename 미지원. trusted host/user/config/state/snapshot
경계가 남는다. 모델 도구 비활성화는 CLI 자체의 홈/인증/네트워크 격리가 아니다.
복잡한 대규모 구현의 처리량/품질까지 이번 작은 E2E로 보장하지 않는다. 청구명세도 직접 확인하지 않았다.

## 실제 완료된 제한 시험 (Issue #10/#11, Draft PR #12)
GitHub Issue #11을 Work가 직접 읽고 기존 claude.ai/firstParty/Pro CLI를 1회·1턴 호출했다.
Claude의 도구는 비활성화했고 기존 로그인 파일을 복사하거나 마운트하지 않았다.
반환 JSON은 고정 경로/문서1줄과 일치하는 경우만 허용했다. 새 worktree에서 기존 trusted
snapshot/bwrap으로 실제 앱 check exit0 후 전용 브랜치 push와 Draft PR #12를 만들었다.
Work가 연결된 GitHub 도구로 실제 PR diff/head/파일수/내용과 원격 main을 독립 확인했다.

- 기준: `2b3f7831deda7716dba890f695fbf62e75c96468` (PR #8 브랜치 당시 head)
- 시험 head: `c738a6ec886fcce02c5677a182e065a20b27ea69`
- 브랜치: `codex/one-shot-e2e-issue-11`
- PR: https://github.com/ronarkim-max/creative-workstation/pull/12 (Draft, 미병합)
- 실제 변경: `docs/research/runner-check-only-e2e.md` 하나, +1/-0
- 정확한 내용: `Restricted check-only bridge smoke test.` + LF
- main 전후/독립 API 조회: `55ab8156eb3a702aec79d4b3d2093fdc61a9cb97`
- 실제 provider: invocation1, turn1, success, permission denial0, Claude Code2.1.316 / Pro
- 검사: 실제 격리 `ok:true, reason:PASSED, exitCode:0`
- 사전 시험: 130/130 = 기존112 + 연결 정책18(mock)

Implemented by: Claude(문서1줄 생성), Work(신뢰하는 조율/검증 코드).
Reviewed by: Work(코드·음성시험 및 실제 GitHub 결과 독립 검토).
Verified with: mock + local actual bwrap + live Claude/GitHub.
raw provider/검사 출력을 게시하지 않고 검증된 고정 문서와 운영 메타데이터만 기록했다.
CLI list-price 수치는 청구 확인이 아니며 크레딧OFF 기록은 과거 사용자 확인 표시다.

## 이전 문서 시험 당시 완료되지 않았던 범위
당시 전용 driver는 Issue11/문서1줄로 고정되어 일반 개발 Task를 수행할 수 없었다.
당시 일반 코드 task-manifest bridge도 미완성/미승인이었으나 Issue #13 승인 후 구현했다.
항상 켜진 GitHub 새 이슈 수신·폴링/서비스, arbitrary Read/Edit/Bash 자율 Claude OS 격리와
credential/refresh/egress 보호는 지금도 별도 범위로 남는다.
신뢰하는 Claude CLI 자체는 원래 host 인증/네트워크에 접근한다. 도구 비활성화를 전체 CLI의
OS 격리와 혼동하지 않는다. 기존 --once는 비활성화 상태이고 main/PR을 병합하지 않았다.

사용자의 최종 요구는 'GitHub를 통한 GPT↔Claude 연결이 완전히 완료되면 보고'다.
당시 문서1줄 smoke test만으로 전체 완료를 선언하지 않았고, 당시의 실호출1회/DraftPR1개
범위를 지켰다. 이후 명시 승인된 일반 개발 연결은 상단의 완료 범위/한계로 판단한다.

## 이전 제안과 현재 승인
Issue #13에 Work 활성 대화에서 승인 목표를 일반 코드 Task로 이어가기 위한 제한적 운영
권한 패키지를 제안했다. 기존 Pro Task당 최대3회/호출5분/총15분, 안전브랜치/DraftPR,
신뢰하는 manifest/file allowlist·diff검증·격리검사·Work 독립확인과 일반 소스2개 이내 실제시험1회.
이 제안은 이후 위 사용자 원문으로 APPROVED 되었으며, 현재 구현/시험 결과는 문서 상단에 있다.
목적은 같은 목표의 정상 구현/검토/push를 매 단계 재승인받는 상황을 줄이는 것이다.

별도 승인 유지: API 과금/credits ON·인증정보 복사/마운트·설치/sudo·새권한/Secrets·egress규칙,
폴링/서비스·main/PR 병합·핵심 작품 설계 결정. T03 5개는 이후 2026-11-01 사용자 승인(#1 댓글6554921115), T03-1 구현은 Draft PR #18.
Issue #13의 활성 Work 조율형 연결 완료와 상시 무인 수신 완료를 구분해서 보고한다.
