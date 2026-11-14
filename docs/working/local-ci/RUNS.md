# 로컬 CI 실행 기록 (LOCAL-CI-01 — `app/tools/local-ci.ts`, DEV_CHECKS §16)
통합 전 전체 검사(총괄)를 한 줄씩. 로그 전체는 실행한 기계의 `app/.check/local-ci/<sha>-<시각>.log`(저장소에 넣지 않음 — 개인 경로·긴 출력), 요약은 PR·Issue 댓글.
GitHub 커밋 상태(local-ci/check)는 이 클라우드의 GitHub 프록시가 쓰기를 막아(403) 올리지 못함.

| 시각(UTC) | 커밋 | 브랜치 | 범위 | 단계 | 결과 | 환경 |
|---|---|---|---|---|---|---|
| 2026-11-09 01:15 | `4638f4b501` | (CI worktree, detached) | full | typecheck ✓ · lint ✓ · unit ✓(918) · outside-node ✓(111) · outside-python ✓(77) · e2e ✓(137, 553.9초) · inventory ✗(PR #68 새 시험 16·이름 바뀐 1을 목록에 안 넣음 — 총괄 실수, 다음 커밋에서 고침) · windows NOT RUN | **실패(목록만)** | Linux 2 CPU 7GB · Chromium headless shell 1243 · numpy 2.2.6 |
| 2026-11-09 01:31 | `c7904fc032` | (CI worktree, detached) | full | typecheck ✓ · lint ✓ · unit ✓ · outside-node ✓ · outside-python ✓ · e2e ✗(139 통과 / 1 실패: audio-select.spec.ts:103 탭 덩어리 모자람 → ring.dropped 0, PK-08 — 작업자 D2에게) · inventory —(앞에서 멈춤) · windows NOT RUN | **실패** | Linux 2 CPU 7GB · Chromium headless shell 1243 · numpy 2.2.6 · e2e 663.9초 |
| 2026-11-09 02:26 | `7aaeb1db94` | (CI worktree, detached) | full | typecheck ✗ · lint NOT RUN · unit NOT RUN · outside-node NOT RUN · outside-python NOT RUN · e2e NOT RUN · inventory NOT RUN · windows NOT RUN | **실패** | Linux 2 CPU 8GB · Chromium headless shell 1243 · numpy 2.2.6 |
| 2026-11-09 02:39 | `e7a0f81acd` | (CI worktree, detached) | full | typecheck ✓ · lint ✓ · unit ✓ · outside-node ✓ · outside-python ✓ · e2e ✗ · inventory NOT RUN · windows NOT RUN | **실패** | Linux 2 CPU 8GB · Chromium headless shell 1243 · numpy 2.2.6 · e2e 606초 |
| 2026-11-09 03:43 | `295eff87e1` | (CI worktree, detached) | full | typecheck ✓ · lint ✓ · unit ✓ · outside-node ✓ · outside-python ✓ · e2e ✓ · inventory ✓ · windows NOT RUN | **통과** | Linux 2 CPU 8GB · Chromium headless shell 1243 · numpy 2.2.6 · e2e 645초 |
| 2026-11-09 05:11 | `cef4975711` | (CI worktree, detached) | full | typecheck ✓ · lint ✓ · unit ✓ · outside-node ✓ · outside-python ✓ · e2e ✓ · inventory ✗ · windows NOT RUN | **실패** | Linux 2 CPU 8GB · Chromium headless shell 1243 · numpy 2.2.6 · e2e 599초 |
| 2026-11-09 05:34 | `9ed03406a1` | (CI worktree, detached) | full | typecheck ✓ · lint ✓ · unit ✓ · outside-node ✓ · outside-python ✓ · e2e ✓ · inventory ✓ · windows NOT RUN | **통과** | Linux 2 CPU 8GB · Chromium headless shell 1243 · numpy 2.2.6 · 실제 Electron win 있음 · linux 있음 · e2e 716초 |
