# Creative Workstation — 전 요구사항·원문 출처 추적 색인

> 기록 2026-11-10. **미구현/미채택/기각/원문 누락까지 보존하는 인덱스**이며, 전 항목을 완성·승인으로 판정하는 문서가 아니다.
> 이 파일은 기존의 전문 추적 원장과 원본 내용을 대체하지 않는다. 2026-11-07에 만들어진 과거 색인의 수·승인 등급은 2026-11-10의 최신 상태를 보증하지 않는다. 작업 시 원문과 현재 브랜치를 다시 대조한다.
> [통합 매뉴얼](CREATIVE_WORKSTATION_UNIFIED_USER_MANUAL_20261110.md) · [미결정/충돌](UNRESOLVED_DECISIONS_AND_CONFLICTS_20261110.md)

## 0. 출처 보존 및 우선순위

- 최신 사용자 명시 수정 > AGENTS/철학·결정 현재 정본 > 해당 사실의 유형별 SSOT > 과거 초안/아카이브.
- 구현 상태는 실제 SHA의 코드·시험 결과로만 확인. 현재 개발 브랜치(claude/pk-00-20-build)와 main은 다르다.
- 오래된 결정 로그의 DEFERRED/REJECTED도 **출처 누락 없이 기록**하지만 자동 구현 대상이 아니다.
- [마스터플랜](../working/MASTER_EXECUTION_PLAN_20261106.md) / [실행 상세](../working/CREATIVE_WORKSTATION_BUILD_SPEC_20261109.md) / [상품 요구 청사진](../working/PRODUCT_COMPLETION_BLUEPRINT_20261107.md).
- [PD·CW 원문 전문 필독 위치](../working/MASTER_SOURCE_CROSSWALK_20261107.md) / [작업 책임 라우팅](../working/CW_SOURCE_ROUTING_MATRIX_20261107.md) / [archive·이슈·PR·사진 전체 원본 목록](../working/MASTER_GITHUB_SOURCE_INVENTORY_20261107.md).
- [코드·프롬프트 인벤토리](../working/GITHUB_IMPLEMENTATION_AND_PROMPT_INVENTORY_20261107.md) / [브랜치별 변경](../working/GITHUB_ALL_BRANCH_SOURCE_DELTA_20261107.md) / [Issue 댓글 인덱스](../working/GITHUB_ISSUE_COMMENT_INDEX_20261107.md) / [PR 댓글 인덱스](../working/GITHUB_PR_COMMENT_INDEX_20261107.md).

## 1. PD: 제품 납품/책임 단위 (PD-00~15 + PD-08A)

마스터플랜의 모든 PD 제목을 원형 그대로 보존한다. 제목 속 체크박스는 이전 계획의 양식이지 이번 시점의 실제 개발 상태가 아니다.

- PD-00 — 실제 코드 기준선과 첫 작품 시나리오 확정 — [설계·수용 출처](../working/MASTER_SOURCE_CROSSWALK_20261107.md)
- PD-01 — Result에 하나의 실제 완성된 생성 작품 구현 — [설계·수용 출처](../working/MASTER_SOURCE_CROSSWALK_20261107.md)
- PD-02 — 실제 AI가 작품 생성·수정 — [설계·수용 출처](../working/MASTER_SOURCE_CROSSWALK_20261107.md)
- PD-03 — Result에서 구성요소·관계 직접 선택 및 제어 — [설계·수용 출처](../working/MASTER_SOURCE_CROSSWALK_20261107.md)
- PD-04 — 완성품의 실제 생성 부분 뜯기/해체 — [설계·수용 출처](../working/MASTER_SOURCE_CROSSWALK_20261107.md)
- PD-05 — 뜯은 조각을 다른 부분과 실제 재조립 — [설계·수용 출처](../working/MASTER_SOURCE_CROSSWALK_20261107.md)
- PD-06 — 실제 제품 핵심 한 바퀴 사용자 통합 시연 — [설계·수용 출처](../working/MASTER_SOURCE_CROSSWALK_20261107.md)
- PD-07 — 새 계산 원리·코드·도구를 AI가 실제 발명/실행 — [설계·수용 출처](../working/MASTER_SOURCE_CROSSWALK_20261107.md)
- PD-08 — 진짜 생성 관계의 매체 간 변환 — [설계·수용 출처](../working/MASTER_SOURCE_CROSSWALK_20261107.md)
- PD-08A — 긴급 Ableton Live·Max 양방향 창작 연동 (PD-08 직후, PD-09 이전) — [설계·수용 출처](../working/MASTER_SOURCE_CROSSWALK_20261107.md)
- PD-09 — 급진 실험·분기·A/B·부분 채택 — [설계·수용 출처](../working/MASTER_SOURCE_CROSSWALK_20261107.md)
- PD-10 — 개인 창작 도구·Skill Studio·AI UI 생성 — [설계·수용 출처](../working/MASTER_SOURCE_CROSSWALK_20261107.md)
- PD-11 — 전면 시각 디자인과 실제 창작 UX — [설계·수용 출처](../working/MASTER_SOURCE_CROSSWALK_20261107.md)
- PD-12 — UCR·실행기·실시간·센서/자연 데이터 확장 — [설계·수용 출처](../working/MASTER_SOURCE_CROSSWALK_20261107.md)
- PD-13 — 외부 전문 프로그램·호환성·AI 기술자 — [설계·수용 출처](../working/MASTER_SOURCE_CROSSWALK_20261107.md)
- PD-14 — 제품화·저장·복구·성능·배포·비교 — [설계·수용 출처](../working/MASTER_SOURCE_CROSSWALK_20261107.md)
- PD-15 — 선택적 확장 — 당장 본체 완료 요건 아님 — [설계·수용 출처](../working/MASTER_SOURCE_CROSSWALK_20261107.md)

## 2. CW: 세부 개발·검증 책임 101개

번호는 작업 세부 추적 ID이지 사용자 UI 메뉴 명칭이 아니다. **모든 CW의 장문 원문·완료 기준과 원본별 상세**는 [MASTER_SOURCE_CROSSWALK](../working/MASTER_SOURCE_CROSSWALK_20261107.md) 및 [CW_SOURCE_ROUTING_MATRIX](../working/CW_SOURCE_ROUTING_MATRIX_20261107.md) 필독.

- CW-000 — 현재 저장소 기준선 재획득 — [해당 ID의 원문 섹션](../working/MASTER_SOURCE_CROSSWALK_20261107.md#cw-000)
- CW-001 — 모든 파일 유형과 소스 근거 인덱싱 — [해당 ID의 원문 섹션](../working/MASTER_SOURCE_CROSSWALK_20261107.md#cw-001)
- CW-002 — READ-STAGE-01 실제 준수 검증 — [해당 ID의 원문 섹션](../working/MASTER_SOURCE_CROSSWALK_20261107.md#cw-002)
- CW-003 — 설계 상태와 구현 상태 재분류 — [해당 ID의 원문 섹션](../working/MASTER_SOURCE_CROSSWALK_20261107.md#cw-003)
- CW-004 — 자동·수동 검사 기준선 실제 실행 — [해당 ID의 원문 섹션](../working/MASTER_SOURCE_CROSSWALK_20261107.md#cw-004)
- CW-005 — TEST-INVENTORY와 CI 커버리지 무결성 — [해당 ID의 원문 섹션](../working/MASTER_SOURCE_CROSSWALK_20261107.md#cw-005)
- CW-006 — 중복 구현·상태 저장소 책임 지도 — [해당 ID의 원문 섹션](../working/MASTER_SOURCE_CROSSWALK_20261107.md#cw-006)
- CW-007 — 두 가지 종단간 창작 기준 작품 고정 — [해당 ID의 원문 섹션](../working/MASTER_SOURCE_CROSSWALK_20261107.md#cw-007)
- CW-008 — 문서 진실성 및 오래된 안내 정리 — [해당 ID의 원문 섹션](../working/MASTER_SOURCE_CROSSWALK_20261107.md#cw-008)
- CW-009 — Claude→ChatGPT 검증 인계 자동 형식 확립 — [해당 ID의 원문 섹션](../working/MASTER_SOURCE_CROSSWALK_20261107.md#cw-009)
- CW-100 — Windows 빌드 경로와 승인 게이트 판단 — [해당 ID의 원문 섹션](../working/MASTER_SOURCE_CROSSWALK_20261107.md#cw-100)
- CW-101 — 깨끗한 Windows 시제품 실행 — [해당 ID의 원문 섹션](../working/MASTER_SOURCE_CROSSWALK_20261107.md#cw-101)
- CW-102 — TouchDesigner 설치 및 영상 수신 — [해당 ID의 원문 섹션](../working/MASTER_SOURCE_CROSSWALK_20261107.md#cw-102)
- CW-103 — TouchDesigner 쓰기·Undo·신호 왕복·식 안전 — [해당 ID의 원문 섹션](../working/MASTER_SOURCE_CROSSWALK_20261107.md#cw-103)
- CW-104 — Blender 실제 구조·값·실시간 화면 — [해당 ID의 원문 섹션](../working/MASTER_SOURCE_CROSSWALK_20261107.md#cw-104)
- CW-105 — Blender 영상→TD 합성과 이미지 계약 — [해당 ID의 원문 섹션](../working/MASTER_SOURCE_CROSSWALK_20261107.md#cw-105)
- CW-106 — Max 9 양방향 연동 — [해당 ID의 원문 섹션](../working/MASTER_SOURCE_CROSSWALK_20261107.md#cw-106)
- CW-107 — 작품 저장·라이브러리·버전 Windows 복구 — [해당 ID의 원문 섹션](../working/MASTER_SOURCE_CROSSWALK_20261107.md#cw-107)
- CW-108 — Windows 장치 기반 오디오·부하 확인 — [해당 ID의 원문 섹션](../working/MASTER_SOURCE_CROSSWALK_20261107.md#cw-108)
- CW-109 — 실앱 결함 수정 패킷과 본류 병합 후보 — [해당 ID의 원문 섹션](../working/MASTER_SOURCE_CROSSWALK_20261107.md#cw-109)
- CW-110 — 시각 MOCK 제거의 기능 보존 게이트 — [해당 ID의 원문 섹션](../working/MASTER_SOURCE_CROSSWALK_20261107.md#cw-110)
- CW-200 — 통합 명령 계약과 타입 보호 — [해당 ID의 원문 섹션](../working/MASTER_SOURCE_CROSSWALK_20261107.md#cw-200)
- CW-201 — GUI·CLI·AI 변경 의미 동등성 확장 — [해당 ID의 원문 섹션](../working/MASTER_SOURCE_CROSSWALK_20261107.md#cw-201)
- CW-202 — 데이터 형식·v2→v3 호환성 — [해당 ID의 원문 섹션](../working/MASTER_SOURCE_CROSSWALK_20261107.md#cw-202)
- CW-203 — 안전한 작업 복구의 범위 확장 — [해당 ID의 원문 섹션](../working/MASTER_SOURCE_CROSSWALK_20261107.md#cw-203)
- CW-204 — 라이브러리 자산 저장 기반 — [해당 ID의 원문 섹션](../working/MASTER_SOURCE_CROSSWALK_20261107.md#cw-204)
- CW-205 — 라이브러리 파일 import/export와 전송 — [해당 ID의 원문 섹션](../working/MASTER_SOURCE_CROSSWALK_20261107.md#cw-205)
- CW-206 — 외부 ACK·Undo와 작품 트랜잭션 일관성 — [해당 ID의 원문 섹션](../working/MASTER_SOURCE_CROSSWALK_20261107.md#cw-206)
- CW-207 — 외부 코드와 파일 접근 신뢰 경계 — [해당 ID의 원문 섹션](../working/MASTER_SOURCE_CROSSWALK_20261107.md#cw-207)
- CW-208 — 실행 지원 여부의 정확한 표시 — [해당 ID의 원문 섹션](../working/MASTER_SOURCE_CROSSWALK_20261107.md#cw-208)
- CW-209 — 기본 품질·안전 회귀 세트 강화 — [해당 ID의 원문 섹션](../working/MASTER_SOURCE_CROSSWALK_20261107.md#cw-209)
- CW-300 — UCR typed 작품/상태/effect 계약 보완 — [해당 ID의 원문 섹션](../working/MASTER_SOURCE_CROSSWALK_20261107.md#cw-300)
- CW-301 — 편집 그래프→실행 계획 수직 일치 — [해당 ID의 원문 섹션](../working/MASTER_SOURCE_CROSSWALK_20261107.md#cw-301)
- CW-302 — 분야별 실행기의 공통 계약 — [해당 ID의 원문 섹션](../working/MASTER_SOURCE_CROSSWALK_20261107.md#cw-302)
- CW-303 — 실제 제어 실행기와 데이터 원천 — [해당 ID의 원문 섹션](../working/MASTER_SOURCE_CROSSWALK_20261107.md#cw-303)
- CW-304 — FM 이후 확장 가능한 실제 오디오 그래프 — [해당 ID의 원문 섹션](../working/MASTER_SOURCE_CROSSWALK_20261107.md#cw-304)
- CW-305 — 실제 GPU 입자/비주얼 첫 조각 — [해당 ID의 원문 섹션](../working/MASTER_SOURCE_CROSSWALK_20261107.md#cw-305)
- CW-306 — 하나의 바람→입자→FM 실제 상호작용 — [해당 ID의 원문 섹션](../working/MASTER_SOURCE_CROSSWALK_20261107.md#cw-306)
- CW-307 — 타입·단위·레이트 변환/명시적 피드백 — [해당 ID의 원문 섹션](../working/MASTER_SOURCE_CROSSWALK_20261107.md#cw-307)
- CW-308 — 구조 수정→실제 출력 일치 회귀 — [해당 ID의 원문 섹션](../working/MASTER_SOURCE_CROSSWALK_20261107.md#cw-308)
- CW-309 — RT·GPU 실행 자원 수명 안전 — [해당 ID의 원문 섹션](../working/MASTER_SOURCE_CROSSWALK_20261107.md#cw-309)
- CW-400 — 공통 시간·타임스탬프 계약 — [해당 ID의 원문 섹션](../working/MASTER_SOURCE_CROSSWALK_20261107.md#cw-400)
- CW-401 — Fast Path 사용자 조작 및 RT 안전 — [해당 ID의 원문 섹션](../working/MASTER_SOURCE_CROSSWALK_20261107.md#cw-401)
- CW-402 — Shadow Runtime 준비·arm·commit — [해당 ID의 원문 섹션](../working/MASTER_SOURCE_CROSSWALK_20261107.md#cw-402)
- CW-403 — 외부 영상·오디오 레이턴시 계측 — [해당 ID의 원문 섹션](../working/MASTER_SOURCE_CROSSWALK_20261107.md#cw-403)
- CW-404 — 오디오 전문성의 검증 경계 — [해당 ID의 원문 섹션](../working/MASTER_SOURCE_CROSSWALK_20261107.md#cw-404)
- CW-405 — 실제 시각 실행 자원/퍼포먼스 모델 — [해당 ID의 원문 섹션](../working/MASTER_SOURCE_CROSSWALK_20261107.md#cw-405)
- CW-406 — 센서·MIDI·외부 IO 첫 실제 입력 — [해당 ID의 원문 섹션](../working/MASTER_SOURCE_CROSSWALK_20261107.md#cw-406)
- CW-407 — 샘플·프레임·이벤트 기록 계약(TRAJ) — [해당 ID의 원문 섹션](../working/MASTER_SOURCE_CROSSWALK_20261107.md#cw-407)
- CW-408 — 실행 계획 성능 최적화의 선택적 적용 — [해당 ID의 원문 섹션](../working/MASTER_SOURCE_CROSSWALK_20261107.md#cw-408)
- CW-500 — 결과 화면의 실제 대상 선택/참조 — [해당 ID의 원문 섹션](../working/MASTER_SOURCE_CROSSWALK_20261107.md#cw-500)
- CW-501 — 다중 입구와 Selection Expression — [해당 ID의 원문 섹션](../working/MASTER_SOURCE_CROSSWALK_20261107.md#cw-501)
- CW-502 — Capture와 실시간 타임 윈도우 연결 — [해당 ID의 원문 섹션](../working/MASTER_SOURCE_CROSSWALK_20261107.md#cw-502)
- CW-503 — 원인 Trace: 실제 구조와 AI 추정 분리 — [해당 ID의 원문 섹션](../working/MASTER_SOURCE_CROSSWALK_20261107.md#cw-503)
- CW-504 — Fragment의 열린 편집 단위 — [해당 ID의 원문 섹션](../working/MASTER_SOURCE_CROSSWALK_20261107.md#cw-504)
- CW-505 — Closure: Interface/Bindings/Lineage/state/effect — [해당 ID의 원문 섹션](../working/MASTER_SOURCE_CROSSWALK_20261107.md#cw-505)
- CW-506 — Extraction Cut Inspector의 최소 상호작용 — [해당 ID의 원문 섹션](../working/MASTER_SOURCE_CROSSWALK_20261107.md#cw-506)
- CW-507 — 실제 원리 추출의 충실도 검증 — [해당 ID의 원문 섹션](../working/MASTER_SOURCE_CROSSWALK_20261107.md#cw-507)
- CW-508 — 재구성·역발명 후보의 정직한 출발점 — [해당 ID의 원문 섹션](../working/MASTER_SOURCE_CROSSWALK_20261107.md#cw-508)
- CW-600 — 분기 스냅샷과 버전 트리 — [해당 ID의 원문 섹션](../working/MASTER_SOURCE_CROSSWALK_20261107.md#cw-600)
- CW-601 — 3-way 병합의 의존성·효과 경계 — [해당 ID의 원문 섹션](../working/MASTER_SOURCE_CROSSWALK_20261107.md#cw-601)
- CW-602 — 원본과 실험의 A/B 결과 동기 비교 — [해당 ID의 원문 섹션](../working/MASTER_SOURCE_CROSSWALK_20261107.md#cw-602)
- CW-603 — 결과 일부 선택→구조까지 가져오기 — [해당 ID의 원문 섹션](../working/MASTER_SOURCE_CROSSWALK_20261107.md#cw-603)
- CW-604 — 조각 재사용의 외부 독립성 — [해당 ID의 원문 섹션](../working/MASTER_SOURCE_CROSSWALK_20261107.md#cw-604)
- CW-605 — 시연 행동의 Skill 후보 도출 — [해당 ID의 원문 섹션](../working/MASTER_SOURCE_CROSSWALK_20261107.md#cw-605)
- CW-606 — Skill Studio 버전/테스트/권한 — [해당 ID의 원문 섹션](../working/MASTER_SOURCE_CROSSWALK_20261107.md#cw-606)
- CW-607 — 시험 B 전체 포착→이식→도구화 검증 — [해당 ID의 원문 섹션](../working/MASTER_SOURCE_CROSSWALK_20261107.md#cw-607)
- CW-700 — 전문 창작 도구 capability discovery — [해당 ID의 원문 섹션](../working/MASTER_SOURCE_CROSSWALK_20261107.md#cw-700)
- CW-701 — 단일 AI 작업 계약과 안전한 계획 제안 — [해당 ID의 원문 섹션](../working/MASTER_SOURCE_CROSSWALK_20261107.md#cw-701)
- CW-702 — AI가 실제 구조를 만들 수 있는 명령 확장 — [해당 ID의 원문 섹션](../working/MASTER_SOURCE_CROSSWALK_20261107.md#cw-702)
- CW-703 — 안전한 사용자 정의 코드 노드 첫 수직 슬라이스 — [해당 ID의 원문 섹션](../working/MASTER_SOURCE_CROSSWALK_20261107.md#cw-703)
- CW-704 — 새 알고리즘 제안→검증→수정 반복 — [해당 ID의 원문 섹션](../working/MASTER_SOURCE_CROSSWALK_20261107.md#cw-704)
- CW-705 — 기술 선례 조사·차용·변형 체계 — [해당 ID의 원문 섹션](../working/MASTER_SOURCE_CROSSWALK_20261107.md#cw-705)
- CW-706 — AI 전문 과제 A/B/C 정당 비교 — [해당 ID의 원문 섹션](../working/MASTER_SOURCE_CROSSWALK_20261107.md#cw-706)
- CW-707 — 필요할 때만 전문 모델 협업 — [해당 ID의 원문 섹션](../working/MASTER_SOURCE_CROSSWALK_20261107.md#cw-707)
- CW-800 — 미지원 생성 법칙 요구를 실제 코드로 — [해당 ID의 원문 섹션](../working/MASTER_SOURCE_CROSSWALK_20261107.md#cw-800)
- CW-801 — 개체 간 생성 관계 직접 수정 — [해당 ID의 원문 섹션](../working/MASTER_SOURCE_CROSSWALK_20261107.md#cw-801)
- CW-802 — 원리 수준의 자유 실험 — [해당 ID의 원문 섹션](../working/MASTER_SOURCE_CROSSWALK_20261107.md#cw-802)
- CW-803 — 결과에서 원리 재발명 — [해당 ID의 원문 섹션](../working/MASTER_SOURCE_CROSSWALK_20261107.md#cw-803)
- CW-804 — 매체 사이 값 복사 아닌 관계 이전 — [해당 ID의 원문 섹션](../working/MASTER_SOURCE_CROSSWALK_20261107.md#cw-804)
- CW-805 — 사용자 조작 행동에서 컨트롤 생성 — [해당 ID의 원문 섹션](../working/MASTER_SOURCE_CROSSWALK_20261107.md#cw-805)
- CW-806 — 단일 작품에서 여섯 능력 결합 시험 — [해당 ID의 원문 섹션](../working/MASTER_SOURCE_CROSSWALK_20261107.md#cw-806)
- CW-900 — 사용자 원본 22장 직접 관찰과 기록 대조 — [해당 ID의 원문 섹션](../working/MASTER_SOURCE_CROSSWALK_20261107.md#cw-900)
- CW-901 — 결과·구조·Inspector 시각 기반 교체 — [해당 ID의 원문 섹션](../working/MASTER_SOURCE_CROSSWALK_20261107.md#cw-901)
- CW-902 — 새 디자인의 한 화면 파일럿 — [해당 ID의 원문 섹션](../working/MASTER_SOURCE_CROSSWALK_20261107.md#cw-902)
- CW-903 — 전체 공통 컴포넌트 정밀화 — [해당 ID의 원문 섹션](../working/MASTER_SOURCE_CROSSWALK_20261107.md#cw-903)
- CW-904 — 보기별 독립 시점·확대 위치 — [해당 ID의 원문 섹션](../working/MASTER_SOURCE_CROSSWALK_20261107.md#cw-904)
- CW-905 — 특수 컨트롤·모듈 관계 조작 UX 실험 — [해당 ID의 원문 섹션](../working/MASTER_SOURCE_CROSSWALK_20261107.md#cw-905)
- CW-906 — 접근성·키보드·국제화·고DPI — [해당 ID의 원문 섹션](../working/MASTER_SOURCE_CROSSWALK_20261107.md#cw-906)
- CW-1000 — 기존 도구와 같은 예술 과제 비교 프로토콜 — [해당 ID의 원문 섹션](../working/MASTER_SOURCE_CROSSWALK_20261107.md#cw-1000)
- CW-1001 — 세 분야 창작 수용 시나리오 — [해당 ID의 원문 섹션](../working/MASTER_SOURCE_CROSSWALK_20261107.md#cw-1001)
- CW-1002 — 지속 실행·복구·자원 스트레스 — [해당 ID의 원문 섹션](../working/MASTER_SOURCE_CROSSWALK_20261107.md#cw-1002)
- CW-1003 — 실제 릴리스 파일과 서드파티 고지 — [해당 ID의 원문 섹션](../working/MASTER_SOURCE_CROSSWALK_20261107.md#cw-1003)
- CW-1004 — 문서·매뉴얼·샘플 작품 제품 진실성 — [해당 ID의 원문 섹션](../working/MASTER_SOURCE_CROSSWALK_20261107.md#cw-1004)
- CW-1005 — 결과로 다음 마일스톤 다시 선택 — [해당 ID의 원문 섹션](../working/MASTER_SOURCE_CROSSWALK_20261107.md#cw-1005)
- CW-1100 — 구조 변형을 연주하는 공연 실험 — [해당 ID의 원문 섹션](../working/MASTER_SOURCE_CROSSWALK_20261107.md#cw-1100)
- CW-1101 — 전시 무인 운영·센서·원격 복구 — [해당 ID의 원문 섹션](../working/MASTER_SOURCE_CROSSWALK_20261107.md#cw-1101)
- CW-1102 — 동시 공동 편집과 퍼블리싱 — [해당 ID의 원문 섹션](../working/MASTER_SOURCE_CROSSWALK_20261107.md#cw-1102)
- CW-1103 — 플러그인·전문 엔진 확장성 — [해당 ID의 원문 섹션](../working/MASTER_SOURCE_CROSSWALK_20261107.md#cw-1103)
- CW-1104 — 제품이 만든 개인 기술의 장기 보존 — [해당 ID의 원문 섹션](../working/MASTER_SOURCE_CROSSWALK_20261107.md#cw-1104)
- CW-1105 — 후속 연구 주제의 진입 기준 — [해당 ID의 원문 섹션](../working/MASTER_SOURCE_CROSSWALK_20261107.md#cw-1105)

## 3. 제품 요구 104개 (청사진의 원래 행·등급)

다음은 단순 주제명이 아니라 원장의 요구 문장을 유지한 것이다. 앞선 고정 청사진의 내용이므로 최신 결정과 불일치하면 최신 원문을 우선한다.

| ART-01 한 작품의 실제 다매체 결과(소리·영상·3D·센서·조명/빛), 단순 분리 화면이나 오디오→영상 반응기만이 아님 | W0/W5 | 필수 |
| ART-02 한 작품이 생성→관찰→선택→뜯기→원리 조사→해체·변형→재조립→새 결과→재발견으로 계속 변함; 순서 강제 없음 | W0~W3 | 필수 |
| ART-03 무목적 급진 실험과 의도 중심 발전은 동등·독립, 발견 부분만 선택해 이전; AI 미학적 검열·취향 수렴 금지 | W2/W3/W6 | 필수 |
| ART-04 기능/모드 숫자가 아닌 열린 사용자 정의 규칙·생성 관계·매체·표현 자유를 목표, 기술 단순함을 위해 의미 축소 금지 | 전체 | 필수 |
| ART-05 사람의 원본 노드/코드/신호/파라미터/UX 직접 편집성, AI는 기술자·실험 매체이고 최종 해석/미학은 사람 | W0~W6 | 필수 |
| ART-06 AI와 인간은 의미적 요청/기술 구현을 잇되 사용자가 항상 직접 수정을 할 수 있고 기존 프로그램 독립의 명분 실증 | W0/W3/W6 | 필수 |
| ART-07 이미 배제한 현상·관계 단일 ontology, 불필요한 외부 도구 클론/복잡 UI·고정 마법사·미학 점수 엔진 재도입 금지 | 전체 | 필수 |
| ART-08 자연 데이터·파일·라이브 센서·직접 만든 생성기·언어/그림/시연·AI 실험 등 시작점의 다원성 | W0/W3/W5 | 필수 |
| RES-01 기본 Result는 실제 한 개 작품/계속 흐르는 미디어, 상시 타임라인·플레이어 chrome 없음 | W0/W4 | 필수 |
| RES-02 외부 TD/Blender가 합성해 만든 진짜 최종 결과와 자체 DSP/GPU 결과를 구분 없이 한 결과로 연결, 단순 이미지 중첩은 보조 | W0/W5 | 필수 |
| RES-03 Mock 파티클·와이어 큐브·seed 바람을 최종 작품으로 포장 금지; 실제 매체 대체 검증 후 점진 제거 | W0/W5 | 필수 |
| RES-04 사용자가 Result에서 입자 흩뜨리기/3D 회전/소리 탐색 등 직접 조작하고 실제 상태 또는 생성 법칙 변경을 선택 가능 | W1/W2 | 필수 |
| RES-05 결과 선택하면 구조 패널 국소 원인으로 연결, 필요한 때 주변·전체로 확장, 구조 수정 결과 즉시 재반영 | W1/W4 | 필수 |
| RES-06 소리/그림/공간 각각 선택하면 같은 작품의 구조와 시간·state·원인 정보로 접근, 누락 매체 정직 표시 | W1/W5 | 필수 |
| RES-07 작품/매체별 품질 우선 미리보기, 실제 최종 출력 품질과 분리; 성능 저하를 무단 예술적 축소로 해결하지 않음 | W5/W6 | 필수 |
| RES-08 소리 스코프·미터 등은 사용자가 요청할 때, 결과 자체를 가리지 않는 최소 정보 표현 | W4 | 필수 |
| RES-09 몰입형 전체 화면·2초 유휴 chrome 페이드·예외·항상 보이기·reduce motion; E4-RESULT-Q 최신 결정 대조 | W4 | 승인 |
| RES-10 결과·구조·분할 보기 각각 별도 위치/줌을 보존하되 **같은 작품**만 공유 | W4 | 필수 |
| CAP-01 실제 대상 클릭·드래그·영역·Shift·말·목록·시각/이벤트로 선택; 포착 기본은 **선택 객체의 실제 움직임+규칙**, N초 구간은 보조 | W1 | 승인 정정 |
| CAP-02 시각·시간/주파수/고조파·궤적·공간·비연속 구간·조건·관계·색/신호·상태/피드백 등 관찰 경계로 확장 | W1/W5 | 필수 |
| CAP-03 직전 N초 소급 기록·원본 시각/시드·기기 입력·state provenance, 기록/권한 범위·예산·gap 표시 | W1/W5 | 필수 |
| CAP-04 capture와 실제 원인/extraction cut 분리; capture만 독립 저장하고 추출 나중에 수행 가능 | W1 | 승인 |
| CAP-05 추적 불가능한 음향·외부 그림은 원본 단일 노드로 추측하지 않고 baked observation / 가설 / 미상으로 기록 | W1 | 필수 |
| CAP-06 포착 이름 AI 자동 제안+사람 편집, 적절한 짧은 표시·청각 피드백·라이브러리 저장 | W1/W3/W4 | 필수 |
| CAP-07 시간·스펙트럼·선택식 편집은 결과 전체 상시 UI 아니라 포착 컨텍스트에서 요청 시 열림 | W1/W4 | 필수 |
| CAP-08 대상을 클릭할 수 없을 때 시점/구간 사건·구성요소 목록·AI 후보 3경로, 근거·불확실성 표시 | W1/W4 | 필수 |
| CUT-01 Fragment+Interface+Bindings+Lineage, Capture/Trace/Evidence는 독립 참조; runnable·editable·replayable 독립 판정 | W1 | 승인 |
| CUT-02 의존성/feedback/state/effect/seed/asset/sensor/타임스탬프/외부 프로그램 관계를 edge·port·resource별 분리 | W1 | 필수 |
| CUT-03 원본 link·independent clone·snapshot/replay·promote input·AI reconstruct·mixed policy 사용자가 선택·수정 | W1/W2 | 필수 |
| CUT-04 원본 그래프 또는 실제 기여/개입 실험/상관/AI 가설/미확인 각각 다른 provenance와 충실도 라벨 | W1 | 승인 |
| CUT-05 소리 리듬·스펙트럼, 생성 법칙/관계/불규칙성/제스처/이벤트/조건/피드백 등 새로운 종류의 추출물을 직접 정의 | W1/W3 | 필수 |
| CUT-06 원인 후보 제거·반사실적 재생·AI 새 원리 발명, 유사한 결과가 원본 구조의 복원임을 뜻하지 않음 | W1/W3 | 필수 |
| CUT-07 부분 추출은 실제 graph slice/state와 interface를 유지하면서 사용자가 코드·포트·노드를 무제한 뜯을 수 있음 | W1/W2 | 필수 |
| CUT-08 실행 불가 조각도 보존·수정 가능, 오류/필요한 외부 바인딩/시간·자원·재현 범위를 보여줌 | W1/W2 | 필수 |
| CUT-09 원본과 추출물 동시에 비교, 일부 특성 보존/변형, 더 자유롭게 급진적 해체하고 재조립 | W1/W2 | 필수 |
| CUT-10 외부 TD OP·Blender object/modifier 등의 실제 구조 기반 선택·추출·연결; Mock 기반 추출과 혼동 금지 | W1/W5 | 승인 |
| MAP-01 조각과 덩어리를 같은 라이브러리; 이름·태그·폴더·최근·의미/유사 검색·호버 프리뷰·파일 export | W2/W6 | 필수 |
| MAP-02 다른 매체·기존 객체·작품으로 drag/drop하면 기본 **움직이는 방식**을 옮기며 여러 방식 미리보기·연결만·장면 그대로 선택 가능 | W2 | 승인 |
| MAP-03 Mapping은 눈에 보이는 편집 가능한 객체; type/unit/range/curve/smoothing/offset/latency, 곡선·정밀 UI·Undo | W2/W4 | 필수 |
| MAP-04 '똑같이 따라함↔같은 성격으로 매번 새롭게' 조작은 단순 난수 비율로 오해하지 않으며 해당 원리/시간/상태의 정의를 검증 | W2/W4 | 필수 |
| MAP-05 한 조각을 여러 곳에 적용하면 기본 개별 인스턴스, 선택 시 연결해 동시 수정; 원본 링크/복제 의존성 명시 | W2 | 필수 |
| MAP-06 다른 작품의 fragment/scene/조합을 끌어오거나 부분 합치기·전체 합치기·AI 언어로 합치기 | W2/W6 | 필수 |
| MAP-07 제어/영상/오디오/센서가 상호 간에 연결 가능하되 잘못된 단위·도메인·시간 의미를 강제로 묶지 않음 | W2/W5 | 필수 |
| MAP-08 끄기·임시 솔로·휴지통·삭제·Ctrl+Z·우클릭/드래그 동작과 Undo/원본 보존 일관 | W2/W4 | 필수 |
| EXP-01 한 번의 '막 해봐'로 여러 후보, 하나씩, 계속 변화시키기를 사용자가 선택; 선호도 없는 자유 실험 | W2/W3 | 필수 |
| EXP-02 수정 전 원본 보존, 여러 갈래 실험, 선택적 별표 보존·미선택 실험의 사용자 정의 세션 수명 | W2 | 필수 |
| EXP-03 각 분기를 나란히/번갈아/시점 동기 비교, 무엇이 다른지 결과·생성 구조의 변화 함께 보기 | W2/W4 | 필수 |
| EXP-04 한 개 파라미터뿐 아니라 subgraph, relationship, state, content, agent behavior까지 부분 채택하며 의존성 충돌/bridge 생성 | W2 | 필수 |
| EXP-05 포착 순간에서 다시 분기; 기존 과거를 몰래 덮지 않음, 특정 시각부터 변형/장면 전환, 장면 저장·페이드·박자 cue | W2/W5 | 필수 |
| EXP-06 바꾼 가설·규칙·실험 결과는 정확한 시드/입력/버전/검증 등급과 연결; 타임라인은 필요시 컨텍스트에서 | W2 | 필수 |
| AI-01 **실제 로컬 또는 클라우드 모델**이 사용자 자연어/그림/파일/시연/포착 컨텍스트를 받고 실행; mock 답변·규칙 기반 추천은 별도 라벨 | W0/W3 | 필수 |
| AI-02 discover→inspect→plan→dry-run→apply→observe→repair, 실제 출력·코드/graph 변화를 관찰한 피드백 루프 | W0/W3 | 필수 |
| AI-03 기존 전문 라이브러리·Max/TD/Blender 기능을 조사·재사용하거나 미지원 알고리즘을 실제 코드로 생성·격리 실행·검증·설치 | W0/W3 | 필수 |
| AI-04 AI가 DSP/GPU·노드·모듈·매체 관계·컨트롤러·스킬을 만들어 사용자 직접 수정 가능한 소스/메타데이터 보존 | W0/W3 | 필수 |
| AI-05 전역 AI와 선택 대상 문맥형 AI/우클릭/Structure 패널/Result 입력/voice, 실제 변경 범위는 좁고 설명용 읽기는 넓게 | W3/W4 | 필수 |
| AI-06 작은 변경 즉시, 큰 구조 변경 승인, 자유 실험 즉시, 설정·안전 정책·공연 보호·Undo·변경 내역 | W0/W3 | 승인 |
| AI-07 무료 사용 가능 모델과 단일 모델 우선; Laya 후보·다중 전문 모델은 비용/지연/성공률상 실익 비교 뒤 선택 | W3 | 필수 |
| AI-08 자유 실험은 미학 점수·사용자 취향으로 제한·자동 선택/삭제하지 않음; 의도 중심은 사용자가 선택한 보존 조건 | W3 | 필수 |
| AI-09 AI가 실제 요청·관찰·고쳐보기로 새 수식/관계/도구를 만들고, 실패 원인·권한/안전·임의 코드 실행 경계는 명시 | W0/W3 | 필수 |
| AI-10 문서/기술 지식·skill의 탐색·신뢰·버전/호환 관리, 사전 스킬 + 사용자 기록 + AI 추출, 승인된 등록만 유지 | W3 | 필수 |
| UI-01 Result↔Structure↔50:50, 화면 별 view state 별도, 한 canonical 작품 공유, 듀얼 모니터·floating/dock/swap | W4 | 승인 |
| UI-02 Result 기본/몰입형, 눈앞의 완성 작품을 먼저, 우측 도구 서랍/선택 근처 문맥, 미관보다 실제 선택·조작·재조립 | W0/W4 | 필수 |
| UI-03 Structure 노드는 이름 기본, 펼치면 포트/신호/파라미터/내부 graph·코드·time/state/원인, 자유 배치·정리 | W1/W4 | 필수 |
| UI-04 Inspector Follow/Pinned, 부분→주변→전체 탐색, 기본/최근/전체/검색, 선택 반응/고정·Undo/정밀 숫자 | W1/W4 | 승인 |
| UI-05 우클릭·단축키·검색·drag·말 명령 중심, 원래 익숙한 단축키 재매핑 지원, 포커스/오조작/접근성 | W4 | 필수 |
| UI-06 컨트롤은 대상별 기본+마지막 사용 병행, 타입/작업공간 기억, AI 새 조작 제안 후 사용자가 미리보기·채택/거부·복원 | W3/W4 | 승인 |
| UI-07 부정형/매체 간 선택은 결과 시각/시간·목록/이벤트/AI 원인 후보로 접근, 모든 대상에 click 한 가지 강요 금지 | W1/W4 | 승인 |
| UI-08 결과/구조 어느 뷰든 AI·조각·Library·도구 호출 가능; 분리/좁은 패널과 듀얼 모니터 안정 | W4 | 필수 |
| UI-09 DAW처럼 얇은 상단/좌측 Ableton식 Browser 확장 제안은 Issue #45의 사용자 요구와 Claude 권장안을 구별; 승인된 위치 변경/실제 UX 판단 이후 통합 | W4 | 요구+세부유예 |
| UI-10 파라미터 변경 Base/modulation/automation/final 실제 계산과 시각 표현 구별; 새로운 노브/슬라이더 세부 카탈로그는 자동 채택 금지 | W3/W4 | 승인 |
| VIS-01 기존 배치·시스템은 유지, 시각 디자인 전부 교체: 표면/배경/색/타이포/그리드/밀도/아이콘/패널 chrome | W4 (W0부터 병행) | 승인 |
| VIS-02 노브·슬라이더·값·미터·그래프·포트·엣지·Mapping·노드·popover·AI·Library·Branch·Skill까지 전체 디자인 | W4 | 승인 |
| VIS-03 22 PNG 파일을 **각각 픽셀 직접 확인**하고 Atlas 22개 관찰과 대조; 사진 사용은 권고 참고이지 최종 시각 채택/재배포 라이선스 아님 | W4 | 필수 |
| VIS-04 Brain/memory graph·VORTEX·고밀도 데이터 모니터·모듈러 음향 UI·OPTIMAL ENGINE·COMBFIELD·육각·Variation/Recipe 각기 다른 장점을 적합 기능에 매핑 | W4 | 필수 |
| VIS-05 거절된 ChatGPT의 유사 네온 SF 대시보드 3종/2차 3종을 반복하지 않고 실제 코드·선택/수치 조작이 작동하는 컴포넌트 기반 결과 | W4 | 사용자 거절 |
| VIS-06 깊이/정보 밀도는 성능/가독성/정밀·상태 구분과 함께, 의미 없는 glow·색만 차별화·동일 파티클 장식은 금지 | W4 | 필수 |
| VIS-07 Dynamic state: idle/hover/focus/drag/selected/AI diff/error/offline/invalid/replay-grade, 긴 한국어·영어·high DPI·멀티모니터 | W4 | 필수 |
| VIS-08 사용자·AI 생성 특수 UI의 겉모습도 도구/권한/버전·삭제/휴지통·기본 정밀 제어와 연결 | W3/W4 | 승인 |
| VIS-09 실제 미디어를 감상하는 Result와 편집 도구 UI(Chrome)를 명확히 분리, 몰입형 E4 idle behavior 반영 | W4 | 승인 |
| VIS-10 공식 전문도구 매뉴얼·커뮤니티 피드백으로 내부 인터랙션 조사하되 다른 제품 저작물의 픽셀 복제는 피함 | W4 | 필수 |
| ENG-01 canonical UCR + audio RT, GPU video/3D, event/control, sensor/external I/O 분야별 실행기; 타입/시간/지연/buffer/상태 일관 | W0/W5 | 승인 |
| ENG-02 피드백 및 zero-delay invalid 구조는 저장·편집 가능, 실행 진단 명시. Delay 없이 몰래 고리 해결 금지 | W5 | 승인 |
| ENG-03 GUI/CLI/API/AI 같은 명령·프로젝트를 수정, 설명 가능한 dry-run/Undo/충돌/권한/자동 저장 | W0/W5 | 승인 |
| ENG-04 Fast Path 센서/노브 반응 vs Shadow 코드·graph 준비→arm→commit; 고급 AI나 컴파일은 audio RT callback 금지 | W0/W5 | 승인 |
| ENG-05 단일 시계 주기 강제하지 않고 domain timestamps/drift/latency 측정/physical calibration; 실제 장치 별 p50/p95/xrun | W5 | 승인 |
| ENG-06 실제 최적화는 의미·재현·리소스 안전 유지, 성능 부족을 사용자 표현 제한으로 자동 타협하지 않음 | W5 | 승인 |
| ENG-07 자연/센서 실시간 입력의 원본·타임스탬프·보간/녹음/분기/재현·관계 기반 그래프 실시간 사용 | W5 | 필수 |
| ENG-08 외부 TD/Blender/Max/DAW/OSC/MIDI 등 전문 도구를 실제 서로 연결·구조/결과/ACK/충돌/부분 Undo 관리; 외부 의존성 대체 전략 | W5 | 필수 |
| ENG-09 기존 TD/Blender 브리지와 main/loop-c/loop-d/PR #62/#63 코드 재사용, Mock/fake SDK와 실앱 통과 혼동 금지 | W0/W5 | 필수 |
| ENG-10 음향/영상/3D 출력·오프라인 render/실시간 streaming의 실제 사용자 결과를 증명, 형식별 권한/라이선스 체크 | W5/W6 | 필수 |
| SKL-01 기본 스킬 + 사용자가 직접 저장 + AI가 반복 작업/제스처에서 추출 제안, User approval 후 등록 | W3 | 승인 |
| SKL-02 같은 조작을 새 대상에 일반화하는 역할·타입·state/effect/권한/도메인 제약, 아닌 곳에 몰래 적용 금지 | W3 | 필수 |
| SKL-03 Skill Studio 초안→검사→격리 테스트→사용자 등록→버전 고정/업데이트/복원/삭제 | W3/W4 | 승인 |
| SKL-04 사용자 정의 knob·슬라이더·XY·제스처/UI 제작→미리보기/기존 UI A/B→채택→복수 UI 전환·공유/작품별 삭제·휴지통 | W3/W4 | 승인 |
| SKL-05 구성 요소/조작기 종류가 늘어도 사용자의 UI·온톨로지 복잡도 무제한 확대 금지, 기존 시스템 재사용 | W3/W4 | 승인 |
| OPS-01 프로젝트·Layout·workspace 분리 저장, AutoSave/Ctrl+S/SaveAs/백업/복구/실행 이력·버전 lineage | W5/W6 | 필수 |
| OPS-02 프로젝트와 모듈·Fragment·Skill의 다른 버전을 재열어 실제 소리·영상·동작을 보존하고 외부 리소스 결손 시 경고 | W6 | 필수 |
| OPS-03 공연 관객 화면/조작 화면 구분, 긴급 동작 설정, scene+improv, MIDI learn/Link/clock; 안전한 점진 확장 | W5/W6 | 실제사용시 |
| OPS-04 설치 작품의 센서 반응/반복/일일 변화/장기 기록·용량/재시작/안전 상태·원격 조작 | W6 | 실제사용시 |
| OPS-05 Windows·Mac·Linux, 한국어/영어, dark/light, high DPI, 키보드/터치/펜/오디오 인터페이스·스피커·카메라/Arduino | W5/W6 | 최종요구 |
| OPS-06 무료/유료 모델 사용 경로·설치/비밀/과금 승인·권한 최소화·공연 중 안전 보호; AI 이용료가 크면 사용자 확인 | W3/W6 | 필수 |
| OPS-07 개발은 작은 핵심 패킷·실제 앱 검증·원본 보존·Draft PR·사용자 승인 후 main merge, 코드 검사가 제품 완료 아님 | 전체 | 필수 |
| OPS-08 사용자 작품 결과/구조의 실험 증거와 비교 검증, 기존 전문 도구+AI보다 창작상 이점 입증 | W6 | 필수 |
| OPS-09 공유/다중 사용자 협업은 본류 완료 후 단계, 무리한 초기 확장 금지; 공유 파일 export는 기본 범위 | W6 | 후순위 |
| CW-000 | 현재 저장소 기준선 재획득 | W0~W6 공통 | 착수 전 현행 PR #62/#63와 원문 대조; 본체 사용자 시나리오에 통합될 때만 DONE |
| CW-001 | 모든 파일 유형과 소스 근거 인덱싱 | W0~W6 공통 | 착수 전 현행 PR #62/#63와 원문 대조; 본체 사용자 시나리오에 통합될 때만 DONE |
| CW-002 | READ-STAGE-01 실제 준수 검증 | W0~W6 공통 | 착수 전 현행 PR #62/#63와 원문 대조; 본체 사용자 시나리오에 통합될 때만 DONE |
| CW-003 | 설계 상태와 구현 상태 재분류 | W0~W6 공통 | 착수 전 현행 PR #62/#63와 원문 대조; 본체 사용자 시나리오에 통합될 때만 DONE |
| CW-004 | 자동·수동 검사 기준선 실제 실행 | W0~W6 공통 | 착수 전 현행 PR #62/#63와 원문 대조; 본체 사용자 시나리오에 통합될 때만 DONE |
| CW-005 | TEST-INVENTORY와 CI 커버리지 무결성 | W0~W6 공통 | 착수 전 현행 PR #62/#63와 원문 대조; 본체 사용자 시나리오에 통합될 때만 DONE |
| CW-006 | 중복 구현·상태 저장소 책임 지도 | W0~W6 공통 | 착수 전 현행 PR #62/#63와 원문 대조; 본체 사용자 시나리오에 통합될 때만 DONE |
| CW-007 | 두 가지 종단간 창작 기준 작품 고정 | W0~W6 공통 | 착수 전 현행 PR #62/#63와 원문 대조; 본체 사용자 시나리오에 통합될 때만 DONE |
| CW-008 | 문서 진실성 및 오래된 안내 정리 | W0~W6 공통 | 착수 전 현행 PR #62/#63와 원문 대조; 본체 사용자 시나리오에 통합될 때만 DONE |
| CW-009 | Claude→ChatGPT 검증 인계 자동 형식 확립 | W0~W6 공통 | 착수 전 현행 PR #62/#63와 원문 대조; 본체 사용자 시나리오에 통합될 때만 DONE |
| CW-100 | Windows 빌드 경로와 승인 게이트 판단 | W5/W6 | 착수 전 현행 PR #62/#63와 원문 대조; 본체 사용자 시나리오에 통합될 때만 DONE |
| CW-101 | 깨끗한 Windows 시제품 실행 | W5/W6 | 착수 전 현행 PR #62/#63와 원문 대조; 본체 사용자 시나리오에 통합될 때만 DONE |
| CW-102 | TouchDesigner 설치 및 영상 수신 | W5/W6 | 착수 전 현행 PR #62/#63와 원문 대조; 본체 사용자 시나리오에 통합될 때만 DONE |
| CW-103 | TouchDesigner 쓰기·Undo·신호 왕복·식 안전 | W5/W6 | 착수 전 현행 PR #62/#63와 원문 대조; 본체 사용자 시나리오에 통합될 때만 DONE |
| CW-104 | Blender 실제 구조·값·실시간 화면 | W5/W6 | 착수 전 현행 PR #62/#63와 원문 대조; 본체 사용자 시나리오에 통합될 때만 DONE |
| CW-105 | Blender 영상→TD 합성과 이미지 계약 | W5/W6 | 착수 전 현행 PR #62/#63와 원문 대조; 본체 사용자 시나리오에 통합될 때만 DONE |
| CW-106 | Max 9 양방향 연동 | W5/W6 | 착수 전 현행 PR #62/#63와 원문 대조; 본체 사용자 시나리오에 통합될 때만 DONE |
| CW-107 | 작품 저장·라이브러리·버전 Windows 복구 | W5/W6 | 착수 전 현행 PR #62/#63와 원문 대조; 본체 사용자 시나리오에 통합될 때만 DONE |
| CW-108 | Windows 장치 기반 오디오·부하 확인 | W5/W6 | 착수 전 현행 PR #62/#63와 원문 대조; 본체 사용자 시나리오에 통합될 때만 DONE |
| CW-109 | 실앱 결함 수정 패킷과 본류 병합 후보 | W5/W6 | 착수 전 현행 PR #62/#63와 원문 대조; 본체 사용자 시나리오에 통합될 때만 DONE |
| CW-110 | 시각 MOCK 제거의 기능 보존 게이트 | W5/W6 | 착수 전 현행 PR #62/#63와 원문 대조; 본체 사용자 시나리오에 통합될 때만 DONE |
| CW-200 | 통합 명령 계약과 타입 보호 | W0/W5 | 착수 전 현행 PR #62/#63와 원문 대조; 본체 사용자 시나리오에 통합될 때만 DONE |
| CW-201 | GUI·CLI·AI 변경 의미 동등성 확장 | W0/W5 | 착수 전 현행 PR #62/#63와 원문 대조; 본체 사용자 시나리오에 통합될 때만 DONE |
| CW-202 | 데이터 형식·v2→v3 호환성 | W0/W5 | 착수 전 현행 PR #62/#63와 원문 대조; 본체 사용자 시나리오에 통합될 때만 DONE |
| CW-203 | 안전한 작업 복구의 범위 확장 | W0/W5 | 착수 전 현행 PR #62/#63와 원문 대조; 본체 사용자 시나리오에 통합될 때만 DONE |
| CW-204 | 라이브러리 자산 저장 기반 | W0/W5 | 착수 전 현행 PR #62/#63와 원문 대조; 본체 사용자 시나리오에 통합될 때만 DONE |
| CW-205 | 라이브러리 파일 import/export와 전송 | W0/W5 | 착수 전 현행 PR #62/#63와 원문 대조; 본체 사용자 시나리오에 통합될 때만 DONE |
| CW-206 | 외부 ACK·Undo와 작품 트랜잭션 일관성 | W0/W5 | 착수 전 현행 PR #62/#63와 원문 대조; 본체 사용자 시나리오에 통합될 때만 DONE |
| CW-207 | 외부 코드와 파일 접근 신뢰 경계 | W0/W5 | 착수 전 현행 PR #62/#63와 원문 대조; 본체 사용자 시나리오에 통합될 때만 DONE |
| CW-208 | 실행 지원 여부의 정확한 표시 | W0/W5 | 착수 전 현행 PR #62/#63와 원문 대조; 본체 사용자 시나리오에 통합될 때만 DONE |
| CW-209 | 기본 품질·안전 회귀 세트 강화 | W0/W5 | 착수 전 현행 PR #62/#63와 원문 대조; 본체 사용자 시나리오에 통합될 때만 DONE |
| CW-300 | UCR typed 작품/상태/effect 계약 보완 | W0/W5 | 착수 전 현행 PR #62/#63와 원문 대조; 본체 사용자 시나리오에 통합될 때만 DONE |
| CW-301 | 편집 그래프→실행 계획 수직 일치 | W0/W5 | 착수 전 현행 PR #62/#63와 원문 대조; 본체 사용자 시나리오에 통합될 때만 DONE |
| CW-302 | 분야별 실행기의 공통 계약 | W0/W5 | 착수 전 현행 PR #62/#63와 원문 대조; 본체 사용자 시나리오에 통합될 때만 DONE |
| CW-303 | 실제 제어 실행기와 데이터 원천 | W0/W5 | 착수 전 현행 PR #62/#63와 원문 대조; 본체 사용자 시나리오에 통합될 때만 DONE |
| CW-304 | FM 이후 확장 가능한 실제 오디오 그래프 | W0/W5 | 착수 전 현행 PR #62/#63와 원문 대조; 본체 사용자 시나리오에 통합될 때만 DONE |
| CW-305 | 실제 GPU 입자/비주얼 첫 조각 | W0/W5 | 착수 전 현행 PR #62/#63와 원문 대조; 본체 사용자 시나리오에 통합될 때만 DONE |
| CW-306 | 하나의 바람→입자→FM 실제 상호작용 | W0/W5 | 착수 전 현행 PR #62/#63와 원문 대조; 본체 사용자 시나리오에 통합될 때만 DONE |
| CW-307 | 타입·단위·레이트 변환/명시적 피드백 | W0/W5 | 착수 전 현행 PR #62/#63와 원문 대조; 본체 사용자 시나리오에 통합될 때만 DONE |
| CW-308 | 구조 수정→실제 출력 일치 회귀 | W0/W5 | 착수 전 현행 PR #62/#63와 원문 대조; 본체 사용자 시나리오에 통합될 때만 DONE |
| CW-309 | RT·GPU 실행 자원 수명 안전 | W0/W5 | 착수 전 현행 PR #62/#63와 원문 대조; 본체 사용자 시나리오에 통합될 때만 DONE |
| CW-400 | 공통 시간·타임스탬프 계약 | W5 | 착수 전 현행 PR #62/#63와 원문 대조; 본체 사용자 시나리오에 통합될 때만 DONE |
| CW-401 | Fast Path 사용자 조작 및 RT 안전 | W5 | 착수 전 현행 PR #62/#63와 원문 대조; 본체 사용자 시나리오에 통합될 때만 DONE |
| CW-402 | Shadow Runtime 준비·arm·commit | W5 | 착수 전 현행 PR #62/#63와 원문 대조; 본체 사용자 시나리오에 통합될 때만 DONE |
| CW-403 | 외부 영상·오디오 레이턴시 계측 | W5 | 착수 전 현행 PR #62/#63와 원문 대조; 본체 사용자 시나리오에 통합될 때만 DONE |
| CW-404 | 오디오 전문성의 검증 경계 | W5 | 착수 전 현행 PR #62/#63와 원문 대조; 본체 사용자 시나리오에 통합될 때만 DONE |
| CW-405 | 실제 시각 실행 자원/퍼포먼스 모델 | W5 | 착수 전 현행 PR #62/#63와 원문 대조; 본체 사용자 시나리오에 통합될 때만 DONE |
| CW-406 | 센서·MIDI·외부 IO 첫 실제 입력 | W5 | 착수 전 현행 PR #62/#63와 원문 대조; 본체 사용자 시나리오에 통합될 때만 DONE |
| CW-407 | 샘플·프레임·이벤트 기록 계약(TRAJ) | W5 | 착수 전 현행 PR #62/#63와 원문 대조; 본체 사용자 시나리오에 통합될 때만 DONE |
| CW-408 | 실행 계획 성능 최적화의 선택적 적용 | W5 | 착수 전 현행 PR #62/#63와 원문 대조; 본체 사용자 시나리오에 통합될 때만 DONE |
| CW-500 | 결과 화면의 실제 대상 선택/참조 | W1 | 착수 전 현행 PR #62/#63와 원문 대조; 본체 사용자 시나리오에 통합될 때만 DONE |
| CW-501 | 다중 입구와 Selection Expression | W1 | 착수 전 현행 PR #62/#63와 원문 대조; 본체 사용자 시나리오에 통합될 때만 DONE |
| CW-502 | Capture와 실시간 타임 윈도우 연결 | W1 | 착수 전 현행 PR #62/#63와 원문 대조; 본체 사용자 시나리오에 통합될 때만 DONE |
| CW-503 | 원인 Trace: 실제 구조와 AI 추정 분리 | W1 | 착수 전 현행 PR #62/#63와 원문 대조; 본체 사용자 시나리오에 통합될 때만 DONE |
| CW-504 | Fragment의 열린 편집 단위 | W1 | 착수 전 현행 PR #62/#63와 원문 대조; 본체 사용자 시나리오에 통합될 때만 DONE |
| CW-505 | Closure: Interface/Bindings/Lineage/state/effect | W1 | 착수 전 현행 PR #62/#63와 원문 대조; 본체 사용자 시나리오에 통합될 때만 DONE |
| CW-506 | Extraction Cut Inspector의 최소 상호작용 | W1 | 착수 전 현행 PR #62/#63와 원문 대조; 본체 사용자 시나리오에 통합될 때만 DONE |
| CW-507 | 실제 원리 추출의 충실도 검증 | W1 | 착수 전 현행 PR #62/#63와 원문 대조; 본체 사용자 시나리오에 통합될 때만 DONE |
| CW-508 | 재구성·역발명 후보의 정직한 출발점 | W1 | 착수 전 현행 PR #62/#63와 원문 대조; 본체 사용자 시나리오에 통합될 때만 DONE |
| CW-600 | 분기 스냅샷과 버전 트리 | W2/W3 | 착수 전 현행 PR #62/#63와 원문 대조; 본체 사용자 시나리오에 통합될 때만 DONE |
| CW-601 | 3-way 병합의 의존성·효과 경계 | W2/W3 | 착수 전 현행 PR #62/#63와 원문 대조; 본체 사용자 시나리오에 통합될 때만 DONE |
| CW-602 | 원본과 실험의 A/B 결과 동기 비교 | W2/W3 | 착수 전 현행 PR #62/#63와 원문 대조; 본체 사용자 시나리오에 통합될 때만 DONE |
| CW-603 | 결과 일부 선택→구조까지 가져오기 | W2/W3 | 착수 전 현행 PR #62/#63와 원문 대조; 본체 사용자 시나리오에 통합될 때만 DONE |
| CW-604 | 조각 재사용의 외부 독립성 | W2/W3 | 착수 전 현행 PR #62/#63와 원문 대조; 본체 사용자 시나리오에 통합될 때만 DONE |
| CW-605 | 시연 행동의 Skill 후보 도출 | W2/W3 | 착수 전 현행 PR #62/#63와 원문 대조; 본체 사용자 시나리오에 통합될 때만 DONE |
| CW-606 | Skill Studio 버전/테스트/권한 | W2/W3 | 착수 전 현행 PR #62/#63와 원문 대조; 본체 사용자 시나리오에 통합될 때만 DONE |
| CW-607 | 시험 B 전체 포착→이식→도구화 검증 | W2/W3 | 착수 전 현행 PR #62/#63와 원문 대조; 본체 사용자 시나리오에 통합될 때만 DONE |
| CW-700 | 전문 창작 도구 capability discovery | W0/W3 | 착수 전 현행 PR #62/#63와 원문 대조; 본체 사용자 시나리오에 통합될 때만 DONE |
| CW-701 | 단일 AI 작업 계약과 안전한 계획 제안 | W0/W3 | 착수 전 현행 PR #62/#63와 원문 대조; 본체 사용자 시나리오에 통합될 때만 DONE |
| CW-702 | AI가 실제 구조를 만들 수 있는 명령 확장 | W0/W3 | 착수 전 현행 PR #62/#63와 원문 대조; 본체 사용자 시나리오에 통합될 때만 DONE |
| CW-703 | 안전한 사용자 정의 코드 노드 첫 수직 슬라이스 | W0/W3 | 착수 전 현행 PR #62/#63와 원문 대조; 본체 사용자 시나리오에 통합될 때만 DONE |
| CW-704 | 새 알고리즘 제안→검증→수정 반복 | W0/W3 | 착수 전 현행 PR #62/#63와 원문 대조; 본체 사용자 시나리오에 통합될 때만 DONE |
| CW-705 | 기술 선례 조사·차용·변형 체계 | W0/W3 | 착수 전 현행 PR #62/#63와 원문 대조; 본체 사용자 시나리오에 통합될 때만 DONE |
| CW-706 | AI 전문 과제 A/B/C 정당 비교 | W0/W3 | 착수 전 현행 PR #62/#63와 원문 대조; 본체 사용자 시나리오에 통합될 때만 DONE |
| CW-707 | 필요할 때만 전문 모델 협업 | W0/W3 | 착수 전 현행 PR #62/#63와 원문 대조; 본체 사용자 시나리오에 통합될 때만 DONE |
| CW-800 | 미지원 생성 법칙 요구를 실제 코드로 | W2/W3 | 착수 전 현행 PR #62/#63와 원문 대조; 본체 사용자 시나리오에 통합될 때만 DONE |
| CW-801 | 개체 간 생성 관계 직접 수정 | W2/W3 | 착수 전 현행 PR #62/#63와 원문 대조; 본체 사용자 시나리오에 통합될 때만 DONE |
| CW-802 | 원리 수준의 자유 실험 | W2/W3 | 착수 전 현행 PR #62/#63와 원문 대조; 본체 사용자 시나리오에 통합될 때만 DONE |
| CW-803 | 결과에서 원리 재발명 | W2/W3 | 착수 전 현행 PR #62/#63와 원문 대조; 본체 사용자 시나리오에 통합될 때만 DONE |
| CW-804 | 매체 사이 값 복사 아닌 관계 이전 | W2/W3 | 착수 전 현행 PR #62/#63와 원문 대조; 본체 사용자 시나리오에 통합될 때만 DONE |
| CW-805 | 사용자 조작 행동에서 컨트롤 생성 | W2/W3 | 착수 전 현행 PR #62/#63와 원문 대조; 본체 사용자 시나리오에 통합될 때만 DONE |
| CW-806 | 단일 작품에서 여섯 능력 결합 시험 | W2/W3 | 착수 전 현행 PR #62/#63와 원문 대조; 본체 사용자 시나리오에 통합될 때만 DONE |
| CW-900 | 사용자 원본 22장 직접 관찰과 기록 대조 | W0부터 병행/W4 | 착수 전 현행 PR #62/#63와 원문 대조; 본체 사용자 시나리오에 통합될 때만 DONE |
| CW-901 | 결과·구조·Inspector 시각 기반 교체 | W0부터 병행/W4 | 착수 전 현행 PR #62/#63와 원문 대조; 본체 사용자 시나리오에 통합될 때만 DONE |
| CW-902 | 새 디자인의 한 화면 파일럿 | W0부터 병행/W4 | 착수 전 현행 PR #62/#63와 원문 대조; 본체 사용자 시나리오에 통합될 때만 DONE |
| CW-903 | 전체 공통 컴포넌트 정밀화 | W0부터 병행/W4 | 착수 전 현행 PR #62/#63와 원문 대조; 본체 사용자 시나리오에 통합될 때만 DONE |
| CW-904 | 보기별 독립 시점·확대 위치 | W0부터 병행/W4 | 착수 전 현행 PR #62/#63와 원문 대조; 본체 사용자 시나리오에 통합될 때만 DONE |
| CW-905 | 특수 컨트롤·모듈 관계 조작 UX 실험 | W0부터 병행/W4 | 착수 전 현행 PR #62/#63와 원문 대조; 본체 사용자 시나리오에 통합될 때만 DONE |
| CW-906 | 접근성·키보드·국제화·고DPI | W0부터 병행/W4 | 착수 전 현행 PR #62/#63와 원문 대조; 본체 사용자 시나리오에 통합될 때만 DONE |
| CW-1000 | 기존 도구와 같은 예술 과제 비교 프로토콜 | W6 | 착수 전 현행 PR #62/#63와 원문 대조; 본체 사용자 시나리오에 통합될 때만 DONE |
| CW-1001 | 세 분야 창작 수용 시나리오 | W6 | 착수 전 현행 PR #62/#63와 원문 대조; 본체 사용자 시나리오에 통합될 때만 DONE |
| CW-1002 | 지속 실행·복구·자원 스트레스 | W6 | 착수 전 현행 PR #62/#63와 원문 대조; 본체 사용자 시나리오에 통합될 때만 DONE |
| CW-1003 | 실제 릴리스 파일과 서드파티 고지 | W6 | 착수 전 현행 PR #62/#63와 원문 대조; 본체 사용자 시나리오에 통합될 때만 DONE |
| CW-1004 | 문서·매뉴얼·샘플 작품 제품 진실성 | W6 | 착수 전 현행 PR #62/#63와 원문 대조; 본체 사용자 시나리오에 통합될 때만 DONE |
| CW-1005 | 결과로 다음 마일스톤 다시 선택 | W6 | 착수 전 현행 PR #62/#63와 원문 대조; 본체 사용자 시나리오에 통합될 때만 DONE |
| CW-1100 | 구조 변형을 연주하는 공연 실험 | W6 후 선택 | 착수 전 현행 PR #62/#63와 원문 대조; 본체 사용자 시나리오에 통합될 때만 DONE |
| CW-1101 | 전시 무인 운영·센서·원격 복구 | W6 후 선택 | 착수 전 현행 PR #62/#63와 원문 대조; 본체 사용자 시나리오에 통합될 때만 DONE |
| CW-1102 | 동시 공동 편집과 퍼블리싱 | W6 후 선택 | 착수 전 현행 PR #62/#63와 원문 대조; 본체 사용자 시나리오에 통합될 때만 DONE |
| CW-1103 | 플러그인·전문 엔진 확장성 | W6 후 선택 | 착수 전 현행 PR #62/#63와 원문 대조; 본체 사용자 시나리오에 통합될 때만 DONE |
| CW-1104 | 제품이 만든 개인 기술의 장기 보존 | W6 후 선택 | 착수 전 현행 PR #62/#63와 원문 대조; 본체 사용자 시나리오에 통합될 때만 DONE |
| CW-1105 | 후속 연구 주제의 진입 기준 | W6 후 선택 | 착수 전 현행 PR #62/#63와 원문 대조; 본체 사용자 시나리오에 통합될 때만 DONE |

## 4. 사용자 인터뷰 22라운드의 요구 90개 (원문·담당 PD/CW)

표 헤더: ID | 라운드와 원문 | 사용자 요구 당시 문장 | 담당 PD | 담당 CW | 유효성 주의.

| ID | 라운드·원문 | 사용자 요청 | 담당 PD | CW | 상태 유의 |
|---|---|---|---|---|---|
| UIR-001 | 1라운드 · [L6](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md#L6) | 매체: 어떤 것이든 상관없음. 소리 단독부터 여러 매체 결합까지 모두 가능해야 함. | PD-01,PD-12,PD-14 | CW-300,CW-303,CW-306,CW-1001 | CURRENT_UNLESS_SUPERSEDED |
| UIR-002 | 1라운드 · [L7](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md#L7) | 시작 재료: 자연 데이터 파일, 실시간 입력, 직접 만든 생성기, AI에게 말로 요청. 모두. | PD-01,PD-12,PD-14 | CW-300,CW-303,CW-306,CW-1001 | CURRENT_UNLESS_SUPERSEDED |
| UIR-003 | 1라운드 · [L8](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md#L8) | 조작: 마우스·키보드, MIDI 컨트롤러, 터치·펜, 말·채팅. 모두. | PD-01,PD-12,PD-14 | CW-300,CW-303,CW-306,CW-1001 | CURRENT_UNLESS_SUPERSEDED |
| UIR-004 | 1라운드 · [L9](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md#L9) | 쓰는 상황: 작업실 작품 제작, 라이브 공연, 설치 작품. 모두. | PD-01,PD-12,PD-14 | CW-300,CW-303,CW-306,CW-1001 | CURRENT_UNLESS_SUPERSEDED |
| UIR-005 | 2라운드 · [L12](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md#L12) | 끌어다 놓기 기본: "움직이는 방식"이 옮겨감. 장면 그대로 붙이기 / 여러 방식 미리보기 / 연결만 하기도 설정 가능. 여러 방식 미리보기는 적극 사용(눈에 잘 띄게). | PD-05,PD-09,PD-15 | CW-602,CW-604,CW-1100 | CURRENT_UNLESS_SUPERSEDED |
| UIR-006 | 2라운드 · [L14](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md#L14) | "막 해 봐": 여러 개 펼치기 / 하나씩 주고받기 / 계속 변해 가기. 사용자가 고르거나 AI에게 방식 선택을 맡김. | PD-05,PD-09,PD-15 | CW-602,CW-604,CW-1100 | CURRENT_UNLESS_SUPERSEDED |
| UIR-007 | 2라운드 · [L15](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md#L15) | 공연 중 실행 불가: 이전 결과 계속 유지 + 조용히 알림. "그 부분만 멈추기", "깨진 대로 내 보기"를 선택지로 제안. | PD-05,PD-09,PD-15 | CW-602,CW-604,CW-1100 | CURRENT_UNLESS_SUPERSEDED |
| UIR-008 | 2라운드 · [L16](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md#L16) | AI 설명: "조용히(물으면 설명)"와 "한두 줄 요약" 중 선택. 요약에 [자세히] 버튼. | PD-05,PD-09,PD-15 | CW-602,CW-604,CW-1100 | CURRENT_UNLESS_SUPERSEDED |
| UIR-009 | 3라운드 · [L19](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md#L19) | "왜 이렇게 됐지?": 구조 화면에서 관련 부분 강조 + AI 설명이 동시에. AI 설명은 매뉴얼 탭 또는 AI 탭 안의 설명 영역에 표시. 원인 후보를 하나씩 꺼 보며 확인하는 것도 가능. | PD-04,PD-10,PD-11 | CW-503,CW-605,CW-606 | CURRENT_UNLESS_SUPERSEDED |
| UIR-010 | 3라운드 · [L20](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md#L20) | 조각·AI 도구 사용 범위: 이 작품 안, 내 보관함(다른 작품에서 재사용), 다른 사람과 공유. 모두. | PD-04,PD-10,PD-11 | CW-503,CW-605,CW-606 | CURRENT_UNLESS_SUPERSEDED |
| UIR-011 | 3라운드 · [L21](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md#L21) | AI가 만든 새 도구: 사용자가 "저장"할 때만 남음. | PD-04,PD-10,PD-11 | CW-503,CW-605,CW-606 | CURRENT_UNLESS_SUPERSEDED |
| UIR-012 | 3라운드 · [L22](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md#L22) | "여기서부터 다시" 비교: 나란히 / 번갈아 전환은 그때그때 선택. 겹쳐 섞어 보기는 따로 제안. | PD-04,PD-10,PD-11 | CW-503,CW-605,CW-606 | CURRENT_UNLESS_SUPERSEDED |
| UIR-013 | 4라운드 · [L25](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md#L25) | **전체 UI 원칙**: 버튼을 늘리기보다 우클릭 메뉴를 적극 사용. 우클릭과 단축키를 함께 자주 쓰는 방식. | PD-03,PD-11 | CW-500,CW-501,CW-903 | CURRENT_UNLESS_SUPERSEDED |
| UIR-014 | 4라운드 · [L26](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md#L26) | 잡기 방법: 화면 버튼, 키보드 단축키, 말로. (MIDI 패드·페달은 선택하지 않음) | PD-03,PD-11 | CW-500,CW-501,CW-903 | NEGATIVE_PREFERENCE: MIDI pad/pedal 기본값 선택 안 함 |
| UIR-015 | 4라운드 · [L27](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md#L27) | 잡는 길이: 사용자가 그때그때 조절 (기본값은 있음). | PD-03,PD-11 | CW-500,CW-501,CW-903 | CURRENT_UNLESS_SUPERSEDED |
| UIR-016 | 4라운드 · [L28](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md#L28) | 잡혔다는 표시: 작은 표시 / 화면 살짝 반응 / 내 귀에만 소리 — 상황에 따라 다르게 설정. | PD-03,PD-11 | CW-500,CW-501,CW-903 | CURRENT_UNLESS_SUPERSEDED |
| UIR-017 | 4라운드 · [L29](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md#L29) | 이름: AI가 내용을 보고 자동으로 이름을 만들고, 사용자가 수정 가능. | PD-03,PD-11 | CW-500,CW-501,CW-903 | CURRENT_UNLESS_SUPERSEDED |
| UIR-018 | 5라운드 · [L32](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md#L32) | 조각 보관: 프로그램 안에 **라이브러리 기능**을 만들어 저장. 마우스를 올리면 작은 창(미리보기)으로 표시. | PD-05,PD-10,PD-11 | CW-204,CW-604,CW-903 | CURRENT_UNLESS_SUPERSEDED |
| UIR-019 | 5라운드 · [L33](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md#L33) | 한 조각을 여러 곳에 꽂은 뒤 고치면: 기본은 꽂은 곳마다 따로. 원하면 묶어서 같이 바꿀 수 있음. | PD-05,PD-10,PD-11 | CW-204,CW-604,CW-903 | CURRENT_UNLESS_SUPERSEDED |
| UIR-020 | 5라운드 · [L34](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md#L34) | 세기 조절: 우클릭 슬라이더, 마우스 휠·끌기. | PD-05,PD-10,PD-11 | CW-204,CW-604,CW-903 | CURRENT_UNLESS_SUPERSEDED |
| UIR-021 | 5라운드 · [L35](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md#L35) | 없애기: Ctrl+Z, 우클릭 삭제, 잠깐 끄기(다시 켤 수 있음), 끌어내서 버리기. 모두. | PD-05,PD-10,PD-11 | CW-204,CW-604,CW-903 | CURRENT_UNLESS_SUPERSEDED |
| UIR-022 | 6라운드 · [L38](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md#L38) | 노드 표시: 기본은 이름만. 접힌 걸 펼치면 세부 값. | PD-11,PD-13 | CW-901,CW-903,CW-703 | CURRENT_UNLESS_SUPERSEDED |
| UIR-023 | 6라운드 · [L39](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md#L39) | **사용자 발언 (기존 결정과 충돌 가능 — 확인 중)**: 아주 세부적인 조정은 TouchDesigner/Max/Blender로 넘어가서 하도록 연결. 우리 프로그램 안에서는 너무 자세한 것까지 보여주지 않음. | PD-11,PD-13 | CW-901,CW-903,CW-703 | SUPERSEDED_OR_CONFLICT_RECHECK |
| UIR-024 | 6라운드 · [L40](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md#L40) | 코드 고치기: 노드 안에서 바로, AI에게 말로. | PD-11,PD-13 | CW-901,CW-903,CW-703 | CURRENT_UNLESS_SUPERSEDED |
| UIR-025 | 6라운드 · [L41](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md#L41) | 정리: 직접 배치, 자동 정리, 묶어서 접기, AI 정리 제안. 모두. | PD-11,PD-13 | CW-901,CW-903,CW-703 | CURRENT_UNLESS_SUPERSEDED |
| UIR-026 | 6라운드 · [L42](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md#L42) | 연결: 선 끌기, 우클릭으로 대상 고르기, 단축키+검색, 말로. 모두. | PD-11,PD-13 | CW-901,CW-903,CW-703 | CURRENT_UNLESS_SUPERSEDED |
| UIR-027 | 7라운드 · [L45](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md#L45) | 세부 조정 충돌에 대한 답: "외부 프로그램을 우리 프로그램 안에서 작동시켜. 아예 복제를 해서 우리 것으로 만들고 합치는 게 좋을 듯" → 해석 확인 중 (외부 프로그램에 넘기지 않고, 필요한 능력을 우리 프로그램 안에 직접 구현). | PD-02,PD-11 | CW-701,CW-702,CW-903 | CURRENT_UNLESS_SUPERSEDED |
| UIR-028 | 7라운드 · [L46](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md#L46) | AI 대화 자리: 구조 화면 AI 탭, 결과 화면 위 입력창, 우클릭 "AI에게 묻기", 보이스 투 텍스트. 모두. | PD-02,PD-11 | CW-701,CW-702,CW-903 | CURRENT_UNLESS_SUPERSEDED |
| UIR-029 | 7라운드 · [L47](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md#L47) | AI 적용 방식: 작은 변경은 바로 / 큰 변경(구조)은 승인, 급진 실험 중에는 바로, 상황별 설정 가능. (기존 "모든 AI 제안은 미리보기 후 승인" 규칙을 사용자가 이렇게 바꿈. 바로 적용된 것도 되돌리기와 기록은 항상 남김.) | PD-02,PD-11 | CW-701,CW-702,CW-903 | CURRENT_UNLESS_SUPERSEDED |
| UIR-030 | 7라운드 · [L48](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md#L48) | AI 말투: 설정에서 고름. | PD-02,PD-11 | CW-701,CW-702,CW-903 | CURRENT_UNLESS_SUPERSEDED |
| UIR-031 | 8라운드 · [L51](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md#L51) | 외부 프로그램: 사용자 의도는 리버스 엔지니어링으로 복제, "이 프로그램은 나만 쓸 것". → 대응 방침은 아래 "외부 프로그램 방침" 참고. | PD-09,PD-13,PD-14 | CW-600,CW-203,CW-1003 | SUPERSEDED_OR_CONFLICT_RECHECK |
| UIR-032 | 8라운드 · [L52](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md#L52) | 실험/작품: 공식적인 구분은 없음. 따로따로 여는 기능과 서로 전환하는 기능은 적용. | PD-09,PD-13,PD-14 | CW-600,CW-203,CW-1003 | CURRENT_UNLESS_SUPERSEDED |
| UIR-033 | 8라운드 · [L53](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md#L53) | 되돌리기: 프로그램을 껐다 켜면 되돌리기 기록은 초기화. 목록 보기는 가능. (분기와 잡은 것들은 작업물이라 되돌리기 기록과 별개로 남음) | PD-09,PD-13,PD-14 | CW-600,CW-203,CW-1003 | CURRENT_UNLESS_SUPERSEDED |
| UIR-034 | 8라운드 · [L54](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md#L54) | 저장: 자동 저장 + 이름 붙여 저장 + 직접 저장(Ctrl+S). 모두. | PD-09,PD-13,PD-14 | CW-600,CW-203,CW-1003 | CURRENT_UNLESS_SUPERSEDED |
| UIR-035 | 9라운드 · [L57](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md#L57) | 관객 화면과 내 화면: 공연마다 설정 (출력 화면 여러 개, 무엇을 보낼지 선택). | PD-12,PD-15 | CW-400,CW-406,CW-1100 | CURRENT_UNLESS_SUPERSEDED |
| UIR-036 | 9라운드 · [L58](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md#L58) | 비상 버튼: 무엇을 할지 설정에서 정함 (소리 끄기, 화면 검게, 안전 상태로, 장치 멈추기 중 조합). | PD-12,PD-15 | CW-400,CW-406,CW-1100 | CURRENT_UNLESS_SUPERSEDED |
| UIR-037 | 9라운드 · [L59](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md#L59) | MIDI 연결: 우클릭 후 노브 돌리기(learn), 말로. | PD-12,PD-15 | CW-400,CW-406,CW-1100 | CURRENT_UNLESS_SUPERSEDED |
| UIR-038 | 9라운드 · [L60](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md#L60) | 진행: 공연은 미리 준비한 장면 + 즉흥을 섞어서. 전시는 자동으로 진행. | PD-12,PD-15 | CW-400,CW-406,CW-1100 | CURRENT_UNLESS_SUPERSEDED |
| UIR-039 | 10라운드 · [L63](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md#L63) | 자동 진행 요소: 정한 순서 반복, 관객·센서 반응, 시간대별 스케줄, AI 계속 변주, 그 밖의 경우도. 모두 가능. | PD-15 | CW-1101 | CURRENT_UNLESS_SUPERSEDED |
| UIR-040 | 10라운드 · [L64](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md#L64) | 무인 중 문제: 자동 재시작, 안전 상태로, 폰 알림, 원격 조작. 작품마다 선택 가능. | PD-15 | CW-1101 | CURRENT_UNLESS_SUPERSEDED |
| UIR-041 | 10라운드 · [L65](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md#L65) | 오래 돌아가는 동안: 전부 기록을 남김. (며칠 단위 기록 → 용량 관리 필요, 구현 측에서 처리) | PD-15 | CW-1101 | CURRENT_UNLESS_SUPERSEDED |
| UIR-042 | 10라운드 · [L66](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md#L66) | 며칠간 변화: 작품마다 설정 (매일 같게 / 서서히 변함 / 누적 반영 중 선택). | PD-15 | CW-1101 | CURRENT_UNLESS_SUPERSEDED |
| UIR-043 | 11라운드 · [L69](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md#L69) | 라이브러리 정리: 폴더, 태그. | PD-05,PD-14 | CW-204,CW-205,CW-1003 | CURRENT_UNLESS_SUPERSEDED |
| UIR-044 | 11라운드 · [L70](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md#L70) | 찾기: 이름 검색, 말로 설명, 비슷한 것 찾기, 최근 순. 모두. | PD-05,PD-14 | CW-204,CW-205,CW-1003 | CURRENT_UNLESS_SUPERSEDED |
| UIR-045 | 11라운드 · [L71](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md#L71) | 배포: 프로그램도 나중에는 배포함. (앞의 "나만 쓸 것"을 바꿈 → Blender 코드 사용 여부에 영향, 확인 중) | PD-05,PD-14 | CW-204,CW-205,CW-1003 | CURRENT_UNLESS_SUPERSEDED |
| UIR-046 | 11라운드 · [L72](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md#L72) | 공유 방법: 파일로 내보내기. 녹음·녹화(사람이 찍힌 카메라·마이크 기록)는 기본으로 뺌. | PD-05,PD-14 | CW-204,CW-205,CW-1003 | CURRENT_UNLESS_SUPERSEDED |
| UIR-047 | 11라운드 · [L73](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md#L73) | **기록 남기기는 사용자가 설정할 수 있게** (무엇을, 얼마나 오래 남길지). | PD-05,PD-14 | CW-204,CW-205,CW-1003 | CURRENT_UNLESS_SUPERSEDED |
| UIR-048 | 12라운드 · [L76](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md#L76) | Blender 코드: 쓰지 않고 우리 코드로 다시 만듦 (배포 방식을 자유롭게 고를 수 있게). | PD-11,PD-14 | CW-906,CW-1003 | CURRENT_UNLESS_SUPERSEDED |
| UIR-049 | 12라운드 · [L77](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md#L77) | 화면 분위기: 어두운/밝은을 설정에서 고름. | PD-11,PD-14 | CW-906,CW-1003 | CURRENT_UNLESS_SUPERSEDED |
| UIR-050 | 12라운드 · [L78](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md#L78) | 언어: 한국어/영어 둘 다, 설정에서 전환. | PD-11,PD-14 | CW-906,CW-1003 | CURRENT_UNLESS_SUPERSEDED |
| UIR-051 | 12라운드 · [L79](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md#L79) | 운영체제: Windows, Mac, Linux 모두. | PD-11,PD-14 | CW-906,CW-1003 | CURRENT_UNLESS_SUPERSEDED |
| UIR-052 | 13라운드 · [L82](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md#L82) | AI 실행 위치: 내 컴퓨터 안 AI와 인터넷 AI 둘 다. 사용자가 선택. | PD-02,PD-12,PD-14 | CW-700,CW-1003,CW-303 | CURRENT_UNLESS_SUPERSEDED |
| UIR-053 | 13라운드 · [L83](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md#L83) | 내보내기: 소리 파일, 영상 파일, 3D 파일, 실시간 방송. 모두. | PD-02,PD-12,PD-14 | CW-700,CW-1003,CW-303 | CURRENT_UNLESS_SUPERSEDED |
| UIR-054 | 13라운드 · [L84](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md#L84) | 장비: 오디오 인터페이스·여러 스피커, 카메라·깊이 센서, 아두이노(구매 예정). (조명 DMX는 이번에 선택하지 않음) | PD-02,PD-12,PD-14 | CW-700,CW-1003,CW-303 | CURRENT_UNLESS_SUPERSEDED |
| UIR-055 | 13라운드 · [L85](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md#L85) | 시작 화면: 빈 화면. | PD-02,PD-12,PD-14 | CW-700,CW-1003,CW-303 | SUPERSEDED_OR_CONFLICT_RECHECK |
| UIR-056 | 14라운드 · [L88](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md#L88) | 결과 화면에서 직접 만지기: 예 (입자 흩뜨리기, 3D 물체 잡아 돌리기 등). | PD-01,PD-03 | CW-306,CW-500,CW-305 | CURRENT_UNLESS_SUPERSEDED |
| UIR-057 | 14라운드 · [L89](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md#L89) | 여러 매체: 처음부터 하나로 합쳐진 작품을 만듦. 매체별로 따로 나눠 보는 것이 기본이 아님. | PD-01,PD-03 | CW-306,CW-500,CW-305 | CURRENT_UNLESS_SUPERSEDED |
| UIR-058 | 14라운드 · [L90](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md#L90) | 소리 그림: 스코프나 DAW의 작은 미터 느낌으로 여러 미터를 보여 줌. 항상은 아니고 보고 싶을 때만. | PD-01,PD-03 | CW-306,CW-500,CW-305 | CURRENT_UNLESS_SUPERSEDED |
| UIR-059 | 14라운드 · [L91](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md#L91) | 무거울 때: 아무것도 포기하지 않음. 최적화를 최대한. 지금 당장 여러 프로그램을 같이 돌리기 버거우면, 작품 품질은 낮추지 않으면서 작업은 가볍게 할 수 있는 방법을 찾을 것. | PD-01,PD-03 | CW-306,CW-500,CW-305 | CURRENT_UNLESS_SUPERSEDED |
| UIR-060 | 15라운드 · [L94](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md#L94) | 가벼운 미리보기: 무엇을 고품질로, 무엇을 가볍게 볼지 그때그때 설정. 예: 영상 고칠 땐 영상이 고품질, 음악 고칠 땐 음악이 고품질. (공연·전시·내보내기는 원래 품질) | PD-11,PD-12 | CW-901,CW-408 | CURRENT_UNLESS_SUPERSEDED |
| UIR-061 | 15라운드 · [L95](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md#L95) | 매뉴얼 탭: 지금 작품 설명, 선택한 노드 설명, 기능 사용법, "왜 이렇게 됐지" 설명. 모두. | PD-11,PD-12 | CW-901,CW-408 | CURRENT_UNLESS_SUPERSEDED |
| UIR-062 | 15라운드 · [L96](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md#L96) | 확인창: 정말 큰 일에만 (작품 전체 삭제, 라이브러리 삭제 등). | PD-11,PD-12 | CW-901,CW-408 | CURRENT_UNLESS_SUPERSEDED |
| UIR-063 | 15라운드 · [L97](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md#L97) | 단축키: 익숙한 프로그램(Ableton·Blender 등)과 비슷한 것을 기본으로, 사용자가 바꿀 수 있게. | PD-11,PD-12 | CW-901,CW-408 | CURRENT_UNLESS_SUPERSEDED |
| UIR-064 | 15라운드 · [L98](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md#L98) | **시작 화면 변경**: 처음 켜면 AI 추천이나 랜덤 생성이 나오게 (13라운드 "빈 화면"을 바꿈). | PD-11,PD-12 | CW-901,CW-408 | LATEST_WITH_2026-11-03_START_CARD_RECHECK |
| UIR-065 | 16라운드 · [L101](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md#L101) | 시작 시 AI 추천 기준: 내 취향과 전혀 상관없는 것, 지금 환경(날씨, 연결된 센서·마이크 등), 내 라이브러리 조각 조합. (내 지난 작업의 연장은 선택하지 않음) | PD-02,PD-09 | CW-701,CW-802 | CURRENT_UNLESS_SUPERSEDED |
| UIR-066 | 16라운드 · [L102](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md#L102) | 랜덤 생성: 구조부터 랜덤 (노드와 연결 자체가 매번 다름). | PD-02,PD-09 | CW-701,CW-802 | CURRENT_UNLESS_SUPERSEDED |
| UIR-067 | 16라운드 · [L103](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md#L103) | 마음에 안 들면: 다시 굴리기, 좋은 부분은 남기고 일부만 다시. | PD-02,PD-09 | CW-701,CW-802 | CURRENT_UNLESS_SUPERSEDED |
| UIR-068 | 16라운드 · [L104](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md#L104) | 결과 화면에서 직접 만진 것: 내 손동작 자체를 재료로 잡아서 다른 곳에 꽂을 수 있게. | PD-02,PD-09 | CW-701,CW-802 | CURRENT_UNLESS_SUPERSEDED |
| UIR-069 | 17라운드 · [L107](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md#L107) | 장면 만들기: 지금 상태를 장면으로 저장, 잡은 것을 장면으로, 분기를 장면으로, AI에게 말로. 모두. | PD-09,PD-12 | CW-400,CW-600 | CURRENT_UNLESS_SUPERSEDED |
| UIR-070 | 17라운드 · [L108](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md#L108) | 장면 전환: 즉시, 서서히, 박자·마디에 맞춰, 노브로 섞기. 모두. | PD-09,PD-12 | CW-400,CW-600 | CURRENT_UNLESS_SUPERSEDED |
| UIR-071 | 17라운드 · [L109](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md#L109) | 박자·템포: 그때그때 선택 (작품마다 켜고 끔). | PD-09,PD-12 | CW-400,CW-600 | CURRENT_UNLESS_SUPERSEDED |
| UIR-072 | 17라운드 · [L110](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md#L110) | 박자 맞추기: Ableton과 맞춤(Ableton Link 등), MIDI 클록. | PD-09,PD-12 | CW-400,CW-600 | CURRENT_UNLESS_SUPERSEDED |
| UIR-073 | 18라운드 · [L113](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md#L113) | 3D 둘러보기: 설정에서 고름 (Blender식, 게임식, 터치 등). | PD-11,PD-12,PD-15 | CW-906,CW-406,CW-1102 | CURRENT_UNLESS_SUPERSEDED |
| UIR-074 | 18라운드 · [L114](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md#L114) | 장비 꽂기: 기본은 자동 인식 + 입력 목록에 표시. 아주 부수적으로 AI 연결 제안도 가능. | PD-11,PD-12,PD-15 | CW-906,CW-406,CW-1102 | CURRENT_UNLESS_SUPERSEDED |
| UIR-075 | 18라운드 · [L115](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md#L115) | 동시 협업: 나중에. | PD-11,PD-12,PD-15 | CW-906,CW-406,CW-1102 | CURRENT_UNLESS_SUPERSEDED |
| UIR-076 | 18라운드 · [L116](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md#L116) | AI 사용료: 비싼 요청은 물어봄. 남은 사용량 표시 기능이 있으면 좋음. | PD-11,PD-12,PD-15 | CW-906,CW-406,CW-1102 | CURRENT_UNLESS_SUPERSEDED |
| UIR-077 | 19라운드 · [L119](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md#L119) | 옮긴 움직임: 노브 하나로 "똑같이 따라함 ↔ 같은 성격으로 매번 새롭게" 사이를 조절. | PD-04,PD-05,PD-10 | CW-504,CW-604,CW-605 | CURRENT_UNLESS_SUPERSEDED |
| UIR-078 | 19라운드 · [L120](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md#L120) | 관계 잡기: 둘을 골라 우클릭, 말로, AI가 찾아서 보여줌(요청 시), 잡은 것 안에서 선으로 잇기. 모두. | PD-04,PD-05,PD-10 | CW-504,CW-604,CW-605 | CURRENT_UNLESS_SUPERSEDED |
| UIR-079 | 19라운드 · [L121](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md#L121) | AI에게 새 도구 요청: 말·글, 예시 보여주기(파일·잡은 것), 손동작 시연, 그림. 모두. | PD-04,PD-05,PD-10 | CW-504,CW-604,CW-605 | CURRENT_UNLESS_SUPERSEDED |
| UIR-080 | 19라운드 · [L122](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md#L122) | 두 작품 합치기: 라이브러리에서 끌어오기, 나란히 열고 끌어다 놓기, 통째로 합치기, AI에게 말로. 모두. | PD-04,PD-05,PD-10 | CW-504,CW-604,CW-605 | CURRENT_UNLESS_SUPERSEDED |
| UIR-081 | 20라운드 · [L125](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md#L125) | "막 해 봐"로 펼친 결과 중 고르지 않은 것: 프로그램을 끌 때까지만 남았다 사라짐. 사용자가 별표 표시한 것만 계속 남음. (사용자가 정한 규칙이라 "분기 자동 삭제 금지"와 충돌하지 않음: AI가 취향으로 지우는 게 아님) | PD-09,PD-15 | CW-600,CW-1101 | CURRENT_UNLESS_SUPERSEDED |
| UIR-082 | 20라운드 · [L126](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md#L126) | 원격 확인·조작: 폰 앱, 폰·노트북 웹 브라우저, 다른 컴퓨터의 이 프로그램. 모두. | PD-09,PD-15 | CW-600,CW-1101 | CURRENT_UNLESS_SUPERSEDED |
| UIR-083 | 20라운드 · [L127](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md#L127) | (질문 이해 안 됨 → 쉬운 말로 다시 질문: 잡은 것과 조각의 보관 위치, 분기 보기) | PD-09,PD-15 | CW-600,CW-1101 | CURRENT_UNLESS_SUPERSEDED |
| UIR-084 | 21라운드 · [L130](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md#L130) | **잡은 덩어리와 조각의 경계 없음**: 작은 덩어리가 조각이고 큰 조각이 덩어리. 같은 라이브러리에 저장. (사용자 이해가 맞음. 화면에서는 하나의 연속된 개념으로 보여 주고, 내부의 정직성 표시(무엇이 기록이고 무엇이 구조인지)는 유지) | PD-05,PD-09 | CW-204,CW-604,CW-600 | CURRENT_UNLESS_SUPERSEDED |
| UIR-085 | 21라운드 · [L131](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md#L131) | 버전들 보기: 나뭇가지 그림, 목록, 평소엔 숨기고 우클릭으로 꺼냄. | PD-05,PD-09 | CW-204,CW-604,CW-600 | CURRENT_UNLESS_SUPERSEDED |
| UIR-086 | 21라운드 · [L132](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md#L132) | AI가 여러 결과를 펼쳤을 때 소리: 클릭한 것만 소리가 남. | PD-05,PD-09 | CW-204,CW-604,CW-600 | CURRENT_UNLESS_SUPERSEDED |
| UIR-087 | 22라운드 · [L135](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md#L135) | 패널 배치: 자유롭게 옮기기, 배치 저장("작업용", "공연용" 등), 모니터 여러 대. | PD-11,PD-14 | CW-903,CW-906,CW-203 | CURRENT_UNLESS_SUPERSEDED |
| UIR-088 | 22라운드 · [L136](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md#L136) | 저장 위치: 작품마다 사용자가 고름 (내 컴퓨터 / 클라우드 백업). | PD-11,PD-14 | CW-903,CW-906,CW-203 | CURRENT_UNLESS_SUPERSEDED |
| UIR-089 | 22라운드 · [L137](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md#L137) | 갑자기 꺼짐: 다시 켜면 복구하고, 왜 꺼졌는지도 알려 줌. | PD-11,PD-14 | CW-903,CW-906,CW-203 | CURRENT_UNLESS_SUPERSEDED |
| UIR-090 | 22라운드 · [L138](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md#L138) | 진행 방식: 이미 만들고 있는 프로젝트가 있고, 그걸 발전시키는 것이 지금 하는 일. Claude는 저장소를 못 읽어서 현재 상태를 모름 → 프로젝트 파일 확보 필요. | PD-11,PD-14 | CW-903,CW-906,CW-203 | CURRENT_UNLESS_SUPERSEDED |

## 5. 상세 누락·약기술·충돌 44건 (이전 감사 기준)

| GAP ID | 내용 | 원문 | PD | CW | 당시 결정 상태 | 유의사항 |
|---|---|---|---|---|---|---|
| GAP-001 | AI 호출 위치 최종 정정 | [I 원문](https://github.com/ronarkim-max/creative-workstation/issues/33#issuecomment-6557927113) | PD-02,PD-11 | CW-701,702,903 | APPROVED | 큰 영역/개별 parameter 버튼이 아닌 의미 있는 기능 묶음의 기본 AI 진입점, context/쓰기 범위 실증 |
| GAP-002 | TD 수동 변경 Undo | [D 원문](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/DECISIONS_CURRENT.md) | PD-13 | CW-103,206 | DEFERRED_USER_GOAL | TD 사람이 바꾼 값까지 앱 Undo로 돌리려는 장기 요구. 현재 원본을 덮지 않는 동작 유지, 시점/충돌 계약 결정 후 구현 |
| GAP-003 | ROUTE-UNDO-VALUE-Q | [O 원문](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/OPEN_ISSUES.md) | PD-13 | CW-104,206 | OPEN | 외부 Blender 값 rollback 범위, 그래프 Undo와 물리값 Undo 경계를 원본 안전과 대조 |
| GAP-004 | TIMELINE-EDIT-Q | [O 원문](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/OPEN_ISSUES.md) | PD-09,PD-12 | CW-400,502,600 | OPEN | 기록 수정과 그 시점에서 분기 구별, Result 상시 timeline은 사용자가 거절 |
| GAP-005 | BLENDER-PIC-INTERACT | [O 원문](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/OPEN_ISSUES.md) | PD-03,PD-13 | CW-104,500,503 | OPEN | Blender 실제 영상 픽셀/객체 선택→실제 modifier/source로 연결, 단일 픽셀=노드 가정 금지 |
| GAP-006 | BLENDER-TD-ONE-WORK·COMBINE-01 | [D 원문](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/DECISIONS_CURRENT.md) | PD-01,PD-13 | CW-105,306,308 | USER_STATED | TD와 Blender가 실제 결합해 한 결과 생성, 그림 두 장 overlay만으로 완료 금지 |
| GAP-007 | CODE-NODE-Q | [O 원문](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/OPEN_ISSUES.md) | PD-02,PD-07 | CW-703,704,800 | OPEN_HIGH_RISK | 실제 신규 계산법 실행, compile/격리/권한/리소스 경계, 외부 파일·네트워크 접근 자동 승인 금지 |
| GAP-008 | SHADOW-LATE ASSUMPTION | [O 원문](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/OPEN_ISSUES.md) | PD-12 | CW-400,402 | ASSUMPTION_CONFLICT | 늦은 적용 cancel vs 다음 경계 연기 정책 충돌, time 의도 유지와 분명한 선택 |
| GAP-009 | AUDIO-MIX-Q | [D 원문](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/DECISIONS_CURRENT.md) | PD-01,PD-12 | CW-304,306,307 | APPROVED | 여러 오디오 source 합산(audio-sum), 실제 PCM/headroom과 graph·Undo 연결 |
| GAP-010 | RANDOM-BROKEN-Q | [D 원문](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/DECISIONS_CURRENT.md) | PD-09,PD-12 | CW-301,307,802 | APPROVED | 실행 불가능한 무지연 loop 후보도 일부 보존, 표시/부분 계산중단/Delay 제안, AI가 몰래 정상화 금지 |
| GAP-011 | TD-EXPR-Q | [D 원문](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/DECISIONS_CURRENT.md) | PD-13 | CW-103,207,505 | APPROVED | 안전 목록 밖 expression 실행 금지, 값으로 넣고 알림, 조각 원문 식 보존 |
| GAP-012 | EXT-ADOPT-Q/TD-WRITE | [D 원문](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/DECISIONS_CURRENT.md) | PD-13 | CW-103,104,206 | APPROVED_SAFETY | 외부 원본에 채택 가능한 범위 고정 값만, OP/객체 임의 추가 삭제 금지, Undo/ACK |
| GAP-013 | AUTO-PIC | [D 원문](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/DECISIONS_CURRENT.md) | PD-01,PD-13 | CW-101,102,105 | APPROVED | 실행 시 TD/Blender 영상 수신 자동 시작과 loopback 안전 |
| GAP-014 | E4-RESULT-Q 몰입 2초 | [D 원문](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/DECISIONS_CURRENT.md) | PD-11 | CW-901,902,903 | APPROVED | idle chrome fade·우측 rail 유지·선택/입력/오류 예외·reduced motion |
| GAP-015 | E4-LAYOUT-Q 패널 14퍼센트 | [D 원문](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/DECISIONS_CURRENT.md) | PD-11 | CW-901,903,904 | APPROVED | 노드 도구·원본/실험 한 줄·하단 기본 14%·매뉴얼 접힘·사용자 layout 우선 |
| GAP-016 | AI 첫 추천 비취향성 | [U 원문](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md) | PD-02,PD-09 | CW-701,802,806 | USER_INTERVIEW | 취향 무관/현재 환경/Library 조각 조합, 이전 취향 연장 강제 금지 |
| GAP-017 | 시작 화면 수정 순서 | [Q 원문](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/DECISION_REQUESTS.md) | PD-00,PD-11 | CW-007,902 | CONFLICT_HISTORY | 빈 시작→AI 추천/랜덤→무작동 무엇으로 시작 카드; 강제 auto-play 없이 최신 정정 검증 |
| GAP-018 | 후보 중 선택 소리만 | [U 원문](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md) | PD-09,PD-11 | CW-602,802,903 | USER_INTERVIEW | 여러 분기/AI 후보 오디오가 모두 울리지 않고 선택한 것만 들림 |
| GAP-019 | 미선택 실험 세션 수명 | [U 원문](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md) | PD-09 | CW-600,602,603 | USER_INTERVIEW | 사용자가 별표/저장한 것 영속, 미선택 후보는 종료 후 정리, AI 임의 삭제 금지 |
| GAP-020 | Undo 세션 vs Branch 영속 | [U 원문](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md) | PD-09,PD-14 | CW-203,600,107 | USER_INTERVIEW | 앱 종료 후 Undo stack 초기화, Branch·Fragment·프로젝트 저장은 지속 |
| GAP-021 | AI 말투·로컬/클라우드·고가 요청 | [U 원문](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md) | PD-02,PD-11,PD-14 | CW-700,701,702,906 | USER_INTERVIEW | 사용자 설정 선택, 유료 요청 사전 확인, 가능하면 사용량 표시 |
| GAP-022 | AI 다중 입력 | [U 원문](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md) | PD-02,PD-07,PD-10 | CW-701,702,703,605 | USER_INTERVIEW | 글/말/파일/그림/포착 조각/손동작을 실제 창작 알고리즘 입력과 provenance로 |
| GAP-023 | 장면·Ableton Link·MIDI clock | [U 원문](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md) | PD-09,PD-12 | CW-400,402,600 | USER_INTERVIEW | 장면 즉시/서서히/박자 마디/노브 전환, 비박자 작품도 가능 |
| GAP-024 | 매체별 preview 품질 | [U 원문](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md) | PD-01,PD-12 | CW-305,405,408 | USER_INTERVIEW | 작업 중 도메인별 우선 품질/가벼운 preview, 공연·export 원품질 분리 |
| GAP-025 | 센서 자동인식·MIDI Learn | [U 원문](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md) | PD-12 | CW-303,406,407 | USER_INTERVIEW | MIDI 우클릭 학습, 카메라/깊이/Arduino 목록, 실센서·가짜 fixture 구별 |
| GAP-026 | 공연·전시·원격 조작 | [U 원문](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md) | PD-14,PD-15 | CW-1100,1101,1002 | USER_INTERVIEW_FUTURE | 관객 화면/비상 장면/무인 자동복구/폰 웹 원격/시간·센서 반응, 후순위로 보존 |
| GAP-027 | Blender 스크립트 GPL 경계 | [D 원문](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/DECISIONS_CURRENT.md) | PD-13,PD-14 | CW-207,1003 | APPROVED | blender_bridge.py만 GPL-3.0-or-later 별도, 본체 code/license/배포 권리 검증 |
| GAP-028 | 특이 노브 실제 사용 시점 | [G 원문](https://github.com/ronarkim-max/creative-workstation/blob/docs/decision-timing-evidence-20261106/docs/working/DECISION_TIMING_SOURCE_RECORD_20261106.md) | PD-10,PD-11 | CW-805,905 | DEFERRED_DETAIL | 종류 탐색 승인, 적용 대상/형태는 G2~G5 실사용 때 비교·선택 |
| GAP-029 | FULL_DESIGN·SUMMARY·DECISION 원문 유형 | [S 원문](https://github.com/ronarkim-max/creative-workstation/blob/docs/domino-009-temporal-branch-weaving-20261106/docs/working/DOCUMENT_STORAGE_TYPES_20261106.md) | PD-14 | CW-001,008,009 | DOCUMENT_POLICY | 각 원문 그대로 보존, 축약본/기각 기록/승인 구분, 변경시 summary/index 동기 |
| GAP-030 | 센서 값 기본 보간과 Raw 보존 | [C 원문](https://github.com/ronarkim-max/creative-workstation/issues/40) | PD-12 | CW-303,307,406,407 | USER_DECISION | 보통 컨트롤은 보간, DSP 하위 raw step/ZOH 가능하되 일반 노브에 별도 복잡한 설정 강요하지 않음 |
| GAP-031 | 기각한 ontology 재도입 방지 | [A 원문](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/03_%EC%9D%98%EC%82%AC%EA%B2%B0%EC%A0%95%EA%B8%B0%EB%A1%9D_%EC%97%B0%EB%8C%80%EA%B8%B0_%EC%B1%84%ED%83%9D%EB%B3%B4%EB%A5%98%ED%8F%90%EA%B8%B0.md) | PD-00,PD-07 | CW-003,800,801 | REJECTED_GUARD | 현상/세계 또는 관계 한 개만 강제 기본 단위로 삼는 옛 기각안 부활 금지 |
| GAP-032 | 전문 프로그램 UX 선례 | [V 원문](https://github.com/ronarkim-max/creative-workstation/blob/codex/ui-detail-references-2026-11-03/docs/references/ui-detail/2026-11-03/VISUAL_REDESIGN_MASTER_RECORD_20261104.md) | PD-11,PD-14 | CW-705,900,901,905 | APPROVED_RESEARCH | FabFilter/PhasePlant/Max/Houdini/TD/Bitwig/Linear/Raycast/Cursor의 실제 인터랙션 조사 |
| GAP-033 | 개발 검사 속도와 품질 | [P 원문](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/DEV_PROCESS.md) | PD-14 | CW-004,005,009,1005 | WORKFLOW | 조건대기/부분검사/문서 자동화 하되 실제 작품·철학·원문 검증 축소 금지 |
| GAP-034 | 프로젝트별 저장·파일 export | [U 원문](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md) | PD-14 | CW-205,1003,1004 | USER_INTERVIEW | local/cloud 선택, 오디오·영상·3D·방송 출력, 민감 녹화 기본 제외 |
| GAP-035 | AI 자동수정 승인과 write 범위 | [C 원문](https://github.com/ronarkim-max/creative-workstation/issues/40) | PD-02,PD-07 | CW-701,702,704 | APPROVED | 저위험 즉시·큰 구조 검토·급진 실험 즉시, read 넓게 write 좁게, 원본 보호 |
| GAP-036 | 도미노 원문 흡수·폐기·후순위 | [B 원문](https://github.com/ronarkim-max/creative-workstation/blob/docs/domino-009-temporal-branch-weaving-20261106/docs/working/DOMINO_CORE_PRUNING_DECISION_20261106.md) | PD-07,PD-15 | CW-800,801,802,803,804,805,806,1105 | PROVISIONAL_PRUNING | DOMINO-001~010 핵심3에 흡수, 구조 연주 후순위; 10개 모드/엔진으로 강제 확장 금지 |
| GAP-037 | Windows CI vs 실제 장치 검증 | [Q 원문](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/DECISION_REQUESTS.md) | PD-14 | CW-004,101,207,706 | APPROVAL_EVIDENCE | 비용/설치/CI 실행 트리거·사용자 실앱과 CI 분리, 승인 범위 확인 |
| GAP-038 | 손동작 자체를 창작 재료로 | [U 원문](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md) | PD-03,PD-04,PD-10 | CW-401,502,605,805 | USER_INTERVIEW | gesture를 반복 가능한 구조/새 control law로 추출·다른 대상에 이식 |
| GAP-039 | 아직 결정할 수 없는 항목 유예 | [G 원문](https://github.com/ronarkim-max/creative-workstation/blob/docs/decision-timing-evidence-20261106/docs/working/DECISION_TIMING_SOURCE_RECORD_20261106.md) | PD-11,PD-12 | CW-905,402,403,506 | APPROVED_WORKFLOW | 실제 작동·측정 시점의 사용자 의미 결정만 질문, 초기 기술 선택은 개발자가 진행 |
| GAP-040 | 전문 AI의 실제 관찰·수정 루프 | [X 원문](https://github.com/ronarkim-max/creative-workstation/blob/docs/ai-pro-01-complete-record-20261104/docs/working/AI_PRO_01_DISCUSSION_HISTORY_20261104.md) | PD-02,PD-07,PD-13 | CW-700,701,702,703,704,705,706,707 | INCOMPLETE_CORE | model이 Result/PCM/frame/오류 관찰 후 코드를 고쳐 재실행, 가짜 모델 응답으로 완료 판정 금지 |
| GAP-041 | 사용자 요청 EDGE-VCV 연결선 재패치 조작 | [브랜치 원문](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/BORROWING_LEDGER.md) | PD-08,PD-11 | CW-200,307,801,903,905 | USER_REQUESTED / CODE_MIXED | §4b: 이미 꽂힌 선의 끝을 잡아 다른 포트로 옮기거나 빈 곳에 놓으면 떼기, 한 번의 Undo, 단일/복수 입력 정책 유지. 현재 구현 확인. Ctrl-드래그 복제·hover 강조·선 색은 후보이며 별도 승인 아님. |
| GAP-042 | 사용자 E1 디자인·밀도·매체 색·실제 미니 피드백 | [브랜치 원문](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/DESIGN_SYSTEM_V1.md) | PD-01,PD-11 | CW-305,900,901,902,903,905,906 | USER_STATED E1 / E2·E3 AI_PROPOSED | §E1: 어두운 스튜디오 장비+미니멀, 심화 구조는 실험실/해커, Result 작품 중심/Structure 구조 접근, 매체별 의미 색, 조작기 속 실제 미니 시각 피드백. E2/E3 hex/서체/토큰은 Claude 초안이지 최종 사용자 승인 아님. Compact node 기본과 Structure 깊이의 충돌 실제 UX에서 검증. |
| GAP-043 | 창작 자유를 제한하지 않는 임시 저장·엔진 상한 | [브랜치 원문](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/LIMITS.md) | PD-07,PD-12,PD-14 | CW-208,309,408,800,1002 | USER_PRINCIPLE / IMPLEMENTATION_ASSUMPTIONS | §원칙: 프로젝트/라이브러리 크기·목소리·장치·지연 상한은 현재 안전/성능 임시값. 조용한 자르기/데이터 소실 없이 제한과 이유 표시, 규모 있는 예술 작품 단계에서 구현 확장. 영구 미학적 제한 금지. |
| GAP-044 | 배포용 서드파티 저작권 고지·이미지와 코드 권리 | [브랜치 원문](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/BORROWING_LEDGER.md) | PD-13,PD-14 | CW-207,1003,1004 | RELEASE_REQUIREMENT / STATUS_RECHECK | §1·3·4: THIRD_PARTY_NOTICES.txt 실제 사용자 패키지 포함 확인, Electron·Chromium·Blender bridge GPL 고지와 소스/분리, 이미지/폰트 재배포권 확인. 이전 '미포함' 기록은 최신 코드 대조 후 실제 수정. |

## 6. 의사결정 로그 DL-001~073 (승인·보류·기각 포함)

옛 결정은 최신 결정보다 우선하지 않는다. 당시 상태를 보존한 뒤 현재 승인·정정과 비교한다.

| 결정·원문 | 당시 제목·등급 | PD | CW | 주의 |
|---|---|---|---|---|
| [DL-001](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/03_%EC%9D%98%EC%82%AC%EA%B2%B0%EC%A0%95%EA%B8%B0%EB%A1%9D_%EC%97%B0%EB%8C%80%EA%B8%B0_%EC%B1%84%ED%83%9D%EB%B3%B4%EB%A5%98%ED%8F%90%EA%B8%B0.md#L23) | DL-001 / Max 중복에 대한 문제 제기 — APPROVED-PRINCIPLE | PD-14 | CW-1000,CW-007 | 중복 도구 아닌 실제 창작상 독보성 |
| [DL-002](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/03_%EC%9D%98%EC%82%AC%EA%B2%B0%EC%A0%95%EA%B8%B0%EB%A1%9D_%EC%97%B0%EB%8C%80%EA%B8%B0_%EC%B1%84%ED%83%9D%EB%B3%B4%EB%A5%98%ED%8F%90%EA%B8%B0.md#L30) | DL-002 / 매체의 경계 없는 예술 — APPROVED-PRINCIPLE | PD-01,PD-08 | CW-306,CW-307,CW-804 | 매체 동등성과 결합 창작 |
| [DL-003](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/03_%EC%9D%98%EC%82%AC%EA%B2%B0%EC%A0%95%EA%B8%B0%EB%A1%9D_%EC%97%B0%EB%8C%80%EA%B8%B0_%EC%B1%84%ED%83%9D%EB%B3%B4%EB%A5%98%ED%8F%90%EA%B8%B0.md#L37) | DL-003 / 독보적 제품 가치 요구 — APPROVED-PRINCIPLE | PD-14 | CW-007,CW-1000 | 새 창작 방식으로 제품 가치 증명 |
| [DL-004](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/03_%EC%9D%98%EC%82%AC%EA%B2%B0%EC%A0%95%EA%B8%B0%EB%A1%9D_%EC%97%B0%EB%8C%80%EA%B8%B0_%EC%B1%84%ED%83%9D%EB%B3%B4%EB%A5%98%ED%8F%90%EA%B8%B0.md#L44) | DL-004 / '현상/세계'가 기본 창작 단위라는 제안 — REJECTED | PD-00,PD-07 | CW-800,CW-801 | REJECTED: 현상/세계를 강제 최상위 ontology로 도입하지 않음 |
| [DL-005](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/03_%EC%9D%98%EC%82%AC%EA%B2%B0%EC%A0%95%EA%B8%B0%EB%A1%9D_%EC%97%B0%EB%8C%80%EA%B8%B0_%EC%B1%84%ED%83%9D%EB%B3%B4%EB%A5%98%ED%8F%90%EA%B8%B0.md#L51) | DL-005 / '관계'를 최상위 창작 단위로 둔 제안 — REJECTED / OPEN | PD-00,PD-08 | CW-800,CW-801 | REJECTED/OPEN: 관계만을 강제 기본 단위로 만들지 않음 |
| [DL-006](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/03_%EC%9D%98%EC%82%AC%EA%B2%B0%EC%A0%95%EA%B8%B0%EB%A1%9D_%EC%97%B0%EB%8C%80%EA%B8%B0_%EC%B1%84%ED%83%9D%EB%B3%B4%EB%A5%98%ED%8F%90%EA%B8%B0.md#L58) | DL-006 / 언어·번역 손실 가설 — CORRECTED / REJECTED as product identity | PD-02 | CW-701,CW-800 | REJECTED as product identity: 언어 번역 손실에 제품 전체 정체성 고정 금지 |
| [DL-007](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/03_%EC%9D%98%EC%82%AC%EA%B2%B0%EC%A0%95%EA%B8%B0%EB%A1%9D_%EC%97%B0%EB%8C%80%EA%B8%B0_%EC%B1%84%ED%83%9D%EB%B3%B4%EB%A5%98%ED%8F%90%EA%B8%B0.md#L65) | DL-007 / 열린 질문·독립적 반론 방식 — APPROVED-PRINCIPLE | PD-14 | CW-003,CW-1005 | 반론·대안·사용자 결정 투명성 |
| [DL-008](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/03_%EC%9D%98%EC%82%AC%EA%B2%B0%EC%A0%95%EA%B8%B0%EB%A1%9D_%EC%97%B0%EB%8C%80%EA%B8%B0_%EC%B1%84%ED%83%9D%EB%B3%B4%EB%A5%98%ED%8F%90%EA%B8%B0.md#L71) | DL-008 / 인간 직접 편집의 보장 — APPROVED-PRINCIPLE | PD-03,PD-04 | CW-201,CW-506,CW-703 | 사람이 source/code/graph 끝까지 편집 |
| [DL-009](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/03_%EC%9D%98%EC%82%AC%EA%B2%B0%EC%A0%95%EA%B8%B0%EB%A1%9D_%EC%97%B0%EB%8C%80%EA%B8%B0_%EC%B1%84%ED%83%9D%EB%B3%B4%EB%A5%98%ED%8F%90%EA%B8%B0.md#L77) | DL-009 / AI의 비대칭적 기술 권한 — APPROVED-PRINCIPLE | PD-02,PD-07 | CW-701,CW-703 | AI 기술자·새 능력 제작 |
| [DL-010](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/03_%EC%9D%98%EC%82%AC%EA%B2%B0%EC%A0%95%EA%B8%B0%EB%A1%9D_%EC%97%B0%EB%8C%80%EA%B8%B0_%EC%B1%84%ED%83%9D%EB%B3%B4%EB%A5%98%ED%8F%90%EA%B8%B0.md#L84) | DL-010 / AI 협업 루프 — APPROVED-PRINCIPLE | PD-02,PD-06 | CW-701,CW-704,CW-806 | AI가 작품 만들고 검증·반복 |
| [DL-011](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/03_%EC%9D%98%EC%82%AC%EA%B2%B0%EC%A0%95%EA%B8%B0%EB%A1%9D_%EC%97%B0%EB%8C%80%EA%B8%B0_%EC%B1%84%ED%83%9D%EB%B3%B4%EB%A5%98%ED%8F%90%EA%B8%B0.md#L90) | DL-011 / 기능이 무제한일 때 프로그램이 필요한가 — OPEN (상위 논점) | PD-14 | CW-007,CW-1000 | OPEN: 왜 이 독립 제품이어야 하는지 창작 사례로 검증 |
| [DL-012](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/03_%EC%9D%98%EC%82%AC%EA%B2%B0%EC%A0%95%EA%B8%B0%EB%A1%9D_%EC%97%B0%EB%8C%80%EA%B8%B0_%EC%B1%84%ED%83%9D%EB%B3%B4%EB%A5%98%ED%8F%90%EA%B8%B0.md#L97) | DL-012 / 50시간 구현, 초기 의도 휘발과 숙련 분산 — APPROVED-PRINCIPLE | PD-00 | CW-007,CW-1004 | 긴 전문 도구 작업/아이디어 휘발 병목 감소 |
| [DL-013](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/03_%EC%9D%98%EC%82%AC%EA%B2%B0%EC%A0%95%EA%B8%B0%EB%A1%9D_%EC%97%B0%EB%8C%80%EA%B8%B0_%EC%B1%84%ED%83%9D%EB%B3%B4%EB%A5%98%ED%8F%90%EA%B8%B0.md#L104) | DL-013 / 아이디어는 불완전하고 비언어적일 수 있다 — APPROVED-PRINCIPLE | PD-02 | CW-501,CW-701 | 불완전·비언어적인 아이디어 입력 지원 |
| [DL-014](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/03_%EC%9D%98%EC%82%AC%EA%B2%B0%EC%A0%95%EA%B8%B0%EB%A1%9D_%EC%97%B0%EB%8C%80%EA%B8%B0_%EC%B1%84%ED%83%9D%EB%B3%B4%EB%A5%98%ED%8F%90%EA%B8%B0.md#L110) | DL-014 / 참조 기반 인간-AI 소통 — APPROVED-DIRECTION / OPEN details | PD-02,PD-03 | CW-501,CW-701 | 참조/시연/제스처/부분 현상 기반 AI grounding |
| [DL-015](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/03_%EC%9D%98%EC%82%AC%EA%B2%B0%EC%A0%95%EA%B8%B0%EB%A1%9D_%EC%97%B0%EB%8C%80%EA%B8%B0_%EC%B1%84%ED%83%9D%EB%B3%B4%EB%A5%98%ED%8F%90%EA%B8%B0.md#L116) | DL-015 / Command Center 구상 — APPROVED-DIRECTION | PD-02 | CW-700,CW-701 | Command Center 방향을 맹목적으로 독립 탭 만들지 않음 |
| [DL-016](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/03_%EC%9D%98%EC%82%AC%EA%B2%B0%EC%A0%95%EA%B8%B0%EB%A1%9D_%EC%97%B0%EB%8C%80%EA%B8%B0_%EC%B1%84%ED%83%9D%EB%B3%B4%EB%A5%98%ED%8F%90%EA%B8%B0.md#L123) | DL-016 / ossia score 등 경쟁 도구 비교 — APPROVED-PRINCIPLE | PD-14 | CW-1000,CW-1005 | ossia 등 기존 도구 대비 비교 |
| [DL-017](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/03_%EC%9D%98%EC%82%AC%EA%B2%B0%EC%A0%95%EA%B8%B0%EB%A1%9D_%EC%97%B0%EB%8C%80%EA%B8%B0_%EC%B1%84%ED%83%9D%EB%B3%B4%EB%A5%98%ED%8F%90%EA%B8%B0.md#L129) | DL-017 / 통합 최종 결과물에서 수정 — APPROVED-DIRECTION | PD-01,PD-03 | CW-500,CW-901 | 통합 완성 결과에서 수정 |
| [DL-018](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/03_%EC%9D%98%EC%82%AC%EA%B2%B0%EC%A0%95%EA%B8%B0%EB%A1%9D_%EC%97%B0%EB%8C%80%EA%B8%B0_%EC%B1%84%ED%83%9D%EB%B3%B4%EB%A5%98%ED%8F%90%EA%B8%B0.md#L136) | DL-018 / AI가 아니었다면 어려운 새로운 창작 방식 — APPROVED-DIRECTION | PD-02,PD-07 | CW-703,CW-800 | AI 아니면 어려운 새 생성 방식 |
| [DL-019](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/03_%EC%9D%98%EC%82%AC%EA%B2%B0%EC%A0%95%EA%B8%B0%EB%A1%9D_%EC%97%B0%EB%8C%80%EA%B8%B0_%EC%B1%84%ED%83%9D%EB%B3%B4%EB%A5%98%ED%8F%90%EA%B8%B0.md#L142) | DL-019 / AI의 우연에서 소재 포착 — APPROVED-DIRECTION | PD-04,PD-09 | CW-501,CW-602,CW-802 | 실험에서 우연한 현상 포착·발전 |
| [DL-020](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/03_%EC%9D%98%EC%82%AC%EA%B2%B0%EC%A0%95%EA%B8%B0%EB%A1%9D_%EC%97%B0%EB%8C%80%EA%B8%B0_%EC%B1%84%ED%83%9D%EB%B3%B4%EB%A5%98%ED%8F%90%EA%B8%B0.md#L149) | DL-020 / 기존 전문 도구로 원본 수정 — APPROVED-DIRECTION | PD-13 | CW-102,CW-104,CW-106 | 전문 앱 실제 원본 수정/연결 |
| [DL-021](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/03_%EC%9D%98%EC%82%AC%EA%B2%B0%EC%A0%95%EA%B8%B0%EB%A1%9D_%EC%97%B0%EB%8C%80%EA%B8%B0_%EC%B1%84%ED%83%9D%EB%B3%B4%EB%A5%98%ED%8F%90%EA%B8%B0.md#L156) | DL-021 / 창작 방법론의 통합 설명 — APPROVED-DIRECTION | PD-06 | CW-806,CW-1004 | 새 창작 방법 설명·재현 |
| [DL-022](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/03_%EC%9D%98%EC%82%AC%EA%B2%B0%EC%A0%95%EA%B8%B0%EB%A1%9D_%EC%97%B0%EB%8C%80%EA%B8%B0_%EC%B1%84%ED%83%9D%EB%B3%B4%EB%A5%98%ED%8F%90%EA%B8%B0.md#L163) | DL-022 / AI 실험과 의도 중심 작품 제작을 분리·병행 — APPROVED-PRINCIPLE | PD-09 | CW-600,CW-802 | 급진 실험과 의도 작품 별도·동등 |
| [DL-023](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/03_%EC%9D%98%EC%82%AC%EA%B2%B0%EC%A0%95%EA%B8%B0%EB%A1%9D_%EC%97%B0%EB%8C%80%EA%B8%B0_%EC%B1%84%ED%83%9D%EB%B3%B4%EB%A5%98%ED%8F%90%EA%B8%B0.md#L172) | DL-023 / 연구 보고서로 전체 과정을 기록 — APPROVED-DIRECTION | PD-14 | CW-008,CW-1004 | 연구/설계 보고서와 원문 보전 |
| [DL-024](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/03_%EC%9D%98%EC%82%AC%EA%B2%B0%EC%A0%95%EA%B8%B0%EB%A1%9D_%EC%97%B0%EB%8C%80%EA%B8%B0_%EC%B1%84%ED%83%9D%EB%B3%B4%EB%A5%98%ED%8F%90%EA%B8%B0.md#L178) | DL-024 / Claude 24단계 프롬프트 패키지 — DEFERRED | PD-15 | CW-1105 | DEFERRED: Claude 24단계 프롬프트를 제품 개발의 강제 의식으로 만들지 않음 |
| [DL-025](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/03_%EC%9D%98%EC%82%AC%EA%B2%B0%EC%A0%95%EA%B8%B0%EB%A1%9D_%EC%97%B0%EB%8C%80%EA%B8%B0_%EC%B1%84%ED%83%9D%EB%B3%B4%EB%A5%98%ED%8F%90%EA%B8%B0.md#L184) | DL-025 / AI-friendly CLI와 공통 API — APPROVED-DIRECTION | PD-02,PD-12 | CW-201,CW-701 | API-first·AI-friendly CLI |
| [DL-026](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/03_%EC%9D%98%EC%82%AC%EA%B2%B0%EC%A0%95%EA%B8%B0%EB%A1%9D_%EC%97%B0%EB%8C%80%EA%B8%B0_%EC%B1%84%ED%83%9D%EB%B3%B4%EB%A5%98%ED%8F%90%EA%B8%B0.md#L190) | DL-026 / '먼저 프로토타입'으로 전환 — APPROVED-DIRECTION | PD-00 | CW-007,CW-902 | 실제 시제품/실사용 우선 |
| [DL-027](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/03_%EC%9D%98%EC%82%AC%EA%B2%B0%EC%A0%95%EA%B8%B0%EB%A1%9D_%EC%97%B0%EB%8C%80%EA%B8%B0_%EC%B1%84%ED%83%9D%EB%B3%B4%EB%A5%98%ED%8F%90%EA%B8%B0.md#L196) | DL-027 / '코드부터 만들자'는 선행 선언의 교정 — CORRECTED | PD-00 | CW-003,CW-007 | 과거 '코드부터' 방식은 교정됨; 검토와 구현 균형 |
| [DL-028](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/03_%EC%9D%98%EC%82%AC%EA%B2%B0%EC%A0%95%EA%B8%B0%EB%A1%9D_%EC%97%B0%EB%8C%80%EA%B8%B0_%EC%B1%84%ED%83%9D%EB%B3%B4%EB%A5%98%ED%8F%90%EA%B8%B0.md#L201) | DL-028 / 중앙 미리보기·좌/우 패널 와이어프레임 — OPEN / NOT APPROVED | PD-11 | CW-900,CW-901 | OPEN: 초창기 좌우 와이어프레임을 최신 UI 승인으로 간주 금지 |
| [DL-029](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/03_%EC%9D%98%EC%82%AC%EA%B2%B0%EC%A0%95%EA%B8%B0%EB%A1%9D_%EC%97%B0%EB%8C%80%EA%B8%B0_%EC%B1%84%ED%83%9D%EB%B3%B4%EB%A5%98%ED%8F%90%EA%B8%B0.md#L208) | DL-029 / 새 대화의 맥락 손실 관리 — APPROVED-DIRECTION | PD-14 | CW-001,CW-008 | 대화 맥락 손실 방지 |
| [DL-030](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/03_%EC%9D%98%EC%82%AC%EA%B2%B0%EC%A0%95%EA%B8%B0%EB%A1%9D_%EC%97%B0%EB%8C%80%EA%B8%B0_%EC%B1%84%ED%83%9D%EB%B3%B4%EB%A5%98%ED%8F%90%EA%B8%B0.md#L214) | DL-030 / 연구·설계·결정·구현 네 문서 분리 — APPROVED-DIRECTION | PD-14 | CW-001,CW-008,CW-009 | 연구/설계/결정/구현 기록 분리 |
| [DL-031](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/03_%EC%9D%98%EC%82%AC%EA%B2%B0%EC%A0%95%EA%B8%B0%EB%A1%9D_%EC%97%B0%EB%8C%80%EA%B8%B0_%EC%B1%84%ED%83%9D%EB%B3%B4%EB%A5%98%ED%8F%90%EA%B8%B0.md#L271) | DL-031 / 결과/구조 View 전환 — APPROVED-DIRECTION | PD-11 | CW-901,CW-904 | Result/Structure 전환·분리 |
| [DL-032](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/03_%EC%9D%98%EC%82%AC%EA%B2%B0%EC%A0%95%EA%B8%B0%EB%A1%9D_%EC%97%B0%EB%8C%80%EA%B8%B0_%EC%B1%84%ED%83%9D%EB%B3%B4%EB%A5%98%ED%8F%90%EA%B8%B0.md#L276) | DL-032 / 가변 도킹·듀얼 모니터 및 화면별 표시 선택 — APPROVED-DIRECTION | PD-11 | CW-901,CW-903,CW-906 | 도킹/듀얼 모니터/화면별 표시 |
| [DL-033](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/03_%EC%9D%98%EC%82%AC%EA%B2%B0%EC%A0%95%EA%B8%B0%EB%A1%9D_%EC%97%B0%EB%8C%80%EA%B8%B0_%EC%B1%84%ED%83%9D%EB%B3%B4%EB%A5%98%ED%8F%90%EA%B8%B0.md#L282) | DL-033 / Follow Selection과 Pinned 패널 — APPROVED-DIRECTION | PD-11 | CW-501,CW-903 | Follow/Pinned |
| [DL-034](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/03_%EC%9D%98%EC%82%AC%EA%B2%B0%EC%A0%95%EA%B8%B0%EB%A1%9D_%EC%97%B0%EB%8C%80%EA%B8%B0_%EC%B1%84%ED%83%9D%EB%B3%B4%EB%A5%98%ED%8F%90%EA%B8%B0.md#L287) | DL-034 / 관련 구조의 점진적 확장 — APPROVED-DIRECTION | PD-03 | CW-500,CW-503 | 관련 구조 국소→점진적 확장 |
| [DL-035](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/03_%EC%9D%98%EC%82%AC%EA%B2%B0%EC%A0%95%EA%B8%B0%EB%A1%9D_%EC%97%B0%EB%8C%80%EA%B8%B0_%EC%B1%84%ED%83%9D%EB%B3%B4%EB%A5%98%ED%8F%90%EA%B8%B0.md#L291) | DL-035 / 비시각적 대상의 복수 탐색 경로 — APPROVED-DIRECTION | PD-03 | CW-501,CW-503 | 소리/비시각 등 선택 어려운 대상 복수 경로 |
| [DL-036](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/03_%EC%9D%98%EC%82%AC%EA%B2%B0%EC%A0%95%EA%B8%B0%EB%A1%9D_%EC%97%B0%EB%8C%80%EA%B8%B0_%EC%B1%84%ED%83%9D%EB%B3%B4%EB%A5%98%ED%8F%90%EA%B8%B0.md#L295) | DL-036 / 모호한 결과의 다중 원인 탐색 — APPROVED-DIRECTION | PD-04 | CW-503,CW-507 | 여러 원인 후보·검증 |
| [DL-037](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/03_%EC%9D%98%EC%82%AC%EA%B2%B0%EC%A0%95%EA%B8%B0%EB%A1%9D_%EC%97%B0%EB%8C%80%EA%B8%B0_%EC%B1%84%ED%83%9D%EB%B3%B4%EB%A5%98%ED%8F%90%EA%B8%B0.md#L300) | DL-037 / 공식 전문도구 매뉴얼 중심 공동설계 — APPROVED-PRINCIPLE | PD-11,PD-14 | CW-705,CW-900 | Max/TD/Blender/Houdini/Ableton 원리 조사 |
| [DL-038](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/03_%EC%9D%98%EC%82%AC%EA%B2%B0%EC%A0%95%EA%B8%B0%EB%A1%9D_%EC%97%B0%EB%8C%80%EA%B8%B0_%EC%B1%84%ED%83%9D%EB%B3%B4%EB%A5%98%ED%8F%90%EA%B8%B0.md#L304) | DL-038 / 모호한 클릭 UX의 최소 간섭 기본안 — RESEARCH-HYPOTHESIS (미승인) | PD-11 | CW-900,CW-905 | RESEARCH-HYPOTHESIS: 모호한 클릭 UI 특정 구현은 미승인 |
| [DL-039](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/03_%EC%9D%98%EC%82%AC%EA%B2%B0%EC%A0%95%EA%B8%B0%EB%A1%9D_%EC%97%B0%EB%8C%80%EA%B8%B0_%EC%B1%84%ED%83%9D%EB%B3%B4%EB%A5%98%ED%8F%90%EA%B8%B0.md#L311) | DL-039 / 혼합형 직접 편집 인터페이스(C안) — APPROVED-DIRECTION (2026-10-29) | PD-11 | CW-501,CW-901 | Inspector/결과 직접 조작 혼합 C안 |
| [DL-040](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/03_%EC%9D%98%EC%82%AC%EA%B2%B0%EC%A0%95%EA%B8%B0%EB%A1%9D_%EC%97%B0%EB%8C%80%EA%B8%B0_%EC%B1%84%ED%83%9D%EB%B3%B4%EB%A5%98%ED%8F%90%EA%B8%B0.md#L321) | DL-040 / 기본 조작기 최소 표시 후 단계적 확장 — APPROVED-DIRECTION (2026-10-29) | PD-11 | CW-901,CW-903 | 핵심 조작기만 기본, 점진적 세부 펼침 |
| [DL-041](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/03_%EC%9D%98%EC%82%AC%EA%B2%B0%EC%A0%95%EA%B8%B0%EB%A1%9D_%EC%97%B0%EB%8C%80%EA%B8%B0_%EC%B1%84%ED%83%9D%EB%B3%B4%EB%A5%98%ED%8F%90%EA%B8%B0.md#L331) | DL-041 / 대상별 기본 조작기 + 마지막 조작기 기억 + 선택적 AI 추천 — APPROVED-DIRECTION (2026-10-29) | PD-11 | CW-903,CW-905 | 대상별 기본+A 마지막·AI 추천 선택 |
| [DL-042](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/03_%EC%9D%98%EC%82%AC%EA%B2%B0%EC%A0%95%EA%B8%B0%EB%A1%9D_%EC%97%B0%EB%8C%80%EA%B8%B0_%EC%B1%84%ED%83%9D%EB%B3%B4%EB%A5%98%ED%8F%90%EA%B8%B0.md#L345) | DL-042 / 대상 유형·작업 공간별 마지막 도구 기억 및 구현 가능성 병행 검토 — APPROVED-DIRECTION (2026-10-29) | PD-11 | CW-903,CW-905 | 대상 유형·workspace별 도구 기억 |
| [DL-043](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/03_%EC%9D%98%EC%82%AC%EA%B2%B0%EC%A0%95%EA%B8%B0%EB%A1%9D_%EC%97%B0%EB%8C%80%EA%B8%B0_%EC%B1%84%ED%83%9D%EB%B3%B4%EB%A5%98%ED%8F%90%EA%B8%B0.md#L357) | DL-043 / 기능 스키마 기반 기본 UI + AI 전용 UI 확장 — APPROVED-DIRECTION (2026-10-29) | PD-10,PD-11 | CW-605,CW-905 | 스키마 기반 UI+AI 새 editor |
| [DL-044](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/03_%EC%9D%98%EC%82%AC%EA%B2%B0%EC%A0%95%EA%B8%B0%EB%A1%9D_%EC%97%B0%EB%8C%80%EA%B8%B0_%EC%B1%84%ED%83%9D%EB%B3%B4%EB%A5%98%ED%8F%90%EA%B8%B0.md#L372) | DL-044 / AI 특수 UI 미리보기 + 기존 UI와 선택 비교 — APPROVED-DIRECTION (2026-10-29) | PD-10,PD-11 | CW-605,CW-905 | 미리보기 vs 기존 UI A/B |
| [DL-045](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/03_%EC%9D%98%EC%82%AC%EA%B2%B0%EC%A0%95%EA%B8%B0%EB%A1%9D_%EC%97%B0%EB%8C%80%EA%B8%B0_%EC%B1%84%ED%83%9D%EB%B3%B4%EB%A5%98%ED%8F%90%EA%B8%B0.md#L385) | DL-045 / 복수 편집 UI 유지·선택 전환 및 삭제 기능 — APPROVED-DIRECTION (2026-10-29) | PD-10,PD-11 | CW-606,CW-905 | 복수 UI 유지·전환/삭제 |
| [DL-046](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/03_%EC%9D%98%EC%82%AC%EA%B2%B0%EC%A0%95%EA%B8%B0%EB%A1%9D_%EC%97%B0%EB%8C%80%EA%B8%B0_%EC%B1%84%ED%83%9D%EB%B3%B4%EB%A5%98%ED%8F%90%EA%B8%B0.md#L398) | DL-046 / 작품별 제거 및 공용 라이브러리 삭제를 모두 제공, 휴지통 복원 — APPROVED-DIRECTION (2026-10-29) | PD-10,PD-11 | CW-606,CW-905 | 작품별/공용 삭제·휴지통 복원 |
| [DL-047](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/03_%EC%9D%98%EC%82%AC%EA%B2%B0%EC%A0%95%EA%B8%B0%EB%A1%9D_%EC%97%B0%EB%8C%80%EA%B8%B0_%EC%B1%84%ED%83%9D%EB%B3%B4%EB%A5%98%ED%8F%90%EA%B8%B0.md#L411) | DL-047 / 전역 AI 협업 패널 + 맥락형 AI 호출 병행 — APPROVED-DIRECTION (2026-10-29) | PD-02,PD-11 | CW-701,CW-903 | 전역 AI와 문맥 AI 병행 |
| [DL-048](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/03_%EC%9D%98%EC%82%AC%EA%B2%B0%EC%A0%95%EA%B8%B0%EB%A1%9D_%EC%97%B0%EB%8C%80%EA%B8%B0_%EC%B1%84%ED%83%9D%EB%B3%B4%EB%A5%98%ED%8F%90%EA%B8%B0.md#L424) | DL-048 / 연결된 구조는 넓게 조회하되 수정 권한은 명확하게 제한 — APPROVED-DIRECTION (2026-10-29) | PD-02 | CW-701,CW-702 | 조회 범위 넓게, 쓰기 범위 좁게 |
| [DL-049](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/03_%EC%9D%98%EC%82%AC%EA%B2%B0%EC%A0%95%EA%B8%B0%EB%A1%9D_%EC%97%B0%EB%8C%80%EA%B8%B0_%EC%B1%84%ED%83%9D%EB%B3%B4%EB%A5%98%ED%8F%90%EA%B8%B0.md#L438) | DL-049 / 위험도 기반 AI 변경 승인 채택 — APPROVED-DIRECTION (2026-10-29) | PD-02 | CW-701,CW-702 | 위험도 기반 AI 변경 승인 |
| [DL-050](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/03_%EC%9D%98%EC%82%AC%EA%B2%B0%EC%A0%95%EA%B8%B0%EB%A1%9D_%EC%97%B0%EB%8C%80%EA%B8%B0_%EC%B1%84%ED%83%9D%EB%B3%B4%EB%A5%98%ED%8F%90%EA%B8%B0.md#L449) | DL-050 / 설계 대안·선례의 적극적 발굴 및 교차 적용 제안 의무 — APPROVED-PRINCIPLE (2026-10-29) | PD-14 | CW-002,CW-705 | 대안·선례 조사 및 반론 |
| [DL-051](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/03_%EC%9D%98%EC%82%AC%EA%B2%B0%EC%A0%95%EA%B8%B0%EB%A1%9D_%EC%97%B0%EB%8C%80%EA%B8%B0_%EC%B1%84%ED%83%9D%EB%B3%B4%EB%A5%98%ED%8F%90%EA%B8%B0.md#L467) | DL-051 / 다층 실행 정책(D) + 사용자별 자율성 설정(E) — APPROVED-DIRECTION (2026-10-29) | PD-02,PD-14 | CW-701,CW-702 | 여러 실행 정책+사용자 설정 |
| [DL-052](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/03_%EC%9D%98%EC%82%AC%EA%B2%B0%EC%A0%95%EA%B8%B0%EB%A1%9D_%EC%97%B0%EB%8C%80%EA%B8%B0_%EC%B1%84%ED%83%9D%EB%B3%B4%EB%A5%98%ED%8F%90%EA%B8%B0.md#L475) | DL-052 / 공식 매뉴얼 조사 대상의 적극적 확대·비교 레지스터 — APPROVED-PRINCIPLE (2026-10-29) | PD-14 | CW-705,CW-1000 | 전문 도구·공식 선례 비교 레지스터 |
| [DL-053](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/03_%EC%9D%98%EC%82%AC%EA%B2%B0%EC%A0%95%EA%B8%B0%EB%A1%9D_%EC%97%B0%EB%8C%80%EA%B8%B0_%EC%B1%84%ED%83%9D%EB%B3%B4%EB%A5%98%ED%8F%90%EA%B8%B0.md#L494) | DL-053 / AI 자율성 설정 UX(D) + 공연·전시 운영 보호층(E) — APPROVED-DIRECTION (2026-10-29) | PD-02,PD-15 | CW-702,CW-1101 | AI 자율성 설정과 공연 보호 |
| [DL-054](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/03_%EC%9D%98%EC%82%AC%EA%B2%B0%EC%A0%95%EA%B8%B0%EB%A1%9D_%EC%97%B0%EB%8C%80%EA%B8%B0_%EC%B1%84%ED%83%9D%EB%B3%B4%EB%A5%98%ED%8F%90%EA%B8%B0.md#L502) | DL-054 / 비정형 창작 컨트롤·제스처 인터페이스 대규모 비교 조사 요청 — APPROVED-RESEARCH / DEFERRED DESIGN (2026-10-29) | PD-11 | CW-900,CW-905 | APPROVED RESEARCH, DEFERRED DESIGN: 비정형 조작 연구, 특정 형태 미확정 |
| [DL-055](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/03_%EC%9D%98%EC%82%AC%EA%B2%B0%EC%A0%95%EA%B8%B0%EB%A1%9D_%EC%97%B0%EB%8C%80%EA%B8%B0_%EC%B1%84%ED%83%9D%EB%B3%B4%EB%A5%98%ED%8F%90%EA%B8%B0.md#L511) | DL-055 / 작은 노브/슬라이더 변형을 광범위하게 조사해 후속 상세 UI에 활용 — APPROVED-RESEARCH / NO CONTROL APPROVED (2026-10-29) | PD-11 | CW-900,CW-905 | APPROVED RESEARCH, NO CONTROL APPROVED: 특이한 노브/슬라이더 적용 시점 유예 |
| [DL-056](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/03_%EC%9D%98%EC%82%AC%EA%B2%B0%EC%A0%95%EA%B8%B0%EB%A1%9D_%EC%97%B0%EB%8C%80%EA%B8%B0_%EC%B1%84%ED%83%9D%EB%B3%B4%EB%A5%98%ED%8F%90%EA%B8%B0.md#L527) | DL-056 / AI 실험 브랜치·비교·부분 채택·재변형 E안 — APPROVED-DIRECTION (2026-10-29) | PD-09 | CW-600,CW-601,CW-603 | 분기 비교·부분 채택·재변형 |
| [DL-057](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/03_%EC%9D%98%EC%82%AC%EA%B2%B0%EC%A0%95%EA%B8%B0%EB%A1%9D_%EC%97%B0%EB%8C%80%EA%B8%B0_%EC%B1%84%ED%83%9D%EB%B3%B4%EB%A5%98%ED%8F%90%EA%B8%B0.md#L533) | DL-057 / 다량의 사전 스킬 + AI 친화적 코드 아키텍처 — APPROVED-PRINCIPLE (2026-10-29) | PD-10 | CW-605,CW-606 | 내장 Skill과 AI 친화 코드 |
| [DL-058](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/03_%EC%9D%98%EC%82%AC%EA%B2%B0%EC%A0%95%EA%B8%B0%EB%A1%9D_%EC%97%B0%EB%8C%80%EA%B8%B0_%EC%B1%84%ED%83%9D%EB%B3%B4%EB%A5%98%ED%8F%90%EA%B8%B0.md#L541) | DL-058 / 사전 기본 스킬 + 사용자 직접 저장 + AI 제안·테스트·승인 등록 — APPROVED-DIRECTION (2026-10-29) | PD-10 | CW-605,CW-606 | 기본/직접 저장/AI 승인 후 등록 Skill 3경로 |
| [DL-059](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/03_%EC%9D%98%EC%82%AC%EA%B2%B0%EC%A0%95%EA%B8%B0%EB%A1%9D_%EC%97%B0%EB%8C%80%EA%B8%B0_%EC%B1%84%ED%83%9D%EB%B3%B4%EB%A5%98%ED%8F%90%EA%B8%B0.md#L554) | DL-059 / 스킬 발견·실행 D+E 결합 — APPROVED-DIRECTION (2026-10-29) | PD-10 | CW-605,CW-606 | Skill 탐색 D+E |
| [DL-060](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/03_%EC%9D%98%EC%82%AC%EA%B2%B0%EC%A0%95%EA%B8%B0%EB%A1%9D_%EC%97%B0%EB%8C%80%EA%B8%B0_%EC%B1%84%ED%83%9D%EB%B3%B4%EB%A5%98%ED%8F%90%EA%B8%B0.md#L565) | DL-060 / 통합 Skill Studio (D안) — APPROVED-DIRECTION (2026-10-29) | PD-10 | CW-606 | Skill Studio |
| [DL-061](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/03_%EC%9D%98%EC%82%AC%EA%B2%B0%EC%A0%95%EA%B8%B0%EB%A1%9D_%EC%97%B0%EB%8C%80%EA%B8%B0_%EC%B1%84%ED%83%9D%EB%B3%B4%EB%A5%98%ED%8F%90%EA%B8%B0.md#L578) | DL-061 / 스킬 단계적 검증(D) + 작품별 스킬 버전 고정(V-C) — APPROVED-DIRECTION (2026-10-29) | PD-10 | CW-606,CW-205 | 스킬 등급별 검증/프로젝트 버전핀 |
| [DL-062](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/03_%EC%9D%98%EC%82%AC%EA%B2%B0%EC%A0%95%EA%B8%B0%EB%A1%9D_%EC%97%B0%EB%8C%80%EA%B8%B0_%EC%B1%84%ED%83%9D%EB%B3%B4%EB%A5%98%ED%8F%90%EA%B8%B0.md#L593) | DL-062 / AI 실험 결과 적응형 비교 UX(E) — APPROVED-DIRECTION (2026-10-29) | PD-09 | CW-602,CW-603 | 적응형 A/B/부분 비교 UX |
| [DL-063](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/03_%EC%9D%98%EC%82%AC%EA%B2%B0%EC%A0%95%EA%B8%B0%EB%A1%9D_%EC%97%B0%EB%8C%80%EA%B8%B0_%EC%B1%84%ED%83%9D%EB%B3%B4%EB%A5%98%ED%8F%90%EA%B8%B0.md#L606) | DL-063 / 부분 채택 의존성·충돌 처리 E(C+D) — APPROVED-DIRECTION (2026-10-29) | PD-09 | CW-601,CW-603 | 의존성/충돌/bridge 동반 부분 채택 |
| [DL-064](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/03_%EC%9D%98%EC%82%AC%EA%B2%B0%EC%A0%95%EA%B8%B0%EB%A1%9D_%EC%97%B0%EB%8C%80%EA%B8%B0_%EC%B1%84%ED%83%9D%EB%B3%B4%EB%A5%98%ED%8F%90%EA%B8%B0.md#L619) | ## 2026-10-29 DL-064 / ALT-01 — 외부 도구 의존성 실패 시 AI-first 자체 엔진으로 단계적 대체 | PD-12,PD-13 | CW-302,CW-105 | 외부 도구 의존 실패 대비, 이후 065 주전략과 대조 |
| [DL-065](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/03_%EC%9D%98%EC%82%AC%EA%B2%B0%EC%A0%95%EA%B8%B0%EB%A1%9D_%EC%97%B0%EB%8C%80%EA%B8%B0_%EC%B1%84%ED%83%9D%EB%B3%B4%EB%A5%98%ED%8F%90%EA%B8%B0.md#L630) | DL-065 / ArtCraft식 AI 기반 자체 엔진 독립 재구현을 주 개발 전략으로 전환 — APPROVED-DIRECTION (2026-10-29) | PD-12 | CW-302,CW-703 | AI first 자체 실행기 주전략 |
| [DL-066](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/03_%EC%9D%98%EC%82%AC%EA%B2%B0%EC%A0%95%EA%B8%B0%EB%A1%9D_%EC%97%B0%EB%8C%80%EA%B8%B0_%EC%B1%84%ED%83%9D%EB%B3%B4%EB%A5%98%ED%8F%90%EA%B8%B0.md#L668) | DL-066 / Smart Connection C+D+E — APPROVED-DIRECTION (2026-10-29) | PD-08,PD-12 | CW-307,CW-804 | Smart Connection C+D+E |
| [DL-067](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/03_%EC%9D%98%EC%82%AC%EA%B2%B0%EC%A0%95%EA%B8%B0%EB%A1%9D_%EC%97%B0%EB%8C%80%EA%B8%B0_%EC%B1%84%ED%83%9D%EB%B3%B4%EB%A5%98%ED%8F%90%EA%B8%B0.md#L681) | DL-067 / 다중 파라미터 C+D 합성 방식 — APPROVED (2026-10-29) | PD-08,PD-12 | CW-307,CW-401 | 계층형 UI + typed 합성 그래프 |
| [DL-068](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/03_%EC%9D%98%EC%82%AC%EA%B2%B0%EC%A0%95%EA%B8%B0%EB%A1%9D_%EC%97%B0%EB%8C%80%EA%B8%B0_%EC%B1%84%ED%83%9D%EB%B3%B4%EB%A5%98%ED%8F%90%EA%B8%B0.md#L691) | DL-068 / 실시간 안전한 인간+AI 병행 편집 D안 승인 — APPROVED (2026-10-29) | PD-12 | CW-401,CW-402 | Fast Path+Shadow Runtime 무중단 안전 |
| [DL-069](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/03_%EC%9D%98%EC%82%AC%EA%B2%B0%EC%A0%95%EA%B8%B0%EB%A1%9D_%EC%97%B0%EB%8C%80%EA%B8%B0_%EC%B1%84%ED%83%9D%EB%B3%B4%EB%A5%98%ED%8F%90%EA%B8%B0.md#L701) | DL-069 / TIME-01 D+E 적용 시점 및 공통 발표 시각 정책 — APPROVED (2026-10-29) | PD-12 | CW-400,CW-402 | TIME-01 적용/발표 시각 D+E |
| [DL-070](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/03_%EC%9D%98%EC%82%AC%EA%B2%B0%EC%A0%95%EA%B8%B0%EB%A1%9D_%EC%97%B0%EB%8C%80%EA%B8%B0_%EC%B1%84%ED%83%9D%EB%B3%B4%EB%A5%98%ED%8F%90%EA%B8%B0.md#L710) | DL-070 / LAT-01 적응형 출력 지연·실측 보정 D안 — APPROVED (2026-10-30) | PD-12 | CW-403,CW-404 | LAT-01 측정·프로필·물리 실측 |
| [DL-071](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/03_%EC%9D%98%EC%82%AC%EA%B2%B0%EC%A0%95%EA%B8%B0%EB%A1%9D_%EC%97%B0%EB%8C%80%EA%B8%B0_%EC%B1%84%ED%83%9D%EB%B3%B4%EB%A5%98%ED%8F%90%EA%B8%B0.md#L720) | DL-071 / PERF-01 D 비용·지연 인식 선택적 컴파일/메모리 최적화 — APPROVED-DIRECTION (2026-10-30) | PD-12 | CW-309,CW-405,CW-408 | PERF-01 선택적 최적화 |
| [DL-072](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/03_%EC%9D%98%EC%82%AC%EA%B2%B0%EC%A0%95%EA%B8%B0%EB%A1%9D_%EC%97%B0%EB%8C%80%EA%B8%B0_%EC%B1%84%ED%83%9D%EB%B3%B4%EB%A5%98%ED%8F%90%EA%B8%B0.md#L745) | DL-072 / CREATIVE-02 D 현상 포착→원리 탐구→새 도구화 승인 및 자유 해체·변형·활용 최우선 요구 — USER APPROVED (2026-10-30) | PD-04,PD-05 | CW-503,CW-505,CW-604 | 포착→원리 탐구→도구화·해체·변형 |
| [DL-073](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/03_%EC%9D%98%EC%82%AC%EA%B2%B0%EC%A0%95%EA%B8%B0%EB%A1%9D_%EC%97%B0%EB%8C%80%EA%B8%B0_%EC%B1%84%ED%83%9D%EB%B3%B4%EB%A5%98%ED%8F%90%EA%B8%B0.md#L760) | DL-073 / LLM 이외 Jev·Laya 및 전문 AI의 적극적 결합 방향 승인 / UX-BOUNDARY-01 일시 킵 (2026-10-30) | PD-02,PD-13 | CW-706,CW-707 | Laya/Jev/전문 모델 결합 방향, 특정 모델 채택 아님 |

## 7. PK-00~20 개발 패킷과 실제 증거

- PK-00 — 최신 소스/결정 진실성 자동 검사 — [구현 명세](../working/CREATIVE_WORKSTATION_BUILD_SPEC_20261109.md) · 보고서는 개발 브랜치의 docs/working/pk-reports/
- PK-01 — Windows CLI capabilities regression과 exe 자동 실행 문제 해결 [P0] — [구현 명세](../working/CREATIVE_WORKSTATION_BUILD_SPEC_20261109.md) · 보고서는 개발 브랜치의 docs/working/pk-reports/
- PK-02 — Blender MCP 후 영상 복귀/재연결 [P0] — [구현 명세](../working/CREATIVE_WORKSTATION_BUILD_SPEC_20261109.md) · 보고서는 개발 브랜치의 docs/working/pk-reports/
- PK-03 — Live read/write hang 원인 규명 [P0] — [구현 명세](../working/CREATIVE_WORKSTATION_BUILD_SPEC_20261109.md) · 보고서는 개발 브랜치의 docs/working/pk-reports/
- PK-04 — 공통 엔진·상태 owner 및 증거 계약 [P0] — [구현 명세](../working/CREATIVE_WORKSTATION_BUILD_SPEC_20261109.md) · 보고서는 개발 브랜치의 docs/working/pk-reports/
- PK-05 — 결과 선택용 Frame/Selection Manifest [P0] — [구현 명세](../working/CREATIVE_WORKSTATION_BUILD_SPEC_20261109.md) · 보고서는 개발 브랜치의 docs/working/pk-reports/
- PK-06 — Blender 실제 물체 선택과 원본 경로 [P0] — [구현 명세](../working/CREATIVE_WORKSTATION_BUILD_SPEC_20261109.md) · 보고서는 개발 브랜치의 docs/working/pk-reports/
- PK-07 — TouchDesigner 합성 결과의 대상 및 원인 선택 [P0] — [구현 명세](../working/CREATIVE_WORKSTATION_BUILD_SPEC_20261109.md) · 보고서는 개발 브랜치의 docs/working/pk-reports/
- PK-08 — 실제 소리/시점·구간 선택 [P0] — [구현 명세](../working/CREATIVE_WORKSTATION_BUILD_SPEC_20261109.md) · 보고서는 개발 브랜치의 docs/working/pk-reports/
- PK-09 — Fragment 상태와 input trajectory 완전성 [P0] — [구현 명세](../working/CREATIVE_WORKSTATION_BUILD_SPEC_20261109.md) · 보고서는 개발 브랜치의 docs/working/pk-reports/
- PK-10 — 다른 작품/매체에 실질적 이식 [P0] — [구현 명세](../working/CREATIVE_WORKSTATION_BUILD_SPEC_20261109.md) · 보고서는 개발 브랜치의 docs/working/pk-reports/
- PK-11 — 분기·부분 채택·충실도 검증 [P1] — [구현 명세](../working/CREATIVE_WORKSTATION_BUILD_SPEC_20261109.md) · 보고서는 개발 브랜치의 docs/working/pk-reports/
- PK-12 — AI 관찰·계획·수정·검증 루프 확장 [P1] — [구현 명세](../working/CREATIVE_WORKSTATION_BUILD_SPEC_20261109.md) · 보고서는 개발 브랜치의 docs/working/pk-reports/
- PK-13 — 안전한 새 DSP·관계·시각 계산법 [P1/GATED] — [구현 명세](../working/CREATIVE_WORKSTATION_BUILD_SPEC_20261109.md) · 보고서는 개발 브랜치의 docs/working/pk-reports/
- PK-14 — 자동 기여/인과 검증 도구 [P1] — [구현 명세](../working/CREATIVE_WORKSTATION_BUILD_SPEC_20261109.md) · 보고서는 개발 브랜치의 docs/working/pk-reports/
- PK-15 — EPL-01 `.maxpat` 분석→능력 획득 [P1] — [구현 명세](../working/CREATIVE_WORKSTATION_BUILD_SPEC_20261109.md) · 보고서는 개발 브랜치의 docs/working/pk-reports/
- PK-16 — EPL-01 `.blend`/`.toe` 분석→능력 획득 [P1] — [구현 명세](../working/CREATIVE_WORKSTATION_BUILD_SPEC_20261109.md) · 보고서는 개발 브랜치의 docs/working/pk-reports/
- PK-17 — 제스처→Skill·Knowledge·Generator 연결 [P1] — [구현 명세](../working/CREATIVE_WORKSTATION_BUILD_SPEC_20261109.md) · 보고서는 개발 브랜치의 docs/working/pk-reports/
- PK-18 — 외부 쓰기 트랜잭션·되돌리기 [P0] — [구현 명세](../working/CREATIVE_WORKSTATION_BUILD_SPEC_20261109.md) · 보고서는 개발 브랜치의 docs/working/pk-reports/
- PK-19 — UI/DX 일체형 편집·성능 [P2] — [구현 명세](../working/CREATIVE_WORKSTATION_BUILD_SPEC_20261109.md) · 보고서는 개발 브랜치의 docs/working/pk-reports/
- PK-20 — 검증·배포·최종 제품 수용 [P0/P1] — [구현 명세](../working/CREATIVE_WORKSTATION_BUILD_SPEC_20261109.md) · 보고서는 개발 브랜치의 docs/working/pk-reports/

## 8. Archive 00~28 원문 (기존 인벤토리)

| 00 | [docs/archive/00_새대화_인계안내.md](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/archive/00_%EC%83%88%EB%8C%80%ED%99%94_%EC%9D%B8%EA%B3%84%EC%95%88%EB%82%B4.md) | 52154 |
| 01 | [docs/archive/01_프로젝트_연구보고서_전체맥락.md](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/archive/01_%ED%94%84%EB%A1%9C%EC%A0%9D%ED%8A%B8_%EC%97%B0%EA%B5%AC%EB%B3%B4%EA%B3%A0%EC%84%9C_%EC%A0%84%EC%B2%B4%EB%A7%A5%EB%9D%BD.md) | 93935 |
| 02 | [docs/archive/02_프로토타입_설계명세서_협의용.md](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/archive/02_%ED%94%84%EB%A1%9C%ED%86%A0%ED%83%80%EC%9E%85_%EC%84%A4%EA%B3%84%EB%AA%85%EC%84%B8%EC%84%9C_%ED%98%91%EC%9D%98%EC%9A%A9.md) | 135687 |
| 03 | [docs/archive/03_의사결정기록_연대기_채택보류폐기.md](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/archive/03_%EC%9D%98%EC%82%AC%EA%B2%B0%EC%A0%95%EA%B8%B0%EB%A1%9D_%EC%97%B0%EB%8C%80%EA%B8%B0_%EC%B1%84%ED%83%9D%EB%B3%B4%EB%A5%98%ED%8F%90%EA%B8%B0.md) | 102930 |
| 04 | [docs/archive/04_구현현황_프로토타입범위_검증계획.md](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/archive/04_%EA%B5%AC%ED%98%84%ED%98%84%ED%99%A9_%ED%94%84%EB%A1%9C%ED%86%A0%ED%83%80%EC%9E%85%EB%B2%94%EC%9C%84_%EA%B2%80%EC%A6%9D%EA%B3%84%ED%9A%8D.md) | 66020 |
| 05 | [docs/archive/05_공식매뉴얼_비교조사_레지스터.md](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/archive/05_%EA%B3%B5%EC%8B%9D%EB%A7%A4%EB%89%B4%EC%96%BC_%EB%B9%84%EA%B5%90%EC%A1%B0%EC%82%AC_%EB%A0%88%EC%A7%80%EC%8A%A4%ED%84%B0.md) | 39581 |
| 06 | [docs/archive/06_비정형_창작조작_공식선례_탐색.md](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/archive/06_%EB%B9%84%EC%A0%95%ED%98%95_%EC%B0%BD%EC%9E%91%EC%A1%B0%EC%9E%91_%EA%B3%B5%EC%8B%9D%EC%84%A0%EB%A1%80_%ED%83%90%EC%83%89.md) | 13339 |
| 07 | [docs/archive/07_세부_파라미터_컨트롤_패턴_카탈로그.md](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/archive/07_%EC%84%B8%EB%B6%80_%ED%8C%8C%EB%9D%BC%EB%AF%B8%ED%84%B0_%EC%BB%A8%ED%8A%B8%EB%A1%A4_%ED%8C%A8%ED%84%B4_%EC%B9%B4%ED%83%88%EB%A1%9C%EA%B7%B8.md) | 16126 |
| 08 | [docs/archive/08_AI_스킬_라이브러리_및_AI친화_코드_아키텍처_연구.md](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/archive/08_AI_%EC%8A%A4%ED%82%AC_%EB%9D%BC%EC%9D%B4%EB%B8%8C%EB%9F%AC%EB%A6%AC_%EB%B0%8F_AI%EC%B9%9C%ED%99%94_%EC%BD%94%EB%93%9C_%EC%95%84%ED%82%A4%ED%85%8D%EC%B2%98_%EC%97%B0%EA%B5%AC.md) | 22804 |
| 09 | [docs/archive/09_스킬_제작_테스트_관리_UX_비교연구.md](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/archive/09_%EC%8A%A4%ED%82%AC_%EC%A0%9C%EC%9E%91_%ED%85%8C%EC%8A%A4%ED%8A%B8_%EA%B4%80%EB%A6%AC_UX_%EB%B9%84%EA%B5%90%EC%97%B0%EA%B5%AC.md) | 13816 |
| 10 | [docs/archive/10_실험결과_부분채택_충돌해결_UX_연구.md](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/archive/10_%EC%8B%A4%ED%97%98%EA%B2%B0%EA%B3%BC_%EB%B6%80%EB%B6%84%EC%B1%84%ED%83%9D_%EC%B6%A9%EB%8F%8C%ED%95%B4%EA%B2%B0_UX_%EC%97%B0%EA%B5%AC.md) | 7792 |
| 11 | [docs/archive/11_호환성_자율성_보장범위_아키텍처_검증연구.md](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/archive/11_%ED%98%B8%ED%99%98%EC%84%B1_%EC%9E%90%EC%9C%A8%EC%84%B1_%EB%B3%B4%EC%9E%A5%EB%B2%94%EC%9C%84_%EC%95%84%ED%82%A4%ED%85%8D%EC%B2%98_%EA%B2%80%EC%A6%9D%EC%97%B0%EA%B5%AC.md) | 12956 |
| 12 | [docs/archive/12_외부도구_대체_AI우선_자체엔진_비상계획.md](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/archive/12_%EC%99%B8%EB%B6%80%EB%8F%84%EA%B5%AC_%EB%8C%80%EC%B2%B4_AI%EC%9A%B0%EC%84%A0_%EC%9E%90%EC%B2%B4%EC%97%94%EC%A7%84_%EB%B9%84%EC%83%81%EA%B3%84%ED%9A%8D.md) | 10360 |
| 13 | [docs/archive/13_ArtCraft식_AI기반_독립재구현_주전략.md](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/archive/13_ArtCraft%EC%8B%9D_AI%EA%B8%B0%EB%B0%98_%EB%8F%85%EB%A6%BD%EC%9E%AC%EA%B5%AC%ED%98%84_%EC%A3%BC%EC%A0%84%EB%9E%B5.md) | 10054 |
| 14 | [docs/archive/14_오디오_GPU_이벤트_통합그래프_실행모델_공식비교연구.md](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/archive/14_%EC%98%A4%EB%94%94%EC%98%A4_GPU_%EC%9D%B4%EB%B2%A4%ED%8A%B8_%ED%86%B5%ED%95%A9%EA%B7%B8%EB%9E%98%ED%94%84_%EC%8B%A4%ED%96%89%EB%AA%A8%EB%8D%B8_%EA%B3%B5%EC%8B%9D%EB%B9%84%EA%B5%90%EC%97%B0%EA%B5%AC.md) | 12753 |
| 15 | [docs/archive/15_단일작품_통합실행_저지연_아키텍처_재검토.md](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/archive/15_%EB%8B%A8%EC%9D%BC%EC%9E%91%ED%92%88_%ED%86%B5%ED%95%A9%EC%8B%A4%ED%96%89_%EC%A0%80%EC%A7%80%EC%97%B0_%EC%95%84%ED%82%A4%ED%85%8D%EC%B2%98_%EC%9E%AC%EA%B2%80%ED%86%A0.md) | 20839 |
| 16 | [docs/archive/16_스마트_매체간_연결_단위_시간_변환_UX_연구.md](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/archive/16_%EC%8A%A4%EB%A7%88%ED%8A%B8_%EB%A7%A4%EC%B2%B4%EA%B0%84_%EC%97%B0%EA%B2%B0_%EB%8B%A8%EC%9C%84_%EC%8B%9C%EA%B0%84_%EB%B3%80%ED%99%98_UX_%EC%97%B0%EA%B5%AC.md) | 9681 |
| 17 | [docs/archive/17_다중_파라미터_모듈레이션_자동화_AI수정_합성정책_연구.md](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/archive/17_%EB%8B%A4%EC%A4%91_%ED%8C%8C%EB%9D%BC%EB%AF%B8%ED%84%B0_%EB%AA%A8%EB%93%88%EB%A0%88%EC%9D%B4%EC%85%98_%EC%9E%90%EB%8F%99%ED%99%94_AI%EC%88%98%EC%A0%95_%ED%95%A9%EC%84%B1%EC%A0%95%EC%B1%85_%EC%97%B0%EA%B5%AC.md) | 9075 |
| 18 | [docs/archive/18_실시간_AI_인간_동시편집_무중단_적용_아키텍처_연구.md](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/archive/18_%EC%8B%A4%EC%8B%9C%EA%B0%84_AI_%EC%9D%B8%EA%B0%84_%EB%8F%99%EC%8B%9C%ED%8E%B8%EC%A7%91_%EB%AC%B4%EC%A4%91%EB%8B%A8_%EC%A0%81%EC%9A%A9_%EC%95%84%ED%82%A4%ED%85%8D%EC%B2%98_%EC%97%B0%EA%B5%AC.md) | 9622 |
| 19 | [docs/archive/19_변경적용시점_공통시간축_교차매체_동기화_UX_연구.md](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/archive/19_%EB%B3%80%EA%B2%BD%EC%A0%81%EC%9A%A9%EC%8B%9C%EC%A0%90_%EA%B3%B5%ED%86%B5%EC%8B%9C%EA%B0%84%EC%B6%95_%EA%B5%90%EC%B0%A8%EB%A7%A4%EC%B2%B4_%EB%8F%99%EA%B8%B0%ED%99%94_UX_%EC%97%B0%EA%B5%AC.md) | 10344 |
| 20 | [docs/archive/20_저지연_출력_실측동기화_캘리브레이션_연구.md](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/archive/20_%EC%A0%80%EC%A7%80%EC%97%B0_%EC%B6%9C%EB%A0%A5_%EC%8B%A4%EC%B8%A1%EB%8F%99%EA%B8%B0%ED%99%94_%EC%BA%98%EB%A6%AC%EB%B8%8C%EB%A0%88%EC%9D%B4%EC%85%98_%EC%97%B0%EA%B5%AC.md) | 10363 |
| 21 | [docs/archive/21_통합그래프_컴파일러_메모리_GPU_CPU_저지연_최적화_공식연구.md](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/archive/21_%ED%86%B5%ED%95%A9%EA%B7%B8%EB%9E%98%ED%94%84_%EC%BB%B4%ED%8C%8C%EC%9D%BC%EB%9F%AC_%EB%A9%94%EB%AA%A8%EB%A6%AC_GPU_CPU_%EC%A0%80%EC%A7%80%EC%97%B0_%EC%B5%9C%EC%A0%81%ED%99%94_%EA%B3%B5%EC%8B%9D%EC%97%B0%EA%B5%AC.md) | 13336 |
| 22 | [docs/archive/22_프로젝트_목적_예술적방향_개발판단기준_리마인드.md](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/archive/22_%ED%94%84%EB%A1%9C%EC%A0%9D%ED%8A%B8_%EB%AA%A9%EC%A0%81_%EC%98%88%EC%88%A0%EC%A0%81%EB%B0%A9%ED%96%A5_%EA%B0%9C%EB%B0%9C%ED%8C%90%EB%8B%A8%EA%B8%B0%EC%A4%80_%EB%A6%AC%EB%A7%88%EC%9D%B8%EB%93%9C.md) | 10152 |
| 23 | [docs/archive/23_새로운_창작방식_핵심원리와_작업경험_선언서.md](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/archive/23_%EC%83%88%EB%A1%9C%EC%9A%B4_%EC%B0%BD%EC%9E%91%EB%B0%A9%EC%8B%9D_%ED%95%B5%EC%8B%AC%EC%9B%90%EB%A6%AC%EC%99%80_%EC%9E%91%EC%97%85%EA%B2%BD%ED%97%98_%EC%84%A0%EC%96%B8%EC%84%9C.md) | 13843 |
| 24 | [docs/archive/24_현상포착_원리탐구_새표현도구화_창작UX_연구.md](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/archive/24_%ED%98%84%EC%83%81%ED%8F%AC%EC%B0%A9_%EC%9B%90%EB%A6%AC%ED%83%90%EA%B5%AC_%EC%83%88%ED%91%9C%ED%98%84%EB%8F%84%EA%B5%AC%ED%99%94_%EC%B0%BD%EC%9E%91UX_%EC%97%B0%EA%B5%AC.md) | 12036 |
| 25 | [docs/archive/25_포착부분_자유해체_변형_재조합_이식_창작시스템_연구.md](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/archive/25_%ED%8F%AC%EC%B0%A9%EB%B6%80%EB%B6%84_%EC%9E%90%EC%9C%A0%ED%95%B4%EC%B2%B4_%EB%B3%80%ED%98%95_%EC%9E%AC%EC%A1%B0%ED%95%A9_%EC%9D%B4%EC%8B%9D_%EC%B0%BD%EC%9E%91%EC%8B%9C%EC%8A%A4%ED%85%9C_%EC%97%B0%EA%B5%AC.md) | 14518 |
| 26 | [docs/archive/26_자유포착경계_선택식_의존성컷_다매체_UX_연구.md](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/archive/26_%EC%9E%90%EC%9C%A0%ED%8F%AC%EC%B0%A9%EA%B2%BD%EA%B3%84_%EC%84%A0%ED%83%9D%EC%8B%9D_%EC%9D%98%EC%A1%B4%EC%84%B1%EC%BB%B7_%EB%8B%A4%EB%A7%A4%EC%B2%B4_UX_%EC%97%B0%EA%B5%AC.md) | 15026 |
| 27 | [docs/archive/27_Laya_Jev_비LLM_전문AI_협업_창작_아키텍처_연구.md](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/archive/27_Laya_Jev_%EB%B9%84LLM_%EC%A0%84%EB%AC%B8AI_%ED%98%91%EC%97%85_%EC%B0%BD%EC%9E%91_%EC%95%84%ED%82%A4%ED%85%8D%EC%B2%98_%EC%97%B0%EA%B5%AC.md) | 8054 |
| 28 | [docs/archive/28_Laya_우선_전문AI_후보_창작모델_포트폴리오.md](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/archive/28_Laya_%EC%9A%B0%EC%84%A0_%EC%A0%84%EB%AC%B8AI_%ED%9B%84%EB%B3%B4_%EC%B0%BD%EC%9E%91%EB%AA%A8%EB%8D%B8_%ED%8F%AC%ED%8A%B8%ED%8F%B4%EB%A6%AC%EC%98%A4.md) | 6793 |

## 9. UI 원본 이미지와 레퍼런스

원본은 22개 스크린샷/레퍼런스와 Atlas·시각 디자인 기록으로 보존되어 있다. 이미지 존재와 픽셀을 이번 집필에서 각각 새로 검사했다는 주장은 다르다.

| 1 | [스크린샷 2026-11-03 174313.png](https://github.com/ronarkim-max/creative-workstation/blob/9368c2436f1d009031f9109b61d4f1c77131d3e9/docs/references/ui-detail/2026-11-03/originals/%EC%8A%A4%ED%81%AC%EB%A6%B0%EC%83%B7%202026-11-03%20174313.png) |
| 2 | [스크린샷 2026-11-03 174322.png](https://github.com/ronarkim-max/creative-workstation/blob/9368c2436f1d009031f9109b61d4f1c77131d3e9/docs/references/ui-detail/2026-11-03/originals/%EC%8A%A4%ED%81%AC%EB%A6%B0%EC%83%B7%202026-11-03%20174322.png) |
| 3 | [스크린샷 2026-11-03 174418.png](https://github.com/ronarkim-max/creative-workstation/blob/9368c2436f1d009031f9109b61d4f1c77131d3e9/docs/references/ui-detail/2026-11-03/originals/%EC%8A%A4%ED%81%AC%EB%A6%B0%EC%83%B7%202026-11-03%20174418.png) |
| 4 | [스크린샷 2026-11-03 174423.png](https://github.com/ronarkim-max/creative-workstation/blob/9368c2436f1d009031f9109b61d4f1c77131d3e9/docs/references/ui-detail/2026-11-03/originals/%EC%8A%A4%ED%81%AC%EB%A6%B0%EC%83%B7%202026-11-03%20174423.png) |
| 5 | [스크린샷 2026-11-03 174435.png](https://github.com/ronarkim-max/creative-workstation/blob/9368c2436f1d009031f9109b61d4f1c77131d3e9/docs/references/ui-detail/2026-11-03/originals/%EC%8A%A4%ED%81%AC%EB%A6%B0%EC%83%B7%202026-11-03%20174435.png) |
| 6 | [스크린샷 2026-11-03 174510.png](https://github.com/ronarkim-max/creative-workstation/blob/9368c2436f1d009031f9109b61d4f1c77131d3e9/docs/references/ui-detail/2026-11-03/originals/%EC%8A%A4%ED%81%AC%EB%A6%B0%EC%83%B7%202026-11-03%20174510.png) |
| 7 | [스크린샷 2026-11-03 174516.png](https://github.com/ronarkim-max/creative-workstation/blob/9368c2436f1d009031f9109b61d4f1c77131d3e9/docs/references/ui-detail/2026-11-03/originals/%EC%8A%A4%ED%81%AC%EB%A6%B0%EC%83%B7%202026-11-03%20174516.png) |
| 8 | [스크린샷 2026-11-03 174522.png](https://github.com/ronarkim-max/creative-workstation/blob/9368c2436f1d009031f9109b61d4f1c77131d3e9/docs/references/ui-detail/2026-11-03/originals/%EC%8A%A4%ED%81%AC%EB%A6%B0%EC%83%B7%202026-11-03%20174522.png) |
| 9 | [스크린샷 2026-11-03 174526.png](https://github.com/ronarkim-max/creative-workstation/blob/9368c2436f1d009031f9109b61d4f1c77131d3e9/docs/references/ui-detail/2026-11-03/originals/%EC%8A%A4%ED%81%AC%EB%A6%B0%EC%83%B7%202026-11-03%20174526.png) |
| 10 | [스크린샷 2026-11-03 174547.png](https://github.com/ronarkim-max/creative-workstation/blob/9368c2436f1d009031f9109b61d4f1c77131d3e9/docs/references/ui-detail/2026-11-03/originals/%EC%8A%A4%ED%81%AC%EB%A6%B0%EC%83%B7%202026-11-03%20174547.png) |
| 11 | [스크린샷 2026-11-03 174559.png](https://github.com/ronarkim-max/creative-workstation/blob/9368c2436f1d009031f9109b61d4f1c77131d3e9/docs/references/ui-detail/2026-11-03/originals/%EC%8A%A4%ED%81%AC%EB%A6%B0%EC%83%B7%202026-11-03%20174559.png) |
| 12 | [스크린샷 2026-11-03 174614.png](https://github.com/ronarkim-max/creative-workstation/blob/9368c2436f1d009031f9109b61d4f1c77131d3e9/docs/references/ui-detail/2026-11-03/originals/%EC%8A%A4%ED%81%AC%EB%A6%B0%EC%83%B7%202026-11-03%20174614.png) |
| 13 | [스크린샷 2026-11-03 174627.png](https://github.com/ronarkim-max/creative-workstation/blob/9368c2436f1d009031f9109b61d4f1c77131d3e9/docs/references/ui-detail/2026-11-03/originals/%EC%8A%A4%ED%81%AC%EB%A6%B0%EC%83%B7%202026-11-03%20174627.png) |
| 14 | [스크린샷 2026-11-03 174648.png](https://github.com/ronarkim-max/creative-workstation/blob/9368c2436f1d009031f9109b61d4f1c77131d3e9/docs/references/ui-detail/2026-11-03/originals/%EC%8A%A4%ED%81%AC%EB%A6%B0%EC%83%B7%202026-11-03%20174648.png) |
| 15 | [스크린샷 2026-11-03 174659.png](https://github.com/ronarkim-max/creative-workstation/blob/9368c2436f1d009031f9109b61d4f1c77131d3e9/docs/references/ui-detail/2026-11-03/originals/%EC%8A%A4%ED%81%AC%EB%A6%B0%EC%83%B7%202026-11-03%20174659.png) |
| 16 | [스크린샷 2026-11-03 174714.png](https://github.com/ronarkim-max/creative-workstation/blob/9368c2436f1d009031f9109b61d4f1c77131d3e9/docs/references/ui-detail/2026-11-03/originals/%EC%8A%A4%ED%81%AC%EB%A6%B0%EC%83%B7%202026-11-03%20174714.png) |
| 17 | [스크린샷 2026-11-03 174723.png](https://github.com/ronarkim-max/creative-workstation/blob/9368c2436f1d009031f9109b61d4f1c77131d3e9/docs/references/ui-detail/2026-11-03/originals/%EC%8A%A4%ED%81%AC%EB%A6%B0%EC%83%B7%202026-11-03%20174723.png) |
| 18 | [스크린샷 2026-11-03 175223.png](https://github.com/ronarkim-max/creative-workstation/blob/9368c2436f1d009031f9109b61d4f1c77131d3e9/docs/references/ui-detail/2026-11-03/originals/%EC%8A%A4%ED%81%AC%EB%A6%B0%EC%83%B7%202026-11-03%20175223.png) |
| 19 | [스크린샷 2026-11-03 175243.png](https://github.com/ronarkim-max/creative-workstation/blob/9368c2436f1d009031f9109b61d4f1c77131d3e9/docs/references/ui-detail/2026-11-03/originals/%EC%8A%A4%ED%81%AC%EB%A6%B0%EC%83%B7%202026-11-03%20175243.png) |
| 20 | [스크린샷 2026-11-03 175304.png](https://github.com/ronarkim-max/creative-workstation/blob/9368c2436f1d009031f9109b61d4f1c77131d3e9/docs/references/ui-detail/2026-11-03/originals/%EC%8A%A4%ED%81%AC%EB%A6%B0%EC%83%B7%202026-11-03%20175304.png) |
| 21 | [스크린샷 2026-11-03 175310.png](https://github.com/ronarkim-max/creative-workstation/blob/9368c2436f1d009031f9109b61d4f1c77131d3e9/docs/references/ui-detail/2026-11-03/originals/%EC%8A%A4%ED%81%AC%EB%A6%B0%EC%83%B7%202026-11-03%20175310.png) |
| 22 | [스크린샷 2026-11-03 175316.png](https://github.com/ronarkim-max/creative-workstation/blob/9368c2436f1d009031f9109b61d4f1c77131d3e9/docs/references/ui-detail/2026-11-03/originals/%EC%8A%A4%ED%81%AC%EB%A6%B0%EC%83%B7%202026-11-03%20175316.png) |

## 10. 모든 최신 GitHub Issue 목록 (조회일 2026-11-10)

- [[CLAUDE DESIGN] Creative Workstation 전체 시각 디자인 재설계 · 22장 원본 및 UX 가이드 기반](https://github.com/ronarkim-max/creative-workstation/issues/47)
- [[AI-PRO-01] 전문 프로그램 자율 창작 능력 — 공통 실행 계약·검증 설계](https://github.com/ronarkim-max/creative-workstation/issues/46)
- [계획: 보기별 화면 위치 분리 · 구조 탭 세밀화(보관) · 상단 한 줄 + 왼쪽 브라우저](https://github.com/ronarkim-max/creative-workstation/issues/45)
- [[UI REFERENCE] 2026-11-03 디테일 UI 연구 · 사용자 원본 10개 보존 · 나머지 첨부 미확보](https://github.com/ronarkim-max/creative-workstation/issues/44)
- [[DECISION HANDOFF] 2026-11-02~03 Claude 공동 설계 확정 결정 · 사용자 요구 인터뷰 · 저장소 충돌 정리](https://github.com/ronarkim-max/creative-workstation/issues/40)
- [[DECISION HANDOFF] 2026-11-02 확정 아키텍처·현상 포착 계약 / Claude 설계 인계](https://github.com/ronarkim-max/creative-workstation/issues/39)
- [[UI] 시간 없는 결과·구조 전용 편집·50:50 나란히 최적화](https://github.com/ronarkim-max/creative-workstation/issues/38)
- [[UI] 결과 전용 화면·구조 편집 분리와 문맥 매뉴얼 패널](https://github.com/ronarkim-max/creative-workstation/issues/37)
- [[UI-003] 화면 내 맞물림 크기 조절·드래그 추적·사용 안내 자리](https://github.com/ronarkim-max/creative-workstation/issues/36)
- [[UI-003] 칸별 패널 배치·크기 조절과 창 조작 아이콘](https://github.com/ronarkim-max/creative-workstation/issues/35)
- [[UI-001 구조 편집] 노드 추가·복제·삭제와 저장/Undo 연결](https://github.com/ronarkim-max/creative-workstation/issues/34)
- [[UI 요구] 패널 자유 크기·위치 조정과 작업 문맥별 AI 호출](https://github.com/ronarkim-max/creative-workstation/issues/33)
- [[UI-001-T07] 파라미터 숫자 미세 조정과 취소·Undo 검증](https://github.com/ronarkim-max/creative-workstation/issues/32)
- [[UI-001-T05] 보기 전환 단축키·작업 화면 기억 완성](https://github.com/ronarkim-max/creative-workstation/issues/31)
- [[CONNECT-001] 실제 로컬 AI 제안과 Max·TouchDesigner·Blender 연결](https://github.com/ronarkim-max/creative-workstation/issues/30)
- [[DESKTOP-001] Windows 독립 실행 프로토타입 패키징·실제 실행 검증](https://github.com/ronarkim-max/creative-workstation/issues/29)
- [[UI-001] 실제 시연 화면: Result·Structure·Inspector·Mock AI 통합](https://github.com/ronarkim-max/creative-workstation/issues/28)
- [[UI-001] 시연 연결: Proposal 안전 적용·JSON·실험 분기](https://github.com/ronarkim-max/creative-workstation/issues/27)
- [[UI-001-T03-4~6] Opus: Undo·제스처·공통 상태 구독](https://github.com/ronarkim-max/creative-workstation/issues/25)
- [[UI-001-T03-3] Opus: 원자적 Command core와 Immer 패치](https://github.com/ronarkim-max/creative-workstation/issues/22)
- [[UI-001-T03-2] Opus 구현: 포트 단위 실행 가능성 분석](https://github.com/ronarkim-max/creative-workstation/issues/19)
- [[UI-001-T03-1] 작품 모델·배치·작업공간 분리 및 기존 검증 이전](https://github.com/ronarkim-max/creative-workstation/issues/17)
- [[TEST] Issue13 일반 코드 연결 실제 검증 — 미사용 순수 상수와 단위 테스트](https://github.com/ronarkim-max/creative-workstation/issues/14)
- [[APPROVAL] Work 활성 대화에서 일반 개발 연결 운영으로 전환 — 제한적 권한 패키지](https://github.com/ronarkim-max/creative-workstation/issues/13)
- [[TEST] 제한형 Claude Pro → 격리 check → Draft PR 1회 연결](https://github.com/ronarkim-max/creative-workstation/issues/11)
- [[DECISION/E2E] 기존 Claude Pro → 격리 check → Draft PR 제한형 1회 시험](https://github.com/ronarkim-max/creative-workstation/issues/10)
- [[INFRA-PREP-001] 검사 준비 단계 취소·시간 제한 — 재현 완료 및 구현 패키지](https://github.com/ronarkim-max/creative-workstation/issues/9)
- [[PROJECT-CONTEXT] ChatGPT ↔ Work 장기 인계 정본 — 설계 맥락·결정·개발 기록·현재 상태 (2026-11-01)](https://github.com/ronarkim-max/creative-workstation/issues/7)
- [[INFRA-AUTO-002] 로컬 Claude 러너 안전성 강화 — 검증 전 코드 실행 차단](https://github.com/ronarkim-max/creative-workstation/issues/5)
- [[runner-e2e-1] 시험: 문서 한 줄 추가](https://github.com/ronarkim-max/creative-workstation/issues/3)
- [[INFRA-AUTO-001] GitHub Issue → Claude 자동 실행·PR 파이프라인 구축 (과금·권한 승인 전 조사)](https://github.com/ronarkim-max/creative-workstation/issues/2)
- [[T03][설계 검토] 작품 상태·Feedback·Command/Undo 승인 사항과 필수 수정점](https://github.com/ronarkim-max/creative-workstation/issues/1)

## 11. 모든 최신 GitHub PR 목록 (조회일 2026-11-10)

- [PK-13 [GATED·설계] ADR-02 코드 노드 후보 비교 (미완성)](https://github.com/ronarkim-max/creative-workstation/pull/90)
- [PK-19 (부분) 키보드·고대비 접근성 고침 + 화면 크기/왕복 기준선 + 접근성 토글 조사](https://github.com/ronarkim-max/creative-workstation/pull/89)
- [SCRIPT-CONSOLE-01: 다리 기록 창 + 스크립트 콘솔(Blender·TD·Max)](https://github.com/ronarkim-max/creative-workstation/pull/88)
- [STATE-SWITCH-01 떠날 때 상태 · TIMELINE-EDIT-01 새 분기로](https://github.com/ronarkim-max/creative-workstation/pull/87)
- [PK-12 2단계: AI 관찰 루프 — 구조화된 실패·제한된 재시도·증거 묶음·실제 AI 비교 준비](https://github.com/ronarkim-max/creative-workstation/pull/86)
- [PK-16 (b) 분석 사본(.blend/.toe/.maxpat 원본 옆 새 이름 사본·지문 확인) + PK-15 요청 1·6절](https://github.com/ronarkim-max/creative-workstation/pull/85)
- [ROUTE-UNDO-VALUE-01 잇기 실행 취소·지우기 → 켜기 전 값으로 한 번(CAS)](https://github.com/ronarkim-max/creative-workstation/pull/84)
- [PK-17 도구(Skill) 재사용: 뜯은 조각·들여온 원리·직접 편집 절차 → 미리 보기 → 한 번 실행 취소](https://github.com/ronarkim-max/creative-workstation/pull/83)
- [PK-15 .maxpat 분석→능력 획득(읽기만) · 사용자 결정 13:59·PK-16 기록 모양에 맞춤 — 작업자 C3·C4·C5](https://github.com/ronarkim-max/creative-workstation/pull/82)
- [PK-14 기여·인과 검증: 앱 안 개입 실험(빼 보기·고정·바꿔 보기·기억 지우기) + 외부 개입 설계(꺼 둠)](https://github.com/ronarkim-max/creative-workstation/pull/81)
- [EPL-OPEN-CORPUS-01: 공개 창작자 프로젝트 확보·분석·검증·능력 축적](https://github.com/ronarkim-max/creative-workstation/pull/80)
- [PK-11 분기·부분 채택·충실도 검증(값·식·노드·연결·궤적 구간 + 채택 전후 같은 시간축 비교)](https://github.com/ronarkim-max/creative-workstation/pull/79)
- [I2 통합 도우미: PK-10 mount·plan-form-reach + PK-16 (a)(c)(d) 요청 반영 (사본 (b)는 PENDING)](https://github.com/ronarkim-max/creative-workstation/pull/78)
- [PK-10 다른 작품에 이식 — 역할·형태로 다시 잇기 · 관찰 범위 Mapping · 기준선 vs B 미리 보기 (D3)](https://github.com/ronarkim-max/creative-workstation/pull/77)
- [PK-16 EPL-01 .blend/.toe 분석 → 원리 → 작품 B·Skill (읽기만)](https://github.com/ronarkim-max/creative-workstation/pull/76)
- [PK-20 1단계: 시험용·배포용 묶음 분리(FUSE-01) + 증거 묶음](https://github.com/ronarkim-max/creative-workstation/pull/75)
- [PK-09 조각 상태·궤적: 구간별 재현 검사(EXACT/BOUNDED/DIVERGED/UNVERIFIED)·원래 입력으로 구동·소리 같은 샘플 대조 + PK-08 탭 버린 수 결함 고침](https://github.com/ronarkim-max/creative-workstation/pull/74)
- [PK-07 TD 합성 선택: 그 점을 만든 실제 TD 단계·Blender 그림·3D 물체를 근거 등급과 함께(읽기만)](https://github.com/ronarkim-max/creative-workstation/pull/73)
- [PK-06 Blender 물체 선택: 그 장의 행렬로 광선 → 평가된 물체 → 원인 후보(읽기만)](https://github.com/ronarkim-max/creative-workstation/pull/72)
- [PK-18 외부 쓰기 거래: 쓰기 한 번 = 거래 하나(CAS·답 없음·되돌리기도 거래·작업 기록 지속·MCP 짓기 "어디까지 몰라요")](https://github.com/ronarkim-max/creative-workstation/pull/71)
- [PK-08 소리 구간 선택: 목소리별 탭(샘플 시계) → 원인 후보 → 규칙 열기·뜯기·다른 소리에 잇기](https://github.com/ronarkim-max/creative-workstation/pull/70)
- [PK-02 Blender 그림 복귀: 파일 열기에도 이어짐 · 30번 재연결 누수 없음 · 네 상태 따로 · 최소화 이유](https://github.com/ronarkim-max/creative-workstation/pull/69)
- [PK-03 Live/Max 안정화: Max 같은 꼴 고침 · 재연결 소란 · trace · 쓰기 가능 판정 · 사람 우선](https://github.com/ronarkim-max/creative-workstation/pull/68)
- [PK-01 Windows CI·exe: 켜기 전 기록·퓨즈 실측·실패 주입(공백 경로·중도 종료·UI 없음·모듈 없음·권한 거부)](https://github.com/ronarkim-max/creative-workstation/pull/67)
- [docs: 외부 프로젝트 원리 분석·창작 능력 획득을 마스터플랜에 연결](https://github.com/ronarkim-max/creative-workstation/pull/66)
- [PD-00~05 첫 작품·실제 3D·AI 새 법칙·결과에서 고르기·뜯기·다시 잇기 (마스터 플랜 PR #61)](https://github.com/ronarkim-max/creative-workstation/pull/65)
- [Codex 검증 순환 스킬 추가 (codex-verify)](https://github.com/ronarkim-max/creative-workstation/pull/64)
- [마스터 플랜 P3~P7 (CW-300~707) — 실제 입자 한 바퀴·시간·포착·분기·AI 바탕](https://github.com/ronarkim-max/creative-workstation/pull/63)
- [[Draft] 마스터 플랜 CW-007~009 · CW-200~209 (P0 나머지 · P2 데이터 신뢰)](https://github.com/ronarkim-max/creative-workstation/pull/62)
- [[PRODUCT FIRST] AI 작품 생성 → Result 완성품 → 실제 해체·재조립 마스터 플랜 (101 CW + 16 PD)](https://github.com/ronarkim-max/creative-workstation/pull/61)
- [[PACKAGE ONLY — DO NOT MERGE] Build Loop C Windows ZIP from 3d1ccd8](https://github.com/ronarkim-max/creative-workstation/pull/60)
- [docs: 열린 창작 능력 6가지 심화 구상 — 상세본과 요약본](https://github.com/ronarkim-max/creative-workstation/pull/59)
- [[Design] DOMINO-009 과거·미래·분기의 생성 원리를 엮는 창작 + 쉬운 설명 원칙](https://github.com/ronarkim-max/creative-workstation/pull/58)
- [[Design] DOMINO-008 창작 시간의 다중성 — 높은 AI 자율성·선택적 복잡성](https://github.com/ronarkim-max/creative-workstation/pull/57)
- [[Design] DOMINO-007 생성 구조의 변형 자체를 연주·작곡하는 악기](https://github.com/ronarkim-max/creative-workstation/pull/56)
- [[Design] DOMINO-006 생성 원리의 가능성 공간·구조 변형 경로 탐색](https://github.com/ronarkim-max/creative-workstation/pull/55)
- [[Design] DOMINO-004~005 반사실적 창작과 결과 기반 생성 원리 역발명](https://github.com/ronarkim-max/creative-workstation/pull/54)
- [[Docs] 실제 사용·실측 단계에 맞춘 설계 결정 유예 + 원문 보존·요약](https://github.com/ronarkim-max/creative-workstation/pull/53)
- [loop-c: 실제 소리 + 품질 감사(PR #50) 수정 [Draft, 병합 금지]](https://github.com/ronarkim-max/creative-workstation/pull/52)
- [[Design] 자율 도미노식 창작 구상 운영 헌장 + 3단계 연속 설계](https://github.com/ronarkim-max/creative-workstation/pull/51)
- [[Audit] 전체 구현 품질·창작 철학 적합성 통합 감사 및 수정 패킷 (2026-11-05)](https://github.com/ronarkim-max/creative-workstation/pull/50)
- [[Philosophy] 기존 전문 기술의 조사·차용·변형·재발명 개발 원칙 채택](https://github.com/ronarkim-max/creative-workstation/pull/49)
- [[Docs][AI-PRO-01] AI 전문가급 자율 창작 논의 전체 기록·아키텍처·검증 인계](https://github.com/ronarkim-max/creative-workstation/pull/48)
- [한 바퀴 1차 + 외부 프로그램 실시간 연결·실제 화면(TD/Blender/Max)](https://github.com/ronarkim-max/creative-workstation/pull/43)
- [최신 시제품(UI28 + Connect-010)과 #40 문서를 main으로](https://github.com/ronarkim-max/creative-workstation/pull/42)
- [[Draft] docs: Issue #40 설계 결정·인터뷰·계획 정본 반영](https://github.com/ronarkim-max/creative-workstation/pull/41)
- [[Draft] T03-4~6 Undo·제스처·공통 상태 저장소](https://github.com/ronarkim-max/creative-workstation/pull/26)
- [[Draft] T03-3 원자적 명령 코어·Immer 패치](https://github.com/ronarkim-max/creative-workstation/pull/24)
- [[Draft] Opus 응답 보존·시간 계측·누적 예산 개선](https://github.com/ronarkim-max/creative-workstation/pull/23)
- [[Draft] T03-2 포트 단위 실행 분석과 명시적 Delay·결합 정책](https://github.com/ronarkim-max/creative-workstation/pull/21)
- [[Draft] 승인된 Undo 의존성 준비와 격리 검사 캐시 수정](https://github.com/ronarkim-max/creative-workstation/pull/20)
- [[Draft] T03-1 작품 구조·화면 배치·작업공간 분리](https://github.com/ronarkim-max/creative-workstation/pull/18)
- [[Draft/Test] Sonnet 일반 코드 연결 E2E: 순수 상수와 단위 테스트](https://github.com/ronarkim-max/creative-workstation/pull/16)
- [[Draft] Work 조율형 일반 코드 연결: Sonnet·작업 범위·격리 검사·검토 후 게시](https://github.com/ronarkim-max/creative-workstation/pull/15)
- [[Draft][TEST] #11 제한형 Claude Pro → 격리 check 연결 시험](https://github.com/ronarkim-max/creative-workstation/pull/12)
- [[Draft] runner: 자격증명 없는 bwrap 검증 단계 및 중단·출력 보호](https://github.com/ronarkim-max/creative-workstation/pull/8)
- [[Draft] infra: claude-runner + 검증 전 신뢰 경계 + bwrap 격리 PoC (Refs #2, #5)](https://github.com/ronarkim-max/creative-workstation/pull/6)
- [[auto] #3 [runner-e2e-1] 시험: 문서 한 줄 추가](https://github.com/ronarkim-max/creative-workstation/pull/4)

## 12. 조회 가능한 GitHub 브랜치 (조회일 2026-11-10)

- [claude/bridge-log](https://github.com/ronarkim-max/creative-workstation/tree/claude/bridge-log)
- [claude/docs-sync-issue40](https://github.com/ronarkim-max/creative-workstation/tree/claude/docs-sync-issue40)
- [claude/integ-pk10-pk16-requests](https://github.com/ronarkim-max/creative-workstation/tree/claude/integ-pk10-pk16-requests)
- [claude/issue-3-20261031-144148](https://github.com/ronarkim-max/creative-workstation/tree/claude/issue-3-20261031-144148)
- [claude/loop-b](https://github.com/ronarkim-max/creative-workstation/tree/claude/loop-b)
- [claude/loop-c](https://github.com/ronarkim-max/creative-workstation/tree/claude/loop-c)
- [claude/loop-d](https://github.com/ronarkim-max/creative-workstation/tree/claude/loop-d)
- [claude/pd-00-02-first-artwork](https://github.com/ronarkim-max/creative-workstation/tree/claude/pd-00-02-first-artwork)
- [claude/pd-11-merged](https://github.com/ronarkim-max/creative-workstation/tree/claude/pd-11-merged)
- [claude/pd-11-pilot](https://github.com/ronarkim-max/creative-workstation/tree/claude/pd-11-pilot)
- [claude/pd-11-pilot-b](https://github.com/ronarkim-max/creative-workstation/tree/claude/pd-11-pilot-b)
- [claude/pk-00-20-build](https://github.com/ronarkim-max/creative-workstation/tree/claude/pk-00-20-build)
- [claude/pk-01-windows](https://github.com/ronarkim-max/creative-workstation/tree/claude/pk-01-windows)
- [claude/pk-02-blender](https://github.com/ronarkim-max/creative-workstation/tree/claude/pk-02-blender)
- [claude/pk-03-live](https://github.com/ronarkim-max/creative-workstation/tree/claude/pk-03-live)
- [claude/pk-06-blender-pick](https://github.com/ronarkim-max/creative-workstation/tree/claude/pk-06-blender-pick)
- [claude/pk-07-td-pick](https://github.com/ronarkim-max/creative-workstation/tree/claude/pk-07-td-pick)
- [claude/pk-08-audio-select](https://github.com/ronarkim-max/creative-workstation/tree/claude/pk-08-audio-select)
- [claude/pk-09-trajectory](https://github.com/ronarkim-max/creative-workstation/tree/claude/pk-09-trajectory)
- [claude/pk-10-port](https://github.com/ronarkim-max/creative-workstation/tree/claude/pk-10-port)
- [claude/pk-11-branch](https://github.com/ronarkim-max/creative-workstation/tree/claude/pk-11-branch)
- [claude/pk-12-ai-loop](https://github.com/ronarkim-max/creative-workstation/tree/claude/pk-12-ai-loop)
- [claude/pk-13-kernel-ir](https://github.com/ronarkim-max/creative-workstation/tree/claude/pk-13-kernel-ir)
- [claude/pk-14-causal](https://github.com/ronarkim-max/creative-workstation/tree/claude/pk-14-causal)
- [claude/pk-15-maxpat](https://github.com/ronarkim-max/creative-workstation/tree/claude/pk-15-maxpat)
- [claude/pk-16-blend-toe](https://github.com/ronarkim-max/creative-workstation/tree/claude/pk-16-blend-toe)
- [claude/pk-16b-intake](https://github.com/ronarkim-max/creative-workstation/tree/claude/pk-16b-intake)
- [claude/pk-17-skill](https://github.com/ronarkim-max/creative-workstation/tree/claude/pk-17-skill)
- [claude/pk-18-transactions](https://github.com/ronarkim-max/creative-workstation/tree/claude/pk-18-transactions)
- [claude/pk-19-ui-dx](https://github.com/ronarkim-max/creative-workstation/tree/claude/pk-19-ui-dx)
- [claude/pk-20-release](https://github.com/ronarkim-max/creative-workstation/tree/claude/pk-20-release)
- [claude/route-undo-value](https://github.com/ronarkim-max/creative-workstation/tree/claude/route-undo-value)
- [claude/state-switch-timeline](https://github.com/ronarkim-max/creative-workstation/tree/claude/state-switch-timeline)
- [codex/approved-undo-dependencies](https://github.com/ronarkim-max/creative-workstation/tree/codex/approved-undo-dependencies)
- [codex/issue-14-source-smoke](https://github.com/ronarkim-max/creative-workstation/tree/codex/issue-14-source-smoke)
- [codex/issue-17-t03-model](https://github.com/ronarkim-max/creative-workstation/tree/codex/issue-17-t03-model)
- [codex/issue-19-execution](https://github.com/ronarkim-max/creative-workstation/tree/codex/issue-19-execution)
- [codex/issue-22-command](https://github.com/ronarkim-max/creative-workstation/tree/codex/issue-22-command)
- [codex/issue-25-history](https://github.com/ronarkim-max/creative-workstation/tree/codex/issue-25-history)
- [codex/one-shot-e2e-issue-11](https://github.com/ronarkim-max/creative-workstation/tree/codex/one-shot-e2e-issue-11)
- [codex/runner-check-isolation](https://github.com/ronarkim-max/creative-workstation/tree/codex/runner-check-isolation)
- [codex/streamed-opus](https://github.com/ronarkim-max/creative-workstation/tree/codex/streamed-opus)
- [codex/t03-command-foundation](https://github.com/ronarkim-max/creative-workstation/tree/codex/t03-command-foundation)
- [codex/ui28-prototype-demo](https://github.com/ronarkim-max/creative-workstation/tree/codex/ui28-prototype-demo)
- [codex/ui-detail-references-2026-11-03](https://github.com/ronarkim-max/creative-workstation/tree/codex/ui-detail-references-2026-11-03)
- [codex/work-active-bridge](https://github.com/ronarkim-max/creative-workstation/tree/codex/work-active-bridge)
- [cw/p0-p2-from-loopd-9ed4b23](https://github.com/ronarkim-max/creative-workstation/tree/cw/p0-p2-from-loopd-9ed4b23)
- [cw/p3-p7](https://github.com/ronarkim-max/creative-workstation/tree/cw/p3-p7)
- [docs/ai-pro-01-complete-record-20261104](https://github.com/ronarkim-max/creative-workstation/tree/docs/ai-pro-01-complete-record-20261104)
- [docs/complete-manual-20261110](https://github.com/ronarkim-max/creative-workstation/tree/docs/complete-manual-20261110)
- [docs/comprehensive-audit-20261105](https://github.com/ronarkim-max/creative-workstation/tree/docs/comprehensive-audit-20261105)
- [docs/continuous-concept-design-20261105](https://github.com/ronarkim-max/creative-workstation/tree/docs/continuous-concept-design-20261105)
- [docs/creative-capabilities-six-20261106](https://github.com/ronarkim-max/creative-workstation/tree/docs/creative-capabilities-six-20261106)
- [docs/decision-timing-evidence-20261106](https://github.com/ronarkim-max/creative-workstation/tree/docs/decision-timing-evidence-20261106)
- [docs/domino-004-005-inverse-design-20261106](https://github.com/ronarkim-max/creative-workstation/tree/docs/domino-004-005-inverse-design-20261106)
- [docs/domino-006-possibility-navigation-20261106](https://github.com/ronarkim-max/creative-workstation/tree/docs/domino-006-possibility-navigation-20261106)
- [docs/domino-007-transformations-as-instrument-20261106](https://github.com/ronarkim-max/creative-workstation/tree/docs/domino-007-transformations-as-instrument-20261106)
- [docs/domino-008-creative-temporal-multiplicity-20261106](https://github.com/ronarkim-max/creative-workstation/tree/docs/domino-008-creative-temporal-multiplicity-20261106)
- [docs/domino-009-temporal-branch-weaving-20261106](https://github.com/ronarkim-max/creative-workstation/tree/docs/domino-009-temporal-branch-weaving-20261106)
- [docs/epl-community-project-acquisition-20261109](https://github.com/ronarkim-max/creative-workstation/tree/docs/epl-community-project-acquisition-20261109)
- [docs/external-project-knowledge-20261108](https://github.com/ronarkim-max/creative-workstation/tree/docs/external-project-knowledge-20261108)
- [docs/master-execution-plan-20261106](https://github.com/ronarkim-max/creative-workstation/tree/docs/master-execution-plan-20261106)
- [docs/session-start-prompt-20261107](https://github.com/ronarkim-max/creative-workstation/tree/docs/session-start-prompt-20261107)
- [docs/technique-foundry-philosophy-20261104](https://github.com/ronarkim-max/creative-workstation/tree/docs/technique-foundry-philosophy-20261104)
- [infra/claude-runner](https://github.com/ronarkim-max/creative-workstation/tree/infra/claude-runner)
- [main](https://github.com/ronarkim-max/creative-workstation/tree/main)
- [packaging/loop-c-3d1ccd8](https://github.com/ronarkim-max/creative-workstation/tree/packaging/loop-c-3d1ccd8)
- [setup/claude-codex-loop](https://github.com/ronarkim-max/creative-workstation/tree/setup/claude-codex-loop)

## 13. 신규·별도 브랜치에만 존재하는 연구의 재검토

- [DOMINO, CORE, 전체 아이디어·보완](../working/GITHUB_ALL_BRANCH_SOURCE_DELTA_20261107.md): 다른 브랜치에만 있는 파일의 정확한 diff·SHA까지 추적. PR #53~59의 연구 설계는 자동 채택 금지.
- [열린 창작 실험 2026-11-10](../working/OPEN_ENDED_GRAPH_CREATIVE_EXPERIMENTS_20261110.md): 관계 연주·구조 이식·자기변형 그래프·상호 피드백·결과 역설계·AI/진화 실험 모두 포함.
- [외부 프로그램 역할/후보](../working/EXTERNAL_TOOL_ROLE_DEDUP_20261108.md), [MCP/Tripo/vork](../working/MCP_TRIPO_VORK_INTEGRATION_REVISION_20261107.md), [전문 스킬](../working/EXTERNAL_AI_SKILLS_CATALOG_20261109.md), [외부 프로젝트 공개 수집](../working/COMMUNITY_PROJECT_ACQUISITION_EPL_20261109.md).
- 과거 사용자가 철회한 고정 ontology, 사용자에게 덮어쓰기를 강요하는 Undo, 제품 완성으로 잘못 계산된 Mock 등은 [충돌/결정 부록](UNRESOLVED_DECISIONS_AND_CONFLICTS_20261110.md)에서 따로 관리.

## 14. 인덱스 충족 여부 및 확인하지 못한 범위

| 집합 | 이번 인덱스에 추출된 수 | 기준 |
|---|---:|---|
| PD | 17 | 마스터 PD-08A 포함 |
| CW | 101 | 마스터 101개 예상 |
| 제품 요구 | 205 | 청사진 104개 예상 |
| 사용자 인터뷰 항목 | 90 | 90개 예상 |
| GAP | 44 | 세부 44개 예상 |
| 의사결정 DL | 73 | 73개 예상 |
| PK | 21 | PK-00~20 = 21개 예상 |
| Archive 개별 링크 | 29 | 29개, 누락 시 상위 인벤토리 참조 |
| UI 이미지 경로 | 22 | 22장, 중복 가능·기존 Atlas 참조 |
| 현재 검색 Issue | 32 | 검색 결과에 한정 |
| 현재 검색 PR | 58 | 검색 결과에 한정 |
| 현재 조회 branch | 68 | API 인덱스, 서버 변경 가능 |

**정직한 한계:** GitHub 내 다른 브랜치의 모든 코드/댓글/이미지를 이번 작성자가 하나씩 다시 읽고 의미 해석을 끝냈다고 주장하지 않는다. 기존 상세 전수 목록과 현재 검색 결과를 결합했고, 본문에 빠뜨리기 쉬운 항목을 빠짐없이 거슬러 찾는 출처 경로를 마련했다. 로컬 PC에만 있고 GitHub에 푸시되지 않은 파일·비공개 작업 대화 원문·누락된 댓글은 이 인덱스로 확인되지 않는다. 0누락은 증거 없이 선언하지 않는다.
