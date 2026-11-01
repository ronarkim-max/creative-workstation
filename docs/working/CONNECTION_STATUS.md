# GitHub ↔ Work ↔ Claude 연결 상태 — 2026-11-01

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

## 완료되지 않은 범위
현재 전용 driver는 Issue11/문서1줄로 고정되어 일반 개발 Task를 수행할 수 없다.
항상 켜진 GitHub 새 이슈 수신·폴링/서비스, arbitrary Read/Edit/Bash 자율 Claude OS 격리,
credential/refresh/egress 보호, 일반 코드 task-manifest bridge는 미완성/미승인이다.
신뢰하는 Claude CLI 자체는 원래 host 인증/네트워크에 접근한다. 도구 비활성화를 전체 CLI의
OS 격리와 혼동하지 않는다. 기존 --once는 비활성화 상태이고 main/PR을 병합하지 않았다.

사용자의 최종 요구는 'GitHub를 통한 GPT↔Claude 연결이 완전히 완료되면 보고'다.
이 문서1줄 smoke test만으로 그 전체 완료를 선언하지 않는다. 백그라운드 작업을 계속한다고
암시하지 않으며, 현재 승인된 실호출1회/DraftPR1개를 넘어 반복 실행하지 않는다.

## 다음 운영 결정
Issue #13에 Work 활성 대화에서 승인 목표를 일반 코드 Task로 이어가기 위한 제한적 운영
권한 패키지를 제안했다. 기존 Pro Task당 최대3회/호출5분/총15분, 안전브랜치/DraftPR,
신뢰하는 manifest/file allowlist·diff검증·격리검사·Work 독립확인과 일반 소스2개 이내 실제시험1회.
이는 PROPOSED이며 승인 전 새 호출/일반 코드 연결 구현은 시작하지 않는다.
목적은 같은 목표의 정상 구현/검토/push를 매 단계 재승인받는 상황을 줄이는 것이다.

별도 승인 유지: API 과금/credits ON·인증정보 복사/마운트·설치/sudo·새권한/Secrets·egress규칙,
폴링/서비스·main/PR 병합·핵심 작품 설계 결정. T03 5개는 PROPOSED 유지.
Issue #13의 활성 Work 조율형 연결 완료와 상시 무인 수신 완료를 구분해서 보고한다.
