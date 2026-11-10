# Creative Workstation — 통합 매뉴얼 입구

**작성일:** 2026-11-10 KST · **범위:** 현재 개발 브랜치의 실제 일부 기능 + 승인된 장기 기능 + 미구현 연구/구상 + 충돌·질문 + 원문 ID 추적  
**중요:** 이 문서는 현재 앱에 모든 기능이 존재한다는 사용 보증이 아니다. **지금 실행 가능한 항목과 미래 구상의 차이를 항상 확인**한다.

1. **[통합 사용자 매뉴얼](CREATIVE_WORKSTATION_COMPLETE_MANUAL_20261110.md)** — 프로그램의 존재 목적과 작품 만들기·화면·노드·시간·AI·외부 앱·결과 선택·추출·이식·분기·Skill·안전·배포까지 처음부터 설명
2. **[요구사항/원문 전수 추적 색인](REQUIREMENTS_AND_SOURCES_INDEX_20261110.md)** — 17 PD(08A 포함), 101 CW, 104 제품 요구, 90 인터뷰 문장, 44 GAP, 73 결정, 29 Archive, 22 디자인 원본을 정확한 ID로 개별 보존
3. **[충돌·미결정·사용자 질문](OPEN_QUESTIONS_AND_CONFLICTS_20261110.md)** — 이미 답한 역사적 충돌과 진짜 열린 게이트를 구분하고 결정이 필요한 질문만 분리
4. **[GitHub 브랜치·PR·이슈 검색 색인](GITHUB_RESOURCE_INDEX_20261110.md)** — 2026-11-10 검색 기준 브랜치 68, PR 59(기존 검색 58 + 본 문서 PR #91), Issue 32. 제목 인덱스는 전체 댓글·diff 개별 독서의 대체물이 아님

## 빠른 안내와 기술 검산용 보조자료
- [빠른 안내·요약판](CREATIVE_WORKSTATION_UNIFIED_USER_MANUAL_20261110.md) — 통합 제품의 창작 흐름을 간단하게 읽는 설명
- [확장 통합 색인](COMPLETE_REQUIREMENT_AND_SOURCE_INDEX_20261110.md) — 요구와 함께 현재 검색 가능한 이슈·PR·브랜치 목록을 하나의 파일에서 재확인
- [기술 결정·충돌 보조 분석](UNRESOLVED_DECISIONS_AND_CONFLICTS_20261110.md) — 코드 노드, 동기화, 외부 Undo 등 후속 설계 게이트

**정본 규칙:** 첫 섹션의 상세 매뉴얼·요구 원장·질문 문서가 우선이며, 세 보조 문서는 이의 복제 정본이 아니라 용도가 다른 참조 자료다.

## 정확한 상태를 확인할 때
- **작품/제품 설계:** [마스터플랜](../working/MASTER_EXECUTION_PLAN_20261106.md) / [제품 개발 명세](../working/CREATIVE_WORKSTATION_BUILD_SPEC_20261109.md)
- **현재 실제 코드:** [통합 코드 브랜치](https://github.com/ronarkim-max/creative-workstation/tree/claude/pk-00-20-build) (main에 없는 파일/미병합 코드 있음)
- **실제 구현·검증 정본:** [STATUS_REGISTRY](https://github.com/ronarkim-max/creative-workstation/blob/claude/pk-00-20-build/docs/working/STATUS_REGISTRY.md) / [PC 실앱 확인](https://github.com/ronarkim-max/creative-workstation/blob/claude/pk-00-20-build/docs/working/REAL_APP_CHECKLIST.md)
- **사용자 최신 결정:** [DECISIONS_CURRENT](https://github.com/ronarkim-max/creative-workstation/blob/claude/pk-00-20-build/docs/working/DECISIONS_CURRENT.md) / [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/claude/pk-00-20-build/AGENTS.md)

## 누락 가능성과 향후 업데이트
이전 감사에는 29개 archive, 디자인 PNG 22개, 당시 이슈·PR 댓글과 다수의 브랜치/문서에 대한 경로 대장이 있다. 이번 작업은 이를 재사용하고 새 코드·결정·PR/이슈를 조회해 확장했다. **모든 개별 브랜치의 모든 원문·커밋·댓글·사진을 이번 회차에 전부 독립 판독한 것은 아니다.** 사용자/에이전트는 세부 단계에 착수하기 전 해당 작업의 원문을 읽고 새로운 발견을 매뉴얼·소스 추적표에 반영해야 한다.

**저장 브랜치:** `docs/complete-manual-20261110` — 문서만 작성, 앱 실행/실기기 시험·main 병합 없음.
