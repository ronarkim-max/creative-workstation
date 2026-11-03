# INFRA-PREP-001 — 준비 단계 취소·시간 제한

상태: IMPLEMENTED + TESTED (2026-11-01). 근거 Issue #9, PR #8.
사용자가 명시적으로 패키지를 승인: 코드/시험·기존 Pro 협업·Work 독립 검증·같은 브랜치/PR 갱신.
새 설치/sudo·API 종량제·인증정보 복사/마운트·egress/서비스 변경·병합은 제외.

## 구현 및 역할
- Implemented by: Claude Code가 preparation.mjs/isolation.mjs/준비 시험 작성. Work가 적용 후 실행 직전 최종 동기 gate와 부분 쓰기 checkpoint/zero-progress guard, 시험 보강.
- Reviewed by: Work가 전체 제안 코드와 실제 diff 독립 검토. 외부 링크·특수파일·manifest 정책 유지 확인.
- Verified with: Work가 실제 WSL2 UID1000, Node 22.22.1 / bwrap 0.11.1에서 실행. Claude는 도구 없는 코드·시험 작성 경로라 직접 시험했다고 표시하지 않음.
- Claude Code 기존 claude.ai Pro 인증을 확인하고 1회 구현 요청. 도구/MCP/customizations/세션 저장 비활성화, API 인증 환경 미전달, 인증정보 복사 없음. 계정 청구 내역 직접 확인은 아님.

## 동작
runCheck 진입의 performance.now()로 준비+실행 단일 deadline을 생성한다.
준비는 async fs로 검증/순회/복사를 수행하고 파일 내용은 최대 64KiB chunk로 처리한다.
각 디렉터리/파일/chunk/부분 쓰기와 실행 전 checkpoint에서 signal, deadline, PAUSE를 확인한다.
PAUSE는 lstat ENOENT만 없음, 그 외 오류·끊어진 링크는 정지다. 만료/취소 뒤 실행기를 호출하지 않는다.
실행 timer는 준비에 쓴 시간을 제외한 잔여 시간만 사용한다.

파일은 O_NOFOLLOW/O_NONBLOCK로 열고 lstat와 열린 handle의 dev/ino를 대조한다.
manifest는 기존 16MiB 한도에서만 buffer를 구성하고 큰 source/dependency 파일은 chunk로 스트리밍한다.
쓰기의 부분 완료를 처리하고 0바이트 진행은 실패 처리한다. 모든 handle은 finally에서 닫는다.
운영자 sealSnapshot/treeHash는 동기 방식과 포맷을 그대로 유지하며 async hash와 호환성을 시험한다.
새 형식 재봉인·dependency 설치·browser 다운로드가 필요하지 않다.

onPreparationProgress는 CLI에 노출하지 않는 신뢰하는 라이브러리 진단/시험 callback이다.
고정 stage/bytes만 전달하며 callback 전후 gate를 확인한다. 임의의 영구 대기 callback을 강제로
선점하는 보안 경계가 아니고, untrusted issue/source가 설정할 수 없다.

## 재현 대조 (동일한 기존 신뢰 snapshot, 실제 검사 대신 false 실행기)
| 관측 | ff28565 수정 전 | 수정 후 |
|---|---|---|
| timeoutMs=20 | 2259ms 뒤 CHECK_FAILED/1, 실행기에 도달 | 21ms에 TIMEOUT, 실행기 미호출 |
| 20ms 예약 abort | callback 1732ms, 종료 1734ms | callback/종료 약 20ms, CANCELLED |

위 숫자는 로컬 관측값이며 hard wall-clock 보장이 아니다. 별도 marker 실행기 시험으로
hash/copy/부분 쓰기/실행 직전 취소·PAUSE·deadline의 호출 0회를 검증했다.

## 시험 결과
- 전체 **112/112 PASS** = 준비 전용 31 + 기존 실제 격리/정책 31 + 역사적 정책 50.
- 역사적 50개는 새로운 전체 자동 파이프라인 E2E 증거가 아니다.
- 실제 앱: 새 runCheck와 기존 dependency/browser snapshot으로 npm run check exit 0.
  TypeScript/lint/build/Vitest 18/18/Playwright 1/1. UI 변경 없음, 새 시각 검증 없음.
- 준비 취소/오류 후 source/snapshot hash 불변·임시 영역 제거·실행기 0회.
- /proc/self/fd로 source뿐 아니라 삭제된 임시 output의 열린 handle도 잔류 0 확인.
- abort listener 준비 중 0, 종료 후 0. 준비 모듈은 timer/listener를 만들지 않으며 실행 timer/listener는 종료 후 정리.
- sync/async tree hash: 파일·모드·빈 파일·내부 링크·정렬·optional browsers 호환성 확인.
- copied manifest 재검증, FIFO/특수파일/외부 링크/hardlink/.env 거부 및 생성물 제외 규칙 유지.

## Remaining risks / Approval pending
진행 중인 단일 OS syscall, 큰 디렉터리 열거/정렬 및 이벤트 루프/scheduler stall은 강제 선점하지 않는다.
cleanup은 취소/만료 뒤 별도 종료 처리이고 여전히 동기라 hard deadline 보장 밖이다.
동일 host UID 경쟁·trusted snapshot·quota/seccomp/커널 한계는 기존과 같다.
실제 Claude 도구 사용 프로세스의 인증/egress 격리, 전체 무인 E2E, 폴링/서비스는 미완성.
main/PR 병합과 새로운 실제 E2E·인증/권한/설치/서비스 변경은 별도 승인 대기.

## 검증 명령
`node --test tools/claude-runner/test/*.test.mjs`
`node tools/claude-runner/runner.mjs --check-only APP_DIR EXISTING_APPROVED_SNAPSHOT`

Node 22 파일 핸들·부분 쓰기 근거: https://nodejs.org/docs/latest-v22.x/api/fs.html
