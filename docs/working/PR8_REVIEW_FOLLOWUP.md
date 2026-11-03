# PR #8 검토 후속 — 2026-11-01

## 역할 및 증거
- Implemented by: Claude Code(수정 isolation.mjs 코드 작성), Work(적용·재현/회귀시험·운영 문서).
- Reviewed by: Claude Code(5660a19 정적 검토), Work(지적 재현·수정안 diff 독립 검토).
- Verified with: local actual WSL2 UID1000/bwrap, fake-agent regression. 실제 Claude 자동 러너 E2E 아님.
- Claude는 기존 claude.ai Pro 인증, safe-mode, tools 없음, strict MCP, 세션 비저장으로 수정안 작성 1회. 인증정보 복사·API 환경 전달·설치/sudo 없음. Claude가 명령/시험을 직접 수행했다고 주장하지 않는다.
- Work가 먼저 수정 전 시험 5개 실패를 확인했고, 수정 후 전체 81/81(실제 격리 31 + 역사적 정책 50), 실제 앱 check exit 0을 확인했다. 기존 앱 Vitest 18/18·Playwright 1/1; UI 변경 없음.

## 재현하고 수정한 결함
| 경우 | 수정 전 | 수정 후 |
|---|---|---|
| check가 하위 디렉터리를 chmod 000으로 변경 | CLEANUP_FAILED + cw-check 임시 트리 누수 | 새 임시 트리의 실제 소유 디렉터리만 lstat/chmod 0700 후 제거 |
| 끊어진 PAUSE 심링크 | PASSED | lstat로 존재 감지, CANCELLED |
| PAUSE 부모 접근 거부 | PASSED | ENOENT 외 오류는 CANCELLED |
| 명시적 빈 PAUSE 문자열 | PASSED | INVALID_PAUSE_PATH |
| src/dist/source.txt | 소스가 조용히 누락돼 CHECK_FAILED | 생성물 이름 제외를 최상위에 한정, 정상 검사 |

추가 시험: cleanup이 외부 심링크 대상 권한/내용을 변경하지 않음, null/숫자/NUL PAUSE 거부,
ENOTDIR PAUSE 정지, 최상위 생성물 제외와 중첩 소스 보존, 중첩 .git/node_modules 제외 유지.
재현 시험 자체의 after-hook 순서 오류 2건은 try/finally 복원으로 고쳤다. 제품 코드 결함과 구별한다.

## 다른 검토 의견의 처리
- 자원 quota·tmpfs 용량, 준비 단계 동기 해시/취소 지연, seccomp/userns: 기존 공개 한계다. 이번 확인된 결함 수정 범위에서 확장하지 않음. 준비 단계 deadline/스트리밍은 후속 작업 후보.
- snapshot 소유권/다른 UID 변경, hash 입력 경계·hardlink: 신뢰 운영자 입력 및 같은 호스트 프로세스 경계의 추가 검토 후보. 실제 변조·해시 충돌 재현은 하지 않았고 완료라 표시하지 않음.
- TERMINATION_FAILED, 강제 종료 시 파일 잔류: 강제 kill 실패는 이번 환경에서 재현하지 않음. SIGKILL은 사용자 코드의 정리 훅으로 해결할 수 없음; SIGHUP 처리는 별도 후보.
- PASSED는 공급된 소스의 검사 종료 코드일 뿐 검사 품질·변경 승인 보증 아님. 게시 경로 없음. 향후 Issue/Claude/push 파이프라인 연결 전 diff 위험 게이트를 복원·검증해야 함.
- CLI 테스트의 호스트 PAUSE 의존, 타이밍, browser/cache 추가 시험, 레거시 fixture의 수동 오용 경계: 알려진 시험 보강 후보. 새 runner 결함 또는 완료된 보안 경계로 확대하지 않음.
- 네트워크 공유 Claude PoC는 현재 생산 경로가 아님; 실제 Claude 격리/egress 미구현 상태 유지.

## 운영 인계
- Issue #7 최신 운영 기본 방식은 AGENTS.md 및 OPERATING_HANDOFF.md에 반영.
- 이번 PR 수정·검토 기록은 사용자 요청에 따라 GitHub에 지속 기록. 전체 미래 작업/안전 브랜치의 포괄 push 승인으로 확대하지 않는다.
- Remaining risks: CHECK_STAGE.md의 신뢰 snapshot, 같은 UID 경쟁, 자원·커널 한계, 실제 Claude/egress/무인 운영 미완성.
- Approval pending: PR #6/#8/main 병합, 자격증명 마운트·복사, 설치/sudo·새 권한·상시 서비스. 이번에는 모두 실행하지 않음.
